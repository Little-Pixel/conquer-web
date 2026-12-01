import { parseRelation } from './relations.js';
// Conquer 5187 packet builders / parsers (plaintext; the bridge handles crypto).
export const T = {
  MsgRegister: 1001, MsgTalk: 1004, MsgUserInfo: 1006, MsgItemInfo: 1008, MsgItem: 1009, MsgInteract: 1022, MsgData: 1033,
  MsgAllot: 1024, MsgMapItem: 1101, MsgPackage: 1102, MsgDataArray: 2036, MsgMagicInfo: 1103, MsgMagicEffect: 1105, MsgNpcInfoEx: 1109, MsgNpcInfo: 2030, MsgNpc: 2031, MsgTaskDialog: 2032, MsgWalk: 10005,
  MsgAction: 10010, MsgPlayer: 10014, MsgUserAttrib: 10017,
  MsgFriend: 1019, MsgTeam: 1023, MsgTeamMember: 1026, MsgTrade: 1056,
  MsgName: 1015, MsgSynAttr: 1106, MsgSyndicate: 1107, MsgSynMemberList: 2102, MsgQuiz: 2068,
  MsgWeaponSkill: 1025, MsgFlushExp: 1104, MsgItemInfoEx: 1108,
};

export const Action = {
  LoginSpawn: 74, LoginInventory: 75, LoginRelationships: 76, LoginProficiencies: 77,
  LoginSpells: 78, LoginGuild: 97, LoginComplete: 132,
  PkMode: 96, MapPortal: 85, MapTeleport: 86, CharacterRevive: 94, Kickback: 108, RemoveEntity: 135, MapJump: 137, CharacterDead: 145,
  BoothSpawn: 111, BoothLeave: 114,
};

export const Interact = { Attack: 2, Kill: 14, MagicAttack: 24, Shoot: 28 };
export const ItemAction = { ShopPurchase: 1, ShopSell: 2, InventoryRemove: 3, InventoryEquip: 4, EquipmentWear: 5, EquipmentRemove: 6,
  BankQuery: 9, BankDeposit: 10, BankWithdraw: 11, Repair: 14, RepairAll: 15, Improve: 19, LevelUp: 20,
  BoothQuery: 21, BoothSell: 22, BoothRemove: 23, BoothPurchase: 24, BoothSellPoints: 29 };
export const Dialog = { Dialog: 1, Option: 2, Input: 3, Avatar: 4, Finish: 100, Answer: 101 };
export const Attr = { Hp: 0, MaxHp: 1, Mp: 2, MaxMp: 3, Money: 4, Exp: 5, PkPoints: 6, Stamina: 8, Points: 10, Level: 12, Spirit: 13, Vitality: 14, Strength: 15, Agility: 16, HeavensBlessing: 17, Mesh: 11, StatusFlag: 25, XpCircle: 27, Cps: 29, VipLevel: 39 };

const enc = new TextEncoder();
const dec = new TextDecoder('latin1');

export function packet(type, length) {
  const buf = new ArrayBuffer(length);
  const v = new DataView(buf);
  v.setUint16(0, length, true);
  v.setUint16(2, type, true);
  return { buf, v, u8: new Uint8Array(buf) };
}

function fixed(u8, off, len, text) {
  const b = enc.encode(text).subarray(0, len);
  u8.set(b, off);
}

export function msgRegister({ account, name, body, profession }) {
  const p = packet(T.MsgRegister, 60);
  fixed(p.u8, 4, 16, account);
  fixed(p.u8, 20, 16, name);
  p.v.setUint16(52, body, true);
  p.v.setUint16(54, profession, true);
  return p.buf; // token (offset 56) is filled by the bridge
}

export function msgAction({ id = 0, command = 0, argument = 0, action, direction = 0, x = 0, y = 0, map = 0 }) {
  const p = packet(T.MsgAction, 36);
  p.v.setUint32(4, id, true);
  p.v.setUint32(8, command >>> 0, true);
  p.v.setUint32(12, argument >>> 0, true);
  p.v.setUint32(16, (performance.now() | 0) >>> 0, true);
  p.v.setUint16(20, action, true);
  p.v.setUint16(22, direction, true);
  p.v.setUint16(24, x, true);
  p.v.setUint16(26, y, true);
  p.v.setUint32(28, map, true);
  return p.buf;
}

