// The "look": how every scene is lit and finished on screen.
// Village = grounded daylight realism (sky light, soft contact shadows, haze in the valleys).
// Dreams = "lucid film": light shafts through the dream, glowing halation, coloured haze and a film grade per dream.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';

// RenderPass that remembers which depth buffer the scene went into, so later passes can read it
export class DepthRenderPass extends RenderPass {
  render(renderer, writeBuffer, readBuffer, dt, mask) { super.render(renderer, writeBuffer, readBuffer, dt, mask); this.depth = readBuffer.depthTexture; }
}
export function addDepth(composer) {
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
    if (rt.depthTexture) continue;
    const dt = new THREE.DepthTexture(rt.width, rt.height); dt.type = THREE.UnsignedIntType;
    rt.depthTexture = dt; rt.depthBuffer = true;
  }
}

// ---------- atmosphere: height haze, sun scattering and light shafts (reads scene depth) ----------
const AtmosShader = {
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null },
    projInv: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) }, sunScreen: { value: new THREE.Vector2(0.5, 0.5) }, sunVis: { value: 0 },
    hazeCol: { value: new THREE.Color(0.7, 0.75, 0.85) }, hazeDen: { value: 0 }, hazeFall: { value: 0.08 }, hazeBase: { value: 0 }, scatter: { value: 0.6 }, skyHaze: { value: 0.25 },
    rayStr: { value: 0 }, rayLen: { value: 0.75 }, rayDecay: { value: 0.965 }, rayBright: { value: 0 }, rayThr: { value: 0.85 }, aspect: { value: 1.7 }, time: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse, tDepth; uniform mat4 projInv, camWorld; uniform vec3 camPos, sunDir, sunCol, hazeCol;
    uniform vec2 sunScreen; uniform float sunVis, hazeDen, hazeFall, hazeBase, scatter, skyHaze, rayStr, rayLen, rayDecay, rayBright, rayThr, aspect, time;
    varying vec2 vUv;
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    void main(){
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float d = texture2D(tDepth, vUv).r;
      vec4 vp = projInv * vec4(vUv * 2. - 1., d * 2. - 1., 1.); vp /= vp.w;
      vec3 wp = (camWorld * vec4(vp.xyz, 1.)).xyz;
      bool sky = d > 0.99999;
      vec3 rd = normalize(wp - camPos);
      float dist = sky ? 2500. : length(wp - camPos);
      float mu = max(dot(rd, sunDir), 0.);
      if (hazeDen > 0.) {
        float fy = rd.y * hazeFall;
        float base = hazeDen * exp(-(camPos.y - hazeBase) * hazeFall);
        float od = base * dist * (abs(fy * dist) > 1e-3 ? (1. - exp(-fy * dist)) / (fy * dist) : 1.);
        float a = 1. - exp(-od);
        if (sky) a *= skyHaze;
        vec3 hc = hazeCol + sunCol * (pow(mu, 6.) * 0.6 + pow(mu, 48.) * 0.8) * scatter;
        col = mix(col, hc, clamp(a, 0., 1.));
      }
      #if RAYS > 0
      if (rayStr > 0. && sunVis > 0.) {
        vec2 dl = (sunScreen - vUv) * rayLen / float(RAYS);
        vec2 p = vUv + dl * ign(gl_FragCoord.xy + time * 60.);
        float w = 1., acc = 0.;
        for (int i = 0; i < RAYS; i++) {
          float sd = texture2D(tDepth, p).r;
          vec3 sc = texture2D(tDiffuse, p).rgb;
          float lit = mix(step(0.99999, sd) * (0.35 + lum(sc)), smoothstep(rayThr, rayThr + 0.6, lum(sc)) * lum(sc), rayBright);
          acc += lit * w; w *= rayDecay; p += dl;
        }
        acc /= float(RAYS);
        vec2 dv = (vUv - sunScreen) * vec2(aspect, 1.);
        float fall = 1. / (1. + dot(dv, dv) * 6.);
        col += sunCol * acc * rayStr * sunVis * fall;
      }
      #endif
      gl_FragColor = vec4(col, 1.);
    }`
};
export class AtmosPass extends Pass {
  constructor(rp, camera) {
    super(); this.rp = rp; this.camera = camera; this.rays = 0;
    this.mat = new THREE.ShaderMaterial({ ...AtmosShader, uniforms: THREE.UniformsUtils.clone(AtmosShader.uniforms), defines: { RAYS: 0 }, depthTest: false, depthWrite: false });
    this.u = this.mat.uniforms; this.quad = new FullScreenQuad(this.mat);
    this._v = new THREE.Vector3();
  }
  setRays(n) { if (n === this.rays) return; this.rays = n; this.mat.defines.RAYS = n; this.mat.needsUpdate = true; }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.u, c = this.camera;
    u.tDiffuse.value = readBuffer.texture; u.tDepth.value = this.rp.depth || readBuffer.depthTexture;
    u.projInv.value.copy(c.projectionMatrixInverse); u.camWorld.value.copy(c.matrixWorld); c.getWorldPosition(u.camPos.value);
    u.aspect.value = c.aspect;
    // where the light source sits on screen
    const v = this._v.copy(u.sunDir.value).multiplyScalar(1000).add(u.camPos.value).project(c);
    u.sunScreen.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    const fwd = c.getWorldDirection(this._v.clone());
    const facing = fwd.dot(u.sunDir.value);
    u.sunVis.value = THREE.MathUtils.smoothstep(facing, 0.0, 0.45) * (v.z < 1 ? 1 : 0);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

// ---------- finish: edge smoothing, colour grade, film grain (runs on the final display image) ----------
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null }, res: { value: new THREE.Vector2(1280, 720) }, aa: { value: 1 },
    contrast: { value: 1.05 }, sat: { value: 1.08 }, lift: { value: new THREE.Vector3(0, 0, 0) }, gain: { value: new THREE.Vector3(1, 1, 1) },
    shadowTint: { value: new THREE.Color(0.5, 0.5, 0.5) }, highTint: { value: new THREE.Color(0.5, 0.5, 0.5) }, split: { value: 0 },
    grain: { value: 0.025 }, time: { value: 0 }, sharpen: { value: 0 }, fade: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 res; uniform float aa, contrast, sat, split, grain, time, sharpen, fade; uniform vec3 lift, gain, shadowTint, highTint;
    varying vec2 vUv;
    float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
    vec3 softLight(vec3 a, vec3 b){ return mix(2.*a*b + a*a*(1.-2.*b), sqrt(a)*(2.*b-1.) + 2.*a*(1.-b), step(0.5, b)); }
    void main(){
      vec2 px = 1. / res;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (aa > 0.) { // compact FXAA-style: blend along the edge where luma changes sharply
        vec3 n = texture2D(tDiffuse, vUv + vec2(0., px.y)).rgb, s = texture2D(tDiffuse, vUv - vec2(0., px.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(px.x, 0.)).rgb, w = texture2D(tDiffuse, vUv - vec2(px.x, 0.)).rgb;
        float lc = lum(c), ln = lum(n), ls = lum(s), le = lum(e), lw = lum(w);
        float mn = min(lc, min(min(ln, ls), min(le, lw))), mx = max(lc, max(max(ln, ls), max(le, lw)));
        float range = mx - mn;
        if (range > max(0.04, mx * 0.12)) {
          vec2 dir = vec2(-((ln + ls) - (le + lw)), (le + lw) - (ln + ls)) ;
          dir = normalize(vec2((ls - ln), (le - lw)) + 1e-5) ;
          vec2 tdir = vec2(-dir.y, dir.x) * px;
          vec3 a1 = texture2D(tDiffuse, vUv + tdir * 0.5).rgb + texture2D(tDiffuse, vUv - tdir * 0.5).rgb;
          vec3 a2 = texture2D(tDiffuse, vUv + tdir * 1.5).rgb + texture2D(tDiffuse, vUv - tdir * 1.5).rgb;
          c = mix(c, (a1 * 0.6 + a2 * 0.4) * 0.5, clamp(range * 3., 0., 0.85) * aa);
        } else if (sharpen > 0.) {
          c += (c * 4. - n - s - e - w) * sharpen * 0.25;
        }
      }
      c = max(c, 0.);
      // lift / gain, contrast around mid grey, saturation
      c = c * gain + lift * (1. - c);
      c = (c - 0.5) * contrast + 0.5;
      float l = lum(c);
      c = mix(vec3(l), c, sat);
      // split tone: tint shadows and highlights separately
      if (split > 0.) { float t = smoothstep(0.1, 0.9, l); vec3 tone = mix(shadowTint, highTint, t); c = mix(c, softLight(clamp(c, 0., 1.), tone), split); }
      c = mix(c, vec3(lum(c)) * 0.85 + 0.08, fade);
      c += (h(vUv * res) - 0.5) * grain * (1. - l * 0.6);
      gl_FragColor = vec4(c, 1.);
    }`
};
export class FinishPass extends Pass {
  constructor() { super(); this.mat = new THREE.ShaderMaterial({ ...FinishShader, uniforms: THREE.UniformsUtils.clone(FinishShader.uniforms), depthTest: false, depthWrite: false }); this.u = this.mat.uniforms; this.quad = new FullScreenQuad(this.mat); }
  setSize(w, h) { this.u.res.value.set(w, h); }
  render(renderer, writeBuffer, readBuffer) { this.u.tDiffuse.value = readBuffer.texture; renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer); }
}

