// Actors (players, monsters, NPCs): C3 model assembly, CPU skinning and movement.
// Skinning follows the Preservation CO client (Apache-2.0): bone palette =
// initial * motion(bone, frame) * attachment, rotated by facing, projected with the
// 45° Conquer camera at 0.75 scale.
import * as THREE from '../vendor/three.module.js';
import { effMaterial, EffInstance } from './effects.js';

const b64 = (s, T) => { const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); return new T(b.buffer); };
const cache = new Map();
const cached = (url) => {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(url)))).catch((e) => { cache.delete(url); throw e; }));
  return cache.get(url);
};
const texCache = new Map();
function c3Texture(id) {
  if (!texCache.has(id)) {
    const t = new THREE.TextureLoader().load(`/c3/tex/${id}.webp`);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(id, t);
  }
  return texCache.get(id);
}

export const ACT = { idle: 100, walkL: 110, walkR: 111, runL: 120, runR: 121, jump: 130, attack: 401, hurt: 320, die: 330, sit: 260 };
export const DX = [0, -1, -1, -1, 0, 1, 1, 1];
export const DY = [1, 1, 0, -1, -1, -1, 0, 1];
export function dirTo(dx, dy) {
  const sx = Math.sign(dx), sy = Math.sign(dy);
  for (let d = 0; d < 8; d++) if (DX[d] === sx && DY[d] === sy) return d;
  return 0;
}
/** Orientation continue (0..8, fractions comprises) d'une case vers une autre : rotation exacte des effets (360°). */
export function dirExact(fx, fy, tx, ty) {
  const d = (Math.atan2(ty - fy, tx - fx) * 180 / Math.PI - 90) / 45;
  return ((d % 8) + 8) % 8;
}
export function dirToward(fx, fy, tx, ty) {
  const a = Math.atan2(ty - fy, tx - fx);          // sector of the screen-agnostic cell delta
  const oct = Math.round(a / (Math.PI / 4));
  const dx = Math.round(Math.cos(oct * Math.PI / 4)), dy = Math.round(Math.sin(oct * Math.PI / 4));
  return dirTo(dx, dy);
}

function mul(a, b, out = new Float32Array(16)) {
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++)
      out[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + a[r * 4 + 3] * b[12 + c];
  return out;
}
const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const decodeMotion = (m) => ({ bones: m.bones, frames: m.frames, keys: m.keyFrames, mats: b64(m.matrices, Float32Array) });

function matrixAt(motion, bone, frame, out) {
  if (!motion || bone >= motion.bones || !motion.keys.length) { out.set(IDENTITY); return out; }
  const f = motion.frames > 0 ? ((frame % motion.frames) + motion.frames) % motion.frames : frame;
  let bi = 0, ai = motion.keys.length - 1;
  for (let i = 0; i < motion.keys.length; i++) {
    if (motion.keys[i] <= f) bi = i;
    if (motion.keys[i] >= f) { ai = i; break; }
  }
  const stride = motion.bones * 16, base = bone * 16;
  const L = motion.mats.subarray(bi * stride + base, bi * stride + base + 16);
  if (motion.keys[bi] === motion.keys[ai]) { out.set(L); return out; }
  const R = motion.mats.subarray(ai * stride + base, ai * stride + base + 16);
  const t = (f - motion.keys[bi]) / (motion.keys[ai] - motion.keys[bi]);
  for (let i = 0; i < 16; i++) out[i] = L[i] + (R[i] - L[i]) * t;
  return out;
}

class Part {
  constructor(mesh, textureId, local, track, blend) {
    this.mesh = mesh;
    this.pos = b64(mesh.pos, Float32Array);
    this.bone = b64(mesh.bone, Int16Array);
    this.matrix = new Float32Array(mesh.matrix);
    this.local = local;
    this.track = track;
    this.out = new Float32Array(mesh.vertices * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.out, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(b64(mesh.uv, Float32Array), 2));
    geo.setIndex(new THREE.BufferAttribute(b64(mesh.idx, Uint16Array), 1));
    this.object = new THREE.Mesh(geo, blend ? effMaterial(textureId, blend[0], blend[1]) : new THREE.MeshBasicMaterial({
      map: c3Texture(textureId), side: THREE.DoubleSide, alphaTest: 0.3,
      transparent: true, depthWrite: true, depthTest: true,   // same pass as map quads: renderOrder layers
    }));
    this.blend = !!blend;
    this.object.frustumCulled = false;
    this.palette = [];
  }
}

