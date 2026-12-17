// Procedural low-poly models: people, buildings, props, the Thief.
import * as THREE from 'three';
import { detail } from './perf.js';
import { mat, glow, mesh, rng, shadowAll, addDetail } from './util.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeHuman, makeSculptHead } from './humans.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const G = {
  box: (w, h, d, r) => { const m = Math.min(w, h, d); const rad = r !== undefined ? r : Math.min(0.09, m * 0.22); return rad < 0.004 || Math.max(w, h, d) > 30 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, rad); },
  cyl: (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, Math.max(14, s * 2)),
  sph: (r, d = 1) => new THREE.SphereGeometry(r, 20 + d * 4, 14 + d * 3),
  cone: (r, h, s = 8) => new THREE.ConeGeometry(r, h, Math.max(14, s * 2)),
  cap: (r, l, s = 6) => new THREE.CapsuleGeometry(r, l, 4, Math.max(12, s * 2)),
};
export { G };

// ---------- heads & people (sculpted + skinned; see humans.js) ----------
export function makeHead(o = {}) { return makeSculptHead(normLook(o)); }
function normLook(o) {
  const n = { ...o };
  if (n.style === 'hood') { n.style = 'short'; n.hood = true; }
  if (n.beard && n.beard !== true) { n.beardColor = n.beard; n.beard = true; }
  else if (n.beard) n.beardColor = n.beardColor || n.hair;
  delete n.scale; delete n.cheeks; delete n.eyeBags;
  return n;
}
// a person with a skeleton. returns a Group with userData {st, parts, update(dt, t, speed)}
export function makePerson(o = {}) {
  const look = normLook(o);
  const h = makeHuman(look);
  const root = new THREE.Group(); root.add(h.root);
  const B = h.bones;
  if (o.child) h.head.scale.setScalar(1.38);
  root.scale.setScalar(o.scale || 1);
  const st = { phase: Math.random() * 10, pose: 'stand', talkT: 0, blink: 0 };
  root.userData.st = st;
  root.userData.parts = { legs: [B.thighL, B.thighR], arms: [B.upperL, B.upperR], fore: [B.foreL, B.foreR], hands: [B.handL, B.handR], headPivot: B.head, body: h.root, bones: B };
  const lerpR = (bone, x, y, z, k) => { bone.rotation.x += (x - bone.rotation.x) * k; bone.rotation.y += (y - bone.rotation.y) * k; bone.rotation.z += (z - bone.rotation.z) * k; };
  root.userData.update = (dt, t, speed = 0) => {
    const k = 1 - Math.exp(-dt * 10);
    const moving = speed > 0.1 && st.pose === 'stand';
    const ph = st.phase += dt * (moving ? speed * 2.6 : 0);
    const sw = moving ? Math.sin(ph) * Math.min(0.65, speed * 0.32) : 0;
    const br = Math.sin(t * 1.6 + st.phase) * 0.02;
    let hipY = 0;
    if (st.pose === 'sit') {
      // st.seat = height of the seat surface above the person's feet (world units). Hips rest one thigh-radius above it,
      // so kids sit ON chairs instead of sinking into them; low seats (floor, bathtub) stretch the legs out.
      const sc = root.scale.y || 1;
      const hipAbs = st.seat != null ? st.seat / sc + 0.08 : 0.55;
      hipY = hipAbs - 0.97;
      const floor = hipAbs < 0.3, dangle = !floor && hipAbs > 0.62;
      lerpR(B.thighL, floor ? -1.45 : -1.52, 0.06, 0.03, k); lerpR(B.thighR, floor ? -1.45 : -1.52, -0.06, -0.03, k);
      const shin = floor ? 0.12 : dangle ? 1.05 + Math.sin(t * 2.2 + st.phase) * 0.12 : 1.48, shin2 = floor ? 0.18 : dangle ? 1.05 + Math.sin(t * 2.2 + st.phase + 2) * 0.12 : 1.48;
      lerpR(B.shinL, shin, 0, 0, k); lerpR(B.shinR, shin2, 0, 0, k);
      lerpR(B.footL, 0.05, 0, 0, k); lerpR(B.footR, 0.05, 0, 0, k);
      lerpR(B.spine, 0.06 + br, 0, 0, k); lerpR(B.chest, 0.04, 0, 0, k);
      lerpR(B.upperL, -0.55, 0, 0.1, k); lerpR(B.upperR, -0.55, 0, -0.1, k);
      lerpR(B.foreL, -0.75, 0, 0, k); lerpR(B.foreR, -0.75, 0, 0, k);
    } else if (st.pose === 'slump') { // asleep in a chair / against a post
      hipY = -0.42;
      lerpR(B.thighL, -1.4, 0.15, 0.1, k); lerpR(B.thighR, -1.45, -0.2, -0.1, k);
      lerpR(B.shinL, 1.2, 0, 0, k); lerpR(B.shinR, 1.35, 0, 0, k);
      lerpR(B.spine, 0.22, 0, 0.06, k); lerpR(B.chest, 0.18 + br, 0, 0.04, k);
      lerpR(B.upperL, -0.25, 0, 0.18, k); lerpR(B.upperR, -0.45, 0, -0.12, k);
      lerpR(B.foreL, -0.4, 0, 0, k); lerpR(B.foreR, -0.9, 0, 0, k);
    } else if (st.pose === 'kneel') {
      hipY = -0.45;
      lerpR(B.thighL, -0.3, 0, 0.05, k); lerpR(B.thighR, -0.3, 0, -0.05, k);
      lerpR(B.shinL, 1.75, 0, 0, k); lerpR(B.shinR, 1.75, 0, 0, k);
      lerpR(B.spine, 0.25 + br, 0, 0, k); lerpR(B.chest, 0.15, 0, 0, k);
      lerpR(B.upperL, -0.6, 0, 0.35, k); lerpR(B.upperR, -0.6, 0, -0.35, k);
      lerpR(B.foreL, -1.6, 0, 0, k); lerpR(B.foreR, -1.6, 0, 0, k);
    } else if (st.pose === 'hold') {
      const sh = Math.sin(t * 9) * 0.04;
      lerpR(B.thighL, -0.35, 0, 0.05, k); lerpR(B.thighR, 0.25, 0, -0.05, k);
      lerpR(B.shinL, 0.3, 0, 0, k); lerpR(B.shinR, 0.1, 0, 0, k);
      lerpR(B.spine, -0.18 + sh, 0, 0, k); lerpR(B.chest, -0.1, 0, 0, k);
      lerpR(B.upperL, -2.85 + sh, 0, 0.2, k); lerpR(B.upperR, -2.85 - sh, 0, -0.2, k);
      lerpR(B.foreL, -0.35, 0, 0, k); lerpR(B.foreR, -0.35, 0, 0, k);
    } else {
      lerpR(B.thighL, -sw, 0, 0.02, k); lerpR(B.thighR, sw, 0, -0.02, k);
      lerpR(B.shinL, Math.max(0, sw) * 1.1 + 0.03, 0, 0, k); lerpR(B.shinR, Math.max(0, -sw) * 1.1 + 0.03, 0, 0, k);
      lerpR(B.footL, 0, 0, 0, k); lerpR(B.footR, 0, 0, 0, k);
      lerpR(B.spine, (moving ? 0.06 : 0.0) + br, Math.sin(ph) * 0.05 * (moving ? 1 : 0), moving ? 0 : Math.sin(t * 0.4 + st.phase) * 0.015, k);
      lerpR(B.chest, br * 0.5, 0, 0, k);
      if (!st.armsBusy) { lerpR(B.upperL, sw * 0.8, 0, 0.0, k); lerpR(B.upperR, -sw * 0.8, 0, -0.0, k); lerpR(B.foreL, -0.15 - Math.max(0, sw) * 0.4, 0, 0, k); lerpR(B.foreR, -0.15 - Math.max(0, -sw) * 0.4, 0, 0, k); }
      hipY = moving ? -Math.abs(Math.cos(ph)) * 0.025 : 0;
    }
    B.hips.position.y += ((0.97 + hipY) - B.hips.position.y) * k;
    if (st.talkT > 0) { st.talkT -= dt; B.upperR.rotation.x = -0.35 + Math.sin(t * 4.5) * 0.12; B.foreR.rotation.x = -0.9 + Math.sin(t * 3) * 0.25; B.head.rotation.z = Math.sin(t * 2.6) * 0.04; }
  };
  return root;
}

