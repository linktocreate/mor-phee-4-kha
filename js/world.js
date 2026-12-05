// The cursed temple map: visuals, colliders, nav grid.
import * as THREE from 'three';

export const BOUNDS = { x0: -40, x1: 40, z0: -28, z1: 28 };

// obstacles in XZ. boxes: [cx, cz, hw, hd, kind]; circles: [x, z, r, kind]
export const BOXES = [
  [0, -15, 7.2, 4.8, 'temple'],
  [-12, 6, 4, 0.45, 'wall'], [14, 4, 0.45, 4, 'wall'], [-6, 18, 5, 0.45, 'wall'],
  [26, 20, 0.45, 4, 'wall'], [-26, -21, 4, 0.45, 'wall'], [34, 3, 0.45, 3, 'wall'], [6, -1, 2.5, 0.45, 'wall'],
  [-33, 20, 2.6, 2.1, 'sala'],
];
export const CIRCLES = [
  [-20, 10, 3.4, 'chedi'], [22, 10, 1.9, 'ruin'], [-30, -11, 1.8, 'ruin'], [12, -25, 1.6, 'ruin'],
  [19, -11, 1.7, 'banyan'],
  [-36, -24, 0.7, 'tree'], [36, -21, 0.7, 'tree'], [-8, 24, 0.7, 'tree'], [31, 24, 0.7, 'tree'],
  [-36, 7, 0.7, 'tree'], [4, 12, 0.7, 'tree'], [-14, -6, 0.7, 'tree'], [-2, 4, 0.6, 'tree'],
];
export const SEALS = [[-32, -2], [6, 22], [32, -12]];
export const SEAL_ZONES = ['ลานเจดีย์ตะวันตก', 'หลังกำแพงเหนือ', 'ลานไทรตะวันออก'];
export const CHEST_SPOTS = [
  [-24, -2], [-16, 22], [-2, 10], [10, 6], [20, 24], [36, -4], [28, -24], [4, -25],
  [-12, -22], [-36, -16], [-28, 24], [16, -18], [-6, -4], [26, 2], [-20, -14], [38, 14],
];
export const SPAWNS = [
  [-36, 0], [-24, 18], [-10, 12], [2, 18], [16, 14], [30, 16], [36, -8], [24, -20],
  [8, -22], [-8, -24], [-22, -16], [-4, 0],
];

// ---------------------------------------------------------------- collision
export function resolve(p, r) {
  for (const [x, z, rr] of CIRCLES) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = rr + r;
    if (d < m && d > 1e-6) { p.x = x + dx / d * m; p.z = z + dz / d * m; }
  }
  for (const [cx, cz, hw, hd] of BOXES) {
    const qx = Math.max(cx - hw, Math.min(p.x, cx + hw)), qz = Math.max(cz - hd, Math.min(p.z, cz + hd));
    const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
    if (d < r) {
      if (d > 1e-6) { p.x = qx + dx / d * r; p.z = qz + dz / d * r; }
      else { // inside: push out along smallest axis
        const ox = hw - Math.abs(p.x - cx), oz = hd - Math.abs(p.z - cz);
        if (ox < oz) p.x = cx + Math.sign(p.x - cx || 1) * (hw + r); else p.z = cz + Math.sign(p.z - cz || 1) * (hd + r);
      }
    }
  }
  p.x = Math.max(BOUNDS.x0 + r + 0.5, Math.min(BOUNDS.x1 - r - 0.5, p.x));
  p.z = Math.max(BOUNDS.z0 + r + 0.5, Math.min(BOUNDS.z1 - r - 0.5, p.z));
}

