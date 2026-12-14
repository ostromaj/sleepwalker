// Natural-looking villagers: sculpted SDF body + head, skinned to a skeleton so they can walk, sit and gesture.
import * as THREE from 'three';
import { P, meshFromParts, noise3 } from './sculpt.js';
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
// Realistic proportions: a tapered torso (V-shape for men, waist and hips for women), sloped trapezius, round deltoids,
// muscle-shaped arms and legs that narrow at the joints, real hands and shaped shoes. Kids keep it soft and simple.
function bodyParts(o, J) {
  const w = o.wide || 1, fem = !!o.fem, ch = !!o.child;
  const parts = [];
  const add = (p, m, bones, k = 0.04, extra = {}) => parts.push({ p, m, bones, k, ...extra });
  const top = o.coat ? 'coat' : 'top';
  const Y = y => ch ? 0.94 + (y - 0.97) * 0.89 : y;
  const mus = ch ? 0.55 : fem ? 0.7 : 1;        // how much muscle shaping shows
  const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // neck + trapezius slope into the shoulders
  add(P.cap([0, Y(1.42), -0.012], [0, Y(1.62), 0.0], ch ? 0.043 : fem ? 0.04 : 0.05, ch ? 0.04 : fem ? 0.037 : 0.046), 'skin', ['chest', 'neck', 'head'], 0.025);
  [1, -1].forEach(s => { const sh = J.shoulder(s); add(P.cap([s * 0.03, Y(1.475), -0.02], [sh[0] * 0.85, sh[1] - 0.005, sh[2] - 0.01], ch ? 0.04 : 0.048 * (fem ? 0.82 : 1), ch ? 0.036 : 0.04 * (fem ? 0.85 : 1)), top, ['chest', 'neck', 'upper' + (s > 0 ? 'L' : 'R')], 0.04); });
  // ribcage, chest and back
  const rib = ch ? [0.135 * w, 0.13, 0.1] : fem ? [0.128 * w, 0.13, 0.092] : [0.152 * w, 0.14, 0.1];
  add(P.ell([0, Y(1.27), -0.004], rib), top, ['spine', 'chest'], 0.05);
  if (!ch && !fem) [1, -1].forEach(s => add(P.ell([s * 0.062 * w, 1.315, 0.05], [0.072, 0.052, 0.046]), top, ['chest'], 0.04));
  if (fem && !ch) [1, -1].forEach(s => add(P.ell([s * 0.056 * w, 1.275, 0.062], [0.055, 0.05, 0.046]), top, ['chest'], 0.035));
  if (!ch) add(P.ell([0, 1.33, -0.055], [0.12 * w * (fem ? 0.85 : 1), 0.1, 0.05]), top, ['chest'], 0.05); // shoulder blades
  // waist: narrower than chest and hips
  add(P.ell([0, Y(1.1), 0.006], ch ? [0.125 * w, 0.1, 0.095] : fem ? [0.106 * w, 0.095, 0.08] : [0.13 * w, 0.1, 0.088]), top, ['hips', 'spine'], 0.06);
  // pelvis + seat
  add(P.ell([0, Y(0.96), -0.008], ch ? [0.135 * w, 0.09, 0.095] : fem ? [0.162 * w, 0.095, 0.1] : [0.145 * w, 0.09, 0.096]), 'pants', ['hips', 'thighL', 'thighR'], 0.05);
  [1, -1].forEach(s => add(P.ell([s * 0.062 * w, Y(0.9), -0.058], ch ? [0.06, 0.06, 0.05] : fem ? [0.078, 0.08, 0.066] : [0.07, 0.074, 0.058]), 'pants', ['hips', s > 0 ? 'thighL' : 'thighR'], 0.04));
  // arms
  [1, -1].forEach(s => {
    const sx = s > 0 ? 'L' : 'R', sh = J.shoulder(s), el = J.elbow(s), wr = J.wrist(s);
    const shortSl = o.sleeves === 'short', upperM = shortSl ? 'skin' : top, foreM = (o.sleeves === 'long' || o.coat) ? top : 'skin';
    add(P.ell([sh[0] + s * 0.002, sh[1] - 0.035, sh[2]], ch ? [0.042, 0.05, 0.042] : [0.047 * (fem ? 0.85 : 1), 0.065, 0.048 * (fem ? 0.85 : 1)]), top, ['chest', 'upper' + sx], 0.04);
    add(P.cap(sh, el, ch ? 0.04 : 0.043 * (fem ? 0.85 : 1), ch ? 0.031 : 0.033 * (fem ? 0.85 : 1)), upperM, ['chest', 'upper' + sx, 'fore' + sx], 0.02);
    add(P.ell(at(sh, el, 0.45), [0.04 * (fem ? 0.82 : 1), 0.075, 0.044 * (0.7 + 0.3 * mus)]), upperM, ['upper' + sx], 0.03); // biceps/triceps
    if (shortSl) add(P.cap([sh[0], sh[1] - 0.02, sh[2]], at(sh, el, 0.42), ch ? 0.046 : 0.05 * (fem ? 0.88 : 1), ch ? 0.04 : 0.045 * (fem ? 0.88 : 1)), top, ['chest', 'upper' + sx], 0.01, { pri: 0.004 });
    add(P.cap(el, wr, ch ? 0.032 : 0.036 * (fem ? 0.85 : 1), ch ? 0.024 : 0.025 * (fem ? 0.9 : 1)), foreM, ['upper' + sx, 'fore' + sx, 'hand' + sx], 0.015);
    add(P.ell(at(el, wr, 0.25), [0.036 * (fem ? 0.85 : 1), 0.06, 0.034]), foreM, ['fore' + sx], 0.025); // forearm muscle near the elbow
    // hand: palm, four fingers together, thumb
    const hs = ch ? 0.8 : fem ? 0.9 : 1;
    add(P.ell([wr[0] + s * 0.003, wr[1] - 0.045 * hs, wr[2] + 0.006], [0.017 * hs, 0.042 * hs, 0.036 * hs]), 'skin', ['fore' + sx, 'hand' + sx], 0.012);
    add(P.cap([wr[0] + s * 0.004, wr[1] - 0.08 * hs, wr[2] + 0.008], [wr[0] + s * 0.002, wr[1] - 0.12 * hs, wr[2] + 0.012], 0.014 * hs, 0.011 * hs), 'skin', ['hand' + sx], 0.01);
    add(P.cap([wr[0] - s * 0.006, wr[1] - 0.03 * hs, wr[2] + 0.032 * hs], [wr[0] - s * 0.008, wr[1] - 0.07 * hs, wr[2] + 0.045 * hs], 0.011 * hs, 0.0085 * hs), 'skin', ['hand' + sx], 0.008);
    if (o.cuffs) add(P.cap(el, wr, 0.04, 0.03), top, ['upper' + sx, 'fore' + sx], 0, { mod: (v, x, y) => Math.max(v, y - (el[1] - 0.03)) });
  });
  // legs
  [1, -1].forEach(s => {
    const sx = s > 0 ? 'L' : 'R', th = J.thigh(s), kn = J.knee(s), an = J.ankle(s);
    const lm = o.bareLegs ? 'skin' : 'pants';
    add(P.cap(th, kn, ch ? 0.066 : fem ? 0.084 : 0.082, ch ? 0.044 : 0.048), 'pants', ['hips', 'thigh' + sx, 'shin' + sx], 0.035);
    add(P.ell([th[0] - s * 0.004, (th[1] + kn[1]) / 2 + 0.05, 0.03], [0.058, 0.13, 0.05 * (0.75 + 0.25 * mus)]), 'pants', ['thigh' + sx], 0.04); // quads
    add(P.sphere([kn[0], kn[1], kn[2] + 0.008], ch ? 0.043 : 0.048), lm, ['thigh' + sx, 'shin' + sx], 0.03);
    add(P.cap(kn, an, ch ? 0.042 : 0.046, ch ? 0.028 : 0.03), lm, ['thigh' + sx, 'shin' + sx, 'foot' + sx], 0.02);
    add(P.ell([kn[0], kn[1] - 0.12, kn[2] - 0.025], [ch ? 0.038 : 0.046, ch ? 0.08 : 0.1, ch ? 0.036 : 0.044]), lm, ['shin' + sx], 0.04); // calf
    if (o.boots) add(P.cap([kn[0], kn[1] - 0.12, kn[2]], an, ch ? 0.05 : 0.056, 0.046), 'boots', ['shin' + sx, 'foot' + sx], 0.01, { pri: 0.01 });
    // shoe: heel, arch and a rounded toe
    const fm = o.boots ? 'boots' : 'shoes', fs = ch ? 0.82 : fem ? 0.9 : 1;
    add(P.ell([an[0], 0.04, an[2] - 0.015], [0.04 * fs, 0.04, 0.045 * fs]), fm, ['shin' + sx, 'foot' + sx], 0.02, { pri: 0.01 });
    add(P.cap([an[0], 0.035, an[2] + 0.03], [an[0] + s * 0.004, 0.028, an[2] + 0.15 * fs], 0.036 * fs, 0.03 * fs), fm, ['foot' + sx], 0.02, { pri: 0.01 });
    add(P.box([an[0], 0.008, an[2] + 0.06 * fs], [0.042 * fs, 0.008, 0.11 * fs], 0.006), 'sole', ['foot' + sx], 0.008, { pri: 0.012 });
  });
  // clothing extras
  if (o.skirt) add(Object.assign(P.cone([0, 0.76, 0.005], 0.26, 0.17 * w, 0.29 * w), { sz: 1.15 }), 'skirt', ['hips', 'thighL', 'thighR'], 0.03, { pri: 0.03 });
  if (o.coat) add(Object.assign(P.cone([0, 0.9, -0.008], 0.11, (fem ? 0.15 : 0.142) * w, (fem ? 0.172 : 0.158) * w), { sz: 1.5 }), 'coat', ['hips', 'thighL', 'thighR'], 0.03, { pri: 0.03 });
  if (o.apron && o.skirt) { const sk = parts.find(p => p.m === 'skirt'); const ac = new THREE.Color(o.apron); sk.shade = (c, x, y, z) => { if (z > 0.06 && Math.abs(x) < 0.15 - (0.95 - y) * 0.05 && y < 0.98) c.copy(ac); }; add(P.box([0, 0.99, 0.1], [0.13, 0.06, 0.006], 0.005), 'apron', ['hips', 'spine'], 0.01, { pri: 0.02 }); }
  else if (o.apron) add(P.box([0, 0.85, 0.11], [0.14, 0.26, 0.006], 0.005), 'apron', ['hips', 'spine', 'thighL', 'thighR'], 0.01, { pri: 0.02 });
  if (o.scarf) { add(P.torus([0, 1.46, 0.005], 0.07, 0.034), 'scarf', ['chest', 'neck'], 0.02, { pri: 0.02 }); add(P.box([0.05, 1.33, 0.1], [0.035, 0.11, 0.012], 0.01), 'scarf', ['chest'], 0.02, { pri: 0.02 }); }
  if (o.vest) add(P.ell([0, 1.24, 0.004], [0.165 * w, 0.21, 0.106]), 'vest', ['spine', 'chest'], 0.03, { pri: 0.004, mod: (v, x, y, z) => Math.max(v, -Math.abs(x) + 0.03 - Math.max(0, z) * 0.0) });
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
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r); gr.addColorStop(0, `rgba(235,110,110,${ch ? 0.42 : fem ? 0.3 : 0.1})`); gr.addColorStop(1, 'rgba(235,110,110,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(gx, gy, r, 0, 7); g.fill();
  });
  if (o.freckles) { g.fillStyle = 'rgba(150,80,50,.45)'; for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1; const fx = X(s * (0.02 + Math.random() * 0.03)), fyy = Y(-0.012 - Math.random() * 0.02); g.beginPath(); g.arc(fx, fyy, 1.2 + Math.random() * 1.3, 0, 7); g.fill(); } }
  // brows
  const browCol = o.child || fem ? css(hair.clone().lerp(skin, 0.25)) : css(hair);
  [1, -1].forEach(s => {
    const by = E.y + (ch ? 0.03 : fem ? 0.023 : 0.021);
    g.strokeStyle = browCol; g.lineCap = 'round';
    g.lineWidth = (ch ? 0.0028 : fem ? 0.0026 : 0.0048) * K;
    g.beginPath(); g.moveTo(X(s * (E.x - 0.016)), Y(by - 0.002));
    g.quadraticCurveTo(X(s * (E.x + (fem || ch ? 0.002 : 0.0))), Y(by + (fem || ch ? 0.008 : 0.004)), X(s * (E.x + 0.02)), Y(by - (fem || ch ? 0.003 : 0.0)));
    g.stroke();
  });
  // eyes
  const irisCol = new THREE.Color(o.eyeColor || 0x5a4030);
  [1, -1].forEach(s => {
    const ex = X(s * E.x), ey = Y(E.y);
    const w = (ch ? 0.0145 : fem ? 0.0152 : 0.0128) * K, h = (ch ? 0.0135 : fem ? 0.0108 : 0.0082) * K;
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
    const ir = (ch ? 0.0105 : fem ? 0.0092 : 0.0082) * K, iy = ey + (ch ? 0.5 : 0.8);
    const ig = g.createRadialGradient(ex, iy - ir * 0.3, ir * 0.15, ex, iy, ir);
    ig.addColorStop(0, css(irisCol.clone().lerp(new THREE.Color(0xffffff), 0.35))); ig.addColorStop(0.7, css(irisCol)); ig.addColorStop(1, css(irisCol.clone().multiplyScalar(0.45)));
    g.fillStyle = ig; g.beginPath(); g.arc(ex, iy, ir, 0, 7); g.fill();
    g.fillStyle = '#0b0908'; g.beginPath(); g.arc(ex, iy, ir * 0.46, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(ex + ir * 0.35, iy - ir * 0.38, ir * (ch ? 0.3 : 0.24), 0, 7); g.fill();
    g.beginPath(); g.arc(ex - ir * 0.3, iy + ir * 0.35, ir * 0.11, 0, 7); g.fill();
    // soft lid shadow at top
    const sh = g.createLinearGradient(0, ey - h, 0, ey - h * 0.3); sh.addColorStop(0, 'rgba(60,30,20,.35)'); sh.addColorStop(1, 'rgba(60,30,20,0)'); g.fillStyle = sh; g.fillRect(ex - w, ey - h, 2 * w, h);
    g.restore();
    // upper lash line (thicker + winged for women and kids)
    g.strokeStyle = '#1f1412'; g.lineCap = 'round';
    g.lineWidth = (fem || ch ? 0.0022 : 0.0013) * K;
    g.beginPath(); g.ellipse(ex, ey, w, h, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
    if (fem || ch) { g.beginPath(); g.moveTo(ex + s * w * 0.92, ey - h * 0.4); g.lineTo(ex + s * (w + 0.004 * K), ey - h * 0.95); g.stroke(); g.beginPath(); g.moveTo(ex + s * w * 0.6, ey - h * 0.85); g.lineTo(ex + s * (w * 0.75 + 0.002 * K), ey - h * 1.35); g.lineWidth = 0.0012 * K; g.stroke(); }
    g.lineWidth = 0.0006 * K; g.strokeStyle = 'rgba(60,35,30,.5)'; g.beginPath(); g.ellipse(ex, ey, w * 0.95, h * 0.95, 0, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
  });
  // mouth
  const my = Y(ch ? -0.05 : -0.045), mw = (ch ? 0.0095 : fem ? 0.019 : 0.016) * K;
  const lipCol = fem || ch ? 'rgba(196,80,88,.9)' : 'rgba(150,80,70,.55)';
  if (fem || ch) {
    g.fillStyle = lipCol;
    g.beginPath(); g.moveTo(X(0) - mw, my); g.quadraticCurveTo(X(0) - mw * 0.5, my - 0.0055 * K, X(0), my - 0.003 * K); g.quadraticCurveTo(X(0) + mw * 0.5, my - 0.0055 * K, X(0) + mw, my);
    g.quadraticCurveTo(X(0), my + (ch ? 0.0065 : 0.0095) * K, X(0) - mw, my); g.fill();
    g.strokeStyle = 'rgba(110,40,45,.8)'; g.lineWidth = 0.0009 * K; g.beginPath(); g.moveTo(X(0) - mw * 0.95, my - 0.0006 * K); g.quadraticCurveTo(X(0), my + 0.0024 * K, X(0) + mw * 0.95, my - 0.0006 * K); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(X(0) + mw * 0.2, my + 0.0035 * K, mw * 0.25, 0.0012 * K, 0, 0, 7); g.fill();
  } else if (!o.beard) {
    g.strokeStyle = lipCol; g.lineWidth = 0.0016 * K; g.lineCap = 'round';
    g.beginPath(); g.moveTo(X(0) - mw, my); g.quadraticCurveTo(X(0), my + 0.0022 * K, X(0) + mw, my); g.stroke();
    g.fillStyle = 'rgba(170,95,85,.35)'; g.beginPath(); g.ellipse(X(0), my + 0.004 * K, mw * 0.6, 0.0022 * K, 0, 0, 7); g.fill();
  }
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
    apron: o.apron || 0xf8f3ea, scarf: o.scarf || 0x8c3b3b, hat: o.hatColor || 0x1f2533, hood: o.hoodColor || 0xf2c230, vest: o.vest || 0x4a3a2a,
  };
}
const material = () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }); return addDetail(m, 'fabric', 3, 0.35); };

function buildGeo(o) {
  const key = JSON.stringify(o);
  if (cache.has(key)) return cache.get(key);
  const J = joints(o), bt = boneTable(J);
  const cols = colorsFor(o);
  // body
  const bp = bodyParts(o, J);
  const body = meshFromParts(bp, [[-0.4, 0, -0.22], [0.4, 1.66, 0.26]], 0.0145, cols);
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
  body.geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  // head (rigid on head bone, local coords)
  const hp = headParts(o);
  const head = meshFromParts(hp, [[-0.13, -0.2, -0.15], [0.13, 0.215, 0.16]], 0.0052, cols);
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
