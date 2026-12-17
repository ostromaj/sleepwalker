// Hushwater: the lakeside village. Day, night and storm-memory variants.
import * as THREE from 'three';
import { addDetail, mergeStatic, V3, rng, fbm, mat, glow, mesh, particles, skyDome, waterPlane, smooth, clamp, lerp, damp, cylCollider, boxCollider } from './util.js';
import { makeHead, makeHouse, makeChapel, makeLighthouse, makeLampPost, makePine, makeRoundTree, makeRock, makeFence, makeBoat, makeChair, makeBarrel, makeCrate, makePerson, LOOKS as PEOPLE, makeLantern, insomniacLook, G } from './models.js';

const LAKE = { x: 0, z: -70, rx: 60, rz: 45 };
const PADS = [];
const lakeD = (x, z) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
const sstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));

export function heightAt(x, z) {
  const d = lakeD(x, z);
  let h = d < 1 ? lerp(-4.5, 0.25, sstep(0.55, 1.0, d)) : 0.25 + sstep(1.0, 1.5, d) * 1.4;
  const village = sstep(1.1, 1.35, d) * (1 - sstep(30, 60, Math.hypot(x, z - 8)) * 0.0);
  h += fbm(x * 0.035, z * 0.035, 4) * 1.8 * sstep(1.02, 1.45, d);
  // island for the lighthouse
  const di = Math.hypot(x + 30, z + 102);
  h = Math.max(h, 3.4 * (1 - sstep(2, 9, di)) - 1.2 * sstep(6, 11, di));
  // mountains ringing the valley
  const R = Math.hypot(x * 0.9, (z + 30) * 0.8);
  if (R > 95) h += Math.min(38, Math.pow(R - 95, 1.15) * 0.5) * (0.75 + 0.25 * fbm(x * 0.03, z * 0.03, 2)) + fbm(x * 0.02, z * 0.02, 3) * 6 * sstep(95, 140, R);
  // building pads flatten terrain
  for (const p of PADS) { const dd = Math.hypot(x - p.x, z - p.z); if (dd < p.r + 4) h = lerp(h, p.h, 1 - sstep(p.r, p.r + 4, dd)); }
  return h;
}

