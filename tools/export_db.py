"""Export game reference data (items, skills, monsters) from the server database to JSON.

Usage: python3 export_db.py <out_public_dir> [mysql args...]
"""
import json
import os
import subprocess
import sys

out = sys.argv[1]
args = sys.argv[2:] or ['-uroot']


def query(sql):
    res = subprocess.run(['mariadb', *args, '-N', '-B', '-e', sql], capture_output=True, text=True, check=True)
    return [line.split('\t') for line in res.stdout.splitlines() if line]


def opt(**kw):
    return {k: v for k, v in kw.items() if v}


items = {r[0]: {'n': r[1], 'lv': int(r[2]), 'hp': int(r[3]), 'mp': int(r[4]), 'p': int(r[5]),
                'amin': int(r[6]), 'amax': int(r[7]), 'def': int(r[8]),
                **opt(cp=int(r[9]), mat=int(r[10]), mdef=int(r[11]), dodge=int(r[12]),
                      # exigences et bonus affichés dans la bulle d'objet (comme le client d'origine)
                      prof=int(r[13]), ws=int(r[14]), sex=int(r[15]), rstr=int(r[16]), ragi=int(r[17]), rvit=int(r[18]), rspi=int(r[19]),
                      dex=int(r[20]), rng=int(r[21]), pile=int(r[22]) if int(r[22]) > 1 else 0)}
         for r in query('select id,name,req_level,life,mana,price,attack_min,attack_max,defense,emoney_price,'
                        'magic_atk,magic_def,dodge,req_profession,req_weaponskill,req_sex,req_force,req_speed,req_health,req_soul,'
                        'dexterity,atk_range,accumulate_limit from zf.cq_itemtype')}

# Bonus des objets « + » (cq_itemaddition) : « type de base.niveau » → [att min, att max, déf, att mag, déf mag, esquive, vie].
addition = {f'{r[0]}.{r[1]}': [int(x) for x in r[2:]]
            for r in query('select typeid,level,attack_min,attack_max,defense,magic_atk,magic_def,dodge,life from zf.cq_itemaddition')}

magic = {}
for t, name, level, sort, target, ground, use_mp, use_xp, distance, intone, status, secs, need_exp, need_level, use_ep in query(
        'select type,name,level,sort,target,ground,use_mp,use_xp,distance,intone_speed,status,step_secs,need_exp,need_level,use_ep '
        'from zf.cq_magictype order by type,level'):
    m = magic.setdefault(t, {'n': name, 'sort': int(sort), 'target': int(target), 'ground': int(ground),
                             'xp': int(use_xp), 'mp': [], 'range': int(distance), 'st': int(status), 'ne': [], 'nl': []})
    m['mp'].append(int(use_mp))
    if int(use_ep):
        m.setdefault('ep', []).append(int(use_ep))   # endurance (Meditation, SpiritHealing : 100)
    # Expérience pour passer au niveau suivant et niveau du personnage requis (fiche et bulle de la compétence).
    m['ne'].append(int(need_exp)); m['nl'].append(int(need_level))
    # Temps d'incantation (ms) et durée de l'état (s) par niveau : Intensify se charge 2 à 5 s, Fly dure 40 à 60 s…
    if int(intone):
        m.setdefault('intone', []).append(int(intone))
    if int(secs):
        m.setdefault('secs', []).append(int(secs))

monsters = {}
for name, life, level in query('select name,life,level from zf.cq_monstertype'):
    monsters[name] = max(monsters.get(name, (0, 0)), (int(life), int(level)))

# Répartition automatique des points d'origine (cq_point_allot) : profession // 10 → niveau → [for, agi, vit, esp].
allot = {}
for prof, level, f, a, v, sp in query('select profession,level,`force`,Speed,health,soul from zf.cq_point_allot order by profession,level'):
    allot.setdefault(str(int(prof)), {})[str(int(level))] = [int(f), int(a), int(v), int(sp)]

