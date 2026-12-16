// Escape the house: an old mansion at night. Something lives behind the red door at the bottom of the stairs.
import * as THREE from 'three';
import { V3, rng, mat, glow, mesh, particles, clamp, smooth, lerp, damp, wait, mergeStatic, roomEnv } from './util.js';
import { G } from './models.js';
import { Horror } from './horror.js';

function damask(base, ink) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256); g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 3;
  const motif = (x, y, s) => { g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.moveTo(0, -60); g.bezierCurveTo(30, -40, 34, -10, 0, 10); g.bezierCurveTo(-34, -10, -30, -40, 0, -60); g.fill();
    g.beginPath(); g.moveTo(0, 10); g.bezierCurveTo(40, 20, 40, 60, 0, 70); g.bezierCurveTo(-40, 60, -40, 20, 0, 10); g.stroke();
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(sd * 30, -10, sd * 50, 20, sd * 30, 40); g.stroke(); g.beginPath(); g.arc(sd * 30, 40, 5, 0, 7); g.fill(); }
    g.restore(); };
  motif(64, 70, 0.8); motif(192, 70, 0.8); motif(128, 198, 0.8); motif(0, 198, 0.8); motif(256, 198, 0.8);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function portrait(seed) {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 160; const g = cv.getContext('2d'); const R = rng(seed);
  const bg = g.createRadialGradient(64, 70, 10, 64, 80, 110); bg.addColorStop(0, '#3a2a1a'); bg.addColorStop(1, '#0a0604'); g.fillStyle = bg; g.fillRect(0, 0, 128, 160);
  g.fillStyle = '#1a1210'; g.beginPath(); g.ellipse(64, 150, 52, 50, 0, 0, 7); g.fill();
  g.fillStyle = ['#c8b090', '#b89878', '#d8c0a0'][Math.floor(R() * 3)]; g.beginPath(); g.ellipse(64, 72, 26, 34, 0, 0, 7); g.fill();
  g.fillStyle = '#2a1a10'; g.beginPath(); g.ellipse(64, 46, 30, 18, 0, Math.PI, 0); g.fill();
  // the eyes are just dark holes. they follow you.
  g.fillStyle = '#000'; g.beginPath(); g.ellipse(54, 72, 5, 6, 0, 0, 7); g.ellipse(74, 72, 5, 6, 0, 0, 7); g.fill();
  g.fillStyle = '#6a3028'; g.fillRect(56, 92, 16, 3);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeGhost() {
  // the arcade ghost, gone wrong: grubby, tattered at the hem, eyes too big and too deep, a mouth that shouldn't be there
  const g = new THREE.Group();
  const R0 = 0.62, Hs = 1.05;
  const geo = new THREE.CylinderGeometry(R0, R0 * 1.04, Hs, 48, 8, true); geo.translate(0, Hs / 2 + 0.25, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i), a = Math.atan2(x, z), h = (y - 0.25) / Hs; // 0 at hem, 1 at shoulder
    // it sags: heavier and wider toward the bottom, with soft vertical folds like a wet sheet
    const sag = 1 + (1 - h) * 0.16 + Math.sin(a * 9 + h * 2) * 0.035 * (1 - h * 0.6) + Math.sin(a * 4) * 0.02;
    pos.setX(i, x * sag + (a > 0 ? 0 : 0)); pos.setZ(i, z * sag + h * h * 0.12); pos.setY(i, pos.getY(i) - Math.max(0, Math.min(1, x / R0 + 0.5)) * h * 0.06);
    if (y < 0.26) { const tat = (0.5 + 0.5 * Math.cos(a * 5)) * 0.3 + Math.pow(Math.abs(Math.sin(a * 13)), 3) * 0.32 + Math.pow(Math.abs(Math.sin(a * 23 + 1)), 6) * 0.25; pos.setY(i, 0.25 - tat); }
  }
  geo.computeVertexNormals();
  const dome = new THREE.SphereGeometry(R0, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 1.12, 1); dome.translate(0, Hs + 0.25, 0);
  { const dp = dome.attributes.position; for (let i = 0; i < dp.count; i++) { const a = Math.atan2(dp.getX(i), dp.getZ(i)); const s2 = 1 + Math.sin(a * 9) * 0.02; const up = dp.getY(i) - (Hs + 0.25); dp.setX(i, dp.getX(i) * s2); dp.setZ(i, dp.getZ(i) * s2 + 0.12 + up * 0.25); dp.setY(i, dp.getY(i) - Math.max(0, Math.min(1, dp.getX(i) / R0 + 0.5)) * (0.06 + up * 0.1)); } dome.computeVertexNormals(); }
  // grubby streaks
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const cg = cv.getContext('2d'); cg.fillStyle = '#9ea39a'; cg.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 60; k++) { cg.fillStyle = `rgba(50,46,40,${0.06 + Math.random() * 0.16})`; const x = Math.random() * 128; cg.fillRect(x, Math.random() * 30, 1 + Math.random() * 4, 40 + Math.random() * 90); }
  const gr = cg.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(30,26,22,0.55)'); cg.fillStyle = gr; cg.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(2, 1);
  const ghostM = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, emissive: 0x3a4048, emissiveIntensity: 0.5, transparent: true, opacity: 0.8, side: THREE.DoubleSide, roughness: 0.85 });
  const body = new THREE.Group(); g.add(body); body.rotation.z = 0.06;
  body.add(new THREE.Mesh(geo, ghostM), new THREE.Mesh(dome, ghostM));
  const hollow = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const pupils = [];
  [-1, 1].forEach(s => {
    const p = mesh(G.sph(0.075, 2), glow(0xff1a0a, 7), s * 0.24, 1.36 - (s > 0 ? 0.05 : 0), R0 + 0.15, false); p.scale.set(1, 1.25, 0.5); p.rotation.z = s * 0.4; body.add(p); pupils.push(p);
    const halo = mesh(G.sph(0.14, 2), new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }), s * 0.24, 1.36 - (s > 0 ? 0.05 : 0), R0 + 0.14, false); halo.scale.set(1, 1.2, 0.3); body.add(halo);
  });
  // a crooked, gaping mouth
  const mouth = mesh(G.sph(0.22, 2), hollow, 0.03, 0.82, R0 * 1.07 + 0.02, false); mouth.scale.set(0.8, 1.3, 0.4); mouth.rotation.z = 0.1; body.add(mouth);
  const light = new THREE.PointLight(0x9aa4b8, 1.6, 7, 1.8); light.position.set(0, 1.0, 0.5); g.add(light);
  g.userData = { body, light, ghostM, pupils, mouth };
  g.userData.update = (dt, t) => {
    body.position.y = Math.sin(t * 2.2) * 0.08; body.scale.y = 1 + Math.sin(t * 1.1) * 0.025; body.scale.x = body.scale.z = 1 - Math.sin(t * 1.1) * 0.015;
    body.rotation.z = 0.06 + Math.sin(t * 1.3) * 0.04;
    mouth.scale.y = 1.1 + Math.max(0, Math.sin(t * 0.9)) * 0.55;
    pupils.forEach((p, i) => { p.material.emissiveIntensity = 6 + Math.sin(t * 5 + i) * 2; });
    ghostM.opacity = 0.74 + Math.sin(t * 13) * 0.04 + (Math.random() < 0.02 ? -0.4 : 0);
    light.intensity = 1.4 + Math.sin(t * 7) * 0.3;
  };
  return g;
}

