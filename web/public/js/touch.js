import { renderTip } from './ui.js';
// Version tactile (activée d'elle-même sur téléphone et tablette ; la version PC ne change pas).
//  - Toucher le sol : marcher · toucher deux fois : sauter · appui long : compétence active / attaque sur la cible.
//  - Pincer : zoom.
//  - Gros bouton d'action (attaquer le monstre le plus proche, parler, ramasser), 4 compétences de la barre F1–F4,
//    chasse automatique et menu.
//  - Dans les fenêtres : 1er toucher sur un objet = sa description, 2e toucher = l'action habituelle.

const CSS = `
body.touch { touch-action: manipulation; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
body.touch #game { touch-action: none; }
body.touch .cw, body.touch #dialog { zoom: var(--uiz, 1); }
body.touch .cw:not(#cw-vip):not(#cw-mallinfo) { left: 50% !important; top: 64px !important; transform: translateX(-50%) !important; }
body.touch #chat { max-height: 18vh !important; width: 50vw !important; }
body.touch #minimap { transform: scale(.55); transform-origin: top right; }
body.touch #cside { display: none !important; }
#tpad { position: fixed; right: 10px; display: none; z-index: 22; width: 176px; height: 176px; pointer-events: none; }
body.touch #tpad { display: block; }
#tpad button { position: absolute; pointer-events: auto; margin: 0; padding: 0; border-radius: 50%; letter-spacing: 0; cursor: pointer;
  border: 2px solid #c9a94a; background: radial-gradient(circle at 40% 35%, #3d6f86, #10283a); color: #f3e2a8; box-shadow: 0 3px 10px rgba(0,0,0,.6);
  font: bold 13px Verdana, sans-serif; display: flex; align-items: center; justify-content: center; overflow: hidden; }
#tpad button:active { filter: brightness(1.5); }
#tpad .act { right: 0; bottom: 0; width: 86px; height: 86px; font-size: 30px; background: radial-gradient(circle at 40% 35%, #a5432d, #4a140b); }
#tpad .sk { width: 50px; height: 50px; } #tpad .sk img { width: 44px; height: 44px; border-radius: 50%; }
#tpad .sk.on { box-shadow: 0 0 0 3px #ffe27a, 0 0 12px #ffe27a; }
#tpad .sk b { position: absolute; right: 6px; bottom: 2px; font-size: 10px; color: #fff; text-shadow: 1px 1px 0 #000; }
#tpad .hunt.on { background: radial-gradient(circle at 40% 35%, #b88a2a, #4a3008); }
#tmenu-btn { position: fixed; left: 8px; top: 48px; display: none; z-index: 22; width: auto; margin: 0; padding: 6px 12px; border: 1px solid #c9a94a; border-radius: 4px;
  background: linear-gradient(#2f5a70, #183444); color: #f3e2a8; font: bold 13px Verdana; letter-spacing: 0; }
body.touch #tmenu-btn { display: block; }
#tmenu { position: fixed; inset: 0; display: none; z-index: 60; background: rgba(0,0,0,.55); align-items: center; justify-content: center; }
#tmenu .grid { display: grid; grid-template-columns: repeat(3, 96px); gap: 10px; padding: 16px; background: rgba(12,30,40,.96); border: 2px solid #b8923a; border-radius: 8px; }
#tmenu .grid button { height: 70px; margin: 0; padding: 4px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
  font: 11px Verdana; letter-spacing: 0; border: 1px solid #7d6a35; border-radius: 6px; background: linear-gradient(#24485a, #12293a); color: #f3e2a8; }
#tmenu .grid button i { font-style: normal; font-size: 22px; }
/* Écran bas (téléphone à l'horizontale) : menu sur 5 colonnes pour tenir en hauteur. */
@media (max-height: 520px) {
  #tmenu .grid { grid-template-columns: repeat(5, 92px); gap: 8px; padding: 10px; }
  #tmenu .grid button { height: 58px; }
}
/* Ajouts (guide, bonus, guilde, noblesse, équipe, échange, quiz) : compacts et dans l'écran. */
body.touch .soc { zoom: var(--uiz, 1); font-size: 12px; max-height: calc(100vh - 24px); }
body.touch #gw, body.touch #ev, body.touch #noble, body.touch #quiz, body.touch #soc-trade, body.touch #soc-friends {
  top: 8px !important; left: 50% !important; right: auto !important; transform: translateX(-50%) !important; }
body.touch #soc-menu { zoom: 1; font-size: 14px; } body.touch #soc-menu div { padding: 8px 14px; white-space: nowrap; }
body.touch #buffs { left: 92px; top: 44px; gap: 4px; }
body.touch #buffs .ic { width: 28px; } body.touch #buffs .ic img { width: 26px; height: 26px; }
body.touch #guide { top: 84px; width: 220px; }
body.touch #guide.min .g { display: none; }
body.touch #soc-team { top: 124px !important; width: 170px; }

body.touch #revive { top: 70px; }

/* Téléphone à l'horizontale : barre du bas compacte à gauche, boutons d'action en bas à droite, zones de l'encoche évitées. */
body.touch.land { --sl: env(safe-area-inset-left, 0px); --sr: env(safe-area-inset-right, 0px); --sb: env(safe-area-inset-bottom, 0px); }
body.touch.land #version { display: none; }
/* En jeu (barre d'infos remplie), la version chevauchait le nom de la carte en vertical. */
body.touch:has(#infobar:not(:empty)) #version { display: none; }
/* Vertical : nom de la carte à gauche, sans passer sous la minicarte. */
body.touch:not(.land) #infobar { left: 8px; right: auto; transform: none; top: 6px; font-size: 11px; max-width: calc(100% - 185px); white-space: normal; text-align: left; }
body.touch.land #announce { top: 4px !important; font-size: 12px !important; padding: 4px 12px !important; }
body.touch.land #admin-btn { left: calc(6px + var(--sl)); top: 6px; padding: 2px 8px; font-size: 11px; }
body.touch.land #tmenu-btn { left: calc(6px + var(--sl)); top: 34px; padding: 5px 10px; font-size: 12px; }
body.touch.land #infobar { left: calc(90px + var(--sl)); top: 9px; font-size: 11px; }
body.touch.land #buffs { left: calc(96px + var(--sl)); top: 32px; }
body.touch.land #guide { left: calc(6px + var(--sl)); top: calc(80px / var(--uiz, 1)); width: 190px; max-height: calc(100vh - 190px); }
body.touch.land #soc-team { left: calc(6px + var(--sl)) !important; top: calc(118px / var(--uiz, 1)) !important; }
body.touch.land #minimap { right: calc(6px + var(--sr)); top: 6px; transform: scale(.45); }
body.touch.land #tpad { right: calc(8px + var(--sr)); }
body.touch.land #cko { right: calc(196px + var(--sr)) !important; bottom: calc(8px + var(--sb)) !important; }
body.touch.land #cbar { left: var(--sl); width: 512px; transform-origin: 0 100%; }
body.touch.land #cbar .seg:nth-child(3), body.touch.land #cbar .seg:nth-child(4), body.touch.land #cbar .btn, body.touch.land #cbar .magic { display: none; }
body.touch.land #chat, body.touch.land #chat-input, body.touch.land #chat-tools { left: calc(8px + var(--sl)) !important; }
body.touch.land #chat { width: 40vw !important; max-height: 15vh !important; }
body.touch.land #chat-input { width: 45vw !important; }
@media (max-height: 520px) { #tmenu .grid { grid-template-columns: repeat(6, 88px); } }
`;

