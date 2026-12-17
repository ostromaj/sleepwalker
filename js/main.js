import * as THREE from 'three';
import { openJournal, closeJournal, hintFor } from './journal.js';
const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const stageName = st => { const m = /(\d+)/.exec(st || ''); const n = m ? NUM[+m[1]] || m[1] : ''; if (st === 'done') return 'the end'; if (st === 'end') return 'Chapter Two'; return (/^ch2/.test(st) ? 'Ch. 2, ' : '') + (/night/.test(st) ? 'Night ' : 'Day ') + n; };
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { DepthRenderPass, addDepth, AtmosPass, FinishPass, LOOKS, skyEnvironment } from './look.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { Player } from './player.js';
import { damp, clamp } from './util.js';
import { Story } from './story.js';
import { CheapShading, DetailCull, setDetail, guessTier } from './perf.js';

const DreamShader = {
  uniforms: { tDiffuse: { value: null }, expo: { value: 1 }, time: { value: 0 }, desat: { value: 0 }, vig: { value: 0.35 }, warp: { value: 0 }, grain: { value: 0.012 }, tint: { value: new THREE.Color(1, 1, 1) }, tintAmt: { value: 0 }, dark: { value: 0 }, aberr: { value: 0 }, crayon: { value: 0 }, res: { value: new THREE.Vector2(1280, 720) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float expo, time, desat, vig, warp, grain, tintAmt, dark, aberr, crayon; uniform vec2 res; uniform vec3 tint; varying vec2 vUv;
    float lum(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))+time*7.)*43758.5453); }
    void main(){
      vec2 uv = vUv;
      vec2 c = uv-0.5;
      uv += warp*vec2(sin(uv.y*9.+time*1.7), cos(uv.x*8.+time*1.3))*0.012;
      vec3 col;
      float ab = aberr*0.006 + warp*0.004;
      col.r = texture2D(tDiffuse, uv + c*ab).r; col.g = texture2D(tDiffuse, uv).g; col.b = texture2D(tDiffuse, uv - c*ab).b;
      col *= expo;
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
    addDepth(this.composer);
    this.renderPass = new DepthRenderPass(new THREE.Scene(), this.camera);
    this.atmos = new AtmosPass(this.renderPass, this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.6, 0.6, 0.85);
    this.dream = new ShaderPass(DreamShader);
    this.finish = new FinishPass();
    this.composer.addPass(this.renderPass); this.composer.addPass(this.atmos); this.composer.addPass(this.bloom); this.composer.addPass(this.dream); this.composer.addPass(new OutputPass()); this.composer.addPass(this.finish);
    this.cheap = new CheapShading(); this.cull = new DetailCull();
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
    requestAnimationFrame(t => this.loop(t));
  }
  // resolution = quality setting x automatic scaling (drops when frames are slow) x the level's own scale
  applyPR() {
    const pr = Math.max(0.35, (this.basePR || 1) * (this.resPick ? 1 : (this.dynScale || 1)) * ((this.level && this.level.resScale) || 1));
    if (Math.abs(pr - (this._pr || 0)) < 0.01) return;
    this._pr = pr; this.renderer.setPixelRatio(pr); this.composer.setPixelRatio && this.composer.setPixelRatio(pr); this.resize();
  }
  // keeps things smooth: first lowers the resolution, then glow, shadows and haze, then the costly light maths
  autoScale(rawDt) {
    if (window.__test || this.autoAdj === false) return;
    this._ft = (this._ft || 0) + rawDt; this._fn = (this._fn || 0) + 1;
    if (this._ft < 1.5) return;
    const fps = this._fn / this._ft; this._ft = 0; this._fn = 0;
    if (document.hidden || this.paused || !this.level) return;
    const goal = this.fpsCap || 60, floor = this.potato ? 0.45 : 0.55;
    const old = this.dynScale || 1;
    if (!this.resPick) {
      if (fps < goal * 0.7 && old > floor) this.dynScale = Math.max(floor, old - (fps < goal * 0.47 ? 0.15 : 0.08));
      else if (fps > goal * 0.95 && old < 1) this.dynScale = Math.min(1, old + 0.05);
      if (this.dynScale !== old) this.applyPR();
    }
    const atFloor = this.resPick || this.dynScale <= floor;
    // still struggling at the lowest resolution: switch bloom, shadows and haze off
    if (fps < goal * 0.5 && atFloor && this.quality > 0 && !this._autoLow) { this._autoLow = true; this.bloom.enabled = false; this.renderer.shadowMap.enabled = false; this.atmos.enabled = false; this.level.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); this.ui.toast && this.ui.toast('Lowered graphics to keep things smooth'); return; }
    // and still: simpler light on every surface
    if (fps < goal * 0.42 && atFloor && (this.quality === 0 || this._autoLow) && !this.cheapOn()) { this._autoCheap = true; this.cheap.set(true, this.level.scene); this.ui.toast && this.ui.toast('Simplified lighting to keep things smooth'); }
  }
  cheapOn() { return !!(this.potato || this._autoCheap); }
  resize() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight); this.composer.setSize(innerWidth, innerHeight);
  }
  // -1 = lowest, 0 = low, 1 = medium, 2 = high.
  // Low drops resolution, shadows, bloom, haze, most grass and some detail on people and trees.
  // Lowest also halves the resolution, thins the grass further and uses simpler light maths on every surface.
  setQuality(q) {
    q = typeof q === 'boolean' ? (q ? 0 : 1) : q;
    this.tier = q; this.potato = q < 0; q = Math.max(0, q);
    this.quality = q; this.lowq = q === 0;
    setDetail(q === 0 ? 0 : 1);
    this._autoLow = false; this._autoCheap = false; this.dynScale = 1;
    this.cheap.set(this.cheapOn(), this.level && this.level.scene); this.cull.set(this.potato, this.level && this.level.scene);
    this.basePR = this.resPick ? this.resPick : this.potato ? 0.5 : q === 0 ? 0.7 : q === 1 ? Math.min(devicePixelRatio, 1.25) : Math.min(devicePixelRatio, 2);
    this.dynScale = this.dynScale || 1;
    this.applyPR();
    this.renderer.shadowMap.enabled = q > 0;
    this.bloom.enabled = q > 0;
    this.applyLook();
    this.resize();
    this.applyQuality(this.level && this.level.scene);
    this.level && this.level.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    this.saveSettings();
  }
  applyQuality(sc) {
    const q = this.quality ?? 1;
    sc && sc.traverse(o => {
      if (o.userData.qualityScaled) o.count = Math.floor(o.userData.full * (this.potato ? 0.1 : q === 0 ? 0.25 : q === 1 ? 0.7 : 1));
      if (o.isDirectionalLight && o.castShadow) { const sz = q === 2 ? 4096 : 2048; if (o.shadow.mapSize.x !== sz) { o.shadow.mapSize.set(sz, sz); if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } } }
    });
  }
  saveSettings() { try { localStorage.setItem('sleepwalker.settings', JSON.stringify({ q: this.tier ?? this.quality, res: this.resPick || 0, cap: this.fpsCap || 0, auto: this.autoAdj !== false, showFps: !!this.showFps, sens: this.input.sens, inv: this.input.invertY, vol: this.vol ?? 0.8, fov: this.fovAdd || 0, bob: this.player ? this.player.bobOn : true })); } catch (e) {} }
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
    st = Object.assign({ q: guessTier(this.renderer), res: 0, cap: 0, auto: true, showFps: false, sens: 1, inv: false, vol: 0.8, fov: 0, bob: true }, st || {});
    this.resPick = +st.res || 0; this.fpsCap = +st.cap || 0; this.autoAdj = st.auto !== false;
    $('#resq').value = this.resPick; $('#capq').value = this.fpsCap; $('#autoq').checked = this.autoAdj; $('#fpsc').checked = this.showFps = !!st.showFps;
    $('#resq').onchange = e => { this.resPick = +e.target.value; this.setQuality(this.tier); };
    $('#capq').onchange = e => { this.fpsCap = +e.target.value; this._ft = 0; this._fn = 0; this.saveSettings(); };
    $('#autoq').onchange = e => { this.autoAdj = e.target.checked; this.setQuality(this.tier); };
    $('#fpsc').onchange = e => { this.showFps = e.target.checked; $('#fpsv').hidden = !this.showFps; this.saveSettings(); };
    $('#fpsv').hidden = !this.showFps;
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
    this.input.showTouch && this.input.showTouch(!on);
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
    this.applyLook();
    this.cheap.set(this.cheapOn(), level.scene); this.cull.set(this.potato, level.scene);
    try { this.renderer.compile(level.scene, this.camera); } catch (e) {}
  }
  // the look of the current scene: colour grade, haze, light shafts, glow and sky light
  applyLook() {
    const L = this.level; if (!L) return;
    const look = LOOKS[L.lookId] || LOOKS.default; this.look = look;
    const q = this.quality ?? 1;
    const g = look.grade, f = this.finish.u;
    f.contrast.value = g.contrast ?? 1.05; f.sat.value = g.sat ?? 1.05; f.split.value = g.split ?? 0; f.grain.value = g.grain ?? 0.02; f.fade.value = g.fade || 0;
    f.shadowTint.value.set(g.shadowTint ?? 0x808080); f.highTint.value.set(g.highTint ?? 0x808080);
    f.lift.value.fromArray(g.lift || [0, 0, 0]); f.gain.value.fromArray(g.gain || [1, 1, 1]); f.aa.value = q > 0 ? 1 : 0;
    this.dream.uniforms.expo.value = look.exposure || 1;
    const tint = new THREE.Color(look.bloomTint || 0xffffff);
    this.bloom.bloomTintColors.forEach((v, i) => v.set(1, 1, 1).lerp(new THREE.Vector3(tint.r, tint.g, tint.b), 0.4 + i * 0.15));
    // haze + light shafts (medium and high only)
    const a = this.atmos.u, hz = look.haze, ry = look.rays, sc = L.scene;
    this.atmos.enabled = q > 0 && !this._autoLow && !!(hz || ry);
    a.hazeDen.value = hz ? hz.den : 0;
    if (hz) { a.hazeFall.value = hz.fall; a.hazeBase.value = hz.base || 0; a.scatter.value = hz.scatter ?? 0.6; a.skyHaze.value = hz.sky ?? 0.2; a.hazeCol.value.copy(hz.color !== undefined ? new THREE.Color(hz.color) : sc.fog ? sc.fog.color : new THREE.Color(0x9aa4b4)); }
    a.rayStr.value = ry ? ry.str : 0; this.atmos.setRays(ry ? (q === 2 ? 32 : 16) : 0);
    if (ry) { a.rayLen.value = ry.len ?? 0.8; a.rayDecay.value = ry.decay ?? 0.97; a.rayBright.value = ry.bright || 0; a.rayThr.value = ry.thr ?? 0.8; }
    // main light, for haze glow and light shafts
    this._key = null; sc.traverse(o => { if (o.isDirectionalLight && (!this._key || o.castShadow)) this._key = o; });
    // sky light: levels that have a sky but no environment of their own get one made from the sky
    const sky = sc.children.find(o => o.userData && o.userData.u && o.userData.u.top && o.userData.u.horizon);
    if (sky && (!sc.environment || sc.userData.skyEnv)) {
      const rt = skyEnvironment(this.renderer, sc, sky, sc.userData.skyEnvRT);
      sc.userData.skyEnvRT = rt; sc.environment = rt.texture; sc.userData.skyEnv = true;
    }
    if (sc.userData.skyEnv) {
      // three r160 has no scene-wide environment strength, so set it on every lit material
      const ei = look.env ?? 0.5; sc.userData.envI = ei;
      sc.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach(m => { if (m.isMeshStandardMaterial) { if (m.userData.env0 === undefined) m.userData.env0 = m.envMapIntensity; m.envMapIntensity = m.userData.env0 * ei; } }); });
      // the sky light replaces part of the old flat fill light, so shadows keep their depth
      sc.traverse(o => { if (o.isHemisphereLight) { if (o.userData.i0 === undefined || Math.abs(o.intensity - o.userData.iSet) > 1e-4) o.userData.i0 = o.intensity; o.intensity = o.userData.iSet = o.userData.i0 * (look.hemi ?? 0.55); } });
    }
  }
  anim(d, fn) { return new Promise(res => this.anims.push({ d, fn, t: 0, res })); }
  setFx(o, instant = false) { Object.assign(this.fxT, o); if (instant) Object.assign(this.fx, o); }
  loop(now = performance.now()) {
    requestAnimationFrame(t => this.loop(t));
    // frame-rate limit: skip screen refreshes until it's time for the next frame
    if (this.fpsCap && !window.__test) { if (now - (this._lastF || 0) < 1000 / this.fpsCap - 3) return; this._lastF = now; }
    const rawDt = this.clock.getDelta(); this.autoScale(rawDt);
    if (this.showFps) { this._mt = (this._mt || 0) + rawDt; this._mn = (this._mn || 0) + 1; if (this._mt > 0.5) { const el = document.getElementById('fpsv'); if (el) el.textContent = Math.round(this._mn / this._mt) + ' fps \u00b7 ' + Math.round(this._pr * 100) + '%' + (this.cheapOn() ? ' \u00b7 simple light' : ''); this._mt = 0; this._mn = 0; } }
    this.cheap.update(rawDt); if (this.level) this.cull.update(rawDt, this.camera, this.level);
    let dt = Math.min(rawDt, window.__test ? 0.12 : 0.05);
    this.fps = this.fps ? this.fps * 0.95 + 0.05 / Math.max(dt, 1e-3) : 30;
    if (this.paused) { this.input.endFrame(); return; }
    if (this.input.showTouch) this.input.showTouch(!!this.level && !this.journalOpen);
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
      if (!this.input.locked && !this.input.touch && !window.__test) this.ui.prompt('Click to look around (or drag to look)', false, 'Click');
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
    if (this.atmos.enabled && this.level) {
      const a = this.atmos.u, L = this.level;
      if (L.sunDir) a.sunDir.value.copy(L.sunDir).normalize();
      else if (this._key) a.sunDir.value.copy(this._key.position).sub(this._key.target.position).normalize();
      if (this._key) a.sunCol.value.copy(this._key.color).multiplyScalar(Math.min(2, 0.4 + this._key.intensity * 0.3));
      if (L.raySource) a.sunDir.value.copy(L.raySource).sub(this.camera.position).normalize();
      a.time.value = this.t;
    }
    this.finish.u.time.value = this.t % 100;
    u.res.value.set(innerWidth, innerHeight); u.crayon.value = this.fx.crayon || 0; u.time.value = this.t; u.desat.value = this.fx.desat; u.vig.value = this.fx.vig; u.warp.value = this.fx.warp; u.tintAmt.value = this.fx.tintAmt; u.dark.value = this.fx.dark; u.aberr.value = this.fx.aberr;
    if (this.level && this.level.render) this.level.render(this);
    else this.composer.render(dt);
    if (this.level && this.level.afterRender) this.level.afterRender(this);
  }
}

const game = new Game();
window.__sw = game;