export const LOOKS = {
  marta: { skin: 0xf3c9ac, hair: 0x9a4a2a, style: 'bun', shirt: 0xe0a86a, apron: 0xf8f3ea, pants: 0x5a4636, skirt: 0x8a5038, fem: true, sleeves: 'short', wide: 0.9, eyeColor: 0x4a7a4a },
  tobias: { skin: 0xd9a888, hair: 0xd9d4cc, style: 'bald', beard: true, coat: 0x2f3f55, pants: 0x3a3a3a, hat: 'cap', hatColor: 0x1f2533, wide: 1.08, eyeColor: 0x3a5a7a },
  wren: { freckles: true, skin: 0xf0c8a8, hair: 0x6b4026, style: 'short', hood: true, hoodColor: 0xf2c230, coat: 0xf2c230, pants: 0x3b4a6b, boots: 0xc8312f, fem: true, child: true, wide: 0.92, scale: 0.68, eyeColor: 0x4a7a9a },
  pell: { skin: 0xc79a7c, hair: 0x9a9a9a, style: 'short', beard: 0x9a9a9a, coat: 0x5b4a3a, pants: 0x34302c, scale: 0.97 },
  hal: { skin: 0xd8a888, hair: 0x4a3426, style: 'short', beard: 0x5a4436, coat: 0x4a5a6a, pants: 0x3a3f4a, sleeves: 'long', wide: 1.05, eyeColor: 0x4a5a3a },
  rosa: { skin: 0xc8946c, hair: 0x2a1a14, style: 'bun', shirt: 0xa84a5a, skirt: 0x3a3a5a, pants: 0x3a3a5a, fem: true, sleeves: 'long', eyeColor: 0x3a2a1a },
  kidA: { skin: 0xd8a888, hair: 0x4a3426, style: 'messy', coat: 0x4a8ac8, pants: 0x3a4a6a, child: true, scale: 0.62, eyeColor: 0x4a5a3a, freckles: true },
  kidB: { skin: 0xd0a080, hair: 0x2a1a14, style: 'short', coat: 0xe07aa0, pants: 0x6a4a8a, fem: true, child: true, scale: 0.55, eyeColor: 0x3a2a1a },
  mira: { skin: 0xe8c0a0, hair: 0x6a4a30, style: 'bun', shirt: 0x6a9aa0, apron: 0xf0ece0, skirt: 0x4a5a70, pants: 0x4a5a70, fem: true, sleeves: 'short', eyeColor: 0x4a6a8a },
  theo: { skin: 0xe0b090, hair: 0x8a6a4a, style: 'short', shirt: 0xb87a4a, pants: 0x4a4a52, sleeves: 'long', wide: 1.0, eyeColor: 0x5a4030 },
  bram: { skin: 0xd09878, hair: 0xb8b0a8, style: 'bald', beard: true, coat: 0xd8b040, pants: 0x2a3a4a, hat: 'cap', hatColor: 0xd8b040, wide: 1.1, eyeColor: 0x3a5a7a },
  ines: { skin: 0x8d5a3c, hair: 0x1c1410, style: 'long', shirt: 0x5a8f7b, skirt: 0x3b5a6f, pants: 0x3b5a6f, fem: true, sleeves: 'long' },
};
// player-character (the insomniac) and the matching "sleeping" face for the Thief reveal
export function insomniacLook(gender) {
  return gender === 'f'
    ? { skin: 0xdcb69c, hair: 0x2b1d1a, style: 'long', coat: 0x2d3350, pants: 0x262836, scarf: 0x8c3b3b, fem: true, wide: 0.94 }
    : { skin: 0xd9b090, hair: 0x2a1f19, style: 'messy', coat: 0x2d3350, pants: 0x262836, scarf: 0x8c3b3b, wide: 1.02 };
}
export function makeLantern(lit = false, color = 0xffb347) {
  const g = new THREE.Group();
  const frame = mat(0x2d2a26, { metalness: 0.6, roughness: 0.4 });
  g.add(mesh(G.cyl(0.09, 0.1, 0.04, 6), frame, 0, 0, 0));
  g.add(mesh(G.cyl(0.05, 0.09, 0.06, 6), frame, 0, 0.24, 0));
  const glass = mesh(G.cyl(0.075, 0.075, 0.2, 6), lit ? glow(color, 1.4) : new THREE.MeshStandardMaterial({ color: 0x9fb0b8, transparent: true, opacity: 0.35, roughness: 0.1 }), 0, 0.12, 0);
  g.add(glass);
  const ring = mesh(new THREE.TorusGeometry(0.06, 0.012, 4, 10), frame, 0, 0.32, 0); g.add(ring);
  g.userData.glass = glass;
  return g;
}

