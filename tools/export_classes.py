#!/usr/bin/env python3
"""Classes Moine et Pirate : objets et compétences repris du client récent monté en « _overlay » (5611).

Usage : export_classes.py <client 5187> > classes.sql

Écrit du SQL (idempotent) pour la base du serveur :
 - cq_itemtype : frocs/manteaux (136/139), bandeaux/chapeaux/capuches (143/144/145),
   chapelets/rapières/pistolets (610/611/612), lus dans ini/itemtype.dat chiffré du client récent ;
 - cq_magictype : compétences principales des deux classes. Leurs « sorts » d'origine (48, 54, 56…)
   n'existent pas dans le serveur : on les rattache au mécanisme le plus proche (ligne, zone, éventail…) ;
 - cq_newbie_info : équipement de départ.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from coassets import Client  # noqa: E402
from export_c3 import tq_decrypt  # noqa: E402

ITEM_TYPES = (136, 139, 143, 144, 145, 610, 611, 612, 201, 202, 203)
# Colonnes de cq_itemtype, dans l'ordre ; itemtype.dat a une colonne de plus après « monopoly ».
ITEM_COLS = ('id name req_profession req_weaponskill req_level req_sex req_force req_speed req_health req_soul monopoly '
             'price id_action attack_max attack_min defense dexterity dodge life mana amount amount_limit ident gem1 gem2 '
             'magic1 magic2 magic3 data magic_atk magic_def atk_range atk_speed fray_mode repair_mode type_mask '
             'emoney_price emoney_mono_price save_time critical_rate magic_critical_rate anti_critical_rate '
             'magic_penetration shield_block crash_attack stable_defence accumulate_limit attr_metal attr_wood '
             'attr_water attr_fire attr_earth type_desc item_desc color_index').split()
ITEM_TEXT = {'name', 'type_desc', 'item_desc'}

MAGIC_COLS = ('id type sort name crime ground multi target level use_mp power intone_speed percent step_secs range '
              'distance status need_prof need_exp need_time need_level use_xp weapon_subtype active_times auto_active '
              'floor_attr auto_learn learn_level drop_weapon use_ep weapon_hit use_item next_magic delay_ms '
              'use_item_num status_data0 status_data1 status_data2 attr_type attr_power target_num need_ast_prof '
              'need_ast_prof_rank width data dur_time atk_interval coldtime req_uplevtime').split()
# Gabarits du serveur : (sort, crime, ground, multi, target, range, distance, status, weapon_subtype ou None = d'origine)
LINE = (14, 1, 1, 1, 4, 4, 10, -1, None)          # comme FastBlade
SELF_BOMB = (5, 1, 1, 1, 4, 3, 10, -1, 0)          # comme Hercules (autour de soi)
FAR_BOMB = (5, 1, 0, 1, 0, 5, 12, -1, 0)           # comme FireofHell (zone visée)
GALE = (60, 1, 0, 1, 0, 5, 10, -1, 0)              # Gale Bomb : 3 cibles, recul (ClassSkills / MagicProcessing)
KRAKEN = (62, 1, 0, 1, 0, 5, 15, -1, 0)            # Kraken's Revenge : marque Black Spot
PASSIVE = None                                     # passifs gérés par ClassSkills.cs
FAN = (4, 1, 1, 0, 8, 4, 12, -1, 0)                # comme WideStrike
SHOT = (1, 1, 0, 0, 0, 0, 15, -1, 0)               # tir simple
DASH = (61, 1, 1, 1, 4, 1, 20, -1, None)          # ruée en ligne (sort d'origine, géré par le serveur)
MAGICS = {
    # Moine
    10381: LINE,                      # RadiantPalm
    10415: SELF_BOMB,                 # WhirlwindKick
    10405: None,                      # SoulShackle (attache d'état, géré tel quel)
    10490: PASSIVE,                   # TripleAttack
    # Soutien (ProcessMonkSupportAsync) : sans cible au sol, sauf Tranquility.
    10390: (53, 0, 1, 0, 0, 0, 30, -1, 0),    # Oblivion (XP)
    10395: (51, 0, 1, 0, 0, 30, 30, -1, 0),   # TyrantAura
    10410: (51, 0, 1, 0, 0, 30, 30, -1, 0),   # FendAura
    10400: (46, 0, 1, 0, 0, 0, 30, -1, 0),    # Serenity
    10425: (47, 0, 0, 0, 0, 0, 20, -1, 0),    # Tranquility
    10430: (50, 0, 1, 0, 0, 20, 30, -1, 0),   # Compassion
    # Pirate
    11110: DASH,                      # BladeTempest
    11030: SHOT,                      # EagleEye
    11040: FAR_BOMB,                  # ScurvyBomb
    11070: GALE,                      # GaleBomb
    11100: KRAKEN,                    # Kraken'sRevenge
    11120: PASSIVE,                   # BlackSpot
    11130: PASSIVE,                   # AdrenalineRush
    11140: PASSIVE,                   # Windstorm
    11050: SELF_BOMB,                 # CannonBarrage (XP)
    11060: FAN,                       # Blackbeard'sRage (XP)
    # Compétences de lance/baguette ajoutées chez Pedlar (livres 721157/721158), en ligne comme FastBlade.
    11000: LINE,                      # DragonTail (baguette 561)
    11005: LINE,                      # ViperFang (lance 560)
}
# Livres de compétences du client récent vendus par Pedlar (Twin City) : (livre, sort, arme, nom affiché).
BOOKS = [(721157, 11000, 561, 'Dragon Tail'), (721158, 11005, 560, 'Viper Fang')]

NEWBIE = {
    # profession : (main gauche, main droite, armure, objets d'inventaire [(type, nombre)])
    60: (0, 610003, 0, [(1000000, 3), (136003, 1), (143003, 1), (723753, 1)]),
    70: (612003, 611003, 0, [(1000000, 3), (139003, 1), (144003, 1), (723753, 1)]),
}


def q(v):
    return "'" + str(v).replace('\\', '\\\\').replace("'", "''") + "'"


def rows(client, name):
    data = client.read(f'ini/{name}')
    if not data:
        sys.exit(f'{name} introuvable dans le client _overlay')
    return [line.split('@@') for line in tq_decrypt(data, 9527).decode('latin1').splitlines() if '@@' in line]


GOODS_SQL = '''-- Marchands : équipements du Moine et du Pirate aux mêmes paliers que les objets déjà vendus
-- (armures 136/139 comme 130, coiffes 143/144/145 comme 111, chapelet/rapière/pistolet 610/611/612 comme 410).
INSERT INTO cq_goods (ownerid, itemtype, moneytype, monopoly)
SELECT DISTINCT g.ownerid, n.base * 1000 + g.itemtype % 1000, g.moneytype, g.monopoly
FROM cq_goods g
JOIN (SELECT 130 ref, 136 base UNION ALL SELECT 130, 139 UNION ALL SELECT 111, 143 UNION ALL SELECT 111, 144
      UNION ALL SELECT 111, 145 UNION ALL SELECT 410, 610 UNION ALL SELECT 410, 611 UNION ALL SELECT 410, 612) n
  ON g.itemtype DIV 1000 = n.ref AND g.itemtype % 1000 < 300
JOIN cq_itemtype t ON t.id = n.base * 1000 + g.itemtype % 1000
WHERE NOT EXISTS (SELECT 1 FROM cq_goods x WHERE x.ownerid = g.ownerid AND x.itemtype = n.base * 1000 + g.itemtype % 1000);
-- Éventail, tour et cravache (talismans du client récent) : forgeron de Twin City (5), qualité normale, en argent.
INSERT INTO cq_goods (ownerid, itemtype, moneytype, monopoly)
SELECT 5, t.id, 0, 0 FROM cq_itemtype t
WHERE t.id IN (201003, 202003, 203003) AND NOT EXISTS (SELECT 1 FROM cq_goods x WHERE x.ownerid = 5 AND x.itemtype = t.id);
'''


def main():
    root = sys.argv[1]
    ov = Client(root).overlay
    if not ov:
        sys.exit('pas de client _overlay')
    out = ['-- Généré par tools/export_classes.py (classes Moine et Pirate).']

    items = [r for r in rows(ov, 'itemtype.dat') if r[0].isdigit() and (int(r[0]) // 1000 in ITEM_TYPES or int(r[0]) in {b[0] for b in BOOKS})]
    vals = []
    for r in items:
        src = r[:11] + r[12:12 + len(ITEM_COLS) - 11]
        vals.append('(' + ','.join(q(v) if c in ITEM_TEXT else str(int(v or 0)) for c, v in zip(ITEM_COLS, src)) + ')')
    out.append(f'INSERT IGNORE INTO cq_itemtype ({",".join(ITEM_COLS)}) VALUES\n ' + ',\n '.join(vals) + ';')
    # Équipement de départ utilisable dès le niveau 1.
    out.append('UPDATE cq_itemtype SET req_level = 1 WHERE id IN (610003, 611003, 612003);')

    vals = []
    for r in rows(ov, 'magictype.dat'):
        if not (r[1].isdigit() and int(r[1]) in MAGICS):
            continue
        d = dict(zip(MAGIC_COLS, r))
        tpl = MAGICS[int(r[1])]
        if tpl:
            for k, v in zip(('sort', 'crime', 'ground', 'multi', 'target', 'range', 'distance', 'status'), tpl):
                d[k] = v
            if tpl[8] is not None:
                d['weapon_subtype'] = tpl[8]
        d['need_prof'] = 0
        vals.append('(' + ','.join(q(d[c]) if c == 'name' else str(int(d[c] or 0)) for c in MAGIC_COLS) + ')')
    out.append(f'REPLACE INTO cq_magictype ({",".join("`" + c + "`" for c in MAGIC_COLS)}) VALUES\n ' + ',\n '.join(vals) + ';')

    out.append(f'DELETE FROM cq_newbie_info WHERE profession IN ({",".join(map(str, NEWBIE))});')
    for prof, (left, right, armor, inv) in NEWBIE.items():
        cols = ['profession', 'lweapon', 'rweapon', 'armor', 'ring']
        vals = [prof, left, right, armor, 150003]
        for i, (t, n) in enumerate(inv):
            cols += [f'item{i}', f'number{i}']
            vals += [t, n]
        out.append(f'INSERT INTO cq_newbie_info ({",".join(cols)}) VALUES ({",".join(map(str, vals))});')
    out.append(GOODS_SQL)
    # Livres : maîtrise de l'arme 5 requise, apprentissage, livre consommé ; vendus par Pedlar (423).
    for i, (book, magic, weapon, name) in enumerate(BOOKS):
        a = 9901000 + i * 10
        out.append(f'REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES '
                   f"({a}, {a + 1}, {a + 5}, 1021, 0, 'check {weapon} 5'), "
                   f"({a + 1}, {a + 6}, {a + 2}, 1020, 0, 'check {magic}'), "
                   f"({a + 2}, {a + 3}, 0, 1020, 0, 'learn {magic}'), "
                   f"({a + 3}, {a + 4}, 0, 502, {book}, ''), "
                   f"({a + 4}, 0, 0, 1010, 2005, 'Tu as appris {name}.'), "
                   f"({a + 5}, 0, 0, 1010, 2005, '{name} : maitrise de l''arme niveau 5 requise.'), "
                   f"({a + 6}, 0, 0, 1010, 2005, 'Tu connais deja {name}.');")
        out.append(f'UPDATE cq_itemtype SET id_action = {a}, price = 5000 WHERE id = {book};')
        out.append(f'INSERT INTO cq_goods (ownerid, itemtype, moneytype, monopoly) SELECT 423, {book}, 0, 0 FROM DUAL '
                   f'WHERE NOT EXISTS (SELECT 1 FROM cq_goods WHERE ownerid = 423 AND itemtype = {book});')
    # Bonus des « + » (cq_itemaddition) des objets du client récent (ini/itemadd.ini) : Moine, Pirate, cravache.
    text = (ov.read('ini/itemadd.ini') or b'').decode('latin1')
    adds = [l.split() for l in text.splitlines() if l.strip() and l.split()[0].isdigit()]
    adds = [r for r in adds if len(r) >= 10 and int(r[0]) // 1000 in set(ITEM_TYPES) | {203}]
    if adds:
        out.append('DROP TEMPORARY TABLE IF EXISTS tmp_add;')
        out.append('CREATE TEMPORARY TABLE tmp_add (typeid INT UNSIGNED, level TINYINT UNSIGNED, life INT, attack_max INT, attack_min INT, '
                   'defense INT, magic_atk INT, magic_def INT, dexterity INT, dodge INT);')
        for i in range(0, len(adds), 500):
            out.append('INSERT INTO tmp_add VALUES ' + ','.join('(' + ','.join(r[:10]) + ')' for r in adds[i:i + 500]) + ';')
        out.append('INSERT INTO cq_itemaddition (typeid, level, life, attack_max, attack_min, defense, magic_atk, magic_def, dexterity, dodge) '
                   'SELECT t.* FROM tmp_add t WHERE NOT EXISTS (SELECT 1 FROM cq_itemaddition a WHERE a.typeid = t.typeid AND a.level = t.level);')
        out.append('DROP TEMPORARY TABLE tmp_add;')
    # Boutiques en CPs du client récent (ini/emoneyShopV2.ini = boutique 2888, emoneyshop.ini = GreatMerchant 432) :
    # objets proposés et prix en CPs (colonne emoney_price de son itemtype.dat), pour ceux que la base connaît.
    prices = {}
    for r in rows(ov, 'itemtype.dat'):
        if r[0].isdigit() and len(r) > 37 and r[37].isdigit() and int(r[37]) > 0:
            prices[int(r[0])] = int(r[37])
    for fname in ('ini/emoneyShopV2.ini', 'ini/emoneyshop.ini'):
        text = (ov.read(fname) or b'').decode('latin1')
        m = re.search(r'^ID=(\d+)', text, re.M)
        if not m:
            continue
        shop = int(m.group(1))
        ids = sorted({int(x) for x in re.findall(r'^(?:Item\d+=)?(\d{6,7})\b', text, re.M)})
        priced = [i for i in ids if i in prices]
        if priced:
            out.append('UPDATE cq_itemtype SET emoney_price = CASE id ' + ' '.join(f'WHEN {i} THEN {prices[i]}' for i in priced)
                       + f' ELSE emoney_price END WHERE id IN ({",".join(map(str, priced))});')
            out.append(f'INSERT INTO cq_goods (ownerid, itemtype, moneytype, monopoly) SELECT {shop}, t.id, 1, 0 FROM cq_itemtype t '
                       f'WHERE t.id IN ({",".join(map(str, priced))}) AND NOT EXISTS (SELECT 1 FROM cq_goods x WHERE x.ownerid = {shop} AND x.itemtype = t.id);')
    print('\n'.join(out))


if __name__ == '__main__':
    main()
