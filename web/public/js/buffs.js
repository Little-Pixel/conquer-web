// Bonus en cours (double expérience, bénédiction), noblesse (dons, rang, classement) et titres de fleurs.
import { packet } from './packets.js';

const T_PEERAGE = 2064;
// Médailles du client (data/interface/Style01/nobility) : rang → fichier (Reine pour une femme Roi).
// Effets affichés dans la barre : [statut serveur, compétence dont on prend l'icône, libellé].
const STATUS_ICONS = [[9, 1020, 'Défense augmentée (bouclier / potion de défense)'], [10, 1095, 'Attaque augmentée (Stigma / potion d\'attaque)'],
  [8, 1015, 'Précision accrue'], [19, 1025, 'Superman'], [24, 1110, 'Cyclone'], [28, 8002, 'Vol'], [27, 3080, 'Esquive'], [29, 9000, 'Intensification'],
  [2, 6001, 'Empoisonné']];
// Corps 2001/2002 = femme (1003/1004 = homme) ; le visage et la transformation sont au-dessus des 4 derniers chiffres.
const isFemale = (look) => Math.floor(((look ?? 0) % 10000) / 1000) === 2;
const MEDAL = { 12: ['infante', 'infanta'], 9: ['father', 'father'], 7: ['marquis', 'marquis'], 5: ['uncle', 'uncle'], 3: ['nobility', 'nobility'], 1: ['guard', 'guard'] };
const NOBLE = { 12: ['Roi', 'Reine'], 9: ['Prince', 'Princesse'], 7: ['Duc', 'Duchesse'], 5: ['Comte', 'Comtesse'], 3: ['Baron', 'Baronne'], 1: ['Chevalier', 'Dame'] };
const FLOWERS = { 1: 'Rose rouge', 2: 'Rose blanche', 3: 'Orchidée', 4: 'Tulipe' };
const TIERS = { 1: 'n°1', 2: 'top 3', 4: 'top 10', 11: 'top 100' };

export const nobleTitle = (rank, lookface) => {
  const t = NOBLE[rank]; if (!t) return '';
  return t[isFemale(lookface) ? 1 : 0];
};
/** FlowerRanking du serveur : 30 TT FF 0P (TT palier, FF fleur, P 1 = du jour, 2 = à vie). */
export const flowerTitle = (code) => {
  if (!code) return '';
  const tier = Math.floor(code / 10000) % 100, flower = Math.floor(code / 100) % 100;
  return FLOWERS[flower] ? `${FLOWERS[flower]} ${TIERS[tier] ?? ''}`.trim() : '';
};

