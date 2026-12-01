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
    t.wrapS = t.wrapT = THREE.RepeatWrapping;   // planches et UV qui défilent (STEP)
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

// Clés d'animation [image, valeur] : interpolées (transparence) ou en escalier (affichage, image de planche).
function lerpKey(keys, f) {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (f <= keys[i][0]) {
      const [f0, v0] = keys[i - 1], [f1, v1] = keys[i];
      return f1 > f0 ? v0 + (v1 - v0) * (f - f0) / (f1 - f0) : v1;
    }
  }
  return keys[keys.length - 1][1];
}
function stepKey(keys, f) {
  let v = keys[0][1];
  for (const [k, x] of keys) { if (k <= f) v = x; else break; }
  return v;
}

class EffPiece {
  constructor(mesh, motion, tex, asb, adb, split = false) {
    this.mesh = mesh;
    this.pos = b64(mesh.pos, Float32Array);
    this.bone = b64(mesh.bone, Int16Array);
    this.matrix = new Float32Array(mesh.matrix);
    this.motion = motion;
    this.out = new Float32Array(mesh.vertices * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.out, 3).setUsage(THREE.DynamicDrawUsage));
    this.uv0 = b64(mesh.uv, Float32Array);
    this.anim = !!(mesh.texKeys || mesh.step);
    geo.setAttribute('uv', new THREE.BufferAttribute(this.anim ? this.uv0.slice() : this.uv0, 2).setUsage(this.anim ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage));
    const idx = b64(mesh.idx, Uint16Array);
    this.object = new THREE.Mesh(geo, effMaterial(tex, asb, adb));
    this.object.frustumCulled = false;
    this.pal = [];
    if (split) {
      // Effets d'état autour d'un personnage (bouclier, aura) : chaque triangle est dessiné devant ou derrière
      // le personnage selon qu'il passe côté caméra ou de l'autre côté (l'anneau tourne « autour » de lui).
      this.src = idx; this.depth = new Float32Array(mesh.vertices);
      this.fIdx = new THREE.BufferAttribute(new Uint16Array(idx.length), 1).setUsage(THREE.DynamicDrawUsage);
      this.bIdx = new THREE.BufferAttribute(new Uint16Array(idx.length), 1).setUsage(THREE.DynamicDrawUsage);
      geo.setIndex(this.fIdx);
      const back = new THREE.BufferGeometry();
      back.setAttribute('position', geo.attributes.position); back.setAttribute('uv', geo.attributes.uv);
      back.setIndex(this.bIdx);
      this.backObj = new THREE.Mesh(back, this.object.material);
      this.backObj.frustumCulled = false;
    } else geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }

  /** Répartit les triangles entre l'avant (côté caméra) et l'arrière du personnage. */
  splitDepth() {
    const s = this.src, d = this.depth, f = this.fIdx.array, b = this.bIdx.array;
    let nf = 0, nb = 0;
    for (let i = 0; i + 2 < s.length; i += 3) {
      const a = s[i], c = s[i + 1], e = s[i + 2];
      const t = d[a] + d[c] + d[e] < 0 ? f : b;
      if (t === f) { f[nf++] = a; f[nf++] = c; f[nf++] = e; } else { b[nb++] = a; b[nb++] = c; b[nb++] = e; }
    }
    this.fIdx.needsUpdate = this.bIdx.needsUpdate = true;
    this.object.geometry.setDrawRange(0, nf);
    this.backObj.geometry.setDrawRange(0, nb);
  }

  /** Clés du maillage (transparence, affichage, image de la planche, défilement) → false si caché à cette image. */
  applyKeys(frame) {
    const m = this.mesh;
    if (m.drawKeys && !stepKey(m.drawKeys, frame)) return false;
    const a = m.alphaKeys ? lerpKey(m.alphaKeys, frame) : 1;
    this.object.material.opacity = Math.max(0, Math.min(1, a));
    if (a <= 0.001) return false;
    if (this.anim) {
      const R = m.texRow ?? 1, i = m.texKeys ? stepKey(m.texKeys, frame) % (R * R) : 0;
      const du = (i % R) / R + (m.step?.[0] ?? 0) * frame, dv = Math.floor(i / R) / R + (m.step?.[1] ?? 0) * frame;
      const uv = this.object.geometry.attributes.uv;
      for (let k = 0; k < this.uv0.length; k += 2) { uv.array[k] = this.uv0[k] + du; uv.array[k + 1] = this.uv0[k + 1] + dv; }
      uv.needsUpdate = true;
    }
    return true;
  }
  get frames() { return Math.max(1, this.motion?.frames ?? 1); }
}

