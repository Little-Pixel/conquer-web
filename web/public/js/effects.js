// Effets 3D du client d'origine (ini/3DEffect.ini + modèles C3 d'effets) : sorts, impacts, auras.
// Chaque effet = une ou plusieurs pièces (modèle C3 animé + texture + mode de mélange Direct3D),
// projetées comme les personnages (rotation selon l'orientation, inclinaison 45°, échelle 0,75).
import * as THREE from '../vendor/three.module.js';

const b64 = (s, T) => { const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); return new T(b.buffer); };
const jsonCache = new Map();
const getJson = (url) => {
  if (!jsonCache.has(url)) jsonCache.set(url, fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(url)))).catch((e) => { jsonCache.delete(url); throw e; }));
  return jsonCache.get(url);
};
const texCache = new Map();
export function effTexture(id) {
  if (!texCache.has(id)) {
    const t = new THREE.TextureLoader().load(`/c3/tex/${id}.webp`);
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(id, t);
  }
  return texCache.get(id);
}

// D3DBLEND → three.js
const BLEND = {
  1: THREE.ZeroFactor, 2: THREE.OneFactor, 3: THREE.SrcColorFactor, 4: THREE.OneMinusSrcColorFactor,
  5: THREE.SrcAlphaFactor, 6: THREE.OneMinusSrcAlphaFactor, 7: THREE.DstAlphaFactor, 8: THREE.OneMinusDstAlphaFactor,
  9: THREE.DstColorFactor, 10: THREE.OneMinusDstColorFactor,
};
export function effMaterial(tex, asb, adb) {
  return new THREE.MeshBasicMaterial({
    map: effTexture(tex), side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: BLEND[asb] ?? THREE.SrcAlphaFactor, blendDst: BLEND[adb] ?? THREE.OneMinusSrcAlphaFactor,
  });
}
export const decodeMotion = (m) => ({ bones: m.bones, frames: m.frames, keys: m.keyFrames, mats: b64(m.matrices, Float32Array) });

function matrixAt(motion, bone, frame, out) {
  out.fill(0); out[0] = out[5] = out[10] = out[15] = 1;
  if (!motion || bone >= motion.bones || !motion.keys.length) return out;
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
function mul(a, b, out) {
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++)
      out[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + a[r * 4 + 3] * b[12 + c];
  return out;
}

class EffPiece {
  constructor(mesh, motion, tex, asb, adb) {
    this.mesh = mesh;
    this.pos = b64(mesh.pos, Float32Array);
    this.bone = b64(mesh.bone, Int16Array);
    this.matrix = new Float32Array(mesh.matrix);
    this.motion = motion;
    this.out = new Float32Array(mesh.vertices * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.out, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(b64(mesh.uv, Float32Array), 2));
    geo.setIndex(new THREE.BufferAttribute(b64(mesh.idx, Uint16Array), 1));
    this.object = new THREE.Mesh(geo, effMaterial(tex, asb, adb));
    this.object.frustumCulled = false;
    this.pal = [];
  }
  get frames() { return Math.max(1, this.motion?.frames ?? 1); }
}

class EffInstance {
  constructor(def, anchor, opts) {
    const [delay, loops, interval, loopInterval, ox, oy, oz, parts] = def;
    Object.assign(this, { delay, interval: Math.max(10, interval), loopInterval, off: [ox, oy, oz], anchor, opts });
    this.loops = loops > 1000 ? Infinity : Math.max(1, loops);
    this.start = performance.now();
    this.pieces = [];
    this.group = new THREE.Group();
    this.ready = Promise.all(parts.map(async ([eid, tex, asb, adb]) => {
      try {
        const doc = await getJson(`/c3/eff/${eid}.json`);
        doc.meshes.forEach((m, i) => {
          const mo = doc.motions[i] ?? doc.motions[0];
          const piece = new EffPiece(m, mo ? decodeMotion(mo) : null, tex, asb, adb);
          this.pieces.push(piece); this.group.add(piece.object);
        });
      } catch { /* modèle absent */ }
    }));
  }

  /** false quand l'effet est terminé. */
  update(now) {
    if (!this.pieces.length) return now - this.start < 4000;
    const a = this.anchor();
    if (!a) return false;
    const [ox, oy, order, dir] = a;
    const frames = Math.max(...this.pieces.map((p) => p.frames));
    const loopLen = frames * this.interval + this.loopInterval;
    const t = now - this.start - this.delay;
    if (t < 0) { this.group.visible = false; return true; }
    if (t >= loopLen * this.loops) return false;
    this.group.visible = true;
    const frame = Math.min(frames - 0.001, (t % loopLen) / this.interval);
    const facing = -((dir ?? this.opts.dir ?? 0) + 1) * Math.PI / 4;
    const s = Math.sin(facing), c = Math.cos(facing);
    const ts = Math.sin(-Math.PI / 4), tc = Math.cos(-Math.PI / 4);
    const tmp = new Float32Array(16), [dx, dy, dz] = this.off;
    for (const p of this.pieces) {
      const nb = p.motion ? p.motion.bones : 0;
      for (let b = 0; b < nb; b++) mul(p.matrix, matrixAt(p.motion, b, frame, tmp), p.pal[b] ?? (p.pal[b] = new Float32Array(16)));
      const pos = p.pos, out = p.out;
      for (let v = 0, n = p.mesh.vertices; v < n; v++) {
        const bi = p.bone[v];
        const M = bi >= 0 && bi < nb ? p.pal[bi] : nb ? p.pal[0] : p.matrix;
        const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
        const px = x * M[0] + y * M[4] + z * M[8] + M[12] + dx;
        const py = x * M[1] + y * M[5] + z * M[9] + M[13] + dy;
        const pz = x * M[2] + y * M[6] + z * M[10] + M[14] + dz;
        const rx = px * c - py * s, ry = px * s + py * c;
        const sy = (ry * ts + pz * tc) * 0.75;
        out[v * 3] = ox + rx * 0.75;
        out[v * 3 + 1] = -(oy + sy);
        out[v * 3 + 2] = 0;
      }
      p.object.geometry.attributes.position.needsUpdate = true;
      p.object.renderOrder = order;
    }
    return true;
  }

  dispose() { for (const p of this.pieces) { p.object.geometry.dispose(); p.object.material.dispose(); } }
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.live = [];
    this.cat = null;
    this.loading = fetch('/c3/effects.json').then((r) => r.json()).then((c) => { this.cat = c; }).catch(() => { this.cat = { effects: {}, magic: {}, hit: {}, aura: {} }; });
  }

  /** Joue l'effet `name` ancré par `anchor()` → [x, y, renderOrder, direction] (coordonnées du monde). */
  play(name, anchor, opts = {}) {
    const def = name && this.cat?.effects[name.toLowerCase()];
    if (!def) return null;
    const inst = new EffInstance(def, anchor, opts);
    this.scene.add(inst.group);
    this.live.push(inst);
    return inst;
  }

  /** Effets d'un sort (niveau donné) : [motion du lanceur, intonation, lanceur, sur soi, cible, son]. */
  magic(type, level) {
    const m = this.cat?.magic[type];
    if (!m) return null;
    return m[level] ?? m[Object.keys(m).pop()];
  }

  update(now) {
    this.live = this.live.filter((e) => {
      if (e.update(now)) return true;
      this.scene.remove(e.group); e.dispose(); return false;
    });
  }
}