export function msgTalk({ id, mesh, sender, recipient = 'ALLUSERS', message, channel = 2000 }) {
  const strs = [sender, recipient, '', message].map((x) => enc.encode(x).subarray(0, 250));
  const len = 25 + strs.reduce((n, b) => n + 1 + b.length, 0);
  const p = packet(T.MsgTalk, len);
  p.v.setUint32(4, 0xffffff, true);
  p.v.setUint16(8, channel, true);
  p.v.setUint32(12, id, true);
  p.v.setUint32(20, mesh, true);
  let o = 24;
  p.u8[o++] = strs.length;
  for (const b of strs) { p.u8[o++] = b.length; p.u8.set(b, o); o += b.length; }
  return p.buf;
}

const rotl16 = (v, n) => ((v << n) | (v >>> (16 - n))) & 0xffff;
const rotr16 = (v, n) => ((v >>> n) | (v << (16 - n))) & 0xffff;
const rotl32 = (v, n) => ((v << n) | (v >>> (32 - n))) >>> 0;

/** MsgInteract. Magic attacks are obfuscated exactly as the 5187 client does (inverse of the server). */
export function msgInteract({ sender, target = 0, x = 0, y = 0, action, magic = 0 }) {
  const p = packet(T.MsgInteract, 32);
  p.v.setInt32(4, performance.now() | 0, true);
  p.v.setUint32(8, sender, true);
  if (action === Interact.MagicAttack) {
    const id = sender >>> 0;
    let m = (magic + 0xeb42) & 0xffff;
    m = rotr16(m, 3) ^ (id & 0xffff) ^ 0x915d;
    const t = rotl32(((((target + 0x746f4ae6) >>> 0) ^ 0x5f2d2463 ^ id) >>> 0), 13);
    let xx = (x + 0x22ee) & 0xffff; xx = rotr16(xx, 1) ^ (id & 0xffff) ^ 0x2ed6;
    let yy = (y + 0x8922) & 0xffff; yy = rotr16(yy, 5) ^ (id & 0xffff) ^ 0xb99b;
    p.v.setUint32(12, t, true);
    p.v.setUint16(16, xx & 0xffff, true);
    p.v.setUint16(18, yy & 0xffff, true);
    p.v.setUint32(24, m & 0xffff, true);
  } else {
    p.v.setUint32(12, target, true);
    p.v.setUint16(16, x, true);
    p.v.setUint16(18, y, true);
  }
  p.v.setUint32(20, action, true);
  return p.buf;
}


/* ---- multijoueur : équipe, échange, amis */
export const Team = { Create: 0, RequestJoin: 1, Leave: 2, AcceptInvite: 3, RequestInvite: 4, AcceptJoin: 5, Dismiss: 6, Kick: 7 };
export const Trade = { Apply: 1, Quit: 2, Open: 3, Success: 4, Fail: 5, AddItem: 6, AddMoney: 7, ShowMoney: 8, Accept: 10, AddItemFail: 11, ShowCps: 12, AddCps: 13, Timeout: 17 };
export const Friend = { Request: 10, New: 11, Online: 12, Offline: 13, Remove: 14, Add: 15, EnemyOnline: 16, EnemyOffline: 17, RemoveEnemy: 18, AddEnemy: 19 };

export function msgTeam({ action, id = 0 }) {
  const p = packet(T.MsgTeam, 12);
  p.v.setUint32(4, action, true); p.v.setUint32(8, id, true);
  return p.buf;
}
export function msgTrade({ action, data = 0 }) {
  const p = packet(T.MsgTrade, 12);
  p.v.setUint32(4, data, true); p.v.setUint32(8, action, true);
  return p.buf;
}
export function msgFriend({ action, id, name = '' }) {
  const p = packet(T.MsgFriend, 36);
  p.v.setUint32(4, id, true); p.u8[8] = action;
  p.u8.set(enc.encode(name).subarray(0, 15), 20);
  return p.buf;
}
const fixedStr = (u8, o, n) => new TextDecoder('latin1').decode(u8.subarray(o, o + n)).replace(/\0.*$/s, '');


