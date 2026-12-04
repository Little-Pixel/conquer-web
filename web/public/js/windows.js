import { prefs } from './prefs.js';
// Fenêtres classiques avec les images d'origine du client 5187 :
// fiche du personnage (DialogQuery), entrepôt (DialogMpcGoods), forge (DialogFuse), amélioration (DialogImprove),
// plus VIP et boutique en CPs (Shopping Mall = PNJ virtuel 2888).
import { slotFor, SLOT_NAMES } from './ui.js';
import { CharPreview } from './preview.js';

const MALL_NPC = 2888;
const STONES = [730001, 730002, 730003, 730004, 730005, 730006, 730007, 730008];
const DRAGONBALL = 1088000, METEOR = 1088001;
// Réglages du joueur (panneau Options), gardés dans le navigateur.
const OPT_KEY = 'co-options';
function loadOptions() {
  const def = { music: 0.35, sfx: 0.6, names: true, ko: true, fx: 'full' };
  return { ...def, ...(prefs.get(OPT_KEY) ?? {}) };
}
function saveOptions(o) { prefs.set(OPT_KEY, o); }
function confirmQuit() { return true; }
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Maîtrise des armes : exigences d'expérience (MsgWeaponSkill.RequiredExperience) et sous-types.
const WEAPON_EXP = [0, 1200, 68000, 250000, 640000, 1600000, 4000000, 10000000, 22000000, 40000000, 90000000, 95000000, 142500000,
  213750000, 320625000, 480937500, 721406250, 1082109375, 1623164063, 2100000000, 0];
const WEAPON_NAMES = { 0: 'Mains nues', 410: 'Lame', 420: 'Épée', 421: 'Épée large', 430: 'Crochet', 440: 'Fouet', 450: 'Hache', 460: 'Marteau',
  480: 'Massue', 481: 'Sceptre', 490: 'Dague', 500: 'Arc', 510: 'Glaive', 530: 'Hache d\'armes', 540: 'Grand marteau', 560: 'Lance', 561: 'Baguette',
  562: 'Bâton', 580: 'Hallebarde', 601: 'Katana', 610: 'Chapelet', 611: 'Rapière', 612: 'Pistolet', 900: 'Bouclier' };
const WEAPON_1H = new Set([410, 420, 421, 430, 440, 450, 460, 480, 481, 490, 601, 610, 611, 612]);
const WEAPON_2H = new Set([500, 510, 530, 540, 560, 561, 562, 580]);

