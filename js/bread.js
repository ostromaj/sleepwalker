// Marta's dream: a city of bread that's always falling apart.
import * as THREE from 'three';
import { V3, rng, mat, glow, mesh, particles, skyDome, clamp, smooth, lerp, damp, wait, mergeStatic } from './util.js';
import { makePerson, LOOKS, G } from './models.js';
import { dreamKit } from './dreamkit.js';

const CRUST = 0xb8692b, CRUST2 = 0x9a5221, CRUMB = 0xf1d39c, CRUMB2 = 0xe8c27e, DARK = 0x6b3a18, DOUGH = 0xf6e6c8;

export function createBread(game) {
  const scene = new THREE.Scene();
  const R = rng(21);
  const level = { lookId: 'bread', scene, colliders: [], interactables: [], playerActive: false, bloom: { strength: 0.75, radius: 0.8, threshold: 0.8 }, fov: 74, killY: -50 };
  const K = dreamKit(game, level);

  // ---------- atmosphere ----------
  const sky = skyDome({ top: 0xe9905a, horizon: 0xffe2a8, bottom: 0xf3c98a, sunDir: new V3(0.3, 0.25, -1), sunColor: 0xfff4d6, sunSize: 0.997 });
  sky.userData.noAssemble = true; scene.add(sky); level.sky = sky;
  scene.fog = new THREE.Fog(0xf7d9a4, 35, 170);
  scene.add(new THREE.HemisphereLight(0xffe7c4, 0xa86a3a, 1.1));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -40; sc.right = sc.top = 40; sc.far = 200; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const flour = particles({ count: 700, area: [80, 60, 200], center: [0, -10, -75], color: 0xfffaf0, size: 0.13, opacity: 0.65, drift: [0.1, 0.25, 0], seed: 5 });
  flour.userData.noAssemble = true; scene.add(flour);

  const crustM = mat(CRUST, { detail: 'crust', dscale: 0.9, roughness: 0.7 }), crust2 = mat(CRUST2, { detail: 'crust', dscale: 1.1, roughness: 0.65 }), crumbM = mat(CRUMB, { detail: 'crumb', dscale: 1.2 }), crumb2 = mat(CRUMB2, { detail: 'crumb', dscale: 1.2 }), darkM = mat(DARK, { detail: false });
  // walkable slab: crumb top, crust body
  const slab = (x, y, z, w, d, h = 1.2, top = crumbM) => {
    const g = new THREE.Group(); g.position.set(x, y, z);
    g.add(mesh(G.box(w, h, d), crustM, 0, -h / 2 - 0.15, 0));
    g.add(mesh(G.box(w - 0.15, 0.3, d - 0.15), top, 0, -0.15, 0));
    // a rolled crust lip round the edge, dough drips hanging underneath, crumbs on top
    const lip = (len, px, pz, rotY) => { const c = mesh(G.cap(0.13, Math.max(0.05, len - 0.3), 4), crust2, px, -0.05, pz); c.rotation.set(0, rotY, Math.PI / 2); g.add(c); };
    lip(w, 0, d / 2 - 0.06, 0); lip(w, 0, -d / 2 + 0.06, 0); lip(d, w / 2 - 0.06, 0, Math.PI / 2); lip(d, -w / 2 + 0.06, 0, Math.PI / 2);
    const nd = Math.min(6, Math.max(2, Math.floor(w * d / 3)));
    for (let i = 0; i < nd; i++) { const dl = 0.4 + R() * h * 0.9; const dr = mesh(G.cone(0.12 + R() * 0.15, dl, 6), crustM, (R() - 0.5) * (w - 0.5), -h - 0.15 - dl / 2 + 0.05, (R() - 0.5) * (d - 0.5)); dr.rotation.x = Math.PI; g.add(dr); }
    for (let i = 0; i < nd * 2; i++) { const cr = mesh(G.box(0.07 + R() * 0.08, 0.05, 0.07 + R() * 0.08, 0), R() > 0.5 ? crust2 : crumb2, (R() - 0.5) * (w - 0.6), 0.02, (R() - 0.5) * (d - 0.6), false); cr.rotation.y = R() * 3; g.add(cr); }
    scene.add(g); return g;
  };
  // loaf decoration
  const loaf = (x, y, z, s = 1, rot = 0, col = CRUST) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot;
    const b = mesh(G.cap(0.5 * s, 1.4 * s, 7), mat(col, { detail: 'crust', dscale: 1.4 / s, roughness: 0.65 })); b.rotation.z = Math.PI / 2; b.scale.set(1, 1, 0.8); b.position.y = 0.35 * s; g.add(b);
    for (let i = -1; i <= 1; i++) { const cut = mesh(G.box(0.08 * s, 0.06 * s, 0.6 * s), crumbM, i * 0.45 * s, 0.82 * s, 0); cut.rotation.y = 0.5; g.add(cut); }
    scene.add(g); return g;
  };
  // ---------- bread architecture ----------
  // Shared pieces, built once: arched windows with frames and sills, braided cornices, scored domes, baguette columns.
  const winShape = (() => { const sh = new THREE.Shape(); sh.moveTo(-0.38, 0); sh.lineTo(0.38, 0); sh.lineTo(0.38, 0.7); sh.absarc(0, 0.7, 0.38, 0, Math.PI, false); sh.lineTo(-0.38, 0); return sh; })();
  const frameShape = (() => { const sh = new THREE.Shape(); sh.moveTo(-0.5, -0.08); sh.lineTo(0.5, -0.08); sh.lineTo(0.5, 0.7); sh.absarc(0, 0.7, 0.5, 0, Math.PI, false); sh.lineTo(-0.5, -0.08); sh.holes.push(new THREE.Path(winShape.getPoints(16))); return sh; })();
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 14 });
  const paneGeo = new THREE.ShapeGeometry(winShape, 14);
  const mullV = G.box(0.05, 1.05, 0.05, 0.01), mullH = G.box(0.74, 0.05, 0.05, 0.01), sillGeo = G.box(1.1, 0.1, 0.3, 0.03);
  const litM = glow(0xffb45a, 1.7), dimM = mat(0x3a2010, { detail: false, roughness: 0.3, metalness: 0.2 }), sillM = mat(CRUMB2, { detail: 'crumb', dscale: 3 });
  const awnA = mat(0xc8463a, { detail: 'fabric', dscale: 3 }), awnB = mat(0xf4e8d2, { detail: 'fabric', dscale: 3 });
  // windows are instanced: we only record where they go, and draw them all at once at the end
  const windows = [];
  const archWindow = (parent, x, y, z, rotY, scale = 1, lit = R() > 0.62) => { windows.push({ parent, p: new V3(x, y, z), rotY, scale, lit, loaf: R() > 0.8 }); };
  const finishWindows = () => {
    const parts = [
      [frameGeo, crumb2, null, () => true], [paneGeo, litM, new V3(0, 0, 0.06), w => w.lit], [paneGeo, dimM, new V3(0, 0, 0.06), w => !w.lit],
      [mullV, crumb2, new V3(0, 0.55, 0.1), () => true], [mullH, crumb2, new V3(0, 0.62, 0.1), () => true], [sillGeo, sillM, new V3(0, -0.1, 0.16), () => true],
    ];
    const loafG = G.cap(0.08, 0.22, 3); loafG.rotateZ(Math.PI / 2);
    parts.push([loafG, crustM, new V3(0.15, 0, 0.2), w => w.loaf]);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), off = new THREE.Matrix4();
    for (const [geo, m, o, pick] of parts) {
      const list = windows.filter(pick); if (!list.length) continue;
      const im = new THREE.InstancedMesh(geo, m, list.length); off.makeTranslation(o ? o.x : 0, o ? o.y : 0, o ? o.z : 0);
      list.forEach((w, i) => { w.parent.updateWorldMatrix(true, false); q.setFromEuler(new THREE.Euler(0, w.rotY, 0)); m4.compose(w.p, q, new V3(w.scale, w.scale, w.scale)).premultiply(w.parent.matrixWorld).multiply(off); im.setMatrixAt(i, m4); });
      im.castShadow = false; im.receiveShadow = true; im.userData.noAssemble = true; scene.add(im);
    }
  };
  // a three-strand braid running round a ring, like a challah cornice
  const braidRing = (parent, y, r, thick = 0.22) => {
    for (let k = 0; k < 3; k++) {
      const pts = []; const N = Math.max(28, Math.floor(r * 9));
      for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, ph = a * Math.round(r * 5) + k * 2.094; pts.push(new V3(Math.sin(a) * (r + Math.cos(ph) * thick * 0.55), y + Math.sin(ph) * thick * 0.55, Math.cos(a) * (r + Math.cos(ph) * thick * 0.55))); }
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), Math.floor(N * 1.5), thick * 0.5, 5, true);
      parent.add(new THREE.Mesh(tg, k === 1 ? crust2 : crustM));
    }
  };
  const braidLine = (parent, a, b, thick = 0.2) => {
    const d = b.clone().sub(a), L = d.length(), n = Math.max(8, Math.floor(L * 2)); const side = new V3(-d.z, 0, d.x).normalize();
    for (let k = 0; k < 3; k++) { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, ph = t * L * 3.2 + k * 2.094; pts.push(a.clone().lerp(b, t).addScaledVector(side, Math.cos(ph) * thick * 0.5).add(new V3(0, Math.sin(ph) * thick * 0.5, 0))); }
      parent.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, thick * 0.48, 5), k === 1 ? crust2 : crustM)); }
  };
  // scored bun dome with a knot on top and sesame seeds
  const seedGeo = new THREE.SphereGeometry(0.06, 6, 4); seedGeo.scale(1, 0.45, 1.7);
  const seedM = mat(0xf6ead0, { detail: false, roughness: 0.5 });
  const seeds = []; // world-space seed transforms, instanced at the end
  const bunDome = (parent, y, r, squash = 0.75) => {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), crust2); dome.scale.y = squash; dome.position.y = y; parent.add(dome);
    for (let i = 0; i < 4; i++) { const sc = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, 0.06, 4, 24, Math.PI * 0.55), mat(CRUMB, { detail: 'crumb', dscale: 4 })); sc.rotation.set(Math.PI / 2 - 0.5, 0, i * Math.PI / 2 + 0.3); sc.position.y = y + r * squash * 0.55; sc.rotation.order = 'YXZ'; sc.rotation.y = i * Math.PI / 2; sc.rotation.x = -0.65; parent.add(sc); }
    const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(r * 0.16, r * 0.06, 40, 6, 2, 3), crustM); knot.position.y = y + r * squash + r * 0.08; knot.rotation.x = Math.PI / 2; parent.add(knot);
    for (let i = 0; i < Math.min(60, r * 14); i++) { const a = R() * Math.PI * 2, el = 0.25 + R() * 1.2; seeds.push({ parent, p: new V3(Math.sin(a) * Math.cos(el) * r * 1.01, y + Math.sin(el) * r * squash * 1.01, Math.cos(a) * Math.cos(el) * r * 1.01), a, el }); }
    return dome;
  };
  // round towers are stacks of brioche tiers; square houses have baguette columns at their corners and a scored loaf roof
  const bodyProfile = (h, r) => { const pts = [new THREE.Vector2(0.01, 0)]; const tiers = Math.max(2, Math.round(h / 7)); for (let i = 0; i <= tiers * 6; i++) { const t = i / (tiers * 6), ph = (t * tiers) % 1; pts.push(new THREE.Vector2(r * (1.04 - t * 0.12) * (0.93 + Math.sin(ph * Math.PI) * 0.07), t * h)); } pts.push(new THREE.Vector2(0.01, h)); return { pts, tiers }; };
  const building = (x, z, base, h, w, d, round = false, into = null) => {
    const g = new THREE.Group(); g.position.set(x, base, z);
    let roof;
    if (round) {
      const r = w / 2, { pts, tiers } = bodyProfile(h, r);
      g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, into ? 18 : 28), crustM));
      for (let k = 1; k < tiers; k++) if (!into || k % 2) braidRing(g, h * k / tiers, r * (1.04 - k / tiers * 0.12) * 0.97 + 0.05, 0.26);
      braidRing(g, h - 0.05, r * 0.93 + 0.05, 0.3);
      roof = bunDome(g, h, r * 0.95, 0.8);
      const rows = Math.floor((h - 3) / 3.4), per = Math.max(3, Math.round(r * 1.6));
      for (let row = 0; row < rows; row++) for (let i = 0; i < per; i++) {
        if (R() < 0.25) continue;
        const a = (i + (row % 2) * 0.5) / per * Math.PI * 2 + R() * 0.1, yy = 2.2 + row * 3.4, t = yy / h, rr = r * (1.04 - t * 0.12) * 0.98;
        archWindow(g, Math.sin(a) * rr, yy, Math.cos(a) * rr, a, 1.05);
      }
      // a door with a striped awning at street level
      const da = R() * Math.PI * 2; const door = archWindow(g, Math.sin(da) * r * 1.01, 0.2, Math.cos(da) * r * 1.01, da, 1.7, false);
      const awn = new THREE.Group(); awn.position.set(Math.sin(da) * (r + 0.5), 2.45, Math.cos(da) * (r + 0.5)); awn.rotation.y = da; g.add(awn);
      for (let s2 = 0; s2 < 6; s2++) { const st = new THREE.Mesh(G.box(0.3, 0.05, 1.0, 0), s2 % 2 ? awnA : awnB); st.position.set(-0.75 + s2 * 0.3, 0, 0); st.rotation.x = 0.4; awn.add(st); }
    } else {
      g.add(new THREE.Mesh(G.box(w, h, d, 0.35), crustM).translateY(h / 2));
      // baguette columns at the corners
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => { const col = new THREE.Mesh(G.cap(0.38, h - 0.6, 6), mat(0xd08a3c, { detail: 'crust', dscale: 2.5, roughness: 0.6 })); col.position.set(sx * w / 2, h / 2, sz * d / 2); g.add(col);
        for (let k = 1; k < h / 1.3; k += into ? 2 : 1) { const cut = new THREE.Mesh(G.box(0.5, 0.06, 0.08, 0), crumbM); cut.position.set(sx * w / 2 + sx * 0.05, k * 1.3, sz * d / 2 + sz * 0.32); cut.rotation.z = 0.5 * sx; g.add(cut); } });
      // floor bands
      for (let y2 = 3.6; y2 < h - 1; y2 += 3.6) g.add(new THREE.Mesh(G.box(w + 0.25, 0.22, d + 0.25, into ? 0 : 0.1), crust2).translateY(y2 - 0.35));
      // scored loaf roof
      const rr = Math.min(w, d) / 2, rl = Math.max(w, d) - Math.min(w, d) + 0.01;
      roof = new THREE.Mesh(G.cap(rr, rl, 8), crust2); roof.rotation[w > d ? 'z' : 'x'] = Math.PI / 2; roof.scale.y = 0.75; roof.position.y = h; g.add(roof);
      for (let k = -1; k <= 1; k++) { const cut = new THREE.Mesh(G.box(0.18, 0.1, rr * 1.1, 0.04), mat(CRUMB, { detail: 'crumb', dscale: 4 })); cut.position.set(w > d ? k * rl * 0.35 : 0, h + rr * 0.72, w > d ? 0 : k * rl * 0.35); cut.rotation.y = (w > d ? 0 : Math.PI / 2) + 0.5; g.add(cut); }
      // chimney
      if (R() > 0.4) { const ch = new THREE.Mesh(G.cyl(0.35, 0.42, 2.2, 8), crust2); ch.position.set(w * 0.25, h + rr * 0.5 + 0.9, d * 0.15); g.add(ch); chimneys.push(ch); }
      const rows = Math.floor((h - 2.5) / 3.6);
      for (let row = 0; row < rows; row++) {
        const yy = 1.9 + row * 3.6;
        const nf = Math.max(1, Math.floor((w - 1.2) / 1.5)); for (let i = 0; i < nf; i++) { const xx = -w / 2 + 0.6 + (i + 0.5) * (w - 1.2) / nf; archWindow(g, xx, yy, d / 2 + 0.02, 0); archWindow(g, -xx, yy, -d / 2 - 0.02, Math.PI); }
        const ns = Math.max(1, Math.floor((d - 1.2) / 1.6)); for (let i = 0; i < ns; i++) { const zz = -d / 2 + 0.6 + (i + 0.5) * (d - 1.2) / ns; archWindow(g, w / 2 + 0.02, yy, zz, Math.PI / 2); archWindow(g, -w / 2 - 0.02, yy, -zz, -Math.PI / 2); }
      }
    }
    g.userData.roof = roof;
    (into || scene).add(g); return g;
  };
  const chimneys = [];
  const finishSeeds = root => {
    root.updateMatrixWorld(true);
    const mine = seeds.filter(sd => { let p = sd.parent; while (p) { if (p === root) return true; p = p.parent; } return false; });
    if (!mine.length) return;
    const im = new THREE.InstancedMesh(seedGeo, seedM, mine.length); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    mine.forEach((sd, i) => { const wp = sd.parent.localToWorld(sd.p.clone()); q.setFromEuler(new THREE.Euler(0, sd.a + R(), 0)); m4.compose(wp, q, new V3(1, 1, 1)); im.setMatrixAt(i, m4); });
    scene.add(im); seeds.splice(0, seeds.length, ...seeds.filter(sd => !mine.includes(sd)));
  };
  // flat toast slice
  const toastShape = (() => { const s = new THREE.Shape(); s.moveTo(-1.2, -1.2); s.lineTo(1.2, -1.2); s.lineTo(1.2, 0.6); s.bezierCurveTo(1.5, 1.4, 0.4, 1.5, 0, 1.15); s.bezierCurveTo(-0.4, 1.5, -1.5, 1.4, -1.2, 0.6); s.lineTo(-1.2, -1.2); return s; })();
  const toastGeo = new THREE.ExtrudeGeometry(toastShape, { depth: 0.45, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 4, curveSegments: 16 });
  toastGeo.rotateX(-Math.PI / 2); toastGeo.translate(0, -0.51, 0.15);
  const toast = (x, y, z, rot = 0) => { const m = new THREE.Mesh(toastGeo, [crumbM, mat(0xa65a22, { detail: 'crust', dscale: 2 })]); m.castShadow = m.receiveShadow = true; m.position.set(x, y, z); m.rotation.y = rot; scene.add(m); return m; };

  // ---------- the dough (rising) ----------
  const dg = new THREE.PlaneGeometry(400, 400, 160, 160); dg.rotateX(-Math.PI / 2);
  { const p = dg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, Math.sin(x * 0.15) * Math.cos(z * 0.13) * 0.7 + Math.sin(x * 0.41 + z * 0.33) * 0.3); } dg.computeVertexNormals(); }
  const dough = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: DOUGH, roughness: 0.6, flatShading: false, emissive: 0x3a2a10, emissiveIntensity: 0.15 }));
  dough.position.set(0, -10, -70); dough.receiveShadow = true; dough.userData.noAssemble = true; scene.add(dough);
  let D = -10;

  // ---------- section 1: plaza + crumbling crust bridge ----------
  const plaza = mesh(G.cyl(8, 7, 2.5, 18), crustM, 0, -1.35, 0); scene.add(plaza);
  const plazaTop = mesh(G.cyl(7.6, 7.6, 0.3, 18), crumbM, 0, -0.15, 0); scene.add(plazaTop);
  level.colliders.push({ cyl: true, x: 0, z: 0, r: 7.6, y0: -3, y1: 0, active: true });
  { // the plaza is a lattice-topped pie with a crimped edge
    const pie = new THREE.Group(); scene.add(pie);
    for (let i = -5; i <= 5; i++) { const off = i * 1.3, len = 2 * Math.sqrt(Math.max(0.1, 7.3 * 7.3 - off * off));
      pie.add(mesh(G.box(0.55, 0.12, len, 0.05), crust2, off, 0.02, 0)); const b = mesh(G.box(len, 0.12, 0.55, 0.05), crustM, 0, 0.05, off); pie.add(b); }
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; const cr = mesh(G.sph(0.32, 0), crust2, Math.sin(a) * 7.6, 0.02, Math.cos(a) * 7.6); cr.scale.set(1, 0.6, 1.4); cr.rotation.y = a; pie.add(cr); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.2; const lf = mesh(G.box(0.7, 0.06, 0.32, 0.03), crumbM, Math.sin(a) * 3.2, 0.12, Math.cos(a) * 3.2); lf.rotation.y = a; pie.add(lf); }
    mergeStatic(pie, scene);
  }
  // wheat stalks growing out of the dough sea
  { const stalkG = new THREE.CylinderGeometry(0.03, 0.04, 3.2, 4); stalkG.translate(0, 1.6, 0); const earG = new THREE.CapsuleGeometry(0.14, 0.55, 2, 6); earG.translate(0, 3.45, 0);
    const N = 420, st = new THREE.InstancedMesh(stalkG, mat(0xc9a55a, { detail: false }), N), ea = new THREE.InstancedMesh(earG, mat(0xe0b860, { detail: 'crumb', dscale: 6 }), N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) { const x = (R() - 0.5) * 160, z = 25 - R() * 230; if (Math.abs(x) < 20) continue; q.setFromEuler(new THREE.Euler((R() - 0.5) * 0.4, R() * 6, (R() - 0.5) * 0.4)); const sc2 = 1 + R() * 1.4; m4.compose(new V3(x, -10.5, z), q, new V3(sc2, sc2, sc2)); st.setMatrixAt(i, m4); ea.setMatrixAt(i, m4); }
    st.userData.noAssemble = ea.userData.noAssemble = true; scene.add(st, ea); }
  [[-5, 3, 0.4], [5.5, 2, -0.5], [-4, -5, 1.2], [3, 5, 2]].forEach(([x, z, r]) => { loaf(x, 0, z, 1, r); level.colliders.push({ cyl: true, x, z, r: 0.9, y0: -1, y1: 1.2, active: true }); });
  // the bridge to tower A
  for (let i = 0; i < 9; i++) {
    const z = -9 - i * 2.25, y = i * 0.22;
    const tile = slab((i % 2 ? 0.4 : -0.4), y, z, 2.1, 2.0, 0.7, i % 3 === 1 ? crumb2 : crumbM);
    K.crumble(tile, 0.65);
  }
  // ---------- section 2: tower A with spiral baguette steps ----------
  const TA = { x: 0, z: -33 };
  const baseTop = 2.2;
  const baseDisk = mesh(G.cyl(7, 6.5, 3, 18), crustM, TA.x, baseTop - 1.6, TA.z); scene.add(baseDisk);
  scene.add(mesh(G.cyl(6.8, 6.8, 0.3, 18), crumbM, TA.x, baseTop - 0.15, TA.z));
  level.colliders.push({ cyl: true, x: TA.x, z: TA.z, r: 6.8, y0: -5, y1: baseTop, active: true });
  const NSTEP = 30, RISE = 0.48, RAD = 5.1;
  const towerTop = baseTop + NSTEP * RISE + 0.45;
  const tower = building(TA.x, TA.z, baseTop, towerTop - baseTop - 0.1, 7, 7, true);
  level.colliders.push({ cyl: true, x: TA.x, z: TA.z, r: 3.5, y0: baseTop - 1, y1: towerTop, active: true });
  // tower top surface
  scene.add(mesh(G.cyl(3.6, 3.6, 0.3, 14), crumbM, TA.x, towerTop - 0.15, TA.z));
  tower.traverse(o => { if (o.isMesh && o.position.y >= towerTop - baseTop - 0.2) o.visible = false; }); // the walkable top replaces the dome, knot and scoring
  for (let i = 0; i < NSTEP; i++) {
    const a = i * 0.32 + 0.15;
    const x = TA.x + Math.sin(a) * RAD, z = TA.z + Math.cos(a) * RAD, y = baseTop + (i + 1) * RISE;
    const st = new THREE.Group(); st.position.set(x, y, z); st.rotation.y = a;
    const bg = mesh(G.cap(0.34, 2.0, 6), mat(0xd08a3c, { detail: 'crust', dscale: 2.5, roughness: 0.6 })); bg.rotation.z = Math.PI / 2; bg.position.y = -0.34; st.add(bg);
    const cut = mesh(G.box(0.12, 0.05, 0.4), crumbM, 0, 0.0, 0); st.add(cut);
    // under each baguette, a thick slice of bread runs back to the tower wall: a staircase of loaves
    st.add(mesh(G.box(1.75, RISE + 0.3, 1.9, 0.08), crustM, 0, -0.04 - (RISE + 0.3) / 2, -0.55));
    st.add(mesh(G.box(1.6, 0.06, 1.75, 0.03), crumbM, 0, -0.02, -0.55));
    scene.add(st);
    const c = { min: new V3(x - 1.2, y - 0.7, z - 1.2), max: new V3(x + 1.2, y, z + 1.2), active: true, mesh: null };
    if (i % 5 === 3) { const cr = K.crumble(st, 0.7); cr.c.min.set(x - 1.2, y - 0.7, z - 1.2); cr.c.max.set(x + 1.2, y, z + 1.2); cr.c.mesh = null; }
    else level.colliders.push(c);
  }
  // ---------- section 3: Marta holding up the cake tower ----------
  const ledgeY = towerTop;
  const ledge = slab(0, ledgeY, -43, 5, 7, 2); level.colliders.push({ min: new V3(-2.5, ledgeY - 2, -46.5), max: new V3(2.5, ledgeY, -39.4), active: true });
  // connector from tower top to ledge
  level.colliders.push({ min: new V3(-1.6, ledgeY - 1, -40), max: new V3(1.6, ledgeY, -36), active: true });
  slab(0, ledgeY, -38, 3.2, 4, 1);
  const far = slab(0, ledgeY, -66, 9, 8, 2.5); level.colliders.push({ min: new V3(-4.5, ledgeY - 2.5, -70), max: new V3(4.5, ledgeY, -62), active: true });
  // broken bridge stubs
  slab(0, ledgeY - 0.3, -48.6, 2.2, 1.5, 0.7); slab(0.3, ledgeY - 1.6, -60.6, 2.2, 1.5, 0.7);
  // the cake tower she's holding (pivot at its base)
  const cakePivot = new THREE.Group(); cakePivot.position.set(0, ledgeY - 1.3, -46.3); scene.add(cakePivot);
  const CAKE_L = 18;
  const tiers = [0xf3e3c8, 0xe9a8a8, 0xf3e3c8, 0xc98a52, 0xf3e3c8];
  for (let i = 0; i < 9; i++) { const seg = mesh(G.cyl(1.3, 1.3, CAKE_L / 9, 12), mat(tiers[i % 5]), 0, CAKE_L / 9 * (i + 0.5), 0); cakePivot.add(seg); if (i % 2) cakePivot.add(mesh(new THREE.TorusGeometry(1.32, 0.12, 5, 14), mat(0xfff7ee), 0, CAKE_L / 9 * (i + 1), 0)).children; }
  cakePivot.children.forEach(c => { if (c.geometry && c.geometry.type === 'TorusGeometry') c.rotation.x = Math.PI / 2; });
  const cherry = mesh(G.sph(0.4, 1), glow(0xff4a5a, 0.6), 0, CAKE_L + 0.4, 0); cakePivot.add(cherry);
  cakePivot.rotation.x = 0.12;
  const cakeCol = { min: new V3(-1.3, ledgeY - 1.3, -47.6), max: new V3(1.3, ledgeY + 16, -45), active: true };
  level.colliders.push(cakeCol);
  const bridgeCol = { min: new V3(-1.25, ledgeY - 2, -64.5), max: new V3(1.25, ledgeY, -46.3), active: false };
  level.colliders.push(bridgeCol);
  const martaDream = makePerson({ ...LOOKS.marta, scale: 0.92 });
  martaDream.position.set(0, ledgeY, -44.8); martaDream.rotation.y = Math.PI; martaDream.userData.st.pose = 'hold'; scene.add(martaDream);
  let cakeFallen = false, martaDone = false;

  // ---------- section 3b: the rolling-pin run ----------
  // a long baguette bridge; giant rolling pins come rolling down it. Jump them, or duck into an alcove.
  const BR = { z0: -70, z1: -100, y: ledgeY };
  { const br = slab(0, BR.y, (BR.z0 + BR.z1) / 2, 3.2, BR.z0 - BR.z1, 1.2); level.colliders.push({ min: new V3(-1.6, BR.y - 1.2, BR.z1), max: new V3(1.6, BR.y, BR.z0), active: true });
    for (let z = BR.z0 - 2; z > BR.z1; z -= 4) { const sc = mesh(G.box(0.2, 0.06, 2.8), mat(CRUST2, { detail: 'crust' }), 0, BR.y + 0.02, z, false); sc.rotation.y = 0.4; scene.add(sc); }
    [[-2.9, -80], [2.9, -89], [-2.9, -96]].forEach(([x, z]) => { slab(x, BR.y, z, 2.6, 2.6, 0.8); level.colliders.push({ min: new V3(x - 1.3, BR.y - 0.8, z - 1.3), max: new V3(x + 1.3, BR.y, z + 1.3), active: true }); loaf(x * 1.25, BR.y, z - 0.6, 0.8, 1.4); }); }
  const pins = [];
  const pinGeo = new THREE.CylinderGeometry(0.55, 0.55, 3.0, 24); pinGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); const body = mesh(pinGeo, mat(0xd9b07a, { detail: 'wood', dscale: 3 })); g.add(body);
    [-1, 1].forEach(sd => { const hnd = mesh(G.cyl(0.12, 0.12, 0.9, 10), mat(0x8a5e3c, { detail: 'wood', dscale: 5 }), sd * 1.9, 0, 0); hnd.rotation.z = Math.PI / 2; g.add(hnd); });
    g.position.set(0, BR.y + 0.55, BR.z1 - 4); g.userData = { t: -i * 3.4, body }; g.userData.noAssemble = true; scene.add(g); pins.push(g);
  }
  const PIN_SPEED = 6.5;
  // ---------- section 3c: the sinking market ----------
  // crust islands that sink into the dough while you stand on them and float back up when you leave
  const sinkers = [];
  [[0.6, -103.5], [-2.6, -107], [0.8, -110.5], [3.4, -114], [0.4, -117.5], [-2.6, -121], [0.5, -124.5]].forEach(([x, z], i) => {
    const g = new THREE.Group(); g.position.set(x, BR.y, z); scene.add(g);
    g.add(mesh(G.cyl(1.45, 1.25, 1.2, 16), crustM, 0, -0.62, 0)); g.add(mesh(G.cyl(1.38, 1.38, 0.3, 16), crumbM, 0, -0.15, 0));
    for (let k = 0; k < 3; k++) g.add(mesh(G.cap(0.18, 0.4, 6), mat([0xc77b35, 0xe0a85a, 0xb05a22][k], { detail: 'crust', dscale: 3 }), Math.cos(k * 2.1) * 0.7, 0.2, Math.sin(k * 2.1) * 0.7)).children;
    const c = { cyl: true, x, z, r: 1.4, y0: BR.y - 3, y1: BR.y, active: true, delta: new V3(), sink: 0 };
    level.colliders.push(c); sinkers.push({ g, c, home: BR.y, depth: 0 });
  });
  const cpMarket = K.checkpoint([0.5, BR.y, -124.5], 0, 1.6);
  // landing between the market and the toast climb
  slab(1.5, BR.y, -128.5 + 0.5, 4, 3, 1.4); level.colliders.push({ min: new V3(-0.5, BR.y - 1.4, -129.5), max: new V3(3.5, BR.y, -126.5), active: true });

  // ---------- section 4: toast slices ----------
  const toasts = [
    [3, 1.1, -127.5, 's'], [6, 2.2, -131.5, 'v'], [3, 3.3, -135.5, 'c'], [-1, 4.4, -138.5, 's'], [-3.5, 5.5, -142.5, 'h'], [0, 6.6, -146.5, 'c'], [3, 7.7, -149.5, 's'],
  ];
  toasts.forEach(([x, dy, z, k], i) => {
    const t = toast(x, ledgeY + dy, z, (R() - 0.5) * 0.6);
    if (k === 'c') K.crumble(t, 0.6);
    else if (k === 'v') K.mover(t, tt => new V3(0, Math.sin(tt * 1.4) * 0.9, 0));
    else if (k === 'h') K.mover(t, tt => new V3(Math.sin(tt * 1.1) * 2.2, 0, 0));
    else K.addCollider(t);
  });
  const cp2Y = ledgeY + 8.8;
  slab(5, cp2Y, -155, 8, 6, 3); level.colliders.push({ min: new V3(1, cp2Y - 3, -158), max: new V3(9, cp2Y, -152), active: true });
  // ---------- section 5: rooftop run to the oven crown ----------
  const roofs = [[-161.5, 0.6, 6, true], [-168.5, 1.2, 6, true], [-175.5, 1.8, 6, true], [-181.5, 2.4, 5, false], [-187, 3.0, 5, true], [-193.5, 3.6, 6, false]];
  roofs.forEach(([z, dy, len, cr], i) => {
    const y = cp2Y + dy, x = 5 + (i % 2 ? 0.8 : -0.8);
    const g = slab(x, y, z, 3.2, len, 1.0);
    if (cr) K.crumble(g, 1.15); else K.addCollider(g);
    building(x, z, y - 30, 27.4, 4.2, len - 0.4);
  });
  const crownY = cp2Y + 4.4;
  const crown = slab(5, crownY, -201.5, 9, 8, 3); level.colliders.push({ min: new V3(0.5, crownY - 3, -205.5), max: new V3(9.5, crownY, -197.5), active: true });
  // the great oven behind the crown
  const oven = new THREE.Group(); oven.position.set(5, crownY, -208.5); scene.add(oven);
  oven.add(mesh(new THREE.SphereGeometry(6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x8a4a2a)));
  const mouth = mesh(new THREE.CircleGeometry(2.2, 16, 0, Math.PI), glow(0xff7a2a, 2.2), 0, 0.1, 5.7, false); oven.add(mouth);
  level.colliders.push({ cyl: true, x: 5, z: -208.5, r: 6, y0: crownY - 1, y1: crownY + 6, active: true });
  const ovenLight = new THREE.PointLight(0xff8a3a, 6, 22); ovenLight.position.set(5, crownY + 2, -202); scene.add(ovenLight);
  // the ember on its pedestal
  const ped = mesh(G.cyl(0.5, 0.65, 1.1, 8), mat(0x6b3a18), 5, crownY + 0.55, -200.7); scene.add(ped);
  level.colliders.push({ cyl: true, x: 5, z: -200.7, r: 0.6, y0: crownY - 1, y1: crownY + 1.1, active: true });
  const ember = mesh(G.sph(0.26, 2), glow(0xffa040, 5), 5, crownY + 1.45, -200.7, false); scene.add(ember);
  const emberLight = new THREE.PointLight(0xffa040, 4, 8); ember.add(emberLight);
  const emberSparks = particles({ count: 60, area: [1.2, 2.5, 1.2], center: [5, crownY + 1.2, -200.7], color: 0xffc070, size: 0.07, drift: [0, 0.6, 0], seed: 9 });
  emberSparks.userData.noAssemble = true; scene.add(emberSparks);
  let emberTaken = false;

  // ---------- scenery: the city ----------
  { const city = new THREE.Group(); scene.add(city);
    for (let i = 0; i < 70; i++) {
      const side = R() > 0.5 ? 1 : -1, x = side * (14 + R() * 60), z = 20 - R() * 200;
      const base = -40, h = 25 + R() * 55;
      const w = 4 + R() * 7; building(x, z, base, h, w, 4 + R() * 6, R() > 0.6, city);
    }
    // braided garlands slung between nearby towers
    const tops = city.children.map(b => b.position.clone().add(new V3(0, 30 + R() * 10, 0)));
    for (let i = 0; i < 14; i++) { const a = tops[Math.floor(R() * tops.length)], b = tops.find(t => t !== a && t.distanceTo(a) < 22 && t.distanceTo(a) > 8); if (b) braidLine(city, a, b, 0.32); }
    finishSeeds(city);
    mergeStatic(city, scene);
  }
  for (let i = 0; i < 20; i++) { const x = (R() - 0.5) * 140, z = 30 - R() * 220, y = 20 + R() * 40; const lf = loaf(x, y, z, 2 + R() * 3, R() * 6, R() > 0.5 ? CRUST : 0xd9944a); lf.userData.float = { base: y, ph: R() * 10 }; }
  finishSeeds(scene); finishWindows();
  const steam = particles({ count: 260, area: [140, 30, 220], center: [0, 25, -80], color: 0xffffff, size: 0.9, opacity: 0.0, drift: [0, 0, 0], seed: 17 });
  steam.userData.noAssemble = true;
  { // steam curls up from the chimneys
    const P = steam.geometry.attributes.position, life = new Float32Array(P.count).map(() => Math.random());
    const src = chimneys.map(c => c.getWorldPosition(new V3())).filter(p => p.y > -30);
    if (src.length) { scene.add(steam); steam.material.opacity = 0.35;
      steam.userData.update = (dt) => { for (let i = 0; i < P.count; i++) { life[i] += dt * 0.25; const sp = src[i % src.length]; if (life[i] > 1) life[i] = 0; const l = life[i]; P.setXYZ(i, sp.x + Math.sin(i + l * 4) * l * 1.2, sp.y + 1.2 + l * 7, sp.z + Math.cos(i * 1.3 + l * 3) * l * 1.2); } P.needsUpdate = true; }; } }
  const floaters = scene.children.filter(o => o.userData.float);

  // ---------- motes ----------
  [[0, 1.2, -14], [0, 1.6, -22], [4, 6, -30], [-4, 10, -36], [3.5, 14, -31], [0, ledgeY + 1, -41], [0, ledgeY + 1.2, -78], [-2.9, ledgeY + 1, -96], [3.4, ledgeY + 1.2, -114], [5, ledgeY + 3, -132], [-1, ledgeY + 5.5, -139], [1, ledgeY + 8, -148], [5, cp2Y + 1.6, -173], [5, cp2Y + 3, -193]].forEach(p => K.mote(...p, 0xfff0c8));

  // ---------- checkpoints ----------
  const cp0 = K.checkpoint([0, 0, 3], 0, 4);
  const cp1 = K.checkpoint([0, ledgeY, -38.5], 0, 2.6, { onReach: () => say('Oh no. Oh no, no, no. It’s leaning again.') });
  const cp15 = K.checkpoint([0, ledgeY, -65], 0, 3);
  const cp2 = K.checkpoint([5, cp2Y, -154], 0, 3.2, { onReach: () => { say('Someone’s following you, love. Don’t look back. Just run.'); } });
  K.setCP(cp0); cp0.reached = true;

  // ---------- Marta's voice ----------
  const say = (t, d = 4.5) => game.ui.whisper(t, 'MARTA', d);
  const zones = [
    { test: p => p.z < -6, t: 'Everything has to be ready by morning. Everything.' },
    { test: p => p.z < -24, t: 'If one thing slips, it all slips.' },
    { test: p => p.y > baseTop + 7, t: 'Nobody else is going to hold it up. Nobody.' },
    { test: p => p.z < -72 && p.z > -80, t: 'Here come the rolling pins. Mind your toes, love!' },
    { test: p => p.z < -101 && p.z > -106, t: 'Don\u2019t stand still. Everything sinks if you stand still too long.' },
    { test: p => p.z < -130 && p.y > ledgeY, t: 'A burnt loaf. Would that really be the end of the world?' },
    { test: p => p.z < -144 && p.y > ledgeY, t: 'Faster, love. The dough doesn’t wait. It never waits.' },
  ];

  // ---------- the Thief ----------
  const thief = K.thief({ speed: 5.3, rubber: 12, caughtMsg: 'Its hands close around you. Cold. You jolt — and sink back in.' });
  let chaseOn = false;

  // ---------- interactions ----------
  level.interactables.push({
    pos: new V3(0, ledgeY + 1.3, -44.8), r: 3, enabled: () => !martaDone, label: 'Talk to Marta',
    action: async () => {
      martaDone = true; dRise = 0;
      await game.ui.talk([
        { who: 'MARTA', t: 'Don’t — don’t touch it! If I let go, it all comes down!' },
        { who: 'MARTA', t: 'I’ve held it up for years. Every morning. Every loaf. If I stop, even for one second…' },
        { who: '', t: 'Her arms are shaking. Flour drifts from her sleeves like snow.', choices: [
          { t: 'What happens if it falls?', then: [{ who: 'MARTA', t: '…I don’t know. I’ve never let it.' }] },
          { t: 'Let me hold it with you.', then: [{ who: 'MARTA', t: 'You can’t. Nobody can. It’s too heavy for anyone. That’s the point, isn’t it?' }] },
        ] },
        { who: '', t: 'The far side of the gap is so far away. There’s no way across.', choices: [
          { t: 'Then let it fall, Marta.' }, { t: 'You don’t have to hold everything up.' },
        ] },
        { who: 'MARTA', t: '…' },
        { who: 'MARTA', t: 'My arms are so tired.' },
      ]);
      await letGo();
    }
  });
  level.interactables.push({
    pos: new V3(5, crownY + 1.45, -200.7), r: 2.8, enabled: () => !emberTaken, label: 'Take the ember',
    action: () => takeEmber()
  });

  const letGo = async () => {
    level.playerActive = false;
    const P = game.player;
    martaDream.userData.st.pose = 'stand';
    game.audio.sfx('rumble', 1); game.audio.sfx('creak', 1);
    const r0 = cakePivot.rotation.x;
    await game.anim(2.6, k => {
      const e = k < 0.25 ? k * 0.15 : 0.0375 + Math.pow((k - 0.25) / 0.75, 2.2) * 0.9625;
      cakePivot.rotation.x = lerp(r0, -Math.PI / 2, e);
      P.cam.lookAt(0, ledgeY + 2 + (1 - e) * 8, -50 - e * 8);
    });
    cakePivot.rotation.x = -Math.PI / 2;
    game.audio.sfx('land', 1); game.audio.sfx('crumble', 1); P.shake = 1.4;
    cakeCol.active = false; bridgeCol.active = true;
    martaDream.userData.st.pose = 'sit'; martaDream.userData.st.seat = 0; martaDream.position.set(-1.6, ledgeY, -43.8); martaDream.rotation.y = Math.PI * 0.75;
    await wait(700);
    say('…Oh. It didn’t break.', 3); await wait(3000);
    say('It just… changed shape. It made a bridge.', 4);
    // the Thief watches from the far side
    K.thiefAppear(thief, new V3(1.5, ledgeY, -68)); thief.state = 'watch';
    level.playerActive = true; game.player.syncCam(0);
    dRise = 0.3;
  };

  const faceLight = new THREE.PointLight(0xffb070, 0, 3.5); faceLight.userData.noAssemble = true; scene.add(faceLight);
  const burst = particles({ count: 160, area: [1.6, 3, 1.6], center: [5, crownY, -202], color: 0x8a6cff, size: 0.16, opacity: 0, drift: [0, 1.4, 0], seed: 77 });
  burst.userData.noAssemble = true; scene.add(burst);
  const takeEmber = async () => {
    emberTaken = true; level.playerActive = false; chaseOn = false;
    const P = game.player, cam = game.camera;
    game.audio.sfx('pickup', 1); scene.remove(emberSparks);
    ember.visible = false; game.flags.ember = true;
    game.ui.inventory(['Ember that never cools']);
    game.ui.objective('');
    const T = thief; T.state = 'scene'; T.delay = 0; T.m.visible = true; T.m.scale.setScalar(1); T.m.userData.st.scripted = true;
    const A = T.m.userData.arms, hp = T.m.userData.hoodPivot, hd = T.m.userData.headPivot;
    const eye = cam.position.clone();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    const lookAtP = (p, k = 1) => { m4.lookAt(cam.position, p, new V3(0, 1, 0)); q.setFromRotationMatrix(m4); cam.quaternion.slerp(q, k); };
    const head = () => T.m.position.clone().add(new V3(0, 2.62, 0.06));
    game.audio.bed(null); game.audio.sfx('rumble', 1); P.shake = 0.6;
    say('Oh, love… look up.', 3);
    // it descends out of the sky, robe billowing
    const land = new V3(P.pos.x, crownY + 0.02, P.pos.z - 3.4), sky = land.clone().add(new V3(0, 14, -3));
    T.m.position.copy(sky); T.m.lookAt(eye.x, T.m.position.y, eye.z);
    game.audio.sfx('shadow', 1);
    await game.anim(4.2, (k, dt) => {
      const e = 1 - Math.pow(1 - k, 2.4);
      T.m.position.lerpVectors(sky, land, e);
      T.m.lookAt(eye.x, T.m.position.y, eye.z);
      T.menace = 1 - k * 0.6;
      A.forEach((ar, i) => { ar.rotation.x = -0.6 - (1 - k) * 0.8; ar.rotation.z = (i ? -1 : 1) * -0.5 * (1 - k); });
      lookAtP(head().add(new V3(0, -0.3 * (1 - k), 0)), Math.min(1, dt * 4));
    });
    game.audio.sfx('land', 0.6); P.shake = 0.5;
    await wait(700);
    // it glides closer and reaches for the ember
    const near = land.clone().add(new V3(0, 0, 1.25));
    const a0x = A[1].rotation.x;
    await game.anim(2.6, (k, dt) => {
      T.m.position.lerpVectors(land, near, smooth(k));
      A[1].rotation.x = lerp(a0x, -1.35, smooth(k)); A[1].userData.fore.rotation.x = lerp(-0.2, -0.35, smooth(k));
      faceLight.position.copy(cam.position).lerp(head(), 0.35); faceLight.intensity = 0.2 + smooth(k) * 0.6;
      lookAtP(head().add(new V3(0, -0.25, 0)), Math.min(1, dt * 4));
    });
    game.ui.whisper('Its fingers stop an inch from the ember. Bone. Cold. Trembling.', '', 4);
    await wait(2600);
    // both hands rise to the hood…
    game.audio.sfx('sting', 0.9);
    const r0 = A.map(a => [a.rotation.x, a.rotation.z, a.userData.fore.rotation.x]);
    await game.anim(2.0, (k, dt) => {
      const e = smooth(k);
      A.forEach((ar, i) => { const sd = i ? -1 : 1; ar.rotation.x = lerp(r0[i][0], -2.75, e); ar.rotation.z = lerp(r0[i][1], sd * 0.62, e); ar.userData.fore.rotation.x = lerp(r0[i][2], -1.35, e); });
      lookAtP(head(), Math.min(1, dt * 3));
    });
    // …and pull it back
    T.m.userData.reveal();
    const p0 = cam.position.clone(), hdP = head(), p1 = hdP.clone().add(new V3(eye.x - hdP.x, 0, eye.z - hdP.z).normalize().multiplyScalar(1.35)).add(new V3(0, -0.18, 0));
    await game.anim(2.4, (k, dt) => {
      const e = smooth(k);
      hp.rotation.x = -e * 1.25; hp.position.z = -0.12 - e * 0.22; hp.position.y = -0.05 - e * 0.06;
      A.forEach((ar, i) => { ar.rotation.x = -2.75 - e * 0.45; });
      cam.position.lerpVectors(p0, p1, smooth(Math.max(0, k - 0.25) / 0.75));
      faceLight.position.copy(cam.position).lerp(head(), 0.45); faceLight.intensity = 0.7; game.bloom.strength = 0.35;
      lookAtP(head(), 1);
    });
    game.setFx({ desat: 0.2, vig: 0.75 });
    // lower the arms; it just looks at you, asleep
    await game.anim(1.6, k => { const e = smooth(k); A.forEach((ar, i) => { ar.rotation.x = lerp(-3.2, -0.3, e); ar.rotation.z = lerp((i ? -1 : 1) * 0.62, 0, e); ar.userData.fore.rotation.x = lerp(-1.35, -0.2, e); }); });
    game.ui.whisper('Your face. Eyes shut. Peaceful. Asleep — the way you haven’t been in four hundred nights.', '', 5);
    await wait(4200);
    // one bony finger to its lips
    await game.anim(1.4, k => { const e = smooth(k); A[1].rotation.x = lerp(-0.3, -2.05, e); A[1].rotation.z = lerp(0, -0.55, e); A[1].userData.fore.rotation.x = lerp(-0.2, -2.0, e); });
    game.ui.whisper('Shhh.', '', 2.4);
    await wait(2200);
    // it comes apart into smoke and pours into the ember
    game.audio.sfx('whoosh', 1); burst.position.set(T.m.position.x - 5, 0, T.m.position.z + 146);
    const bm = burst.material;
    await game.anim(1.6, (k, dt) => { T.m.scale.setScalar(1 - smooth(k)); T.m.position.y += dt * 0.6; bm.opacity = Math.sin(k * Math.PI) * 0.9; burst.userData.update(dt, game.t); faceLight.intensity = 0.7 + k * 5; });
    T.m.visible = false;
    game.ui.flash('#fff', 1200);
    await game.ui.card([
      'It isn’t stealing your dreams.',
      { t: 'It’s hiding them. From you.', cls: 'big' },
    ], { gap: 2200 });
    level.onComplete && level.onComplete();
  };

  // ---------- respawn ----------
  level.onRespawn = cp => {
    D = Math.min(D, cp.pos.y - (cp === cp2 ? 10 : 14));
    if (cp === cp2) { chaseOn = false; thief.m.visible = false; thief.state = 'hidden'; }
    if (cakeFallen) { thief.m.visible = false; }
  };
  let dRise = 0;

  // ---------- update ----------
  const zSeen = new Set();
  level.update = (dt, t) => {
    const P = game.player.pos;
    sun.position.set(P.x + 30, P.y + 50, P.z + 40); sun.target.position.copy(P);
    flour.userData.update(dt, t); steam.parent && steam.userData.update(dt, t);
    emberSparks.parent && emberSparks.userData.update(dt, t);
    floaters.forEach(f => { f.position.y = f.userData.float.base + Math.sin(t * 0.4 + f.userData.float.ph) * 1.5; f.rotation.y += dt * 0.05; });
    ember.rotation.y += dt; emberLight.intensity = 3.5 + Math.sin(t * 7) * 0.8;
    ovenLight.intensity = 5 + Math.sin(t * 3.1) * 1.2 + Math.sin(t * 7.3) * 0.6;
    martaDream.userData.update(dt, t, 0);
    if (!martaDone) { cakePivot.rotation.x = 0.12 + Math.sin(t * 1.7) * 0.025; cakePivot.rotation.z = Math.sin(t * 1.1) * 0.02; }
    // rolling pins
    pins.forEach(pg => {
      const u = pg.userData; if (!level.playerActive || game.ui.busy || K.failing) return;
      u.t += dt; if (u.t < 0) { pg.visible = false; return; }
      pg.visible = true;
      const z = BR.z1 - 2 + u.t * PIN_SPEED; pg.position.z = z; u.body.rotation.x -= dt * PIN_SPEED / 0.55; pg.children.forEach((c, i) => { if (i) c.rotation.x = u.body.rotation.x; });
      if (z > BR.z0 + 4) { u.t = -1.2 - Math.random() * 1.2; }
      const Pp = game.player.pos;
      if (Math.abs(Pp.z - z) < 0.75 && Math.abs(Pp.x) < 1.7 && Pp.y < BR.y + 1.05 && Pp.y > BR.y - 0.5) {
        game.audio.sfx('hit', 1); game.player.vel.set((Math.random() - 0.5) * 6, 7, 11); game.player.shake = 1; u.t = -2;
        say('Ooh! Flattened! …Up you get.', 2);
      }
    });
    // sinking islands
    sinkers.forEach(sk => {
      const Pp = game.player.pos; const on = game.player.onGround && game.player.ground === sk.c;
      const target = on ? Math.min(2.2, sk.depth + dt * 0.75) : Math.max(0, sk.depth - dt * 0.9);
      const dy = -(target - sk.depth); sk.depth = target;
      sk.g.position.y = sk.home - sk.depth; sk.c.y1 = sk.home - sk.depth; sk.c.delta.set(0, dy, 0);
    });
    K.update(dt, t);
    if (!level.playerActive || game.ui.busy) return;
    // voice zones
    zones.forEach((z, i) => { if (!zSeen.has(i) && z.test(P)) { zSeen.add(i); say(z.t); } });
    // dough rises; never too far below you (it's always coming)
    const gap = P.z < -156 ? 9 : (P.z < -101 && P.z > -127 && P.y < ledgeY + 0.5) ? 3.0 : P.z < -66 ? 12 : 15;
    if (P.z < -6 && martaDone !== 'x') D += dt * (P.z < -156 ? 0.55 : P.z < -66 ? 0.4 : 0.3) * (martaDone || P.z > -40 ? 1 : 0.5);
    D = Math.max(D, P.y - gap);
    // in the sinking market the dough stays just under the deepest an island can sink, so standing on one never drowns you
    const inMarket = P.z < -101 && P.z > -127 && P.y < ledgeY + 0.5;
    if (inMarket) D = Math.min(D, BR.y - 2.6 - 0.75);
    dough.position.y = damp(dough.position.y, D, 4, dt);
    if (P.y < dough.position.y + 0.25 && !K.failing) { game.audio.sfx('splash', 0.6); K.fail('The dough swallows you, warm and heavy… and you surface somewhere safe.'); }
    if (P.y < -45) K.fail();
    // the watching thief vanishes as you approach
    if (thief.state === 'watch' && Math.hypot(P.x - thief.m.position.x, P.z - thief.m.position.z) < 9) { thief.state = 'hidden'; game.audio.sfx('shadow', 0.8); thief.m.visible = false; }
    // chase across the rooftops
    if (!chaseOn && !emberTaken && P.z < -159 && P.y > cp2Y - 2) {
      chaseOn = true; say('Run, love! RUN!', 2.5);
      // it tears up out of the dough just ahead of you, then gives chase
      K.thiefAppear(thief, new V3(-1.5, cp2Y - 1.5, -169)); thief.state = 'chase'; thief.delay = 1.6; thief.rise = cp2Y + 1.2;
      game.audio.sfx('sting', 0.6); game.player.shake = 0.6;
    }
    game.ui.inventory(game.flags.ember ? ['Ember that never cools'] : []);
  };

  level.start = async () => {
    game.lucidity = 100;
    game.audio.bed('bread');
    await K.assemble(new V3(0, 0, 3), 0, 55, 4.4);
    level.playerActive = true;
    game.ui.objective('Climb Marta’s city. Something of yours is up there, glowing.', 'Marta’s dream');
    say('Everything has to be ready by morning. Everything.'); zSeen.add(0);
  };
  return level;
}
