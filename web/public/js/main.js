import * as THREE from '../vendor/three.module.js';
import { Connection, signup } from './net.js';
import { XpBar } from './xpbar.js';
import { CreateScreen } from './create.js';
import { T, Action, Interact, ItemAction, Attr, msgAction, msgRegister, msgTalk, msgWalk, msgInteract, msgNpc, msgDialogAnswer, msgTaskDialog, msgItem, msgItemEx, msgMapItem, professionName } from './packets.js';
import { prefs } from './prefs.js';
import { UI } from './ui.js';
import { AdminPanel } from './admin.js';
import { ClassicBar } from './classic.js';
import { Windows } from './windows.js';
import { Effects } from './effects.js';
import { AutoHunt } from './autohunt.js';
import { Touch } from './touch.js';
import { Social } from './social.js';
import { Guild, rankName } from './guild.js';
import { Relations } from './relations.js';
import { Events } from './events.js';
import { Guide } from './guide.js';
import { Quiz } from './quiz.js';
import { Buffs, parsePeerage, nobleTitle, flowerTitle } from './buffs.js';
import * as P from './packets.js';
import { Sound } from './sound.js';
import { MapView } from './mapview.js';
import { Actor, ACT, DX, DY, dirTo, dirToward, dirExact, makeLabel } from './actor.js';
import { findPath } from './path.js';
import { BossBar } from './bossbar.js';

const $ = (id) => document.getElementById(id);
const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
const VIEW_RANGE = 22;

/* ------------------------------------------------------------------ rendering */
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
const camera = new THREE.OrthographicCamera(0, 1, 0, -1, 0.1, 5000);
camera.position.z = 2000;
const mapView = window.__mapView = new MapView(scene);
window.__debug = { castSkill: (...a) => castSkill(...a), attack: (...a) => attack(...a), walkTo: (c) => walkTo(c), travel: (c) => travel(c), killOrb: (m) => killOrb(m), fx: (n, o) => effects.play(n, anchorOf(state.hero), o) };   // outils de test
const effects = window.__effects = new Effects(scene);
let zoom = 1;
let view = { left: 0, right: 1, top: 0, bottom: 1 };

const resize = () => renderer.setSize(innerWidth, innerHeight, false);
addEventListener('resize', resize);
resize();
canvas.addEventListener('wheel', (e) => { zoom = Math.min(2, Math.max(0.5, zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1))); }, { passive: true });

/* ------------------------------------------------------------------ state */
const state = window.__state = {
  conn: null, user: null, hero: null, catalogs: null, mapId: 0,
  entities: new Map(), equip: {}, account: '', password: '', portalLock: false,
};
const project = (x, y) => (mapView.data ? mapView.project(x, y) : [0, 0]);
const sound = new Sound();
state.ground = new Map();       // ground items: id -> {itemtype, x, y, mesh}
const groundGeo = new THREE.PlaneGeometry(1, 1);
const groundTex = new Map();
function groundTexture(type) {
  if (!groundTex.has(type)) {
    // Bande d'images carrées côte à côte (DragonBall, Météore : 9 images qui scintillent).
    const t = new THREE.TextureLoader().load(`/mapicon/${type}.webp`, (tx) => {
      const n = Math.max(1, Math.round(tx.image.width / tx.image.height));
      tx.userData.frames = n; tx.repeat.set(1 / n, 1); tx.wrapS = THREE.RepeatWrapping; tx.needsUpdate = true;
    });
    t.colorSpace = THREE.SRGBColorSpace;
    groundTex.set(type, t);
  }
  return groundTex.get(type);
}
function animateGround(now) {
  for (const t of groundTex.values()) {
    const n = t.userData.frames;
    if (n > 1) t.offset.x = Math.floor(now / 110) % n / n;
  }
}
/** Son de l'objet qui tombe au sol (le client d'origine en a un par sorte d'objet). */
function dropSound(type) {
  const k = Math.floor(type / 1000);
  const f = type === 1088000 ? 'ball1' : type === 1088001 ? 'ball2' : k === 700 ? 'dropgem'
    : [1000, 1001, 1002, 1050, 1051].includes(k) ? 'dropmedicine' : k === 725 ? 'dropbook'
    : (type >= 110000 && type < 1000000) || (type >= 2000000 && type < 3000000) ? 'dropequip' : 'dropitem';
  sound.play(`sound/${f}.wav`, 0.5);
}
function addGroundItem(p) {
  removeGroundItem(p.id);
  const mesh = new THREE.Mesh(groundGeo, new THREE.MeshBasicMaterial({ map: groundTexture(p.itemtype), transparent: true, depthTest: false }));
  const [x, y] = project(p.x, p.y);
  mesh.position.set(x, -y, 0);
  mesh.scale.set(48, 48, 1);
  mesh.renderOrder = (p.x + p.y) * 10 + 1;
  scene.add(mesh);
  const name = state.data?.items[p.itemtype]?.n;
  const label = name ? makeLabel(name, '#ffe9a8') : null;
  if (label) { label.position.set(x, -y + 22, 0); label.scale.set(0.85, 0.85, 1); scene.add(label); }
  state.ground.set(p.id, { ...p, mesh, label, born: performance.now() });
  const h = state.hero?.cell;
  // Son à la première apparition d'un objet (pas quand on revient près d'un objet déjà vu).
  state.groundSeen ??= new Set();
  if (!state.groundSeen.has(p.id) && h && Math.max(Math.abs(p.x - h[0]), Math.abs(p.y - h[1])) <= 12) dropSound(p.itemtype);
  state.groundSeen.add(p.id);
  if (state.groundSeen.size > 2000) state.groundSeen.clear();
}
function removeGroundItem(id) {
  const g = state.ground.get(id);
  if (!g) return;
  scene.remove(g.mesh); g.mesh.material.dispose();
  if (g.label) { scene.remove(g.label); g.label.material.map?.dispose(); g.label.material.dispose(); }
  state.ground.delete(id);
}
/** Le serveur n'envoie la disparition d'un objet qu'aux joueurs à portée d'écran : on oublie ceux qui sont hors de vue
 *  (il les renverra si on revient) et ceux posés depuis plus longtemps que leur durée de vie maximale. */
function pruneGround(now) {
  const h = state.hero?.cell; if (!h) return;
  for (const [id, g] of state.ground)
    if (Math.max(Math.abs(g.x - h[0]), Math.abs(g.y - h[1])) > 18 || now - g.born > 100000) removeGroundItem(id);
}
function clearGround() { for (const id of [...state.ground.keys()]) removeGroundItem(id); }

function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('active', s.id === id); }

function chat(text, cls = '') {
  const box = $('chat');
  const d = document.createElement('div');
  d.textContent = text; if (cls) d.className = cls;
  box.appendChild(d);
  while (box.children.length > 12) box.firstChild.remove();
}

// Panneau admin : créé dès qu'on connaît à la fois le statut admin et les données du jeu
// (les paquets du monde peuvent arriver avant la réponse de connexion).
/** Équipe, échange, amis : créé au premier besoin (la liste d'amis arrive pendant la connexion). */
function social() {
  return state.social ??= new Social({
    state, chat,
    get ui() { return state.ui; },
    send: (buf) => state.conn.send(buf),
    get data() { return state.data; },
    whisper: (name) => { const i = $('chat-input'); i.style.display = 'block'; i.value = `@${name} `; i.focus(); },
    extraMenu: (actor) => [...guild().menuItems(actor), ...relations().menuItems(actor)],
    extraAction: (k, actor) => (k[0] === 'r' ? relations() : guild()).menuAction(k, actor),
  });
}

function buffs() { return state.buffs ??= new Buffs({ state, chat, send: (b) => state.conn.send(b), onFlowers: () => relations().toggle('flower') }); }

function guild() {
  return state.guild ??= new Guild({
    state, chat,
    send: (buf) => state.conn.send(buf),
    ask: (text, onYes) => social().ask(text, onYes),
  });
}

/** Clans, fleurs, maîtres-apprentis. */
function relations() {
  return state.relations ??= new Relations({
    state, chat,
    send: (buf) => state.conn.send(buf),
    ask: (text, onYes, onNo) => social().ask(text, onYes, onNo),
  });
}

/** Réglages reçus du serveur : on les réapplique aux fenêtres déjà ouvertes. */
function reloadPrefs() {
  state.windows?.reloadOptions?.();
  state.hunt?.load();
  if (state.classic) { state.classic.hot = null; state.classic.skills(); }
  chatFs = Number(pref('chatFs')) || chatFs; applyChat();
}

function ensureAdmin() {
  if (!state.admin || !state.data || !state.user || state.adminPanel) return;
  state.adminPanel = new AdminPanel({
    data: state.data,
    sendJson: (obj) => state.conn.sendJson(obj),
    gm: (text) => state.conn.send(msgTalk({ id: state.user.id, mesh: state.user.mesh, sender: state.user.name, message: text })),
    where: () => ({ map: state.mapId, x: state.hero?.cell[0] ?? 0, y: state.hero?.cell[1] ?? 0 }),
    user: () => state.user,
    // MsgAllot ne porte que des octets : on envoie par tranches de 255 points au plus.
    allot: (v) => { const r = { ...v }; while (r.str + r.agi + r.vit + r.spi > 0) { const c = {}; for (const k of ['str', 'agi', 'vit', 'spi']) { c[k] = Math.min(255, r[k]); r[k] -= c[k]; } state.conn.send(P.msgAllot(c)); } },
  });
}

async function connect(account, password) {
  state.conn?.close();
  const conn = new Connection(wsUrl);
  state.conn = conn;
  conn.addEventListener('packet', (e) => onPacket(e.packet).catch((err) => console.error(err)));
  conn.addEventListener('close', () => { if (state.conn === conn && state.user) { chat('Déconnecté du serveur.', 'sys'); state.classic?.resetKo(); } });
  conn.addEventListener('json', (e) => {
    if (e.msg.op === 'pong') { state.ping = Math.round(performance.now() - e.msg.t); return; }
    if (e.msg.op === 'prefs') { if (prefs.receive(e.msg.prefs)) reloadPrefs(); return; }
    state.adminPanel?.onJson(e.msg);
  });
  state.admin = Boolean((await conn.login(account, password))?.admin);
  prefs.attach(conn);
  ensureAdmin();
}

/* ------------------------------------------------------------------ entities */
function removeEntity(id, force = false) {
  const a = state.entities.get(id);
  if (!a) return;
  if (a.dead && !force && !a.removing) { a.removing = true; setTimeout(() => removeEntity(id, true), 1600); return; }
  if (a.removing && !force) return;
  scene.remove(a.group);
  mapView.removeDynamic?.(id);
  a.dispose();
  state.entities.delete(id);
  if (state.attackTarget === id) stopBattle();
}

function clearEntities() { for (const id of [...state.entities.keys()]) removeEntity(id, true); clearGround(); }

/** Titre affiché au-dessus d'un joueur : noblesse, sinon classement de fleurs. */
function badgeOf(p) { return nobleTitle(p.nobility, p.mesh % 10000) || flowerTitle(p.flower); }

async function placeTerrainNpc(a, p) {
  try {
    const doc = await (await fetch(`/maps/tnpc/${p.lookface}.json`)).json();
    const still = () => state.entities.get(a.id) === a && a.lookface === p.lookface;
    if (still()) mapView.addDynamic(a.id, doc, p.x, p.y, still);
  } catch { /* décor indisponible */ }
  a.ready = true; a.height = 110;
}

const PET_NAMES = /^(Iron|Copper|Silver|Gold)Escort$|^(Ghost|Fast|Swift|Magic)Bat(Boss)?$|^EvilBat[A-D]$|^FireRat[A-D]$|^Skeleton[A-D]$/;

