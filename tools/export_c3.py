"""Convert Conquer C3 models / motions / textures to compact JSON + WebP.

Usage:
  python3 export_c3.py <client_dir> <out_public_dir> obj <3dobj id>
  python3 export_c3.py <client_dir> <out_public_dir> mot <3dmotion key>
  python3 export_c3.py <client_dir> <out_public_dir> tex <3dtexture id>
  python3 export_c3.py <client_dir> <out_public_dir> catalogs

C3 layout ported from the Preservation CO client (Apache-2.0).
Binary arrays are stored as base64 little-endian typed arrays.
"""
import base64
import io
import re
import json
import math
import os
import struct
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from coassets import Client, parse_ini, OVERLAY_ID  # noqa: E402


def b64(fmt, values):
    return base64.b64encode(struct.pack('<%d%s' % (len(values), fmt), *values)).decode()


def sized_string(b, o):
    (n,) = struct.unpack_from('<I', b, o)
    return b[o + 4:o + 4 + n].decode('latin1'), o + 4 + n


def parse_mesh(tag, b):
    o = 0
    name, o = sized_string(b, o)
    blend, nopaque, nalpha = struct.unpack_from('<III', b, o); o += 12
    morph = 4 if tag == b'PHY ' else 1
    extra = {b'PHY3': 12, b'PHY5': 20}.get(tag, 0)
    pos, uv, bone = [], [], []
    for _ in range(nopaque + nalpha):
        x, y, z = struct.unpack_from('<fff', b, o); o += 12 * morph
        u, v = struct.unpack_from('<ff', b, o); o += 8
        o += 4  # colour
        b0, b1, w0, w1 = struct.unpack_from('<IIff', b, o); o += 16 + extra
        pos += [x, y, z]
        uv += [u, v]
        bone.append(b0 if w0 > 0 else (b1 if w1 > 0 else -1))
    tri_o, tri_a = struct.unpack_from('<II', b, o); o += 8
    idx = list(struct.unpack_from('<%dH' % (3 * (tri_o + tri_a)), b, o)); o += 6 * (tri_o + tri_a)
    tex, o = sized_string(b, o)
    o += 24  # bounds
    matrix = list(struct.unpack_from('<16f', b, o)); o += 64
    out = dict(name=name, texture=tex, pos=b64('f', pos), uv=b64('f', uv), bone=b64('h', bone),
               idx=b64('H', idx), alphaStart=3 * tri_o, matrix=matrix, vertices=nopaque + nalpha)
    # Clés d'animation du maillage (effets) : planche de texture (texRow × texRow), transparence, affichage,
    # changement d'image de la planche, défilement des UV (STEP). Clé = {image, alpha float, affiché, n° d'image}.
    try:
        (tex_row,) = struct.unpack_from('<I', b, o); o += 4
        keys = []
        for field in ('f', 'I', 'I'):
            (n,) = struct.unpack_from('<I', b, o); o += 4
            lst = []
            for i in range(n):
                fr = struct.unpack_from('<I', b, o + 16 * i)[0]
                at = {0: 4, 1: 8, 2: 12}[len(keys)]
                v = struct.unpack_from('<' + field, b, o + 16 * i + at)[0]
                lst.append([fr, round(v, 4) if field == 'f' else v])
            o += 16 * n
            keys.append(lst)
        step = [0, 0]
        if b[o:o + 4] == b'STEP':
            step = [round(v, 5) for v in struct.unpack_from('<2f', b, o + 4)]
        if tex_row > 1:
            out['texRow'] = tex_row
        if keys[0]:
            out['alphaKeys'] = keys[0]
        if keys[1]:
            out['drawKeys'] = keys[1]
        if keys[2]:
            out['texKeys'] = keys[2]
        if step != [0, 0]:
            out['step'] = step
    except struct.error:
        pass
    return out


def quat_matrix(q, t):
    x, y, z, w = q
    xx, yy, zz, xy, zw, zx, yw, yz, xw = x * x, y * y, z * z, x * y, z * w, z * x, y * w, y * z, x * w
    return [1 - 2 * (yy + zz), 2 * (xy + zw), 2 * (zx - yw), 0,
            2 * (xy - zw), 1 - 2 * (zz + xx), 2 * (yz + xw), 0,
            2 * (zx + yw), 2 * (yz - xw), 1 - 2 * (yy + xx), 0,
            t[0], t[1], t[2], 1]


