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
from coassets import Client, parse_ini  # noqa: E402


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
    return dict(name=name, texture=tex, pos=b64('f', pos), uv=b64('f', uv), bone=b64('h', bone),
                idx=b64('H', idx), alphaStart=3 * tri_o, matrix=matrix, vertices=nopaque + nalpha)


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


def parse_c3(b):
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


def write_json(path, doc):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(doc, f, separators=(',', ':'))
    os.replace(tmp, path)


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
        npc = parse_ini(client.read('ini/npc.ini') or b'')
        cat['npc'] = {k[7:]: [int(v.get('simpleobjid', 0) or 0), int(v.get('standbymotion', 0) or 0)]
                      for k, v in npc.items() if k.startswith('npctype') and k[7:].isdigit()}
        simple = parse_ini(client.read('ini/3DSimpleObj.ini') or b'')
        cat['simple'] = {k[9:]: [[int(v.get(f'part{i}', 0) or 0), int(v.get(f'texture{i}', 0) or 0)]
                                 for i in range(int(v.get('partamount', 1) or 1))]
                         for k, v in simple.items() if k.startswith('objidtype') and k[9:].isdigit()}
        cat['objects'] = sorted(id_catalog(client, 'ini/3dobj.ini'))
        timing = client.read('ini/Action.dat')
        (n,) = struct.unpack_from('<I', timing, 0)
        cat['actionInterval'] = {str(struct.unpack_from('<I', timing, 4 + i * 20 + 4)[0]):
                                 struct.unpack_from('<I', timing, 4 + i * 20 + 12)[0] for i in range(n)}
        write_json(os.path.join(out, 'c3', 'catalogs.json'), cat)
        print('catalogs ok')
        return
    key = int(sys.argv[4])
    if kind == 'obj':
        path = id_catalog(client, 'ini/3dobj.ini').get(key)
        data = client.read(path) if path else None
        if not data:
            sys.exit(f'modèle {key} introuvable')
        meshes, motions = parse_c3(data)
        write_json(os.path.join(out, 'c3', 'obj', f'{key}.json'), dict(id=key, meshes=meshes, motions=motions))
    elif kind == 'mot':
        path = id_catalog(client, 'ini/3dmotion.ini').get(key)
        data = client.read(path) if path else None
        if not data:
            sys.exit(f'animation {key} introuvable')
        _, motions = parse_c3(data)
        write_json(os.path.join(out, 'c3', 'mot', f'{key}.json'), dict(id=key, motions=motions))
    elif kind == 'mapicon':
        data = None
        for cand in (key, key // 10 * 10, key // 1000 * 1000):
            data = client.read(f'data/MapItemIcon/{cand}.dds')
            if data:
                break
        if not data:
            sys.exit(f'icône au sol {key} introuvable')
        im = Image.open(io.BytesIO(data)).convert('RGBA')
        dst = os.path.join(out, 'mapicon', f'{key}.webp')
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst + '.tmp.webp', 'WEBP', quality=90)
        os.replace(dst + '.tmp.webp', dst)
    elif kind == 'icon':
        data = None
        # D'abord la table officielle ani/ItemMinIcon.Ani ([Item<type>] → Frame0), puis les variantes de couleur.
        ani = client.read('ani/ItemMinIcon.Ani') or b''
        i = ani.find(f'[Item{key}]'.encode())
        if i >= 0:
            m = re.search(rb'Frame0=([^\r\n]+)', ani[i:i + 400])
            if m:
                data = client.read(m.group(1).decode('latin1').strip().replace('\\', '/'))
        base, level = key // 1000 * 1000, (key // 10) % 10
        color = (key // 100) % 10 or 3
        for cand in (key, key // 10 * 10, base + color * 100 + level * 10, base + 300 + level * 10, base + 300, base):
            if data:
                break
            data = client.read(f'data/ItemMinIcon/{cand}.dds')
            if data:
                break
        if not data:
            sys.exit(f'icône {key} introuvable')
        im = Image.open(io.BytesIO(data)).convert('RGBA')
        dst = os.path.join(out, 'icon', f'{key}.webp')
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst + '.tmp.webp', 'WEBP', quality=90)
        os.replace(dst + '.tmp.webp', dst)
    elif kind == 'tex':
        path = id_catalog(client, 'ini/3dtexture.ini').get(key)
        data = client.read(path) if path else None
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
