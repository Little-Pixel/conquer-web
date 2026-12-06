import { prefs } from './prefs.js';
// Barre principale classique de Conquer (5187), reconstruite avec les images d'origine du client.
// Les positions viennent de ini/GUI.ini (dialogue 130, 1024 × 141) ; les images de ani/Control.Ani.

const U = (n) => `/ui/${n}.webp`;
const W = 1024, H = 141;

// Boutons de la grille (GUI.ini 130-xxxx) : [x, y, image, clé]
const BUTTONS = [
  [502, 94, 'QueryBtn', 'status', 'Statut (S)'],
  [552, 94, 'GoodBtn', 'items', 'Objets (I)'],
  [602, 94, 'SkillBtn', 'friend', 'Amis'],
  [652, 94, 'PkSafe', 'pk', 'Mode PK'],
  [502, 119, 'FaceBtn', 'action', 'Actions'],
  [552, 119, 'ChatBtn', 'trade', 'Échange'],
  [602, 119, 'GroupBtn', 'team', 'Équipe'],
  [652, 119, 'SetBtn', 'options', 'Options'],
  [702, 119, 'LevWordBtn', 'message', 'Messages'],
];
const PK = [['PkFree', 'PK libre'], ['PkSafe', 'Paix'], ['PkGroup', 'Équipe'], ['PkArre', 'Capture']];