def parse_motion(b):
    o = 0
    bones, frames = struct.unpack_from('<II', b, o); o += 8
    marker = b[o:o + 4]
    keys = []  # (frame, [16*bones])
    if marker == b'KKEY':
        o += 4
        (n,) = struct.unpack_from('<I', b, o); o += 4
        for _ in range(n):
            (f,) = struct.unpack_from('<I', b, o); o += 4
            keys.append((f, list(struct.unpack_from('<%df' % (16 * bones), b, o)))); o += 64 * bones
    elif marker == b'ZKEY':
        o += 4
        (n,) = struct.unpack_from('<I', b, o); o += 4
        for _ in range(n):
            (f,) = struct.unpack_from('<H', b, o); o += 2
            ms = []
            for _ in range(bones):
                v = struct.unpack_from('<7f', b, o); o += 28
                ms += quat_matrix(v[:4], v[4:])
            keys.append((f, ms))
    elif marker == b'XKEY':
        o += 4
        (n,) = struct.unpack_from('<I', b, o); o += 4
        for _ in range(n):
            (f,) = struct.unpack_from('<H', b, o); o += 2
            ms = []
            for _ in range(bones):
                v = struct.unpack_from('<12f', b, o); o += 48
                ms += [v[0], v[1], v[2], 0, v[3], v[4], v[5], 0, v[6], v[7], v[8], 0, v[9], v[10], v[11], 1]
            keys.append((f, ms))
    else:
        per_frame = [[] for _ in range(frames)]
        for _ in range(bones):
            for f in range(frames):
                per_frame[f] += list(struct.unpack_from('<16f', b, o)); o += 64
        keys = list(enumerate(per_frame))
    return dict(bones=bones, frames=frames, keyFrames=[k[0] for k in keys],
                matrices=b64('f', [v for k in keys for v in k[1]]))


def parse_ptcl(b):
    """Système de particules C3 (PTCL) : nom, texture, puis par image : nombre, positions, âges, tailles, matrice."""
    o = 0
    for _ in range(2):
        (n,) = struct.unpack_from('<I', b, o); o += 4 + n
    grid, maxn, frames = struct.unpack_from('<III', b, o); o += 12   # grid : texture découpée en grid × grid images
    out = []
    for _ in range(frames):
        if o + 4 > len(b):
            break
        (n,) = struct.unpack_from('<I', b, o)
        if n == 0:                       # image vide : 4 octets seulement, pas de matrice
            o += 4
            out.append(dict(n=0, pos='', age='', size='', m=[]))
            continue
        if n > maxn or o + 4 + n * 20 + 64 > len(b):
            break
        o += 4
        pos = struct.unpack_from(f'<{n * 3}f', b, o); o += n * 12
        age = struct.unpack_from(f'<{n}f', b, o); o += n * 4
        size = struct.unpack_from(f'<{n}f', b, o); o += n * 4
        m = struct.unpack_from('<16f', b, o); o += 64
        out.append(dict(n=n, pos=b64('f', pos), age=b64('f', age), size=b64('f', size), m=[round(x, 4) for x in m]))
    return dict(max=maxn, grid=max(1, min(16, grid)), frames=out)


def parse_ptc3(b):
    """Particules du client récent (PTC3) : comme PTCL, avec un en-tête de 62 octets (u32 découpage de la texture,
    réglages, u32 max, u32 images) et, dans chaque image, l'identifiant u16 de chaque particule avant ses positions."""
    o = 0
    for _ in range(2):
        (n,) = struct.unpack_from('<I', b, o); o += 4 + n
    (grid,) = struct.unpack_from('<I', b, o)
    maxn, frames = struct.unpack_from('<II', b, o + 54); o += 62
    out = []
    for _ in range(frames):
        if o + 4 > len(b):
            break
        (n,) = struct.unpack_from('<I', b, o); o += 4
        if n == 0:
            out.append(dict(n=0, pos='', age='', size='', m=[]))
            continue
        if n > maxn or o + n * 22 + 64 > len(b):
            break
        o += 2 * n
        pos = struct.unpack_from(f'<{n * 3}f', b, o); o += n * 12
        age = struct.unpack_from(f'<{n}f', b, o); o += n * 4
        size = struct.unpack_from(f'<{n}f', b, o); o += n * 4
        size = [v * 2 for v in size]   # PTC3 : demi-taille (rayon), contre une taille pleine dans PTCL
        m = struct.unpack_from('<16f', b, o); o += 64
        out.append(dict(n=n, pos=b64('f', pos), age=b64('f', age), size=b64('f', size), m=[round(x, 4) for x in m]))
    return dict(max=maxn, grid=max(1, min(16, grid)), frames=out)