shops = {}
for owner, itemtype, money in query('select ownerid+0,itemtype,moneytype from zf.cq_goods order by id'):
    shops.setdefault(owner, []).append([int(itemtype), int(money)])

levexp = {str(int(r[0])): int(r[1]) for r in query('select level+0,exp from zf.cq_levexp where type=0')}

import re

# ---- Guide de progression
# Zones de chasse : monstres ordinaires des grandes cartes, avec leur niveau et le centre de leurs zones d'apparition.
hunt = []
for mapid, name, level, count, x, y in query(
        'select g.mapid, m.name, m.level, sum(g.maxnpc), round(sum((g.bound_x+g.bound_cx/2)*g.maxnpc)/sum(g.maxnpc)), '
        'round(sum((g.bound_y+g.bound_cy/2)*g.maxnpc)/sum(g.maxnpc)) from zf.cq_generator g join zf.cq_monstertype m on m.id=g.npctype '
        'where g.mapid in (1002,1011,1020,1000,1015,1001) and g.rest_secs < 300 and m.level between 1 and 140 '
        "and m.name not like 'Guard%' group by g.mapid, m.name having sum(g.maxnpc) >= 10 order by m.level"):
    hunt.append([int(mapid), name, int(level), int(x), int(y)])

# Sorts enseignés par les maîtres de classe (Centre de promotion, carte 1004) : on suit leurs dialogues ;
# chaque « learn <sort> » est associé à la condition « level < N » qui le précède. → { maître : { sort : niveau } }
acts = {int(r[0]): (int(r[1]), int(r[2]), int(r[3]), r[4] if len(r) > 4 else '') for r in query(
    'select id,id_next,id_nextfail,type,replace(replace(replace(param,char(9)," "),char(10)," "),char(13)," ") from zf.cq_action')}
tasks = {int(r[0]): int(r[1]) for r in query('select id,id_next from zf.cq_task')}


def option_target(param):
    parts = param.rsplit(' ', 1)
    return tasks.get(int(parts[1]), 0) if len(parts) == 2 and parts[1].isdigit() else 0


masters = {}
for npc, name, *ts in query('select id,name,task0,task1,task2,task3,task4,task5,task6,task7 from zf.cq_npc where mapid=1004'):
    seen, todo, found = set(), [tasks.get(int(t), 0) for t in ts if int(t)], {}
    while todo and len(seen) < 3000:
        a = todo.pop()
        if not a or a in seen or a not in acts:
            continue
        seen.add(a)
        nxt, fail, typ, param = acts[a]
        todo += [nxt, fail]
        if typ != 102:
            continue
        start = option_target(param)
        todo.append(start)
        # Petit parcours depuis l'option : niveau requis puis sort appris.
        lvl, stack, local = 0, [start], set()
        while stack and len(local) < 30:
            b = stack.pop()
            if not b or b in local or b not in acts:
                continue
            local.add(b)
            n2, f2, t2, p2 = acts[b]
            m = re.match(r'level\s*<\s*(\d+)', p2) if t2 == 1001 else None
            if m:
                lvl = max(lvl, int(m.group(1)))
            m = re.match(r'learn\s+(\d+)', p2) if t2 == 1020 else None
            if m:
                found.setdefault(m.group(1), lvl)
            if t2 != 102:
                stack += [n2, f2]
    if found:
        masters[name] = found

os.makedirs(os.path.join(out, 'data'), exist_ok=True)
with open(os.path.join(out, 'data', 'game.json'), 'w') as f:
    json.dump({'hunt': hunt, 'masters': masters, 'addition': addition, 'allot': allot, 'shops': shops, 'levexp': levexp, 'items': items, 'magic': magic, 'monsters': {k: {'life': v[0], 'lv': v[1]} for k, v in monsters.items()}},
              f, separators=(',', ':'), ensure_ascii=False)
print(len(items), 'objets,', len(magic), 'compétences,', len(monsters), 'monstres')