const CSS = `
#cbar { position: fixed; left: 50%; bottom: 0; width: ${W}px; height: ${H}px; transform-origin: 50% 100%;
  display: none; z-index: 20; user-select: none; overflow: hidden; font: 11px Verdana, sans-serif; }
#cbar .seg { position: absolute; background-repeat: no-repeat; pointer-events: none; }
#cbar .btn { position: absolute; width: 48px; height: 22px; background-repeat: no-repeat; cursor: pointer; }
#cbar .btn:active, #cbar .btn.on { filter: brightness(1.35); }
#cbar .btn.off { filter: grayscale(.7) brightness(.8); }
#cbar .chk { position: absolute; width: 22px; height: 22px; cursor: pointer; background-repeat: no-repeat; }
#cbar .orb { position: absolute; background-repeat: no-repeat; pointer-events: none; transition: clip-path .25s; }
#cbar .orb-hit { position: absolute; left: 4px; top: 54px; width: 88px; height: 86px; border-radius: 50%; }
#cbar .xp { position: absolute; left: 99px; top: 97px; width: 398px; height: 6px; overflow: hidden; }
#cbar .xp div { height: 100%; width: 0; background: linear-gradient(#ffe98a, #c79a1e); box-shadow: 0 0 4px #ffd34a; transition: width .3s; }
#cbar .lvl { position: absolute; left: 30px; top: 0; width: 36px; text-align: center; color: #ffe9a8; font: bold 12px Verdana, sans-serif;
  text-shadow: 1px 1px 0 #000, 0 0 3px #000; pointer-events: none; }
#cbar .cslot { position: absolute; width: 36px; height: 36px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
#cbar .cslot img { width: 36px; height: 36px; display: block; }
#cbar .magic img { width: 40px; height: 40px; margin: 2px 0 0 3px; display: block; }
#cbar .cslot span { color: #fff; font: 9px/1.05 Verdana, sans-serif; text-align: center; text-shadow: 1px 1px 0 #000; }
#cbar .cslot b { position: absolute; right: 1px; bottom: 0; color: #fff; font: bold 10px Verdana, sans-serif; text-shadow: 1px 1px 0 #000, 0 0 2px #000; pointer-events: none; }
#cbar .cslot.empty img { filter: grayscale(1) brightness(.5); }
#cbar .cslot.on { box-shadow: inset 0 0 0 2px #ffe27a, 0 0 6px #ffe27a; }
#cbar .magic { position: absolute; left: 753px; top: 96px; width: 47px; height: 44px; cursor: pointer; }
#cbar .tip { position: absolute; pointer-events: none; }
#cwin-status { left: 20px; top: 70px; width: 230px; }
#cwin-skills { left: 50%; bottom: 160px; transform: translateX(-50%); width: min(520px, 94vw); }
#cwin-options { left: 50%; bottom: 160px; transform: translateX(-50%); width: 260px; }
.cstat { display: flex; justify-content: space-between; padding: 3px 0; border-bottom: 1px solid #3a2d18; font-size: 13px; }
.cstat b { color: var(--gold); font-weight: normal; }
.cskills { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
.cskill { display: flex; gap: 6px; align-items: center; padding: 4px; border: 1px solid #3a2d18; cursor: pointer; font-size: 12px; }
.cskill img { width: 32px; height: 32px; } .cskill.on { border-color: #ffe27a; } .cskill small { color: #9a8a6a; display: block; }
#cbar .xpring { position: absolute; left: -1px; top: 50px; width: 128px; height: 128px; pointer-events: none; background-repeat: no-repeat;
  -webkit-mask: conic-gradient(from 180deg at 47px 45px, #000 var(--p, 0%), transparent 0); mask: conic-gradient(from 180deg at 47px 45px, #000 var(--p, 0%), transparent 0); }
#cbar .xpring.full { -webkit-mask: none; mask: none; animation: xpblink .6s steps(2) infinite; }
@keyframes xpblink { 50% { filter: brightness(1.8); } }
#cxpsk { position: fixed; display: none; gap: 4px; z-index: 21; padding: 4px; background: rgba(10,20,28,.75); border: 1px solid #c9a94a; border-radius: 4px; }
#cxpsk div { width: 36px; height: 36px; cursor: pointer; box-shadow: 0 0 6px #ffd34a; border: 1px solid #ffe27a; }
#cxpsk img { width: 36px; height: 36px; display: block; }
#cko { position: fixed; right: 8px; display: none; z-index: 19; padding: 2px 6px 4px; pointer-events: auto; text-align: right;
  font: 11px Verdana, sans-serif; color: #ffe9a8; text-shadow: 1px 1px 0 #000, 0 0 3px #000; }
#cko .ko { display: flex; align-items: center; justify-content: flex-end; }
#cko .kn { display: flex; align-items: center; transform-origin: 100% 60%; }
#cko .kn img { height: 64px; margin-left: -18px; }
#cko .kn img.z { height: 64px; margin-left: -12px; }
#cko .kn.pop { animation: kopop .35s ease-out; }
@keyframes kopop { 0% { transform: scale(1.7); opacity: .4; } 100% { transform: scale(1); opacity: 1; } }
#cskpop { position: fixed; display: none; z-index: 25; padding: 6px; max-width: 420px; flex-wrap: wrap; gap: 4px;
  background: linear-gradient(#1b3442f0, #0c1c26f0); border: 1px solid #c9a94a; border-radius: 5px; box-shadow: 0 0 12px #000; }
#cskpop .t { width: 100%; color: #ffe9a8; font: bold 11px Verdana, sans-serif; padding: 0 2px 3px; }
#cskpop .s { position: relative; width: 44px; height: 44px; cursor: pointer; border: 1px solid #3c5566; border-radius: 3px; }
#cskpop .s img { width: 44px; height: 44px; display: block; }
#cskpop .s b { position: absolute; right: 1px; bottom: 0; color: #fff; font: bold 10px Verdana, sans-serif; text-shadow: 1px 1px 0 #000, 0 0 2px #000; }
#cskpop .s.on { border-color: #ffe27a; box-shadow: 0 0 6px #ffe27a; }
#cskpop .s:hover { filter: brightness(1.25); }
#cadmin { position: fixed; left: 10px; top: 10px; z-index: 30; width: auto; margin: 0; padding: 5px 12px; font-size: 13px; display: none; }
`;

export class ClassicBar {
  constructor({ ui, data, onPk, onWalk, onToggleMap, onSound, chat, onChar, onXpSkill, onHotSkill, onOptions, onEmotes, onEmote }) {
    Object.assign(this, { ui, data, onPk, onWalk, onToggleMap, onSound, chat, onChar, onXpSkill, onHotSkill, onOptions, onEmotes, onEmote });
    this.kills = new Map();     // nom du monstre → nombre tué
    this.pk = 3;
    this.walk = false;
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);

