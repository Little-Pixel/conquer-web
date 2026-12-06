import { prefs } from './prefs.js';
// Chasse automatique (absente du client 5187) : autour du point de départ, le héros attaque le monstre le plus
// proche, ramasse le butin choisi, boit ses potions quand la vie ou la mana baissent et lance ses compétences XP.
// Tout passe par les mêmes actions que les clics du joueur (aucun privilège côté serveur).

const KEY = 'co-autohunt';
const DEF = { radius: 12, hp: 50, mp: 30, loot: 'rare', skill: false, xp: true, roam: false,
  pick: { money: true, refined: true, unique: true, elite: true, super: true, gems: true, meteor: true, db: true, cpbag: true, plus: true } };
const MONEY = (t) => t >= 1090000 && t < 1092000;
// Précieux : argent, DragonBall, météore, gemmes, pierres +n et équipement Raffiné ou mieux.
const RARE = (t) => MONEY(t) || t === 1088000 || t === 1088001 || Math.floor(t / 1000) === 700 || Math.floor(t / 1000) === 730 || (t >= 729000 && t <= 729009)
  || (t < 1000000 && Math.floor(t / 1000) !== 700 && t % 10 >= 6);
// Filtre personnalisé : chaque famille d'objets cochée est ramassée.
const PICK = [
  ['money', 'Argent', MONEY],
  ['refined', 'Raffiné', (t) => t < 1000000 && Math.floor(t / 1000) !== 700 && t % 10 === 6],
  ['unique', 'Unique', (t) => t < 1000000 && Math.floor(t / 1000) !== 700 && t % 10 === 7],
  ['elite', 'Élite', (t) => t < 1000000 && Math.floor(t / 1000) !== 700 && t % 10 === 8],
  ['super', 'Super', (t) => t < 1000000 && Math.floor(t / 1000) !== 700 && t % 10 === 9],
  ['gems', 'Gemmes', (t) => Math.floor(t / 1000) === 700],
  ['plus', 'Pierres +n', (t) => Math.floor(t / 1000) === 730],
  ['meteor', 'Météores', (t) => t === 1088001],
  ['db', 'DragonBalls', (t) => t === 1088000],
  ['cpbag', 'Sacs de CPs', (t) => t >= 729000 && t <= 729009],
];

const CSS = `
#cw-hunt { right: 140px; top: 260px; width: 290px; padding: 26px 14px 12px; background: rgba(12,30,40,.94); border: 2px solid #b8923a; border-radius: 6px;
  box-shadow: 0 8px 30px rgba(0,0,0,.6); font-size: 11px; color: #e8dcc0; }
#cw-hunt .hrow { display: flex; justify-content: space-between; align-items: center; margin: 5px 0; gap: 6px; }
#cw-hunt .hrow > span { white-space: nowrap; } #cw-hunt .hrow b { min-width: 46px; text-align: right; font-weight: normal; color: #ffe9a8; }
#cw-hunt input[type=range] { width: 100px; margin: 0; accent-color: #c9a94a; }
#cw-hunt label { display: flex; align-items: center; gap: 6px; font-size: 11px; color: #e8dcc0; }
#cw-hunt input[type=checkbox] { width: auto; margin: 0; } #cw-hunt select { width: auto; margin: 0; font-size: 11px; background: #0f2633; color: #f3e2a8; border: 1px solid #7d6a35; }
#cw-hunt .hgo { width: 100%; margin: 8px 0 0; padding: 6px; font: bold 12px Verdana; letter-spacing: 0; border: 1px solid #c9a94a; border-radius: 3px; cursor: pointer;
  background: linear-gradient(#3f8a3a, #1f4f1c); color: #fff; }
#cw-hunt .hgo.on { background: linear-gradient(#8a3a3a, #4f1c1c); }
#cw-hunt .hpick { display: none; grid-template-columns: 1fr 1fr; gap: 2px 8px; margin: 2px 0 6px; padding: 5px 6px; border: 1px solid #3c5560; border-radius: 3px; background: rgba(0,0,0,.25); }
#cw-hunt .hpick.on { display: grid; }
#cw-hunt .hstat { margin-top: 6px; color: #9fc0d3; min-height: 14px; }
#hunt-badge { position: fixed; left: 50%; top: 52px; transform: translateX(-50%); display: none; z-index: 22; padding: 3px 12px; border: 1px solid #c9a94a;
  border-radius: 12px; background: rgba(40,20,10,.8); color: #ffe27a; font: bold 12px Verdana; cursor: pointer; text-shadow: 1px 1px 0 #000; }
`;

export class AutoHunt {
  constructor(api) {
    this.api = api;           // { state, chat, attack, castSkill, pickUp, walkTo, useItem, frame }
    this.on = false;
    this.load();
    this.skip = new Map();    // id → instant jusqu'auquel on l'ignore (cible inaccessible, butin refusé)
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    this.badge = Object.assign(document.createElement('div'), { id: 'hunt-badge', textContent: '⚔ Chasse auto · clic : arrêter' });
    this.badge.onclick = () => this.stop('Chasse automatique arrêtée.');
    document.body.append(this.badge);
    this.timer = setInterval(() => this.tick(), 350);
  }

