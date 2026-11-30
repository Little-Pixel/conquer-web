// Panneau d'administration (visible seulement pour les comptes listés dans ADMIN_USERS).
// Donner / téléporter passent par les commandes GM du serveur, les taux par la passerelle.

const CITIES = [
  ['Twin City', 1002, 430, 378],
  ['Phoenix Castle', 1011, 188, 264],
  ['Ape Mountain', 1020, 565, 562],
  ['Desert City', 1000, 500, 650],
  ['Bird Island', 1015, 717, 571],
];
// Boss / élites (réapparition ~1 h, cq_generator). TP à quelques cases du point d'apparition.
const BOSSES = [
  ['BirdKing', 1015, 495, 272], ['BirdKing 2', 1015, 656, 660],
  ['CateranBoss', 1011, 322, 222], ['LonelyTyrant', 1011, 347, 712], ['ElfKing', 1011, 667, 633],
  ['FireBat', 1000, 646, 601], ['FireBat 2', 1000, 696, 769], ['FireBat 3', 1000, 557, 728],
  ['Ghost', 1000, 116, 264],
];
const QUALITY = { 9: 'Super', 8: 'Elite', 7: 'Unique', 6: 'Refined' };

const CSS = `
#admin-btn { position: fixed; left: 10px; top: 10px; z-index: 30; width: auto; margin: 0; padding: 5px 12px; font-size: 13px; }
#admin { position: fixed; left: 10px; top: 48px; width: min(360px, 94vw); max-height: 70vh; display: none; flex-direction: column;
  background: var(--panel); border: 1px solid var(--gold-dim); border-radius: 6px; z-index: 40; font-size: 13px; }
#admin.open { display: flex; }
#admin .bar { display: flex; align-items: center; border-bottom: 1px solid #4a3a22; }
#admin .bar button { flex: 1; margin: 0; border: 0; border-radius: 0; background: none; color: #cdbb95; padding: 8px 4px; }
#admin .bar button.on { color: var(--gold); border-bottom: 2px solid var(--gold); }
#admin .bar .x { flex: 0 0 34px; }
#admin .body { overflow-y: auto; padding: 10px 12px; }
#admin .tab { display: none; } #admin .tab.on { display: block; }
#admin h4 { margin: 10px 0 4px; color: var(--gold); font-weight: normal; }
#admin .line { display: flex; gap: 6px; align-items: center; margin: 4px 0; }
#admin .line input { padding: 5px 6px; }
#admin .line input.n { width: 80px; flex: none; }
#admin .line button, #admin .city { margin: 0; padding: 5px 9px; white-space: nowrap; }
#admin .res { max-height: 180px; overflow-y: auto; border: 1px solid #3a2e1c; margin: 4px 0; }
#admin .res div { padding: 4px 6px; cursor: pointer; display: flex; justify-content: space-between; gap: 6px; }
#admin .res div:hover, #admin .res div.on { background: #3a2e1c; }
#admin .res small { color: #9a8a6a; }
#admin .cities { display: flex; flex-wrap: wrap; gap: 5px; }
#admin .rate label { margin: 0; flex: 1; color: var(--ink); font-size: 13px; }
#admin .rate small { display: block; color: #9a8a6a; }
#admin .msg { color: #9fd08a; min-height: 18px; margin-top: 6px; }
`;

export class AdminPanel {
  constructor({ data, sendJson, gm, where, user, allot }) {
    this.data = data; this.sendJson = sendJson; this.gm = gm; this.where = where; this.user = user; this.allot = allot;
    this.selected = null;
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);

    const btn = document.createElement('button');
    btn.id = 'admin-btn'; btn.textContent = '⚙ Admin';
    btn.onclick = () => this.toggle();
    document.body.append(btn);