const CSS = `
#cw-char { left: 20px; top: 60px; width: 264px; height: 435px; background-image: url(/ui/DialogQuery.webp); }
#cw-char .tab { position: absolute; left: 0; width: 40px; height: 39px; cursor: pointer; background-repeat: no-repeat; }
#cw-char .tab:hover { filter: brightness(1.2); }
#cw-char .bp { position: absolute; left: 6px; top: 23px; width: 50px; line-height: 20px; text-align: center; color: #f4fbff; font: italic bold 17px/20px Georgia, serif;
  text-shadow: 0 0 2px #0b3c66, 1px 1px 0 #0b3c66, -1px -1px 0 #0b3c66, 1px -1px 0 #0b3c66, -1px 1px 0 #0b3c66, 0 0 6px #5ec8ff; pointer-events: none; }
#cw-char .bp img { height: 30px; margin: -5px -8px 0 -8px; vertical-align: middle; filter: drop-shadow(0 0 1px #0b3c66); }
#cw-char .bphit { position: absolute; left: 0; top: 0; width: 150px; height: 52px; }
#cw-char .body.t2, #cw-char .body.t3 { left: 40px; top: 55px; width: 206px; height: 332px; background-image: url(/ui/DialogQuery_Weapon.webp); }
#cw-char .lrow { position: absolute; left: 17px; width: 165px; height: 37px; cursor: pointer; }
#cw-char .lrow img { position: absolute; left: 1px; top: 1px; width: 35px; height: 35px; }
#cw-char .lrow .tx { position: absolute; left: 63px; top: 2px; width: 102px; height: 32px; color: #ffe9a8; font: 10.5px/1.3 Verdana; text-shadow: 1px 1px 0 #000; overflow: hidden; white-space: nowrap; }
#cw-char .lrow .tx small { display: block; color: #bfe3f7; font-size: 9.5px; }
#cw-char .lrow .pb { position: absolute; left: 63px; bottom: 1px; width: 100px; height: 3px; background: #0a1820; }
#cw-char .lrow .pb i { display: block; height: 100%; background: linear-gradient(90deg, #4fb0ff, #b5e6ff); }
#cw-char .lrow.on .tx { color: #fff27a; } #cw-char .lrow.on img { outline: 2px solid #ffe27a; }
#cw-char .lrow:hover img { filter: brightness(1.25); }
#cw-char .ltop { position: absolute; left: 14px; top: 6px; width: 176px; height: 50px; color: #ffe9a8; font: 10.5px/1.35 Verdana; text-shadow: 1px 1px 0 #000; overflow: hidden; }
#cw-char .ltop b { color: #fff; } #cw-char .ltop small { color: #bfe3f7; }
#cw-char .limg { position: absolute; width: 19px; height: 19px; cursor: pointer; background-repeat: no-repeat; }
#cw-char .lf { position: absolute; top: 297px; width: 64px; height: 22px; cursor: pointer; background-repeat: no-repeat; color: #f3e2a8; font: 10px/21px Verdana; text-align: center; }
#cw-char .lf.txt { background: linear-gradient(#2f5a70, #183444); border: 1px solid #c9a94a; border-radius: 3px; width: 62px; height: 19px; line-height: 19px; }
#cw-char .lf.on.txt { background: linear-gradient(#6b5420, #3a2c0e); }
#cw-char .noble { position: absolute; left: 6px; top: 8px; width: 120px; text-align: center; color: #f3e2a8; font: 17px Georgia, serif; text-shadow: 1px 1px 0 #000, 0 0 4px #000; pointer-events: none; z-index: 1; }
#cw-char .body { position: absolute; left: 43px; top: 53px; width: 204px; height: 322px; overflow: hidden; background-repeat: no-repeat; }
#cw-char .body.t0 { background-image: url(/ui/DialogQuery_Role.webp); }
#cw-char .body.t1 { background-image: url(/ui/DialogQuery_Mission.webp); }
#cw-char .rv { position: absolute; height: 16px; line-height: 16px; color: #ffe9a8; font: 11px Verdana; text-shadow: 1px 1px 0 #000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#cw-char .rv.r { text-align: right; }
#cw-char .rplus { position: absolute; width: 19px; height: 19px; padding: 0; margin: 0; font: bold 13px Verdana; line-height: 17px;
  background: linear-gradient(#3f8a3a, #1f4f1c); border: 1px solid #c9a94a; color: #fff; border-radius: 3px; cursor: pointer; }
#cw-char .rbtn { position: absolute; width: 61px; height: 19px; padding: 0; margin: 0; font: 10px Verdana; letter-spacing: 0;
  background: linear-gradient(#2f5a70, #183444); border: 1px solid #c9a94a; color: #f3e2a8; border-radius: 3px; cursor: pointer; }
#cw-char .rbtn.on { background: linear-gradient(#6b5420, #3a2c0e); }
#cw-char .rmore { position: absolute; left: 9px; top: 196px; width: 186px; height: 82px; background: #0f2633; padding: 2px 6px; box-sizing: border-box; }
#cw-char .rmore div { display: flex; justify-content: space-between; height: 11px; line-height: 11px; font-size: 9.5px; color: #cfe6f5; }
#cw-char .rmore b { color: #ffe9a8; font-weight: normal; }
#cw-char canvas.pv { position: absolute; left: 38px; top: 4px; width: 100px; height: 248px; cursor: grab; }
#cw-char .pvrot { position: absolute; top: 228px; width: 18px; height: 18px; padding: 0; margin: 0; font: 11px Verdana; line-height: 16px; letter-spacing: 0;
  background: rgba(15,38,51,.85); border: 1px solid #7d6a35; color: #f3e2a8; border-radius: 50%; cursor: pointer; z-index: 2; }

.crow { display: flex; justify-content: space-between; align-items: center; padding: 3px 2px; border-bottom: 1px solid rgba(120,170,200,.18); }
.crow b { color: #ffe9a8; font-weight: normal; } .crow .plus { width: 18px; height: 18px; margin: 0 0 0 6px; padding: 0; font: bold 12px Verdana; line-height: 16px;
  background: linear-gradient(#3f8a3a, #1f4f1c); border: 1px solid #c9a94a; color: #fff; border-radius: 3px; cursor: pointer; }
.csec { color: #9fd8f5; margin: 8px 0 3px; font-weight: bold; }
#inv-equip { position: absolute; inset: 0; }
#inv-eqx { position: absolute; left: 258px; top: 64px; width: 56px; height: 158px; display: none; background: linear-gradient(#1d4152, #10283a);
  border: 2px solid #b8933f; border-left: 0; border-radius: 0 6px 6px 0; box-shadow: 2px 2px 6px rgba(0,0,0,.5); }
#inv-eqx .slot { position: absolute; left: 7px; width: 40px; height: 40px; border: 0; background-size: 40px 40px; box-sizing: border-box; }
#inv-eqx .slot img { width: 36px; height: 36px; margin: 2px; max-width: none; max-height: none; }
#inv-eqx .slot span { display: none; }
#inv-equip .slot { position: absolute; background: none; border: 0; box-sizing: border-box; }
#inv-equip .slot.bare { border: 1px solid rgba(120,170,200,.35); background: rgba(8,24,34,.35); }
#inv-equip .slot img { width: 36px; height: 36px; max-width: none; max-height: none; }
#inv-equip .slot.big img { width: 54px; height: 54px; }
#inv-equip .slot span { display: none; }
.cskill2 { display: flex; gap: 6px; align-items: center; padding: 3px; cursor: pointer; border: 1px solid transparent; }
.cskill2 img { width: 32px; height: 32px; } .cskill2.on { border-color: #ffe27a; } .cskill2 small { display: block; color: #9fc0d3; }
#cw-wh.sash .cw-lab, #cw-wh.sash .cw-val, #cw-wh.sash input, #cw-wh.sash .cw-btns { visibility: hidden; }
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
#cw-opt { left: 50%; top: 90px; transform: translateX(-50%); width: 370px; height: 294px; background-image: url(/ui/DialogSetup.webp); }
#cw-opt input[type=range] { position: absolute; width: 92px; height: 14px; margin: 0; accent-color: #c9a94a; }
#cw-opt .ochk { position: absolute; display: flex; align-items: center; gap: 4px; height: 20px; cursor: pointer; color: #f3e2a8; font-size: 10px; }
#cw-opt .ochk i { width: 12px; height: 12px; border: 1px solid #c9a94a; background: #0f2633; font-style: normal; line-height: 11px; text-align: center; color: #ffe27a; }
#cw-opt .obtn { position: absolute; width: 62px; height: 20px; padding: 0; margin: 0; font: 10px Verdana; letter-spacing: 0;
  background: linear-gradient(#2f5a70, #183444); border: 1px solid #c9a94a; color: #f3e2a8; border-radius: 3px; cursor: pointer; }
#cw-opt .obtn.on { background: linear-gradient(#6b5420, #3a2c0e); }
#del-dlg { position: fixed; inset: 0; z-index: 60; background: rgba(0,0,0,.55); display: flex; align-items: center; justify-content: center; }
#del-dlg .dd-box { width: min(340px, 92vw); padding: 14px 16px; background: #1a2a33; border: 1px solid #7a6440; border-radius: 6px; color: #e8dcc0; font-size: 13px; }
#del-dlg p { margin: 8px 0 4px; } #del-dlg .dd-small { font-size: 11px; color: #9fb3bf; }
#del-dlg input { width: 100%; box-sizing: border-box; padding: 4px 6px; background: #0d171d; color: #fff; border: 1px solid #4c5d66; }
#del-dlg .dd-row { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
#del-dlg button { padding: 4px 12px; } #del-dlg [data-d=ok]:not(:disabled) { background: #7a2a20; color: #fff; }
#cw-opt .ohelp { position: absolute; left: 24px; top: 186px; width: 322px; display: none; padding: 6px 8px; background: rgba(10,25,34,.95);
  border: 1px solid #c9a94a; color: #cfe6f5; font-size: 10px; line-height: 1.5; z-index: 2; }
#cw-embed { left: 560px; top: 90px; width: 177px; height: 219px; background: url(/ui/DialogEmbed.webp) 0 -12px; }
#cw-embed .big { position: absolute; left: 30px; top: 46px; width: 65px; height: 65px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
#cw-embed .big img { width: 52px; height: 52px; }
#cw-embed .sock { position: absolute; left: 116px; width: 38px; height: 38px; box-sizing: border-box; border: 1px solid #c9a94a; background: #0d2633;
  display: flex; align-items: center; justify-content: center; cursor: pointer; color: #6f8fa0; font-size: 9px; text-align: center; line-height: 10px; }
#cw-embed .sock.on { box-shadow: 0 0 0 2px #ffe27a; } #cw-embed .sock.none { opacity: .35; cursor: default; }
#cw-embed .sock img { width: 32px; height: 32px; } #cw-embed .sock.new img { opacity: .55; }
#cw-embed .hint { position: absolute; left: 14px; right: 12px; top: 146px; font-size: 9.5px; color: #cfe6f5; line-height: 1.3; }
#cw-sock { left: 50%; top: 110px; transform: translateX(-50%); width: 360px; padding: 34px 12px 12px; background: rgba(12,28,38,.96);
  border: 1px solid #c9a94a; border-radius: 6px; box-shadow: 0 6px 24px rgba(0,0,0,.6); }
#cw-sock .cw-title { left: 0; right: 0; text-align: center; }
#cw-sock .row { display: flex; align-items: center; gap: 8px; padding: 4px 2px; border-bottom: 1px solid rgba(201,169,74,.18); font-size: 10.5px; color: #e8dcb5; }
#cw-sock .row img { width: 32px; height: 32px; }
#cw-sock .row .nm { flex: 1; line-height: 1.3; } #cw-sock .row .nm small { color: #9fc0d3; }
#cw-sock .row button { flex: 0 0 auto; width: auto; margin: 0; padding: 3px 10px; font: 10px Verdana; }
#cw-sock .stock { margin-top: 6px; font-size: 10px; color: #cfe6f5; text-align: center; }
#cw-embed .cw-btns { position: absolute; left: 10px; right: 10px; top: 182px; display: flex; gap: 6px; justify-content: center; }
#cw-booth { left: 300px; top: 90px; width: 449px; height: 252px; background: url(/ui/DialogMpcBooth.webp) 0 -11px; }
#cw-booth .bt { position: absolute; left: 18px; top: 216px; color: #ffe9a8; font-weight: bold; }
#cw-booth .it { position: absolute; width: 39px; height: 39px; display: flex; align-items: center; justify-content: center; }
#cw-booth .it img { width: 36px; height: 36px; }
#cw-booth .pr { position: absolute; width: 86px; height: 16px; line-height: 16px; text-align: right; color: #ffe9a8; font-size: 11px; overflow: hidden; }
#cw-booth .pr.cp { color: #8fd3ff; }
#cw-booth .ac { position: absolute; width: 62px; height: 20px; padding: 0; font: 10px Verdana; letter-spacing: 0;
  background: linear-gradient(#2f5a70, #183444); border: 1px solid #c9a94a; color: #f3e2a8; border-radius: 3px; cursor: pointer; }
#cw-booth .pg { position: absolute; left: 418px; width: 20px; height: 18px; padding: 0; font: 10px Verdana; background: #183444; border: 1px solid #c9a94a; color: #f3e2a8; }
#cw-booth .sell { position: absolute; left: 14px; right: 110px; top: 213px; display: flex; gap: 6px; align-items: center; font-size: 11px; color: #cfe6f5; }
#cw-booth .sell input { width: 82px; background: #0d2633; color: #fff; border: 1px solid #6a8a99; font: 11px Arial; }
#cw-booth .sell select { background: #0d2633; color: #fff; border: 1px solid #6a8a99; font: 11px Arial; }
#cw-booth .sell button, #cw-booth .foot button { padding: 2px 8px; font: 10px Verdana; background: linear-gradient(#2f5a70, #183444); border: 1px solid #c9a94a; color: #f3e2a8; border-radius: 3px; cursor: pointer; }
#cw-booth .foot { position: absolute; right: 40px; top: 214px; display: flex; gap: 6px; }
#cside { position: fixed; right: 10px; display: none; flex-direction: column; gap: 4px; z-index: 30; }
#cside.folded button:not(.fold) { display: none; }
#cside .fold { opacity: .85; }
#cside button { width: 120px; margin: 0; padding: 5px 8px; font: 12px Verdana, sans-serif; letter-spacing: 0; text-align: left;
  background: linear-gradient(#2f5a70, #183444); border: 1px solid #c9a94a; color: #f3e2a8; border-radius: 3px; }
`;

