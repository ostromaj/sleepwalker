// Procedural horror score: everything is synthesized, nothing is a recording.
// A drone that slowly sags out of tune, a music box with the wrong notes, whispers you can't quite hear,
// a thin wavering tone that gets louder when the ghost is near, a heartbeat, and a pulse when it hunts you.
export class Horror {
  constructor(audio) { this.a = audio; this.on = false; this.nodes = []; this.timers = []; }
  get ctx() { return this.a.ctx; }
  _gain(v = 0, to) { const g = this.ctx.createGain(); g.gain.value = v; g.connect(to || this.out); return g; }
  _osc(type, f, to, det = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(); this.nodes.push(o); return o; }
  _noise(to) { const s = this.ctx.createBufferSource(); s.buffer = this.a.noiseBuf; s.loop = true; s.connect(to); s.start(); this.nodes.push(s); return s; }
  _verbSend(src, amt) { if (!this.a.verb) return; const g = this.ctx.createGain(); g.gain.value = amt; src.connect(g).connect(this.a.verb); }
  start(kind = 'house') {
    if (!this.ctx || this.on) return; this.on = true;
    const ctx = this.ctx, now = ctx.currentTime;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(this.a.master); this.out.gain.linearRampToValueAtTime(1, now + 4);
    // 1) the drone: low detuned saws, beating against each other, through a breathing low-pass, slowly sagging flat
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 6; const dg = this._gain(0.16, this.out); lp.connect(dg); this._verbSend(dg, 0.4);
    this.drone = [41.2, 43.65, 61.7, 87.3].map((f, i) => this._osc(i % 2 ? 'sawtooth' : 'triangle', f, lp, (i - 1.5) * 9));
    const lfo = this._osc('sine', 0.07, (() => { const g = ctx.createGain(); g.gain.value = 140; g.connect(lp.frequency); return g; })());
    this.droneLP = lp;
    const sag = () => { if (!this.on) return; const t = ctx.currentTime; this.drone.forEach((o, i) => { o.detune.cancelScheduledValues(t); o.detune.setValueAtTime(o.detune.value, t); o.detune.linearRampToValueAtTime((i - 1.5) * 9 - 60 - Math.random() * 50, t + 14); o.detune.linearRampToValueAtTime((i - 1.5) * 9, t + 22); }); this.timers.push(setTimeout(sag, 22000)); };
    sag();
    // 2) a high glassy cluster, barely there
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2400; hp.Q.value = 18; const hg = this._gain(0.035, this.out); hp.connect(hg); this._verbSend(hg, 0.8);
    [2349, 2489, 3322].forEach((f, i) => { const o = this._osc('sine', f, hp); const v = ctx.createOscillator(); v.frequency.value = 0.13 + i * 0.07; const vg = ctx.createGain(); vg.gain.value = 18; v.connect(vg).connect(o.frequency); v.start(); this.nodes.push(v); });
    // 3) wind / room tone
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 400; wf.Q.value = 0.7; const wg = this._gain(0.05, this.out); wf.connect(wg); this._noise(wf);
    // 4) the ghost's tone: a thin wavering whistle, silent until it's close
    const gt = ctx.createBiquadFilter(); gt.type = 'bandpass'; gt.frequency.value = 1180; gt.Q.value = 9; this.ghostG = this._gain(0, this.out); gt.connect(this.ghostG); this._verbSend(this.ghostG, 0.6);
    const go = this._osc('sine', 1180, gt); const gv = ctx.createOscillator(); gv.frequency.value = 5.3; const gvg = ctx.createGain(); gvg.gain.value = 26; gv.connect(gvg).connect(go.frequency); gv.start(); this.nodes.push(gv);
    const go2 = this._osc('sine', 1245, gt); // a semitone off: it never resolves
    // 5) hunt pulse: a low staccato ostinato that gates on and off
    const pf = ctx.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 520; this.pulseG = this._gain(0, this.out); pf.connect(this.pulseG);
    const pg = ctx.createGain(); pg.gain.value = 0; pg.connect(pf); this._osc('sawtooth', 55, pg); this._osc('sawtooth', 58.27, pg);
    const gate = ctx.createOscillator(); gate.type = 'square'; gate.frequency.value = 6.5; const gg = ctx.createGain(); gg.gain.value = 0.5; gate.connect(gg).connect(pg.gain); gate.start(); this.nodes.push(gate); this.gate = gate;
    // 6) the out-of-tune music box and the whispers, at random
    const box = () => { if (!this.on) return; this.musicBox(); this.timers.push(setTimeout(box, 2400 + Math.random() * 4200)); };
    const whisper = () => { if (!this.on) return; this.whisper(); this.timers.push(setTimeout(whisper, 3500 + Math.random() * 6500)); };
    this.timers.push(setTimeout(box, 1500), setTimeout(whisper, 4000));
    // 7) a ghost choir: 'ooh' vowels, detuned, sliding apart and back, drowned in reverb
    this.choirG = this._gain(0.0, this.out); this._verbSend(this.choirG, 1.6);
    this.choirG.gain.linearRampToValueAtTime(0.05, now + 12);
    const voices = [146.8, 155.6, 220, 233.1, 311.1];
    this.choir = voices.map((f, i) => { const src = this._osc('sawtooth', f, (() => { const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 400; f1.Q.value = 5; const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 800; f2.Q.value = 7; const mg = ctx.createGain(); mg.gain.value = 0.5; f1.connect(this.choirG); f2.connect(mg).connect(this.choirG); const sp = ctx.createGain(); sp.connect(f1); sp.connect(f2); return sp; })(), (i - 2) * 7);
      const vib = ctx.createOscillator(); vib.frequency.value = 4.5 + Math.random(); const vg = ctx.createGain(); vg.gain.value = 3; vib.connect(vg).connect(src.frequency); vib.start(); this.nodes.push(vib); return src; });
    const slide = () => { if (!this.on) return; const t = ctx.currentTime; this.choir.forEach((o, i) => { o.detune.setTargetAtTime((Math.random() - 0.5) * 140, t, 4); }); this.timers.push(setTimeout(slide, 7000 + Math.random() * 5000)); }; slide();
    // 8) sub-bass pressure you feel more than hear
    this.subG = this._gain(0.12, this.out); const sub = this._osc('sine', 27.5, this.subG); const sl = ctx.createOscillator(); sl.frequency.value = 0.11; const slg = ctx.createGain(); slg.gain.value = 0.08; sl.connect(slg).connect(this.subG.gain); sl.start(); this.nodes.push(sl);
    // 9) the endless fall: a Shepard tone that keeps sinking and never lands (loud only while it hunts you)
    this.shepG = this._gain(0, this.out); this._verbSend(this.shepG, 0.5);
    this.shep = [0, 1, 2, 3, 4, 5].map(k => { const g = ctx.createGain(); g.gain.value = 0; g.connect(this.shepG); const o = this._osc('sine', 80, g); return { o, g, k }; });
    this.shepPhase = 0;
    // 10) piano strikes in the dark, and a child humming the lullaby somewhere far off
    const piano = () => { if (!this.on) return; this.pianoHit(); this.timers.push(setTimeout(piano, 9000 + Math.random() * 14000)); };
    const hum = () => { if (!this.on) return; this.childHum(); this.timers.push(setTimeout(hum, 26000 + Math.random() * 30000)); };
    this.timers.push(setTimeout(piano, 6000), setTimeout(hum, 14000));
    this.beatT = 0;
  }
  pianoHit() {
    const ctx = this.ctx, t = ctx.currentTime, notes = [[36, 37, 42], [24, 30, 31], [48, 49, 55]][Math.floor(Math.random() * 3)];
    notes.forEach(m => { const f = 27.5 * Math.pow(2, m / 12); [1, 2.01, 3.03].forEach((h, i) => { const o = ctx.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f * h; const g = ctx.createGain(); g.gain.setValueAtTime(0.18 / (i + 1), t); g.gain.exponentialRampToValueAtTime(0.0005, t + 4.5); o.connect(g).connect(this.out); this._verbSend(g, 1.4); o.start(t); o.stop(t + 4.6); }); });
  }
  LULLABY = [[64, 1], [67, 1], [69, 2], [67, 1], [64, 1], [62, 2], [60, 1], [62, 1], [64, 1], [63, 1], [62, 3]];
  childHum(vol = 0.05) {
    const ctx = this.ctx; let t = ctx.currentTime;
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 500; f1.Q.value = 4; const g = ctx.createGain(); g.gain.value = vol; const pan = ctx.createStereoPanner(); pan.pan.value = (Math.random() - 0.5) * 1.6;
    f1.connect(g).connect(pan).connect(this.out); this._verbSend(pan, 2.0);
    const o = ctx.createOscillator(); o.type = 'triangle'; const v = ctx.createOscillator(); v.frequency.value = 5.5; const vg = ctx.createGain(); vg.gain.value = 6; v.connect(vg).connect(o.frequency); o.connect(f1);
    const amp = ctx.createGain(); amp.gain.value = 0; o.disconnect(); o.connect(amp).connect(f1);
    this.LULLABY.slice(0, 7).forEach(([m, d]) => { const f = 440 * Math.pow(2, (m + 12 - 69) / 12) * (1 + (Math.random() - 0.5) * 0.02); o.frequency.setTargetAtTime(f, t, 0.04); amp.gain.setTargetAtTime(1, t, 0.05); amp.gain.setTargetAtTime(0.2, t + d * 0.42 - 0.08, 0.05); t += d * 0.45; });
    amp.gain.setTargetAtTime(0, t, 0.2); o.start(); v.start(); o.stop(t + 1); v.stop(t + 1);
  }
  // the music box lullaby that winds down: slower and slower, flatter and flatter
  lullaby(vol = 0.12, pan = -0.8) {
    const ctx = this.ctx; let t = ctx.currentTime + 0.1, tempo = 0.32, det = 0;
    const out = ctx.createGain(); out.gain.value = vol; const p = ctx.createStereoPanner(); p.pan.value = pan; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; // muffled: it's through the wall
    out.connect(lp).connect(p).connect(this.a.master); this._verbSend(p, 0.9);
    const seq = this.LULLABY.concat(this.LULLABY);
    seq.forEach(([m, d], i) => { const f = 440 * Math.pow(2, (m + 12 - 69) / 12) * Math.pow(2, det / 1200);
      [1, 2.76, 5.4].forEach((h, k) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * h; const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5 / (k + 1), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + 1.6); o.connect(g).connect(out); o.start(t); o.stop(t + 1.7); });
      t += d * tempo; tempo *= 1.07; det -= 9 + i * 1.5; });
    return (t - ctx.currentTime) * 1000;
  }
  knock(loud = 0.6, pan = 0) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.08);
    const g = ctx.createGain(); g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    const n = ctx.createBufferSource(); n.buffer = this.a.noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 1.4; const ng = ctx.createGain(); ng.gain.setValueAtTime(loud * 0.7, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    const p = ctx.createStereoPanner(); p.pan.value = pan; o.connect(g).connect(p); n.connect(bp).connect(ng).connect(p); p.connect(this.a.master); this._verbSend(p, 0.5);
    o.start(t); o.stop(t + 0.2); n.start(t, Math.random()); n.stop(t + 0.08);
  }
  pop() { const ctx = this.ctx, t = ctx.currentTime; const n = ctx.createBufferSource(); n.buffer = this.a.noiseBuf; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500; const g = ctx.createGain(); g.gain.setValueAtTime(0.8, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); n.connect(hp).connect(g).connect(this.a.master); n.start(t); n.stop(t + 0.4); }
  slam() { const ctx = this.ctx, t = ctx.currentTime; const o = ctx.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.3); const g = ctx.createGain(); g.gain.setValueAtTime(1.0, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); o.connect(g).connect(this.a.master); this._verbSend(g, 0.8); o.start(t); o.stop(t + 0.7); this.knock(0.9, 0.2); }
  // drop everything to silence (or bring it back)
  hush(on, sec = 0.4) { if (!this.out) return; const t = this.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(on ? 0 : 1, t, sec / 3); }
  musicBox() {
    const ctx = this.ctx, t = ctx.currentTime;
    const scale = [0, 1, 6, 7, 10, 13, 18]; // minor seconds and tritones
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const f = 523.25 * Math.pow(2, (scale[Math.floor(Math.random() * scale.length)] - 12 * Math.floor(Math.random() * 2)) / 12) * (1 + (Math.random() - 0.5) * 0.018);
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.76; // inharmonic tine
      const g = ctx.createGain(); const st = t + i * (0.28 + Math.random() * 0.2);
      g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.06, st + 0.005); g.gain.exponentialRampToValueAtTime(0.0008, st + 2.2);
      const g2 = ctx.createGain(); g2.gain.value = 0.3; o2.connect(g2).connect(g);
      const pan = ctx.createStereoPanner(); pan.pan.value = (Math.random() - 0.5) * 1.4;
      o.connect(g).connect(pan).connect(this.out); this._verbSend(pan, 1.2);
      o.start(st); o2.start(st); o.stop(st + 2.4); o2.stop(st + 2.4);
    }
  }
  whisper() {
    const ctx = this.ctx, t = ctx.currentTime, dur = 1.2 + Math.random() * 1.8;
    const s = ctx.createBufferSource(); s.buffer = this.a.noiseBuf;
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 9; const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 12;
    // formant sweeps that sound almost like words
    for (let k = 0; k < 6; k++) { const tk = t + k * dur / 6; f1.frequency.setValueAtTime(300 + Math.random() * 700, tk); f2.frequency.setValueAtTime(1200 + Math.random() * 1600, tk); }
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); for (let k = 0; k < 8; k++) g.gain.linearRampToValueAtTime(Math.random() * 0.22, t + (k + 0.5) * dur / 8); g.gain.linearRampToValueAtTime(0, t + dur);
    const pan = ctx.createStereoPanner(); pan.pan.setValueAtTime(Math.random() < 0.5 ? -0.9 : 0.9, t); pan.pan.linearRampToValueAtTime((Math.random() - 0.5) * 2, t + dur);
    s.connect(f1); s.connect(f2); f1.connect(g); f2.connect(g); g.connect(pan).connect(this.out); this._verbSend(pan, 1.0);
    s.start(t, Math.random() * 3); s.stop(t + dur + 0.1);
  }
  // the red door: a long creak, then the floor drops out of the music
  doorSting() {
    const ctx = this.ctx, t = ctx.currentTime;
    // creak: a sawtooth whose pitch stutters, through a resonant filter
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t);
    for (let k = 0; k < 40; k++) o.frequency.setValueAtTime(55 + Math.random() * 60 + k * 2, t + k * 0.075);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 4;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.3); g.gain.linearRampToValueAtTime(0.25, t + 2.6); g.gain.linearRampToValueAtTime(0, t + 3.1);
    o.connect(bp).connect(g).connect(this.out); this._verbSend(g, 0.8); o.start(t); o.stop(t + 3.2);
    // a reversed-cymbal swell into a deep hit
    const s = ctx.createBufferSource(); s.buffer = this.a.noiseBuf; const hf = ctx.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 3000;
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0, t + 1); sg.gain.exponentialRampToValueAtTime(0.4, t + 3.3); sg.gain.linearRampToValueAtTime(0, t + 3.36);
    s.connect(hf).connect(sg).connect(this.out); s.start(t + 1); s.stop(t + 3.4);
    const b = ctx.createOscillator(); b.type = 'sine'; b.frequency.setValueAtTime(70, t + 3.35); b.frequency.exponentialRampToValueAtTime(24, t + 6);
    const bg = ctx.createGain(); bg.gain.setValueAtTime(0, t + 3.35); bg.gain.linearRampToValueAtTime(0.9, t + 3.38); bg.gain.exponentialRampToValueAtTime(0.001, t + 7);
    b.connect(bg).connect(this.out); this._verbSend(bg, 0.6); b.start(t + 3.3); b.stop(t + 7.2);
    // a cluster of voices sliding apart, like something drawing breath to scream
    [220, 233, 311, 330, 466].forEach((f, i) => { const v = ctx.createOscillator(); v.type = 'sawtooth'; v.frequency.setValueAtTime(f, t + 3.35); v.frequency.exponentialRampToValueAtTime(f * (i % 2 ? 0.5 : 1.6), t + 9);
      const lpv = ctx.createBiquadFilter(); lpv.type = 'lowpass'; lpv.frequency.value = 1400; const vg = ctx.createGain(); vg.gain.setValueAtTime(0, t + 3.35); vg.gain.linearRampToValueAtTime(0.045, t + 4.5); vg.gain.linearRampToValueAtTime(0, t + 9.5);
      v.connect(lpv).connect(vg).connect(this.out); this._verbSend(vg, 1.2); v.start(t + 3.3); v.stop(t + 9.6); });
    // the drone dips and opens up
    if (this.droneLP) { this.droneLP.frequency.setValueAtTime(260, t + 3.3); this.droneLP.frequency.linearRampToValueAtTime(900, t + 4); this.droneLP.frequency.linearRampToValueAtTime(260, t + 12); }
  }
  scream() {
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.a.noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(1800, t); bp.frequency.linearRampToValueAtTime(3400, t + 0.5); bp.Q.value = 2;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.01, t + 1.4); s.connect(bp).connect(g).connect(this.out); s.start(t); s.stop(t + 1.5);
    [610, 647, 920, 1290].forEach(f => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.4, t + 0.6); const og = ctx.createGain(); og.gain.setValueAtTime(0.12, t); og.gain.exponentialRampToValueAtTime(0.001, t + 1.3); o.connect(og).connect(this.out); o.start(t); o.stop(t + 1.4); });
  }
  // called every frame: how close the ghost is (0 far .. 1 on top of you) and whether it's hunting
  update(dt, near, hunting) {
    if (!this.on) return; const t = this.ctx.currentTime;
    this.ghostG.gain.setTargetAtTime(Math.pow(near, 1.6) * 0.12, t, 0.2);
    this.pulseG.gain.setTargetAtTime(hunting ? 0.22 : 0, t, hunting ? 0.3 : 1.2);
    this.gate.frequency.setTargetAtTime(5 + near * 5, t, 0.5);
    this.shepG.gain.setTargetAtTime(hunting ? 0.06 + near * 0.06 : 0.0, t, 0.8);
    this.shepPhase = (this.shepPhase + dt * (hunting ? 0.06 : 0.03)) % 1;
    this.shep.forEach(v => { const x = ((v.k - this.shepPhase) % 6 + 6) % 6 / 6; const f = 40 * Math.pow(2, x * 6); v.o.frequency.setTargetAtTime(f, t, 0.05); v.g.gain.setTargetAtTime(Math.exp(-Math.pow((x - 0.5) * 3.2, 2)), t, 0.05); });
    this.choirG.gain.setTargetAtTime(0.05 + near * 0.08, t, 1.0);
    // heartbeat: faster and louder the nearer it gets
    if (near > 0.15) { this.beatT -= dt; if (this.beatT <= 0) { this.beatT = 1.1 - near * 0.65; this.heart(0.2 + near * 0.5); } }
  }
  heart(v) {
    const ctx = this.ctx, t = ctx.currentTime;
    [0, 0.17].forEach((d, i) => { const o = ctx.createOscillator(); o.frequency.setValueAtTime(62, t + d); o.frequency.exponentialRampToValueAtTime(38, t + d + 0.15); const g = ctx.createGain(); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(v * (i ? 0.7 : 1), t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.2); o.connect(g).connect(this.out); o.start(t + d); o.stop(t + d + 0.25); });
  }
  stop(fade = 1.5) {
    if (!this.on) return; this.on = false; this.timers.forEach(clearTimeout); this.timers = [];
    const t = this.ctx.currentTime; this.out.gain.setTargetAtTime(0, t, fade / 3);
    const nodes = this.nodes; this.nodes = []; setTimeout(() => nodes.forEach(n => { try { n.stop(); } catch (e) {} }), fade * 1000 + 300);
  }
}