    const el = this.el = document.createElement('div');
    el.id = 'admin';
    el.innerHTML = `
      <div class="bar"><button data-t="give" class="on">Donner</button><button data-t="tp">Téléport</button>
        <button data-t="rates">Taux</button><button class="x" title="Fermer">✕</button></div>
      <div id="adm-upd" style="font-size:12px;padding:4px 10px;color:#cdbb95"></div>
      <div class="body">
        <div class="tab on" data-t="give">
          <h4>Objet</h4>
          <div class="line"><input id="adm-q" placeholder="Nom (ex. Meteor, Blade…) ou ID"></div>
          <div class="res" id="adm-res"></div>
          <div class="line">Quantité <input id="adm-qty" class="n" type="number" min="1" max="40" value="1"><button id="adm-give">Donner</button></div>
          <h4>Ressources</h4>
          <div class="line">Argent <input id="adm-money" class="n" type="number" min="1" value="100000"><button id="adm-money-b">+</button></div>
          <div class="line">CPs <input id="adm-cps" class="n" type="number" min="1" value="1000"><button id="adm-cps-b">+</button></div>
          <div class="line">Niveaux <input id="adm-lvl" class="n" type="number" min="1" max="130" value="1"><button id="adm-lvl-b">+</button></div>
          <div class="line"><button id="adm-life">Vie pleine</button><button id="adm-mana">Mana pleine</button></div>
          <h4>Caractéristiques</h4>
          <div class="line"><button id="adm-reset" title="Rend tous les points (force, agilité, vitalité, esprit) à répartir">Réinitialiser</button></div>
          <div class="line">${[1, 2].map((n) => `<button data-ps="${n}" title="Enregistre ta répartition actuelle">Enregistrer ${n}</button><button data-pl="${n}" title="Réinitialise puis applique la répartition enregistrée">Appliquer ${n}</button>`).join('')}</div>
        </div>
        <div class="tab" data-t="tp">
          <h4>Villes</h4>
          <div class="cities">${CITIES.map(([n, m, x, y]) => `<button class="city" data-m="${m}" data-x="${x}" data-y="${y}">${n}</button>`).join('')}</div>
          <h4>Boss</h4>
          <div class="cities">${BOSSES.map(([n, m, x, y]) => `<button class="city" data-m="${m}" data-x="${x}" data-y="${y}">${n}</button>`).join('')}</div>
          <h4>Contenu</h4>
          <div class="cities">${[['Renaissance (Eternity)', 1036, 296, 220], ['2e renaissance (Alex)', 1020, 432, 314], ['Loterie', 1036, 210, 193]].map(([n, m, x, y]) => `<button class="city" data-m="${m}" data-x="${x}" data-y="${y}">${n}</button>`).join('')}</div>
          <h4>Coordonnées</h4>
          <div class="line">Carte <input id="adm-map" class="n" type="number"> X <input id="adm-x" class="n" type="number"> Y <input id="adm-y" class="n" type="number"></div>
          <div class="line"><button id="adm-here">Position actuelle</button><button id="adm-go">Y aller</button></div>
        </div>
        <div class="tab" data-t="rates">
          <div id="adm-rates">Chargement…</div>
          <div class="line"><button id="adm-save">Enregistrer</button></div>
          <small>1 = taux d'origine · 2 = double · 0 = désactivé. Appliqué en quelques secondes.</small>
        </div>
        <div class="msg" id="adm-msg"></div>
      </div>`;
    document.body.append(el);
    const $ = (id) => el.querySelector('#' + id);
    this.$ = $;

