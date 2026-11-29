// Isometric map rendering from exported map JSON.
// World space = map pixels (x right, y down); three.js y = -world y.
import * as THREE from '../vendor/three.module.js';

const loader = new THREE.TextureLoader();
const texCache = new Map();

function texture(id) {
  if (!texCache.has(id)) {
    const t = loader.load(`/tex/${id}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    texCache.set(id, t);
  }
  return texCache.get(id);
}

const quadGeometry = new THREE.PlaneGeometry(1, 1).translate(0.5, -0.5, 0);

export class MapView {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  // Pendant un chargement, les décors dynamiques (portes) attendent la fin : sinon ils étaient effacés avec l'ancienne carte.
  load(id) {
    const job = this.loading = this._load(id).finally(() => { if (this.loading === job) this.loading = null; });
    return job;
  }

  async _load(id) {
    const res = await fetch(`/maps/${id}.json`);
    if (!res.ok) throw new Error(`Carte ${id} non exportée`);
    const m = await res.json();
    this.data = m;
    const raw = Uint8Array.from(atob(m.access), (c) => c.charCodeAt(0));
    const ds = new DecompressionStream('deflate');
    this.access = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer());
    this.surface = null;
    if (m.surface) {
      const rs = Uint8Array.from(atob(m.surface), (c) => c.charCodeAt(0));
      this.surface = new Uint8Array(await new Response(new Blob([rs]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    }
    this.group.clear();
    this.dynamic = null;
    this.ground = new Map();   // tile index -> mesh (lazy)
    this.sprites = m.sprites.map((s) => ({ ...s, mesh: null }));
    return m;
  }

  project(x, y) {
    const m = this.data;
    return [(x - y) * 32 + m.pixelWidth / 2, (x + y - (m.height - 1)) * 16 + m.pixelHeight / 2];
  }

  unproject(px, py) {
    const m = this.data;
    const d = (px - m.pixelWidth / 2) / 32;
    const s = (py - m.pixelHeight / 2) / 16 + (m.height - 1);
    return [(s + d) / 2, (s - d) / 2];
  }

  surfaceAt(x, y) {
    const m = this.data;
    x = Math.round(x); y = Math.round(y);
    return this.surface && x >= 0 && y >= 0 && x < m.width && y < m.height ? this.surface[y * m.width + x] : 0;
  }

  walkable(x, y) {
    const m = this.data;
    return x >= 0 && y >= 0 && x < m.width && y < m.height && this.access[y * m.width + x] === 0;
  }

  makeQuad(id, x, y, w, h, order) {
    const mat = new THREE.MeshBasicMaterial({ map: texture(id), transparent: true, depthTest: false, depthWrite: false });
    const mesh = new THREE.Mesh(quadGeometry, mat);
    mesh.position.set(x, -y, 0);
    mesh.scale.set(w, h, 1);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  /** PNJ de décor (portes de la GuildArea…) : sprites posés sur la carte et cases bloquées tant qu'il est là. */
  addDynamic(id, doc, cx, cy, still = () => true) {
    if (this.loading) { this.loading.then(() => { if (still()) this.addDynamic(id, doc, cx, cy, still); }, () => {}); return; }
    this.removeDynamic(id);
    const m = this.data; if (!m) return;
    const [px, py] = this.project(cx, cy);
    for (const s of doc.sprites) this.sprites.push({ ...s, x: px + s.x, y: py + s.y, d: cx + cy + s.d, mesh: null, dyn: id });
    const blocked = [];
    for (const [dx, dy] of doc.cells) {
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && y >= 0 && x < m.width && y < m.height) { const i = y * m.width + x; blocked.push([i, this.access[i]]); this.access[i] = 1; }
    }
    (this.dynamic ??= new Map()).set(id, blocked);
  }

  removeDynamic(id) {
    const blocked = this.dynamic?.get(id);
    if (!blocked) return;
    for (const [i, v] of blocked) this.access[i] = v;
    this.dynamic.delete(id);
    this.sprites = this.sprites.filter((s) => {
      if (s.dyn !== id) return true;
      if (s.mesh) { this.group.remove(s.mesh); s.mesh.material.dispose(); }
      return false;
    });
  }

  /** Create meshes for whatever is inside the visible rectangle (world pixels). */
  update(view, time) {
    const m = this.data;
    if (!m) return;
    const t = m.tile, margin = t;
    const c0 = Math.max(0, Math.floor((view.left - margin) / t)), c1 = Math.min(m.columns - 1, Math.floor((view.right + margin) / t));
    const r0 = Math.max(0, Math.floor((view.top - margin) / t)), r1 = Math.min(m.rows - 1, Math.floor((view.bottom + margin) / t));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * m.columns + c;
        if (this.ground.has(i)) continue;
        const id = m.ground[i];
        this.ground.set(i, id ? this.makeQuad(id, c * t, r * t, t + 0.5, t + 0.5, -1e7) : null);
      }
    }
    for (const s of this.sprites) {
      const visible = s.x + s.w > view.left - margin && s.x < view.right + margin && s.y + s.h > view.top - margin && s.y < view.bottom + margin;
      if (visible && !s.mesh) s.mesh = this.makeQuad(s.f[0], s.x, s.y, s.w, s.h, s.d * 10);
      if (s.mesh && s.f.length > 1) {
        const id = s.f[Math.floor(time / s.i) % s.f.length];
        s.mesh.material.map = texture(id);
      }
    }
  }
}
