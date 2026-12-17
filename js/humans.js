// Natural-looking villagers: sculpted SDF body + head, skinned to a skeleton so they can walk, sit and gesture.
import * as THREE from 'three';
import { P, meshFromParts, noise3 } from './sculpt.js';
import { detail } from './perf.js';
import { addDetail } from './util.js';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

const cache = new Map();
const S = (s, v) => [s * v[0], v[1], v[2]];

// rest-pose joint positions (character space, feet at y=0, facing +z)
function joints(o) {
  const w = o.wide || 1;
  if (o.child) return {
    hips: [0, 0.94, 0], spine: [0, 1.06, 0], chest: [0, 1.2, 0], neck: [0, 1.35, -0.005], head: [0, 1.42, 0], headTop: [0, 1.65, 0],
    thigh: s => [s * 0.09, 0.91, 0], knee: s => [s * 0.095, 0.5, 0.012], ankle: s => [s * 0.098, 0.09, -0.012], toe: s => [s * 0.098, 0.03, 0.12],
    shoulder: s => [s * 0.17, 1.31, -0.012], elbow: s => [s * 0.215, 1.065, -0.03], wrist: s => [s * 0.25, 0.85, 0.02], tip: s => [s * 0.258, 0.75, 0.03],
  };
  return {
    hips: [0, 0.97, 0], spine: [0, 1.12, 0], chest: [0, 1.3, 0], neck: [0, 1.47, -0.005], head: [0, 1.57, 0], headTop: [0, 1.8, 0],
    thigh: s => [s * 0.092 * w, 0.94, 0], knee: s => [s * 0.098 * w, 0.52, 0.012], ankle: s => [s * 0.1 * w, 0.085, -0.012], toe: s => [s * 0.1 * w, 0.03, 0.12],
    shoulder: s => [s * 0.185 * w, 1.425, -0.012], elbow: s => [s * 0.24 * w, 1.16, -0.03], wrist: s => [s * 0.28 * w, 0.93, 0.025], tip: s => [s * 0.29 * w, 0.81, 0.04],
  };
}
// bone table: name, parent, head joint, tail joint
function boneTable(J) {
  const t = [
    ['root', -1, [0, 0, 0], [0, 0.1, 0]],
    ['hips', 0, J.hips, J.spine], ['spine', 1, J.spine, J.chest], ['chest', 2, J.chest, J.neck], ['neck', 3, J.neck, J.head], ['head', 4, J.head, J.headTop],
  ];
  [1, -1].forEach(s => { const sfx = s > 0 ? 'L' : 'R';
    t.push(['thigh' + sfx, 1, J.thigh(s), J.knee(s)], ['shin' + sfx, t.length, J.knee(s), J.ankle(s)], ['foot' + sfx, t.length + 1, J.ankle(s), J.toe(s)]); });
  [1, -1].forEach(s => { const sfx = s > 0 ? 'L' : 'R';
    t.push(['upper' + sfx, 3, J.shoulder(s), J.elbow(s)], ['fore' + sfx, t.length, J.elbow(s), J.wrist(s)], ['hand' + sfx, t.length + 1, J.wrist(s), J.tip(s)]); });
  return t;
}