const playerLook = (p) => ({ lookface: p.mesh % 10000, hair: p.hair, helmet: p.helmet, armor: p.armor, garment: p.garment, right: p.right, left: p.left, armorColor: p.armorColor, helmetColor: p.helmetColor });
async function spawn(p, kind) {
  let a = state.entities.get(p.id);
  if (a) {                                     // already known: resync position
    const d = Math.max(Math.abs(a.cell[0] - p.x), Math.abs(a.cell[1] - p.y));
    if (d > 2) a.teleport(p.x, p.y);
    if (kind === 'monster') { a.setHp(p.monsterLife); if (a.dead && p.monsterLife > 0) a.revive(); }
    if (p.status != null) a.setStatus(p.status);
    if (kind === 'player') {
      a.synRank = p.synRank; guild().tag(a, p.synId); a.setBadge(badgeOf(p));
      // Le serveur renvoie MsgPlayer quand un joueur (dés)équipe un objet : sans cette mise à jour il restait affiché nu.
      const look = playerLook(p), old = a.lookArgs;
      if (!old || Object.keys(look).some((k) => (look[k] ?? 0) !== (old[k] ?? 0))) await a.setPlayerLook(look).catch(() => {});
      a.setTransform(Math.floor((p.mesh ?? 0) / 1e7));
    }
    if (kind === 'npc' && p.maxLife) a.setHp(p.life, p.maxLife);
    if (kind === 'npc' && p.npcType === 10 && p.name != null) a.setName(p.name);   // poteau : guilde propriétaire
    if (kind === 'npc' && p.lookface !== a.lookface) {   // porte ouverte / fermée
      a.lookface = p.lookface;
      if (p.npcType === 26) placeTerrainNpc(a, p); else a.setNpcLook(p.lookface);
    } else if (kind === 'npc' && a.attackable && p.npcType !== 26) a.setNpcLook(p.lookface);   // aspect selon la vie
    return;
  }
  a = new Actor(state.catalogs, {
    id: p.id, kind, name: p.name, x: p.x, y: p.y, direction: p.direction ?? 0,
    labelColor: kind === 'monster' ? (PET_NAMES.test(p.name ?? '') ? '#9fe39f' : '#ffd27a') : kind === 'npc' ? '#9fe3ff' : '#ffffff',
  });
  a.npcType = p.npcType;
  a.mesh = p.mesh;
  a.lookface = p.lookface;
  // Familiers invoqués (SummonGuard, chauves-souris, squelettes… monstres 9000-9028) : ni ciblés ni attaqués au clic.
  if (kind === 'monster' && PET_NAMES.test(p.name ?? '')) a.pet = true;
  // Poteau de guerre de guilde, portes, cibles d'entraînement : PNJ dynamiques qu'on attaque.
  if (kind === 'npc' && p.maxLife && [10, 21, 22, 23, 26].includes(p.npcType)) { a.attackable = true; a.setHp(p.life, p.maxLife); }
  if (kind === 'player') { a.synRank = p.synRank; guild().tag(a, p.synId); a.setBadge(badgeOf(p)); }
  state.entities.set(p.id, a);
  scene.add(a.group);
  try {
    if (kind === 'player') {
      await a.setPlayerLook(playerLook(p));
      if (p.mesh >= 1e7) await a.setTransform(Math.floor(p.mesh / 1e7));
    }
    else if (kind === 'monster') {
      a.setHp(p.monsterLife, state.data?.monsters[p.name]?.life);
      await a.setMonsterLook(p.mesh % 10000);
    }
    else if (p.npcType === 26) await placeTerrainNpc(a, p);   // porte de la GuildArea : décor de carte
    else await a.setNpcLook(p.lookface);
    if (p.status != null) a.setStatus(p.status);
  } catch (e) { console.warn('modèle', kind, p.id, e.message); }
}

/* ------------------------------------------------------------------ annonces */
// Annonces du serveur (événements, boss, guerres) : bandeau au centre de l'écran, en plus du chat.
const ANNOUNCE_RE = /appeared|has started|starts now|will be starting|about to begin|is over|Dis City|PK War|guild war|tournament|quiz|run out of time|dominated|has fought through|BattleFormation|UltimatePluto/i;
const isAnnounce = (p) => p.channel === 2011 || p.channel === 2005 || (p.channel === 2007 && (!p.sender || p.sender === 'SYSTEM') && ANNOUNCE_RE.test(p.message));
const announceQueue = [];
function announce(text) {
  let el = $('announce');
  if (!el) {
    el = document.createElement('div'); el.id = 'announce';
    el.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:60;max-width:min(80vw,640px);padding:8px 18px;'
      + 'background:linear-gradient(#2a1d0bcc,#140d05cc);border:1px solid #b8913f;border-radius:6px;color:#ffe08a;font:600 15px/1.4 serif;'
      + 'text-align:center;text-shadow:0 1px 2px #000;pointer-events:none;transition:opacity .6s;opacity:0';
    document.body.appendChild(el);
  }
  if (announceQueue.push(text) > 1) return;
  const next = () => {
    if (!announceQueue.length) return;
    el.textContent = announceQueue[0]; el.style.opacity = '1';
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => { announceQueue.shift(); next(); }, 700); }, 7000);
  };
  next();
}

/* ------------------------------------------------------------------ packets */
async function onPacket(p) {
  switch (p.type) {
    case T.MsgTalk:
      state.npcWait = null;
      if (p.channel === 2100 || p.channel === 2101) {
        if (p.message === 'NEW_ROLE') await openCreate();
        else if (p.message === 'ANSWER_OK' && p.channel === 2100) await connect(state.account, state.password);
        else if (p.message !== 'ANSWER_OK') {
          if (state.createScreen?.el?.isConnected) state.createScreen.error(p.message);
          else { $('create-error').textContent = p.message; $('create-btn').disabled = false; }
        }
      } else if (/^Unhandled NPC\[/.test(p.message ?? '')) {
        // Aucun script ne correspond : ces PNJ de quête attendent en général un objet précis dans l'inventaire.
        chat('Ce personnage n\'a rien à te dire pour l\'instant (il attend peut-être un objet de quête).', 'sys');
      } else if (p.message && p.message.charCodeAt(0) >= 32) {   // skip GM debug traces
        if (isAnnounce(p)) announce(p.message);
        if (p.channel === 2001 && p.sender !== state.user?.name) chat(`${p.sender} (chuchote) : ${p.message}`, 'sys');
        else chat(p.sender && p.sender !== 'SYSTEM' ? `${p.sender} : ${p.message}` : p.message, p.sender === 'SYSTEM' ? 'sys' : '');
      }
      break;
    case T.MsgUserInfo:
      state.user = { ...p, maxHp: p.hp, maxMp: p.mp, className: professionName(p.profession) };
      show(null);
      $('loading').style.display = 'flex';
      state.conn.send(msgAction({ id: p.id, action: Action.LoginSpawn }));
      break;
    case T.MsgItemInfo:
      state.npcWait = null;
      if (p.mode === 2) { social().theirItem(p); break; }   // objet proposé par le partenaire d'échange
      state.ui?.setItem(p) ?? (state.pendingItems ??= []).push(p);
      syncEquipment();
      break;
    case T.MsgPackage:
      state.windows?.onPackage(p);
      break;
    case T.MsgItem:
      if (!state.ui) break;
      if (p.action === ItemAction.BankQuery) { state.windows?.onBank(p.command); break; }
      if ([ItemAction.BoothSell, ItemAction.BoothSellPoints, ItemAction.BoothRemove].includes(p.action)) { state.windows?.onBoothAction(p); break; }
      if (p.action === ItemAction.EquipmentWear) state.ui.moveItem(p.id, p.command);
      else if (p.action === ItemAction.EquipmentRemove) state.ui.moveItem(p.id, 0);
      else if (p.action === ItemAction.InventoryRemove) state.ui.removeItem(p.id);
      syncEquipment();
      break;
    case T.MsgItemInfoEx:
      state.windows?.onBoothItem(p);
      break;
    case T.MsgUserAttrib:
      onAttributes(p);
      break;
    case T.MsgInteract:
      onInteract(p);
      break;
    case T.MsgMagicEffect: {
      const att = actorById(p.attacker), dashHit = new Map();
      // [motion du lanceur, intonation, lanceur, sur soi, cible, son] — tiré de MagicType.dat du client.
      const fx = effects.magic(p.magic, p.level);
      // Ruée (Blade Tempest, sort 61) : le lanceur glisse jusqu'au bout de la ligne (position finale donnée par le serveur).
      if (att && state.data.magic[p.magic]?.sort === 61 && (p.x || p.y) && (p.x !== att.cell[0] || p.y !== att.cell[1])) {
        att.steps.length = 0; att.step = null;
        const from = [...att.pos], n = Math.max(Math.abs(p.x - from[0]), Math.abs(p.y - from[1]));
        att.queueMove([p.x, p.y], { run: true, silent: true });
        // Ruée presque instantanée (comme une téléportation) ; les dégâts s'affichent tous à l'arrivée.
        const dur = att.steps[0].dur = 60 + 7 * n;
        if (p.magic === 11110) bladeTempest(att, from, [p.x, p.y], dur, p.level);
        for (const t of p.targets) dashHit.set(t.id, dur);
      }
      if (att) { att.playOnce(fx?.[0] > 100 ? fx[0] : ACT.attack + ((Math.random() * 3) | 0)); if (p.targets[0]) faceTo(att, p.targets[0].id); }
      // Effet tracé devant le lanceur (MagicType.dat, colonne TME) : lames de FastBlade, épées de ScentSword…
      if (att && fx?.[6]) {
        // Orientation exacte vers le point visé (360°, pas seulement les 8 directions du personnage).
        let dir = att.direction;
        if ((p.x || p.y) && (p.x !== att.cell[0] || p.y !== att.cell[1])) {
          att.direction = dirToward(att.cell[0], att.cell[1], p.x, p.y);
          dir = dirExact(att.cell[0], att.cell[1], p.x, p.y);
        }
        const at = anchorOf(att);
        effects.play(fx[6], () => { const r = at(); if (r) r[3] = dir; return r; });
      }
      // Compétences d'arc (RapidFire, Scatter…) : une flèche part de l'archer vers chaque cible.
      const bow = att && hasBow(att) && [1, 4].includes(state.data.magic[p.magic]?.sort);
      // Scatter (8001) : flèches tendues, petit impact d'arc à l'arrivée (pas l'explosion « fire-bomb » de MagicType.dat).
      const scatter = p.magic === 8001, scatterHit = new Map();
      // RapidFire (8000) : une rafale de flèches, et autant de chiffres de dégâts (la somme fait les dégâts réels).
      const rapid = p.magic === 8000 && bow, rapidDone = new Set();
      if (rapid) p.targets.forEach((t) => {
        const a = actorById(t.id); if (!a) return;
        const k = 5, parts = [];
        let left = t.damage;
        for (let j = 0; j < k; j++) { const d = j === k - 1 ? left : Math.round(t.damage / k * (0.8 + Math.random() * 0.4)); parts.push(Math.max(0, Math.min(left, d))); left -= parts[j]; }
        for (let j = 0; j < k; j++) {
          const fl = effects.arrow(anchorOf(att), anchorOf(a), j * 70, { straight: true, speed: 2200 });
          setTimeout(() => hit(t.id, parts[j]), j * 70 + fl.flightTime());
        }
        rapidDone.add(t.id);
      });
      if (bow && !rapid) p.targets.forEach((t, i) => {
        const a = actorById(t.id); if (!a) return;
        // Scatter : toutes les flèches partent ensemble, très vite, et les dégâts s'affichent à leur arrivée.
        const delay = scatter ? 0 : 120 + i * 35;
        const fl = effects.arrow(anchorOf(att), anchorOf(a), delay, scatter ? { straight: true, speed: 2600 } : {});
        if (scatter) { const at = fl.flightTime(); scatterHit.set(t.id, at); setTimeout(() => effects.play(effects.cat?.hit?.['500'] ?? 'm-b01', anchorOf(a)), at); }
      });
      if (fx) {
        if (att && p.magic !== 11110) { effects.play(fx[2], anchorOf(att)); effects.play(fx[3], anchorOf(att)); }
        let shown = 0;
        // Scatter : « fire-bomb » (MagicType.dat) sur chaque cible, mais à taille réduite.
        const tfx = scatter ? '' : fx[4], topt = {};
        for (const t of p.targets) { const a = actorById(t.id); if (a && effects.play(tfx, anchorOf(a), topt)) shown++; }
        // Sort lancé au sol sans cible touchée : effet au point visé, sauf pour les sorts en ligne, ruée et éventail
        // (FastBlade jouait une flamme là où on avait cliqué).
        if (!shown && tfx && (p.x || p.y) && ![4, 14, 16, 61].includes(state.data.magic[p.magic]?.sort)) effects.play(tfx, anchorAt(p.x, p.y), topt);
        if (fx[5] && (att === state.hero || p.targets.some((t) => t.id === state.user?.id))) sound.play(fx[5], 0.5);
      }
      // Cannon Barrage : pluie de boulets sur la zone visée (rayon 5) — tapis d'impacts « nag_bom_ass » au centre et
      // explosions « nag_bom_acc » qui tombent un peu partout pendant ~1,5 s.
      if (p.magic === 11050) {
        const t0 = actorById(p.targets[0]?.id);
        const cx = p.x || t0?.cell[0] || att?.cell[0], cy = p.y || t0?.cell[1] || att?.cell[1];
        if (cx != null) {
          effects.play('nag_bom_ass', anchorAt(cx, cy), { scale: 1.6 });
          for (let i = 0; i < 24; i++) {
            const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 5;
            const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
            setTimeout(() => {
              effects.play('nag_bom_acc', anchorAt(x, y));
              if (i % 3 === 0) sound.play('sound/gunfirebombardmenthit.wav', 0.25);
            }, 60 + i * 80 + Math.random() * 120);
          }
        }
      }
      // Soins (Cure, SpiritHealing…) et Meditation : chiffre « soigné » dans la couleur du sort, pas de recul.
      const healSort = state.data.magic[p.magic]?.sort;
      if (healSort === 2 || healSort === 20) {
        for (const t of p.targets) {
          const a = actorById(t.id); if (!a || !t.damage) continue;
          const [sx, sy] = toScreen(a);
          state.ui?.heal(sx, sy, t.damage, healSort === 20 ? 'mana' : p.magic === 1190 ? 'gold' : 'life');
          if (a !== state.hero && a.hp != null) a.setHp(Math.min(a.maxHp ?? Infinity, a.hp + t.damage));
        }
        break;
      }
      for (const t of p.targets) {
        if (rapidDone.has(t.id)) continue;
        const d = scatterHit.get(t.id) ?? dashHit.get(t.id); if (d) setTimeout(() => hit(t.id, t.damage), d); else hit(t.id, t.damage);
      }
      // Whirlwind Kick : les cibles décollent (plus haut et plus longtemps selon le niveau), immobiles côté serveur.
      if (p.magic === 10415) for (const t of p.targets) { const a = actorById(t.id); if (a && a !== att) a.knock = { t0: performance.now(), dur: 1000 + 250 * p.level, h: 35 + 18 * p.level }; }
      break;
    }
    case T.MsgMapItem:
      if (p.mode === 1) addGroundItem(p);
      else if (p.mode === 2 || p.mode === 3) removeGroundItem(p.id);
      break;
    case T.MsgWeaponSkill:
      (state.weaponSkills ??= new Map()).set(p.id, { level: p.level, exp: p.exp });
      state.windows?.renderChar();
      break;
    case T.MsgFlushExp:
      if (p.mode === 0) { const w = (state.weaponSkills ??= new Map()).get(p.id); if (w) w.exp = p.exp; }
      else { const sk = state.ui?.skills.get(p.id); if (sk) sk.exp = p.exp; }
      state.windows?.renderChar();
      break;
    case T.MsgMagicInfo:
      state.ui?.setSkill(p.magic, p.level, p.exp) ?? (state.pendingSkills ??= []).push(p);
      break;
    case T.MsgTeam: case T.MsgTeamMember: case T.MsgTrade: case T.MsgFriend:
      social().onPacket(p);
      break;
    case T.MsgName: case T.MsgSynAttr: case T.MsgSyndicate: case T.MsgSynMemberList:
      // Effet joué sur un personnage ou un monstre (RoleEffect : marque Black Spot, LuckyGuy…).
      if (p.type === T.MsgName && p.action === 10 && p.strings[0]) {
        const a = actorById(p.id);
        if (a) effects.play(p.strings[0].toLowerCase(), anchorOf(a));
        break;
      }
      guild().onPacket(p);
      break;
    case 1312: case 1150: case 1151: case 2065: case 2066: case 2067: case 2071:
      relations().onPacket(p);
      break;
    case 2064:
      buffs().onPeerage(parsePeerage(p.raw));
      break;
    case T.MsgQuiz:
      (state.quiz ??= new Quiz({ send: (b) => state.conn.send(b), chat })).onPacket(p);
      break;
    case T.MsgTaskDialog:
      if (p.interaction === 6) {   // boîte de message du serveur (ex. demande d'alliance de guilde)
        const answer = (yes) => state.conn.send(msgTaskDialog({ option: yes ? 1 : 0, interaction: 6 }));
        social().ask(p.text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])), () => answer(true), () => answer(false));
        break;
      }
      state.npcWait = null;
      state.ui?.dialogPacket(p);
      break;
    case T.MsgAction:
      await onAction(p);
      break;
    case T.MsgPlayer:
      if (state.hero && p.id !== state.user.id) await spawn(p, p.id >= 1000000 ? 'player' : 'monster');
      break;
    case T.MsgNpcInfo:
    case T.MsgNpcInfoEx:
      if (state.hero) await spawn(p, 'npc');
      break;
    case T.MsgWalk: {
      if (p.id === state.user?.id) break;
      const a = state.entities.get(p.id);
      if (!a) break;
      const last = a.steps.length ? a.steps[a.steps.length - 1].to : a.cell;
      const n = p.mode >= 20 && p.mode <= 27 ? 2 : 1;
      a.queueMove([last[0] + DX[p.direction] * n, last[1] + DY[p.direction] * n], { run: p.mode >= 1 });
      break;
    }
  }
}

