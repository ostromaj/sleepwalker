// Hal's dream, "Overtime": the inside of a clock tower that never stops. Every window shows his family living without him.
import * as THREE from 'three';
import { V3, rng, mat, glow, mesh, particles, clamp, smooth, lerp, damp, wait, roomEnv, mergeStatic } from './util.js';
import { makePerson, makeChair, LOOKS, G } from './models.js';
import { dreamKit } from './dreamkit.js';

export function createOvertime(game) {
  const scene = new THREE.Scene();
  const R = rng(51);
  const level = { lookId: 'overtime', scene, colliders: [], interactables: [], playerActive: false, bloom: { strength: 0.7, radius: 0.7, threshold: 0.75 }, fov: 74 };
  const K = dreamKit(game, level);
  K.drain = 0.85;

  // ---------- atmosphere ----------
  scene.background = new THREE.Color(0x5a4038);
  scene.fog = new THREE.FogExp2(0x6a4a3a, 0.013);
  scene.environment = roomEnv(game.renderer); scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight(0xffe2b8, 0x6a5048, 2.2));
  const key = new THREE.DirectionalLight(0xffe0b0, 2.4); key.position.set(10, 60, 8); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); const sc = key.shadow.camera; sc.left = sc.bottom = -16; sc.right = sc.top = 16; sc.far = 120;
  scene.add(key, key.target);
  const dust = particles({ count: 500, area: [22, 52, 22], center: [0, 0, 0], color: 0xffe2b0, size: 0.07, opacity: 0.55, drift: [0, 0.12, 0], seed: 5 });
  dust.userData.noAssemble = true; scene.add(dust);

  const brick = mat(0x6a4436, { detail: 'stone', dscale: 1.6 }), brass = mat(0xc9983f, { metalness: 0.75, roughness: 0.35, detail: 'noise', dscale: 3, damt: 0.4 }), iron = mat(0x3a3a42, { metalness: 0.6, roughness: 0.45 }), wood = mat(0x5a3f2a, { detail: 'wood', dscale: 2.5 });
  const RAD = 12, TOP = 47;

  // ---------- tower shell ----------
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; level.colliders.push({ min: new V3(Math.sin(a) * RAD - 1, -2, Math.cos(a) * RAD - 1), max: new V3(Math.sin(a) * RAD + 1, TOP + 12, Math.cos(a) * RAD + 1), active: true }); }
  // floor
  const floor = mesh(G.cyl(RAD, RAD, 1, 48), mat(0x4a3a30, { detail: 'wood', dscale: 1.2 }), 0, -0.5, 0); scene.add(floor);
  level.colliders.push({ cyl: true, x: 0, z: 0, r: RAD, y0: -2, y1: 0, active: true });
  // central shaft with the great pendulum
  const shaftH = 1.0 + 33 * 1.32 + 0.4;
  scene.add(mesh(G.cyl(0.9, 0.9, shaftH, 24), iron, 0, shaftH / 2, 0));
  level.colliders.push({ cyl: true, x: 0, z: 0, r: 0.95, y0: -1, y1: shaftH, active: true });
  for (let i = 0; i < 6; i++) { const L = new THREE.PointLight(0xffc888, 10, 26, 1.2); const a = i * 2.1; L.position.set(Math.sin(a) * 8, 4 + i * 8, Math.cos(a) * 8); scene.add(L); const lan = mesh(G.sph(0.25, 1), glow(0xffd090, 3), L.position.x, L.position.y, L.position.z, false); scene.add(lan); }

  // ---------- gears: the climb ----------
  const gears = [];
  const gearMesh = (r, teeth) => {
    const g = new THREE.Group();
    g.add(mesh(G.cyl(r, r, 0.45, 40), brass, 0, -0.225, 0));
    g.add(mesh(G.cyl(r * 0.35, r * 0.35, 0.55, 20), iron, 0, -0.2, 0));
    for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2; const t = mesh(G.box(0.34, 0.4, 0.32, 0.04), brass, Math.sin(a) * (r + 0.12), -0.225, Math.cos(a) * (r + 0.12)); t.rotation.y = a; g.add(t); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const sp = mesh(G.box(0.18, 0.5, r * 0.6, 0.03), iron, Math.sin(a) * r * 0.62, -0.22, Math.cos(a) * r * 0.62); sp.rotation.y = a; g.add(sp); }
    const ring1 = mesh(new THREE.TorusGeometry(r * 0.86, 0.045, 5, 48), iron, 0, 0.005, 0, false); ring1.rotation.x = Math.PI / 2; g.add(ring1);
    const ring2 = mesh(new THREE.TorusGeometry(r * 0.42, 0.035, 5, 32), iron, 0, 0.06, 0, false); ring2.rotation.x = Math.PI / 2; g.add(ring2);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.add(mesh(G.cyl(0.055, 0.055, 0.06, 8), iron, Math.sin(a) * r * 0.28, 0.08, Math.cos(a) * r * 0.28, false)); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.add(mesh(G.cyl(0.04, 0.04, 0.03, 6), iron, Math.sin(a) * r * 0.93, 0.01, Math.cos(a) * r * 0.93, false)); }
    return g;
  };
  const N = 34, RISE = 1.32;
  const balconies = [];
  for (let i = 0; i < N; i++) {
    const a = i === N - 2 ? 31 * 0.58 + 0.42 : i === N - 1 ? 31 * 0.58 + 0.78 : i * 0.58, y = 1.0 + i * RISE;
    // the last two gears swing out to the wall so you climb up beside the top floor, not underneath it
    const rr = i === N - 1 ? 9.2 : i === N - 2 ? 8.7 : 6.2 + Math.sin(i * 1.7) * 1.0;
    const gr = i >= N - 2 ? 1.65 : 1.9 + (i % 3) * 0.35;
    const x = Math.sin(a) * rr, z = Math.cos(a) * rr;
    const gm = gearMesh(gr, Math.round(gr * 9)); gm.position.set(x, y, z); scene.add(gm);
    const w = (i % 2 ? 1 : -1) * (0.25 + (i % 5) * 0.06);
    K.spinner(gm, x, z, gr, y, w);
    gears.push({ x, y, z, a, gr });
    if (i % 9 === 8) balconies.push({ a, y });
  }
  // ---------- the tower's bones: iron girders, rings, wall gears, pipes, counterweights, a great clock face ----------
  const wallGears = [], weights = [], valves = [];
  {
    const deco = new THREE.Group(); scene.add(deco);
    const H2 = TOP + 12;
    const nearWin = (a, w = 0.32) => balconies.some(b => Math.abs(Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a))) < w);
    for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2, x = Math.sin(a) * (RAD - 0.1), z = Math.cos(a) * (RAD - 0.1); if (nearWin(a)) continue;
      const gi = new THREE.Group(); gi.position.set(x, H2 / 2 - 2, z); gi.rotation.y = a; deco.add(gi);
      gi.add(mesh(G.box(0.7, H2, 0.08, 0), iron, 0, 0, -0.32)); gi.add(mesh(G.box(0.7, H2, 0.08, 0), iron, 0, 0, 0.0)); gi.add(mesh(G.box(0.1, H2, 0.34, 0), iron, 0, 0, -0.16));
      for (let y = -H2 / 2 + 2; y < H2 / 2; y += 1.6) gi.add(mesh(G.cyl(0.05, 0.05, 0.05, 6), mat(0x55555e, { metalness: 0.7 }), 0.25, y, 0.03, false)).children; }
    for (let y = 6; y < TOP + 8; y += 8) { const rg = mesh(new THREE.TorusGeometry(RAD - 0.35, 0.16, 6, 64), iron, 0, y, 0, false); rg.rotation.x = Math.PI / 2; deco.add(rg); }
    // diagonal braces between girders
    for (let i = 0; i < 16; i += 2) for (let y = 6; y < TOP; y += 16) { const a0 = (i + 0.5) / 16 * Math.PI * 2, a1 = (i + 1.5) / 16 * Math.PI * 2;
      const p0 = new V3(Math.sin(a0) * (RAD - 0.4), y, Math.cos(a0) * (RAD - 0.4)), p1 = new V3(Math.sin(a1) * (RAD - 0.4), y + 8, Math.cos(a1) * (RAD - 0.4));
      const br = mesh(G.box(0.16, p0.distanceTo(p1), 0.16, 0), iron, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2, false); br.lookAt(p1); br.rotateX(Math.PI / 2); deco.add(br); }
    // pipes climbing the wall with valve wheels
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.9; if (nearWin(a, 0.25)) continue; const x = Math.sin(a) * (RAD - 0.7), z = Math.cos(a) * (RAD - 0.7);
      [-0.25, 0.25].forEach(o => deco.add(mesh(G.cyl(0.12, 0.12, TOP + 6, 10), mat(0x8a5a3a, { metalness: 0.6, roughness: 0.4 }), x + Math.cos(a) * o, (TOP + 6) / 2 - 1, z - Math.sin(a) * o, false)));
      for (let y = 4; y < TOP; y += 9) { const vw = mesh(new THREE.TorusGeometry(0.32, 0.05, 5, 14), mat(0xa8342a, { metalness: 0.4 }), x * 0.96, y, z * 0.96, false); vw.lookAt(0, y, 0); deco.add(vw); valves.push(new V3(x * 0.96, y, z * 0.96)); } }
    // the clock face, backlit, high on the wall above the top floor
    const face = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'); g.translate(256, 256);
      const gr = g.createRadialGradient(0, 0, 40, 0, 0, 256); gr.addColorStop(0, '#fff4d8'); gr.addColorStop(1, '#e8c890'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 250, 0, 7); g.fill();
      g.strokeStyle = '#3a2a1a'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 238, 0, 7); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 170, 0, 7); g.stroke();
      const RN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']; g.fillStyle = '#2a1a10'; g.font = '600 44px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
      RN.forEach((n, i) => { const a = i / 12 * Math.PI * 2; g.save(); g.rotate(a); g.fillText(n, 0, -205); g.restore(); });
      for (let i = 0; i < 60; i++) { g.save(); g.rotate(i / 60 * Math.PI * 2); g.fillRect(-2, -238, 4, i % 5 ? 10 : 22); g.restore(); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const cf = new THREE.Mesh(new THREE.CircleGeometry(7, 64), new THREE.MeshStandardMaterial({ map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.55, side: THREE.DoubleSide }));
    cf.position.set(0, TOP + 7, -(RAD - 0.45)); deco.add(cf);
    const rim = mesh(new THREE.TorusGeometry(7.05, 0.3, 8, 64), brass, 0, TOP + 7, -(RAD - 0.5), false); deco.add(rim);
    mergeStatic(deco, scene);
    // the face's own hands
    const fh = new THREE.Group(); fh.position.set(0, TOP + 7, -(RAD - 0.7)); scene.add(fh);
    const hrH = mesh(G.box(0.35, 4, 0.08, 0.02), mat(0x1a1208), 0, 2, 0, false), mnH = mesh(G.box(0.22, 5.6, 0.08, 0.02), mat(0x1a1208), 0, 2.8, 0.05, false);
    const hrP = new THREE.Group(), mnP = new THREE.Group(); hrP.add(hrH); mnP.add(mnH); fh.add(hrP, mnP); fh.add(mesh(G.cyl(0.35, 0.35, 0.2, 16), brass, 0, 0, 0.1, false)).children; fh.children[2].rotation.x = Math.PI / 2;
    wallGears.push({ face: true, hrP, mnP });
    // big gears turning half-sunk in the wall
    for (let i = 0; i < 10; i++) { const a = R() * Math.PI * 2, y = 4 + R() * (TOP - 6), r = 1.6 + R() * 2.2; if (nearWin(a, 0.5)) continue;
      const wg = gearMesh(r, Math.round(r * 9)); const piv = new THREE.Group(); piv.position.set(Math.sin(a) * (RAD - 0.35), y, Math.cos(a) * (RAD - 0.35)); piv.lookAt(0, y, 0); wg.rotation.x = Math.PI / 2; piv.add(wg); scene.add(piv);
      wallGears.push({ g: wg, sp: (R() < 0.5 ? -1 : 1) * (0.2 + R() * 0.5) / r }); }
    // counterweights on chains
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4, x = Math.sin(a) * 4.2, z = Math.cos(a) * 4.2;
      const ch = mesh(G.cyl(0.04, 0.04, 30, 4), iron, x, TOP + 5 - 15, z, false); scene.add(ch);
      const w = mesh(G.cyl(0.55, 0.55, 1.6, 16), brass, x, 20, z, false); scene.add(w); weights.push({ w, base: 14 + i * 9, ph: i * 2 }); }
  }
  // balconies in the wall with a window into Hal's home
  const scenes = [
    { label: '6:00 — Supper', setup: room => { // a family at the table, one chair empty
      room.add(mesh(G.box(2.0, 0.08, 1.1, 0.03), wood, 0, 0.71, 0)); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => room.add(mesh(G.box(0.08, 0.67, 0.08), wood, a * 0.9, 0.335, b * 0.48)));
      room.add(mesh(G.cyl(0.18, 0.14, 0.08, 12), mat(0xffffff), 0.45, 0.79, 0.05)); room.add(mesh(G.cyl(0.18, 0.14, 0.08, 12), mat(0xffffff), -0.45, 0.79, -0.05)); room.add(mesh(G.cyl(0.14, 0.11, 0.07, 12), mat(0xffffff), 0, 0.785, -0.35));
      // proper chairs; the kids get tall chairs with a cushion so they reach the table
      const chair = (x, z, ry, kid) => { const c = makeChair(0x7a5638); c.position.set(x, 0, z); c.rotation.y = ry; if (kid) { c.scale.y = 1.25; c.add(mesh(G.box(0.46, 0.08, 0.46, 0.03), mat(0xc84a4a, { detail: 'fabric' }), 0, 0.584, 0)); } room.add(c); };
      chair(-1.05, 0, Math.PI / 2); chair(1.05, 0, -Math.PI / 2, true); chair(0, -0.78, 0, true); chair(0, 0.85, Math.PI);
      return [['rosa', -1.05, 0, Math.PI / 2, 'sit', 0.52], ['kidA', 1.05, 0, -Math.PI / 2, 'sit', 0.78], ['kidB', 0, -0.78, 0, 'sit', 0.78]]; } },
    { label: '7:30 — Bath time', setup: room => {
      const tub = mesh(G.box(1.6, 0.6, 0.8, 0.2), mat(0xf2f2f6), 0, 0.3, -0.2); room.add(tub);
      const bub = particles({ count: 40, area: [1.4, 0.4, 0.6], center: [0, 0.6, -0.2], color: 0xffffff, size: 0.12, opacity: 0.7, drift: [0, 0.1, 0], seed: 3 }); room.add(bub);
      return [['kidB', 0, -0.2, 0, 'sit', 0.12], ['rosa', 0.9, 0.5, -0.4, 'stand']]; } },
    { label: '8:30 — Bedtime story', setup: room => {
      room.add(mesh(G.box(1.2, 0.45, 2.0, 0.1), mat(0x7a9ad0, { detail: 'fabric' }), -0.4, 0.25, 0)); room.add(mesh(G.box(1.0, 0.18, 0.5, 0.08), mat(0xffffff), -0.4, 0.56, -0.7));
      room.add(mesh(G.box(0.5, 0.06, 0.5, 0.02), wood, 0.75, 0.46, 0.2)); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => room.add(mesh(G.box(0.06, 0.44, 0.06), wood, 0.75 + a * 0.2, 0.22, 0.2 + b * 0.2)));
      return [['kidA', -0.4, -0.2, 0, 'sit', 0.46], ['rosa', 0.68, 0.2, -Math.PI / 2, 'sit', 0.48]]; } },
  ];
  const homes = [];
  balconies.forEach((b, i) => {
    const bx = Math.sin(b.a) * (RAD - 1.8), bz = Math.cos(b.a) * (RAD - 1.8);
    const bal = new THREE.Group(); bal.position.set(bx, b.y + RISE, bz); bal.rotation.y = b.a; scene.add(bal);
    bal.add(mesh(G.box(4.2, 0.3, 3.0, 0.05), wood, 0, -0.15, 0));
    for (let k = -2; k <= 2; k++) bal.add(mesh(G.box(0.08, 0.9, 0.08), brass, k * 1.0, 0.45, -1.45));
    bal.add(mesh(G.box(4.2, 0.08, 0.08), brass, 0, 0.92, -1.45));
    level.colliders.push({ cyl: true, x: bx, z: bz, r: 1.9, y0: b.y + RISE - 0.4, y1: b.y + RISE, active: true });
    const lamp = new THREE.PointLight(0xffc070, 4, 9); lamp.position.set(bx, b.y + RISE + 2.2, bz); scene.add(lamp);
    // the window and the room behind it
    const wx = Math.sin(b.a) * (RAD + 0.4), wz = Math.cos(b.a) * (RAD + 0.4);
    const room = new THREE.Group(); room.position.set(Math.sin(b.a) * (RAD + 2.6), b.y + RISE, Math.cos(b.a) * (RAD + 2.6)); room.rotation.y = b.a + Math.PI; scene.add(room);
    room.add(mesh(G.box(4.6, 3, 0.2), mat(0xe8d6b8, { detail: 'plaster' }), 0, 1.5, -1.6)); room.add(mesh(G.box(4.6, 0.1, 3.4), wood, 0, 0, 0));
    [-1, 1].forEach(sd => room.add(mesh(G.box(0.2, 3, 3.4), mat(0xe8d6b8, { detail: 'plaster' }), sd * 2.3, 1.5, 0)));
    const glowL = new THREE.PointLight(0xffd8a0, 5, 7); glowL.position.set(0, 2.4, 0); room.add(glowL);
    const frame = new THREE.Group(); frame.position.set(wx, b.y + RISE + 1.5, wz); frame.rotation.y = b.a; scene.add(frame);
    frame.add(mesh(G.box(3.2, 0.2, 0.3), wood, 0, 1.2, 0)); frame.add(mesh(G.box(3.2, 0.2, 0.3), wood, 0, -1.2, 0)); [-1, 1].forEach(sd => frame.add(mesh(G.box(0.2, 2.6, 0.3), wood, sd * 1.6, 0, 0)));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.3), new THREE.MeshStandardMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.18, roughness: 0.05 })); glass.rotation.y = Math.PI; frame.add(glass);
    const cfg = scenes[i % scenes.length];
    const ppl = cfg.setup(room).map(([k, x, z, ry, pose, seat]) => { const p = makePerson(LOOKS[k]); p.position.set(x, 0, z); p.rotation.y = ry; p.userData.st.pose = pose; p.userData.st.seat = seat; room.add(p); return p; });
    const empty = makePerson({ ...LOOKS.hal }); empty.visible = false; empty.position.set(i === 0 ? 0 : 1.2, 0, i === 0 ? 0.85 : 0.6); empty.rotation.y = i === 0 ? Math.PI : -Math.PI / 2; empty.userData.st.pose = i === 0 ? 'sit' : 'stand'; empty.userData.st.seat = 0.52; room.add(empty);
    homes.push({ room, ppl, empty, cfg, b, seen: false });
    K.checkpoint([bx, b.y + RISE, bz], b.a + Math.PI, 2, { onReach: () => game.ui.whisper(cfg.label + '. He’s at work.', 'THROUGH THE GLASS', 4) });
  });

  // ---------- tower wall: brick panels, with real openings where the windows are ----------
  {
    const SEG = 48, wallH = TOP + 14, segW = 2 * Math.PI * (RAD + 0.6) / SEG + 0.05;
    for (let i = 0; i < SEG; i++) {
      const a = (i + 0.5) / SEG * Math.PI * 2;
      const win = balconies.find(b => Math.abs(Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a))) < 0.16);
      const put = (y0, y1) => { if (y1 - y0 < 0.05) return; const pnl = mesh(G.box(segW, y1 - y0, 0.6, 0.02), brick, Math.sin(a) * (RAD + 0.6), (y0 + y1) / 2, Math.cos(a) * (RAD + 0.6)); pnl.rotation.y = a; scene.add(pnl); };
      if (win) { const wy = win.y + RISE + 1.5; put(-2, wy - 1.25); put(wy + 1.25, wallH - 2); }
      else put(-2, wallH - 2);
    }
  }
  homes.forEach(h => h.room.traverse(o => { if (o.isLight) o.intensity = 1.4; }));
  // ---------- the minute hand and hour hand sweep the tower ----------
  const handHit = (nx, nz) => { const P = game.player; P.vel.x = nx * 11; P.vel.z = nz * 11; P.vel.y = 5; P.shake = 1; game.audio.sfx('hit', 1); game.lucidity -= 15; game.ui.whisper('The minute hand sweeps you aside. No time. Never any time.', '', 2.5); };
  [[13.6, 0.32, 0xd8c890], [27.5, -0.26, 0xc9a66a], [38.6, 0.38, 0xd8c890]].forEach(([y, w, col]) => {
    const pv = new THREE.Group(); pv.position.set(0, y, 0); scene.add(pv);
    const hand = mesh(G.box(0.5, 0.35, RAD - 1.2, 0.08), mat(col, { metalness: 0.7, roughness: 0.3 }), 0, 0, (RAD - 1.2) / 2 + 0.4); pv.add(hand);
    pv.add(mesh(G.cone(0.6, 1.4, 4), mat(col, { metalness: 0.7, roughness: 0.3 }), 0, 0, RAD - 0.6)).children;
    pv.children[1].rotation.x = Math.PI / 2;
    K.sweeper(pv, RAD - 0.8, y, w, 0.6, handHit);
  });

  // ---------- the pendulum ----------
  const pend = new THREE.Group(); pend.position.set(0, 26, 0); scene.add(pend);
  const rod = mesh(G.cyl(0.08, 0.08, 18, 8), brass, 0, -9, 0); pend.add(rod);
  const bob = mesh(G.cyl(1.7, 1.7, 0.4, 32), brass, 0, -18, 0); bob.rotation.x = Math.PI / 2; pend.add(bob);
  pend.position.set(0, 26, 2.8);

  // ---------- the top: Hal, winding the great key ----------
  const topY = 1.0 + (N - 1) * RISE + 0.75;
  scene.add(mesh(G.cyl(7, 7, 0.6, 48), wood, 0, topY - 0.3, 0));
  level.colliders.push({ cyl: true, x: 0, z: 0, r: 7, y0: topY - 0.6, y1: topY, active: true });
  const keyG = new THREE.Group(); keyG.position.set(0, topY, 0); scene.add(keyG);
  keyG.add(mesh(G.cyl(0.25, 0.25, 2.4, 12), brass, 0, 1.2, 0));
  const bow = mesh(new THREE.TorusGeometry(0.9, 0.18, 12, 32), brass, 0, 2.6, 0); keyG.add(bow);
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: 0xf3e9d2, emissive: 0x6a5a3a, emissiveIntensity: 0.4, side: THREE.DoubleSide }));
  clockFace.rotation.x = Math.PI / 2; clockFace.position.y = topY + 9; scene.add(clockFace);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const tk = mesh(G.box(0.25, 0.05, 1.0), iron, Math.sin(a) * 5.2, topY + 8.95, Math.cos(a) * 5.2); tk.rotation.y = a; scene.add(tk); }
  const bigHand = new THREE.Group(); bigHand.position.y = topY + 8.9; scene.add(bigHand); bigHand.add(mesh(G.box(0.3, 0.05, 4.6), iron, 0, 0, 2.3));
  const smallHand = new THREE.Group(); smallHand.position.y = topY + 8.88; scene.add(smallHand); smallHand.add(mesh(G.box(0.4, 0.05, 3.0), iron, 0, 0, 1.5));
  const hal = makePerson(LOOKS.hal); hal.position.set(0, topY, 1.25); hal.rotation.y = Math.PI; scene.add(hal);
  hal.userData.st.armsBusy = true;
  let halDone = false, watchTaken = false;
  const watch = new THREE.Group(); watch.visible = false; watch.position.set(0, topY + 1.0, -1.8); scene.add(watch);
  watch.add(mesh(G.cyl(0.25, 0.25, 0.07, 28), brass)); watch.children[0].rotation.x = Math.PI / 2;
  watch.add(mesh(new THREE.CircleGeometry(0.21, 28), glow(0xfff2d0, 1.2), 0, 0, 0.04, false));
  const watchLight = new THREE.PointLight(0xffe0a0, 0, 5); watch.add(watchLight);

  // ---------- motes ----------
  gears.forEach((g, i) => { if (i % 4 === 2) K.mote(g.x, g.y + 1.2, g.z, 0xffe8c0); });

  const say = (t, d = 4.5) => game.ui.whisper(t, 'HAL', d);
  const zones = [
    { test: p => p.y > 4, t: 'Clock in. Clock out. Clock in.' },
    { test: p => p.y > 18, t: 'Rosa says they ask if I still live here. Ha. …Ha.' },
    { test: p => p.y > 31, t: 'Just one more shift. Then I’ll be home for supper. Just one more.' },
    { test: p => p.y > 42, t: 'If I stop, everything stops. Rent. Food. Them. Everything.' },
  ];
  const zSeen = new Set();
  // shift whistle: every so often the gears race
  let whistleT = 22, race = 0;

  level.interactables.push({
    pos: new V3(0, topY + 1.4, 1.25), r: 3.2, enabled: () => !halDone, label: 'Talk to Hal',
    action: async () => {
      halDone = true;
      const picks = await game.ui.talk([
        { who: 'HAL', t: 'Can’t talk. Can’t stop. If I stop winding, the whole thing stops.' },
        { who: 'HAL', t: 'Every turn of this key is a shift. Every shift is a supper I miss. I can hear them down there, you know. Laughing. Without me.' },
        { who: '', t: 'His hands are raw. He doesn’t look up.', choices: [
          { t: 'What would happen if it stopped?', then: [{ who: 'HAL', t: 'The bills come. The roof leaks. Everyone finds out I couldn’t do it.' }, { who: 'HAL', t: '…Couldn’t be enough.' }] },
          { t: 'Your kids don’t need more hours. They need you.', then: [{ who: 'HAL', t: '…They need shoes, and food, and— and they need—' }, { who: 'HAL', t: 'They need me.' }] },
        ] },
        { who: '', t: 'The great key keeps turning under his hands.', choices: [
          { t: 'Just one night. Let it stop for one night.' }, { t: 'Go home, Hal. The clock will keep.' },
        ] },
        { who: 'HAL', t: '…One night.' },
      ]);
      await stopClock();
    }
  });
  level.interactables.push({ pos: new V3(0, topY + 1.0, -1.8), r: 2.8, enabled: () => halDone && watch.visible && !watchTaken, label: 'Take the pocket watch', action: () => takeWatch() });

  const stopClock = async () => {
    level.playerActive = false;
    game.audio.sfx('rumble', 1); game.audio.bed(null);
    const P = game.player; const cam = game.camera;
    hal.userData.st.armsBusy = false;
    // the gears grind slower and slower… and stop
    await game.anim(4, k => { level.spinMul = 1 - smooth(k); bigHand.rotation.y = lerp(bigHand.rotation.y, 0, k * 0.1); P.shake = 0.3 * (1 - k); });
    level.spinMul = 0;
    game.audio.sfx('bell', 0.6);
    game.ui.whisper('Silence. For the first time in years, the tower is completely still.', '', 4.5);
    await wait(2500);
    // below, in every window, the empty chair is filled
    homes.forEach(h => { h.empty.visible = true; h.room.children.forEach(c => { if (c.isLight) c.intensity = 2; }); });
    game.audio.sfx('chime', 1);
    say('…Is that me? At the table?', 3.5); await wait(3500);
    game.ui.whisper('Far below, a door opens. Small feet on wooden stairs. Two voices: "DADDY’S HOME!"', '', 5);
    game.audio.sfx('pickup', 0.8);
    await wait(4500);
    hal.userData.st.pose = 'sit'; hal.userData.st.seat = 0;
    say('I’m going to need a new job. I’m going to need a lot of things.', 3.5); await wait(3800);
    say('But not tonight.', 3); await wait(2500);
    watch.visible = true; watchLight.intensity = 3;
    level.playerActive = true;
    game.ui.objective('Take what was waiting under the clock.', 'Hal’s dream');
  };
  const takeWatch = async () => {
    watchTaken = true; level.playerActive = false;
    game.audio.sfx('pickup', 1); watch.visible = false;
    game.flags.watch = true;
    game.ui.inventory(['Pocket watch, stopped at six']);
    await game.ui.card([
      'A pocket watch. Stopped at six o’clock.',
      { t: 'Supper time.', cls: 'dim' },
      { t: 'Inside the lid, scratched small: a lamplighter’s mark. Yours.', cls: '' },
    ], { gap: 2000 });
    level.onComplete && level.onComplete();
  };

  const cp0 = K.checkpoint([0, 0, -8], 0, 2); cp0.reached = true; K.cp = cp0;
  level.luckSpot = () => { const c = K.cp.pos; return new V3(c.x, c.y + 0.5, c.z); };
  level.onRespawn = cp => { race = 0; };

  level.update = (dt, t) => {
    wallGears.forEach(w => { if (w.face) { w.mnP.rotation.z = -t * 0.9; w.hrP.rotation.z = -t * 0.075; } else w.g.rotation.y += w.sp * dt; });
    weights.forEach(w => { w.w.position.y = w.base + Math.sin(t * 0.25 + w.ph) * 4; });
    const P = game.player.pos;
    key.position.set(P.x + 10, P.y + 30, P.z + 8); key.target.position.copy(P);
    dust.userData.update(dt, t);
    const sm = level.spinMul === undefined ? 1 : level.spinMul;
    pend.rotation.z = Math.sin(t * 1.1) * 0.6 * sm;
    bigHand.rotation.y += dt * 0.6 * sm * (1 + race); smallHand.rotation.y += dt * 0.05 * sm;
    keyG.rotation.y += dt * 1.6 * sm;
    if (!halDone) { const A = hal.userData.parts.arms; A.forEach(a => { a.rotation.x = -1.3 + Math.sin(t * 3.2) * 0.3; }); }
    hal.userData.update(dt, t, 0);
    homes.forEach(h => { h.ppl.forEach(p => p.userData.update(dt, t, 0)); if (h.empty.visible) h.empty.userData.update(dt, t, 0); });
    // pendulum bob collision (only while the clock runs)
    if (sm > 0.2 && level.playerActive) {
      const bp = new V3(); bob.getWorldPosition(bp);
      if (bp.distanceTo(new V3(P.x, P.y + 0.9, P.z)) < 1.9) { const d = new V3(P.x - bp.x, 0, P.z - bp.z).normalize(); game.player.vel.set(d.x * 12, 6, d.z * 12); game.audio.sfx('hit', 1); game.player.shake = 1; game.lucidity -= 12; }
    }
    // the shift whistle
    if (level.playerActive && !halDone && !game.ui.busy) {
      whistleT -= dt;
      if (whistleT < 0) { whistleT = 24 + R() * 10; race = 1; game.audio.sfx('sting', 0.4); game.ui.whisper('The shift whistle shrieks. Everything speeds up.', '', 2.5); }
    }
    race = Math.max(0, race - dt * 0.12); if (!halDone) level.spinMul = 1 + race * 1.6;
    K.update(dt, t);
    game.audio.clockTick && game.audio.clockTick(dt, sm);
    if (!level.playerActive || game.ui.busy) return;
    zones.forEach((z, i) => { if (!zSeen.has(i) && z.test(P)) { zSeen.add(i); say(z.t); } });
    if (P.y < -6) K.fail('You fall through the floor of the shift… and back into the tower.');
    if (P.y < K.cp.pos.y - 9 && game.player.vel.y < -14) K.fail('You fall, and fall, and the clock keeps ticking.');
  };
  level.start = async () => {
    game.lucidity = 100;
    game.audio.bed('clock');
    await K.assemble(new V3(0, 0, -8), Math.PI, 40, 4.4);
    level.playerActive = true;
    game.ui.objective('Climb the clock. Hal is up there somewhere, still working.', 'Hal’s dream');
  };
  return level;
}