// ---------- body ----------
// Real proportions under real clothes: a solid neck and squared shoulders, then garments with volume.
// Shirts hang from the chest and bunch at the belt, sleeves and trouser legs are loose tubes that crease
// at the elbow, knee and ankle, coats reach mid-thigh with an open front, lapels and a collar, and shoes have
// a heel, a toe box and a sole. Bare anatomy only shows where skin really shows (hands, neck, short sleeves).
const clamp01 = v => Math.max(0, Math.min(1, v));
function bodyParts(o, J) {
  const w = o.wide || 1, fem = !!o.fem, ch = !!o.child;
  const parts = [];
  const add = (p, m, bones, k = 0.04, extra = {}) => parts.push({ p, m, bones, k, ...extra });
  const coat = !!o.coat, top = coat ? 'coat' : 'top';
  const Y = y => ch ? 0.94 + (y - 0.97) * 0.89 : y;
  const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const fs = fem ? 0.88 : 1;                       // slimmer limbs for women
  const cs = ch ? 0.86 : 1;                        // and for kids
  const loose = coat ? 1.14 : 1;                   // coats are roomier than shirts
  // ---- skin: neck and the parts of the arms that sleeves don't cover ----
  add(P.cap([0, Y(1.41), -0.014], [0, Y(1.62), -0.002], ch ? 0.045 : fem ? 0.047 : 0.057, ch ? 0.042 : fem ? 0.044 : 0.054), 'skin', ['chest', 'neck', 'head'], 0.03);
  // ---- torso (shirt or coat) ----
  const fold = (amp) => (v, x, y, z) => v + amp * Math.sin(y * 150 + Math.sin(x * 40) * 2.2) * clamp01((Y(1.14) - y) * 7) + amp * 0.5 * noise3(x * 14, y * 10, z * 14);
  // squared shoulders: trapezius into the deltoids, so the neck doesn't stand on a slope
  [1, -1].forEach(s => { const sh = J.shoulder(s); add(P.cap([s * 0.035, Y(1.475), -0.02], [sh[0] * 0.92, sh[1] + 0.008, sh[2] - 0.008], (ch ? 0.045 : 0.056 * fs) * loose, (ch ? 0.042 : 0.05 * fs) * loose), top, ['chest', 'neck', 'upper' + (s > 0 ? 'L' : 'R')], 0.05); });
  const chestR = ch ? [0.14 * w, 0.14, 0.105] : fem ? [0.142 * w, 0.15, 0.104] : [0.168 * w, 0.155, 0.112];
  add(P.ell([0, Y(1.27), -0.006], chestR.map(r => r * loose)), top, ['spine', 'chest'], 0.06, { mod: fold(0.0007) });
  if (fem && !ch) add(P.ell([0, 1.262, 0.05], [0.108 * w, 0.064, 0.066]), top, ['chest'], 0.07); // soft bust shape under the clothes
  // the shirt hangs straight from the chest instead of hugging a waist
  const waistR = ch ? [0.13 * w, 0.11, 0.1] : fem ? [0.124 * w, 0.11, 0.094] : [0.15 * w, 0.115, 0.104];
  add(P.ell([0, Y(1.1), 0.004], waistR.map(r => r * loose)), top, ['hips', 'spine'], 0.07, { mod: fold(0.0013) });
  // shirt collar
  if (!coat) add(P.torus([0, Y(1.455), -0.004], ch ? 0.05 : fem ? 0.052 : 0.06, 0.011), 'top', ['chest', 'neck'], 0.012, { pri: 0.004 });
  // ---- pelvis + seat ----
  const hipM = o.skirt ? 'skirt' : 'pants';
  add(P.ell([0, Y(0.96), -0.008], ch ? [0.138 * w, 0.095, 0.1] : fem ? [0.162 * w, 0.1, 0.106] : [0.152 * w, 0.095, 0.102]), hipM, ['hips', 'thighL', 'thighR'], 0.05);
  [1, -1].forEach(s => add(P.ell([s * 0.064 * w, Y(0.9), -0.056], ch ? [0.062, 0.062, 0.052] : fem ? [0.08, 0.082, 0.068] : [0.074, 0.076, 0.06]), hipM, ['hips', s > 0 ? 'thighL' : 'thighR'], 0.045));
  // belt where trousers meet the shirt
  if (!o.skirt && !coat && !ch) add(P.ell([0, 1.005, -0.004], [(fem ? 0.135 : 0.158) * w, 0.02, fem ? 0.1 : 0.108]), 'belt', ['hips'], 0.006, { pri: 0.006 });
  // ---- arms ----
  [1, -1].forEach(s => {
    const sx = s > 0 ? 'L' : 'R', sh = J.shoulder(s), el = J.elbow(s), wr = J.wrist(s);
    const shortSl = o.sleeves === 'short' && !coat;
    const sleeveCrease = (v, x, y, z) => v + 0.0016 * Math.sin(y * 170 + Math.sin(z * 60) * 2) * (0.3 + Math.exp(-((y - el[1]) ** 2) / 0.003) + Math.exp(-((y - wr[1] - 0.03) ** 2) / 0.002));
    // skin arm underneath (shows below short sleeves; hidden under long ones)
    add(P.cap(sh, el, 0.043 * (fem ? 0.93 : 1) * cs, 0.034 * (fem ? 0.93 : 1) * cs), 'skin', ['chest', 'upper' + sx, 'fore' + sx], 0.02);
    add(P.cap(el, wr, 0.035 * (fem ? 0.93 : 1) * cs, 0.025 * (fem ? 0.93 : 1) * cs), 'skin', ['upper' + sx, 'fore' + sx, 'hand' + sx], 0.015);
    add(P.ell([sh[0] + s * 0.004, sh[1] - 0.03, sh[2]], [0.054 * fs * cs * loose, 0.07, 0.054 * fs * cs * loose]), top, ['chest', 'upper' + sx], 0.04); // shoulder
    if (shortSl) {
      add(P.cap([sh[0], sh[1] - 0.02, sh[2]], at(sh, el, 0.48), 0.056 * fs * cs, 0.05 * fs * cs), top, ['chest', 'upper' + sx], 0.012, { pri: 0.006, mod: sleeveCrease });
    } else {
      const r1 = 0.052 * fs * cs * loose, r2 = 0.046 * fs * cs * loose, r3 = 0.041 * fs * cs * loose;
      add(P.cap(sh, el, r1, r2), top, ['chest', 'upper' + sx, 'fore' + sx], 0.02, { pri: 0.006, mod: sleeveCrease });
      const cuffEnd = at(el, wr, 0.97);
      add(P.cap(el, cuffEnd, r2, r3), top, ['upper' + sx, 'fore' + sx, 'hand' + sx], 0.018, { pri: 0.006, mod: sleeveCrease });
      if (coat) add(P.cap(at(el, wr, 0.84), cuffEnd, r3 + 0.006, r3 + 0.006), 'coat', ['fore' + sx], 0.004, { pri: 0.008 }); // turned-back cuff
    }
    // hand: palm, four fingers together, thumb
    const hs = ch ? 0.8 : fem ? 0.9 : 1;
    add(P.ell([wr[0] + s * 0.003, wr[1] - 0.045 * hs, wr[2] + 0.006], [0.018 * hs, 0.043 * hs, 0.037 * hs]), 'skin', ['fore' + sx, 'hand' + sx], 0.012);
    add(P.cap([wr[0] + s * 0.004, wr[1] - 0.08 * hs, wr[2] + 0.008], [wr[0] + s * 0.002, wr[1] - 0.12 * hs, wr[2] + 0.012], 0.0145 * hs, 0.011 * hs), 'skin', ['hand' + sx], 0.01);
    add(P.cap([wr[0] - s * 0.006, wr[1] - 0.03 * hs, wr[2] + 0.032 * hs], [wr[0] - s * 0.008, wr[1] - 0.07 * hs, wr[2] + 0.045 * hs], 0.011 * hs, 0.0085 * hs), 'skin', ['hand' + sx], 0.008);
  });
  // ---- legs: straight trouser legs with creases at the knee and where they break over the shoe ----
  [1, -1].forEach(s => {
    const sx = s > 0 ? 'L' : 'R', th = J.thigh(s), kn = J.knee(s), an = J.ankle(s);
    const lm = o.bareLegs ? 'skin' : 'pants';
    const creaseF = (v, x, y, z) => v + 0.0019 * (0.25 + Math.exp(-((y - kn[1]) ** 2) / 0.0025) + Math.exp(-((y - 0.14) ** 2) / 0.0025)) * Math.sin(y * 140 + Math.sin(x * 70 + z * 50) * 1.6) + 0.0008 * noise3(x * 18, y * 9, z * 18);
    add(P.cap(th, kn, ch ? 0.07 : fem ? 0.086 : 0.088, ch ? 0.05 : 0.058), lm, ['hips', 'thigh' + sx, 'shin' + sx], 0.04, { mod: o.bareLegs ? null : creaseF });
    if (o.bareLegs) {
      add(P.cap(kn, an, 0.046 * cs, 0.03 * cs), 'skin', ['thigh' + sx, 'shin' + sx, 'foot' + sx], 0.02);
      add(P.ell([kn[0], kn[1] - 0.12, kn[2] - 0.022], [0.044 * cs, 0.1 * cs, 0.042 * cs]), 'skin', ['shin' + sx], 0.04);
    } else {
      const hem = [an[0], 0.065, an[2] + 0.004];
      add(P.cap(kn, hem, ch ? 0.05 : 0.058 * fs, ch ? 0.047 : 0.054 * fs), 'pants', ['thigh' + sx, 'shin' + sx, 'foot' + sx], 0.02, { mod: creaseF });
    }
    if (o.boots) add(P.cap([kn[0], kn[1] - 0.15, kn[2] - 0.004], [an[0], 0.06, an[2]], ch ? 0.054 : 0.062, ch ? 0.05 : 0.058), 'boots', ['shin' + sx, 'foot' + sx], 0.012, { pri: 0.014 });
    // shoe: heel, laced upper, rounded toe box and a sole that sticks out a little
    const fm = o.boots ? 'boots' : 'shoes', fz = ch ? 0.82 : fem ? 0.9 : 1;
    add(P.ell([an[0], 0.05, an[2] - 0.018], [0.043 * fz, 0.048, 0.05 * fz]), fm, ['shin' + sx, 'foot' + sx], 0.02, { pri: 0.012 });
    add(P.cap([an[0], 0.05, an[2] + 0.03], [an[0] + s * 0.005, 0.036, an[2] + 0.155 * fz], 0.04 * fz, 0.034 * fz), fm, ['foot' + sx], 0.025, { pri: 0.012 });
    add(P.box([an[0] + s * 0.002, 0.011, an[2] + 0.062 * fz], [0.046 * fz, 0.011, 0.122 * fz], 0.008), 'sole', ['foot' + sx], 0.004, { pri: 0.016 });
  });
  // ---- coat: hangs to mid-thigh, open at the chest, with lapels, collar and buttons ----
  if (coat) {
    const len = ch ? 0.6 : 0.6;
    const openV = (v, x, y, z) => { // V-shaped opening at the chest, and a slit at the back of the skirt
      v = v + 0.0022 * Math.sin(Math.atan2(z, x) * 9 + y * 6) * clamp01((0.95 - y) * 4) + 0.001 * noise3(x * 12, y * 8, z * 12);
      if (z > 0.02 && y > Y(1.04)) v = Math.max(v, -(Math.abs(x) - 0.016 - (y - Y(1.04)) * 0.34));
      return v;
    };
    // the torso shell gets the V cut too
    parts.forEach(pt => { if (pt.m === 'coat' && pt.p.t === 1 && pt.p.c[1] > Y(1.2)) pt.mod = (v, x, y, z) => { if (z > 0.02 && y > Y(1.04)) v = Math.max(v, -(Math.abs(x) - 0.016 - (y - Y(1.04)) * 0.34)); return v; }; });
    // a shirt shows inside the V
    add(P.ell([0, Y(1.27), -0.004], chestR.map(r => r * 0.97)), 'top', ['spine', 'chest'], 0.02);
    add(Object.assign(P.cone([0, (Y(1.1) + len) / 2, -0.006], (Y(1.1) - len) / 2, (fem ? 0.152 : 0.165) * w * (ch ? 0.9 : 1), (fem ? 0.2 : 0.19) * w * (ch ? 0.9 : 1)), { sz: 1.5 }), 'coat', ['hips', 'spine', 'thighL', 'thighR'], 0.05, { pri: 0.02, mod: openV });
    // lapels along the edges of the V, and a stand collar round the neck
    [1, -1].forEach(s => add(P.cap([s * 0.02, Y(1.06), 0.106 * w], [s * 0.085 * w, Y(1.41), 0.07], 0.012, 0.016), 'coat', ['chest', 'spine'], 0.008, { pri: 0.012, mod: (v, x, y, z) => Math.max(v, -(z - 0.03)) }));
    add(P.torus([0, Y(1.47), -0.01], ch ? 0.06 : 0.07, 0.019), 'coat', ['chest', 'neck'], 0.012, { pri: 0.012, mod: (v, x, y, z) => Math.max(v, z > 0.03 ? -(Math.abs(x) - 0.03) : v) });
    for (let i = 0; i < 3; i++) add(P.sphere([0.024, Y(1.0) - i * 0.09, (ch ? 0.1 : fem ? 0.104 : 0.112) * w + 0.004], 0.0085), 'button', ['hips', 'spine'], 0, { pri: 0.03 });
    // pocket flaps
    [1, -1].forEach(s => add(P.box([s * 0.11 * w, Y(0.86), 0.12 * w], [0.05, 0.012, 0.02], 0.006), 'coat', ['hips', 'thigh' + (s > 0 ? 'L' : 'R')], 0.006, { pri: 0.02, mod: (v, x, y, z) => Math.max(v, 0.1 * w - z) }));
  }
  // ---- skirts, aprons, scarves, vests ----
  if (o.skirt) add(Object.assign(P.cone([0, 0.76, 0.005], 0.26, 0.17 * w, 0.3 * w), { sz: 1.15 }), 'skirt', ['hips', 'thighL', 'thighR'], 0.03, { pri: 0.03, mod: (v, x, y, z) => v + 0.007 * Math.sin(Math.atan2(z, x) * 13 + Math.sin(y * 9) * 0.8) * clamp01((0.98 - y) * 2.2) + 0.0012 * noise3(x * 10, y * 6, z * 10) });
  if (o.apron && o.skirt) { const sk = parts.find(p => p.m === 'skirt'); const ac = new THREE.Color(o.apron); sk.shade = (c, x, y, z) => { if (z > 0.06 && Math.abs(x) < 0.15 - (0.95 - y) * 0.05 && y < 0.98) c.copy(ac); }; add(P.box([0, 0.99, 0.1], [0.13, 0.06, 0.006], 0.005), 'apron', ['hips', 'spine'], 0.01, { pri: 0.02 }); add(P.ell([0, 1.0, 0], [0.135 * w, 0.014, 0.1]), 'apron', ['hips'], 0.006, { pri: 0.01 }); }
  else if (o.apron) add(P.box([0, 0.85, 0.11], [0.14, 0.26, 0.006], 0.005), 'apron', ['hips', 'spine', 'thighL', 'thighR'], 0.01, { pri: 0.02 });
  if (o.scarf) {
    const knit = (v, x, y, z) => v + 0.0016 * Math.sin(Math.atan2(z, x) * 40) + 0.0012 * Math.sin(y * 300);
    add(P.torus([0, Y(1.47), 0.0], 0.072, 0.03), 'scarf', ['chest', 'neck'], 0.02, { pri: 0.03, mod: knit });
    add(P.cap([0.045, Y(1.44), 0.075], [0.07, Y(1.22), 0.11], 0.024, 0.02), 'scarf', ['chest'], 0.02, { pri: 0.03, mod: (v, x, y, z) => Math.max(knit(v, x, y, z), Math.abs(z - 0.098 - (Y(1.44) - y) * 0.15) - 0.011) });
  }
  if (o.vest) add(P.ell([0, 1.22, 0.004], [0.172 * w, 0.22, 0.114]), 'vest', ['spine', 'chest'], 0.03, { pri: 0.008, mod: (v, x, y, z) => Math.max(v, z > 0.05 && y > 1.12 ? -(Math.abs(x) - 0.02 - (y - 1.12) * 0.3) : v) });
  return parts;
}