/* ---- guildes */
export const Syn = { Join: 1, Invite: 2, Quit: 3, Query: 6, Ally: 7, Unally: 8, Enemy: 9, Unenemy: 10, Donate: 11, Refresh: 12, Disband: 19, DonateCps: 20, Bulletin: 27, Promote: 28, Discharge: 30, PromoList: 37 };
const strList = (list) => { const bs = list.map((x) => enc.encode(x).subarray(0, 250)); return { bs, n: 1 + bs.reduce((k, b) => k + 1 + b.length, 0) }; };
const putStrs = (u8, o, bs) => { u8[o++] = bs.length; for (const b of bs) { u8[o++] = b.length; u8.set(b, o); o += b.length; } };
export function msgSyndicate({ mode, id = 0, strings = [] }) {
  const { bs, n } = strList(strings);
  const p = packet(T.MsgSyndicate, 24 + n);
  p.v.setUint32(4, mode, true); p.v.setUint32(8, id, true);
  putStrs(p.u8, 24, bs);
  return p.buf;
}
export function msgName({ id, action, strings = [] }) {
  const { bs, n } = strList(strings);
  const p = packet(T.MsgName, 9 + n);
  p.v.setUint32(4, id, true); p.u8[8] = action;
  putStrs(p.u8, 9, bs);
  return p.buf;
}
export function msgGemEmbed({ user, item, gem, pos, action = 0 }) {
  const p = packet(1027, 20);
  p.v.setUint32(4, user, true); p.v.setUint32(8, item, true); p.v.setUint32(12, gem, true);
  p.v.setUint16(16, pos, true); p.v.setUint16(18, action, true);
  return p.buf;
}
export function msgQuiz({ action, p1 = 0, p2 = 0 }) {
  const p = packet(T.MsgQuiz, 25);
  p.v.setUint16(4, action, true); p.v.setUint16(6, p1, true); p.v.setUint16(8, p2, true);
  return p.buf;
}
export function msgSynMembers(index = 0) {
  const p = packet(T.MsgSynMemberList, 16);
  p.v.setUint32(8, index, true);
  return p.buf;
}

export function msgNpc(id) {
  const p = packet(T.MsgNpc, 16);
  p.v.setUint32(4, id, true);
  return p.buf;
}

export function msgDialogAnswer({ option, text = '' }) {
  const b = enc.encode(text).subarray(0, 120);
  const p = packet(T.MsgTaskDialog, 14 + b.length);
  p.u8[10] = option;
  p.u8[11] = Dialog.Answer;
  p.u8[12] = 1; p.u8[13] = b.length; p.u8.set(b, 14);
  return p.buf;
}

/** Réponse générique (boîte de message du serveur : interaction 6 ; saisie de texte : 102). */
export function msgTaskDialog({ task = 0, data = 0, option = 0, interaction, text = '' }) {
  const b = enc.encode(text).subarray(0, 120);
  const p = packet(T.MsgTaskDialog, 14 + b.length);
  p.v.setUint32(4, task, true); p.v.setUint16(8, data, true);
  p.u8[10] = option; p.u8[11] = interaction;
  p.u8[12] = 1; p.u8[13] = b.length; p.u8.set(b, 14);
  return p.buf;
}

export function msgItem({ id, command = 0, action, argument = 0 }) {
  const p = packet(T.MsgItem, 28);
  p.v.setUint32(4, id, true);
  p.v.setUint32(8, command, true);
  p.v.setUint32(12, action, true);
  p.v.setUint32(16, performance.now() | 0, true);
  p.v.setUint32(20, argument, true);
  return p.buf;
}

export function msgMapItem({ id, x, y, mode = 3 }) {
  const p = packet(T.MsgMapItem, 20);
  p.v.setUint32(4, id, true);
  p.v.setUint16(12, x, true);
  p.v.setUint16(14, y, true);
  p.v.setUint16(18, mode, true);
  return p.buf;
}

export function msgItemEx({ id, command, action, argument = 0 }) {
  const p = packet(T.MsgItem, 28);
  p.v.setUint32(4, id, true);
  p.v.setUint32(8, command, true);
  p.v.setUint32(12, action, true);
  p.v.setUint32(16, performance.now() | 0, true);
  p.v.setUint32(20, argument, true);
  return p.buf;
}

// Répartition d'un point de caractéristique (le serveur en traite un par champ non nul).
export function msgAllot({ str = 0, agi = 0, vit = 0, spi = 0 }) {
  const p = packet(T.MsgAllot, 8);
  p.u8[4] = str; p.u8[5] = agi; p.u8[6] = vit; p.u8[7] = spi;
  return p.buf;
}