export class Touch {
  constructor(api) {
    this.api = api;   // { state, canvas, ui, classic, windows, hunt, attack, talkTo, pickUp, castSkill, zoomBy, chat, toggleMap }
    this.enabled = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window && navigator.maxTouchPoints > 0;
    if (!this.enabled) return;
    document.body.classList.add('touch');
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const vp = document.querySelector('meta[name=viewport]');
    if (vp) vp.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
    this.fitUi();
    addEventListener('resize', () => this.fitUi());
    this.canvasGestures();
    this.buildPad();
    this.buildMenu();
    this.slotTaps();
    this.watchWindows();
    setInterval(() => this.refresh(), 400);
  }

  fitUi() {
    // Les fenêtres d'origine font jusqu'à 370 px de large : on les réduit si l'écran est plus étroit.
    // … et en hauteur à l'horizontale (écran de 390 px environ).
    document.documentElement.style.setProperty('--uiz', String(Math.min(1, (innerWidth - 10) / 380, (innerHeight - 16) / 420)));
    const land = innerWidth > innerHeight && innerHeight <= 520;
    document.body.classList.toggle('land', land);
    this.api.classic?.fit?.();
    const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cbar-h')) || 60;
    if (this.pad) this.pad.style.bottom = land ? 'calc(8px + env(safe-area-inset-bottom, 0px))' : `${bar + 8}px`;
  }

