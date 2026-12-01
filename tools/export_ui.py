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
os.makedirs(os.path.join(out, 'buff'), exist_ok=True)


def save(vpath, name, crop=False):
    data = client.read(vpath)
    if not data:
        return False
    try:
        im = Image.open(io.BytesIO(data)).convert('RGBA')
    except Exception:
        return False
    if crop:   # texture 64×64 dont l'icône n'occupe que le coin 50×50 : recadrée pour remplir les cases
        box = im.split()[-1].getbbox()
        if box:
            im = im.crop((0, 0, box[2], box[3]))
    im.save(os.path.join(out, name + '.webp'), lossless=True)
    return True


control = parse_ini(client.read('ani/Control.Ani'))
sections = ['Dialog4'] + [f'Button4{i}' for i in range(13)] + ['Button4', 'Check40', 'Check42', 'Check43', 'Check46'] \
    + [f'Progress4{i}' for i in range(7)]
n = 0
for sec in sections:
    for vpath in ani_frames(control, sec):
        n += save(vpath, os.path.splitext(os.path.basename(vpath))[0])

for name in ('DialogMpcGoods', 'DialogQuery', 'DialogFuse', 'DialogImprove', 'DialogQuery_Role', 'DialogQuery_Mission', 'DialogSetup', 'DialogTask',
             'DialogQuery_Weapon', 'DialogQuery_Role_More', 'DialogEmbed', 'DialogMpcBooth'):
    n += save(f'data/main/{name}.dds', name)
# Fiche du personnage : orbes d'onglets (statut, équipement, armes, compétences), filtres et flèches des listes.
for sec in ('Check61', 'Check63', 'Check64', 'Check65', 'Button200', 'Button201', 'Button202', 'Button203', 'Button204', 'Button41'):
    for vpath in ani_frames(control, sec):
        n += save(vpath, os.path.splitext(os.path.basename(vpath))[0])
# Icônes des types d'armes (maîtrise) : ui/weapon/<sous-type>.webp
os.makedirs(os.path.join(out, 'weapon'), exist_ok=True)
# Client récent (_overlay) : éléments d'interface du 5611 repris tels quels dans ui/x/<section>.webp
# (barre de vie des boss, achat en lot…), recadrés sur leur partie visible.
X_SECTIONS = ('boss_showbossbbg', 'boss_bossbloodbg', 'boss_bossbloodpic', 'boss_bossbloodsbg', 'boss_bossbloodspic',
              'boss_bloodlightpic', 'batchbuybg', 'batchbuy02', 'batchbuy05', 'batchbuy10', 'batchbuymax',
              'batchbuy_racepoint', 'batchbuy_cancel', 'batchbuy1')
if client.overlay:
    xctl = parse_ini(client.overlay.read('ani/Control.Ani') or b'')
    os.makedirs(os.path.join(out, 'x'), exist_ok=True)
    for sec in X_SECTIONS:
        for i, vpath in enumerate(ani_frames(xctl, sec)[:2]):
            data = client.overlay.read(vpath)
            if not data:
                continue
            im = Image.open(io.BytesIO(data)).convert('RGBA')
            box = im.split()[-1].getbbox()
            if box:
                im = im.crop(box)
            im.save(os.path.join(out, 'x', sec + ('' if i == 0 else '_on') + '.webp'), lossless=True)
            n += 1
    # Silhouettes des cases vides du panneau d'équipement 5611 (DialogQuery1BG) : éventail, tour, cravache, monture.
    data = client.overlay.read('data/main/DialogQuery1BG.dds')
    if data:
        im = Image.open(io.BytesIO(data)).convert('RGBA')
        for name, (x, y) in {'eq_fan': (8, 308), 'eq_tower': (56, 308), 'eq_crop': (106, 308), 'eq_steed': (8, 205)}.items():
            im.crop((x, y, x + 40, y + 40)).save(os.path.join(out, 'x', name + '.webp'), lossless=True)
            n += 1

