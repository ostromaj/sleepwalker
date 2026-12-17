// Speed helpers for weak computers (Chromebooks, older laptops, phones).
import * as THREE from 'three';

// How detailed new people and trees are built: 1 = full, 0 = light (fewer triangles, faster loading).
export const detail = { level: 1 };
export function setDetail(d) { detail.level = d; }

// A first guess at how strong this device is, used only on the first visit.
// Returns -1 (lowest), 0 (low) or 1 (medium).
export function guessTier(renderer) {
  const ua = navigator.userAgent || '';
  let gpu = '';
  try { const gl = renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (e) {}
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  const software = /SwiftShader|llvmpipe|Software|Basic Render/i.test(gpu);
  const weakGpu = /Mali|Adreno [1-5]|PowerVR|Intel.*(HD|UHD) Graphics( [1-6]\d\d)?\b|Celeron|Pentium|Atom|PowerVR|Videocore/i.test(gpu);
  const cros = /CrOS/.test(ua), phone = /Android|iPhone|iPad/.test(ua);
  if (software || (cros && (weakGpu || cores <= 4 || mem <= 4)) || (weakGpu && cores <= 2)) return -1;
  if (cros || phone || weakGpu || cores <= 4 || mem <= 4) return 0;
  return 1;
}

// ---- cheap shading: the same materials, with the costly parts of the light maths left out ----
// Materials get a SW_CHEAP define (part of the shader's identity, so a cheap and a full shader can both exist).
// With it: no shiny highlights from lamps, no sky reflections and no fine surface patterns; plain diffuse light stays.
let patched = false;
function patchChunks() {
  if (patched) return; patched = true;
  const C = THREE.ShaderChunk;
  C.lights_physical_pars_fragment = C.lights_physical_pars_fragment.replace(
    'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );',
    '#ifndef SW_CHEAP\n\treflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );\n\t#endif');
  C.lights_fragment_maps = C.lights_fragment_maps.replace(
    'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
    '#ifndef SW_CHEAP\n\t\tradiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );\n\t\t#endif');
  // metal would turn black without its reflections, so it keeps part of its colour as plain diffuse
  C.lights_physical_fragment = C.lights_physical_fragment.replace(
    'material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );',
    '#ifdef SW_CHEAP\nmaterial.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor * 0.45 );\n#else\nmaterial.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );\n#endif');
}
const rich = m => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);
export class CheapShading {
  constructor() { patchChunks(); this.on = false; this.scene = null; this.t = 0; this.seen = new WeakSet(); }
  mark(m, on) {
    if (!rich(m)) return;
    const has = !!(m.defines && 'SW_CHEAP' in m.defines);
    if (on === has) return;
    if (on) m.defines = { ...(m.defines || {}), SW_CHEAP: '' };
    else { const d = { ...m.defines }; delete d.SW_CHEAP; m.defines = d; }
    m.needsUpdate = true;
  }
  walk(scene, on) { scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => this.mark(m, on)); }); }
  set(on, scene) {
    if (this.scene && (this.scene !== scene || !on)) this.walk(this.scene, false);
    this.on = on; this.scene = scene || null;
    if (on && scene) this.walk(scene, true);
  }
  // things made later (clones, swapped materials) are caught twice a second
  update(dt) { if (!this.on || !this.scene) return; this.t += dt; if (this.t > 0.5) { this.t = 0; this.walk(this.scene, true); } }
}

// ---- skip tiny far-off things (Lowest only) ----
// Small props that would be a few pixels on screen still cost a draw each, which weak processors feel most.
// They are moved to a layer the camera doesn't draw, and come back as you get near. Glowing, see-through and
// people and anything near something you can use are never skipped.
const HIDE = 31, _c = new THREE.Vector3(), _e = new THREE.Vector3();
export class DetailCull {
  constructor() { this.on = false; this.list = []; this.t = 9; this.i = 0; }
  ok(o) {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.frustumCulled === false || o.userData.noCull) return false;
    const ms = [].concat(o.material);
    if (ms.some(m => !m || m.isMeshBasicMaterial || m.transparent || (m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0) || m.isShaderMaterial)) return false;
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    return g.boundingSphere.radius < 2.5;
  }
  scan(scene) {
    const seen = new Set(this.list.map(e => e.o)); const keep = this.list.filter(e => e.o.parent);
    scene.traverse(o => { if (!seen.has(o) && this.ok(o)) keep.push({ o, hid: false }); });
    this.list = keep;
  }
  set(on, scene) {
    if (!on || scene !== this.scene) { this.list.forEach(e => { if (e.hid) e.o.layers.set(0); }); this.list = []; }
    this.on = on; this.scene = scene; this.t = 9;
  }
  update(dt, cam, level) {
    if (!this.on || !this.scene) return;
    const its = (level && level.interactables) || [];
    this.t += dt; if (this.t > 2) { this.t = 0; this.scan(this.scene); }
    // a slice of the list each frame keeps the cost flat
    const n = this.list.length; if (!n) return; const step = Math.max(60, Math.ceil(n / 6));
    const ws = new THREE.Vector3(); _e.setFromMatrixPosition(cam.matrixWorld);
    for (let k = 0; k < step && k < n; k++) {
      const e = this.list[this.i = (this.i + 1) % n], o = e.o, gs = o.geometry.boundingSphere;
      _c.copy(gs.center).applyMatrix4(o.matrixWorld); o.getWorldScale(ws);
      const r = gs.radius * Math.max(ws.x, ws.y, ws.z), d = _c.distanceTo(_e);
      const size = r / Math.max(d, 0.01);
      // never hide anything near something you can use or pick up
      if (!e.hid && size < 0.009 && !its.some(it => it.pos && it.pos.distanceToSquared(_c) < 4)) { e.hid = true; o.layers.set(HIDE); }
      else if (e.hid && size > 0.012) { e.hid = false; o.layers.set(0); }
    }
  }
}