def parse_shap(b):
    """Traînée (SHAP) : une ligne de points (souvent 2 : base et pointe de la lame) dont le moteur garde les
    dernières positions (segment) pour dessiner un ruban derrière l'arme."""
    o = 0
    _, o = sized_string(b, o)
    (nl,) = struct.unpack_from('<I', b, o); o += 4
    lines = []
    for _ in range(nl):
        (nv,) = struct.unpack_from('<I', b, o); o += 4
        lines.append([round(v, 3) for v in struct.unpack_from(f'<{nv * 3}f', b, o)]); o += 12 * nv
    _, o = sized_string(b, o)
    (seg,) = struct.unpack_from('<I', b, o)
    return dict(lines=lines, seg=max(2, min(40, seg)))


def parse_smot(b):
    (n,) = struct.unpack_from('<I', b, 0)
    return dict(bones=1, frames=n, keyFrames=list(range(n)), matrices=b64('f', struct.unpack_from(f'<{16 * n}f', b, 4)))


def parse_c3(b, particles=None, shapes=None):
    assert b[:11] == b'MAXFILE C3 ', 'not a C3 file'
    o, meshes, motions = 16, [], []
    while o + 8 <= len(b):
        tag = b[o:o + 4]
        (n,) = struct.unpack_from('<I', b, o + 4)
        chunk = b[o + 8:o + 8 + n]
        o += 8 + n
        if tag in (b'PHY ', b'PHY3', b'PHY4', b'PHY5'):
            meshes.append(parse_mesh(tag, chunk))
        elif tag == b'MOTI':
            motions.append(parse_motion(chunk))
        elif tag == b'PTCL' and particles is not None:
            try:
                particles.append(parse_ptcl(chunk))
            except struct.error:
                pass
        elif tag == b'PTC3' and particles is not None:
            try:
                particles.append(parse_ptc3(chunk))
            except struct.error:
                pass
        elif tag == b'SHAP' and shapes is not None:
            try:
                shapes.append(parse_shap(chunk))
            except struct.error:
                pass
        elif tag == b'SMOT' and shapes:
            shapes[-1]['motion'] = parse_smot(chunk)
    return meshes, motions


def id_catalog(client, name):
    out = {}
    for line in (client.read(name) or b'').decode('latin1').splitlines():
        if '=' in line:
            k, v = line.split('=', 1)
            k = k.strip()
            if k.isdigit():
                out[int(k)] = v.strip().replace('\\', '/')
    return out


def tq_decrypt(data, seed):
    """Chiffrement de fichiers TQ (ini/*.dat) : clé de 128 octets (LCG), XOR puis rotation à droite de i % 8 bits."""
    key, s = [], seed
    for _ in range(128):
        s = (s * 0x343FD + 0x269EC3) & 0xFFFFFFFF
        key.append(((s >> 16) & 0x7FFF) % 256)
    out = bytearray(len(data))
    for i, c in enumerate(data):
        x = c ^ key[i % 128]
        r = i % 8
        out[i] = ((x >> r) | (x << (8 - r))) & 0xFF
    return bytes(out)