// Émotes (bouton « Actions ») : assis recharge la stamina plus vite (géré par le serveur), allongé encore plus.
const EMOTES = [[250, 'Assis'], [270, 'Allongé'], [190, 'Saluer'], [200, 'S\'incliner'], [210, 'À genoux'], [150, 'Joie'], [160, 'Colère'],
  [170, 'Tristesse'], [230, 'Cool'], ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, `Danse ${n}`])];
function doEmote(cmd) {
  if (!state.hero || state.hero.dead) return;
  state.hero.steps.length = 0;
  state.hero.emote(cmd);
  state.conn.send(msgAction({ id: state.user.id, action: 81, command: cmd, x: state.hero.cell[0], y: state.hero.cell[1], direction: state.hero.direction }));
}
function toggleEmotes() {
  let el = $('emotes');
  if (!el) {
    el = Object.assign(document.createElement('div'), { id: 'emotes' });
    el.innerHTML = EMOTES.map(([c, n]) => `<button data-e="${c}">${n}</button>`).join('');
    el.onclick = (e) => { const c = e.target.closest('[data-e]')?.dataset.e; if (c) { doEmote(Number(c)); el.style.display = 'none'; } };
    // Glisser une action vers F1–F10 : raccourci (s'asseoir pour récupérer l'endurance, etc.).
    el.onmousedown = (e) => { const b = e.target.closest('[data-e]'); if (b && e.button === 0) state.classic?.startHotDrag(e, { k: 'e', t: Number(b.dataset.e), n: b.textContent }); };
    el.title = 'Clic : jouer l\'action · glisser vers F1–F10 : raccourci';
    document.body.append(el);
  }
  el.style.display = el.style.display === 'grid' ? 'none' : 'grid';
}

async function onAction(p) {
  const hero = state.hero, me = state.user?.id;
  switch (p.action) {
    case 156: {   // FatalStrike : le ninja fond sur sa cible (ruée très rapide, le serveur l'a déjà déplacé)
      const a = actorById(p.id);
      if (a && (p.x || p.y)) {
        a.steps.length = 0; a.step = null;
        const n = Math.max(Math.abs(p.x - a.cell[0]), Math.abs(p.y - a.cell[1]));
        a.queueMove([p.x, p.y], { run: true, silent: true });
        if (a.steps[0]) a.steps[0].dur = 40 + 6 * n;
        effects.play('endurexpappear', anchorOf(a));
      }
      break;
    }
    case 79: {   // un autre joueur se tourne (Maj + clic)
      const a = p.id !== me && actorById(p.id);
      if (a) a.direction = p.direction % 8;
      break;
    }
    case 81: {   // émote d'un autre joueur
      if (p.id !== me) actorById(p.id)?.emote(p.command & 0xffff);
      break;
    }
    case Action.BoothSpawn:
      if (p.id === me && p.command) state.windows?.onBoothSpawn(p.command);
      break;
    case Action.PkMode:
      if (p.id === me) state.classic?.setPk(p.command);
      break;
    case 126: {   // fenêtre du client d'origine demandée par un PNJ (ActionUserOpenDialog)
      state.npcWait = null;
      if (state.windows?.openDialog?.(p.command)) break;
      const names = { 368: "l'élevage de montures", 341: "l'entrepôt VIP", 336: 'la récupération des objets saisis' };
      chat(`Cette fenêtre (${names[p.command] ?? 'n° ' + p.command}) n'existe pas encore dans la version navigateur.`, 'sys');
      break;
    }
    case Action.LoginSpawn:
      await enterWorld(p.command, p.x, p.y, p.direction);
      break;
    case Action.MapTeleport:
      if (p.id === me) { state.lastTeleport = performance.now(); await changeMap(p.command, p.x, p.y, p.direction); }
      break;
    case Action.Kickback:
      if (p.id === me && hero) { hero.teleport(p.x, p.y); state.desyncs = (state.desyncs ?? 0) + 1; }
      else state.entities.get(p.id)?.teleport(p.x, p.y);
      break;
    case Action.RemoveEntity:
      removeEntity(p.id);
      break;
    case Action.MapJump:
      if (p.id === me && hero) {
        const dest = hero.steps.length ? hero.steps[hero.steps.length - 1].to : hero.step ? hero.step.to : hero.cell;
        if (dest[0] !== p.x || dest[1] !== p.y) { hero.teleport(p.x, p.y); state.desyncs = (state.desyncs ?? 0) + 1; }
      } else if (p.id !== me) {
        const a = state.entities.get(p.id);
        const tx = p.command & 0xffff, ty = p.command >>> 16;
        if (a) a.queueMove(tx || ty ? [tx, ty] : [p.x, p.y], { jump: true });
      }
      break;
  }
}

/* ------------------------------------------------------------------ combat */
const actorById = (id) => (id === state.user?.id ? state.hero : state.entities.get(id));

function faceTo(actor, targetId) {
  const t = actorById(targetId);
  if (!t || t === actor) return;
  const dx = t.cell[0] - actor.cell[0], dy = t.cell[1] - actor.cell[1];
  if (dx || dy) actor.direction = dirTo(dx, dy);
}

function toScreen(actor) {
  const [wx, wy] = actor.screen ?? project(...actor.pos);
  return [(wx - view.left) * innerWidth / (view.right - view.left), (wy - view.top) * innerHeight / (view.bottom - view.top)];
}

function hit(id, damage) {
  const t = actorById(id);
  if (!t) return;
  const [sx, sy] = toScreen(t);
  state.ui?.damage(sx, sy, damage, id === state.user.id);
  if (damage > 0) t.playOnce(ACT.hurt);
  if (t !== state.hero && t.hp != null) t.setHp(t.hp - damage);
  state.bossbar?.onHit(t);
}

// Ancrage d'un effet sur un acteur (suit ses déplacements) ou sur une cellule du sol.
// Monstre tué par le héros : une petite boule de lumière (expball) file du monstre vers le personnage,
// et le compteur Ko augmente à son arrivée.
function killOrb(mob) {
  const hero = state.hero, from = [...mob.pos], name = mob.name, t0 = performance.now(), mapId = state.mapId;
  const dur = 380 + 40 * Math.min(10, Math.hypot(from[0] - hero.pos[0], from[1] - hero.pos[1]));
  const at = () => {
    if (state.mapId !== mapId) return null;
    const k = Math.min(1, (performance.now() - t0) / dur), e = k * k * (3 - 2 * k);
    const [ax, ay] = project(...from), [bx, by] = project(...hero.pos);
    // Monte en arc puis vient se fondre au niveau du buste.
    return [ax + (bx - ax) * e, ay + (by - ay) * e - 40 - Math.sin(k * Math.PI) * 50, 1e7, 0];
  };
  const orb = effects.play('expball', at, { forever: true, scale: 1.5 });
  setTimeout(() => {
    if (orb) orb.loops = 0;
    if (state.mapId === mapId && !hero.dead) effects.play('getxp1', anchorOf(hero), { scale: 0.7 });   // anneaux d'absorption
    state.classic?.kill(name);
  }, dur);
}