export function createMansion(game) {
  const scene = new THREE.Scene();
  const R = rng(1313);
  const level = { lookId: 'mansion', scene, colliders: [], interactables: [], playerActive: false, bloom: { strength: 0.6, radius: 0.6, threshold: 0.75 }, fov: 72 };
  scene.background = new THREE.Color(0x05040a);
  scene.fog = new THREE.FogExp2(0x0a0812, 0.03);
  scene.environment = roomEnv(game.renderer); scene.environmentIntensity = 0.1;
  const hemi = new THREE.HemisphereLight(0x3a3a5a, 0x0a0806, 0.6); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x8aa0d8, 0.5); moon.position.set(-20, 30, 10); scene.add(moon);

  // ---------- materials ----------
  const paper = (base, ink, rx, ry) => { const t = damask(base, ink); t.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); };
  const wallRed = paper('#2a1418', '#3e1c22', 1, 1), wallGreen = paper('#14201a', '#1e3026', 1, 1), wallBlue = paper('#161a26', '#22283a', 1, 1);
  const woodD = mat(0x24140c, { detail: 'noise', dscale: 1.5, damt: 0.5, roughness: 0.55 }), woodM = mat(0x3a2014, { detail: 'noise', dscale: 1.5, damt: 0.5, roughness: 0.5 });
  const floorW = mat(0x3a2418, { detail: 'noise', dscale: 2.5, damt: 0.5, roughness: 0.55 }), ceilM = mat(0x1a1412, { detail: 'plaster', dscale: 1 });
  const carpet = mat(0x4a0e14, { detail: 'fabric', dscale: 2 }), gold = mat(0x8a6a2a, { metalness: 0.8, roughness: 0.35, detail: false });
  const concrete = mat(0x4a4642, { detail: 'stone', dscale: 0.8, damt: 0.8 }), rust = mat(0x6a3418, { detail: 'crust', dscale: 1.4, damt: 1.2, metalness: 0.5, roughness: 0.75 }), rustD = mat(0x3a2010, { detail: 'crust', dscale: 2, damt: 1.2, metalness: 0.5, roughness: 0.8 });
  // world-space UVs for wallpaper so it tiles evenly on every wall
  const box = (x0, y0, z0, x1, y1, z1, m, collide = true) => {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0; if (w <= 0 || h <= 0 || d <= 0) return;
    const geo = new THREE.BoxGeometry(w, h, d);
    if (m.map) { const uv = geo.attributes.uv, P = geo.attributes.position, N = geo.attributes.normal; for (let k = 0; k < uv.count; k++) { const nx = Math.abs(N.getX(k)), px = P.getX(k) + (x0 + x1) / 2, py = P.getY(k) + (y0 + y1) / 2, pz = P.getZ(k) + (z0 + z1) / 2; uv.setXY(k, (nx > 0.5 ? pz : px) / 3.2, py / 3.2); } }
    const o = new THREE.Mesh(geo, m); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); o.castShadow = o.receiveShadow = true; statics.add(o);
    if (collide) level.colliders.push({ min: new V3(x0, y0, z0), max: new V3(x1, y1, z1), active: true });
    return o;
  };
  const statics = new THREE.Group(); scene.add(statics);
  const T = 0.25, DH = 3.0, DW = 1.6; // wall thickness, door height, door width
  // a wall along x (fixed z) from x0 to x1 with door gaps at [xc, w]
  const wallZ = (z, x0, x1, y0, y1, m, doors = [], dh = DH) => { const cuts = doors.map(([c, w]) => [c - w / 2, c + w / 2]).sort((a, b) => a[0] - b[0]); let x = x0; for (const [a, b] of cuts) { box(x, y0, z - T / 2, a, y1, z + T / 2, m); box(a, y0 + dh, z - T / 2, b, y1, z + T / 2, m); frameZ(z, (a + b) / 2, b - a, y0, dh); x = b; } box(x, y0, z - T / 2, x1, y1, z + T / 2, m); };
  const wallX = (x, z0, z1, y0, y1, m, doors = [], dh = DH) => { const cuts = doors.map(([c, w]) => [c - w / 2, c + w / 2]).sort((a, b) => a[0] - b[0]); let z = z0; for (const [a, b] of cuts) { box(x - T / 2, y0, z, x + T / 2, y1, a, m); box(x - T / 2, y0 + dh, a, x + T / 2, y1, b, m); frameX(x, (a + b) / 2, b - a, y0, dh); z = b; } box(x - T / 2, y0, z, x + T / 2, y1, z1, m); };
  const frameZ = (z, xc, w, y0, dh) => { [-1, 1].forEach(s2 => box(xc + s2 * (w / 2 + 0.06) - 0.08, y0, z - T / 2 - 0.05, xc + s2 * (w / 2 + 0.06) + 0.08, y0 + dh + 0.1, z + T / 2 + 0.05, woodM, false)); box(xc - w / 2 - 0.14, y0 + dh, z - T / 2 - 0.05, xc + w / 2 + 0.14, y0 + dh + 0.22, z + T / 2 + 0.05, woodM, false); };
  const frameX = (x, zc, w, y0, dh) => { [-1, 1].forEach(s2 => box(x - T / 2 - 0.05, y0, zc + s2 * (w / 2 + 0.06) - 0.08, x + T / 2 + 0.05, y0 + dh + 0.1, zc + s2 * (w / 2 + 0.06) + 0.08, woodM, false)); box(x - T / 2 - 0.05, y0 + dh, zc - w / 2 - 0.14, x + T / 2 + 0.05, y0 + dh + 0.22, zc + w / 2 + 0.14, woodM, false); };
  const floor = (x0, z0, x1, z1, y, m, th = 0.3) => box(x0, y - th, z0, x1, y, z1, m);
  const ceil = (x0, z0, x1, z1, y) => box(x0, y, z0, x1, y + 0.3, z1, ceilM, false);
  const deco = new THREE.Group(); scene.add(deco);
  const add = (geo, m, x, y, z, ry = 0) => { const o = mesh(geo, m, x, y, z, false); o.rotation.y = ry; deco.add(o); return o; };
  const lights = [];
  const lamp = (x, y, z, c = 0xffb070, inten = 4, dist = 12) => { const l = new THREE.PointLight(c, inten, dist, 1.7); l.position.set(x, y, z); scene.add(l); lights.push({ l, base: inten, ph: R() * 6 }); return l; };

  const G1 = 5.5, UP = 9.5, BASE = -4.6; // upstairs floor, upstairs ceiling, basement floor
  // ======================= GROUND FLOOR =======================
  // FOYER: x -10..10, z -2..16, open to the roof, a spiral staircase on each side
  { const tile = G.box(0.99, 0.1, 0.99, 0.015), list = []; for (let x = -10; x < 10; x += 1) for (let z = -2; z < 16; z += 1) list.push([x + 0.5, z + 0.5]);
    const im = new THREE.InstancedMesh(tile, new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.05 }), list.length); const m4 = new THREE.Matrix4(), c = new THREE.Color();
    list.forEach(([x, z], k) => { m4.makeTranslation(x, -0.05, z); im.setMatrixAt(k, m4); c.setHex(((Math.floor(x) + Math.floor(z)) & 1) ? 0x121014 : 0x6a645c).multiplyScalar(0.9 + R() * 0.15); im.setColorAt(k, c); });
    im.receiveShadow = true; scene.add(im); level.colliders.push({ min: new V3(-10, -1, -2), max: new V3(10, 0, 16), active: true }); }
  wallZ(16, -10, 10, 0, 11, wallRed, [[0, 2.4]], 3.6);                       // front wall, front door
  wallZ(-2, -10, 10, 0, G1 - 0.3, wallRed, [[0, 2.2]]); box(-10, G1 - 0.3, -2 - T / 2, 10, 11, -2 + T / 2, wallRed);
  wallX(-10, -2, 16, 0, G1 - 0.3, wallRed, [[10, 2.2]]); wallX(10, -2, 16, 0, G1 - 0.3, wallRed, [[10, 2.2]]);
  [-10, 10].forEach(x => { box(x - T / 2, G1 - 0.3, 1.2, x + T / 2, 11, 16, wallRed); box(x - T / 2, G1 + 3, -2, x + T / 2, 11, 1.2, wallRed); frameX(x, -0.4, 3.2, G1, 3); });
  ceil(-10, -2, 10, 16, 11);
  // the front door itself, shut fast
  add(G.box(2.4, 3.6, 0.15, 0.03), woodD, 0, 1.8, 15.8); add(G.sph(0.08, 1), gold, 0.9, 1.7, 15.7);
  // upstairs balcony round the foyer (back and both sides)
  floor(-10, -2, 10, 1.2, G1, woodD); floor(-10, 1.2, -7.6, 16, G1, woodD); floor(7.6, 1.2, 10, 16, G1, woodD);
  const rail = (x0, z0, x1, z1, y) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 0.3), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    for (let k = 0; k <= n; k++) add(G.cyl(0.045, 0.06, 0.9, 6), woodM, x0 + dx * k * 0.3, y + 0.45, z0 + dz * k * 0.3);
    const top = add(G.box(L, 0.1, 0.14, 0.03), woodD, (x0 + x1) / 2, y + 0.95, (z0 + z1) / 2); top.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    level.colliders.push({ min: new V3(Math.min(x0, x1) - 0.08, y, Math.min(z0, z1) - 0.08), max: new V3(Math.max(x0, x1) + 0.08, y + 1.0, Math.max(z0, z1) + 0.08), active: true }); };
  rail(-7.6, 1.2, 7.6, 1.2, G1); rail(-7.6, 1.2, -7.6, 9.2, G1); rail(7.6, 1.2, 7.6, 9.2, G1); rail(-7.6, 12.8, -7.6, 16, G1); rail(7.6, 12.8, 7.6, 16, G1);
  // spiral staircases: wedge steps winding round a newel post, from the floor up to the side balconies
  const spiral = (cx, cz, dir, a0) => {
    add(G.cyl(0.22, 0.22, G1 + 1, 12), woodM, cx, (G1 + 1) / 2, cz); add(G.sph(0.3, 1), gold, cx, G1 + 1.1, cz);
    const N = 18, rise = G1 / N, r1 = 2.0;
    for (let k = 0; k < N; k++) {
      const a = a0 + dir * k * (Math.PI * 1.5 / N), y = (k + 1) * rise;
      const st = new THREE.Group(); st.position.set(cx, y, cz); st.rotation.y = a; deco.add(st);
      st.add(mesh(G.box(r1, 0.1, 0.62, 0.02), woodD, r1 / 2 + 0.1, -0.05, 0, false)); st.add(mesh(G.box(r1 * 0.86, 0.02, 0.5, 0), carpet, r1 / 2 + 0.15, 0.01, 0, false));
      st.add(mesh(G.box(0.05, rise, 0.62, 0), woodM, r1 / 2 + 0.1, -rise / 2, -0.3 * dir, false));
      st.add(mesh(G.cyl(0.035, 0.05, 0.95, 6), woodM, r1 + 0.05, 0.47, 0, false));
      const mx = cx + Math.cos(-a) * (r1 / 2 + 0.1), mz = cz + Math.sin(-a) * (r1 / 2 + 0.1);
      level.colliders.push({ cyl: true, x: mx, z: mz, r: 0.62, y0: y - 0.35, y1: y, active: true });
    }
    // banister following the outside edge
    const pts = []; for (let k = 0; k <= 36; k++) { const t2 = k / 36, a = a0 + dir * t2 * Math.PI * 1.5; pts.push(new V3(cx + Math.cos(-a) * (r1 + 0.05), t2 * G1 + 1.0, cz + Math.sin(-a) * (r1 + 0.05))); }
    deco.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.06, 6), woodD));
  };
  spiral(-6.2, 11, 1, Math.PI - Math.PI * 1.5 * 17 / 18); spiral(6.2, 11, -1, Math.PI * 1.5 * 17 / 18);
  // chandelier
  const chand = new THREE.Group(); chand.position.set(0, 7.6, 7); scene.add(chand);
  chand.add(mesh(G.cyl(0.03, 0.03, 3.4, 4), mat(0x1a1a1a), 0, 1.7, 0, false));
  for (let t2 = 0; t2 < 2; t2++) { const rg = mesh(new THREE.TorusGeometry(1.6 - t2 * 0.6, 0.06, 6, 32), gold, 0, -t2 * 0.7, 0, false); rg.rotation.x = Math.PI / 2; chand.add(rg); }
  for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, r = k % 2 ? 1.6 : 1.0, y = k % 2 ? 0 : -0.7; chand.add(mesh(G.cyl(0.04, 0.04, 0.22, 6), mat(0xe0d8c8), Math.sin(a) * r, y + 0.14, Math.cos(a) * r, false)); if (k % 4 === 0) chand.add(mesh(G.sph(0.04, 0), glow(0xffb050, 4), Math.sin(a) * r, y + 0.3, Math.cos(a) * r, false)); }
  lamp(0, 7.2, 7, 0xffb070, 7, 18);
  // portraits whose eyes are holes
  [[-9.85, 2.8, 5, Math.PI / 2], [9.85, 2.8, 5, -Math.PI / 2], [-4, 8.2, -1.85, 0], [4, 8.2, -1.85, 0]].forEach(([x, y, z, ry], k) => { add(G.box(1.7, 2.2, 0.1, 0.03), gold, x, y, z, ry); const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.9), new THREE.MeshStandardMaterial({ map: portrait(k * 7 + 3), roughness: 0.7 })); pic.position.set(x + Math.sin(ry) * 0.07, y, z + Math.cos(ry) * 0.07); pic.rotation.y = ry; scene.add(pic); });
  // grandfather clock by the door
  add(G.box(1.0, 3.0, 0.6, 0.05), woodD, -8.6, 1.5, 15.4); add(G.cyl(0.33, 0.33, 0.05, 24), mat(0xe8dcc0), -8.6, 2.5, 15.08).rotation.x = Math.PI / 2;

  // LIBRARY (left) and DINING ROOM (right): a straight staircase up each outer wall
  [-1, 1].forEach(sd => {
    const xi = sd * 10, xo = sd * 26, x0 = Math.min(xi, xo), x1 = Math.max(xi, xo);
    floor(x0, -2, x1, 16, 0, floorW); ceil(x0, -2, x1, 16, G1 - 0.3);
    wallZ(16, x0, x1, 0, G1, sd < 0 ? wallGreen : wallBlue); wallZ(-2, x0, x1, 0, G1, sd < 0 ? wallGreen : wallBlue);
    wallX(xo, -2, 16, 0, G1, sd < 0 ? wallGreen : wallBlue);
    // straight stair along the outer wall, from the front up toward the back, arriving in the upstairs hall
    const sx = sd * 20, NS = 16, rise = G1 / NS, run = 0.55, zTop = 15 - NS * run;
    for (let k = 0; k < NS; k++) { const z = 15 - (k + 0.5) * run, y = (k + 1) * rise; box(sx - 1.1, 0, z - run / 2, sx + 1.1, y, z + run / 2, woodD); add(G.box(1.8, 0.02, run - 0.05, 0), carpet, sx, y + 0.01, z); }
    box(sx - 1.1, G1 - 0.3, zTop - 0.01, sx + 1.1, G1 + 0.01, zTop + 0.01, woodD, false);
    // cut the ceiling above the stair: rebuild the upper floor with a hole
    box(x0, G1 - 0.3, -2, x1, G1, zTop, woodD); box(x0, G1 - 0.3, zTop, sx - 1.1, G1, 16, woodD); box(sx + 1.1, G1 - 0.3, zTop, x1, G1, 16, woodD);
    rail(sx - sd * 1.15, 15, sx - sd * 1.15, zTop, 0);
    if (sd < 0) { // library: shelves of books, a fireplace, reading chairs
      for (let z = -1.6; z < 14; z += 3.2) { if (z > 12) continue; add(G.box(0.5, 4.4, 3, 0.03), woodD, -10.4, 2.2, z + 1.5); }
      add(G.box(0.5, 1.6, 2.6, 0.05), mat(0x3a3430, { detail: 'stone' }), -12.5, 0.8, -1.6); add(G.box(0.3, 0.8, 1.4, 0), glow(0xff6a20, 2), -12.5, 0.5, -1.4);
      lamp(-12.5, 1.0, -0.6, 0xff7a30, 5, 12);
      for (const z of [3, 6]) { add(G.box(1.1, 0.5, 1.0, 0.15), mat(0x4a1a1a, { detail: 'fabric' }), -14.5, 0.5, z); add(G.box(1.1, 1.0, 0.25, 0.1), mat(0x4a1a1a, { detail: 'fabric' }), -15.0, 1.1, z); }
    } else { // dining: a long table set for a dinner nobody came to
      add(G.box(2.0, 0.1, 9, 0.03), woodD, 14, 0.85, 6); for (let z = 2; z <= 10; z += 2) [-1, 1].forEach(s2 => { add(G.box(0.55, 0.06, 0.55, 0.02), woodM, 14 + s2 * 1.4, 0.5, z); add(G.box(0.55, 1.1, 0.07, 0.02), woodM, 14 + s2 * 1.66, 1.05, z).rotation.y = Math.PI / 2; add(G.cyl(0.16, 0.12, 0.02, 14), mat(0xe8e0d0), 14 + s2 * 0.6, 0.91, z); });
      add(G.cyl(0.04, 0.04, 0.6, 6), gold, 14, 1.2, 6); add(G.sph(0.04, 0), glow(0xffb050, 4), 14, 1.55, 6); lamp(14, 1.7, 6, 0xffa060, 4, 11);
    }
  });

  // BACK HALL (z -10..-2) leading to the STAIR ROOM (left) and the RED ROOM (right)
  floor(-14, -24, 14, -2, 0, floorW); ceil(-14, -24, 14, -2, G1 - 0.3);
  wallZ(-10, -14, 14, 0, G1 - 0.3, wallRed, [[-7, DW], [7, DW]]);
  wallX(-14, -24, -2, 0, G1 - 0.3, wallRed); wallX(14, -24, -2, 0, G1 - 0.3, wallRed);
  wallX(0, -24, -10, 0, G1 - 0.3, wallRed);                                  // the wall between the two rooms
  // back wall z = -24: in the stair room the basement stairs drop down along it; in the next room, the red door
  wallZ(-24, -14, 14, 0, G1 - 0.3, wallRed, [[7, 2.0]], 3.4);
  lamp(0, 4.2, -6, 0xffb070, 2.5, 9);
  // the stair room floor has a hole where the stairs go down
  level.colliders = level.colliders.filter(c => !(c.min && c.min.x === -14 && c.min.z === -24 && c.max.y === 0));
  statics.children = statics.children.filter(o => !(Math.abs(o.position.x) < 0.01 && Math.abs(o.position.z + 13) < 0.01 && Math.abs(o.position.y + 0.15) < 0.01));
  floor(-14, -21, 14, -2, 0, floorW); floor(0, -24, 14, -21, 0, floorW); floor(-14, -24, -12.5, -21, 0, floorW);
  // stairs down, along the back wall: from x = -12.5 at the top to x = -1 at the bottom
  { const NS = 14, rise = -BASE / NS, run = 0.82;
    for (let k = 0; k < NS; k++) { const x = -12.5 + (k + 0.5) * run, y = -(k + 1) * rise; box(x - run / 2, BASE, -23.9, x + run / 2, y, -21.2, concrete); }
    box(-1, BASE - 0.3, -24, 0, 0 - 0.3, -21, concrete, false);
    rail(-12.5, -21.1, -1, -21.1, 0); }
  // a single bare bulb over the stairs, swinging
  const bulb = new THREE.Group(); bulb.position.set(-7, G1 - 0.3, -22.5); scene.add(bulb); bulb.add(mesh(G.cyl(0.01, 0.01, 1.2, 4), mat(0x111111), 0, -0.6, 0, false)); bulb.add(mesh(G.sph(0.09, 1), glow(0xffe0a0, 5), 0, -1.25, 0, false));
  const bulbL = lamp(-7, G1 - 1.6, -22.5, 0xffd890, 3, 10);

  // ---------- THE RED DOOR (in the room next to the stairs, same back wall) ----------
  const redDoor = new THREE.Group(); redDoor.position.set(7, 0, -24 + T / 2 + 0.02); scene.add(redDoor);
  const redM = new THREE.MeshStandardMaterial({ color: 0xa00a12, roughness: 0.4, emissive: 0x4a0004, emissiveIntensity: 0.9 });
  const leaf = new THREE.Group(); leaf.position.set(-1.0, 0, 0.05); redDoor.add(leaf);
  leaf.add(mesh(G.box(2.0, 3.35, 0.12, 0.03), redM, 1.0, 1.68, 0, false));
  for (const [px, py, pw, ph] of [[0.5, 2.5, 0.7, 1.2], [1.5, 2.5, 0.7, 1.2], [0.5, 0.9, 0.7, 1.1], [1.5, 0.9, 0.7, 1.1]]) leaf.add(mesh(G.box(pw, ph, 0.05, 0.03), redM, px, py, 0.07, false));
  leaf.add(mesh(G.sph(0.08, 1), gold, 1.75, 1.6, 0.12, false));
  const crackGlow = mesh(G.box(2.1, 0.05, 0.05, 0), glow(0xff1a10, 5), 0, 0.03, 0.15, false); redDoor.add(crackGlow);
  const redSpot = new THREE.SpotLight(0xff2a20, 12, 12, 0.6, 0.6, 1.4); redSpot.position.set(7, 4.6, -19); redSpot.target.position.set(7, 1.5, -24); scene.add(redSpot, redSpot.target);
  level.colliders.push({ min: new V3(6, 0, -24.2), max: new V3(8, 3.4, -23.7), active: true, door: true });
  // the red room is otherwise empty: one chair facing the door
  add(G.box(0.6, 0.06, 0.6, 0.02), woodM, 11, 0.5, -17); add(G.box(0.6, 1.0, 0.07, 0.02), woodM, 11, 1.0, -16.7); [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27]].forEach(([a, b]) => add(G.box(0.05, 0.5, 0.05, 0), woodM, 11 + a, 0.25, -17 + b));

  // ======================= UPSTAIRS: two long hotel halls of bedrooms =======================
  // cross corridor from the foyer balcony to both halls (z -2..1.2 over the back of the foyer), then halls at x = ±20 from z 16 to -46
  const HX = 20, HW = 2.2, Z0 = 16, Z1 = -46, RD = 6; // hall centre x, half-width, ends, room depth
  floor(-HX - HW, -2, HX + HW, 1.2, G1, carpet);
  wallZ(-2 - 0.001, -HX - HW, -10, G1, UP, wallRed); wallZ(-2 - 0.001, 10, HX + HW, G1, UP, wallRed);
  ceil(-HX - HW, -2, HX + HW, 1.2, UP);
  const bedrooms = [];
  [-1, 1].forEach(sd => { const a = sd * 10, b = sd * (HX + HW + RD), x0 = Math.min(a, b), x1 = Math.max(a, b), sx = sd * 20;
    box(x0, G1 - 0.32, Z1, x1, G1 - 0.02, -2, woodD);
    // walls closing off the gaps between the corridor and the rooms beside it
    wallZ(-2.6, Math.min(sd * 12, sd * (HX - HW)), Math.max(sd * 12, sd * (HX - HW)), G1, UP, wallRed);
    wallZ(1.6, Math.min(sd * 10, sd * (HX - HW)), Math.max(sd * 10, sd * (HX - HW)), G1, UP, wallRed); });
  [-1, 1].forEach(sd => {
    const hx = sd * HX, inner = hx - sd * HW, outer = hx + sd * HW;
    floor(hx - HW, Z1, hx + HW, -2, G1, carpet); ceil(hx - HW, Z1, hx + HW, Z0, UP);
    wallZ(Z1, hx - HW - RD, hx + HW + RD, G1, UP, wallRed);
    wallZ(Z0, hx - HW - RD, hx + HW + RD, G1, UP, wallRed);
    // rooms on both sides, numbered like a hotel
    const doorsIn = [], doorsOut = [];
    for (let z = Z0 - 1; z - 6 >= Z1 - 0.01; z -= 6.2) {
      const zc = z - 3.1;
      [-1, 1].forEach(side => {
        const wx = side < 0 ? Math.min(inner, outer) : Math.max(inner, outer), x0 = side < 0 ? wx - RD : wx, x1 = side < 0 ? wx : wx + RD;
        const isInner = side * sd < 0;
        if (isInner && z > -2.6 && z - 6.2 < 1.6) return; // leave room for the corridor from the foyer
        (isInner ? doorsIn : doorsOut).push([zc + 1.6, DW]);
        floor(x0, z - 6.2, x1, z, G1, floorW); ceil(x0, z - 6.2, x1, z, UP);
        wallZ(z - 6.2, x0, x1, G1, UP, wallBlue); wallZ(z, x0, x1, G1, UP, wallBlue); wallX(side < 0 ? x0 : x1, z - 6.2, z, G1, UP, wallBlue);
        bedrooms.push({ x0, x1, z0: z - 6.2, z1: z, door: side < 0 ? x1 : x0, dz: zc + 1.6, side });
      });
    }
    wallX(inner, Z1, Z0, G1, UP, wallRed, doorsIn.concat([[-0.4, 3.0]]));
    wallX(outer, Z1, Z0, G1, UP, wallRed, doorsOut);
    // hall lights: wall sconces, only a few actually lit
    for (let z = 12; z > Z1; z -= 6.2) [-1, 1].forEach(s2 => { const x = hx + s2 * (HW - 0.12); add(G.cyl(0.06, 0.09, 0.3, 8), gold, x, G1 + 2.4, z); add(G.sph(0.11, 1), glow(0xffc890, R() > 0.4 ? 1.8 : 0.08), x, G1 + 2.62, z); });
    lamp(hx, G1 + 2.8, 6, 0xffc890, 2.2, 12); lamp(hx, G1 + 2.8, -24, 0xffc890, 2.2, 12);
    // a runner carpet and room numbers
    add(G.box(1.6, 0.02, Z0 - Z1 - 0.4, 0), mat(0x6a1a20, { detail: 'fabric', dscale: 2 }), hx, G1 + 0.01, (Z0 + Z1) / 2);
  });
  // furnish the bedrooms: bed, wardrobe, nightstand, a moonlit window. Some doors left ajar.
  bedrooms.forEach((b, k) => {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, back = b.side < 0 ? b.x0 : b.x1, inSign = b.side < 0 ? 1 : -1;
    add(G.box(2.0, 0.5, 2.6, 0.05), woodD, back + inSign * 1.6, G1 + 0.25, cz - 0.6); add(G.box(1.9, 0.25, 2.4, 0.12), mat([0xd8d0c0, 0x8a2a2a, 0x2a3a5a, 0x3a4a3a][k % 4], { detail: 'fabric', dscale: 2 }), back + inSign * 1.6, G1 + 0.6, cz - 0.6);
    add(G.box(0.15, 1.4, 2.0, 0.04), woodD, back + inSign * 0.1, G1 + 0.7, cz - 0.6); add(G.box(0.6, 0.18, 0.5, 0.08), mat(0xe8e0d4, { detail: 'fabric' }), back + inSign * 0.5, G1 + 0.82, cz - 0.6);
    add(G.box(0.5, 0.6, 0.5, 0.03), woodM, back + inSign * 0.35, G1 + 0.3, cz + 1.0);
    add(G.box(1.4, 2.4, 0.6, 0.04), woodD, cx, G1 + 1.2, b.z0 + 0.45);
    add(G.box(0.06, 1.8, 1.4, 0), glow(0x2a3a60, 0.45), back - inSign * 0.06, G1 + 2.2, cz + 0.6 + 0.0);
    if (k % 5 === 2) add(G.box(0.06, 2.9, 1.5, 0.02), woodD, b.door + inSign * 0.7, G1 + 1.45, b.dz - 0.3).rotation.y = 0.9;
  });

  // ======================= BASEMENT: rust, pipes and the furnace =======================
  floor(-14, -40, 14, -12, BASE, mat(0x3a3834, { detail: 'plaster', dscale: 0.8, damt: 1.2, roughness: 0.9 })); box(-14, BASE, -40.25, 14, 0, -40, concrete); box(-14.25, BASE, -40, -14, 0, -12, concrete); box(14, BASE, -40, 14.25, 0, -12, concrete); box(-14, BASE, -12.25, 14, 0, -12, concrete);
  box(-14, -0.3, -40, 14, 0, -24, concrete, false); // ceiling under the house beyond the back wall
  // pipes along the ceiling
  for (let k = 0; k < 6; k++) { const p = add(G.cyl(0.12 + (k % 3) * 0.05, 0.12 + (k % 3) * 0.05, 28, 10), k % 2 ? rust : rustD, 0, -0.6 - k * 0.18, -14 - k * 4); p.rotation.z = Math.PI / 2; }
  for (let k = 0; k < 8; k++) add(G.cyl(0.1, 0.1, -BASE, 8), rust, -12 + k * 3.4, BASE / 2, -39.6);
  // THE FURNACE: a fat rusted boiler with a grate that glows like a mouth, ducts reaching up and out like arms
  const furn = new THREE.Group(); furn.position.set(4, BASE, -35); scene.add(furn);
  furn.add(mesh(G.cyl(2.0, 2.2, 3.4, 24), rustD, 0, 1.7, 0, false)); furn.add(mesh(G.sph(2.0, 2), rust, 0, 3.4, 0, false)); furn.children[1].scale.y = 0.5;
  for (let k = 0; k < 5; k++) furn.add(mesh(new THREE.TorusGeometry(2.05, 0.06, 6, 32), rustD, 0, 0.5 + k * 0.7, 0, false)).children;
  furn.children.forEach((o, k) => { if (o.geometry && o.geometry.type === 'TorusGeometry') o.rotation.x = Math.PI / 2; });
  const grateGlow = mesh(G.box(1.6, 0.9, 0.1, 0.05), glow(0xff5a10, 3.5), 0, 1.0, 2.05, false); furn.add(grateGlow);
  for (let k = 0; k < 6; k++) furn.add(mesh(G.box(0.08, 0.95, 0.12, 0), mat(0x1a0a04), -0.6 + k * 0.24, 1.0, 2.12, false));
  [[-0.45, 2.3], [0.45, 2.3]].forEach(([x, y]) => { furn.add(mesh(G.box(0.4, 0.14, 0.1, 0.03), glow(0xff7a20, 4), x, y, 1.98, false)); }); // two vents like eyes
  const ducts = [];
  for (let k = 0; k < 6; k++) { const a = -1.2 + k * 0.48; const pts = [new V3(Math.sin(a) * 1.4, 3.6, Math.cos(a) * 0.6), new V3(Math.sin(a) * 2.8, 4.1, Math.cos(a) * 1.2 - 0.6), new V3(Math.sin(a) * 4.5 + (R() - 0.5), 4.4, -1 - R() * 2)];
    const d = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.32, 10), rust); furn.add(d); ducts.push(d); }
  level.colliders.push({ cyl: true, x: 4, z: -35, r: 2.2, y0: BASE, y1: BASE + 4, active: true });
  const furnL = new THREE.PointLight(0xff5a10, 10, 16, 1.5); furnL.position.set(4, BASE + 1.2, -32.4); scene.add(furnL);
  const heat = particles({ count: 120, area: [1.6, 2.5, 1], center: [4, BASE + 2.2, -32.6], color: 0xff8a40, size: 0.07, opacity: 0.6, drift: [0, 0.8, 0.2], seed: 21 }); scene.add(heat);
  // junk: shelves of jars, a mattress against the wall, chains
  add(G.box(3.0, 2.4, 0.6, 0.03), rustD, -9, BASE + 1.2, -39.3); for (let k = 0; k < 14; k++) add(G.cyl(0.1, 0.1, 0.25, 8), mat([0x4a6a3a, 0x8a7a3a, 0x3a2a2a][k % 3], { roughness: 0.2 }), -10.2 + (k % 7) * 0.4, BASE + 0.65 + Math.floor(k / 7) * 0.9, -39.2);
  add(G.box(1.8, 2.2, 0.3, 0.12), mat(0x8a8068, { detail: 'fabric', dscale: 2 }), 12.4, BASE + 1.1, -30).rotation.y = -1.4;
  for (let k = 0; k < 3; k++) add(G.cyl(0.02, 0.02, 2.4, 4), rustD, -4 + k * 1.2, -1.6, -28);
  const bBulb = lamp(-4, -1.0, -20, 0xd8c890, 1.6, 9);

  mergeStatic(statics, scene); mergeStatic(deco, scene);

  const ghost = makeGhost(); ghost.scale.setScalar(1.35); ghost.position.set(7, 0.2, -24.6); ghost.visible = false; scene.add(ghost);
  const motes = particles({ count: 400, area: [60, 14, 64], center: [0, 4, -14], color: 0xcfc8ff, size: 0.05, opacity: 0.45, drift: [0.05, -0.02, 0.03], seed: 9 });
  scene.add(motes);

  // ======================= GAMEPLAY =======================
  const horror = new Horror(game.audio);
  // --- the ghost's map of the house: nodes it floats between, linked where there's a way through ---
  const N = {}, E = {};
  const node = (id, x, y, z) => { N[id] = new V3(x, y, z); E[id] = E[id] || new Set(); };
  const link = (...ids) => { for (let k = 0; k < ids.length - 1; k++) { E[ids[k]].add(ids[k + 1]); E[ids[k + 1]].add(ids[k]); } };
  node('F0', 0, 0, 13); node('F1', 0, 0, 7); node('F2', 0, 0, 0); node('BH0', 0, 0, -5); node('BHL', -7, 0, -7); node('BHR', 7, 0, -7);
  node('S', -7, 0, -15); node('Stop', -13.2, 0, -22.5); node('Sbot', -0.5, BASE, -22.5); node('Bc', 0, BASE, -30); node('Bf', -6, BASE, -34); node('Bf2', 9, BASE, -28);
  node('Rr', 7, 0, -15); node('RD', 7, 0, -22.5);
  link('F0', 'F1', 'F2', 'BH0'); link('BH0', 'BHL', 'S', 'Stop', 'Sbot', 'Bc', 'Bf'); link('Bc', 'Bf2'); link('BH0', 'BHR', 'Rr', 'RD');
  [-1, 1].forEach(sd => {
    const p = sd < 0 ? 'L' : 'R';
    node('Sb' + p, sd * 5.4, 0, 13.2); node('St' + p, sd * 8.8, G1, 11); node('Bm' + p, sd * 8.8, G1, 4); node('Bb' + p, sd * 8.8, G1, -0.4);
    node('C' + p, sd * 14, G1, -0.4); node('Dr' + p, sd * 10, 0, 10); node('Lb' + p, sd * 16, 0, 8); node('Ls' + p, sd * 20, 0, 15.5); node('Lt' + p, sd * 20, G1, 6.2);
    link('F0', 'Sb' + p, 'St' + p, 'Bm' + p, 'Bb' + p, 'C' + p); link('F1', 'Dr' + p, 'Lb' + p, 'Ls' + p, 'Lt' + p);
    // the hall: a chain of nodes, one at every bedroom door
    const zs = [13.5, 7.3, 6.2, 1.1, -0.4, -5.1, -11.3, -17.5, -23.7, -29.9, -36.1, -42.3];
    zs.forEach(z => node('H' + p + z, sd * 20, G1, z));
    for (let k = 0; k < zs.length - 1; k++) link('H' + p + zs[k], 'H' + p + zs[k + 1]);
    link('C' + p, 'H' + p + '-0.4'); link('Lt' + p, 'H' + p + '6.2');
  });
  node('Bc5', 0, G1, -0.4); link('BbL', 'Bc5', 'BbR');
  bedrooms.forEach((b, k) => { const id = 'room' + k, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; node(id, cx, G1, cz); const hp = b.door < 0 ? 'L' : 'R';
    const hz = [13.5, 7.3, 6.2, 1.1, -0.4, -5.1, -11.3, -17.5, -23.7, -29.9, -36.1, -42.3].reduce((a, z) => Math.abs(z - b.dz) < Math.abs(a - b.dz) ? z : a); node('dr' + k, b.door, G1, b.dz); link(id, 'dr' + k, 'H' + hp + hz); b.node = id; });
  const nearestNode = (p) => { let best = null, bd = 1e9; for (const id in N) { const q = N[id]; const d = Math.hypot(q.x - p.x, (q.y - p.y) * 3, q.z - p.z); if (d < bd) { bd = d; best = id; } } return best; };
  const path = (a, b) => { if (a === b) return [b]; const prev = { [a]: null }, q = [a]; while (q.length) { const c = q.shift(); if (c === b) break; for (const n of E[c]) if (!(n in prev)) { prev[n] = c; q.push(n); } } if (!(b in prev)) return [b]; const out = []; let c = b; while (c !== a) { out.unshift(c); c = prev[c]; } return out; };
  // line of sight against the walls and floors (axis-aligned boxes: cheap slab test)
  const blockers = level.colliders.filter(c => c.min && (c.max.y - c.min.y > 1.2 || (c.max.x - c.min.x > 2 && c.max.z - c.min.z > 2)) && !c.door);
  const seg = (a, b) => { const d = b.clone().sub(a); for (const c of blockers) { let t0 = 0, t1 = 1, ok = true; for (const ax of ['x', 'y', 'z']) { if (Math.abs(d[ax]) < 1e-6) { if (a[ax] < c.min[ax] || a[ax] > c.max[ax]) { ok = false; break; } continue; } let u0 = (c.min[ax] - a[ax]) / d[ax], u1 = (c.max[ax] - a[ax]) / d[ax]; if (u0 > u1) [u0, u1] = [u1, u0]; t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); if (t0 > t1) { ok = false; break; } } if (ok && t1 > 0.02 && t0 < 0.98) return false; } return true; };

  // --- there is no key. The front door never opens. The only way out is to let it catch you. ---
  const doorLines = ['It won\u2019t open.', 'Locked. It was always locked.', 'You pull until your hands hurt. Nothing.', 'Something on the other side is holding it shut.'];
  let doorTries = 0;
  level.interactables.push({ pos: new V3(0, 1.5, 15.3), r: 2.2, enabled: () => level.playerActive, label: 'Try the front door', action: () => { game.audio.sfx('door', 0.5); game.ui.whisper(doorLines[Math.min(doorLines.length - 1, doorTries++)], '', 3); if (doorTries === 3) game.ui.objective('There\u2019s no way out. Not while you\u2019re awake in here.', 'Escape the house'); } });
  // --- hiding in wardrobes ---
  let hidden = null;
  bedrooms.forEach(b => { const cx = (b.x0 + b.x1) / 2, wp = new V3(cx, G1 + 1.0, b.z0 + 1.1);
    level.interactables.push({ pos: wp, r: 1.6, enabled: () => !hidden, label: 'Hide in the wardrobe', action: () => hide(new V3(cx, G1 + 1.55, b.z0 + 0.5)) }); });
  const slats = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:25;pointer-events:none;opacity:0;transition:opacity .4s;background:repeating-linear-gradient(90deg,#000 0 46px,transparent 46px 58px),radial-gradient(ellipse at center,transparent 30%,#000 90%)'; document.body.append(d); return d; })();
  const hide = (at) => { hidden = { at, back: game.player.pos.clone(), yaw: game.player.yaw, seenGoingIn: gs.state === 'hunt' && gs.sees && ghost.position.distanceTo(game.player.pos) < 9 }; level.playerActive = false; slats.style.opacity = 1; game.audio.sfx('door', 0.4); game.ui.whisper('Hold your breath. Press E to come out.', '', 3); };
  const unhide = () => { const h = hidden; hidden = null; slats.style.opacity = 0; game.player.place(h.back.x, h.back.y, h.back.z, h.yaw); level.playerActive = true; game.audio.sfx('door', 0.4); };

  // --- ghost brain ---
  const gs = { grace: 0, state: 'asleep', route: [], target: null, lastSeen: null, lostT: 0, sees: false, t0: 0, look: 0 };
  const speedNow = () => { if (game.t < gs.grace) return 0; return gs.state === 'hunt' ? Math.min(7.6, 3.6 + Math.max(0, game.t - gs.t0) * 0.045) : 2.8; };
  const goTo = (id) => { gs.route = path(nearestNode(ghost.position), id); };
  const wander = () => { const ids = Object.keys(N); goTo(ids[Math.floor(Math.random() * ids.length)]); };

  // --- cutscene: the lights die, something knocks, and the red door opens ---
  let cutDone = false;
  const sparks = particles({ count: 60, area: [0.2, 0.2, 0.2], center: [-7, G1 - 1.55, -22.5], color: 0xffd080, size: 0.06, opacity: 0, drift: [0, -3, 0], seed: 4 }); scene.add(sparks);
  const peek = new THREE.Group(); peek.visible = false; scene.add(peek);
  peek.add(mesh(G.sph(0.09, 2), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, 0, 0, false)); const peekEye = mesh(G.sph(0.03, 1), glow(0xff2010, 12), 0, 0, 0.06, false); peek.add(peekEye);
  peek.position.set(7.86, 1.72, -24.05);
  const redFill = new THREE.PointLight(0xff1a10, 0, 14, 1.4); scene.add(redFill);
  const moonbeam = new THREE.PointLight(0x7a90d0, 0, 12, 1.4); moonbeam.position.set(-7, 4.4, -13); scene.add(moonbeam);
  const cutscene = async () => {
    cutDone = true; level.playerActive = false;
    const cam = game.camera, P = game.player;
    const save = { p: cam.position.clone(), q: cam.quaternion.clone() };
    game.ui.showHud(false);
    // 1) silence. the lights go, one at a time, from the far end of the house toward you
    horror.hush(true, 1.2);
    const order = lights.slice().sort((a, b) => b.l.position.distanceTo(P.pos) - a.l.position.distanceTo(P.pos));
    for (const o of order) { if (o.l === bulbL) continue; for (let k = 0; k < 3; k++) { o.l.intensity = 0; await wait(50); o.l.intensity = o.base; await wait(40 + Math.random() * 60); } o.base = 0; o.l.intensity = 0; game.audio.sfx('step', 0.15); await wait(120); }
    await game.anim(1.0, k => { hemi.intensity = lerp(0.6, 0.22, k); moon.intensity = lerp(0.5, 0.3, k); });
    moonbeam.intensity = 1.6;
    // the bulb over the stairs swings hard, then pops
    await game.anim(1.2, k => { bulb.rotation.z = Math.sin(k * 18) * 0.5 * (1 - k * 0.3); });
    horror.pop(); bulbL.intensity = 0; bulb.children[1].visible = false; sparks.material.opacity = 1; bulbDead = true;
    await wait(1400);
    // 2) through the wall, a music box starts to play, winding down
    const q0 = cam.quaternion.clone(), m = new THREE.Matrix4().lookAt(cam.position, new V3(0, cam.position.y, cam.position.z), new V3(0, 1, 0)), q1 = new THREE.Quaternion().setFromRotationMatrix(m);
    horror.lullaby(0.16, 0.85);
    await game.anim(5.5, k => { cam.quaternion.slerpQuaternions(q0, q1, smooth(Math.min(1, k * 1.4))); });
    // 3) three knocks on the wall. a pause. then one right behind you
    for (let k = 0; k < 3; k++) { horror.knock(0.55, 0.7); game.player.shake = 0.25; await wait(560); }
    await wait(2100);
    horror.knock(1.2, 0); horror.knock(0.8, -0.1); game.player.shake = 1.2; game.ui.flash('#000', 200);
    await wait(400);
    // 4) the red room: dark except the glow under the door
    await game.ui.fade(true, 150);
    cam.position.set(7.2, 1.62, -17.5); cam.lookAt(7.3, 1.65, -24);
    redSpot.intensity = 1.2; crackGlow.material.emissiveIntensity = 3; redM.emissiveIntensity = 0.12; hemi.intensity = 0.04; moon.intensity = 0.04;
    await game.ui.fade(false, 900);
    await game.anim(3.0, k => { cam.position.z = -17.5 - smooth(k) * 2.2; cam.lookAt(7.4, 1.68, -24); });
    // the door opens a crack, and something looks out
    horror.knock(0.2, 0.1);
    await game.anim(1.0, k => { leaf.rotation.y = -smooth(k) * 0.1; crackGlow.material.emissiveIntensity = 3 + k * 6; });
    peek.visible = true;
    await game.anim(1.6, k => { peekEye.scale.setScalar(1 + Math.sin(k * 40) * 0.1); cam.position.z -= 0.004; cam.lookAt(7.6, 1.7, -24); });
    // slam
    leaf.rotation.y = 0; peek.visible = false; horror.slam(); game.player.shake = 1.5; crackGlow.material.emissiveIntensity = 0.5;
    await game.ui.fade(true, 60);
    await wait(800);  // black, and silence
    // 5) it bursts out
    cam.position.set(7.1, 1.6, -19.6); cam.lookAt(7, 1.5, -24);
    ghost.visible = true; ghost.position.set(7, 0.2, -24.4); ghost.rotation.y = 0; ghost.userData.mouth.scale.y = 2.0;
    await game.ui.fade(false, 60);
    horror.hush(false, 0.05); horror.doorSting(); horror.scream(); leaf.rotation.y = -1.45; redM.emissiveIntensity = 0.9; redSpot.intensity = 40; crackGlow.material.emissiveIntensity = 15; game.ui.flash('#a00', 250); game.player.shake = 2.2;
    await game.anim(0.55, k => { ghost.position.z = -24.4 + Math.pow(k, 1.6) * 4.0; ghost.position.y = 0.2 + k * 0.25; ghost.userData.update(0.016, game.t); });
    await game.ui.fade(true, 80);
    // 6) back in the stair room, and everything is red now
    cam.position.copy(save.p); cam.quaternion.copy(save.q);
    redFill.position.set(P.pos.x, 3.5, P.pos.z); redFill.intensity = 3; hemi.color.setHex(0x5a1a1a); hemi.intensity = 0.35;
    ghost.position.copy(N.RD); ghost.userData.mouth.scale.y = 1.1; gs.state = 'hunt'; gs.t0 = game.t + 4; gs.grace = game.t + 3.5; gs.lastSeen = P.pos.clone(); gs.lostT = 0;
    await game.ui.fade(false, 200);
    game.ui.showHud(true);
    game.ui.card([{ t: 'RUN', cls: 'big' }], { gap: 500, hold: true }).then(() => game.ui.hideCard());
    level.playerActive = true;
    game.ui.objective('Get out of the house.', level.inGame ? 'NIGHTMARE!' : 'Escape the house');
  };
  let bulbDead = false;
  // --- caught ---
  let busy = false;
  const caught = async () => {
    busy = true; level.playerActive = false; if (hidden) { slats.style.opacity = 0; hidden = null; }
    const cam = game.camera, f = new V3(); cam.getWorldDirection(f);
    ghost.position.copy(cam.position).addScaledVector(f, 1.6); ghost.position.y = cam.position.y - 1.85; ghost.lookAt(cam.position.x, ghost.position.y, cam.position.z);
    ghost.userData.mouth.scale.y = 2.0; horror.scream(); game.player.shake = 2;
    await game.anim(0.45, k => { ghost.position.addScaledVector(f, -k * 0.06); });
    game.ui.flash('#600', 500); await game.ui.fade(true, 200);
    horror.stop(0.3);
    await wait(900);
    await game.ui.card(level.inGame ? [{ t: 'It has you.', cls: 'big' }, { t: 'And then the house lets go, and you fall on through the static into someone else\u2019s dream.', cls: 'dim' }] : [{ t: 'You wake up.', cls: 'big' }, { t: 'Sheets soaked. Heart hammering. Somewhere in the house, a door clicks shut.', cls: 'dim' }], { gap: 1800 });
    level.onWin && level.onWin();
  };
  const inStairRoom = p => p.x > -14 && p.x < 0 && p.z > -24 && p.z < -10 && p.y > -1 && p.y < 3;
  const inRedRoom = p => p.x > 0 && p.x < 14 && p.z > -24 && p.z < -10 && p.y > -1 && p.y < 3;
  let losT = 0, sightCd = 0;
  level.update = (dt, t) => {
    motes.userData.update(dt, t); heat.userData.update(dt, t);
    lights.forEach(o => { if (o.l === bulbL && bulbDead) return; o.l.intensity = o.base * (0.9 + Math.sin(t * 9 + o.ph) * 0.06 + Math.sin(t * 23 + o.ph * 3) * 0.04); });
    if (!cutDone) bulb.rotation.z = Math.sin(t * 0.9) * 0.12; bulbL.position.x = -7 + Math.sin(t * 0.9) * -0.15;
    if (!bulbDead && Math.random() < 0.006) bulbL.intensity = 0.2;
    if (bulbDead) { bulbL.intensity = 0; sparks.userData.update(dt, t); sparks.material.opacity = Math.max(0, sparks.material.opacity - dt * 0.8); }
    chand.rotation.y = Math.sin(t * 0.2) * 0.05;
    grateGlow.material.emissiveIntensity = 3 + Math.sin(t * 1.7) * 1 + Math.sin(t * 6.3) * 0.4; furnL.intensity = 9 + Math.sin(t * 1.7) * 3;
    if (!cutDone) crackGlow.material.emissiveIntensity = 4 + Math.sin(t * 2.3) * 2;
    if (redFill.intensity > 0) { redFill.position.lerp(new V3(game.player.pos.x, 3.5, game.player.pos.z), Math.min(1, dt * 2)); redFill.intensity = 2.6 + Math.sin(t * 1.8) * 0.6; }
    const P = game.player.pos;
    if ((P.y < BASE - 4 || Math.abs(P.x) > 30 || P.z > 18 || P.z < -48) && level.playerActive) { game.player.place(0, 0.1, 13, 0); game.ui.whisper('You blink, and you\u2019re back in the front hall.', '', 3); }
    if (hidden) { game.camera.position.copy(hidden.at); if (game.input.hit('KeyE') && !busy) unhide(); }
    if (ghost.visible) ghost.userData.update(dt, t);
    if (!cutDone && level.playerActive && (inStairRoom(P) || inRedRoom(P))) cutscene();
    // --- ghost ---
    if (gs.state !== 'asleep' && !busy && level.playerActive !== null) {
      const eye = new V3(P.x, P.y + 1.4, P.z), gEye = ghost.position.clone().add(new V3(0, 1.6, 0));
      sightCd -= dt;
      if (sightCd <= 0) { sightCd = 0.15; const d = gEye.distanceTo(eye); gs.sees = !hidden && d < 24 && seg(gEye, eye); }
      const heard = !hidden && game.player.sprinting && ghost.position.distanceTo(P) < 11;
      if (gs.sees || heard) { if (gs.state !== 'hunt') { gs.state = 'hunt'; gs.t0 = Math.min(gs.t0 || game.t, game.t); } gs.lastSeen = P.clone(); gs.lostT = 0; gs.route = []; }
      else if (gs.state === 'hunt') { gs.lostT += dt; if (!gs.route.length && gs.lastSeen) goTo(nearestNode(gs.lastSeen)); if (gs.lostT > 6) { gs.state = 'search'; wander(); } }
      if (hidden && hidden.seenGoingIn && gs.state === 'hunt') gs.lastSeen = hidden.at.clone().setY(G1);
      // move
      let target;
      if (gs.state === 'hunt' && (gs.sees || heard)) target = P.clone();
      else { if (!gs.route.length) wander(); target = N[gs.route[0]]; if (target && ghost.position.distanceTo(target) < 0.5) { gs.route.shift(); target = N[gs.route[0]] || target; } }
      if (target) {
        const to = target.clone().sub(ghost.position), dist = to.length();
        const sp = speedNow() * (gs.state === 'hunt' ? 1 : 1);
        if (dist > 0.01) ghost.position.addScaledVector(to.normalize(), Math.min(dist, sp * dt));
        const look = gs.state === 'hunt' ? Math.atan2(P.x - ghost.position.x, P.z - ghost.position.z) : Math.atan2(to.x, to.z);
        let dy = look - ghost.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); ghost.rotation.y += dy * Math.min(1, dt * 6);
      }
      // got you
      const reach = ghost.position.clone().add(new V3(0, 0.9, 0)).distanceTo(new V3(P.x, P.y + 0.9, P.z));
      if (!hidden && reach < 1.25 && level.playerActive) caught();
      if (hidden && hidden.seenGoingIn && ghost.position.distanceTo(hidden.at) < 1.6) caught();
      const near = clamp(1 - ghost.position.distanceTo(P) / 22, 0, 1) * (hidden ? 0.8 : 1);
      horror.update(dt, near, gs.state === 'hunt');
      game.setFx({ desat: near * 0.5, vig: 0.35 + near * 0.6, aberr: near * near * 1.5, warp: near * near * 0.3 });
    } else horror.update(dt, 0, false);
    // it starts searching on its own if you take too long
    if (!cutDone && game.t - (level.t0 || 0) > 150 && level.playerActive) { cutDone = true; ghost.visible = true; ghost.position.copy(N.RD); leaf.rotation.y = -1.45; gs.state = 'search'; horror.doorSting(); game.ui.whisper('Somewhere at the back of the house, a door creaks open.', '', 4); }
  };
  level.start = async () => {
    game.audio.bed(null); horror.start();
    game.player.place(0, 0.1, 13, 0); level.t0 = game.t;
    game.ui.showHud(true); game.ui.lucidity(100, false); game.ui.inventory([]);
    await game.ui.card([{ t: 'ESCAPE THE HOUSE', cls: 'big' }], { gap: 1600 });
    level.playerActive = true;
    game.ui.objective('Get out of the house.', level.inGame ? 'NIGHTMARE!' : 'Escape the house');
  };
  level.exit = () => { horror.stop(0.5); slats.remove(); };
  level.ghost = ghost; level.redLeaf = leaf;
  return level;
}