function weaponAction(right, left) {
  // Classes du client 5611 : chapelet du Moine (c3/<corps>/610), rapière + pistolet (674), rapière seule (675).
  const rt = Math.floor(right / 1000);
  if (rt === 610) return 610;
  if (rt === 611) return Math.floor(left / 1000) === 612 ? 674 : 675;
  // Ninja à deux katanas : jeu d'animations 672 (une katana seule : 601).
  if (rt === 601 && Math.floor(left / 1000) === 601) return 672;
  if (right && !left) return rt;
  if (!right && left) return 741;
  if (right && left) {
    if (Math.floor(left / 100000) === 9) return 700 + Math.floor(right / 10000);
    if (Math.floor(left / 100000) === 4) return 600 + Math.floor((right % 100000) / 10000) * 10 + Math.floor((left % 100000) / 10000);
    if (Math.floor(right / 1000) === 500) return 500;
  }
  return 0;
}

export function makeLabel(text, color = '#fff') {
  // Noms fins et nets comme dans le client d'origine : police étroite, contour d'un pixel (ombre portée),
  // texture dessinée en double résolution pour rester nette au zoom.
  const k = 2, font = `bold ${12 * k}px Tahoma, "DejaVu Sans", Arial, sans-serif`;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width / k) + 6;
  c.width = w * k; c.height = 16 * k;
  ctx.font = font; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(0,0,0,.9)';
  for (const [dx, dy] of [[1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.fillText(text, (3 + dx * 0.6) * k, (12 + dy * 0.6) * k);
  ctx.fillStyle = color;
  ctx.fillText(text, 3 * k, 12 * k);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 16), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
  m.renderOrder = 1e9;
  return m;
}

const MOVE_ACTS = new Set([ACT.walkL, ACT.walkR, ACT.runL, ACT.runR, ACT.jump]);

export class Actor {
  constructor(cat, { id, kind, name, x, y, direction = 0, labelColor }) {
    this.cat = cat;
    this.id = id;
    this.kind = kind;          // 'player' | 'monster' | 'npc'
    this.name = name;
    this.group = new THREE.Group();
    this.parts = [];
    this.motions = new Map();
    this.motionKeys = new Set(cat.motions);
    this.action = ACT.idle;
    this.actionStart = performance.now();
    this.direction = direction;
    this.cell = [x, y];             // logical cell (server truth for others, prediction for hero)
    this.pos = [x, y];              // rendered position
    this.steps = [];                // queued moves {to:[x,y], dur, jump}
    this.step = null;
    this.rightFoot = false;
    this.height = 90;
    this.ready = false;
    this.labelColor = labelColor;
    if (name) { this.label = makeLabel(name, labelColor); this.group.add(this.label); }
  }

  /** Nouveau nom affiché (poteau de guerre : nom de la guilde propriétaire). */
  setName(name) {
    if (name === this.name) return;
    this.name = name;
    if (this.label) { this.group.remove(this.label); this.label.material.map.dispose(); this.label.material.dispose(); this.label = null; }
    if (name) { this.label = makeLabel(name, this.labelColor); this.group.add(this.label); }
  }

  /* ---------------------------------------------------------------- look */
  async setPlayerLook({ lookface, hair = 0, helmet = 0, armor = 0, garment = 0, right = 0, left = 0, armorColor = 0, helmetColor = 0, npcBody = 0 }) {
    this.lookArgs = { lookface, hair, helmet, armor, garment, right, left, armorColor, helmetColor };
    // Teinture : la couleur (2 noir … 9 blanc) remplace le chiffre des centaines de la texture (1133300 → 1133200 en noir).
    const tint = (tex, color) => (color >= 2 && color <= 9 ? Math.floor(tex / 1000) * 1000 + color * 100 + (tex % 100) : tex);
    // Corps spéciaux des PNJ habillés (Head Abbot : 509) : leur propre armure, les animations d'un corps de joueur.
    const body = npcBody || lookface % 10, mb = npcBody ? this.cat.bodymotion?.[npcBody] ?? 1 : body;
    this.body = mb;
    this.motions.clear();
    this.weaponAction = weaponAction(right, left);
    const C = this.cat;
    // Costume, sinon armure, sinon corps nu (un emplacement vide vaut 0 : il ne doit pas masquer l'armure).
    const armorKey = [garment, armor].filter(Boolean).map((v) => body * 1e6 + Math.floor(v / 10) * 10).find((k) => C.armor[k]) ?? body * 1e6;
    const armorDef = C.armor[armorKey];
    if (!armorDef) throw new Error(`Corps ${lookface} inconnu`);
    const model = await cached(`/c3/obj/${armorDef[0]}.json`);
    const trackOf = (n) => model.meshes.findIndex((m) => m.name === n);
    const bodyIndex = trackOf('v_body');
    const dyed = armor && armorKey === body * 1e6 + Math.floor(armor / 10) * 10;
    const parts = [new Part(model.meshes[bodyIndex], dyed ? tint(armorDef[1], armorColor) : armorDef[1], null, bodyIndex)];
    const attach = async (def, track) => {
      if (!def || track < 0) return;
      try {
        const m = await cached(`/c3/obj/${def[0]}.json`);
        parts.push(new Part(m.meshes[0], def[1], m.motions[0] ? decodeMotion(m.motions[0]) : null, track));
      } catch { /* missing part */ }
    };
    // Un costume (garment) masque le casque : on affiche alors la coiffure.
    let head = helmet && !garment ? C.armet[body * 1e6 + Math.floor(helmet / 10) * 10] : null;
    if (head && helmetColor) head = [head[0], tint(head[1], helmetColor)];
    // Costumes à capuche (DarkWizard 181x5x) : la capuche couvre la tête, on n'affiche pas la coiffure.
    const hood = Math.floor(garment / 1000) === 181 && Math.floor((garment % 100) / 10) === 5;
    if (head || !hood) await attach(head ?? C.armet[body * 1e6 + 119000 + hair], trackOf('v_armet'));
    // L'arc se tient dans la main gauche (le serveur le range pourtant dans l'emplacement « main droite »).
    const bow = Math.floor(right / 1000) === 500;
    await attach(C.weapon[right] ?? C.weapon[Math.floor(right / 10) * 10], right ? trackOf(bow ? 'v_l_weapon' : 'v_r_weapon') : -1);
    // Les flèches (1050xxx) occupent la main gauche côté serveur mais ne s'affichent pas en main.
    const showLeft = left && Math.floor(left / 1000) !== 1050;
    await attach(C.weapon[left] ?? C.weapon[Math.floor(left / 10) * 10], showLeft ? trackOf('v_l_weapon') : -1);
    // Effets portés par l'arme, animés à leur propre rythme et attachés à l'os de la main qui la tient :
    //  - auras des armes et boucliers Super (Action3DEffect.ini « 999.999.<type>.<niveau><qualité> ») ;
    //  - éclairs/traînées pendant l'attaque (« 999.401.<type>.<niveau><qualité> », armes raffinées et plus).
    const fx = [];
    const fxKey = (item) => `${Math.floor(item / 1000)}.${String(item % 1000).padStart(3, '0')}`;
    const carry = (item, track) => {
      if (!item || track < 0 || !C.fx) return;
      const aura = C.fx.effects[C.fx.aura[fxKey(item)]];
      // split : la partie de l'aura située derrière le personnage est dessinée avant lui (elle ne le traverse plus).
      if (aura) fx.push({ track, inst: new EffInstance(aura, () => this.fxAnchor(track), { forever: true, split: true }) });
      const flash = C.fx.effects[C.fx.flash?.[`401.${fxKey(item)}`]];
      if (flash) fx.push({ track, flash: true, inst: new EffInstance(flash, () => this.fxAnchor(track), { forever: true, emit: false }) });
    };
    carry(right, trackOf(bow ? 'v_l_weapon' : 'v_r_weapon'));
    if (showLeft) carry(left, trackOf('v_l_weapon'));
    await Promise.all(fx.map((f) => f.inst.ready));
    this.setFx(fx);
    this.setParts(parts);
    this.motionFor = (action) => {
      const w = this.weaponAction;
      // À cheval : animations du cavalier (c3/100<corps>/<arme>/…, clés synthétiques ≥ 1e9), puis celles à pied.
      const ride = this.mount ? [(1000 + mb) * 1e6 + w * 1000 + action, (1000 + mb) * 1e6 + action] : [];
      return [...ride, mb * 1e6 + w * 1000 + action, 1e6 + w * 1000 + action, mb * 1e6 + action, 1e6 + action];
    };
    this.intervalFor = (action) => {
      const w = this.weaponAction;
      return [mb * 1e6 + w * 1000 + action, 999e6 + w * 1000 + action, mb * 1e6 + 999000 + action, 999999000 + action];
    };
    await this.ensureMotion(ACT.idle);
    // Marche/course préchargées : sinon le premier petit trajet se faisait en pose d'attente (le personnage glissait).
    // Attaques, saut et coup reçu aussi : enchaîner vite attaque et déplacement montrait la pose d'attente le temps
    // de charger l'animation (« trous », surtout au Ninja à deux katanas).
    for (const a of [ACT.walkL, ACT.walkR, ACT.runL, ACT.runR, ACT.attack, ACT.attack + 1, ACT.attack + 2, ACT.jump, ACT.hurt])
      if (!this.motions.has(a)) this.ensureMotion(a);
    this.ready = true;
  }

  async setMonsterLook(lookface) {
    this.look = lookface;
    // armor.ini [apparence × 1e6] : modèle et texture. Les variantes (Messager, Aide, Roi…) réutilisent le modèle
    // du monstre de base avec leur propre texture (BirdmanMsgr 245 = modèle 205 + texture 245).
    const def = this.cat.armor?.[lookface * 1e6];
    let id = def?.[0] ?? lookface * 1e6, model;
    const tex = def?.[1] ?? id;
    try { model = await cached(`/c3/obj/${id}.json`); }
    catch (e) {
      // Apparences absentes du client 5187 (gardes d'escorte invoqués, chef chauve-souris…) : modèle le plus proche.
      const alt = { 910: 900, 920: 900, 548: 148 }[lookface];
      if (!alt) throw e;
      id = alt * 1e6; model = await cached(`/c3/obj/${id}.json`);
    }
    this.setParts(model.meshes.map((m, i) => new Part(m, tex, null, i)));
    const own = lookface * 1e6;
    this.motionFor = (action) => [own + action, id + action, own + ACT.idle, id + ACT.idle];
    this.intervalFor = (action) => [999999000 + action];
    await this.ensureMotion(ACT.idle);
    this.ready = true;
  }

  async setNpcLook(lookface) {
    // ini/npcex.ini : apparence selon la vie restante (poteau de guerre de guilde…).
    const ex = this.cat.npcex?.[Math.floor(lookface / 10)];
    if (ex) {
      const pct = this.maxHp ? (100 * this.hp) / this.maxHp : 100;
      lookface = (ex.find(([v]) => pct >= v) ?? ex[ex.length - 1])[1];
      if (this.exLook === lookface) return;
      this.exLook = lookface;
    }
    // PNJ habillés du client récent (ini/NpcX.ini) : dessinés comme un joueur équipé.
    const x = this.cat.npcx?.[Math.floor(lookface / 10)];
    if (x) {
      // (Scale de NpcX.ini ignoré : le groupe est à l'origine du monde, l'agrandir déplacerait le PNJ.)
      const [look, hair, helmet, armor, right, left] = x;
      await this.setPlayerLook({ lookface: look, hair, helmet, armor, right, left, npcBody: look >= 100 ? look : 0 });
      this.direction = lookface % 10;
      return;
    }
    const def = this.cat.npc[Math.floor(lookface / 10)];
    if (!def) return;
    this.direction = lookface % 10;
    const simple = this.cat.simple[def[0]] ?? [];
    const parts = [];
    for (let i = 0; i < simple.length; i++) {
      const [obj, tex] = simple[i];
      try {
        const model = await cached(`/c3/obj/${obj}.json`);
        model.meshes.forEach((m, j) => parts.push(new Part(m, tex, null, i + j)));
      } catch { /* missing */ }
    }
    if (!parts.length) return;
    this.setParts(parts);
    this.motionFor = () => [def[1]];
    this.intervalFor = () => [];
    await this.ensureMotion(ACT.idle);
    this.ready = true;
  }

  setFx(list) {
    for (const f of this.fx ?? []) { this.group.remove(f.inst.group); f.inst.dispose(); }
    this.fx = list;
    for (const f of list) this.group.add(f.inst.group);
  }

  fxAnchor(track) {
    const a = this.fxAt;
    if (!a) return null;
    const clk = this.fxClock;
    // Attache à un instant quelconque (traînées échantillonnées entre deux images).
    const attAt = clk ? (t) => matrixAt(clk.m.tracks[track] ?? clk.m.tracks[0], 0, clk.frameAt(t), new Float32Array(16)) : null;
    return [a[0], a[1], a[2], this.direction, a[3][track], attAt];
  }

  /** Transformation (WaterElf, NightDevil, Golem… et fantôme 98/99 à la mort) : modèle de monstre à la place du joueur. */
  /** Nom de guilde au-dessus du nom du joueur (vide = aucune). */
  setGuild(name, rel = '') {
    if (this.guildName === name && this.guildRel === rel) return;
    this.guildName = name; this.guildRel = rel;
    this.refreshSubtitle();
  }

  /** Titre de noblesse / de fleurs, affiché avec la guilde au-dessus du nom. */
  setBadge(text) {
    if (this.badge === text) return;
    this.badge = text;
    this.refreshSubtitle();
  }

  refreshSubtitle() {
    if (this.guildLabel) { this.group.remove(this.guildLabel); this.guildLabel.material.map.dispose(); this.guildLabel.material.dispose(); this.guildLabel = null; }
    const text = [this.badge, this.guildName && `[${this.guildName}]`].filter(Boolean).join(' ');
    if (text) { this.guildLabel = makeLabel(text, this.badge && !this.guildName ? '#ffd36a' : ({ ally: '#8fd3ff', enemy: '#ff8a7a' }[this.guildRel] ?? '#9fe39f')); this.group.add(this.guildLabel); }
  }

  /** Monture (état RIDING du serveur) : cheval c3/Mount/801 sous le personnage, animations de cavalier. */
  async setRiding(on) {
    on = !!on && this.kind === 'player';
    if (!!this.mount === on) return;
    if (!on) {
      for (const p of this.mount.parts) { this.group.remove(p.object); p.object.geometry.dispose(); p.object.material.dispose(); }
      this.mount = null; this.motions.clear(); this.ensureMotion(ACT.idle);
      return;
    }
    const mount = { parts: [], motions: new Map() };
    this.mount = mount;
    try {
      const model = await cached('/c3/obj/8010000.json');
      if (this.mount !== mount) return;
      model.meshes.forEach((m, i) => {
        if (m.name === 'v_body') mount.parts.push(new Part(m, 8010000 + (this.mountColor ?? 0) * 100, null, i));
        if (m.name === 'v_mount') mount.seat = new Part(m, 0, null, i);   // point d'attache du cavalier (non affiché)
      });
      for (const p of mount.parts) this.group.add(p.object);
    } catch { /* modèle indisponible : le cavalier s'affiche seul */ }
    this.motions.clear(); this.ensureMotion(ACT.idle);
  }

  async mountMotion(action) {
    const mm = this.mount?.motions;
    if (!mm || mm.has(action)) return;
    mm.set(action, undefined);
    try { const doc = await cached(`/c3/mot/${8010000000 + action}.json`); mm.set(action, { tracks: doc.motions.map(decodeMotion), interval: 33 }); }
    catch { mm.set(action, null); }
  }

  async setTransform(lookface) {
    lookface = lookface || 0;
    if ((this.transform ?? 0) === lookface) return;
    const back = this.lookArgs;
    this.transform = lookface;
    if (lookface) { const keep = back; await this.setMonsterLook(lookface); this.lookArgs = keep; this.look = 0; }
    else if (back) await this.setPlayerLook(back);
  }

  /** Effets d'état (ini/statuseffect.ini) selon le drapeau d'état du serveur : bouclier, poison, Superman, Cyclone… */
  setStatus(flags) {
    const cat = this.cat.fx;
    this.statusFlags = flags;
    if (flags == null) return;
    const f = BigInt(Math.trunc(flags ?? 0)), want = new Set();
    this.flying = ((f >> 27n) & 1n) === 1n;      // FLY (28)
    this.cyclone = ((f >> 23n) & 1n) === 1n;     // CYCLONE (24) : course plus rapide
    this.intensified = ((f >> 28n) & 1n) === 1n; // INTENSIFY (29)
    this.setRiding(((f >> 50n) & 1n) === 1n);   // RIDING (51) : à cheval
    if (!cat?.status) return;
    // Bit 33 (HEAVEN_BLESS côté serveur, prière) : le client d'origine n'affiche rien, l'effet « bless » scintillait en boucle.
    for (const [bit, name] of Object.entries(cat.status)) if (bit !== '33' && (f >> BigInt(bit)) & 1n) want.add(name);
    // Le serveur pose Superman sur l'état 13 (bit 12) alors que le client l'attend au bit 18 : même effet.
    if ((f >> 12n) & 1n && cat.effects.supersoldier) want.add('supersoldier');
    // Intensify n'a pas d'effet dans statuseffect.ini : on garde l'effet de concentration de l'archer tant qu'il dure.
    if (this.intensified && cat.effects['zf2-e058']) want.add('zf2-e058');
    // Effets permanents posés par le client (auras du Moine…).
    for (const n of this.extraFx ?? []) want.add(n);
    this.statusFx ??= new Map();
    for (const [n, inst] of this.statusFx) if (!want.has(n)) { this.group.remove(inst.group); inst.dispose(); this.statusFx.delete(n); }
    for (const n of want) {
      if (this.statusFx.has(n) || !cat.effects[n]) continue;
      const inst = new EffInstance(cat.effects[n], () => this.stAnchor ?? null, { forever: true, split: true });
      this.statusFx.set(n, inst); this.group.add(inst.group);
    }
  }

  /** Aura du Moine active (type du sort, 0 = aucune) : effet permanent autour du personnage. */
  setAura(type) {
    const AURA_FX = { 10395: 'forceaura_01', 10410: 'wbonze_state' };
    this.extraFx = new Set(AURA_FX[type] ? [AURA_FX[type]] : []);
    this.setStatus(this.statusFlags ?? 0);
  }

  setParts(parts) {
    for (const p of this.parts) { this.group.remove(p.object); p.object.geometry.dispose(); p.object.material.dispose(); }
    this.parts = parts;
    for (const p of parts) this.group.add(p.object);
  }

  async ensureMotion(action) {
    if (this.motions.has(action)) return this.motions.get(action);
    if (!this.motionFor) return null;
    const keys = this.motionFor(action).filter((k) => k >= 1e9 || this.motionKeys.has(k));
    if (!keys.length) { this.motions.set(action, null); return null; }
    this.motions.set(action, undefined);  // loading
    for (const key of keys) {
      try {
        const doc = await cached(`/c3/mot/${key}.json`);
        const ai = this.cat.actionInterval;
        const iv = this.intervalFor(action).map((k) => ai[k]).find(Boolean) ?? 33;
        const m = { tracks: doc.motions.map(decodeMotion), interval: Math.max(5, iv) };
        this.motions.set(action, m);
        return m;
      } catch { /* clé suivante */ }
    }
    this.motions.set(action, null);
    return null;
  }

  play(action) {
    if (this.action === action) return;
    this.action = action;
    this.actionStart = performance.now();
    if (!this.motions.has(action)) this.ensureMotion(action);
  }

  playOnce(action) {
    if (this.dead || !this.motionFor) return;
    // Mouvement de sort absent pour cette arme (ex. Scatter 801 à l'arc) : le client joue l'attaque normale.
    if (action >= 500 && !this.motionFor(action).some((k) => this.motionKeys.has(k))) action = ACT.attack + ((Math.random() * 3) | 0);
    this.oneShot = { action, start: performance.now() };
    if (!this.motions.has(action)) this.ensureMotion(action);
  }

  /** Émote (MsgAction 81) : assis (250) et allongé (270) restent en place jusqu'au prochain déplacement, les autres se jouent une fois. */
  emote(cmd) {
    if (this.dead) return;
    if (cmd === 250 || cmd === 270) { this.posture = { action: cmd, start: performance.now() }; this.oneShot = null; if (!this.motions.has(cmd)) this.ensureMotion(cmd); }
    else if (cmd === 100) this.posture = null;
    else { this.posture = null; this.playOnce(cmd); }
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.deadAt = performance.now();
    this.steps.length = 0;
    Actor.ground?.(this, ACT.die, this.cell, 0);
    this.ensureMotion(ACT.die);
  }

  revive() { this.dead = false; this.oneShot = null; this.play(ACT.idle); }

  setHp(hp, max) {
    if (max) this.maxHp = max;
    this.hp = Math.max(0, hp);
    if (!this.maxHp || this.hp > this.maxHp) this.maxHp = this.hp;
    if (!this.hpBar) {
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(40, 5), new THREE.MeshBasicMaterial({ color: 0x220000, depthTest: false, transparent: true }));
      const fg = new THREE.Mesh(new THREE.PlaneGeometry(40, 5).translate(20, 0, 0), new THREE.MeshBasicMaterial({ color: 0xd8282a, depthTest: false, transparent: true }));
      fg.position.x = -20;
      bg.renderOrder = fg.renderOrder = 1e9 - 1;
      this.hpBar = new THREE.Group(); this.hpBar.add(bg, fg); this.hpFill = fg;
      this.group.add(this.hpBar);
    }
    this.hpFill.scale.x = this.maxHp ? Math.max(0.001, this.hp / this.maxHp) : 1;
  }

  /* ---------------------------------------------------------------- movement */
  /** Queue a one-cell (or multi-cell) move to `to`. */
  queueMove(to, { run = true, jump = false, silent = false } = {}) {
    if (this.ghost) run = false;   // un fantôme marche, comme dans le jeu d'origine
    const from = this.steps.length ? this.steps[this.steps.length - 1].to : this.cell;
    const dist = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
    // En vol (Fly) : pas de course ni de saut, le personnage plane, un peu plus vite qu'un saut (~ 45 ms par case).
    this.posture = null;
    const glide = this.flying && !silent;
    if (glide) jump = false;
    const dur = glide ? 45 * Math.max(1, dist) : jump ? 450 + dist * 25 : (run ? (this.cyclone || this.oblivion ? 170 : 260) : 480) * Math.max(1, dist);
    this.steps.push({ to: [...to], dur, run, jump, silent, glide });   // silent : déplacement fait par le serveur (ruée), rien à lui envoyer
  }

  teleport(x, y) {
    this.steps.length = 0;
    this.step = null;
    this.cell = [x, y];
    this.pos = [x, y];
    this.play(ACT.idle);
  }

  tickMovement(now) {
    if (!this.step && this.steps.length) {
      const s = this.steps.shift();
      s.from = [...this.pos];
      s.start = now;
      this.step = s;
      this.cell = [...s.to];
      const dx = s.to[0] - s.from[0], dy = s.to[1] - s.from[1];
      if (dx || dy) this.direction = Math.max(Math.abs(dx), Math.abs(dy)) === 1 ? dirTo(dx, dy) : dirToward(0, 0, dx, dy);
      this.rightFoot = !this.rightFoot;
      // Un mouvement ponctuel (attaque, sort, émote) en cours figeait la pose : le personnage « glissait » sur
      // les petits trajets. La marche ou la course reprend la main dès que le pas commence.
      if (!s.glide && !s.silent) this.oneShot = null;
      if (s.glide) { if (this.action !== ACT.idle) this.play(ACT.idle); } else this.play(s.jump ? ACT.jump : s.run ? (this.rightFoot ? ACT.runR : ACT.runL) : (this.rightFoot ? ACT.walkR : ACT.walkL));
      s.action = this.action;
      Actor.ground?.(this, s.action, s.to, 0);
      this.onStep?.(s);
    }
    this.lift = 0;
    if (this.step) {
      const s = this.step;
      const t = Math.min(1, (now - s.start) / s.dur);
      this.pos = [s.from[0] + (s.to[0] - s.from[0]) * t, s.from[1] + (s.to[1] - s.from[1]) * t];
      if (s.jump) this.lift = Math.sin(t * Math.PI) * 60;
      if (t >= 1) {
        this.pos = [...s.to];
        this.step = null;
        Actor.ground?.(this, s.action, s.to, 1);
        if (!this.steps.length) { this.play(ACT.idle); this.onArrive?.(); }
      }
    }
    // Garde-fou : à l'arrêt, jamais de pas de marche ou de course en boucle (pas interrompu, dialogue, cible tuée…).
    if (!this.step && !this.steps.length && MOVE_ACTS.has(this.action)) this.play(ACT.idle);
  }

  get moving() { return !!this.step || this.steps.length > 0; }

  /* ---------------------------------------------------------------- render */
  update(now, project) {
    this.tickMovement(now);
    if (!this.ready) return;
    const [ox, oyGround] = project(this.pos[0], this.pos[1]);
    // Fly (état 28 du serveur) : le personnage s'élève et flotte doucement, comme dans le client d'origine.
    const flyTarget = this.flying ? 115 + Math.sin(now / 420) * 6 : 0;
    this.flyLift = (this.flyLift ?? 0) + (flyTarget - (this.flyLift ?? 0)) * 0.08;
    if (Math.abs(this.flyLift) < 0.2) this.flyLift = 0;
    // Projection en l'air (Whirlwind Kick) : montée rapide, suspension, puis chute.
    let knock = 0;
    if (this.knock) {
      const k = (now - this.knock.t0) / this.knock.dur, h = this.knock.h;
      if (k >= 1 || this.dead) this.knock = null;
      else knock = k < 0.2 ? h * Math.sin((k / 0.2) * Math.PI / 2) : k < 0.8 ? h + Math.sin(now / 90) * 3 : h * (1 - (k - 0.8) / 0.2) ** 2;
    }
    const oy = oyGround - (this.lift ?? 0) - this.flyLift - knock;
    const order = (this.pos[0] + this.pos[1]) * 10 + 5;
    if (this.label) this.label.position.set(ox, -(oy - this.height - 14), 0);
    if (this.guildLabel) this.guildLabel.position.set(ox, -(oy - this.height - 30), 0);
    if (this.hpBar) { this.hpBar.position.set(ox, -(oy - this.height - 2), 0); this.hpBar.visible = !this.dead && this.hp < this.maxHp; }
    this.screen = [ox, oy - this.height];
    let action = this.action, start = this.actionStart, hold = false;
    if (this.dead) { action = ACT.die; start = this.deadAt; hold = true; }
    else if (this.posture && !this.step && !this.oneShot) { action = this.posture.action; start = this.posture.start; hold = true; }
    else if (this.oneShot && !this.step) {
      const os = this.oneShot, om = this.motions.get(os.action);
      const len = om ? Math.max(1, om.tracks[0]?.frames ?? 1) * om.interval : 0;
      if (om === null || now - os.start > len) this.oneShot = null;
      else if (om) { action = os.action; start = os.start; }
    }
    let m = this.motions.get(action);
    if (!m) { m = this.motions.get(ACT.idle); start = this.actionStart; hold = false; }
    if (!m) return;
    const t0 = this.parts[0] ? m.tracks[this.parts[0].track] ?? m.tracks[0] : null;
    const frames = Math.max(1, t0?.frames ?? 1);
    let frame = (now - start) / m.interval;
    if (this.step?.jump) frame = Math.min(frames - 0.01, ((now - this.step.start) / this.step.dur) * frames);
    else if (hold) frame = Math.min(frame, frames - 1);
    else frame %= frames;
    const facing = -(this.direction + 1) * Math.PI / 4;
    const s = Math.sin(facing), c = Math.cos(facing);
    const ts = Math.sin(-Math.PI / 4), tc = Math.cos(-Math.PI / 4);
    if (this.mount?.parts.length) {
      // Le cheval suit la même action (pas, course, attente) avec ses propres animations.
      const ma = this.dead ? ACT.idle : action, mm = this.mount.motions;
      if (!mm.has(ma)) this.mountMotion(ma);
      const hm = mm.get(ma) || mm.get(ACT.idle) || (this.mountMotion(ACT.idle), null);
      if (hm) {
        const hf = Math.max(1, hm.tracks[0]?.frames ?? 1);
        const hfr = this.step?.jump ? Math.min(hf - 0.01, ((now - this.step.start) / this.step.dur) * hf) : ((now - start) / hm.interval) % hf;
        // Le modèle du cheval est décalé vers le haut d'environ 40 px : on le pose au sol.
        this.skin(this.mount.seat ? [...this.mount.parts, this.mount.seat] : this.mount.parts, hm, hfr, ox, oy + (this.mount.drop ?? 40), s, c, ts, tc, order);
        if (this.mount.seat) {
          const o = this.mount.seat.out; let sx = 0, sy = 0; const n = o.length / 3;
          for (let v = 0; v < n; v++) { sx += o[v * 3]; sy += o[v * 3 + 1]; }
          this.mount.seatAt = [sx / n - ox, -sy / n - oy];
        }
      }
    }
    // Cavalier : posé sur la selle (point v_mount du cheval).
    const seat = this.mount?.seatAt;
    const rx0 = seat ? ox + seat[0] : ox, ry0 = seat ? oy + seat[1] + (this.mount.riderDrop ?? 0) : oy;
    let top = this.skin(this.parts, m, frame, rx0, ry0, s, c, ts, tc, order + (seat ? 1 : 0)) + (oy - ry0);
    if (top > 20) this.height = this.height * 0.9 + top * 0.1;
    // Options « effets simples » : pas d'auras, de traînées ni d'effets d'état.
    for (const inst of this.statusFx?.values() ?? []) inst.group.visible = !Actor.simpleFx;
    for (const f of this.fx ?? []) f.inst.group.visible = !Actor.simpleFx;
    if (Actor.simpleFx) return;
    if (this.statusFx?.size) {
      // Effets d'état (bonus de défense, bouclier…) : dessinés derrière le personnage, pas par-dessus.
      this.stAnchor = [ox, oy, order, this.direction];
      for (const inst of this.statusFx.values()) inst.update(now);
    }
    if (this.fx?.length) {
      const fr = frames, st = start, iv = m.interval;
      this.fxClock = { m, frameAt: (t) => (t < st ? 0 : hold ? Math.min((t - st) / iv, fr - 1) : (((t - st) / iv) % fr + fr) % fr) };
      const atts = {};
      for (const f of this.fx) if (!atts[f.track]) atts[f.track] = matrixAt(m.tracks[f.track] ?? m.tracks[0], 0, frame, new Float32Array(16));
      this.fxAt = [ox, oy, order + 1, atts];
      const swinging = !this.dead && action >= 400 && action < 410 && this.oneShot && !this.step;
      for (const f of this.fx) {
        if (f.flash) f.inst.emit = swinging;
        f.inst.update(now);
      }
    }
  }

  /** Déforme les maillages selon l'animation (os) puis les projette à l'écran ; rend la hauteur atteinte. */
  skin(parts, m, frame, ox, oy, s, c, ts, tc, order) {
    const tmp = new Float32Array(16), tmp2 = new Float32Array(16), att = new Float32Array(16);
    let top = 0;
    for (const part of parts) {
      const track = m.tracks[part.track] ?? m.tracks[0];
      const motion = part.local ?? track;
      if (part.local) matrixAt(track, 0, frame, att); else att.set(IDENTITY);
      const nb = motion ? motion.bones : 0;
      for (let b = 0; b < nb; b++) {
        const pal = part.palette[b] ?? (part.palette[b] = new Float32Array(16));
        mul(mul(part.matrix, matrixAt(motion, b, frame, tmp), tmp2), att, pal);
      }
      const base = part.local ? mul(part.matrix, att) : part.matrix;
      const p = part.pos, out = part.out;
      for (let v = 0, n = part.mesh.vertices; v < n; v++) {
        const bi = part.bone[v];
        const M = bi >= 0 && bi < nb ? part.palette[bi] : base;
        const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2];
        const px = x * M[0] + y * M[4] + z * M[8] + M[12];
        const py = x * M[1] + y * M[5] + z * M[9] + M[13];
        const pz = x * M[2] + y * M[6] + z * M[10] + M[14];
        const rx = px * c - py * s, ry = px * s + py * c;
        const sy = (ry * ts + pz * tc) * 0.75;
        if (-sy > top) top = -sy;
        out[v * 3] = ox + rx * 0.75;
        out[v * 3 + 1] = -(oy + sy);
        out[v * 3 + 2] = -(ry * tc - pz * ts) * 0.75;
      }
      part.object.geometry.attributes.position.needsUpdate = true;
      part.object.renderOrder = part.blend ? order + 1 : order;
    }
    return top;
  }

  dispose() {
    for (const inst of this.statusFx?.values() ?? []) inst.dispose();
    this.statusFx?.clear();
    this.setParts([]);
    this.setFx([]);
    if (this.label) { this.label.material.map.dispose(); this.label.material.dispose(); }
  }
}