  load() { this.o = { ...DEF, ...(prefs.get(KEY) ?? {}) }; }
  save() { prefs.set(KEY, this.o); }

  /** Panneau de réglages (fenêtre classique). */
  panel(frame) {
    const o = this.o;
    const w = frame('cw-hunt', `<div class="cw-title" style="top:6px">Chasse automatique</div>
      <div class="hrow"><span>Rayon (cases)</span><input type="range" min="4" max="40" data-k="radius"><b data-v="radius"></b></div>
      <div class="hrow"><span>Potion de vie sous</span><input type="range" min="0" max="90" step="5" data-k="hp"><b data-v="hp"></b></div>
      <div class="hrow"><span>Potion de mana sous</span><input type="range" min="0" max="90" step="5" data-k="mp"><b data-v="mp"></b></div>
      <div class="hrow"><span>Ramasser</span><select data-k="loot"><option value="all">tout</option><option value="rare">argent et objets précieux</option><option value="precious">objets précieux seulement</option><option value="money">l'argent seulement</option><option value="custom">personnalisé…</option><option value="none">rien</option></select></div>
      <div class="hpick">${PICK.map(([k, n]) => `<label><input type="checkbox" data-p="${k}"> ${n}</label>`).join('')}</div>
      <div class="hrow"><label><input type="checkbox" data-k="roam"> Poursuivre les monstres hors zone (la zone suit le héros)</label></div>
      <div class="hrow"><label><input type="checkbox" data-k="skill"> Attaquer avec la compétence active</label></div>
      <div class="hrow"><label><input type="checkbox" data-k="xp"> Lancer les compétences XP</label></div>
      <button class="hgo">Démarrer</button><div class="hstat"></div>
      <div class="cw-hint" style="position:static;margin-top:6px">Touche H : démarrer / arrêter. La chasse s'arrête si tu meurs, changes de carte ou cliques pour te déplacer.</div>`);
    const sync = () => {
      for (const i of w.querySelectorAll('[data-k]')) { if (i.type === 'checkbox') i.checked = !!o[i.dataset.k]; else i.value = o[i.dataset.k]; }
      for (const b of w.querySelectorAll('[data-v]')) b.textContent = b.dataset.v === 'radius' ? `${o.radius}` : o[b.dataset.v] ? `${o[b.dataset.v]} %` : 'jamais';
      o.pick = { ...DEF.pick, ...o.pick };
      for (const i of w.querySelectorAll('[data-p]')) i.checked = !!o.pick[i.dataset.p];
      w.querySelector('.hpick').classList.toggle('on', o.loot === 'custom');
      const g = w.querySelector('.hgo'); g.textContent = this.on ? 'Arrêter' : 'Démarrer'; g.classList.toggle('on', this.on);
    };
    w.addEventListener('input', (e) => {
      if (e.target.dataset.p) { o.pick = { ...DEF.pick, ...o.pick, [e.target.dataset.p]: e.target.checked }; this.save(); return; }
      const k = e.target.dataset.k; if (!k) return;
      o[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.tagName === 'SELECT' ? e.target.value : Number(e.target.value);
      this.save(); sync();
    });
    w.querySelector('.hgo').onclick = () => { this.toggle(); sync(); };
    this.el = w; this.sync = sync;
    sync();
    return w;
  }

  toggle() { if (this.on) this.stop('Chasse automatique arrêtée.'); else this.start(); }

  start() {
    const { state } = this.api, h = state.hero;
    if (!h || h.dead) return;
    this.on = true;
    this.home = [...h.cell];
    this.map = state.mapId;
    this.target = 0; this.since = 0; this.lastPot = 0; this.lastCast = 0; this.lastAct = 0;
    this.badge.style.display = 'block';
    this.api.chat(`Chasse automatique : rayon de ${this.o.radius} cases autour de (${this.home[0]}, ${this.home[1]}).`, 'sys');
    this.sync?.();
  }

  stop(msg) {
    if (!this.on) return;
    this.on = false;
    this.badge.style.display = 'none';
    this.api.state.attackTarget = 0;
    if (msg) this.api.chat(msg, 'sys');
    this.sync?.();
  }

  status(t) { const s = this.el?.querySelector('.hstat'); if (s) s.textContent = t; }

  dist(a, b) { return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); }