// ---------- the Thief ----------
// dark cloth with a violet rim-light so it reads against any background
function rimMat(color, rim = 0x8a6cff, power = 2.2, strength = 1.6, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
  m.onBeforeCompile = sh => {
    sh.uniforms.rimC = { value: new THREE.Color(rim) }; sh.uniforms.rimP = { value: power }; sh.uniforms.rimS = { value: strength };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimC; uniform float rimP, rimS;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float fr = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), rimP); totalEmissiveRadiance += rimC * fr * rimS; }');
  };
  m.customProgramCacheKey = () => 'rim' + power;
  return m;
}
export function makeThief(faceLook) {
  const g = new THREE.Group();
  const robeM = rimMat(0x0c0b12, 0x7a5cff, 3.0, 0.75, { side: THREE.DoubleSide, roughness: 0.95 });
  const boneM = new THREE.MeshStandardMaterial({ color: 0xd6ccb4, roughness: 0.55 });
  const voidM = new THREE.MeshBasicMaterial({ color: 0x000000 });
  // ---- robe: folded lathe, flaring hem that drags behind ----
  const RS = 56, RR = 34, H = 2.35;
  const rg = new THREE.BufferGeometry(); const rpos = []; const ridx = [];
  for (let j = 0; j <= RR; j++) {
    const v = j / RR, y = v * H;
    const base = 0.66 - v * 0.38 + Math.sin(v * 2.6) * 0.06 - (v > 0.85 ? (v - 0.85) * 0.9 : 0);
    for (let i = 0; i <= RS; i++) {
      const a = i / RS * Math.PI * 2;
      const fold = 1 + 0.075 * Math.sin(a * 9 + v * 1.5) * (1 - v * 0.8) + 0.03 * Math.sin(a * 23) * (1 - v);
      const r = base * fold;
      const back = Math.max(0, -Math.cos(a)); // -z side
      let yy = y; if (j === 0) yy = -0.05 - back * 0.08 + Math.sin(a * 13) * 0.03;
      rpos.push(Math.sin(a) * r, yy, Math.cos(a) * r - (1 - v) * (1 - v) * back * 0.35);
    }
  }
  for (let j = 0; j < RR; j++) for (let i = 0; i < RS; i++) { const a = j * (RS + 1) + i, b2 = a + RS + 1; ridx.push(a, b2, a + 1, b2, b2 + 1, a + 1); }
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rpos, 3)); rg.setIndex(ridx); rg.computeVertexNormals();
  const robe = new THREE.Mesh(rg, robeM); robe.castShadow = true; g.add(robe);
  const rbase = rg.attributes.position.array.slice();
  // mantle over the shoulders
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.52, 0.5, 40, 4, true), robeM); mantle.position.y = 2.18; g.add(mantle);
  { const mp = mantle.geometry.attributes.position; for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), z = mp.getZ(i), y = mp.getY(i); const a = Math.atan2(x, z); const k = 1 + 0.07 * Math.sin(a * 8) * (0.5 - y); mp.setX(i, x * k); mp.setZ(i, z * k); } mantle.geometry.computeVertexNormals(); }
  // ---- arms: wide bell sleeves + skeletal hands ----
  const arms = [];
  const makeHand = () => {
    const h = new THREE.Group();
    h.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), boneM)); h.children[0].scale.set(1.1, 0.7, 0.5);
    for (let f = 0; f < 4; f++) {
      let parent = h; const lens = [0.07, 0.05, 0.04];
      const fx = (f - 1.5) * 0.019;
      for (let s2 = 0; s2 < 3; s2++) {
        const seg = new THREE.Group(); seg.position.set(s2 ? 0 : fx, s2 ? -lens[s2 - 1] : -0.03, 0); seg.rotation.x = 0.25 + s2 * 0.18; parent.add(seg);
        const bn = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0065, lens[s2], 6), boneM); bn.position.y = -lens[s2] / 2; seg.add(bn);
        const kn = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), boneM); seg.add(kn);
        parent = seg;
      }
    }
    const th = new THREE.Group(); th.position.set(0.03, -0.02, 0.015); th.rotation.z = -0.7; h.add(th);
    [0.05, 0.035].forEach((l, i) => { const bn = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, l, 6), boneM); bn.position.y = -l / 2 - i * 0.05; th.add(bn); });
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.12, 6), boneM); wrist.position.y = 0.06; h.add(wrist);
    return h;
  };
  [-1, 1].forEach(s => {
    const sh = new THREE.Group(); sh.position.set(s * 0.32, 2.3, 0); sh.rotation.z = s * 0.12; g.add(sh);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.2, 0.95, 28, 3, true), robeM); sleeve.position.y = -0.47; sh.add(sleeve);
    { const sp = sleeve.geometry.attributes.position; for (let i = 0; i < sp.count; i++) { const y = sp.getY(i); if (y < -0.4) sp.setY(i, y + Math.sin(i * 1.7) * 0.05 - Math.max(0, -sp.getZ(i)) * 0.15); } sleeve.geometry.computeVertexNormals(); }
    const fore = new THREE.Group(); fore.position.y = -0.85; sh.add(fore);
    const hand = makeHand(); hand.position.y = -0.04; fore.add(hand); hand.rotation.y = s > 0 ? 0 : Math.PI;
    sh.userData = { fore, hand };
    arms.push(sh);
  });
  // an old, unlit lantern hangs from its left hand
  const lan = makeLantern(false); lan.scale.setScalar(1.3);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.25, 4), mat(0x333333, { detail: false, metalness: 0.7 })); chain.position.y = -0.17;
  const lanG = new THREE.Group(); lanG.add(chain); lan.position.y = -0.62; lanG.add(lan); lanG.position.y = -0.12; arms[0].userData.hand.add(lanG);
  // ---- the cowl: deep peaked hood, void inside ----
  const headPivot = new THREE.Group(); headPivot.position.set(0, 2.62, 0.06); g.add(headPivot);
  const hoodPivot = new THREE.Group(); hoodPivot.position.set(0, -0.05, -0.12); headPivot.add(hoodPivot);
  const hoodG = new THREE.SphereGeometry(0.33, 40, 30, Math.PI * 0.2, Math.PI * 1.6, 0, Math.PI * 0.8);
  { const hp = hoodG.attributes.position; for (let i = 0; i < hp.count; i++) { let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); const top = Math.max(0, y) / 0.33; z += top * top * -0.12; y += top * top * 0.08; const a = Math.atan2(x, z); const k = 1 + 0.05 * Math.sin(a * 7 + y * 10); hp.setXYZ(i, x * k, y * 1.15, z * 1.25); } hoodG.computeVertexNormals(); }
  const hood = new THREE.Mesh(hoodG, robeM); hood.rotation.y = Math.PI / 2; hood.position.z = 0.12; hoodPivot.add(hood);
  const voidS = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 18), voidM); voidS.scale.set(1, 1.15, 0.9); voidS.position.set(0, 0.0, 0.0); headPivot.add(voidS);
  const glints = new THREE.Group(); [-1, 1].forEach(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshBasicMaterial({ color: 0xb8a8ff })); e.position.set(s * 0.055, 0.02, 0.2); glints.add(e); }); headPivot.add(glints);
  let face = null;
  if (faceLook) { face = makeHead({ ...faceLook, skin: new THREE.Color(faceLook.skin || 0xd9b090).lerp(new THREE.Color(0xd0c8d8), 0.35).getHex(), eyesClosed: true }); face.scale.setScalar(1.25); face.position.set(0, -0.02, 0.02); face.visible = false; headPivot.add(face); }
  // ribbons of torn cloth dragging behind
  const tat = [];
  for (let i = 0; i < 14; i++) {
    const tg2 = new THREE.PlaneGeometry(0.14, 1.3, 1, 8); tg2.translate(0, -0.65, 0);
    const t = new THREE.Mesh(tg2, robeM); const a = (i / 14) * Math.PI * 1.3 + Math.PI * 0.35;
    t.position.set(Math.sin(a) * 0.62, 0.35, Math.cos(a) * 0.62 - 0.1); t.rotation.y = a; t.userData.base = tg2.attributes.position.array.slice();
    g.add(t); tat.push(t);
  }
  // smoke curling off the hem
  const smokeN = 90; const sp = new Float32Array(smokeN * 3); const sl = new Float32Array(smokeN).map(() => Math.random());
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const smoke = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x3a2a70, size: 0.5, transparent: true, opacity: 0.45, depthWrite: false, map: dotTexCanvas() }));
  smoke.frustumCulled = false; g.add(smoke);
  const st = { t: 0 };
  g.userData = {
    arms, headPivot, hoodPivot, face, st, lantern: lanG,
    blank: voidS,
    reveal() { if (!face) return; voidS.visible = false; glints.visible = false; face.visible = true; },
    update(dt, t, menace = 0) {
      st.t += dt;
      const a = rg.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) {
        const y = rbase[i + 1]; const k = Math.max(0, 1 - y / H);
        const w = Math.sin(t * 2.4 + rbase[i] * 5 + rbase[i + 2] * 4) * 0.06 * k * k;
        a[i] = rbase[i] * (1 + w); a[i + 2] = rbase[i + 2] * (1 + w) - k * k * menace * 0.15;
      }
      rg.attributes.position.needsUpdate = true;
      tat.forEach((tt, i) => { const ta = tt.geometry.attributes.position.array, b0 = tt.userData.base; for (let j = 0; j < ta.length; j += 3) { const yy = -b0[j + 1]; ta[j + 2] = b0[j + 2] - yy * yy * (0.25 + menace * 0.4) + Math.sin(t * 4 + i + yy * 3) * 0.1 * yy; ta[j] = b0[j] + Math.sin(t * 3 + i * 2 + yy * 2) * 0.05 * yy; } tt.geometry.attributes.position.needsUpdate = true; });
      if (!st.scripted) {
        arms.forEach((ar, i) => { ar.rotation.x = -0.15 - menace * 1.1 + Math.sin(t * 1.1 + i) * 0.1; ar.userData.fore.rotation.x = -0.2 - menace * 0.6 + Math.sin(t * 1.7 + i) * 0.08; });
        headPivot.rotation.z = Math.sin(t * 0.6) * 0.1; headPivot.rotation.x = 0.12 + Math.sin(t * 0.8) * 0.05 - menace * 0.1;
      }
      lanG.rotation.z = Math.sin(t * 1.9) * 0.25; lanG.rotation.x = Math.sin(t * 1.4) * 0.15;
      const sa = sg.attributes.position.array;
      for (let i = 0; i < smokeN; i++) {
        sl[i] += dt * 0.5;
        if (sl[i] > 1) { sl[i] = 0; const an = Math.random() * 6.28; sa[i * 3] = Math.sin(an) * 0.6; sa[i * 3 + 1] = Math.random() * 0.5; sa[i * 3 + 2] = Math.cos(an) * 0.6 - 0.2; }
        sa[i * 3 + 1] += dt * 0.35; sa[i * 3 + 2] -= dt * (0.3 + menace * 1.2);
      }
      sg.attributes.position.needsUpdate = true;
    }
  };
  return g;
}
let _dtc; function dotTexCanvas() { if (_dtc) return _dtc; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); _dtc = new THREE.CanvasTexture(c); return _dtc; }