// ---------- the looks ----------
// grade: contrast, sat, split (amount), shadow/high tints (soft-light colours, 0.5 grey = no change), lift, gain, grain, fade
// haze: density, falloff with height, base height, colour (null = scene fog colour), scatter (sun glow in the haze), sky
// rays: strength, length, decay, bright (0 = shafts from the sky, 1 = shafts from bright things such as windows and lamps)
// bloom: the halation glow (strength, radius, threshold, tint)
// env: how much the sky lights the scene (image-based light)
const D = (o) => Object.assign({
  grade: { contrast: 1.06, sat: 1.06, split: 0.25, shadowTint: 0x5c6a80, highTint: 0x9a8a70, lift: [0, 0, 0], gain: [1, 1, 1], grain: 0.02, fade: 0 },
  haze: null, rays: null, env: 0.55, bloomTint: 0xffffff, tone: 'agx', exposure: 1,
}, o);
export const LOOKS = {
  // ---- waking world: natural, honest light ----
  village_day: D({ grade: { contrast: 1.08, sat: 1.1, split: 0.22, shadowTint: 0x4a5a78, highTint: 0xb09468, grain: 0.016 }, haze: { den: 0.0035, fall: 0.05, base: 0, scatter: 0.9, sky: 0.08 }, rays: { str: 0.45, len: 0.8, decay: 0.97 }, env: 0.35, hemi: 0.7, exposure: 1.0 }),
  village_day2: D({ grade: { contrast: 1.08, sat: 1.1, split: 0.26, shadowTint: 0x4e5c7c, highTint: 0xb89468, grain: 0.016 }, haze: { den: 0.0035, fall: 0.05, base: 0, scatter: 1.0, sky: 0.08 }, rays: { str: 0.5, len: 0.8, decay: 0.97 }, env: 0.35, hemi: 0.7, exposure: 1.0 }),
  village_dusk: D({ grade: { contrast: 1.1, sat: 1.18, split: 0.4, shadowTint: 0x4a4a80, highTint: 0xc08060, grain: 0.022 }, haze: { den: 0.012, fall: 0.07, base: 0, scatter: 1.4, sky: 0.2 }, rays: { str: 0.9, len: 0.85, decay: 0.97 }, env: 0.5, exposure: 1.2 }),
  village_night: D({ grade: { contrast: 1.1, sat: 1.0, split: 0.45, shadowTint: 0x384a80, highTint: 0xb0a080, lift: [0.0, 0.01, 0.03], grain: 0.03 }, haze: { den: 0.01, fall: 0.09, base: 0, scatter: 0.5, sky: 0.1 }, rays: { str: 0.35, len: 0.7, decay: 0.96 }, env: 0.4, exposure: 1.45 }),
  village_storm: D({ grade: { contrast: 1.15, sat: 0.75, split: 0.35, shadowTint: 0x3a4a5a, highTint: 0x8a9aa0, grain: 0.035 }, haze: { den: 0.03, fall: 0.06, base: 0, scatter: 0.2, sky: 0.3 }, env: 0.35, exposure: 1.2 }),
  // ---- dreams: lucid film ----
  bread: D({ grade: { contrast: 1.08, sat: 1.12, split: 0.45, shadowTint: 0x7a4a5a, highTint: 0xd8a860, lift: [0.03, 0.015, 0.0], grain: 0.03 }, haze: { den: 0.01, fall: 0.03, base: 0, scatter: 1.6, sky: 0.3 }, rays: { str: 1.2, len: 0.9, decay: 0.975 }, bloomTint: 0xffc890, env: 0.6, exposure: 1.1 }),
  cathedral: D({ grade: { contrast: 1.1, sat: 1.1, split: 0.5, shadowTint: 0x2a4a7a, highTint: 0x9adcd8, lift: [0, 0.015, 0.035], grain: 0.03 }, haze: { den: 0.02, fall: 0.02, base: 0, scatter: 1.2, sky: 0.4 }, rays: { str: 1.6, len: 0.95, decay: 0.98, bright: 1, thr: 0.55 }, bloomTint: 0xa8d8ff, env: 0.5, exposure: 1.15 }),
  couple: D({ grade: { contrast: 1.04, sat: 1.0, split: 0.45, shadowTint: 0x6a5a7a, highTint: 0xe8b8a0, lift: [0.035, 0.03, 0.03], grain: 0.03, fade: 0.05 }, haze: { den: 0.012, fall: 0.03, base: 0, scatter: 1.4, sky: 0.3 }, rays: { str: 1.0, len: 0.9, decay: 0.975, bright: 1, thr: 0.6 }, bloomTint: 0xffd0c0, env: 0.5, exposure: 1.08 }),
  keeper: D({ grade: { contrast: 1.1, sat: 1.05, split: 0.5, shadowTint: 0x2a3a6a, highTint: 0xc8d8f0, lift: [0, 0.01, 0.03], grain: 0.03 }, haze: { den: 0.014, fall: 0.05, base: 0, scatter: 1.4, sky: 0.2 }, rays: { str: 1.3, len: 0.9, decay: 0.975, bright: 1, thr: 0.6 }, bloomTint: 0xc0d8ff, env: 0.5, exposure: 1.1 }),
  overtime: D({ grade: { contrast: 1.14, sat: 1.05, split: 0.5, shadowTint: 0x3a5060, highTint: 0xe8a060, grain: 0.035 }, haze: { den: 0.016, fall: 0.025, base: 0, scatter: 1.5, sky: 0.3 }, rays: { str: 1.4, len: 0.9, decay: 0.975, bright: 1, thr: 0.6 }, bloomTint: 0xffb070, env: 0.6, exposure: 1.05 }),
  wren: D({ grade: { contrast: 1.05, sat: 1.1, split: 0.2, shadowTint: 0x6a7aa0, highTint: 0xf0d8a0, lift: [0.02, 0.02, 0.02], grain: 0.025 }, haze: { den: 0.006, fall: 0.03, base: 0, scatter: 1.2, sky: 0.15 }, rays: { str: 0.7, len: 0.8, decay: 0.97 }, bloomTint: 0xfff0d0, env: 0.6, exposure: 1.1 }),
  mansion: D({ grade: { contrast: 1.18, sat: 0.85, split: 0.5, shadowTint: 0x2a3a40, highTint: 0xc89a6a, grain: 0.045 }, haze: { den: 0.03, fall: 0.04, base: 0, scatter: 1.0, sky: 0.3 }, rays: { str: 1.4, len: 0.85, decay: 0.97, bright: 1, thr: 0.5 }, bloomTint: 0xffc090, env: 0.3, exposure: 1.1 }),
  nightmare: D({ grade: { contrast: 1.2, sat: 0.9, split: 0.55, shadowTint: 0x3a1020, highTint: 0xf0d0b0, grain: 0.05 }, haze: { den: 0.02, fall: 0.03, base: 0, scatter: 1.5, sky: 0.3 }, rays: { str: 1.8, len: 0.95, decay: 0.98, bright: 1, thr: 0.55 }, bloomTint: 0xffc8a0, env: 0.2, exposure: 1.05 }),
  tunnel: D({ grade: { contrast: 1.08, sat: 1.15, split: 0.4, shadowTint: 0x3a2a6a, highTint: 0xe8c8ff, grain: 0.03 }, rays: { str: 1.2, len: 0.9, decay: 0.975, bright: 1, thr: 0.5 }, bloomTint: 0xe0c8ff, env: 0.3 }),
};
LOOKS.default = D({});

const tmpScene = new THREE.Scene();
// light the scene from its own sky (image-based lighting); cheap, so it runs when the sky changes
export function skyEnvironment(renderer, scene, sky, prev) {
  if (!sky) return null;
  const pm = new THREE.PMREMGenerator(renderer);
  const clone = new THREE.Mesh(sky.geometry, sky.material); clone.scale.setScalar(0.05);
  tmpScene.add(clone);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: scene.fog ? scene.fog.color.clone().multiplyScalar(0.35) : 0x302820 }));
  ground.position.y = -2; tmpScene.add(ground);
  const rt = pm.fromScene(tmpScene, 0.02, 0.1, 100);
  tmpScene.remove(clone, ground); ground.geometry.dispose(); ground.material.dispose(); pm.dispose();
  if (prev && prev.dispose) prev.dispose();
  return rt;
}
