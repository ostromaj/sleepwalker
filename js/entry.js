// Entering a dream: sit, breathe with the dreamer, leave your body, dive through the fractal, fall.
import * as THREE from 'three';
import { V3, mat, mesh, particles, clamp, smooth, lerp, wait } from './util.js';
import { makePerson, makeHead, insomniacLook, makeLantern, G } from './models.js';

const THEMES = {
  marta: { name: 'Marta', a: [0.55, 0.4, 0.25], b: [0.45, 0.35, 0.22], c: [1.0, 1.0, 1.0], d: [0.0, 0.08, 0.18], fog: 0x6a3a1a, prop: 'bread' },
  hal: { name: 'Hal', a: [0.5, 0.42, 0.3], b: [0.45, 0.35, 0.25], c: [1.0, 1.0, 1.0], d: [0.05, 0.12, 0.25], fog: 0x3a2a1a, prop: 'clock' },
  couple: { name: 'Mira and Theo', a: [0.6, 0.45, 0.5], b: [0.35, 0.3, 0.35], c: [1.0, 1.0, 1.0], d: [0.0, 0.15, 0.3], fog: 0x4a2a3a, prop: 'home' },
  keeper: { name: 'Bram', a: [0.35, 0.45, 0.55], b: [0.3, 0.35, 0.4], c: [1.0, 1.0, 1.0], d: [0.2, 0.25, 0.3], fog: 0x1a2a3a, prop: 'sea' },
  wren: { name: 'Wren', a: [0.6, 0.55, 0.4], b: [0.4, 0.4, 0.4], c: [1.0, 1.0, 1.0], d: [0.0, 0.33, 0.67], fog: 0x4a4a3a, prop: 'home' },
  tobias: { name: 'Tobias', a: [0.25, 0.35, 0.5], b: [0.25, 0.3, 0.4], c: [1.0, 1.0, 1.0], d: [0.3, 0.2, 0.15], fog: 0x14244a, prop: 'sea' },
};

// ---------- breathing ring overlay ----------
let ringEl;
function ring() {
  if (ringEl) return ringEl;
  const d = document.createElement('div');
  d.className = 'ov'; d.style.cssText = 'z-index:15;display:grid;place-items:center;opacity:0;transition:opacity .8s';
  d.innerHTML = `<div style="position:relative;width:240px;height:240px">
    <div class="r-guide" style="position:absolute;inset:0;border-radius:50%;border:3px solid #ffffffbb;box-shadow:0 0 18px #ffffff55;transform:scale(.45)"></div>
    <div class="r-you" style="position:absolute;inset:0;border-radius:50%;border:3px solid #ffc46b;background:radial-gradient(circle,#ffd99a66,#ffd99a22 70%);box-shadow:0 0 34px #ffc46b88, 0 0 30px #ffc46b66 inset;transform:scale(.45)"></div>
    <div class="r-dots" style="position:absolute;left:0;right:0;bottom:-46px;text-align:center;font:700 20px Nunito;letter-spacing:.4em;color:#ffc46b"></div>
  </div>
  <div class="r-hint" style="position:absolute;bottom:13%;left:0;right:0;text-align:center;font:italic 500 23px 'Cormorant Garamond',serif;color:#efe6d4;text-shadow:0 2px 10px #000"></div>`;
  document.body.append(d); ringEl = d; return d;
}