# Client récent (_overlay) : armes du Moine et du Pirate (610, 611, 612) absentes du 5187.
over_control = parse_ini(client.overlay.read('ani/Control.Ani') or b'') if client.overlay else {}
for ani in (control, {k: v for k, v in over_control.items() if k not in control}):
    for sec in ani:
        if sec.lower().startswith('weapon') and sec[6:].isdigit():
            for vpath in ani_frames(ani, sec)[:1]:
                n += save(vpath, 'weapon/' + sec[6:], crop=True)
os.makedirs(os.path.join(out, 'num'), exist_ok=True)
for d in range(10):
    n += save(f'data/pic/Num/{d}.dds', f'num/{d}')
n += save('data/pic/ko/ko.dds', 'ko')
# Icônes d'état en haut à gauche (comme le client) : bénédiction, double expérience, noblesse (médaille + nom du rang).
n += save('data/main/bless.dds', 'buff/bless', crop=True)
n += save('data/interface/flower/girlflower1.dds', 'buff/rose', crop=True)        # fleurs (client récent)
n += save('data/interface/flower/boyflower1.dds', 'buff/rose_boy', crop=True)
n += save('data/main/Relive01.dds', 'buff/relive')
n += save('data/main/Relive02.dds', 'buff/relive_on')
n += save('data/interface/Competition/Big/ExpBall.dds', 'buff/exp', crop=True)
# Classement des dons : petites médailles et noms de rangs (16 px), y compris les titres féminins.
os.makedirs(os.path.join(out, 'buff', 'n16'), exist_ok=True)
for rank in ('nobility', 'uncle', 'marquis', 'infante', 'infanta', 'father', 'guard', 'white'):
    n += save(f'data/interface/Style01/nobility/nob_{rank}16.dds', f'buff/n16/{rank}')
for title in ('Infante', 'Queen', 'Father', 'Princess', 'Marquis', 'Duchess', 'Uncle', 'Countess', 'Nobility', 'Baroness', 'Guard', 'Lady', 'White'):
    n += save(f'data/interface/Style01/nobility/nob_{title}Font32.dds', f'buff/n16/{title.lower()}_f', crop=True)
for rank in ('nobility', 'uncle', 'marquis', 'infante', 'infanta', 'father', 'guard', 'white'):
    n += save(f'data/interface/Style01/nobility/nob_{rank}32.dds', f'buff/nob_{rank}')
    n += save(f'data/interface/Style01/nobility/nob_{rank[0].upper() + rank[1:]}Font32.dds', f'buff/nobf_{rank}')

# Compteur Ko d'origine (c3/effect/CountB|CountP|CountR) : chiffres bleus, roses, rouges et le caractère « 斩 » (Z).
os.makedirs(os.path.join(out, 'count'), exist_ok=True)
for folder, tag in (('CountB', 'b'), ('CountP', 'p'), ('CountR', 'r')):
    for d in [str(i) for i in range(10)] + ['Z']:
        data = client.read(f'c3/effect/{folder}/Count{folder[-1]}{d}.dds')
        if data:
            Image.open(io.BytesIO(data)).convert('RGBA').save(os.path.join(out, 'count', f'{tag}{d.lower()}.webp'), lossless=True)
            n += 1
# Série jaune (dégâts subis, clients récents) : la série bleue teintée en jaune (même cœur blanc, halo doré).
for d in [str(i) for i in range(10)]:
    src = os.path.join(out, 'count', f'b{d}.webp')
    if os.path.exists(src):
        im = Image.open(src).convert('RGBA')
        h, sat, v = im.convert('RGB').convert('HSV').split()
        h = h.point(lambda _: 32)   # ~45° : jaune doré
        y = Image.merge('HSV', (h, sat, v)).convert('RGB')
        y.putalpha(im.split()[-1])
        y.save(os.path.join(out, 'count', f'y{d}.webp'), lossless=True)
        n += 1

# Chiffres de dégâts d'origine (3DEffect.ini « upnumeber » rouges = subis, « downnumber » bleus = infligés),
# recadrés sur le chiffre : ui/dmg/r<n>.webp et ui/dmg/b<n>.webp.
fx3d = parse_ini(client.read('ini/3DEffect.ini'))
tex3d = {}
for line in (client.read('ini/3dtexture.ini') or b'').decode('latin1').splitlines():
    if '=' in line:
        k, v = line.split('=', 1)
        if k.strip().isdigit():
            tex3d[int(k)] = v.strip().replace('\\', '/')
