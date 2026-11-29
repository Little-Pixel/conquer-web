// Guildes : nom au-dessus des joueurs, fenêtre de guilde (infos, membres, annonce, dons), invitations.
// La création et la dissolution passent par le GuildDirector de Twin City (scripts du serveur).
import { T, Syn, msgSyndicate, msgName, msgSynMembers, msgTaskDialog } from './packets.js';

const RANKS = [[1000, 'Chef'], [990, 'Chef adjoint'], [980, 'Adjoint honoraire'], [920, 'Conjoint du chef'], [890, 'Manager'], [880, 'Manager honoraire'],
  [850, 'Superviseur'], [840, 'Superviseur honoraire'], [690, 'Intendant'], [680, 'Intendant honoraire'], [650, 'Intendant adjoint'], [600, 'Assistant'], [590, 'Agent'], [490, 'Suivant'], [210, 'Membre senior'], [200, 'Membre']];
export const rankName = (r) => (RANKS.find(([v]) => r >= v)?.[1]) ?? 'Membre';

const CSS = `
#gw { left: 50%; top: 70px; transform: translateX(-50%); width: min(420px, 96vw); display: none; max-height: 78vh; overflow-y: auto; }
#gw .kv { display: grid; grid-template-columns: 130px 1fr; gap: 3px 8px; padding: 8px 12px; }
#gw .kv span:nth-child(odd) { color: #b9a77e; }
#gw .bul { margin: 0 12px 8px; padding: 6px 8px; border: 1px solid #4a3a22; border-radius: 4px; white-space: pre-wrap; min-height: 18px; }
#gw table { width: calc(100% - 24px); margin: 0 12px 8px; border-collapse: collapse; font-size: 12px; }
#gw td { padding: 2px 4px; border-bottom: 1px solid #3a2e1c; } #gw .on { color: #7fe07f; } #gw .off { color: #888; }
#gw input { width: 110px; }
#gw .note { padding: 8px 12px; color: #cdbb95; line-height: 1.5; }
#gw tr.m { cursor: pointer; } #gw tr.sel td { background: #3a2c14; }
#gw .act { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 12px 8px; padding: 6px; border: 1px solid #5a4526; border-radius: 4px; }
#gw .act b { width: 100%; font-weight: normal; color: #e8d49a; }
#gw .rel { margin: 0 12px 6px; display: flex; flex-wrap: wrap; gap: 4px; }
#gw .rel span { padding: 2px 6px; border-radius: 3px; border: 1px solid #555; }
#gw .rel .ally { border-color: #3d7fa8; color: #9fd6ff; } #gw .rel .enemy { border-color: #a83d3d; color: #ff9f9f; }
#gw .rel i { cursor: pointer; font-style: normal; margin-left: 4px; opacity: .7; }
`;
// Postes attribuables par le chef (le serveur Comet n'accepte que ceux-là ; les honoraires coûtent des CPs de la guilde, 30 jours).
const POSTS = [[990, 'Adjoint'], [980, 'Adjoint honoraire'], [880, 'Manager honoraire'], [840, 'Superviseur honoraire'], [680, 'Intendant honoraire']];

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Guild {
  /** api : { state, send, chat, ask(text, onYes) } */
  constructor(api) {
    this.api = api;
    this.names = new Map();     // id de guilde → nom
    this.asked = new Set();
    this.info = null;           // MsgSyndicateAttributeInfo du joueur
    this.bulletin = '';
    this.members = null;
    this.allies = new Map();    // id → { name, leader, level, count }
    this.enemies = new Map();
    this.promo = new Map();     // rang → { count, max, price }
    this.sel = '';              // membre sélectionné dans la liste
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    this.el = Object.assign(document.createElement('div'), { id: 'gw', className: 'soc' });
    this.el.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.append(this.el);
  }

  send(b) { this.api.send(b); }
  get me() { return this.api.state.user; }
  get mine() { return this.info?.id ? this.info : null; }

  /** Nom d'une guilde (demandé au serveur au besoin) ; les acteurs concernés sont mis à jour à la réponse. */
  nameOf(id) {
    if (!id) return '';
    if (this.names.has(id)) return this.names.get(id);
    if (!this.asked.has(id)) { this.asked.add(id); this.send(msgName({ id, action: 3 })); }
    return '';
  }

  /** Appelé à l'apparition (ou mise à jour) d'un joueur : affiche sa guilde. */
  tag(actor, synId) {
    actor.synId = synId;
    actor.setGuild?.(this.nameOf(synId), this.relation(synId));
  }

  /** 'ally' / 'enemy' / 'own' selon la relation avec la guilde du joueur. */
  relation(synId) {
    if (!synId) return '';
    if (synId === this.mine?.id) return 'own';
    return this.allies.has(synId) ? 'ally' : this.enemies.has(synId) ? 'enemy' : '';
  }

  refreshTags() {
    const st = this.api.state;
    for (const a of st.entities.values()) if (a.kind === 'player' && a.synId != null) a.setGuild(this.nameOf(a.synId), this.relation(a.synId));
    st.hero?.setGuild(this.mine ? this.nameOf(this.mine.id) : '', 'own');
  }

  onPacket(p) {
    if (p.type === T.MsgName && p.action === 3) {
      this.names.set(p.id, p.strings[0] ?? '');
      this.refreshTags(); this.render();
    } else if (p.type === T.MsgName && (p.action === 21 || p.action === 22)) {   // allié / ennemi : « nom chef niveau membres »
      const [name, leader, level, count] = (p.strings[0] ?? '').split(' ');
      this.names.set(p.id, name);
      (p.action === 21 ? this.allies : this.enemies).set(p.id, { name, leader, level: +level || 1, count: +count || 0 });
      (p.action === 21 ? this.enemies : this.allies).delete(p.id);
      this.refreshTags(); this.render();
    } else if (p.type === T.MsgSynAttr) {
      const had = this.mine?.id;
      this.info = p.rank ? p : null;
      if (had && !this.mine) { this.api.chat('Tu ne fais plus partie d\'une guilde.', 'sys'); this.allies.clear(); this.enemies.clear(); }
      this.refreshTags(); this.render();
    } else if (p.type === T.MsgSyndicate) {
      const who = this.api.state.entities.get(p.id)?.name ?? `#${p.id}`;
      if (p.mode === Syn.Bulletin) { this.bulletin = p.strings[0] ?? ''; this.render(); }
      else if (p.mode === Syn.Disband && (!p.id || p.id === this.mine?.id)) {   // exclu, parti ou guilde dissoute
        this.info = null; this.members = null; this.allies.clear(); this.enemies.clear(); this.sel = '';
        this.api.chat('Tu ne fais plus partie d\'une guilde.', 'sys');
        this.refreshTags(); this.render();
      }
      else if (p.mode === Syn.Unally || p.mode === Syn.Unenemy) { (p.mode === Syn.Unally ? this.allies : this.enemies).delete(p.id); this.refreshTags(); this.render(); }
      else if (p.mode === Syn.PromoList) {
        this.promo = new Map(p.strings.map((l) => { const [r, c, m, , price] = l.split(' ').map(Number); return [r, { count: c, max: m, price }]; }));
        this.render();
      }
      else if (p.mode === Syn.Join) this.api.ask(`<b>${esc(who)}</b> demande à rejoindre ta guilde.`, () => this.send(msgSyndicate({ mode: Syn.Invite, id: p.id })));
      else if (p.mode === Syn.Invite) {
        const g = this.nameOf(this.api.state.entities.get(p.id)?.synId);
        this.api.ask(`<b>${esc(who)}</b> t'invite dans sa guilde${g ? ` <b>${esc(g)}</b>` : ''}.`, () => {
          this.send(msgSyndicate({ mode: Syn.Join, id: p.id }));
          // Le serveur refuse sans message (niveau 15 minimum, conditions de la guilde, événement en cours).
          setTimeout(() => { if (!this.mine) this.api.chat('Adhésion refusée par le serveur : il faut être niveau 15 au moins et remplir les conditions de la guilde.', 'err'); }, 2500);
        });
      }
    } else if (p.type === T.MsgSynMemberList) {
      if (p.index === 0) this.members = [];
      (this.members ??= []).push(...p.members);
      if (p.members.length >= 12) this.send(msgSynMembers(p.index + 1));   // page suivante
      this.render();
    }
  }

  /** Entrées du menu sur un joueur. */
  menuItems(actor) {
    const out = [];
    const mine = this.mine;
    if (mine && mine.rank >= 990 && !actor.synId) out.push(['ginvite', 'Inviter dans ma guilde']);
    if (!mine && actor.synId && (actor.synRank ?? 0) >= 890) out.push(['gjoin', `Demander à rejoindre ${this.nameOf(actor.synId) || 'sa guilde'}`]);
    return out;
  }

  menuAction(k, actor) {
    if (k === 'ginvite') this.send(msgSyndicate({ mode: Syn.Invite, id: actor.id }));
    if (k === 'gjoin') this.send(msgSyndicate({ mode: Syn.Join, id: actor.id }));
  }

  toggle() {
    const open = this.el.style.display !== 'block';
    this.el.style.display = open ? 'block' : 'none';
    if (open && this.mine) this.reload();
    this.render();
  }

  reload() {
    this.send(msgSyndicate({ mode: Syn.Refresh }));
    this.members = null; this.send(msgSynMembers(0));
    if (this.mine?.rank >= 1000) this.send(msgSyndicate({ mode: Syn.PromoList }));
  }

  /** Actions possibles sur le membre sélectionné (chef : postes, destitution, passation ; adjoint et plus : exclusion). */
  actions(g) {
    const m = (this.members ?? []).find((x) => x.name === this.sel);
    if (!m || m.name === this.me.name || g.rank < 990) return '';
    const leader = g.rank >= 1000, out = [];
    if (leader && m.rank < 1000) {
      for (const [r, label] of POSTS) {
        if (m.rank === r) continue;
        const pr = this.promo.get(r), full = pr && pr.count >= pr.max;
        const cost = pr?.price ? ` · ${pr.price} CPs` : '';
        out.push(`<button data-a="promo" data-r="${r}" ${!m.online || full ? 'disabled' : ''} title="${pr ? `${pr.count}/${pr.max} occupés` : ''}">${label}${cost}</button>`);
      }
      if (m.rank > 200) out.push('<button data-a="demote">Destituer</button>');
      out.push(`<button data-a="lead" ${m.online ? '' : 'disabled'}>Transmettre la direction</button>`);
    }
    if (m.rank < 1000 && (leader || m.rank < g.rank)) out.push('<button data-a="kick">Exclure</button>');
    if (!out.length) return '';
    return `<div class="act"><b>${esc(m.name)} — ${rankName(m.rank)}${m.online ? '' : ' (hors ligne : les nominations demandent qu\'il soit connecté)'}</b>${out.join('')}</div>`;
  }

  relations(g) {
    const leader = g.rank >= 1000;
    const list = (map, cls, mode) => [...map].map(([id, a]) =>
      `<span class="${cls}" title="Chef : ${esc(a.leader)} · niv. ${a.level} · ${a.count} membres">${esc(a.name)}${leader ? `<i data-a="unrel" data-m="${mode}" data-n="${esc(a.name)}">✕</i>` : ''}</span>`).join('') || '<small>aucun</small>';
    return `<div class="row">Alliés</div><div class="rel">${list(this.allies, 'ally', Syn.Unally)}</div>
      <div class="row">Ennemis</div><div class="rel">${list(this.enemies, 'enemy', Syn.Unenemy)}</div>
      ${leader ? `<div class="row"><input id="gw-rel" maxlength="16" placeholder="Nom d'une guilde" style="flex:1"><button data-a="ally">Alliance</button><button data-a="enemy">Ennemi</button></div>
        <small style="display:block;margin:0 12px 8px;opacity:.75">L'alliance doit être acceptée par le chef de l'autre guilde (connecté). Chaque action coûte 50 000 argent à la guilde.</small>` : ''}`;
  }

  render() {
    const el = this.el;
    if (el.style.display !== 'block') return;
    const g = this.mine;
    if (!g) {
      el.innerHTML = `<h4>Guilde <span data-a="close">✕</span></h4><div class="note">Tu n'as pas de guilde.<br>
        • <b>Créer</b> : parle au <b>GuildDirector</b> de Twin City (398, 392) — niveau 90 et 1 000 000 d'argent.<br>
        • <b>Rejoindre</b> : clique sur le chef (ou un manager) d'une guilde, puis « Demander à rejoindre ».<br>
        • <b>Guerre de guilde</b> : dans la GuildArea (GuildController de Twin City). La guilde qui abat le poteau en devient propriétaire.</div>`;
    } else {
      const leader = g.rank >= 1000;
      el.innerHTML = `<h4>Guilde ${esc(this.nameOf(g.id))} <span data-a="close">✕</span></h4>
        <div class="kv"><span>Chef</span><span>${esc(g.leader)}</span><span>Niveau</span><span>${g.level || 1}</span>
          <span>Membres</span><span>${g.members}</span><span>Fonds</span><span>${g.funds.toLocaleString('fr-FR')} argent · ${g.cps} CPs</span>
          <span>Ton rang</span><span>${rankName(g.rank)}</span><span>Ta contribution</span><span>${g.donation.toLocaleString('fr-FR')} argent</span></div>
        <div class="row">Annonce</div><div class="bul">${esc(this.bulletin) || '<small>Aucune annonce.</small>'}</div>
        ${leader ? '<div class="row"><input id="gw-bul" maxlength="120" placeholder="Nouvelle annonce" style="flex:1"><button data-a="bul">Publier</button></div>' : ''}
        <div class="row">Don <input id="gw-don" type="number" min="1" placeholder="argent"><button data-a="don">Donner</button></div>
        <div class="row">Membres ${this.members ? `(${this.members.length})` : ''}</div>
        <table>${(this.members ?? []).sort((a, b) => b.online - a.online || b.rank - a.rank).map((m) =>
          `<tr class="m${m.name === this.sel ? ' sel' : ''}" data-a="sel" data-n="${esc(m.name)}"><td class="${m.online ? 'on' : 'off'}">●</td><td>${esc(m.name)}</td><td>${rankName(m.rank)}</td><td>niv. ${m.level}</td><td style="text-align:right">${m.donation.toLocaleString('fr-FR')}</td></tr>`).join('') || '<tr><td>…</td></tr>'}</table>
        ${g.rank >= 990 ? (this.actions(g) || '<small style="display:block;margin:0 12px 8px;opacity:.75">Touche un membre pour le nommer, le destituer ou l\'exclure.</small>') : ''}
        ${this.relations(g)}
        <div class="note" style="padding-top:0"><b>Guerre de guilde</b> (GuildArea, GuildController de Twin City) : le poteau s'attaque du lundi 12 h au dimanche 15 h (heure du serveur).
          La guilde qui l'abat possède la zone ; ses portes s'enfoncent (10 M de PV) ou s'ouvrent par son chef ou un manager.</div>
        <div class="row" style="justify-content:flex-end;padding-bottom:8px">${leader ? '<small style="flex:1">Dissoudre : GuildDirector de Twin City.</small>' : '<button data-a="quit">Quitter la guilde</button>'}</div>`;
    }
    el.onclick = (e) => {
      const t = e.target.closest('[data-a]'), a = t?.dataset.a;
      const later = () => setTimeout(() => this.reload(), 700);
      if (a === 'sel') { this.sel = this.sel === t.dataset.n ? '' : t.dataset.n; this.render(); }
      if (a === 'promo') { this.send(msgSyndicate({ mode: Syn.Promote, id: +t.dataset.r, strings: [this.sel] })); later(); }
      if (a === 'demote') { this.send(msgSyndicate({ mode: Syn.Discharge, strings: [this.sel] })); later(); }
      if (a === 'lead' && confirm(`Transmettre la direction de la guilde à ${this.sel} ? Tu redeviendras simple membre.`)) { this.send(msgSyndicate({ mode: Syn.Promote, id: 1000, strings: [this.sel] })); later(); }
      if (a === 'kick' && confirm(`Exclure ${this.sel} de la guilde ?`)) { this.send(msgTaskDialog({ task: 31100, interaction: 102, text: this.sel })); this.sel = ''; later(); }
      if (a === 'ally' || a === 'enemy') {
        const n = el.querySelector('#gw-rel').value.trim();
        if (!n) return;
        if (n === this.nameOf(g?.id)) return this.api.chat('C\'est ta propre guilde.', 'err');
        this.send(msgSyndicate({ mode: a === 'ally' ? Syn.Ally : Syn.Enemy, strings: [n] }));
        if (a === 'ally') this.api.chat(`Demande d'alliance envoyée au chef de ${n}.`, 'sys');
      }
      if (a === 'unrel' && confirm(`Retirer ${t.dataset.n} de la liste ?`)) this.send(msgSyndicate({ mode: +t.dataset.m, strings: [t.dataset.n] }));
      if (a === 'close') this.toggle();
      if (a === 'don') {
        const v = Math.floor(Number(el.querySelector('#gw-don').value) || 0);
        if (v <= 0) return;
        if (v > (this.me.silver ?? 0)) return this.api.chat('Tu n\'as pas autant d\'argent.', 'err');
        this.send(msgSyndicate({ mode: Syn.Donate, id: v }));
      }
      if (a === 'bul') { const t = el.querySelector('#gw-bul').value.trim(); if (t) this.send(msgSyndicate({ mode: Syn.Bulletin, strings: [t] })); }
      if (a === 'quit' && confirm('Quitter la guilde ?')) this.send(msgSyndicate({ mode: Syn.Quit }));
    };
  }
}
