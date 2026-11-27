// Fenêtres classiques avec les images d'origine du client 5187 :
// fiche du personnage (DialogQuery), entrepôt (DialogMpcGoods), forge (DialogFuse), amélioration (DialogImprove),
// plus VIP et boutique en CPs (Shopping Mall = PNJ virtuel 2888).
import { slotFor } from './ui.js';

const MALL_NPC = 2888;
const STONES = [730001, 730002, 730003, 730004, 730005, 730006, 730007, 730008];
const DRAGONBALL = 1088000, METEOR = 1088001;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `
#cw-char { left: 20px; top: 60px; width: 264px; height: 435px; background-image: url(/ui/DialogQuery.webp); }
#cw-char .tab { position: absolute; left: 2px; width: 36px; height: 36px; border-radius: 50%; cursor: pointer; }
#cw-char .tab.on { box-shadow: 0 0 0 2px #ffe27a, 0 0 10px #ffe27a; }
#cw-char .tab span { position: absolute; left: 6px; top: 9px; width: 24px; text-align: center; color: #fff; font: bold 13px Verdana; text-shadow: 1px 1px 0 #000; pointer-events: none; }
#cw-char .body { position: absolute; left: 50px; top: 58px; width: 190px; height: 308px; overflow-y: auto; }
#cw-char .name { position: absolute; left: 120px; top: 18px; width: 100px; text-align: center; color: #f3e2a8; font: bold 11px Verdana; text-shadow: 1px 1px 0 #000;
  background: #1b3644; border: 1px solid #a88a3a; border-radius: 3px; padding: 1px 0; }
.crow { display: flex; justify-content: space-between; align-items: center; padding: 3px 2px; border-bottom: 1px solid rgba(120,170,200,.18); }
.crow b { color: #ffe9a8; font-weight: normal; } .crow .plus { width: 18px; height: 18px; margin: 0 0 0 6px; padding: 0; font: bold 12px Verdana; line-height: 16px;
  background: linear-gradient(#3f8a3a, #1f4f1c); border: 1px solid #c9a94a; color: #fff; border-radius: 3px; cursor: pointer; }
.csec { color: #9fd8f5; margin: 8px 0 3px; font-weight: bold; }
#inv-equip { display: grid; grid-template-columns: repeat(3, 56px); gap: 8px 9px; justify-content: center; margin-top: 6px; }
#inv-equip .slot { width: 56px; height: 56px; background: rgba(8,24,34,.75); border: 1px solid #5e8aa0; box-shadow: inset 0 0 0 1px #1a3140; }
#inv-equip .slot img { width: 40px; height: 40px; max-width: none; max-height: none; }
#inv-equip .slot span { font-size: 9px; color: #8fb3c6; }
.cskill2 { display: flex; gap: 6px; align-items: center; padding: 3px; cursor: pointer; border: 1px solid transparent; }
.cskill2 img { width: 32px; height: 32px; } .cskill2.on { border-color: #ffe27a; } .cskill2 small { display: block; color: #9fc0d3; }
#cw-wh { left: 300px; top: 60px; width: 268px; height: 492px; background-image: url(/ui/DialogMpcGoods.webp); }
#cw-craft { left: 300px; top: 80px; width: 256px; height: 340px; background-image: url(/ui/DialogFuse.webp); }
#cw-craft .bar { position: absolute; left: 18px; top: 46px; width: 220px; height: 20px; line-height: 20px; text-align: center; color: #ffe9a8; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
#cw-imp { left: 580px; top: 80px; width: 184px; height: 240px; background-image: url(/ui/DialogImprove.webp); }
#cw-imp .big { position: absolute; left: 32px; top: 55px; width: 64px; height: 60px; display: flex; align-items: center; justify-content: center; }
#cw-imp .big img { width: 48px; height: 48px; }
#cw-imp .small { position: absolute; left: 113px; top: 64px; width: 40px; height: 41px; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 10px; color: #ffe9a8; text-shadow: 1px 1px 0 #000; }
#cw-imp .small img { width: 22px; height: 22px; }
#cw-vip, #cw-mallinfo { left: 50%; top: 120px; transform: translateX(-50%); width: 300px; padding: 30px 20px 18px; background: #173544 url(/ui/DialogQuery.webp) -44px -60px;
  border: 2px solid #b8923a; border-radius: 6px; box-shadow: 0 10px 40px rgba(0,0,0,.6); }
#cw-vip .lv { text-align: center; font: bold 22px Georgia, serif; color: #ffe27a; text-shadow: 1px 1px 0 #000; margin-bottom: 8px; }
#cw-vip p { margin: 6px 0; color: #cfe6f5; line-height: 1.4; }
#cside { position: fixed; right: 10px; display: none; flex-direction: column; gap: 4px; z-index: 30; }
#cside button { width: 120px; margin: 0; padding: 5px 8px; font: 12px Verdana, sans-serif; letter-spacing: 0; text-align: left;
  background: linear-gradient(#2f5a70, #183444); border: 1px solid #c9a94a; color: #f3e2a8; border-radius: 3px; }
`;

