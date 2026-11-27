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
#cko { position: fixed; right: 8px; display: none; z-index: 19; min-width: 120px; padding: 2px 6px 4px; cursor: pointer; text-align: right;
  font: 11px Verdana, sans-serif; color: #ffe9a8; text-shadow: 1px 1px 0 #000, 0 0 3px #000; }
#cko .ko { display: flex; align-items: center; justify-content: flex-end; gap: 2px; }
#cko .ko img { height: 34px; }
#cko .kd { width: 15px; height: 26px; margin-right: -2px; background: #ffd800; -webkit-mask: var(--d) no-repeat -1px -1px / 28px 28px; mask: var(--d) no-repeat -1px -1px / 28px 28px; }
#cko .row { line-height: 15px; } #cko .row b { color: #fff; font-weight: normal; margin-left: 6px; }
#cadmin { position: fixed; left: 10px; top: 10px; z-index: 30; width: auto; margin: 0; padding: 5px 12px; font-size: 13px; display: none; }
`;

export class ClassicBar {
  constructor({ ui, data, onPk, onWalk, onToggleMap, onSound, chat, onChar, onXpSkill }) {
    Object.assign(this, { ui, data, onPk, onWalk, onToggleMap, onSound, chat, onChar, onXpSkill });
    this.kills = new Map();     // nom du monstre → nombre tué
    this.koTotal = 0;
    this.pk = 1;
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
    // Compteur « Ko » des monstres tués (total et par type), en bas à droite. Clic : remise à zéro.
    this.koEl = Object.assign(document.createElement('div'), { id: 'cko', title: 'Monstres tués · clic : remettre à zéro' });
    this.koEl.onclick = () => { this.kills.clear(); this.koTotal = 0; this.renderKo(); };
    document.body.append(this.koEl);

    this.win('status', 'Statut');
    this.win('skills', 'Compétences');
    this.win('options', 'Options');

    bar.addEventListener('click', (e) => {
      const b = e.target.closest('.btn');
      if (b) return this.press(b.dataset.k);
      const s = e.target.closest('.cslot');
      if (s && s.dataset.type) this.ui.selectSkill(Number(s.dataset.type));
    });
    bar.querySelector('#cmagic').onclick = () => this.onChar(2);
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
      if (e.key === 'k' || e.key === 'K') this.onChar(2);
    });
    addEventListener('resize', () => this.fit());
    this.fit();
  }

  show() { this.el.style.display = 'block'; this.fit(); }

  fit() {
    const k = Math.min(1, innerWidth / W);
    this.k = k;
    this.el.style.transform = `translateX(-50%) scale(${k})`;
    document.documentElement.style.setProperty('--cbar-h', `${Math.round(H * k)}px`);
    if (this.koEl) this.koEl.style.bottom = `${Math.round(H * k) + 6}px`;
    this.placeXp();
  }

  placeXp() {
    if (!this.xpEl) return;
    const r = this.el.getBoundingClientRect();
    this.xpEl.style.left = `${Math.max(4, r.left)}px`;
    this.xpEl.style.bottom = `${Math.round(innerHeight - r.top) + 4}px`;
  }

  /** Monstre tué par le héros. */
  kill(name) {
    this.koTotal++;
    this.kills.set(name, (this.kills.get(name) ?? 0) + 1);
    this.renderKo();
  }

  renderKo() {
    const el = this.koEl;
    if (!this.koTotal) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    const digits = String(this.koTotal).split('').map((d) => `<span class="kd" style="--d:url(${U('num/' + d)})"></span>`).join('');
    const rows = [...this.kills.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([n, c]) => `<div class="row">${n.replace(/[<>&]/g, '')}<b>${c}</b></div>`).join('');
    el.innerHTML = `<div class="ko"><img src="${U('ko')}" alt="Ko">${digits}</div>${rows}`;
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
    if (key === 'options') return this.toggle(key);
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
    const sta = Math.max(0, Math.min(1, (u.stamina ?? 100) / 100));
    this.el.querySelector('#csta').style.clipPath = `inset(${(1 - sta) * 100}% 0 0 0)`;
    this.el.querySelector('#csta').title = `Endurance ${u.stamina ?? 100} / 100`;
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

  skills() {
    const slots = this.el.querySelectorAll('.cslot');
    const list = [...this.ui.skills.entries()];
    slots.forEach((s, i) => {
      const entry = list[i];
      s.dataset.type = entry ? entry[0] : '';
      s.classList.toggle('on', !!entry && this.ui.activeSkill === entry[0]);
      if (!entry) { s.innerHTML = ''; s.title = ''; return; }
      const [type, sk] = entry;
      const name = this.data.magic[type]?.n ?? `Compétence ${type}`;
      s.title = `F${i + 1} : ${name} (niv. ${sk.level})\nClic : sélectionner · clic droit sur une cible : lancer`;
      s.innerHTML = `<img src="${U('skill/' + type)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:${JSON.stringify(name.slice(0, 10))}}))">`;
    });
    // La grande case « Skill » à droite affiche la compétence active, comme dans le client d'origine.
    const act = this.ui.activeSkill, mg = this.el.querySelector('#cmagic');
    mg.innerHTML = act ? `<img src="${U('skill/' + act)}" alt="" onerror="this.remove()">` : '';
    mg.title = act ? `Compétence active : ${this.data.magic[act]?.n ?? act}\nClic droit sur une cible pour la lancer · clic ici : liste` : 'Compétences (K)';
    if (document.getElementById('cwin-skills').style.display === 'block') this.render('skills');
  }

  render(key) {
    const body = document.querySelector(`#cwin-${key} .cbody`);
    const u = this.u ?? {};
    if (key === 'status') {
      const need = this.data.levexp[u.level] ?? 0;
      const rows = [
        ['Nom', u.name], ['Classe', u.className], ['Niveau', u.level],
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
      }).join('')}</div><div class="win-sub">Clic : sélectionner la compétence active, puis clic droit sur une cible.</div>` : '<div class="win-sub">Aucune compétence pour l\'instant.</div>';
      body.onclick = (e) => { const c = e.target.closest('.cskill'); if (c) { this.ui.selectSkill(Number(c.dataset.t)); this.render('skills'); } };
    } else if (key === 'options') {
      body.innerHTML = `<button class="small" id="copt-snd">Son : activer / couper</button>
        <button class="small" id="copt-walk">Marche / course</button>
        <div class="win-sub">Raccourcis : I inventaire · S statut · K compétences · F1–F10 compétences · Entrée chat · molette zoom</div>`;
      body.querySelector('#copt-snd').onclick = () => this.onSound();
      body.querySelector('#copt-walk').onclick = () => this.el.querySelector('#crun').click();
    }
  }
}
