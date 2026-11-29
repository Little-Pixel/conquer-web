"""Copy client sounds (lower-cased names) and export music regions / action sounds.

Usage: python3 export_sound.py <client_dir> <out_public_dir>
"""
import json
import os
import shutil
import sys

sys.path.insert(0, os.path.dirname(__file__))
from coassets import Client  # noqa: E402

root, out = sys.argv[1], sys.argv[2]
client = Client(root)
src = client._loose('sound')
src = os.path.dirname(src) if src else os.path.join(root, 'sound')
for d in os.listdir(root):
    if d.lower() == 'sound':
        src = os.path.join(root, d)
dst = os.path.join(out, 'sound')
os.makedirs(dst, exist_ok=True)
n = 0
for name in os.listdir(src):
    if name.lower().endswith(('.wav', '.mp3', '.ogg')):
        shutil.copyfile(os.path.join(src, name), os.path.join(dst, name.lower()))
        n += 1
# Client récent (_overlay) : sons des compétences Moine/Pirate absents du 5187.
osrc = client.overlay._loose('sound') if client.overlay else None
osrc = osrc and os.path.dirname(osrc)
for d in (os.listdir(client.overlay.root) if client.overlay else []):
    if d.lower() == 'sound':
        osrc = os.path.join(client.overlay.root, d)
if osrc:
    for name in os.listdir(osrc):
        if name.lower().endswith(('.wav', '.mp3', '.ogg')) and not os.path.exists(os.path.join(dst, name.lower())):
            shutil.copyfile(os.path.join(osrc, name), os.path.join(dst, name.lower()))
            n += 1


def lines(path):
    data = client.read(path) or b''
    return data.decode('latin1', 'replace').splitlines()


regions, cur = [], None
for line in lines('ini/MusicRegion.ini'):
    line = line.strip()
    if line.startswith('['):
        cur = {}
        regions.append(cur)
    elif '=' in line and cur is not None:
        k, v = line.split('=', 1)
        cur.setdefault(k.strip().lower(), v.strip())
music = []
for r in regions:
    try:
        tracks = [r[f'music{i}'].lower().replace('\\', '/') for i in range(int(r.get('amount', 0))) if f'music{i}' in r]
        if tracks:
            music.append({'map': int(r['mapid']), 'x': int(r['bound_x']), 'y': int(r['bound_y']),
                          'w': int(r['bound_cx']), 'h': int(r['bound_cy']), 'tracks': tracks})
    except (KeyError, ValueError):
        pass

actions = {}
for line in lines('ini/ActionSound.ini'):
    if '=' in line and not line.startswith(('//', ';')):
        k, v = line.split('=', 1)
        actions[k.strip()] = v.strip().lower().replace('\\', '/')

with open(os.path.join(dst, 'sounds.json'), 'w') as f:
    json.dump({'music': music, 'actions': actions}, f, separators=(',', ':'))
print(n, 'sons copiés,', len(music), 'zones de musique,', len(actions), 'sons d\'action')