const whiteOut = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:30;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 45%, #fffdf4 0%, #fff4d8 55%, #ffe2b0 100%)'; document.body.append(d); return d; })();
const staticOut = (() => { const c = document.createElement('canvas'); c.dataset.fx = '1'; c.width = 320; c.height = 180; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:31;pointer-events:none;opacity:0;image-rendering:pixelated'; document.body.append(c); return c; })();
function playStatic(ms) {
  const g = staticOut.getContext('2d'), img = g.createImageData(320, 180), d = img.data; let on = true;
  const draw = () => { if (!on) return; for (let y = 0; y < 180; y++) { const band = 0.8 + 0.2 * Math.sin(y * 0.9 + performance.now() * 0.03); for (let x = 0; x < 320; x++) { const v = 70 + Math.random() * 100 * band, i = (y * 320 + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } } g.putImageData(img, 0, 0); requestAnimationFrame(draw); };
  staticOut.style.transition = 'opacity 250ms ease-out'; staticOut.style.opacity = 1; draw();
  setTimeout(() => { staticOut.style.transition = `opacity ${ms}ms ease-in`; staticOut.style.opacity = 0; setTimeout(() => { on = false; }, ms + 50); }, 550);
}
// ---------- fractal tunnel level ----------
export function createTunnel(game, key) {
  const T = THEMES[key];
  const scene = new THREE.Scene();
  // Flight across the Mandelbrot set as a mountain range: pass 1 renders a heightmap of the set around you,
  // pass 2 raymarches it as terrain. The edge of the set becomes spiky ridges you skim at speed.
  const RT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthBuffer: false });
  const hu = { cx: { value: -1.25 }, cy: { value: 0 }, scale: { value: 0.5 }, head: { value: 0 } };
  const hScene = new THREE.Scene(), hCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  hScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: hu, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `precision highp float; uniform float cx, cy, scale, head; varying vec2 vUv;
      void main(){
        vec2 l = vec2(vUv.x - 0.5, vUv.y - 0.15);      // x: right, y: forward (tile units)
        float ch=cos(head), sh=sin(head);
        vec2 w = mat2(ch,-sh,sh,ch)*l;
        vec2 c = vec2(cx, cy) + w*scale*2.2;
        float maxIt = clamp(110. + 30.*log2(1./scale), 110., 400.);
        vec2 z = vec2(0.); float it = 0.;
        for(float i=0.;i<400.;i++){ if(i>=maxIt) break; z = vec2(z.x*z.x-z.y*z.y, 2.*z.x*z.y)+c; if(dot(z,z)>256.) break; it++; }
        float h, col;
        if (it >= maxIt) { h = 1.0; col = 0.0; }
        else { float sm = it - log2(log2(dot(z,z))) + 4.; float f = clamp(sm/maxIt, 0., 1.); h = pow(f, 0.42); col = sm; }
        gl_FragColor = vec4(h, col, it >= maxIt ? 1. : 0., 1.);
      }`
  })));
  const u = { time: { value: 0 }, res: { value: new THREE.Vector2(innerWidth, innerHeight) }, hmap: { value: RT.texture }, roll: { value: 0 }, A: { value: new V3(...T.a) }, B: { value: new V3(...T.b) }, C: { value: new V3(...T.c) }, D: { value: new V3(...T.d) }, fog: { value: new THREE.Color(T.fog) }, fade: { value: 0 }, camH: { value: 0.23 }, pitch: { value: 0.17 } };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, depthWrite: false, depthTest: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.9999,1.); }`,
    fragmentShader: `precision highp float; uniform float time, roll, fade, camH, pitch; uniform vec2 res; uniform sampler2D hmap; uniform vec3 A,B,C,D,fog; varying vec2 vUv;
      const float HS = 0.2;
      vec3 pal(float t){ return A + B*cos(6.28318*(C*t+D)); }
      vec4 tex(vec2 xf){ vec2 uv = vec2(0.5 - xf.x, xf.y + 0.15); if (uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) return vec4(0.); return texture2D(hmap, uv); }
      float H(vec2 xf){ vec4 s = tex(xf); float ridge = smoothstep(0.4, 0.56, s.r) * (1. - s.b); return mix(-2.5, s.r, ridge) * HS; }   // only the spiky edge of the set stands up; everything else falls away into the dark   // the flat inside of the set drops away into an abyss: only the spiky edge stands up
      void main(){
        vec2 sp = (vUv-0.5)*vec2(res.x/res.y,1.);
        float cr=cos(roll), sr=sin(roll); sp = mat2(cr,-sr,sr,cr)*sp;
        vec3 rd = normalize(vec3(sp.x, sp.y - pitch, 1.1));   // x right, y up, z forward
        vec3 ro = vec3(0., camH, 0.);
        float t = 0.004; bool hit = false; vec3 p;
        for (int i = 0; i < 96; i++) {
          p = ro + rd*t;
          float h = H(p.xz);
          float d = p.y - h;
          if (d < 0.0006*t*6. ) { hit = true; break; }
          t += max(0.002 + t * 0.004, d*0.5);
          if (t > 0.86 + camH * 1.6 || p.y < -0.12) break;
        }
        vec3 sky = mix(fog*1.3, fog*0.35, clamp(rd.y*3.+0.4, 0., 1.));
        vec3 col = sky; if (rd.y < 0.) col = mix(sky, fog*0.15 + pal(0.85 + time*0.02)*0.12, clamp(-rd.y*4., 0., 1.));
        if (hit && p.y > -0.02) {
          // refine
          float tb = t - 0.004; for (int j=0;j<5;j++){ float tm=(tb+t)*0.5; vec3 pm=ro+rd*tm; if (pm.y-H(pm.xz)<0.) t=tm; else tb=tm; }
          p = ro + rd*t;
          vec4 s = tex(p.xz);
          float e = 1.0/512.;
          vec3 n = normalize(vec3(H(p.xz-vec2(e,0.))-H(p.xz+vec2(e,0.)), 2.*e, H(p.xz-vec2(0.,e))-H(p.xz+vec2(0.,e))));
          vec3 L = normalize(vec3(-0.4, 0.7, 0.55));
          float dif = clamp(dot(n, L), 0., 1.), amb = 0.35 + 0.35*n.y;
          vec3 base = s.b > 0.5 ? pal(0.85 + time*0.02) * 0.35 : pal(s.g*0.012 + time*0.05);
          float ridge = smoothstep(0.75, 1.0, s.r) * (1. - s.b);
          col = base * (amb + dif*1.1) + pal(s.g*0.012 + 0.4) * ridge * 1.4;
          col += vec3(1.)*pow(clamp(dot(reflect(-L, n), -rd),0.,1.), 24.) * 0.25;
          col *= mix(0.3, 1., smoothstep(0.25, 0.75, s.r));   // low flat ground sinks into shadow; the spiky tops catch the light
          col = mix(col, sky, smoothstep(0.25 + camH, 0.86 + camH * 1.6, t));
        }
        float v = smoothstep(1.25, 0.25, length(vUv-0.5)*1.6);
        col *= mix(0.5,1.,v);
        // tuning out: the picture breaks up into television static
        vec2 fc = floor(gl_FragCoord.xy / 2.);
        float n = fract(sin(dot(fc + floor(time * 30.) * vec2(17.3, 41.7), vec2(12.9898, 78.233))) * 43758.5453);
        float scan = 0.82 + 0.18 * sin(gl_FragCoord.y * 1.6 + time * 40.);
        float roll2 = smoothstep(0.0, 0.08, fract(vUv.y * 0.7 - time * 0.9)) * 0.25 + 0.75;
        vec3 stat = vec3(0.28 + 0.4 * n) * scan * roll2;
        col = mix(col, stat, fade);
        gl_FragColor = vec4(col, 1.);
      }`
  }));
  quad.frustumCulled = false; quad.renderOrder = -1; scene.add(quad);
  // path through the complex plane along the edge of the set: [re, im, scale]
  const WP = [
    [-1.6, 0.0, 0.5], [-1.3, 0.06, 0.3], [-1.0, 0.27, 0.16], [-0.82, 0.19, 0.07], [-0.758, 0.11, 0.025], [-0.7475, 0.112, 0.009],
    [-0.7445, 0.1255, 0.003], [-0.74375, 0.1308, 0.001], [-0.74366, 0.13175, 0.0003], [-0.7436441, 0.1318249, 0.00008],
  ];
  const pathRe = new THREE.CatmullRomCurve3(WP.map(([x, y, s]) => new V3(x, y, Math.log(s))));
  scene.add(new THREE.AmbientLight(0xffffff, 1.2));
  const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(1, 2, 3); scene.add(dl);
  // memory props flying past
  const props = [];
  const R = Math.random;
  const makeProp = () => {
    const g = new THREE.Group();
    const k = Math.floor(R() * 4);
    if (T.prop === 'bread') {
      if (k === 0) { const m = mesh(G.cap(0.25, 0.7, 6), mat(0xc77b35)); m.rotation.z = Math.PI / 2; g.add(m); }
      if (k === 1) { const m = mesh(G.cyl(0.07, 0.07, 1.4, 6), mat(0xd9b07a)); m.rotation.z = Math.PI / 2; g.add(m); [-1, 1].forEach(s => { const h = mesh(G.cyl(0.04, 0.04, 0.3, 5), mat(0x8a5e3c), s * 0.85, 0, 0); h.rotation.z = Math.PI / 2; g.add(h); }); }
      if (k === 2) { const m = mesh(G.box(0.7, 0.9, 0.01), new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0x332a1a })); g.add(m); for (let i = 0; i < 5; i++) g.add(mesh(G.box(0.5, 0.02, 0.012), mat(0x8a6a4c), 0, 0.3 - i * 0.13, 0.01)); }
      if (k === 3) { const m = mesh(G.sph(0.3, 1), mat(0xe8a85a)); m.scale.set(1.2, 0.7, 1); g.add(m); }
    } else if (T.prop === 'clock') {
      if (k === 0) { const m = mesh(G.cyl(0.4, 0.4, 0.1, 24), mat(0xc9983f, { metalness: 0.7, roughness: 0.3 })); m.rotation.x = Math.PI / 2; g.add(m); }
      if (k === 1) { const m = mesh(G.cyl(0.3, 0.3, 0.08, 24), mat(0xf3e9d2)); m.rotation.x = Math.PI / 2; g.add(m); g.add(mesh(G.box(0.04, 0.22, 0.02), mat(0x222222), 0, 0.1, 0.05)); }
      if (k === 2) { g.add(mesh(G.box(0.5, 0.3, 0.3, 0.05), mat(0x5a6a7a, { metalness: 0.4 }))); g.add(mesh(G.box(0.3, 0.05, 0.05), mat(0x333333), 0, 0.18, 0)); }
      if (k === 3) { g.add(mesh(G.box(0.6, 0.45, 0.01), new THREE.MeshStandardMaterial({ color: 0xfff8e8, emissive: 0x332a1a }))); g.add(mesh(G.sph(0.08, 1), mat(0xffd84a), 0.15, 0.1, 0.01)); }
    } else if (T.prop === 'home') {
      if (k === 0) { g.add(mesh(G.box(0.6, 0.6, 0.6, 0.06), mat(0x8a5a3a, { detail: 'wood' }))); }
      if (k === 1) { const m = mesh(new THREE.TorusGeometry(0.25, 0.04, 8, 20), mat(0xd8b040, { metalness: 0.8, roughness: 0.2 })); g.add(m); }
      if (k === 2) { g.add(mesh(G.box(0.5, 0.06, 0.35, 0.02), mat(0xf0ece0, { detail: 'fabric' }))); }
      if (k === 3) { g.add(mesh(G.cyl(0.15, 0.12, 0.3, 12), mat(0xe8e8f0))); }
    } else {
      if (k === 0) { const m = mesh(G.box(0.08, 0.08, 2.2), mat(0xb08a5c)); g.add(m); g.add(mesh(G.box(0.25, 0.03, 0.5), mat(0xb08a5c), 0, 0, 1.2)); }
      if (k === 1) { g.add(mesh(new THREE.TorusGeometry(0.4, 0.07, 6, 14), mat(0xcbb48a))); }
      if (k === 2) { g.add(mesh(G.box(0.7, 0.9, 0.06), mat(0x5a3c2b))); g.add(mesh(G.box(0.55, 0.75, 0.07), new THREE.MeshStandardMaterial({ color: 0x9fb0c8, emissive: 0x223344 }))); }
      if (k === 3) { g.add(mesh(G.cyl(0.25, 0.45, 0.6, 10), mat(0x6f6a50, { metalness: 0.6, roughness: 0.4 }))); }
    }
    const a = R() * Math.PI * 2, r = 1.4 + R() * 3.5;
    g.position.set(Math.cos(a) * r * 1.2, 0.6 + Math.abs(Math.sin(a)) * 1.6, -40 - R() * 40);
    g.userData.spin = new V3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(3);
    scene.add(g); props.push(g);
  };
  for (let i = 0; i < 26; i++) makeProp();
  const dust = particles({ count: 400, area: [14, 14, 80], center: [0, -7, -40], color: T.prop === 'bread' || T.prop === 'clock' ? 0xfff2d0 : 0xcfe0ff, size: 0.08, seed: 12 });
  scene.add(dust);
  const level = {
    lookId: 'tunnel', scene, colliders: [], interactables: [], playerActive: false, bloom: { strength: 0.55, radius: 0.6, threshold: 0.82 }, fov: 80, resScale: 0.7,
    progress: 0, speed: 1,
    update(dt, t) {
      u.time.value = t; u.res.value.set(innerWidth, innerHeight);
      const k = Math.min(0.999, level.progress);
      const e = k * 0.55 + k * k * (3 - 2 * k) * 0.45;
      const p = pathRe.getPoint(e), tg = pathRe.getTangent(Math.min(0.999, e + 0.004));
      hu.cx.value = p.x; hu.cy.value = p.y; hu.scale.value = Math.exp(p.z);
      const wantHead = Math.atan2(tg.x, tg.y);
      let dh = wantHead - hu.head.value; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      hu.head.value += dh * Math.min(1, dt * 2.2);
      u.roll.value = -dh * 0.7 + Math.sin(t * 0.9) * 0.04;
      const dive = smooth(Math.min(1, k / 0.16));
      u.camH.value = lerp(0.45, 0.225, dive) + Math.sin(t * 1.7) * 0.006;
      u.pitch.value = lerp(0.8, 0.3, dive);
      const r = game.renderer; const prev = r.getRenderTarget(); r.setRenderTarget(RT); r.render(hScene, hCam); r.setRenderTarget(prev);
      game.camera.position.set(0, 0, 0); game.camera.rotation.set(0, 0, u.roll.value);
      props.forEach(pr => {
        pr.position.z += dt * (34 + k * 30);
        pr.rotation.x += pr.userData.spin.x * dt; pr.rotation.y += pr.userData.spin.y * dt;
        if (pr.position.z > 2) { pr.position.z = -70 - Math.random() * 20; }
      });
      dust.position.z = (dust.position.z + dt * 40) % 40;
      if (game.audio.tunnelFilter) game.audio.tunnelFilter.frequency.value = 300 + k * 2200;
    },
    setFade(f) { u.fade.value = f; }
  };
  return level;
}

// ---------- the whole ritual ----------
export async function enterDream(game, village, key, { short = false, prep = null } = {}) {
  let doomed = false; const tutDream = !game.flags.breathTut; // no surprise nightmare on your very first dream
  const ui = game.ui, P = game.player, cam = game.camera, A = game.audio;
  const C = village.chairs[key];
  ui.prompt(''); ui.objective('');
  village.playerActive = false;
  if (!short) {
    // --- sit ---
    const seat = C.chair.position.clone(); const yaw = C.seatYaw;
    const from = cam.position.clone(), fromYaw = P.yaw, fromPitch = P.pitch;
    const winP = C.win.p;
    const eye = seat.clone().add(new V3(0, 1.12, 0)).addScaledVector(new V3(Math.sin(yaw), 0, Math.cos(yaw)), 0.05);
    const targetYaw = Math.atan2(-(winP.x - eye.x), -(winP.z - eye.z));
    const targetPitch = Math.atan2(winP.y - 0.35 - eye.y, Math.hypot(winP.x - eye.x, winP.z - eye.z));
    let dYaw = targetYaw - fromYaw; dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
    await game.anim(1.6, k => { const e = smooth(k); cam.position.lerpVectors(from, eye, e); cam.rotation.set(lerp(fromPitch, targetPitch, e), fromYaw + dYaw * e, 0); });
    village.portal(key, true);
    // body in the chair (hidden while we're "in" it)
    const look = insomniacLook(game.gender);
    const body = village.chairBody;
    body.position.copy(seat); body.rotation.y = yaw + Math.PI; body.visible = false;
    if (!body.userData.lan) { const lan = makeLantern(false); lan.position.set(0.38, 0.06, 0.3); body.add(lan); body.userData.lan = lan; }
    village.scene.add(body);
    // --- breathe ---
    const r = ring(); const guide = r.querySelector('.r-guide'), you = r.querySelector('.r-you'), dots = r.querySelector('.r-dots'), hint = r.querySelector('.r-hint');
    guide.style.borderColor = '#ffffffbb'; guide.style.boxShadow = '0 0 18px #ffffff55'; you.style.borderColor = '#ffc46b'; you.style.boxShadow = '0 0 34px #ffc46b88, 0 0 30px #ffc46b66 inset';
    r.style.opacity = 1; hint.textContent = `You can hear ${THEMES[key].name} breathing through the glass. Hold E as the ring grows. Let go as it shrinks.`;
    // the very first time you ever breathe with someone, it's a gentle tutorial: slower, forgiving, coached, can't fail
    const tut = !game.flags.breathTut;
    hint.style.bottom = tut ? '3%' : '13%'; hint.style.fontSize = tut ? '21px' : '23px';
    let matched = 0, cyc = 0, inSc = 0.45; const IN = tut ? 5 : 3.6, OUT = tut ? 5 : 3.6, rate = tut ? 0.3 : 0.2;
    A.bed(null);
    const coach = (want, h) => {
      if (!tut) return;
      hint.innerHTML = `<b style="font:800 26px Nunito,sans-serif;letter-spacing:.08em;color:${h === want ? '#8dffa0' : '#fff'}">${want ? 'HOLD&nbsp;E' : 'LET&nbsp;GO'}</b><br>${want ? 'The white ring is growing. Breathe in.' : 'The white ring is shrinking. Breathe out.'}${h === want ? ' <span style="color:#8dffa0">✓ Perfect</span>' : ''}`;
      guide.style.borderColor = h === want ? '#8dffa0cc' : '#ffffffbb';
    };
    if (tut) {
      hint.innerHTML = `<b style="font:800 22px Nunito,sans-serif;color:#ffc46b">Breathing lesson</b><br>The <b>white ring</b> is ${THEMES[key].name}'s breath. The <b style="color:#ffc46b">gold ring</b> is yours.<br>Hold <b>E</b> to make yours grow. Let go to make it shrink. Keep them together.<br><br><b>Press E when you're ready.</b>`;
      dots.textContent = '○○○';
      while (!window.__autobreathe && game.input.held('KeyE')) await wait(50);
      while (!(window.__autobreathe || game.input.held('KeyE'))) await wait(50);
      while (!window.__autobreathe && game.input.held('KeyE')) await wait(50);
    }
    while (matched < 3) {
      let score = 0, n = 0;
      A.sfx('breathIn', 0.9);
      await game.anim(IN, (k, dt) => { const g = 0.45 + 0.55 * smooth(k); guide.style.transform = `scale(${g})`; const h = window.__autobreathe ? true : game.input.held('KeyE'); inSc = clamp(inSc + (h ? 1 : -1) * dt * rate, 0.45, 1); you.style.transform = `scale(${inSc})`; score += h ? 1 : 0; n++; coach(true, h); });
      A.sfx('breathOut', 0.9);
      await game.anim(OUT, (k, dt) => { const g = 1 - 0.55 * smooth(k); guide.style.transform = `scale(${g})`; const h = window.__autobreathe ? false : game.input.held('KeyE'); inSc = clamp(inSc + (h ? 1 : -1) * dt * rate, 0.45, 1); you.style.transform = `scale(${inSc})`; score += h ? 0 : 1; n++; coach(false, h); });
      cyc++;
      if (score / n > (tut ? 0.45 : 0.62)) {
        matched++; A.sfx('chime', 0.6);
        game.setFx({ desat: matched * 0.3, vig: 0.35 + matched * 0.25, warp: matched * 0.15 });
        hint.textContent = ['Again. Slower.', 'Your heartbeat slows to match theirs.', ''][matched - 1];
        if (tut) { hint.innerHTML = ['<span style="color:#8dffa0">Nice! That\'s one.</span> Two more just like it.', '<span style="color:#8dffa0">Two!</span> One more. You\'ve got this.', ''][matched - 1]; await wait(900); }
      } else if (tut) {
        hint.innerHTML = 'Close! Hold <b>E</b> while the white ring grows, let go while it shrinks. Try again.'; await wait(1400);
      } else if (key !== 'wren') {
        // you lost the rhythm: your breath catches, and something else gets in first
        doomed = true; A.sfx('sting', 0.8); A.sfx('gasp', 0.8);
        hint.textContent = 'Your breath catches. Something else slips in with you…';
        guide.style.borderColor = you.style.borderColor = '#e0141a'; guide.style.boxShadow = you.style.boxShadow = '0 0 40px #ff000088';
        game.setFx({ desat: 0.6, vig: 1.1, aberr: 1.5, tintAmt: 0.3 }); game.player.shake = 1;
        await wait(1500);
        break;
      } else hint.textContent = cyc > 4 ? 'Just follow the ring. In as it grows… out as it shrinks.' : 'Not quite. Breathe with them.';
      dots.textContent = '●'.repeat(matched) + '○'.repeat(3 - matched);
    }
    r.style.opacity = 0;
    if (tut && matched >= 3) { game.flags.breathTut = true; hint.textContent = ''; }
    // --- leave the body --- (you only turn round to see yourself the first time, in Marta's bakery)
    const lookBack = key === 'marta' && !game.flags.sawSelf;
    game.flags.sawSelf = true;
    body.visible = lookBack;
    // open, staring eyes: the body does not sleep
    A.sfx('whoosh', 0.8); A.bed('void');
    const p0 = cam.position.clone();
    const back = seat.clone().add(new V3(Math.sin(yaw) * -2.6, 2.4, Math.cos(yaw) * -2.6)).add(new V3(Math.sin(yaw) * 0, 0, 0));
    const face = seat.clone().add(new V3(0, 1.2, 0));
    // rise up and turn around to look at yourself
    const front = seat.clone().add(new V3(-Math.sin(yaw + Math.PI) * 0, 0, 0));
    const aboveFront = seat.clone().add(new V3(Math.sin(yaw) * 1.6, 1.9, Math.cos(yaw) * 1.6));
    // our facing direction while sitting is toward the window (opposite of yaw vector), so "in front of you" is toward the window
    const toWin = new V3(winP.x - seat.x, 0, winP.z - seat.z).normalize();
    const hover = seat.clone().addScaledVector(toWin, 1.3).add(new V3(0, 1.75, 0));
    const lookAt = new THREE.Matrix4(); const q0 = cam.quaternion.clone(), q1 = new THREE.Quaternion();
    lookAt.lookAt(hover, face, new V3(0, 1, 0)); q1.setFromRotationMatrix(lookAt);
    if (lookBack) {
      await game.anim(3.2, k => { const e = smooth(k); cam.position.lerpVectors(p0, hover, e); cam.position.y += Math.sin(k * Math.PI) * 0.3; cam.quaternion.slerpQuaternions(q0, q1, e); });
      ui.whisper(game.gender === 'f' ? 'Your body stays in the chair. Eyes wide open. She still can’t sleep.' : 'Your body stays in the chair. Eyes wide open. He still can’t sleep.', '', 3.6);
      await wait(2600);
    } else {
      // already know what you'd see back there: just float up out of yourself toward the window
      const up = p0.clone().add(new V3(0, 0.45, 0)).addScaledVector(toWin, 0.4);
      await game.anim(1.4, k => { cam.position.lerpVectors(p0, up, smooth(k)); });
    }
    // drift through the window
    const p1 = cam.position.clone(), q2 = cam.quaternion.clone(), q3 = new THREE.Quaternion();
    // stop just short of the glass: the window floods with light and the light becomes the fractal
    const side = Math.sign(C.win.n.dot(new V3().subVectors(p1, winP))) || 1;
    const win = winP.clone().addScaledVector(C.win.n, side * 0.35);
    lookAt.lookAt(p1, winP, new V3(0, 1, 0)); q3.setFromRotationMatrix(lookAt);
    await game.anim(0.9, k => cam.quaternion.slerpQuaternions(q2, q3, smooth(k)));
    A.sfx('whoosh', 1);
    game.setFx({ warp: 0.8, aberr: 1, desat: 0.2 });
    whiteOut.style.transition = 'none'; whiteOut.style.opacity = 0;
    await game.anim(1.8, k => { const e = k * k; cam.position.lerpVectors(p1, win, e); whiteOut.style.opacity = smooth(clamp((k - 0.35) / 0.65, 0, 1)); });
    whiteOut.style.opacity = 1;
    village.scene.remove(body);
  }
  // --- fractal dive ---
  const tun = createTunnel(game, key);
  game.setLevel(tun);
  requestAnimationFrame(() => requestAnimationFrame(() => { whiteOut.style.transition = 'opacity 1.1s ease-out'; whiteOut.style.opacity = 0; }));
  game.setFx({ warp: 0.2, aberr: 0.6, desat: 0, vig: 0.4 }, true);
  A.bed('tunnel');
  if (prep) { await new Promise(r => setTimeout(r, 30)); prep(); }
  const dur = short ? 2.5 : 13;
  await game.anim(dur, k => { tun.progress = k; tun.setFade(Math.max(0, (k - 0.88) / 0.12)); });
  playStatic(900); A.sfx('rumble', 0.5);
  A.sfx('fall', 1);
  // one time in twenty, something else is waiting in the static first
  if (!short && key !== 'wren' && !(tutDream && !window.__forceNightmare) && (doomed || window.__forceNightmare || Math.random() < 1 / 20)) { await nightmare(game); return 'nightmare'; }
}

// a nightmare that ambushes you on the way into a dream; when it ends, you fall on into the dream you were heading for
async function nightmare(game) {
  const pick = window.__forceNightmare || (Math.random() < 0.5 ? 'face' : 'house');
  const m = pick === 'face' ? await import('./nightmare.js') : await import('./mansion.js');
  const L = pick === 'face' ? m.createNightmare(game) : m.createMansion(game);
  L.inGame = true;
  const done = new Promise(res => { L.onWin = res; });
  // the warning: big, red, shaking
  const tag = document.createElement('div');
  tag.textContent = 'NIGHTMARE!';
  tag.style.cssText = "position:fixed;inset:0;display:grid;place-items:center;z-index:40;pointer-events:none;background:#000;font:700 clamp(64px,13vw,170px)/1 'Cormorant Garamond',serif;letter-spacing:.06em;color:#e0141a;text-shadow:0 0 30px #ff0000aa,0 0 80px #a0000088;opacity:0;transition:opacity .25s";
  document.body.append(tag);
  await wait(120); tag.style.opacity = 1; game.audio.sfx('sting', 1); game.audio.sfx('rumble', 1);
  const t0 = performance.now(); const jit = setInterval(() => { const k = (performance.now() - t0) / 1000; tag.style.transform = `translate(${(Math.random() - 0.5) * 14}px,${(Math.random() - 0.5) * 10}px) scale(${1 + k * 0.05})`;  }, 50);
  await wait(2200);
  game.setFx({ desat: 0, vig: 0.35, warp: 0, aberr: 0, dark: 0, tintAmt: 0 }, true);
  game.setLevel(L);
  game.ui.fade(false, 300);
  L.start();
  tag.style.transition = 'opacity .9s'; tag.style.opacity = 0; setTimeout(() => { clearInterval(jit); tag.remove(); }, 1000);
  await done;
  playStatic(900);
  game.setFx({ desat: 0, vig: 0.35, warp: 0, aberr: 0, dark: 0, tintAmt: 0 }, true);
  game.ui.objective(''); game.ui.inventory([]);
  await wait(500);
}
