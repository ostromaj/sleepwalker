// Keyboard + mouse (pointer lock) input, plus on-screen controls on phones and tablets
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.mdx = 0; this.mdy = 0;
    this.locked = false;
    this.wantLock = false;
    this.sens = 1; this.invertY = false;
    this.onUnlock = null;
    addEventListener('keydown', e => {
      const k = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
      if (!this.down.has(k)) this.pressed.add(k);
      this.down.add(k);
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    addEventListener('mousemove', e => {
      if (!this.locked) { if (this.wantLock && (e.buttons & 1)) { this.mdx += e.movementX; this.mdy += e.movementY; } return; }
      // ignore giant spikes some browsers emit on lock
      if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
      this.mdx += e.movementX; this.mdy += e.movementY;
    });
    addEventListener('mousedown', e => { if (e.button === 0) this.pressed.add('Click'); });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      if (was && !this.locked && this.onUnlock) this.onUnlock();
    });
    canvas.addEventListener('click', () => { if (this.wantLock && !this.locked && !this.touch) this.lock(); });
    this.joy = { x: 0, y: 0, on: false };
    this.touch = false;
    const coarse = matchMedia && matchMedia('(pointer: coarse)').matches;
    if (coarse || /[?&]touch\b/.test(location.search)) this.setupTouch();
    else addEventListener('touchstart', () => { if (!this.touch) this.setupTouch(); }, { once: true, passive: true });
  }
  // on-screen controls: a move stick on the left, drag anywhere else to look, and buttons for the keys
  setupTouch() {
    if (this.touch) return; this.touch = true;
    document.body.classList.add('touch');
    const st = document.createElement('style');
    st.textContent = `
      #tc { position: fixed; inset: 0; z-index: 30; pointer-events: none; user-select: none; -webkit-user-select: none; }
      #tc.hide { display: none; }
      #tc .stick { position: absolute; left: 22px; bottom: 22px; width: 132px; height: 132px; border-radius: 50%; background: rgba(255,255,255,.08); border: 1.5px solid rgba(255,255,255,.28); pointer-events: auto; touch-action: none; }
      #tc .nub { position: absolute; left: 41px; top: 41px; width: 50px; height: 50px; border-radius: 50%; background: rgba(255,255,255,.35); }
      #tc .look { position: absolute; left: 0; top: 0; right: 0; bottom: 0; pointer-events: auto; touch-action: none; }
      #tc .btns { position: absolute; right: 18px; bottom: 18px; display: grid; grid-template-columns: repeat(2, 64px); gap: 10px; pointer-events: auto; }
      #tc .top { position: absolute; right: 14px; top: 14px; display: flex; gap: 8px; pointer-events: auto; }
      #tc button { width: 64px; height: 64px; border-radius: 50%; border: 1.5px solid rgba(255,255,255,.35); background: rgba(20,22,34,.45); color: #fff; font: 600 13px system-ui, sans-serif; touch-action: none; }
      #tc .top button { width: 46px; height: 46px; border-radius: 12px; font-size: 12px; }
      #tc button.on { background: rgba(255,255,255,.35); }
      body.touch { touch-action: none; overscroll-behavior: none; }
    `;
    document.head.appendChild(st);
    const root = document.createElement('div'); root.id = 'tc';
    root.innerHTML = `<div class="look"></div><div class="stick"><div class="nub"></div></div>
      <div class="btns"><button data-k="ShiftLeft" data-toggle="1">Run</button><button data-k="Space">Jump</button><button data-k="KeyE" style="grid-column: span 2; width: 138px; border-radius: 32px">Use</button></div>
      <div class="top"><button data-k="KeyJ">Notes</button><button data-k="KeyP">Pause</button></div>`;
    document.body.appendChild(root); this.tc = root;
    const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
    root.querySelectorAll('button').forEach(b => {
      const code = b.dataset.k;
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation();
        if (b.dataset.toggle) { const on = !b.classList.contains('on'); b.classList.toggle('on', on); key(code, on); return; }
        b.classList.add('on'); key(code, true); if (code === 'KeyE') this.pressed.add('Click'); });
      const up = e => { if (b.dataset.toggle) return; b.classList.remove('on'); key(code, false); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    });
    // move stick
    const stick = root.querySelector('.stick'), nub = root.querySelector('.nub'); let sid = null, cx = 0, cy = 0;
    const moveStick = e => { const dx = e.clientX - cx, dy = e.clientY - cy, l = Math.hypot(dx, dy), m = 52, k = l > m ? m / l : 1;
      this.joy.x = dx * k / m; this.joy.y = -dy * k / m; nub.style.transform = `translate(${dx * k}px, ${dy * k}px)`; };
    stick.addEventListener('pointerdown', e => { e.preventDefault(); sid = e.pointerId; stick.setPointerCapture(sid); const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; this.joy.on = true; moveStick(e); });
    stick.addEventListener('pointermove', e => { if (e.pointerId === sid) moveStick(e); });
    const endStick = e => { if (e.pointerId !== sid) return; sid = null; this.joy.on = false; this.joy.x = this.joy.y = 0; nub.style.transform = ''; };
    stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);
    // drag to look; a short tap counts as a click (advances talk, picks things)
    const look = root.querySelector('.look'); const drags = new Map();
    look.addEventListener('pointerdown', e => { look.setPointerCapture(e.pointerId); drags.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }); });
    look.addEventListener('pointermove', e => { const d = drags.get(e.pointerId); if (!d) return; this.mdx += (e.clientX - d.x) * 1.6; this.mdy += (e.clientY - d.y) * 1.6; d.x = e.clientX; d.y = e.clientY; });
    const endLook = e => { const d = drags.get(e.pointerId); if (!d) return; drags.delete(e.pointerId);
      if (performance.now() - d.t < 260 && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 12) { this.pressed.add('Click'); const el = document.elementsFromPoint(e.clientX, e.clientY).find(x => x !== look && !root.contains(x)); if (el && el !== this.canvas) el.click(); } };
    look.addEventListener('pointerup', endLook); look.addEventListener('pointercancel', endLook);
    // the controls step aside while menus are open
    this.showTouch = on => root.classList.toggle('hide', !on);
  }
  lock() {
    try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  held(...codes) { return codes.some(c => this.down.has(c)); }
  hit(...codes) { return codes.some(c => this.pressed.has(c)); }
  axis() {
    let f = (this.held('KeyW', 'ArrowUp') ? 1 : 0) - (this.held('KeyS', 'ArrowDown') ? 1 : 0);
    let s = (this.held('KeyD', 'ArrowRight') ? 1 : 0) - (this.held('KeyA', 'ArrowLeft') ? 1 : 0);
    if (this.joy.on) { const dz = v => Math.abs(v) < 0.12 ? 0 : v; f = f || dz(this.joy.y); s = s || dz(this.joy.x); }
    return { f, s };
  }
  endFrame() { this.pressed.clear(); this.mdx = 0; this.mdy = 0; }
}