    el.querySelector('.bar').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('x')) return this.toggle(false);
      for (const x of el.querySelectorAll('[data-t]')) x.classList.toggle('on', x.dataset.t === b.dataset.t);
      if (b.dataset.t === 'rates') this.sendJson({ op: 'rates_get' });
    };
    // Les touches tapées dans le panneau ne doivent pas déclencher le chat ou les raccourcis du jeu.
    el.addEventListener('keydown', (e) => e.stopPropagation());

    $('adm-q').oninput = () => this.search($('adm-q').value);
    $('adm-res').onclick = (e) => {
      const d = e.target.closest('[data-id]'); if (!d) return;
      this.selected = Number(d.dataset.id);
      for (const x of $('adm-res').children) x.classList.toggle('on', x === d);
    };
    $('adm-give').onclick = () => this.give();
    const num = (id) => Math.max(0, Math.floor(Number($(id).value) || 0));
    $('adm-money-b').onclick = () => num('adm-money') && this.cmd(`/awardmoney ${num('adm-money')}`, 'Argent ajouté');
    $('adm-cps-b').onclick = () => num('adm-cps') && this.cmd(`/awardemoney ${num('adm-cps')}`, 'CPs ajoutés');
    $('adm-lvl-b').onclick = () => num('adm-lvl') && this.cmd(`/uplev ${Math.min(255, num('adm-lvl'))}`, 'Niveaux ajoutés');
    $('adm-life').onclick = () => this.cmd('/life', 'Vie restaurée');
    $('adm-reset').onclick = () => this.cmd('/resetstats', 'Caractéristiques réinitialisées');
    // Préréglages 1 et 2 : enregistrés dans ce navigateur, par personnage.
    const key = (n) => `conquer.statpreset.${this.user()?.name ?? ''}.${n}`;
    this.el.addEventListener('click', (e) => {
      const s = e.target.closest('[data-ps]')?.dataset.ps, l = e.target.closest('[data-pl]')?.dataset.pl;
      const u = this.user() ?? {};
      if (s) {
        try { localStorage.setItem(key(s), JSON.stringify({ str: u.str ?? 0, agi: u.agi ?? 0, vit: u.vit ?? 0, spi: u.spi ?? 0 })); } catch { /* stockage indisponible */ }
        this.say(`Préréglage ${s} enregistré (force ${u.str ?? 0}, agilité ${u.agi ?? 0}, vitalité ${u.vit ?? 0}, esprit ${u.spi ?? 0})`);
      }
      if (l) {
        let v = null;
        try { v = JSON.parse(localStorage.getItem(key(l)) ?? 'null'); } catch { /* rien */ }
        if (!v) return this.say(`Préréglage ${l} vide : enregistre-le d'abord`);
        this.cmd('/resetstats');
        setTimeout(() => { this.allot(v); this.say(`Préréglage ${l} appliqué`); }, 900);
      }
    });
    $('adm-mana').onclick = () => this.cmd('/mana', 'Mana restaurée');

    el.querySelector('[data-t="tp"].tab').onclick = (e) => {
      const b = e.target.closest('.city'); if (!b) return;
      this.cmd(`/chgmap ${b.dataset.m} ${b.dataset.x} ${b.dataset.y}`, `Téléporté à ${b.textContent}`);
    };
    $('adm-here').onclick = () => { const w = this.where(); $('adm-map').value = w.map; $('adm-x').value = w.x; $('adm-y').value = w.y; };
    $('adm-go').onclick = () => {
      const [m, x, y] = ['adm-map', 'adm-x', 'adm-y'].map(num);
      if (m && x && y) this.cmd(`/chgmap ${m} ${x} ${y}`, `Téléporté en ${m} (${x}, ${y})`);
    };

    $('adm-save').onclick = () => {
      const values = {};
      for (const i of $('adm-rates').querySelectorAll('input')) values[i.dataset.k] = Number(String(i.value).replace(',', '.'));
      this.saving = true;
      this.sendJson({ op: 'rates_set', values });
    };
  }

  onJson(msg) { if (msg.op === 'rates') this.showRates(msg); }

  /** État de la dernière mise à jour du serveur (écrit par conquer-update). */
  async updateStatus() {
    try {
      const u = await (await fetch('/update.json', { cache: 'no-store' })).json();
      const icon = u.state === 'ok' ? '✔' : u.state === 'encours' ? '…' : '✖';
      document.getElementById('adm-upd').textContent = `Serveur : ${icon} ${u.state === 'ok' ? 'à jour' : u.state === 'encours' ? 'mise à jour en cours' : 'échec'} (${u.commit}, ${u.at}) — ${u.detail}${u.warnings ? ' · ' + u.warnings : ''}`;
    } catch { document.getElementById('adm-upd').textContent = 'Serveur : état de mise à jour inconnu (lance sudo conquer-update une fois).'; }
  }

  toggle(open = !this.el.classList.contains('open')) { this.el.classList.toggle('open', open); if (open) this.updateStatus(); }

  say(text) { this.$('adm-msg').textContent = text; }

  cmd(text, done) { this.gm(text); if (done) this.say(done); }

  search(q) {
    q = q.trim().toLowerCase();
    const res = this.$('adm-res');
    if (!q) { res.innerHTML = ''; return; }
    // Nom exact d'abord, puis « commence par », puis le reste ; 60 résultats maximum.
    const rank = (id, n) => (id === q || n === q ? 0 : n.startsWith(q) ? 1 : 2);
    const out = Object.entries(this.data.items)
      .filter(([id, it]) => id === q || it.n.toLowerCase().includes(q))
      .sort((a, b) => rank(a[0], a[1].n.toLowerCase()) - rank(b[0], b[1].n.toLowerCase()) || a[1].n.length - b[1].n.length || a[0] - b[0])
      .slice(0, 60);
    res.innerHTML = out.length
      ? out.map(([id, it]) => `<div data-id="${id}"><span>${it.n}${QUALITY[id % 10] ? ` <small>${QUALITY[id % 10]}</small>` : ''}</span><small>niv ${it.lv} · ${id}</small></div>`).join('')
      : '<div><small>Aucun objet trouvé</small></div>';
    this.selected = out.length === 1 ? Number(out[0][0]) : null;
  }

  async give() {
    const id = this.selected ?? (Number(this.$('adm-q').value) || 0);
    if (!id) return this.say('Choisis un objet dans la liste.');
    const qty = Math.min(40, Math.max(1, Math.floor(Number(this.$('adm-qty').value) || 1)));
    const name = this.data.items[id]?.n ?? `objet ${id}`;
    for (let i = 0; i < qty; i++) {
      this.gm(`/awarditem ${id}`);
      if (qty > 1) await new Promise((r) => setTimeout(r, 120));
    }
    this.say(`${qty} × ${name} donné${qty > 1 ? 's' : ''}`);
  }

  showRates({ rates = [], error }) {
    const box = this.$('adm-rates');
    if (!rates.length) { box.textContent = 'Fichier de taux introuvable (lance sudo conquer-update).'; return; }
    box.innerHTML = rates.map((r) => `<div class="line rate"><label>${r.key}<small>${r.comment}</small></label>
      <input class="n" data-k="${r.key}" type="number" min="0" step="0.1" value="${r.value}"></div>`).join('');
    if (error) this.say(`Erreur : ${error}`);
    else if (this.saving) this.say('Taux enregistrés');
    this.saving = false;
  }
}