// Blade Tempest (pirate, 5611+) : effets « Rab_Est » du client récent — entaille au départ, images rémanentes et
// tourbillons de lames semés le long de la ruée (app/cyc 0 à 9), impact « Rab_Est_acc » sur les cibles.
function bladeTempest(att, from, to, dur, level = 0) {
  // Tranchants orientés exactement sur la ligne de la ruée (et non sur l'une des 8 directions du personnage).
  const dir = dirExact(from[0], from[1], to[0], to[1]), mapId = state.mapId;
  const at = (cx, cy) => () => { if (state.mapId !== mapId) return null; const [x, y] = project(cx, cy); return [x, y, (cx + cy) * 10 + 9, dir]; };
  effects.play('rab_est_att', at(from[0], from[1]));
  const n = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
  // Le client d'origine n'a qu'un seul jeu d'effets pour tous les niveaux : la traînée s'étoffe avec le niveau
  // (plus de tranchants, un peu plus grands) pour que la progression se voie.
  const k = Math.min(10, Math.max(1, Math.ceil(n / Math.max(1, 3 - level * 0.5))));
  const scale = 0.85 + 0.075 * level;
  for (let i = 0; i < k; i++) {
    const t = (i + 0.5) / k, cx = from[0] + (to[0] - from[0]) * t, cy = from[1] + (to[1] - from[1]) * t;
    setTimeout(() => { effects.play(`rab_est_app${i}`, at(cx, cy), { scale }); effects.play(`rab_est_cyc${i}`, at(cx, cy), { scale }); }, dur * t);
  }
  // Prolongement du tranchant au bout de la rapière : il persiste un instant au point d'arrivée.
  setTimeout(() => effects.play(`rab_est_app${Math.min(9, k)}`, at(to[0], to[1]), { scale: scale * 1.15 }), dur);
}

function hasBow(a) { return Math.floor(((a === state.hero ? state.equip?.[4] : a.lookArgs?.right) ?? 0) / 1000) === 500; }

function anchorOf(a) {
  return () => {
    if (a !== state.hero && !state.entities.has(a.id)) return null;
    const [x, y] = project(...a.pos);
    return [x, y - (a.lift ?? 0), (a.pos[0] + a.pos[1]) * 10 + 8, a.direction];
  };
}
function anchorAt(cx, cy) {
  const mapId = state.mapId;
  return () => { if (state.mapId !== mapId) return null; const [x, y] = project(cx, cy); return [x, y, (cx + cy) * 10 + 8, 0]; };
}

// Réglages du panneau Options : volumes, noms, compteur Ko, effets complets ou simples.
function applyOptions(o) {
  state.options = o;
  sound.music.volume = o.music;
  sound.sfx = o.sfx / 0.6;
  Actor.simpleFx = o.fx === 'simple';
  if (state.classic) { state.classic.koHidden = !o.ko; state.classic.renderKo(); }
}

// Effets au sol liés aux actions (ini/ActionMap3DEffect.ini « <corps><action><sol> ») : poussière de course,
// éclaboussures dans l'eau, plumes ou sang à la mort. when : 0 = début de l'action, 1 = fin.
Actor.ground = (a, action, [x, y], when) => {
  const g = effects.cat?.ground;
  if (!g || a.kind === 'npc' || !mapView.data || Actor.simpleFx) return;
  const p3 = (v) => String(v).padStart(3, '0');
  const act = p3(action), surf = p3(mapView.surfaceAt(x, y));
  const body = a.kind === 'monster' && a.look ? p3(a.look % 1000) : '999';
  for (const k of [body + act + surf, body + act + '999', '999' + act + surf, '999' + act + '999']) {
    const e = g[k];
    if (!e) continue;
    if (e[1] === when) {
      const dir = e[2] ? a.direction : 0;
      const at = anchorAt(x, y);
      effects.play(e[0], () => { const r = at(); if (r) r[3] = dir; return r; });
    }
    return;
  }
};

function onInteract(p) {
  if (p.action === Interact.Attack || p.action === Interact.Shoot) {
    const att = actorById(p.sender);
    // Le héros frappe une cible que le client ne voit plus (disparue, hors de vue) : on coupe le combat.
    if (att === state.hero && !actorById(p.target)) { stopBattle(); return; }
    if (att) { att.playOnce(ACT.attack + ((Math.random() * 3) | 0)); faceTo(att, p.target); }
    if (att === state.hero || p.target === state.user?.id) sound.play(`sound/attack00${1 + (p.data % 5)}.wav`, 0.35);
    const tg = actorById(p.target);
    if (att && tg && hasBow(att)) effects.arrow(anchorOf(att), anchorOf(tg), 120);
    // Impact de l'arme (WeaponEffect.ini) sur la cible.
    const tgt = actorById(p.target);
    // Garde invoqué (SummonGuard) : il frappe avec le sort de son rang — Thunder (fer), Fire (cuivre, argent),
    // Tornado (or) — dont on montre l'effet et le son sur la cible.
    const guardSpell = att?.pet && { IronEscort: 1000, CopperEscort: 1001, SilverEscort: 1001, GoldEscort: 1002 }[att.name];
    if (guardSpell && tgt) {
      const gfx = effects.magic(guardSpell, 4);
      if (gfx) { effects.play(gfx[4], anchorOf(tgt)); if (gfx[5]) sound.play(gfx[5], 0.35); }
    }
    if (tgt && p.data > 0 && !guardSpell) {
      const w = att === state.hero ? Math.floor((state.equip[4] ?? 0) / 1000) : 0;
      effects.play(effects.cat?.hit[String(w).padStart(3, '0')] ?? effects.cat?.hit['000'], anchorOf(tgt));
    }
    hit(p.target, p.data);
  } else if (p.action === Interact.Kill) {
    const t = actorById(p.target);
    if (p.sender === state.user?.id && t?.kind === 'monster') killOrb(t);
    if (t) t.die();
    // Corps des monstres retirés au bout de 3 s même si le serveur tarde : ils s'empilaient et cachaient le butin.
    if (t?.kind === 'monster') { const id = t.id; setTimeout(() => { if (actorById(id)?.dead) removeEntity(id, true); }, 3000); }
    if (p.target === state.user?.id) { state.ui?.setDead(true, isBlessed()); chat('Vous avez été vaincu.', 'sys'); }
    if (state.attackTarget === p.target) state.attackTarget = 0;
  }
}

// Jauge des compétences XP (blocs + flammes), orbes d'Oblivion, bouton « Descendre » en vol.
let xpBarInst = null;
function xpbar() {
  return (xpBarInst ??= new XpBar({ onLand: () => state.conn.send(msgAction({ id: state.user.id, action: 120, x: state.hero?.cell[0] ?? 0, y: state.hero?.cell[1] ?? 0 })) }));
}
const XP_STATUS = { 5: 'XP prête : lance une compétence XP', 13: 'Superman', 19: 'Superman', 24: 'Cyclone', 48: 'FatalStrike', 28: 'Fly' };
function onStatusTimer(status, secs) {
  if (!XP_STATUS[status]) return;
  if (status === 5) return xpbar().set('ready', XP_STATUS[5], secs, 20);
  xpbar().clear('ready');
  if (status === 28) xpbar().set('fly', 'Fly', secs);
  // Cyclone / Superman rallongés à chaque monstre tué : la jauge garde sa taille d'origine (20 s) et remonte.
  const prev = xpbar().timers.get('skill');
  xpbar().set('skill', XP_STATUS[status], secs, Math.max(20, prev?.label === XP_STATUS[status] ? prev.total : secs), { skin: status });
}
/** Informations des classes envoyées par le serveur (MsgUserAttrib 241) : Oblivion, auras du Moine, XP réutilisables. */
function onClassInfo(code, data) {
  if (code === 1) {   // Oblivion : KO << 16 | secondes restantes (0 = fin)
    const ko = data >>> 16, secs = data & 0xffff, h = state.hero;
    if (!secs) {
      xpbar().clear('oblivion');
      if (h) {
        h.oblivion = false;
        // Fin : les perles se dispersent (wumo_ondis), l'aura en boucle s'éteint.
        if (h.oblFx) { h.oblFx.loops = 0; h.oblFx = null; effects.play('wumo_ondis', anchorOf(h)); }
        h.oblKo = 0;
      }
      return;
    }
    if (h) {
      h.oblivion = true;
      // Début : apparition (wumo_onap) puis aura en boucle (wumo_oncyc) tant qu'Oblivion dure (client récent).
      if (!h.oblFx) {
        effects.play('wumo_onap', anchorOf(h));
        sound.play('sound/wuseng-xp.wav', 0.5);
        h.oblFx = effects.play('wumo_oncyc', anchorOf(h), { forever: true });
      }
      if (ko > (h.oblKo ?? 0)) effects.play('wumo_jw', anchorOf(h), { scale: 0.6 });   // perle gagnée
      h.oblKo = ko;
    }
    xpbar().clear('ready');
    xpbar().set('oblivion', `Oblivion · ${ko} KO`, secs, 30, { orbs: ko, max: 30 });
  } else if (code === 2) {   // aura du Moine : type du sort (0 = éteinte)
    state.hero?.setAura(data);
  } else if (code === 4) {   // Black Spot sur soi
    blackSpot(state.hero, data);
  } else if (code === 5) {   // Adrenaline Rush déclenché
    sound.play('sound/SpeedRldin.wav', 0.5);
    chat('Adrenaline Rush : Eagle Eye est rechargé !', 'sys');
  } else if (code === 3) {   // Cannon Barrage / Blackbeard's Rage : relançables librement
    const type = data >>> 16, secs = data & 0xffff;
    xpbar().clear('ready');
    xpbar().set('skill', `${state.data.magic[type]?.n ?? 'Compétence XP'} : relance libre`, secs);
  }
}

/** Black Spot (Pirate) : marque « die_paa_ass » au-dessus de la cible pendant la durée donnée par le serveur. */
function blackSpot(a, secs) {
  if (!a) return;
  if (a.spotFx) a.spotFx.loops = 0;
  effects.play('die_paa_acc', anchorOf(a));
  const fx = a.spotFx = effects.play('die_paa_ass', anchorOf(a), { forever: true });
  sound.play('sound/StrongDetectionCommand.wav', 0.4);
  clearTimeout(a.spotTimer);
  a.spotTimer = setTimeout(() => { if (fx) fx.loops = 0; if (a.spotFx === fx) a.spotFx = null; }, secs * 1000);
}