export class Windows {
  constructor({ ui, data, send, P, chat, gm, isAdmin, getPreview, onOptions, getUser, getGuild, getNoble, getWeapons }) {
    Object.assign(this, { ui, data, send, P, chat, gm, isAdmin, getPreview, onOptions, getUser, getGuild, getNoble, getWeapons });
    this.tab = 0;
    this.wh = { npc: 0, items: [], money: 0 };
    this.craft = { target: null, mats: [] };
    this.imp = { target: null };
    this.embed = { target: null, gem: null, pos: 0 };
    this.booth = { id: 0, mine: false, items: [], page: 0, pick: null };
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

  /** Fenêtre demandée par un PNJ (n° OpenWindow du serveur) : vrai si on sait l'ouvrir. */
  openDialog(n) {
    const side = (w) => document.querySelector(`#cside button[data-w="${w}"]`)?.click();
    if (n === 4) return true;                                  // entrepôt : ouvert par le clic sur le PNJ
    if (n === 1 || n === 422 || n === 438) { side('imp'); return true; }   // composition / gemmes
    if (n === 2 || n === 425) { side('craft'); return true; }   // forge, ouverture de trous
    return false;
  }
  close(id) {
    this.$(id).style.display = 'none';
    if (id === 'cw-wh') this.wh.npc = 0;
    if (id === 'cw-craft') this.craft = { target: null, mats: [] };
    if (id === 'cw-imp') this.imp.target = null;
    if (id === 'cw-embed') this.embed = { target: null, gem: null, pos: 0 };
    if (id === 'cw-booth') {
      if (this.booth.mine) { this.send(this.P.msgAction({ id: this.getUser?.()?.id ?? 0, action: this.P.Action.BoothLeave })); this.chat('Étal fermé.', 'sys'); }
      this.booth = { id: 0, mine: false, items: [], page: 0, pick: null };
    }
    this.ui.renderInventory();
  }

  build() {
    // ---- fiche du personnage : 3 onglets sur les orbes de gauche
    // Orbes d'origine (GUI.ini 131-1504…1506, 131-1028) : statut, équipement, maîtrise des armes, compétences.
    const tabs = [['Statut (S)', 112, 'QueryRoleBtn'], ['Équipement', 170, 'QueryMissionBtn'], ['Maîtrise des armes', 228, 'QueryWeaponBtn'], ['Compétences (K)', 288, 'QuerySkillBtn']];
    const c = this.frame('cw-char', `<div class="bphit" id="cw-bphit"></div><div class="bp" id="cw-bp"></div>
      ${tabs.map(([t, y, img], i) => `<div class="tab" data-i="${i}" data-img="${img}" data-tip="${t}" style="top:${y}px;background-image:url(/ui/${img}.webp)"></div>`).join('')}
      <div class="body" id="cw-body"></div>`);
    c.addEventListener('mousedown', (e) => {
      const sk = e.target.closest('.lrow[data-t]');
      if (sk && e.button === 0) this.ui.hotDrag?.(e, { k: 's', t: Number(sk.dataset.t) });
    });
    c.addEventListener('click', (e) => {
      const tb = e.target.closest('.tab'); if (tb) return this.showChar(Number(tb.dataset.i));
      const plus = e.target.closest('.plus, .rplus');
      if (plus) this.send(this.P.msgAllot({ [plus.dataset.k]: 1 }));
      const rb = e.target.closest('.rbtn');
      if (rb?.dataset.auto) return this.autoAllot();
      if (rb) { this.roleMore = rb.dataset.m === '1'; this.renderChar(); }
      const rot = e.target.closest('.pvrot');
      if (rot) this.preview?.rotate(Number(rot.dataset.d));
      const sk = e.target.closest('.lrow[data-t]');
      if (sk) { this.ui.selectSkill(Number(sk.dataset.t)); this.renderChar(); }
      const wr = e.target.closest('.lrow[data-w]');
      if (wr) { this.wSel = Number(wr.dataset.w); this.renderChar(); }
      const lf = e.target.closest('.lf');
      if (lf) { this.listFilter[this.tab] = Number(lf.dataset.f); this.listPage[this.tab] = 0; this.renderChar(); }
      const pg = e.target.closest('.limg');
      if (pg) { this.listPage[this.tab] = Math.max(0, (this.listPage[this.tab] ?? 0) + Number(pg.dataset.d)); this.renderChar(); }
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
      this.send(this.P.msgPackage({ id: this.wh.npc, mode: this.wh.mode ?? 10, action: 2, param: Number(s.dataset.uid) }));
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
      <div class="cw-btns imp-btns" style="top:124px;padding:0 6px;gap:3px"><button data-a="q" data-tip="Consomme des DragonBalls">Qualité</button><button data-a="l" data-tip="Consomme un Météore (peut échouer et abîmer l'objet) ; sans Météore, une DragonBall">Niveau</button><button data-a="ld" data-tip="Consomme une DragonBall : réussite garantie">Niv. (DB)</button><button data-a="r">Réparer</button><button data-a="g" data-tip="Sertit la première gemme de ton sac dans un trou libre">Sertir</button><button data-a="e" data-tip="Consomme la première gemme de ton sac : +1 à +255 PV selon sa qualité (garde le meilleur)">Enchanter</button></div>
`);
    im.querySelector('.cw-btns').onclick = (e) => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      const t = this.imp.target; if (!t) return this.chat('Clique d\'abord sur un équipement de ton inventaire.', 'err');
      const A = this.P.ItemAction;
      if (a === 'e') {
        const gem = [...this.ui.items.values()].find((i) => i.position === 0 && Math.floor(i.itemtype / 1000) === 700);
        if (!gem) return this.chat('Aucune gemme dans ton sac pour l\'enchantement.', 'err');
        this.send(this.P.msgItem({ id: t.uid, command: gem.uid, action: 28 }));
        this.chat(`Enchantement avec ${this.ui.itemName(gem.itemtype)}…`, 'sys');
        return;
      }
      if (a === 'g') {
        const gem = [...this.ui.items.values()].find((i) => i.position === 0 && Math.floor(i.itemtype / 1000) === 700);
        if (!gem) return this.chat('Aucune gemme dans ton sac.', 'err');
        const pos = t.gem1 === 255 ? 1 : t.gem2 === 255 ? 2 : 0;
        if (!pos) return this.chat(t.gem1 ? 'Pas de trou libre sur cet objet.' : 'Cet objet n\'a pas de trou (ArtisanOu, Bird Island).', 'err');
        this.send(this.P.msgGemEmbed({ user: this.getUser?.()?.id ?? 0, item: t.uid, gem: gem.uid, pos }));
        return;
      }
      this.send(this.P.msgItem({ id: t.uid, action: a === 'q' ? A.Improve : a === 'l' || a === 'ld' ? A.LevelUp : A.Repair, argument: a === 'ld' ? 1 : 0 }));
    };

    // ---- sertissage des gemmes (DialogEmbed) : équipement, deux trous, Sertir / Retirer
    const em = this.frame('cw-embed', `<div class="big" id="em-big" data-tip="Clic sur un équipement de ton inventaire"></div>
      <div class="sock" id="em-s1" data-p="1" style="top:42px"></div><div class="sock" id="em-s2" data-p="2" style="top:90px"></div>
      <div class="hint" id="em-hint"></div>
      <div class="cw-btns"><button data-a="in">Sertir</button><button data-a="out">Retirer</button></div>`);
    em.querySelectorAll('.sock').forEach((el) => { el.onclick = () => { const p = Number(el.dataset.p); this.embed.pos = this.embed.pos === p ? 0 : p; this.renderEmbed(); }; });
    em.querySelector('#em-big').onclick = () => { this.embed = { target: null, gem: null, pos: 0 }; this.renderEmbed(); };
    em.querySelector('.cw-btns').onclick = (e) => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      const t = this.embedTarget(); if (!t) return this.chat('Choisis d\'abord un équipement de ton inventaire.', 'err');
      const user = this.getUser?.()?.id ?? 0;
      if (a === 'in') {
        if (!this.embed.gem) return this.chat('Clique sur une gemme de ton inventaire.', 'err');
        const pos = this.embed.pos || (t.gem1 === 255 ? 1 : t.gem2 === 255 ? 2 : 0);
        const g = pos === 1 ? t.gem1 : t.gem2;
        if (!pos || g !== 255) return this.chat(!t.gem1 ? 'Cet objet n\'a pas de trou (ArtisanOu, Bird Island).' : 'Choisis un trou vide.', 'err');
        this.send(this.P.msgGemEmbed({ user, item: t.uid, gem: this.embed.gem.uid, pos }));
        this.embed.gem = null; this.embed.pos = 0;
      } else {
        const pos = this.embed.pos || (t.gem2 && t.gem2 !== 255 ? 2 : t.gem1 && t.gem1 !== 255 ? 1 : 0);
        if (!pos) return this.chat('Aucune gemme à retirer.', 'err');
        this.send(this.P.msgGemEmbed({ user, item: t.uid, gem: 0, pos, action: 1 }));
        this.embed.pos = 0;
      }
      setTimeout(() => this.renderEmbed(), 500);
    };

    // ---- étal (DialogMpcBooth) : le sien (mise en vente) ou celui d'un autre joueur (achat)
    const bo = this.frame('cw-booth', `<div class="bt" id="bo-title"></div><div id="bo-grid"></div>
      <button class="pg" data-a="up" style="top:156px">▲</button><button class="pg" data-a="down" style="top:193px">▼</button>
      <div class="sell" id="bo-sell"></div><div class="foot" id="bo-foot"></div>`);
    bo.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const B = this.booth, A = this.P.ItemAction;
      if (b.dataset.a === 'up') { B.page = Math.max(0, B.page - 1); this.renderBooth(); }
      if (b.dataset.a === 'down') { if ((B.page + 1) * 6 < B.items.length) B.page++; this.renderBooth(); }
      if (b.dataset.buy) this.send(this.P.msgItem({ id: Number(b.dataset.buy), command: B.id, action: A.BoothPurchase }));
      if (b.dataset.back) this.send(this.P.msgItem({ id: Number(b.dataset.back), command: B.id, action: A.BoothRemove }));
      if (b.dataset.a === 'put') {
        const it = B.pick, price = Math.floor(Number(this.$('bo-price').value));
        if (!it) return this.chat('Clique sur un objet de ton inventaire à mettre en vente.', 'err');
        if (!(price > 0)) return this.chat('Indique un prix.', 'err');
        const cps = this.$('bo-cur').value === 'cp';
        this.booth.pending = { uid: it.uid, itemtype: it.itemtype, plus: it.plus, cps };
        this.send(this.P.msgItem({ id: it.uid, command: price, action: cps ? A.BoothSellPoints : A.BoothSell }));
        B.pick = null; this.renderBooth();
      }
      if (b.dataset.a === 'leave') this.close('cw-booth');
      if (b.dataset.a === 'refresh') this.queryBooth();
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

    // ---- Options (panneau système d'origine DialogSetup, positions de GUI.ini dialogue 138)
    const o = this.opts = loadOptions();
    const opt = this.frame('cw-opt', `
      <input type="range" id="opt-music" min="0" max="100" style="left:81px;top:36px" data-tip="Volume de la musique">
      <input type="range" id="opt-sfx" min="0" max="100" style="left:237px;top:36px" data-tip="Volume des sons">
      <div class="ochk" data-o="names" style="left:62px;top:122px;width:80px;justify-content:flex-end" data-tip="Noms des joueurs et des PNJ"><i style="border:0;background:none;margin-right:2px"></i></div>
      <div class="ochk" data-o="ko" style="left:208px;top:124px" data-tip="Compteur Ko en bas à droite"><i></i>Compteur Ko</div>
      <div class="cw-lab" style="left:40px;top:186px;font-size:10px;color:#9fc0d3">Effets : </div>
      <button class="obtn" data-fx="full" style="left:153px;top:156px" data-tip="Auras, traînées d'armes, effets d'état, poussière…">Complets</button>
      <button class="obtn" data-fx="simple" style="left:244px;top:156px" data-tip="Seulement les sorts et les impacts (plus léger)">Simples</button>
      <button class="obtn" data-a="keys" style="left:119px;top:200px">Raccourcis</button>
      <button class="obtn" data-a="quit" style="left:267px;top:200px">Quitter</button>
      <button class="obtn" data-a="close" style="left:244px;top:261px">Fermer</button>
      <button class="obtn" data-a="delete" style="left:62px;top:261px;color:#ff9a8a" data-tip="Supprimer définitivement ce personnage">Supprimer</button>
      <div class="ohelp" id="opt-keys">I : inventaire · S : statut · K : compétences · M : grande carte · F1–F10 : raccourcis (glisser une compétence ou un objet sur la barre)<br>
        Clic : marcher / attaquer / parler · Ctrl + clic : sauter · clic droit : compétence active · Entrée : discussion · molette : zoom</div>`);
    opt.querySelector('.cw-lab').remove();
    const sync = () => {
      opt.querySelector('#opt-music').value = Math.round(o.music * 100);
      opt.querySelector('#opt-sfx').value = Math.round(o.sfx * 100);
      for (const c of opt.querySelectorAll('.ochk')) c.querySelector('i').textContent = o[c.dataset.o] ? '✓' : '';
      for (const b of opt.querySelectorAll('[data-fx]')) b.classList.toggle('on', o.fx === b.dataset.fx);
      saveOptions(o); this.onOptions?.(o);
    };
    opt.addEventListener('input', (e) => { if (e.target.id === 'opt-music') o.music = e.target.value / 100; if (e.target.id === 'opt-sfx') o.sfx = e.target.value / 100; sync(); });
    opt.addEventListener('click', (e) => {
      const c = e.target.closest('.ochk'); if (c) { o[c.dataset.o] = !o[c.dataset.o]; sync(); }
      const f = e.target.closest('[data-fx]'); if (f) { o.fx = f.dataset.fx; sync(); }
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'close') this.close('cw-opt');
      if (a === 'keys') { const k = this.$('opt-keys'); k.style.display = k.style.display === 'block' ? 'none' : 'block'; }
      if (a === 'quit' && confirmQuit()) location.reload();
      if (a === 'delete') this.askDelete();
    });
    this.syncOptions = sync;
    this.reloadOptions = () => { Object.assign(o, loadOptions()); sync(); };

    // ---- Trous (menu rapide) : perce le prochain trou d'un équipement porté, avec DragonBalls ou foreuses.
    const sock = this.frame('cw-sock', '<div id="sock-list"></div><div class="stock" id="sock-stock"></div>', 'Percer des trous');
    sock.addEventListener('click', (e) => {
      const pos = e.target.closest('[data-sock]')?.dataset.sock;
      if (pos) { this.gm(`/trou ${pos}`); setTimeout(() => this.renderSock(), 600); }
    });

    // ---- boutons latéraux (sous la minimap)
    const side = document.createElement('div');
    side.id = 'cside';
    side.innerHTML = `<button data-w="fold" class="fold">☰ Menus</button><button data-w="mall">🛒 Boutique CPs</button><button data-w="vip">★ VIP</button>
      <button data-w="craft">⚒ Forge</button><button data-w="imp">✦ Amélioration</button><button data-w="embed">💎 Sertissage</button><button data-w="sock">🔩 Trous</button><button data-w="booth">🏪 Étal</button><button data-w="hunt">⚔ Chasse auto</button><button data-w="guild">🏰 Guilde</button><button data-w="clan">🏯 Clan</button><button data-w="flower">💐 Fleurs</button><button data-w="mentor">🎓 Maître</button><button data-w="guide">📜 Guide</button><button data-w="events">📅 Événements</button>`;
    side.onclick = (e) => {
      const w = e.target.closest('button')?.dataset.w;
      if (w === 'fold') { this.sideFolded = !side.classList.contains('folded'); side.classList.toggle('folded', this.sideFolded); return; }
      if (w === 'mall') this.openMall();
      if (w === 'vip') { this.renderVip(); this.open('cw-vip'); }
      if (w === 'craft') { this.open('cw-craft'); this.renderCraft(); this.ui.toggleInventory(true); }
      if (w === 'imp') { this.open('cw-imp'); this.renderImp(); this.ui.toggleInventory(true); }
      if (w === 'embed') { this.open('cw-embed'); this.renderEmbed(); this.ui.toggleInventory(true); }
      if (w === 'sock') { this.open('cw-sock'); this.renderSock(); }
      if (w === 'booth') this.onOpenBooth?.();
      if (w === 'guild') this.onGuild?.();
      if (w === 'clan' || w === 'flower' || w === 'mentor') this.onRelation?.(w);
      if (w === 'guide') this.onGuide?.();
      if (w === 'events') this.onEvents?.();
      if (w === 'hunt') { if (this.isOpen('cw-hunt')) this.close('cw-hunt'); else { this.open('cw-hunt'); this.hunt?.sync(); } }
    };
    document.body.append(side);
  }

  /** Village de départ (1010) : menus repliés pour ne pas masquer les PNJ du tutoriel ; dépliés ailleurs, sauf choix du joueur. */
  setMap(mapId) {
    const side = this.$('cside'); if (!side) return;
    side.classList.toggle('folded', this.sideFolded ?? mapId === 1010);
  }

  show() {
    const side = this.$('cside');
    side.style.display = 'flex';
    const mm = document.getElementById('minimap');
    const place = () => { side.style.top = `${mm.getBoundingClientRect().bottom + 8}px`; };
    place(); new ResizeObserver(place).observe(mm);
  }

  addHunt(hunt) {
    this.hunt = hunt;
    hunt.panel((id, html) => this.frame(id, html));
    addEventListener('keydown', (e) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') hunt.toggle();
    });
  }

  /** Suppression du personnage (MsgAction 95) : il faut taper DELETE ; le mot de passe secondaire n'est demandé que s'il existe. */
  askDelete() {
    document.getElementById('del-dlg')?.remove();
    const u = this.getUser?.() ?? {};
    const d = document.createElement('div');
    d.id = 'del-dlg';
    d.innerHTML = `<div class="dd-box"><b>Supprimer ${u.name ?? 'ce personnage'} ?</b>
      <p>Le personnage, ses objets, son argent et ses relations seront effacés <b>définitivement</b>. Si tu diriges une guilde, elle sera dissoute.</p>
      <p>Tape <b>DELETE</b> pour confirmer :</p><input id="dd-word" autocomplete="off" spellcheck="false">
      <p class="dd-small">Mot de passe secondaire (seulement si tu en as défini un) :</p><input id="dd-pass" inputmode="numeric" autocomplete="off">
      <div class="dd-row"><button data-d="ok" disabled>Supprimer</button><button data-d="no">Annuler</button></div></div>`;
    document.body.append(d);
    const word = d.querySelector('#dd-word'), ok = d.querySelector('[data-d=ok]');
    d.addEventListener('keydown', (e) => e.stopPropagation());
    word.addEventListener('input', () => { ok.disabled = word.value.trim() !== 'DELETE'; });
    d.addEventListener('click', (e) => {
      const k = e.target.closest('[data-d]')?.dataset.d;
      if (k === 'no' || e.target === d) d.remove();
      if (k === 'ok' && word.value.trim() === 'DELETE') {
        const pass = Number(d.querySelector('#dd-pass').value.replace(/\D/g, '') || 0);
        this.send(this.P.msgAction({ id: u.id, action: 95, command: pass }));
        d.querySelector('.dd-box').innerHTML = '<b>Suppression en cours…</b>';
        setTimeout(() => location.reload(), 2500);   // si le mot de passe est faux, le serveur ignore la demande
      }
    });
    word.focus();
  }

  toggleOptions() {
    if (this.isOpen('cw-opt')) return this.close('cw-opt');
    this.open('cw-opt'); this.syncOptions();
  }

  /* ---------------- fiche du personnage */
  toggleChar(tab) {
    if (this.isOpen('cw-char') && (tab === undefined || tab === this.tab)) return this.close('cw-char');
    this.open('cw-char'); this.showChar(tab ?? this.tab);
  }

  showChar(i) {
    this.tab = i;
    for (const t of this.$('cw-char').querySelectorAll('.tab'))
      t.style.backgroundImage = `url(/ui/${t.dataset.img}${Number(t.dataset.i) === i ? 'Click' : ''}.webp)`;
    this.renderChar();
  }

  /** Puissance de combat comme le serveur (Character.BattlePower) : niveau + 5 × renaissance + noblesse + équipement
   *  (qualité au-delà de « normal », « + », trous et gemmes super ; double pour une arme à deux mains seule). */
  battlePower() {
    const u = this.ui.u ?? {};
    let bp = (u.level ?? 0) + (u.reborn ?? 0) * 5 + (this.getNoble?.()?.rank ?? 0);
    const left = this.ui.equipped(5);
    for (let pos = 1; pos <= 9; pos++) {
      const it = this.ui.equipped(pos); if (!it || pos === 9) continue;
      const t = it.itemtype, sub = Math.floor(t / 1000);
      let r = Math.max(0, (t % 10) - 5) + (it.plus ?? 0);
      if (it.gem1) r += 1 + (it.gem1 % 10 === 3 ? 1 : 0);
      if (it.gem2 && it.gem2 !== 255) r += 1 + (it.gem2 % 10 === 3 ? 1 : 0);
      const twoHand = pos === 4 && (Math.floor(t / 100000) === 5 || sub === 421);
      if (twoHand && (!left || Math.floor(left.itemtype / 1000) === 1050)) r *= 2;
      bp += r;
    }
    return bp;
  }

  /** Liste paginée (6 lignes) des onglets Armes / Compétences, aux positions de GUI.ini (134 / 163). */
  listPanel(rows, filters, filterImgs) {
    const f = this.listFilter[this.tab] ?? 0, page = Math.min(this.listPage[this.tab] ?? 0, Math.max(0, Math.ceil(rows.length / 6) - 1));
    this.listPage[this.tab] = page;
    const shown = rows.slice(page * 6, page * 6 + 6);
    let html = shown.map((r, i) => `<div class="lrow${r.on ? ' on' : ''}" ${r.attr} style="top:${67 + i * 38}px" title="${esc(r.tip)}">
      <img src="${r.img}" alt="" onerror="this.style.visibility='hidden'"><div class="tx">${esc(r.name)}<small>${esc(r.sub)}</small></div>
      <div class="pb"><i style="width:${r.pct}%"></i></div></div>`).join('');
    if (!rows.length) html += '<div class="ltop" style="top:120px;text-align:center">Rien dans cette catégorie.</div>';
    if (page > 0) html += '<div class="limg" data-d="-1" style="left:183px;top:230px;background-image:url(/ui/QuerySkillBtnU.webp)" title="Page précédente"></div>';
    if ((page + 1) * 6 < rows.length) html += '<div class="limg" data-d="1" style="left:183px;top:264px;background-image:url(/ui/QuerySkillBtnD.webp)" title="Page suivante"></div>';
    html += filters.map((label, i) => filterImgs
      ? `<div class="lf" data-f="${i}" style="left:${4 + i * 66}px;background-image:url(/ui/${filterImgs[i]}${f === i ? 'Click' : ''}.webp)" title="${label}"></div>`
      : `<div class="lf txt${f === i ? ' on' : ''}" data-f="${i}" style="left:${4 + i * 66}px">${label}</div>`).join('');
    return html;
  }

  renderChar() {
    if (!this.isOpen('cw-char')) return;
    const u = this.ui.u ?? {}, body = this.$('cw-body');
    this.listFilter ??= {}; this.listPage ??= {};
    const bp = this.battlePower();
    // Puissance de combat avec la police du compteur Ko, comme les clients récents.
    this.$('cw-bp').innerHTML = String(bp).split('').map((d) => `<img src="/ui/count/b${d}.webp" alt="">`).join('');
    this.$('cw-bphit').title = `Puissance de combat : ${bp}\nNiveau, renaissances, noblesse et équipement (qualité, +, trous, gemmes)`;
    body.className = `body t${this.tab}`;
    if (this.tab !== 1) this.preview?.stop();
    // Volet d'équipement étendu (client récent) : éventail, tour, monture, à droite de la fiche, onglet équipement seulement.
    let ext = this.$('inv-eqx');
    if (!ext) { ext = Object.assign(document.createElement('div'), { id: 'inv-eqx' }); this.$('cw-char').append(ext); }
    ext.style.display = this.tab === 1 ? 'block' : 'none';
    if (this.tab === 0) {
      // Panneau « Role » d'origine (DialogQuery_Role) : valeurs aux emplacements de GUI.ini (dialogue 132).
      const need = this.data.levexp[u.level] ?? 0, pts = u.points ?? 0;
      const v = (x, y, w, text, r) => `<div class="rv${r ? ' r' : ''}" style="left:${x}px;top:${y}px;width:${w}px">${esc(text ?? '—')}</div>`;
      const plus = (x, y, k) => (pts ? `<button class="rplus" data-k="${k}" style="left:${x}px;top:${y}px" data-tip="+1 (${pts} point${pts > 1 ? 's' : ''} à répartir)">+</button>` : '');
      const g = this.getGuild?.();
      const rows = [u.name, u.level, this.P.classLabel(u), u.pk ?? 0, u.spouse && u.spouse !== 'None' ? u.spouse : '—', g?.name || '—', g?.rank || '—', '—'];
      let html = rows.map((t, i) => v(72, [10, 33, 56, 79, 102, 125, 148, 171][i], 124, t)).join('');
      if (!this.roleMore) {
        html += v(54, 202, 25, u.str, true) + plus(81, 199, 'str') + v(146, 202, 27, u.agi, true) + plus(175, 199, 'agi')
          + v(54, 231, 25, u.vit, true) + plus(81, 230, 'vit') + v(146, 231, 27, u.spi, true) + plus(175, 230, 'spi')
          + v(102, 261, 40, pts)
          + (pts ? '<button class="rbtn auto" data-auto="1" style="left:142px;top:258px;width:52px" data-tip="Répartit les points comme le jeu d\'origine pour ta classe et ton niveau (table cq_point_allot)">Auto</button>' : '');
      } else {
        // Mode « More » d'origine (GUI.ini 132-1152…1155) : attaque, défense, attaque et défense magiques.
        const r = (k, val) => `<div><span>${k}</span><b>${esc(val)}</b></div>`, c = this.combat();
        html += `<div class="rmore">${[
          r('Attaque', `${c.amin} – ${c.amax}`), r('Défense', c.def), r('Attaque magique', c.mat), r('Défense magique', `${c.mdef} %`),
          r('Esquive', c.dodge), r('PV · PM', `${u.hp} / ${u.maxHp} · ${u.mp} / ${u.maxMp}`),
          r('Expérience', need ? `${((u.exp / need) * 100).toFixed(2)} %` : '—'),
        ].join('')}</div>`;
      }
      html += `<button class="rbtn${this.roleMore ? '' : ' on'}" data-m="0" style="left:24px;top:282px">Base</button>`
        + `<button class="rbtn${this.roleMore ? ' on' : ''}" data-m="1" style="left:119px;top:282px">Détails</button>`;
      body.innerHTML = html;
    } else if (this.tab === 1) {
      // Panneau d'équipement d'origine (DialogQuery_Mission) avec l'aperçu du personnage au centre.
      if (!body.querySelector('canvas.pv')) {
        // Un seul contexte WebGL pour l'aperçu, réutilisé d'une ouverture à l'autre.
        const cv = this.pvCanvas ??= Object.assign(document.createElement('canvas'), { className: 'pv' });
        cv.dataset.tip = 'Aperçu · glisser pour tourner';
        body.innerHTML = '<div id="inv-equip"></div>'
          + '<button class="pvrot" data-d="1" style="left:50px">◀</button><button class="pvrot" data-d="-1" style="left:108px">▶</button>';
        body.prepend(cv);
        this.preview ??= new CharPreview(cv);
        cv.onmousedown = (e) => {
          e.preventDefault();
          let x0 = e.clientX;
          const move = (ev) => { const d = Math.trunc((ev.clientX - x0) / 25); if (d) { this.preview.rotate(-d); x0 = ev.clientX; } };
          const up = () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); };
          addEventListener('mousemove', move); addEventListener('mouseup', up);
        };
      }
      let nb = body.querySelector('.noble');
      if (!nb) { nb = Object.assign(document.createElement('div'), { className: 'noble' }); body.append(nb); }
      nb.textContent = this.getNoble?.()?.title || 'Serf';
      const pv = this.getPreview?.();
      if (pv) this.preview.show(pv.cat, pv.look);
      this.preview.start();
      this.ui.renderEquip();
    } else if (this.tab === 2) {
      // Maîtrise des armes (MsgWeaponSkill) : une main, deux mains, autres (bouclier, mains nues…).
      const ws = this.getWeapons?.() ?? new Map();
      const cat = (id) => (WEAPON_2H.has(id) ? 1 : WEAPON_1H.has(id) ? 0 : 2);
      const f = this.listFilter[2] ?? 0;
      const rows = [...ws.entries()].filter(([id]) => cat(id) === f).sort((a, b) => b[1].level - a[1].level).map(([id, w]) => {
        const need = WEAPON_EXP[w.level] ?? 0, pct = need ? Math.min(100, (w.exp * 100) / need) : 100;
        const name = WEAPON_NAMES[id] ?? `Arme ${id}`;
        return { attr: `data-w="${id}"`, on: this.wSel === id, img: `/ui/weapon/${id}.webp`, name, pct,
          sub: `Niveau ${w.level}${need ? ` · ${pct.toFixed(1)} %` : ' (max)'}`,
          tip: `${name}\nMaîtrise niveau ${w.level}${need ? `\nExpérience ${w.exp.toLocaleString('fr-FR')} / ${need.toLocaleString('fr-FR')} (${pct.toFixed(1)} %)` : ''}\nMonte en frappant avec ce type d'arme.` };
      });
      const sel = ws.get(this.wSel);
      const top = sel ? `<b>${esc(WEAPON_NAMES[this.wSel] ?? this.wSel)}</b><br>Maîtrise niveau ${sel.level}<br><small>Chaque niveau augmente les dégâts avec ce type d'arme.</small>`
        : '<small>Maîtrise des armes : elle progresse en combattant. Clic sur une ligne pour le détail.</small>';
      body.innerHTML = `<div class="ltop">${top}</div>` + this.listPanel(rows, ['Une main', 'Deux mains', 'Autres']);
    } else {
      // Compétences (GUI.ini 163) : techniques, magies et compétences XP ; clic = compétence active, glisser = raccourci.
      const f = this.listFilter[3] ?? 0;
      const kind = (t) => { const m = this.data.magic[t] ?? {}; return m.xp === 1 ? 2 : (m.mp ?? []).some((x) => x > 0) ? 1 : 0; };
      const rows = [...this.ui.skills.keys()].filter((t) => kind(t) === f).map((t) => {
        const info = this.ui.skillInfo(t);
        return { attr: `data-t="${t}"`, on: this.ui.activeSkill === t, img: `/ui/skill/${t}.webp`, name: this.data.magic[t]?.n ?? `Compétence ${t}`,
          sub: `Niveau ${info.level}${info.max ? ' (max)' : ` · ${info.pct.toFixed(1)} %`}`, pct: info.pct,
          tip: `${info.text}\nClic : compétence active · glisser vers F1–F10 : raccourci` };
      });
      const act = this.ui.activeSkill && this.ui.skills.has(this.ui.activeSkill) ? this.ui.skillInfo(this.ui.activeSkill) : null;
      const top = act ? act.text.split('\n').slice(0, 3).map((l, i) => (i ? esc(l) : `<b>${esc(l)}</b>`)).join('<br>')
        : '<small>Clic sur une compétence pour la rendre active (clic droit sur une cible pour la lancer), glisser vers F1–F10 pour un raccourci.</small>';
      body.innerHTML = `<div class="ltop">${top}</div>` + this.listPanel(rows, ['Techniques', 'Magies', 'XP'], ['QuerySkillBtnZ', 'QuerySkillBtnM', 'QuerySkillBtnJ']);
    }
  }