function segCircle(ax, az, bx, bz, cx, cz, r) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / l2));
  return Math.hypot(ax + dx * t - cx, az + dz * t - cz) < r;
}
function segBox(ax, az, bx, bz, cx, cz, hw, hd) {
  // Liang-Barsky
  let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
  const p = [-dx, dx, -dz, dz], q = [ax - (cx - hw), (cx + hw) - ax, az - (cz - hd), (cz + hd) - az];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; }
    else { const t = q[i] / p[i]; if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } }
  }
  return true;
}
// line of sight: blocked by temple, walls, chedi, sala, banyan (not thin trees)
export function los(a, b) {
  for (const [cx, cz, hw, hd] of BOXES) if (segBox(a.x, a.z, b.x, b.z, cx, cz, hw, hd)) return false;
  for (const [x, z, r, k] of CIRCLES) if (k !== 'tree' && segCircle(a.x, a.z, b.x, b.z, x, z, r * 0.9)) return false;
  return true;
}

// ---------------------------------------------------------------- nav grid + A*
const CELL = 1, GX0 = BOUNDS.x0, GZ0 = BOUNDS.z0;
const GW = Math.round((BOUNDS.x1 - BOUNDS.x0) / CELL) + 1, GH = Math.round((BOUNDS.z1 - BOUNDS.z0) / CELL) + 1;
const grid = new Uint8Array(GW * GH);
(function buildGrid() {
  const m = 0.75;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = GX0 + i * CELL, z = GZ0 + j * CELL;
    let b = x < BOUNDS.x0 + 1.2 || x > BOUNDS.x1 - 1.2 || z < BOUNDS.z0 + 1.2 || z > BOUNDS.z1 - 1.2;
    if (!b) for (const [cx, cz, r] of CIRCLES) if (Math.hypot(x - cx, z - cz) < r + m) { b = true; break; }
    if (!b) for (const [cx, cz, hw, hd] of BOXES) if (Math.abs(x - cx) < hw + m && Math.abs(z - cz) < hd + m) { b = true; break; }
    grid[j * GW + i] = b ? 1 : 0;
  }
})();
const toCell = (x, z) => [Math.round((x - GX0) / CELL), Math.round((z - GZ0) / CELL)];
const free = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && !grid[j * GW + i];
function nearestFree(i, j) {
  if (free(i, j)) return [i, j];
  for (let r = 1; r < 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (free(i + di, j + dj)) return [i + di, j + dj];
  return [i, j];
}
function gridLos(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5);
  for (let k = 1; k < n; k++) {
    const t = k / n, [i, j] = toCell(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    if (!free(i, j)) return false;
  }
  return true;
}
export function findPath(from, to) {
  const [si, sj] = nearestFree(...toCell(from.x, from.z));
  const [ti, tj] = nearestFree(...toCell(to.x, to.z));
  const N = GW * GH, g = new Float32Array(N).fill(1e9), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = []; // [f, idx]
  const push = (f, idx) => { heap.push([f, idx]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  const h = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const s = sj * GW + si, t = tj * GW + ti;
  g[s] = 0; push(h(si, sj), s);
  let found = false, iter = 0;
  while (heap.length && iter++ < 6000) {
    const [, cur] = pop();
    if (cur === t) { found = true; break; }
    if (closed[cur]) continue; closed[cur] = 1;
    const ci = cur % GW, cj = (cur / GW) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (!free(ni, nj)) continue;
      if (di && dj && (!free(ci + di, cj) || !free(ci, cj + dj))) continue;
      const n = nj * GW + ni, cost = g[cur] + (di && dj ? 1.414 : 1);
      if (cost < g[n]) { g[n] = cost; came[n] = cur; push(cost + h(ni, nj), n); }
    }
  }
  if (!found) return [{ x: to.x, z: to.z }];
  const raw = [];
  for (let c = t; c !== -1 && c !== s; c = came[c]) raw.push({ x: GX0 + (c % GW) * CELL, z: GZ0 + ((c / GW) | 0) * CELL });
  raw.reverse(); raw.push({ x: to.x, z: to.z });
  // string-pull
  const out = []; let anchor = { x: from.x, z: from.z }, k = 0;
  while (k < raw.length) {
    let far = k;
    for (let m = raw.length - 1; m > k; m--) if (gridLos(anchor, raw[m])) { far = m; break; }
    out.push(raw[far]); anchor = raw[far]; k = far + 1;
  }
  return out;
}
export function isFree(x, z) { return free(...toCell(x, z)); }

// ---------------------------------------------------------------- visuals
function canvasTex(w, h, draw, rep = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true, ...o });
function add(parent, geo, m, x, y, z, cast = true) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
}