// Entrepôt : action 0 = liste, 1 = déposer (param = objet), 2 = retirer ; mode 10 = entrepôt de PNJ.
export function msgPackage({ id, action = 0, mode = 10, param = 0 }) {
  const p = packet(T.MsgPackage, 16);
  p.v.setUint32(4, id, true);
  p.u8[8] = action; p.u8[9] = mode;
  p.v.setUint32(12, param, true);
  return p.buf;
}

// Forge : mode 0 = composition (objet cible puis matériaux).
export function msgDataArray({ mode = 0, items }) {
  const p = packet(T.MsgDataArray, 8 + items.length * 4);
  p.u8[4] = mode; p.u8[5] = items.length;
  items.forEach((id, i) => p.v.setUint32(8 + i * 4, id, true));
  return p.buf;
}

export function msgWalk({ id, direction, mode }) {
  const p = packet(T.MsgWalk, 16);
  p.v.setUint32(4, direction, true);
  p.v.setUint32(8, id, true);
  p.u8[12] = mode;
  return p.buf;
}

/** Name list at the very end of MsgPlayer: [count][len][name][len][family]. */
function trailingNames(u8, from) {
  for (let o = u8.length - 3; o >= from; o--) {
    if (u8[o] !== 2) continue;
    const n = u8[o + 1], f = o + 2 + n;
    if (f < u8.length && f + 1 + u8[f] === u8.length) return [dec.decode(u8.subarray(o + 2, f)), dec.decode(u8.subarray(f + 1))];
  }
  return ['', ''];
}

function strings(u8, off) {
  const n = u8[off++], out = [];
  for (let i = 0; i < n; i++) {
    const l = u8[off++];
    out.push(dec.decode(u8.subarray(off, off + l)));
    off += l;
  }
  return out;
}