  /** Attaque, défense… calculées comme le serveur (Character.MinAttack etc.) : force + équipement + bonus « + »
   *  (cq_itemaddition) + gemmes Dragon (attaque) et Phénix (attaque magique). */
  combat() {
    const u = this.ui.u ?? {}, items = this.data.items, add = this.data.addition ?? {};
    const r = { amin: u.str ?? 0, amax: u.str ?? 0, def: 0, mat: 0, mdef: 0, dodge: 0 };
    let dragon = 0, phoenix = 0;
    const gem = (g) => { if (g >= 1 && g <= 3) phoenix += 5 * g; else if (g >= 11 && g <= 13) dragon += 5 * (g - 10); };
    for (let pos = 1; pos <= 9; pos++) {
      const it = this.ui.equipped(pos);
      if (!it) continue;
      const t = it.itemtype, d = items[t] ?? {}, sub = Math.floor(t / 1000);
      let key;
      if (Math.floor(t / 100000) === 4 && sub !== 421) key = Math.floor(t / 100000) * 100000 + (t % 1000) + 44000 - (t % 10);
      else if (Math.floor(t / 100000) === 5 && sub !== 500) key = Math.floor(t / 100000) * 100000 + (t % 1000) + 55000 - (t % 10);
      else key = sub * 1000 + (t % 1000) - (t % 10);
      const a = (it.plus && add[`${key}.${it.plus}`]) || [0, 0, 0, 0, 0, 0, 0];
      const shield = sub === 900;
      let amax = (d.amax ?? 0);
      if (pos === 5 && !shield) amax = Math.floor(amax / 2);
      let imin = (d.amin ?? 0) + a[0], imax = amax + a[1];
      if (pos === 5) { imin = Math.floor(imin / 2); imax = Math.floor(imax / 2); }
      r.amin += imin; r.amax += imax;
      r.def += (d.def ?? 0) + (sub === 1050 ? 0 : a[2]);
      r.mat += (d.mat ?? 0) + a[3];
      r.mdef += (d.mdef ?? 0) + a[4];
      r.dodge += (d.dodge ?? 0) + a[5];
      gem(it.gem1); gem(it.gem2);
    }
    r.amin = Math.floor(r.amin * (1 + dragon / 100)); r.amax = Math.floor(r.amax * (1 + dragon / 100));
    r.mat = Math.floor(r.mat * (1 + phoenix / 100));
    return r;
  }