export function runeTexture() {
  return canvasTex(256, 256, (g, w) => {
    g.clearRect(0, 0, w, w);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.globalAlpha = 1;
    g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 96, 0, Math.PI * 2); g.stroke();
    g.strokeRect(68, 68, 120, 120);
    g.save(); g.translate(128, 128); g.rotate(Math.PI / 4); g.strokeRect(-60, -60, 120, 120); g.restore();
    g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.moveTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96); g.lineTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118); } g.stroke();
    g.font = 'bold 54px Kanit, Tahoma, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('นะ', 128, 112); g.font = 'bold 30px Kanit, Tahoma, sans-serif'; g.fillText('มะ อะ อุ', 128, 156);
  });
}

export function buildWorld(scene, hi) {
  const world = { updaters: [], seals: [], chests: [] };

  // sky & fog
  scene.background = new THREE.Color(0x2a1d4f);
  scene.fog = new THREE.FogExp2(0x2f2156, 0.014);
  const hemi = new THREE.HemisphereLight(0xb9a8ff, 0x3a2c3a, 1.55); scene.add(hemi);
  scene.add(new THREE.AmbientLight(0x6a5a90, 0.55));
  const moon = new THREE.DirectionalLight(0xe2d8ff, 2.6);
  moon.position.set(-30, 45, 25); moon.castShadow = hi;
  if (hi) {
    moon.shadow.mapSize.set(2048, 2048);
    const sc = moon.shadow.camera; sc.left = -48; sc.right = 48; sc.top = 40; sc.bottom = -40; sc.far = 140;
    moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.03;
  }
  scene.add(moon);
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: 0xfff1d6, fog: false }));
  moonDisc.position.set(-90, 70, 80); moonDisc.lookAt(0, 0, 0); scene.add(moonDisc);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(20, 32), new THREE.MeshBasicMaterial({ color: 0xb79cff, transparent: true, opacity: 0.18, fog: false, depthWrite: false }));
  halo.position.copy(moonDisc.position).multiplyScalar(1.01); halo.lookAt(0, 0, 0); scene.add(halo);

  // ground
  const grass = canvasTex(512, 512, (g, w) => {
    g.fillStyle = '#3a4a30'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 9000; i++) {
      const v = Math.random(); g.fillStyle = v < 0.5 ? `rgba(70,92,52,${Math.random() * 0.6})` : v < 0.8 ? `rgba(92,76,56,${Math.random() * 0.5})` : `rgba(90,80,120,${Math.random() * 0.25})`;
      g.fillRect(Math.random() * w, Math.random() * w, 2 + Math.random() * 5, 2 + Math.random() * 5);
    }
  }, 14);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 140), new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const tiles = canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#5e5668'; g.fillRect(0, 0, w, w);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const l = 82 + Math.random() * 24; g.fillStyle = `rgb(${l + 6},${l},${l + 14})`;
      g.fillRect(x * 32 + 2, y * 32 + 2, 28, 28);
      if (Math.random() < 0.25) { g.fillStyle = 'rgba(40,70,40,0.6)'; g.fillRect(x * 32 + 2, y * 32 + 18, 28, 12); }
    }
  }, 6);
  const court = new THREE.Mesh(new THREE.PlaneGeometry(34, 26), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.95 }));
  court.rotation.x = -Math.PI / 2; court.position.set(0, 0.02, -8); court.receiveShadow = true; scene.add(court);

  const brick = M(0x6a3b2e), brickDark = M(0x4a2a24), stone = M(0x6f6878), roofRed = M(0x5c1f26), gold = M(0xd6a540, { emissive: 0x3a2400, metalness: 0.5, roughness: 0.5 });
  const leaf = M(0x1d3626), leaf2 = M(0x27452e), bark = M(0x3a2a22), moss = M(0x3d5a3a);

  // perimeter wall
  const per = new THREE.Group(); scene.add(per);
  const { x0, x1, z0, z1 } = BOUNDS;
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 4);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, h = 1.8 + Math.random() * 1.4;
      const w = add(per, new THREE.BoxGeometry(az === bz ? len / n + 0.05 : 0.9, h, az === bz ? 0.9 : len / n + 0.05), i % 3 ? brick : brickDark, ax + (bx - ax) * t, h / 2, az + (bz - az) * t);
      w.receiveShadow = true;
    }
  }
  // far silhouettes
  const sil = new THREE.MeshBasicMaterial({ color: 0x1f1538 });
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2, r = 55 + Math.random() * 25, h = 6 + Math.random() * 12;
    const tr = new THREE.Mesh(new THREE.ConeGeometry(2 + Math.random() * 2, h, 6), sil);
    tr.position.set(Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r * 0.85); scene.add(tr);
  }
  for (const [x, z, h] of [[-62, -40, 26], [58, -46, 30], [-10, 62, 22]]) { // distant prang
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 4, h, 8), sil); p.position.set(x, h / 2, z); scene.add(p);
  }

  for (const [cx, cz, hw, hd, kind] of BOXES) {
    if (kind === 'temple') buildTemple(scene, cx, cz, hw, hd, { brick, brickDark, stone, roofRed, gold, world });
    else if (kind === 'sala') {
      const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
      add(g, new THREE.BoxGeometry(hw * 2, 0.4, hd * 2), stone, 0, 0.2, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.CylinderGeometry(0.15, 0.15, 2.4, 6), M(0x5a3a28), sx * (hw - 0.3), 1.6, sz * (hd - 0.3));
      const roof = add(g, prismGeo(hd * 2 + 1, 1.4, hw * 2 + 1), roofRed, 0, 2.8, 0);
      roof.rotation.y = Math.PI / 2;
    } else { // broken brick wall
      const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
      const along = hw > hd, len = (along ? hw : hd) * 2, n = Math.ceil(len / 1.2);
      for (let i = 0; i < n; i++) {
        const h = 1.2 + Math.random() * 1.3, t = (i + 0.5) / n - 0.5;
        add(g, new THREE.BoxGeometry(along ? len / n + 0.02 : 0.9, h, along ? 0.9 : len / n + 0.02), Math.random() < 0.3 ? brickDark : brick, along ? t * len : 0, h / 2, along ? 0 : t * len);
        if (Math.random() < 0.3) add(g, new THREE.BoxGeometry(0.5, 0.3, 0.5), moss, (along ? t * len : 0) + 0.2, h, along ? 0.1 : t * len);
      }
    }
  }
  for (const [x, z, r, kind] of CIRCLES) {
    if (kind === 'chedi') buildChedi(scene, x, z, r, { brick, brickDark, gold, moss, world });
    else if (kind === 'ruin') buildRuin(scene, x, z, r, { brick, brickDark, moss });
    else if (kind === 'banyan') buildBanyan(scene, x, z, { bark, leaf, leaf2, gold });
    else buildTree(scene, x, z, { bark, leaf, leaf2 });
  }
  // grass tufts & rubble (decor, no collision)
  const tuftG = new THREE.ConeGeometry(0.12, 0.45, 4);
  const tufts = new THREE.InstancedMesh(tuftG, M(0x33482c), hi ? 700 : 250);
  const dm = new THREE.Object3D();
  for (let i = 0; i < tufts.count; i++) {
    let x, z; do { x = x0 + Math.random() * (x1 - x0); z = z0 + Math.random() * (z1 - z0); } while (!isFree(x, z) || (Math.abs(x) < 17 && z > -21 && z < 5));
    dm.position.set(x, 0.2, z); dm.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * 3, (Math.random() - 0.5) * 0.4); dm.scale.setScalar(0.6 + Math.random() * 0.9); dm.updateMatrix(); tufts.setMatrixAt(i, dm.matrix);
  }
  scene.add(tufts);

  // seals
  const runeTex = runeTexture();
  SEALS.forEach(([x, z], i) => world.seals.push(buildSeal(scene, x, z, i, runeTex, stone, gold)));

  // floating spirit motes
  const N = hi ? 500 : 200, pg = new THREE.BufferGeometry(), pp = new Float32Array(N * 3), pv = [];
  for (let i = 0; i < N; i++) { pp[i * 3] = x0 + Math.random() * (x1 - x0); pp[i * 3 + 1] = Math.random() * 6; pp[i * 3 + 2] = z0 + Math.random() * (z1 - z0); pv.push(Math.random()); }
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const motes = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xc9a0ff, size: 0.12, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(motes);
  world.updaters.push((t, dt) => {
    for (let i = 0; i < N; i++) {
      pp[i * 3 + 1] += dt * (0.15 + pv[i] * 0.3); pp[i * 3] += Math.sin(t * 0.5 + pv[i] * 9) * dt * 0.2;
      if (pp[i * 3 + 1] > 6) pp[i * 3 + 1] = 0;
    }
    pg.attributes.position.needsUpdate = true;
  });
  return world;
}