def effects_catalog(client):
    """Effets 3D : définitions (3DEffect.ini), effets des sorts (MagicType.dat), impacts d'armes, auras d'équipement."""
    ini = parse_ini(client.read('ini/3DEffect.ini') or b'')
    num = lambda v, d=0: int(float(v)) if v not in (None, '') else d
    effects = {}
    for name, s in ini.items():
        parts = []
        for i in range(num(s.get('amount'), 0)):
            if s.get(f'effectid{i}'):
                parts.append([num(s.get(f'effectid{i}')), num(s.get(f'textureid{i}')),
                              num(s.get(f'asb{i}'), 5), num(s.get(f'adb{i}'), 6)])
        if parts:
            effects[name] = [num(s.get('delay')), num(s.get('looptime'), 1), num(s.get('frameinterval'), 33),
                             num(s.get('loopinterval')), num(s.get('offsetx')), num(s.get('offsety')), num(s.get('offsetz')), parts]
    # Effets « au sol » composés (ini/tme, ini/TerrainMagic) : plusieurs effets décalés dans l'espace et le temps.
    tme = {}
    for d in ('ini/tme', 'ini/TerrainMagic'):
        for fname in client.listdir(d):
            if not fname.lower().endswith('.tme'):
                continue
            raw = client.read(f'{d}/{fname}') or b''
            if len(raw) < 4:
                continue
            (n,) = struct.unpack_from('<I', raw, 0)
            recs = []
            for i in range(min(n, (len(raw) - 4) // 144)):
                o = 4 + i * 144
                nm = raw[o:o + 128].split(b'\0')[0].decode('latin1').lower()
                delay, _, x, y = struct.unpack_from('<4i', raw, o + 128)
                if nm in effects:
                    recs.append([nm, delay, x, y])
            key = fname[:-4].lower()
            # Un TME qui ne fait que rejouer l'effet du même nom sans décalage n'apporte rien.
            if recs and not (len(recs) == 1 and recs[0] == [key, 0, 0, 0] and key in effects):
                tme[key] = recs
    magic = {}
    raw = client.read('ini/MagicType.dat')
    if raw:
        for line in tq_decrypt(raw, 9527).decode('latin1').splitlines()[1:]:
            f = line.split(' ')
            if len(f) < 44 or not f[0].isdigit():
                continue
            pick = lambda v: v.lower() if v not in ('NULL', '0', '') and (v.lower() in effects or v.lower() in tme) else ''
            magic.setdefault(f[0], {})[f[7]] = [num(f[33]), pick(f[36]), pick(f[37]), pick(f[38]), pick(f[41]),
                                               f[42].replace('\\', '/') if f[42] != 'NULL' else '',
                                               # Effet composé tracé devant le lanceur (FastBlade « windblade4.tme », ScentSword…).
                                               pick(f[43][:-4] if f[43].lower().endswith('.tme') else f[43]) if len(f) > 43 else '']
    # Client récent (_overlay) : effets des compétences Moine/Pirate (ini/MagicEffect.ini) et effets 3D qui
    # manquent au 5187 ; leurs modèles et textures prennent des identifiants décalés (OVERLAY_ID).
    ov = client.overlay
    if ov:
        for name, e in ov.wdb().get('effects', {}).items():
            if name not in effects and e[7]:
                effects[name] = e[:7] + [[[OVERLAY_ID + p[0], OVERLAY_ID + p[1], p[2], p[3]] for p in e[7]]]
        first = {}
        for sec, d in sorted(parse_ini(ov.read('ini/MagicEffect.ini') or b'').items(), key=lambda kv: kv[0]):
            if not sec.isdigit():
                continue
            t, lv = str(int(sec) // 10), str(int(sec) % 10)
            if t in magic and t not in first:
                continue     # compétence déjà décrite par le 5187
            base = first.setdefault(t, d)
            g = lambda k: d.get(k) or base.get(k) or ''
            pick = lambda v: v.lower() if v and v.lower() in effects or v.lower() in tme else ''
            magic.setdefault(t, {})[lv] = [num(g('actofattacker')), pick(g('intoneeffect')), pick(g('role3deffectofattaker')),
                                           '', pick(g('role3deffectoftarget')), g('soundoftarget').replace('\\', '/').lower(),
                                           pick(re.sub(r'(?i)\.tme$', '', g('role3deffectofaffecttarget')))]
    weapon = parse_ini(client.read('ini/WeaponEffect.ini') or b'')
    hit = {k: v.get('hiteffect', '').lower() for k, v in weapon.items() if v.get('hiteffect', '').lower() in effects}
    aura, flash = {}, {}
    for line in (client.read('ini/Action3DEffect.ini') or b'').decode('latin1').splitlines():
        if '=' not in line:
            continue
        k, v = (x.strip() for x in line.split('=', 1))
        v = v.lower()
        if v == 'none' or v not in effects:
            continue
        p = k.split('.')
        if len(p) == 4 and p[0] == '999' and p[1] == '999':
            aura[f'{p[2]}.{p[3]}'] = v
        elif len(p) == 4 and p[0] == '999' and p[1] in ('401', '402', '403'):
            flash[f'{p[1]}.{p[2]}.{p[3]}'] = v
    # Client récent : auras des armes Moine/Pirate (chapelets 610, rapières 611, pistolets 612…), au format
    # « 999.9999.610.009=610009~80~80~80 ».
    if client.overlay:
        for line in (client.overlay.read('ini/Action3DEffect.ini') or b'').decode('latin1').splitlines():
            if '=' not in line:
                continue
            k, v = (x.strip() for x in line.split('=', 1))
            v = v.split('~')[0].lower()
            p = k.split('.')
            if len(p) == 4 and p[0] == '999' and p[1] in ('999', '9999') and v in effects:
                aura.setdefault(f'{p[2]}.{p[3]}', v)
    # Effets liés au sol pendant une action (poussière de course, éclaboussures, plumes…) : « <corps><action><terrain> ».
    ground = {}
    for k, v in parse_ini(client.read('ini/ActionMap3DEffect.ini') or b'').items():
        e = (v.get('effect') or '').lower()
        if len(k) == 9 and k.isdigit() and e in effects:
            ground[k] = [e, num(v.get('showtime')), num(v.get('direnable'))]
    # Effets d'état (ini/statuseffect.ini) : n° de bit du drapeau d'état → effet 3D joué en boucle sur le personnage.
    status = {}
    for line in (client.read('ini/statuseffect.ini') or b'').decode('latin1').splitlines():
        f = line.split()
        if len(f) >= 2 and re.fullmatch(r'[0-9A-Fa-f]+', f[0]) and f[1].lower() in effects:
            v = int(f[0], 16)
            if v and v & (v - 1) == 0:
                status[str(v.bit_length() - 1)] = f[1].lower()
    return dict(effects=effects, magic=magic, hit=hit, aura=aura, flash=flash, tme=tme, ground=ground, status=status)


def write_json(path, doc):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(doc, f, separators=(',', ':'))
    os.replace(tmp, path)


def mount_path(client, kind, key):
    """Montures (hors des catalogues .ini, décrites par mounttype.dat chiffré) : clés synthétiques.
    obj 8010000 = cheval, 80100xx = selles ; tex 801xx00 = robes du cheval ; mot 8010000000 + action = cheval,
    (1000 + corps) * 1e6 + arme * 1000 + action = cavalier (c3/1001…1004)."""
    cands = []
    if kind == 'obj' and key == 8010000:
        cands = ['c3/Mount/801/8010000.C3']
    elif kind == 'obj' and 8010001 <= key < 8010100:
        cands = [f'c3/MountSaddle/801/{key}.C3']
    elif kind == 'tex' and 8010000 <= key < 8020000:
        cands = [f'c3/Mount/801/{key}.dds', f'c3/MountSaddle/801/{key}.dds']
    elif kind == 'mot' and 8010000000 <= key < 8010001000:
        cands = [f'c3/Mount/801/{key % 1000}.C3']
    elif kind == 'mot' and 1001000000 <= key < 1005000000:
        b, w, a = key // 1000000, key // 1000 % 1000, key % 1000
        cands = [f'c3/{b}/{w:03d}/{a}.C3', f'c3/{b}/{w:03d}/{a}.c3']
    elif kind == 'mot' and key // 1000000 in (98, 99):
        # Fantômes (transformation 98/99 à la mort) : seulement attente (100) et marche (110) dans c3/ghost/0xx/.
        a = key % 1000
        a = 110 if a in (110, 111, 120, 121) else 100
        cands = [f'c3/ghost/{key // 1000000:03d}/{a}.c3', f'c3/ghost/{key // 1000000:03d}/{a}.C3']
    for c in cands:
        data = client.read(c)
        if data:
            return data
    return None


# Classes Moine/Pirate : objets et animations pris dans le client _overlay (5611), absents du 5187.
OVERLAY_ITEMS = {'armor': (136, 139), 'armet': (143, 144, 145), 'weapon': (610, 611, 612)}
# Objets propres au serveur dont l'icône reprend celle d'un objet existant : sacs de CPs (729000-729009).
ICON_ALIAS = dict(zip(range(729000, 729010), (721016, 721017, 721018, 720372, 720295, 720374, 720160, 711582, 720575, 720955)))
OVERLAY_MOTION_WEAPONS = (610, 674, 675)   # dossiers c3/<corps>/<arme>/ propres au client récent (prioritaires)
# Gestes de compétences du client récent rangés avec les anciens (mains nues : 918-922 du Moine).
OVERLAY_MOTION_FILL = {0: range(900, 1000)}


def overlay_catalogs(client, cat):
    ov = client.overlay
    if not ov:
        return
    w = ov.wdb()
    for name, types in OVERLAY_ITEMS.items():
        for k, parts in w.get(name, {}).items():
            t = k // 1000 if name == 'weapon' else k // 1000 % 1000
            if t in types and k < 10_000_000 and str(k) not in cat[name]:
                cat[name][str(k)] = [OVERLAY_ID + parts[0][0], OVERLAY_ID + parts[0][1]]
    have = set(cat['motions'])
    todo = [(wt, range(1000)) for wt in OVERLAY_MOTION_WEAPONS] + list(OVERLAY_MOTION_FILL.items())
    for b in range(1, 5):
        for wt, actions in todo:
            for a in actions:
                key = b * 1_000_000 + wt * 1000 + a
                if key not in have and ov.read(f'c3/{b:04d}/{wt:03d}/{a}.c3'):
                    cat['motions'].append(key)
                    have.add(key)
    cat['motions'].sort()


def overlay_path(client, kind, key):
    """Modèle/texture du client _overlay (identifiants ≥ OVERLAY_ID), sinon animation par convention c3/<corps>/<arme>/<action>.c3."""
    ov = client.overlay
    if not ov:
        return None
    if kind in ('obj', 'tex') and key >= OVERLAY_ID:
        path = ov.wdb().get(kind, {}).get(key - OVERLAY_ID)
        return ov.read(path) if path else None
    w, a = key // 1000 % 1000, key % 1000
    if kind == 'mot' and key < 1_000_000_000 and (w in OVERLAY_MOTION_WEAPONS or (w in OVERLAY_MOTION_FILL and a in OVERLAY_MOTION_FILL[w])):
        return ov.read(f'c3/{key // 1_000_000:04d}/{w:03d}/{a}.c3')
    return None


def main():
    root, out, kind = sys.argv[1], sys.argv[2], sys.argv[3]
    client = Client(root)
    if kind == 'catalogs':
        cat = {}
        for name in ('armor', 'armet', 'weapon', 'misc'):
            ini = parse_ini(client.read(f'ini/{name}.ini') or b'')
            cat[name] = {k: [int(v.get('mesh0', 0) or 0), int(v.get('texture0', 0) or 0)]
                         for k, v in ini.items() if k.isdigit()}
        cat['motions'] = sorted(id_catalog(client, 'ini/3dmotion.ini'))
        overlay_catalogs(client, cat)
        npc = parse_ini(client.read('ini/npc.ini') or b'')
        cat['npc'] = {k[7:]: [int(v.get('simpleobjid', 0) or 0), int(v.get('standbymotion', 0) or 0)]
                      for k, v in npc.items() if k.startswith('npctype') and k[7:].isdigit()}
        simple = parse_ini(client.read('ini/3DSimpleObj.ini') or b'')
        cat['simple'] = {k[9:]: [[int(v.get(f'part{i}', 0) or 0), int(v.get(f'texture{i}', 0) or 0)]
                                 for i in range(int(v.get('partamount', 1) or 1))]
                         for k, v in simple.items() if k.startswith('objidtype') and k[9:].isdigit()}
        cat['objects'] = sorted(id_catalog(client, 'ini/3dobj.ini'))
        # Apparence des PNJ dynamiques selon leur vie (ini/npcex.ini, ex. poteau de guerre de guilde → cristal).
        ex = parse_ini(client.read('ini/npcex.ini') or b'')
        cat['npcex'] = {k[7:]: sorted(([int(v.get(f'var{i}', 0) or 0), int(v.get(f'look{i}', 0) or 0)] for i in range(int(v.get('amount', 0) or 0))), reverse=True)
                        for k, v in ex.items() if k.startswith('npctype') and k[7:].isdigit()}
        # PNJ « habillés » du client récent (ini/NpcX.ini, ex. Head Abbot, Pirate Lord) : un corps de joueur avec casque,
        # armure et armes, désignés par lookface // 10. Les corps spéciaux (Look ≥ 100) ont leur propre armure et
        # reprennent les animations d'un corps de joueur (ini/BodyMotionTrans.ini).
        ovr = lambda f: client.read(f) or (client.overlay.read(f) if client.overlay else None) or b''
        npcx = parse_ini(ovr('ini/npcx.ini'))
        num = lambda v, k: int(v.get(k, 0) or 0)
        cat['npcx'] = {k: [num(v, 'look'), num(v, 'hair'), num(v, 'armet'), num(v, 'armor'), num(v, 'rweapon'), num(v, 'lweapon'), num(v, 'scale') or 100]
                       for k, v in npcx.items() if k.isdigit()}
        trans = {}
        for line in ovr('ini/bodymotiontrans.ini').decode('latin1').splitlines():
            a = line.split()
            if len(a) == 2 and a[0].isdigit() and a[1].isdigit():
                trans[int(a[0])] = int(a[1])
        cat['bodymotion'] = {}
        w = client.overlay.wdb() if client.overlay else {}
        for look, *_ in cat['npcx'].values():
            if look >= 100:
                cat['bodymotion'][str(look)] = trans.get(look, 1)
                key = look * 1_000_000
                if str(key) not in cat['armor'] and key in w.get('armor', {}):
                    m, t = w['armor'][key][0]
                    cat['armor'][str(key)] = [OVERLAY_ID + m, OVERLAY_ID + t]
        # Descriptions des compétences (bulles) : ini/MagicEffect.ini du client récent (« descex »), sinon MagicType.dat
        # du 5187 ; type → [texte par niveau]. Les passifs (« Passive skill… ») ne vont pas dans les raccourcis.
        desc = {}
        raw = client.read('ini/MagicType.dat')
        if raw:
            for line in tq_decrypt(raw, 9527).decode('latin1').splitlines()[1:]:
                f = line.split(' ')
                if len(f) > 35 and f[0].isdigit() and f[7].isdigit() and f[35] not in ('NULL', '0'):
                    desc.setdefault(f[0], {})[int(f[7])] = f[35].replace('~', ' ')
        for sec, d in parse_ini((client.overlay.read('ini/MagicEffect.ini') if client.overlay else None) or b'').items():
            if sec.isdigit() and d.get('descex'):
                desc.setdefault(str(int(sec) // 10), {})[int(sec) % 10] = d['descex'].replace('~', ' ').replace('`', "'")
        cat['magicdesc'] = {t: [lv.get(i) for i in range(max(lv) + 1)] for t, lv in desc.items()}
        timing = client.read('ini/Action.dat')
        (n,) = struct.unpack_from('<I', timing, 0)
        cat['actionInterval'] = {str(struct.unpack_from('<I', timing, 4 + i * 20 + 4)[0]):
                                 struct.unpack_from('<I', timing, 4 + i * 20 + 12)[0] for i in range(n)}
        write_json(os.path.join(out, 'c3', 'catalogs.json'), cat)
        print('catalogs ok')
        return
    if kind == 'effects':
        write_json(os.path.join(out, 'c3', 'effects.json'), effects_catalog(client))
        print('effets ok')
        return
    key = int(sys.argv[4])
    if kind == 'eff':
        if key >= OVERLAY_ID and client.overlay:
            path = id_catalog(client.overlay, 'ini/3DEffectObj.ini').get(key - OVERLAY_ID) or client.overlay.wdb().get('eff', {}).get(key - OVERLAY_ID)
            data = client.overlay.read(path) if path else None
        else:
            path = id_catalog(client, 'ini/3DEffectObj.ini').get(key)
            data = client.read(path) if path else None
        if not data:
            sys.exit(f'effet {key} introuvable')
        particles, shapes = [], []
        meshes, motions = parse_c3(data, particles, shapes)
        shapes = [x for x in shapes if x.get('motion') and x['lines']]
        write_json(os.path.join(out, 'c3', 'eff', f'{key}.json'),
                   dict(id=key, meshes=meshes, motions=motions, particles=particles, shapes=shapes))
        return
    if kind == 'obj':
        path = id_catalog(client, 'ini/3dobj.ini').get(key) if key < OVERLAY_ID else None
        data = (client.read(path) if path else None) or mount_path(client, 'obj', key) or overlay_path(client, 'obj', key)
        if not data:
            sys.exit(f'modèle {key} introuvable')
        meshes, motions = parse_c3(data)
        write_json(os.path.join(out, 'c3', 'obj', f'{key}.json'), dict(id=key, meshes=meshes, motions=motions))
    elif kind == 'mot':
        path = id_catalog(client, 'ini/3dmotion.ini').get(key)
        prio = key // 1000 % 1000 in OVERLAY_MOTION_WEAPONS
        data = ((overlay_path(client, 'mot', key) if prio else None) or (client.read(path) if path else None)
                or mount_path(client, 'mot', key) or overlay_path(client, 'mot', key))
        if not data:
            sys.exit(f'animation {key} introuvable')
        _, motions = parse_c3(data)
        write_json(os.path.join(out, 'c3', 'mot', f'{key}.json'), dict(id=key, motions=motions))
    elif kind == 'mapicon':
        # ani/MapItemIcon.Ani : [type] (ou [couleur+type] pour l'équipement) → une ou plusieurs images ; DragonBall et
        # Météore scintillent (9 images). Les images sont posées côte à côte, chacune dans un carré : le client en
        # déduit le nombre (largeur / hauteur) et les fait défiler.
        frames = []
        for src in (client, getattr(client, 'overlay', None)):
            ani = src and src.read('ani/MapItemIcon.Ani')
            if not ani:
                continue
            for p in ('', '3', '2', '4', '5', '6', '7', '8', '9'):
                i = ani.find(f'[{p}{key}]'.encode())
                if i < 0:
                    continue
                block = ani[i:ani.find(b'[', i + 1) if ani.find(b'[', i + 1) > 0 else len(ani)].decode('latin1')
                for f in re.findall(r'Frame\d+=([^\r\n]+)', block):
                    d = src.read(f.strip().replace('\\', '/'))
                    if d:
                        frames.append(Image.open(io.BytesIO(d)).convert('RGBA'))
                break
            if frames:
                break
        if not frames:
            for cand in (key, key // 10 * 10, key // 1000 * 1000):
                data = client.read(f'data/MapItemIcon/{cand}.dds')
                if data:
                    frames = [Image.open(io.BytesIO(data)).convert('RGBA')]
                    break
        if not frames:
            sys.exit(f'icône au sol {key} introuvable')
        side = max(max(f.width, f.height) for f in frames)
        im = Image.new('RGBA', (side * len(frames), side), (0, 0, 0, 0))
        for n, f in enumerate(frames):
            im.paste(f, (n * side + (side - f.width) // 2, (side - f.height) // 2))
        dst = os.path.join(out, 'mapicon', f'{key}.webp')
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst + '.tmp.webp', 'WEBP', quality=90)
        os.replace(dst + '.tmp.webp', dst)
    elif kind == 'icon':
        data = None
        out_key, key = key, ICON_ALIAS.get(key, key)
        # Objets des classes du client récent : ses icônes d'abord (le 5187 a parfois un fichier homonyme sans rapport).
        if client.overlay and key // 1000 in sum(OVERLAY_ITEMS.values(), ()):
            client = client.overlay
        # D'abord la table officielle ani/ItemMinIcon.Ani ([Item<type>] → Frame0), puis les variantes de couleur ;
        # objets absents du 5187 (cravache…) : la table du client récent.
        for src in (client, getattr(client, 'overlay', None)):
            ani = (src.read('ani/ItemMinIcon.Ani') or b'') if src else b''
            # Armures/chapeaux teintables : entrée préfixée par la couleur ([Item3135003] = couleur par défaut 3).
            i = next((j for j in (ani.find(f'[Item{p}{key}]'.encode()) for p in ('', 3, 2, 4, 5, 6, 7, 8, 9)) if j >= 0), -1)
            if i >= 0:
                m = re.search(rb'Frame0=([^\r\n]+)', ani[i:i + 400])
                if m:
                    data = src.read(m.group(1).decode('latin1').strip().replace('\\', '/'))
            if data:
                break
        base, level = key // 1000 * 1000, (key // 10) % 10
        color = (key // 100) % 10 or 3
        cands = (key, key // 10 * 10, base + color * 100 + level * 10, base + 300 + level * 10, base + 300, base)
        if key // 1000 in (139, 144):
            # Manteaux et chapeaux du Pirate (client 5611) : chiffre de couleur en tête (3139010.dds).
            cands = (3_000_000 + key // 10 * 10, 3_000_000 + base) + cands
        for cand in cands:
            if data:
                break
            data = client.read(f'data/ItemMinIcon/{cand}.dds')
            if data:
                break
        if not data:
            sys.exit(f'icône {key} introuvable')
        im = Image.open(io.BytesIO(data)).convert('RGBA')
        dst = os.path.join(out, 'icon', f'{out_key}.webp')
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst + '.tmp.webp', 'WEBP', quality=90)
        os.replace(dst + '.tmp.webp', dst)
    elif kind == 'tex':
        path = id_catalog(client, 'ini/3dtexture.ini').get(key) if key < OVERLAY_ID else None
        data = (client.read(path) if path else None) or mount_path(client, 'tex', key) or overlay_path(client, 'tex', key)
        if not data:
            sys.exit(f'texture {key} introuvable')
        im = Image.open(io.BytesIO(data)).convert('RGBA')
        dst = os.path.join(out, 'c3', 'tex', f'{key}.webp')
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst + '.tmp.webp', 'WEBP', quality=90)
        os.replace(dst + '.tmp.webp', dst)
    print('ok')


if __name__ == '__main__':
    main()