  /* -------------------------------------------------------------- gestes sur la carte */
  canvasGestures() {
    const { canvas } = this.api;
    let start = null, pinch = null, longTimer = 0, lastTap = { t: 0, x: 0, y: 0 };
    const fire = (type, x, y, extra = {}) => canvas.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, button: type === 'contextmenu' ? 2 : 0, bubbles: true, cancelable: true, ...extra }));
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();      // pas de clic souris simulé, pas de défilement de la page
      if (e.touches.length === 2) {
        clearTimeout(longTimer); start = null;
        const [a, b] = e.touches;
        pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
        return;
      }
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY, t: performance.now(), long: false };
      fire('mousemove', t.clientX, t.clientY);
      longTimer = setTimeout(() => {
        if (!start) return;
        start.long = true;
        navigator.vibrate?.(25);
        fire('contextmenu', start.x, start.y);   // appui long = clic droit (compétence active sur la cible / le sol)
      }, 450);
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (pinch && e.touches.length === 2) {
        const [a, b] = e.touches;
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (Math.abs(d - pinch.d) > 12) { this.api.zoomBy(d / pinch.d); pinch.d = d; }
        return;
      }
      const t = e.touches[0];
      if (start && Math.hypot(t.clientX - start.x, t.clientY - start.y) > 14) { clearTimeout(longTimer); start = null; }
    }, { passive: false });
    canvas.addEventListener('touchend', (e) => {
      e.preventDefault();
      clearTimeout(longTimer);
      if (e.touches.length === 0) pinch = null;
      if (!start || start.long) { start = null; return; }
      const now = performance.now();
      const dbl = now - lastTap.t < 320 && Math.hypot(start.x - lastTap.x, start.y - lastTap.y) < 30;
      // Double toucher : saut (Ctrl + clic) ; toucher simple : clic gauche (marcher, attaquer, parler, ramasser).
      fire('mousedown', start.x, start.y, dbl ? { ctrlKey: true } : {});
      lastTap = dbl ? { t: 0, x: 0, y: 0 } : { t: now, x: start.x, y: start.y };
      start = null;
    }, { passive: false });
  }

  /* -------------------------------------------------------------- boutons à droite */
  buildPad() {
    const pad = this.pad = document.createElement('div');
    pad.id = 'tpad';
    // Compétences en arc autour du bouton d'action (cases F1 à F4 de la barre).
    const pos = [[0, 98], [52, 116], [104, 104], [118, 52]];
    pad.innerHTML = `<button class="act" title="Action : attaquer / parler / ramasser">⚔</button>`
      + pos.map(([r, b], i) => `<button class="sk" data-i="${i}" style="right:${r + 18}px;bottom:${b - 8}px"></button>`).join('')
      + `<button class="hunt sk" style="right:126px;bottom:0" title="Chasse automatique">🏹</button>`;
    document.body.append(pad);
    pad.querySelector('.act').onclick = () => this.action();
    pad.querySelector('.hunt').onclick = () => this.api.hunt?.toggle();
    for (const b of pad.querySelectorAll('.sk[data-i]')) b.onclick = () => this.skill(Number(b.dataset.i));
    this.fitUi();
  }

  nearestMonster() {
    const { state } = this.api, h = state.hero;
    let best = null;
    for (const a of state.entities.values()) {
      if (a.kind !== 'monster' || a.dead || a.pet || /guard|patrol/i.test(a.name ?? '')) continue;
      const d = Math.max(Math.abs(a.cell[0] - h.cell[0]), Math.abs(a.cell[1] - h.cell[1]));
      if (d <= 14 && (!best || d < best.d)) best = { a, d };
    }
    return best?.a ?? null;
  }

  action() {
    const { state } = this.api, h = state.hero;
    if (!h || h.dead || h.ghost) return;
    const dist = (c) => Math.max(Math.abs(c[0] - h.cell[0]), Math.abs(c[1] - h.cell[1]));
    const loot = [...state.ground.values()].find((g) => dist([g.x, g.y]) <= 1);
    if (loot) return this.api.pickUp(loot);
    let npc = null;
    for (const a of state.entities.values()) if (a.kind === 'npc' && dist(a.cell) <= 3 && (!npc || dist(a.cell) < dist(npc.cell))) npc = a;
    const cur = state.entities.get(state.attackTarget);
    const mob = cur && !cur.dead ? cur : this.nearestMonster();
    if (npc && (!mob || dist(npc.cell) <= dist(mob.cell))) return this.api.talkTo(npc);
    if (mob) return this.api.attack(mob);
    this.api.chat('Aucune cible à proximité.', 'sys');
  }

  skill(i) {
    const { state, classic } = this.api;
    const e = classic.hotList()[i];
    if (!e) return this.api.chat(`Case F${i + 1} vide : ajoute une compétence ou un objet depuis la barre (version PC) ou la fenêtre K.`, 'sys');
    if (e.k !== 's') return classic.activate(i);
    const m = state.data.magic[e.t];
    if (m?.target === 2 || m?.xp === 1) return classic.activate(i);
    // Compétence offensive : lancée tout de suite sur la cible en cours ou le monstre le plus proche.
    const cur = state.entities.get(state.attackTarget);
    const mob = cur && !cur.dead ? cur : this.nearestMonster();
    if (!mob) return this.api.chat('Aucune cible à proximité.', 'sys');
    this.api.castSkill(e.t, mob);
  }

  refresh() {
    const { classic, state, hunt } = this.api;
    if (!this.pad || !classic) return;
    const list = classic.hotList();
    for (const b of this.pad.querySelectorAll('.sk[data-i]')) {
      const e = list[Number(b.dataset.i)], key = e ? `${e.k}${e.t}${e.k === 'i' ? classic.bagCount(e.t) : ''}` : '';
      b.classList.toggle('on', e?.k === 's' && state.ui?.activeSkill === e.t);
      if (b.dataset.key === key) continue;
      b.dataset.key = key;
      b.innerHTML = !e ? `<span style="opacity:.5">F${Number(b.dataset.i) + 1}</span>`
        : e.k === 's' ? `<img src="/ui/skill/${e.t}.webp" alt="">` : `<img src="/icon/${e.t}.webp" alt=""><b>${classic.bagCount(e.t)}</b>`;
    }
    this.pad.querySelector('.hunt').classList.toggle('on', !!hunt?.on);
  }

  /* -------------------------------------------------------------- menu */
  buildMenu() {
    const btn = Object.assign(document.createElement('button'), { id: 'tmenu-btn', textContent: '☰ Menu' });
    const m = Object.assign(document.createElement('div'), { id: 'tmenu' });
    const items = [['inv', '🎒', 'Inventaire'], ['char', '🧍', 'Personnage'], ['equip', '🛡', 'Équipement'], ['skills', '✨', 'Compétences'],
      ['hunt', '🏹', 'Chasse auto'], ['opt', '⚙', 'Options'], ['mall', '🛒', 'Boutique CPs'], ['vip', '★', 'VIP'], ['craft', '⚒', 'Forge'],
      ['imp', '✦', 'Amélioration'], ['guild', '🏰', 'Guilde'], ['guide', '📜', 'Guide'], ['events', '📅', 'Événements'], ['noble', '♛', 'Noblesse'], ['map', '🗺', 'Carte'], ['pk', '⚔', 'Mode PK'], ['team', '👥', 'Équipe'], ['friend', '🤝', 'Amis'], ['close', '✕', 'Fermer']];
    m.innerHTML = `<div class="grid">${items.map(([k, i, t]) => `<button data-k="${k}"><i>${i}</i>${t}</button>`).join('')}</div>`;
    document.body.append(btn, m);
    btn.onclick = () => {
      const pk = ['PK libre', 'Paix', 'Équipe', 'Capture'][this.api.classic?.pk];
      m.querySelector('[data-k="pk"]').lastChild.textContent = pk ? `PK : ${pk}` : 'Mode PK';
      m.style.display = 'flex';
    };
    m.onclick = (e) => {
      const k = e.target.closest('button')?.dataset.k;
      if (!k && e.target !== m) return;
      m.style.display = 'none';
      const { ui, windows } = this.api;
      const side = (w) => document.querySelector(`#cside [data-w="${w}"]`)?.click();
      if (k === 'inv') ui.toggleInventory();
      if (k === 'char') windows.toggleChar(0);
      if (k === 'equip') windows.toggleChar(1);
      if (k === 'skills') windows.toggleChar(3);
      if (k === 'opt') windows.toggleOptions();
      if (k === 'map') this.api.toggleMap();
      if (['hunt', 'mall', 'vip', 'craft', 'imp', 'guild', 'guide', 'events'].includes(k)) side(k);
      if (k === 'noble') this.api.state.buffs?.toggle();
      if (['pk', 'team', 'friend'].includes(k)) this.api.classic?.press(k);
      if (k === 'pk') this.api.chat?.(`Mode PK : ${['PK libre', 'Paix', 'Équipe', 'Capture'][this.api.classic.pk]}`, 'sys');
    };
  }

  /* -------------------------------------------------------------- fenêtres à la taille de l'écran */
  // Les fenêtres d'origine (boutique : 492 px de haut) dépassent l'écran d'un téléphone à l'horizontale :
  // chacune reçoit son propre zoom dès qu'elle s'affiche, pour tenir entière, collée en haut.
  watchWindows() {
    const fit = (el) => {
      if (getComputedStyle(el).display === 'none') return;
      const uiz = Number(getComputedStyle(document.documentElement).getPropertyValue('--uiz')) || 1;
      // Taille d'origine lue dans le style de la fenêtre, jamais mesurée : Safari renvoie des mesures non zoomées
      // et la fenêtre rétrécissait à chaque passage jusqu'à disparaître.
      // Fenêtres dimensionnées par la feuille de style (fiche du personnage) : taille relevée une fois, avant tout zoom.
      if (!el.style.width && !el.dataset.w0 && !el.style.zoom) {
        const cs = getComputedStyle(el);
        el.dataset.w0 = parseFloat(cs.width) || ''; el.dataset.h0 = parseFloat(cs.height) || '';
      }
      const w = parseFloat(el.style.width) || Number(el.dataset.w0), h = parseFloat(el.style.height) || Number(el.dataset.h0);
      if (!w || !h) return;
      const z = Math.min(uiz, (innerHeight - 10) / h, (innerWidth - 10) / w);
      if (Math.abs(z - Number(el.style.zoom || 0)) > 0.005) el.style.zoom = z.toFixed(3);
      if (!document.body.classList.contains('land') || !el.classList.contains('cw') || el.id === 'cw-vip' || el.id === 'cw-mallinfo') return;
      // À l'horizontale : collée en haut ; boutique et inventaire côte à côte (sinon l'un cache l'autre).
      const zz = Number(el.style.zoom) || z, shown = (id) => document.getElementById(id)?.style.display === 'block';
      const pair = (el.id === 'shop' || el.id === 'inventory') && shown('shop') && shown('inventory');
      const x = !pair ? (innerWidth - w * zz) / 2 : el.id === 'shop' ? innerWidth / 2 - w * zz - 4 : innerWidth / 2 + 4;
      const set = (k, v) => { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v, 'important'); };
      set('top', `${(5 / zz).toFixed(1)}px`); set('left', `${(Math.max(4, x) / zz).toFixed(1)}px`); set('transform', 'none');
      const other = document.getElementById(el.id === 'shop' ? 'inventory' : 'shop');
      if (pair && !other.__fitting) { el.__fitting = other.__fitting = true; fit(other); el.__fitting = other.__fitting = false; }
    };
    const all = () => document.querySelectorAll('.cw').forEach(fit);
    new MutationObserver((ms) => {
      for (const m of ms) if (m.target.matches?.('.cw') && m.attributeName === 'style' && !m.target.__fitting) {
        m.target.__fitting = true; fit(m.target); m.target.__fitting = false;
      }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] });
    addEventListener('resize', () => setTimeout(all, 50));
  }

  /* -------------------------------------------------------------- objets dans les fenêtres */
  // Premier toucher : description (la bulle d'info) ; second toucher sur le même objet : l'action habituelle.
  slotTaps() {
    let armed = null, armedAt = 0;
    const tip = () => document.getElementById('tip');
    addEventListener('click', (e) => {
      const slot = e.target.closest('.slot, .cslot');
      if (!slot || !slot.closest('.cw, #inventory, #shop')) return;
      if (armed === slot && performance.now() - armedAt < 4000) { armed = null; if (tip()) tip().style.display = 'none'; return; }
      const text = slot.dataset.tip || slot.title || slot.querySelector('[data-tip]')?.dataset.tip;
      if (!text) return;
      e.stopPropagation(); e.preventDefault();
      armed = slot; armedAt = performance.now();
      const t = tip(); if (!t) return;
      renderTip(t, `${text}\n\n(toucher à nouveau pour l'action)`);   // couleurs d'origine (§r, §p…)
      t.style.display = 'block';
      const r = slot.getBoundingClientRect();
      t.style.left = `${Math.max(6, Math.min(r.left, innerWidth - t.offsetWidth - 6))}px`;
      t.style.top = `${Math.max(6, r.top - t.offsetHeight - 8)}px`;
    }, true);
  }
}
