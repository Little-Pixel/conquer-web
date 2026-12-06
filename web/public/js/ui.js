// HTML overlays: status bars, inventory/equipment, skill bar, NPC dialogs, floating damage.
const $ = (id) => document.getElementById(id);

// ---- bulles d'objets (client d'origine)
const WEAPON_NAMES = { 410: 'Lame', 420: 'Épée', 421: 'Épée large', 430: 'Crochet', 440: 'Fouet', 450: 'Hache', 460: 'Marteau', 480: 'Massue',
  481: 'Sceptre', 490: 'Dague', 500: 'Arc', 510: 'Glaive', 530: 'Hache d\'armes', 540: 'Grand marteau', 560: 'Lance', 561: 'Baguette', 562: 'Bâton',
  580: 'Hallebarde', 601: 'Katana', 610: 'Chapelet', 611: 'Rapière', 612: 'Pistolet', 900: 'Bouclier' };
const TYPE_NAMES = { 111: 'Casque', 112: 'Casque', 113: 'Chapeau', 114: 'Casque', 117: 'Boucles d\'oreilles', 118: 'Couronne', 120: 'Collier', 121: 'Sac',
  130: 'Armure', 131: 'Armure', 133: 'Manteau', 134: 'Robe', 135: 'Armure', 136: 'Froc', 139: 'Manteau', 143: 'Bandeau', 144: 'Chapeau', 145: 'Capuche', 150: 'Anneau', 151: 'Anneau lourd', 152: 'Bracelet', 160: 'Bottes',
  201: 'Éventail', 202: 'Tour', 203: 'Cravache', 300: 'Monture', 1050: 'Flèches' };
const GEMS = { 0: ['Phénix', 'Attaque magique', ['+5 %', '+10 %', '+15 %']], 1: ['Dragon', 'Attaque', ['+5 %', '+10 %', '+15 %']],
  2: ['Furie', 'Précision', ['+5 %', '+10 %', '+15 %']], 3: ['Arc-en-ciel', 'Expérience', ['+10 %', '+15 %', '+25 %']],
  4: ['Kylin', 'Usure', ['-50 %', '-100 %', '-200 %']], 5: ['Violette', 'Maîtrise d\'arme', ['+30 %', '+50 %', '+100 %']],
  6: ['Lune', 'Expérience des compétences', ['+15 %', '+30 %', '+50 %']], 7: ['Tortue', 'Dégâts subis', ['-2 %', '-4 %', '-6 %']],
  10: ['Tonnerre', 'Attaque', ['+100', '+300', '+500']], 12: ['Gloire', 'Défense', ['+100', '+300', '+500']] };
const PROF = { 1: 'Trojan', 2: 'Warrior', 4: 'Archer', 5: 'Ninja', 6: 'Monk', 7: 'Pirate', 10: 'Taoist', 13: 'Water Taoist', 14: 'Fire Taoist', 19: 'Taoist' };
const isEquip = (t) => { const g = Math.floor(t / 100000); return (g >= 1 && g <= 6 && Math.floor(t / 1000) !== 1050) || Math.floor(t / 1000) === 900; };
const typeName = (t) => { const s = Math.floor(t / 1000); return WEAPON_NAMES[s] ?? TYPE_NAMES[s] ?? TYPE_NAMES[Math.floor(t / 10000) * 10] ?? 'Équipement'; };
const profName = (p) => `${PROF[Math.floor(p / 10)] ?? 'Classe ' + p}${p % 10 ? ` (promotion ${p % 10})` : ''}`;
const profOk = (mine = 0, p) => { const s = Math.floor(p / 10), m = Math.floor(mine / 10);
  return (s === 19 ? m >= 10 : s === m || (s === 10 && m >= 10 && m < 15)) && mine % 10 >= p % 10; };
const addKey = (t) => { const sub = Math.floor(t / 1000);
  if (Math.floor(t / 100000) === 4 && sub !== 421) return Math.floor(t / 100000) * 100000 + (t % 1000) + 44000 - (t % 10);
  if (Math.floor(t / 100000) === 5 && sub !== 500) return Math.floor(t / 100000) * 100000 + (t % 1000) + 55000 - (t % 10);
  return sub * 1000 + (t % 1000) - (t % 10); };
