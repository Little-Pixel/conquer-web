"""Écran de création de personnage d'origine (client récent) : images de data/main/flash/characterInAndOut.swf,
loginFlash.swf et logo.swf, textes de ini/selectCharacter.ini → web/public/ui/create/.

Les SWF ne sont pas exécutés : on lit seulement leurs images (DefineBits*, DefineBitsJPEG2/3, DefineBitsLossless/2).
Usage : python3 tools/export_create.py <client>/App_Executables web/public
"""
import io, json, os, struct, sys, zlib
from pathlib import Path
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from coassets import Client, parse_ini


def swf_tags(b):
    if b[:3] == b'CWS':
        b = b[:8] + zlib.decompress(b[8:])
    elif b[:3] != b'FWS':
        raise ValueError('SWF non géré')
    nb = b[8] >> 3
    p = 8 + (5 + 4 * nb + 7) // 8 + 4
    while p < len(b):
        h = struct.unpack('<H', b[p:p + 2])[0]
        t, l = h >> 6, h & 63
        p += 2
        if l == 63:
            l = struct.unpack('<I', b[p:p + 4])[0]
            p += 4
        yield t, b[p:p + l]
        p += l
        if t == 0:
            break


def swf_images(b):
    """{id: Image RGBA}"""
    out, tables = {}, b''
    for t, d in swf_tags(b):
        if t == 8:
            tables = d
            continue
        if t not in (6, 20, 21, 35, 36) or len(d) < 2:
            continue
        cid = struct.unpack('<H', d[:2])[0]
        try:
            if t == 6:
                tab = tables[:-2] if tables.endswith(b'\xff\xd9') else tables
                body = d[2:][2:] if d[2:].startswith(b'\xff\xd8') else d[2:]
                im = Image.open(io.BytesIO(tab + body)).convert('RGBA')
            elif t in (21, 35):
                alpha = None
                if t == 35:
                    off = struct.unpack('<I', d[2:6])[0]
                    jpg, alpha = d[6:6 + off], zlib.decompress(d[6 + off:])
                else:
                    jpg = d[2:]
                im = Image.open(io.BytesIO(jpg.replace(b'\xff\xd9\xff\xd8', b''))).convert('RGBA')
                if alpha and len(alpha) >= im.width * im.height:
                    im.putalpha(Image.frombytes('L', im.size, alpha[:im.width * im.height]))
            else:
                fmt, w, h = d[2], *struct.unpack('<HH', d[3:7])
                if fmt != 5:
                    continue
                im = Image.frombytes('RGBA', (w, h), zlib.decompress(d[7:])[:w * h * 4], 'raw', 'ARGB')
            out[cid] = im
        except Exception as e:   # image isolée illisible : on continue
            print(f'  image {cid} ignorée ({e})', file=sys.stderr)
    return out


# Personnages : (clé, classe, corps « agile »/« musclé », nom, image sépia, image couleur, bandeau du nom)
HEROES = [
    ('trojan-m', 10, (1004, 1003), 'Male Trojan', 217, 222, 225),
    ('trojan-f', 10, (2002, 2001), 'Female Trojan', 228, 233, 236),
    ('warrior-m', 20, (1004, 1003), 'Male Warrior', 140, 145, 148),
    ('warrior-f', 20, (2002, 2001), 'Female Warrior', 129, 134, 137),
    ('archer-m', 40, (1003, 1004), 'Male Archer', 96, 101, 104),
    ('archer-f', 40, (2001, 2002), 'Female Archer', 14, 83, 88),
    ('ninja-m', 50, (1003, 1004), 'Male Ninja', 184, 189, 192),
    ('ninja-f', 50, (2001, 2002), 'Female Ninja', 206, 211, 214),
    ('monk-m', 60, (1004, 1003), 'Monk', 162, 167, 170),
    ('monk-f', 60, (2002, 2001), 'Saint', 195, 200, 203),
    ('pirate-m', 70, (1004, 1003), 'Male Pirate', 151, 156, 159),
    ('pirate-f', 70, (2002, 2001), 'Female Pirate', 173, 178, 181),
    ('taoist-m', 100, (1003, 1004), 'Male Taoist', 118, 123, 126),
    ('taoist-f', 100, (2001, 2002), 'Female Taoist', 107, 112, 115),
]
# Texte d'origine par classe (selectCharacter.ini : info0 Taoist, 1 Trojan, 2 Archer, 3 Warrior, 4 Ninja, 5 Monk, 6 Pirate)
INFO = {100: 'info0', 10: 'info1', 40: 'info2', 20: 'info3', 50: 'info4', 60: 'info5', 70: 'info6'}


def main(client_dir, public):
    c = Client(client_dir)
    read = lambda f: (c.overlay.read(f) if c.overlay else None) or c.read(f)
    out = Path(public) / 'ui' / 'create'
    out.mkdir(parents=True, exist_ok=True)
    io_ = read('data/main/flash/characterInAndOut.swf')
    if not io_:
        sys.exit('characterInAndOut.swf introuvable (client récent requis)')
    img = swf_images(io_)
    save = lambda im, name, q=86: im.save(out / f'{name}.webp', quality=q, method=5)
    save(img[10].convert('RGB'), 'bg', 82)              # paysage à l'encre
    save(img[1], 'roller')                              # rouleau du parchemin
    save(img[240], 'choose')                            # tampon « Choose your class »
    for i, k in enumerate(range(19, 78, 2)):            # étincelles dorées sous le héros choisi (30 images)
        if k in img:
            save(img[k], f'spark{i:02d}', 70)
    heroes = []
    for key, prof, bodies, name, sepia, color, label in HEROES:
        save(img[sepia], f'{key}-s')
        save(img[color], f'{key}-c')
        save(img[label], f'{key}-n')
        heroes.append({'key': key, 'prof': prof, 'bodies': bodies, 'name': name,
                       'w': img[color].width, 'h': img[color].height})
    lf = swf_images(read('data/main/flash/loginFlash.swf') or b'')
    for cid, name in ((22, 'dragon-top'), (5, 'bar-top'), (23, 'bar-bottom')):
        if cid in lf:
            save(lf[cid], name)
    if 4 in lf:
        # Ornement du bas : le dragon gauche du cadre de connexion (sans les champs Compte / Mot de passe), en miroir.
        left = lf[4].crop((0, 0, 142, lf[4].height))
        orn = Image.new('RGBA', (2 * left.width - 10, left.height))
        orn.paste(left, (0, 0), left)
        right = left.transpose(Image.FLIP_LEFT_RIGHT)
        orn.paste(right, (left.width - 10, 0), right)
        save(orn, 'ornament-bottom')
    lg = swf_images(read('data/main/flash/logo.swf') or b'')
    if lg:
        save(next(iter(lg.values())), 'logo')
    ini = parse_ini(read('ini/selectCharacter.ini') or b'').get('info', {})
    clean = lambda s: ' '.join(s.replace('\\n', ' ').replace('~', ' ').split())
    info = {prof: clean(ini.get(k, '')) for prof, k in INFO.items()}
    (out / 'create.json').write_text(json.dumps({'heroes': heroes, 'info': info}, ensure_ascii=False))
    print(f'écran de création : {len(heroes)} héros')


if __name__ == '__main__':
    main(*sys.argv[1:3])
