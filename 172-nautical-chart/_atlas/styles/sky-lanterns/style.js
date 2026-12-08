// styles/sky-lanterns/style.js — "Sky Lanterns" (style contract, kit-api §3).
//
// Props (all synchronous and seeded; time enters only through userData.update(t, ...) hooks the scene calls):
//   sky()            -> dome (mirror-symmetric dusk gradient with a sunset glow, so the lake shows the same sky) + stars
//   lakeWorld()      -> the still lake (a dark, rippled, semi-transparent tint over the mirror world), the land round it,
//                       the violet hills on the horizon and their mirror copy
//   jetty()          -> wooden planks, stringers and posts running out into the lake, plus the lantern's little wire stand
//   lantern(plan)    -> the hero: a cream paper bag (lathe, deformed on the CPU from the plan's inflate value), wire ring,
//                       cross wires, fuel cell, flame, interior light, halo, cutaway window, warm-air streaks
//   crowd(plan)      -> several hundred instanced lanterns + additive halos, and their mirror copies in the lake
//   arrows()         -> billboarded outlined arrows: warm air up inside, cool air down outside
//   caption()        -> overlay plate (exact colours), two-line labels that roll between beats
//   mirrorOf(obj)    -> a y-flipped clone about the water (shares geometry and materials)
// The paper is a custom shader: dusk light on the outside, the flame's light coming through it (amber as the air warms),
// the inside face lit directly (seen through the cutaway), four slightly more opaque seams.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture } from "../../kit/textures.js";
import { GLSL_SAFE } from "../../kit/materials.js";
import { rng, clamp, ease } from "../../kit/time.js";
import * as lift from "./lift.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const PI = Math.PI, TAU = Math.PI * 2;
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ GLSL
const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FS = /* glsl */ `
uniform vec3 uZenith, uMid, uLow, uHorizon, uSun;
uniform float uSunAz, uSunGlow;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float y = abs(d.y);                       // mirror-symmetric: the lake shows the same sky below
  vec3 c = mix(uHorizon, uLow, smoothstep(0.0, 0.09, y));
  c = mix(c, uMid, smoothstep(0.07, 0.28, y));
  c = mix(c, uZenith, smoothstep(0.25, 0.8, y));
  vec3 s = vec3(-sin(uSunAz), 0.0, -cos(uSunAz));
  vec2 h = normalize(d.xz + vec2(1e-5));
  float toward = max(dot(h, s.xz), 0.0);
  float glow = exp(-y * 7.0) * (0.25 + 0.75 * toward * toward * toward);
  c += uSun * uSunGlow * (glow * 0.85 + exp(-y * 28.0) * pow(toward, 24.0) * 0.9);
  gl_FragColor = vec4(c, 1.0);
}`;
const STAR_VS = /* glsl */ `
attribute float aSize; attribute float aBright;
varying float vB;
void main() { vB = aBright; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize; gl_Position = projectionMatrix * mv; }`;
const STAR_FS = /* glsl */ `
uniform float uLevel; varying float vB;
void main() { vec2 p = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.12, length(p));
  gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * vB * a * uLevel, 1.0); }`;

const WATER_VS = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const WATER_FS = /* glsl */ `
uniform vec3 uCol, uSheen; uniform float uAlpha, uT, uRipple;
varying vec3 vW;
void main() {
  float dist = length(vW.xz - cameraPosition.xz);
  float fade = 1.0 / (1.0 + dist * 0.06);
  float r = sin(vW.z * 2.3 + vW.x * 0.35 + uT * 0.9) * 0.5 + sin(vW.z * 4.1 - vW.x * 0.6 - uT * 1.3 + 1.7) * 0.35
          + sin(vW.z * 0.9 + vW.x * 0.12 + uT * 0.5 + 0.6) * 0.4;
  r *= fade;
  vec3 v = normalize(cameraPosition - vW);
  float graze = 1.0 - clamp(v.y, 0.0, 1.0);
  float a = clamp(uAlpha + uRipple * 9.0 * r - 0.18 * graze * graze, 0.12, 0.85);
  gl_FragColor = vec4(uCol + uSheen * max(r, 0.0) * 0.25, a);
}`;

const PAPER_VS = /* glsl */ `
attribute float aShade;
varying vec3 vL; varying vec3 vN; varying vec3 vW; varying float vS;
void main() {
  vL = position; vS = aShade;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const PAPER_FS = /* glsl */ `