export function createVillage(game) {
  const scene = new THREE.Scene();
  const colliders = [], interactables = [], updaters = [];
  const R = rng(11);
  const gender = game.gender || 'm';

  // ---------- layout ----------
  const B = {
    bakery: { x: 13, z: 6, rot: -Math.PI / 2 },
    tobias: { x: 24, z: -12, rot: -Math.PI / 2 },
    home: { x: -15, z: 30, rot: Math.PI },
    chapel: { x: -25, z: -2, rot: Math.PI / 2 },
  };
  const fillers = [
    { x: -5, z: 20, rot: Math.PI, wall: 0xdfe3e8, roof: 0x3f5a73 },
    { x: 6, z: 24, rot: Math.PI, wall: 0xf0d9c4, roof: 0x7d4a2e },
    { x: -14, z: 9, rot: Math.PI / 2, wall: 0xd7e0cf, roof: 0x5b6b3e },
    { x: 26, z: 18, rot: -Math.PI / 2, wall: 0xe8d6e0, roof: 0x6b3a52 },
    { x: -32, z: 18, rot: Math.PI / 2, wall: 0xe9dcc3, roof: 0x8d3b32 },
  ];
  PADS.length = 0;
  [B.bakery, B.tobias, B.home].forEach(b => PADS.push({ x: b.x, z: b.z, r: 5, h: 0.6 }));
  PADS.push({ x: B.chapel.x, z: B.chapel.z, r: 8, h: 0.6 });
  fillers.forEach(f => PADS.push({ x: f.x, z: f.z, r: 4.5, h: 0.6 }));
  PADS.push({ x: 0, z: 8, r: 7, h: 0.55 }); // plaza

  // ---------- terrain ----------
  const SZ = 340, SEG = 220;
  const tg = new THREE.PlaneGeometry(SZ, SZ, SEG, SEG); tg.rotateX(-Math.PI / 2); tg.translate(0, 0, -30);
  const tp = tg.attributes.position; const cols = new Float32Array(tp.count * 3);
  const cGrass = new THREE.Color(0x6f9a4c), cGrass2 = new THREE.Color(0x87a957), cSand = new THREE.Color(0xd8c79a), cMud = new THREE.Color(0x5e5a48), cRock = new THREE.Color(0x7d7a74), cPath = new THREE.Color(0xb79d73), cSnow = new THREE.Color(0xe8eef2);
  const pathD = (x, z) => {
    // village paths: plaza, to dock, to home, to chapel, shore path
    const segs = [[0, 8, 12, -22], [0, 8, -15, 27], [0, 8, -22, -2], [0, 8, 12, 6], [-40, -21, 40, -21], [12, -22, 22, -12]];
    let m = 1e9; for (const [ax, az, bx, bz] of segs) { const vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1); m = Math.min(m, Math.hypot(x - ax - vx * t, z - az - vz * t)); }
    return Math.min(m, Math.hypot(x, z - 8) - 5.5);
  };
  const c = new THREE.Color();
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i); const h = heightAt(x, z); tp.setY(i, h);
    const n = fbm(x * 0.1, z * 0.1, 2);
    if (h < -0.3) c.copy(cMud); else if (h < 0.55 && lakeD(x, z) < 1.12) c.copy(cSand);
    else { c.copy(cGrass).lerp(cGrass2, 0.5 + n * 0.5); if (pathD(x, z) < 1.6) c.lerp(cPath, 0.85); }
    if (h > 9) c.lerp(cRock, sstep(9, 16, h)); if (h > 28) c.lerp(cSnow, sstep(28, 36, h));
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(cols, 3)); tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, addDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 'grass', 0.9));
  terrain.receiveShadow = true; scene.add(terrain);

  let level_grass = null;
  const water = waterPlane({ size: 700, seg: 1 }); water.position.y = 0.05; scene.add(water);

  // ---------- sky & light ----------
  const sky = skyDome({}); scene.add(sky);
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a4a3a, 0.7); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -45; sc.right = sc.top = 45; sc.near = 1; sc.far = 220; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  scene.fog = new THREE.FogExp2(0xcfd9e6, 0.0085);
  const moon = mesh(new THREE.SphereGeometry(14, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false }), 0, 0, 0, false); scene.add(moon);

  // ---------- buildings ----------
  const houses = {};
  const placeHouse = (key, b, opts) => {
    const h = key === 'chapel' ? makeChapel() : makeHouse(opts);
    h.position.set(b.x, 0.6, b.z); h.rotation.y = b.rot; scene.add(h);
    const w = key === 'chapel' ? 8 : opts.w || 6, d = key === 'chapel' ? 15.6 : opts.d || 5;
    const sw = Math.abs(Math.sin(b.rot)) > 0.5;
    const hx = (sw ? d : w) / 2 + 0.1, hz = (sw ? w : d) / 2 + 0.1;
    colliders.push(boxCollider(b.x - hx, 0, b.z - hz, b.x + hx, 30, b.z + hz));
    if (key === 'chapel') colliders[colliders.length - 1] = boxCollider(b.x - 7.9, 0, b.z - 4.1, b.x + 7.9, 30, b.z + 4.1);
    houses[key] = h; return h;
  };
  placeHouse('bakery', B.bakery, { w: 7, d: 6, floors: 2, wall: 0xf3dca6, roof: 0xa8452f, trim: 0x6b432b, seed: 2 });
  placeHouse('tobias', B.tobias, { w: 6, d: 5, floors: 1, wall: 0xc9d6dc, roof: 0x34495e, trim: 0x3e3a36, seed: 5 });
  placeHouse('home', B.home, { w: 5, d: 4.5, floors: 1, wall: 0xb9b3c9, roof: 0x3b3656, trim: 0x2c2838, seed: 9 });
  placeHouse('chapel', B.chapel, {});
  fillers.forEach((f, i) => placeHouse('f' + i, f, { w: 5.5 + R() * 1.5, d: 4.5 + R(), floors: R() > 0.5 ? 2 : 1, wall: f.wall, roof: f.roof, seed: 20 + i }));

  // bakery stall + awning + sign
  const stall = new THREE.Group(); stall.position.set(8.2, 0.6, 8.5); stall.rotation.y = -Math.PI / 2; scene.add(stall);
  stall.add(mesh(G.box(3, 0.9, 1), mat(0x8a5e3c), 0, 0.45, 0));
  for (let i = 0; i < 6; i++) { const lf = mesh(G.cap(0.12, 0.3, 5), mat(i % 2 ? 0xc4782f : 0xd9944a)); lf.rotation.z = Math.PI / 2; lf.position.set(-1.1 + i * 0.44, 1.0, (i % 2) * 0.2 - 0.1); stall.add(lf); }
  const aw = mesh(G.box(3.4, 0.08, 1.6), mat(0xc84b4b), 0, 2.4, 0.2); aw.rotation.x = 0.25; stall.add(aw);
  [-1.6, 1.6].forEach(x => stall.add(mesh(G.box(0.08, 2.4, 0.08), mat(0x5a3c2b), x, 1.2, 0.7)));
  colliders.push(boxCollider(7.6, 0, 6.8, 8.8, 1.5, 10.2));
  const sign = mesh(G.box(0.1, 0.8, 2.2), mat(0x5a3c2b), 9.85, 4.3, 6); scene.add(sign);
  const signTxt = (() => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 180; const g = cv.getContext('2d'); g.fillStyle = '#5a3c2b'; g.fillRect(0, 0, 512, 180); g.fillStyle = '#f6e3b8'; g.font = 'italic 600 92px Georgia'; g.textAlign = 'center'; g.fillText("Marta's", 256, 120); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.75), new THREE.MeshStandardMaterial({ map: signTxt })); sp.position.set(9.79, 4.3, 6); sp.rotation.y = -Math.PI / 2; scene.add(sp);

  // well in plaza
  const well = new THREE.Group(); well.position.set(0, 0.55, 8); scene.add(well);
  well.add(mesh(G.cyl(1.1, 1.2, 0.9, 10), mat(0x8f8a84), 0, 0.45, 0));
  well.add(mesh(G.cyl(0.95, 0.95, 0.92, 10), mat(0x1c2630), 0, 0.47, 0));
  [-1, 1].forEach(s => well.add(mesh(G.box(0.12, 2, 0.12), mat(0x5a3c2b), s * 1, 1.4, 0)));
  const wr = mesh(G.box(2.6, 0.12, 1.4), mat(0x7d3b2e), 0, 2.45, 0); wr.rotation.z = 0; well.add(wr);
  colliders.push(cylCollider(0, 8, 1.25, 0, 1.4));

  // lighthouse on island (dark)
  const lh = makeLighthouse(); lh.position.set(-30, heightAt(-30, -102), -102); scene.add(lh);

  // dock
  const dock = new THREE.Group(); scene.add(dock);
  const plank = mat(0x8a6a4c), post = mat(0x5a4636);
  for (let z = -22; z > -46; z -= 0.5) { const p = mesh(G.box(3, 0.12, 0.44), z % 1 === 0 ? plank : mat(0x7d5f43), 12, 0.84, z); p.rotation.y = (R() - 0.5) * 0.03; dock.add(p); }
  for (let z = -23; z > -46; z -= 3.5) [-1, 1].forEach(s => dock.add(mesh(G.cyl(0.13, 0.13, 3, 6), post, 12 + s * 1.45, -0.5, z)));
  colliders.push(boxCollider(10.5, -2, -46, 13.5, 0.9, -22.5, { dock: true }));
  const boat = makeBoat(0x4f6f8f); boat.position.set(15, 0.15, -36); scene.add(boat);
  updaters.push((dt, t) => { boat.position.y = 0.1 + Math.sin(t * 1.1) * 0.06; boat.rotation.z = Math.sin(t * 0.9) * 0.04; boat.rotation.x = Math.sin(t * 0.7) * 0.02; });
  const tobCrate = makeCrate(); tobCrate.position.set(12, 0.9, -42.6); scene.add(tobCrate);

  // lamp posts along shore + plaza (unlit; nobody lights them anymore)
  const lamps = [];
  for (let x = -36; x <= 36; x += 9) { const lp = makeLampPost(false); lp.position.set(x, heightAt(x, -19.5), -19.5); lp.rotation.y = -Math.PI / 2; scene.add(lp); lamps.push(lp); colliders.push(cylCollider(x, -19.5, 0.22, -5, 3)); }
  [[-4, 3], [5, 13]].forEach(([x, z]) => { const lp = makeLampPost(false); lp.position.set(x, 0.55, z); scene.add(lp); lamps.push(lp); colliders.push(cylCollider(x, z, 0.22, -5, 3)); });

  // trees
  const treeSpots = [];
  for (let i = 0; i < 320; i++) {
    const a = R() * Math.PI * 2, rr = 28 + R() * 110; const x = Math.cos(a) * rr, z = -30 + Math.sin(a) * rr * 0.9;
    if (lakeD(x, z) < 1.12) continue;
    if (PADS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 3)) continue;
    if (pathD(x, z) < 3) continue;
    if (Math.hypot(x, z - 8) < 18 && R() > 0.15) continue;
    const h = heightAt(x, z); if (h > 26) continue;
    treeSpots.push([x, h, z]);
  }
  const statics = new THREE.Group(); scene.add(statics);
  treeSpots.forEach(([x, h, z], i) => {
    const t = (h > 5 || R() > 0.35) ? makePine(5 + R() * 5, i) : makeRoundTree(4 + R() * 3, i);
    t.position.set(x, h - 0.1, z); t.rotation.y = R() * 6; statics.add(t);
    colliders.push(cylCollider(x, z, 0.35, h - 1, h + 3));
  });
  // ---- grass blades (instanced, swaying in the wind) ----
  const grassU = { time: { value: 0 } };
  {
    const bg = new THREE.PlaneGeometry(0.055, 0.4, 1, 4); bg.translate(0, 0.2, 0);
    { const p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y / 0.44)); } }
    const gm = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.9 });
    gm.onBeforeCompile = sh => {
      sh.uniforms.time = grassU.time;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; varying float vGy;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
          float bend = position.y * position.y * 2.2;
          float w = sin(time * 1.8 + ip.x * 0.35 + ip.z * 0.2) * 0.5 + sin(time * 3.1 + ip.x * 1.3) * 0.2;
          transformed.x += w * bend * 0.35; transformed.z += w * bend * 0.15; vGy = position.y / 0.4;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGy;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.45, 1.15, vGy);');
    };
    const N = 40000; const im = new THREE.InstancedMesh(bg, gm, N); im.receiveShadow = true;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), pp = new V3(); const col = new THREE.Color();
    let n = 0;
    for (let i = 0; i < N * 3 && n < N; i++) {
      const x = (R() - 0.5) * 110, z = -24 + R() * 78;
      if (lakeD(x, z) < 1.1) continue; if (pathD(x, z) < 1.4) continue;
      if (PADS.some(p => Math.hypot(x - p.x, z - p.z) < p.r - 0.5)) continue;
      const h = heightAt(x, z);
      q.setFromAxisAngle(new V3(0, 1, 0), R() * 6.28); const s2 = 0.6 + R() * 0.6; sc.set(s2, s2 * (0.6 + R() * 0.8), s2);
      m4.compose(pp.set(x, h, z), q, sc); im.setMatrixAt(n, m4);
      col.setHSL(0.22 + R() * 0.08, 0.45 + R() * 0.2, 0.42 + R() * 0.15); im.setColorAt(n, col); n++;
    }
    im.count = n; im.frustumCulled = false; scene.add(im); level_grass = im; im.userData.full = n; im.userData.qualityScaled = true;
    // flowers
    const fg = new THREE.SphereGeometry(0.06, 7, 5); const fm = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    const FN = 1400; const fl = new THREE.InstancedMesh(fg, fm, FN); let fn = 0;
    const fcols = [0xffffff, 0xffd84a, 0xe85d9a, 0x9b8cff, 0xff8a5c];
    for (let i = 0; i < FN * 4 && fn < FN; i++) {
      const x = (R() - 0.5) * 110, z = -22 + R() * 76;
      if (lakeD(x, z) < 1.15 || pathD(x, z) < 1.6 || PADS.some(p => Math.hypot(x - p.x, z - p.z) < p.r)) continue;
      if (fbm(x * 0.08, z * 0.08, 2) < 0.1) continue;
      m4.compose(pp.set(x, heightAt(x, z) + 0.3 + R() * 0.15, z), q.identity(), sc.setScalar(0.7 + R() * 0.6)); fl.setMatrixAt(fn, m4); fl.setColorAt(fn, col.set(fcols[Math.floor(R() * 5)])); fn++;
    }
    fl.count = fn; fl.frustumCulled = false; scene.add(fl); fl.userData.full = fn; fl.userData.qualityScaled = true;
    // bushes along houses
    PADS.forEach((p, i) => { for (let k = 0; k < 4; k++) { const a = R() * 6.28, rr = p.r + 1.2; const x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr; if (pathD(x, z) < 2 || lakeD(x, z) < 1.1) continue; const b = mesh(G.sph(0.5 + R() * 0.4, 1), mat(0x4f7a3a, { detail: 'leaf', dscale: 3 }), x, heightAt(x, z) + 0.25, z); b.scale.y = 0.7; statics.add(b); } });
  }
  // a few round trees in the village for color
  [[-8, 14], [9, 17], [18, 0], [-20, 22], [3, -12], [-28, 6], [20, 26]].forEach(([x, z], i) => { const t = makeRoundTree(4.5 + R() * 1.5, 50 + i); t.position.set(x, heightAt(x, z), z); scene.add(t); colliders.push(cylCollider(x, z, 0.35, -2, 4)); });
  for (let i = 0; i < 40; i++) { const a = R() * 6.28, rr = 40 + R() * 80; const x = Math.cos(a) * rr, z = -30 + Math.sin(a) * rr; if (lakeD(x, z) < 1.05) continue; const rk = makeRock(0.6 + R() * 1.6, i); rk.position.set(x, heightAt(x, z), z); statics.add(rk); }
  // shoreline rocks & reeds
  for (let i = 0; i < 70; i++) { const a = R() * 6.28; const x = LAKE.x + Math.cos(a) * LAKE.rx * (1.0 + R() * 0.06), z = LAKE.z + Math.sin(a) * LAKE.rz * (1.0 + R() * 0.06); if (Math.abs(x - 12) < 3 && z > -46) continue; const reed = mesh(G.cone(0.05, 1.2 + R(), 3), mat(0x6f7f3a), x, heightAt(x, z) + 0.5, z); statics.add(reed); }
  mergeStatic(statics, scene);
  // props
  [[16.5, 4], [16.8, 5.1]].forEach(([x, z]) => { const b = makeBarrel(); b.position.set(x, 0.6, z); scene.add(b); colliders.push(cylCollider(x, z, 0.45, 0, 1)); });
  [[20.5, -9], [19.8, -10.3]].forEach(([x, z]) => { const cr = makeCrate(); cr.position.set(x, 0.6, z); scene.add(cr); colliders.push(boxCollider(x - 0.4, 0, z - 0.4, x + 0.4, 1.4, z + 0.4)); });
  const fence = makeFence(9); fence.position.set(-15, 0.6, 35); scene.add(fence);
  const f2 = makeFence(7); f2.position.set(-19, 0.6, 31); f2.rotation.y = Math.PI / 2; scene.add(f2);
  // laundry line
  const ll = new THREE.Group(); ll.position.set(-1, 0.55, 23.5); scene.add(ll);
  [-3, 3].forEach(x => ll.add(mesh(G.cyl(0.05, 0.05, 2.2, 5), mat(0x5a3c2b), x, 1.1, 0)));
  ll.add(mesh(G.box(6, 0.02, 0.02), mat(0xdddddd), 0, 2.1, 0));
  const sheets = [];
  [0xf4f1ea, 0xc9d8ef, 0xf0d6d6].forEach((cc, i) => { const s = mesh(new THREE.PlaneGeometry(1.4, 1.2, 8, 8), new THREE.MeshStandardMaterial({ color: cc, side: THREE.DoubleSide }), -1.8 + i * 1.8, 1.5, 0); ll.add(s); sheets.push(s); });
  updaters.push((dt, t) => sheets.forEach((s, i) => { s.rotation.x = Math.sin(t * 1.3 + i) * 0.18; }));

  // ---------- people ----------
  const look = insomniacLook(gender);
  const npcs = {};
  npcs.marta = makePerson(PEOPLE.marta);
  npcs.tobias = makePerson(PEOPLE.tobias);
  npcs.wren = makePerson(PEOPLE.wren);
  npcs.pell = makePerson(PEOPLE.pell);
  npcs.ines = makePerson(PEOPLE.ines);
  // Chapter Two folk (hidden until then)
  const ch2npc = ['hal', 'mira', 'theo', 'bram'];
  npcs.hal = makePerson(PEOPLE.hal); npcs.mira = makePerson(PEOPLE.mira); npcs.theo = makePerson(PEOPLE.theo); npcs.bram = makePerson(PEOPLE.bram);
  const bench2Y = heightAt(-21.2, 4.2);
  { const bench = new THREE.Group(); bench.position.set(-21.2, bench2Y, 4.2); bench.rotation.y = Math.PI / 2; scene.add(bench);
    bench.add(mesh(G.box(1.9, 0.1, 0.5, 0.03), mat(0x7a5a3c, { detail: 'wood', dscale: 3 }), 0, 0.5, 0)); bench.add(mesh(G.box(1.9, 0.5, 0.08, 0.03), mat(0x7a5a3c, { detail: 'wood', dscale: 3 }), 0, 0.8, -0.22));
    [-0.85, 0.85].forEach(x => bench.add(mesh(G.box(0.08, 0.5, 0.45), mat(0x4a3a2a), x, 0.25, 0))); colliders.push(boxCollider(-21.5, bench2Y - 1, 3.2, -20.9, bench2Y + 0.55, 5.2)); }
  { const cr = makeCrate(); cr.position.set(-5, 0.6, 16.3); scene.add(cr); colliders.push(boxCollider(-5.4, 0, 15.9, -4.6, 1.0, 16.7));
    const bench = new THREE.Group(); bench.position.set(-9.3, 0.6, 12.6); bench.rotation.y = -Math.PI / 2; scene.add(bench);
    bench.add(mesh(G.box(1.8, 0.1, 0.5, 0.03), mat(0x7a5a3c, { detail: 'wood', dscale: 3 }), 0, 0.5, 0)); bench.add(mesh(G.box(1.8, 0.5, 0.08, 0.03), mat(0x7a5a3c, { detail: 'wood', dscale: 3 }), 0, 0.8, -0.22));
    [-0.8, 0.8].forEach(x => bench.add(mesh(G.box(0.08, 0.5, 0.45), mat(0x4a3a2a), x, 0.25, 0)));
    colliders.push(boxCollider(-9.6, 0, 11.7, -9.0, 1.1, 13.5));
    const bucket = mesh(G.cyl(0.18, 0.15, 0.3, 12), mat(0x8a9aa8, { metalness: 0.6, roughness: 0.4 }), -10.6, 0.75, 7.6); scene.add(bucket); }
  const mop = new THREE.Group(); mop.add(mesh(G.cyl(0.02, 0.02, 1.4, 5), mat(0x8a6a4c), 0, -0.4, 0)); mop.add(mesh(G.cyl(0.14, 0.18, 0.18, 8), mat(0xe8e2d0, { detail: 'fabric' }), 0, -1.1, 0)); npcs.mira.userData.parts.hands[1].add(mop); mop.position.set(0, -0.05, 0.03); mop.rotation.x = 0.35;
  Object.values(npcs).forEach(n => scene.add(n));
  // Pell's broom, Ines's basket
  const broom = new THREE.Group(); broom.add(mesh(G.cyl(0.02, 0.02, 1.5, 5), mat(0x8a6a4c, { detail: 'wood', dscale: 4 }), 0, -0.4, 0)); broom.add(mesh(G.cone(0.12, 0.38, 6), mat(0xc9a65a, { detail: 'bark', dscale: 8 }), 0, -1.2, 0)); npcs.pell.userData.parts.hands[1].add(broom); broom.position.set(0, -0.05, 0.03); broom.rotation.x = 0.35;
  const basket = mesh(G.cyl(0.2, 0.16, 0.2, 8), mat(0xb08a5c, { detail: 'wood', dscale: 8 }), 0, -0.16, 0.06); npcs.ines.userData.parts.hands[0].add(basket);
  // the sleeping insomniac (storm memory only)
  const sleeper = makePerson({ ...look, eyesClosed: true }); sleeper.userData.st.pose = 'slump'; sleeper.visible = false; scene.add(sleeper);
  const chairBody = makePerson(look); chairBody.userData.st.pose = 'sit'; chairBody.userData.st.seat = 0.52; for (let i = 0; i < 40; i++) chairBody.userData.update(0.05, i * 0.05, 0); chairBody.visible = false;
  const sleeperLan = makeLantern(false); sleeperLan.position.set(0.42, 0.05, 0.25); sleeper.add(sleeperLan);
  const npcState = {
    marta: { home: new V3(9.6, 0.6, 7.4), route: [new V3(9.6, 0.6, 8.6), new V3(9.6, 0.6, 4.3)], yaw: -Math.PI / 2 },
    tobias: { home: new V3(12, 0.9, -42.6), yaw: Math.PI, pose: 'sit', seat: 0.4 },
    wren: { home: new V3(-7, 0.25, -23.5), yaw: Math.PI * 0.95 },
    pell: { home: new V3(-19.5, 0.6, 3), route: [new V3(-19.5, 0.6, 1), new V3(-19.5, 0.6, 6)], yaw: Math.PI / 2 },
    ines: { home: new V3(-1, 0.55, 22.2), route: [new V3(-2.5, 0.55, 22.2), new V3(1.5, 0.55, 22.2)], yaw: 0 },
    hal: { home: new V3(-5, 0.45, 16.35), yaw: 0, pose: 'sit', fixedY: true, seat: 0.55 },
    mira: { home: new V3(-10.9, 0.6, 9), route: [new V3(-10.8, 0.6, 7.2), new V3(-10.8, 0.6, 10.6)], yaw: Math.PI / 2 },
    theo: { home: new V3(-9.25, 0.53, 12.6), yaw: -Math.PI / 2, pose: 'sit', fixedY: true, seat: 0.62 },
    bram: { home: new V3(-21.15, bench2Y, 3.75), yaw: Math.PI / 2, pose: 'sit', fixedY: true, seat: 0.55 },
  };
  for (const k in npcState) { const s = npcState[k]; s.pos = s.home.clone(); s.ri = 0; s.wait = R() * 3; s.curYaw = s.yaw; s.talking = false; }

  // stones Wren throws
  const stones = []; const ripples = [];
  const rippleGeo = new THREE.RingGeometry(0.3, 0.42, 24); rippleGeo.rotateX(-Math.PI / 2);
  let throwT = 3;
  const throwStone = () => {
    const w = npcState.wren; if (!npcs.wren.visible) return;
    const s = mesh(G.sph(0.06, 0), mat(0x777777), w.pos.x, w.pos.y + 1.0, w.pos.z);
    const dir = new V3(-0.35, 0, -1).normalize();
    s.userData = { v: new V3(dir.x * 9, 2.5, dir.z * 9), skips: 3 + Math.floor(R() * 4) };
    scene.add(s); stones.push(s);
    npcs.wren.userData.parts.arms[1].rotation.x = -2.2;
  };
  const ripple = (x, z) => { const m = new THREE.Mesh(rippleGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false })); m.position.set(x, 0.12, z); scene.add(m); ripples.push(m); };

  // ---------- night extras ----------
  const fireflies = particles({ count: 220, area: [90, 5, 70], center: [0, 0.5, 5], color: 0xd8ff8a, size: 0.18, opacity: 0.9, drift: [0, 0.05, 0], seed: 4 });
  fireflies.visible = false; scene.add(fireflies);
  const motes = particles({ count: 160, area: [80, 12, 70], center: [0, 0.5, 5], color: 0xfff3c4, size: 0.08, opacity: 0.5, seed: 8 });
  scene.add(motes);
  // rain for storm memory
  const rainN = 5000, rainPos = new Float32Array(rainN * 6);
  for (let i = 0; i < rainN; i++) { const x = (R() - 0.5) * 80, y = R() * 30, z = (R() - 0.5) * 80 - 20; rainPos.set([x, y, z, x + 0.05, y - 0.7, z], i * 6); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9fb0d0, transparent: true, opacity: 0.35 }));
  rain.visible = false; rain.frustumCulled = false; scene.add(rain);
  // ferry lantern far out on the lake during storm memory
  const ferry = makeBoat(0x3a3f4a); ferry.position.set(-8, 0.1, -80); ferry.visible = false; scene.add(ferry);
  const ferryLight = new THREE.PointLight(0xffb347, 0, 18); ferryLight.position.set(0, 1.5, 0); ferry.add(ferryLight);
  const ferryLan = makeLantern(true); ferryLan.position.set(0, 0.5, 1.5); ferry.add(ferryLan);

  // ---------- dream chairs (night) ----------
  const portals = [];
  const makePortal = (pos, color) => {
    const g = new THREE.Group(); g.position.copy(pos);
    const pts = particles({ count: 70, area: [1.4, 1.6, 0.6], center: [0, -0.8, 0], color, size: 0.09, opacity: 0.95, drift: [0, 0.25, 0], seed: Math.floor(pos.x * 7) });
    g.add(pts);
    const light = new THREE.PointLight(color, 0, 7); g.add(light);
    scene.add(g); portals.push({ g, pts, light, on: false });
    return portals[portals.length - 1];
  };
  const winWorld = (house, idx, out = 0.9) => {
    const w = house.userData.wins[idx]; const p = new V3(); w.getWorldPosition(p);
    const n = new V3(0, 0, 1).applyQuaternion(w.getWorldQuaternion(new THREE.Quaternion())); return { p, n, chair: p.clone().addScaledVector(n, out) };
  };
  scene.updateMatrixWorld(true);
  const chairs = {};
  const placeChair = (key, house, winIdx, color) => {
    const w = winWorld(house, winIdx, 2.1);
    const ch = makeChair(); ch.position.set(w.chair.x, 0.6, w.chair.z); ch.rotation.y = Math.atan2(-w.n.x, -w.n.z); scene.add(ch); ch.visible = false;
    const portal = makePortal(w.p.clone().addScaledVector(w.n, 0.15), color);
    chairs[key] = { chair: ch, win: w, portal, seatYaw: Math.atan2(w.n.x, w.n.z) };
  };
  placeChair('marta', houses.bakery, 0, 0xffc46b);
  placeChair('tobias', houses.tobias, 0, 0x7fa8ff);
  placeChair('wren', houses.tobias, 2, 0xfff07a);
  placeChair('hal', houses.f0, 0, 0xffb070);
  placeChair('couple', houses.f2, 0, 0xff9ab8);
  { // lighthouse: chair at end of dock facing the island
    const ch = makeChair(); ch.position.set(12, 0.9, -45.3); ch.rotation.y = Math.PI; scene.add(ch); ch.visible = false;
    const portal = makePortal(new V3(12, 2.4, -46.2), 0xbfe3ff);
    chairs.keeper = { chair: ch, win: { p: new V3(-30, 14, -102), n: new V3(0, 0, 1) }, portal, seatYaw: 0 };
  }

  // ---------- interactables ----------
  const level = {
    scene, colliders, interactables, playerActive: true, bloom: { strength: 0.55, radius: 0.6, threshold: 0.88 },
    npcs, npcState, chairs, houses, lamps, sleeper, ferry, chairBody, phase: 'day1', fov: 72,
    groundAt: (x, z) => heightAt(x, z) + (heightAt(x, z) < 0.05 ? 0 : 0),
    blocked(x, z, y) {
      if (Math.hypot(x * 0.9, (z + 30) * 0.8) > 100) return true;
      const h = heightAt(x, z);
      if (h < -0.35) { return !(x > 10.6 && x < 13.4 && z > -46 && z < -22 && y > 0.5); }
      return false;
    },
    stepSound(p) { if (p.x > 10.5 && p.x < 13.5 && p.z < -22 && p.y > 0.7) return 'stepWood'; if (heightAt(p.x, p.z) < 0.4) return 'stepSoft'; return 'step'; },
  };
  const near = (k, d = 2.6) => ({ pos: () => npcState[k].pos });
  const talkable = (k, name, fn, r = 2.8) => {
    const it = { r, label: () => `Talk to ${name}`, enabled: () => npcs[k].visible && !!level.talk[k], action: () => talkTo(k, fn) };
    Object.defineProperty(it, 'pos', { get: () => new V3(npcState[k].pos.x, npcState[k].pos.y + 1.4 * npcs[k].scale.y, npcState[k].pos.z) });
    interactables.push(it);
  };
  level.talk = {};
  const talkTo = async (k, fn) => {
    const s = npcState[k]; s.talking = true; npcs[k].userData.st.talkT = 0.01;
    const p = game.player; const dx = p.pos.x - s.pos.x, dz = p.pos.z - s.pos.z; s.faceYaw = Math.atan2(dx, dz);
    const lines = level.talk[k](); npcs[k].userData.st.talkT = 99;
    const picks = await game.ui.talk(lines);
    npcs[k].userData.st.talkT = 0; s.talking = false; s.faceYaw = null;
    level.onTalked && level.onTalked(k, picks);
  };
  talkable('marta', 'Marta'); talkable('tobias', 'Tobias'); talkable('wren', 'Wren'); talkable('pell', 'Pell'); talkable('ines', 'Ines'); talkable('hal', 'Hal'); talkable('mira', 'Mira'); talkable('theo', 'Theo'); talkable('bram', 'Bram');
  const addSpot = (pos, label, action, r = 3, enabled) => interactables.push({ pos, label, action, r, enabled });
  addSpot(new V3(-15, 1.9, 27.6), () => level.doorLabel ? level.doorLabel() : null, () => level.onDoor && level.onDoor(), 3, () => !!(level.doorLabel && level.doorLabel()));
  addSpot(new V3(-17.2, 1.8, 2.9), 'Chapel door', () => game.ui.whisper(level.phase.startsWith('night') ? "Locked. Inside, water drips somewhere it shouldn't." : "Locked. The belfry above is empty. The bell's been gone since the storm."), 3, () => !level.phase.startsWith('storm'));
  addSpot(new V3(0, 1.6, 8), 'Look into the well', () => game.ui.whisper(level.phase.startsWith('night') ? 'Stars, far down. None of them look like yours.' : 'Your reflection is down there somewhere. You don’t look for it.'), 2.6);
  lamps.forEach(lp => addSpot(new V3(lp.position.x + 0.5, lp.position.y + 2.6, lp.position.z), 'Unlit lamp', () => game.ui.whisper(['Cold. Nobody has lit these in a year.', 'There’s still a little oil in it.', 'Your hand knows exactly where the latch is. Strange.'][Math.floor(Math.random() * 3)]), 2.4, () => level.phase !== 'storm'));
  // chairs
  const chairIt = key => {
    const C = chairs[key];
    const it = { r: 2.6, pos: C.chair.position.clone().add(new V3(0, 1, 0)), enabled: () => C.chair.visible && !!level.chairInfo, label: () => level.chairInfo(key).label, locked: () => level.chairInfo(key).locked, onLocked: () => game.ui.whisper(level.chairInfo(key).why || ''), action: () => level.onChair && level.onChair(key) };
    interactables.push(it);
  };
  ['marta', 'tobias', 'wren', 'keeper', 'hal', 'couple'].forEach(chairIt);
  // stall bread
  addSpot(new V3(8.2, 1.6, 8.5), 'Bread', () => game.ui.whisper(level.phase === 'day2' ? 'A loaf with a burnt top sits proudly in the middle. Labelled: "RUSTIC."' : 'Every loaf identical. Not a crumb out of place. It must take her all night.'), 2.4, () => level.phase.startsWith('day'));
  addSpot(new V3(15, 1, -36), 'Tobias’s boat', () => game.ui.whisper('Freshly tarred, oars waxed. Ready to go out. It never does.'), 3.5, () => level.phase.startsWith('day'));

  // ---------- phases ----------
  const setLook = (o) => {
    const u = sky.userData.u;
    u.top.value.set(o.top); u.horizon.value.set(o.horizon); u.bottom.value.set(o.bottom || o.fog);
    u.sunDir.value.copy(o.sun).normalize(); u.sunColor.value.set(o.sunColor); u.stars.value = o.stars || 0; u.sunSize.value = o.sunSize || 0.9993;
    scene.fog.color.set(o.fog); scene.fog.density = o.fogD;
    hemi.color.set(o.hemiSky); hemi.groundColor.set(o.hemiGround); hemi.intensity = o.hemiI;
    sun.color.set(o.light); sun.intensity = o.lightI;
    level.sunDir = o.sun.clone().normalize();
    const wu = water.userData.u; wu.deep.value.set(o.wDeep); wu.shallow.value.set(o.wShallow); wu.skyc.value.set(o.wSky); wu.sunDir.value.copy(o.sun); wu.sunColor.value.set(o.wSun || o.sunColor); wu.wave.value = o.wave || 1;
    moon.visible = !!o.moon; if (o.moon) moon.position.copy(o.sun).normalize().multiplyScalar(700);
    game.renderer.toneMappingExposure = o.exposure || 1;
    level.lookId = 'village_' + o.id; if (game.level === level) game.applyLook();
  };
  const LOOKS = {
    day: { top: 0x4f86c6, horizon: 0xf3d9b1, fog: 0xd6dce4, fogD: 0.0048, sun: new V3(0.6, 0.45, 0.35), sunColor: 0xfff0c8, hemiSky: 0xcfe3ff, hemiGround: 0x6b5a45, hemiI: 1.0, light: 0xffeccc, lightI: 2.6, wDeep: 0x123d52, wShallow: 0x3f8a96, wSky: 0x8fb4d6, exposure: 1.0 },
    day2: { top: 0x3f7fc9, horizon: 0xffd9a0, fog: 0xe4dccf, fogD: 0.0042, sun: new V3(-0.5, 0.5, 0.25), sunColor: 0xffe3b0, hemiSky: 0xd8e6ff, hemiGround: 0x7a6248, hemiI: 0.9, light: 0xffe4b8, lightI: 2.6, wDeep: 0x1a4c63, wShallow: 0x5aa8b0, wSky: 0xcfe0f0, exposure: 1.02 },
    dusk: { top: 0x2b2f6b, horizon: 0xf08a5d, fog: 0x8a6f86, fogD: 0.01, sun: new V3(0.9, 0.06, 0.2), sunColor: 0xff9f6b, hemiSky: 0x8c7fb8, hemiGround: 0x3d2f3a, hemiI: 0.6, light: 0xff9a6b, lightI: 1.4, wDeep: 0x1c2140, wShallow: 0x5d4f7a, wSky: 0xd88a7a, exposure: 1.0 },
    night: { top: 0x0c1433, horizon: 0x34407a, bottom: 0x0a0c1c, fog: 0x232c52, fogD: 0.0085, sun: new V3(-0.35, 0.55, -0.8), sunColor: 0xc8d4ff, sunSize: 0.9999, stars: 1, moon: true, hemiSky: 0x8ea0e6, hemiGround: 0x2a2440, hemiI: 1.05, light: 0xb4c4ff, lightI: 1.5, wDeep: 0x0a1430, wShallow: 0x2a3d78, wSky: 0x3c4c90, wSun: 0xdfe6ff, exposure: 1.3 },
    storm: { top: 0x161a26, horizon: 0x353d52, bottom: 0x0a0b10, fog: 0x2a3040, fogD: 0.022, sun: new V3(0.2, 0.6, -0.8), sunColor: 0x334, stars: 0, hemiSky: 0x6a7899, hemiGround: 0x1a1a24, hemiI: 0.8, light: 0x9fafcf, lightI: 0.7, wDeep: 0x05070c, wShallow: 0x1b2230, wSky: 0x2a3142, wave: 3.5, exposure: 1.1 },
  };
  let lightning = 0, nextBolt = 3;
  const litLampMat = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffb347, emissiveIntensity: 3 });
  level.setPhase = (ph) => {
    level.phase = ph;
    const night = ph.startsWith('night'), storm = ph === 'storm';
    const lk = storm ? 'storm' : night ? 'night' : ph === 'dusk' ? 'dusk' : (ph === 'day2' || /day[3-9]/.test(ph)) ? 'day2' : 'day';
    setLook({ ...LOOKS[lk], id: lk });
    fireflies.visible = night; motes.visible = !night && !storm; rain.visible = storm;
    const winOn = night || ph === 'dusk';
    Object.entries(houses).forEach(([k, h]) => { if (h.userData.winMat) h.userData.winMat.emissiveIntensity = winOn && k !== 'home' ? (night ? 2.2 : 1.0) : 0; });
    const ch2 = /day[3-9]/.test(ph) || /night[3-9]/.test(ph);
    const late = /day[6-9]/.test(ph) || ph === 'dusk';
    for (const k in npcs) npcs[k].visible = !night && !storm && (k === 'bram' ? late : ch2npc.includes(k) ? ch2 : true);
    // after Chapter One the shore lamps burn every night
    lamps.forEach(lp => { const gl = lp.userData.lantern.userData.glass; if (!gl.userData.orig) gl.userData.orig = gl.material; gl.material = (ch2 && night) ? litLampMat : gl.userData.orig; });
    for (const k in chairs) chairs[k].chair.visible = night;
    portals.forEach(p => { p.on = false; p.g.visible = false; });
    sleeper.visible = storm; ferry.visible = storm;
    lh.userData.lamp.material.emissiveIntensity = storm ? 0 : 0;
    // NPC placement per day
    if (ph === 'day2' || /day[3-9]/.test(ph)) {
      Object.assign(npcState.tobias, { home: new V3(13, 0.9, -34.5), yaw: -Math.PI / 2, pose: 'stand' });
      Object.assign(npcState.wren, { home: new V3(4, 0.4, -22.3), yaw: Math.PI });
      Object.assign(npcState.marta, { home: new V3(7, 0.6, 10.6), route: [new V3(6.5, 0.55, 10.8), new V3(3, 0.55, 11.5)], yaw: -Math.PI / 2 });
    }
    // after the lighthouse: Pell sits on the bench beside Bram instead of sweeping
    if (late) Object.assign(npcState.pell, { home: new V3(-21.15, bench2Y, 4.75), route: null, yaw: Math.PI / 2, pose: 'sit', fixedY: true, seat: 0.55 });
    else Object.assign(npcState.pell, { home: new V3(-19.5, 0.6, 3), route: [new V3(-19.5, 0.6, 1), new V3(-19.5, 0.6, 6)], yaw: Math.PI / 2, pose: undefined, fixedY: false, seat: undefined });
    if (!late) npcs.pell.userData.st.pose = 'stand';
    greeted.clear();
    for (const k in npcState) { const s = npcState[k]; s.pos.copy(s.home); s.ri = 0; }
    npcs.tobias.userData.st.pose = npcState.tobias.pose || 'stand';
    tobCrate.visible = npcState.tobias.pose === 'sit';
  };
  // ---------- passing greetings ----------
  const greeted = new Set(); let greetCd = 0;
  const GREET = {
    marta: ['Morning! Mind the flour.', 'You look like you could use a roll.', 'Shoo, shoo, I\u2019m busy! …Hello, though.'],
    tobias: ['Mm. Morning.', 'Water\u2019s calm today.', 'Wren\u2019s round here somewhere.'],
    wren: ['Hi! Watch this one skip!', 'You still look tired.', 'Hello hello!'],
    pell: ['Fine day for sweeping.', 'Evening.', 'Mind the step.'],
    ines: ['Herbs for the soup, love?', 'Hello, dear.', 'Lovely to see you up and about.'],
    hal: ['Can\u2019t stop, can\u2019t stop.', 'Morning.'], mira: ['Shoes!', 'Hello! Don\u2019t step there, it\u2019s wet.'], theo: ['Lovely day for it.', 'Afternoon.'], bram: ['Still here.', 'Aye.'],
  };
  const greetUpdate = (dt, t, P) => {
    greetCd -= dt;
    for (const k in npcs) {
      const n = npcs[k], st = n.userData.st;
      if (st.waveT > 0) { st.waveT -= dt; const B = n.userData.parts.bones; if (B && k !== 'pell' && st.pose !== 'sit') { B.upperR.rotation.set(-2.5, 0, -0.35 + Math.sin(t * 10) * 0.22); B.foreR.rotation.set(-0.5, 0, 0); } }
      if (greetCd > 0 || !n.visible || greeted.has(k) || npcState[k].talking || game.ui.busy || !level.playerActive) continue;
      const s = npcState[k]; if (Math.hypot(P.x - s.pos.x, P.z - s.pos.z) > 3.4) continue;
      greeted.add(k); greetCd = 7;
      const pool = GREET[k] || ['Hello.']; game.ui.whisper(pool[Math.floor(Math.random() * pool.length)], k.toUpperCase(), 3);
      st.waveT = 1.6;
    }
  };
  // ---------- birds by day, bats by night ----------
  const flock = new THREE.Group(); scene.add(flock); flock.userData.noAssemble = true;
  const birdGeo = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, -0.5, 0, -0.05, 0, 0, -0.15, 0, 0, 0.18, 0.5, 0, -0.05, 0, 0, -0.15], 3)); g.computeVertexNormals(); return g; })();
  const birdM = new THREE.MeshBasicMaterial({ color: 0x2a2a30, side: THREE.DoubleSide, fog: true });
  const birds = [];
  for (let i = 0; i < 16; i++) { const b = new THREE.Mesh(birdGeo, birdM); b.userData = { c: new V3(-10 + (i % 3) * 18, 16 + R() * 8, -10 + Math.floor(i / 6) * 14), r: 7 + R() * 9, sp: (0.25 + R() * 0.2) * (R() < 0.5 ? 1 : -1), ph: R() * 6.28, f: 7 + R() * 4 }; flock.add(b); birds.push(b); }
  const flockUpdate = (dt, t) => {
    const night = level.phase.startsWith('night'), storm = level.phase === 'storm';
    flock.visible = !storm; birdM.color.setHex(night ? 0x0a0a12 : 0x2a2a30);
    birds.forEach((b, i) => {
      const u = b.userData, sp = u.sp * (night ? 2.2 : 1), a = t * sp + u.ph;
      const wob = night ? Math.sin(t * 5 + i) * 1.2 : 0;
      b.position.set(u.c.x + Math.cos(a) * u.r + wob, u.c.y + Math.sin(t * 0.7 + i) * 1.2 - (night ? 6 : 0), u.c.z + Math.sin(a) * u.r);
      b.rotation.set(0, -a + (sp > 0 ? 0 : Math.PI), Math.sin(t * 0.7 + i) * 0.2);
      // wingbeat: squeeze the wingspan and bob the body
      const flap = Math.sin(t * u.f * (night ? 1.8 : 1) + i);
      b.scale.set(0.7 + Math.abs(flap) * 0.4, 1, 1); b.position.y += flap * 0.15;
    });
  };
  updaters.push((dt, t) => { flockUpdate(dt, t); greetUpdate(dt, t, game.player.pos); });
  level.portal = (key, on) => { const p = chairs[key].portal; p.on = on; p.g.visible = on; };
  level.sun = sun;

  // ---------- update ----------
  level.update = (dt, t) => {
    water.userData.u.time.value = t; grassU.time.value = t;
    const P = game.player.pos;
    sun.position.set(P.x + level.sunDir.x * 80, P.y + level.sunDir.y * 80, P.z + level.sunDir.z * 80);
    sun.target.position.set(P.x, P.y, P.z);
    fireflies.visible && fireflies.userData.update(dt, t);
    motes.visible && motes.userData.update(dt, t);
    updaters.forEach(f => f(dt, t));
    if (sleeper.visible) sleeper.userData.update(dt, t, 0);
    portals.forEach(p => { if (!p.on) return; p.pts.userData.update(dt, t); p.light.intensity = 2.2 + Math.sin(t * 2.3) * 0.8; p.pts.rotation.y += dt * 0.6; });
    // npcs
    for (const k in npcs) {
      const n = npcs[k], s = npcState[k]; if (!n.visible) continue;
      let speed = 0;
      if (s.route && !s.talking && !level.freezeNpcs) {
        s.wait -= dt;
        if (s.wait <= 0) {
          const tgt = s.route[s.ri]; const dx = tgt.x - s.pos.x, dz = tgt.z - s.pos.z, d = Math.hypot(dx, dz);
          if (d < 0.1) { s.ri = (s.ri + 1) % s.route.length; s.wait = 2 + R() * 4; }
          else { const sp = Math.min(1.2, d * 3); s.pos.x += dx / d * sp * dt; s.pos.z += dz / d * sp * dt; speed = sp; s.curYaw = damp(s.curYaw, Math.atan2(dx, dz), 6, dt); }
        } else s.curYaw = lerpAngle(s.curYaw, s.yaw, 1 - Math.exp(-3 * dt));
      }
      if (s.faceYaw != null) s.curYaw = lerpAngle(s.curYaw, s.faceYaw, 1 - Math.exp(-6 * dt));
      else if (!s.route) s.curYaw = lerpAngle(s.curYaw, s.yaw, 1 - Math.exp(-3 * dt));
      if (k !== 'tobias' && !s.fixedY) s.pos.y = heightAt(s.pos.x, s.pos.z);
      n.position.copy(s.pos); n.rotation.y = s.curYaw; n.userData.st.seat = s.seat; if (s.fixedY && s.pose) n.userData.st.pose = s.pose;
      n.userData.update(dt, t, speed);
      // head looks at player when near
      const hp = n.userData.parts.headPivot; const dx = P.x - s.pos.x, dz = P.z - s.pos.z, dd = Math.hypot(dx, dz);
      if (dd < 6 && k !== 'wren') { let a = Math.atan2(dx, dz) - s.curYaw; a = Math.atan2(Math.sin(a), Math.cos(a)); hp.rotation.y = damp(hp.rotation.y, clamp(a, -1.1, 1.1), 5, dt); }
      else hp.rotation.y = damp(hp.rotation.y, 0, 3, dt);
      if (k === 'pell' && speed < 0.1) n.userData.parts.arms[1].rotation.x = -0.6 + Math.sin(t * 3) * 0.35;
    }
    // Wren skipping stones
    if (npcs.wren.visible && !npcState.wren.talking) {
      throwT -= dt; if (throwT <= 0) { throwStone(); throwT = 4 + R() * 3; }
      const arm = npcs.wren.userData.parts.arms[1]; arm.rotation.x = damp(arm.rotation.x, 0, 3, dt);
    }
    for (let i = stones.length - 1; i >= 0; i--) {
      const s = stones[i], u = s.userData; u.v.y -= 12 * dt; s.position.addScaledVector(u.v, dt);
      if (s.position.y < 0.1) { if (u.skips-- > 0) { ripple(s.position.x, s.position.z); u.v.y = Math.abs(u.v.y) * 0.55; u.v.x *= 0.8; u.v.z *= 0.8; s.position.y = 0.11; } else { ripple(s.position.x, s.position.z); scene.remove(s); stones.splice(i, 1); } }
    }
    for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i]; r.scale.multiplyScalar(1 + dt * 1.8); r.material.opacity -= dt * 0.5; if (r.material.opacity <= 0) { scene.remove(r); ripples.splice(i, 1); } }
    // storm
    if (rain.visible) {
      const a = rg.attributes.position.array;
      for (let i = 0; i < rainN; i++) { const k = i * 6; a[k + 1] -= 28 * dt; a[k + 4] -= 28 * dt; if (a[k + 4] < -1) { a[k + 1] += 30; a[k + 4] += 30; } }
      rg.attributes.position.needsUpdate = true; rain.position.set(P.x, 0, P.z + 20);
      nextBolt -= dt; if (nextBolt < 0) { lightning = 1; nextBolt = 3 + R() * 5; setTimeout(() => game.audio.sfx('thunder', 0.8), 300 + R() * 900); }
      lightning = Math.max(0, lightning - dt * 2.5);
      hemi.intensity = 0.8 + (lightning > 0.6 || (lightning > 0.2 && lightning < 0.35) ? lightning * 3 : 0);
      sky.userData.u.horizon.value.setRGB(0.11 + lightning * 0.5, 0.13 + lightning * 0.5, 0.19 + lightning * 0.6);
      ferry.position.y = Math.sin(t * 1.6) * 0.5; ferry.rotation.z = Math.sin(t * 1.3) * 0.3; ferry.rotation.x = Math.sin(t * 1.1) * 0.15;
      ferryLight.intensity = 3;
    }
  };
  level.setPhase('day1');
  return level;
}

function lerpAngle(a, b, t) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * t; }