    const bar = this.el = document.createElement('div');
    bar.id = 'cbar';
    const seg = (x, y, w, h, img, bx, by) => `<div class="seg" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;background-image:url(${U(img)});background-position:${-bx}px ${-by}px"></div>`;
    bar.innerHTML = [
      seg(0, 11, 256, 130, 'mainDialog1', 0, 126),        // orbe + F1–F4
      seg(256, 88, 256, 53, 'mainDialog1', 0, 0),          // F5–F10
      seg(512, 86, 256, 58, 'mainDialog2', 0, 0),          // grille de boutons
      seg(768, 83, 256, 62, 'mainDialog2', 0, 62),         // « kill » + logo
      `<div class="orb" id="corb-hp" style="left:4px;top:54px;width:44px;height:86px;background-image:url(${U('ProgressHP')})"></div>`,
      `<div class="orb" id="corb-mp" style="left:52px;top:54px;width:40px;height:86px;background-image:url(${U('ProgressMP')})"></div>`,
      `<div class="orb" id="corb-hp2" style="left:52px;top:54px;width:40px;height:86px;background-image:url(${U('ProgressHP')});transform:scaleX(-1);transform-origin:18px 0;display:none"></div>`,
      `<div class="orb" id="csta" style="left:44px;top:62px;width:8px;height:72px;background-image:url(${U('ProgressForce')})" title="Endurance"></div>`,
      // Bénédiction : endurance jusqu'à 150, les 50 points en plus en jaune par-dessus la barre bleue.
      `<div class="orb" id="csta2" style="left:44px;top:62px;width:8px;height:72px;background-image:url(${U('ProgressForce')});filter:sepia(1) saturate(6) hue-rotate(5deg) brightness(1.15);pointer-events:none"></div>`,
      `<div class="xpring" id="cxpr" style="background-image:url(${U('ProgressPower')})"></div>`,
      `<div class="orb-hit" id="corb-hit"></div>`,
      `<div class="xp" id="cxp"><div></div></div>`,
      ...Array.from({ length: 10 }, (_, i) => `<div class="cslot" data-i="${i}" style="left:${93 + i * 40.7}px;top:103px"></div>`),
      ...BUTTONS.map(([x, y, img, key, tip]) => `<div class="btn" data-k="${key}" title="${tip}" style="left:${x}px;top:${y}px;background-image:url(${U(img)})"></div>`),
      `<div class="magic" id="cmagic" title="Compétences (K)"></div>`,
      `<div class="chk" id="crun" title="Marche / course" style="left:0;top:23px;background-image:url(${U('RunChk1')})"></div>`,
      `<div class="chk" id="cmap" title="Carte" style="left:72px;top:23px;background-image:url(${U('MapChk1')})"></div>`,
      `<div class="chk" id="csnd" title="Son" style="left:50px;top:11px;background-image:url(${U('ScreenMoveChk1')})"></div>`,
      `<div class="chk" id="chelp" title="Aide : clic = marcher / attaquer / parler · Ctrl+clic = sauter · clic droit = compétence active · Entrée = chat" style="left:22px;top:11px;background-image:url(${U('NpcEquip')})"></div>`,
    ].join('');
    document.body.append(bar);
    // Compétences XP (Superman, Cyclone, Tonnerre…) : proposées au-dessus de l'orbe quand la jauge XP est pleine.
    this.xpEl = Object.assign(document.createElement('div'), { id: 'cxpsk' });
    this.xpEl.onclick = (e) => { const d = e.target.closest('[data-t]'); if (d) this.onXpSkill?.(Number(d.dataset.t)); };
    document.body.append(this.xpEl);
    // Compteur « Ko » d'origine, en bas à droite : compte par type de monstre, remis à zéro à la déconnexion.
    this.koEl = Object.assign(document.createElement('div'), { id: 'cko' });
    document.body.append(this.koEl);

    this.win('status', 'Statut');
    this.win('skills', 'Compétences');
    this.win('options', 'Options');