// ---------- head (local to head bone) ----------
function headParts(o) {
  const HC = [0, 0.075, 0.015];
  const T = c => [c[0] + HC[0], c[1] + HC[1], c[2] + HC[2]];
  const fem = !!o.fem;
  const parts = [];
  const add = (p, m, k = 0.02, extra = {}) => parts.push({ p, m, k, ...extra });
  const ch = !!o.child;
  const pink = new THREE.Color(0xe88a8a);
  const blush = amt => (c) => c.lerp(pink, amt);
  const E = eyeSpec(o); const PAINT = true;
  if (ch) {
    // child: big round cranium, tiny soft lower face, puffy cheeks, features low and wide, no bone definition
    add(P.ell(T([0, 0.035, -0.01]), [0.09, 0.1, 0.097]), 'skin', 0);
    add(P.ell(T([0, -0.03, 0.026]), [0.068, 0.05, 0.065]), 'skin', 0.045);
    [1, -1].forEach(s => add(P.sphere(T([s * 0.04, -0.03, 0.045]), 0.03), 'skin', 0.05));
    add(P.sphere(T([0, -0.026, 0.091]), 0.0075), 'skin', 0.01);
    [1, -1].forEach(s => add(P.ell(T([s * 0.088, -0.016, -0.004]), [0.011, 0.022, 0.015]), 'skin', 0.008));
  } else if (fem) {
    // adult woman: soft heart-shaped face, high cheekbones, small nose, fuller lips
    add(P.ell(T([0, 0.026, -0.012]), [0.078, 0.095, 0.092]), 'skin', 0);
    add(P.ell(T([0, -0.02, 0.021]), [0.064, 0.07, 0.068]), 'skin', 0.035);
    add(P.ell(T([0, -0.054, 0.02]), [0.046, 0.034, 0.05]), 'skin', 0.035);
    add(P.sphere(T([0, -0.079, 0.045]), 0.016), 'skin', 0.022);
    [1, -1].forEach(s => add(P.sphere(T([s * 0.043, -0.006, 0.05]), 0.025), 'skin', 0.028));
    
    add(P.cap(T([0, 0.018, 0.082]), T([0, -0.016, 0.094]), 0.006, 0.0085), 'skin', 0.012);
    add(P.sphere(T([0, -0.018, 0.091]), 0.0105), 'skin', 0.009);
    [1, -1].forEach(s => add(P.sphere(T([s * 0.0105, -0.022, 0.085]), 0.0075), 'skin', 0.007));
    [1, -1].forEach(s => add(P.ell(T([s * 0.079, -0.002, -0.006]), [0.0095, 0.024, 0.015]), 'skin', 0.008));
  } else {
    add(P.ell(T([0, 0.024, -0.012]), [0.08, 0.094, 0.093]), 'skin', 0);
    add(P.ell(T([0, -0.022, 0.02]), [0.07, 0.072, 0.07]), 'skin', 0.03);
    add(P.ell(T([0, -0.056, 0.018]), [0.06, 0.036, 0.052]), 'skin', 0.03);
    add(P.sphere(T([0, -0.084, 0.046]), 0.022), 'skin', 0.02);
    [1, -1].forEach(s => add(P.sphere(T([s * 0.042, -0.012, 0.048]), 0.027), 'skin', 0.025));
    add(P.cap(T([-0.045, 0.03, 0.068]), T([0.045, 0.03, 0.068]), 0.011), 'skin', 0.02);
    
    add(P.cap(T([0, 0.022, 0.08]), T([0, -0.014, 0.097]), 0.0075, 0.011), 'skin', 0.012);
    add(P.sphere(T([0, -0.016, 0.093]), 0.0135), 'skin', 0.01);
    [1, -1].forEach(s => add(P.sphere(T([s * 0.0115, -0.021, 0.085]), 0.009), 'skin', 0.008));
    [1, -1].forEach(s => add(P.ell(T([s * 0.08, 0.0, -0.006]), [0.01, 0.025, 0.016]), 'skin', 0.008));
  }
  add(P.cap(T([0, -0.07, -0.012]), T([0, ch ? -0.15 : -0.19, -0.02]), ch ? 0.04 : fem ? 0.042 : 0.047), 'skin', 0.02);
  // eyes, brows, lips and blush are painted on (see faceDecal)
  if (fem && !ch && (o.style === 'bun' || o.style === 'long')) [1, -1].forEach(s =>
    add(P.cap(T([s * 0.066, 0.05, 0.04]), T([s * 0.07, -0.04, 0.045]), 0.011, 0.006), 'hair', 0.008, { pri: 0.004, mod: (v, x, y) => v + 0.0012 * Math.sin(y * 300) }));
  // hair
  const hl = (z, front = 0.042, back = -0.075) => front + (back - front) * Math.min(1, Math.max(0, (0.06 - z) / 0.13));
  const strands = amp => (v, x, y, z) => v + amp * Math.sin((x * 1.0 + z * 0.3) * 260 + Math.sin(y * 40) * 2);
  const clipHair = (front, back, amp) => (v, x, y, z) => { v = strands(amp)(v, x, y, z); return Math.max(v, hl(z - HC[2], front, back) + HC[1] - y); };
  const st = o.style;
  if (st === 'short' || st === 'messy' || st === 'bun' || st === 'long') {
    const r = st === 'messy' ? [0.087, 0.1, 0.102] : [0.083, 0.098, 0.099];
    add(P.ell(T([0, st === 'messy' ? 0.033 : 0.028, -0.016]), r), 'hair', 0.01, { pri: 0.004, mod: clipHair(st === 'bun' ? 0.07 : st === 'long' ? 0.06 : 0.052, st === 'short' || st === 'messy' ? -0.07 : -0.03, st === 'messy' ? 0.0022 : 0.0014) });
    if (st === 'messy') for (let i = 0; i < 7; i++) add(P.ell(T([-0.05 + i * 0.017, 0.1 - Math.abs(i - 3) * 0.006, 0.02 - (i % 2) * 0.03]), [0.018, 0.012, 0.03]), 'hair', 0.012, { pri: 0.004 });
    if (st === 'bun') add(P.sphere(T([0, 0.07, -0.098]), 0.046), 'hair', 0.015, { pri: 0.004, mod: strands(0.0012) });
    if (st === 'long') {
      add(P.box(T([0, -0.09, -0.055]), [0.075, 0.13, 0.04], 0.035), 'hair', 0.03, { pri: 0.004, mod: strands(0.0016) });
      [1, -1].forEach(s => add(P.box(T([s * 0.072, -0.06, 0.0]), [0.016, 0.1, 0.045], 0.014), 'hair', 0.02, { pri: 0.004, mod: strands(0.0012) }));
    }
  }
  if (ch) [1, -1].forEach(s => {
    add(P.cap(T([s * 0.072, -0.03, 0.0]), T([s * 0.085, -0.17, 0.02]), 0.017, 0.012), 'hair', 0.006, { pri: 0.04, mod: (v, x, y) => v + 0.0016 * Math.sin(y * 260 + x * 80) });
    add(P.sphere(T([s * 0.085, -0.17, 0.02]), 0.012), 'tie', 0.004, { pri: 0.05 });
  });
  if (st === 'bald') { // fringe around the back
    add(P.ell(T([0, -0.005, -0.012]), [0.083, 0.09, 0.098]), 'hair', 0.01, { pri: 0.004, mod: (v, x, y, z) => Math.max(strands(0.0015)(v, x, y, z), Math.max(y - HC[1] - 0.012, (z - HC[2]) - 0.035)) });
  }
  if (o.beard) {
    add(P.ell(T([0, -0.066, 0.033]), [0.07, 0.072, 0.068]), 'beard', 0.012, { pri: 0.006, mod: (v, x, y, z) => { v += 0.0018 * Math.sin(x * 300 + y * 40) + 0.003 * noise3(x * 30, y * 30, z * 30); return Math.max(v, Math.max(y - HC[1] + 0.03, HC[2] - 0.02 - z)); } });
    add(P.ell(T([0, -0.09, 0.07]), [0.035, 0.05, 0.03]), 'beard', 0.02, { pri: 0.006 });
    add(P.cap(T([-0.03, -0.043, 0.093]), T([0.03, -0.043, 0.093]), 0.009), 'beard', 0.006, { pri: 0.008 });
    parts.push({ p: P.ell(T([0, -0.056, 0.095]), [0.016, 0.0055, 0.02]), op: 's', k: 0.004 });
  }
  if (o.hat === 'cap') {
    add(P.cone(T([0, 0.088, -0.012]), 0.034, 0.088, 0.094), 'hat', 0.006, { pri: 0.02 });
    add(P.box(T([0, 0.06, 0.085]), [0.07, 0.006, 0.04], 0.005), 'hat', 0.004, { pri: 0.02 });
  }
  if (o.hood) {
    const sh = (v, x, y, z) => {
      const vin = v + 0.012; let d = Math.max(v, -vin);
      const fx = x / 0.066, fy = (y - HC[1] + 0.02) / 0.095, fz = z - HC[2];
      const open = (Math.hypot(fx, fy) - 1) * 0.06; d = Math.max(d, fz > 0.0 ? -open : -1);
      return d;
    };
    add(P.ell(T([0, 0.015, -0.012]), [0.103, 0.122, 0.112]), 'hood', 0, { pri: 0.0, mod: sh });
  }
  return parts;
}