os.makedirs(os.path.join(out, 'dmg'), exist_ok=True)
for prefix, tag in (('upnumeber', 'r'), ('downnumber', 'b')):
    for d in range(10):
        sec = fx3d.get(f'{prefix}{d}')
        data = sec and client.read(tex3d.get(int(sec.get('textureid0', 0)), ''))
        if data:
            im = Image.open(io.BytesIO(data)).convert('RGBA').crop((20, 10, 108, 118))
            im.save(os.path.join(out, 'dmg', f'{tag}{d}.webp'), lossless=True)
            n += 1

# Blocs de la jauge des compétences XP (ani/effect.ani [XpBlock] : vert, bleu, rouge) : ui/xp/<g|b|r>.webp.
os.makedirs(os.path.join(out, 'xp'), exist_ok=True)
for col in ('G', 'B', 'R'):
    data = client.read(f'data/pic/XpBlock{col}.tga')
    if data:
        Image.open(io.BytesIO(data)).convert('RGBA').save(os.path.join(out, 'xp', col.lower() + '.webp'), lossless=True)
        n += 1

# Lueurs animées des objets de qualité (ani/effect.ani, 8 images 64×64) → une bande horizontale par couleur.
effect = parse_ini(client.read('ani/effect.ani'))
os.makedirs(os.path.join(out, 'light'), exist_ok=True)
for sec in ('firelight', 'redlight', 'bluelight', 'royalbluelight', 'yellowlight', 'goldenlight'):
    frames = []
    for vpath in ani_frames(effect, sec):
        data = client.read(vpath)
        if data:
            frames.append(Image.open(io.BytesIO(data)).convert('RGBA').resize((64, 64)))
    if frames:
        strip = Image.new('RGBA', (64 * len(frames), 64))
        for i, f in enumerate(frames):
            strip.paste(f, (i * 64, 0))
        strip.save(os.path.join(out, 'light', sec + '.webp'), lossless=True)
        n += 1
        if sec == 'royalbluelight':
            # Éclairs roses derrière les DragonBall et Météores : la lueur bleu roi teintée vers le magenta.
            lum = strip.convert('L')
            pink = Image.merge('RGBA', (lum.point(lambda v: min(255, int(v * 1.15))), lum.point(lambda v: int(v * 0.45)),
                                        lum.point(lambda v: min(255, int(v * 0.95))), strip.getchannel('A')))
            pink.save(os.path.join(out, 'light', 'pinklight.webp'), lossless=True)

# Portraits des PNJ (ani/NpcFace.Ani [Face<n>]) pour la fenêtre de dialogue : ui/face/<n>.webp.
faces = parse_ini(client.read('ani/NpcFace.Ani'))
os.makedirs(os.path.join(out, 'face'), exist_ok=True)
for sec in faces:
    if sec.startswith('face') and sec[4:].isdigit():
        fr = ani_frames(faces, sec)
        if fr:
            n += save(fr[0], 'face/' + sec[4:])

magic = parse_ini(client.read('ani/Magic.Ani'))
if client.overlay:   # compétences des classes du client récent
    for k, v in parse_ini(client.overlay.read('ani/Magic.Ani') or b'').items():
        magic.setdefault(k, v)
s = 0
# Sorts XP (Cyclone, Oblivion, Cannon Barrage…) : [XpSkillType<n>], quand il n'y a pas d'icône « normale ».
for sec in list(magic):
    if sec.startswith('xpskilltype') and 'magicskilltype' + sec[len('xpskilltype'):] not in magic:
        magic['magicskilltype' + sec[len('xpskilltype'):]] = magic[sec]
for sec in magic:
    if sec.startswith('magicskilltype'):
        frames = ani_frames(magic, sec)
        if frames and save(frames[0], 'skill/' + sec[len('magicskilltype'):], crop=True):
            s += 1
print(f'interface : {n} images, {s} icônes de compétences')