// Système de particules (PTCL) : par image, des points avec âge (0→1) et taille, transformés par la matrice
// de l'image, dessinés en carrés face à la caméra qui s'effacent avec l'âge.
class PtclPiece {
  constructor(sys, tex, asb, adb) {
    this.frames = sys.frames.map((f) => (f.n ? { n: f.n, pos: b64(f.pos, Float32Array), age: b64(f.age, Float32Array), size: b64(f.size, Float32Array), m: f.m } : { n: 0 }));
    const max = Math.max(1, sys.max);
    this.max = max;
    this.grid = sys.grid ?? 1;
    this.out = new Float32Array(max * 4 * 3);
    this.col = new Float32Array(max * 4 * 4);
    const uv = new Float32Array(max * 8), idx = new Uint16Array(max * 6);
    for (let i = 0; i < max; i++) {
      uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.out, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
    this.uv = uv;
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = effMaterial(tex, asb, adb);
    mat.vertexColors = true;
    this.object = new THREE.Mesh(geo, mat);
    this.object.frustumCulled = false;
  }
  get count() { return Math.max(1, this.frames.length); }

  draw(frame, ox, oy, c, s, off, att) {
    const f = this.frames[Math.min(this.frames.length - 1, Math.floor(frame))];
    const out = this.out, col = this.col, ts = Math.sin(-Math.PI / 4), tc = Math.cos(-Math.PI / 4);
    out.fill(0);
    const n = f ? Math.min(f.n, this.max) : 0;
    const M = n && att ? mul(f.m, att, this.tmp ??= new Float32Array(16)) : f?.m;
    for (let i = 0; i < n; i++) {
      const x = f.pos[i * 3], y = f.pos[i * 3 + 1], z = f.pos[i * 3 + 2];
      const px = x * M[0] + y * M[4] + z * M[8] + M[12] + off[0];
      const py = x * M[1] + y * M[5] + z * M[9] + M[13] + off[1];
      const pz = x * M[2] + y * M[6] + z * M[10] + M[14] + off[2];
      const rx = px * c - py * s, ry = px * s + py * c;
      const cx = ox + rx * 0.75, cy = -(oy + (ry * ts + pz * tc) * 0.75);
      const h = f.size[i] * 0.75 * 0.5;
      out.set([cx - h, cy + h, 0, cx + h, cy + h, 0, cx + h, cy - h, 0, cx - h, cy - h, 0], i * 12);
      // Texture en planche (grid × grid) : l'âge de la particule choisit l'image ; sinon léger fondu en fin de vie.
      const age = Math.min(0.999, Math.max(0, f.age[i])), g = this.grid;
      let a = 1;
      if (g > 1) {
        const k = Math.floor(age * g * g), u0 = (k % g) / g, v0 = Math.floor(k / g) / g, d = 1 / g;
        this.uv.set([u0, v0, u0 + d, v0, u0 + d, v0 + d, u0, v0 + d], i * 8);
      } else if (age > 0.7) a = (1 - age) / 0.3;
      for (let k = 0; k < 4; k++) col.set([1, 1, 1, a], i * 16 + k * 4);
    }
    this.object.geometry.attributes.position.needsUpdate = true;
    this.object.geometry.attributes.color.needsUpdate = true;
    this.object.geometry.attributes.uv.needsUpdate = true;
  }
}

// Traînée (SHAP + SMOT) : une ligne (base → pointe de lame) dont on garde les positions récentes ;
// le ruban entre ces positions s'efface avec l'âge. Sert aux éclairs d'armes pendant les attaques.
const TRAIL_MAX = 96;
class ShapePiece {
  constructor(shape, tex, asb, adb, interval) {
    this.lines = shape.lines.map((l) => new Float32Array(l)).filter((l) => l.length >= 6);
    this.motion = decodeMotion(shape.motion);
    this.life = Math.max(2, shape.seg) * Math.max(16, interval);   // durée de vie d'un échantillon (ms)
    this.hist = [];
    const nv = Math.max(2, ...this.lines.map((l) => l.length / 3));
    this.nv = nv;
    const nl = Math.max(1, this.lines.length);
    this.out = new Float32Array(nl * TRAIL_MAX * nv * 3);
    this.col = new Float32Array(nl * TRAIL_MAX * nv * 4);
    this.uv = new Float32Array(nl * TRAIL_MAX * nv * 2);
    this.idx = new Uint16Array(nl * (TRAIL_MAX - 1) * (nv - 1) * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.out, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(new THREE.BufferAttribute(this.idx, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = effMaterial(tex, asb, adb);
    mat.vertexColors = true;
    this.object = new THREE.Mesh(geo, mat);
    this.object.frustumCulled = false;
    this.tmp = new Float32Array(16);
  }
  get frames() { return Math.max(1, this.motion.frames); }

  /** Ajoute les positions depuis le dernier échantillon (pas de 8 ms, pour des courbes lisses même à faible
   *  fréquence d'images) puis reconstruit le ruban. place(t) → matrice (mouvement propre × attache) à l'instant t. */
  draw(now, place, ox, oy, c, s, off, emit) {
    const ts = Math.sin(-Math.PI / 4), tc = Math.cos(-Math.PI / 4);
    if (emit) {
      const last = this.emitting && this.hist.length ? this.hist[this.hist.length - 1].t : now - 8;
      const from = Math.max(last + 8, now - 120);
      for (let t = Math.min(from, now); t <= now; t += 8) {
        const W = place(t, this.motion);
        const pts = this.lines.map((l) => {
          const r = new Float32Array(this.nv * 2);
          for (let j = 0; j < this.nv; j++) {
            const k = Math.min(j, l.length / 3 - 1) * 3, x = l[k], y = l[k + 1], z = l[k + 2];
            const px = x * W[0] + y * W[4] + z * W[8] + W[12] + off[0];
            const py = x * W[1] + y * W[5] + z * W[9] + W[13] + off[1];
            const pz = x * W[2] + y * W[6] + z * W[10] + W[14] + off[2];
            const rx = px * c - py * s, ry = px * s + py * c;
            r[j * 2] = ox + rx * 0.75; r[j * 2 + 1] = -(oy + (ry * ts + pz * tc) * 0.75);
          }
          return r;
        });
        this.hist.push({ t, pts });
        if (this.hist.length > TRAIL_MAX) this.hist.shift();
      }
    }
    this.emitting = emit;
    while (this.hist.length && now - this.hist[0].t > this.life) this.hist.shift();
    const h = this.hist, n = h.length, nv = this.nv;
    let vi = 0, ii = 0;
    for (let li = 0; li < this.lines.length && n >= 2; li++) {
      const base = vi;
      for (let k = 0; k < n; k++) {
        const age = Math.min(1, (now - h[k].t) / this.life), p = h[k].pts[li];
        for (let j = 0; j < nv; j++, vi++) {
          this.out[vi * 3] = p[j * 2]; this.out[vi * 3 + 1] = p[j * 2 + 1]; this.out[vi * 3 + 2] = 0;
          this.uv[vi * 2] = age; this.uv[vi * 2 + 1] = j / (nv - 1);
          this.col.set([1, 1, 1, 1 - age], vi * 4);
        }
      }
      for (let k = 0; k + 1 < n; k++)
        for (let j = 0; j + 1 < nv; j++) {
          const a = base + k * nv + j, b = a + nv;
          this.idx.set([a, b, a + 1, a + 1, b, b + 1], ii); ii += 6;
        }
    }
    const g = this.object.geometry;
    g.setDrawRange(0, ii);
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.uv.needsUpdate = true;
    g.index.needsUpdate = true;
    return n > 0;
  }
}

export class EffInstance {
  /** def : entrée de 3DEffect.ini ; anchor() → [x, y, renderOrder, direction, matriceAttache?] ;
   *  opts.forever : boucle sans fin ; inst.emit : traînées et pièces visibles (éclairs d'armes). */
  constructor(def, anchor, opts = {}) {
    const [delay, loops, interval, loopInterval, ox, oy, oz, parts] = def;
    Object.assign(this, { delay, interval: Math.max(10, interval), loopInterval, off: [ox, oy, oz], anchor, opts });
    this.loops = opts.forever || loops > 1000 ? Infinity : Math.max(1, loops);
    this.emit = opts.emit ?? true;
    this.start = performance.now();
    this.pieces = [];
    this.ptcl = [];
    this.shapes = [];
    this.group = new THREE.Group();
    this.ready = Promise.all(parts.map(async ([eid, tex, asb, adb]) => {
      try {
        const doc = await getJson(`/c3/eff/${eid}.json`);
        doc.meshes.forEach((m, i) => {
          const mo = doc.motions[i] ?? doc.motions[0];
          const piece = new EffPiece(m, mo ? decodeMotion(mo) : null, tex, asb, adb, !!opts.split);
          this.pieces.push(piece); this.group.add(piece.object);
          if (piece.backObj) this.group.add(piece.backObj);
        });
        for (const sys of doc.particles ?? []) {
          if (!sys.frames.length) continue;
          const pp = new PtclPiece(sys, tex, asb, adb);
          this.ptcl.push(pp); this.group.add(pp.object);
        }
        for (const sh of doc.shapes ?? []) {
          const sp = new ShapePiece(sh, tex, asb, adb, this.interval);
          if (sp.lines.length) { this.shapes.push(sp); this.group.add(sp.object); }
        }
      } catch { /* modèle absent */ }
    })).then(() => { this.start = performance.now(); });   // le chrono démarre une fois les modèles chargés
  }

  /** false quand l'effet est terminé. */
  update(now) {
    if (!this.pieces.length && !this.ptcl.length && !this.shapes.length) return now - this.start < 4000;
    const a = this.anchor();
    if (!a) return false;
    const [ox, oy, order, dir, att, attAt] = a;
    const frames = Math.max(1, ...this.pieces.map((p) => p.frames), ...this.ptcl.map((p) => p.count), ...this.shapes.map((p) => p.frames));
    const loopLen = frames * this.interval + this.loopInterval;
    const t = now - this.start - this.delay;
    if (t < 0) { this.group.visible = false; return true; }
    const over = t >= loopLen * this.loops;
    this.group.visible = true;
    const frame = over ? frames - 0.001 : Math.min(frames - 0.001, (t % loopLen) / this.interval);
    const facing = -((dir ?? this.opts.dir ?? 0) + 1) * Math.PI / 4;
    const s = Math.sin(facing), c = Math.cos(facing);
    const ts = Math.sin(-Math.PI / 4), tc = Math.cos(-Math.PI / 4);
    const tmp = new Float32Array(16), [dx, dy, dz] = this.off;
    let trails = false;
    // Position d'une traînée à l'instant t : son mouvement propre (SMOT) puis l'attache (os de la main) à cet instant.
    const place = (tt, motion) => {
      const ft = Math.min(frames - 0.001, (Math.max(0, tt - this.start - this.delay) % loopLen) / this.interval);
      const M = matrixAt(motion, 0, ft, new Float32Array(16));
      const A = attAt ? attAt(tt) : att;
      return A ? mul(M, A, new Float32Array(16)) : M;
    };
    for (const p of this.shapes) {
      if (p.draw(now, place, ox, oy, c, s, this.off, this.emit && !over)) trails = true;
      p.object.renderOrder = order + 1;
    }
    if (over) {
      for (const p of [...this.pieces, ...this.ptcl]) p.object.visible = false;
      for (const p of this.pieces) if (p.backObj) p.backObj.visible = false;
      return trails;
    }
    for (const p of this.pieces) {
      p.object.visible = this.emit && p.applyKeys(frame);
      if (p.backObj) p.backObj.visible = p.object.visible;
      if (!p.object.visible) continue;
      const nb = p.motion ? p.motion.bones : 0;
      for (let b = 0; b < nb; b++) {
        const pal = p.pal[b] ?? (p.pal[b] = new Float32Array(16));
        mul(p.matrix, matrixAt(p.motion, b, frame, tmp), pal);
        if (att) mul(pal.slice(), att, pal);
      }
      const M0 = nb ? null : (att ? mul(p.matrix, att, p.m0 ??= new Float32Array(16)) : p.matrix);
      const pos = p.pos, out = p.out;
      // Effets composés (tme : pluie d'épées…) : une « carte » verticale tournée avec l'orientation finit par être
      // vue de profil (invisible) dans certaines directions. On la garde face à la caméra ; seule sa position
      // (trajectoire + décalage du tme) suit l'orientation du sort.
      let cb = c, sb = s, card = false;
      if (this.opts.cards) {
        const R = M0 ?? p.pal[0];
        const nx = R[8], ny = R[9], nz = R[10], ln = Math.hypot(nx, ny, nz) || 1;
        if (Math.abs(nz) / ln < 0.5) { const b = Math.atan2(nx, ny); cb = Math.cos(b); sb = Math.sin(b); card = true; }
      }
      for (let v = 0, n = p.mesh.vertices; v < n; v++) {
        const bi = p.bone[v];
        const M = M0 ?? (bi >= 0 && bi < nb ? p.pal[bi] : p.pal[0]);
        const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
        const sc = this.opts.scale ?? 1;   // réduction éventuelle (ex. impact de Scatter)
        let rx, ry, pz;
        if (card) {
          const lx = (x * M[0] + y * M[4] + z * M[8]) * sc, ly = (x * M[1] + y * M[5] + z * M[9]) * sc;
          const tx = (M[12] + dx) * sc, ty = (M[13] + dy) * sc;
          rx = lx * cb - ly * sb + tx * c - ty * s; ry = lx * sb + ly * cb + tx * s + ty * c;
          pz = (x * M[2] + y * M[6] + z * M[10] + M[14] + dz) * sc;
        } else {
          const px = (x * M[0] + y * M[4] + z * M[8] + M[12] + dx) * sc;
          const py = (x * M[1] + y * M[5] + z * M[9] + M[13] + dy) * sc;
          pz = (x * M[2] + y * M[6] + z * M[10] + M[14] + dz) * sc;
          rx = px * c - py * s; ry = px * s + py * c;
        }
        const sy = (ry * ts + pz * tc) * 0.75;
        out[v * 3] = ox + rx * 0.75;
        out[v * 3 + 1] = -(oy + sy);
        out[v * 3 + 2] = 0;
        if (p.depth) p.depth[v] = ry;   // ry < 0 : côté caméra
      }
      p.object.geometry.attributes.position.needsUpdate = true;
      p.object.renderOrder = order;
      if (p.backObj) { p.splitDepth(); p.object.renderOrder = order + 1; p.backObj.renderOrder = order - 1; }
    }
    for (const p of this.ptcl) {
      p.object.visible = this.emit;
      if (this.emit) p.draw(frame, ox, oy, c, s, this.off, att);
      p.object.renderOrder = order + 1;
    }
    return true;
  }

  dispose() {
    for (const p of [...this.pieces, ...this.ptcl, ...this.shapes]) { p.object.geometry.dispose(); p.object.material.dispose(); }
    for (const p of this.pieces) p.backObj?.geometry.dispose();
  }
}

// Flèche d'arc (modèle 1050000 du client, MagicEffectArrow) : vole de l'archer vers la cible, orientée à l'écran.
let arrowDoc = null;
class ArrowFx {
  constructor(from, to, delay = 0, opts = {}) {
    Object.assign(this, { from, to, opts });
    this.group = new THREE.Group();
    this.start = performance.now() + delay;
    this.ready = (arrowDoc ??= getJson('/c3/obj/1050000.json')).then((doc) => {
      const m = doc.meshes[0];
      this.pos = b64(m.pos, Float32Array);
      this.out = new Float32Array(m.vertices * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(this.out, 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('uv', new THREE.BufferAttribute(b64(m.uv, Float32Array), 2));
      geo.setIndex(new THREE.BufferAttribute(b64(m.idx, Uint16Array), 1));
      this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: effTexture(1050000), transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, depthTest: false }));
      this.mesh.frustumCulled = false;
      this.group.add(this.mesh);
    }).catch(() => {});
  }

  /** Durée du vol (ms), pour caler l'impact sur l'arrivée. */
  flightTime() {
    const a = this.from(), b = this.to();
    const v = this.opts.speed ?? 1100, lo = this.opts.speed ? 50 : 110;
    return a && b ? Math.max(lo, (Math.hypot(b[0] - a[0], b[1] - 12 - a[1]) / v) * 1000) : 150;
  }

  update(now) {
    if (!this.mesh) return now - this.start < 2000;
    const a = this.from(), b = this.to();
    if (!a || !b) return false;
    // Départ : arc à hauteur de poitrine ; arrivée : buste de la cible. ~1 100 px/s.
    const sx = a[0], sy = a[1] - 52, tx = b[0], ty = b[1] - 40;
    const dist = Math.hypot(tx - sx, ty - sy), dur = Math.max(this.opts.speed ? 50 : 110, (dist / (this.opts.speed ?? 1100)) * 1000);
    const t = (now - this.start) / dur;
    if (t < 0) { this.group.visible = false; return true; }
    if (t >= 1) return false;
    this.group.visible = true;
    const ux = (tx - sx) / (dist || 1), uy = (ty - sy) / (dist || 1);
    const px = sx + (tx - sx) * t, py = sy + (ty - sy) * t - (this.opts.straight ? 0 : Math.sin(t * Math.PI) * dist * 0.06);   // légère courbe
    const k = 0.5;   // taille à l'écran
    for (let v = 0; v < this.out.length / 3; v++) {
      const x = this.pos[v * 3], y = this.pos[v * 3 + 1];
      // axe de la flèche = y du modèle (pointe vers +y) → direction du vol ; x → perpendiculaire.
      const along = (y - 101) * k, side = x * k * 0.7;
      this.out[v * 3] = px + ux * along - uy * side;
      this.out[v * 3 + 1] = -(py + uy * along + ux * side);
      this.out[v * 3 + 2] = 0;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.renderOrder = Math.max(a[2], b[2]) + 2;
    return true;
  }

  dispose() { this.mesh?.geometry.dispose(); this.mesh?.material.dispose(); }
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.live = [];
    this.cat = null;
    this.loading = fetch('/c3/effects.json').then((r) => r.json()).then((c) => { this.cat = c; }).catch(() => { this.cat = { effects: {}, magic: {}, hit: {}, aura: {}, flash: {}, tme: {}, ground: {} }; });
  }

  /** Joue l'effet `name` ancré par `anchor()` → [x, y, renderOrder, direction] (coordonnées du monde). */
  play(name, anchor, opts = {}) {
    const key = name?.toLowerCase(), cat = this.cat;
    if (!key || !cat) return null;
    // Effet composé (ini/tme) : plusieurs effets décalés (unités du monde, tournés avec l'orientation) et retardés.
    const tme = cat.tme?.[key];
    if (tme && (tme.length > 1 || !cat.effects[key])) {
      let first = null;
      for (const [sub, delay, x, y] of tme) {
        const d = cat.effects[sub];
        if (!d) continue;
        const def = [d[0] + delay, d[1], d[2], d[3], d[4] + y, d[5] - x, d[6], d[7]];
        const inst = this.add(new EffInstance(def, anchor, { cards: true, ...opts }));
        first ??= inst;
      }
      return first;
    }
    const def = cat.effects[key];
    return def ? this.add(new EffInstance(def, anchor, opts)) : null;
  }

  /** Flèche de l'archer vers une cible (anchor → [x, y, ordre, dir]). */
  arrow(from, to, delay = 0, opts = {}) { return this.add(new ArrowFx(from, to, delay, opts)); }

  add(inst) {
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
