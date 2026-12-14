// Procedural audio: ambience beds, drones, and sfx. No asset files needed.
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.8; this.beds = {}; this.cur = null; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.vol;
    this.comp = ctx.createDynamicsCompressor();
    this.master.connect(this.comp).connect(ctx.destination);
    // reverb send
    this.verb = ctx.createConvolver(); this.verb.buffer = this.impulse(3.2, 2.2);
    this.verbGain = ctx.createGain(); this.verbGain.gain.value = 0.35;
    this.verb.connect(this.verbGain).connect(this.master);
    // underwater-ish filter on everything (for dream transitions)
    this.noiseBuf = this.makeNoise(4);
    this.heart = { gain: 0, next: 0 };
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  impulse(sec, decay) {
    const ctx = this.ctx, n = ctx.sampleRate * sec, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }
  makeNoise(sec) {
    const ctx = this.ctx, n = ctx.sampleRate * sec, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.5 + last * 3; }
    return b;
  }
  noise(dest, { type = 'lowpass', freq = 800, q = 0.7, gain = 0.2 } = {}) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    s.connect(f).connect(g).connect(dest); s.start();
    return { s, f, g };
  }
  osc(dest, type, freq, gain, detune = 0) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
    const g = ctx.createGain(); g.gain.value = gain; o.connect(g).connect(dest); o.start(); return { o, g };
  }
  lfo(param, rate, depth) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.frequency.value = rate; const g = ctx.createGain(); g.gain.value = depth;
    o.connect(g).connect(param); o.start(); return o;
  }

  // ---- ambience beds ----
  bed(name) {
    if (!this.ctx) return;
    if (this.cur === name) return;
    const ctx = this.ctx, now = ctx.currentTime;
    if (this.cur && this.beds[this.cur]) {
      const old = this.beds[this.cur]; old.out.gain.cancelScheduledValues(now);
      old.out.gain.setTargetAtTime(0, now, 0.8);
      setTimeout(() => { try { old.stop(); } catch (e) {} }, 5000);
      delete this.beds[this.cur];
    }
    this.cur = name;
    if (!name) return;
    const out = ctx.createGain(); out.gain.value = 0; out.connect(this.master);
    const wet = ctx.createGain(); wet.gain.value = 0.5; out.connect(wet).connect(this.verb);
    const nodes = [], timers = [];
    const add = n => (nodes.push(n), n);
    if (name === 'day' || name === 'day2') {
      const w = add(this.noise(out, { freq: 380, gain: 0.16 })); this.lfo(w.g.gain, 0.07, 0.08);
      const l = add(this.noise(out, { type: 'bandpass', freq: 520, q: 1.2, gain: 0.05 })); this.lfo(l.g.gain, 0.35, 0.04);
      const chirp = () => {
        const t = ctx.currentTime; const n = 2 + Math.floor(Math.random() * 4); const base = 2400 + Math.random() * 2200;
        for (let i = 0; i < n; i++) {
          const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
          const st = t + i * (0.09 + Math.random() * 0.05);
          o.frequency.setValueAtTime(base, st); o.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.7), st + 0.07);
          g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.03, st + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.09);
          const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
          if (p) { p.pan.value = Math.random() * 1.6 - 0.8; o.connect(g).connect(p).connect(out); } else o.connect(g).connect(out);
          o.start(st); o.stop(st + 0.12);
        }
        timers.push(setTimeout(chirp, 1500 + Math.random() * 4500));
      };
      chirp();
      // soft warm pad
      [196, 247, 294].forEach((f, i) => { const o = add(this.osc(out, 'sine', f, 0.012)); this.lfo(o.g.gain, 0.05 + i * 0.03, 0.008); });
    } else if (name === 'night') {
      const w = add(this.noise(out, { freq: 260, gain: 0.13 })); this.lfo(w.g.gain, 0.05, 0.06);
      const l = add(this.noise(out, { type: 'bandpass', freq: 420, q: 1.4, gain: 0.04 })); this.lfo(l.g.gain, 0.3, 0.03);
      const crick = add(this.osc(out, 'square', 4300, 0)); const cg = crick.g.gain;
      const pulse = () => { const t = ctx.currentTime; for (let i = 0; i < 3; i++) { const s = t + i * 0.06; cg.setValueAtTime(0.0035, s); cg.setValueAtTime(0, s + 0.03); } timers.push(setTimeout(pulse, 700 + Math.random() * 900)); };
      pulse();
      [110, 165, 220].forEach((f, i) => { const o = add(this.osc(out, 'sine', f, 0.01)); this.lfo(o.g.gain, 0.04 + i * 0.02, 0.008); });
    } else if (name === 'storm') {
      const r = add(this.noise(out, { type: 'highpass', freq: 900, gain: 0.25 })); this.lfo(r.g.gain, 0.2, 0.08);
      const w = add(this.noise(out, { freq: 300, gain: 0.3 })); this.lfo(w.f.frequency, 0.13, 160);
      [55, 82.4].forEach(f => add(this.osc(out, 'sawtooth', f, 0.012)));
    } else if (name === 'bread') {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(out); this.lfo(lp.frequency, 0.06, 400);
      [130.8, 164.8, 196, 261.6, 329.6].forEach((f, i) => { add(this.osc(lp, 'sawtooth', f, 0.012, -6)); add(this.osc(lp, 'triangle', f, 0.018, 7)); });
      const w = add(this.noise(out, { freq: 600, gain: 0.07 })); this.lfo(w.g.gain, 0.1, 0.04);
      // distant creaks
      const creak = () => { this.sfx('creak', 0.4); timers.push(setTimeout(creak, 3500 + Math.random() * 6000)); }; timers.push(setTimeout(creak, 3000));
    } else if (name === 'cathedral') {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.connect(out); this.lfo(lp.frequency, 0.04, 250);
      [73.4, 110, 146.8, 174.6, 220].forEach((f, i) => { add(this.osc(lp, 'sawtooth', f, 0.012, i * 3)); add(this.osc(lp, 'sine', f * 2, 0.012)); });
      const water = add(this.noise(out, { type: 'bandpass', freq: 380, q: 0.8, gain: 0.09 })); this.lfo(water.g.gain, 0.25, 0.05);
      const drip = () => { this.sfx('drip', 0.6); timers.push(setTimeout(drip, 800 + Math.random() * 2500)); }; drip();
    } else if (name === 'tunnel') {
      const w = add(this.noise(out, { type: 'bandpass', freq: 500, q: 0.6, gain: 0.25 })); this.tunnelFilter = w.f;
      [55, 82.5, 110, 164.8].forEach(f => add(this.osc(out, 'sine', f, 0.03)));
      const sh = add(this.osc(out, 'sine', 880, 0.008)); this.lfo(sh.o.frequency, 0.3, 300);
    } else if (name === 'clock') {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(out);
      [98, 146.8, 196, 246.9].forEach(f => add(this.osc(lp, 'triangle', f, 0.014)));
      const tick = () => { const t = ctx.currentTime; [0, 0.5].forEach((d, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = i ? 1700 : 2100; g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(0.05, t + d + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.04); o.connect(g).connect(out); o.start(t + d); o.stop(t + d + 0.06); }); timers.push(setTimeout(tick, 1000)); };
      tick();
      const gr = add(this.noise(out, { type: 'bandpass', freq: 220, q: 2, gain: 0.05 })); this.lfo(gr.g.gain, 0.5, 0.03);
    } else if (name === 'house') {
      [261.6, 329.6, 392, 523.3].forEach((f, i) => { const o = add(this.osc(out, 'sine', f, 0.012)); this.lfo(o.g.gain, 0.06 + i * 0.03, 0.009); });
      add(this.noise(out, { freq: 300, gain: 0.03 }));
    } else if (name === 'void') {
      [65.4, 98, 130.8, 196].forEach((f, i) => { const o = add(this.osc(out, 'sine', f, 0.02)); this.lfo(o.g.gain, 0.05 + i * 0.02, 0.015); });
      add(this.noise(out, { freq: 200, gain: 0.05 }));
    } else if (name === 'title') {
      [98, 146.8, 196, 233, 293.7].forEach((f, i) => { const o = add(this.osc(out, 'sine', f, 0.014)); this.lfo(o.g.gain, 0.03 + i * 0.017, 0.01); });
      add(this.noise(out, { freq: 250, gain: 0.05 }));
    }
    out.gain.setTargetAtTime(1, now, 1.2);
    this.beds[name] = { out, stop: () => { nodes.forEach(n => { try { (n.s || n.o).stop(); } catch (e) {} }); timers.forEach(clearTimeout); out.disconnect(); } };
  }

  // heartbeat intensity 0..1 (thief proximity)
  heartbeat(level, t) {
    if (!this.ctx) return;
    if (level < 0.05) return;
    const now = this.ctx.currentTime;
    if (now < this.heart.next) return;
    const rate = 1.1 - level * 0.6;
    this.heart.next = now + rate;
    this.thump(0.35 * level, now); this.thump(0.22 * level, now + 0.18);
  }
  thump(g0, at) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(70, at); o.frequency.exponentialRampToValueAtTime(38, at + 0.15);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(g0, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
    o.connect(g).connect(this.master); o.start(at); o.stop(at + 0.3);
  }

  // one-shot effects
  sfx(name, v = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const env = (g, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
    const nz = (freq, type, q, peak, a, d, to = this.master) => {
      const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); env(g, a, peak * v, d); s.connect(f).connect(g).connect(to);
      s.start(t, Math.random() * 3); s.stop(t + a + d + 0.05); return f;
    };
    const tone = (type, f0, f1, peak, a, d, to = this.master) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + a + d); env(g, a, peak * v, d); o.connect(g).connect(to); o.start(t); o.stop(t + a + d + 0.05); return o;
    };
    switch (name) {
      case 'step': nz(500 + Math.random() * 300, 'lowpass', 1, 0.16, 0.005, 0.09); break;
      case 'stepWood': nz(900 + Math.random() * 300, 'bandpass', 2, 0.18, 0.004, 0.08); tone('sine', 180, 120, 0.04, 0.003, 0.06); break;
      case 'stepSoft': nz(350, 'lowpass', 0.8, 0.14, 0.01, 0.12); break;
      case 'splash': nz(1400, 'bandpass', 0.8, 0.22, 0.01, 0.25); nz(400, 'lowpass', 1, 0.15, 0.02, 0.3); break;
      case 'jump': nz(700, 'lowpass', 1, 0.08, 0.01, 0.1); break;
      case 'land': nz(260, 'lowpass', 1, 0.3, 0.005, 0.18); break;
      case 'crumble': for (let i = 0; i < 4; i++) setTimeout(() => nz(900 + Math.random() * 1500, 'bandpass', 3, 0.15, 0.003, 0.06), i * 50 + Math.random() * 40); nz(200, 'lowpass', 1, 0.25, 0.02, 0.4); break;
      case 'creak': { const o = tone('sawtooth', 90 + Math.random() * 40, 60, 0.03, 0.3, 0.9); const f = ctx.createBiquadFilter(); break; }
      case 'drip': tone('sine', 1200 + Math.random() * 900, 400, 0.03, 0.002, 0.18, this.verb); break;
      case 'chime': [1, 2.01, 3.03].forEach((m, i) => tone('sine', 660 * m, 0, 0.08 / (i + 1), 0.005, 1.6 / (i + 1), i ? this.verb : this.master)); break;
      case 'pickup': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone('sine', f, 0, 0.09, 0.005, 0.9, this.verb), i * 90)); break;
      case 'mote': tone('sine', 1500 + Math.random() * 500, 0, 0.05, 0.004, 0.4, this.verb); break;
      case 'whoosh': nz(400, 'bandpass', 0.7, 0.35, 0.4, 1.2); break;
      case 'ignite': nz(2500, 'highpass', 0.7, 0.2, 0.05, 0.6); nz(200, 'lowpass', 1, 0.3, 0.02, 0.8); tone('sine', 220, 110, 0.06, 0.02, 1.2, this.verb); break;
      case 'hit': tone('sawtooth', 110, 40, 0.3, 0.01, 0.6); nz(300, 'lowpass', 1, 0.4, 0.01, 0.6); break;
      case 'gasp': nz(1800, 'bandpass', 1.5, 0.35, 0.08, 0.5); break;
      case 'sting': [55, 58.3, 82.4, 116.5, 164.8].forEach((f, i) => tone('sawtooth', f, f * 0.98, 0.06, 0.05, 4.5, this.verb)); tone('sine', 40, 28, 0.6, 0.02, 3); break;
      case 'bell': [1, 2.0, 2.4, 3.0, 4.1, 5.4].forEach((m, i) => tone('sine', 196 * m, 0, 0.18 / (i + 1), 0.004, 7 / (1 + i * 0.4), this.verb)); tone('sine', 196, 0, 0.15, 0.004, 6); break;
      case 'breathIn': nz(1100, 'bandpass', 0.9, 0.12, 1.2, 0.4); break;
      case 'breathOut': nz(700, 'bandpass', 0.9, 0.1, 0.2, 1.6); break;
      case 'rumble': nz(90, 'lowpass', 1, 0.6, 0.3, 2.5); break;
      case 'fall': tone('sawtooth', 70, 40, 0.15, 0.5, 2.5); nz(300, 'lowpass', 1, 0.4, 1, 2); break;
      case 'thunder': nz(120, 'lowpass', 1, 0.9, 0.02, 3.5); nz(900, 'lowpass', 1, 0.3, 0.005, 0.8); break;
      case 'door': tone('sawtooth', 70, 45, 0.12, 0.05, 1.4); nz(180, 'lowpass', 1, 0.35, 0.05, 1.2); break;
      case 'shadow': nz(240, 'bandpass', 2, 0.25, 0.3, 1.2, this.verb); tone('sine', 98, 92, 0.06, 0.3, 1.2); break;
      case 'ui': tone('sine', 880, 0, 0.04, 0.003, 0.15); break;
    }
  }
}