function prismGeo(width, height, length) {
  const s = new THREE.Shape(); s.moveTo(-width / 2, 0); s.lineTo(width / 2, 0); s.lineTo(0, height); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false }); g.translate(0, 0, -length / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

function buildTemple(scene, cx, cz, hw, hd, m) {
  const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
  add(g, new THREE.BoxGeometry(hw * 2 + 0.6, 0.7, hd * 2 + 0.6), m.stone, 0, 0.35, 0);
  add(g, new THREE.BoxGeometry(hw * 2 - 0.6, 3.6, hd * 2 - 1.4), m.brick, 0, 2.5, 0);
  add(g, new THREE.BoxGeometry(2.2, 2.8, 0.1), new THREE.MeshStandardMaterial({ color: 0x0a0612 }), 0, 2.1, hd - 0.68);
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.22, 0.26, 3.8, 8), m.brickDark, i * 2.1, 2.6, s * (hd - 0.2));
  // two-tier Thai roof with gold edges and chofa
  for (const [w, h, l, y] of [[hd * 2 + 1.2, 2.4, hw * 2 + 1.2, 4.5], [hd * 2 - 1, 2.2, hw * 2 - 2.2, 6.0]]) {
    const r = add(g, prismGeo(w, h, l), m.roofRed, 0, y, 0);
    r.rotation.y = 0; // ridge along x
    const slope = Math.atan2(h, w / 2), sl = Math.hypot(h, w / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const edge = add(g, new THREE.BoxGeometry(0.12, 0.12, sl), m.gold, sx * l / 2, y + h / 2, sz * w / 4);
      edge.rotation.x = -sz * slope + 0; edge.rotation.x = sz > 0 ? slope - Math.PI / 2 + Math.PI / 2 : -slope;
      edge.rotation.set(sz > 0 ? slope : -slope, 0, 0);
    }
    for (const sx of [-1, 1]) {
      const ch = add(g, new THREE.ConeGeometry(0.16, 1.3, 5), m.gold, sx * l / 2, y + h + 0.4, 0);
      ch.rotation.z = -sx * 0.5;
    }
  }
  // candles & incense glow at the steps
  for (let i = -2; i <= 2; i++) {
    const c = add(g, new THREE.CylinderGeometry(0.06, 0.06, 0.3, 6), new THREE.MeshStandardMaterial({ color: 0xf1e6cf }), i * 0.6, 0.85, hd + 0.15, false);
    const f = add(g, new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffc46b }), i * 0.6, 1.06, hd + 0.15, false);
    m.world.updaters.push((t) => { f.scale.y = 1.2 + Math.sin(t * 13 + i) * 0.3; });
  }
  const lamp = new THREE.PointLight(0xffa64d, 6, 9, 1.8); lamp.position.set(0, 1.6, hd + 1); g.add(lamp);
  m.world.updaters.push((t) => { lamp.intensity = 6 + Math.sin(t * 9) * 0.8 + Math.sin(t * 23) * 0.4; });
}

