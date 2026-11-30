// Clans (MsgFamily), fleurs (MsgFlower / MsgRank) et maîtres-apprentis (MsgGuide / MsgGuideInfo / MsgGuideContribute).
// Fonctions déjà gérées par le serveur Comet ; le client 5187 n'en avait pas les fenêtres (elles arrivent avec les patchs
// suivants), d'où ces fenêtres simples dans le style de la fenêtre de guilde.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PROF = { 1: 'Trojan', 2: 'Warrior', 4: 'Archer', 5: 'Ninja', 6: 'Moine', 7: 'Pirate', 10: 'Taoïste', 13: 'Taoïste eau', 14: 'Taoïste feu' };
const profName = (p) => PROF[Math.floor(p / 10)] ?? PROF[p] ?? '';
const FLOWERS = [['Roses rouges', 751], ['Roses blanches', 752], ['Orchidées', 753], ['Tulipes', 754]];

// ---- paquets
function pkt(type, size) {
  const buf = new ArrayBuffer(size), v = new DataView(buf);
  v.setUint16(0, size, true); v.setUint16(2, type, true);
  return { buf, v, u8: new Uint8Array(buf) };
}
function strings(list) {
  const enc = new TextEncoder(), parts = list.map((s) => enc.encode(s));
  const out = new Uint8Array(1 + parts.reduce((n, p) => n + 1 + p.length, 0));
  out[0] = parts.length; let o = 1;
  for (const p of parts) { out[o++] = p.length; out.set(p, o); o += p.length; }
  return out;
}
export function msgFamily(action, id = 0, strs = []) {
  const s = strings(strs), p = pkt(1312, 16 + s.length);
  p.v.setUint32(4, action, true); p.v.setUint32(8, id >>> 0, true); p.u8.set(s, 16);
  return p.buf;
}
export function msgFlower(mode, id = 0, item = 0) {
  const p = pkt(1150, 32);
  p.v.setUint32(4, mode, true); p.v.setUint32(8, id, true); p.v.setUint32(12, item, true);
  return p.buf;
}
export function msgRank(mode, rankMode = 0, sub = 0, page = 0) {
  const p = pkt(1151, 20);
  p.v.setUint32(4, mode, true); p.u8[12] = rankMode; p.u8[13] = sub; p.v.setUint16(14, page, true);
  return p.buf;
}
export function msgGuide(action, id = 0, param = 0, param2 = 0) {
  const p = pkt(2065, 22);
  p.v.setUint32(4, action, true); p.v.setUint32(8, id, true); p.v.setUint32(12, param, true); p.v.setUint32(16, param2, true);
  return p.buf;
}
export function msgGuideContribute(mode, id = 0) {
  const p = pkt(2067, 36);
  p.v.setUint32(4, mode, true); p.v.setUint32(8, id, true);
  return p.buf;
}

function readStrings(u8, o) {
  const out = [], dec = new TextDecoder('latin1');
  if (o >= u8.length) return out;
  const n = u8[o++];
  for (let i = 0; i < n && o < u8.length; i++) { const l = u8[o++]; out.push(dec.decode(u8.subarray(o, o + l))); o += l; }
  return out;
}
const fixed = (u8, o, n) => new TextDecoder('latin1').decode(u8.subarray(o, o + n)).replace(/\0.*$/s, '');