// ---------- buildings ----------
export function gableRoof(w, d, h, color) {
  const s = new THREE.Shape(); s.moveTo(-w / 2 - 0.5, -0.15); s.lineTo(0, h); s.lineTo(w / 2 + 0.5, -0.15); s.lineTo(w / 2 + 0.3, -0.3); s.lineTo(0, h - 0.35); s.lineTo(-w / 2 - 0.3, -0.3); s.lineTo(-w / 2 - 0.5, -0.15);
  const g = new THREE.ExtrudeGeometry(s, { depth: d + 0.9, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); g.translate(0, 0, -(d + 0.9) / 2);
  return mesh(g, mat(color, { detail: 'roof', dscale: 1.6 }));
}
export function makeHouse(o = {}) {
  const { w = 6, d = 5, h = 3.4, wall = 0xe9dcc3, roof = 0x8d3b32, trim = 0x5a3c2b, seed = 1, door = 'front', chimney = true, floors = 1 } = o;
  const r = rng(seed);
  const g = new THREE.Group();
  const H = h * floors; const tm = mat(trim, { detail: 'wood', dscale: 1.5 });
  g.add(mesh(G.box(w, H, d, 0.06), mat(wall, { detail: 'plaster', dscale: 1.2 }), 0, H / 2, 0));
  // foundation
  g.add(mesh(G.box(w + 0.3, 0.7, d + 0.3, 0.06), mat(0x77726c, { detail: 'stone', dscale: 2.2 }), 0, 0.2, 0));
  // timber trims
  [-1, 1].forEach(s => g.add(mesh(G.box(0.22, H, 0.22), tm, s * w / 2, H / 2, d / 2)));
  [-1, 1].forEach(s => g.add(mesh(G.box(0.22, H, 0.22), tm, s * w / 2, H / 2, -d / 2)));
  g.add(mesh(G.box(w + 0.1, 0.18, 0.24), tm, 0, H, d / 2)); g.add(mesh(G.box(w + 0.1, 0.18, 0.24), tm, 0, H, -d / 2));
  for (let f = 1; f < floors; f++) { g.add(mesh(G.box(w + 0.1, 0.16, 0.22), tm, 0, f * h, d / 2)); }
  // half-timber diagonal braces on the gable side
  [-1, 1].forEach(sd => { const br = mesh(G.box(0.14, Math.min(h, d) * 0.9, 0.12), tm, sd * (w / 2 + 0.02), H * 0.55, d * 0.28); br.rotation.x = 0.55; br.rotation.y = Math.PI / 2; g.add(br); });
  const rf = gableRoof(w, d, h * 0.6 + w * 0.08, roof); rf.position.y = H; rf.rotation.y = 0; g.add(rf);
  // gable roof extrude runs along z; fine.
  if (chimney) { g.add(mesh(G.box(0.7, 2.4, 0.7), mat(0x8a6a5a, { detail: 'stone', dscale: 3.5 }), w * 0.25, H + 1.3, -d * 0.15)); g.add(mesh(G.box(0.85, 0.15, 0.85), mat(0x5d5752), w * 0.25, H + 2.55, -d * 0.15)); }
  // door
  const doorM = mesh(G.box(1.1, 2.1, 0.12), tm, 0, 1.05 + 0.4, d / 2 + 0.02); g.add(doorM);
  g.add(mesh(G.box(1.4, 0.16, 0.22), tm, 0, 2.6, d / 2 + 0.06));
  [-1, 1].forEach(sd => g.add(mesh(G.box(0.14, 2.2, 0.2), tm, sd * 0.62, 1.5, d / 2 + 0.05)));
  g.add(mesh(G.box(1.5, 0.18, 0.7, 0.05), mat(0x8f8a84, { detail: 'stone', dscale: 3 }), 0, 0.45, d / 2 + 0.35));
  g.add(mesh(G.sph(0.05, 0), mat(0xd4b25a, { metalness: 0.8, roughness: 0.3 }), 0.38, 1.4, d / 2 + 0.1));
  // windows (front + sides) — their glass material lets us switch glow day/night
  const winMat = new THREE.MeshStandardMaterial({ color: 0x2a3550, emissive: 0xffb860, emissiveIntensity: 0, roughness: 0.2, metalness: 0.1 });
  const wins = [];
  const addWin = (x, y, z, ry) => {
    const wg = new THREE.Group(); wg.position.set(x, y, z); wg.rotation.y = ry;
    wg.add(mesh(G.box(1.15, 1.2, 0.1), tm));
    const gl = mesh(new THREE.BoxGeometry(0.92, 1.0, 0.12), winMat); wg.add(gl);
    wg.add(mesh(G.box(0.06, 1.0, 0.16), tm)); wg.add(mesh(G.box(0.92, 0.06, 0.16), tm));
    wg.add(mesh(G.box(1.35, 0.1, 0.28), tm, 0, -0.62, 0.08));
    const shc = sh => { const s2 = mesh(G.box(0.48, 1.15, 0.06), mat(o.shutter || 0x3f5a4a, { detail: 'wood', dscale: 2 }), sh * 0.85, 0, 0.06); s2.rotation.y = sh * 0.25; wg.add(s2); for (let k = 0; k < 4; k++) wg.add(mesh(G.box(0.44, 0.04, 0.03), mat(o.shutter || 0x3f5a4a), sh * 0.85, -0.4 + k * 0.27, 0.1)); };
    if (o.shutters !== false) { shc(-1); shc(1); }
    g.add(wg); wins.push(wg); return wg;
  };
  for (let f = 0; f < floors; f++) {
    const y = 2.1 + f * h;
    if (f === 0) { addWin(-w * 0.3, y, d / 2 + 0.01, 0); addWin(w * 0.3, y, d / 2 + 0.01, 0); }
    else { addWin(-w * 0.25, y, d / 2 + 0.01, 0); addWin(w * 0.25, y, d / 2 + 0.01, 0); }
    addWin(w / 2 + 0.01, y, 0, Math.PI / 2); addWin(-w / 2 - 0.01, y, 0, -Math.PI / 2);
  }
  // flower box
  if (r() > 0.4) { const fb = mesh(G.box(1.2, 0.25, 0.3), mat(trim), -w * 0.3, 1.45, d / 2 + 0.2); g.add(fb); for (let i = 0; i < 4; i++) g.add(mesh(G.sph(0.09, 0), mat([0xe85d75, 0xffd166, 0xf8f4ff][i % 3]), -w * 0.3 - 0.45 + i * 0.3, 1.65, d / 2 + 0.2)); }
  shadowAll(g);
  g.userData = { winMat, wins, w, d, H };
  return g;
}

export function makeChapel() {
  const g = new THREE.Group();
  g.add(mesh(G.box(8, 6, 13, 0.08), mat(0xd8d0c4, { detail: 'stone', dscale: 1.6 }), 0, 3, 0));
  const rf = gableRoof(8, 13, 4.2, 0x4a4f63); rf.position.y = 6; g.add(rf);
  // steeple
  g.add(mesh(G.box(3, 9, 3, 0.08), mat(0xd8d0c4, { detail: 'stone', dscale: 1.6 }), 0, 4.5, 6.2));
  const spire = mesh(G.cone(2.3, 6, 4), mat(0x4a4f63), 0, 12, 6.2); spire.rotation.y = Math.PI / 4; g.add(spire);
  g.add(mesh(G.box(0.1, 1.4, 0.1), mat(0xc9a64a, { metalness: 0.8 }), 0, 15.6, 6.2));
  g.add(mesh(G.box(0.7, 0.1, 0.1), mat(0xc9a64a, { metalness: 0.8 }), 0, 15.7, 6.2));
  // empty belfry hole (the bell is missing...)
  g.add(mesh(G.box(1.4, 1.6, 3.1), mat(0x1b1b22), 0, 7.6, 6.2));
  g.add(mesh(G.box(3.1, 1.6, 1.4), mat(0x1b1b22), 0, 7.6, 6.2));
  g.add(mesh(G.box(1.4, 2.4, 0.2), mat(0x4b3424), 0, 1.6, 7.75));
  const winM = new THREE.MeshStandardMaterial({ color: 0x3a3f7a, emissive: 0x7f8cff, emissiveIntensity: 0.15 });
  for (let i = 0; i < 3; i++) [-1, 1].forEach(s => { const wv = mesh(G.box(0.15, 2.2, 0.9), winM, s * 4.02, 3.4, -3.5 + i * 3.5); g.add(wv); });
  shadowAll(g);
  return g;
}

export function makeLighthouse() {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) g.add(mesh(G.cyl(1.9 - i * 0.18 - 0.18, 1.9 - i * 0.18, 2.4, 14), mat(i % 2 ? 0xb8322e : 0xf1ece2, { detail: 'plaster', dscale: 1.5 }), 0, 1.2 + i * 2.4, 0));
  g.add(mesh(new THREE.TorusGeometry(1.45, 0.06, 6, 28), mat(0x2b2b30), 0, 14.6, 0));
  g.add(mesh(G.cyl(1.4, 1.4, 0.3, 12), mat(0x2b2b30), 0, 14.5, 0));
  const lamp = mesh(G.cyl(0.9, 0.9, 1.8, 10), new THREE.MeshStandardMaterial({ color: 0x334, emissive: 0xfff0b0, emissiveIntensity: 0, transparent: true, opacity: 0.85 }), 0, 15.5, 0);
  g.add(lamp);
  g.add(mesh(G.cone(1.2, 1.2, 10), mat(0x2b2b30), 0, 17, 0));
  g.add(mesh(G.box(1, 2, 0.2), mat(0x3c2b20), 0, 1, 1.85));
  shadowAll(g);
  g.userData.lamp = lamp;
  return g;
}

