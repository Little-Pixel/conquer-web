// Bonus en cours (double expérience, bénédiction), noblesse (dons, rang, classement) et titres de fleurs.
import { packet } from './packets.js';

const T_PEERAGE = 2064;
// Médailles du client (data/interface/Style01/nobility) : rang → fichier (Reine pour une femme Roi).
const MEDAL = { 12: ['infante', 'infanta'], 9: ['father', 'father'], 7: ['marquis', 'marquis'], 5: ['uncle', 'uncle'], 3: ['nobility', 'nobility'], 1: ['guard', 'guard'] };
const NOBLE = { 12: ['Roi', 'Reine'], 9: ['Prince', 'Princesse'], 7: ['Duc', 'Duchesse'], 5: ['Comte', 'Comtesse'], 3: ['Baron', 'Baronne'], 1: ['Chevalier', 'Dame'] };
const FLOWERS = { 1: 'Rose rouge', 2: 'Rose blanche', 3: 'Orchidée', 4: 'Tulipe' };
const TIERS = { 1: 'n°1', 2: 'top 3', 4: 'top 10', 11: 'top 100' };

export const nobleTitle = (rank, lookface) => {
  const t = NOBLE[rank]; if (!t) return '';
  return t[(lookface % 10) >= 3 ? 1 : 0];
};
/** FlowerRanking du serveur : 30 TT FF 0P (TT palier, FF fleur, P 1 = du jour, 2 = à vie). */
export const flowerTitle = (code) => {
  if (!code) return '';
  const tier = Math.floor(code / 10000) % 100, flower = Math.floor(code / 100) % 100;
  return FLOWERS[flower] ? `${FLOWERS[flower]} ${TIERS[tier] ?? ''}`.trim() : '';
};

const CSS = `
#buffs { position: fixed; left: 10px; top: 52px; display: flex; gap: 6px; z-index: 30; }
#buffs .ic { position: relative; width: 34px; text-align: center; cursor: default; }
#buffs .ic img { width: 32px; height: 32px; display: block; margin: 0 auto; filter: drop-shadow(0 1px 2px #000); }
#buffs .ic small { display: block; font-size: 10px; line-height: 12px; color: #fff3c4; text-shadow: 1px 1px 0 #000, -1px 0 0 #000; white-space: nowrap; }
#buffs .ic.click { cursor: pointer; }
#buffs .ic.off img { filter: grayscale(1) opacity(.55); }
#noble { left: 50%; top: 80px; transform: translateX(-50%); width: min(400px, 96vw); display: none; max-height: 75vh; overflow-y: auto; }
#noble .note { padding: 8px 12px; line-height: 1.5; color: #cdbb95; }
#noble table { width: calc(100% - 24px); margin: 0 12px 8px; border-collapse: collapse; font-size: 12px; }
#noble td { padding: 2px 4px; border-bottom: 1px solid #3a2e1c; }
#noble input { width: 130px; }
`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function msgPeerage(action, data = 0n, page = 0) {
  const p = packet(T_PEERAGE, 33);
  p.v.setUint32(4, action, true);
  p.v.setBigUint64(8, BigInt(data), true);
  if (page) p.v.setUint16(8, page, true);
  return p.buf;
}

/** Décode MsgPeerage (pas dans packets.js pour garder ce module autonome). */
export function parsePeerage(u8) {
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const action = v.getUint32(4, true);
  const out = { action, data: Number(v.getBigUint64(8, true)), d2: v.getUint32(20, true), d3: v.getUint32(24, true), list: [], strings: [] };
  if (action === 2) {
    for (let o = 32; o + 48 <= u8.length; o += 48) {
      const name = new TextDecoder('latin1').decode(u8.subarray(o + 12, o + 28)).replace(/\0.*$/s, '');
      out.list.push({ id: v.getUint32(o, true), look: v.getUint32(o + 4, true), name, donation: Number(v.getBigUint64(o + 32, true)), rank: v.getUint32(o + 40, true), pos: v.getInt32(o + 44, true) });
    }
  } else if (u8.length > 33) {
    let o = 33;
    for (let n = u8[32], i = 0; i < n && o < u8.length; i++) { const l = u8[o++]; out.strings.push(new TextDecoder('latin1').decode(u8.subarray(o, o + l))); o += l; }
  }
  return out;
}

export class Buffs {
  /** api : { state, send, chat } */
  constructor(api) {
    this.api = api;
    this.doubleUntil = 0; this.blessUntil = 0; this.noble = null; this.list = [];
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    this.bar = Object.assign(document.createElement('div'), { id: 'buffs' });
    this.win = Object.assign(document.createElement('div'), { id: 'noble', className: 'soc' });
    this.win.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.append(this.bar, this.win);
    this.bar.onclick = (e) => { if (e.target.closest('[data-k=noble]')) this.toggle(); };
    setInterval(() => this.render(), 1000);
  }

