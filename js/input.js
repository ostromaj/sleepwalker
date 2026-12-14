// Keyboard + mouse (pointer lock) input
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
    canvas.addEventListener('click', () => { if (this.wantLock && !this.locked) this.lock(); });
  }
  lock() {
    try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  held(...codes) { return codes.some(c => this.down.has(c)); }
  hit(...codes) { return codes.some(c => this.pressed.has(c)); }
  axis() {
    const f = (this.held('KeyW', 'ArrowUp') ? 1 : 0) - (this.held('KeyS', 'ArrowDown') ? 1 : 0);
    const s = (this.held('KeyD', 'ArrowRight') ? 1 : 0) - (this.held('KeyA', 'ArrowLeft') ? 1 : 0);
    return { f, s };
  }
  endFrame() { this.pressed.clear(); this.mdx = 0; this.mdy = 0; }
}