export function makeLampPost(lit = false) {
  const g = new THREE.Group();
  const iron = mat(0x23232a, { metalness: 0.5, roughness: 0.5 });
  g.add(mesh(G.cyl(0.07, 0.1, 3.2, 6), iron, 0, 1.6, 0));
  g.add(mesh(G.cyl(0.18, 0.22, 0.2, 6), iron, 0, 0.1, 0));
  g.add(mesh(G.box(0.6, 0.06, 0.06), iron, 0.25, 3.1, 0));
  const lan = makeLantern(lit); lan.scale.setScalar(1.6); lan.position.set(0.5, 2.55, 0); g.add(lan);
  shadowAll(g);
  g.userData.lantern = lan;
  return g;
}

// ---- trees: one merged mesh each, with drooping, ragged branch tiers and leafy crowns shaded darker inside ----
const treeGeo = new Map();
function colorize(geo, fn) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(col, p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}
const nz = (x, y, z) => Math.sin(x * 1.7 + y * 2.3) * Math.cos(z * 1.9 - x * 0.7) * 0.5 + Math.sin(x * 4.1 + z * 3.7 + y) * 0.25;
function pineGeo(v) {
  const lite = detail.level < 1, key = 'pine' + v + (lite ? 'l' : ''); if (treeGeo.has(key)) return treeGeo.get(key);
  const r = rng(100 + v), parts = [], h = 1;
  const base = [0x3a6a42, 0x41744a, 0x35603c][v % 3];
  const trunk = new THREE.CylinderGeometry(0.018, 0.04, h * 0.62, 7, 3); trunk.translate(0, h * 0.31, 0);
  colorize(trunk, (c, x, y) => c.set(0x4e3828).multiplyScalar(0.8 + 0.2 * Math.sin(y * 40 + x * 30)));
  parts.push(trunk);
  const tiers = 8 + (v % 3);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), rad = (0.27 - t * 0.21) * (0.9 + r() * 0.2), ht = 0.2 - t * 0.06, y0 = 0.16 + t * 0.72;
    const cn = new THREE.ConeGeometry(rad, ht, lite ? 12 : 22, lite ? 2 : 3, true); cn.translate(0, y0 + ht / 2, 0);
    const p = cn.attributes.position, ph = r() * 10, lobes = 7 + Math.floor(r() * 4);
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j), y = p.getY(j), z = p.getZ(j), a = Math.atan2(z, x);
      const rr = Math.hypot(x, z) / Math.max(rad, 1e-4);
      const jag = 1 + 0.22 * Math.sin(a * lobes + ph) * rr + 0.12 * nz(x * 20, y * 20, z * 20) * rr;
      const droop = -0.05 * rr * rr * (1 + 0.5 * Math.sin(a * 3 + ph));
      p.setXYZ(j, x * jag, y + droop, z * jag);
    }
    cn.computeVertexNormals();
    { const nn = cn.attributes.normal; for (let j = 0; j < nn.count; j++) if (Math.hypot(nn.getX(j), nn.getY(j), nn.getZ(j)) < 0.5) nn.setXYZ(j, 0, 1, 0); } // the tip has no normal of its own
    colorize(cn, (c, x, y, z) => { const rr = Math.hypot(x, z) / rad; c.set(base).multiplyScalar(0.75 + 0.5 * rr + 0.12 * nz(x * 30, y * 30, z * 30)).lerp(new THREE.Color(0x5a7a3a), 0.12 * rr * (1 - t)); });
    parts.push(cn);
  }
  const g = mergeGeometries(parts.map(q => q.index ? q.toNonIndexed() : q)); treeGeo.set(key, g); return g;
}
function crownGeo(v) {
  const lite = detail.level < 1, key = 'crown' + v + (lite ? 'l' : ''); if (treeGeo.has(key)) return treeGeo.get(key);
  const r = rng(200 + v), parts = [];
  const trunk = new THREE.CylinderGeometry(0.03, 0.055, 0.66, 7, 3); trunk.translate(0, 0.33, 0);
  colorize(trunk, (c, x, y) => c.set(0x5a4030).multiplyScalar(0.8 + 0.2 * Math.sin(y * 40 + x * 30)));
  parts.push(trunk);
  for (let i = 0; i < 3; i++) { const a = r() * 6.28, br = new THREE.CylinderGeometry(0.012, 0.025, 0.32, 5); br.translate(0, 0.16, 0); br.rotateZ(0.7 + r() * 0.3); br.rotateY(a); br.translate(0, 0.48, 0); colorize(br, c => c.set(0x5a4030)); parts.push(br); }
  const n = 12 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = i < 3 ? r() * 0.08 : 0.12 + r() * 0.16, cy = 0.7 + (r() - 0.35) * 0.32 + (i < 3 ? 0.08 : 0);
    const rad = 0.1 + r() * 0.09;
    const b = new THREE.IcosahedronGeometry(rad, lite ? 1 : 2); const p = b.attributes.position, ph = r() * 10;
    for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j); const k = 1 + 0.22 * nz(x * 22 + ph, y * 22, z * 22) + 0.08 * Math.sin(x * 60 + z * 50 + ph); p.setXYZ(j, x * k, y * k * 0.85, z * k); }
    b.translate(Math.cos(a) * d, cy, Math.sin(a) * d); b.computeVertexNormals(); colorize(b, c => c.set(0x6c9a4a)); parts.push(b);
  }
  const g = mergeGeometries(parts.map(q => q.index ? q.toNonIndexed() : q)); treeGeo.set(key, g); return g;
}
export function makePine(h = 6, seed = 1) {
  const r = rng(seed); const g = new THREE.Group();
  const m = mesh(pineGeo(seed % 6), mat(0xffffff, { detail: 'leaf', dscale: 2.4, vertexColors: true }));
  m.scale.set(h * (0.9 + r() * 0.2), h, h * (0.9 + r() * 0.2)); g.add(m);
  shadowAll(g); m.receiveShadow = false; // stacked tiers would shade each other black
  return g;
}
export function makeRoundTree(h = 5, seed = 1, color) {
  const r = rng(seed); const g = new THREE.Group();
  const c = new THREE.Color(color || [0x5f8a40, 0x6c9a4a, 0x557d38, 0xb07a34][Math.floor(r() * 4)]);
  const geo = crownGeo(seed % 6).clone();
  const cy = 0.7, top = new THREE.Color(c).lerp(new THREE.Color(0xd8e090), 0.18), deep = new THREE.Color(c).multiplyScalar(0.42);
  colorize(geo, (col, x, y, z) => { if (y < 0.5 && Math.hypot(x, z) < 0.06) { col.set(0x5a4030); return; } const up = Math.max(0, Math.min(1, (y - cy + 0.25) / 0.5)), out = Math.min(1, Math.hypot(x, z) / 0.3); col.copy(deep).lerp(c, 0.4 + 0.4 * out).lerp(top, up * up * 0.7); col.multiplyScalar(0.9 + 0.2 * nz(x * 25, y * 25, z * 25)); });
  const m = mesh(geo, mat(0xffffff, { detail: 'leaf', dscale: 2, vertexColors: true }));
  m.scale.setScalar(h); g.add(m);
  shadowAll(g); return g;
}
export function makeRock(s = 1, seed = 1, color = 0x8a8680) {
  const r = rng(seed);
  const geo = new THREE.IcosahedronGeometry(s, 2);
  const p = geo.attributes.position;
  const sx = 0.8 + r() * 0.5, sy = 0.5 + r() * 0.3, sz = 0.8 + r() * 0.5, ph = r() * 10;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.18 * Math.sin(x * 3 + ph) * Math.cos(z * 2.5 + ph); p.setXYZ(i, x * sx * k, y * sy * k, z * sz * k); }
  geo.computeVertexNormals();
  return mesh(geo, mat(color, { detail: 'stone', dscale: 1.4 }));
}
export function makeFence(len = 6) {
  const g = new THREE.Group(); const wd = mat(0x8a6a4c, { detail: 'wood', dscale: 2 });
  for (let x = 0; x <= len; x += 1.5) g.add(mesh(G.box(0.12, 1, 0.12), wd, x - len / 2, 0.5, 0));
  g.add(mesh(G.box(len, 0.1, 0.06), wd, 0, 0.75, 0)); g.add(mesh(G.box(len, 0.1, 0.06), wd, 0, 0.4, 0));
  shadowAll(g); return g;
}
export function makeBoat(color = 0x4f6f8f) {
  const g = new THREE.Group();
  const s = new THREE.Shape(); s.moveTo(-0.9, 0.5); s.quadraticCurveTo(-0.8, -0.3, 0, -0.35); s.quadraticCurveTo(0.8, -0.3, 0.9, 0.5); s.lineTo(-0.9, 0.5);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: false }); geo.translate(0, 0, -2);
  const hull = mesh(geo, mat(color, { detail: 'wood', dscale: 1.5 })); g.add(hull);
  g.add(mesh(G.box(1.6, 0.08, 0.4), mat(0x8a6a4c), 0, 0.25, 0.6));
  g.add(mesh(G.box(1.6, 0.08, 0.4), mat(0x8a6a4c), 0, 0.25, -0.8));
  const oar = mesh(G.box(0.08, 0.08, 2.4), mat(0xb08a5c), 0.6, 0.5, 0); oar.rotation.y = 0.3; g.add(oar);
  shadowAll(g); return g;
}
export function makeChair(color = 0x6b4a33) {
  const g = new THREE.Group(); const wd = mat(color, { detail: 'wood', dscale: 3 });
  g.add(mesh(G.box(0.55, 0.08, 0.55), wd, 0, 0.48, 0));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(mesh(G.box(0.07, 0.48, 0.07), wd, a * 0.23, 0.24, b * 0.23)));
  g.add(mesh(G.box(0.55, 0.62, 0.07), wd, 0, 0.82, -0.25));
  [-1, 1].forEach(s => g.add(mesh(G.box(0.07, 0.62, 0.07), wd, s * 0.24, 0.82, -0.25)));
  shadowAll(g); return g;
}
export function makeBarrel() {
  const g = new THREE.Group();
  g.add(mesh(G.cyl(0.42, 0.42, 1, 10), mat(0x7a5536, { detail: 'wood', dscale: 3 }), 0, 0.5, 0));
  [0.2, 0.8].forEach(y => g.add(mesh(G.cyl(0.44, 0.44, 0.06, 10), mat(0x2d2a26, { metalness: 0.5 }), 0, y, 0)));
  shadowAll(g); return g;
}
export function makeCrate() { const m = mesh(G.box(0.8, 0.8, 0.8, 0.05), mat(0x9a7650, { detail: 'wood', dscale: 3 }), 0, 0.4, 0); return m; }