function onAttributes(p) {
  if (p.id !== state.user?.id) {
    const a = state.entities.get(p.id);
    for (const [type, v] of p.attrs) {
      if (type === 241 && Math.floor(v / 2 ** 32) === 4) blackSpot(a, v % 2 ** 32);
      if (type === Attr.Level && a && a.kind === 'player' && a.level && v > a.level) effects.play('levelup', anchorOf(a));
      if (type === Attr.Level && a) a.level = v;
      if (type === Attr.Hp && a) a.setHp(v);
      else if (type === Attr.Mesh && a && a.kind === 'player') a.setTransform(Math.floor(v / 1e7));
      else if (type === Attr.StatusFlag && a) a.setStatus(v);
    }
    return;
  }
  const u = state.user;
  for (const [type, v] of p.attrs) {
    if (type === 240) { buffs().setStatusTimer(Math.floor(v / 2 ** 32), v % 2 ** 32); onStatusTimer(Math.floor(v / 2 ** 32), v % 2 ** 32); }
    if (type === 241) onClassInfo(Math.floor(v / 2 ** 32), v % 2 ** 32);
    else if (type === Attr.Hp) { u.hp = v; if (v > u.maxHp) u.maxHp = v; }
    else if (type === Attr.Mesh) {
      const tf = Math.floor(v / 1e7);
      u.mesh = v % 1e7;
      if (tf && tf !== 98 && tf !== 99 && !state.hero?.transform) chat('Transformation !', 'sys');
      const hero = state.hero;
      if (hero && (tf === 98 || tf === 99)) {          // fantôme : il peut errer, pas attaquer
        hero.ghost = true;
        hero.setTransform(tf).then(() => hero.ghost && hero.revive());
        chat('Vous êtes un fantôme : vous pouvez vous déplacer en attendant de ressusciter.', 'sys');
      } else {
        if (hero && !tf) hero.ghost = false;
        hero?.setTransform(tf);
      }
    }
    else if (type === Attr.HeavensBlessing) { u.blessUntil = Date.now() + v * 1000; buffs().setBless(v); }
    else if (type === 18) buffs().setDouble(v);   // DoubleExpTimer (secondes)
    else if (type === Attr.MaxHp) u.maxHp = v;
    else if (type === Attr.Mp) { u.mp = v; if (v > u.maxMp) u.maxMp = v; }
    else if (type === Attr.MaxMp) u.maxMp = v;
    else if (type === Attr.Money) { if (v > u.silver && state.hero) sound.play('sound/dropmoney.wav', 0.4); u.silver = v; }
    else if (type === Attr.Exp) u.exp = v;
    else if (type === 7) { u.profession = v; u.className = professionName(v); }   // promotion
    else if (type === 22) u.reborn = v;
    else if (type === Attr.Level) {
      // Montée de niveau : cône de lumière d'origine (« levelup ») autour du héros + son.
      if (v > u.level && u.level) { chat(`Niveau ${v} atteint !`, 'sys'); sound.play('sound/levelup.wav'); if (state.hero) effects.play('levelup', anchorOf(state.hero)); }
      u.level = v;
    }
    else if (type === Attr.Strength) u.str = v;
    else if (type === Attr.Agility) u.agi = v;
    else if (type === Attr.Vitality) u.vit = v;
    else if (type === Attr.Spirit) u.spi = v;
    else if (type === Attr.Points) u.points = v;
    else if (type === Attr.PkPoints) u.pk = v;
    else if (type === Attr.Cps) u.cps = v;
    else if (type === Attr.Stamina) u.stamina = v;
    else if (type === Attr.XpCircle) u.xpCircle = v;
    else if (type === Attr.StatusFlag) {
      const before = state.hero ? [state.hero.flying, state.hero.intensified] : [false, false];
      u.xpFull = (v & 16) !== 0; u.statusFlag = v; state.hero?.setStatus(v);
      if (!u.xpFull) xpbar().clear('ready');
      if (state.hero && !state.hero.flying) xpbar().endFly();
      if (state.hero) {
        if (state.hero.flying !== before[0]) chat(state.hero.flying ? 'Fly : tu t\'élèves dans les airs, hors de portée des attaques au corps à corps.' : 'Fly terminé.', 'sys');
        if (state.hero.intensified && !before[1]) chat('Intensify actif : ton prochain coup sera renforcé (bouger ou attaquer le consomme).', 'sys');
      }
    }   // START_XP (5) : compétences XP
    else if (type === Attr.VipLevel) u.vip = v;
  }
  if (state.hero) {
    const h = state.hero;
    if (u.hp <= 0 && !h.dead && !h.ghost) { h.die(); state.ui?.setDead(true, isBlessed()); }
    else if (u.hp > 0) {
      // Le serveur retire la transformation fantôme avant de rendre la vie : on ferme le panneau dans tous les cas.
      if (h.dead || h.ghost) { h.ghost = false; h.revive(); }
      if (state.ui?.deadAt) state.ui.setDead(false);
    }
  }
  state.ui?.setStatus(u);
}

function syncEquipment() {
  if (!state.ui) return;
  const e = {};
  for (const pos of [1, 3, 4, 5, 9]) e[pos] = state.ui.equipped(pos)?.itemtype ?? 0;
  e.armorColor = state.ui.equipped(3)?.color ?? 0;      // teinture (BlackTulip, teinturier)
  e.helmetColor = state.ui.equipped(1)?.color ?? 0;
  if (JSON.stringify(e) === JSON.stringify(state.equip)) return;
  state.equip = e;
  refreshHeroLook();
}

function attackRange(target) {
  const right = state.equip[4] ?? 0;
  // FatalStrike (état 48) : le ninja frappe un monstre jusqu'à 18 pas, le serveur le fait fondre sur lui.
  if (target?.kind === 'monster' && state.hero?.statusFlags != null && (BigInt(Math.trunc(state.hero.statusFlags)) >> 47n) & 1n) return 18;
  return Math.floor(right / 1000) === 500 ? 10 : 1;
}

/** Walk next to `target` (within range) then run `then()`. */
function approach(target, range, then) {
  const hero = state.hero;
  const start = hero.step ? hero.step.to : hero.cell;
  const dist = Math.max(Math.abs(target.cell[0] - start[0]), Math.abs(target.cell[1] - start[1]));
  hero.steps.length = 0;
  if (dist <= range) { hero.onArrive = null; then(); hero.onArrive = checkPortal; return; }
  let best = null;
  for (let dx = -range; dx <= range; dx++) for (let dy = -range; dy <= range; dy++) {
    const c = [target.cell[0] + dx, target.cell[1] + dy];
    if (!mapView.walkable(...c)) continue;
    const d = Math.max(Math.abs(c[0] - start[0]), Math.abs(c[1] - start[1]));
    if (!best || d < best.d) best = { c, d };
  }
  const path = best && findPath(mapView, start, best.c, 80);
  if (!path) return;
  for (const c of path) hero.queueMove(c, { run: path.length > 2 });
  hero.onArrive = () => { hero.onArrive = checkPortal; then(); };
  if (!path.length) hero.onArrive();
}

/** Arrête l'attaque automatique côté serveur (un changement de direction remet le combat à zéro). */
let lastStopBattle = 0;
function stopBattle() {
  state.attackTarget = 0;
  const h = state.hero, now = performance.now();
  if (!h || now - lastStopBattle < 800) return;
  lastStopBattle = now;
  state.conn.send(msgAction({ id: state.user.id, action: 79, direction: h.direction ?? 0, x: h.cell[0], y: h.cell[1] }));
}

function attack(target) {
  if (state.hero?.ghost) return;
  state.attackTarget = target.id;
  state.bossbar?.focus(target);
  // Poteau et portes occupent plusieurs cases : on frappe depuis le bord (le serveur ajoute leur taille à la portée).
  approach(target, target.attackable ? Math.max(3, attackRange(target)) : attackRange(target), () => {
    const bow = attackRange() > 1;
    faceTo(state.hero, target.id);
    state.conn.send(msgInteract({ sender: state.user.id, target: target.id, x: target.cell[0], y: target.cell[1], action: bow ? Interact.Shoot : Interact.Attack }));
  });
}

/** Coût de la compétence au niveau appris : { mp, ep } (mana, endurance). */
function skillCost(type) {
  const m = state.data.magic[type], lv = state.ui.skills.get(type)?.level ?? 0;
  const at = (a) => a?.[Math.min(lv, a.length - 1)] ?? 0;
  return { mp: m?.xp ? 0 : at(m?.mp), ep: at(m?.ep), xp: m?.xp === 1 };
}

/** La compétence peut-elle partir maintenant (mana, endurance) ? `margin` : multiplie les coûts (reprise après pause). */
function skillReady(type, margin = 1) {
  const c = skillCost(type), u = state.user ?? {};
  if (c.xp) return false;
  const needMp = Math.max(c.mp, Math.min(c.mp * margin, u.maxMp || Infinity));
  const needEp = Math.max(c.ep, Math.min(c.ep * margin, 100));
  return (u.mp ?? 0) >= needMp && (u.stamina ?? 0) >= needEp;
}

function castSkill(type, target, cell) {
  if (state.hero?.ghost) return;
  const m = state.data.magic[type];
  // Refus que le serveur ferait sans rien dire : on l'explique.
  const lvc = state.ui.skills.get(type)?.level ?? 0, cost = m?.mp?.[Math.min(lvc, (m.mp.length || 1) - 1)] ?? 0;
  if (cost > (state.user?.mp ?? 0) && !m?.xp) { chat(`${m?.n ?? 'Sort'} : pas assez de mana (${cost} PM).`, 'err'); return; }
  const epc = m?.ep?.[Math.min(lvc, m.ep.length - 1)] ?? 0;
  if (epc > (state.user?.stamina ?? 0)) { chat(`${m.n} : pas assez d'endurance (${epc} requis, ${state.user?.stamina ?? 0} actuellement).`, 'err'); return; }
  // Soins et Meditation : clic droit dans le vide, sur soi ou sur un monstre → le sort part sur soi (le serveur
  // ignorait un soin sans cible).
  if ([2, 20].includes(m?.sort) && (!target || target.kind === 'monster' || target.kind === 'npc')) target = state.hero;
  // Sorts sur soi (SummonGuard, Meditation…) : un clic droit n'importe où les lance.
  if (m?.target === 2 && m.xp !== 1) target = state.hero;
  if (target && target !== state.hero) state.bossbar?.focus(target);
  const range = Math.max(1, m?.range ?? 8);
  const go = () => {
    // Le serveur refuse un sort lancé avant la fin du délai du précédent (0,8 s − 0,1 s par niveau, 0,3 s minimum,
    // plus l'incantation) : on garde le dernier sort demandé et on l'envoie dès que possible.
    const now = performance.now();
    if (now < (state.castReadyAt ?? 0)) {
      clearTimeout(state.castQueued);
      state.castQueued = setTimeout(go, state.castReadyAt - now + 20);
      return;
    }
    const lvq = state.ui.skills.get(type)?.level ?? 0, it = m?.intone?.[Math.min(lvq, (m?.intone?.length ?? 1) - 1)] ?? 0;
    if (!m?.xp) state.castReadyAt = now + Math.max(300, 800 - lvq * 100, (it < 1000 ? it : 0) + 120);
    const [x, y] = target ? target.cell : cell;
    if (target && target !== state.hero) faceTo(state.hero, target.id);   // pas de changement de direction sur soi : il interrompt l'incantation
    state.conn.send(msgInteract({ sender: state.user.id, target: target?.id ?? 0, x, y, action: Interact.MagicAttack, magic: type }));
    const lv = state.ui.skills.get(type)?.level ?? 0, intone = m?.intone?.[Math.min(lv, m.intone.length - 1)];
    if (intone >= 1000) startIntone(type, lv, intone);   // incantations courtes (Thunder 0,2 s…) : pas de jauge
  };
  if (target && target !== state.hero) approach(target, range, go); else go();
}

// Incantation (Intensify : 5 s immobile) : le serveur ne répond qu'à la fin. On montre la concentration et une jauge ;
// être touché, bouger ou attaquer l'interrompt, comme dans le jeu d'origine.
function startIntone(type, level, ms) {
  const hero = state.hero, fx = effects.magic(type, level), m = state.data.magic[type];
  state.attackTarget = 0;
  hero.playOnce(fx?.[0] > 100 ? fx[0] : ACT.attack);
  const inst = fx?.[1] && effects.play(fx[1], anchorOf(hero));
  let bar = document.getElementById('castbar');
  if (!bar) {
    bar = Object.assign(document.createElement('div'), { id: 'castbar' });
    bar.style.cssText = 'position:fixed;left:50%;bottom:calc(var(--cbar-h,141px) + 60px);transform:translateX(-50%);width:200px;height:16px;'
      + 'border:1px solid #c9a94a;background:rgba(10,20,28,.85);z-index:24;font:bold 10px Verdana;color:#fff;text-align:center;line-height:16px;text-shadow:1px 1px 0 #000;display:none';
    document.body.append(bar);
  }
  const t0 = performance.now(), hp0 = state.user.hp, cell0 = hero.cell.join();
  clearInterval(state.intoneTimer);
  const stop = (msg) => { clearInterval(state.intoneTimer); bar.style.display = 'none'; if (inst) inst.loops = 0; if (msg) chat(msg, 'sys'); };
  bar.style.display = 'block';
  state.intoneTimer = setInterval(() => {
    const t = performance.now() - t0;
    if (state.user.hp < hp0 || hero.cell.join() !== cell0 || hero.moving || hero.dead)
      return stop(`${m?.n ?? 'Incantation'} interrompu : il faut rester immobile sans être touché pendant ${(ms / 1000).toFixed(0)} s.`);
    if (t >= ms) return stop(null);
    bar.style.background = `linear-gradient(90deg, #b8923a ${(t / ms) * 100}%, rgba(10,20,28,.85) 0)`;
    bar.textContent = `${m?.n ?? 'Incantation'} · ${((ms - t) / 1000).toFixed(1)} s`;
  }, 80);
}

