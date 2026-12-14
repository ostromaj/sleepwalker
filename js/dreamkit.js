// Shared dream mechanics: lucidity, motes, crumbling/moving platforms, checkpoints, the Thief, the falling intro.
import * as THREE from 'three';
import { V3, mesh, glow, clamp, smooth, lerp, damp, wait, rng } from './util.js';
import { makeThief, insomniacLook } from './models.js';

export function dreamKit(game, level) {
  const scene = level.scene;
  const K = {
    motes: [], crumbles: [], movers: [], checkpoints: [], cp: null, thieves: [], failing: false, drain: 0.7, built: [],
  };
  level.colliders = level.colliders || [];
  level.interactables = level.interactables || [];

  K.addCollider = (m, extra = {}) => {
    m.updateWorldMatrix(true, true);
    const b = new THREE.Box3().setFromObject(m);
    const c = { min: b.min.clone(), max: b.max.clone(), active: true, mesh: m, ...extra };
    level.colliders.push(c); return c;
  };
  K.box = (min, max, extra = {}) => { const c = { min: new V3(...min), max: new V3(...max), active: true, ...extra }; level.colliders.push(c); return c; };

  // ---- motes (restore lucidity) ----
  const moteGeo = new THREE.IcosahedronGeometry(0.18, 1);
  K.mote = (x, y, z, color = 0xdfe6ff) => {
    const m = mesh(moteGeo, glow(color, 4), x, y, z, false);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(1.2); m.add(halo);
    m.userData.base = y; scene.add(m); K.motes.push(m); return m;
  };
  // ---- crumbling platform ----
  K.crumble = (m, delay = 0.55) => {
    const c = K.addCollider(m);
    const st = { t: -1, fall: 0, home: m.position.clone(), rot: m.rotation.clone(), down: false };
    c.onStand = () => { if (st.t < 0 && !st.down) { st.t = delay; game.audio.sfx('creak', 0.6); } };
    const cr = { m, c, st, delay };
    K.crumbles.push(cr); return cr;
  };
  K.resetCrumbles = () => K.crumbles.forEach(({ m, c, st }) => { st.t = -1; st.fall = 0; st.down = false; m.position.copy(st.home); m.rotation.copy(st.rot); m.visible = true; c.active = true; });
  // ---- moving platform: fn(t) -> offset V3 ----
  K.mover = (m, fn) => {
    const c = K.addCollider(m); const home = m.position.clone(); const last = new V3().copy(home);
    c.delta = new V3();
    K.movers.push({ m, c, fn, home, last }); return c;
  };
  // ---- spinning platform (rides you around its center) ----
  K.spinners = [];
  K.spinner = (m, x, z, r, top, w) => { const c = { cyl: true, x, z, r, y0: top - 1.2, y1: top, active: true }; level.colliders.push(c); const sp = { m, c, w }; K.spinners.push(sp); return sp; };
  // ---- sweeping beam hazard ----
  K.sweepers = [];
  K.sweeper = (pivot, len, y, w, width = 0.6, onHit) => { const s2 = { pivot, len, y, w, width, a: 0, onHit, cool: 0 }; K.sweepers.push(s2); return s2; };
  // ---- checkpoints ----
  K.checkpoint = (pos, yaw, r = 3, extra = {}) => { const cp = { pos: new V3(...pos), yaw, r, reached: false, ...extra }; K.checkpoints.push(cp); return cp; };
  K.setCP = cp => { K.cp = cp; };

  // ---- the Thief ----
  K.thief = (opts = {}) => {
    const look = insomniacLook(game.gender);
    const m = makeThief(look); m.visible = false; scene.add(m);
    const light = new THREE.PointLight(0x8a6cff, 0, 9); light.position.set(0, 2.2, 1.6); m.add(light);
    const T = { m, light, state: 'hidden', speed: opts.speed || 4.6, reach: 1.15, menace: 0, fly: opts.fly !== false, path: null, ...opts };
    K.thieves.push(T); return T;
  };
  K.thiefAppear = (T, pos) => { T.m.position.copy(pos); T.m.visible = true; T.m.scale.setScalar(0.01); T.appear = 0; game.audio.sfx('shadow', 1); };

  // ---- failing / respawning ----
  K.fail = async (msg) => {
    if (K.failing) return;
    // grandma's lucky coin saves you, once
    if (game.flags.coin && !game.flags.coinUsed && level.luckSpot) {
      game.flags.coinUsed = true; K.failing = true;
      const P = game.player; const sp = level.luckSpot();
      game.audio.sfx('chime', 1); game.ui.flash('#ffe9b0', 900);
      P.place(sp.x, sp.y, sp.z, P.yaw); game.lucidity = Math.max(game.lucidity, 60);
      game.ui.whisper('Your hand closes around the old silver dollar in your pocket. …Lucky. She always was.', '', 5);
      setTimeout(() => { K.failing = false; }, 400);
      return;
    }
    K.failing = true;
    const P = game.player; P.frozen = true;
    game.audio.sfx('gasp', 1); game.ui.flash('#ffffff', 900);
    game.setFx({ warp: 1.2, aberr: 2 });
    game.ui.whisper(msg || 'You jolt, almost awake… and sink back in.', '', 2.6);
    await game.ui.fade(true, 600);
    const cp = K.cp;
    P.place(cp.pos.x, cp.pos.y, cp.pos.z, cp.yaw);
    game.lucidity = Math.max(game.lucidity, 70);
    K.thieves.forEach(T => { T.m.visible = false; T.state = T.homeState || 'hidden'; T.menace = 0; });
    K.resetCrumbles();
    level.onRespawn && level.onRespawn(cp);
    game.setFx({ warp: 0, aberr: 0 });
    await wait(250);
    await game.ui.fade(false, 700);
    P.frozen = false; K.failing = false;
  };

  // ---- assembling intro: pieces fly into place while you fall ----
  K.assemble = async (spawn, yaw, height = 60, dur = 4.2) => {
    const R = rng(5);
    const pieces = [];
    scene.children.forEach(o => { if (o.userData.noAssemble || o.isLight || o === level.sky || o.isPoints) return; if (!o.isMesh && !o.isGroup) return; pieces.push({ o, p: o.position.clone(), r: o.rotation.clone(), off: new V3((R() - 0.5) * 40, -30 - R() * 60, (R() - 0.5) * 40), spin: new V3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(4), delay: R() * 0.45 }); });
    const P = game.player; const cam = game.camera;
    const top = spawn.clone().add(new V3(0, height, 0));
    level.playerActive = false;
    const place = k => pieces.forEach(pc => {
      const e = smooth(clamp((k - pc.delay) / (1 - pc.delay), 0, 1));
      pc.o.position.copy(pc.p).addScaledVector(pc.off, 1 - e);
      pc.o.rotation.set(pc.r.x + pc.spin.x * (1 - e), pc.r.y + pc.spin.y * (1 - e), pc.r.z + pc.spin.z * (1 - e));
    });
    place(0);
    cam.rotation.order = 'YXZ';
    await game.anim(dur, (k) => {
      place(k);
      const e = 1 - Math.pow(1 - k, 2.2);
      cam.position.lerpVectors(top, spawn.clone().add(new V3(0, P.eye, 0)), e);
      cam.rotation.set(lerp(-1.45, 0, smooth(clamp((k - 0.25) / 0.7, 0, 1))), yaw + (1 - k) * 1.5, (1 - k) * 0.6);
      game.setFx({ warp: 0.6 * (1 - k), aberr: 1.5 * (1 - k) });
    });
    pieces.forEach(pc => { pc.o.position.copy(pc.p); pc.o.rotation.copy(pc.r); });
    level.colliders.forEach(c => { if (c.mesh && !c.dynamic) { const b = new THREE.Box3().setFromObject(c.mesh); c.min.copy(b.min); c.max.copy(b.max); } });
    P.place(spawn.x, spawn.y, spawn.z, yaw);
    game.audio.sfx('land', 1); P.shake = 0.8;
    level.playerActive = true;
  };

  // ---- per-frame ----
  K.update = (dt, t) => {
    const P = game.player;
    const live = level.playerActive && !game.ui.busy && !K.failing;
    K.spinners.forEach(sp => {
      const da = sp.w * dt * (level.spinMul || 1); sp.m.rotation.y += da;
      if (live && P.onGround && P.ground === sp.c) {
        const dx = P.pos.x - sp.c.x, dz = P.pos.z - sp.c.z, cs = Math.cos(da), sn = Math.sin(da);
        P.pos.x = sp.c.x + dx * cs + dz * sn; P.pos.z = sp.c.z - dx * sn + dz * cs; P.yaw += da;
      }
    });
    K.sweepers.forEach(sw => {
      sw.a += sw.w * dt * (level.spinMul || 1); sw.pivot.rotation.y = sw.a; sw.cool -= dt;
      if (!live || sw.cool > 0) return;
      if (P.pos.y > sw.y + 0.35 || P.pos.y + P.h < sw.y - 0.35) return;
      const dx = P.pos.x - sw.pivot.position.x, dz = P.pos.z - sw.pivot.position.z, d = Math.hypot(dx, dz);
      if (d > sw.len) return;
      const ax = Math.sin(sw.a), az = Math.cos(sw.a); const perp = Math.abs(dx * az - dz * ax), along = dx * ax + dz * az;
      if (along > 0 && perp < sw.width) { sw.cool = 1.2; sw.onHit && sw.onHit(dx / (d || 1), dz / (d || 1)); }
    });
    // motes
    for (let i = K.motes.length - 1; i >= 0; i--) {
      const m = K.motes[i]; m.position.y = m.userData.base + Math.sin(t * 2 + i) * 0.15; m.rotation.y += dt * 2;
      if (level.playerActive && m.position.distanceTo(new V3(P.pos.x, P.pos.y + 1, P.pos.z)) < 1.3) {
        game.lucidity = Math.min(100, game.lucidity + 22); game.audio.sfx('mote', 1);
        scene.remove(m); K.motes.splice(i, 1);
      }
    }
    // crumbles
    K.crumbles.forEach(({ m, c, st }) => {
      if (st.t >= 0 && !st.down) {
        st.t -= dt; m.position.x = st.home.x + (Math.random() - 0.5) * 0.08; m.position.z = st.home.z + (Math.random() - 0.5) * 0.08;
        if (st.t < 0) { st.down = true; c.active = false; game.audio.sfx('crumble', 0.8); st.fall = 0; st.back = 6; }
      } else if (st.down) {
        st.fall += dt * 14; m.position.y -= st.fall * dt; m.rotation.x += dt * 0.8; m.rotation.z += dt * 0.5;
        st.back -= dt;
        if (st.back < 0) { st.down = false; st.t = -1; m.position.copy(st.home); m.rotation.copy(st.rot); c.active = true; }
      }
    });
    // movers
    K.movers.forEach(mv => {
      const off = mv.fn(t);
      const np = mv.home.clone().add(off);
      mv.c.delta.subVectors(np, mv.m.position);
      mv.m.position.copy(np);
      mv.c.min.add(mv.c.delta); mv.c.max.add(mv.c.delta);
    });
    // checkpoints
    for (const cp of K.checkpoints) {
      if (cp.reached) continue;
      if (Math.hypot(P.pos.x - cp.pos.x, P.pos.z - cp.pos.z) < cp.r && Math.abs(P.pos.y - cp.pos.y) < 2.5) {
        cp.reached = true; K.cp = cp; game.audio.sfx('chime', 0.5); cp.onReach && cp.onReach();
      }
    }
    // lucidity
    if (level.playerActive && !game.ui.busy && !K.failing && level.drainOn !== false) {
      const sprint = P.sprinting ? 1.9 : 1;
      game.lucidity -= dt * K.drain * sprint * (level.drainMul ? level.drainMul() : 1);
      game.lucidity = Math.min(100, game.lucidity);
      if (game.lucidity <= 0) { game.lucidity = 0; K.fail('Your lucidity slips. The dream almost lets go of you…'); }
    }
    const L = game.lucidity;
    game.setFx({ desat: L < 35 ? (35 - L) / 50 : 0, warp: K.failing ? 1 : (L < 25 ? (25 - L) / 60 : 0), vig: 0.25 + (L < 40 ? (40 - L) / 50 : 0) });
    game.ui.lucidity(L, level.playerActive);
    // thieves
    let close = 0;
    K.thieves.forEach(T => {
      if (!T.m.visible) return;
      if (T.appear !== undefined && T.appear < 1) { T.appear = Math.min(1, T.appear + dt * 1.5); T.m.scale.setScalar(smooth(T.appear)); }
      const tp = new V3(P.pos.x, P.pos.y, P.pos.z);
      const d = T.m.position.distanceTo(tp);
      close = Math.max(close, clamp(1 - d / 14, 0, 1));
      T.m.lookAt(tp.x, T.m.position.y, tp.z);
      if (T.delay > 0) { T.delay -= dt; if (T.rise !== undefined) T.m.position.y = damp(T.m.position.y, T.rise, 4, dt); T.menace = damp(T.menace, 1, 4, dt); }
      else if (T.state === 'chase' && level.playerActive && !K.failing) {
        const dir = tp.clone().sub(T.m.position); const dist = dir.length(); dir.normalize();
        let sp = T.speed * (T.rubber && dist > T.rubber ? 1 + (dist - T.rubber) * 0.25 : 1);
        T.m.position.addScaledVector(dir, sp * dt);
        if (!T.fly) T.m.position.y = P.pos.y;
        T.menace = damp(T.menace, 1, 3, dt);
        if (dist < T.reach) { game.audio.sfx('hit', 1); K.fail(T.caughtMsg || 'It catches you. Cold hands. Then nothing.'); }
      } else T.menace = damp(T.menace, 0.2, 2, dt);
      T.light.intensity = 2 + T.menace * 3;
      T.m.userData.update(dt, t, T.menace);
    });
    game.audio.heartbeat(close, t);
    if (close > 0.5) game.setFx({ aberr: (close - 0.5) * 1.6 });
  };
  return K;
}
