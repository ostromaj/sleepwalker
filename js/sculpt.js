// Sculpted characters: signed-distance "clay" meshed with surface nets, auto-skinned to a simple skeleton.
import * as THREE from 'three';

// ---------- SDF primitives ----------
const V = THREE.Vector3;
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const P = {
  sphere: (c, r) => ({ t: 0, c, r }),
  ell: (c, r) => ({ t: 1, c, r }),                     // ellipsoid, r = [rx, ry, rz]
  cap: (a, b, ra, rb = ra) => ({ t: 2, a, b, ra, rb }),  // tapered capsule
  box: (c, h, r = 0.01) => ({ t: 3, c, h, r }),          // rounded box, h = half extents
  cone: (c, h, r0, r1) => ({ t: 4, c, h, r0, r1 }),     // vertical rounded cone, top radius r0 at c.y+h, bottom r1 at c.y-h
  torus: (c, R, r) => ({ t: 5, c, R, r }),               // horizontal torus
};
function prim(p, x, y, z) {
  switch (p.t) {
    case 0: return len3(x - p.c[0], y - p.c[1], z - p.c[2]) - p.r;
    case 1: { // ellipsoid (approximate, good enough for clay)
      const px = (x - p.c[0]) / p.r[0], py = (y - p.c[1]) / p.r[1], pz = (z - p.c[2]) / p.r[2];
      const k0 = len3(px, py, pz); const k1 = len3(px / p.r[0], py / p.r[1], pz / p.r[2]);
      return k1 < 1e-6 ? -Math.min(...p.r) : k0 * (k0 - 1) / k1;
    }
    case 2: {
      const ax = p.a[0], ay = p.a[1], az = p.a[2], bx = p.b[0] - ax, by = p.b[1] - ay, bz = p.b[2] - az;
      const px = x - ax, py = y - ay, pz = z - az;
      const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
      return len3(px - bx * h, py - by * h, pz - bz * h) - (p.ra + (p.rb - p.ra) * h);
    }
    case 3: {
      const qx = Math.abs(x - p.c[0]) - p.h[0] + p.r, qy = Math.abs(y - p.c[1]) - p.h[1] + p.r, qz = Math.abs(z - p.c[2]) - p.h[2] + p.r;
      return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - p.r;
    }
    case 4: {
      const dy = y - p.c[1]; const t = Math.max(0, Math.min(1, (dy + p.h) / (2 * p.h)));
      const r = p.r1 + (p.r0 - p.r1) * t;
      const dr = Math.hypot(x - p.c[0], (z - p.c[2]) * (p.sz || 1)) - r;
      const dv = Math.abs(dy) - p.h;
      return Math.max(dr, dv);
    }
    case 5: { const qx = Math.hypot(x - p.c[0], z - p.c[2]) - p.R; return Math.hypot(qx, y - p.c[1]) - p.r; }
  }
  return 1e9;
}
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

// A "part" = primitive + how it combines + material + which bones may skin it
// op: 'u' smooth union (k), 's' smooth subtract (k), 'i' intersect with previous result
export function sdfField(parts) {
  return (x, y, z, out) => {
    let d = 1e9, best = 1e9, bi = -1, second = 1e9, si = -1;
    for (let i = 0; i < parts.length; i++) {
      const pt = parts[i];
      let v = prim(pt.p, x, y, z);
      if (pt.mod) v = pt.mod(v, x, y, z);
      if (pt.op === 's') { d = smax(d, -v, pt.k || 0); continue; }
      if (pt.op === 'clip') { // clip only the last-added group: handled via mod instead
        continue;
      }
      d = smin(d, v, pt.k || 0);
      // material ownership: closest raw surface wins, with priority bias (clothes over skin)
      const vb = v - (pt.pri || 0);
      if (vb < best) { second = best; si = bi; best = vb; bi = i; } else if (vb < second) { second = vb; si = i; }
    }
    if (out) { out.i = bi; out.j = si; out.gap = second - best; }
    return d;
  };
}

// ---------- surface nets ----------
export function surfaceNets(field, min, max, step) {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1, ny = Math.ceil((max[1] - min[1]) / step) + 1, nz = Math.ceil((max[2] - min[2]) / step) + 1;
  const F = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, k)] = field(min[0] + i * step, min[1] + j * step, min[2] + k * step);
  const vIdx = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cid = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const o = corners[c]; cv[c] = F[id(i + o[0], j + o[1], k + o[2])]; if (cv[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      const va = cv[a], vb = cv[b]; if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb); const oa = corners[a], ob = corners[b];
      sx += oa[0] + (ob[0] - oa[0]) * t; sy += oa[1] + (ob[1] - oa[1]) * t; sz += oa[2] + (ob[2] - oa[2]) * t; n++;
    }
    vIdx[cid(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / n) * step, min[1] + (j + sy / n) * step, min[2] + (k + sz / n) * step);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = F[id(i, j, k)] < 0;
    if (i < nx - 1 && v0 !== (F[id(i + 1, j, k)] < 0)) quad(vIdx[cid(i, j - 1, k - 1)], vIdx[cid(i, j, k - 1)], vIdx[cid(i, j, k)], vIdx[cid(i, j - 1, k)], !v0);
    if (j < ny - 1 && v0 !== (F[id(i, j + 1, k)] < 0)) quad(vIdx[cid(i - 1, j, k - 1)], vIdx[cid(i - 1, j, k)], vIdx[cid(i, j, k)], vIdx[cid(i, j, k - 1)], !v0);
    if (k < nz - 1 && v0 !== (F[id(i, j, k + 1)] < 0)) quad(vIdx[cid(i - 1, j - 1, k)], vIdx[cid(i, j - 1, k)], vIdx[cid(i, j, k)], vIdx[cid(i - 1, j, k)], !v0);
  }
  return { pos: new Float32Array(pos), idx };
}

// build geometry with gradient normals and per-part colors
export function meshFromParts(parts, bounds, step, colors, blend = 0.006) {
  const c2 = new THREE.Color();
  const f = sdfField(parts);
  const { pos, idx } = surfaceNets((x, y, z) => f(x, y, z), bounds[0], bounds[1], step);
  const n = pos.length / 3;
  const nor = new Float32Array(pos.length), col = new Float32Array(pos.length), part = new Int16Array(n);
  const e = step * 0.5, o = {};
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1; nor[i * 3] = gx / l; nor[i * 3 + 1] = gy / l; nor[i * 3 + 2] = gz / l;
    f(x, y, z, o); part[i] = o.i;
    const pt = parts[o.i] || parts[0];
    c.set(colors[pt.m] !== undefined ? colors[pt.m] : 0xff00ff);
    if (pt.shade) pt.shade(c, x, y, z);
    const p2 = parts[o.j];
    if (p2 && p2.m && p2.m !== pt.m && o.gap < blend) { c2.set(colors[p2.m] !== undefined ? colors[p2.m] : 0xff00ff); c.lerp(c2, 0.5 * (1 - o.gap / blend)); }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return { geo: g, part };
}

// ---------- small helpers for clothing/hair modifiers ----------
export const noise3 = (x, y, z) => Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 0.5 + Math.sin(x * 4.1 - z * 3.3 + y * 5.7) * 0.5;