export class Windows {
  constructor({ ui, data, send, P, chat, gm, isAdmin }) {
    Object.assign(this, { ui, data, send, P, chat, gm, isAdmin });
    this.tab = 0;
    this.wh = { npc: 0, items: [], money: 0 };
    this.craft = { target: null, mats: [] };
    this.imp = { target: null };
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
    this.build();
    // Les clics dans l'inventaire sont redirigés vers la fenêtre ouverte qui en a besoin.
    ui.itemHook = (it, peek) => this.itemHook(it, peek);
  }

  $(id) { return document.getElementById(id); }
  isOpen(id) { return this.$(id).style.display === 'block'; }

  frame(id, html, title) {
    const w = document.createElement('div');
    w.className = 'cw'; w.id = id;
    w.innerHTML = `<div class="cw-drag"></div><div class="cw-x">✕</div>${title ? `<div class="cw-title" style="top:16px">${title}</div>` : ''}${html}`;
    w.querySelector('.cw-x').onclick = () => this.close(id);
    // Déplacement à la souris par le haut de la fenêtre.
    w.querySelector('.cw-drag').onmousedown = (e) => {
      const r = w.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      w.style.transform = 'none';
      const move = (ev) => { w.style.left = `${ev.clientX - dx}px`; w.style.top = `${ev.clientY - dy}px`; };
      const up = () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); };
      addEventListener('mousemove', move); addEventListener('mouseup', up);
    };
    document.body.append(w);
    return w;
  }

  open(id) { this.$(id).style.display = 'block'; }
  close(id) {
    this.$(id).style.display = 'none';
    if (id === 'cw-wh') this.wh.npc = 0;
    if (id === 'cw-craft') this.craft = { target: null, mats: [] };
    if (id === 'cw-imp') this.imp.target = null;
    this.ui.renderInventory();
  }

  build() {
    // ---- fiche du personnage : 3 onglets sur les orbes de gauche
    const tabs = [['Statut (S)', 129], ['Équipement', 187], ['Compétences (K)', 245]];
    const c = this.frame('cw-char', `<div class="name" id="cw-name"></div>
      ${tabs.map(([t, y], i) => `<div class="tab" data-i="${i}" data-tip="${t}" style="top:${y - 18}px"><span>${'SEK'[i]}</span></div>`).join('')}
      <div class="body" id="cw-body"></div>`);
    c.addEventListener('click', (e) => {
      const tb = e.target.closest('.tab'); if (tb) return this.showChar(Number(tb.dataset.i));
      const plus = e.target.closest('.plus');
      if (plus) this.send(this.P.msgAllot({ [plus.dataset.k]: 1 }));
      const sk = e.target.closest('.cskill2');
      if (sk) { this.ui.selectSkill(Number(sk.dataset.t)); this.renderChar(); }
    });

    // ---- entrepôt
    const wh = this.frame('cw-wh', `<div class="cw-title" style="top:-2px">Entrepôt</div>
      <div id="wh-grid" class="cgrid" style="left:28px;top:28px"></div>
      <div class="cw-lab" style="left:40px;top:387px">Coffre</div><div class="cw-val" id="wh-money" style="left:115px;top:387px;width:78px"></div>
      <div class="cw-lab" style="left:40px;top:418px">Montant</div><input id="wh-amount" type="number" min="1" style="position:absolute;left:115px;top:413px;width:80px;height:22px">
      <div class="cw-btns" style="top:446px"><button data-a="dep" data-tip="Clic sur un objet de ton inventaire : le déposer">Déposer</button><button data-a="wd" data-tip="Clic sur un objet de l'entrepôt : le reprendre">Retirer</button></div>`);
    wh.querySelector('.cw-btns').onclick = (e) => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      const amount = Math.floor(Number(this.$('wh-amount').value) || 0);
      if (amount <= 0) return this.chat('Indique un montant.', 'err');
      this.send(this.P.msgItem({ id: this.wh.npc, command: amount, action: a === 'dep' ? this.P.ItemAction.BankDeposit : this.P.ItemAction.BankWithdraw }));
    };
    this.$('wh-grid').onclick = (e) => {
      const s = e.target.closest('.slot[data-uid]'); if (!s) return;
      this.send(this.P.msgPackage({ id: this.wh.npc, action: 2, param: Number(s.dataset.uid) }));
      setTimeout(() => this.queryWarehouse(), 400);
    };

    // ---- forge (composition)
    const cr = this.frame('cw-craft', `<div class="bar" id="craft-bar"></div>
      <div id="craft-grid" class="cgrid" style="left:21px;top:84px"></div>
      <div class="cw-btns" style="top:262px"><button data-a="go">Composer</button><button data-a="clear">Vider</button></div>
      <div class="cw-hint" style="top:292px">1) Clic sur l'équipement à renforcer. 2) Ajoute des pierres +1… +8 ou des objets « + » du même type.</div>`);
    cr.querySelector('.cw-btns').onclick = (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'clear') { this.craft = { target: null, mats: [] }; this.renderCraft(); }
      if (a === 'go') {
        if (!this.craft.target || !this.craft.mats.length) return this.chat('Choisis un équipement puis au moins un matériau.', 'err');
        const before = this.craft.target.plus ?? 0;
        this.send(this.P.msgDataArray({ mode: 0, items: [this.craft.target.uid, ...this.craft.mats.map((m) => m.uid)] }));
        this.chat(`Composition envoyée (${this.ui.itemName(this.craft.target.itemtype)} +${before}).`, 'sys');
        this.craft.mats = []; this.renderCraft();
      }
    };
    this.$('craft-grid').onclick = (e) => {
      const s = e.target.closest('.slot[data-i]'); if (!s) return;
      this.craft.mats.splice(Number(s.dataset.i), 1); this.renderCraft();
    };

    // ---- amélioration (qualité / niveau / réparation)
    const im = this.frame('cw-imp', `<div class="big" id="imp-big" data-tip="Clic sur un équipement de ton inventaire"></div>
      <div class="small" id="imp-small"></div>
      <div class="cw-btns" style="top:128px;padding:0 10px"><button data-a="q" data-tip="Consomme des DragonBalls">Qualité</button><button data-a="l" data-tip="Consomme des Météores">Niveau</button><button data-a="r">Réparer</button></div>
      <div class="cw-hint" style="top:186px;left:14px;right:14px">Qualité : DragonBall · Niveau : Météore</div>`);
    im.querySelector('.cw-btns').onclick = (e) => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      const t = this.imp.target; if (!t) return this.chat('Clique d\'abord sur un équipement de ton inventaire.', 'err');
      const A = this.P.ItemAction;
      this.send(this.P.msgItem({ id: t.uid, action: a === 'q' ? A.Improve : a === 'l' ? A.LevelUp : A.Repair }));
    };

    // ---- VIP
    const vip = document.createElement('div');
    vip.className = 'cw'; vip.id = 'cw-vip';
    vip.innerHTML = `<div class="cw-x" style="top:8px;right:10px">✕</div><div class="lv" id="vip-lv"></div><div id="vip-body"></div>`;
    vip.querySelector('.cw-x').onclick = () => this.close('cw-vip');
    vip.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tp]'); if (b) this.gm(`/tp ${b.dataset.tp}`);
      if (e.target.closest('button[data-a=repair]')) this.send(this.P.msgItem({ id: 0, action: this.P.ItemAction.RepairAll }));
      const v = e.target.closest('button[data-vip]'); if (v) { this.gm(`/vip ${v.dataset.vip}`); setTimeout(() => this.renderVip(), 600); }
    });
    document.body.append(vip);

    // ---- boutons latéraux (sous la minimap)
    const side = document.createElement('div');
    side.id = 'cside';
    side.innerHTML = `<button data-w="mall">🛒 Boutique CPs</button><button data-w="vip">★ VIP</button>
      <button data-w="craft">⚒ Forge</button><button data-w="imp">✦ Amélioration</button>`;
    side.onclick = (e) => {
      const w = e.target.closest('button')?.dataset.w;
      if (w === 'mall') this.openMall();
      if (w === 'vip') { this.renderVip(); this.open('cw-vip'); }
      if (w === 'craft') { this.open('cw-craft'); this.renderCraft(); this.ui.toggleInventory(true); }
      if (w === 'imp') { this.open('cw-imp'); this.renderImp(); this.ui.toggleInventory(true); }
    };
    document.body.append(side);
  }

  show() {
    const side = this.$('cside');
    side.style.display = 'flex';
    const mm = document.getElementById('minimap');
    const place = () => { side.style.top = `${mm.getBoundingClientRect().bottom + 8}px`; };
    place(); new ResizeObserver(place).observe(mm);
  }

  /* ---------------- fiche du personnage */
  toggleChar(tab) {
    if (this.isOpen('cw-char') && (tab === undefined || tab === this.tab)) return this.close('cw-char');
    this.open('cw-char'); this.showChar(tab ?? this.tab);
  }

  showChar(i) {
    this.tab = i;
    for (const t of this.$('cw-char').querySelectorAll('.tab')) t.classList.toggle('on', Number(t.dataset.i) === i);
    this.renderChar();
  }

  renderChar() {
    if (!this.isOpen('cw-char')) return;
    const u = this.ui.u ?? {}, body = this.$('cw-body');
    this.$('cw-name').textContent = u.name ?? '';
    if (this.tab === 0) {
      const need = this.data.levexp[u.level] ?? 0, pts = u.points ?? 0;
      const row = (k, v, plus) => `<div class="crow"><span>${k}</span><span><b>${v ?? '—'}</b>${plus && pts ? `<button class="plus" data-k="${plus}" data-tip="+1 (${pts} point${pts > 1 ? 's' : ''} restant${pts > 1 ? 's' : ''})">+</button>` : ''}</span></div>`;
      body.innerHTML = [
        row('Classe', u.className), row('Niveau', u.level),
        row('Expérience', need ? `${((u.exp / need) * 100).toFixed(2)} %` : '—'),
        row('PV', `${u.hp} / ${u.maxHp}`), row('PM', `${u.mp} / ${u.maxMp}`), row('Endurance', u.stamina ?? 100),
        `<div class="csec">Caractéristiques${pts ? ` · ${pts} à répartir` : ''}</div>`,
        row('Force', u.str, 'str'), row('Agilité', u.agi, 'agi'), row('Vitalité', u.vit, 'vit'), row('Esprit', u.spi, 'spi'),
        `<div class="csec">Divers</div>`,
        row('Points PK', u.pk ?? 0), row('VIP', u.vip ?? 0),
        row('Argent', (u.silver ?? 0).toLocaleString('fr-FR')), row('CPs', (u.cps ?? 0).toLocaleString('fr-FR')),
      ].join('');
    } else if (this.tab === 1) {
      body.innerHTML = '<div id="inv-equip"></div><div class="cw-hint" style="position:static;margin-top:10px">Clic gauche ou droit sur une pièce : la retirer.</div>';
      this.ui.renderEquip();
    } else {
      const list = [...this.ui.skills.entries()];
      body.innerHTML = list.length ? list.map(([type, sk], i) => {
        const name = this.data.magic[type]?.n ?? `Compétence ${type}`;
        return `<div class="cskill2${this.ui.activeSkill === type ? ' on' : ''}" data-t="${type}"><img src="/ui/skill/${type}.webp" alt="" onerror="this.style.visibility='hidden'"><div>${esc(name)}<small>niv. ${sk.level}${i < 10 ? ` · F${i + 1}` : ''}</small></div></div>`;
      }).join('') : '<div class="cw-hint" style="position:static">Aucune compétence pour l\'instant.</div>';
    }
  }

  /* ---------------- entrepôt */
  openWarehouse(npc) {
    this.wh = { npc: npc.id, items: [], money: this.wh.money };
    this.open('cw-wh');
    this.ui.toggleInventory(true);
    this.queryWarehouse();
    this.send(this.P.msgItem({ id: npc.id, action: this.P.ItemAction.BankQuery }));
  }

  queryWarehouse() {
    if (!this.wh.npc) return;
    this.wh.items = [];
    this.renderWarehouse();
    this.send(this.P.msgPackage({ id: this.wh.npc, action: 0 }));
  }

  onPackage(p) {
    if (!this.wh.npc || p.id !== this.wh.npc) return;
    if (p.action === 0) { for (const it of p.items) if (!this.wh.items.some((x) => x.uid === it.uid)) this.wh.items.push(it); }
    else if (p.action === 1 || p.action === 2) { setTimeout(() => this.queryWarehouse(), 200); return; }
    this.renderWarehouse();
  }

  onBank(money) { this.wh.money = money; this.renderWarehouse(); }

  renderWarehouse() {
    if (!this.isOpen('cw-wh')) return;
    this.$('wh-money').textContent = (this.wh.money ?? 0).toLocaleString('fr-FR');
    this.$('wh-grid').innerHTML = Array.from({ length: 40 }, (_, i) => {
      const it = this.wh.items[i];
      return it ? `<div class="slot" data-uid="${it.uid}" data-tip="${esc(this.ui.itemName(it.itemtype))}${it.plus ? ` (+${it.plus})` : ''}\n\nClic : reprendre"><img src="/icon/${it.itemtype}.webp" alt=""></div>` : '<div class="slot"></div>';
    }).join('');
  }

  /* ---------------- forge / amélioration */
  renderCraft() {
    const t = this.craft.target;
    this.$('craft-bar').textContent = t ? `${this.ui.itemName(t.itemtype)}${t.plus ? ` (+${t.plus})` : ''}` : 'Choisis l\'équipement à renforcer';
    this.$('craft-grid').innerHTML = Array.from({ length: 20 }, (_, i) => {
      const it = this.craft.mats[i];
      return it ? `<div class="slot" data-i="${i}" data-tip="${esc(this.ui.itemName(it.itemtype))}\n\nClic : retirer"><img src="/icon/${it.itemtype}.webp" alt=""></div>` : '<div class="slot"></div>';
    }).join('');
    this.ui.renderInventory();
  }

  renderImp() {
    const t = this.imp.target;
    this.$('imp-big').innerHTML = t ? `<img src="/icon/${t.itemtype}.webp" alt="" data-tip="${esc(this.ui.itemName(t.itemtype))}">` : '';
    const count = (type) => [...this.ui.items.values()].filter((i) => i.position === 0 && i.itemtype === type).length;
    this.$('imp-small').innerHTML = `<img src="/icon/${DRAGONBALL}.webp" alt=""><span>${count(DRAGONBALL)} DB · ${count(METEOR)} Mét.</span>`;
    this.ui.renderInventory();
  }

  itemHook(it, peek) {
    const equipable = (t) => slotFor(t) > 0 && Math.floor(t / 1000) !== 1050;
    if (this.isOpen('cw-wh') && this.wh.npc) {
      if (peek) return 'déposer dans l\'entrepôt';
      this.send(this.P.msgPackage({ id: this.wh.npc, action: 1, param: it.uid }));
      setTimeout(() => this.queryWarehouse(), 400);
      return true;
    }
    if (this.isOpen('cw-imp')) {
      if (!equipable(it.itemtype)) return null;
      if (peek) return 'choisir pour l\'amélioration';
      this.imp.target = it; this.renderImp(); return true;
    }
    if (this.isOpen('cw-craft')) {
      const isStone = STONES.includes(it.itemtype);
      if (!this.craft.target) {
        if (!equipable(it.itemtype)) return null;
        if (peek) return 'choisir comme équipement à renforcer';
        this.craft.target = it; this.renderCraft(); return true;
      }
      if (it.uid === this.craft.target.uid || this.craft.mats.some((m) => m.uid === it.uid)) return null;
      if (!isStone && !(it.plus > 0)) return null;
      if (peek) return 'ajouter comme matériau';
      if (this.craft.mats.length < 20) this.craft.mats.push(it);
      this.renderCraft(); return true;
    }
    return null;
  }

  /* ---------------- VIP / boutique */
  renderVip() {
    const lv = this.ui.u?.vip ?? 0;
    this.$('vip-lv').textContent = lv ? `VIP ${lv}` : 'Pas de VIP';
    this.$('vip-body').innerHTML = `
      <p>Avantages : téléportation entre les villes et réparation de tout l'équipement (VIP 2 et plus).</p>
      <div class="cw-btns" style="position:static;margin:8px 0">${[['tc', 'Twin City'], ['pc', 'Phoenix'], ['ac', 'Ape Mountain'], ['dc', 'Desert'], ['bi', 'Bird Island']]
        .map(([k, n]) => `<button data-tp="${k}" ${lv < 2 ? 'disabled' : ''}>${n}</button>`).join('')}</div>
      <div class="cw-btns" style="position:static"><button data-a="repair" ${lv < 2 ? 'disabled' : ''}>Réparer tout l'équipement</button></div>
      ${this.isAdmin() ? `<p style="margin-top:14px;color:#ffe27a">Admin : définir ton niveau VIP</p>
        <div class="cw-btns" style="position:static">${[0, 1, 2, 3, 4, 5, 6].map((v) => `<button data-vip="${v}">${v}</button>`).join('')}</div>` : ''}`;
  }

  openMall() {
    const goods = this.data.shops[MALL_NPC];
    if (!goods) return this.chat('La boutique en CPs est vide.', 'err');
    this.ui.openShop({ id: MALL_NPC, name: 'Boutique (CPs)' }, goods);
  }
}