function buildChedi(scene, x, z, r, m) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  add(g, new THREE.BoxGeometry(r * 2.1, 0.8, r * 2.1), m.brickDark, 0, 0.4, 0);
  add(g, new THREE.BoxGeometry(r * 1.8, 0.7, r * 1.8), m.brick, 0, 1.15, 0);
  const pts = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(r * 0.95 * Math.sin(Math.PI * (0.08 + t * 0.62)) + 0.05, 1.5 + t * 4.2)); }
  add(g, new THREE.LatheGeometry(pts, 12), m.brick, 0, 0, 0);
  for (let i = 0; i < 6; i++) add(g, new THREE.TorusGeometry(0.75 - i * 0.1, 0.1, 5, 12), m.brickDark, 0, 5.8 + i * 0.38, 0).rotation.x = Math.PI / 2;
  add(g, new THREE.ConeGeometry(0.3, 3.2, 8), m.gold, 0, 9.6, 0);
  for (let i = 0; i < 5; i++) add(g, new THREE.BoxGeometry(0.6, 0.4, 0.6), m.moss, (Math.random() - 0.5) * r * 1.6, 1.55, (Math.random() - 0.5) * r * 1.6);
}
function buildRuin(scene, x, z, r, m) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.random() * 3; scene.add(g);
  add(g, new THREE.BoxGeometry(r * 2, 0.7, r * 2), m.brickDark, 0, 0.35, 0);
  const h = 2.2 + Math.random() * 1.6;
  add(g, new THREE.CylinderGeometry(r * 0.45, r * 0.8, h, 8), m.brick, 0, 0.7 + h / 2, 0).rotation.z = 0.08;
  add(g, new THREE.BoxGeometry(0.7, 0.5, 0.7), m.moss, r * 0.3, 0.7 + h, 0);
  for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(0.4, 0.3, 0.6), m.brick, Math.cos(i * 1.6) * (r + 0.4), 0.15, Math.sin(i * 1.6) * (r + 0.4));
}
function buildTree(scene, x, z, m) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const h = 3 + Math.random() * 2;
  add(g, new THREE.CylinderGeometry(0.18, 0.3, h, 6), m.bark, 0, h / 2, 0);
  for (let i = 0; i < 3; i++) add(g, new THREE.IcosahedronGeometry(1.3 - i * 0.25, 0), i % 2 ? m.leaf2 : m.leaf, (Math.random() - 0.5) * 0.6, h + i * 0.8, (Math.random() - 0.5) * 0.6);
}
function buildBanyan(scene, x, z, m) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  add(g, new THREE.CylinderGeometry(0.9, 1.5, 5, 8), m.bark, 0, 2.5, 0);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, rr = 2 + Math.random() * 2.5;
    add(g, new THREE.CylinderGeometry(0.05, 0.08, 5.5, 4), m.bark, Math.cos(a) * rr, 2.75, Math.sin(a) * rr, false);
  }
  const ribbon = add(g, new THREE.TorusGeometry(1.25, 0.12, 5, 16), new THREE.MeshStandardMaterial({ color: 0xc23b8f, emissive: 0x3a0a2a, flatShading: true }), 0, 1.6, 0);
  ribbon.rotation.x = Math.PI / 2;
  const r2 = add(g, new THREE.TorusGeometry(1.2, 0.08, 5, 16), m.gold, 0, 1.9, 0); r2.rotation.x = Math.PI / 2;
  for (let i = 0; i < 9; i++) add(g, new THREE.IcosahedronGeometry(2 + Math.random() * 1.2, 0), i % 2 ? m.leaf2 : m.leaf, (Math.random() - 0.5) * 6, 5.5 + Math.random() * 2, (Math.random() - 0.5) * 6);
}