// ---------- eyes ----------
function eyeSpec(o) {
  if (o.child) return { x: 0.037, y: -0.006, z: 0.074, s: 1.45 };
  if (o.fem) return { x: 0.034, y: 0.012, z: 0.072, s: 1.12 };
  return { x: 0.034, y: 0.011, z: 0.071, s: 1 };
}
function makeEyes(o, group) {
  if (o.eyesClosed) return;
  const HC = [0, 0.075, 0.015], E = eyeSpec(o);
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f3ee, roughness: 0.2 });
  const iris = new THREE.MeshStandardMaterial({ color: o.eyeColor || 0x5a4030, roughness: 0.25 });
  const pupil = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.05 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  [1, -1].forEach(s => {
    const e = new THREE.Group(); e.position.set(s * E.x + HC[0], E.y + HC[1], E.z + HC[2]); e.scale.setScalar(E.s);
    e.add(new THREE.Mesh(new THREE.SphereGeometry(0.0118, 20, 16), white));
    const ir = new THREE.Mesh(new THREE.SphereGeometry(o.child ? 0.0072 : 0.0064, 18, 12), iris); ir.position.z = 0.0094; ir.scale.z = 0.45; e.add(ir);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(o.child ? 0.0036 : 0.0031, 12, 8), pupil); pu.position.z = 0.0122; pu.scale.z = 0.4; e.add(pu);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.0016, 8, 6), shine); sh.position.set(0.0025, 0.0028, 0.0128); e.add(sh);
    group.add(e);
  });
}

