import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const V3 = THREE.Vector3;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const smooth = t => t * t * (3 - 2 * t);
export const wait = ms => new Promise(r => setTimeout(r, ms));

// seeded random
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// value noise 2D
const P = new Uint8Array(512);
{ const r = rng(7); const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const hash = (x, y) => P[(P[x & 255] + y) & 255] / 255;
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = smooth(xf), v = smooth(yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}
export function fbm(x, y, oct = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * noise2(x * f, y * f); f *= 2; a *= 0.5; } return s; }

// ---------- procedural surface detail (world-space, no UVs needed) ----------
const DETAIL_GLSL = `
varying vec3 vWPos; varying vec3 vWNrm;
uniform float dScale; uniform float dAmt;
float dh3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float dn3(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(dh3(i),dh3(i+vec3(1,0,0)),f.x),mix(dh3(i+vec3(0,1,0)),dh3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(dh3(i+vec3(0,0,1)),dh3(i+vec3(1,0,1)),f.x),mix(dh3(i+vec3(0,1,1)),dh3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float dfbm(vec3 p){ float s=0.0, a=0.5; for(int i=0;i<4;i++){ s+=a*dn3(p); p*=2.03; a*=0.5; } return s; }
vec3 dPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir){
  vec3 vSigmaX = dFdx(surf_pos); vec3 vSigmaY = dFdy(surf_pos);
  vec3 R1 = cross(vSigmaY, surf_norm); vec3 R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
// returns vec2(colorMul, height)
vec2 dPattern(vec3 p, vec3 n){
  float s = dScale; vec3 q = p*s;
  vec3 an = abs(n);
  vec2 wallUV = an.y > 0.7 ? q.xz : vec2(dot(q, normalize(vec3(-n.z, 0.0, n.x)+vec3(1e-4))), q.y);
  #if DKIND == 1 // noise / generic
    float f = dfbm(q*0.9); return vec2(0.93 + 0.14*f, f);
  #elif DKIND == 2 // wood grain
    float g = dfbm(vec3(q.x*0.5, q.y*3.0, q.z*0.5));
    float rings = sin((q.x+q.z)*5.0 + g*5.0)*0.5+0.5;
    return vec2(0.84 + 0.12*rings + 0.08*g, rings*0.5+g*0.5);
  #elif DKIND == 3 // stone blocks
    vec2 b = wallUV*vec2(1.0, 2.0); b.x += step(1.0, mod(floor(b.y),2.0))*0.5;
    vec2 fb = fract(b); float edge = min(min(fb.x,1.0-fb.x)*2.0, min(fb.y,1.0-fb.y));
    float aa = clamp(fwidth(b.y) * 2.0, 0.0, 0.5);
    float mortar = mix(smoothstep(0.015, 0.06 + aa, edge), 1.0, smoothstep(0.08, 0.35, aa));
    float rnd = dh3(floor(vec3(b, 3.0)));
    float f = dfbm(q*1.5);
    return vec2((0.82 + 0.12*rnd + 0.1*f) * mix(0.68, 1.0, mortar), mortar*0.8 + f*0.2);
  #elif DKIND == 4 // plaster
    float f = dfbm(q*0.6);
    return vec2(0.94 + 0.1*f, f);
  #elif DKIND == 5 // baked crust: blotches
    float f = dfbm(q*1.1); float c = dfbm(q*2.4+3.0);
    return vec2(0.82 + 0.28*f - 0.08*c, f*0.7 + c*0.3);
  #elif DKIND == 6 // grass ground
    float f = dfbm(q*0.5);
    return vec2(0.9 + 0.16*f, f);
  #elif DKIND == 7 // roof shingles
    vec2 b = vec2(q.x+q.z, q.y)*vec2(1.8, 3.0);
    b.x += step(1.0, mod(floor(b.y),2.0))*0.5;
    vec2 fb = fract(b); float sh = smoothstep(0.0, 0.35, fb.y);
    float rnd = dh3(floor(vec3(b, 7.0)));
    return vec2(0.72 + 0.22*sh + 0.1*rnd, sh*0.8);
  #elif DKIND == 8 // bark
    float g = dfbm(vec3(q.x*2.5, q.y*0.35, q.z*2.5));
    return vec2(0.78 + 0.3*g, g);
  #elif DKIND == 9 // leaves / clumps
    float f = dfbm(q*1.6);
    return vec2(0.8 + 0.3*f, f);
  #elif DKIND == 10 // fabric
    float f = dfbm(q*1.2);
    return vec2(0.94 + 0.1*f, f*0.3);
  #elif DKIND == 11 // crumb (airy holes)
    float f = dfbm(q*1.4); float hn = dn3(q*9.0); float aa = fwidth(hn);
    float holes = smoothstep(0.7 - aa, 0.8 + aa, hn) * (1.0 - smoothstep(0.1, 0.3, aa));
    return vec2(0.97 + 0.06*f - holes*0.12, f*0.5 - holes*0.3);
  #else
    return vec2(1.0, 0.0);
  #endif
}
`;
const KINDS = { noise: 1, wood: 2, stone: 3, plaster: 4, crust: 5, grass: 6, roof: 7, bark: 8, leaf: 9, fabric: 10, crumb: 11 };
export function addDetail(m, kind, scale = 1, amt = 1) {
  const k = KINDS[kind] || 1;
  m.defines = { ...(m.defines || {}), DKIND: k };
  m.userData.detail = { kind, scale, amt };
  m.onBeforeCompile = sh => {
    sh.uniforms.dScale = { value: scale }; sh.uniforms.dAmt = { value: amt };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          wp = modelMatrix * wp; vWPos = wp.xyz;
          vec3 on = objectNormal;
          #ifdef USE_INSTANCING
            on = mat3(instanceMatrix) * on;
          #endif
          vWNrm = normalize(mat3(modelMatrix) * on); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + DETAIL_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n#ifndef SW_CHEAP\n  vec2 dPat = dPattern(vWPos, normalize(vWNrm));\n  float dFade = 1.0 - smoothstep(10.0, 55.0, length(vViewPosition));\n  diffuseColor.rgb *= mix(1.0, dPat.x, dAmt * (0.45 + 0.55 * dFade));\n#endif')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifndef SW_CHEAP\n  { vec2 dH = vec2(dFdx(dPat.y), dFdy(dPat.y)) * 0.22 * dAmt * dFade; normal = dPerturb(-vViewPosition, normal, dH, faceDirection); }\n#endif');
  };
  m.customProgramCacheKey = () => 'detail' + k;
  return m;
}