  /** Répartition automatique : complète les caractéristiques jusqu'aux valeurs d'origine de la classe au niveau actuel
   *  (au-delà du niveau 120, on garde les proportions du niveau 120). Le reste éventuel est laissé à répartir. */
  autoAllot() {
    const u = this.ui.u ?? {}, prof = u.profession ?? 0;
    const table = this.data.allot?.[String(prof >= 100 ? 10 : Math.floor(prof / 10))];
    let pts = u.points ?? 0;
    if (!table || !pts) return this.chat?.('Répartition automatique indisponible pour cette classe.', 'sys');
    const lv = Math.max(1, u.level ?? 1), base = table[String(Math.min(lv, 120))] ?? [0, 0, 0, 0];
    const cur = [u.str ?? 0, u.agi ?? 0, u.vit ?? 0, u.spi ?? 0];
    let target = base;
    if (lv > 120) {   // au-delà de la table : on répartit tous les points selon les proportions du niveau 120
      const tot = base.reduce((a, b) => a + b, 0) || 1, all = cur.reduce((a, b) => a + b, 0) + pts;
      target = base.map((b) => Math.floor((b / tot) * all));
    }
    const add = [0, 0, 0, 0];
    for (let i = 0; i < 4 && pts > 0; i++) { add[i] = Math.max(0, Math.min(pts, target[i] - cur[i])); pts -= add[i]; }
    // Reste (personnage réincarné ou au-delà de la table) : réparti selon les proportions de la classe au niveau 120
    // (un Taoïste met surtout en Esprit, un Guerrier en Force et Vitalité…), pas tout sur une seule caractéristique.
    if (pts > 0) {
      const w = table['120'] ?? base, tot = w.reduce((a, b) => a + b, 0) || 1;
      const share = w.map((b) => Math.floor((b / tot) * pts));
      share.forEach((v, i) => { add[i] += v; pts -= v; });
      add[w.indexOf(Math.max(...w))] += pts; pts = 0;
    }
    if (!add.some(Boolean)) return;
    // Paquets de 255 points au plus par caractéristique (un octet chacune).
    const send = () => {
      const c = add.map((v) => Math.min(255, v));
      if (!c.some(Boolean)) return;
      add.forEach((_, i) => { add[i] -= c[i]; });
      this.send(this.P.msgAllot({ str: c[0], agi: c[1], vit: c[2], spi: c[3] }));
      setTimeout(send, 120);
    };
    send();
  }