function isBlessed() { return (state.user?.blessUntil ?? 0) > Date.now(); }

function talkTo(npc) {
  if (state.hero?.ghost) return;
  const goods = state.data.shops[npc.id];
  approach(npc, 3, () => {
    faceTo(state.hero, npc.id);
    if (npc.npcType === 3) { state.conn.send(msgNpc(npc.id)); setTimeout(() => state.windows?.openWarehouse(npc), 300); return; }
    if (npc.npcType === 14) return state.windows?.openBooth(npc);   // étal d'un joueur
    if (goods) return state.ui.openShop(npc, goods);
    state.conn.send(msgNpc(npc.id));
    // Certains PNJ (objets de quête, rosée, montures…) ne répondent rien hors contexte : on le dit.
    const wait = state.npcWait = { id: npc.id };
    setTimeout(() => {
      if (state.npcWait !== wait) return;
      state.npcWait = null;
      chat(`${npc.name ?? 'Ce PNJ'} : rien ne se passe${[30, 32].includes(npc.npcType) ? ' (fenêtre des montures pas encore gérée)' : ' (il faut sans doute une quête ou un objet précis)'}.`, 'sys');
    }, 1500);
  });
}

/** Longs trajets sur la carte (guide) : chemin calculé sur une zone plus large que pour un simple clic. */
function travel(cell) {
  const hero = state.hero;
  if (!hero || hero.dead) return;
  const start = hero.step ? hero.step.to : hero.cell;
  const d = Math.max(Math.abs(cell[0] - start[0]), Math.abs(cell[1] - start[1]));
  // Cible souvent sur une case bloquée (PNJ, portail) : on vise la case libre la plus proche.
  let goal = cell;
  for (let r = 0; r <= 4 && !isFree(goal); r++)
    for (let dx = -r; dx <= r && !isFree(goal); dx++) for (let dy = -r; dy <= r; dy++) { const c = [cell[0] + dx, cell[1] + dy]; if (isFree(c)) { goal = c; break; } }
  const path = findPath(mapView, start, goal, Math.min(450, d + 30));
  if (!path) return chat('Chemin introuvable d\'ici : rapproche-toi un peu.', 'err');
  hero.steps.length = 0;
  for (const c of path) hero.queueMove(c, { run: !state.walkMode });
  chat(`En route vers (${cell[0]}, ${cell[1]}).`, 'sys');
}
function isFree([x, y]) { return mapView.walkable?.(x, y) ?? true; }

/** Ouvre son étal au Marché : le serveur exige d'être 2 cases à droite d'un drapeau d'étal (ShopFlag) libre. */
function openOwnBooth() {
  if (state.windows?.booth?.mine) return state.windows.open('cw-booth');
  if (state.mapId !== 1036) { chat('Les étals ne s\'ouvrent qu\'au Marché (Market), à côté d\'un drapeau d\'étal.', 'err'); return; }
  const ents = [...state.entities.values()];
  const busy = (f) => ents.some((e) => e.kind === 'npc' && e.npcType === 14 && e.cell[0] === f.cell[0] + 3 && e.cell[1] === f.cell[1])
    || ents.some((e) => e.kind === 'player' && e !== state.hero && e.cell[0] === f.cell[0] + 2 && e.cell[1] === f.cell[1]);
  const h = state.hero.cell;
  const flag = ents.filter((e) => e.kind === 'npc' && e.npcType === 16 && !busy(e))
    .sort((a, b) => Math.hypot(a.cell[0] - h[0], a.cell[1] - h[1]) - Math.hypot(b.cell[0] - h[0], b.cell[1] - h[1]))[0];
  if (!flag) { chat('Aucun drapeau d\'étal libre à proximité : approche-toi des allées du Marché.', 'err'); return; }
  const spot = [flag.cell[0] + 2, flag.cell[1]];
  approach({ cell: spot }, 0, () => {
    state.conn.send(msgAction({ id: state.user.id, action: Action.BoothSpawn, x: spot[0], y: spot[1] }));
    setTimeout(() => { if (!state.windows?.booth?.mine) chat('L\'étal n\'a pas pu s\'ouvrir ici (emplacement occupé ou non autorisé).', 'err'); }, 1500);
  });
}

function walkTo(cell) {
  const hero = state.hero;
  const start = hero.step ? hero.step.to : hero.cell;
  const path = findPath(mapView, start, cell, 80);
  if (!path) return;
  hero.steps.length = 0;
  for (const c of path) hero.queueMove(c, { run: !state.walkMode && path.length > 2 });
}

function pickUp(item) {
  approach({ cell: [item.x, item.y] }, 0, () => {
    state.conn.send(msgMapItem({ id: item.id, x: item.x, y: item.y }));
    sound.play('sound/dropitem.wav', 0.4);
  });
}

// Sélection par la silhouette à l'écran (les PNJ sont hauts : cliquer sur leur corps doit marcher).
function pickScreen(cx, cy) {
  let best = null;
  for (const a of state.entities.values()) {
    if (a.dead || !a.group.visible || a.kind === 'player') continue;
    const [wx, wy] = project(...a.pos);
    const sx = (wx - view.left) * innerWidth / (view.right - view.left);
    const sy = (wy - view.top) * innerHeight / (view.bottom - view.top);
    // PNJ : zone de clic large (silhouette entière + nom au-dessus), pour ouvrir leur dialogue sans viser au pixel.
    const npc = a.kind === 'npc';
    const w = (npc ? 38 : 24) * zoom, h = (npc ? Math.max(115, (a.height ?? 90) + 35) : 75) * zoom;
    if (cx < sx - w || cx > sx + w || cy > sy + (npc ? 22 : 12) * zoom || cy < sy - h) continue;
    const d = (Math.abs(cx - sx) + Math.abs(cy - (sy - h / 2)) * 0.5) * (npc ? 0.8 : 1);
    if (!best || d < best.d) best = { a, d };
  }
  return best?.a ?? null;
}

function pickEntity(cell) {
  let best = null;
  for (const a of state.entities.values()) {
    if (a.dead || !a.group.visible) continue;
    const d = Math.max(Math.abs(a.cell[0] - cell[0]), Math.abs(a.cell[1] - cell[1]));
    if (d <= 1 && (!best || d < best.d || (d === best.d && a.kind === 'monster'))) best = { a, d };
  }
  return best?.a ?? null;
}

/* ------------------------------------------------------------------ hero */
let lookTimer = 0;
function refreshHeroLook() {
  clearTimeout(lookTimer);
  lookTimer = setTimeout(async () => {
    if (!state.hero || !state.user) return;
    const e = state.equip;
    try {
      const look = { lookface: state.user.mesh % 10000, hair: state.user.hair, helmet: e[1], armor: e[3], right: e[4], left: e[5], garment: e[9], armorColor: e.armorColor, helmetColor: e.helmetColor };
      if (state.hero.transform) { state.hero.lookArgs = look; return; }   // transformé : l'équipement reviendra à la fin
      await state.hero.setPlayerLook(look);
      state.windows?.renderChar();
    } catch (err) { console.warn('équipement', err.message); }
  }, 200);
}

// Les portails de la carte (passages DMap) : anneau lumineux au sol, comme le tourbillon du client.
const portalMarkers = [];
function addPortalMarkers(m) {
  for (const mk of portalMarkers.splice(0)) { scene.remove(mk); mk.geometry.dispose(); mk.material.dispose(); }
  for (const p of m?.portals ?? []) {
    const [x, y] = project(p.x, p.y);
    const mk = new THREE.Mesh(new THREE.RingGeometry(14, 30, 40),
      new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.55, depthTest: false }));
    mk.scale.set(1, 0.5, 1);
    mk.position.set(x, -y, 0);
    mk.renderOrder = (p.x + p.y) * 10;
    scene.add(mk);
    portalMarkers.push(mk);
  }
}

async function loadMap(mapId) {
  $('loading').style.display = 'flex';
  $('loading').textContent = 'Chargement de la carte…';
  clearEntities();
  await mapView.load(mapId);
  state.mapId = mapId;
  state.windows?.setMap(mapId);
  addPortalMarkers(mapView.data);
  state.portalLock = false;
  $('loading').style.display = 'none';
}