const CSS = `
#buffs { position: fixed; left: 10px; top: 52px; display: flex; gap: 6px; z-index: 30; }
#buffs { align-items: flex-start; }
#buffs .ic { position: relative; width: 36px; text-align: center; cursor: default; }
/* Toutes les icônes dans la même case de 34 px (cadre doré), sur une seule ligne. */
#buffs .ic img { width: 34px; height: 34px; box-sizing: border-box; display: block; margin: 0 auto; padding: 1px; object-fit: contain;
  background: radial-gradient(#24495a, #0e2430); border: 1px solid #b8933f; border-radius: 4px; box-shadow: 0 1px 3px #000; }
#buffs .ic img.full { padding: 0; border: 0; background: none; }
#buffs .ic small { display: block; font-size: 10px; line-height: 12px; color: #fff3c4; text-shadow: 1px 1px 0 #000, -1px 0 0 #000; white-space: nowrap; }
#buffs .ic.click { cursor: pointer; }
#buffs .ic.off img { filter: grayscale(1) opacity(.55); }
#noble { position: fixed; left: 50%; top: 70px; transform: translateX(-50%); width: min(440px, 96vw); display: none; max-height: 82vh; overflow-y: auto; z-index: 40;
  background: linear-gradient(#ecd9ae, #d9bd86); color: #3b2410; border: 3px solid #8a5a22; border-radius: 6px; box-shadow: 0 0 0 2px #e8c272, 0 6px 18px rgba(0,0,0,.6);
  font: 12px Verdana, sans-serif; padding-bottom: 8px; }
#noble h4 { margin: 0; padding: 7px 10px; text-align: center; font: bold 15px Georgia, serif; letter-spacing: 1px; color: #fff1c8;
  background: linear-gradient(#2c4a63, #16283a); border-bottom: 2px solid #c79b45; text-shadow: 0 0 4px #000; }
#noble h4 span { float: right; cursor: pointer; }
#noble table { width: calc(100% - 20px); margin: 6px 10px; border-collapse: collapse; }
#noble th { font-weight: normal; color: #6b4513; border-bottom: 1px solid #b08a4f; padding: 3px 4px; text-align: left; }
#noble td { padding: 2px 4px; height: 22px; }
#noble tr.me td { background: rgba(160,110,40,.22); }
#noble td.n { white-space: nowrap; } #noble td.n img { vertical-align: middle; height: 18px; } #noble td.n img.f { height: 24px; margin-left: 2px; }
#noble td.d { text-align: right; font-family: Consolas, monospace; }
#noble .pg { text-align: center; color: #6b4513; } #noble .pg button { padding: 0 6px; }
#noble .row { display: flex; gap: 6px; align-items: center; margin: 6px 10px; }
#noble input { flex: 1; min-width: 0; padding: 3px 5px; background: #5a3517; color: #ffe9b0; border: 1px solid #2b170a; }
#noble button { background: linear-gradient(#e56a2c, #a8321a); color: #fff3d6; border: 1px solid #5e1a0c; border-radius: 3px; padding: 3px 10px; cursor: pointer; }
#noble .min { margin: 6px 10px; padding: 4px 6px; background: rgba(90,53,23,.12); border-radius: 3px; }
#noble .min button { padding: 1px 6px; font-size: 11px; background: linear-gradient(#d9a441, #9c6b1c); }
#noble .note { margin: 4px 10px; color: #6b4513; font-size: 11px; }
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
    this.doubleUntil = 0; this.blessUntil = 0; this.noble = null; this.list = []; this.timers = new Map();
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    this.bar = Object.assign(document.createElement('div'), { id: 'buffs' });
    this.win = Object.assign(document.createElement('div'), { id: 'noble', className: 'soc' });
    this.win.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.append(this.bar, this.win);
    this.bar.onclick = (e) => {
      if (e.target.closest('[data-k=noble]')) this.toggle();
      if (e.target.closest('[data-k=rose]')) this.api.onFlowers?.();
    };
    setInterval(() => this.render(), 1000);
  }

  setDouble(secs) { this.doubleUntil = secs ? Date.now() + secs * 1000 : 0; this.render(); }
  /** Durée d'un effet (MsgUserAttrib 240 : statut << 32 | secondes). */
  setStatusTimer(status, secs) { this.timers.set(status, Date.now() + secs * 1000); this.render(); }
  setBless(secs) { this.blessUntil = secs ? Date.now() + secs * 1000 : 0; this.render(); }

  onPeerage(p) {
    const me = this.api.state.user;
    if (p.action === 3 && p.strings[0]) {   // Info : « id don rang position »
      const [id, donation, rank, pos] = p.strings[0].split(' ').map(Number);
      if (id === me?.id) { this.noble = { donation, rank, pos }; this.api.state.hero?.setBadge(nobleTitle(rank, me.mesh % 10000)); }
      else this.api.state.entities.get(id)?.setBadge(nobleTitle(rank, this.api.state.entities.get(id)?.lookArgs?.lookface ?? 0));
      this.render(); this.renderWin();
    } else if (p.action === 2) { this.list = p.list; this.pages = Math.max(1, (p.data >>> 16) & 0xffff || 1); this.renderWin(); }
    else if (p.action === 4) { this.next = { silver: p.data, pos: p.d3, rank: this.asked }; this.renderWin(); }
  }

  fmtLeft(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    if (s >= 86400) return `${Math.floor(s / 86400)} j ${Math.floor((s % 86400) / 3600)} h`;
    if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  render() {
    const now = Date.now(), parts = [];
    const h = this.api.state.hero, u = this.api.state.user;
    if (h && this.noble) h.setBadge(nobleTitle(this.noble.rank, (u?.mesh ?? 0) % 10000));
    const ic = (img, label, tip, cls = '', k = '') => `<div class="ic ${cls}" ${k ? `data-k="${k}"` : ''} title="${tip}"><img src="${img.startsWith('/') ? img : `/ui/buff/${img}.webp`}" alt="" ${img === 'bless' ? 'class="full"' : ''}><small>${label}</small></div>`;
    if (this.blessUntil > now) parts.push(ic('bless', this.fmtLeft(this.blessUntil - now), 'Bénédiction des cieux : bonus d\'entraînement hors ligne, résurrection sur place'));
    // Effets en cours (potions, sorts) : icône de la compétence liée, temps restant envoyé par le serveur.
    const flags = BigInt(Math.trunc(h?.statusFlags ?? 0));
    for (const [st, magic, name] of STATUS_ICONS) {
      if (((flags >> BigInt(st - 1)) & 1n) !== 1n) { this.timers.delete(st); continue; }
      const end = this.timers.get(st);
      parts.push(ic(`/ui/skill/${magic}.webp`, end && end > now ? this.fmtLeft(end - now) : '', name));
    }
    if (this.doubleUntil > now) parts.push(ic('exp', this.fmtLeft(this.doubleUntil - now), 'Expérience doublée'));
    const female = isFemale(u?.mesh);
    // Fleurs (client récent) : ouvre la fenêtre des fleurs et du classement.
    parts.unshift(ic(female ? 'rose' : 'rose_boy', '', female ? 'Fleurs reçues et classement' : 'Fleurs : classement (clic sur une joueuse pour en offrir)', 'click', 'rose'));
    const rank = this.noble?.rank ?? 0;
    const medal = MEDAL[rank];
    parts.push(ic(medal ? `nob_${medal[female ? 1 : 0]}` : 'nob_guard', medal ? nobleTitle(rank, (u?.mesh ?? 0) % 10000) : '', 'Noblesse : dons et classement', `click ${medal ? '' : 'off'}`, 'noble'));
    const html = parts.join('');
    if (html !== this.last) { this.bar.innerHTML = html; this.last = html; }
  }

  toggle() {
    const open = this.win.style.display !== 'block';
    this.win.style.display = open ? 'block' : 'none';
    if (open) { this.page = 0; this.api.send(msgPeerage(2, 0n, 0)); }
    this.renderWin();
  }

  renderWin() {
    if (this.win.style.display !== 'block') return;
    const n = this.noble, me = this.api.state.user, female = isFemale(me?.mesh);
    // Médaille + nom du rang (images du client), ou « Serf » sans rang.
    const FONT = { 12: ['infante', 'infante'], 9: ['father', 'princess'], 7: ['marquis', 'duchess'], 5: ['uncle', 'countess'], 3: ['nobility', 'baroness'], 1: ['guard', 'lady'] };
    const badge = (rank, look) => {
      const fem = isFemale(look), m = MEDAL[rank], f = FONT[rank];
      return m ? `<img src="/ui/buff/n16/${m[fem ? 1 : 0]}.webp" alt=""><img class="f" src="/ui/buff/n16/${f[fem && rank !== 12 ? 1 : 0]}_f.webp" alt="" title="${nobleTitle(rank, look % 10000)}">`
        : '<img class="f" src="/ui/buff/n16/white_f.webp" alt="" title="Serf">';
    };
    const fmt = (v) => Number(v ?? 0).toLocaleString('fr-FR');
    const mine = this.list.some((r) => r.id === me?.id);
    const rows = this.list.map((r) => `<tr class="${r.id === me?.id ? 'me' : ''}"><td>${r.pos + 1}</td><td class="n">${badge(r.rank, r.look)}</td><td>${esc(r.name)}</td><td class="d">${fmt(r.donation)}</td></tr>`).join('')
      || '<tr><td colspan="4">Aucun donateur pour l\'instant.</td></tr>';
    const self = mine ? '' : `<tr class="me"><td colspan="1" style="font-size:10px">${n?.pos > 0 ? n.pos : 'Hors classement'}</td><td class="n">${badge(n?.rank ?? 0, me?.mesh ?? 0)}</td><td>${esc(me?.name ?? '')}</td><td class="d">${fmt(n?.donation)}</td></tr>`;
    const RANKS = [[12, female ? 'Reine' : 'Roi'], [9, 'Prince'], [7, 'Duc'], [5, 'Comte'], [3, 'Baron'], [1, 'Chevalier']];
    const nx = this.next && this.next.rank ? `<div class="note">${this.next.silver > 0 ? `Il te manque <b>${fmt(this.next.silver)}</b> d'argent pour devenir ${RANKS.find(([r]) => r === this.next.rank)?.[1] ?? ''}.` : `Tu as déjà ce rang ou mieux.`}</div>` : '';
    this.win.innerHTML = `<h4>CLASSEMENT DES DONS <span data-a="close">✕</span></h4>
      <table><tr><th>Rang</th><th>Noblesse</th><th>Nom</th><th style="text-align:right">Dons</th></tr>${rows}${self}</table>
      <div class="pg"><button data-a="prev" ${this.page > 0 ? '' : 'disabled'}>◀</button> ${(this.page ?? 0) + 1}/${this.pages ?? 1} <button data-a="next" ${(this.page ?? 0) + 1 < (this.pages ?? 1) ? '' : 'disabled'}>▶</button> · 1 argent = 1 point</div>
      <div class="row"><input id="nb-don" type="number" min="3000000" step="1000000" placeholder="Argent à donner (3 000 000 minimum)"><button data-a="don">Donner</button></div>
      <div class="min">Don minimum pour : ${RANKS.map(([r, t]) => `<button data-r="${r}">${t}</button>`).join(' ')}</div>${nx}
      <div class="note">Niveau 70 requis. Au-delà de ton argent, le serveur prend des CPs (1 CP = 50 000).</div>`;
    this.win.onclick = (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a, r = e.target.closest('[data-r]')?.dataset.r;
      if (r) { this.asked = Number(r); this.api.send(msgPeerage(4, 0n, this.asked)); }
      if (a === 'close') this.toggle();
      if (a === 'prev' || a === 'next') { this.page = Math.max(0, (this.page ?? 0) + (a === 'next' ? 1 : -1)); this.api.send(msgPeerage(2, 0n, this.page)); }
      if (a === 'don') {
        const v = Math.floor(Number(this.win.querySelector('#nb-don').value) || 0);
        if (v < 3000000) return this.api.chat('Don minimum : 3 000 000 d\'argent.', 'err');
        if ((me?.level ?? 0) < 70) return this.api.chat('Il faut être niveau 70 pour faire un don.', 'err');
        this.api.send(msgPeerage(1, BigInt(v)));
        setTimeout(() => this.api.send(msgPeerage(2, 0n, this.page ?? 0)), 800);
      }
    };
  }
}