/** Décodage des paquets de ce module (types 1312, 1150, 1151, 2065, 2066, 2067). */
export function parseRelation(type, v, u8) {
  if (type === 1312) {
    const action = v.getUint32(4, true), id = v.getUint32(8, true);
    if (action === 4) {          // liste des membres
      const n = v.getUint32(16, true), members = [];
      for (let i = 0; i < n && 20 + i * 32 + 32 <= u8.length; i++) {
        const o = 20 + i * 32;
        members.push({ name: fixed(u8, o, 16), level: v.getInt32(o + 16, true), rank: v.getUint16(o + 20, true),
          online: v.getUint16(o + 22, true) === 1, prof: v.getInt32(o + 24, true), donation: v.getUint32(o + 28, true) });
      }
      return { type, action, id, members };
    }
    if (action === 13 || action === 16) {   // ennemis / alliés
      const n = u8.length >= 20 ? v.getUint32(16, true) : 0, list = [];
      for (let i = 0; i < n && 20 + i * 56 + 56 <= u8.length; i++) { const o = 20 + i * 56; list.push({ name: fixed(u8, o + 4, 16), leader: fixed(u8, o + 40, 16) }); }
      return { type, action, id, list };
    }
    return { type, action, id, strings: readStrings(u8, 16) };
  }
  if (type === 1150) {
    const mode = v.getUint32(4, true);
    if (mode === 1) return { type, mode, id: v.getUint32(8, true), counts: [0, 1, 2, 3].map((i) => [v.getUint32(16 + i * 8, true), v.getUint32(20 + i * 8, true)]) };
    return { type, mode, id: v.getUint32(8, true), sender: fixed(u8, 16, 16), receiver: fixed(u8, 32, 16), amount: v.getUint32(48, true), flower: v.getUint32(52, true) };
  }
  if (type === 1151) {
    const mode = v.getUint32(4, true), rankMode = u8[12], sub = u8[13];
    if (mode !== 2) return { type, mode };
    const n = u8.length >= 20 ? v.getUint32(16, true) : 0, rows = [];
    for (let i = 0; i < n && 20 + i * 56 + 56 <= u8.length; i++) {
      const o = 20 + i * 56;
      rows.push({ amount: Number(v.getBigUint64(o + 8, true)), id: v.getUint32(o + 16, true), name: fixed(u8, o + 24, 16) });
    }
    return { type, mode, rankMode, sub, rows };
  }
  if (type === 2065) return { type, action: v.getUint32(4, true), id: v.getUint32(8, true), param: v.getUint32(12, true), param2: v.getUint32(16, true), name: u8.length > 23 ? new TextDecoder('latin1').decode(u8.subarray(23, 23 + u8[22])) : '' };   // longueur répétée en 21 et 22
  if (type === 2066) {
    return { type, mode: v.getInt32(4, true), guide: v.getUint32(8, true), student: v.getUint32(12, true), level: u8[32], prof: u8[33],
      online: u8[56] === 1, exp: Number(v.getBigUint64(64, true)), bless: v.getUint16(72, true), compose: v.getUint16(74, true),
      date: v.getUint32(28, true), names: readStrings(u8, 76) };
  }
  if (type === 2071) return { type, id: v.getUint32(4, true), level: v.getInt32(12, true) };
  if (type === 2067) return { type, mode: v.getUint32(4, true), exp: v.getUint32(24, true), bless: v.getUint16(32, true), compose: v.getUint16(34, true) };
  return null;
}

const CSS = `
.relw { left: 50%; top: 70px; transform: translateX(-50%); width: min(440px, 96vw); display: none; max-height: 80vh; overflow-y: auto; }
.relw .kv { display: grid; grid-template-columns: 140px 1fr; gap: 3px 8px; padding: 8px 12px; }
.relw .kv span:nth-child(odd) { color: #b9a77e; }
.relw .bul { margin: 0 12px 8px; padding: 6px 8px; border: 1px solid #4a3a22; border-radius: 4px; white-space: pre-wrap; min-height: 18px; }
.relw table { width: calc(100% - 24px); margin: 0 12px 8px; border-collapse: collapse; font-size: 12px; }
.relw td, .relw th { padding: 2px 4px; border-bottom: 1px solid #3a2e1c; text-align: left; } .relw th { color: #b9a77e; font-weight: normal; }
.relw .on { color: #7fe07f; } .relw .off { color: #888; }
.relw .note { padding: 8px 12px; color: #cdbb95; line-height: 1.5; }
.relw .row { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 12px 8px; align-items: center; }
.relw input { width: 120px; } .relw tr.m { cursor: pointer; } .relw tr.sel td { background: #3a2c14; }
.relw .tabs { display: flex; gap: 4px; margin: 0 12px 8px; } .relw .tabs button.on { background: #6b5420; }
`;