varying vec3 vL; varying vec3 vN; varying vec3 vW; varying float vS;
uniform vec3 uPaper, uWarmC, uHotC, uSkyTop, uSkyLow, uSun, uSunDir, uRim, uFlameP;
uniform float uFlame, uWarm, uCut, uCutDir, uCutHalf, uHt, uGlow, uGlowCold, uFall, uTrans, uSeam;
${GLSL_SAFE}
void main() {
  // ---- cutaway window (front of the bag, toward the camera's side); selection is arithmetic, no derivatives
  float th = atan(vL.x, vL.z);
  float da = abs(mod(th - uCutDir + 3.14159265, 6.2831853) - 3.14159265);
  float s = vL.y / max(uHt, 1e-3);
  float ha = uCutHalf * uCut, hv = 0.39 * uCut;
  float inA = 1.0 - step(ha, da), inV = 1.0 - step(hv, abs(s - 0.43));
  if (uCut > 0.002 && inA * inV > 0.5) discard;
  float rimA = (1.0 - step(ha + 0.028, da)) * (1.0 - step(hv + 0.014, abs(s - 0.43)));
  float rim = rimA * step(0.002, uCut);
  // ---- the flame's light inside the bag
  float dGl = length(vL - uFlameP);
  float level = uFlame * mix(uGlowCold, uGlow, uWarm);
  float G = level * (0.12 + 1.0 / (1.0 + uFall * dGl * dGl));
  vec3 tint = mix(uWarmC, uHotC, uWarm * 0.55);
  vec3 glowC = mix(vec3(1.0, 0.76, 0.46), tint, 0.35 + 0.6 * uWarm);
  float seam = 1.0 - uSeam * smoothstep(0.985, 1.0, abs(cos(2.0 * th)));
  vec3 n = safeNorm(vN);
  vec3 v = safeNorm(cameraPosition - vW);
  vec3 col;
  if (gl_FrontFacing) {
    vec3 amb = mix(uSkyLow, uSkyTop, n.y * 0.5 + 0.5) * 0.3;
    float sd = max(dot(n, uSunDir), 0.0);
    float fd = max(dot(n, normalize(vec3(-0.55, 0.75, 0.55))), 0.0);   // soft sky fill from upper left: folds read
    float back = safePow(max(dot(-v, uSunDir), 0.0), 4.0);   // sun behind the bag shines through it
    col = uPaper * (amb + uSun * (0.3 * sd + 0.25 * back) + vec3(0.62, 0.6, 0.78) * 0.5 * fd) * vS;
    col += glowC * G * uTrans * seam * (0.55 + 0.45 * vS);
  } else {
    col = glowC * G * 0.33 * (0.8 + 0.2 * seam) + uPaper * 0.03;
  }
  col = mix(col, uRim * (0.5 + 0.9 * level), rim * (1.0 - inA * inV));
  gl_FragColor = vec4(col, 1.0);
}`;

const FLAME_VS = /* glsl */ `varying float vY; void main() { vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLAME_FS = /* glsl */ `
varying float vY; uniform vec3 uCore, uTip; uniform float uLevel, uLen;
void main() { float u = clamp(vY / uLen, 0.0, 1.0); vec3 c = mix(uCore, uTip, smoothstep(0.15, 0.95, u)) * (2.6 - 1.2 * u);
  gl_FragColor = vec4(c * uLevel, 1.0); }`;

const HALO_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const HALO_FS = /* glsl */ `
varying vec2 vUv; uniform vec3 uCol; uniform float uLevel;
void main() { vec2 q = (vUv - 0.5) * 2.0; float r2 = dot(q, q);
  float g = exp(-r2 * 5.0) * 0.8 + exp(-r2 * 16.0) * 0.6; g *= 1.0 - smoothstep(0.6, 1.0, r2);
  gl_FragColor = vec4(uCol * g * uLevel, 1.0); }`;

const AIR_VS = /* glsl */ `
attribute vec3 aSeed; attribute float aK;
uniform float uT, uRate, uHt, uR, uSize, uScale, uLevel, uFlameY;
varying float vA; varying float vHot;
void main() {
  float ph = fract(uT * uRate + aSeed.x - aK * 0.0035);
  float ang = aSeed.y;
  vec3 p;
  float hot;
  if (ph < 0.6) {                       // a plume rising from the flame, swirling
    float u = ph / 0.6;
    float y = mix(uFlameY + 0.03, uHt * 0.84, pow(u, 0.85));
    float r = mix(0.012, 0.09 + 0.05 * aSeed.z, u * u);
    float a = ang + u * 5.0;
    p = vec3(sin(a) * r, y, cos(a) * r);
    hot = 1.0 - 0.45 * u;
  } else {                              // curls out under the dome and slides down the walls
    float v = (ph - 0.6) / 0.4;
    float a = ang + 5.0 + v * 2.2;
    float r = mix(0.11 + 0.05 * aSeed.z, uR * 0.82, smoothstep(0.0, 0.4, v));
    float y = uHt * 0.84 + uHt * 0.06 * sin(v * 3.14159) - uHt * 0.42 * smoothstep(0.25, 1.0, v);
    p = vec3(sin(a) * r, y, cos(a) * r);
    hot = 0.55 - 0.3 * v;
  }
  vA = smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.82, 1.0, ph)) * uLevel * (1.0 - aK * 0.1);
  vHot = hot;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = max(uSize * uScale / max(-mv.z, 0.05) * (1.0 - aK * 0.07), 1.0);
  gl_Position = projectionMatrix * mv;
}`;
const AIR_FS = /* glsl */ `
uniform vec3 uHotC, uCoolC; varying float vA; varying float vHot;
void main() { vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(q));
  gl_FragColor = vec4(mix(uCoolC, uHotC, vHot) * a * vA, 1.0); }`;

const CROWD_VS = /* glsl */ `
attribute vec2 aGlow;          // x: lit level * glow, y: hue jitter
uniform float uH;
varying float vY; varying vec2 vG; varying vec3 vN; varying vec3 vV;
void main() {
  vY = position.y / uH; vG = aGlow;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vV = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const CROWD_FS = /* glsl */ `
uniform vec3 uWarmC, uHotC, uPaper; uniform float uLevel;
varying float vY; varying vec2 vG; varying vec3 vN; varying vec3 vV;
${GLSL_SAFE}
void main() {
  float k = vG.x * uLevel;
  vec3 base = mix(uHotC, uWarmC, smoothstep(0.0, 0.9, vY) * (0.6 + 0.4 * vG.y));
  base = mix(base, uPaper, 0.25 * smoothstep(0.5, 1.0, vY));
  float edge = safePow(1.0 - abs(dot(safeNorm(vN), safeNorm(vV))), 2.0);
  float bottom = 1.0 + 1.4 * (1.0 - smoothstep(0.0, 0.35, vY));
  vec3 dusk = uPaper * vec3(0.55, 0.5, 0.62) * (0.42 + 0.25 * edge);   // unlit paper in the dusk light
  gl_FragColor = vec4(dusk * uLevel * 0.55 * clamp(vG.x * 1.5, 0.0, 1.0) + base * k * bottom * (0.75 + 0.5 * edge), 1.0);
}`;
const CHALO_VS = /* glsl */ `
attribute vec2 aGlow;
uniform float uSize, uStretch, uY;
varying vec2 vQ; varying float vK;
void main() {
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, uY, 0.0, 1.0);
  float sc = length(instanceMatrix[0].xyz);
  c.xy += position.xy * vec2(1.0, uStretch) * uSize * sc;
  vQ = position.xy * 2.0; vK = aGlow.x;
  gl_Position = projectionMatrix * c;
}`;
const CHALO_FS = /* glsl */ `
uniform vec3 uCol; uniform float uLevel; varying vec2 vQ; varying float vK;
void main() { float r2 = dot(vQ, vQ); float g = exp(-r2 * 4.0) * 0.7 + exp(-r2 * 18.0) * 0.5; g *= 1.0 - smoothstep(0.8, 1.0, r2);
  gl_FragColor = vec4(uCol * g * vK * uLevel, 1.0); }`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, LS = spec.lantern, L = lift.LANTERN;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const sunDir = () => { const a = spec.sky.sunAz; return new THREE.Vector3(-Math.sin(a), 0.12, -Math.cos(a)).normalize(); };

  // ---------------------------------------------------------------- mirror helper
  /** y-flipped clone about y = 0 (the water). Shares geometry + materials; three flips the face winding for det < 0. */
  function mirrorOf(obj) {
    const m = obj.clone(true);
    const drop = [];
    m.traverse((o) => { if (o.isLight) drop.push(o); });
    drop.forEach((o) => o.parent.remove(o));
    const g = new THREE.Group(); g.name = `${obj.name || "obj"}:mirror`;
    g.scale.y = -1; g.add(m);
    return g;
  }

  // ---------------------------------------------------------------- sky + stars
  function sky() {
    const S = spec.sky;
    const g = new THREE.Group(); g.name = "sky";
    const U = {
      uZenith: { value: lin(P.skyZenith) }, uMid: { value: lin(P.skyMid) }, uLow: { value: lin(P.skyLow) }, uHorizon: { value: lin(P.skyHorizon) },
      uSun: { value: lin(P.sun) }, uSunAz: { value: S.sunAz }, uSunGlow: { value: S.sunGlow },
    };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(S.radius, 64, 48), new THREE.ShaderMaterial({
      uniforms: U, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
    }));
    dome.material.name = "skyDome";
    dome.renderOrder = -10; dome.frustumCulled = false; g.add(dome);
    const R = rng(S.starSeed), n = S.stars;
    const pos = new Float32Array(n * 3), size = new Float32Array(n), br = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const y = 0.3 + 0.7 * Math.pow(R.next(), 0.7), a = R.next() * TAU, rr = Math.sqrt(1 - y * y), rad = S.radius * 0.95;
      pos.set([rr * Math.cos(a) * rad, y * rad, rr * Math.sin(a) * rad], i * 3);
      size[i] = 1.6 + 1.6 * Math.pow(R.next(), 3); br[i] = (0.25 + 0.6 * R.next()) * (y - 0.25);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    sg.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    sg.setAttribute("aBright", new THREE.BufferAttribute(br, 1));
    const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: { uLevel: { value: 1 } }, vertexShader: STAR_VS, fragmentShader: STAR_FS,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    stars.material.name = "stars";
    stars.renderOrder = -9; stars.frustumCulled = false; g.add(stars);
    return g;
  }

  // ---------------------------------------------------------------- the lake, the land round it, the hills
  const LK = spec.lake;
  const lakeE = (x, z) => Math.hypot((x - LK.c[0]) / LK.rx, (z - LK.c[1]) / LK.rz);
  function lakeWorld() {
    const g = new THREE.Group(); g.name = "lakeWorld";
    // water: a big plane; the land ring covers everything outside the ellipse
    const WU = { uCol: { value: lin(P.water) }, uSheen: { value: lin("#ffb98a") }, uAlpha: { value: LK.alpha }, uT: { value: 0 }, uRipple: { value: LK.ripple } };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.ShaderMaterial({
      uniforms: WU, vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, depthWrite: false, fog: false,
    }));
    water.material.name = "water";
    water.rotation.x = -PI / 2; water.position.set(LK.c[0], 0, LK.c[1]); water.renderOrder = 5; water.name = "water";
    g.add(water);
    // land: from the lake ellipse out to a circle (flat, dark), a low bank at the edge
    const segs = 200, Rout = 520, pos = [], idx = [];
    for (let k = 0; k <= segs; k++) {
      const a = (k / segs) * TAU, c = Math.cos(a), s = Math.sin(a);
      pos.push(LK.c[0] + LK.rx * c, 0.0, LK.c[1] + LK.rz * s);
      pos.push(LK.c[0] + LK.rx * 1.03 * c, 0.22, LK.c[1] + LK.rz * 1.03 * s);
      pos.push(LK.c[0] + Rout * c, 0.22, LK.c[1] + Rout * s);
    }
    for (let k = 0; k < segs; k++) for (let j = 0; j < 2; j++) {
      const a = k * 3 + j, b = (k + 1) * 3 + j;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); lg.setIndex(idx); lg.computeVertexNormals();
    const land = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ color: P.land, roughness: 0.95, side: THREE.DoubleSide }));
    land.material.name = "land"; land.name = "land"; land.receiveShadow = true;
    g.add(land);
    // hills: a jagged band on the horizon (vertex colours: hazy at the foot, darker at the ridge)
    const H = spec.hills, R = rng(H.seed), n = H.segs;
    const ph = [R.range(0, TAU), R.range(0, TAU), R.range(0, TAU), R.range(0, TAU)];
    const hp = [], hc = [], hi = [];
    const foot = lin("#6a5590"), ridge = lin(P.hills);
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * TAU;
      const h = H.h[0] + (H.h[1] - H.h[0]) * (0.5 + 0.22 * Math.sin(3 * a + ph[0]) + 0.16 * Math.sin(7 * a + ph[1]) + 0.08 * Math.sin(17 * a + ph[2]) + 0.04 * Math.sin(41 * a + ph[3]));
      const r = H.r0 + (H.r1 - H.r0) * (0.5 + 0.5 * Math.sin(2 * a + ph[3]));
      const x = LK.c[0] + r * Math.sin(a), z = LK.c[1] - r * Math.cos(a);
      hp.push(x, 0.0, z, x, h, z);
      hc.push(foot.r, foot.g, foot.b, ridge.r, ridge.g, ridge.b);
    }
    for (let k = 0; k < n; k++) { const a = k * 2, b = (k + 1) * 2; hi.push(a, b, a + 1, a + 1, b, b + 1); }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute("position", new THREE.Float32BufferAttribute(hp, 3));
    hg.setAttribute("color", new THREE.Float32BufferAttribute(hc, 3)); hg.setIndex(hi);
    const hills = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
    hills.material.name = "hills"; hills.name = "hills";
    g.add(hills);
    g.add(mirrorOf(hills));
    g.userData = { water, land, hills, update(t) { WU.uT.value = t; } };
    return g;
  }

  // ---------------------------------------------------------------- the jetty + the lantern's stand
  function jetty() {
    const J = spec.jetty;
    const g = new THREE.Group(); g.name = "jetty";
    const wood = woodTexture({ size: 256, boards: 1, seed: 141, grainFreq: 10, contrast: 0.45, dark: "#4a2f20", mid: "#6e4a33", light: "#8c6447", seam: "#3a2418" });
    const woodMat = materials.wood.clone(); woodMat.map = wood; woodMat.name = "planks";
    const step = J.plank + J.gap, n = Math.floor((J.z0 - J.z1) / step);
    const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(J.w, 0.05, J.plank), woodMat, n);
    const R = rng(1411), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cc = new THREE.Color();
    for (let i = 0; i < n; i++) {
      e.set(0, R.range(-0.01, 0.01), R.range(-0.006, 0.006)); q.setFromEuler(e);
      M.compose(new THREE.Vector3(R.range(-0.02, 0.02), J.top - 0.025, J.z1 + J.plank / 2 + i * step), q, new THREE.Vector3(1, 1, 1));
      planks.setMatrixAt(i, M);
      const k = R.range(0.8, 1.1); planks.setColorAt(i, cc.setRGB(k, k * R.range(0.95, 1.02), k * R.range(0.92, 1.0)));
    }
    planks.castShadow = true; planks.receiveShadow = true; planks.name = "planks";
    g.add(planks);
    for (const sx of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, J.z0 - J.z1), materials.woodDark);
      beam.position.set(sx * (J.w / 2 - 0.12), J.top - 0.12, (J.z0 + J.z1) / 2); g.add(beam);
      for (let z = J.z1 + 0.1; z < J.z0; z += J.posts) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, J.top + 0.1, 10), materials.woodDark);
        post.position.set(sx * (J.w / 2 + 0.02), (J.top + 0.1) / 2, z); g.add(post);
      }
    }
    // the stand: a little ring on three thin legs
    const S = spec.stand;
    const stand = new THREE.Group(); stand.name = "stand";
    const ring = new THREE.Mesh(new THREE.TorusGeometry(S.r, 0.006, 8, 48), materials.wire);
    ring.rotation.x = PI / 2; ring.position.y = S.h; stand.add(ring);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.4;
      const top = new THREE.Vector3(Math.sin(a) * S.r, S.h, Math.cos(a) * S.r), bot = new THREE.Vector3(Math.sin(a) * S.r * 1.5, 0, Math.cos(a) * S.r * 1.5);
      const len = top.distanceTo(bot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(S.leg, S.leg, len, 6), materials.wire);
      leg.position.copy(top).add(bot).multiplyScalar(0.5);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bot).normalize());
      stand.add(leg);
    }
    stand.position.set(0, J.top, 0);
    g.add(stand);
    g.userData = { planks, stand, ringY: J.top + S.h };
    return g;
  }

  // ---------------------------------------------------------------- the hero lantern
  const prof = lift.profile(44);
  /** lantern geometry with base (r, y, theta) kept for the CPU deformation */
  function bagGeometry(segs = 72) {
    const rows = prof.length, cols = segs + 1;
    const pos = new Float32Array(rows * cols * 3), uv = new Float32Array(rows * cols * 2), idx = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i, th = (i / segs) * TAU;
      pos[k * 3] = prof[j][0] * Math.sin(th); pos[k * 3 + 1] = prof[j][1]; pos[k * 3 + 2] = prof[j][0] * Math.cos(th);
      uv[k * 2] = i / segs; uv[k * 2 + 1] = j / (rows - 1);
    }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < segs; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("aShade", new THREE.BufferAttribute(new Float32Array(rows * cols).fill(1), 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.userData = { rows, cols, segs };
    return geo;
  }
  /** deform(geo, f) — rewrite every vertex from the inflate value f (0 slack .. 1 taut); pure function of f */
  function deform(geo, f) {
    const { rows, cols, segs } = geo.userData, pos = geo.attributes.position.array, shade = geo.attributes.aShade.array;
    const slack = 1 - f, hs = L.slackH + (1 - L.slackH) * f;
    const W = LS.wrinkle;
    for (let j = 0; j < rows; j++) {
      const r0 = prof[j][0], y0 = prof[j][1], s = y0 / L.H;
      for (let i = 0; i < cols; i++) {
        const th = (i / segs) * TAU, k = (j * cols + i) * 3;
        const pole = Math.min(1, r0 / (L.rTop * 0.5));                   // nothing jagged at the top pole
        const pleat = Math.sin(8 * th + 0.6 * Math.sin(3 * th)) * (0.25 + s) + 0.45 * Math.sin(13 * th - 9 * s + 2) * Math.sin(PI * s);
        const wr = slack * W * pleat * Math.min(1, s / 0.1) * pole;
        const bulge = 1 + slack * (0.07 * Math.sin(PI * s) - 0.16 * s * s) + f * 0.018 * (1 - Math.abs(Math.cos(2 * th))) * Math.sin(PI * Math.min(1, s / L.shoulder));
        const r = Math.max(r0 * bulge + wr, 0.0004 * (1 - s) + 0.0002);
        const y = y0 * hs - slack * 0.12 * L.H * lift.sstep(0.7, 1, s) * (0.7 + 0.3 * Math.cos(3 * th) * pole);
        shade[j * cols + i] = 1 - 0.34 * slack * Math.max(0, -pleat) * Math.min(1, s / 0.1);
        pos[k] = r * Math.sin(th) + slack * 0.05 * s * s * L.H;
        pos[k + 1] = Math.max(y, 0);
        pos[k + 2] = r * Math.cos(th);
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.aShade.needsUpdate = true;
    geo.computeVertexNormals();
    return hs;
  }
  function lantern(plan) {
    const g = new THREE.Group(); g.name = "heroLantern";
    const body = new THREE.Group(); body.name = "body"; g.add(body);   // tilts round the ring
    const geo = bagGeometry(72);
    const U = {
      uPaper: { value: lin(P.paper) }, uWarmC: { value: lin(P.paperWarm) }, uHotC: { value: lin(P.paperHot) },
      uSkyTop: { value: lin("#7f8fe0") }, uSkyLow: { value: lin("#c88aa8") }, uSun: { value: lin(P.sun) }, uSunDir: { value: sunDir() },
      uRim: { value: lin(LS.rim) }, uFlameP: { value: new THREE.Vector3(0, L.flameY + 0.03, 0) },
      uFlame: { value: 0 }, uWarm: { value: 0 }, uCut: { value: 0 }, uCutDir: { value: LS.cutDir }, uCutHalf: { value: LS.cutHalf },
      uHt: { value: L.H }, uGlow: { value: LS.glow }, uGlowCold: { value: LS.glowCold }, uFall: { value: LS.falloff },
      uTrans: { value: LS.transmit }, uSeam: { value: LS.seam },
    };
    const paperMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: PAPER_VS, fragmentShader: PAPER_FS, side: THREE.DoubleSide });
    paperMat.name = "paper";
    const paper = new THREE.Mesh(geo, paperMat); paper.name = "paper"; paper.frustumCulled = false;
    body.add(paper);
    // wire ring, cross wires, fuel cell
    const ring = new THREE.Mesh(new THREE.TorusGeometry(L.rRing, 0.0045, 8, 64), materials.wire);
    ring.rotation.x = PI / 2; body.add(ring);
    for (const a of [0, PI / 2]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, L.rRing * 2, 6), materials.wire);
      w.rotation.z = PI / 2; w.rotation.y = a; w.position.y = 0.004; body.add(w);
    }
    const fuel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.07), materials.fuel);
    fuel.position.y = 0.012; body.add(fuel);
    // flame: a teardrop lathe, additive
    const [fw, fh] = LS.flameSize, fp = [];
    for (let i = 0; i <= 16; i++) { const u = i / 16; fp.push(new THREE.Vector2(fw * Math.pow(Math.sin(PI * Math.min(1, u * 1.15)), 0.7) * (1 - 0.65 * u) + 0.0002, fh * u)); }
    const FU = { uCore: { value: lin(P.flameCore) }, uTip: { value: lin(P.paperHot) }, uLevel: { value: 0 }, uLen: { value: fh } };
    const flame = new THREE.Mesh(new THREE.LatheGeometry(fp, 16), new THREE.ShaderMaterial({ uniforms: FU, vertexShader: FLAME_VS, fragmentShader: FLAME_FS,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    flame.material.name = "flame"; flame.position.y = 0.026; flame.renderOrder = 12; body.add(flame);
    // halos: a small one on the flame, a big soft one round the whole bag (billboards)
    const halo = (size, col) => {
      const HU = { uCol: { value: lin(col) }, uLevel: { value: 0 } };
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ uniforms: HU, vertexShader: HALO_VS, fragmentShader: HALO_FS,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: true }));
      m.material.name = "halo"; m.renderOrder = 11; m.userData.noDepth = true; m.userData.U = HU;
      return m;
    };
    const flameHalo = halo(0.22, P.flame); flameHalo.position.y = L.flameY; body.add(flameHalo);
    const bagHalo = halo(2.2, P.paperWarm); bagHalo.position.y = L.H * 0.5; body.add(bagHalo);
    // warm air streaks (points along closed-form curls; seen through the cutaway)
    const A = LS.air, nP = A.n * A.trail, R = rng(1412);
    const seeds = new Float32Array(nP * 3), ks = new Float32Array(nP), pp = new Float32Array(nP * 3);
    for (let i = 0; i < A.n; i++) {
      const s = [R.next(), R.range(0, TAU), R.next()];
      for (let k = 0; k < A.trail; k++) { const j = i * A.trail + k; seeds.set(s, j * 3); ks[j] = k; }
    }
    const ag = new THREE.BufferGeometry();
    ag.setAttribute("position", new THREE.BufferAttribute(pp, 3));
    ag.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));
    ag.setAttribute("aK", new THREE.BufferAttribute(ks, 1));
    const AU = {
      uT: { value: 0 }, uRate: { value: A.rate }, uHt: { value: L.H }, uR: { value: L.rTop }, uSize: { value: A.size }, uScale: { value: 1000 },
      uLevel: { value: 0 }, uFlameY: { value: L.flameY }, uHotC: { value: lin("#fff0c4") }, uCoolC: { value: lin("#ff5414") },
    };
    const air = new THREE.Points(ag, new THREE.ShaderMaterial({ uniforms: AU, vertexShader: AIR_VS, fragmentShader: AIR_FS,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    air.material.name = "warmAir"; air.frustumCulled = false; air.renderOrder = 10; body.add(air);
    // the lantern's light on the jetty
    const pl = new THREE.PointLight(LS.light.color, 0, LS.light.distance, 2);
    pl.position.y = L.flameY + 0.05; pl.name = "lanternLight"; body.add(pl);

    const camQ = new THREE.Quaternion(), parentQ = new THREE.Quaternion();
    g.userData = {
      paper, body, flame, uniforms: U, air,
      /** update(t, camera) -> state at t (pose from the plan; everything rewritten from t) */
      update(t, camera) {
        const f = plan.inflateAt(t), w = plan.warmAt(t), fl0 = plan.flameAt(t), cut = plan.cutAt(t);
        const flick = 1 + 0.07 * Math.sin(23.1 * t) + 0.05 * Math.sin(37.7 * t + 1.3) + 0.04 * Math.sin(11.3 * t + 0.4);
        const fl = fl0 * flick;
        const hs = deform(geo, ease.outCubic(f));
        const pose = plan.heroAt(t);
        g.position.set(pose.p[0], pose.p[1], pose.p[2]);
        body.rotation.set(pose.tiltX, 0, pose.tiltZ);
        U.uFlame.value = fl; U.uWarm.value = w; U.uCut.value = cut; U.uHt.value = L.H * hs;
        FU.uLevel.value = fl0 > 0 ? 0.55 + 0.45 * fl : 0;
        flame.scale.set(1 + 0.08 * Math.sin(19.3 * t + 0.5), (0.6 + 0.4 * fl0) * (1 + 0.16 * Math.sin(27.1 * t) + 0.08 * Math.sin(13.7 * t + 2)), 1 + 0.08 * Math.sin(17.9 * t + 1.1));
        flameHalo.userData.U.uLevel.value = 0.9 * fl;
        bagHalo.userData.U.uLevel.value = LS.halo * fl * (0.25 + 0.75 * w) * (1 - 0.7 * cut);
        bagHalo.position.y = L.H * hs * 0.5;
        // billboards face the camera (world orientation = camera's)
        g.updateWorldMatrix(true, true);
        camera.getWorldQuaternion(camQ);
        body.getWorldQuaternion(parentQ);
        const local = parentQ.clone().invert().multiply(camQ);
        flameHalo.quaternion.copy(local); bagHalo.quaternion.copy(local);
        AU.uT.value = t; AU.uHt.value = L.H * hs; AU.uLevel.value = A.level * fl0 * (0.35 + 0.65 * w) * clamp(cut * 3);
        AU.uScale.value = stage.height / (2 * Math.tan((camera.fov * PI) / 360));
        pl.intensity = LS.light.intensity * fl * (0.4 + 0.6 * w);
        return { inflate: f, warm: w, flame: fl0, cut, hs, pose };
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the crowd (instanced) + its mirror
  function crowd(plan) {
    const C = spec.crowd, n = plan.crowd.length;
    const g = new THREE.Group(); g.name = "crowd";
    const lp = lift.profile(C.rings).map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(lp, C.segs);
    const glow = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    geo.setAttribute("aGlow", glow);
    const mk = (level) => new THREE.ShaderMaterial({
      uniforms: { uWarmC: { value: lin(P.paperWarm) }, uHotC: { value: lin(P.paperHot) }, uPaper: { value: lin(P.paper) }, uLevel: { value: level }, uH: { value: L.H } },
      vertexShader: CROWD_VS, fragmentShader: CROWD_FS, side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geo, mk(C.glow), n);
    mesh.material.name = "crowdPaper"; mesh.frustumCulled = false; mesh.name = "crowdLanterns";
    g.add(mesh);
    const hgeo = new THREE.PlaneGeometry(1, 1);
    hgeo.setAttribute("aGlow", glow);
    const mkHalo = (level, stretch) => new THREE.ShaderMaterial({
      uniforms: { uCol: { value: lin(P.paperWarm) }, uLevel: { value: level }, uSize: { value: C.haloSize }, uStretch: { value: stretch }, uY: { value: L.H * 0.4 } },
      vertexShader: CHALO_VS, fragmentShader: CHALO_FS, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    const halos = new THREE.InstancedMesh(hgeo, mkHalo(C.halo, 1), n);
    halos.instanceMatrix = mesh.instanceMatrix;
    halos.material.name = "crowdHalo"; halos.frustumCulled = false; halos.renderOrder = 11; halos.userData.noDepth = true;
    g.add(halos);
    // mirror copies share the instance matrices and glow attribute
    const mir = new THREE.Group(); mir.name = "crowd:mirror"; mir.scale.y = -1;
    const mMesh = new THREE.InstancedMesh(geo, mk(C.glow * C.mirrorLevel), n); mMesh.instanceMatrix = mesh.instanceMatrix; mMesh.frustumCulled = false;
    mMesh.material.name = "crowdPaperMirror";
    const mHalo = new THREE.InstancedMesh(hgeo, mkHalo(C.halo * C.mirrorLevel, 1.7), n); mHalo.instanceMatrix = mesh.instanceMatrix; mHalo.frustumCulled = false;
    mHalo.material.name = "crowdHaloMirror"; mHalo.renderOrder = 1; mHalo.userData.noDepth = true;
    mir.add(mMesh, mHalo);
    g.add(mir);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    g.userData = {
      mesh, halos, mirror: mir,
      update(t) {
        let shown = 0;
        for (const c of plan.crowd) {
          const s = plan.crowdAt(c, t);
          const k = s.show > 0.001 ? c.s * (0.15 + 0.85 * s.show) : 0;
          e.set(s.tilt * 0.7, c.ph[0], s.tilt); q.setFromEuler(e);
          M.compose(v.set(s.p[0], s.p[1], s.p[2]), q, sc.set(k || 1e-4, k || 1e-4, k || 1e-4));
          mesh.setMatrixAt(c.i, M);
          glow.setXY(c.i, s.show * (0.3 + 0.7 * s.lit) * c.glow * (0.92 + 0.08 * Math.sin(9.1 * t + c.ph[1])), c.hue);
          if (s.show > 0.001) shown++;
        }
        mesh.instanceMatrix.needsUpdate = true; glow.needsUpdate = true;
        return { shown };
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- arrows: warm air up inside, cool air down outside
  function arrowShape(w, h) {
    const s = new THREE.Shape(), sw = w * 0.36, hh = h * 0.46;
    s.moveTo(-sw / 2, -h / 2); s.lineTo(sw / 2, -h / 2); s.lineTo(sw / 2, h / 2 - hh); s.lineTo(w / 2, h / 2 - hh);
    s.lineTo(0, h / 2); s.lineTo(-w / 2, h / 2 - hh); s.lineTo(-sw / 2, h / 2 - hh); s.closePath();
    return s;
  }
  function arrows() {
    const A = spec.arrows;
    const g = new THREE.Group(); g.name = "arrows";
    const fillGeo = new THREE.ShapeGeometry(arrowShape(A.size * 0.62, A.size));
    const lineGeo = new THREE.ShapeGeometry(arrowShape(A.size * 0.62 + 0.03, A.size + 0.036));
    lineGeo.translate(0, 0.001, -0.001);
    const make = (col, inside) => {
      const a = new THREE.Group();
      const fm = new THREE.MeshBasicMaterial({ color: lin(col, inside ? 1.0 : 1.25), transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const om = new THREE.MeshBasicMaterial({ color: lin(A.outline), transparent: true, depthWrite: false, side: THREE.DoubleSide });
      fm.name = inside ? "arrowWarm" : "arrowCool"; om.name = "arrowLine";
      const o = new THREE.Mesh(lineGeo, om), f = new THREE.Mesh(fillGeo, fm);
      o.renderOrder = 13; f.renderOrder = 14;
      a.add(o, f); a.userData = { fm, om };
      g.add(a);
      return a;
    };
    // 2 cool arrows per side outside (down), 2 warm arrows inside (up)
    const list = [];
    for (const side of [-1, 1]) for (let k = 0; k < 2; k++) list.push({ obj: make(A.cool, false), side, k, up: false });
    for (let k = 0; k < 2; k++) list.push({ obj: make(A.warm, true), side: 0, k, up: true });
    const camQ = new THREE.Quaternion(), right = new THREE.Vector3(), rotZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), PI);
    g.userData = {
      /** update(t, level, base [x,y,z] ring centre, height, camera) */
      update(t, level, base, ht, camera) {
        g.visible = level > 0.001;
        if (!g.visible) return;
        camera.getWorldQuaternion(camQ);
        right.set(1, 0, 0).applyQuaternion(camQ); right.y = 0; right.normalize();
        for (const a of list) {
          const ph = (((t * 0.55 + a.k * 0.5) % 1) + 1) % 1;
          const fade = Math.min(1, ph / 0.18) * Math.min(1, (1 - ph) / 0.22);
          const off = a.side * (L.rTop + 0.2);
          const y = a.up ? base[1] + ht * (0.22 + 0.5 * ph) : base[1] + ht * (0.92 - 0.62 * ph);
          a.obj.position.set(base[0] + right.x * off, y, base[2] + right.z * off);
          a.obj.quaternion.copy(camQ);
          if (!a.up) a.obj.quaternion.multiply(rotZ);
          const op = level * fade;
          a.obj.userData.fm.opacity = op; a.obj.userData.om.opacity = op * 0.9;
          a.obj.visible = op > 0.002;
        }
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, two-line labels
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current lines, b = next lines, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (lines) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = Math.max(...lines.map((s) => mx.measureText(s).width));
      const avail = Q.w - 96;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(4,6,24,0.4)"; x.beginPath(); x.roundRect(ox + 5, oy + 10, pw, ph, 26); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 26); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 24); x.stroke();
      // a little lantern icon: glow, bag, ring
      const cx = ox + 38, cy = oy + ph / 2;
      const gr = x.createRadialGradient(cx, cy, 2, cx, cy, 30);
      gr.addColorStop(0, "rgba(255,200,120,0.55)"); gr.addColorStop(1, "rgba(255,160,80,0)");
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, 30, 0, TAU); x.fill();
      x.fillStyle = Q.icon; x.beginPath();
      x.moveTo(cx - 10, cy + 18); x.lineTo(cx + 10, cy + 18); x.lineTo(cx + 14, cy - 8);
      x.quadraticCurveTo(cx + 14, cy - 22, cx, cy - 22); x.quadraticCurveTo(cx - 14, cy - 22, cx - 14, cy - 8); x.closePath(); x.fill();
      x.fillStyle = Q.iconGlow; x.beginPath(); x.ellipse(cx, cy + 12, 4, 6, 0, 0, TAU); x.fill();
      const tx = ox + 76;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 8, pw - (tx - ox) - 10, ph - 16); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.92;
      const block = (lines, size, dy) => {
        x.font = `${Q.weight} ${size}px ${Q.font}`;
        const lh = size * Q.lineGap, h0 = oy + ph / 2 - ((lines.length - 1) * lh) / 2 + size * 0.04;
        lines.forEach((s, i) => x.fillText(s, tx, h0 + i * lh + dy));
      };
      if (st.e < 1) block(st.a, st.sa, -st.e * roll);
      if (st.b) block(st.b, st.sb, (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, sa: sizeFor(Lb.a), sb: b ? sizeFor(b) : 0 });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { sky, lakeWorld, jetty, lantern, crowd, arrows, caption, mirrorOf };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: lift, motion: lift,
  };
}
