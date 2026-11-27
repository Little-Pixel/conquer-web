// 8-direction A* on the map access grid, bounded to a square around the start.
export function findPath(map, start, goal, radius = 80) {
  const [sx, sy] = start, [gx, gy] = goal;
  if (sx === gx && sy === gy) return [];
  if (Math.max(Math.abs(gx - sx), Math.abs(gy - sy)) > radius) return null;
  const size = radius * 2 + 1, ox = sx - radius, oy = sy - radius;
  const idx = (x, y) => (y - oy) * size + (x - ox);
  const inBox = (x, y) => x >= ox && y >= oy && x < ox + size && y < oy + size;
  const g = new Float32Array(size * size).fill(Infinity);
  const came = new Int32Array(size * size).fill(-1);
  const closed = new Uint8Array(size * size);
  const h = (x, y) => { const dx = Math.abs(x - gx), dy = Math.abs(y - gy); return Math.max(dx, dy) + 0.41 * Math.min(dx, dy); };
  const heap = [];               // [f, x, y]
  const push = (n) => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  g[idx(sx, sy)] = 0;
  push([h(sx, sy), sx, sy]);
  let iterations = 0;
  while (heap.length && iterations++ < 60000) {
    const [, x, y] = pop();
    const i = idx(x, y);
    if (closed[i]) continue;
    closed[i] = 1;
    if (x === gx && y === gy) {
      const path = [];
      for (let c = i; c !== idx(sx, sy); c = came[c]) path.push([(c % size) + ox, Math.floor(c / size) + oy]);
      return path.reverse();
    }
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!inBox(nx, ny) || !map.walkable(nx, ny)) continue;
      if (dx && dy && (!map.walkable(x + dx, y) || !map.walkable(x, y + dy))) continue;   // no corner cutting
      const j = idx(nx, ny);
      const cost = g[i] + (dx && dy ? 1.41 : 1);
      if (cost < g[j]) { g[j] = cost; came[j] = i; push([cost + h(nx, ny), nx, ny]); }
    }
  }
  return null;
}
