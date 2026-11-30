// Fenêtres multijoueur : menu sur un joueur, équipe, échange, amis, demandes à accepter.
// Les règles (distance, places libres, validation de l'échange) restent celles du serveur.
import { T, Team, Trade, Friend, msgTeam, msgTrade, msgFriend } from './packets.js';

const CSS = `
#soc-menu { padding: 4px 0; min-width: 170px; }
#soc-menu div { padding: 5px 12px; cursor: pointer; } #soc-menu div:hover { background: rgba(201,169,74,.2); }
#soc-menu .t { color: var(--gold); cursor: default; } #soc-menu .t:hover { background: none; }
#soc-req { left: 50%; top: 110px; transform: translateX(-50%); display: flex; flex-direction: column; gap: 6px; background: none; border: 0; }
#soc-req .q { background: var(--panel); border: 1px solid var(--gold-dim); border-radius: 6px; padding: 8px 12px; text-align: center; }
#soc-team { left: 10px; top: 90px; width: 190px; display: none; }
#soc-team .m { padding: 4px 10px; } #soc-team .m b { font-weight: normal; }
#soc-team .bar { height: 5px; background: #3a1010; margin-top: 2px; } #soc-team .bar i { display: block; height: 100%; background: #d8282a; }
#soc-trade { left: 50%; top: 80px; transform: translateX(-50%); width: min(460px, 96vw); display: none; }
#soc-trade .cols { display: flex; gap: 8px; padding: 8px 10px; }
#soc-trade .col { flex: 1; border: 1px solid #4a3a22; border-radius: 4px; min-height: 150px; padding: 4px; }
#soc-trade .col h5 { margin: 0 0 4px; color: var(--gold); font-weight: normal; font-size: 12px; }
#soc-trade .it { display: flex; align-items: center; gap: 4px; font-size: 12px; } #soc-trade .it img { width: 28px; height: 28px; }
#soc-trade .ok { color: #7fe07f; }
#soc-trade input { width: 90px; }
#soc-friends { right: 10px; top: 260px; width: 220px; display: none; max-height: 60vh; overflow-y: auto; }
#soc-friends .on { color: #7fe07f; } #soc-friends .off { color: #888; }
`;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Social {
  /** api : { state, send, chat, data, whisper(name) } */
  constructor(api) {
    this.api = api;
    this.team = [];            // membres { id, name, hp, maxHp }
    this.friends = new Map();  // id → { name, online }
    this.trade = null;         // { partner, name, mine: Map(uid → item), theirs: Map, myMoney, theirMoney, theyAccepted }
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const el = (id, html = '') => { const d = document.createElement('div'); d.id = id; d.className = 'soc'; d.innerHTML = html; document.body.append(d); return d; };
    this.menu = el('soc-menu'); this.menu.style.display = 'none';
    this.req = el('soc-req');
    this.teamEl = el('soc-team');
    this.tradeEl = el('soc-trade');
    this.friendsEl = el('soc-friends');
    addEventListener('mousedown', (e) => { if (!this.menu.contains(e.target)) this.menu.style.display = 'none'; }, true);
    for (const w of [this.menu, this.req, this.teamEl, this.tradeEl, this.friendsEl]) w.addEventListener('keydown', (e) => e.stopPropagation());
  }

  get me() { return this.api.state.user; }
  send(buf) { this.api.send(buf); }

  /* ------------------------------------------------------------ menu sur un joueur */
  playerMenu(actor, x, y) {
    const inTeam = this.team.some((m) => m.id === actor.id);
    const isFriend = this.friends.has(actor.id);
    const items = [
      ['t', esc(actor.name)],
      !inTeam && ['invite', 'Inviter dans mon équipe'],
      !inTeam && ['join', 'Demander à rejoindre son équipe'],
      ['trade', 'Proposer un échange'],
      !isFriend && ['friend', 'Ajouter en ami'],
      ...(this.api.extraMenu?.(actor) ?? []),
      ['whisper', 'Chuchoter'],
    ].filter(Boolean);
    this.menu.innerHTML = items.map(([k, t]) => `<div class="${k === 't' ? 't' : ''}" data-k="${k}">${t}</div>`).join('');
    this.menu.style.left = `${x}px`; this.menu.style.top = `${y}px`;
    this.menu.style.display = 'block';
    const r = this.menu.getBoundingClientRect();     // recale dans l'écran (zoom tactile compris)
    if (r.right > innerWidth - 6) this.menu.style.left = `${Math.max(6, x - (r.right - innerWidth) - 6)}px`;
    if (r.bottom > innerHeight - 6) this.menu.style.top = `${Math.max(6, y - (r.bottom - innerHeight) - 6)}px`;
    this.menu.onclick = (e) => {
      const k = e.target.closest('[data-k]')?.dataset.k; if (!k || k === 't') return;
      this.menu.style.display = 'none';
      if (k === 'invite') {
        if (!this.team.length) this.send(msgTeam({ action: Team.Create, id: this.me.id }));
        setTimeout(() => this.send(msgTeam({ action: Team.RequestInvite, id: actor.id })), this.team.length ? 0 : 400);
      }
      if (k === 'join') this.send(msgTeam({ action: Team.RequestJoin, id: actor.id }));
      if (k === 'trade') this.send(msgTrade({ action: Trade.Apply, data: actor.id }));
      if (k === 'friend') this.send(msgFriend({ action: Friend.Request, id: actor.id, name: actor.name }));
      if (k === 'whisper') this.api.whisper(actor.name);
      if (k[0] === 'g' || k[0] === 'r') this.api.extraAction?.(k, actor);
    };
  }

  /* ------------------------------------------------------------ demandes reçues */
  ask(text, onYes, onNo) {
    const q = document.createElement('div');
    q.className = 'q';
    q.innerHTML = `<div>${text}</div><button data-a="y">Accepter</button><button data-a="n">Refuser</button>`;
    const done = () => { clearTimeout(timer); q.remove(); };
    const timer = setTimeout(() => { done(); onNo?.(); }, 30000);
    q.onclick = (e) => { const a = e.target.closest('button')?.dataset.a; if (!a) return; done(); if (a === 'y') onYes(); else onNo?.(); };
    this.req.append(q);
  }

  /* ------------------------------------------------------------ paquets */
  onPacket(p) {
    if (p.type === T.MsgTeam) return this.onTeam(p);
    if (p.type === T.MsgTeamMember) return this.onTeamMember(p);
    if (p.type === T.MsgTrade) return this.onTrade(p);
    if (p.type === T.MsgFriend) return this.onFriend(p);
  }

  nameOf(id) { return this.api.state.entities.get(id)?.name ?? `#${id}`; }

  onTeam(p) {
    if (p.action === Team.Create) { this.team = [{ id: this.me.id, name: this.me.name, hp: this.me.hp, maxHp: this.me.maxHp, leader: true }]; this.renderTeam(); this.api.chat('Équipe créée.', 'sys'); }
    else if (p.action === Team.RequestInvite) this.ask(`<b>${esc(this.nameOf(p.id))}</b> t'invite dans son équipe.`, () => this.send(msgTeam({ action: Team.AcceptInvite, id: p.id })));
    else if (p.action === Team.RequestJoin) this.ask(`<b>${esc(this.nameOf(p.id))}</b> demande à rejoindre ton équipe.`, () => this.send(msgTeam({ action: Team.AcceptJoin, id: p.id })));
    else if (p.action === Team.Dismiss || (p.action === Team.Leave && p.id === this.me.id) || (p.action === Team.Kick && p.id === this.me.id)) {
      this.team = []; this.renderTeam(); this.api.chat(p.action === Team.Dismiss ? 'Équipe dissoute.' : 'Tu as quitté l\'équipe.', 'sys');
    } else if (p.action === Team.Leave || p.action === Team.Kick) {
      this.team = this.team.filter((m) => m.id !== p.id); this.renderTeam();
    }
  }

  onTeamMember(p) {
    for (const m of p.members) {
      if (p.action === 1) { this.team = this.team.filter((x) => x.id !== m.id); continue; }
      const cur = this.team.find((x) => x.id === m.id);
      if (cur) Object.assign(cur, m); else this.team.push({ ...m, leader: !this.team.length });
    }
    this.renderTeam();
  }

  renderTeam() {
    const t = this.teamEl;
    if (!this.team.length) { t.style.display = 'none'; return; }
    t.style.display = 'block';
    const leader = this.team[0]?.id === this.me.id;
    t.innerHTML = `<h4>Équipe (${this.team.length}/5)</h4>` + this.team.map((m) => {
      const hp = m.id === this.me.id ? this.me.hp : this.api.state.entities.get(m.id)?.hp ?? m.hp;
      const max = m.id === this.me.id ? this.me.maxHp : m.maxHp;
      return `<div class="m"><b>${m === this.team[0] ? '★ ' : ''}${esc(m.name)}</b>${leader && m.id !== this.me.id ? ` <a data-kick="${m.id}" style="cursor:pointer;color:#c88">✕</a>` : ''}
        <div class="bar"><i style="width:${max ? Math.round(100 * Math.min(1, hp / max)) : 100}%"></i></div></div>`;
    }).join('') + `<div class="row"><button data-a="${leader ? 'dismiss' : 'leave'}">${leader ? 'Dissoudre' : 'Quitter'}</button></div>`;
    t.onclick = (e) => {
      const kick = e.target.closest('[data-kick]')?.dataset.kick;
      if (kick) this.send(msgTeam({ action: Team.Kick, id: Number(kick) }));
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'dismiss') this.send(msgTeam({ action: Team.Dismiss, id: this.me.id }));
      if (a === 'leave') this.send(msgTeam({ action: Team.Leave, id: this.me.id }));
    };
  }

  toggleTeam() {
    if (this.team.length) { this.teamEl.style.display = this.teamEl.style.display === 'none' ? 'block' : 'none'; return; }
    this.send(msgTeam({ action: Team.Create, id: this.me.id }));
    this.api.chat('Équipe créée : clique sur un joueur pour l\'inviter.', 'sys');
  }

  /* ------------------------------------------------------------ échange */
  onTrade(p) {
    const tr = this.trade;
    switch (p.action) {
      case Trade.Apply:
        this.ask(`<b>${esc(this.nameOf(p.data))}</b> te propose un échange.`, () => this.send(msgTrade({ action: Trade.Apply, data: p.data })));
        break;
      case Trade.Open:
        this.trade = { partner: p.data, name: this.nameOf(p.data), mine: new Map(), theirs: new Map(), myMoney: 0, theirMoney: 0, theyAccepted: false, iAccepted: false };
        this.api.ui?.toggleInventory(true);
        this.renderTrade();
        break;
      case Trade.ShowMoney: if (tr) { tr.theirMoney = p.data; tr.theyAccepted = false; tr.confirm = false; this.renderTrade(); } break;
      case Trade.ShowCps: if (tr) { tr.theirCps = p.data; tr.confirm = false; this.renderTrade(); } break;
      case Trade.AddItemFail: if (tr) { tr.mine.delete(p.data); this.renderTrade(); this.api.chat('Cet objet ne peut pas être échangé.', 'err'); } break;
      case Trade.Accept: if (tr) { tr.theyAccepted = true; this.renderTrade(); } break;
      // Le serveur ferme toujours l'échange par « Fail » (réussi ou non) puis annonce le résultat dans le chat.
      case Trade.Success: case Trade.Fail: case Trade.Quit: this.closeTrade(null); break;
      case Trade.Timeout: this.closeTrade('Échange expiré.'); break;
    }
  }

  /** Objet du partenaire (MsgItemInfo, mode 2). */
  theirItem(it) { if (this.trade) { this.trade.theirs.set(it.uid, it); this.trade.theyAccepted = false; this.trade.confirm = false; this.renderTrade(); } }

  /** Clic sur un objet de l'inventaire pendant un échange : on le propose. */
  offer(it) {
    const tr = this.trade; if (!tr || tr.mine.has(it.uid)) return;
    tr.mine.set(it.uid, it);
    this.send(msgTrade({ action: Trade.AddItem, data: it.uid }));
    this.renderTrade();
  }

  itemLine(it) {
    const d = this.api.data.items[it.itemtype];
    return `<div class="it"><img src="/icon/${it.itemtype}.webp" alt="">${esc(d?.n ?? it.itemtype)}${it.plus ? ` +${it.plus}` : ''}${it.amount > 1 ? ` ×${it.amount}` : ''}</div>`;
  }

  renderTrade() {
    const tr = this.trade, el = this.tradeEl;
    if (!tr) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.innerHTML = `<h4>Échange avec ${esc(tr.name)} <span data-a="quit">✕</span></h4>
      <div class="cols">
        <div class="col"><h5>Ton offre</h5>${[...tr.mine.values()].map((i) => this.itemLine(i)).join('') || '<small>Clique sur un objet de ton inventaire pour l\'ajouter.</small>'}
          <div class="row" style="padding:6px 0 0">Argent <input id="soc-money" type="number" min="0" value="${tr.myMoney || ''}"><button data-a="money">OK</button></div>
          <div class="row" style="padding:4px 0 0">CPs <input id="soc-cps" type="number" min="0" value="${tr.myCps || ''}"><button data-a="cps">OK</button></div></div>
        <div class="col"><h5>Son offre ${tr.theyAccepted ? '<span class="ok">· a accepté</span>' : ''}</h5>${[...tr.theirs.values()].map((i) => this.itemLine(i)).join('') || '<small>Rien pour l\'instant.</small>'}
          ${tr.theirMoney ? `<div>Argent : ${tr.theirMoney.toLocaleString('fr-FR')}</div>` : ''}${tr.theirCps ? `<div>CPs : ${tr.theirCps}</div>` : ''}</div>
      </div>
      ${tr.confirm && !tr.iAccepted ? `<div class="row" style="padding:0 10px 6px;color:#ffd27a;flex-direction:column;align-items:flex-start">
        <b>Vérifie avant de valider :</b>
        <span>Tu donnes : ${[...tr.mine.values()].length} objet(s), ${(tr.myMoney || 0).toLocaleString('fr-FR')} argent, ${(tr.myCps || 0).toLocaleString('fr-FR')} CPs</span>
        <span>Tu reçois : ${[...tr.theirs.values()].length} objet(s), ${(tr.theirMoney || 0).toLocaleString('fr-FR')} argent, ${(tr.theirCps || 0).toLocaleString('fr-FR')} CPs</span></div>` : ''}
      <div class="row" style="justify-content:flex-end;padding-bottom:8px">
        ${tr.iAccepted ? '<button disabled>Validé, en attente…</button>'
          : tr.confirm ? '<button data-a="validate" style="background:#2f6b2a">Valider l\'échange</button><button data-a="back">Modifier</button>'
          : '<button data-a="accept">Confirmer</button>'}<button data-a="quit">Annuler</button></div>`;
    el.onclick = (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'quit') this.send(msgTrade({ action: Trade.Quit, data: tr.partner }));
      if (a === 'money') {
        const v = Math.max(0, Math.floor(Number(el.querySelector('#soc-money').value) || 0));
        if (v > (this.me.silver ?? 0)) return this.api.chat('Tu n\'as pas autant d\'argent.', 'err');
        tr.myMoney = v; tr.confirm = false; this.send(msgTrade({ action: Trade.AddMoney, data: v })); this.api.chat(`Argent proposé : ${v.toLocaleString('fr-FR')}.`, 'sys');
      }
      if (a === 'cps') {
        const v = Math.max(0, Math.floor(Number(el.querySelector('#soc-cps').value) || 0));
        if (v > (this.me.cps ?? 0)) return this.api.chat('Tu n\'as pas autant de CPs.', 'err');
        tr.myCps = v; tr.confirm = false; this.send(msgTrade({ action: Trade.AddCps, data: v })); this.api.chat(`CPs proposés : ${v.toLocaleString('fr-FR')}.`, 'sys');
        this.renderTrade();
      }
      // Deux étapes pour éviter les fausses manipulations : « Confirmer » affiche le récapitulatif, « Valider » accepte.
      if (a === 'accept') { tr.confirm = true; this.renderTrade(); }
      if (a === 'back') { tr.confirm = false; this.renderTrade(); }
      if (a === 'validate') { tr.iAccepted = true; this.send(msgTrade({ action: Trade.Accept, data: tr.partner })); this.renderTrade(); }
    };
  }

  closeTrade(msg) {
    if (!this.trade) return;
    this.trade = null; this.renderTrade();
    if (msg) this.api.chat(msg, 'sys');
  }

  /* ------------------------------------------------------------ amis */
  onFriend(p) {
    switch (p.action) {
      case Friend.Request:
        this.ask(`<b>${esc(p.name)}</b> veut devenir ton ami.`, () => this.send(msgFriend({ action: Friend.Request, id: p.id, name: p.name })));
        break;
      case Friend.Add: case Friend.New: case Friend.Online: case Friend.Offline: {
        const was = this.friends.get(p.id);
        this.friends.set(p.id, { name: p.name || was?.name || `#${p.id}`, online: p.action === Friend.Offline ? false : p.action === Friend.Online ? true : p.online });
        if (p.action === Friend.New) this.api.chat(`${p.name} est maintenant ton ami.`, 'sys');
        if (was && p.action === Friend.Online && !was.online) this.api.chat(`${was.name} vient de se connecter.`, 'sys');
        this.renderFriends();
        break;
      }
      case Friend.Remove: this.friends.delete(p.id); this.renderFriends(); break;
    }
  }

  renderFriends() {
    const el = this.friendsEl;
    if (el.style.display === 'none' || !el.style.display) return;
    const list = [...this.friends.entries()].sort((a, b) => b[1].online - a[1].online || a[1].name.localeCompare(b[1].name));
    el.innerHTML = `<h4>Amis (${list.length}) <span data-a="close">✕</span></h4>` + (list.map(([id, f]) =>
      `<div class="row"><span class="${f.online ? 'on' : 'off'}">●</span><span style="flex:1">${esc(f.name)}</span>
        ${f.online ? `<a data-w="${esc(f.name)}" title="Chuchoter" style="cursor:pointer">✉</a>` : ''}<a data-r="${id}" title="Retirer" style="cursor:pointer;color:#c88">✕</a></div>`).join('')
      || '<div class="row"><small>Aucun ami. Clique sur un joueur pour l\'ajouter.</small></div>');
    el.onclick = (e) => {
      if (e.target.closest('[data-a=close]')) el.style.display = 'none';
      const w = e.target.closest('[data-w]')?.dataset.w; if (w) this.api.whisper(w);
      const r = e.target.closest('[data-r]')?.dataset.r;
      if (r && confirm(`Retirer ${this.friends.get(Number(r))?.name} de tes amis ?`)) this.send(msgFriend({ action: Friend.Remove, id: Number(r) }));
    };
  }

  toggleFriends() {
    const el = this.friendsEl;
    el.style.display = el.style.display === 'block' ? 'none' : 'block';
    this.renderFriends();
  }
}