export function parse(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  const type = v.getUint16(2, true);
  switch (type) {
    case T.MsgName:
      return { type, id: v.getUint32(4, true), action: u8[8], strings: strings(u8, 9) };
    case T.MsgSyndicate:
      return { type, mode: v.getUint32(4, true), id: v.getUint32(8, true), strings: u8.length > 25 ? strings(u8, 24) : [] };
    case T.MsgSynAttr:
      return { type, id: v.getUint32(4, true), donation: v.getInt32(8, true), funds: Number(v.getBigInt64(12, true)), cps: v.getUint32(20, true),
        members: v.getInt32(24, true), rank: v.getUint32(28, true), leader: fixedStr(u8, 32, 16), level: u8.length > 60 ? u8[60] : 0 };
    case T.MsgSynMemberList: {
      const members = [];
      for (let i = 0, o = 16; i < v.getInt32(12, true) && o + 48 <= u8.length; i++, o += 48)
        members.push({ name: fixedStr(u8, o, 16), level: v.getInt32(o + 24, true), rank: v.getUint32(o + 28, true), donation: v.getInt32(o + 36, true), online: v.getInt32(o + 40, true) === 1 });
      return { type, index: v.getInt32(8, true), members };
    }
    case T.MsgQuiz: {
      const prm = Array.from({ length: 7 }, (_, i) => v.getUint16(6 + i * 2, true));
      const q = { type, action: v.getUint16(4, true), p: prm, strings: [], scores: [] };
      if (q.action === 5) {   // fin : classement
        const n = u8.length >= 24 ? v.getInt32(20, true) : 0;
        for (let i = 0, o = 24; i < n && o + 20 <= u8.length; i++, o += 20) q.scores.push({ name: fixedStr(u8, o, 16), score: v.getUint16(o + 16, true), time: v.getUint16(o + 18, true) });
      } else if (u8.length > 25) q.strings = strings(u8, 24);
      return q;
    }
    case T.MsgTeam:
      return { type, action: v.getUint32(4, true), id: v.getUint32(8, true) };
    case T.MsgTeamMember: {
      const members = [];
      for (let i = 0, o = 8; i < u8[5] && o + 28 <= u8.length; i++, o += 28)
        members.push({ name: fixedStr(u8, o, 16), id: v.getUint32(o + 16, true), look: v.getUint32(o + 20, true), maxHp: v.getUint16(o + 24, true), hp: v.getUint16(o + 26, true) });
      return { type, action: u8[4], members };
    }
    case T.MsgTrade:
      return { type, data: v.getUint32(4, true), action: v.getUint32(8, true) };
    case T.MsgFriend:
      return { type, id: v.getUint32(4, true), action: u8[8], online: !!u8[9], name: fixedStr(u8, 20, 16) };
    case T.MsgTalk: {
      const s = strings(u8, 24);
      return { type, channel: v.getUint16(8, true), sender: s[0], recipient: s[1], message: s[3] ?? '' };
    }
    case T.MsgUserInfo: {
      const s = strings(u8, 89);
      return {
        type, id: v.getUint32(4, true), mesh: v.getUint32(8, true), hair: v.getUint16(12, true),
        silver: v.getUint32(14, true), cps: v.getUint32(18, true), exp: Number(v.getBigUint64(22, true)),
        str: v.getUint16(50, true), agi: v.getUint16(52, true), vit: v.getUint16(54, true), spi: v.getUint16(56, true),
        points: v.getUint16(58, true), pk: v.getInt16(64, true),
        hp: v.getUint16(60, true), mp: v.getUint16(62, true), level: u8[66], profession: u8[67], reborn: u8[69],
        name: s[0], spouse: s[1],
      };
    }
    case T.MsgAction:
      return {
        type, id: v.getUint32(4, true), command: v.getUint32(8, true), argument: v.getUint32(12, true),
        action: v.getUint16(20, true), direction: v.getUint16(22, true),
        x: v.getUint16(24, true), y: v.getUint16(26, true), map: v.getUint32(28, true),
      };
    case T.MsgPlayer: {
      const [name] = trailingNames(u8, 80);
      return {
        type, mesh: v.getUint32(4, true), id: v.getUint32(8, true),
        helmet: v.getUint32(30, true), garment: v.getUint32(34, true), armor: v.getUint32(38, true),
        right: v.getUint32(42, true), left: v.getUint32(46, true),
        monsterLife: v.getUint16(58, true), monsterLevel: v.getUint16(60, true), hair: v.getUint16(62, true),
        x: v.getUint16(64, true), y: v.getUint16(66, true), direction: u8[68] % 8, pose: u8[69], name,
        status: Number(v.getBigUint64(22, true)),
        synId: v.getUint32(12, true), synRank: v.getUint16(16, true), mount: v.getUint32(50, true),
        flower: u8.length >= 95 ? v.getUint32(91, true) : 0, nobility: u8.length >= 99 ? v.getUint32(95, true) : 0,
        armorColor: u8.length >= 101 ? v.getUint16(99, true) : 0, helmetColor: u8.length >= 105 ? v.getUint16(103, true) : 0,
      };
    }
    case T.MsgNpcInfo: {
      const s = u8.length > 21 ? strings(u8, 20) : [];
      return { type, id: v.getUint32(4, true), x: v.getUint16(8, true), y: v.getUint16(10, true),
        lookface: v.getUint16(12, true), npcType: v.getUint16(14, true), name: s[0] ?? '' };
    }
    case T.MsgNpcInfoEx: {
      const s = u8.length > 27 ? strings(u8, 26) : [];
      return { type, id: v.getUint32(4, true), x: v.getUint16(16, true), y: v.getUint16(18, true),
        lookface: v.getUint16(20, true), npcType: v.getUint16(22, true), name: s[0] ?? '',
        maxLife: v.getUint32(8, true), life: v.getUint32(12, true) };
    }
    case T.MsgWalk:
      return { type, direction: v.getUint32(4, true) % 8, id: v.getUint32(8, true), mode: u8[12] };
    case T.MsgItemInfo:
      return { type, uid: v.getUint32(4, true), itemtype: v.getUint32(8, true), amount: v.getUint16(12, true),
        amountLimit: v.getUint16(14, true), mode: v.getUint16(16, true), position: v.getUint16(18, true), plus: u8[28],
        gem1: u8[24], gem2: u8[25], color: u8.length >= 44 ? v.getInt32(40, true) : 0,
        bless: u8[29], bound: u8[30], enchant: u8[31], compose: u8.length >= 48 ? v.getUint32(44, true) : 0,
        stack: u8.length >= 50 ? v.getUint16(48, true) : 0 };
    case T.MsgItemInfoEx:   // objet d'un étal de joueur
      return { type, uid: v.getUint32(4, true), booth: v.getUint32(8, true), price: v.getUint32(12, true), itemtype: v.getUint32(16, true),
        amount: v.getUint16(20, true), amountLimit: v.getUint16(22, true), mode: v.getUint16(24, true), gem1: u8[32], gem2: u8[33],
        plus: u8[36], bless: u8[37], enchant: u8[38] };
    case T.MsgPackage: {
      const items = [];
      if (u8.length >= 16 && u8[8] === 0) {
        const n = v.getUint32(12, true);
        for (let i = 0; i < n && 16 + i * 36 + 36 <= u8.length; i++) {
          const o = 16 + i * 36;
          items.push({ uid: v.getUint32(o, true), itemtype: v.getUint32(o + 4, true), plus: u8[o + 13] });
        }
      }
      return { type, id: v.getUint32(4, true), action: u8[8], mode: u8[9], items };
    }
    case T.MsgItem:
      return { type, id: v.getUint32(4, true), command: v.getUint32(8, true), action: v.getUint32(12, true), argument: v.getUint32(20, true) };
    case T.MsgInteract:
      return { type, sender: v.getUint32(8, true), target: v.getUint32(12, true), x: v.getUint16(16, true), y: v.getUint16(18, true),
        action: v.getUint32(20, true), data: v.getInt32(24, true), command: v.getInt32(28, true) };
    case T.MsgMagicEffect: {
      const n = v.getUint32(16, true), targets = [];
      for (let i = 0; i < n && 20 + i * 12 + 12 <= u8.length; i++)
        targets.push({ id: v.getUint32(20 + i * 12, true), damage: v.getInt32(24 + i * 12, true) });
      return { type, attacker: v.getUint32(4, true), x: v.getUint16(8, true), y: v.getUint16(10, true), magic: v.getUint16(12, true), level: v.getUint16(14, true), targets };
    }
    case T.MsgMapItem:
      return { type, id: v.getUint32(4, true), itemtype: v.getUint32(8, true), x: v.getUint16(12, true), y: v.getUint16(14, true), mode: v.getUint16(18, true) };
    case T.MsgMagicInfo:
      return { type, exp: v.getUint32(4, true), magic: v.getUint16(8, true), level: v.getUint16(10, true) };
    case T.MsgWeaponSkill:   // maîtrise d'une arme (sous-type 410, 500…)
      return { type, id: v.getUint32(4, true), level: v.getUint32(8, true), exp: v.getUint32(12, true) };
    case T.MsgFlushExp:      // expérience d'une maîtrise (mode 0) ou d'une compétence (1, 2)
      return { type, exp: v.getUint32(4, true), id: v.getUint16(8, true), mode: v.getUint16(10, true) };
    case T.MsgUserAttrib: {
      const n = v.getInt32(8, true), attrs = [];
      for (let i = 0; i < n && 12 + i * 12 + 12 <= u8.length; i++)
        attrs.push([v.getUint32(12 + i * 12, true), Number(v.getBigUint64(16 + i * 12, true))]);
      return { type, id: v.getUint32(4, true), attrs };
    }
    case T.MsgTaskDialog: {
      const s = u8.length > 13 ? strings(u8, 12) : [];
      return { type, task: v.getUint32(4, true), data: v.getUint16(8, true), option: u8[10], interaction: u8[11], text: s[0] ?? '' };
    }
    case 1312: case 1150: case 1151: case 2065: case 2066: case 2067: case 2071:   // clans, fleurs, maîtres (relations.js)
      return parseRelation(type, v, u8) ?? { type };
    case 2064:   // MsgPeerage (noblesse) : décodé par buffs.js
      return { type, raw: u8 };
    default:
      return { type };
  }
}

export const PROFESSIONS = { 10: 'Trojan', 20: 'Warrior', 40: 'Archer', 50: 'Ninja', 60: 'Monk', 70: 'Pirate', 100: 'Taoist' };
export function professionName(id) {
  if (id >= 130 && id < 140) return 'Water Taoist';
  if (id >= 140 && id < 150) return 'Fire Taoist';
  if (id >= 100 && id < 130) return 'Taoist';
  return PROFESSIONS[Math.floor(id / 10) * 10] ?? `Classe ${id}`;
}
/** Classe + étoiles de renaissance (1 ou 2). */
export const classLabel = (u) => `${u.className ?? ''}${u.reborn ? ` ${'★'.repeat(u.reborn)}` : ''}`;
