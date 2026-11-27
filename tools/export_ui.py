#!/usr/bin/env python3
"""Export de l'interface classique de Conquer (barre principale, boutons, icônes de compétences) en WebP.

Usage : export_ui.py <dossier du client> <dossier public>
Sortie : <public>/ui/<nom>.webp et <public>/ui/skill/<type>.webp
"""
import io
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from coassets import Client, parse_ini, ani_frames  # noqa: E402

client = Client(sys.argv[1])
out = os.path.join(sys.argv[2], 'ui')
os.makedirs(os.path.join(out, 'skill'), exist_ok=True)


def save(vpath, name):
    data = client.read(vpath)
    if not data:
        return False
    try:
        im = Image.open(io.BytesIO(data)).convert('RGBA')
    except Exception:
        return False
    im.save(os.path.join(out, name + '.webp'), lossless=True)
    return True


control = parse_ini(client.read('ani/Control.Ani'))
sections = ['Dialog4'] + [f'Button4{i}' for i in range(13)] + ['Button4', 'Check40', 'Check42', 'Check43', 'Check46'] \
    + [f'Progress4{i}' for i in range(7)]
n = 0
for sec in sections:
    for vpath in ani_frames(control, sec):
        n += save(vpath, os.path.splitext(os.path.basename(vpath))[0])

for name in ('DialogMpcGoods', 'DialogQuery', 'DialogFuse', 'DialogImprove'):
    n += save(f'data/main/{name}.dds', name)
os.makedirs(os.path.join(out, 'num'), exist_ok=True)
for d in range(10):
    n += save(f'data/pic/Num/{d}.dds', f'num/{d}')

magic = parse_ini(client.read('ani/Magic.Ani'))
s = 0
for sec in magic:
    if sec.startswith('magicskilltype'):
        frames = ani_frames(magic, sec)
        if frames and save(frames[0], 'skill/' + sec[len('magicskilltype'):]):
            s += 1
print(f'interface : {n} images, {s} icônes de compétences')
