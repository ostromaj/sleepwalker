import * as THREE from 'three';
import { clamp, damp } from './util.js';

const STEP = 0.5;
export class Player {
  constructor(camera) {
    this.cam = camera;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.r = 0.34; this.h = 1.7; this.eye = 1.58;
    this.onGround = false; this.ground = null;
    this.frozen = false; this.lookFrozen = false;
    this.walk = 4.2; this.run = 6.8; this.jumpV = 8.2; this.grav = 22;
    this.bob = 0; this.stepAcc = 0; this.airT = 0; this.sprinting = false;
    this.speedMul = 1;
    this.onStep = null; this.onLand = null;
    this.camOffset = new THREE.Vector3();
    this.shake = 0;
    this.jumpBuf = 0; this.mantleTo = null; this.wantMantle = false; this.land = 0; this.landV = 0; this.bobOn = true;
  }
  place(x, y, z, yaw = 0) { this.mantleTo = null; this.jumpBuf = 0; this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.syncCam(0); }
  forward() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  lookDir() { const d = new THREE.Vector3(); this.cam.getWorldDirection(d); return d; }
  update(dt, input, level) {
    if (!this.lookFrozen) {
      const s = 0.0022 * input.sens;
      this.yaw -= input.mdx * s;
      this.pitch -= input.mdy * s * (input.invertY ? -1 : 1);
      this.pitch = clamp(this.pitch, -1.45, 1.45);
    }
    let wish = new THREE.Vector3();
    this.sprinting = false;
    if (!this.frozen) {
      const a = input.axis();
      const f = this.forward(), r = new THREE.Vector3(-f.z, 0, f.x);
      wish.addScaledVector(f, a.f).addScaledVector(r, a.s);
      if (wish.lengthSq() > 1) wish.normalize();
      this.sprinting = input.held('ShiftLeft', 'ShiftRight') && a.f > 0;
      const sp = (this.sprinting ? this.run : this.walk) * this.speedMul;
      wish.multiplyScalar(sp);
      // jump buffering + coyote time: a jump pressed a moment early or a moment after leaving a ledge still counts
      if (input.hit('Space')) this.jumpBuf = 0.15; else this.jumpBuf = Math.max(0, this.jumpBuf - dt);
      if (this.jumpBuf > 0 && (this.onGround || this.airT < 0.14) && this.vel.y <= 0.5 && this.mantleTo === null) {
        this.vel.y = this.jumpV; this.onGround = false; this.airT = 1; this.jumpBuf = 0; this.jumpT = 0; this.jumping = true; level.audio && level.audio.sfx('jump');
      }
      // let go of jump early for a shorter hop
      this.jumpT = (this.jumpT || 0) + dt;
      if (!input.held('Space') && this.vel.y > 3 && this.jumping && this.jumpT > 0.12 && !this.onGround) this.vel.y = damp(this.vel.y, 3, 4, dt);
      this.wantMantle = a.f > 0.3;
    }
    const rate = this.onGround ? 12 * (level.grip ? level.grip(this.pos) : 1) : 3.5;
    this.vel.x = damp(this.vel.x, wish.x, rate, dt);
    this.vel.z = damp(this.vel.z, wish.z, rate, dt);
    this.vel.y -= this.grav * dt;
    if (this.vel.y < -40) this.vel.y = -40;

    // carry with moving platform
    if (this.onGround && this.ground && this.ground.delta) this.pos.add(this.ground.delta);

    // ledge mantle: pull yourself up over an edge you just missed
    if (this.mantleTo !== null) {
      this.vel.y = 0; this.pos.y = damp(this.pos.y, this.mantleTo + 0.02, 14, dt);
      const f = this.forward(); this.pos.addScaledVector(f, dt * 1.6);
      if (this.pos.y >= this.mantleTo - 0.03) { this.pos.y = this.mantleTo; this.mantleTo = null; this.onGround = true; this.land = 0.06; }
      this.syncCam(dt); return;
    }
    const wasGround = this.onGround, fallV = this.vel.y;
    const n = Math.ceil(dt / (1 / 120));
    const sdt = dt / n;
    for (let i = 0; i < n; i++) this.step(sdt, level, wasGround);
    if (this.onGround) { this.airT = 0; this.jumping = false; } else this.airT += dt;
    if (!wasGround && this.onGround && fallV < -6 && this.onLand) this.onLand(fallV);
    if (!wasGround && this.onGround && fallV < -3) this.landV = Math.min(0.16, -fallV * 0.012);

    // footsteps + bob
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 0.5) {
      this.bob += dt * hs * 1.9;
      this.stepAcc += dt * hs;
      if (this.stepAcc > (this.sprinting ? 2.3 : 1.9)) { this.stepAcc = 0; this.onStep && this.onStep(); }
    } else this.bob = damp(this.bob, Math.round(this.bob / Math.PI) * Math.PI, 6, dt);
    this.syncCam(dt);
  }
  step(dt, level, wasGround) {
    const p = this.pos, r = this.r;
    const ox = p.x, oz = p.z;
    p.x += this.vel.x * dt; p.z += this.vel.z * dt;
    // soft world blocks (water edges, bounds)
    if (level.blocked && level.blocked(p.x, p.z, p.y)) {
      if (!level.blocked(p.x, oz, p.y)) p.z = oz;
      else if (!level.blocked(ox, p.z, p.y)) p.x = ox;
      else { p.x = ox; p.z = oz; }
    }
    p.y += this.vel.y * dt;
    this.onGround = false; this.ground = null;
    // terrain
    if (level.groundAt) {
      const g = level.groundAt(p.x, p.z);
      if (g !== null && g !== undefined) {
        if (p.y <= g) { p.y = g; if (this.vel.y < 0) this.vel.y = 0; this.onGround = true; }
        else if (wasGround && this.vel.y <= 0 && p.y - g < 0.35) { p.y = g; this.vel.y = 0; this.onGround = true; }
      }
    }
    const cols = level.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.active) continue;
      if (c.cyl) {
        if (p.y + this.h < c.y0 || p.y > c.y1) continue;
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), rr = c.r + r;
        if (d < rr) {
          const up = c.y1 - p.y;
          if (up >= 0 && up <= STEP && this.vel.y <= 0.5) { p.y = c.y1; this.vel.y = 0; this.onGround = true; this.ground = c; continue; }
          if (!wasGround && this.wantMantle && up > STEP && up < 1.05 && this.vel.y < 4 && this.mantleTo === null && !c.noMantle) { this.mantleTo = c.y1; }
          if (d > 1e-5) { p.x = c.x + dx / d * rr; p.z = c.z + dz / d * rr; } else p.x += rr;
        }
        continue;
      }
      const mn = c.min, mx = c.max;
      if (p.x + r <= mn.x || p.x - r >= mx.x || p.z + r <= mn.z || p.z - r >= mx.z) continue;
      // snap-down onto platform we were standing on (prevents jitter on descending platforms)
      const top = mx.y;
      if (p.y + this.h <= mn.y || p.y >= top + 0.001) {
        if (wasGround && this.vel.y <= 0 && p.y > top && p.y - top < 0.12 && p.x > mn.x - r * 0.5 && p.x < mx.x + r * 0.5 && p.z > mn.z - r * 0.5 && p.z < mx.z + r * 0.5) {
          p.y = top; this.vel.y = 0; this.onGround = true; this.ground = c;
        }
        continue;
      }
      // closest point on box (xz)
      const cx = clamp(p.x, mn.x, mx.x), cz = clamp(p.z, mn.z, mx.z);
      let dx = p.x - cx, dz = p.z - cz; const d = Math.hypot(dx, dz);
      if (d >= r && d > 0) continue;
      const up = top - p.y;
      if (up <= STEP && this.vel.y <= 0.5) {
        p.y = top; this.vel.y = 0; this.onGround = true; this.ground = c;
        if (c.onStand) c.onStand(c);
        continue;
      }
      if (!wasGround && this.wantMantle && up > STEP && up < 1.05 && this.vel.y < 4 && this.mantleTo === null && !c.noMantle && (mx.x - mn.x) > 0.5 && (mx.z - mn.z) > 0.5) { this.mantleTo = top; }
      const down = p.y + this.h - mn.y;
      if (down < 0.35 && this.vel.y > 0) { p.y = mn.y - this.h; this.vel.y = 0; continue; }
      if (d > 1e-5) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      else {
        // inside: push along smallest axis
        const l = p.x - mn.x, rt = mx.x - p.x, b = p.z - mn.z, f = mx.z - p.z, m = Math.min(l, rt, b, f);
        if (m === l) p.x = mn.x - r; else if (m === rt) p.x = mx.x + r; else if (m === b) p.z = mn.z - r; else p.z = mx.z + r;
      }
    }
  }
  syncCam(dt) {
    const c = this.cam;
    const bk = this.bobOn ? 1 : 0.15;
    const by = Math.sin(this.bob * 2) * 0.045 * bk, bx = Math.cos(this.bob) * 0.03 * bk;
    // landing dip: the camera sinks a little and springs back
    this.landV = damp(this.landV, 0, 9, dt || 0); this.land = damp(this.land, this.landV, 18, dt || 0);
    this.shake = Math.max(0, this.shake - dt * 1.5);
    const sh = this.shake * this.shake;
    c.position.set(this.pos.x + bx + (Math.random() - 0.5) * sh * 0.3, this.pos.y + this.eye + by - this.land + (Math.random() - 0.5) * sh * 0.3, this.pos.z).add(this.camOffset);
    c.rotation.order = 'YXZ';
    c.rotation.set(this.pitch, this.yaw, Math.sin(this.bob) * 0.006 * bk);
  }
}