function buildSeal(scene, x, z, i, runeTex, stone, gold) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  add(g, new THREE.CylinderGeometry(1.5, 1.7, 0.35, 8), stone, 0, 0.17, 0);
  const runeMat = new THREE.MeshBasicMaterial({ map: runeTex, color: 0xa26bff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), runeMat); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.4; g.add(disc);
  const post = add(g, new THREE.CylinderGeometry(0.22, 0.28, 1.4, 8), stone, 0, 0.9, 0);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshBasicMaterial({ color: 0xc8a0ff })); orb.position.y = 1.9; g.add(orb);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x9a5cff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 14, 16, 1, true), beamMat); beam.position.y = 7; g.add(beam);
  const light = new THREE.PointLight(0x9a5cff, 5, 8, 1.8); light.position.y = 1.6; g.add(light);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 1.95, 48, 1, 0, 0.001), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.38; g.add(ring);
  const seal = { x, z, i, progress: 0, open: false, occupant: null, lastShown: -1, group: g, pulse: 0 };
  seal.setProgress = (p) => {
    const q = Math.round(p * 60) / 60;
    if (q === seal.lastShown) return; seal.lastShown = q;
    ring.geometry.dispose(); ring.geometry = new THREE.RingGeometry(1.75, 1.95, 48, 1, Math.PI / 2, Math.max(0.001, q * Math.PI * 2));
  };
  seal.setOpen = () => {
    runeMat.color.set(0xffc95a); beamMat.color.set(0xffc95a); beamMat.opacity = 0.32; light.color.set(0xffb84d); orb.material.color.set(0xffe2a0);
    seal.pulse = 1;
  };
  seal.update = (t, dt) => {
    disc.rotation.z += dt * (seal.open ? 1.2 : 0.35);
    orb.position.y = 1.9 + Math.sin(t * 2 + i) * 0.12; orb.rotation.y += dt;
    beamMat.opacity = (seal.open ? 0.3 : 0.14) + Math.sin(t * 2 + i) * 0.04 + seal.pulse * 0.5;
    light.intensity = (seal.open ? 6 : 4) + seal.pulse * 20 + (seal.occupant ? Math.sin(t * 10) * 1.5 : 0);
    seal.pulse = Math.max(0, seal.pulse - dt * 0.8);
  };
  return seal;
}

export function buildChest(scene, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.random() * Math.PI * 2; scene.add(g);
  const wood = M(0x5a3420), gold = M(0xd6a540, { emissive: 0x4a3000, metalness: 0.5, roughness: 0.4 });
  add(g, new THREE.BoxGeometry(0.9, 0.5, 0.6), wood, 0, 0.25, 0);
  add(g, new THREE.BoxGeometry(0.94, 0.08, 0.64), gold, 0, 0.42, 0);
  const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.5, -0.3); g.add(lidPivot);
  add(lidPivot, new THREE.BoxGeometry(0.9, 0.18, 0.6), wood, 0, 0.09, 0.3);
  add(lidPivot, new THREE.BoxGeometry(0.16, 0.2, 0.62), gold, 0, 0.1, 0.3);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.y = 0.55; g.add(glow);
  return { x, z, group: g, lid: lidPivot, glow, opened: false };
}