    bar.addEventListener('click', (e) => {
      const b = e.target.closest('.btn');
      if (b) return this.press(b.dataset.k);
      const s = e.target.closest('.cslot');
      if (s) this.activate(Number(s.dataset.i));
    });
    // Grande case « Skill » : menu rapide des compétences (comme le client) pour choisir la compétence active.
    this.popEl = Object.assign(document.createElement('div'), { id: 'cskpop' });
    document.body.append(this.popEl);
    bar.querySelector('#cmagic').onclick = (e) => { e.stopPropagation(); this.toggleSkillPop(); };
    this.popEl.addEventListener('click', (e) => {
      const d = e.target.closest('.s'); if (!d) return;
      e.stopPropagation();
      this.ui.selectSkill(Number(d.dataset.t));
      if (this.ui.activeSkill !== Number(d.dataset.t)) this.ui.selectSkill(Number(d.dataset.t));
      this.toggleSkillPop(false);
    });
    this.popEl.addEventListener('mousedown', (e) => { const d = e.target.closest('.s'); if (d && e.button === 0) this.startHotDrag(e, { k: 's', t: Number(d.dataset.t) }); });
    this.popEl.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousedown', (e) => { if (this.popEl.style.display === 'flex' && !e.target.closest('#cskpop, #cmagic')) this.toggleSkillPop(false); });
    // Barre F1–F10 configurable : glisser une compétence (fenêtre K) ou un objet (inventaire) sur une case,
    // glisser une case vers une autre pour les échanger, hors de la barre pour la vider.
    this.ui.onHotkey = (i) => this.activate(i);
    this.ui.onHotDrop = (i, it) => this.setHot(i, { k: 'i', t: it.itemtype });
    this.ui.hotDrag = (e, entry) => this.startHotDrag(e, entry);
    // Clic droit = clic gauche (sélectionne / utilise) ; pour vider une case, la glisser hors de la barre.
    bar.addEventListener('contextmenu', (e) => {
      const s = e.target.closest('.cslot'); if (!s) return;
      e.preventDefault(); this.activate(Number(s.dataset.i));
    });
    bar.addEventListener('mousedown', (e) => {
      const s = e.target.closest('.cslot'); if (!s || e.button !== 0) return;
      const i = Number(s.dataset.i), entry = this.hotList()[i];
      if (entry) this.startHotDrag(e, entry, i);
    });
    bar.querySelector('#crun').onclick = () => {
      this.walk = !this.walk;
      bar.querySelector('#crun').style.backgroundImage = `url(${U(this.walk ? 'RunChk2' : 'RunChk1')})`;
      this.onWalk(this.walk);
      this.chat(this.walk ? 'Mode marche.' : 'Mode course.', 'sys');
    };
    bar.querySelector('#cmap').onclick = () => this.onToggleMap();
    bar.querySelector('#csnd').onclick = () => this.onSound();
    addEventListener('keydown', (e) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (e.key === 's' || e.key === 'S') this.onChar(0);
      if (e.key === 'k' || e.key === 'K') this.onChar(3);
    });
    addEventListener('resize', () => this.fit());
    this.fit();
  }

  show() { this.el.style.display = 'block'; this.fit(); }

  fit() {
    // Téléphone à l'horizontale (body.land) : seule la moitié gauche (orbe + raccourcis), calée à gauche.
    const land = document.body.classList.contains('land');
    const k = land ? Math.min(.85, innerHeight * .3 / H) : Math.min(1, innerWidth / W);
    this.k = k;
    this.el.style.transform = land ? `scale(${k})` : `translateX(-50%) scale(${k})`;
    document.documentElement.style.setProperty('--cbar-h', `${Math.round(H * k)}px`);
    // Ko à droite de la barre quand il y a la place (écran large), sinon juste au-dessus.
    if (this.koEl) this.koEl.style.bottom = `${innerWidth - W * k >= 2 * 200 ? Math.round(H * k * 0.45) : Math.round(H * k) + 6}px`;
    this.placeXp();
  }

  placeXp() {
    if (!this.xpEl) return;
    const r = this.el.getBoundingClientRect();
    this.xpEl.style.left = `${Math.max(4, r.left)}px`;
    this.xpEl.style.bottom = `${Math.round(innerHeight - r.top) + 4}px`;
  }

  /** Monstre tué par le héros : le compteur Ko affiche le total de la session pour le dernier type de monstre tué. */
  kill(name) {
    this.kills.set(name, (this.kills.get(name) ?? 0) + 1);
    this.lastKill = name;
    this.renderKo();
  }

  resetKo() { this.kills.clear(); this.lastKill = null; this.renderKo(); }

  renderKo() {
    const el = this.koEl, n = this.kills.get(this.lastKill) ?? 0;
    if (!n || this.koHidden) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.title = `${this.lastKill} : ${n} tué${n > 1 ? 's' : ''} cette session`;
    // Compteur d'origine : le client (KoImgString.cpp) n'utilise que la série rouge « CountK » (c3/effect/CountR),
    // chiffres puis « 斩 ». Les séries bleue et rose servent à d'autres compteurs (arène, jeux).
    const c = 'b';   // série bleue, comme les clients d'origine récents
    const digits = String(n).split('').map((d) => `<img src="${U('count/' + c + d)}" alt="">`).join('');
    el.innerHTML = `<div class="kn pop">${digits}<img class="z" src="${U('count/' + c + 'z')}" alt="Ko"></div>`;
  }

  win(key, title) {
    const w = document.createElement('div');
    w.className = 'win'; w.id = `cwin-${key}`;
    w.innerHTML = `<div class="win-title">${title} <span>✕</span></div><div class="cbody"></div>`;
    w.querySelector('.win-title span').onclick = () => this.toggle(key, false);
    document.body.append(w);
  }

  toggle(key, open) {
    const w = document.getElementById(`cwin-${key}`);
    open ??= w.style.display !== 'block';
    w.style.display = open ? 'block' : 'none';
    if (open) this.render(key);
  }

  press(key) {
    if (key === 'items') return this.ui.toggleInventory();
    if (key === 'status') return this.onChar(0);
    if (key === 'options') return this.onOptions ? this.onOptions() : this.toggle(key);
    if (key === 'action') return this.onEmotes?.();
    if (key === 'pk') { this.pk = (this.pk + 1) % PK.length; this.onPk(this.pk); this.setPk(this.pk); return; }
    this.chat('Cette fenêtre n\'est pas encore disponible.', 'sys');
  }

  setPk(mode) {
    this.pk = mode;
    const b = this.el.querySelector('.btn[data-k="pk"]');
    b.style.backgroundImage = `url(${U(PK[mode]?.[0] ?? 'PkSafe')})`;
    b.title = `Mode PK : ${PK[mode]?.[1] ?? '?'} (clic pour changer)`;
  }

  status(u) {
    this.u = u;
    const pct = (v, m) => (m ? Math.max(0, Math.min(1, v / m)) : 0);
    const hp = pct(u.hp, u.maxHp), mp = pct(u.mp, u.maxMp);
    this.el.querySelector('#corb-hp').style.clipPath = `inset(${(1 - hp) * 100}% 0 0 0)`;
    // Sans mana (archer, guerrier…), le jeu d'origine affiche la vie dans les deux moitiés de l'orbe.
    const noMana = !u.maxMp;
    this.el.querySelector('#corb-mp').style.display = noMana ? 'none' : '';
    const hp2 = this.el.querySelector('#corb-hp2');
    hp2.style.display = noMana ? '' : 'none';
    hp2.style.clipPath = `inset(${(1 - hp) * 100}% 0 0 0)`;
    this.el.querySelector('#corb-mp').style.clipPath = `inset(${(1 - mp) * 100}% 0 0 0)`;
    const blessed = (u.blessUntil ?? 0) > Date.now(), maxSta = blessed ? 150 : 100, st = u.stamina ?? 100;
    const sta = Math.max(0, Math.min(1, st / 100)), extra = Math.max(0, Math.min(1, (st - 100) / 50));
    this.el.querySelector('#csta').style.clipPath = `inset(${(1 - sta) * 100}% 0 0 0)`;
    this.el.querySelector('#csta2').style.clipPath = `inset(${(1 - extra) * 100}% 0 0 0)`;
    this.el.querySelector('#csta2').style.display = extra > 0 ? '' : 'none';
    this.el.querySelector('#csta').title = `Endurance ${st} / ${maxSta}${blessed ? ' (béni)' : ''}`;
    this.el.querySelector('#corb-hit').title = noMana ? `PV ${u.hp} / ${u.maxHp}` : `PV ${u.hp} / ${u.maxHp}\nPM ${u.mp} / ${u.maxMp}`;
    const need = this.data.levexp[u.level] ?? 0;
    const xp = need ? Math.min(1, u.exp / need) : 0;
    this.el.querySelector('#cxp div').style.width = `${xp * 100}%`;
    this.el.querySelector('#cxp').title = `Expérience : ${(xp * 100).toFixed(2)} %`;
    // Jauge XP autour de l'orbe (ProgressPower) : 0 → 100, se remplit avec le temps et les monstres tués.
    const ring = this.el.querySelector('#cxpr');
    const full = !!u.xpFull || (u.xpCircle ?? 0) >= 100;
    ring.style.setProperty('--p', `${Math.min(100, u.xpCircle ?? 0)}%`);
    ring.classList.toggle('full', full);
    ring.style.backgroundImage = `url(${U(full ? 'ProgressPowerH' : 'ProgressPower')})`;
    this.el.querySelector('#corb-hit').title += `\nXP ${Math.min(100, u.xpCircle ?? 0)} / 100${full ? ' · compétences XP prêtes !' : ''}`;
    this.renderXp(full);
    if (document.getElementById('cwin-status').style.display === 'block') this.render('status');
  }

  renderXp(full) {
    const list = full ? [...this.ui.skills.keys()].filter((t) => this.data.magic[t]?.xp === 1) : [];
    const key = list.join(',');
    if (key !== this.xpKey) {
      this.xpKey = key;
      this.xpEl.innerHTML = list.map((t) => `<div data-t="${t}" title="${(this.data.magic[t]?.n ?? t)} (compétence XP)"><img src="${U('skill/' + t)}" alt=""></div>`).join('');
    }
    this.xpEl.style.display = list.length ? 'flex' : 'none';
    if (list.length) this.placeXp();
  }

  toggleSkillPop(open = this.popEl.style.display !== 'flex') {
    const list = [...this.ui.skills.keys()].filter((t) => this.data.magic[t]?.xp !== 1);
    if (!open || !list.length) { this.popEl.style.display = 'none'; if (open) this.chat('Aucune compétence pour l\'instant.', 'sys'); return; }
    const act = this.ui.activeSkill;
    this.popEl.innerHTML = '<div class="t">Compétence active (clic droit sur une cible pour la lancer)</div>' + list.map((t) => {
      const info = this.ui.skillInfo(t);
      return `<div class="s${t === act ? ' on' : ''}" data-t="${t}" title="${info.text.replace(/"/g, '&quot;')}\nClic : choisir · glisser vers F1–F10 : raccourci"><img src="${U('skill/' + t)}" alt=""><b>${info.level}</b></div>`;
    }).join('');
    this.popEl.style.display = 'flex';
    const r = this.el.querySelector('#cmagic').getBoundingClientRect();
    const w = this.popEl.offsetWidth;
    this.popEl.style.left = `${Math.max(4, Math.min(innerWidth - w - 4, r.left + r.width / 2 - w / 2))}px`;
    this.popEl.style.bottom = `${Math.round(innerHeight - r.top) + 6}px`;
  }

  /* ---------------------------------------------------------------- barre F1–F10 */
  hotKey() { return `co-hotbar-${this.u?.name ?? ''}`; }

  /** 10 cases : null | { k: 's', t: magie } | { k: 'i', t: type d'objet }. Par défaut : les 10 premières compétences. */
  hotList() {
    if (!this.hot && this.u?.name) {
      const v = prefs.get(this.hotKey()); if (Array.isArray(v)) this.hot = v;
    }
    // Les passifs déjà posés sur la barre en sont retirés.
    if (this.hot) return this.hot.map((e) => (e?.k === 's' && this.ui.isPassive?.(e.t) ? null : e));
    const list = [...this.ui.skills.keys()].filter((t) => !this.ui.isPassive?.(t)).slice(0, 10).map((t) => ({ k: 's', t }));
    return Array.from({ length: 10 }, (_, i) => list[i] ?? null);
  }

  setHot(i, entry) {
    if (entry?.k === 's' && this.ui.isPassive?.(entry.t)) return;   // passifs : pas de raccourci
    const h = [...this.hotList()];
    h[i] = entry;
    this.hot = h;
    prefs.set(this.hotKey(), h);
    this.skills();
  }

  /** Nombre d'unités dans l'inventaire (une pile de 30 potions compte pour 30). */
  bagCount(type) { let n = 0; for (const it of this.ui.items.values()) if (it.position === 0 && it.itemtype === type) n += Math.max(1, it.stack || 1); return n; }

  activate(i) {
    const e = this.hotList()[i];
    if (!e) return;
    if (e.k === 's') return this.onHotSkill ? this.onHotSkill(e.t) : this.ui.selectSkill(e.t);
    if (e.k === 'e') return this.onEmote?.(e.t);   // action (assis, danse…) glissée depuis le menu Actions
    const it = [...this.ui.items.values()].find((x) => x.position === 0 && x.itemtype === e.t);
    if (!it) return this.chat(`Plus de ${this.ui.itemName(e.t)} dans l'inventaire.`, 'sys');
    this.ui.onUse(it, 0);
  }

  startHotDrag(e, entry, from) {
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY;
    let ghost = null;
    const move = (ev) => {
      if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      if (!ghost) {
        if (entry.k === 'e') { ghost = document.createElement('div'); ghost.className = 'emo-ghost'; ghost.textContent = entry.n ?? 'Action'; }
        else { ghost = document.createElement('img'); ghost.src = entry.k === 's' ? U('skill/' + entry.t) : `/icon/${entry.t}.webp`; }
        ghost.style.cssText = 'position:fixed;width:36px;height:36px;pointer-events:none;z-index:200;opacity:.85';
        document.body.append(ghost);
      }
      ghost.style.left = `${ev.clientX - 18}px`; ghost.style.top = `${ev.clientY - 18}px`;
    };
    const up = (ev) => {
      removeEventListener('mousemove', move); removeEventListener('mouseup', up, true);
      if (!ghost) return;
      ghost.remove();
      const block = (ce) => { ce.stopPropagation(); ce.preventDefault(); };
      addEventListener('click', block, true); setTimeout(() => removeEventListener('click', block, true), 0);
      const slot = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('#cbar .cslot');
      const h = [...this.hotList()];
      if (slot) {
        const j = Number(slot.dataset.i);
        if (from != null) [h[from], h[j]] = [h[j], h[from]]; else h[j] = entry;
      } else if (from != null) h[from] = null;   // case glissée hors de la barre : vidée
      else return;
      this.hot = h;
      prefs.set(this.hotKey(), h);
      this.skills();
    };
    addEventListener('mousemove', move); addEventListener('mouseup', up, true);
  }

  skills() {
    const slots = this.el.querySelectorAll('.cslot');
    const list = this.hotList();
    slots.forEach((s, i) => {
      const e = list[i];
      s.dataset.type = e?.k === 's' ? e.t : '';
      s.classList.toggle('on', e?.k === 's' && this.ui.activeSkill === e.t);
      s.classList.remove('empty');
      if (!e) { s.innerHTML = ''; s.title = `F${i + 1} : vide · glisser ici une compétence (fenêtre K) ou un objet de l'inventaire`; return; }
      if (e.k === 'e') {
        s.title = `F${i + 1} : ${e.n ?? 'Action'}\nClic : jouer l'action · clic droit sur la case : vider`;
        s.innerHTML = `<span class="emo">${(e.n ?? 'Action').replace(/[<&]/g, '')}</span>`;
        return;
      }
      if (e.k === 's') {
        const name = this.data.magic[e.t]?.n ?? `Compétence ${e.t}`;
        s.title = `F${i + 1} · ${this.ui.skillInfo(e.t).text}\nClic ou clic droit : sélectionner · glisser hors de la barre : vider`;
        s.innerHTML = `<img src="${U('skill/' + e.t)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:${JSON.stringify(name.slice(0, 10)).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}}))">`;
      } else {
        const n = this.bagCount(e.t);
        s.classList.toggle('empty', !n);
        s.title = `F${i + 1} : ${this.ui.itemName(e.t)} (${n} dans l'inventaire)\nClic ou clic droit : utiliser · glisser hors de la barre : vider`;
        s.innerHTML = `<img src="/icon/${e.t}.webp" alt=""><b>${n}</b>`;
      }
    });
    // La grande case « Skill » à droite affiche la compétence active, comme dans le client d'origine.
    const act = this.ui.activeSkill, mg = this.el.querySelector('#cmagic');
    mg.innerHTML = act ? `<img src="${U('skill/' + act)}" alt="" onerror="this.remove()">` : '';
    mg.title = act ? `Compétence active · ${this.ui.skillInfo(act).text}\nClic droit sur une cible pour la lancer · clic ici : changer` : 'Clic : choisir la compétence active';
    if (document.getElementById('cwin-skills').style.display === 'block') this.render('skills');
  }

  render(key) {
    const body = document.querySelector(`#cwin-${key} .cbody`);
    const u = this.u ?? {};
    if (key === 'status') {
      const need = this.data.levexp[u.level] ?? 0;
      const rows = [
        ['Nom', u.name], ['Classe', `${u.className ?? ''}${u.reborn ? ` ${'★'.repeat(u.reborn)}` : ''}`], ['Niveau', u.level],
        ['Expérience', need ? `${((u.exp / need) * 100).toFixed(2)} %` : '—'],
        ['PV', `${u.hp} / ${u.maxHp}`], ['PM', `${u.mp} / ${u.maxMp}`],
        ['Force', u.str ?? '—'], ['Agilité', u.agi ?? '—'], ['Vitalité', u.vit ?? '—'], ['Esprit', u.spi ?? '—'],
        ['Points à répartir', u.points ?? 0], ['Points PK', u.pk ?? 0],
        ['Argent', (u.silver ?? 0).toLocaleString('fr-FR')], ['CPs', (u.cps ?? 0).toLocaleString('fr-FR')],
      ];
      body.innerHTML = rows.map(([k, v]) => `<div class="cstat"><span>${k}</span><b>${v ?? '—'}</b></div>`).join('');
    } else if (key === 'skills') {
      const list = [...this.ui.skills.entries()];
      body.innerHTML = list.length ? `<div class="cskills">${list.map(([type, sk], i) => {
        const name = this.data.magic[type]?.n ?? `Compétence ${type}`;
        return `<div class="cskill${this.ui.activeSkill === type ? ' on' : ''}" data-t="${type}"><img src="${U('skill/' + type)}" alt="" onerror="this.style.visibility='hidden'"><div>${name}<small>niv. ${sk.level}${i < 10 ? ` · F${i + 1}` : ''}</small></div></div>`;
      }).join('')}</div><div class="win-sub">Clic : sélectionner la compétence active, puis clic droit sur une cible. Glisser sur F1–F10 : raccourci.</div>` : '<div class="win-sub">Aucune compétence pour l\'instant.</div>';
      body.onclick = (e) => { const c = e.target.closest('.cskill'); if (c) { this.ui.selectSkill(Number(c.dataset.t)); this.render('skills'); } };
      body.onmousedown = (e) => { const c = e.target.closest('.cskill'); if (c && e.button === 0) this.startHotDrag(e, { k: 's', t: Number(c.dataset.t) }); };
    } else if (key === 'options') {
      body.innerHTML = `<button class="small" id="copt-snd">Son : activer / couper</button>
        <button class="small" id="copt-walk">Marche / course</button>
        <div class="win-sub">Raccourcis : I inventaire · S statut · K compétences · F1–F10 compétences · Entrée chat · molette zoom</div>`;
      body.querySelector('#copt-snd').onclick = () => this.onSound();
      body.querySelector('#copt-walk').onclick = () => this.el.querySelector('#crun').click();
    }
  }
}