export class Relations {
  /** api : { state, send(buf), chat(text, kind), ask(text, onYes, onNo) } */
  constructor(api) {
    this.api = api;
    this.clan = null; this.members = []; this.allies = []; this.enemies = []; this.bulletin = ''; this.sel = '';
    this.flowers = null; this.rank = { sub: 0, rows: [] };
    this.mentor = null; this.students = new Map(); this.contrib = null; this.levels = new Map();
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    this.w = {};
    for (const k of ['clan', 'flower', 'mentor']) {
      const el = Object.assign(document.createElement('div'), { id: `rel-${k}`, className: 'soc relw' });
      el.addEventListener('keydown', (e) => e.stopPropagation());
      el.addEventListener('click', (e) => this.onClick(k, e));
      document.body.append(el);
      this.w[k] = el;
    }
  }

  send(b) { this.api.send(b); }
  chat(t, k = 'sys') { this.api.chat(t, k); }
  get me() { return this.api.state.user; }
  isOpen(k) { return this.w[k].style.display === 'block'; }
  toggle(k) {
    const open = !this.isOpen(k);
    for (const w of Object.values(this.w)) w.style.display = 'none';
    this.w[k].style.display = open ? 'block' : 'none';
    if (!open) return;
    if (k === 'clan') { this.send(msgFamily(1)); if (this.clan) { this.send(msgFamily(4)); this.send(msgFamily(24)); } }
    if (k === 'flower') { this.send(msgRank(2)); this.send(msgRank(1, 0, this.rank.sub)); }
    if (k === 'mentor') this.send(msgGuideContribute(4));
    this.render(k);
  }

  /* ---------------------------------------------------------------- paquets */
  onPacket(p) {
    if (p.type === 1312) return this.onFamily(p);
    if (p.type === 1150) {
      if (p.mode === 1) { this.flowers = p.counts; this.render('flower'); }
      else if (p.mode === 0 && p.amount) this.chat(`💐 ${p.sender} offre des fleurs à ${p.receiver} (${FLOWERS[p.flower]?.[0].toLowerCase() ?? 'fleurs'} ×${p.amount}).`, 'sys');
      return;
    }
    if (p.type === 1151 && p.mode === 2) { this.rank = { sub: p.sub, rows: p.rows }; this.render('flower'); return; }
    if (p.type === 2071) { this.levels.set(p.id, p.level); return; }
    if (p.type === 2065) return this.onGuide(p);
    if (p.type === 2066) {
      if (p.mode === 1) this.mentor = p; else if (p.mode === 2) this.students.set(p.student, p);
      this.render('mentor'); return;
    }
    if (p.type === 2067) { this.contrib = p; this.render('mentor'); }
  }

  onFamily(p) {
    const s = p.strings ?? [];
    switch (p.action) {
      case 1:    // informations du clan (ou « pas de clan »)
        if (s.length >= 3 && s[1]) {
          const n = s[0].split(' ').map(Number);
          this.clan = { id: n[0], count: n[1], money: n[3], rank: n[4], position: n[5], proffer: n[11] ?? 0, name: s[1] };
          if (this.isOpen('clan') && !this.members.length) { this.send(msgFamily(4)); this.send(msgFamily(24)); }
        } else this.clan = null;
        break;
      case 4: this.members = p.members.sort((a, b) => b.rank - a.rank || b.level - a.level); break;
      case 16: this.allies = p.list; break;
      case 13: this.enemies = p.list; break;
      case 24: this.bulletin = s[0] ?? ''; break;
      case 23: this.clan = null; this.members = []; break;
      case 9:    // invitation d'un chef de clan (strings : clan, chef)
        this.api.ask(`<b>${esc(s[1])}</b> t'invite dans son clan « ${esc(s[0])} ».`, () => this.send(msgFamily(10, p.id)));
        break;
      case 11:   // demande pour rejoindre mon clan
        this.api.ask(`<b>${esc(s[0])}</b> demande à rejoindre ton clan.`, () => this.send(msgFamily(12, p.id)));
        break;
      case 17:   // proposition d'alliance (strings : clan, chef) ; on répond avec le nom du chef
        this.api.ask(`Le clan « ${esc(s[0] ?? '')} » (${esc(s[1] ?? '')}) propose une alliance.`, () => { this.send(msgFamily(18, 0, [s[1] ?? ''])); setTimeout(() => this.send(msgFamily(1)), 500); });
        break;
      default: break;
    }
    this.render('clan');
  }