// ---------- painted face (decal projected onto the sculpted head) ----------
const DECAL = 0.15, PX = 512, K = PX / DECAL;
function paintFace(o) {
  const c = document.createElement('canvas'); c.width = c.height = PX; const g = c.getContext('2d');
  const HC = [0, 0.075, 0.015], E = eyeSpec(o), fy = HC[1] - 0.012;
  const X = x => PX / 2 + x * K, Y = y => PX / 2 - (y + HC[1] - fy) * K;
  const ch = !!o.child, fem = !!o.fem;
  const skin = new THREE.Color(o.skin || 0xe8b894);
  const hair = new THREE.Color(o.hair || 0x3b2a1e);
  const css = col => '#' + col.getHexString();
  // blush
  [1, -1].forEach(s => {
    const gx = X(s * (ch ? 0.044 : 0.042)), gy = Y(ch ? -0.03 : -0.016), r = (ch ? 0.024 : 0.02) * K;
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r); gr.addColorStop(0, `rgba(220,110,100,${ch ? 0.26 : fem ? 0.16 : 0.07})`); gr.addColorStop(1, 'rgba(220,110,100,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(gx, gy, r, 0, 7); g.fill();
  });
  if (o.freckles) { g.fillStyle = 'rgba(150,80,50,.45)'; for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1; const fx = X(s * (0.02 + Math.random() * 0.03)), fyy = Y(-0.012 - Math.random() * 0.02); g.beginPath(); g.arc(fx, fyy, 1.2 + Math.random() * 1.3, 0, 7); g.fill(); } }
  // brows
  const browCol = o.child || fem ? css(hair.clone().lerp(skin, 0.25)) : css(hair);
  [1, -1].forEach(s => {
    const by = E.y + (ch ? 0.03 : fem ? 0.023 : 0.021);
    // a soft base, then short hairs that follow the brow's curve
    const bx0 = s * (E.x - 0.015), bx1 = s * (E.x + 0.019), lift = fem || ch ? 0.006 : 0.0035, thick = (ch ? 0.0024 : fem ? 0.0022 : 0.0036);
    const curve = t => [bx0 + (bx1 - bx0) * t, by - 0.002 + Math.sin(Math.min(1, t * 1.35) * Math.PI) * lift - (t > 0.75 ? (t - 0.75) * 0.006 : 0)];
    g.strokeStyle = browCol; g.lineCap = 'round'; g.globalAlpha = 0.35; g.lineWidth = thick * K;
    g.beginPath(); for (let i = 0; i <= 12; i++) { const [x, y] = curve(i / 12); i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)); } g.stroke();
    g.globalAlpha = 0.75; g.lineWidth = 0.0006 * K;
    for (let i = 0; i < 34; i++) { const t = i / 33, [x, y] = curve(t), ln = (0.004 + 0.002 * Math.sin(i * 7.1)) * (1 - t * 0.4), ang = s * (0.35 + t * 0.9); const yy = y + (Math.sin(i * 3.3) * 0.4) * thick;
      g.beginPath(); g.moveTo(X(x), Y(yy - thick * 0.4)); g.lineTo(X(x + Math.sin(ang) * ln * 0.8), Y(yy - thick * 0.4 + Math.cos(ang) * ln * 0.35)); g.stroke(); }
    g.globalAlpha = 1;
  });
  // eyes
  const irisCol = new THREE.Color(o.eyeColor || 0x5a4030);
  [1, -1].forEach(s => {
    const ex = X(s * E.x), ey = Y(E.y);
    const w = (ch ? 0.0135 : fem ? 0.0128 : 0.0118) * K, h = (ch ? 0.0105 : fem ? 0.0078 : 0.0066) * K;
    if (o.eyesClosed) {
      g.strokeStyle = '#2a1c18'; g.lineWidth = 0.0019 * K; g.lineCap = 'round';
      g.beginPath(); g.moveTo(ex - w, ey); g.quadraticCurveTo(ex, ey + h * 0.9, ex + w, ey); g.stroke();
      if (fem || ch) for (let i = 0; i < 4; i++) { const t = 0.2 + i * 0.2; const lx = ex - w + 2 * w * t, ly = ey + h * 0.9 * (1 - Math.pow(2 * t - 1, 2)) * 0.85; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + s * 2, ly + 0.003 * K); g.stroke(); }
      return;
    }
    // sclera
    g.save(); g.beginPath(); g.ellipse(ex, ey, w, h, 0, 0, 7); g.closePath();
    g.fillStyle = '#fbf8f4'; g.fill(); g.clip();
    // iris + pupil + highlights
    const ir = (ch ? 0.0085 : fem ? 0.0071 : 0.0066) * K, iy = ey + (ch ? 0.5 : 1.2);
    const ig = g.createRadialGradient(ex, iy - ir * 0.3, ir * 0.15, ex, iy, ir);
    ig.addColorStop(0, css(irisCol.clone().lerp(new THREE.Color(0xffffff), 0.35))); ig.addColorStop(0.7, css(irisCol)); ig.addColorStop(1, css(irisCol.clone().multiplyScalar(0.45)));
    g.fillStyle = ig; g.beginPath(); g.arc(ex, iy, ir, 0, 7); g.fill();
    g.fillStyle = '#0b0908'; g.beginPath(); g.arc(ex, iy, ir * 0.46, 0, 7); g.fill();
    // limbal ring and a few iris fibres, then one small catchlight
    g.strokeStyle = 'rgba(20,14,10,.55)'; g.lineWidth = ir * 0.18; g.beginPath(); g.arc(ex, iy, ir * 0.92, 0, 7); g.stroke();
    g.strokeStyle = css(irisCol.clone().lerp(new THREE.Color(0xffffff), 0.25)); g.globalAlpha = 0.35; g.lineWidth = 1;
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; g.beginPath(); g.moveTo(ex + Math.cos(a) * ir * 0.5, iy + Math.sin(a) * ir * 0.5); g.lineTo(ex + Math.cos(a) * ir * 0.85, iy + Math.sin(a) * ir * 0.85); g.stroke(); }
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(ex + ir * 0.32, iy - ir * 0.35, ir * (ch ? 0.2 : 0.15), 0, 7); g.fill();
    // the sclera is not pure white at the corners
    const cg = g.createRadialGradient(ex, ey, w * 0.4, ex, ey, w * 1.05); cg.addColorStop(0, 'rgba(200,150,140,0)'); cg.addColorStop(1, 'rgba(190,130,120,.45)'); g.fillStyle = cg; g.fillRect(ex - w, ey - h, 2 * w, 2 * h);
    // soft lid shadow at top
    const sh = g.createLinearGradient(0, ey - h, 0, ey - h * 0.3); sh.addColorStop(0, 'rgba(60,30,20,.35)'); sh.addColorStop(1, 'rgba(60,30,20,0)'); g.fillStyle = sh; g.fillRect(ex - w, ey - h, 2 * w, h);
    g.restore();
    // upper lash line (thicker + winged for women and kids)
    g.strokeStyle = '#2a1a16'; g.lineCap = 'round';
    g.lineWidth = (fem ? 0.0017 : ch ? 0.0014 : 0.0011) * K;
    g.beginPath(); g.ellipse(ex, ey, w, h, 0, Math.PI * 1.04, Math.PI * 1.96); g.stroke();
    // upper lid crease and a soft shadow in the socket above it
    const sock = g.createRadialGradient(ex, ey - h * 1.2, 0, ex, ey - h * 1.2, w * 1.5); sock.addColorStop(0, 'rgba(120,70,60,.18)'); sock.addColorStop(1, 'rgba(120,70,60,0)'); g.fillStyle = sock; g.fillRect(ex - w * 1.6, ey - h * 3, w * 3.2, h * 2.4);
    g.lineWidth = 0.0007 * K; g.strokeStyle = 'rgba(110,60,50,.4)'; g.beginPath(); g.ellipse(ex, ey - h * 0.2, w * 1.02, h * 1.65, 0, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
    // lower lid line, faint
    g.lineWidth = 0.0006 * K; g.strokeStyle = 'rgba(90,50,45,.35)'; g.beginPath(); g.ellipse(ex, ey, w * 0.95, h * 0.95, 0, Math.PI * 0.12, Math.PI * 0.88); g.stroke();
  });
  // mouth: lips a little darker and rosier than the skin, with a shadowed line between them
  const my = Y(ch ? -0.05 : -0.045), mw = (ch ? 0.0105 : fem ? 0.0172 : 0.0165) * K;
  const lip = skin.clone().lerp(new THREE.Color(fem || ch ? 0xb4545a : 0x9c5a52), fem ? 0.5 : ch ? 0.4 : 0.3);
  if (!o.beard) {
    g.globalAlpha = fem ? 0.8 : 0.6;
    g.fillStyle = css(lip);
    g.beginPath(); g.moveTo(X(0) - mw, my); g.quadraticCurveTo(X(0) - mw * 0.45, my - 0.0042 * K, X(0), my - 0.0026 * K); g.quadraticCurveTo(X(0) + mw * 0.45, my - 0.0042 * K, X(0) + mw, my);
    g.quadraticCurveTo(X(0), my + (ch ? 0.0055 : fem ? 0.0075 : 0.0055) * K, X(0) - mw, my); g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(80,35,35,.7)'; g.lineWidth = 0.0008 * K; g.beginPath(); g.moveTo(X(0) - mw * 0.98, my); g.quadraticCurveTo(X(0), my + 0.0016 * K, X(0) + mw * 0.98, my); g.stroke();
    // shadow under the lower lip
    const ls = g.createRadialGradient(X(0), my + 0.009 * K, 0, X(0), my + 0.009 * K, mw * 0.8); ls.addColorStop(0, 'rgba(110,60,50,.22)'); ls.addColorStop(1, 'rgba(110,60,50,0)'); g.fillStyle = ls; g.fillRect(X(0) - mw, my, 2 * mw, 0.02 * K);
  }
  // soft shading down the sides of the nose and in the corners of the eyes
  [1, -1].forEach(s => { const ng = g.createRadialGradient(X(s * 0.013), Y(-0.005), 0, X(s * 0.013), Y(-0.005), 0.012 * K); ng.addColorStop(0, 'rgba(120,70,55,.14)'); ng.addColorStop(1, 'rgba(120,70,55,0)'); g.fillStyle = ng; g.fillRect(X(s * 0.013) - 0.012 * K, Y(-0.005) - 0.012 * K, 0.024 * K, 0.024 * K); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
function faceDecal(o, headGeo) {
  const tmp = new THREE.Mesh(headGeo); tmp.updateMatrixWorld(true);
  const HC = [0, 0.075, 0.015];
  const dg = new DecalGeometry(tmp, new THREE.Vector3(0, HC[1] - 0.012, HC[2] + 0.09), new THREE.Euler(0, 0, 0), new THREE.Vector3(DECAL, DECAL, 0.09));
  return dg;
}

const SKIN_TONES = {};
function colorsFor(o) {
  return {
    skin: o.skin || 0xe8b894, lips: o.lips || new THREE.Color(o.skin || 0xe8b894).lerp(new THREE.Color(o.fem || o.child ? 0xc4555a : 0xa8605a), o.fem || o.child ? 0.5 : 0.35).getHex(), hair: o.hair || 0x3b2a1e, brow: o.brow || (o.child ? new THREE.Color(o.hair || 0x3b2a1e).lerp(new THREE.Color(o.skin || 0xe8b894), 0.45).getHex() : o.hair || 0x3b2a1e), beard: o.beardColor || o.hair || 0xd9d4cc,
    lash: 0x2a1c18, tie: 0xd23c3c, sole: 0x1a1612, boots: o.boots || 0x2a1f18, top: o.shirt || 0x7a8fb0, coat: o.coat || 0x2f3f55, pants: o.pants || 0x3b3f52, shoes: o.shoes || 0x2a1f18, skirt: o.skirt === true ? (o.shirt || 0x7a8fb0) : (o.skirt || 0x7d4f3a),
    apron: o.apron || 0xf8f3ea, belt: o.belt || 0x2a1d16, button: 0x1c1712, scarf: o.scarf || 0x8c3b3b, hat: o.hatColor || 0x1f2533, hood: o.hoodColor || 0xf2c230, vest: o.vest || 0x4a3a2a,
  };
}
// what each surface is made of: 0 skin, 1 cloth, 2 hair, 3 leather, 4 knit wool
const KIND = { skin: 0, hair: 2, beard: 2, shoes: 3, boots: 3, sole: 3, belt: 3, button: 3, scarf: 4, hood: 1 };
// One material for the whole person. Patterns are in the body's own rest space, so the weave moves with the cloth
// instead of swimming over it. Cloth gets a fine weave, slub and a soft velvety rim; skin gets a little mottling and
// a warm rim where light passes through; hair gets strands and a sheen; leather is smoother and glossier.
const HUMAN_GLSL = `
  varying float vKind; varying vec3 vRest;
  float hh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
let humanMat;
const material = () => {
  if (humanMat) return humanMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind; varying float vKind; varying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind; vRest = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + HUMAN_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float k = floor(vKind + 0.5);
        float far = smoothstep(4.0, 18.0, length(vViewPosition));
        float pat = 0.0, rough = 0.82, rim = 0.0;
        #ifdef SW_CHEAP
        rim = k < 0.5 ? 0.16 : (k < 1.5 || k > 3.5) ? 0.3 : 0.1; rough = k < 0.5 ? 0.55 : 0.85;
        #else
        if (k < 0.5) { // skin
          pat = (vn(vRest * 22.0) - 0.5) * 0.05;
          diffuseColor.rgb *= 1.0 + pat; pat *= 0.3; rough = 0.55; rim = 0.16;
        } else if (k < 1.5 || k > 3.5) { // cloth / knit
          float weave = 0.0;
          float slub = vn(vRest * vec3(18.0, 40.0, 18.0)) - 0.5;
          float wear = vn(vRest * 6.0) - 0.5;
          diffuseColor.rgb *= 1.0 + weave * 0.03 + slub * 0.05 + wear * 0.08;
          pat = weave * 0.006 + slub * 0.02; rough = 0.9; rim = 0.3;
        } else if (k < 2.5) { // hair
          float str = mix(vn(vec3(vRest.x * 260.0, vRest.y * 20.0, vRest.z * 260.0)), 0.5, far);
          diffuseColor.rgb *= 0.88 + 0.24 * str; rough = 0.45 + 0.15 * str; rim = 0.1;
        } else { // leather
          pat = (vn(vRest * 30.0) - 0.5) * 0.1;
          diffuseColor.rgb *= 1.0 + pat; rough = 0.4 + pat; pat *= 0.2;
        }
        #endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifndef SW_CHEAP
        { vec2 dH = vec2(dFdx(pat), dFdy(pat)) * (1.0 - far);
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
          vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2); normal = normalize(abs(det) * normal - grad); }
        #endif`)
      .replace('#include <opaque_fragment>', `{ float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          outgoingLight += lit * pow(1.0 - nv, 3.0) * rim * (k < 0.5 ? vec3(1.0, 0.55, 0.45) : vec3(1.0)); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'human2';
  humanMat = m;
  return m;
};

function setKind(mesh, parts) {
  const n = mesh.geo.attributes.position.count, kd = new Float32Array(n);
  for (let i = 0; i < n; i++) { const pt = parts[mesh.part[i]] || parts[0]; kd[i] = KIND[pt.m] ?? 1; }
  mesh.geo.setAttribute('kind', new THREE.BufferAttribute(kd, 1));
}
function buildGeo(o) {
  const lite = detail.level < 1; // lighter people on Low and Lowest: about half the triangles, and quicker to build
  const key = JSON.stringify(o) + (lite ? '|lite' : '');
  if (cache.has(key)) return cache.get(key);
  const J = joints(o), bt = boneTable(J);
  const cols = colorsFor(o);
  // body
  const bp = bodyParts(o, J);
  const body = meshFromParts(bp, [[-0.4, 0, -0.22], [0.4, 1.66, 0.26]], lite ? 0.02 : 0.0145, cols);
  // skin weights
  const names = bt.map(b => b[0]);
  const segs = bt.map(b => [new THREE.Vector3(...b[2]), new THREE.Vector3(...b[3])]);
  const pos = body.geo.attributes.position; const n = pos.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const p = new THREE.Vector3(), tmp = new THREE.Vector3(), line = new THREE.Line3();
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i);
    const part = bp[body.part[i]] || bp[0];
    const cand = (part.bones || ['spine']).map(nm => names.indexOf(nm)).filter(k => k >= 0);
    const ws = cand.map(k => { line.set(segs[k][0], segs[k][1]); line.closestPointToPoint(p, true, tmp); const d = tmp.distanceTo(p); return [k, 1 / Math.pow(d + 0.015, 4)]; });
    ws.sort((a, b) => b[1] - a[1]);
    const top = ws.slice(0, 3); const tot = top.reduce((s, x) => s + x[1], 0);
    top.forEach(([k, w], j) => { si[i * 4 + j] = k; sw[i * 4 + j] = w / tot; });
  }
  body.geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  setKind(body, bp);
  body.geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  // head (rigid on head bone, local coords)
  const hp = headParts(o);
  const head = meshFromParts(hp, [[-0.13, -0.2, -0.15], [0.13, 0.215, 0.16]], lite ? 0.0075 : 0.0052, cols);
  setKind(head, hp);
  const res = { body: body.geo, head: head.geo, bt, decal: faceDecal(o, head.geo), faceTex: paintFace(o) };
  cache.set(key, res);
  return res;
}

function decalMesh(g) {
  const m = new THREE.Mesh(g.decal, new THREE.MeshStandardMaterial({ map: g.faceTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.45 }));
  m.renderOrder = 2; return m;
}
export function makeHuman(o = {}) {
  const g = buildGeo(o);
  const root = new THREE.Group();
  const bones = []; const byName = {};
  g.bt.forEach(([name, parent, h], i) => {
    const b = new THREE.Bone(); b.name = name;
    const ph = parent >= 0 ? g.bt[parent][2] : [0, 0, 0];
    b.position.set(h[0] - ph[0], h[1] - ph[1], h[2] - ph[2]);
    if (parent >= 0) bones[parent].add(b);
    bones.push(b); byName[name] = b;
  });
  const skel = new THREE.Skeleton(bones);
  const mat = material();
  const body = new THREE.SkinnedMesh(g.body, mat);
  body.add(bones[0]); body.updateMatrixWorld(true); body.bind(skel);
  body.castShadow = true; body.receiveShadow = true; body.frustumCulled = false;
  root.add(body);
  const head = new THREE.Mesh(g.head, mat); head.castShadow = true;
  byName.head.add(head);
  head.add(decalMesh(g));
  return { root, body, bones: byName, head, skel };
}
export function makeSculptHead(o = {}) {
  const g = buildGeo(o);
  const m = new THREE.Mesh(g.head, material()); m.add(decalMesh(g));
  const wrap = new THREE.Group(); m.position.y = -0.075; wrap.add(m); return wrap;
}
