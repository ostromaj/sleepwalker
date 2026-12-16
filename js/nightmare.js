// The 1-in-100 nightmare: something with a face too big and too many teeth is right behind you. Run towards the light.
import * as THREE from 'three';
import { V3, rng, mat, glow, mesh, particles, clamp, smooth, lerp, damp, wait, mergeStatic } from './util.js';
import { G } from './models.js';
import { P, meshFromParts } from './sculpt.js';
import { Horror } from './horror.js';

// the face, sculpted once and cached
let FACE_GEO = null;
function faceGeo() {
  if (FACE_GEO) return FACE_GEO;
  const parts = [
    { p: P.ell([0, 0, 0], [1.0, 1.28, 0.88]), m: 'skin', k: 0 },
    { p: P.ell([0, 0.36, 0.7], [0.78, 0.14, 0.22]), m: 'skin', k: 0.14 },               // heavy brow
    { p: P.ell([0, -0.95, 0.42], [0.58, 0.34, 0.42]), m: 'skin', k: 0.22 },             // long jaw
    { p: P.cap([0, 0.22, 0.86], [0, -0.12, 0.98], 0.07, 0.11), m: 'skin', k: 0.06 },     // nose ridge
    { p: P.ell([0.36, 0.15, 0.8], [0.24, 0.2, 0.3]), m: 'skin', op: 's', k: 0.06 },     // deep eye sockets
    { p: P.ell([-0.36, 0.15, 0.8], [0.24, 0.2, 0.3]), m: 'skin', op: 's', k: 0.06 },
    { p: P.sphere([0.92, 0.3, 0.2], 0.3), m: 'skin', op: 's', k: 0.25 },               // sunken temples
    { p: P.sphere([-0.92, 0.3, 0.2], 0.3), m: 'skin', op: 's', k: 0.25 },
    { p: P.sphere([0.58, -0.32, 0.74], 0.28), m: 'skin', op: 's', k: 0.22 },            // sunken cheeks
    { p: P.sphere([-0.58, -0.32, 0.74], 0.28), m: 'skin', op: 's', k: 0.22 },
    { p: P.ell([0, -0.62, 0.86], [0.8, 0.4, 0.56]), m: 'skin', op: 's', k: 0.04 },     // the mouth, far too wide, torn back toward the ears
  ];
  const g = meshFromParts(parts, [[-1.2, -1.45, -1.0], [1.2, 1.4, 1.2]], 0.03, { skin: 0x7a7a6c }, 0.01).geo;
  // mottle and darken the creases so it looks like old, dead skin
  const pos = g.attributes.position, col = g.attributes.color, nrm = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const n = 0.85 + 0.15 * Math.sin(x * 5 + y * 3) * Math.sin(y * 6 - z * 4); const cr = Math.max(0.35, nrm.getZ(i) * 0.5 + 0.6); col.setXYZ(i, col.getX(i) * n * cr, col.getY(i) * n * cr * 1.02, col.getZ(i) * n * cr * 0.92); }
  g.scale(9, 9, 9); FACE_GEO = g; return g;
}