async function enterWorld(mapId, x, y, direction) {
  const u = state.user;
  try {
    state.catalogs ??= await fetch('/c3/catalogs.json').then((r) => r.json());
    await effects.loading;
    state.catalogs.fx = effects.cat;
    globalThis.__magicDesc = state.catalogs.magicdesc;   // descriptions des compétences (bulles, passifs)
    state.data ??= await fetch('/data/game.json').then((r) => r.json());
    state.ui ??= new UI({
      data: state.data,
      getWeapons: () => state.weaponSkills,
      onUse: (it, slot) => {
        if (state.social?.trade && it.position === 0) { state.social.offer(it); return; }
        if ([1100003, 1100006, 1100009].includes(it.itemtype) && it.position === 0) { state.windows?.openSash(it); return; }
        if (it.itemtype === 723788 || it.itemtype === 723789) {   // ticket débutant / bonus : rien à « utiliser »
          chat('Ce ticket s\'échange chez MasterLi (Marché, 319, 232) contre une arme Super de ton choix.', 'sys');
          return;
        }
        const lv = state.data.items[it.itemtype]?.lv ?? 0;
        if (slot && lv > state.user.level) { chat(`${state.data.items[it.itemtype].n} : niveau ${lv} requis.`, 'err'); return; }
        const ws = state.data.items[it.itemtype]?.ws ?? 0, wsub = Math.floor(it.itemtype / 1000) % 1000;
        const mine = state.weaponSkills?.get(wsub)?.level ?? 0;
        if (ws && mine < ws) { chat(`${state.data.items[it.itemtype].n} : maîtrise de cette arme niveau ${ws} requise (tu es niveau ${mine}).`, 'err'); return; }
        state.conn.send(msgItem({ id: it.uid, command: slot, action: ItemAction.InventoryEquip }));
      },
      onUnequip: (it, pos) => state.conn.send(msgItem({ id: it.uid, command: pos, action: ItemAction.EquipmentRemove })),
      onSkill: (type) => castSkill(type, state.hero),
      onAnswer: (option, text) => state.conn.send(msgDialogAnswer({ option, text })),
      onRevive: (here) => state.conn.send(msgAction({ id: state.user.id, action: Action.CharacterRevive, command: here ? 1 : 0 })),
      onBuy: (npc, type, n = 1) => {
        const d = state.data.items[type] ?? {}, cpShop = (state.data.shops[npc] ?? []).some(([g, m]) => g === type && m === 1);
        if (cpShop && (state.user.cps ?? 0) < (d.cp ?? 0) * n) { chat(`Il faut ${(d.cp ?? 0) * n} CPs pour ${n} × ${d.n} (tu en as ${state.user.cps ?? 0}).`, 'err'); return; }
        if (!cpShop && state.user.silver < (d.p ?? 0) * n) { chat(`Il faut ${(d.p ?? 0) * n} argent pour ${n} × ${d.n}.`, 'err'); return; }
        state.conn.send(msgItemEx({ id: npc, command: type, action: ItemAction.ShopPurchase, argument: n }));
      },
      onSell: (npc, it) => { if (it.bound) { chat('Objet gratuit (lié) : il ne peut pas être vendu.', 'err'); return; } state.conn.send(msgItemEx({ id: npc, command: it.uid, action: ItemAction.ShopSell })); },
      onDrop: (it) => state.conn.send(msgItem({ id: it.uid, action: 37 })),
    });
    if (!state.classic) {
      const ui = state.ui;
      state.windows = new Windows({
        ui, data: state.data, P, chat,
        send: (buf) => state.conn.send(buf),
        gm: (text) => state.conn.send(msgTalk({ id: state.user.id, mesh: state.user.mesh, sender: state.user.name, message: text })),
        isAdmin: () => state.admin,
        getPreview: () => ({ cat: state.catalogs, look: state.hero?.lookArgs }),
        onOptions: (o) => applyOptions(o),
        getUser: () => state.user,
        getNoble: () => { const n = buffs().noble; return n && { rank: n.rank, title: nobleTitle(n.rank, (state.user?.mesh ?? 0) % 10000) }; },
        getWeapons: () => state.weaponSkills ?? new Map(),
        getGuild: () => { const g = state.guild?.mine; return g && { name: state.guild.nameOf(g.id), rank: rankName(g.rank) }; },
      });
      state.classic = new ClassicBar({
        ui, data: state.data, chat, onChar: (tab) => state.windows.toggleChar(tab),
        onPk: (mode) => state.conn.send(msgAction({ id: state.user.id, action: Action.PkMode, command: mode })),
        onWalk: (walk) => { state.walkMode = walk; },
        onToggleMap: () => { const m = $('minimap'); m.style.visibility = m.style.visibility === 'hidden' ? 'visible' : 'hidden'; },
        onSound: () => { const on = sound.toggle(); chat(on ? 'Son activé.' : 'Son coupé.', 'sys'); },
        // Compétence XP : sur soi (Superman, Cyclone…) elle part tout de suite ; sinon elle devient la compétence active.
        // Compétence d'un raccourci F1–F10 : sur soi elle part tout de suite, sinon elle devient la compétence active.
        onOptions: () => state.windows.toggleOptions(),
        onEmotes: () => toggleEmotes(),
        onEmote: (cmd) => doEmote(cmd),
        onHotSkill: (type) => {
          const m = state.data.magic[type];
          if (m?.target === 2 && m.xp !== 1) castSkill(type, state.hero);
          else if (m?.xp === 1) { if (state.user.xpFull) state.classic.onXpSkill(type); else chat('La jauge XP n\'est pas encore pleine.', 'sys'); }
          else ui.selectSkill(type);
        },
        onXpSkill: (type) => {
          if (state.data.magic[type]?.target === 2) castSkill(type, state.hero);
          else { ui.selectSkill(type); chat('Compétence XP prête : clic droit sur une cible.', 'sys'); }
        },
      });
      // Chasse automatique : panneau dans les fenêtres classiques, bouton latéral et touche H.
      state.hunt = new AutoHunt({
        state, chat, attack, castSkill, skillReady, pickUp, walkTo, stopBattle,
        useItem: (it) => state.ui.onUse(it, 0),
      });
      state.windows.addHunt(state.hunt);
      state.touch = new Touch({
        state, canvas, ui, classic: state.classic, windows: state.windows, hunt: state.hunt, chat,
        attack, talkTo, pickUp, castSkill,
        zoomBy: (k) => { zoom = Math.min(2, Math.max(0.5, zoom * k)); },
        toggleMap: () => $('mini-big').click(),
      });
      applyOptions(state.windows.opts);
      const setStatus = ui.setStatus.bind(ui);
      ui.setStatus = (u) => {
        setStatus(u); state.classic.status(u); state.windows.renderChar();
        $('inv-money').textContent = (u.silver ?? 0).toLocaleString('fr-FR'); $('inv-cps').textContent = (u.cps ?? 0).toLocaleString('fr-FR');
      };
      const press = state.classic.press.bind(state.classic);
      state.classic.press = (key) => {
        if (key === 'team') return social().toggleTeam();
        if (key === 'friend') return social().toggleFriends();
        if (key === 'trade') return chat('Pour échanger, clique sur un joueur puis « Proposer un échange ».', 'sys');
        return press(key);
      };
      setInterval(() => state.social?.team.length && state.social.renderTeam(), 1000);
      state.windows.onGuild = () => guild().toggle();
      state.windows.onRelation = (k) => relations().toggle(k);
      state.guide = new Guide({
        state, chat, travel,
        openWindow: (w) => document.querySelector(`#cside button[data-w="${w}"]`)?.click(),
      });
      state.windows.onGuide = () => state.guide.toggle();
      state.events = new Events({ travel: (where) => state.guide.go({ where }), announce });
      state.bossbar ??= new BossBar(state);
      state.windows.onEvents = () => state.events.toggle();
      state.windows.onOpenBooth = openOwnBooth;
      buffs();
      addEventListener('keydown', (e) => { if ((e.key === 'g' || e.key === 'G') && document.activeElement?.tagName !== 'INPUT') guild().toggle(); });
      const renderSkills = ui.renderSkills.bind(ui);
      ui.renderSkills = () => { renderSkills(); state.classic.skills(); state.windows.renderChar(); };
      const renderInv = ui.renderInventory.bind(ui);
      ui.renderInventory = () => { renderInv(); state.classic?.skills(); };   // quantités des objets en raccourci
    }
    ensureAdmin();
    for (const it of state.pendingItems ?? []) state.ui.setItem(it);
    for (const sk of state.pendingSkills ?? []) state.ui.setSkill(sk.magic, sk.level, sk.exp);
    state.pendingItems = state.pendingSkills = null;
    await loadMap(mapId);
    const hero = new Actor(state.catalogs, { id: u.id, kind: 'player', name: u.name, x, y, direction: direction % 8 });
    await hero.setPlayerLook({ lookface: u.mesh % 10000, hair: u.hair });
    hero.onStep = (s) => {
      if (s.jump || s.silent) return;
      const d = dirTo(s.to[0] - s.from[0], s.to[1] - s.from[1]);
      state.conn.send(msgWalk({ id: u.id, direction: d, mode: s.run ? 1 : 0 }));
    };
    hero.onArrive = checkPortal;
    scene.add(hero.group);
    state.hero = hero;
    if (state.user.statusFlag != null) hero.setStatus(state.user.statusFlag);
  } catch (e) {
    $('loading').style.display = 'flex';
    $('loading').textContent = `Erreur : ${e.message}`;
    return;
  }
  for (const a of [Action.LoginInventory, Action.LoginRelationships, Action.LoginProficiencies, Action.LoginSpells, Action.LoginGuild, Action.LoginComplete])
    state.conn.send(msgAction({ id: u.id, action: a }));
  $('chat').style.display = 'block';
  $('chat-tools').style.display = 'flex';
  state.classic.show();
  state.windows.show();
  state.windows.setMap(state.mapId);
  state.classic.skills();
  state.ui.setStatus(u);
  syncEquipment();
}

async function changeMap(mapId, x, y, direction) {
  const hero = state.hero;
  if (mapId !== state.mapId) {
    try { await loadMap(mapId); }
    catch { chat(`Carte ${mapId} pas encore exportée.`, 'sys'); $('loading').style.display = 'none'; }
  }
  hero.teleport(x, y);
  hero.direction = direction % 8;
  state.portalLock = false;
}

function checkPortal() {
  const hero = state.hero, m = mapView.data;
  if (!hero || !m || state.portalLock) return;
  const [x, y] = hero.cell;
  if (m.portals.some((p) => Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1)) {
    state.portalLock = true;
    const sent = performance.now(), mapId = state.mapId;
    state.conn.send(msgAction({ id: state.user.id, action: Action.MapPortal, x, y }));
    setTimeout(() => {
      state.portalLock = false;
      if ((state.lastTeleport ?? 0) > sent || state.mapId !== mapId || !state.admin) return;
      // Pas de réponse : le serveur nous croit ailleurs. On recale sa position sur la nôtre, puis on reprend le portail.
      state.conn.send(msgTalk({ id: state.user.id, mesh: state.user.mesh, sender: state.user.name, message: `/chgmap ${mapId} ${x} ${y}` }));
      setTimeout(() => state.conn.send(msgAction({ id: state.user.id, action: Action.MapPortal, x, y })), 900);
    }, 2500);
  }
}

/* ------------------------------------------------------------------ input */
function cellAt(clientX, clientY) {
  const wx = view.left + (clientX / innerWidth) * (view.right - view.left);
  const wy = view.top + (clientY / innerHeight) * (view.bottom - view.top);
  const [cx, cy] = mapView.unproject(wx, wy);
  return [Math.round(cx), Math.round(cy)];
}

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const hero = state.hero, skill = state.ui?.activeSkill;
  if (!hero || hero.dead) return;
  const cell = cellAt(e.clientX, e.clientY);
  let ent = pickScreen(e.clientX, e.clientY) ?? pickEntity(cell);
  if (ent?.pet) ent = null;   // familier : un clic dessus ne l'attaque pas
  // Sans compétence active, le clic droit agit comme le clic gauche sur une cible (attaquer / parler).
  if (!skill) { if (ent?.kind === 'monster' || ent?.attackable) attack(ent); else if (ent?.kind === 'npc') talkTo(ent); return; }
  // Sorts en ligne lancés au sol : on vise un point au bout de la portée, dans la direction exacte du curseur
  // (un clic près du personnage donnait sinon une direction grossière, limitée par la grille).
  const ms = state.data.magic[skill];
  if (!(ent && ent.kind !== 'npc') && ms?.sort === 14) {
    const wx = view.left + (e.clientX / innerWidth) * (view.right - view.left);
    const wy = view.top + (e.clientY / innerHeight) * (view.bottom - view.top);
    const [fx, fy] = mapView.unproject(wx, wy), h = hero.step ? hero.step.to : hero.cell;
    const dx = fx - h[0], dy = fy - h[1], len = Math.hypot(dx, dy);
    if (len > 0.3) {
      const r = Math.max(4, ms.range ?? 8);
      castSkill(skill, null, [Math.round(h[0] + dx / len * r), Math.round(h[1] + dy / len * r)]);
      return;
    }
  }
  castSkill(skill, ent && ent.kind !== 'npc' ? ent : null, cell);
});

let hoverCell = null;
canvas.addEventListener('mousemove', (e) => { if (state.hero) hoverCell = cellAt(e.clientX, e.clientY); });

canvas.addEventListener('mousedown', (e) => {
  const hero = state.hero;
  if (!hero || e.button !== 0) return;
  state.ui?.closeDialog();
  if (state.ui?.shopNpc) state.ui.closeShop();
  const target = cellAt(e.clientX, e.clientY);
  if (hero.dead) return;
  // Maj + clic : le personnage se tourne vers le point cliqué, sans bouger (comme le client d'origine).
  if (e.shiftKey && !e.ctrlKey) {
    const c = hero.step ? hero.step.to : hero.cell;
    if (target[0] === c[0] && target[1] === c[1]) return;
    hero.direction = dirToward(c[0], c[1], target[0], target[1]);
    state.conn.send(msgAction({ id: state.user.id, action: 79, x: c[0], y: c[1], direction: hero.direction }));
    return;
  }
  const ent = pickScreen(e.clientX, e.clientY) ?? pickEntity(target);
  const near = (g, r) => Math.abs(g.x - target[0]) <= r && Math.abs(g.y - target[1]) <= r;
  const loot = [...state.ground.values()].find((g) => near(g, 0)) ?? (!ent && [...state.ground.values()].find((g) => near(g, 1)));
  if (loot && !e.ctrlKey) { pickUp(loot); return; }   // Ctrl + clic sur un objet : on saute dessus (puis on le ramasse)
  if (ent?.kind === 'monster' && !ent.pet) { attack(ent); return; }
  if (ent?.kind === 'npc' && ent.attackable) { attack(ent); return; }
  if (ent?.kind === 'npc') { talkTo(ent); return; }
  if (ent?.kind === 'player' && ent !== hero && !hero.ghost) { social().playerMenu(ent, e.clientX, e.clientY); return; }
  state.attackTarget = 0;
  state.hunt?.stop('Chasse automatique arrêtée (déplacement manuel).');
  hero.onArrive = checkPortal;
  if (loot) { target[0] = loot.x; target[1] = loot.y; }
  if (!mapView.walkable(...target)) return;
  hero.steps.length = 0;                           // drop queued steps, finish the current one
  const start = hero.step ? hero.step.to : hero.cell;
  if (e.ctrlKey && !hero.ghost && !hero.flying) {   // Ctrl + clic : saut ; un fantôme ne saute pas (le serveur le refuse), en vol on plane
    const dist = Math.max(Math.abs(target[0] - start[0]), Math.abs(target[1] - start[1]));
    if (dist === 0 || dist > 16) return;
    state.conn.send(msgAction({ id: state.user.id, action: Action.MapJump, command: (target[1] << 16) | target[0], x: start[0], y: start[1], direction: hero.direction }));
    hero.queueMove(target, { jump: true });
    if (loot) hero.onArrive = () => { hero.onArrive = checkPortal; pickUp(loot); };
    sound.play('sound/jump.wav', 0.4);
    return;
  }
  const path = findPath(mapView, start, target, 80);
  if (!path) return;
  const run = !state.walkMode && path.length > 2 && !hero.flying;
  for (const c of path) hero.queueMove(c, { run });
});