  /* ---------------- entrepôt */
  openWarehouse(npc) {
    this.wh = { npc: npc.id, mode: 10, cap: 40, items: [], money: this.wh.money, title: 'Entrepôt' };
    this.open('cw-wh');
    this.ui.toggleInventory(true);
    this.queryWarehouse();
    this.send(this.P.msgItem({ id: npc.id, action: this.P.ItemAction.BankQuery }));
  }

  queryWarehouse() {
    if (!this.wh.npc) return;
    this.wh.items = [];
    this.renderWarehouse();
    this.send(this.P.msgPackage({ id: this.wh.npc, mode: this.wh.mode ?? 10, action: 0 }));
  }

  /** Sash (S, M, L) : petit coffre transporté dans l'inventaire (3, 6 ou 12 places), même fenêtre que l'entrepôt. */
  openSash(item) {
    const cap = { 1100003: 3, 1100006: 6, 1100009: 12 }[item.itemtype] ?? 3;
    this.wh = { npc: item.uid, mode: 30, cap, items: [], money: this.wh.money, title: this.ui.itemName(item.itemtype) };
    this.open('cw-wh');
    this.ui.toggleInventory(true);
    this.queryWarehouse();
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
    const w = this.$('cw-wh'), sash = this.wh.mode === 30;
    w.querySelector('.cw-title').textContent = this.wh.title ?? 'Entrepôt';
    w.classList.toggle('sash', sash);
    this.$('wh-grid').innerHTML = Array.from({ length: 40 }, (_, i) => {
      const it = this.wh.items[i];
      if (i >= (this.wh.cap ?? 40)) return '<div class="slot" style="opacity:.25"></div>';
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
      if (it.uid === this.wh.npc) return null;   // le Sash ne se range pas en lui-même
      if (this.wh.items.length >= (this.wh.cap ?? 40)) { this.chat(`${this.wh.title ?? 'Entrepôt'} : plein (${this.wh.cap} places).`, 'err'); return true; }
      this.send(this.P.msgPackage({ id: this.wh.npc, mode: this.wh.mode ?? 10, action: 1, param: it.uid }));
      setTimeout(() => this.queryWarehouse(), 400);
      return true;
    }
    if (this.isOpen('cw-booth') && this.booth.mine) {
      if (this.booth.items.some((x) => x.uid === it.uid)) return null;
      if (peek) return 'mettre en vente sur l\'étal';
      this.booth.pick = it; this.renderBooth(); setTimeout(() => this.$('bo-price')?.focus(), 0); return true;
    }
    if (this.isOpen('cw-embed')) {
      const isGem = Math.floor(it.itemtype / 1000) === 700;
      if (isGem) {
        if (!this.embedTarget()) return null;
        if (peek) return 'choisir cette gemme';
        this.embed.gem = it; this.renderEmbed(); return true;
      }
      if (!equipable(it.itemtype)) return null;
      if (peek) return 'choisir pour le sertissage';
      this.embed = { target: it.uid, gem: null, pos: 0 }; this.renderEmbed(); return true;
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

  /* ---------------- sertissage */
  embedTarget() { return this.embed.target ? this.ui.items.get(this.embed.target) : null; }

  renderEmbed() {
    if (!this.isOpen('cw-embed')) return;
    const t = this.embedTarget(), E = this.embed;
    this.$('em-big').innerHTML = t ? `<img src="/icon/${t.itemtype}.webp" alt="">` : '';
    this.$('em-big').dataset.tip = t ? `${this.ui.itemName(t.itemtype)}${t.plus ? ' +' + t.plus : ''}\n(clic : changer)` : 'Clic sur un équipement de ton inventaire';
    for (const p of [1, 2]) {
      const el = this.$('em-s' + p), g = t ? (p === 1 ? t.gem1 : t.gem2) : 0;
      el.className = 'sock' + (E.pos === p ? ' on' : '') + (t && !g ? ' none' : '');
      const fill = g && g !== 255 ? `<img src="/icon/${700000 + g}.webp" alt="">`
        : E.gem && g === 255 && (E.pos === p || (!E.pos && (p === 1 ? true : t.gem1 !== 255))) ? `<img src="/icon/${E.gem.itemtype}.webp" alt="">` : '';
      el.innerHTML = fill || (!t ? '' : !g ? 'pas de trou' : 'vide');
      if (E.gem && g === 255 && fill) el.classList.add('new');
      el.dataset.tip = !t ? '' : !g ? 'Pas de trou (ArtisanOu, Bird Island)' : g === 255 ? 'Trou vide' : this.ui.itemName(700000 + g);
    }
    this.$('em-hint').textContent = !t ? '1) Clic sur un équipement de ton inventaire.'
      : !E.gem ? '2) Clic sur une gemme de ton inventaire, ou sur un trou pour retirer sa gemme.' : `Gemme : ${this.ui.itemName(E.gem.itemtype)}`;
    this.ui.renderInventory();
  }

  /** Liste des équipements portés avec leurs trous et le coût du prochain (règles de la commande serveur /trou). */
  renderSock() {
    if (!this.isOpen('cw-sock')) return;
    const bag = [...this.ui.items.values()].filter((i) => i.position === 0);
    const count = (t) => bag.filter((i) => i.itemtype === t).reduce((n, i) => n + Math.max(1, i.stack || 1), 0);
    const db = count(1088000), tough = count(1200005), star = count(1200006);
    const rows = [];
    for (const [pos, name] of Object.entries(SLOT_NAMES)) {
      const it = this.ui.equipped(Number(pos));
      if (!it || Number(pos) > 9) continue;
      const which = !it.gem1 ? 1 : !it.gem2 ? 2 : 0, weapon = Number(pos) === 4 || (Number(pos) === 5 && slotFor(it.itemtype) === 4);
      const cost = !which ? 'deux trous' : weapon ? `${which === 1 ? 1 : 5} DragonBall${which === 1 ? '' : 's'}`
        : which === 1 ? '1 Tough Drill ou 12 DragonBalls' : '7 Star Drills ou 25 DragonBalls';
      rows.push(`<div class="row"><img src="/icon/${it.itemtype}.webp" alt=""><div class="nm">${this.ui.itemName(it.itemtype)}<br><small>${name} · ${[it.gem1, it.gem2].filter(Boolean).length} trou(s) · ${which ? `trou n°${which} : ${cost}` : cost}</small></div>`
        + (which ? `<button data-sock="${pos}">Percer</button>` : '') + '</div>');
    }
    this.$('sock-list').innerHTML = rows.join('') || '<div class="row">Aucun équipement porté.</div>';
    this.$('sock-stock').textContent = `Dans ton sac : ${db} DragonBall(s) · ${tough} Tough Drill · ${star} Star Drill(s)`;
  }

  /* ---------------- étal */
  /** Réponse du serveur à l'ouverture de son étal (MsgAction BoothSpawn). */
  onBoothSpawn(id) {
    this.booth = { id, mine: true, items: [], page: 0, pick: null };
    this.open('cw-booth'); this.renderBooth(); this.ui.toggleInventory(true);
    this.chat('Étal ouvert : clique sur un objet de ton inventaire, fixe son prix et mets-le en vente.', 'sys');
  }

  /** Clic sur l'étal d'un autre joueur. */
  openBooth(npc) {
    if (this.booth.mine) return this.chat('Ferme d\'abord ton propre étal.', 'err');
    this.booth = { id: npc.id, mine: false, items: [], page: 0, pick: null, name: npc.name };
    this.open('cw-booth'); this.queryBooth();
  }

  queryBooth() {
    this.booth.items = []; this.renderBooth();
    this.send(this.P.msgItem({ id: this.booth.id, action: this.P.ItemAction.BoothQuery }));
  }

  /** Objet d'un étal (MsgItemInfoEx), objet mis en vente ou retiré (MsgItem 22 / 23 / 29). */
  onBoothItem(p) {
    const B = this.booth;
    if (!B.id || B.mine || p.booth !== B.id) return;
    B.items = B.items.filter((x) => x.uid !== p.uid).concat([{ uid: p.uid, itemtype: p.itemtype, plus: p.plus, price: p.price, cps: p.mode === 3, gem1: p.gem1, gem2: p.gem2 }]);
    this.renderBooth();
  }

  onBoothAction(p) {
    const B = this.booth, A = this.P.ItemAction;
    if (!B.id) return;
    if ((p.action === A.BoothSell || p.action === A.BoothSellPoints) && B.mine) {
      const it = this.ui.items.get(p.id) ?? B.pending;
      B.items = B.items.filter((x) => x.uid !== p.id).concat([{ uid: p.id, itemtype: it?.itemtype, plus: it?.plus, price: p.command, cps: p.action === A.BoothSellPoints }]);
      B.pending = null;
    }
    if (p.action === A.BoothRemove) B.items = B.items.filter((x) => x.uid !== p.id);
    this.renderBooth();
  }

  renderBooth() {
    if (!this.isOpen('cw-booth')) return;
    const B = this.booth, pos = [[32, 43, 122, 41, 133, 62], [223, 43, 317, 41, 328, 62], [32, 100, 122, 99, 133, 118], [223, 99, 317, 99, 328, 118], [32, 157, 122, 157, 133, 174], [223, 155, 317, 155, 328, 174]];
    this.$('bo-title').textContent = B.mine ? '' : `Étal de ${B.name ?? ''}`;
    const page = B.items.slice(B.page * 6, B.page * 6 + 6);
    this.$('bo-grid').innerHTML = page.map((x, i) => {
      const [ix, iy, px, py, bx, by] = pos[i];
      const name = this.ui.itemName(x.itemtype) + (x.plus ? ` +${x.plus}` : '');
      return `<div class="it" style="left:${ix}px;top:${iy}px" data-tip="${name}"><img src="/icon/${x.itemtype}.webp" alt=""></div>
        <div class="pr ${x.cps ? 'cp' : ''}" style="left:${px}px;top:${py}px">${x.price.toLocaleString('fr-FR')} ${x.cps ? 'CPs' : '💰'}</div>
        <button class="ac" style="left:${bx}px;top:${by}px" ${B.mine ? `data-back="${x.uid}">Retirer` : `data-buy="${x.uid}">Acheter`}</button>`;
    }).join('') + (!B.items.length ? `<div style="position:absolute;left:30px;top:100px;color:#9fb8c6">${B.mine ? 'Rien en vente pour l\'instant.' : 'Cet étal est vide.'}</div>` : '');
    this.$('bo-sell').innerHTML = B.mine ? (B.pick
      ? `<img src="/icon/${B.pick.itemtype}.webp" style="width:22px;height:22px" alt=""><span>${this.ui.itemName(B.pick.itemtype)}</span> Prix <input id="bo-price" type="number" min="1" inputmode="numeric">
         <select id="bo-cur"><option value="silver">argent</option><option value="cp">CPs</option></select><button data-a="put">Mettre en vente</button>`
      : '<span>Clique sur un objet de ton inventaire pour le mettre en vente.</span>') : '';
    this.$('bo-foot').innerHTML = B.mine ? '<button data-a="leave">Fermer l\'étal</button>' : '<button data-a="refresh">Actualiser</button>';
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
