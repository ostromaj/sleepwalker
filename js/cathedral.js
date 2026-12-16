// Tobias's dream: the flooded chapel where he said goodbye. Grief rises like water; memories are the only light.
import * as THREE from 'three';
import { V3, rng, mat, glow, mesh, particles, waterPlane, clamp, smooth, lerp, damp, wait, mergeStatic } from './util.js';
import { makePerson, LOOKS, G } from './models.js';
import { dreamKit } from './dreamkit.js';

export function createCathedral(game) {
  const scene = new THREE.Scene();
  const R = rng(33);
  const level = { lookId: 'cathedral', scene, colliders: [], interactables: [], playerActive: false, bloom: { strength: 0.7, radius: 0.7, threshold: 0.72 }, fov: 72 };
  const K = dreamKit(game, level);
  K.drain = 0.55;

  // ---------- atmosphere ----------
  scene.background = new THREE.Color(0x0a1024);
  scene.fog = new THREE.FogExp2(0x121a3a, 0.016);
  const hemi = new THREE.HemisphereLight(0x7088d0, 0x1a1830, 0.95); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xa8bcff, 1.7); moon.position.set(-30, 40, 10); moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048); const sc = moon.shadow.camera; sc.left = sc.bottom = -40; sc.right = sc.top = 40; sc.far = 150; moon.shadow.bias = -0.0005;
  scene.add(moon, moon.target);
  const emberLight = new THREE.PointLight(0xffa040, 4.5, 16, 1.4); scene.add(emberLight); emberLight.userData.noAssemble = true;
  const dust = particles({ count: 500, area: [44, 18, 80], center: [0, 0, -36], color: 0xa8c0ff, size: 0.06, opacity: 0.5, drift: [0, -0.05, 0], seed: 11 });
  dust.userData.noAssemble = true; scene.add(dust);

  const stone = mat(0x6d7284, { detail: 'stone', dscale: 0.9 }), stone2 = mat(0x5a5e70, { detail: 'stone', dscale: 1.4 }), stoneD = mat(0x3c3f52, { detail: 'stone', dscale: 0.7 }), wood = mat(0x5a3f2a, { detail: 'wood', dscale: 2.5 }), gold = mat(0xb8913a, { metalness: 0.7, roughness: 0.35 });
  const solid = (x0, y0, z0, x1, y1, z1, m = stone, vis = true) => {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    let me = null;
    if (vis) { me = mesh(G.box(w, h, d), m, x0 + w / 2, y0 + h / 2, z0 + d / 2); scene.add(me); }
    const c = { min: new V3(x0, y0, z0), max: new V3(x1, y1, z1), active: true }; level.colliders.push(c); return { me, c };
  };

  // ---------- architecture ----------
  // floor
  solid(-24, -2, -78, 24, 0, 4, stone2);
  // checker inlay
  { // worn flagstones, each a slightly different grey, laid in a staggered pattern
    const fg = G.box(1.86, 0.08, 1.86, 0.06), list = [];
    for (let z = 3; z > -66; z -= 1.9) for (let x = -10.9; x < 10.9; x += 1.9) { const ox = (Math.round(z / 1.9) % 2) * 0.95; if (x + ox > 10.4) continue; list.push([x + ox + 0.95, z - 0.95]); }
    const im = new THREE.InstancedMesh(fg, mat(0xffffff, { detail: 'stone', dscale: 1.6 }), list.length); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    list.forEach(([x, z], i) => { q.setFromEuler(new THREE.Euler(0, (R() - 0.5) * 0.04, 0)); m4.compose(new V3(x, 0.0 + R() * 0.02, z), q, new V3(1, 1, 1)); im.setMatrixAt(i, m4); const v = 0.3 + R() * 0.16; c.setRGB(v, v * 1.02, v * 1.12); im.setColorAt(i, c); });
    im.receiveShadow = true; scene.add(im);
  }
  const H = 20;
  // left wall with chapel opening z -22..-14 and transept opening -52..-42
  solid(-12, 0, -42, -11, H, -22); solid(-12, 0, -14, -11, H, 4); solid(-12, 0, -66, -11, H, -52);
  solid(-12, 6, -22, -11, H, -14); solid(-12, 8, -52, -11, H, -42);
  // right wall with chapel opening -34..-26
  solid(11, 0, -26, 12, H, 4); solid(11, 0, -42, 12, H, -34); solid(11, 0, -66, 12, H, -52);
  solid(11, 6, -34, 12, H, -26); solid(11, 8, -52, 12, H, -42);
  // entrance wall (closed doors behind you)
  solid(-12, 0, 3, 12, H, 4);
  const doors = mesh(G.box(4, 7, 0.3), wood, 0, 3.5, 2.8); scene.add(doors);
  // apse wall with tower door gap x 9..11
  solid(-12, 0, -67, 9, H, -66); solid(11, 0, -67, 12, H, -66); solid(9, 4, -67, 11, H, -66);
  // chapels
  solid(-20, 0, -23, -12, 1.6, -13, stone2); solid(-21, 0, -24, -20, 10, -12); solid(-20, 0, -24, -12, 10, -23); solid(-20, 0, -13, -12, 10, -12);
  // steps into left chapel (from the nave side)
  [[0.4, -10.9], [0.8, -11.4], [1.2, -11.9]].forEach(([y, x]) => solid(x - 0.5, -1, -19.5, x, y, -16.5, stone2));
  solid(12, 0, -35, 20, 1.6, -25, stone2);
  { const fp = mesh(G.box(1.4, 0.9, 2.2), wood, 10.9, 0.45, -30); fp.rotation.y = 0.2; scene.add(fp); level.colliders.push({ min: new V3(10.2, -1, -31.1), max: new V3(11.6, 0.9, -28.9), active: true }); } solid(20, 0, -36, 21, 10, -24); solid(12, 0, -36, 20, 10, -35); solid(12, 0, -25, 20, 10, -24);
  // transept
  solid(-24, 0, -53, -12, H, -52); solid(-24, 0, -42, -12, H, -41); solid(-24, 0, -53, -23, H, -41);
  solid(12, 0, -53, 24, H, -52); solid(12, 0, -42, 24, H, -41); solid(23, 0, -53, 24, H, -41);
  // balconies
  solid(-23, 0, -51.5, -16, 3.2, -42.5, stone2); solid(16, 0, -51.5, 23, 3.2, -42.5, stone2);
  // left balcony stairs (intact)
  for (let i = 0; i < 6; i++) solid(-11.8 - i * 0.7 - 0.7, -1, -44.2, -11.8 - i * 0.7, 0.45 + i * 0.45, -42.5, stone2);
  // right balcony stairs (broken — jump)
  solid(12.4, -1, -45, 13.6, 0.95, -43.4, wood); solid(14.0, -1, -47.2, 14.9, 1.9, -45.9, stone2); solid(15.1, -1, -49.6, 15.9, 2.75, -48.4, stone2);
  // altar platform + steps
  solid(-8, 0, -66, 8, 1.2, -57); solid(-6, 0, -57, 6, 0.8, -56.2, stone2); solid(-6, 0, -56.2, 6, 0.4, -55.4, stone2);
  // ceiling (dark) and roof beams
  scene.add(mesh(G.box(24, 0.6, 72), stoneD, 0, H + 0.3, -31, false));
  // pillars + arches
  for (let z = -6; z >= -54; z -= 8) [-6, 6].forEach(x => {
    scene.add(mesh(G.cyl(0.75, 0.85, H, 16), stone, x, H / 2, z));
    for (let f = 0; f < 8; f++) { const a = f / 8 * Math.PI * 2; scene.add(mesh(G.cyl(0.12, 0.12, H - 1.5, 6), stone2, x + Math.cos(a) * 0.78, H / 2, z + Math.sin(a) * 0.78)); }
    scene.add(mesh(G.box(2, 0.8, 2), stone2, x, 0.4, z));
    scene.add(mesh(G.box(1.9, 0.6, 1.9), stone2, x, 12.3, z));
    level.colliders.push({ cyl: true, x, z, r: 0.85, y0: -1, y1: H, active: true });
    if (z > -54) { const arch = mesh(new THREE.TorusGeometry(4, 0.45, 5, 12, Math.PI), stone, x, 12.6, z - 4); arch.rotation.y = Math.PI / 2; scene.add(arch); }
  });
  // pews
  for (let z = -7; z >= -38; z -= 2.8) [-3.2, 3.2].forEach((x, s) => {
    if (R() < 0.12) return;
    const tilt = (R() - 0.5) * 0.15;
    const g = new THREE.Group(); g.position.set(x + (R() - 0.5) * 0.3, 0, z); g.rotation.y = tilt;
    g.add(mesh(G.box(3.8, 0.12, 0.7), wood, 0, 0.55, 0)); g.add(mesh(G.box(3.8, 0.9, 0.12), wood, 0, 0.95, -0.35));
    [-1.85, 1.85].forEach(xx => { g.add(mesh(G.box(0.12, 1.15, 0.78, 0.03), wood, xx, 0.58, -0.02)); const fin = mesh(G.cone(0.16, 0.34, 4), wood, xx, 1.3, -0.3); fin.rotation.y = Math.PI / 4; g.add(fin); });
    g.add(mesh(G.box(3.5, 0.1, 0.22, 0.03), mat(0x6a2a32, { detail: 'fabric' }), 0, 0.12, 0.55));
    for (let b = 0; b < 3; b++) if (R() > 0.4) { const bk = mesh(G.box(0.22, 0.05, 0.3, 0.01), mat([0x3a1a1a, 0x1a2a3a, 0x2a2a1a][b]), -1.2 + b * 1.1 + R() * 0.3, 0.63, 0.05); bk.rotation.y = R() - 0.5; g.add(bk); }
    scene.add(g);
    level.colliders.push({ min: new V3(x - 1.95, -1, z - 0.42), max: new V3(x + 1.95, 0.61, z + 0.38), active: true });
  });
  // tall windows (blue glass) with moonbeams
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a1030, emissive: 0x3d63d8, emissiveIntensity: 1.3 });
  const beamM = new THREE.MeshBasicMaterial({ color: 0x8fa8ff, transparent: true, opacity: 0.022, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false });
  const winShape = (() => { const s = new THREE.Shape(); s.moveTo(-1, 0); s.lineTo(-1, 4); s.quadraticCurveTo(-1, 5.6, 0, 6.4); s.quadraticCurveTo(1, 5.6, 1, 4); s.lineTo(1, 0); s.lineTo(-1, 0); return s; })();
  const winGeo = new THREE.ShapeGeometry(winShape);
  for (let z = -10; z >= -62; z -= 8) [-1, 1].forEach(s => {
    if (z < -40 && z > -54) return;
    const w = new THREE.Mesh(winGeo, glass); w.position.set(s * 10.95, 7.5, z); w.rotation.y = -s * Math.PI / 2; scene.add(w);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 2.0, 15, 10, 1, true), beamM);
    beam.position.set(s * 6.5, 6, z - 1.5); beam.rotation.z = s * 0.75; beam.rotation.x = 0.15; scene.add(beam); beam.userData.noAssemble = true;
  });
  // ---------- gothic detail: rib vaults, pilasters, blind arcades, tracery, chandeliers, banners ----------
  {
    const deco = new THREE.Group(); scene.add(deco);
    const tube = (pts, r, m) => deco.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 6), m));
    const cubic = (a, b, c, d, n = 24) => new THREE.CubicBezierCurve3(a, b, c, d).getPoints(n);
    // vault ribs: a pointed arch across the nave at every bay, diagonals between, a gilded boss where they cross
    const bays = []; for (let z = -2; z >= -66; z -= 8) bays.push(z);
    bays.forEach(z => tube(cubic(new V3(-10.9, 13, z), new V3(-10.9, 18.6, z), new V3(-4, H - 0.25, z), new V3(0, H - 0.25, z)).concat(cubic(new V3(0, H - 0.25, z), new V3(4, H - 0.25, z), new V3(10.9, 18.6, z), new V3(10.9, 13, z)).slice(1)), 0.24, stone2));
    for (let i = 0; i < bays.length - 1; i++) { const z1 = bays[i], z2 = bays[i + 1], zm = (z1 + z2) / 2;
      [[-1, 1], [1, -1]].forEach(([a, b]) => tube(cubic(new V3(a * 10.9, 13, z1), new V3(a * 9, 18.8, z1 - 1), new V3(a * 2.5, H - 0.3, zm + 1.2), new V3(0, H - 0.3, zm)).concat(cubic(new V3(0, H - 0.3, zm), new V3(b * 2.5, H - 0.3, zm - 1.2), new V3(b * 9, 18.8, z2 + 1), new V3(b * 10.9, 13, z2)).slice(1)), 0.17, stone2));
      deco.add(mesh(G.sph(0.42, 1), gold, 0, H - 0.45, zm, false)); }
    // ceiling webbing between ribs reads darker
    // pilasters + capitals on the walls where the ribs land
    const inOpening = (s2, z) => s2 < 0 ? ((z < -14 && z > -22) || (z < -42 && z > -52)) : ((z < -26 && z > -34) || (z < -42 && z > -52));
    bays.forEach(z => [-1, 1].forEach(s2 => {
      if (inOpening(s2, z) || z > 2 || z < -65) return;
      const x = s2 * 10.85;
      deco.add(mesh(G.box(0.4, 13, 0.9, 0.06), stone, x, 6.5, z));
      deco.add(mesh(G.box(0.62, 0.7, 1.2, 0.08), stone2, x, 0.35, z));
      deco.add(mesh(G.box(0.7, 0.5, 1.3, 0.08), stone2, x, 12.9, z));
      for (let k = 0; k < 5; k++) { const lf = mesh(G.cone(0.14, 0.5, 4), stone2, x - s2 * 0.25, 12.45, z - 0.5 + k * 0.25); lf.rotation.z = s2 * 2.6; deco.add(lf); }
    }));
    // stringcourses: moulded bands running the length of each wall
    [[-1, -66, 4], [1, -66, 4]].forEach(([s2, z0, z1]) => [7.0, 14.6].forEach(y => deco.add(mesh(G.box(0.3, 0.32, z1 - z0, 0.08), stone2, s2 * 10.88, y, (z0 + z1) / 2, false))));
    // blind arcade: little pointed arches and colonnettes along the lower walls
    for (let z = 2.5; z > -65.5; z -= 1.6) [-1, 1].forEach(s2 => {
      if (inOpening(s2, z + 0.8) || inOpening(s2, z - 0.8)) return;
      const x = s2 * 10.9;
      deco.add(mesh(G.cyl(0.07, 0.07, 3.2, 6), stone2, x, 1.6, z));
      const ar = mesh(new THREE.TorusGeometry(0.8, 0.07, 4, 10, Math.PI), stone2, x, 3.2, z - 0.8, false); ar.rotation.y = Math.PI / 2; ar.scale.y = 1.25; deco.add(ar);
    });
    // window tracery: stone frames, a centre mullion and a little rose at the top of each lancet
    const frameShape = (() => { const o = new THREE.Shape(); o.moveTo(-1.25, -0.2); o.lineTo(-1.25, 4); o.quadraticCurveTo(-1.25, 5.85, 0, 6.75); o.quadraticCurveTo(1.25, 5.85, 1.25, 4); o.lineTo(1.25, -0.2); o.lineTo(-1.25, -0.2); o.holes.push(new THREE.Path(winShape.getPoints(20))); return o; })();
    const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.25, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
    for (let z = -10; z >= -62; z -= 8) [-1, 1].forEach(s2 => {
      if (z < -40 && z > -54) return;
      const f = new THREE.Mesh(frameGeo, stone2); f.position.set(s2 * 10.9, 7.5, z); f.rotation.y = -s2 * Math.PI / 2; deco.add(f);
      const mu = mesh(G.box(0.12, 4.6, 0.12, 0.02), stone2, s2 * 10.85, 9.8, z); deco.add(mu);
      const ro = mesh(new THREE.TorusGeometry(0.42, 0.07, 5, 16), stone2, s2 * 10.85, 12.75, z); ro.rotation.y = Math.PI / 2; deco.add(ro);
      // a hanging banner between windows
      if (R() > 0.35) { const bz = z + 4; if (!inOpening(s2, bz)) { const bn = mesh(G.box(0.04, 3.6, 1.4, 0.01), mat(s2 < 0 ? 0x5a1a2a : 0x1f2f5a, { detail: 'fabric', dscale: 3 }), s2 * 10.75, 9.4, bz); deco.add(bn); deco.add(mesh(G.box(0.05, 0.12, 1.5, 0.02), gold, s2 * 10.72, 11.25, bz)); deco.add(mesh(G.cone(0.72, 0.6, 3), mat(s2 < 0 ? 0x5a1a2a : 0x1f2f5a, { detail: 'fabric', dscale: 3 }), s2 * 10.75, 7.35, bz)).children; } }
    });
    // pillar bases and capitals with carved leaves
    for (let z = -6; z >= -54; z -= 8) [-6, 6].forEach(x => {
      deco.add(mesh(new THREE.TorusGeometry(0.95, 0.16, 6, 20), stone2, x, 0.85, z, false)).children;
      deco.children[deco.children.length - 1].rotation.x = Math.PI / 2;
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, lf = mesh(G.cone(0.2, 0.6, 4), stone2, x + Math.sin(a) * 0.9, 11.85, z + Math.cos(a) * 0.9); lf.rotation.set(Math.cos(a) * 2.6, 0, -Math.sin(a) * 2.6); deco.add(lf); }
    });
    // lilies on the altar, for Ada
    for (let i = 0; i < 2; i++) { const vx = i ? 1.4 : -1.4; deco.add(mesh(G.cyl(0.16, 0.12, 0.45, 10), mat(0xd8d2c4), vx, 2.55, -62.9));
      for (let k = 0; k < 5; k++) { const a = k * 1.25 + i, st = new V3(vx + Math.sin(a) * 0.2, 3.25, -62.9 + Math.cos(a) * 0.2); tube([new V3(vx, 2.7, -62.9), st], 0.015, mat(0x4a7a3a, { detail: false })); const fl = mesh(G.cone(0.13, 0.3, 6), mat(0xf6f2ea, { detail: false }), st.x, st.y + 0.1, st.z); deco.add(fl); } }
    mergeStatic(deco, scene);
  }
  // iron chandeliers hanging in the nave (unlit until the braziers burn)
  const chandeliers = [];
  [-14, -30, -46].forEach(z => {
    const ch = new THREE.Group(); ch.position.set(0, 13.5, z); scene.add(ch);
    ch.add(mesh(G.cyl(0.03, 0.03, 6.2, 4), mat(0x2a2a2e, { metalness: 0.6 }), 0, 3.1, 0, false));
    const ring = mesh(new THREE.TorusGeometry(1.4, 0.07, 6, 28), mat(0x2a2a2e, { metalness: 0.6, roughness: 0.4 }), 0, 0, 0, false); ring.rotation.x = Math.PI / 2; ch.add(ring);
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI; const sp = mesh(G.box(2.8, 0.04, 0.04, 0), mat(0x2a2a2e, { metalness: 0.6 }), 0, 0.5, 0, false); sp.rotation.set(0, a, 0.36); ch.add(sp); }
    const flames = [];
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; ch.add(mesh(G.cyl(0.05, 0.05, 0.28, 6), mat(0xf2ead8), Math.sin(a) * 1.4, 0.18, Math.cos(a) * 1.4, false)); const f = mesh(G.sph(0.05, 0), glow(0xffb050, 3), Math.sin(a) * 1.4, 0.38, Math.cos(a) * 1.4, false); f.visible = false; ch.add(f); flames.push(f); }
    chandeliers.push({ ch, flames, ph: R() * 6 });
  });
  // rose window
  const roseTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'); g.translate(256, 256); g.fillStyle = '#05070f'; g.beginPath(); g.arc(0, 0, 256, 0, 7); g.fill(); const cols = ['#2f5bd6', '#8a2f8f', '#d6a23a', '#2a9a8a']; for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) { g.save(); g.rotate(i / 12 * Math.PI * 2 + r * 0.26); g.fillStyle = cols[(i + r) % 4]; g.beginPath(); g.ellipse(0, -60 - r * 45, 18 + r * 4, 26 + r * 4, 0, 0, 7); g.fill(); g.restore(); } g.strokeStyle = '#05070f'; g.lineWidth = 10; for (let i = 0; i < 12; i++) { g.save(); g.rotate(i / 12 * Math.PI * 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -256); g.stroke(); g.restore(); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const rose = new THREE.Mesh(new THREE.CircleGeometry(4.2, 32), new THREE.MeshStandardMaterial({ map: roseTex, emissive: 0xffffff, emissiveMap: roseTex, emissiveIntensity: 1.1 }));
  rose.position.set(0, 12.5, -65.9); scene.add(rose);
  // altar furniture + plaque
  scene.add(mesh(G.box(4, 1.1, 1.4), mat(0xd8d2c4), 0, 1.75, -62.8)); level.colliders.push({ min: new V3(-2, 1, -63.5), max: new V3(2, 2.35, -62.1), active: true });
  scene.add(mesh(G.box(4.2, 0.08, 1.6), mat(0x7a1f2b), 0, 2.33, -62.8));
  const plaqueTex = (() => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = '#2b2a2e'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#b8913a'; g.lineWidth = 8; g.strokeRect(12, 12, 488, 232); g.fillStyle = '#d9c48a'; g.textAlign = 'center'; g.font = '600 40px Georgia'; g.fillText('ADA MARLOW', 256, 100); g.font = 'italic 26px Georgia'; g.fillText('Daughter. Mother. Ferrywoman.', 256, 150); g.fillText('The lake keeps her.', 256, 195); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.5), new THREE.MeshStandardMaterial({ map: plaqueTex, emissive: 0xffffff, emissiveMap: plaqueTex, emissiveIntensity: 0.25 })); plaque.position.set(0, 4.2, -65.88); scene.add(plaque);
  // candles scattered (unlit until the altar brazier)
  const candles = [];
  for (let i = 0; i < 14; i++) { const x = -6 + R() * 12, z = -58 - R() * 7; const c = mesh(G.cyl(0.07, 0.07, 0.3 + R() * 0.4, 6), mat(0xf2ead8), x, 1.4, z); scene.add(c); const f = mesh(G.sph(0.05, 0), glow(0xffb050, 3), 0, 0.3, 0, false); f.visible = false; c.add(f); candles.push(f); }
  // floating debris on the water
  const debris = [];
  for (let i = 0; i < 18; i++) { const d = mesh(G.box(0.4 + R() * 1.2, 0.1, 0.2 + R() * 0.4), wood, (R() - 0.5) * 18, 0.3, -5 - R() * 50); d.rotation.y = R() * 6; d.userData.noAssemble = false; scene.add(d); debris.push({ m: d, ph: R() * 10 }); }

  // ---------- water ----------
  const water = waterPlane({ size: 120, deep: 0x020814, shallow: 0x123a6a, sky: 0x2a3f7a, sun: new V3(-0.3, 0.5, 0.2), sunColor: 0x9fb8ff, wave: 0.6, seg: 1 });
  water.userData.u.alpha.value = 0.86; water.position.set(0, 0.35, -36); water.userData.noAssemble = true; scene.add(water);
  let W = 0.35, Wtarget = 0.35, rise = 0.012, breath = 4, inTower = false;

  // ---------- the choir loft (above the doors), reached by a rickety scaffold ----------
  solid(-11, 5.4, -0.2, 11, 6.0, 2.9, wood);
  for (let x = -10; x <= 10; x += 1.2) scene.add(mesh(G.box(0.08, 0.9, 0.08), wood, x, 6.45, -0.15));
  scene.add(mesh(G.box(22, 0.1, 0.1), wood, 0, 6.9, -0.15));
  const scaffold = [[-9.6, -8.2, 0.9], [-9.6, -6.8, 1.4], [-9.6, -5.4, 1.9], [-8.3, -4.4, 2.4, 'c'], [-9.6, -3.3, 3.3], [-9.6, -1.9, 3.8, 'c'], [-8.1, -1.5, 4.7], [-6.7, -0.9, 5.5]];
  scaffold.forEach(([x, z, y, k]) => {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    g.add(mesh(G.box(1.25, 0.16, 1.25, 0.03), wood, 0, -0.08, 0));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(mesh(G.box(0.08, y, 0.08), wood, a * 0.55, -y / 2, b * 0.55)));
    if (k === 'c') K.crumble(g, 0.7); else level.colliders.push({ min: new V3(x - 0.62, y - 0.3, z - 0.62), max: new V3(x + 0.62, y, z + 0.62), active: true });
  });
  // ---------- the organ loft, across floating pews ----------
  solid(-11, 0, -65.8, -8.3, 4.5, -60.6, stone2);
  for (let i = 0; i < 9; i++) scene.add(mesh(G.cyl(0.16, 0.16, 4 + Math.sin(i * 1.3) * 1.5 + i * 0.4, 12), gold, -10.75, 4.5 + (4 + i * 0.4) / 2, -65.2 + i * 0.55));
  [[-9.5, 1.0, -53.2, 0], [-9.7, 1.95, -55.6, 1.3], [-9.4, 2.9, -58.0, 2.6]].forEach(([x, y, z, ph]) => {
    const pw = mesh(G.box(1.4, 0.28, 1.0, 0.05), wood, x, y, z); scene.add(pw);
    K.mover(pw, t => new V3(0, Math.sin(t * 1.3 + ph) * 0.35, 0));
  });
  // ---------- braziers ----------
  const braziers = [];
  const memories = [
    'Ada laughed at storms. Said the lake was only showing off.',
    'She could row before she could walk. Well. Nearly.',
    'Wren has her laugh. She just doesn’t use it anymore.',
    'It should have been me out there that night. It should have been me.',
    'I keep the boat ready. Every night. As if she’s still coming home.',
    'She sang up in the choir loft. Badly. Loudly. Every single Sunday.',
    'I never told her I was proud of her. I thought there\u2019d be time.',
  ];
  const makeBrazier = (x, y, z) => {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    g.add(mesh(G.cyl(0.18, 0.3, 1.0, 8), mat(0x2b2620, { metalness: 0.6, roughness: 0.4 }), 0, 0.5, 0));
    g.add(mesh(G.cyl(0.65, 0.35, 0.35, 10), mat(0x2b2620, { metalness: 0.6, roughness: 0.4 }), 0, 1.15, 0));
    const fl = new THREE.Group(); fl.position.y = 1.35; fl.visible = false; g.add(fl);
    for (let i = 0; i < 4; i++) { const f = mesh(G.cone(0.32 - i * 0.05, 0.9 - i * 0.1, 6), glow(i % 2 ? 0xffd27a : 0xff7a2a, 1.6), (R() - 0.5) * 0.2, 0.4, (R() - 0.5) * 0.2, false); fl.add(f); }
    const light = new THREE.PointLight(0xff9a40, 0, 16, 1.5); light.position.y = 2; g.add(light);
    const sparks = particles({ count: 40, area: [0.8, 3, 0.8], center: [x, y + 1.4, z], color: 0xffb060, size: 0.07, drift: [0, 0.9, 0], seed: Math.floor(x * 3 + z) });
    sparks.visible = false; sparks.userData.noAssemble = true; scene.add(sparks);
    level.colliders.push({ cyl: true, x, z, r: 0.5, y0: y - 1, y1: y + 1.3, active: true });
    const b = { g, fl, light, sparks, lit: false, pos: new V3(x, y, z) };
    braziers.push(b);
    level.interactables.push({ pos: new V3(x, y + 1.3, z), r: 3, enabled: () => !b.lit, label: 'Light it with the ember', action: () => light_(b) });
    return b;
  };
  makeBrazier(-16, 1.6, -18); makeBrazier(16, 1.6, -30); makeBrazier(-19.5, 3.2, -47); makeBrazier(19.5, 3.2, -47); makeBrazier(3, 1.2, -60); makeBrazier(0, 6.0, 1.4); makeBrazier(-9.7, 4.5, -63.4);
  let litCount = 0;
  const light_ = async b => {
    b.lit = true; litCount++;
    b.fl.visible = true; b.sparks.visible = true;
    game.audio.sfx('ignite', 1);
    game.anim(1.2, k => b.light.intensity = smooth(k) * 12);
    Wtarget = Math.max(0.15, Wtarget - 0.55);
    game.lucidity = Math.min(100, game.lucidity + 25);
    game.ui.whisper(memories[litCount - 1], 'TOBIAS', 6);
    const PP = game.player.pos; const cp = K.checkpoint([PP.x, PP.y, PP.z], game.player.yaw, 0.1);
    cp.reached = true; cp.W = Wtarget; K.cp = cp;
    if (b.pos.z < -58) candles.forEach(c => c.visible = true);
    // every two braziers, another chandelier catches
    chandeliers.forEach((c, i) => { if (litCount >= (i + 1) * 2) c.flames.forEach(f => f.visible = true); });
    hush.forEach(h => { if (h.home.distanceTo(b.pos) < 12) h.banished = true; });
    game.ui.objective(litCount < 7 ? `Light the braziers (${litCount} of 7). Stay out of the dark.` : 'All seven are burning.', 'Tobias’s dream');
    if (litCount === 7) { await wait(2500); allLit(); }
  };

  // ---------- Tobias kneeling at the altar ----------
  const tob = makePerson({ ...LOOKS.tobias, hat: null });
  tob.position.set(-1.6, 1.2, -61); tob.rotation.y = Math.PI; tob.userData.st.pose = 'kneel'; scene.add(tob);
  tob.userData.parts.headPivot.rotation.x = 0.4;
  let tobTalked = false;
  level.interactables.push({ pos: new V3(-1.6, 2.3, -61), r: 3, enabled: () => !tobTalked, label: 'Tobias', action: async () => {
    if (litCount < 7) { await game.ui.talk([{ who: 'TOBIAS', t: litCount ? 'Keep them burning. I can’t look at them. Not yet.' : 'Too dark in here. Always too dark. I can never find the light.' }]); return; }
    tobTalked = true;
    await game.ui.talk([
      { who: 'TOBIAS', t: 'You lit them. All of them. I couldn’t even look at them.' },
      { who: 'TOBIAS', t: 'The bell’s up in the tower. I never rang it for her. If I ring it… then it’s real.', choices: [
        { t: 'It’s already real, Tobias.', then: [{ who: 'TOBIAS', t: '…Aye. I know. I know it is.' }] },
        { t: 'You don’t have to ring it alone.', then: [{ who: 'TOBIAS', t: '…Nobody’s offered that before. Nobody’s dared.' }] },
      ] },
      { who: 'TOBIAS', t: 'Go on, then. Up you go. I’ll listen from down here.' },
    ]);
    openTower();
  } });
  const allLit = () => {
    game.ui.whisper('The water stops rising. Somewhere above, metal groans.', '', 4);
    rise = 0; tob.userData.st.pose = 'stand'; tob.position.y = 1.2; tob.userData.parts.headPivot.rotation.x = 0;
    game.ui.objective('Talk to Tobias at the altar.', 'Tobias’s dream');
  };

  // ---------- the bell tower ----------
  const towerDoor = mesh(G.box(2, 4, 0.25), wood, 10, 2, -66.4); scene.add(towerDoor);
  const doorCol = { min: new V3(9, 0, -67), max: new V3(11, 4, -65.8), active: true }; level.colliders.push(doorCol);
  const TX = 10, TZ = -72;
  // tower shell
  solid(5, 0, -77, 6, 37, -67); solid(14, 0, -77, 15, 37, -67); solid(5, 0, -78, 15, 37, -77); solid(5, 0, -68, 9, 37, -67); solid(11, 0, -68, 15, 37, -67); solid(9, 4, -68, 11, 30, -67);
  // spiral steps hugging the walls
  const steps = []; const NS = 66, RISE = 0.45; const inset = 0.95;
  const corners = [[6 + inset, -68 - inset], [14 - inset, -68 - inset], [14 - inset, -76 + inset], [6 + inset, -76 + inset]];
  const per = (14 - 6 - inset * 2);
  const ptAt = s => { s = s % (per * 4); const side = Math.floor(s / per), f = (s - side * per) / per; const a = corners[side], b = corners[(side + 1) % 4]; return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; };
  let lastTop = 0;
  for (let i = 0; i < NS; i++) {
    const [x, z] = ptAt(2.2 + i * 1.3); const y = (i + 1) * RISE;
    lastTop = y;
    if (i % 9 === 6) continue; // missing step: jump
    // a solid block step that runs down to the one below, so the flight reads as a real staircase cut into the wall
    const m = new THREE.Group(); m.position.set(x, y, z); scene.add(m);
    m.add(mesh(G.box(1.6, RISE + 0.5, 1.6, 0.04), i % 2 ? stone : stone2, 0, -(RISE + 0.5) / 2, 0));
    m.add(mesh(G.box(1.64, 0.08, 1.64, 0.03), stone2, 0, -0.04, 0));
    if (i % 7 === 4) { const cr = K.crumble(m, 0.8); }
    else level.colliders.push({ min: new V3(x - 0.8, y - 0.4, z - 0.8), max: new V3(x + 0.8, y, z + 0.8), active: true });
  }
  const topY = lastTop;
  const [lx, lz] = ptAt(2.2 + (NS - 1) * 1.3);
  // landing in the middle of the shaft + plank bridge
  solid(TX - 1.6, topY - 0.5, TZ - 1.6, TX + 1.6, topY, TZ + 1.6, wood);
  { const x0 = Math.min(lx, TX), x1 = Math.max(lx, TX), z0 = Math.min(lz, TZ), z1 = Math.max(lz, TZ); solid(x0 - 0.6, topY - 0.3, z0 - 0.6, x1 + 0.6, topY, z1 + 0.6, wood); }
  // the drowned bell
  const bellG = new THREE.Group(); bellG.position.set(TX, topY + 4.2, TZ); scene.add(bellG);
  scene.add(mesh(G.box(9, 0.5, 0.5), wood, TX, topY + 4.6, TZ));
  const bellPts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; bellPts.push(new THREE.Vector2(0.35 + Math.pow(t, 2.2) * 1.05 + (t > 0.9 ? (t - 0.9) * 2 : 0), -t * 2.1)); }
  const bell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 18), new THREE.MeshStandardMaterial({ color: 0x4f6a5a, metalness: 0.75, roughness: 0.45, side: THREE.DoubleSide, flatShading: true }));
  bell.castShadow = true; bellG.add(bell);
  for (let i = 0; i < 16; i++) { const b = mesh(G.sph(0.08 + R() * 0.08, 0), mat(0x8fa08a), 0, 0, 0); const a = R() * 6.28, t = 0.3 + R() * 0.6; b.position.set(Math.cos(a) * (0.4 + t * 1.0), -t * 2.1, Math.sin(a) * (0.4 + t * 1.0)); bellG.add(b); }
  const clapper = mesh(G.sph(0.22, 1), mat(0x333333, { metalness: 0.8 }), 0, -1.9, 0); bellG.add(clapper);
  const bellLight = new THREE.PointLight(0x9fe0c8, 2, 10); bellLight.position.set(TX, topY + 2, TZ); scene.add(bellLight);
  let bellRung = false;
  level.interactables.push({ pos: new V3(TX, topY + 2, TZ), r: 3.4, enabled: () => inTower && !bellRung, label: 'Ring the bell', action: () => ringBell() });

  const openTower = async () => {
    game.audio.sfx('door', 1);
    await game.anim(2, k => { towerDoor.rotation.y = -smooth(k) * 1.8; towerDoor.position.x = 10 - smooth(k) * 0.9; towerDoor.position.z = -66.4 + smooth(k) * 0.9; });
    doorCol.active = false;
    game.ui.objective('Climb the bell tower.', 'Tobias’s dream');
    towerCP.W = 0;
  };
  const towerCP = K.checkpoint([10, 0, -69.3], Math.PI, 1.4, { onReach: () => { if (!inTower) enterTower(); } });
  const enterTower = () => {
    inTower = true; W = 0; Wtarget = 0; rise = 0.38; water.position.set(TX, 0, TZ);
    game.audio.sfx('rumble', 1); game.player.shake = 0.8;
    game.ui.whisper('Water bursts up through the floor. It’s coming up after you. Climb!', '', 3.5);
    K.thiefAppear(thief, new V3(TX, -3, TZ)); thief.state = 'tower';
    // make you look down into the shaft at what's rising
    const P = game.player; P.lookFrozen = true; P.frozen = true;
    const y0 = P.yaw, p0 = P.pitch; const dx = TX - P.pos.x, dz = TZ - P.pos.z; let ty = Math.atan2(-dx, -dz); let dy = Math.atan2(Math.sin(ty - y0), Math.cos(ty - y0));
    game.anim(0.9, k => { const e = smooth(k); P.yaw = y0 + dy * e; P.pitch = lerp(p0, -0.75, e); }).then(() => wait(1300)).then(() => game.anim(0.7, k => { P.pitch = lerp(-0.75, 0.25, smooth(k)); })).then(() => { P.lookFrozen = false; P.frozen = false; });
  };

  // ---------- the Hush: shadows that live where memories are dark ----------
  const hush = [];
  const hushM = new THREE.MeshStandardMaterial({ color: 0x000000, transparent: true, opacity: 0.85, roughness: 1, depthWrite: false });
  const makeHush = (a, b) => {
    const g = new THREE.Group(); scene.add(g);
    for (let i = 0; i < 7; i++) { const s = mesh(G.sph(0.35 + R() * 0.25, 1), hushM, (R() - 0.5) * 0.5, 0.4 + i * 0.28, (R() - 0.5) * 0.4, false); g.add(s); }
    [-1, 1].forEach(s => g.add(mesh(G.sph(0.045, 0), glow(0xd8e4ff, 4), s * 0.12, 2.1, 0.3, false)));
    const smoke = particles({ count: 30, area: [1, 2.6, 1], center: [0, 0, 0], color: 0x000000, size: 0.5, opacity: 0.6, additive: false, drift: [0, 0.4, 0], seed: hush.length + 40 });
    g.add(smoke);
    const h = { g, smoke, a: new V3(...a), b: new V3(...b), home: new V3((a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2), t: R(), dir: 1, banished: false, fade: 1, cool: 0 };
    g.position.copy(h.a); g.userData.noAssemble = true; hush.push(h); return h;
  };
  makeHush([0, 0, -10], [0, 0, -34]); makeHush([-8.5, 0, -14], [-8.5, 0, -40]); makeHush([8.5, 0, -22], [8.5, 0, -44]); makeHush([-20, 0, -44], [-14, 0, -50]); makeHush([14, 0, -44], [20, 0, -50]); makeHush([-5, 0, -50], [5, 0, -54]);

  // ---------- the Thief (tower chase) ----------
  const thief = K.thief({ speed: 2.5, caughtMsg: 'It drags you down into the black water. You gasp awake… and sink back in.' });

  // ---------- motes ----------
  [[-8.5, 1.2, -6], [8.5, 1.2, -12], [-16, 2.8, -15], [16, 2.8, -27], [0, 1.4, -40], [-14, 1.4, -47], [14, 1.4, -47], [-19, 4.4, -44], [19, 4.4, -44]].forEach(p => K.mote(...p, 0xcfe0ff));

  // ---------- checkpoints ----------
  const cp0 = K.checkpoint([0, 0, -1], 0, 2); cp0.reached = true; cp0.W = 0.35; K.cp = cp0;
  level.onRespawn = cp => {
    if (inTower) { W = 0; Wtarget = 0; rise = 0.38; K.thiefAppear(thief, new V3(TX, -3, TZ)); thief.state = 'tower'; game.player.place(10, 0, -69.6, Math.PI); }
    else { W = Wtarget = Math.max(0.15, (cp.W || 0.35) - 0.2); }
    breath = 4;
  };

  // ---------- update ----------
  level.drainMul = () => {
    const P = game.player.pos; let lit = 0;
    braziers.forEach(b => { if (b.lit && b.pos.distanceTo(P) < 9) lit = 1; });
    return lit ? -3 : (inTower ? 0.6 : 1);
  };
  level.stepSound = p => (W > p.y + 0.1 ? 'splash' : 'step');
  level.update = (dt, t) => {
    chandeliers.forEach(c => { c.ch.rotation.z = Math.sin(t * 0.4 + c.ph) * 0.03; c.ch.rotation.x = Math.cos(t * 0.33 + c.ph) * 0.025; });
    const P = game.player, pos = P.pos;
    moon.position.set(pos.x - 30, pos.y + 40, pos.z + 10); moon.target.position.copy(pos);
    emberLight.position.copy(game.camera.position).add(new V3(0.3, -0.25, 0).applyQuaternion(game.camera.quaternion));
    emberLight.intensity = 4.4 + Math.sin(t * 9) * 0.35 + Math.sin(t * 23) * 0.15;
    dust.userData.update(dt, t);
    tob.userData.update(dt, t, 0);
    water.userData.u.time.value = t;
    braziers.forEach(b => { if (!b.lit) return; b.sparks.userData.update(dt, t); b.fl.children.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * 12 + i * 2) * 0.2; f.rotation.y += dt * 2; }); b.light.intensity = 11 + Math.sin(t * 11 + b.pos.x) * 1.5; });
    debris.forEach(d => { d.m.position.y = W + 0.03 + Math.sin(t * 1.3 + d.ph) * 0.04; d.m.rotation.y += dt * 0.05; });
    if (bellRung) bellG.rotation.z = Math.sin(t * 2) * 0.2 * Math.max(0, 1 - (t - bellRung) / 10);
    // hush
    hush.forEach(h => {
      h.fade = damp(h.fade, h.banished ? 0 : 1, 1.5, dt); h.g.visible = h.fade > 0.02; h.g.scale.setScalar(0.3 + h.fade * 0.7);
      h.smoke.userData.update(dt, t);
      if (!h.g.visible || !level.playerActive || inTower) return;
      h.cool -= dt;
      const d = h.g.position.distanceTo(new V3(pos.x, h.g.position.y, pos.z));
      const target = (d < 7 && !nearLight(pos) && h.cool <= 0) ? new V3(pos.x, 0, pos.z) : (h.dir > 0 ? h.b : h.a);
      const dir = target.clone().sub(h.g.position); dir.y = 0; const dl = dir.length();
      const sp = target === h.a || target === h.b ? 1.4 : 2.7;
      if (dl < 0.2 && (target === h.a || target === h.b)) h.dir *= -1; else h.g.position.addScaledVector(dir.normalize(), Math.min(dl, sp * dt));
      h.g.position.y = Math.max(0, W - 0.6) + Math.sin(t * 2 + h.t * 9) * 0.1;
      h.g.lookAt(pos.x, h.g.position.y, pos.z);
      if (d < 1.3 && h.cool <= 0) {
        h.cool = 3; game.lucidity -= 28; game.audio.sfx('hit', 0.8); game.audio.sfx('shadow', 1); game.ui.flash('#000', 600); P.shake = 1;
        const away = new V3(pos.x - h.g.position.x, 0, pos.z - h.g.position.z).normalize(); P.vel.x = away.x * 9; P.vel.z = away.z * 9; P.vel.y = 4;
        game.ui.whisper(['Cold. Like hands that won’t let go.', 'The dark doesn’t want you here.', 'Stay in the light.'][Math.floor(R() * 3)], '', 2.4);
        if (game.lucidity <= 0) K.fail();
      }
    });
    // water
    if (level.playerActive && !game.ui.busy && !K.failing) Wtarget += rise * dt;
    W = damp(W, Wtarget, 1.2, dt);
    water.position.y = W;
    if (!inTower) water.position.set(0, W, -36); else water.position.set(TX, W, TZ);
    // the Thief rides the rising water up the shaft
    if (inTower && thief.m.visible && thief.state === 'tower') {
      thief.m.position.set(TX + Math.sin(t * 0.7) * 0.6, W - 0.9, TZ + Math.cos(t * 0.6) * 0.6);
      thief.menace = clamp(1 - (pos.y - W) / 4, 0, 1);
      if (level.playerActive && !K.failing && W > pos.y + 0.35) { game.audio.sfx('hit', 1); K.fail(thief.caughtMsg); }
    }
    K.update(dt, t);
    if (!level.playerActive) return;
    // wading + drowning
    const depth = W - pos.y;
    P.speedMul = 1 - clamp(depth / 1.4, 0, 1) * 0.45;
    if (depth > 1.42) {
      breath -= dt; game.setFx({ tintAmt: 0.6, warp: 0.4 }); game.dream.uniforms.tint.value.setRGB(0.5, 0.7, 1.2);
      if (breath < 3.5 && Math.floor(breath * 2) !== Math.floor((breath + dt) * 2)) game.ui.whisper(breath > 1.5 ? 'You’re under. Get up — find higher ground!' : 'No air—', '', 1);
      if (breath <= 0 && !K.failing) K.fail('The water closes over you. You gasp awake… and sink back in.');
    } else { breath = Math.min(4, breath + dt * 2); game.setFx({ tintAmt: 0 }); }
    if (pos.y < -4) K.fail();
  };
  const nearLight = p => braziers.some(b => b.lit && b.pos.distanceTo(p) < 9);

  const ringBell = async () => {
    bellRung = game.t; level.playerActive = false; thief.state = 'scene';
    rise = 0; Wtarget = W - 3;
    game.audio.sfx('bell', 1); game.player.shake = 1.2;
    game.anim(1.5, k => { thief.m.scale.setScalar(1 - k); }).then(() => thief.m.visible = false);
    await wait(2500);
    game.ui.whisper('There’s writing worn into the lip of the bell.', '', 3);
    await wait(2600);
    game.audio.sfx('bell', 0.6);
    await game.ui.card([
      { t: 'CAST FOR HUSHWATER CHAPEL', cls: 'small' },
      'Rung last for Ada Marlow,',
      'lost on the lake',
      { t: 'the night the shore lamps went dark.', cls: 'big' },
    ], { gap: 2200 });
    level.onComplete && level.onComplete();
  };

  level.start = async () => {
    game.lucidity = 100;
    game.audio.bed('cathedral');
    await K.assemble(new V3(0, 0, -1), 0, 40, 4.4);
    level.playerActive = true;
    game.ui.objective('Light the braziers (0 of 7). Some are up high. Stay out of the dark.', 'Tobias’s dream');
    game.ui.whisper('Too dark in here. Always too dark. I can never find the light.', 'TOBIAS', 5);
  };
  return level;
}