export function createNightmare(game) {
  const scene = new THREE.Scene();
  const R = rng(666);
  const level = { lookId: 'nightmare', scene, colliders: [], interactables: [], playerActive: false, bloom: { strength: 1.1, radius: 0.8, threshold: 0.6 }, fov: 78 };
  scene.background = new THREE.Color(0x0a0204);
  scene.fog = new THREE.Fog(0x16040a, 25, 190);
  scene.add(new THREE.HemisphereLight(0x6a2030, 0x050002, 0.9));
  const L = new V3(0, 6, -250); // the light at the end
  const back = new THREE.PointLight(0xff3a2a, 22, 70, 1.4); back.position.set(0, -6, 20); scene.add(back);
  const front = new THREE.DirectionalLight(0xfff0d8, 1.6); front.position.copy(L); scene.add(front);
  // a pale glow lying along the runway, brighter the closer you get
  for (let i = 0; i < 6; i++) { const pl = new THREE.PointLight(0xffe8c8, 3 + i * 1.5, 40, 1.5); pl.position.set(0, 4, -40 - i * 38); scene.add(pl); }

  // ---------- the runway: broken flagstones floating over nothing ----------
  const stoneM = mat(0x4a4048, { detail: 'stone', dscale: 1.2 });
  const run = new THREE.Group(); scene.add(run);
  for (let z = 14; z > -240; z -= 2.2) {
    for (let x = -4.4; x <= 4.4; x += 2.2) {
      if (z < -20 && R() < (z < -150 ? 0.16 : 0.1)) continue; // missing stones: holes to jump
      const h = 0.7 + R() * 0.9, top = (R() - 0.5) * 0.06;
      const st = mesh(G.box(2.1, h, 2.1, 0.08), stoneM, x, top - h / 2, z, false); run.add(st);
      level.colliders.push({ min: new V3(x - 1.08, top - h, z - 1.08), max: new V3(x + 1.08, top, z + 1.08), active: true });
    }
  }
  // crumbling pillars along the edges, some leaning in
  for (let z = 0; z > -235; z -= 14 + R() * 8) [-1, 1].forEach(s => { const h = 8 + R() * 14; const pl = mesh(G.cyl(0.8, 1.0, h, 10), mat(0x3a3038, { detail: 'stone', dscale: 1 }), s * (8 + R() * 3), h / 2 - 2, z, false); pl.rotation.z = s * (R() * 0.25); run.add(pl); });
  mergeStatic(run, scene);

  // ---------- the light ----------
  const lightG = new THREE.Group(); lightG.position.copy(L); scene.add(lightG);
  lightG.add(mesh(G.sph(9, 3), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), 0, 0, 0, false));
  for (let i = 0; i < 4; i++) lightG.add(mesh(G.sph(11 + i * 5, 2), new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.22 - i * 0.045, depthWrite: false, fog: false }), 0, 0, 0, false));
  for (let i = 0; i < 16; i++) { const ray = mesh(G.box(0.6, 70, 0.6, 0), new THREE.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), 0, 0, 0, false); ray.rotation.z = i / 16 * Math.PI; lightG.add(ray); }

  // ---------- the face ----------
  const face = new THREE.Group(); face.position.set(0, 6, 32); face.rotation.y = Math.PI; scene.add(face);
  face.add(new THREE.Mesh(faceGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, color: 0xffffff })));
  face.add(mesh(G.sph(5.2, 2), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, -5.7, 4.2, false)); // throat
  face.children[1].scale.set(1.15, 0.62, 0.6);
  const eyes = [-1, 1].map(s => { const pit = mesh(G.sph(1.45, 2), new THREE.MeshBasicMaterial({ color: 0x000000 }), s * 3.25, 1.4, 6.3, false); pit.scale.set(1, 0.85, 0.6); face.add(pit); const e = mesh(G.sph(0.28, 1), glow(0xff0a00, 4), s * 3.25, 1.3, 7.15, false); face.add(e); return e; });
  // teeth: two rows of needles round the mouth, too many of them
  const toothM = mat(0xe8e0c8, { detail: false, roughness: 0.3 });
  const teeth = new THREE.Group(); face.add(teeth);
  const jaw = new THREE.Group(); face.add(jaw);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 26; i++) {
    const t = i / 25, a = (t - 0.5) * 2.7;
    const top = row === 0;
    const x = Math.sin(a) * 5.6, z = 8.2 + Math.cos(a) * 1.0 - Math.abs(Math.sin(a)) * 1.4, y = top ? -3.0 - (1 - Math.cos(a)) * 0.35 : -8.0 + (1 - Math.cos(a)) * 0.6;
    const len = 1.1 + R() * 1.0 + (1 - Math.abs(t - 0.5) * 2) * 0.6;
    const th = mesh(G.cone(0.32 + R() * 0.1, len, 6), toothM, x, y + (top ? -len / 2 : len / 2), z, false);
    th.rotation.set(top ? Math.PI : 0, 0, (R() - 0.5) * 0.25); th.rotation.x += (top ? -0.25 : 0.25); (top ? teeth : jaw).add(th);
  }
  const faceLight = new THREE.PointLight(0xff3018, 30, 24, 1.5); faceLight.position.set(0, -12, 12); face.add(faceLight);

  // ---------- flying blocks, tumbling towards you ----------
  const blocks = [];
  const blockMs = [mat(0x5a4a52, { detail: 'stone', dscale: 1 }), mat(0x3a2a2e, { detail: 'stone', dscale: 1 }), mat(0x6a2a2a, { detail: 'stone', dscale: 1 })];
  for (let i = 0; i < 9; i++) {
    const s = 0.9 + R() * 1.3;
    const b = mesh(G.box(s, s, s, 0.06), blockMs[i % 3], (R() - 0.5) * 9, 0.6 + R() * 3.5, -20 - R() * 210, false);
    b.userData = { spin: new V3(R() * 2, R() * 2, R() * 2), speed: 6 + R() * 5, s };
    const holder = new THREE.Group(); holder.add(b); holder.position.copy(b.position); b.position.set(0, 0, 0); holder.userData = b.userData; scene.add(holder); blocks.push(holder);
  }
  const ash = particles({ count: 500, area: [40, 20, 200], center: [0, 6, -60], color: 0xff6a4a, size: 0.14, opacity: 0.7, drift: [0, 0.6, 3], seed: 31 });
  scene.add(ash);

  // chewing: the lower jaw snaps up to meet the upper teeth
  let chew = 0;
  const crunch = () => { const a = game.audio; if (!a.ctx) return; const c = a.ctx, t = c.currentTime; const n = c.createBufferSource(); n.buffer = a.noiseBuf; const lp = c.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 900; lp.Q.value = 0.8; const g = c.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.01, t + 0.25); n.connect(lp).connect(g).connect(a.master); n.start(t, Math.random()); n.stop(t + 0.3);
    const o = c.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2); const og = c.createGain(); og.gain.setValueAtTime(0.6, t); og.gain.exponentialRampToValueAtTime(0.01, t + 0.25); o.connect(og).connect(a.master); o.start(t); o.stop(t + 0.3); };
  const setJaw = k => { jaw.position.y = k * 2.6; jaw.position.z = -k * 0.3; teeth.position.y = -k * 0.4; };
  // ======================= GAMEPLAY =======================
  const horror = new Horror(game.audio);
  const st = { on: false, faceZ: 34, t0: 0, done: false, hitCd: 0 };
  const near0 = (st, P) => clamp(1 - (st.faceZ - P.z - 4) / 22, 0, 1);
  const reset = () => { game.player.place(0, 0.3, 10, 0); st.faceZ = 34; st.t0 = game.t; blocks.forEach((b, i) => { b.position.z = -40 - i * 22 - R() * 10; }); };
  const roar = () => { const a = game.audio; if (!a.ctx) return; const c = a.ctx, t = c.currentTime; [55, 58, 82, 110].forEach((f, i) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.3, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 2.2); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + 2.4); o.connect(lp).connect(g).connect(a.master); o.start(t); o.stop(t + 2.5); }); };
  const fail = async (why) => {
    if (st.done) return; st.done = true; level.playerActive = false;
    if (why === 'face') { const cam = game.camera; await game.anim(0.5, k => { face.position.z = lerp(face.position.z, cam.position.z + 6, k); face.position.y = lerp(face.position.y, cam.position.y + 4, k); }); horror.scream(); game.player.shake = 2; }
    else game.audio.sfx('fall', 1);
    game.ui.flash('#400', 500); await game.ui.fade(true, 250);
    await game.ui.card([{ t: why === 'face' ? 'It caught you.' : 'You fell.', cls: 'big' }, { t: 'Again. Run.', cls: 'dim' }], { gap: 1100 });
    reset(); face.position.z = st.faceZ; await game.ui.fade(false, 500); roar(); st.done = false; level.playerActive = true;
  };
  const win = async () => {
    st.done = true; level.playerActive = false; horror.stop(2.5);
    const cam = game.camera, p0 = cam.position.clone();
    await game.anim(2.2, k => { cam.position.lerpVectors(p0, L, smooth(k) * 0.5); game.setFx({ dark: 0, desat: 0 }); });
    game.ui.flash('#fff', 2200); await game.ui.fade(true, 600);
    await game.ui.card([{ t: 'You made it to the light.', cls: 'big' }, { t: level.inGame ? 'Behind you, the teeth close on nothing. The light gives way, and you fall on into the dream.' : 'Behind you, the teeth close on nothing.', cls: 'dim' }], { gap: 1800 });
    level.onWin && level.onWin();
  };
  level.update = (dt, t) => {
    ash.userData.update(dt, t);
    eyes.forEach((e, i) => { e.material.emissiveIntensity = 3.5 + Math.sin(t * 7 + i) * 1.2; });
    lightG.rotation.z += dt * 0.1;
    const P = game.player.pos;
    // flying blocks: always coming down the path at you
    st.hitCd -= dt;
    blocks.forEach(b => {
      b.position.z += b.userData.speed * dt; b.children[0].rotation.x += b.userData.spin.x * dt; b.children[0].rotation.y += b.userData.spin.y * dt;
      if (b.position.z > P.z + 12) { b.position.z = P.z - 90 - R() * 90; b.position.x = (R() - 0.5) * 9; b.position.y = 0.6 + R() * 2.2; }
      if (st.on && st.hitCd <= 0 && level.playerActive) {
        const d = Math.hypot(b.position.x - P.x, b.position.y - (P.y + 0.9), b.position.z - P.z);
        if (d < b.userData.s * 0.62 + 0.45) { st.hitCd = 0.8; game.audio.sfx('hit', 1); game.player.vel.set((P.x - b.position.x) * 3, 4.5, 8); game.player.shake = 1.4; game.ui.flash('#a22', 260); }
      }
    });
    if (!st.on || st.done) { horror.update(dt, 0, false); return; }
    // the face: gaining on you, faster and faster; it's never far behind
    const el = game.t - st.t0, faceSpeed = Math.min(10.6, 6.2 + el * 0.16);
    st.faceZ = Math.min(st.faceZ - faceSpeed * dt, P.z + 30);
    chew += dt * (5 + near0(st, P) * 6); setJaw(-(0.5 + 0.5 * Math.sin(chew)) * 0.9);
    face.position.z = st.faceZ; face.position.x = damp(face.position.x, P.x * 0.5, 2, dt); face.position.y = 6 + Math.sin(t * 2.2) * 0.4; face.rotation.z = Math.sin(t * 1.3) * 0.05;
    const gap = st.faceZ - P.z, near = clamp(1 - (gap - 4) / 22, 0, 1);
    horror.update(dt, near, true);
    game.setFx({ vig: 0.35 + near * 0.8, aberr: near * 2, warp: near * 0.4, desat: 0 });
    game.player.shake = Math.max(game.player.shake, near * near * 0.5);
    if (gap < 5.5 && level.playerActive) fail('face');
    if (P.y < -7 && level.playerActive) fail('fall');
    if (P.z < -232 && level.playerActive) win();
  };
  level.start = async () => {
    game.audio.bed(null); horror.start();
    game.player.speedMul = 1.45; game.player.place(0, 0.3, 10, 0);
    game.ui.showHud(false); game.ui.inventory([]);
    // --- intro: turn round. Something is coming up out of the dark. ---
    const cam = game.camera; level.playerActive = false;
    const camP = new V3(0, 1.7, 10), lookFace = new V3(0, 3.5, 34);
    cam.position.copy(camP); cam.lookAt(lookFace);
    face.position.set(0, -26, 34); eyes.forEach(e => e.visible = false); setJaw(0);
    await game.ui.fade(false, 600);
    game.audio.sfx('rumble', 1); game.player.shake = 0.6;
    await game.anim(2.4, k => { const e = smooth(k); face.position.y = lerp(-26, 6, e); face.rotation.x = (1 - e) * 0.5; cam.position.copy(camP); cam.lookAt(lookFace.x, lerp(-6, 3.5, e), lookFace.z); game.player.shake = 0.6 + e * 0.6; });
    await wait(300);
    eyes.forEach(e => e.visible = true); roar(); game.ui.flash('#400', 300); game.player.shake = 1.4;
    await game.anim(0.4, k => { cam.position.lerpVectors(camP, new V3(0, 1.9, 14), smooth(k)); cam.lookAt(0, 3, 34); });
    // it chews at you, three times
    for (let n = 0; n < 3; n++) {
      await game.anim(0.32, k => setJaw(-Math.sin(k * Math.PI / 2) * 1.0));
      await game.anim(0.12, k => setJaw(-1 + k)); crunch(); game.player.shake = 1.2;
      await wait(n === 2 ? 350 : 140);
    }
    await game.anim(0.5, k => setJaw(-k * 1.2)); roar();
    // whip round to face the light
    const q0 = cam.quaternion.clone(); const m = new THREE.Matrix4().lookAt(new V3(0, 1.7, 10), new V3(0, 1.4, -60), new V3(0, 1, 0)); const q1 = new THREE.Quaternion().setFromRotationMatrix(m);
    game.audio.sfx('whoosh', 1);
    await game.anim(0.45, k => { cam.position.lerpVectors(new V3(0, 1.9, 14), new V3(0, 1.7, 10), k); cam.quaternion.slerpQuaternions(q0, q1, smooth(k)); });
    game.player.place(0, 0.3, 10, 0); face.position.z = 30; st.faceZ = 30;
    game.ui.showHud(true); game.ui.lucidity(100, false);
    game.ui.card([{ t: 'RUN TOWARDS THE LIGHT', cls: 'big' }], { gap: 400, hold: true }).then(() => game.ui.hideCard());
    game.ui.objective('Run towards the light. Don\u2019t look back.', level.inGame ? 'NIGHTMARE!' : 'Nightmare');
    st.on = true; st.t0 = game.t; level.playerActive = true;
  };
  const rear = new THREE.PerspectiveCamera(55, 3, 0.1, 400);
  const frame = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;right:17px;top:14px;border:3px solid #2a1c18;border-radius:10px;box-shadow:0 0 0 2px #000,0 6px 18px #000a;pointer-events:none;z-index:12;display:none'; document.body.append(d); return d; })();
  level.afterRender = (g) => {
    if (!st.on) return;
    const r = g.renderer, W = innerWidth, H = innerHeight, w = Math.round(Math.min(W * 0.34, 440)), h = Math.round(w / 3), x = W - w - 20, y = H - h - 17;
    rear.aspect = w / h; rear.updateProjectionMatrix();
    rear.position.copy(g.camera.position); rear.position.y += 0.15;
    rear.lookAt(rear.position.x, rear.position.y + 0.5, rear.position.z + 10);
    r.setScissorTest(true); r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.render(scene, rear);
    r.setScissorTest(false); r.setViewport(0, 0, W, H);
    frame.style.display = 'block'; frame.style.width = w + 'px'; frame.style.height = h + 'px';
  };
  level.exit = () => { horror.stop(0.5); game.player.speedMul = 1; frame.remove(); };
  level.face = face;
  return level;
}
