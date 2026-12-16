// Mira and Theo's dream, "Two Languages": one house, two people, each loving the other in a language the other can't hear.
import * as THREE from 'three';
import { V3, rng, mat, glow, mesh, particles, clamp, smooth, lerp, damp, wait, roomEnv, mergeStatic } from './util.js';
import { makePerson, LOOKS, G } from './models.js';
import { dreamKit } from './dreamkit.js';

export function createCouple(game) {
  const scene = new THREE.Scene();
  const R = rng(61);
  const level = { lookId: 'couple', scene, colliders: [], interactables: [], playerActive: false, bloom: { strength: 0.35, radius: 0.6, threshold: 0.92 }, fov: 74 };
  const K = dreamKit(game, level);
  K.drain = 0.6;

  scene.background = new THREE.Color(0xb8a49a);
  scene.fog = new THREE.FogExp2(0xb8a49a, 0.01);
  scene.environment = roomEnv(game.renderer); scene.environmentIntensity = 0.25;
  const hemi = new THREE.HemisphereLight(0xfff4ec, 0x6a5048, 0.8); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0dc, 0.9); sun.position.set(10, 30, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -30; sc.right = sc.top = 30; sc.far = 100; scene.add(sun, sun.target);
  const sparkle = particles({ count: 300, area: [26, 5, 60], center: [-14, 0.2, -22], color: 0xffffff, size: 0.06, opacity: 0.8, drift: [0, 0.05, 0], seed: 4 });
  sparkle.userData.noAssemble = true; scene.add(sparkle);
  const dustT = particles({ count: 200, area: [26, 5, 60], center: [14, 0.2, -22], color: 0x9ab0e0, size: 0.07, opacity: 0.5, drift: [0, 0.03, 0], seed: 9 });
  dustT.userData.noAssemble = true; scene.add(dustT);

  const H = 4.6;
  const wallM = (c, d = 'plaster') => mat(c, { detail: d, dscale: 1.2 });
  const solid = (x0, y0, z0, x1, y1, z1, m) => { const w = x1 - x0, h = y1 - y0, d = z1 - z0; const me = mesh(G.box(w, h, d, Math.min(0.04, Math.min(w, h, d) * 0.2)), m, x0 + w / 2, y0 + h / 2, z0 + d / 2); scene.add(me); level.colliders.push({ min: new V3(x0, y0, z0), max: new V3(x1, y1, z1), active: true }); return me; };
  const floorPolish = new THREE.MeshStandardMaterial({ color: 0xd8ccc0, roughness: 0.12, metalness: 0.0 });
  const floorWood = mat(0x8a6a50, { detail: 'wood', dscale: 1.4 });
  const floorDim = mat(0x4a4a5a, { detail: 'wood', dscale: 1.4 });
  const wood = mat(0x7a5a40, { detail: 'wood', dscale: 3 });
  const cream = wallM(0xe0d0c0), rose = wallM(0xe8c8c0), blue = wallM(0x5a6a8a), wall2 = wallM(0xd8c0b0);

  // ---------- the hall (stretches when you aren't ready) ----------
  solid(-2.4, -1, -90, 2.4, 0, 6, floorWood);
  solid(-2.6, 0, 6, 2.6, H, 6.3, rose);
  // door gaps into wings: remove wall sections by re-building with gaps (z ranges)
  const hallWall = (sx, segs) => segs.forEach(([z0, z1]) => solid(sx < 0 ? -2.6 : 2.4, 0, z1, sx < 0 ? -2.4 : 2.6, H, z0, rose));
  const doors = [[-6, -10], [-20, -24], [-34, -38]];
  const gapsToSegs = () => { const segs = []; let z = 6; doors.forEach(([a, b]) => { segs.push([z, a]); z = b; }); segs.push([z, -90]); return segs; };
  hallWall(-1, gapsToSegs()); hallWall(1, gapsToSegs());
  // picture frames along the hall: their wedding, slowly fading
  for (let z = 2; z > -88; z -= 7) [-1, 1].forEach(s => { if (doors.some(([a, b]) => z < a && z > b)) return; const f = mesh(G.box(0.08, 0.9, 0.7, 0.02), wood, s * 2.35, 2.2, z); scene.add(f); scene.add(mesh(G.box(0.02, 0.7, 0.5), mat(0xd8c8b8, { detail: false }), s * 2.3, 2.2, z)); });
  // runner rug
  scene.add(mesh(G.box(1.6, 0.02, 90, 0.005), mat(0x8a3a4a, { detail: 'fabric', dscale: 3 }), 0, 0.01, -42, false));
  // the front door at the end of the hall
  const frontDoor = new THREE.Group(); frontDoor.position.set(0, 0, -44); scene.add(frontDoor);
  frontDoor.add(mesh(G.box(4.8, H, 0.3), rose, 0, H / 2, 0.2));
  frontDoor.add(mesh(G.box(1.5, 2.6, 0.2, 0.04), mat(0x6a3a2a, { detail: 'wood', dscale: 2 }), 0, 1.3, 0));
  frontDoor.add(mesh(G.sph(0.07, 1), mat(0xd8b040, { metalness: 0.8, roughness: 0.2 }), 0.55, 1.3, -0.12));
  const doorLight = new THREE.PointLight(0xffd8a8, 3, 8); doorLight.position.set(0, 3, 1.5); frontDoor.add(doorLight);
  const doorCol = { min: new V3(-2.4, 0, -44.2), max: new V3(2.4, H, -43.7), active: true }; level.colliders.push(doorCol);
  const ceil = mesh(G.box(5.2, 0.2, 96), cream, 0, H + 0.1, -42, false); scene.add(ceil);

  // ---------- rooms ----------
  const room = (x0, x1, z0, z1, wall, floorM, light) => {
    solid(Math.min(x0, x1), -1, z1, Math.max(x0, x1), 0, z0, floorM);
    const outer = x0 < 0 ? Math.min(x0, x1) : Math.max(x0, x1);
    solid(outer - 0.2, 0, z1, outer + 0.2, H + 3, z0, wall);
    solid(Math.min(x0, x1), 0, z0, Math.max(x0, x1), H + 3, z0 + 0.25, wall);
    solid(Math.min(x0, x1), 0, z1 - 0.25, Math.max(x0, x1), H + 3, z1, wall);
    scene.add(mesh(G.box(Math.abs(x1 - x0), 0.2, Math.abs(z1 - z0)), wall, (x0 + x1) / 2, H + 3.1, (z0 + z1) / 2, false));
    const L = new THREE.PointLight(light, light === 0xfff4e8 ? 2.6 : 6, 20, 1.3); L.position.set((x0 + x1) / 2, H + 1.5, (z0 + z1) / 2); scene.add(L);
  };
  // Mira's wing (left): bright, spotless, slippery
  room(-2.4, -22, -2, -14, cream, floorPolish, 0xfff4e8);   // kitchen
  room(-2.4, -22, -16, -28, cream, floorPolish, 0xfff4e8);  // laundry
  room(-2.4, -22, -30, -42, cream, floorPolish, 0xfff4e8);  // shoe room
  // Theo's wing (right): dim, quiet, waiting
  room(2.4, 22, -2, -14, blue, floorDim, 0x8aa0d8);   // study
  room(2.4, 22, -16, -28, blue, floorDim, 0x8aa0d8);  // bedroom
  room(2.4, 22, -30, -42, blue, floorDim, 0x8aa0d8);  // coat closet
  level.grip = p => (p.x < -2.4 && p.y < 0.3 ? 0.12 : 1);

  // ---------- furnishing: mouldings, windows, shelves, books, shoes, kitchenware, lamps ----------
  const sheets = [];
  {
    const deco = new THREE.Group(); scene.add(deco);
    const trim = mat(0xf4ece2, { detail: 'wood', dscale: 4 }), trimD = mat(0x3a3a48, { detail: 'wood', dscale: 4 });
    const add = (geo, m, x, y, z, ry = 0) => { const o = mesh(geo, m, x, y, z, false); o.rotation.y = ry; deco.add(o); return o; };
    const inDoor = z => doors.some(([a, b]) => z < a + 0.05 && z > b - 0.05);
    // hall: wainscot panels, chair rail, crown moulding, door casings, sconces
    [-1, 1].forEach(sx => { const x = sx * 2.36;
      for (let z = 5.5; z > -89.5; z -= 1.2) { if (inDoor(z) || inDoor(z - 1.1)) continue; const zc = z - 0.55, xi = x - sx * 0.03;
        add(G.box(0.03, 0.04, 0.95, 0), trim, xi, 0.2, zc); add(G.box(0.03, 0.04, 0.95, 0), trim, xi, 0.9, zc); add(G.box(0.03, 0.7, 0.04, 0), trim, xi, 0.55, zc - 0.455); add(G.box(0.03, 0.7, 0.04, 0), trim, xi, 0.55, zc + 0.455); }
      for (const [z0, z1] of gapsToSegs()) add(G.box(0.02, 1.0, z0 - z1, 0), mat(0xd49a98, { detail: 'plaster', dscale: 2 }), x - sx * 0.005, 0.55, (z0 + z1) / 2);
      for (const [z0, z1] of gapsToSegs()) { const L = z0 - z1; add(G.box(0.08, 0.1, L, 0.02), trim, x, 1.05, (z0 + z1) / 2); add(G.box(0.1, 0.16, L, 0.02), trim, x, 0.08, (z0 + z1) / 2); add(G.box(0.16, 0.14, L, 0.03), trim, x - sx * 0.02, H - 0.07, (z0 + z1) / 2); }
      doors.forEach(([a, b]) => { add(G.box(0.14, 2.9, 0.18, 0.03), trim, x, 1.45, a + 0.05); add(G.box(0.14, 2.9, 0.18, 0.03), trim, x, 1.45, b - 0.05); add(G.box(0.14, 0.2, a - b + 0.4, 0.03), trim, x, 2.95, (a + b) / 2); });
    });
    for (let z = -1; z > -88; z -= 7) { add(G.cyl(0.02, 0.02, 0.5, 4), mat(0x2a2a2a), 0, H - 0.25, z); add(G.sph(0.26, 1), glow(0xfff0d8, 1.2), 0, H - 0.6, z); }
    // console table at the start of the hall with a bowl for keys and a vase
    add(G.box(0.45, 0.06, 1.4, 0.02), wood, -2.1, 0.85, 3.6); [[-0.6], [0.6]].forEach(([o]) => add(G.box(0.05, 0.85, 0.05), wood, -2.1, 0.42, 3.6 + o));
    add(G.cyl(0.16, 0.1, 0.08, 14), mat(0x3a6a8a, { roughness: 0.2 }), -2.1, 0.92, 3.2); add(G.cyl(0.08, 0.12, 0.4, 12), mat(0xe8e0d0, { roughness: 0.25 }), -2.1, 1.08, 4.0);
    for (let k = 0; k < 4; k++) add(G.sph(0.07, 0), mat([0xf4c8d0, 0xfff0f0, 0xe8a8b8, 0xffffff][k]), -2.1 + (k % 2 - 0.5) * 0.08, 1.33 + k * 0.03, 4.0 + (k - 1.5) * 0.06);
    // every room: skirting, crown moulding, a window with curtains on the outer wall
    const rooms = [[-1, -2, -14, 'mira'], [-1, -16, -28, 'mira'], [-1, -30, -42, 'mira'], [1, -2, -14, 'theo'], [1, -16, -28, 'theo'], [1, -30, -42, 'theo']];
    rooms.forEach(([sx, z0, z1, who]) => {
      const tm = who === 'mira' ? trim : trimD, ox = sx * 21.78, L = z0 - z1, zc = (z0 + z1) / 2, RW = 19.6;
      add(G.box(0.1, 0.18, L, 0.02), tm, ox, 0.09, zc); add(G.box(0.18, 0.2, L, 0.03), tm, ox, H + 2.9, zc);
      [z0 - 0.3, z1 + 0.3].forEach(zz => { add(G.box(RW, 0.18, 0.1, 0.02), tm, sx * 12.2, 0.09, zz); add(G.box(RW, 0.2, 0.18, 0.03), tm, sx * 12.2, H + 2.9, zz); });
      // window: frame, panes, sill, curtains
      const wy = 2.6, lightC = who === 'mira' ? 0xfff6dc : 0x6a80c0;
      add(G.box(0.08, 2.6, 3.2, 0), glow(lightC, who === 'mira' ? 1.1 : 0.7), ox - sx * 0.02, wy, zc);
      [[0, 2.8, 0.16, 3.4], [0, 0.12, 0.16, 3.4]].forEach(([dy, hh, ww, ll]) => {});
      add(G.box(0.16, 0.16, 3.5, 0.03), tm, ox - sx * 0.05, wy + 1.38, zc); add(G.box(0.3, 0.1, 3.7, 0.03), tm, ox - sx * 0.12, wy - 1.35, zc);
      add(G.box(0.12, 2.8, 0.16, 0.03), tm, ox - sx * 0.05, wy, zc - 1.68); add(G.box(0.12, 2.8, 0.16, 0.03), tm, ox - sx * 0.05, wy, zc + 1.68);
      add(G.box(0.08, 2.6, 0.08, 0), tm, ox - sx * 0.06, wy, zc); add(G.box(0.08, 0.08, 3.2, 0), tm, ox - sx * 0.06, wy + 0.2, zc);
      const curtM = mat(who === 'mira' ? 0xf2e2d8 : 0x2a3450, { detail: 'fabric', dscale: 3 });
      [-1, 1].forEach(cs => { for (let f = 0; f < 5; f++) add(G.cyl(0.11, 0.13, 3.4, 8), curtM, ox - sx * 0.3, wy + 0.1, zc + cs * (1.85 + f * 0.16)); });
      add(G.cyl(0.03, 0.03, 4.6, 6), mat(0x8a7050, { metalness: 0.5 }), ox - sx * 0.3, wy + 1.85, zc).rotation.x = Math.PI / 2;
      // ceiling lamp
      add(G.cyl(0.02, 0.02, 1.4, 4), mat(0x2a2a2a), sx * 12.2, H + 2.3, zc); add(new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(who === 'mira' ? 0xf4ece0 : 0x3a4a6a, { side: THREE.DoubleSide }), sx * 12.2, H + 1.4, zc).rotation.x = Math.PI;
    });
    // KITCHEN: upper cabinets, tiled backsplash, hanging copper pots, a bowl of lemons
    for (let z = -2.8; z > -13.4; z -= 1.05) { add(G.box(0.6, 1.0, 1.0, 0.04), mat(0xf6f2ea, { detail: 'wood', dscale: 3 }), -21.45, 3.0, z); add(G.sph(0.035, 0), mat(0xc0a060, { metalness: 0.8 }), -21.12, 2.7, z + 0.35); }
    const tileTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = '#e8e4dc'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#7aa8b8'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#7aa8b8' : '#f4f0e8'; g.fillRect(i * 32 + 1, j * 32 + 1, 30, 30); } const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 1.2); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const bs = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.3), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.2 })); bs.position.set(-21.74, 1.75, -8); bs.rotation.y = Math.PI / 2; scene.add(bs);
    add(G.cyl(0.025, 0.025, 4, 6), mat(0x6a6a6a, { metalness: 0.7 }), -12, H - 0.4, -3.2).rotation.x = Math.PI / 2;
    [[-12, -1.6, 0.3], [-12, -2.6, 0.22], [-12, -3.6, 0.35], [-12, -4.6, 0.25]].forEach(([x, dz, r]) => { const pz = -3.2 + dz + 2; add(G.cyl(0.01, 0.01, 0.5, 4), mat(0x4a4a4a), x, H - 0.65, pz); add(G.cyl(r, r * 0.85, r * 0.8, 16), mat(0xc87a4a, { metalness: 0.8, roughness: 0.3 }), x, H - 1.0 - r * 0.4, pz); });
    add(G.cyl(0.25, 0.15, 0.12, 16), mat(0xffffff, { roughness: 0.2 }), -20.5, 1.14, -4); for (let k = 0; k < 5; k++) add(G.sph(0.07, 0), mat(0xf4d040), -20.5 + Math.cos(k * 1.3) * 0.12, 1.24, -4 + Math.sin(k * 1.3) * 0.12);
    add(G.cyl(0.25, 0.15, 0.12, 16), mat(0xffffff, { roughness: 0.2 }), -20.5, 1.14, -12);
    // LAUNDRY: a clothesline of drying sheets, a washtub and baskets
    add(G.cyl(0.015, 0.015, 17, 4), mat(0xe0e0e0), -11.5, 3.8, -26.8).rotation.z = Math.PI / 2;
    add(G.cyl(0.4, 0.32, 0.6, 16), mat(0x9aa8b0, { metalness: 0.6, roughness: 0.4 }), -4, 0.3, -26.5); add(G.box(0.7, 0.35, 0.5, 0.15), mat(0xc8a870, { detail: 'bark', dscale: 6 }), -5.2, 0.18, -26.8);
    // SHOE ROOM: racks of shoes along the back wall, a long mirror
    for (let y = 0.4; y < 3.4; y += 0.7) add(G.box(17, 0.05, 0.6, 0.02), trim, -12.2, y, -41.4);
    add(G.box(0.05, 3.4, 1.4, 0.02), mat(0xd8e4ec, { roughness: 0.05, metalness: 0.9 }), -21.7, 1.9, -33);
    // STUDY: bookshelves to the ceiling, a globe, crumpled drafts
    [[-2.6, 1], [-13.4, -1]].forEach(([z, f]) => { const shM = mat(0x4a3424, { detail: 'wood', dscale: 1.5, damt: 0.4 }); add(G.box(18, 6.6, 0.06, 0), shM, 12.4, 3.3, z + f * 0.48); for (let y = 0.5; y < 6.7; y += 0.85) add(G.box(18, 0.06, 0.5, 0.01), shM, 12.4, y, z + f * 0.22); for (let x = 3.4; x < 21.6; x += 3.6) add(G.box(0.08, 6.6, 0.5, 0.01), shM, x, 3.3, z + f * 0.22); });
    add(G.sph(0.35, 2), mat(0x4a7aa0, { roughness: 0.4 }), 3.2, 1.35, -12.6); add(G.cyl(0.05, 0.12, 1.0, 8), mat(0x6a4a30), 3.2, 0.5, -12.6);
    // BEDROOM: nightstand and lamp, a rug, slippers by the empty side
    add(G.box(0.8, 0.7, 0.6, 0.04), wood, 5.4, 0.35, -17.4); add(G.cyl(0.18, 0.24, 0.4, 14), mat(0xd8c8a8, { detail: 'fabric' }), 5.4, 1.1, -17.4); add(G.sph(0.06, 0), glow(0xffd8a0, 1.5), 5.4, 0.95, -17.4);
    add(G.box(6, 0.02, 3.4, 0.01), mat(0x3a4a6a, { detail: 'fabric', dscale: 2 }), 13, 0.01, -16.9);
    // COAT CLOSET: hat shelf, umbrella stand
    add(G.box(16, 0.06, 0.5, 0.02), trimD, 14, 5.6, -41.5); for (let k = 0; k < 4; k++) { add(G.cyl(0.22, 0.24, 0.12, 12), mat(0x2a2a3a), 8 + k * 3.5, 5.72, -41.5); add(G.cyl(0.36, 0.36, 0.02, 16), mat(0x2a2a3a), 8 + k * 3.5, 5.66, -41.5); }
    add(G.cyl(0.25, 0.22, 0.8, 12), mat(0x5a4a3a, { metalness: 0.3 }), 3.4, 0.4, -41); add(G.cyl(0.02, 0.02, 1.1, 4), mat(0x1a1a2a), 3.35, 0.85, -41).rotation.z = 0.1;
    mergeStatic(deco, scene);
    // books: hundreds, instanced, every colour
    { const bg = new THREE.BoxGeometry(0.1, 1, 0.38); bg.translate(0, 0.5, 0); const list = [];
      [-2.6, -13.4].forEach(z => { for (let y = 0.53; y < 6.2; y += 0.85) for (let x = 3.6; x < 21.2; ) { const w = 0.06 + R() * 0.07, h = 0.5 + R() * 0.25; if (R() < 0.06) { x += 0.4; continue; } list.push([x + w / 2, y + 0.03, z + (z > -8 ? 0.2 : -0.2), w, h, (R() - 0.5) * (R() < 0.08 ? 0.5 : 0.03)]); x += w + 0.005; } });
      const im = new THREE.InstancedMesh(bg, mat(0xffffff, { detail: 'fabric', dscale: 6 }), list.length); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
      const pal = [0x6a2a2a, 0x2a4a6a, 0x3a5a3a, 0x8a6a3a, 0x4a3a5a, 0xa89a7a, 0x2a2a2a, 0x7a4a2a];
      list.forEach(([x, y, z, w, h, tilt], i) => { q.setFromEuler(new THREE.Euler(0, 0, tilt)); m4.compose(new V3(x, y, z), q, new V3(w / 0.1, h, 1)); im.setMatrixAt(i, m4); c.setHex(pal[Math.floor(R() * pal.length)]); im.setColorAt(i, c); });
      scene.add(im); }
    // shoes on the racks, in pairs
    { const sg = G.box(0.14, 0.1, 0.34, 0.04); const list = []; for (let y = 0.45; y < 3.4; y += 0.7) for (let x = -20.2; x < -4.2; x += 0.55) if (R() > 0.15) list.push([x, y + 0.05, -41.3]);
      const im = new THREE.InstancedMesh(sg, mat(0xffffff, { roughness: 0.2, metalness: 0.1 }), list.length * 2); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(); const pal = [0x2a1a14, 0x6a3a22, 0x1a1a1a, 0xa8342a, 0xe8e0d4, 0x3a4a6a];
      list.forEach(([x, y, z], i) => { c.setHex(pal[Math.floor(R() * pal.length)]); [-0.09, 0.09].forEach((o, k) => { q.setFromEuler(new THREE.Euler(0, (R() - 0.5) * 0.2, 0)); m4.compose(new V3(x + o, y, z), q, new V3(1, 1, 1)); im.setMatrixAt(i * 2 + k, m4); im.setColorAt(i * 2 + k, c); }); });
      scene.add(im); }
    // drying sheets that sway
    for (let k = 0; k < 5; k++) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2, 6, 6), mat([0xf4f0ea, 0xd8e4f0, 0xf0d8d8][k % 3], { detail: 'fabric', dscale: 3, side: THREE.DoubleSide })); sh.geometry.translate(0, -1.1, 0); sh.position.set(-4.5 - k * 3.3, 3.8, -26.8); scene.add(sh); sheets.push(sh); }
  }
  // ---------- keepsakes ----------
  const items = [];
  const keepsake = (x, y, z, label, side, msg, who, build) => {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); build(g);
    const halo = new THREE.PointLight(side === 'mira' ? 0xffe0b0 : 0xa8c0ff, 3, 4); halo.position.y = 0.4; g.add(halo);
    const it = { g, side, taken: false };
    items.push(it);
    level.interactables.push({ pos: new V3(x, y + 0.3, z), r: 2.6, enabled: () => !it.taken, label, action: () => {
      it.taken = true; g.visible = false; game.audio.sfx('pickup', 0.9); game.lucidity = Math.min(100, game.lucidity + 20);
      game.ui.whisper(msg, who, 6.5); updateObj();
    } });
  };
  // kitchen: sliding chairs and tables on a polished floor; the warm plate is on the far counter
  solid(-21.6, 0, -13.6, -19.4, 1.0, -2.4, wood); scene.add(mesh(G.box(2.2, 0.08, 11.2), mat(0xe8e4dc, { detail: 'stone', dscale: 3 }), -20.5, 1.04, -8));
  [[-6, -5, 2.2, 0.9], [-10, -11, -2.4, 1.1], [-14, -7, 2.6, 1.3], [-17, -10.5, -2.0, 1.0]].forEach(([x, z, amp, sp], i) => {
    const t = new THREE.Group(); t.position.set(x, 0, z); scene.add(t);
    t.add(mesh(G.box(1.6, 0.08, 1.0, 0.03), wood, 0, 0.78, 0)); [[-0.7, -0.4], [0.7, -0.4], [-0.7, 0.4], [0.7, 0.4]].forEach(([a, b]) => t.add(mesh(G.box(0.08, 0.78, 0.08), wood, a, 0.39, b)));
    K.mover(t, tt => new V3(0, 0, Math.sin(tt * sp + i) * amp));
  });
  keepsake(-20.5, 1.12, -8, 'A warm plate', 'mira', 'I keep his supper warm. Every night. Even when he’s late. Especially then.', 'MIRA', g => { g.add(mesh(G.cyl(0.3, 0.22, 0.05, 24), mat(0xffffff, { detail: false }))); g.add(mesh(G.sph(0.16, 1), mat(0xc87a4a), 0, 0.08, 0)); g.add(particles({ count: 20, area: [0.3, 0.8, 0.3], center: [0, 0.1, 0], color: 0xffffff, size: 0.08, opacity: 0.4, drift: [0, 0.4, 0], additive: false })); });
  // laundry: climb towering stacks of folded linen to the top shelf
  const stacks = [[-5, -18, 1.0], [-7.4, -19.5, 2.0], [-10, -18.4, 3.0], [-12.6, -19.8, 4.0], [-15, -18.2, 5.0], [-17.6, -19.6, 6.0]];
  const linen = [0xf4f0ea, 0xd8e4f0, 0xf0d8d8, 0xe8f0e0];
  stacks.forEach(([x, z, top], i) => { for (let y = 0; y < top; y += 0.25) { const f = mesh(G.box(1.6, 0.24, 1.3, 0.08), mat(linen[(i + Math.round(y * 4)) % 4], { detail: 'fabric', dscale: 3 }), x + Math.sin(y * 5) * 0.05, y + 0.12, z); scene.add(f); } level.colliders.push({ min: new V3(x - 0.8, -1, z - 0.65), max: new V3(x + 0.8, top, z + 0.65), active: true }); });
  solid(-21.6, 0, -27.6, -19.2, 6.9, -16.4, wood);
  keepsake(-20.4, 7.0, -22, 'An ironed shirt', 'mira', 'His favorite. I iron it every Sunday. He thinks it just… stays like that.', 'MIRA', g => { g.add(mesh(G.box(0.7, 0.08, 0.5, 0.03), mat(0xb8d0f0, { detail: 'fabric', dscale: 4 }))); g.add(mesh(G.box(0.2, 0.1, 0.12, 0.03), mat(0xb8d0f0), 0, 0.06, -0.2)); });
  [[-7.4, 2.5, -19.5], [-15, 5.5, -18.2]].forEach(p => K.mote(...p, 0xfff0d8));
  // shoe room: spinning polishing brushes sweep the floor
  const brushHit = (nx, nz) => { const P = game.player; P.vel.x = nx * 10; P.vel.z = nz * 10; P.vel.y = 5; game.audio.sfx('hit', 0.8); game.lucidity -= 10; game.ui.whisper('Swept aside. Like a smudge.', '', 2); };
  [[-8, -36, 1.4], [-15, -35, -1.7]].forEach(([x, z, w]) => {
    const pv = new THREE.Group(); pv.position.set(x, 0.35, z); scene.add(pv);
    pv.add(mesh(G.cyl(0.35, 0.35, 0.6, 16), mat(0x8a8a90, { metalness: 0.6 }), 0, 0, 0));
    const arm = mesh(G.box(0.4, 0.4, 5.2, 0.15), mat(0x6a4a3a, { detail: 'bark', dscale: 8 }), 0, 0, 2.6); pv.add(arm);
    K.sweeper(pv, 5.6, 0.35, w, 0.55, brushHit);
  });
  for (let i = 0; i < 9; i++) { const x = -4 - i * 2, z = -40.6; scene.add(mesh(G.box(0.3, 0.12, 0.6, 0.05), mat(0x2a1a14, { roughness: 0.15, metalness: 0.2 }), x, 0.06, z)); }
  keepsake(-20, 0.1, -36, 'Polished shoes', 'mira', 'So he never has to. So he walks out the door looking like somebody loved him.', 'MIRA', g => { [-0.12, 0.12].forEach(x => g.add(mesh(G.box(0.18, 0.14, 0.4, 0.06), mat(0x1a1210, { roughness: 0.1, metalness: 0.3 }), x, 0.07, 0))); });

  // Theo's study: the Silence drifts between the desks; letters he never gave her
  const silence = [];
  const silM = new THREE.MeshStandardMaterial({ color: 0x1a2030, transparent: true, opacity: 0.8, depthWrite: false });
  [[6, -4, 18, -12], [10, -12, 18, -4]].forEach(([ax, az, bx, bz]) => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) g.add(mesh(G.sph(0.3 + R() * 0.2, 1), silM, (R() - 0.5) * 0.5, 0.4 + i * 0.28, (R() - 0.5) * 0.4, false)); g.position.set(ax, 0, az); g.userData = { a: new V3(ax, 0, az), b: new V3(bx, 0, bz), t: R(), cool: 0 }; g.userData.noAssemble = true; scene.add(g); silence.push(g); });
  for (let i = 0; i < 4; i++) solid(5 + i * 4, 0, -9 + (i % 2) * 3, 7 + i * 4, 0.9, -7 + (i % 2) * 3, wood);
  keepsake(20, 0.95, -8, 'An unsent letter', 'theo', '“Mira. I don’t say it enough. I don’t know how. I love you. I love you. I—” It stops there.', 'THEO', g => { g.add(mesh(G.box(0.4, 0.02, 0.3), mat(0xf8f4e8, { detail: false }))); solid(19, 0, -9, 21, 0.9, -7, wood); });
  // Theo's bedroom: one side of the bed is enormous and empty; climb the pillows
  solid(6, 0, -26, 20, 1.2, -18, mat(0x6a7aa0, { detail: 'fabric', dscale: 2 }));
  [[8, -21, 2.0], [10.5, -23, 2.8], [13, -20.5, 3.6], [15.6, -22.6, 4.4]].forEach(([x, z, top]) => { scene.add(mesh(G.box(2.0, 0.8, 1.4, 0.35), mat(0xe8ecf4, { detail: 'fabric', dscale: 3 }), x, top - 0.4, z)); level.colliders.push({ min: new V3(x - 1, 1.2, z - 0.7), max: new V3(x + 1, top, z + 0.7), active: true }); });
  solid(17.2, 0, -24.4, 21.6, 5.2, -19.6, wood);
  keepsake(19.4, 5.3, -22, 'A wedding photograph', 'theo', 'We danced so badly. She laughed so hard she cried. I used to know how to make her laugh.', 'THEO', g => { g.add(mesh(G.box(0.5, 0.6, 0.05, 0.02), wood)); g.add(mesh(G.box(0.4, 0.5, 0.06), mat(0xd8d0c0, { detail: false }))); });
  [[10.5, 3.6, -23]].forEach(p => K.mote(...p, 0xc8d8ff));
  // Theo's coat closet: heavy coats swing on their hooks
  const coats = [];
  for (let i = 0; i < 5; i++) { const pv = new THREE.Group(); pv.position.set(6 + i * 3, 4.2, -35 + (i % 2) * 2); scene.add(pv); const ct = mesh(G.box(1.0, 2.6, 0.5, 0.2), mat([0x3a3a4a, 0x4a3a2a, 0x2a3a4a][i % 3], { detail: 'fabric', dscale: 2 }), 0, -1.5, 0); pv.add(ct); pv.userData = { ph: i * 1.3, ct }; coats.push(pv); }
  keepsake(20.4, 1.4, -36, 'A coat with open arms', 'theo', 'All I want is to walk in the door and be held. That’s it. That’s the whole thing.', 'THEO', g => { g.add(mesh(G.box(0.8, 1.2, 0.3, 0.12), mat(0x8a6a4a, { detail: 'fabric' }), 0, 0, 0)); [-1, 1].forEach(s => { const a = mesh(G.cap(0.12, 0.6, 6), mat(0x8a6a4a, { detail: 'fabric' }), s * 0.55, 0.2, 0.25); a.rotation.x = -1.2; g.add(a); }); });

  // ---------- Mira and Theo themselves ----------
  const mira = makePerson(LOOKS.mira); mira.position.set(-1.3, 0, -40); mira.rotation.y = Math.PI / 2; scene.add(mira);
  const theo = makePerson(LOOKS.theo); theo.position.set(1.3, 0, -40); theo.rotation.y = -Math.PI / 2; scene.add(theo);
  mira.visible = theo.visible = false;
  let finale = false;

  const updateObj = () => {
    const m = items.filter(i => i.side === 'mira' && i.taken).length, t = items.filter(i => i.side === 'theo' && i.taken).length;
    if (m + t < 6) game.ui.objective(`Find what each of them is trying to say. Mira’s side: ${m} of 3. Theo’s side: ${t} of 3.`, 'Mira and Theo’s dream');
    else { game.ui.objective('Bring it all to the front door. Translate.', 'Mira and Theo’s dream'); ready = true; doorTo(-44); mira.visible = theo.visible = true; game.audio.sfx('chime', 1); }
  };
  let ready = false, doorZ = -44;
  const doorTo = z => { doorZ = z; };

  level.interactables.push({ pos: new V3(0, 1.6, -39.5), r: 3.4, enabled: () => ready && !finale, label: 'Translate', action: () => doFinale() });

  const doFinale = async () => {
    finale = true; level.playerActive = false;
    const P = game.player;
    await game.ui.talk([
      { who: '', t: 'They stand on opposite sides of the hall, each looking at the floor.' },
      { who: 'THEO', t: 'She doesn’t even look at me. Just the floors. Always the floors.' },
      { who: '', t: 'You set Mira’s things in front of him: the warm plate, the ironed shirt, the shoes.', choices: [
        { t: 'This is how she says it, Theo.' }, { t: 'Every one of these is “I love you.”' },
      ] },
      { who: 'THEO', t: '…The shirt. I thought it just… stayed like that.' },
      { who: 'THEO', t: 'Twelve years of supper. Kept warm. I never once said thank you.' },
      { who: 'MIRA', t: 'He never notices. I scrub and scrub and he never—' },
      { who: '', t: 'You set Theo’s things in front of her: the letter, the photograph, the coat with its arms held open.', choices: [
        { t: 'He’s been saying it too. Just not in your language.' }, { t: 'He doesn’t need clean floors. He needs you.' },
      ] },
      { who: 'MIRA', t: '“I love you. I love you. I—”' },
      { who: 'MIRA', t: '…He wrote that? Theo wrote that?' },
    ]);
    // the hall folds shut; they walk toward each other
    game.audio.sfx('rumble', 0.6); game.audio.bed('house');
    const m0 = mira.position.clone(), t0 = theo.position.clone();
    await game.anim(3.2, (k, dt) => {
      mira.position.x = lerp(m0.x, -0.3, smooth(k)); theo.position.x = lerp(t0.x, 0.3, smooth(k));
      mira.userData.update(dt, game.t, 0.8); theo.userData.update(dt, game.t, 0.8);
      game.camera.position.lerp(new V3(0, 1.6, -35.5), dt * 1.5); game.camera.lookAt(0, 1.5, -40);
    });
    // a hug at the front door
    const hug = (p, s) => { const A = p.userData.parts.arms, F = p.userData.parts.fore; p.userData.st.armsBusy = true; A.forEach((a, i) => { a.rotation.x = -1.25; a.rotation.z = (i ? -1 : 1) * 0.55; }); F.forEach(f => f.rotation.x = -0.9); };
    hug(mira); hug(theo);
    game.audio.sfx('pickup', 1);
    game.ui.whisper('That’s all it was. One hug at the front door.', '', 5);
    await game.anim(5, (k, dt) => { mira.userData.parts.bones.spine.rotation.x = 0.15; theo.userData.parts.bones.spine.rotation.x = 0.15; game.camera.position.lerp(new V3(1.2, 1.55, -37), dt * 0.6); game.camera.lookAt(0, 1.5, -40); });
    game.ui.whisper('“The floors look nice.” “I love you too, you idiot.”', '', 5);
    await wait(5000);
    game.flags.spareKey = true;
    game.audio.sfx('chime', 1);
    await game.ui.card([
      'On the doormat, where neither of them was standing before: a spare key.',
      { t: 'The tag is written in two handwritings. It says: Home.', cls: 'dim' },
    ], { gap: 2200 });
    level.onComplete && level.onComplete();
  };

  const cp0 = K.checkpoint([0, 0, 3], Math.PI, 2); cp0.reached = true; K.cp = cp0;
  [[-12, 0, -8], [-12, 0, -22], [-12, 0, -36], [12, 0, -8], [12, 0, -22], [12, 0, -36]].forEach(p => K.checkpoint(p, 0, 3));
  level.luckSpot = () => K.cp.pos.clone().add(new V3(0, 0.5, 0));

  level.update = (dt, t) => {
    sheets.forEach((sh, i) => { sh.rotation.x = Math.sin(t * 1.1 + i) * 0.12; sh.rotation.z = Math.sin(t * 0.7 + i * 2) * 0.03; });
    const P = game.player.pos;
    sun.target.position.copy(P); sun.position.set(P.x + 10, 30, P.z + 10);
    sparkle.userData.update(dt, t); dustT.userData.update(dt, t);
    coats.forEach(c => { c.rotation.z = Math.sin(t * 1.4 + c.userData.ph) * 0.55; });
    if (!finale) { mira.userData.update(dt, t, 0); theo.userData.update(dt, t, 0); }
    // the hall stretches away when you're not ready
    const want = ready ? -44 : Math.min(-44, P.z - 9);
    doorZ = damp(doorZ, want, 4, dt);
    frontDoor.position.z = doorZ; doorCol.min.z = doorZ - 0.2; doorCol.max.z = doorZ + 0.3;
    if (!ready && P.z < -42 && level.playerActive && !game.ui.busy) { if (!level._hallMsg) { level._hallMsg = 1; game.ui.whisper('The hall gets longer the closer you get. You can’t reach the door with empty hands.', '', 4.5); } }
    // the Silence in Theo's study
    silence.forEach(s => {
      const u = s.userData; u.cool -= dt; u.t += dt * 0.12; const k = (Math.sin(u.t * 6.28) + 1) / 2;
      s.position.lerpVectors(u.a, u.b, k); s.rotation.y += dt;
      if (level.playerActive && u.cool <= 0 && s.position.distanceTo(new V3(P.x, 0, P.z)) < 1.2 && P.y < 1.5) { u.cool = 2.5; game.lucidity -= 20; game.ui.flash('#000', 500); game.audio.sfx('shadow', 1); game.ui.whisper('A silence so heavy you forget what you were going to say.', '', 2.5); }
    });
    // coats knock you back
    coats.forEach(c => { const cp = new V3(); c.userData.ct.getWorldPosition(cp); if (level.playerActive && Math.hypot(cp.x - P.x, cp.z - P.z) < 0.8 && Math.abs(cp.y - (P.y + 1)) < 1.4) { const d = new V3(P.x - cp.x, 0, P.z - cp.z).normalize(); game.player.vel.x = d.x * 7; game.player.vel.z = d.z * 7; } });
    K.update(dt, t);
    if (P.y < -4) K.fail();
  };
  level.start = async () => {
    game.lucidity = 100; game.renderer.toneMappingExposure = 1.0;
    game.audio.bed('house');
    await K.assemble(new V3(0, 0, 3), Math.PI * 0, 30, 4.2);
    game.player.yaw = 0;
    level.playerActive = true;
    updateObj();
    game.ui.whisper('One house. Two people. Both of them are talking. Neither can hear.', '', 5);
  };
  return level;
}