  setDouble(secs) { this.doubleUntil = secs ? Date.now() + secs * 1000 : 0; this.render(); }
  setBless(secs) { this.blessUntil = secs ? Date.now() + secs * 1000 : 0; this.render(); }

  onPeerage(p) {
    const me = this.api.state.user;
    if (p.action === 3 && p.strings[0]) {   // Info : « id don rang position »
      const [id, donation, rank, pos] = p.strings[0].split(' ').map(Number);
      if (id === me?.id) { this.noble = { donation, rank, pos }; this.api.state.hero?.setBadge(nobleTitle(rank, me.mesh % 10000)); }
      else this.api.state.entities.get(id)?.setBadge(nobleTitle(rank, this.api.state.entities.get(id)?.lookArgs?.lookface ?? 0));
      this.render(); this.renderWin();
    } else if (p.action === 2) { this.list = p.list; this.renderWin(); }
    else if (p.action === 4) { this.next = { silver: p.data, pos: p.d3 }; this.renderWin(); }
  }

  fmtLeft(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    if (s >= 86400) return `${Math.floor(s / 86400)} j`;
    if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  render() {
    const now = Date.now(), parts = [];
    const h = this.api.state.hero, u = this.api.state.user;
    if (h && this.noble) h.setBadge(nobleTitle(this.noble.rank, (u?.mesh ?? 0) % 10000));
    const ic = (img, label, tip, cls = '', k = '') => `<div class="ic ${cls}" ${k ? `data-k="${k}"` : ''} title="${tip}"><img src="/ui/buff/${img}.webp" alt=""><small>${label}</small></div>`;
    if (this.blessUntil > now) parts.push(ic('bless', this.fmtLeft(this.blessUntil - now), 'Bénédiction des cieux : bonus d\'entraînement hors ligne, résurrection sur place'));
    if (this.doubleUntil > now) parts.push(ic('exp', this.fmtLeft(this.doubleUntil - now), 'Expérience doublée'));
    const female = ((u?.mesh ?? 0) % 10) >= 3;
    const rank = this.noble?.rank ?? 0;
    const medal = MEDAL[rank];
    parts.push(ic(medal ? `nob_${medal[female ? 1 : 0]}` : 'nob_white', medal ? nobleTitle(rank, (u?.mesh ?? 0) % 10000) : '', 'Noblesse : dons et classement', `click ${medal ? '' : 'off'}`, 'noble'));
    const html = parts.join('');
    if (html !== this.last) { this.bar.innerHTML = html; this.last = html; }
  }

  toggle() {
    const open = this.win.style.display !== 'block';
    this.win.style.display = open ? 'block' : 'none';
    if (open) { this.api.send(msgPeerage(2, 0n, 0)); }
    this.renderWin();
  }

  renderWin() {
    if (this.win.style.display !== 'block') return;
    const n = this.noble, me = this.api.state.user;
    this.win.innerHTML = `<h4>Noblesse <span data-a="close" style="cursor:pointer">✕</span></h4>
      <div class="note">Rang : <b>${n ? nobleTitle(n.rank, (me?.mesh ?? 0) % 10000) || 'aucun' : '…'}</b>${n?.pos > 0 ? ` (n°${n.pos})` : ''} · Dons : ${(n?.donation ?? 0).toLocaleString('fr-FR')} argent<br>
      Don minimum 3 000 000 d'argent, niveau 70 requis. Au-delà de ton argent, le serveur prend des CPs (1 CP = 50 000).<br>
      Paliers : Chevalier, Baron, Comte, puis Duc, Prince et Roi selon le classement des donateurs.</div>
      <div class="row">Don <input id="nb-don" type="number" min="3000000" step="1000000" placeholder="3000000"><button data-a="don">Donner</button></div>
      <table>${this.list.map((r) => `<tr><td>${r.pos + 1}</td><td>${esc(r.name)}</td><td>${nobleTitle(r.rank, r.look % 10000)}</td><td style="text-align:right">${r.donation.toLocaleString('fr-FR')}</td></tr>`).join('') || '<tr><td>Aucun donateur pour l\'instant.</td></tr>'}</table>`;
    this.win.onclick = (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'close') this.toggle();
      if (a === 'don') {
        const v = Math.floor(Number(this.win.querySelector('#nb-don').value) || 0);
        if (v < 3000000) return this.api.chat('Don minimum : 3 000 000 d\'argent.', 'err');
        if ((me?.level ?? 0) < 70) return this.api.chat('Il faut être niveau 70 pour faire un don.', 'err');
        this.api.send(msgPeerage(1, BigInt(v)));
        setTimeout(() => this.api.send(msgPeerage(2, 0n, 0)), 800);
      }
    };
  }
}