  tick() {
    if (!this.on) return;
    const { state } = this.api, h = state.hero, u = state.user, now = performance.now();
    if (!h || !u) return this.stop();
    if (h.dead || h.ghost) return this.stop('Chasse automatique arrêtée : tu es mort.');
    if (state.mapId !== this.map) return this.stop('Chasse automatique arrêtée : changement de carte.');

    // 1. Potions (les plus efficaces d'abord), au plus une par seconde.
    if (now - this.lastPot > 1000) {
      const need = (cur, max, pct) => max && pct && cur < (max * pct) / 100;
      const pick = (field) => {
        let best = null;
        for (const it of state.ui.items.values()) {
          const d = state.data.items[it.itemtype];
          if (it.position !== 0 || !d?.[field] || Math.floor(it.itemtype / 1000) < 1000) continue;
          if (!best || d[field] > state.data.items[best.itemtype][field]) best = it;
        }
        return best;
      };
      const pot = need(u.hp, u.maxHp, this.o.hp) ? pick('hp') : need(u.mp, u.maxMp, this.o.mp) ? pick('mp') : null;
      if (pot) { this.api.useItem(pot); this.lastPot = now; }
    }

    // 2. Compétences XP quand la jauge est pleine (celles qui s'appliquent au héros : Superman, Cyclone…).
    if (this.o.xp && u.xpFull && now - this.lastCast > 1500) {
      const xp = [...state.ui.skills.keys()].find((t) => state.data.magic[t]?.xp === 1 && state.data.magic[t]?.target === 2);
      if (xp) { this.api.castSkill(xp, h); this.lastCast = now; return; }
    }

    if (h.moving && now - this.lastAct < 1500) return;   // laisse finir le déplacement en cours

    // 3. Butin à portée (sans s'éloigner de la zone).
    const bagFull = [...state.ui.items.values()].filter((i) => i.position === 0).length >= 40;
    const pick = { ...DEF.pick, ...this.o.pick };
    const kind = (t) => this.o.loot === 'all' ? true : this.o.loot === 'rare' ? RARE(t) : this.o.loot === 'precious' ? RARE(t) && !MONEY(t)
      : this.o.loot === 'money' ? MONEY(t) : this.o.loot === 'custom' ? PICK.some(([k, , f]) => pick[k] && f(t)) : false;
    const wanted = (t) => kind(t) && (!bagFull || MONEY(t));
    let loot = null;
    for (const g of state.ground.values()) {
      if ((this.skip.get(g.id) ?? 0) > now || !wanted(g.itemtype)) continue;
      const d = this.dist(h.cell, [g.x, g.y]);
      if (d <= (this.o.roam ? 12 : 8) && (this.o.roam || this.dist(this.home, [g.x, g.y]) <= this.o.radius + 2) && (!loot || d < loot.d)) loot = { g, d };
    }
    if (loot && !state.attackTarget) {
      this.skip.set(loot.g.id, now + 4000);
      this.api.pickUp(loot.g); this.lastAct = now;
      this.status(`Ramasse ${state.data.items[loot.g.itemtype]?.n ?? 'un objet'}`);
      return;
    }

    // 4. Cible : la courante si elle vit encore, sinon le monstre le plus proche de la zone.
    let t = state.entities.get(this.target);
    if (!t || t.dead || t.kind !== 'monster') {
      t = null;
      let best = null;
      for (const a of state.entities.values()) {
        if (a.kind !== 'monster' || a.dead || a.pet || (this.skip.get(a.id) ?? 0) > now) continue;
        if (/guard|patrol/i.test(a.name ?? '')) continue;
        const lv = state.data.monsters?.[a.name]?.lv ?? 0;
        if (lv > (u.level ?? 1) + 25) continue;
        if (!this.o.roam && this.dist(this.home, a.cell) > this.o.radius) continue;
        const d = this.dist(h.cell, a.cell);
        if (this.o.roam && d > this.o.radius) continue;
        if (!best || d < best.d) best = { a, d };
      }
      if (best) { t = best.a; this.target = t.id; this.since = now; this.lastHp = t.hp; if (this.o.roam) this.home = [...h.cell]; }
    }
    if (!t) {
      this.target = 0;
      // Plus aucune cible : le serveur continuerait de frapper la dernière (cible invisible) → on arrête le combat.
      if (state.attackTarget) this.api.stopBattle?.();
      if (this.dist(h.cell, this.home) > 2) { this.api.walkTo(this.home); this.lastAct = now; this.status('Retour au point de départ…'); }
      else this.status('En attente de monstres…');
      return;
    }

    // Cible inaccessible ou qui ne perd pas de vie : on l'ignore un moment.
    if (t.hp !== this.lastHp) { this.lastHp = t.hp; this.since = now; }
    if (now - this.since > 12000) { this.skip.set(t.id, now + 30000); this.target = 0; state.attackTarget = 0; return; }

    this.status(`Attaque ${t.name}`);
    // Compétence active : lancée tant que mana / endurance suffisent ; sinon attaques normales jusqu'à ce que
    // les réserves remontent (3 fois le coût, plafonné au maximum), puis on enchaîne à nouveau les compétences.
    let skill = this.o.skill && state.ui.activeSkill;
    if (skill) {
      if (this.resting) { if (this.api.skillReady?.(skill, 3)) this.resting = false; else skill = 0; }
      else if (this.api.skillReady && !this.api.skillReady(skill)) { this.resting = true; skill = 0; }
    }
    if (skill) {
      if (now - this.lastCast > 900) { this.api.castSkill(skill, t); this.lastCast = now; this.lastAct = now; }
    } else if (state.attackTarget !== t.id || now - this.lastAct > 2500) {
      this.api.attack(t); this.lastAct = now;
    }
  }
}
