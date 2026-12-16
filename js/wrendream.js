// Wren's dream: the whole world drawn in crayon by a seven-year-old. The last of your dreams is here, and so are you.
import * as THREE from 'three';
import { V3, rng, mat, glow, mesh, particles, clamp, smooth, lerp, damp, wait, mergeStatic } from './util.js';
import { makePerson, makeThief, makeLantern, insomniacLook, LOOKS, G } from './models.js';
import { dreamKit } from './dreamkit.js';

export function createWrenDream(game) {
  const scene = new THREE.Scene();
  const R = rng(81);
  const level = { lookId: 'wren', scene, colliders: [], interactables: [], playerActive: false, bloom: { strength: 0.3, radius: 0.5, threshold: 0.95 }, fov: 72 };
  const K = dreamKit(game, level);
  K.drain = 0;
  level.drainOn = false;

  scene.background = new THREE.Color(0x9ad0f0);
  scene.fog = new THREE.Fog(0xcfe6f4, 40, 140);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9ab870, 2.0));
  const sun = new THREE.DirectionalLight(0xfff6d8, 1.6); sun.position.set(20, 40, 10); scene.add(sun);
  const flat = c => new THREE.MeshLambertMaterial({ color: c });
  // ground: a big green scribble
  const ground = mesh(G.cyl(70, 70, 1, 48), flat(0x7cc85a), 0, -0.5, 0, false); scene.add(ground);
  level.colliders.push({ cyl: true, x: 0, z: 0, r: 70, y0: -3, y1: 0, active: true });
  // the lake, coloured in too hard
  const lake = mesh(G.cyl(16, 16, 0.2, 40), flat(0x3a7ae0), 0, 0.02, -30, false); lake.scale.z = 0.6; scene.add(lake);
  // a sun with a face
  const sunG = new THREE.Group(); sunG.position.set(-30, 34, -70); scene.add(sunG);
  sunG.add(mesh(G.cyl(6, 6, 0.5, 32), flat(0xffd23a), 0, 0, 0, false)); sunG.children[0].rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const ray = mesh(G.box(0.8, 4, 0.3), flat(0xffb82a), Math.cos(a) * 8.5, Math.sin(a) * 8.5, 0, false); ray.rotation.z = a - Math.PI / 2; sunG.add(ray); }
  [-2, 2].forEach(x => sunG.add(mesh(G.sph(0.6, 1), flat(0x2a2a2a), x, 1.5, 0.4, false)));
  const smile = mesh(new THREE.TorusGeometry(2.4, 0.3, 6, 20, Math.PI), flat(0x2a2a2a), 0, -0.5, 0.4, false); smile.rotation.z = Math.PI; sunG.add(smile);
  // lollipop trees
  for (let i = 0; i < 26; i++) { const a = R() * Math.PI * 2, r = 22 + R() * 40; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.hypot(x, z + 30) < 20) continue; const tr = new THREE.Group(); tr.position.set(x, 0, z); scene.add(tr); tr.add(mesh(G.cyl(0.25, 0.3, 4, 8), flat(0x8a5a2a), 0, 2, 0)); tr.add(mesh(G.sph(2 + R(), 2), flat([0x4ab04a, 0x6ad04a, 0x3a9a5a][i % 3]), 0, 5, 0)); level.colliders.push({ cyl: true, x, z, r: 0.4, y0: 0, y1: 6, active: true }); }
  // Wren's house: a square with a triangle on top
  const house = new THREE.Group(); house.position.set(12, 0, 14); house.rotation.y = -0.4; scene.add(house);
  house.add(mesh(G.box(6, 5, 5, 0.02), flat(0xf0a0b8), 0, 2.5, 0));
  { const sh = new THREE.Shape(); sh.moveTo(-3.6, 0); sh.lineTo(0, 3.2); sh.lineTo(3.6, 0); sh.lineTo(-3.6, 0); const rg = new THREE.ExtrudeGeometry(sh, { depth: 5.4, bevelEnabled: false }); rg.translate(0, 0, -2.7); house.add(mesh(rg, flat(0xd04030), 0, 5, 0)); }
  house.add(mesh(G.box(1.3, 2.2, 0.1), flat(0x8a5a2a), 0, 1.1, 2.55)); [-1.8, 1.8].forEach(x => house.add(mesh(G.box(1.2, 1.2, 0.1), flat(0x9ad8ff), x, 3, 2.55)));
  level.colliders.push({ cyl: true, x: 12, z: 14, r: 3.8, y0: 0, y1: 8, active: true });
  // more of Wren's drawing: clouds, a rainbow, flowers everywhere, a picket fence, a swing, a cat, paper birds
  const drawn = [];
  {
    const deco = new THREE.Group(); scene.add(deco);
    for (let i = 0; i < 7; i++) { const c = new THREE.Group(); c.position.set(-50 + i * 17 + R() * 6, 22 + R() * 8, -60 - R() * 20); for (let k = 0; k < 4; k++) c.add(mesh(G.cyl(2 + R() * 1.4, 2 + R() * 1.4, 0.4, 20), flat(0xffffff), (k - 1.5) * 2.2, Math.sin(k) * 0.8, 0, false)); c.children.forEach(o => o.rotation.x = Math.PI / 2); deco.add(c); }
    const bands = [0xe84a4a, 0xf2a03a, 0xf2e23a, 0x5ac85a, 0x4a8ae8, 0x8a5ae0];
    bands.forEach((c, k) => { const rb = mesh(new THREE.TorusGeometry(34 - k * 1.3, 0.65, 4, 60, Math.PI), flat(c), 30, -2, -95, false); deco.add(rb); });
    // flowers: a stalk, a centre and petals, in every crayon in the box
    const petal = [0xff6a8a, 0xffd23a, 0x8a6aff, 0xff8a3a, 0xffffff];
    for (let i = 0; i < 90; i++) { const a = R() * Math.PI * 2, r = 6 + R() * 50, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.hypot(x, (z + 30) / 0.6) < 18) continue;
      deco.add(mesh(G.cyl(0.04, 0.04, 0.8, 4), flat(0x2a9a2a), x, 0.4, z, false)); const fl = new THREE.Group(); fl.position.set(x, 0.85, z); fl.rotation.y = R() * 6; deco.add(fl);
      fl.add(mesh(G.cyl(0.11, 0.11, 0.06, 10), flat(0xffd23a), 0, 0, 0, false)); fl.children[0].rotation.x = Math.PI / 2;
      const pc = petal[i % petal.length]; for (let k = 0; k < 5; k++) { const pa = k / 5 * Math.PI * 2; const pt = mesh(G.cyl(0.1, 0.1, 0.04, 8), flat(pc), Math.cos(pa) * 0.17, Math.sin(pa) * 0.17, 0, false); pt.rotation.x = Math.PI / 2; fl.add(pt); } }
    // picket fence round Wren's house
    for (let k = 0; k < 22; k++) { const a = -0.4 + k * 0.2, px = 12 + Math.sin(a + 1.2) * 7.5, pz = 14 + Math.cos(a + 1.2) * 7.5; const pk = new THREE.Group(); pk.position.set(px, 0, pz); deco.add(pk); pk.add(mesh(G.box(0.3, 1.2, 0.08, 0.02), flat(0xffffff), 0, 0.6, 0)); const tip = mesh(G.cone(0.2, 0.3, 4), flat(0xffffff), 0, 1.35, 0); tip.rotation.y = Math.PI / 4; pk.add(tip); pk.lookAt(12, 0, 14); }
    // a swing on a lollipop tree
    const sw = new THREE.Group(); sw.position.set(20, 0, 2); deco.add(sw);
    sw.add(mesh(G.cyl(0.35, 0.45, 6, 8), flat(0x8a5a2a), 0, 3, 0)); sw.add(mesh(G.sph(3.2, 2), flat(0x4ab04a), 0, 7.2, 0)); sw.add(mesh(G.box(3.2, 0.25, 0.25, 0.05), flat(0x8a5a2a), 1.4, 5.4, 0));
    [2.2, 2.9].forEach(x => sw.add(mesh(G.cyl(0.03, 0.03, 4, 4), flat(0x2a2a2a), x, 3.4, 0))); sw.add(mesh(G.box(1.0, 0.1, 0.4, 0.02), flat(0xe84a4a), 2.55, 1.4, 0));
    level.colliders.push({ cyl: true, x: 20, z: 2, r: 0.5, y0: 0, y1: 6, active: true });
    // the cat: two circles and a triangle-eared head, sitting on the house roof edge
    const cat = new THREE.Group(); cat.position.set(9, 0, 18.5); deco.add(cat);
    cat.add(mesh(G.sph(0.45, 1), flat(0x2a2a2a), 0, 0.45, 0)); cat.add(mesh(G.sph(0.3, 1), flat(0x2a2a2a), 0, 1.05, 0.1));
    [-0.15, 0.15].forEach(x => { const e = mesh(G.cone(0.1, 0.22, 3), flat(0x2a2a2a), x, 1.38, 0.1); cat.add(e); cat.add(mesh(G.sph(0.05, 0), flat(0xf2e23a), x * 0.8, 1.1, 0.37)); });
    const tail = mesh(new THREE.TorusGeometry(0.4, 0.06, 5, 14, Math.PI), flat(0x2a2a2a), -0.45, 0.6, -0.1, false); tail.rotation.z = Math.PI / 2; cat.add(tail);
    // a stick-figure family Wren drew by the house: grandpa, Wren, and a big smiling sun-person who might be you
    [[15.5, 9.2, 1.0], [16.6, 9.6, 0.7], [17.7, 9.2, 1.05]].forEach(([x, z, h], i) => { const f = new THREE.Group(); f.position.set(x, 0, z); f.lookAt(2, 0, 9); deco.add(f);
      f.add(mesh(G.cyl(0.05, 0.05, h * 1.2, 4), flat(0x2a2a2a), 0, h * 0.95, 0)); f.add(mesh(G.cyl(0.25 * h, 0.25 * h, 0.05, 14), flat([0xd9c4a0, 0xf2c230, 0xffd23a][i]), 0, h * 1.75, 0)); f.children[1].rotation.x = Math.PI / 2;
      [-1, 1].forEach(sd => { const l = mesh(G.cyl(0.04, 0.04, h * 0.7, 4), flat(0x2a2a2a), sd * 0.18 * h, h * 0.25, 0); l.rotation.z = sd * 0.35; f.add(l); const ar = mesh(G.cyl(0.04, 0.04, h * 0.7, 4), flat(0x2a2a2a), sd * 0.28 * h, h * 1.15, 0); ar.rotation.z = sd * 1.1; f.add(ar); }); });
    mergeStatic(deco, scene);
  }
  // paper birds: little "v"s flapping across the sky
  for (let i = 0; i < 9; i++) { const b = new THREE.Group(); [-1, 1].forEach(sd => { const w = mesh(G.box(0.9, 0.12, 0.05, 0), flat(0x2a2a2a), sd * 0.4, 0, 0, false); w.rotation.z = sd * 0.4; b.add(w); }); b.userData = { r: 20 + R() * 20, y: 14 + R() * 8, sp: 0.1 + R() * 0.1, ph: R() * 6 }; scene.add(b); drawn.push(b); }
  // the wiggly crayon path of lamps, ending at the shore
  const pathPts = [];
  for (let i = 0; i <= 7; i++) { const t = i / 7; pathPts.push(new V3(Math.sin(t * 5) * 7, 0.03, 10 - t * 30)); }
  const curve = new THREE.CatmullRomCurve3(pathPts);
  for (let i = 0; i < 120; i++) { const p = curve.getPoint(i / 119); scene.add(mesh(G.cyl(1.0, 1.0, 0.05, 10), flat(0xe8c890), p.x, 0.03, p.z, false)); }
  // stepping stones across a corner of the lake to the last lamp
  const stones = [[-3, 0.25, -22], [-1, 0.45, -25], [1.5, 0.3, -27.5], [0, 0.5, -30.5]];
  stones.forEach(([x, y, z]) => { scene.add(mesh(G.cyl(1.0, 1.1, 0.5, 12), flat(0xb8b0a8), x, y - 0.25, z)); level.colliders.push({ cyl: true, x, z, r: 1.0, y0: -1, y1: y, active: true }); });
  const islandP = new V3(0, 0.6, -34);
  scene.add(mesh(G.cyl(3.2, 3.4, 1.2, 20), flat(0x7cc85a), islandP.x, 0, islandP.z)); level.colliders.push({ cyl: true, x: islandP.x, z: islandP.z, r: 3.2, y0: -1, y1: 0.6, active: true });
  // the lamps: one for everyone you've helped
  const people = [
    ['Marta', 'MARTA', 'I let a loaf burn every Sunday now. On purpose. For luck.'],
    ['Tobias', 'TOBIAS', 'I rowed to the middle of the lake and said her name out loud. It didn’t break me.'],
    ['Hal', 'HAL', 'Spaghetti night. Every Tuesday. I’m home for all of it.'],
    ['Mira', 'MIRA', 'I left a dish in the sink overnight. Theo kissed me for it. Strange man.'],
    ['Theo', 'THEO', 'I say it every morning now. She rolls her eyes. She smiles, though.'],
    ['Bram', 'BRAM', 'Three short, one long. Every night. Pell says I flash like an old man. I am an old man.'],
  ];
  const lamps = [];
  const lampLitM = new THREE.MeshBasicMaterial({ color: 0xffd060 });
  people.forEach((pp, i) => {
    const p = curve.getPoint((i + 0.6) / 7); const off = (i % 2 ? 1 : -1) * 1.6;
    const g = new THREE.Group(); g.position.set(p.x + off, 0, p.z); scene.add(g);
    g.add(mesh(G.cyl(0.12, 0.15, 3.2, 8), flat(0x2a2a3a), 0, 1.6, 0));
    const head = mesh(G.box(0.7, 0.8, 0.7, 0.05), flat(0xfff2a0), 0, 3.4, 0); g.add(head);
    const halo = new THREE.PointLight(0xffd080, 0, 8); halo.position.y = 3.4; g.add(halo);
    level.colliders.push({ cyl: true, x: g.position.x, z: g.position.z, r: 0.25, y0: 0, y1: 3.2, active: true });
    const L = { g, head, halo, lit: false, pp };
    lamps.push(L);
    level.interactables.push({ pos: new V3(g.position.x, 2.2, g.position.z), r: 2.8, enabled: () => !L.lit, label: `Light ${pp[0]}’s lamp`, action: () => {
      L.lit = true; head.material = lampLitM; halo.intensity = 6; game.audio.sfx('ignite', 0.6); game.audio.sfx('chime', 0.7);
      game.ui.whisper(pp[2], pp[1], 6);
      const n = lamps.filter(l => l.lit).length;
      game.ui.objective(n < lamps.length ? `Light the lamps along the path (${n} of ${lamps.length}).` : 'Cross the stepping stones to the last lamp.', 'Wren’s dream');
    } });
  });
  // the last lamp, on the little island: your lamp, with you asleep beneath it
  const last = new THREE.Group(); last.position.set(islandP.x + 0.8, 0.6, islandP.z); scene.add(last);
  last.add(mesh(G.cyl(0.12, 0.15, 3.2, 8), flat(0x2a2a3a), 0, 1.6, 0));
  const lastHead = mesh(G.box(0.7, 0.8, 0.7, 0.05), flat(0x6a6a7a), 0, 3.4, 0); last.add(lastHead);
  const lastLight = new THREE.PointLight(0xffc060, 0, 14); lastLight.position.y = 3.4; last.add(lastLight);
  const self = makeThief(insomniacLook(game.gender)); self.position.set(islandP.x - 0.6, 0.6, islandP.z + 0.4); self.scale.setScalar(0.72); self.rotation.y = 0.6; scene.add(self);
  // the last lamp stands just behind your sleeping self, so it glows over its shoulder in the final scene
  { const f = new V3(Math.sin(0.6), 0, Math.cos(0.6)), sd = new V3(f.z, 0, -f.x); last.position.copy(self.position).addScaledVector(f, -0.95).addScaledVector(sd, 0.55); last.position.y = 0.6; }
  self.userData.st.scripted = true; self.userData.arms.forEach(a => { a.rotation.x = -0.2; });
  // Wren, waiting by her house, crayon in hand
  const wren = makePerson(LOOKS.wren); wren.position.set(5, 0, 6); wren.rotation.y = Math.PI * 0.8; scene.add(wren);
  const lan = makeLantern(true); lan.position.set(0, -0.14, 0.02); wren.userData.parts.hands[1].add(lan);
  const crayons = particles({ count: 120, area: [60, 20, 60], center: [0, 2, -10], color: 0xffffff, size: 0.25, opacity: 0.6, drift: [0, 0.1, 0], seed: 13, additive: false });
  crayons.userData.noAssemble = true; scene.add(crayons);
  { const cols = crayons.geometry.attributes.position.count; const c = new Float32Array(cols * 3); const pal = [[1, 0.4, 0.4], [1, 0.8, 0.2], [0.4, 0.7, 1], [0.6, 1, 0.5], [0.9, 0.5, 1]]; for (let i = 0; i < cols; i++) c.set(pal[i % 5], i * 3); crayons.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); crayons.material.vertexColors = true; }

  let metWren = false, finished = false;
  level.interactables.push({ pos: new V3(5, 1.1, 6), r: 3, enabled: () => !metWren, label: 'Talk to Wren', action: async () => {
    metWren = true;
    await game.ui.talk([
      { who: 'WREN', t: 'You made it. I drew everything. Do you like it? The sun has a face because suns should have faces.' },
      { who: 'WREN', t: 'Your last dream is down by the water. It’s been sitting there the whole time. Waiting for you to come back for it.' },
      { who: 'WREN', t: 'But first you have to light the lamps. One for everybody. That’s the rule. I made the rule.', choices: [
        { t: 'Those are good rules.', then: [{ who: 'WREN', t: 'I know.' }] },
        { t: 'Why one for everybody?', then: [{ who: 'WREN', t: 'Because you helped them. And they’re helping you back. That’s how it works when it works.' }] },
      ] },
    ]);
    game.ui.objective(`Light the lamps along the path (0 of ${lamps.length}).`, 'Wren’s dream');
  } });
  level.interactables.push({ pos: new V3(islandP.x, 1.4, islandP.z), r: 3.4, enabled: () => metWren && lamps.every(l => l.lit) && !finished, label: 'Sit down beside yourself', action: () => finale() });

  // your sleeping self starts slumped over, head bowed, lantern dark
  self.userData.headPivot.rotation.x = 0.55;
  const lanLight = new THREE.PointLight(0xffc46a, 0, 6); self.userData.lantern.add(lanLight); lanLight.position.y = -0.62;
  const lanGlow = mesh(G.sph(0.11, 2), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0 }), 0, -0.62, 0, false); self.userData.lantern.add(lanGlow);
  const emberM = new THREE.MeshBasicMaterial({ color: 0xffb04a }); const ember = mesh(G.sph(0.07, 2), emberM, 0, 0, 0, false); ember.visible = false; scene.add(ember);
  // golden motes the robe dissolves into
  const DN = 260, dpos = new Float32Array(DN * 3), dvel = [];
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffd890, size: 0.09, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  dust.frustumCulled = false; scene.add(dust);

  const finale = async () => {
    finished = true; level.playerActive = false;
    const cam = game.camera, U = self.userData, A = U.arms, hp = U.hoodPivot, hd = U.headPivot;
    const fwd = new V3(Math.sin(self.rotation.y), 0, Math.cos(self.rotation.y)), side = new V3(fwd.z, 0, -fwd.x);
    const head = () => hd.getWorldPosition(new V3());
    const look = (p, q = 1) => { const m = new THREE.Matrix4().lookAt(cam.position, p, new V3(0, 1, 0)); cam.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(m), q); };
    // Wren stands by its shoulder; the camera kneels in front of it so you see the whole figure
    wren.position.copy(self.position).addScaledVector(side, 1.15).addScaledVector(fwd, 0.35); wren.position.y = 0.6; wren.rotation.y = Math.atan2(-side.x, -side.z) + 0.5;
    const eye0 = cam.position.clone(), wide = self.position.clone().addScaledVector(fwd, 3.4).addScaledVector(side, 0.5); wide.y = 2.05;
    const h0 = head();
    await game.anim(2.4, (k, dt) => { cam.position.lerpVectors(eye0, wide, smooth(k)); look(new V3(h0.x, h0.y - 0.45, h0.z), Math.min(1, (dt || 0.016) * 4)); });
    await game.ui.talk([
      { who: '', t: 'It\u2019s sitting there under the last lamp. Hooded. Head bowed. The thing that took your dreams.' },
      { who: 'WREN', t: 'It\u2019s not a monster. It never was. It\u2019s just really, really tired.' },
      { who: 'WREN', t: 'You can\u2019t take a dream back by grabbing it. You have to let it come.' },
      { who: 'WREN', t: 'Grandpa says it wasn\u2019t anybody\u2019s fault. I think he\u2019s finally starting to believe it.' },
      { who: 'WREN', t: 'You should try. Believing it.', choices: [{ t: 'It wasn\u2019t my fault.' }, { t: '\u2026I\u2019m trying.' }] },
      { who: 'WREN', t: 'Good. Now give it the ember. That\u2019s the last lamp.' },
    ]);
    // the ember floats from your hands into its dark lantern
    const lanP = () => U.lantern.localToWorld(new V3(0, -0.62, 0));
    const from = cam.position.clone().add(new V3(0, -0.45, 0)).addScaledVector(fwd, -0.6);
    ember.visible = true; game.audio.sfx('chime', 0.8);
    await game.anim(2.2, (k, dt) => {
      const e = smooth(k), to = lanP(); ember.position.lerpVectors(from, to, e); ember.position.y += Math.sin(e * Math.PI) * 0.5;
      ember.scale.setScalar(1 + Math.sin(k * 30) * 0.15); look(ember.position.clone().lerp(head(), 0.4), Math.min(1, (dt || 0.016) * 3));
    });
    ember.visible = false; game.audio.sfx('ignite', 1);
    await game.anim(1.4, (k, dt) => { lanLight.intensity = smooth(k) * 4; lanGlow.material.opacity = smooth(k); lastHead.material = lampLitM; lastLight.intensity = smooth(k) * 10; look(head().add(new V3(0, -0.5, 0)), Math.min(1, (dt || 0.016) * 3)); });
    game.ui.whisper('The lantern catches. The figure stirs.', '', 3.5);
    // it lifts its head toward the light
    await game.anim(2.2, (k, dt) => { hd.rotation.x = lerp(0.55, -0.08, smooth(k)); A[0].rotation.x = lerp(-0.2, -0.75, smooth(k)); A[0].userData.fore.rotation.x = lerp(-0.2, -0.6, smooth(k)); look(head(), Math.min(1, (dt || 0.016) * 3)); });
    await wait(600);
    // both hands go to the hood…
    const r0 = A.map(a => [a.rotation.x, a.rotation.z, a.userData.fore.rotation.x]);
    const close = head().addScaledVector(fwd, 1.45); close.y -= 0.1;
    const c0 = cam.position.clone();
    await game.anim(2.0, (k, dt) => {
      const e = smooth(k);
      A.forEach((ar, i) => { const sd = i ? -1 : 1; ar.rotation.x = lerp(r0[i][0], -2.75, e); ar.rotation.z = lerp(r0[i][1], sd * 0.62, e); ar.userData.fore.rotation.x = lerp(r0[i][2], -1.35, e); });
      cam.position.lerpVectors(c0, close, e * 0.6); look(head(), Math.min(1, (dt || 0.016) * 3));
    });
    // …and pull it back. It's your face. Asleep. Peaceful.
    U.reveal(); game.audio.sfx('breathOut', 0.8);
    const c1 = cam.position.clone();
    await game.anim(2.4, (k, dt) => {
      const e = smooth(k);
      hp.rotation.x = -e * 1.25; hp.position.z = -0.12 - e * 0.22; hp.position.y = -0.05 - e * 0.06;
      A.forEach(ar => { ar.rotation.x = -2.75 - e * 0.45; });
      cam.position.lerpVectors(c1, close, e); look(head(), 1);
    });
    await game.anim(1.6, k => { const e = smooth(k); A.forEach((ar, i) => { ar.rotation.x = lerp(-3.2, -0.5, e); ar.rotation.z = lerp((i ? -1 : 1) * 0.62, 0, e); ar.userData.fore.rotation.x = lerp(-1.35, -0.5, e); }); });
    await game.ui.talk([
      { who: '', t: 'It\u2019s you. Eyes closed. Four hundred nights of worry folded up behind a hood.' },
      { who: '', t: 'It didn\u2019t steal your dreams. It was holding them, so you could keep going.' },
      { who: 'WREN', t: 'You can put it down now. Both of you can.' },
    ]);
    // the robe comes apart into light and rises into the lamp
    const robe = []; self.traverse(o => { if (o.isMesh || o.isPoints) { if (o === lanGlow) return; o.material = o.material.clone(); o.material.transparent = true; robe.push(o); } });
    const sp0 = self.position.clone();
    for (let i = 0; i < DN; i++) { const a = Math.random() * 6.28, r = Math.random() * 0.55; dpos.set([sp0.x + Math.sin(a) * r, sp0.y + Math.random() * 2.0, sp0.z + Math.cos(a) * r], i * 3); dvel[i] = new V3((Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 1.2, (Math.random() - 0.5) * 0.4); }
    dg.attributes.position.needsUpdate = true;
    game.audio.sfx('chime', 1); game.audio.bed('void');
    const lampTop = last.localToWorld(new V3(0, 3.4, 0));
    const c2 = cam.position.clone(), up = cam.position.clone().addScaledVector(fwd, 1.4); up.y += 0.4;
    await game.anim(5.5, (k, dt) => {
      dt = dt || 0.016;
      robe.forEach(o => { o.material.opacity = Math.max(0, 1 - k * 1.6); });
      dust.material.opacity = Math.min(1, k * 4) * (1 - Math.max(0, k - 0.75) * 4);
      for (let i = 0; i < DN; i++) { const p = new V3(dpos[i * 3], dpos[i * 3 + 1], dpos[i * 3 + 2]); const pull = lampTop.clone().sub(p).multiplyScalar(k * k * 1.8); p.addScaledVector(dvel[i].clone().add(pull), dt); dpos.set([p.x, p.y, p.z], i * 3); }
      dg.attributes.position.needsUpdate = true;
      lastLight.intensity = 10 + k * 14;
      cam.position.lerpVectors(c2, up, smooth(k));
      look(head().lerp(lampTop, smooth(k)), Math.min(1, dt * 2.5));
    });
    self.visible = false;
    game.ui.whisper('Your eyes are heavy. It doesn\u2019t feel like falling. It feels like being caught.', '', 5);
    await wait(1200);
    game.ui.whisper('Goodnight.', 'WREN', 4);
    await game.anim(4.5, k => { game.setFx({ dark: smooth(k) * 0.97, vig: 0.3 + k }); });
    level.onComplete && level.onComplete();
  };

  const cp0 = K.checkpoint([2, 0, 9], Math.PI, 2); cp0.reached = true; K.cp = cp0;
  level.luckSpot = () => K.cp.pos.clone().add(new V3(0, 0.5, 0));
  level.update = (dt, t) => {
    const P = game.player.pos;
    crayons.userData.update(dt, t);
    sunG.rotation.z = Math.sin(t * 0.3) * 0.1;
    drawn.forEach(b => { const u = b.userData, a = t * u.sp + u.ph; b.position.set(Math.cos(a) * u.r, u.y + Math.sin(t + u.ph) * 0.6, -20 + Math.sin(a) * u.r); b.rotation.y = -a; b.children.forEach((w, k) => w.rotation.z = (k ? -1 : 1) * (0.4 + Math.sin(t * 6 + u.ph) * 0.35)); });
    wren.userData.update(dt, t, 0);
    self.userData.update(dt, t, 0);
    K.update(dt, t);
    if (P.y < -2 || (Math.hypot((P.x - lake.position.x) / 16, (P.z - lake.position.z) / 9.6) < 1 && P.y < 0.15 && !stones.some(([x, , z]) => Math.hypot(P.x - x, P.z - z) < 1.1) && Math.hypot(P.x - islandP.x, P.z - islandP.z) > 3.2)) {
      if (!K.failing) { game.audio.sfx('splash', 0.7); K.fail('Splash! The crayon water is only paper-deep. You climb out, giggling at yourself.'); }
    }
  };
  level.start = async () => {
    game.lucidity = 100; game.renderer.toneMappingExposure = 1.0;
    game.setFx({ crayon: 1 }, true);
    game.audio.bed('day');
    await K.assemble(new V3(2, 0, 9), Math.PI, 30, 4);
    level.playerActive = true;
    game.ui.whisper('Everything here is drawn in crayon. Even you.', '', 4);
    game.ui.objective('Find Wren.', 'Wren’s dream');
  };
  level.exit = () => game.setFx({ crayon: 0 }, true);
  return level;
}