  onGuide(p) {
    if (p.action === 8) {   // demande reçue : maître (niveau supérieur) qui m'invite, ou apprenti qui me demande
      setTimeout(() => this.askGuide(p), 300);
    }
  }

  askGuide(p) {
    const iAmStudent = (this.levels.get(p.id) ?? 0) > (this.me?.level ?? 0);
    const text = iAmStudent ? `${esc(p.name)} te propose de devenir ton maître.` : `${esc(p.name)} te demande de devenir son maître.`;
    this.api.ask(text, () => this.send(msgGuide(iAmStudent ? 9 : 8, p.id, p.id, 1)), () => this.send(msgGuide(iAmStudent ? 9 : 8, p.id, p.id, 0)));
  }

  /* ---------------------------------------------------------------- menu sur un joueur */
  menuItems(actor) {
    const out = [];
    const sex = (m) => Math.floor((m ?? 0) % 10000 / 1000);
    if (this.clan?.position === 100) out.push(['rclan', 'Inviter dans mon clan'], ['rally', 'Proposer une alliance de clans']);
    if (!this.clan) out.push(['rjoinclan', 'Demander à rejoindre son clan']);
    if (sex(actor.mesh) === 2 && sex(this.me?.mesh) === 1 && (this.me?.level ?? 0) >= 50) out.push(['rflower', 'Offrir des fleurs']);
    out.push(['rstudent', 'Le prendre comme apprenti'], ['rmaster', 'Lui demander d\'être mon maître']);
    return out;
  }

  menuAction(k, actor) {
    if (k === 'rclan') this.send(msgFamily(9, actor.id));
    if (k === 'rjoinclan') { this.send(msgFamily(11, actor.id)); this.chat(`Demande envoyée (si ${actor.name} dirige un clan).`); }
    if (k === 'rally') this.send(msgFamily(17, actor.id));
    if (k === 'rstudent') this.send(msgGuide(1, 0, actor.id));
    if (k === 'rmaster') this.send(msgGuide(2, 0, actor.id));
    if (k === 'rflower') this.offerFlowers(actor);
  }