const mats = new Map();
export function mat(color, opts = {}) {
  const { detail, dscale, damt, ...rest } = opts;
  const key = color + JSON.stringify(opts);
  if (mats.has(key)) return mats.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...rest });
  if (detail !== false) addDetail(m, detail || 'noise', dscale || (detail ? 1 : 1.2), damt === undefined ? 1 : damt);
  mats.set(key, m);
  return m;
}
export function glow(color, intensity = 2) {
  return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity, roughness: 1 });
}

export function mesh(geo, material, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}

export function shadowAll(obj, cast = true, recv = true) {
  obj.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = recv; } });
  return obj;
}

// soft round particle sprite texture
let _dot;
export function dotTex() {
  if (_dot) return _dot;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _dot = new THREE.CanvasTexture(c); return _dot;
}

// floating particle field (dust, fireflies, flour, embers)
export function particles({ count = 300, area = [40, 20, 40], center = [0, 0, 0], color = 0xffffff, size = 0.15, opacity = 0.8, drift = [0, 0.2, 0], additive = true, seed = 3 }) {
  const r = rng(seed);
  const pos = new Float32Array(count * 3), ph = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = center[0] + (r() - 0.5) * area[0];
    pos[i * 3 + 1] = center[1] + r() * area[1];
    pos[i * 3 + 2] = center[2] + (r() - 0.5) * area[2];
    ph[i] = r() * 100;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color, size, map: dotTex(), transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.userData.update = (dt, t) => {
    const a = g.attributes.position.array;
    for (let i = 0; i < count; i++) {
      const k = i * 3, p = ph[i];
      a[k] += (drift[0] + Math.sin(t * 0.7 + p) * 0.25) * dt;
      a[k + 1] += (drift[1] + Math.cos(t * 0.9 + p * 1.3) * 0.15) * dt;
      a[k + 2] += (drift[2] + Math.sin(t * 0.5 + p * 0.7) * 0.25) * dt;
      if (a[k + 1] > center[1] + area[1]) a[k + 1] = center[1];
      if (a[k + 1] < center[1]) a[k + 1] = center[1] + area[1];
      if (Math.abs(a[k] - center[0]) > area[0] / 2) a[k] = center[0] - Math.sign(a[k] - center[0]) * area[0] / 2;
      if (Math.abs(a[k + 2] - center[2]) > area[2] / 2) a[k + 2] = center[2] - Math.sign(a[k + 2] - center[2]) * area[2] / 2;
    }
    g.attributes.position.needsUpdate = true;
  };
  return pts;
}