const TIP_COLORS = { r: '#ff5050', p: '#d66bff', g: '#4fe04f', m: '#ff4dff', y: '#f7ef86', s: '#b0b0b0' };
export function renderTip(el, text) {
  if (!text.includes('§')) { el.textContent = text; return; }
  el.innerHTML = text.split('\n').map((l) => {
    const c = l.startsWith('§') ? TIP_COLORS[l[1]] : null, body = esc(c ? l.slice(2) : l);
    return c ? `<span style="color:${c}">${body}</span>` : body;
  }).join('\n');
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Emplacements du panneau d'équipement d'origine (GUI.ini, dialogue 135) : x, y, taille, sans cadre dessiné.
const EQUIP_POS = { 1: [153, 14, 40], 2: [153, 67, 40], 6: [153, 116, 40], 4: [129, 170, 65], 3: [129, 245, 65],
  5: [55, 253, 65, 1], 9: [7, 164, 40], 7: [7, 217, 40], 8: [7, 269, 40], 18: [7, 111, 40, 0, 'eq_crop'] };
// Volet étendu (client récent) : éventail, tour, monture.
const EQUIP_EXT = { 10: [8, 'eq_fan'], 11: [58, 'eq_tower'], 12: [108, 'eq_steed'] };
export const SLOT_NAMES = { 1: 'Casque', 2: 'Collier', 3: 'Armure', 4: 'Main droite', 5: 'Main gauche', 6: 'Anneau', 8: 'Bottes', 9: 'Costume',
  10: 'Éventail', 11: 'Tour', 12: 'Monture', 18: 'Cravache' };

/** Equipment slot for an item type (0 = consumable / not equippable). */
// Livres de compétences (Pedlar, Twin City) : ce qu'apprend le livre et ce qu'il demande.
const PASSIVE_BOOK = (w) => `Compétence d'arme (${w}) : se déclenche parfois toute seule quand tu frappes avec cette arme. Plus tu l'utilises, plus elle devient puissante.`;
const BOOK_DESC = {
  725005: "FastBlade : frappe tous les ennemis alignés devant toi (une traînée de lames). Maîtrise Lame niveau 5 requise. Progresse à partir du niveau 40.",
  725010: "ScentSword : frappe tous les ennemis alignés devant toi (pluie d'épées). Maîtrise Épée niveau 5 requise. Progresse à partir du niveau 40.",
  721157: "Dragon Tail : frappe les ennemis alignés devant toi (4 à 8 pas selon le niveau, 95 à 115 % des dégâts). Baguette équipée, maîtrise Baguette niveau 5 requise. Coûte 20 d'endurance.",
  721158: "Viper Fang : frappe les ennemis alignés devant toi (4 à 8 pas selon le niveau, 95 à 115 % des dégâts). Lance équipée, maîtrise Lance niveau 5 requise. Coûte 20 d'endurance.",
  725029: PASSIVE_BOOK('épée'), 725042: PASSIVE_BOOK('massue'), 725030: PASSIVE_BOOK('marteau'), 725040: PASSIVE_BOOK('crochet'),
  725041: PASSIVE_BOOK('hache'), 725043: PASSIVE_BOOK('sceptre'), 725013: PASSIVE_BOOK('dague'), 725026: PASSIVE_BOOK('baguette'),
  725044: "Roamer : coup de fouet en éventail devant toi. " + PASSIVE_BOOK('fouet'),
  725012: "SpeedGun : coup de lance en ligne devant toi. " + PASSIVE_BOOK('lance'),
  725011: "WideStrike : balayage en éventail devant toi. " + PASSIVE_BOOK('glaive'),
  725027: "StrandedMonster : balayage en éventail devant toi. " + PASSIVE_BOOK('hallebarde'),
  725014: "Halt : balayage en éventail devant toi. " + PASSIVE_BOOK('grand marteau'),
  725031: "Boreas : balayage en éventail devant toi. " + PASSIVE_BOOK('hache d\'armes'),
  725000: "Thunder : sort de foudre sur une cible. Esprit 20 requis.",
  725004: "Lightning : éclair sur une cible. Esprit 25 requis.",
  725003: "Cure : soigne la cible. Esprit 30 requis.",
  725001: "Fire : boule de feu sur une cible. Esprit 80 et Thunder niveau 4 requis.",
  725002: "Tornado : puissant sort de vent sur une cible. Esprit 160 et Fire niveau 3 requis.",
  725015: "DivineHare : invoque un lièvre divin qui soigne. Taoïste d'eau niveau 54 minimum.",
  725028: "SpeedLightning : éclair rapide. Taoïste d'eau ou de feu niveau 70 minimum.",
  725025: "FlyingMoon : attaque spéciale. Niveau 40 requis.",
};

/** Emplacement demandé au serveur : 0 pour les armes (il choisit main droite ou gauche, ambidextrie comprise). */
export const autoSlot = (type) => (slotFor(type) === 4 ? 0 : slotFor(type));

export function slotFor(type) {
  const t = Math.floor(type / 1000);
  if ((t >= 111 && t <= 118) || t === 123 || (t >= 141 && t <= 145)) return 1;
  if (t === 120 || t === 121) return 2;
  if (t >= 130 && t <= 139) return 3;
  if (t === 150 || t === 151 || t === 152) return 6;
  if (t === 160) return 8;
  if (t >= 181 && t <= 194) return 9;
  if (t === 300) return 12;                                   // Steed (emplacement monture)
  if (t === 201) return 10;                                   // éventail (talisman d'attaque)
  if (t === 202) return 11;                                   // tour (talisman de défense)
  if (t === 203) return 18;                                   // cravache
  if (t === 900 || t === 1050) return 5;                     // shields, arrows
  if ((t >= 400 && t <= 699) || t === 500 || t === 601) return 4;
  return 0;
}

// Lueur animée des objets de qualité (ani/effect.ani) sur leur icône, partout où elle s'affiche
// (inventaire, équipement, entrepôt, forge…). Ordre du client : Fire, Red, Blue, RoyalBlue pour l'équipement
// Super → Raffiné (dernier chiffre 9 → 6), Yellow et Golden pour les gemmes raffinées et Super.
const QUALITY_LIGHT = { 9: 'firelight', 8: 'redlight', 7: 'bluelight', 6: 'royalbluelight' };
export function qualityLight(type) {
  type = Number(type);
  if (type === 1088000 || type === 1088001) return 'pinklight';   // DragonBall, Météore : éclairs roses
  if (Math.floor(type / 1000) === 700) return { 2: 'yellowlight', 3: 'goldenlight' }[type % 10] ?? null;
  if (!slotFor(type) || Math.floor(type / 1000) === 1050) return null;
  return QUALITY_LIGHT[type % 10] ?? null;
}
{
  const st = document.createElement('style');
  st.textContent = `:where(.ql) { position: relative; }
.ql > i.qlight { position: absolute; inset: 0; pointer-events: none; background-size: 800% 100%; background-repeat: no-repeat;
  animation: qlight 0.8s steps(8) infinite; z-index: 0; }
.ql > img { position: relative; z-index: 1; }
@keyframes qlight { from { background-position: 0 0; } to { background-position: 114.2857% 0; } }`;
  document.head.append(st);
  const mark = (img) => {
    const m = /\/icon\/(\d+)\.webp/.exec(img.getAttribute('src') ?? '');
    const host = img.parentElement;
    if (!m || !host || host === document.body || host.querySelector(':scope > i.qlight')) return;
    const light = qualityLight(m[1]);
    if (!light) return;
    host.classList.add('ql');
    const i = document.createElement('i');
    i.className = 'qlight';
    i.style.backgroundImage = `url(/ui/light/${light}.webp)`;
    host.prepend(i);   // derrière l'objet
  };
  new MutationObserver((list) => {
    for (const r of list) for (const n of r.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.tagName === 'IMG') mark(n); else n.querySelectorAll?.('img[src*="/icon/"]').forEach(mark);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
}

/** Coupe un texte en lignes d'environ `n` caractères (bulles). */
function wrapText(t, n) {
  const out = []; let cur = '';
  for (const w of t.split(/\s+/)) { if (cur && (cur + ' ' + w).length > n) { out.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w; }
  if (cur) out.push(cur);
  return out;
}

export class UI {
  constructor({ data, getWeapons, onUse, onUnequip, onSkill, onAnswer, onRevive, onBuy, onSell, onDrop }) {
    this.data = data;
    this.getWeapons = getWeapons;
    this.items = new Map();        // uid -> item
    this.skills = new Map();       // magic type -> {level, exp}
    this.activeSkill = 0;
    Object.assign(this, { onUse, onUnequip, onSkill, onAnswer, onRevive, onBuy, onSell, onDrop });
    this.initTips();
    this.shopNpc = 0;
    $('shop-close').onclick = () => this.closeShop();
    this.dialog = null;
    $('inv-btn').onclick = () => this.toggleInventory();
    $('inv-close').onclick = () => this.toggleInventory(false);
    $('revive-btn').onclick = () => this.onRevive(false);
    $('revive-here').onclick = () => this.onRevive(true);
    addEventListener('keydown', (e) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (e.key === 'i' || e.key === 'I') this.toggleInventory();
      const f = /^F(\d+)$/.exec(e.key);
      if (f && Number(f[1]) <= 10) {
        e.preventDefault();
        if (this.onHotkey) return this.onHotkey(Number(f[1]) - 1);
        const k = [...this.skills.keys()][Number(f[1]) - 1]; if (k) this.selectSkill(k);
      }
    });
  }

  itemName(type) { return this.data.items[type]?.n ?? `Objet ${type}`; }

  /* ---------------------------------------------------------------- status */
  setStatus(u) {
    this.u = u;
    const need = this.data.levexp[u.level] ?? 0;
    $('hud-name').textContent = u.name;
    $('hud-info').textContent = `${u.className} · niveau ${u.level} · ${u.silver.toLocaleString('fr-FR')} argent`;
    const bar = (id, v, max, label) => {
      $(id).style.width = `${max ? Math.min(100, (v / max) * 100) : 0}%`;
      $(`${id}-t`).textContent = label;
    };
    bar('hp', u.hp, u.maxHp, `PV ${u.hp} / ${u.maxHp}`);
    bar('mp', u.mp, u.maxMp, `PM ${u.mp} / ${u.maxMp}`);
    bar('xp', u.exp, need, need ? `XP ${((u.exp / need) * 100).toFixed(1)} %` : 'XP');
  }

  /* ---------------------------------------------------------------- items */
  setItem(it) { this.items.set(it.uid, it); this.renderInventory(); }
  removeItem(uid) { this.items.delete(uid); this.renderInventory(); }
  moveItem(uid, position) { const it = this.items.get(uid); if (it) { it.position = position; this.renderInventory(); } }
  equipped(pos) { for (const it of this.items.values()) if (it.position === pos) return it; return null; }

  toggleInventory(force) {
    const w = $('inventory');
    const open = force ?? w.style.display !== 'block';
    w.style.display = open ? 'block' : 'none';
    if (open) this.renderInventory();
  }

  /** Bulle d'objet comme le client d'origine : nom (+N), type, classe, maîtrise, niveau et caractéristiques requis
   *  (en rouge s'ils manquent), attaque / défense, bonus « + » en violet, gemmes en vert, durabilité, progression, lié.
   *  Lignes colorées : préfixe « §x » (r rouge, p violet, g vert, m magenta, y jaune, s gris) lu par initTips. */
  tooltip(it) {
    const t = it.itemtype, d = this.data.items[t] ?? {}, u = this.u ?? {}, L = [];
    const req = (ok, text) => L.push((ok ? '' : '§r') + text);
    const sub = Math.floor(t / 1000), quality = t % 10, equip = isEquip(t);
    L.push(`§y${this.itemName(t)}${it.plus ? `(+${it.plus})` : ''}`);
    if (equip) {
      L.push(`Type : ${typeName(t)}`);
      if (d.prof) req(profOk(u.profession, d.prof), `Classe : ${profName(d.prof)}`);
      if (d.ws) {
        const w = this.getWeapons?.()?.get(Math.floor(t / 1000) % 1000)?.level ?? 0;
        req(w >= d.ws, `Maîtrise : ${WEAPON_NAMES[sub % 1000] ?? 'arme'} niveau ${d.ws}${w < d.ws ? ` (toi : ${w})` : ''}`);
      }
    }
    if (BOOK_DESC[t]) L.push(`§g${BOOK_DESC[t]}`, 'Double-clic : apprendre');
    if (Math.floor(t / 1000) === 121) L.push('§gSac de Taoïste : un collier (emplacement du cou), réservé aux Taoïstes. Ce n\'est pas un sac d\'inventaire.');
    if (t >= 729000 && t <= 729009) L.push(`§gContient ${[10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000][t - 729000].toLocaleString('fr-FR')} CPs`, 'Double-clic : ouvrir le sac');
    if (d.lv) req((u.level ?? 0) >= d.lv, `Niveau : ${d.lv}`);
    if (d.sex) req(true, d.sex === 2 ? 'Réservé aux femmes' : 'Réservé aux hommes');
    if (d.rstr) req((u.str ?? 0) >= d.rstr, `Force : ${d.rstr}`);
    if (d.ragi) req((u.agi ?? 0) >= d.ragi, `Agilité : ${d.ragi}`);
    if (d.rvit) req((u.vit ?? 0) >= d.rvit, `Vitalité : ${d.rvit}`);
    if (d.rspi) req((u.spi ?? 0) >= d.rspi, `Esprit : ${d.rspi}`);
    if (d.amax) L.push(`Attaque : ${d.amin}-${d.amax}`);
    if (d.mat) L.push(`Attaque magique : ${d.mat}`);
    if (d.def) L.push(`Défense : ${d.def}`);
    if (d.mdef) L.push(`Défense magique : ${d.mdef}${equip && sub !== 117 ? ' %' : ''}`);
    if (d.dex) L.push(`Agilité : +${d.dex}`);
    if (d.dodge) L.push(`Esquive : +${d.dodge}`);
    if (equip && d.hp) L.push(`Vie : +${d.hp}`);
    // Bonus du « + » (cq_itemaddition) : [att min, att max, déf, att mag, déf mag, esquive, vie]
    const a = it.plus ? this.data.addition?.[`${addKey(t)}.${it.plus}`] : null;
    if (a) {
      if (a[1]) L.push(`§pAttaque +${a[1]}`);
      if (a[2]) L.push(`§pDéfense +${a[2]}`);
      if (a[3]) L.push(`§pAttaque magique +${a[3]}`);
      if (a[4]) L.push(`§pDéfense magique +${a[4]}`);
      if (a[5]) L.push(`§pEsquive +${a[5]}`);
      if (a[6]) L.push(`§pVie +${a[6]}`);
    }
    if (it.enchant) L.push(`§pVie +${it.enchant} (enchantement)`);
    if (it.bless) L.push(`§pDégâts subis -${it.bless} %`);
    const gems = [it.gem1, it.gem2].filter((g) => g);
    if (gems.length) {
      L.push(`Trous : ${gems.length}`);
      gems.forEach((g, i) => {
        if (g === 255) { L.push(`§sTrou ${i + 1} : vide`); return; }
        const gm = GEMS[Math.floor(g / 10)], q = (g % 10) - 1;
        if (!gm) return;
        L.push(`§gGemme ${i + 1} : ${gm[0]}${['', ' raffinée', ' super'][q] ?? ''}`);
        L.push(`§g${gm[1]} ${gm[2][q] ?? ''}`);
      });
    }
    if (d.hp && !equip) L.push(`Rend ${d.hp} PV`);
    if (d.mp && !equip) L.push(`Rend ${d.mp} PM`);
    if (equip && it.amountLimit > 1 && sub !== 1050) L.push(`Durabilité : ${Math.ceil(it.amount / 100)}/${Math.ceil(it.amountLimit / 100)}`);
    else if (it.stack > 1 || this.data.items[it.itemtype]?.pile > 1) L.push(`Quantité : ${Math.max(1, it.stack || 1)} / ${this.data.items[it.itemtype]?.pile ?? '?'} (pile)`);
    else if (it.amountLimit > 1 && it.amount) L.push(`Quantité : ${it.amount}`);
    if (equip && (it.plus ?? 0) < 12 && sub !== 1050) {
      const need = [20, 20, 80, 240, 720, 2160, 6480, 19440, 58320, 2700, 5500, 9000][it.plus ?? 0];
      if (it.compose || it.plus) L.push(`Progression : ${it.compose ?? 0}/${need}`);
    }
    if (quality >= 6 && equip) L.push(`§s${['', '', '', '', '', '', 'Raffiné', 'Unique', 'Élite', 'Super'][quality]}`);
    if (it.bound) L.push('§gObjet gratuit (lié) : ni vente ni échange, disparaît si on le jette.');
    return L.join('\n');
  }

  renderInventory() {
    this.renderEquip();
    if ($('inventory').style.display !== 'block') return;
    $('inv-money').textContent = (this.u?.silver ?? 0).toLocaleString('fr-FR');
    $('inv-cps').textContent = (this.u?.cps ?? 0).toLocaleString('fr-FR');
    const bag = [...this.items.values()].filter((i) => i.position === 0);
    const grid = $('inv-grid');
    grid.innerHTML = '';
    for (let i = 0; i < 40; i++) {
      const it = bag[i];
      const cell = document.createElement('div');
      cell.className = 'slot';
      if (it) {
        cell.innerHTML = `<img src="/icon/${it.itemtype}.webp" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'?'}))">`
          + (it.stack > 1 ? `<b class="stk">×${it.stack}</b>` : '');
        if ((this.data.items[it.itemtype]?.lv ?? 0) > (this.u?.level ?? 999)) cell.classList.add('locked');
        const hook = this.itemHook?.(it, true);   // fenêtre ouverte (entrepôt, forge) qui veut l'objet
        cell.title = this.tooltip(it) + (hook ? `\n\nClic : ${hook}`
          : this.shopNpc ? `\n\nClic : vendre (${Math.floor((this.data.items[it.itemtype]?.p ?? 0) / 3)} argent)` : '\n\nClic : utiliser / équiper');
        cell.onclick = () => (hook ? this.itemHook(it, false)
          : this.shopNpc ? this.onSell(this.shopNpc, it) : this.onUse(it, autoSlot(it.itemtype)));
        cell.oncontextmenu = (e) => { e.preventDefault(); cell.onclick(); };
        cell.onmousedown = (e) => this.startDrag(e, it, 'bag');
      }
      grid.appendChild(cell);
    }
  }

  renderEquip() {
    const eq = $('inv-equip');
    if (!eq) return;
    eq.innerHTML = '';
    const ext = $('inv-eqx');
    if (ext) ext.innerHTML = '';
    for (const [pos, name] of Object.entries({ ...SLOT_NAMES, 7: 'Gourde' })) {
      const it = this.equipped(Number(pos));
      const x = EQUIP_EXT[pos], at = EQUIP_POS[pos];
      if ((Number(pos) === 7 && !it) || (x && !ext)) continue;
      const cell = document.createElement('div');
      cell.dataset.pos = pos;
      // Les Taoïstes ne sont pas ambidextres : pas de case de main gauche.
      if (Number(pos) === 5 && (this.u?.profession ?? 0) >= 100) cell.style.visibility = 'hidden';
      if (x) {
        cell.className = 'slot eq';
        cell.style.cssText = `top:${x[0]}px;` + (it ? '' : `background-image:url(/ui/x/${x[1]}.webp)`);
      } else {
        cell.className = 'slot eq' + (at[2] > 40 ? ' big' : '') + (at[3] ? ' bare' : '');
        cell.style.cssText = `left:${at[0]}px;top:${at[1]}px;width:${at[2]}px;height:${at[2]}px` + (at[4] && !it ? `;background:url(/ui/x/${at[4]}.webp) center/40px no-repeat` : '');
      }
      cell.innerHTML = it ? `<img src="/icon/${it.itemtype}.webp" alt="">` : `<span>${name}</span>`;
      cell.title = it ? this.tooltip(it) + '\n\nClic : retirer' : name;
      if (it) {
        cell.onclick = cell.oncontextmenu = (e) => { e.preventDefault(); this.onUnequip(it, Number(pos)); };
        cell.onmousedown = (e) => this.startDrag(e, it, 'equip', Number(pos));
      }
      (x ? ext : eq).appendChild(cell);
    }
  }

  /* ---------------------------------------------------------------- glisser-déposer */
  // Glisser un objet : sur l'équipement (équiper), sur le sol (jeter), sur l'entrepôt / la forge / une boutique,
  // ou une pièce portée vers l'inventaire (retirer). Un simple clic garde son comportement habituel.
  startDrag(e, it, from, pos) {
    if (e.button !== 0) return;
    e.preventDefault();               // empêche le glisser natif de l'image, qui avalerait les événements souris
    const x0 = e.clientX, y0 = e.clientY;
    let ghost = null;
    const move = (ev) => {
      if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      if (!ghost) {
        ghost = document.createElement('img');
        ghost.src = `/icon/${it.itemtype}.webp`;
        ghost.style.cssText = 'position:fixed;width:40px;height:40px;pointer-events:none;z-index:200;opacity:.85';
        document.body.append(ghost);
      }
      ghost.style.left = `${ev.clientX - 20}px`; ghost.style.top = `${ev.clientY - 20}px`;
    };
    const up = (ev) => {
      removeEventListener('mousemove', move); removeEventListener('mouseup', up, true);
      if (!ghost) return;
      ghost.remove();
      // Le clic qui suit le relâchement ne doit pas déclencher l'action du clic simple.
      const block = (ce) => { ce.stopPropagation(); ce.preventDefault(); };
      addEventListener('click', block, true); setTimeout(() => removeEventListener('click', block, true), 0);
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      if (!el) return;
      if (from === 'equip') { if (el.closest('#inventory')) this.onUnequip(it, pos); return; }
      const hs = el.closest('#cbar .cslot');
      if (hs) return this.onHotDrop?.(Number(hs.dataset.i), it);
      if (el.closest('#inv-equip, #inv-eqx')) {
        // Arme lâchée sur la case de la main gauche : on la demande là (ambidextrie) ; sinon le serveur choisit.
        const pos = Number(el.closest('[data-pos]')?.dataset.pos);
        return this.onUse(it, pos === 5 && slotFor(it.itemtype) === 4 ? 5 : autoSlot(it.itemtype));
      }
      if (el.closest('#cw-wh, #cw-craft, #cw-imp')) return this.itemHook?.(it, false);
      if (el.closest('#shop') && this.shopNpc) return this.onSell(this.shopNpc, it);
      if (el.id === 'game') return this.onDrop?.(it);
    };
    addEventListener('mousemove', move); addEventListener('mouseup', up, true);
  }

  /* ---------------------------------------------------------------- shop */
  openShop(npc, goods, page = 0) {
    this.shopNpc = npc.id;
    $('shop-name').textContent = npc.name;
    const grid = $('shop-grid');
    grid.innerHTML = '';
    // 40 objets par page, alignés sur les 40 cases dessinées du fond.
    const pages = Math.max(1, Math.ceil(goods.length / 40));
    page = Math.max(0, Math.min(pages - 1, page));
    $('shop-page').textContent = `${page + 1}/${pages}`;
    $('shop-pager').style.visibility = pages > 1 ? 'visible' : 'hidden';
    $('shop-pager').onclick = (e) => { const d = Number(e.target.closest('[data-p]')?.dataset.p); if (d) this.openShop(npc, goods, page + d); };
    for (const [type, money] of goods.slice(page * 40, page * 40 + 40)) {
      const d = this.data.items[type] ?? {};
      const cell = document.createElement('div');
      cell.className = 'slot';
      cell.innerHTML = `<img src="/icon/${type}.webp" alt="">`;
      const price = money === 1 ? `${(d.cp ?? 0).toLocaleString('fr-FR')} CPs` : `${(d.p ?? 0).toLocaleString('fr-FR')} argent`;
      // Classe à laquelle l'objet est destiné : en rouge (et case teintée) si ce n'est pas la tienne.
      const classOk = !d.prof || profOk(Math.floor((this.u?.profession ?? 0) / 10) * 10 + 9, d.prof);
      if (!classOk) cell.classList.add('notmine');
      else if ((d.lv ?? 0) > (this.u?.level ?? 999) || (d.ws ?? 0) > (this.getWeapons?.()?.get(Math.floor(type / 1000))?.level ?? 0)) cell.classList.add('locked');
      cell.title = `§y${this.itemName(type)}\nPrix : ${price}` + (d.prof ? `\n${classOk ? '' : '§r'}Classe : ${profName(d.prof)}` : '')
        + (d.lv ? `\n${(this.u?.level ?? 0) >= d.lv ? '' : '§r'}Niveau requis : ${d.lv}` : '')
        + (d.ws ? `\n${(this.getWeapons?.()?.get(Math.floor(type / 1000))?.level ?? 0) >= d.ws ? '' : '§r'}Maîtrise d'arme requise : niveau ${d.ws}` : '')
        + (BOOK_DESC[type] ? `\n§g${BOOK_DESC[type]}` : '')
        + (('ontouchstart' in window) ? '\n\nToucher : acheter · appui long : en lot' : '\n\nClic : acheter · clic droit : en lot');
      let longPress = 0, held = false;
      cell.onclick = () => { if (held) { held = false; return; } this.onBuy(npc.id, type, 1); };
      cell.oncontextmenu = (e) => { e.preventDefault(); this.openBatch(npc.id, type, money === 1); };
      cell.addEventListener('touchstart', () => { held = false; longPress = setTimeout(() => { held = true; this.openBatch(npc.id, type, money === 1); }, 550); }, { passive: true });
      cell.addEventListener('touchend', () => clearTimeout(longPress));
      cell.addEventListener('touchmove', () => clearTimeout(longPress), { passive: true });
      grid.appendChild(cell);
    }
    $('shop').style.display = 'block';
    this.toggleInventory(true);
  }

  closeShop() { this.shopNpc = 0; $('shop').style.display = 'none'; this.renderInventory(); }

  /** Achat en lot (fenêtre du client 5611) : quantité au choix, raccourcis 2 / 5 / 10 / Max. */
  openBatch(npc, type, cps) {
    const d = this.data.items[type] ?? {};
    const unit = cps ? (d.cp ?? 0) : (d.p ?? 0);
    const purse = cps ? (this.u?.cps ?? 0) : (this.u?.silver ?? 0);
    const free = 40 - [...this.items.values()].filter((i) => i.position === 0).length;
    const max = Math.max(0, Math.min(free, unit ? Math.floor(purse / unit) : free));
    let el = document.getElementById('batchbuy');
    if (!el) {
      el = document.createElement('div');
      el.id = 'batchbuy';
      el.innerHTML = `<img class="bb-icon" alt=""><div class="bb-info"><b class="bb-n"></b><div class="bb-price"></div>
        <label>Quantité <input class="bb-q" type="number" min="1" inputmode="numeric"></label><div class="bb-total"></div></div>
        <div class="bb-quick"><button data-n="2" class="x" style="background-image:url(/ui/x/batchbuy02.webp)"></button><button data-n="5" class="x" style="background-image:url(/ui/x/batchbuy05.webp)"></button><button data-n="10" class="x" style="background-image:url(/ui/x/batchbuy10.webp)"></button><button data-n="max" class="x wide" style="background-image:url(/ui/x/batchbuymax.webp)"></button></div>
        <div class="bb-act"><button class="x ok" style="background-image:url(/ui/x/batchbuy_racepoint.webp)" title="Confirmer"></button><button class="x ko" style="background-image:url(/ui/x/batchbuy_cancel.webp)" title="Annuler"></button></div>`;
      document.body.appendChild(el);
      const css = document.createElement('style');
      css.textContent = `
#batchbuy { position: fixed; left: 50%; top: 40%; transform: translate(-50%, -50%); width: 329px; height: 199px; z-index: 40;
  background: url(/ui/x/batchbuybg.webp) 0 0 / 100% 100%; font: 12px Arial, sans-serif; color: #e8e2c8; }
#batchbuy .bb-icon { position: absolute; left: 30px; top: 30px; width: 80px; height: 80px; object-fit: contain; }
#batchbuy .bb-info { position: absolute; left: 136px; top: 20px; right: 16px; line-height: 19px; }
#batchbuy .bb-n { color: #ffe9a8; }
#batchbuy .bb-q { width: 64px; margin-left: 6px; background: #0d2633; color: #fff; border: 1px solid #6a8a99; font: 12px Arial; }
#batchbuy .bb-total { color: #9fe39f; }
#batchbuy button.x { border: 0; padding: 0; cursor: pointer; background: center / 100% 100% no-repeat transparent; }
#batchbuy .bb-quick { position: absolute; left: 136px; top: 104px; display: flex; gap: 6px; }
#batchbuy .bb-quick button { width: 28px; height: 28px; }
#batchbuy .bb-quick button.wide { width: 46px; }
#batchbuy .bb-act { position: absolute; left: 0; right: 0; bottom: 14px; display: flex; justify-content: center; gap: 18px; }
#batchbuy .bb-act button { width: 104px; height: 26px; }`;
      document.head.appendChild(css);
    }
    const q = el.querySelector('.bb-q');
    const fmt = (n) => n.toLocaleString('fr-FR') + (cps ? ' CPs' : ' argent');
    const refresh = () => {
      const n = Math.max(1, Math.min(max || 1, Number(q.value) || 1));
      el.querySelector('.bb-total').textContent = `Total : ${fmt(n * unit)}`;
      return n;
    };
    el.querySelector('.bb-icon').src = `/icon/${type}.webp`;
    el.querySelector('.bb-n').textContent = this.itemName(type);
    el.querySelector('.bb-price').textContent = `Prix : ${fmt(unit)} · max ${max}`;
    q.max = Math.max(1, max); q.value = Math.min(1, max) || 1; q.oninput = refresh; refresh();
    el.querySelectorAll('.bb-quick button').forEach((b) => { b.onclick = () => { q.value = b.dataset.n === 'max' ? max : Math.min(max, Number(b.dataset.n)); refresh(); }; });
    el.querySelector('.ok').onclick = () => { const n = refresh(); el.style.display = 'none'; if (max > 0) this.onBuy(npc, type, n); };
    el.querySelector('.ko').onclick = () => { el.style.display = 'none'; };
    el.style.display = 'block';
    q.focus(); q.select();
  }

  /* ---------------------------------------------------------------- skills */
  setSkill(type, level, exp) {
    this.skills.set(type, { level, exp });
    this.renderSkills();
  }

  /** Bulle d'une compétence comme le client d'origine : nom, niveau, progression, mana, niveau requis. */
  skillInfo(type) {
    const m = this.data.magic[type] ?? {}, sk = this.skills.get(type), lvl = sk?.level ?? 0;
    const need = m.ne?.[lvl] ?? 0, max = !need || lvl >= (m.ne?.length ?? 1) - 1;
    const pct = max ? 100 : Math.min(100, ((sk?.exp ?? 0) * 100) / need);
    const lines = [m.n ?? `Compétence ${type}`, `Niveau ${lvl}${max ? ' (maximum)' : ` · ${pct.toFixed(1)} %`}`];
    if (!max) lines.push(`Expérience ${(sk?.exp ?? 0).toLocaleString('fr-FR')} / ${need.toLocaleString('fr-FR')}`);
    if (m.mp?.[lvl]) lines.push(`Mana : ${m.mp[lvl]}`);
    if (m.xp === 1) lines.push('Compétence XP (jauge XP pleine)');
    if (this.isPassive(type)) lines.push('Passif : agit tout seul, inutile de le lancer');
    // Description d'origine (anglais) du client : MagicEffect.ini / MagicType.dat.
    const d = (this.magicDesc ?? globalThis.__magicDesc)?.[type], txt = d && (d[Math.min(lvl, d.length - 1)] ?? d.find(Boolean));
    if (txt && !/^(Upgradable|Fixed|Magic attack)$/i.test(txt)) lines.push('', ...wrapText(txt, 52));
    const req = m.nl?.[lvl] ?? 0;
    if (!max && req && (this.u?.level ?? 0) < req) lines.push(`Progression bloquée avant le niveau ${req}`);
    return { text: lines.join('\n'), level: lvl, pct, max };
  }

  /** Compétence passive (Black Spot, Adrenaline Rush, Windstorm, Triple Attack…) : ni active, ni en raccourci. */
  isPassive(type) {
    const m = this.data.magic[type];
    if ([58, 59].includes(m?.sort) || [10490, 11140].includes(Number(type))) return true;
    const d = (this.magicDesc ?? globalThis.__magicDesc)?.[type];
    return !!d?.some((t) => t && /^(a )?passive skill|^passive/i.test(t));
  }

  selectSkill(type) {
    if (this.isPassive(type)) { this.activeSkill = 0; this.renderSkills(); return; }
    this.activeSkill = this.activeSkill === type ? 0 : type;
    this.renderSkills();
  }

  renderSkills() {
    const bar = $('skills');
    bar.innerHTML = '';
    let i = 1;
    for (const [type, s] of this.skills) {
      const m = this.data.magic[type];
      const b = document.createElement('button');
      b.className = 'skill' + (this.activeSkill === type ? ' on' : '');
      b.innerHTML = `<small>F${i++}</small>${esc(m?.n ?? type)}<small>niv. ${s.level}</small>`;
      b.title = 'Sélectionner, puis clic droit sur une cible ou un point du sol';
      b.onclick = () => this.selectSkill(type);
      bar.appendChild(b);
    }
    bar.style.display = this.skills.size ? 'flex' : 'none';
  }

  /* ---------------------------------------------------------------- NPC dialog */
  dialogPacket(p) {
    // 4 = avatar, 1 = text, 2 = option, 3 = input, 100 = show
    this.dialog ??= { text: [], options: [], avatar: 0 };
    if (p.interaction === 4) this.dialog.avatar = p.data;
    else if (p.interaction === 1) this.dialog.text.push(p.text);
    else if (p.interaction === 2) this.dialog.options.push({ index: p.option, text: p.text });
    else if (p.interaction === 3) this.dialog.options.push({ index: p.option, text: p.text, input: true });
    else if (p.interaction === 100) this.showDialog();
  }

  showDialog() {
    const d = this.dialog;
    this.dialog = null;
    if (!d) return;
    const w = $('dialog');
    // Portrait du PNJ (ani/NpcFace.Ani) envoyé par le script, texte et choix comme dans le client d'origine.
    w.className = d.avatar ? '' : 'noface';
    w.innerHTML = (d.avatar ? `<div class="dlg-face" style="background-image:url(/ui/face/${d.avatar}.webp)"></div>` : '')
      + '<div class="dlg-x" title="Fermer">✕</div><div class="dlg-body"></div>';
    w.querySelector('.dlg-x').onclick = () => this.closeDialog();
    const body = w.querySelector('.dlg-body');
    body.innerHTML = `<div class="dlg-text">${d.text.map(esc).join(' ').replace(/~/g, ' ').replace(/`/g, '’')}</div>`;
    for (const o of d.options) {
      if (o.input) {
        const row = document.createElement('div');
        row.className = 'dlg-input';
        row.innerHTML = `<input maxlength="60"><button>${esc(o.text || 'Valider')}</button>`;
        row.querySelector('button').onclick = () => { this.onAnswer(o.index, row.querySelector('input').value); this.closeDialog(); };
        body.appendChild(row);
        continue;
      }
      const b = document.createElement('button');
      b.className = 'dlg-opt';
      b.textContent = o.text.replace(/~/g, ' ').replace(/`/g, '’');
      b.onclick = () => { this.closeDialog(); if (o.index !== 255) this.onAnswer(o.index, ''); };
      body.appendChild(b);
    }
    if (!d.options.length) {
      const b = document.createElement('button');
      b.className = 'dlg-opt'; b.textContent = 'Fermer'; b.onclick = () => this.closeDialog();
      body.appendChild(b);
    }
    const k = Math.min(1, (innerWidth - 12) / 544);
    w.style.transform = k < 1 ? `scale(${k})` : '';
    w.style.display = 'block';
  }

  closeDialog() { $('dialog').style.display = 'none'; }

  /* ---------------------------------------------------------------- effects */
  // Chiffres de dégâts d'origine (3DEffect.ini « downnumber » bleus = infligés, « upnumeber » rouges = subis),
  // en mélange additif comme dans le jeu. Animation reprise des modèles C3 (46 images à 33 ms) : le nombre grossit
  // (×0,4 → ×1) en glissant un peu à droite, reste affiché, puis s'efface en descendant (bleu) ou en montant (rouge).
  damage(screenX, screenY, value, received) {
    const el = document.createElement('div');
    el.className = `dmg cnt ${received ? 'up' : 'down'}`;
    if (value > 0) {
      // Police du compteur Ko (clients récents) : bleue pour les dégâts infligés, jaune pour les dégâts subis.
      const tag = received ? 'y' : 'b';
      el.innerHTML = String(value).split('').map((d) => `<img src="/ui/count/${tag}${d}.webp" alt="">`).join('');
    } else { el.textContent = 'Miss'; el.classList.add('miss'); }
    const n = (this.dmgSeq = ((this.dmgSeq ?? 0) + 1) % 4);
    el.style.left = `${screenX + (n - 1.5) * 5}px`; el.style.top = `${screenY - 6 - n * 5}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1550);
  }

  /** Montant soigné : police du compteur Ko, teintée selon le sort (vert : vie, bleu : mana, or : SpiritHealing). */
  heal(screenX, screenY, value, kind = 'life') {
    const el = document.createElement('div');
    el.className = `dmg cnt up heal-${kind}`;
    el.innerHTML = `<b class="plus">+</b>` + String(value).split('').map((d) => `<img src="/ui/count/${kind === 'mana' ? 'b' : 'y'}${d}.webp" alt="">`).join('');
    el.style.left = `${screenX}px`; el.style.top = `${screenY - 16}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1550);
  }

  // Infobulle immédiate (remplace la bulle native du navigateur, lente à apparaître).
  initTips() {
    const tip = document.createElement('div');
    tip.id = 'tip'; document.body.append(tip);
    let cur = null;
    addEventListener('mouseover', (e) => {
      // Tactile : pas de survol (Safari en simule un à chaque toucher et la bulle restait affichée).
      if (document.body.classList.contains('touch')) { if (cur !== null || !e.target.closest('.slot, .cslot')) tip.style.display = 'none'; cur = null; return; }
      const el = e.target.closest('[title], [data-tip]');
      if (el?.title) { el.dataset.tip = el.title; el.removeAttribute('title'); }
      cur = el?.dataset.tip ? el : null;
      tip.style.display = cur ? 'block' : 'none';
      if (cur) renderTip(tip, cur.dataset.tip);
    });
    addEventListener('mousemove', (e) => {
      if (!cur) return;
      tip.style.left = `${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 6)}px`;
      tip.style.top = `${Math.max(6, e.clientY - tip.offsetHeight - 10)}px`;
    });
  }

  /** Mort : fantôme libre de ses mouvements, résurrection après 20 s ; « ici » seulement sous bénédiction (Praying Stone). */
  setDead(dead, blessed = false) {
    clearInterval(this.reviveTimer);
    $('revive').style.display = dead ? 'block' : 'none';
    if (!dead) { this.deadAt = 0; return; }
    this.deadAt ||= Date.now();
    const city = $('revive-btn'), here = $('revive-here'), sub = $('revive-sub');
    here.style.display = blessed ? '' : 'none';
    const tick = () => {
      const left = Math.ceil(20 - (Date.now() - this.deadAt) / 1000);
      city.disabled = here.disabled = left > 0;
      sub.textContent = left > 0 ? `Vous êtes mort · résurrection dans ${left} s` : 'Vous êtes mort';
      if (left <= 0) clearInterval(this.reviveTimer);
    };
    tick(); this.reviveTimer = setInterval(tick, 250);
  }
}