  offerFlowers(actor) {
    const bag = [...(this.api.state.ui?.items.values() ?? [])].filter((i) => i.position === 0 && [751, 752, 753, 754].includes(Math.floor(i.itemtype / 1000)));
    const opts = [['0', 'Fleurs du jour (gratuites, une fois par jour)'], ...bag.map((i) => [String(i.uid), `${this.api.state.ui.itemName(i.itemtype)} ×${i.amount || 1}`])];
    const q = document.createElement('div');
    q.className = 'q';
    q.innerHTML = `<div>Offrir des fleurs à ${esc(actor.name)} :</div><select>${opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select>
      <button data-a="y">Offrir</button><button data-a="n">Annuler</button>`;
    const box = document.getElementById('soc-req') ?? document.body;
    box.append(q);
    q.onclick = (e) => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      if (a === 'y') this.send(msgFlower(0, actor.id, Number(q.querySelector('select').value)));
      q.remove();
    };
  }

  /* ---------------------------------------------------------------- clics */
  onClick(k, e) {
    const b = e.target.closest('button,[data-a="close"]'), tr = e.target.closest('tr.m');
    if (tr) { this.sel = tr.dataset.n; this.render(k); return; }
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'close') { this.w[k].style.display = 'none'; return; }
    if (k === 'clan') {
      const val = (id) => this.w.clan.querySelector(`#${id}`)?.value?.trim() ?? '';
      if (a === 'quit') this.api.ask('Quitter ton clan ?', () => this.send(msgFamily(23)));
      if (a === 'kick' && this.sel) this.api.ask(`Exclure ${esc(this.sel)} du clan ?`, () => this.send(msgFamily(22, 0, [this.sel])));
      if (a === 'abdicate' && this.sel) this.api.ask(`Confier la direction du clan à ${esc(this.sel)} ?`, () => this.send(msgFamily(21, 0, [this.sel])));
      if (a === 'bul') this.send(msgFamily(25, 0, [val('rel-bul')]));
      if (a === 'give') { const n = Math.floor(Number(val('rel-give'))); if (n > 0) this.send(msgFamily(26, n)); setTimeout(() => this.send(msgFamily(1)), 500); }
      if (a === 'enemy') { const n = val('rel-enemy'); if (n) this.send(msgFamily(14, 0, [n])); setTimeout(() => this.send(msgFamily(1)), 500); }
      if (a === 'refresh') { this.send(msgFamily(1)); this.send(msgFamily(4)); }
    }
    if (k === 'flower' && a?.startsWith('rk')) { this.rank.sub = Number(a.slice(2)); this.send(msgRank(1, 0, this.rank.sub)); this.render('flower'); }
    if (k === 'mentor') {
      if (a === 'leave') this.api.ask('Quitter ton maître ? (coûte de l\'argent, effectif après un délai)', () => this.send(msgGuide(3)));
      if (a === 'dump' && b.dataset.id) this.api.ask('Renvoyer cet apprenti ?', () => this.send(msgGuide(18, Number(b.dataset.id))));
      if (a === 'cexp') this.send(msgGuideContribute(1));
      if (a === 'cbless') this.send(msgGuideContribute(2));
      if (a === 'citem') this.send(msgGuideContribute(3));
      if (a?.startsWith('c')) setTimeout(() => this.send(msgGuideContribute(4)), 600);
    }
  }

  /* ---------------------------------------------------------------- affichage */
  render(k) {
    if (!this.isOpen(k)) return;
    const head = (t) => `<h4>${t} <span data-a="close">✕</span></h4>`;
    if (k === 'clan') {
      const c = this.clan;
      if (!c) {
        this.w.clan.innerHTML = head('Clan') + `<div class="note">Tu n'as pas de clan.<br>Pour en fonder un (niveau 50, 500 000 argent), va voir le <b>ClanManager</b> à Twin City.
          Un chef de clan peut aussi t'inviter depuis le menu sur ton personnage.</div>`;
        return;
      }
      const leader = c.position === 100;
      this.w.clan.innerHTML = head(`Clan « ${esc(c.name)} »`) + `<div class="kv">
          <span>Membres</span><span>${c.count}</span><span>Fonds du clan</span><span>${(c.money ?? 0).toLocaleString('fr-FR')} argent</span>
          <span>Mon rang</span><span>${leader ? 'Chef du clan' : c.position === 11 ? 'Conjoint' : 'Membre'}</span><span>Mes dons</span><span>${(c.proffer ?? 0).toLocaleString('fr-FR')}</span></div>
        <div class="bul">${esc(this.bulletin) || '<i style="color:#888">Pas d\'annonce.</i>'}</div>
        <table><tr><th>Nom</th><th>Niv.</th><th>Classe</th><th>Dons</th><th></th></tr>${this.members.map((m) => `<tr class="m ${this.sel === m.name ? 'sel' : ''}" data-n="${esc(m.name)}">
          <td>${m.rank === 100 ? '👑 ' : ''}${esc(m.name)}</td><td>${m.level}</td><td>${profName(m.prof)}</td><td>${m.donation.toLocaleString('fr-FR')}</td>
          <td class="${m.online ? 'on' : 'off'}">${m.online ? 'en ligne' : 'hors ligne'}</td></tr>`).join('')}</table>
        ${this.allies.length || this.enemies.length ? `<div class="row">${this.allies.map((r) => `<span style="color:#9fd6ff">🤝 ${esc(r.name)}</span>`).join(' ')} ${this.enemies.map((r) => `<span style="color:#ff9f9f">⚔ ${esc(r.name)}</span>`).join(' ')}</div>` : ''}
        <div class="row"><input id="rel-give" type="number" min="1" placeholder="argent"><button data-a="give">Faire un don</button><button data-a="refresh">Actualiser</button>${leader ? '' : '<button data-a="quit">Quitter le clan</button>'}</div>
        ${leader ? `<div class="row"><input id="rel-bul" placeholder="annonce" style="width:200px" value="${esc(this.bulletin)}"><button data-a="bul">Publier</button></div>
          <div class="row"><button data-a="kick" ${this.sel ? '' : 'disabled'}>Exclure ${esc(this.sel)}</button><button data-a="abdicate" ${this.sel ? '' : 'disabled'}>Céder la direction</button></div>
          <div class="row"><input id="rel-enemy" placeholder="clan ennemi"><button data-a="enemy">Déclarer ennemi</button></div>` : ''}
        <div class="note">Clic sur un joueur → « Inviter dans mon clan » ; sur un chef de clan → « Proposer une alliance de clans ».</div>`;
    }
    if (k === 'flower') {
      const f = this.flowers;
      const mine = f ? `<table><tr><th>Fleur</th><th>Total</th><th>Aujourd'hui</th></tr>${FLOWERS.map(([n], i) => `<tr><td>${n}</td><td>${f[i][0].toLocaleString('fr-FR')}</td><td>${f[i][1]}</td></tr>`).join('')}</table>`
        : `<div class="note">Les joueuses reçoivent des fleurs (clic sur une joueuse → « Offrir des fleurs », niveau 50, chaque jour gratuitement ou avec des bouquets).</div>`;
      this.w.flower.innerHTML = head('Fleurs') + mine
        + `<div class="tabs">${FLOWERS.map(([n], i) => `<button data-a="rk${i}" class="${this.rank.sub === i ? 'on' : ''}">${n}</button>`).join('')}</div>
        <table><tr><th>#</th><th>Joueuse</th><th>Fleurs</th></tr>${this.rank.rows.length ? this.rank.rows.slice(0, 50).map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.amount.toLocaleString('fr-FR')}</td></tr>`).join('') : '<tr><td colspan="3" class="off">Classement vide.</td></tr>'}</table>`;
    }
    if (k === 'mentor') {
      const m = this.mentor, cb = this.contrib;
      const studs = [...this.students.values()];
      this.w.mentor.innerHTML = head('Maître et apprentis') + `<div class="kv"><span>Mon maître</span><span>${m ? `${esc(m.names[0])} (niv. ${m.level}) <span class="${m.online ? 'on' : 'off'}">${m.online ? 'en ligne' : 'hors ligne'}</span>` : 'aucun'}</span></div>
        ${m ? '<div class="row"><button data-a="leave">Quitter mon maître</button></div>' : ''}
        <table><tr><th>Apprenti</th><th>Niv.</th><th>Classe</th><th></th></tr>${studs.length ? studs.map((s) => `<tr><td>${esc(s.names[1])}</td><td>${s.level}</td><td>${profName(s.prof)}</td>
          <td><span class="${s.online ? 'on' : 'off'}">${s.online ? 'en ligne' : 'hors ligne'}</span> <button data-a="dump" data-id="${s.student}">Renvoyer</button></td></tr>`).join('') : '<tr><td colspan="4" class="off">Aucun apprenti.</td></tr>'}</table>
        ${studs.length ? `<div class="kv"><span>Gains à réclamer</span><span>${cb ? `${cb.exp.toLocaleString('fr-FR')} exp · ${cb.bless} h de bénédiction · ${cb.compose} points de composition` : '…'}</span></div>
          <div class="row"><button data-a="cexp">Réclamer l'expérience</button><button data-a="cbless">La bénédiction</button><button data-a="citem">Les points +</button></div>` : ''}
        <div class="note">Clic sur un joueur → « Le prendre comme apprenti » (au plus 30 niveaux d'écart) ou « Lui demander d'être mon maître » (il doit avoir au moins 30 niveaux de plus).</div>`;
    }
  }
}