// gradient sky dome
export function skyDome({ top = 0x1a2a6c, horizon = 0xfdbb6d, bottom = 0x111111, sunDir = new V3(0, 0.3, -1), sunColor = 0xfff2c4, sunSize = 0.9995, stars = 0 }) {
  const u = {
    top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) }, bottom: { value: new THREE.Color(bottom) },
    sunDir: { value: sunDir.clone().normalize() }, sunColor: { value: new THREE.Color(sunColor) }, sunSize: { value: sunSize }, stars: { value: stars }
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 top,horizon,bottom,sunColor,sunDir; uniform float sunSize,stars; varying vec3 vDir;
      float h(vec3 p){ p=fract(p*0.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){ vec3 d=normalize(vDir); float y=d.y;
        vec3 c = y>0. ? mix(horizon, top, pow(clamp(y,0.,1.),0.55)) : mix(horizon, bottom, pow(clamp(-y,0.,1.),0.4));
        float s = dot(d, normalize(sunDir));
        c += sunColor * smoothstep(sunSize, 1., s) * 2.0;
        c += sunColor * pow(max(s,0.),18.) * 0.35;
        if(stars>0.){ vec3 q=floor(d*320.); float r=h(q); float tw = step(0.9975, r) * smoothstep(0.0,0.35,y); c += vec3(tw)*stars*(0.6+0.4*h(q+3.)); }
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m);
  sky.renderOrder = -10; sky.frustumCulled = false;
  sky.userData.u = u;
  return sky;
}

// animated water plane with fog support
export function waterPlane({ size = 600, deep = 0x0d3046, shallow = 0x3f8fa0, sky = 0xbfd8ff, sun = new V3(0, 0.5, -1), sunColor = 0xffffff, wave = 1, seg = 80 }) {
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    time: { value: 0 }, deep: { value: new THREE.Color(deep) }, shallow: { value: new THREE.Color(shallow) },
    skyc: { value: new THREE.Color(sky) }, sunDir: { value: sun.clone().normalize() }, sunColor: { value: new THREE.Color(sunColor) }, wave: { value: wave }, alpha: { value: 0.92 }
  }]);
  const m = new THREE.ShaderMaterial({
    uniforms: u, fog: true, transparent: true,
    vertexShader: `uniform float time, wave; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec3 p=position; vec4 w=modelMatrix*vec4(p,1.);
        w.y += wave*(sin(w.x*0.18+time*1.1)*0.08 + sin(w.z*0.23+time*0.8)*0.07);
        vW=w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float time, wave, alpha; uniform vec3 deep, shallow, skyc, sunDir, sunColor; varying vec3 vW;
      #include <fog_pars_fragment>
      void main(){
        float t=time; vec2 p=vW.xz;
        vec3 n = normalize(vec3( wave*(cos(p.x*0.9+t*1.3)*0.12 + cos(p.x*2.3-p.y*1.7+t*2.)*0.06 + cos((p.x+p.y)*4.1+t*2.7)*0.03), 1.,
                                 wave*(cos(p.y*1.1+t*1.1)*0.12 + cos(p.y*2.7+p.x*1.3+t*1.7)*0.06 + cos((p.y-p.x)*3.7+t*2.3)*0.03)));
        vec3 v = normalize(cameraPosition - vW);
        float fr = pow(1.-max(dot(n,v),0.), 3.);
        vec3 c = mix(deep, shallow, 0.25+0.25*n.x);
        c = mix(c, skyc, clamp(fr*0.9+0.08,0.,1.));
        vec3 r = reflect(-v, n);
        float sp = pow(max(dot(r, normalize(sunDir)),0.), 180.);
        c += sunColor*sp*2.5;
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  const w = new THREE.Mesh(new THREE.PlaneGeometry(size, size, seg, seg), m);
  w.rotation.x = -Math.PI / 2; w.receiveShadow = false;
  w.userData.u = u;
  return w;
}

// collider helpers
export function boxCollider(minX, minY, minZ, maxX, maxY, maxZ, extra = {}) {
  return { min: new V3(minX, minY, minZ), max: new V3(maxX, maxY, maxZ), active: true, ...extra };
}
export function colliderFromMesh(m, extra = {}) {
  m.updateWorldMatrix(true, false);
  const b = new THREE.Box3().setFromObject(m);
  return { min: b.min.clone(), max: b.max.clone(), active: true, mesh: m, ...extra };
}
export function cylCollider(x, z, r, y0 = -100, y1 = 100) { return { cyl: true, x, z, r, y0, y1, active: true }; }

// merge many static meshes into one mesh per material (big draw-call savings)
export function mergeStatic(root, scene) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  root.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    const keep = o.material.vertexColors ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
    if (o.material.vertexColors && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(o.matrixWorld);
    const key = o.material.uuid;
    if (!groups.has(key)) groups.set(key, { m: o.material, gs: [], recv: true });
    groups.get(key).gs.push(g); if (!o.receiveShadow) groups.get(key).recv = false;
  });
  const out = new THREE.Group();
  for (const { m, gs, recv } of groups.values()) {
    const merged = mergeGeometries(gs, false); if (!merged) continue;
    const me = new THREE.Mesh(merged, m); me.castShadow = true; me.receiveShadow = recv; out.add(me);
  }
  root.parent && root.parent.remove(root);
  scene.add(out);
  return out;
}

let _env = null;
export function roomEnv(renderer) {
  if (_env) return _env;
  const pm = new THREE.PMREMGenerator(renderer); _env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  return _env;
}
