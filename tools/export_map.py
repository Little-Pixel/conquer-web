"""Export a Conquer map into web assets.

Usage: python3 export_map.py <client_dir> <out_public_dir> <map_id> [<map_id> ...]

Writes:
  <out>/maps/<id>.json   map description (ground grid, sprites, walkability)
  <out>/tex/<hash>.webp   textures decoded from DDS/TGA
"""
import base64
import io
import json
import os
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from coassets import (Client, ani_frames, game_map_catalog, parse_dmap, parse_ini,  # noqa: E402
                      parse_pul, parse_scene, wdf_path_id)

CLIENT = None


def tex_id(vpath):
    return format(wdf_path_id(vpath), '08x')


def _init(root):
    global CLIENT
    CLIENT = Client(root)


def _convert(job):
    vpath, out = job
    if os.path.exists(out):
        try:
            with Image.open(out) as im:
                return vpath, im.size
        except Exception:
            pass
    data = CLIENT.read(vpath)
    if data is None:
        return vpath, None
    try:
        im = Image.open(io.BytesIO(data))
        im.load()
    except Exception:
        return vpath, None
    im = im.convert('RGBA')
    im.save(out, 'WEBP', quality=82, method=4)
    return vpath, im.size


def export(client, root, out, map_id):
    path, tile = game_map_catalog(client)[map_id]
    d = parse_dmap(client.read(path))
    # Comme le serveur (GameMapData) : les cellules des décors (maisons, murs…) remplacent celles de la carte.
    # Sans ça, le client laisse marcher dans des bâtiments que le serveur refuse → désynchronisation.
    W, H = d['width'], d['height']
    for (scene_path, sx, sy) in d['scenes']:
        raw = client.read(scene_path)
        if not raw:
            continue
        for part in parse_scene(raw):
            w, h = part['w'], part['h']
            for cy in range(h):
                for cx in range(w):
                    px, py = sx + part['sx'] + cx - w, sy + part['sy'] + cy - h
                    if 0 <= px < W and 0 <= py < H:
                        d['access'][py * W + px] = 1 if part['cells'][cy * w + cx][0] != 0 else 0
    pz = parse_pul(client.read(d['puzzle']))
    W, H = pz['columns'] * tile, pz['rows'] * tile
    hgt = d['height']

    def project(x, y):
        return (x - y) * 32 + W / 2, (x + y - (hgt - 1)) * 16 + H / 2

    ani_cache = {}

    def frames(ani_path, section):
        if ani_path not in ani_cache:
            raw = client.read(ani_path)
            ani_cache[ani_path] = parse_ini(raw) if raw else {}
        # Les décors « de scène » (maisons, murs, poteau…) pointent vers un masque .msk : l'image est le .dds voisin.
        return [f[:-4] + '.dds' if f.lower().endswith('.msk') else f for f in ani_frames(ani_cache[ani_path], section)
                if f.lower().endswith(('.dds', '.tga', '.bmp', '.msk'))]

    textures = set()
    ground_ani = parse_ini(client.read(pz['ani']))
    ground = []
    for t in pz['tiles']:
        if t < 0:
            ground.append(None)
            continue
        fr = ani_frames(ground_ani, f'Puzzle{t}')
        ground.append(fr[0] if fr else None)
        if fr:
            textures.add(fr[0])

    sprites = []
    for (ani, sec, x, y, w, h, ox, oy, interval) in d['terrains']:
        if w <= 0 or h <= 0:
            continue
        fr = frames(ani, sec)
        if not fr:
            continue
        px, py = project(x, y)
        sprites.append(dict(f=fr, x=px - ox, y=py - oy, d=x + y, i=max(interval, 1)))
        textures.update(fr)
    for (scene_path, sx, sy) in d['scenes']:
        raw = client.read(scene_path)
        if not raw:
            continue
        for part in parse_scene(raw):
            fr = frames(part['ani'], part['section'])
            if not fr:
                continue
            x, y = sx + part['sx'], sy + part['sy']
            px, py = project(x, y)
            sprites.append(dict(f=fr, x=px + part['ox'], y=py + part['oy'], d=x + y, i=max(part['interval'], 1)))
            textures.update(fr)

    os.makedirs(os.path.join(out, 'tex'), exist_ok=True)
    jobs = [(v, os.path.join(out, 'tex', tex_id(v) + '.webp')) for v in sorted(textures)]
    sizes = {}
    with ProcessPoolExecutor(initializer=_init, initargs=(root,)) as ex:
        for i, (v, size) in enumerate(ex.map(_convert, jobs, chunksize=32)):
            sizes[v] = size
            if i % 1000 == 0:
                print(f'  textures {i}/{len(jobs)}', flush=True)

    def ref(v):
        return tex_id(v) if v and sizes.get(v) else None

    out_sprites = []
    for s in sprites:
        ids = [ref(f) for f in s['f']]
        if not ids[0]:
            continue
        w, h = sizes[s['f'][0]]
        out_sprites.append(dict(f=[i for i in ids if i], x=round(s['x']), y=round(s['y']), w=w, h=h, d=s['d'], i=s['i']))
    out_sprites.sort(key=lambda s: s['d'])

    doc = dict(
        id=map_id, file=path, width=d['width'], height=d['height'], tile=tile,
        columns=pz['columns'], rows=pz['rows'], pixelWidth=W, pixelHeight=H,
        ground=[ref(g) for g in ground],
        sprites=out_sprites,
        portals=[dict(x=p[0], y=p[1], i=p[2]) for p in d['portals']],
        access=base64.b64encode(zlib.compress(bytes(d['access']), 9)).decode(),
        # Nature du sol par cellule (eau, terre…) : choisit poussière ou éclaboussures sous les pas.
        surface=base64.b64encode(zlib.compress(bytes(d['surface']), 9)).decode(),
    )
    os.makedirs(os.path.join(out, 'maps'), exist_ok=True)
    # Minimap: ground tiles downscaled 16x.
    scale = 16
    mini = Image.new('RGB', (max(1, W // scale), max(1, H // scale)), (0, 0, 0))
    ts = tile // scale
    for i, g in enumerate(ground):
        if not g or not sizes.get(g):
            continue
        with Image.open(os.path.join(out, 'tex', tex_id(g) + '.webp')) as im:
            mini.paste(im.convert('RGB').resize((ts, ts)), ((i % pz['columns']) * ts, (i // pz['columns']) * ts))
    mini.save(os.path.join(out, 'maps', f'{map_id}.mini.webp'), 'WEBP', quality=75)
    with open(os.path.join(out, 'maps', f'{map_id}.json'), 'w') as f:
        json.dump(doc, f, separators=(',', ':'))
    missing = sum(1 for v in textures if not sizes.get(v))
    print(f'map {map_id}: {d["width"]}x{d["height"]} cellules, {len(textures)} textures '
          f'({missing} illisibles), {len(out_sprites)} sprites')


def export_tnpc(client, root, out, lookface):
    """PNJ « de décor » (ini/terrainnpc.ini : portes, poteau de guerre de guilde…) : sprites relatifs à la case du PNJ
    et cases bloquées, pour que le client les pose sur la carte à leur apparition."""
    ini = parse_ini(client.read('ini/terrainnpc.ini') or b'')
    sec = ini.get(f'npctype{lookface // 10}') or {}
    scene_path = sec.get(f'dir{lookface % 10}') or sec.get('dir0')
    raw = client.read(scene_path.replace('\\', '/')) if scene_path else None
    if not raw:
        sys.exit(f'PNJ de décor {lookface} introuvable')
    ani_cache, sprites, cells, textures = {}, [], [], set()
    for part in parse_scene(raw):
        if part['ani'] not in ani_cache:
            r = client.read(part['ani'])
            ani_cache[part['ani']] = parse_ini(r) if r else {}
        fr = [f[:-4] + '.dds' if f.lower().endswith('.msk') else f for f in ani_frames(ani_cache[part['ani']], part['section'])
              if f.lower().endswith(('.dds', '.tga', '.bmp', '.msk'))]
        x, y = part['sx'], part['sy']
        if fr:
            sprites.append(dict(f=fr, x=(x - y) * 32 + part['ox'], y=(x + y) * 16 + part['oy'], d=x + y, i=max(part['interval'], 1)))
            textures.update(fr)
        w, h = part['w'], part['h']
        for cy in range(h):
            for cx in range(w):
                if part['cells'][cy * w + cx][0] != 0:
                    cells.append([x + cx - w, y + cy - h])
    os.makedirs(os.path.join(out, 'tex'), exist_ok=True)
    jobs = [(v, os.path.join(out, 'tex', tex_id(v) + '.webp')) for v in sorted(textures)]
    _init(root)
    sizes = {v: _convert(j)[1] for v, j in zip(sorted(textures), jobs)}
    doc = dict(id=lookface, cells=cells, sprites=[dict(f=[tex_id(f) for f in s['f'] if sizes.get(f)], x=round(s['x']), y=round(s['y']),
               w=sizes[s['f'][0]][0], h=sizes[s['f'][0]][1], d=s['d'], i=s['i']) for s in sprites if sizes.get(s['f'][0])])
    os.makedirs(os.path.join(out, 'maps', 'tnpc'), exist_ok=True)
    with open(os.path.join(out, 'maps', 'tnpc', f'{lookface}.json'), 'w') as f:
        json.dump(doc, f, separators=(',', ':'))
    print(f'tnpc {lookface}: {len(doc["sprites"])} sprites, {len(cells)} cases')


if __name__ == '__main__':
    root, out = sys.argv[1], sys.argv[2]
    client = Client(root)
    if sys.argv[3] == 'tnpc':
        export_tnpc(client, root, out, int(sys.argv[4]))
        sys.exit(0)
    for mid in sys.argv[3:]:
        export(client, root, out, int(mid))
