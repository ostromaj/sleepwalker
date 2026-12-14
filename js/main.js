import * as THREE from 'three';
import { openJournal, closeJournal, hintFor } from './journal.js';
const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const stageName = st => { const m = /(\d+)/.exec(st || ''); const n = m ? NUM[+m[1]] || m[1] : ''; if (st === 'done') return 'the end'; if (st === 'end') return 'Chapter Two'; return (/^ch2/.test(st) ? 'Ch. 2, ' : '') + (/night/.test(st) ? 'Night ' : 'Day ') + n; };
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { Player } from './player.js';
import { damp, clamp } from './util.js';
import { Story } from './story.js';

const DreamShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, desat: { value: 0 }, vig: { value: 0.35 }, warp: { value: 0 }, grain: { value: 0.012 }, tint: { value: new THREE.Color(1, 1, 1) }, tintAmt: { value: 0 }, dark: { value: 0 }, aberr: { value: 0 }, crayon: { value: 0 }, res: { value: new THREE.Vector2(1280, 720) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, desat, vig, warp, grain, tintAmt, dark, aberr, crayon; uniform vec2 res; uniform vec3 tint; varying vec2 vUv;
    float lum(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))+time*7.)*43758.5453); }
    void main(){
      vec2 uv = vUv;
      vec2 c = uv-0.5;
      uv += warp*vec2(sin(uv.y*9.+time*1.7), cos(uv.x*8.+time*1.3))*0.012;
      vec3 col;
      float ab = aberr*0.006 + warp*0.004;
      col.r = texture2D(tDiffuse, uv + c*ab).r; col.g = texture2D(tDiffuse, uv).g; col.b = texture2D(tDiffuse, uv - c*ab).b;
      if (crayon > 0.0) {
        vec2 px = 1.5 / res;
        float n = rnd(floor(uv * res / 3.0));
        vec2 j = (vec2(rnd(uv*1.3), rnd(uv*2.1)) - 0.5) * px * 1.5;
        float gx = lum(texture2D(tDiffuse, uv + j + vec2(px.x,0.)).rgb) - lum(texture2D(tDiffuse, uv + j - vec2(px.x,0.)).rgb);
        float gy = lum(texture2D(tDiffuse, uv + j + vec2(0.,px.y)).rgb) - lum(texture2D(tDiffuse, uv + j - vec2(0.,px.y)).rgb);
        float edge = smoothstep(0.06, 0.2, length(vec2(gx, gy)));
        vec3 cc = floor(col * 5.0 + 0.5) / 5.0;
        cc = mix(cc, col, 0.35);
        float paper = 0.92 + 0.08 * sin(uv.x * res.x * 0.9 + sin(uv.y * res.y * 0.13) * 3.0) * sin(uv.y * res.y * 0.7);
        float hatch = step(0.5, fract((uv.x + uv.y) * res.y / 7.0 + n * 0.3)) * smoothstep(0.55, 0.15, lum(cc));
        cc *= paper; cc = mix(cc, cc * 0.7, hatch * 0.6);
        cc = mix(cc, vec3(0.16, 0.12, 0.1), edge * (0.65 + 0.35 * n));
        cc = mix(cc, vec3(0.98, 0.96, 0.9), 0.08);
        col = mix(col, cc, crayon);
      }
      float l = dot(col, vec3(0.299,0.587,0.114));
      col = mix(col, vec3(l), desat);
      col = mix(col, col*tint, tintAmt);
      float v = smoothstep(0.85, 0.2, length(c)*(1.+vig));
      col *= mix(1., v, clamp(vig,0.,1.));
      col += (rnd(uv*900.)-0.5)*grain;
      col *= 1.-dark;
      gl_FragColor = vec4(col,1.);
    }`
};

class Game {
  constructor() {
    const canvas = document.createElement('canvas');
    document.body.prepend(canvas);
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 2000);
    this.composer = new EffectComposer(r);
    this.renderPass = new RenderPass(new THREE.Scene(), this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.6, 0.6, 0.85);
    this.dream = new ShaderPass(DreamShader);
    this.composer.addPass(this.renderPass); this.composer.addPass(this.bloom); this.composer.addPass(this.dream); this.composer.addPass(new OutputPass());
    this.fx = { desat: 0, vig: 0.22, warp: 0, tintAmt: 0, dark: 0, aberr: 0, crayon: 0 }; this.fxT = { ...this.fx };
    this.input = new Input(canvas);
    this.audio = new Audio();
    this.ui = new UI(this.audio);
    this.player = new Player(this.camera);
    this.player.onStep = () => this.level && this.audio.sfx(this.level.stepSound ? this.level.stepSound(this.player.pos) : 'step', 0.8);
    this.player.onLand = v => { this.audio.sfx('land', clamp(-v / 15, 0.3, 1)); this.player.shake = Math.min(1, -v / 30); };
    this.level = null; this.t = 0; this.paused = false; this.running = false;
    this.lucidity = 100; this.showLuc = false;
    this.target = null;
    this.lowq = false;
    this.anims = [];
    addEventListener('resize', () => this.resize());
    this.input.onUnlock = () => { if (this.running && !this.ui.busy && !this.journalOpen && this.level && this.level.playerActive) this.pause(true); };
    this.setupMenus();
    this.story = new Story(this);
    this.clock = new THREE.Clock();
    requestAnimationFrame(() => this.loop());
  }
  // resolution = quality setting x automatic scaling (drops when frames are slow) x the level's own scale
  applyPR() {
    const pr = Math.max(0.4, (this.basePR || 1) * (this.dynScale || 1) * ((this.level && this.level.resScale) || 1));
    if (Math.abs(pr - (this._pr || 0)) < 0.01) return;
    this._pr = pr; this.renderer.setPixelRatio(pr); this.composer.setPixelRatio && this.composer.setPixelRatio(pr); this.resize();
  }
  autoScale(rawDt) {
    if (window.__test) return;
    this._ft = (this._ft || 0) + rawDt; this._fn = (this._fn || 0) + 1;
    if (this._ft < 1.5) return;
    const fps = this._fn / this._ft; this._ft = 0; this._fn = 0;
    if (document.hidden || this.paused) return;
    const old = this.dynScale || 1;
    if (fps < 42 && old > 0.55) this.dynScale = Math.max(0.55, old - (fps < 28 ? 0.15 : 0.08));
    else if (fps > 57 && old < 1) this.dynScale = Math.min(1, old + 0.05);
    if (this.dynScale !== old) this.applyPR();
    // still struggling at the lowest resolution: switch bloom and shadows off
    if (fps < 30 && this.dynScale <= 0.55 && this.quality > 0 && !this._autoLow) { this._autoLow = true; this.bloom.enabled = false; this.renderer.shadowMap.enabled = false; this.level && this.level.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); this.ui.toast && this.ui.toast('Lowered graphics to keep things smooth'); }
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight); this.composer.setSize(innerWidth, innerHeight);
  }
  // 0 = low, 1 = medium, 2 = high. Low drops resolution, shadows, bloom and most grass.
  setQuality(q) {
    q = typeof q === 'boolean' ? (q ? 0 : 1) : q;
    this.quality = q; this.lowq = q === 0;
    this.basePR = q === 0 ? 0.7 : q === 1 ? Math.min(devicePixelRatio, 1.25) : Math.min(devicePixelRatio, 2);
    this.dynScale = this.dynScale || 1;
    this.applyPR();
    this.renderer.shadowMap.enabled = q > 0;
    this.bloom.enabled = q > 0;
    this.resize();
    this.applyQuality(this.level && this.level.scene);
    this.level && this.level.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    this.saveSettings();
  }
  applyQuality(sc) {
    const q = this.quality ?? 1;
    sc && sc.traverse(o => {
      if (o.userData.qualityScaled) o.count = Math.floor(o.userData.full * (q === 0 ? 0.25 : q === 1 ? 0.7 : 1));
      if (o.isDirectionalLight && o.castShadow) { const sz = q === 2 ? 4096 : 2048; if (o.shadow.mapSize.x !== sz) { o.shadow.mapSize.set(sz, sz); if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } } }
    });
  }
  saveSettings() { try { localStorage.setItem('sleepwalker.settings', JSON.stringify({ q: this.quality, sens: this.input.sens, inv: this.input.invertY, vol: this.vol ?? 0.8, fov: this.fovAdd || 0, bob: this.player ? this.player.bobOn : true })); } catch (e) {} }
  setupMenus() {
    const $ = s => document.querySelector(s);
    const btns = $('#btns');
    btns.innerHTML = `<div style="font:italic 500 19px 'Cormorant Garamond',serif;color:#cfc7e4;margin-bottom:12px">Who can't sleep?</div>
      <button id="bHim">Play as him</button><button id="bHer">Play as her</button><br><button id="bCont" class="ghost" hidden>Continue</button>`;
    const start = g => { this.audio.init(); this.story.begin(g); };
    $('#bHim').onclick = () => start('m');
    $('#bHer').onclick = () => start('f');
        let s = null; try { s = JSON.parse(localStorage.getItem('sleepwalker.save') || 'null'); } catch (e) {}
    if (s && s.stage && s.stage !== 'day1') { const b = $('#bCont'); b.hidden = false; b.textContent = 'Continue \u2014 ' + stageName(s.stage); b.onclick = () => { this.audio.init(); this.story.resume(s); }; }
    $('#loading').textContent = '';
    // settings: remembered between visits; first visit guesses from the device
    let st = null; try { st = JSON.parse(localStorage.getItem('sleepwalker.settings') || 'null'); } catch (e) {}
    const weak = (navigator.hardwareConcurrency || 4) <= 4 || /CrOS|Android|iPhone|iPad/.test(navigator.userAgent);
    st = Object.assign({ q: weak ? 0 : 1, sens: 1, inv: false, vol: 0.8, fov: 0, bob: true }, st || {});
    this.input.sens = st.sens; this.input.invertY = st.inv; this.vol = st.vol; this.audio.vol = st.vol; this.fovAdd = st.fov; if (this.player) this.player.bobOn = st.bob;
    $('#qual').value = st.q; $('#sens').value = st.sens; $('#invy').checked = st.inv; $('#vol').value = st.vol; $('#fovr').value = st.fov; $('#bobc').checked = st.bob;
    this.setQuality(st.q);
    $('#qual').onchange = e => this.setQuality(+e.target.value);
    if (window.SW_LAB) import('./lab.js').then(m => m.setupLab(this));
    $('#sens').oninput = e => { this.input.sens = +e.target.value; this.saveSettings(); };
    $('#vol').oninput = e => { this.vol = +e.target.value; this.audio.setVolume(this.vol); this.saveSettings(); };
    $('#invy').onchange = e => { this.input.invertY = e.target.checked; this.saveSettings(); };
    $('#fovr').oninput = e => { this.fovAdd = +e.target.value; if (this.level) { this.camera.fov = (this.level.fov || 72) + this.fovAdd; this.camera.updateProjectionMatrix(); } this.saveSettings(); };
    $('#bobc').onchange = e => { this.player.bobOn = e.target.checked; this.saveSettings(); };
    $('#bResume').onclick = () => { this.pause(false); this.input.lock(); };
    $('#bQuit').onclick = () => location.reload();
    addEventListener('keydown', e => {
      if (!this.running) return;
      if (this.journalOpen) { if (e.code === 'KeyJ' || e.code === 'Escape') { closeJournal(this); this.input.lock(); } return; }
      if (e.code === 'KeyJ' && !this.paused && !this.ui.busy) { openJournal(this); return; }
      if (e.code === 'KeyH' && !this.paused && !this.ui.busy) { this.ui.whisper(hintFor(this), 'HINT', 7); return; }
      if (e.code === 'KeyP' || (e.code === 'Escape' && !this.input.locked)) this.pause(!this.paused);
    });
  }
  pause(on) {
    this.paused = on;
    document.querySelector('#pause').classList.toggle('on', on);
    if (on) { this.input.unlock(); if (this.audio.ctx) this.audio.ctx.suspend(); }
    else if (this.audio.ctx) this.audio.ctx.resume();
  }
  setLevel(level) {
    if (this.level && this.level.exit) this.level.exit();
    this.level = level;
    this.renderPass.scene = level.scene;
    level.audio = this.audio;
    const b = level.bloom || { strength: 0.6, radius: 0.6, threshold: 0.85 };
    this.bloom.strength = b.strength; this.bloom.radius = b.radius; this.bloom.threshold = b.threshold;
    this.camera.fov = (level.fov || 72) + (this.fovAdd || 0); this.camera.far = level.far || 2000; this.camera.updateProjectionMatrix();
    this.applyQuality(level.scene); this.applyPR();
    try { this.renderer.compile(level.scene, this.camera); } catch (e) {}
  }
  anim(d, fn) { return new Promise(res => this.anims.push({ d, fn, t: 0, res })); }
  setFx(o, instant = false) { Object.assign(this.fxT, o); if (instant) Object.assign(this.fx, o); }
  loop() {
    requestAnimationFrame(() => this.loop());
    const rawDt = this.clock.getDelta(); this.autoScale(rawDt);
    let dt = Math.min(rawDt, window.__test ? 0.12 : 0.05);
    this.fps = this.fps ? this.fps * 0.95 + 0.05 / Math.max(dt, 1e-3) : 30;
    if (this.paused) { this.input.endFrame(); return; }
    if (!this.level) { this.ui.update(dt, this.input); this.input.endFrame(); return; }
    this.step(dt);
  }
  step(dt) {
    this.t += dt;
    const L = this.level, P = this.player, ui = this.ui;
    const active = L.playerActive && !ui.busy;
    if (active) {
      if (!this.input.locked && this.input.wantLock) { /* waiting for click to lock */ }
      P.update(dt, this.input, L);
      this.updateInteract();
      if (!this.input.locked && !window.__test) this.ui.prompt('Click to look around (or drag to look)', false, 'Click');
    } else { this.ui.prompt(''); this.target = null; }
    this.ui.cross(active);
    for (let i = this.anims.length - 1; i >= 0; i--) { const a = this.anims[i]; a.t += dt; const k = Math.min(1, a.t / a.d); a.fn(k, dt); if (k >= 1) { this.anims.splice(i, 1); a.res(); } }
    L.update && L.update(dt, this.t);
    ui.update(dt, this.input);
    this.render(dt);
    this.input.endFrame();
  }
  updateInteract() {
    const L = this.level, P = this.player;
    let best = null, bs = 1e9;
    const eye = this.camera.position, dir = P.lookDir();
    for (const it of (L.interactables || [])) {
      if (it.enabled && !it.enabled()) continue;
      const dx = it.pos.x - eye.x, dy = it.pos.y - eye.y, dz = it.pos.z - eye.z;
      const d = Math.hypot(dx, dy, dz); if (d > (it.r || 2.5)) continue;
      const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / d;
      if (dot < 0.6 && d > 1.3) continue;
      const score = d * (1.6 - dot);
      if (score < bs) { bs = score; best = it; }
    }
    this.target = best;
    if (best) {
      const locked = best.locked ? best.locked() : false;
      this.ui.prompt(typeof best.label === 'function' ? best.label() : best.label, locked);
      if (this.input.hit('KeyE')) {
        if (locked) { this.audio.sfx('ui', 0.5); best.onLocked && best.onLocked(); }
        else best.action();
      }
    } else this.ui.prompt('');
  }
  render(dt) {
    for (const k in this.fx) this.fx[k] = damp(this.fx[k], this.fxT[k], 3, dt);
    const u = this.dream.uniforms;
    u.res.value.set(innerWidth, innerHeight); u.crayon.value = this.fx.crayon || 0; u.time.value = this.t; u.desat.value = this.fx.desat; u.vig.value = this.fx.vig; u.warp.value = this.fx.warp; u.tintAmt.value = this.fx.tintAmt; u.dark.value = this.fx.dark; u.aberr.value = this.fx.aberr;
    if (this.level && this.level.render) this.level.render(this);
    else this.composer.render(dt);
    if (this.level && this.level.afterRender) this.level.afterRender(this);
  }
}

const game = new Game();
window.__sw = game;