// Chat: Enter opens the input, Enter again sends (GM commands start with '/').
addEventListener('keydown', (e) => {
  const input = $('chat-input');
  if (e.key !== 'Enter' || !state.hero) return;
  if (document.activeElement !== input) { input.style.display = 'block'; input.focus(); e.preventDefault(); return; }
  const text = input.value.trim();
  input.value = '';
  input.style.display = 'none';
  input.blur();
  if (!text) return;
  // « !texte » : canal de guilde, « #texte » : canal d'équipe.
  const ch = text[0] === '!' ? 2004 : text[0] === '#' ? 2003 : 0;
  if (ch && text.length > 1) {
    state.conn.send(msgTalk({ id: state.user.id, mesh: state.user.mesh, sender: state.user.name, message: text.slice(1).trim(), channel: ch }));
    return;
  }
  const w = /^@(\S+)\s+(.+)$/.exec(text);   // « @Nom message » : chuchotement (canal 2001)
  if (w) {
    state.conn.send(msgTalk({ id: state.user.id, mesh: state.user.mesh, sender: state.user.name, recipient: w[1], message: w[2], channel: 2001 }));
    chat(`→ ${w[1]} : ${w[2]}`, 'sys');
    return;
  }
  state.conn.send(msgTalk({ id: state.user.id, mesh: state.user.mesh, sender: state.user.name, message: text }));
  if (!text.startsWith('/')) chat(`${state.user.name} : ${text}`);
});

/* ------------------------------------------------------------------ minimap */
const mini = { img: null, id: 0, S: 0 };   // S = pixels de carte par pixel de minimap ; 0 = carte entière
const MAP_NAMES = { 1002: 'Twin City', 1011: 'Phoenix Castle', 1020: 'Ape Mountain', 1000: 'Desert City', 1015: 'Bird Island',
  1036: 'Market', 1004: 'JobCenter', 1010: 'Village', 1039: 'Training Ground', 1038: 'Guild Area', 1001: 'Mystic Castle',
  1005: 'Arena', 1006: 'Stable', 1008: 'Grocery', 1028: 'Mine', 1013: 'Monster Lair', 1076: 'Adventure Zone',
  2021: 'Dis City — HellGate', 2022: 'Dis City — HellHall', 2023: 'Dis City — HellCloister', 2024: 'Dis City — BattleFormation', 1508: 'Arène PK' };
for (const [id, f] of [['mini-in', 0.5], ['mini-out', 2]])
  $(id).onclick = () => { mini.S = Math.min(miniFit(), Math.max(4, (mini.S || miniFit()) * f)); };
/** Échelle où toute la carte tient dans la minimap : on ne dézoome jamais au-delà des bords. */
function miniFit() {
  const m = mapView.data, c = $('minimap-c');
  return m ? Math.max(4, m.pixelWidth / c.width, m.pixelHeight / c.height) : 16;
}
function drawMinimap() {
  const m = mapView.data;
  if (!m) return;
  if (mini.id !== m.id) { mini.id = m.id; mini.S = 0; mini.img = new Image(); mini.img.src = `/maps/${m.id}.mini.webp`; $('minimap').style.display = 'block'; }
  const c = $('minimap-c'), ctx = c.getContext('2d');
  const [hx, hy] = project(...state.hero.pos);
  const S = Math.min(mini.S || miniFit(), miniFit()), iw = m.pixelWidth / S, ih = m.pixelHeight / S;
  const ox = iw > c.width ? Math.min(iw - c.width, Math.max(0, hx / S - c.width / 2)) : (iw - c.width) / 2;
  const oy = ih > c.height ? Math.min(ih - c.height, Math.max(0, hy / S - c.height / 2)) : (ih - c.height) / 2;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
  if (mini.img.complete && mini.img.naturalWidth) ctx.drawImage(mini.img, -ox, -oy, mini.img.naturalWidth * 16 / S, mini.img.naturalHeight * 16 / S);
  const pos = `${MAP_NAMES[m.id] ?? 'Carte ' + m.id}  (${state.hero.cell[0]}, ${state.hero.cell[1]})`;
  $('minimap-pos').textContent = pos;
  $('infobar').textContent = `${pos} · ping ${state.ping ?? '—'} ms · ${state.entities.size} autour`;
  const dot = (cx, cy, color, r = 2) => { const [x, y] = project(cx, cy); ctx.fillStyle = color; ctx.fillRect(x / S - ox - r, y / S - oy - r, r * 2, r * 2); };
  for (const p of m.portals) dot(p.x, p.y, '#b46bff', 3);
  for (const g of state.ground.values()) dot(g.x, g.y, '#ffe27a', 1.5);
  for (const a of state.entities.values()) if (!a.dead) dot(a.pos[0], a.pos[1], a.kind === 'monster' ? '#ff4a3a' : a.kind === 'npc' ? '#5ac8ff' : '#ffffff', 1.5);
  dot(state.hero.pos[0], state.hero.pos[1], '#4dff6a', 2.5);
}
$('sound-btn').onclick = () => { $('sound-btn').style.opacity = sound.toggle() ? 1 : 0.4; };
const pref = (k, v) => { if (v === undefined) return prefs.get('co-' + k); prefs.set('co-' + k, v); };
function setBigMap(big) {
  const c = $('minimap-c');
  c.width = c.height = big ? Math.min(560, innerHeight - 260) : 200;
  mini.S = 0;   // carte entière
}
$('mini-big').onclick = () => setBigMap($('minimap-c').width === 200);
addEventListener('keydown', (e) => {
  if (document.activeElement?.tagName === 'INPUT') return;
  if (e.key === 'm' || e.key === 'M') $('mini-big').click();
});
// Chat : taille du texte réglable, masquable ; réglage gardé dans le navigateur.
let chatFs = Number(pref('chatFs')) || (matchMedia('(pointer: coarse)').matches ? 11 : 13);   // plus petit sur téléphone
const applyChat = () => document.documentElement.style.setProperty('--chat-fs', `${chatFs}px`);
applyChat();
$('chat-tools').onclick = (e) => {
  const c = e.target.closest('button')?.dataset.c; if (!c) return;
  if (c === 'h') { const ch = $('chat'); ch.style.visibility = ch.style.visibility === 'hidden' ? 'visible' : 'hidden'; return; }
  chatFs = Math.min(20, Math.max(9, chatFs + (c === '+' ? 1 : -1)));
  pref('chatFs', chatFs); applyChat();
};
setInterval(() => state.conn?.sendJson({ op: 'ping', t: performance.now() }), 3000);
fetch('/version.json').then((r) => r.json()).then((v) => { $('version').textContent = `Conquer 5187 · version ${v.commit} du ${v.date}`; })
  .catch(() => { $('version').textContent = 'Conquer 5187'; });

/* ------------------------------------------------------------------ frame loop */
function frame(now) {
  requestAnimationFrame(frame);
  const hero = state.hero;
  if (hero && mapView.data) {
    hero.update(now, project);
    if (hero.label) hero.label.visible = state.options?.names !== false;
    let [px, py] = project(hero.pos[0], hero.pos[1]);
    const w = innerWidth / zoom, h = innerHeight / zoom;
    const PW = mapView.data.pixelWidth, PH = mapView.data.pixelHeight;
    px = PW > w ? Math.min(PW - w / 2, Math.max(w / 2, px)) : PW / 2;
    py = PH > h ? Math.min(PH - h / 2, Math.max(h / 2, py)) : PH / 2;
    view = { left: px - w / 2, right: px + w / 2, top: py - h / 2, bottom: py + h / 2 };
    camera.left = view.left; camera.right = view.right; camera.top = -view.top; camera.bottom = -view.bottom;
    camera.updateProjectionMatrix();
    mapView.update(view, now);
    effects.update(now);
    for (const mk of portalMarkers) { mk.material.opacity = 0.35 + 0.25 * Math.sin(now / 300); }
    for (const a of state.entities.values()) {
      const far = Math.max(Math.abs(a.pos[0] - hero.pos[0]), Math.abs(a.pos[1] - hero.pos[1])) > VIEW_RANGE;
      a.group.visible = !far;
      if (!far) a.update(now, project);
      if (a.label && a.kind !== 'monster') a.label.visible = state.options?.names !== false;
      if (a.label && a.kind === 'monster')   // monster names only on hover, like the original client
        a.label.visible = !!hoverCell && Math.abs(a.cell[0] - hoverCell[0]) <= 1 && Math.abs(a.cell[1] - hoverCell[1]) <= 1;
    }
    if (now - (state.groundPruned ?? 0) > 1000) { state.groundPruned = now; pruneGround(now); }
    animateGround(now);
    drawMinimap();
    sound.updateMusic(state.mapId, hero.cell[0], hero.cell[1]);
    $('hud-pos').textContent = `Carte ${state.mapId} · (${hero.cell[0]}, ${hero.cell[1]}) · ${state.entities.size} entités`;
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

/* ------------------------------------------------------------------ forms */
// Accueil : connexion, ou création de compte (le compte créé se connecte directement).
let signupMode = false;
$('signup-toggle').addEventListener('click', (e) => {
  e.preventDefault();
  signupMode = !signupMode;
  $('pass2-row').hidden = !signupMode;
  $('pass2').required = signupMode;
  $('login-btn').textContent = signupMode ? 'Créer le compte' : 'Entrer';
  $('signup-toggle').textContent = signupMode ? 'J\'ai déjà un compte : me connecter' : 'Pas encore de compte ? Créer un compte';
  $('pass').autocomplete = signupMode ? 'new-password' : 'current-password';
  $('login-error').textContent = ''; $('login-error').classList.remove('ok');
});
$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('login-error');
  err.textContent = ''; err.classList.remove('ok');
  state.account = $('user').value.trim();
  state.password = $('pass').value;
  if (signupMode) {
    if (!/^[A-Za-z0-9]{4,15}$/.test(state.account)) { err.textContent = 'Nom de compte : 4 à 15 lettres ou chiffres, sans accent ni espace.'; return; }
    if (!/^[\x21-\x7e]{6,15}$/.test(state.password)) { err.textContent = 'Mot de passe : 6 à 15 caractères, sans espace ni accent.'; return; }
    if (state.password !== $('pass2').value) { err.textContent = 'Les deux mots de passe ne sont pas identiques.'; return; }
  }
  $('login-btn').disabled = true;
  try {
    if (signupMode) {
      await signup(wsUrl, state.account, state.password);
      $('signup-toggle').click();
      err.textContent = 'Compte créé ! Connexion…'; err.classList.add('ok');
    }
    await connect(state.account, state.password);
  } catch (ex) { err.classList.remove('ok'); err.textContent = ex.message; }
  finally { $('login-btn').disabled = false; }
});

for (const group of ['bodies', 'classes']) {
  $(group).addEventListener('click', (e) => {
    const c = e.target.closest('.choice'); if (!c) return;
    for (const x of $(group).children) x.classList.toggle('on', x === c);
  });
}

/** Création de personnage : écran d'origine (parchemin, héros en défilement) si ses images ont été exportées,
 *  sinon le formulaire simple. */
async function openCreate() {
  show('create');
  if (!state.createScreen) {
    const cs = new CreateScreen({
      onCreate: (name, body, profession) => state.conn.send(msgRegister({ account: state.account, name, body, profession })),
      onBack: () => location.reload(),
    });
    state.createScreen = (await cs.load()) ? cs : false;
  }
  if (state.createScreen) state.createScreen.mount($('create'));
  else $('cname').focus();
}

$('create-form').addEventListener('submit', (e) => {
  e.preventDefault();
  $('create-error').textContent = '';
  $('create-btn').disabled = true;
  const body = Number($('bodies').querySelector('.on').dataset.v);
  const profession = Number($('classes').querySelector('.on').dataset.v);
  state.conn.send(msgRegister({ account: state.account, name: $('cname').value.trim(), body, profession }));
});
