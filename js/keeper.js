// Bram's dream: the lighthouse that went dark. Climb the outside in the wind, wind the lamp, and answer an old friend.
import * as THREE from 'three';
import { V3, rng, mat, glow, mesh, particles, waterPlane, clamp, smooth, lerp, damp, wait, roomEnv, mergeStatic } from './util.js';
import { makePerson, makeThief, insomniacLook, LOOKS, G } from './models.js';
import { dreamKit } from './dreamkit.js';

export function createKeeper(game) {
  const scene = new THREE.Scene();
  const R = rng(71);
  const level = { lookId: 'keeper', scene, colliders: [], interactables: [], playerActive: false, bloom: { strength: 0.65, radius: 0.7, threshold: 0.88 }, fov: 74 };
  const K = dreamKit(game, level);
  K.drain = 0.6;

  scene.background = new THREE.Color(0x2a3850);
  scene.fog = new THREE.FogExp2(0x3a4a62, 0.016);
  scene.environment = roomEnv(game.renderer); scene.environmentIntensity = 0.35;
  const hemi = new THREE.HemisphereLight(0xa8c0e8, 0x2a2a38, 1.6); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xc8d8ff, 1.8); moon.position.set(-20, 40, 30); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
  const sc = moon.shadow.camera; sc.left = sc.bottom = -20; sc.right = sc.top = 20; sc.far = 120; scene.add(moon, moon.target);
  const sea = waterPlane({ size: 900, deep: 0x0c1a30, shallow: 0x2a4a6a, sky: 0x4a6080, sun: new V3(-0.4, 0.6, 0.6), sunColor: 0xd8e4ff, wave: 2.6, seg: 1 });
  sea.userData.noAssemble = true; scene.add(sea);
  const spray = particles({ count: 400, area: [40, 20, 40], center: [0, 0, 0], color: 0xd8e8ff, size: 0.12, opacity: 0.5, drift: [1.5, -0.4, 0], seed: 8 });
  spray.userData.noAssemble = true; scene.add(spray);

  const rockM = mat(0x3a3a42, { detail: 'crust', dscale: 0.35, damt: 1.6 }), white = mat(0xcfc9c0, { detail: 'plaster', dscale: 1.3 }), red = mat(0xb8322e, { detail: 'plaster', dscale: 1.3 }), iron = mat(0x2a2a30, { metalness: 0.6, roughness: 0.4 }), wood = mat(0x6a4a34, { detail: 'wood', dscale: 3 });
  // ---------- the rock ----------
  const cragG = (r) => { const g = new THREE.SphereGeometry(r, 28, 18); const p = g.attributes.position, o = R() * 10; for (let i = 0; i < p.count; i++) { const v = new V3(p.getX(i), p.getY(i), p.getZ(i)).divideScalar(r); const n = 1 + (Math.sin(v.x * 3.1 + o) * Math.cos(v.z * 2.6 + o) + Math.sin(v.y * 4.2 + o * 2)) * 0.1 + Math.sin(v.x * 9 + v.z * 7 + o) * 0.03; p.setXYZ(i, v.x * r * n, v.y * r * n * 0.8, v.z * r * n); } g.computeVertexNormals(); return g; };
  const ROCK = 4;
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = 7 + R() * 5; const rk = mesh(cragG(3 + R() * 2.5), rockM, Math.sin(a) * r, ROCK - 2.5 - R(), Math.cos(a) * r); rk.scale.y = 0.8; scene.add(rk); }
  scene.add(mesh(G.cyl(9.5, 11, ROCK + 2, 32), rockM, 0, ROCK / 2 - 1, 0));
  level.colliders.push({ cyl: true, x: 0, z: 0, r: 9.5, y0: -5, y1: ROCK, active: true });
  // ---------- the tower ----------
  const TR = 3.0, TOPY = ROCK + 27;
  for (let i = 0; i < 9; i++) scene.add(mesh(G.cyl(TR - i * 0.04, TR - i * 0.04 + 0.04, 3, 40), i % 2 ? red : white, 0, ROCK + 1.5 + i * 3, 0));
  level.colliders.push({ cyl: true, x: 0, z: 0, r: TR, y0: -2, y1: TOPY, active: true });
  scene.add(mesh(G.box(1.4, 2.4, 0.3, 0.05), wood, 0, ROCK + 1.2, TR + 0.05));
  // ---------- weathered detail: craggy rocks, kelp, barnacles, a jetty, the keeper's things, tower windows and ironwork ----------
  const kelp = [];
  {
    const deco = new THREE.Group(); scene.add(deco);
    const crag = cragG;
    const rockD = mat(0x34343c, { detail: 'crust', dscale: 0.5, damt: 1.6 }), wet = mat(0x262a30, { detail: 'crust', dscale: 0.6, damt: 1.4, roughness: 0.3 });
    for (let i = 0; i < 26; i++) { const a = R() * Math.PI * 2, r = 9 + R() * 6; const rk = mesh(crag(1 + R() * 2.4), R() > 0.5 ? rockD : wet, Math.sin(a) * r, ROCK - 2.2 - R() * 2, Math.cos(a) * r, false); rk.rotation.set(R(), R() * 6, R()); deco.add(rk); }
    // ledge rocks on the island top, around the tower foot
    for (let i = 0; i < 12; i++) { const a = R() * Math.PI * 2, r = 5 + R() * 3.5; const rk = mesh(crag(0.4 + R() * 0.6), rockD, Math.sin(a) * r, ROCK + 0.1, Math.cos(a) * r, false); rk.rotation.y = R() * 6; deco.add(rk); }
    // grass tufts and sea thrift
    for (let i = 0; i < 70; i++) { const a = R() * Math.PI * 2, r = 3.6 + R() * 5.6; const gt = mesh(G.cone(0.045, 0.3 + R() * 0.3, 3), mat(R() > 0.9 ? 0xc87aa0 : 0x3e4a2a, { detail: false }), Math.sin(a) * r, ROCK + 0.15, Math.cos(a) * r, false); gt.rotation.set((R() - 0.5) * 0.6, 0, (R() - 0.5) * 0.6); deco.add(gt); }
    // barnacle crust where the waves hit
    for (let i = 0; i < 160; i++) { const a = R() * Math.PI * 2, r = 9.4 + R() * 1.7; deco.add(mesh(G.cone(0.08 + R() * 0.06, 0.1, 6), mat(0xc8c0b0, { detail: false }), Math.sin(a) * r, 0.2 + R() * 2.6, Math.cos(a) * r, false)); }
    // a small jetty with a rowing boat and a coil of rope
    const jw = mat(0x5a4a3a, { detail: 'wood', dscale: 2.5 });
    for (let k = 0; k < 9; k++) deco.add(mesh(G.box(2.2, 0.12, 0.5, 0.02), jw, 10.8, ROCK - 1.6, -2 + k * 0.55, false));
    for (let k = 0; k < 3; k++) [-1, 1].forEach(sd => deco.add(mesh(G.cyl(0.12, 0.14, 4, 8), jw, 10.8 + sd * 1.0, ROCK - 3.5, -2 + k * 2, false)));
    const boat = new THREE.Group(); boat.position.set(13.4, 0.2, 0.4); boat.rotation.y = 0.15; deco.add(boat);
    const hull = mesh(new THREE.SphereGeometry(1.2, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0x3a5a7a, { detail: 'wood', dscale: 2 }), 0, 0.5, 0, false); hull.scale.set(0.7, 0.5, 2.2); boat.add(hull);
    boat.add(mesh(G.box(1.4, 0.06, 0.3, 0.02), jw, 0, 0.42, 0.3, false));
    const rope = mesh(new THREE.TorusGeometry(0.35, 0.07, 6, 20), mat(0xb8a070, { detail: 'fabric', dscale: 6 }), 9.6, ROCK + 0.07, 2.2, false); rope.rotation.x = Math.PI / 2; deco.add(rope);
    // the keeper's things at the tower foot: oil drums, a lobster pot, a lantern on a hook
    [[2.6, 3.2], [3.4, 2.4]].forEach(([x, z]) => { deco.add(mesh(G.cyl(0.4, 0.4, 1.0, 16), mat(0x8a3a2a, { metalness: 0.4, roughness: 0.6 }), x, ROCK + 0.5, z, false)); [0.15, 0.85].forEach(y => deco.add(mesh(new THREE.TorusGeometry(0.41, 0.03, 4, 20), iron, x, ROCK + y, z, false)).children); });
    deco.children.filter(o => o.geometry && o.geometry.type === 'TorusGeometry' && o.position.y > ROCK).forEach(o => o.rotation.x = Math.PI / 2);
    const pot = mesh(G.cyl(0.45, 0.5, 0.6, 10), mat(0x6a5a3a, { detail: 'bark', dscale: 6, wireframe: false }), -3.4, ROCK + 0.3, 2.4, false); deco.add(pot);
    // tower: little windows climbing the tower, a stone plinth, a door with a frame and a lamp
    for (let k = 0; k < 7; k++) { const a = k * 1.9 + 0.7, y = ROCK + 4 + k * 3.2; const wg = new THREE.Group(); wg.position.set(Math.sin(a) * (TR - 0.02), y, Math.cos(a) * (TR - 0.02)); wg.rotation.y = a; deco.add(wg);
      wg.add(mesh(G.box(0.7, 1.0, 0.12, 0.03), iron, 0, 0, 0.02, false)); wg.add(mesh(G.box(0.55, 0.85, 0.05, 0), glow(k % 3 ? 0x1a2030 : 0xffc870, k % 3 ? 0.2 : 1.2), 0, 0, 0.08, false)); wg.add(mesh(G.box(0.85, 0.08, 0.25, 0.02), white, 0, -0.55, 0.1, false)); }
    deco.add(mesh(G.cyl(TR + 0.35, TR + 0.5, 0.36, 40), mat(0x8a8478, { detail: 'stone', dscale: 1 }), 0, ROCK + 0.18, 0, false));
    deco.add(mesh(G.box(1.8, 2.7, 0.12, 0.04), white, 0, ROCK + 1.35, TR - 0.02, false)); deco.add(mesh(G.cyl(0.9, 0.9, 0.12, 20), white, 0, ROCK + 2.7, TR - 0.02, false)).children;
    deco.children[deco.children.length - 1].rotation.x = Math.PI / 2;
    // bands of rivets between the stripes
    for (let k = 1; k < 9; k++) { const rg = mesh(new THREE.TorusGeometry(TR - k * 0.04 + 0.03, 0.04, 4, 48), iron, 0, ROCK + k * 3, 0, false); rg.rotation.x = Math.PI / 2; deco.add(rg); }
    // weathervane on the lantern roof
    mergeStatic(deco, scene);
  }
  // kelp swaying in the surf
  for (let i = 0; i < 30; i++) { const a = R() * Math.PI * 2, r = 11 + R() * 4; const k2 = mesh(new THREE.PlaneGeometry(0.25, 1.8 + R(), 1, 6), mat(0x3a5a2a, { side: THREE.DoubleSide, detail: false }), Math.sin(a) * r, 0.6, Math.cos(a) * r, false); k2.rotation.y = R() * 6; scene.add(k2); kelp.push({ m: k2, ph: R() * 6 }); }
  // ---------- the outside spiral stair ----------
  const NS = 62, RISE = (TOPY - ROCK) / NS;
  const steps = [];
  const FLARE = 8; // the last steps swing out past the gallery so you can step onto it instead of hitting your head on it
  const railPts = [];
  for (let i = 0; i < NS; i++) {
    const a = i * 0.27 + 0.4, y = ROCK + (i + 1) * RISE;
    const fk = clamp((i - (NS - 1 - FLARE)) / FLARE, 0, 1), out = smooth(fk) * 3.4;
    const r0 = TR + 0.05 + out, r1 = TR + 1.9 + out, rm = (r0 + r1) / 2;
    const x = Math.sin(a) * rm, z = Math.cos(a) * rm;
    railPts.push(new V3(Math.sin(a) * (r1 - 0.08), y + 1.0, Math.cos(a) * (r1 - 0.08)));
    if (i % 11 === 7) continue; // gap: jump it
    const st = new THREE.Group(); st.position.set(x, y, z); st.rotation.y = a; scene.add(st);
    // a proper step: tread with a lip, a riser down to the step below, and a bracket into the wall
    st.add(mesh(G.box(1.15, 0.07, 1.9, 0.02), iron, 0, -0.035, 0));
    st.add(mesh(G.box(0.06, RISE + 0.07, 1.9), iron, -0.56, -RISE / 2 - 0.035, 0));
    st.add(mesh(G.box(0.12, 0.5, 0.12), iron, 0, -0.32, -0.95 + 0.06));
    st.add(mesh(G.box(0.06, 1.0, 0.06), iron, 0, 0.5, 0.87));
    if (out > 0.3) st.add(mesh(G.cyl(0.07, 0.07, y - ROCK + 0.5, 6), iron, 0, -(y - ROCK) / 2, 0.6));
    const c = { cyl: true, x, z, r: 0.95, y0: y - 0.4, y1: y, active: true };
    if (i % 13 === 5) { const cr = K.crumble(st, 0.75); cr.c.cyl = true; Object.assign(cr.c, { x, z, r: 0.95, y0: y - 0.4, y1: y }); }
    else level.colliders.push(c);
    steps.push({ a, y, x, z });
  }
  // outer handrail following the stair
  { const rail = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 400, 0.035, 5, false); scene.add(mesh(rail, iron, 0, 0, 0, false)); }
  const aLast = (NS - 1) * 0.27 + 0.4;
  // gallery at the top
  scene.add(mesh(G.cyl(5.3, 5.3, 0.3, 48), iron, 0, TOPY - 0.15, 0));
  level.colliders.push({ cyl: true, x: 0, z: 0, r: 5.3, y0: TOPY - 0.3, y1: TOPY, active: true });
  // railing with a gate where the stair arrives
  const gate = a => { const d = Math.atan2(Math.sin(a - aLast), Math.cos(a - aLast)); return Math.abs(d) < 0.42; };
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; if (gate(a)) continue; scene.add(mesh(G.box(0.05, 1.0, 0.05), iron, Math.sin(a) * 5.2, TOPY + 0.5, Math.cos(a) * 5.2)); }
  { const arc = Math.PI * 2 - 0.84; const tor = mesh(new THREE.TorusGeometry(5.2, 0.04, 6, 80, arc), iron, 0, 0, 0, false); tor.rotation.x = Math.PI / 2; const piv = new THREE.Group(); piv.position.y = TOPY + 1.0; piv.add(tor); piv.rotation.y = aLast - (Math.PI / 2 + 0.42); scene.add(piv); }
  // lantern room
  const glassM = new THREE.MeshStandardMaterial({ color: 0x9ab8d8, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide });
  scene.add(mesh(new THREE.CylinderGeometry(2.7, 2.7, 3.2, 12, 1, true), glassM, 0, TOPY + 1.6, 0, false));
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; scene.add(mesh(G.box(0.08, 3.2, 0.08), iron, Math.sin(a) * 2.7, TOPY + 1.6, Math.cos(a) * 2.7)); }
  scene.add(mesh(G.cone(3.2, 2.0, 12), mat(0x2a2a30, { metalness: 0.5 }), 0, TOPY + 4.2, 0));
  // the great lens
  const lens = new THREE.Group(); lens.position.y = TOPY + 1.3; scene.add(lens);
  const lensM = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.5, roughness: 0.02, metalness: 0.2, emissive: 0xfff2c0, emissiveIntensity: 0 });
  for (let i = 0; i < 6; i++) lens.add(mesh(new THREE.TorusGeometry(0.55 + i * 0.06, 0.08, 8, 32), lensM, 0, -0.6 + i * 0.25, 0, false));
  lens.children.forEach(c => c.rotation.x = Math.PI / 2);
  const core = mesh(G.sph(0.35, 2), glow(0xfff0c0, 0), 0, 0, 0, false); lens.add(core);
  const lampLight = new THREE.PointLight(0xfff0c0, 0, 40); lens.add(lampLight);
  const beamM = new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 9, 90, 24, 1, true), beamM); beam.rotation.z = Math.PI / 2; beam.position.x = 45; const beamPivot = new THREE.Group(); beamPivot.position.y = TOPY + 1.3; beamPivot.add(beam); scene.add(beamPivot);
  // ---------- Bram ----------
  const bram = makePerson(LOOKS.bram); bram.position.set(-1.6, TOPY, 0.8); bram.rotation.y = -Math.PI / 2; bram.userData.st.pose = 'sit'; bram.userData.st.seat = 0.5; scene.add(bram);
  { const stool = mesh(G.cyl(0.3, 0.3, 0.5, 12), wood, -1.6, TOPY + 0.25, 0.8); scene.add(stool); }
  // ---------- Pell's lamp, far across the water ----------
  const pellLamp = new THREE.Group(); pellLamp.position.set(30, 6, 160); scene.add(pellLamp);
  const pellGlow = mesh(G.sph(1.2, 2), new THREE.MeshBasicMaterial({ color: 0xffc070, fog: false }), 0, 0, 0, false); pellLamp.add(pellGlow); pellGlow.visible = false;
  const pellHalo = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffc070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); pellHalo.scale.setScalar(14); pellLamp.add(pellHalo);
  pellLamp.userData.noAssemble = true;
  // ---------- your sleeping self, watching from a rock offshore ----------
  const watcher = makeThief(insomniacLook(game.gender)); watcher.position.set(-26, 1.5, 22); watcher.scale.setScalar(0.9); watcher.userData.noAssemble = true; scene.add(watcher);
  const wrock = mesh(new THREE.IcosahedronGeometry(2.2, 2), rockM, -26, 0.4, 22); wrock.userData.noAssemble = true; scene.add(wrock);

  const say = (t, d = 5) => game.ui.whisper(t, 'BRAM', d);
  const zones = [
    { test: p => p.y > ROCK + 4, t: 'Turn back. There’s nothing up here but an old fool and a dead lamp.' },
    { test: p => p.y > ROCK + 12, t: 'I watched her boat go down. From right up there. And I couldn’t do a thing.' },
    { test: p => p.y > ROCK + 20, t: 'Forty years, Pell flashed me every night. I stopped answering. What would I say?' },
  ];
  const zSeen = new Set();
  // wind gusts shove you off the stairs
  let gustT = 6, gust = 0, gustDir = 0;
  // waves crash over the rock
  let waveT = 9;

  let talked = false, wound = false, answered = false, lensTaken = false;
  level.interactables.push({ pos: new V3(-1.6, TOPY + 1.3, 0.8), r: 3.2, enabled: () => !talked, label: 'Talk to Bram', action: () => talkBram() });
  level.interactables.push({ pos: new V3(0, TOPY + 1.2, 0), r: 2.6, enabled: () => talked && !wound, label: 'Wind the lamp with the pocket watch', action: () => windLamp() });
  level.interactables.push({ pos: new V3(0, TOPY + 1.2, 0), r: 2.6, enabled: () => answered && !lensTaken, label: 'Take the shard of lens', action: () => takeLens() });

  const talkBram = async () => {
    talked = true;
    await game.ui.talk([
      { who: '', t: 'An old man sits with his back to the glass, facing the dark lamp. He hasn’t looked at the sea in a long time.' },
      { who: 'BRAM', t: 'You climbed all that? In this wind? You’re as stubborn as Pell.' },
      { who: 'BRAM', t: 'I let the light go out the night of the storm. Not on purpose. I just… couldn’t see her anymore, and I couldn’t stand to keep looking.' },
      { who: 'BRAM', t: 'Everyone down there lost something that night. I figured the least I could do was stay up here where they didn’t have to see me.', choices: [
        { t: 'They don’t blame you. Pell still signals every night.', then: [{ who: 'BRAM', t: '…Every night?' }, { who: 'BRAM', t: 'Stubborn old goat.' }] },
        { t: 'I know what that feels like.', then: [{ who: 'BRAM', t: 'Aye. I can see it on you. Lamplighter.' }, { who: '', t: 'He knows. Of course he knows.' }] },
      ] },
      { who: 'BRAM', t: 'The clockwork’s seized. The lamp can’t turn without it. Time stopped up here the night it all went wrong.' },
    ]);
    game.ui.objective('The lamp’s clockwork is frozen. Maybe the pocket watch can start it again.', 'Bram’s dream');
  };
  const windLamp = async () => {
    wound = true; level.playerActive = false;
    game.audio.sfx('chime', 1);
    game.ui.whisper('You open the pocket watch. Six o’clock. The hands begin to move.', '', 4);
    await game.anim(3, k => { lens.rotation.y += 0.02 + k * 0.05; core.material.emissiveIntensity = k * 0.6; lensM.emissiveIntensity = k * 0.2; });
    say('It’s turning. It’s… but there’s no fire in it. A lamp’s no good if nobody answers it.', 5);
    await wait(4500);
    game.ui.whisper('Far across the water, a small light blinks. Three short. One long.', '', 4.5);
    await wait(1000);
    say('Pell. Still there. After all this time.', 3.5);
    await wait(2500);
    level.playerActive = true;
    await signalGame();
  };
  // ---------- answering the signal: three short, one long ----------
  const sigEl = (() => { const d = document.createElement('div'); d.className = 'ov'; d.style.cssText = 'z-index:15;display:grid;place-items:end center;padding-bottom:16vh;opacity:0;transition:opacity .6s'; d.innerHTML = '<div style="text-align:center;font:italic 500 24px Cormorant Garamond,serif;color:#fff3d8;text-shadow:0 2px 10px #000"><div class="sg-d" style="font:700 30px Nunito;letter-spacing:.3em;color:#ffc46b;margin-bottom:8px"></div><div class="sg-t"></div></div>'; document.body.append(d); return d; })();
  const flash = (on) => { pellGlow.visible = on; pellHalo.material.opacity = on ? 0.9 : 0; };
  const playPattern = async () => { for (const dur of [0.3, 0.3, 0.3, 1.1]) { flash(true); game.audio.sfx('mote', 0.6); await wait(dur * 1000); flash(false); await wait(380); } };
  const signalGame = async () => {
    sigEl.style.opacity = 1; const D = sigEl.querySelector('.sg-d'), Tt = sigEl.querySelector('.sg-t');
    for (let tries = 0; ; tries++) {
      Tt.textContent = 'Watch his lamp…'; D.textContent = '';
      await playPattern(); await wait(600);
      Tt.textContent = 'Now answer: tap E three times, then hold it for one long flash.';
      const got = await readPattern(D);
      const ok = got.length === 4 && got.slice(0, 3).every(d => d < 0.55) && got[3] >= 0.7;
      if (ok) break;
      Tt.textContent = tries > 1 ? 'Three quick taps… then hold it down. Like a heartbeat, and a breath.' : 'Not quite. Watch again.';
      await wait(1800);
    }
    sigEl.style.opacity = 0;
    answered = true; await lightIt();
  };
  const readPattern = D => new Promise(res => {
    const durs = []; let downAt = null, idle = 0;
    const tick = () => {
      const held = game.input.held('KeyE');
      if (held && downAt === null) { downAt = performance.now(); core.material.emissiveIntensity = 6; lampLight.intensity = 30; game.audio.sfx('ui', 0.5); }
      if (!held && downAt !== null) { const d = (performance.now() - downAt) / 1000; durs.push(d); downAt = null; core.material.emissiveIntensity = 0.6; lampLight.intensity = 0; D.textContent = durs.map(x => x < 0.55 ? '•' : '—').join(' '); idle = 0; }
      if (downAt === null) idle += 16;
      if (durs.length >= 4 || (durs.length > 0 && idle > 2500)) return res(durs);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const lightIt = async () => {
    level.playerActive = false;
    game.audio.sfx('bell', 0.7); game.audio.sfx('ignite', 1);
    await game.anim(2.5, k => { core.material.emissiveIntensity = 2 + k * 6; lampLight.intensity = k * 60; beamM.opacity = k * 0.22; lensM.emissiveIntensity = k * 0.8; });
    // the fog lifts
    game.anim(6, k => { scene.fog.density = lerp(0.016, 0.004, smooth(k)); hemi.intensity = lerp(1.6, 2.1, k); });
    flash(true);
    say('He saw it. He’s answering. Three short, one long. Still here.', 5);
    bram.userData.st.pose = 'stand'; bram.rotation.y = Math.PI * 0.6;
    await wait(5200);
    say('…Still here. Aye. Still here.', 4);
    await wait(4200);
    level.playerActive = true;
    game.ui.objective('Something glints in the lens where the light first caught.', 'Bram’s dream');
  };
  const takeLens = async () => {
    lensTaken = true; level.playerActive = false;
    game.audio.sfx('pickup', 1); game.flags.lens = true;
    game.ui.inventory(['Shard of the great lens']);
    await game.ui.card([
      'A shard of the great lens, still warm from the light.',
      { t: 'Through it, the far shore looks close enough to touch.', cls: 'dim' },
      { t: 'One window is still dark. Wren’s.', cls: '' },
    ], { gap: 2100 });
    level.onComplete && level.onComplete();
  };

  const cp0 = K.checkpoint([0, ROCK, 6.5], Math.PI, 2); cp0.reached = true; K.cp = cp0;
  steps.forEach((s, i) => { if (i % 14 === 13) K.checkpoint([s.x, s.y, s.z], s.a + Math.PI / 2, 1.2); });
  K.checkpoint([0, TOPY, 4.2], Math.PI, 1.5);
  level.luckSpot = () => K.cp.pos.clone().add(new V3(0, 0.6, 0));
  steps.forEach((s, i) => { if (i % 9 === 4) K.mote(s.x, s.y + 1.2, s.z, 0xd8e8ff); });

  level.update = (dt, t) => {
    kelp.forEach(k => { k.m.rotation.z = Math.sin(t * 1.3 + k.ph) * 0.35; k.m.position.y = 0.6 + Math.sin(t * 0.9 + k.ph) * 0.15; });
    const P = game.player, pos = P.pos;
    moon.target.position.copy(pos); moon.position.set(pos.x - 20, pos.y + 40, pos.z + 30);
    sea.userData.u.time.value = t; spray.userData.update(dt, t); spray.position.set(pos.x, pos.y - 10, pos.z);
    bram.userData.update(dt, t, 0);
    watcher.userData.update(dt, t, 0.1); watcher.lookAt(pos.x, watcher.position.y, pos.z);
    if (answered) beamPivot.rotation.y += dt * 0.6;
    if (wound) lens.rotation.y += dt * 0.6;
    // idle signal from Pell before you arrive
    if (!wound) { const ph = t % 6; flash((ph < 0.3) || (ph > 0.6 && ph < 0.9) || (ph > 1.2 && ph < 1.5) || (ph > 1.9 && ph < 3.0)); }
    // wind
    if (level.playerActive && !game.ui.busy && !talked) {
      gustT -= dt;
      if (gustT < 0 && gust <= 0) { gust = 1.6; gustDir = Math.atan2(pos.x, pos.z); gustT = 5 + R() * 4; game.audio.sfx('whoosh', 0.9); if (pos.y > ROCK + 1) game.ui.whisper('Wind!', '', 1.2); }
      if (gust > 0) { gust -= dt; const out = new V3(pos.x, 0, pos.z).normalize(); const f = 9 * (pos.y > ROCK + 1 ? 1 : 0.3); P.vel.x += out.x * f * dt; P.vel.z += out.z * f * dt; spray.position.x += out.x * dt * 5; }
      waveT -= dt;
      if (waveT < 0) { waveT = 8 + R() * 5; if (pos.y < ROCK + 2.5) { game.audio.sfx('splash', 1); P.vel.y = 5; const out = new V3(pos.x, 0, pos.z).normalize(); P.vel.x += out.x * 4; P.vel.z += out.z * 4; game.ui.whisper('A wave bursts over the rocks.', '', 1.8); } }
    }
    K.update(dt, t);
    if (!level.playerActive || game.ui.busy) return;
    zones.forEach((z, i) => { if (!zSeen.has(i) && z.test(pos)) { zSeen.add(i); say(z.t); } });
    if (pos.y < 1) K.fail('The sea takes you, black and cold. You gasp — and you’re back on the rock.');
  };
  level.start = async () => {
    game.lucidity = 100; game.renderer.toneMappingExposure = 1.1;
    game.audio.bed('storm');
    await K.assemble(new V3(0, ROCK, 6.5), Math.PI, 40, 4.2);
    level.playerActive = true;
    game.ui.objective('Climb the lighthouse. Hold on in the wind.', 'Bram’s dream');
  };
  return level;
}
