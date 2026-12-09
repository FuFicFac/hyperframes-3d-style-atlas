// styles/bioluminescence/style.js — "Bioluminescence": a moonlit cove whose water glows blue-green wherever it is
// stirred, then fades. Every frame is a pure function of t: glow stamps and sparkles carry their birth time and the
// shaders compute age = t - t0; wave swash and breaking crests come from the same wave table (glow.js) in GLSL.
//
// props
//   cove({ waves })            -> sky + stars + moon, far ridge, sand (heightfield), water (crests, glade, glow), swash
//                                 sheet, rocks; update(t)
//   glowStamps(list)           -> instanced additive stamps (blob / ring), one draw call; update(t)
//   sparkles(list)             -> flashing points, one draw call; update(t, fovDeg)
//   pebble()                   -> a small flat stone; set(pose)
//   school(n)                  -> instanced fish silhouettes; set(poses)
//   boat({ len, beam })        -> an empty open skiff seen from above; set(pose)
//   micro({ specks })          -> the macro world under the surface: backdrop, light shafts, plankton specks; update(t, fovDeg)
//   caption()                  -> overlay chip; show({ a, b, u }) rolls one label out and the next in (exactly one label).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { clamp, ease, rng } from "../../kit/time.js";
import { fbm2 } from "../../kit/noise.js";
import * as plan from "./glow.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const PI = Math.PI, TAU = PI * 2;

// ---------------------------------------------------------------- shared GLSL: shore + wave table (mirrors glow.js)
const WAVES_GLSL = /* glsl */ `
uniform float uTime;
uniform vec2 uShore;      // z0, k
uniform vec4 uW0[3];      // t0, dur, reach, sweep
uniform vec4 uW1[3];      // xs, glow, tau, speed
uniform vec4 uW2[3];      // A, breakDist, width, foam
float sq(float x) { return x * x; }
float shoreZ(float x) { return uShore.x - uShore.y * x * x; }
float tArr(int i, float x) { return uW0[i].x + abs(x - uW1[i].x) * uW0[i].w; }
float envU(float u) {
  if (u <= 0.0 || u >= 1.0) return 0.0;
  if (u < 0.3) { float a = 1.0 - u / 0.3; return 1.0 - a * a; }
  return 0.5 + 0.5 * cos(3.14159265 * (u - 0.3) / 0.7);
}
`;

const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FS = /* glsl */ `
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uBelow; uniform vec3 uMoonDir; uniform vec3 uMoonCol;
varying vec3 vDir;
void main() {
  float y = vDir.y;
  vec3 c = y > 0.0 ? mix(mix(uHorizon, uMid, smoothstep(0.0, 0.22, y)), uTop, smoothstep(0.22, 0.85, y)) : mix(uHorizon * 0.55, uBelow, (1.0 - smoothstep(-0.08, 0.0, y)));
  float m = max(dot(normalize(vDir), uMoonDir), 0.0);
  c += uMoonCol * (pow(m, 400.0) * 0.5 + pow(m, 40.0) * 0.06) * step(-0.01, y);
  gl_FragColor = vec4(c, 1.0);
}`;
const STAR_VS = /* glsl */ `
attribute float aSize; attribute float aBright; varying float vB;
void main() { vB = aBright; gl_PointSize = aSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const STAR_FS = /* glsl */ `
varying float vB;
void main() { vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0; float a = exp(-d * 3.0); gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * vB * a, 1.0); }`;
const MOON_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const MOON_FS = /* glsl */ `
uniform vec3 uCol; uniform float uDisc; varying vec2 vUv;
void main() {
  float r = length(vUv);
  float disc = (1.0 - smoothstep(uDisc - 0.012, uDisc, r));
  float limb = 1.0 - 0.25 * pow(clamp(r / uDisc, 0.0, 1.0), 3.0);
  float mare = 0.88 + 0.12 * sin(vUv.x * 23.0 + 1.3) * sin(vUv.y * 17.0 + 0.4);
  float halo = exp(-max(r - uDisc, 0.0) * 9.0) * 0.35 * (1.0 - disc);
  gl_FragColor = vec4(uCol * (disc * limb * mare * 1.35 + halo * 0.5), 1.0);
}`;

const WATER_VS = /* glsl */ `
${WAVES_GLSL}
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  float dz = shoreZ(w.x) - w.z;
  float h = 0.0;
  for (int i = 0; i < 3; i++) {
    float c = (tArr(i, w.x) - uTime) * uW1[i].w;
    float exist = (1.0 - smoothstep(30.0, 45.0, c)) * step(0.0, c);
    float broken = 1.0 - smoothstep(0.0, uW2[i].y, c);
    float band = exp(-sq((dz - c) / uW2[i].z));
    h += uW2[i].x * band * exist * (1.0 - 0.65 * broken);
  }
  w.y += h;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const WATER_FS = /* glsl */ `
${WAVES_GLSL}
uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform vec3 uSkyTop; uniform vec3 uGlade; uniform vec3 uMoonDir;
uniform vec3 uGlow; uniform vec3 uCore; uniform float uLevel; uniform float uRipple; uniform float uSharp; uniform float uBroad; uniform vec3 uFoamCol;
varying vec3 vW;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  vec2 p = vW.xz;
  // slow ripples: gradient of a sum of sines (pure f(t))
  vec2 g = vec2(0.0);
  vec2 k1 = vec2(0.83, 0.31), k2 = vec2(-0.47, 1.13), k3 = vec2(1.71, -0.62), k4 = vec2(-2.3, -1.9);
  g += k1 * cos(dot(p, k1) * 1.3 + uTime * 0.9);
  g += k2 * cos(dot(p, k2) * 1.1 - uTime * 0.7) * 0.8;
  g += k3 * cos(dot(p, k3) * 1.9 + uTime * 1.3) * 0.45;
  g += k4 * cos(dot(p, k4) * 2.6 - uTime * 1.6) * 0.25;
  vec3 n = normalize(vec3(-g.x * uRipple, 1.0, -g.y * uRipple));
  vec3 R = reflect(-V, n);
  float fres = 0.03 + 0.97 * pow(clamp(1.0 - dot(n, V), 0.0, 1.0), 5.0);
  vec3 sky = mix(uSky, uSkyTop, clamp(R.y * 2.5, 0.0, 1.0));
  vec3 col = mix(uDeep, sky, clamp(fres * 0.95 + 0.06, 0.0, 1.0));
  float m = max(dot(R, uMoonDir), 0.0);
  col += uGlade * (pow(m, uSharp) * 1.5 + pow(m, uBroad) * 0.05);
  float dz = shoreZ(vW.x) - vW.z;
  float far = smoothstep(90.0, 330.0, length(vW.xz - cameraPosition.xz));
  float nearShore = 1.0 - smoothstep(25.0, 60.0, length(vW.xz - cameraPosition.xz));
  col = mix(col, uShallow, exp(-max(dz, 0.0) / 2.2) * 0.55 * nearShore);
  // breaking crests + the lingering surf glow
  float gl = 0.0, foam = 0.0;
  for (int i = 0; i < 3; i++) {
    float tA = tArr(i, vW.x);
    float c = (tA - uTime) * uW1[i].w;
    float exist = (1.0 - smoothstep(30.0, 45.0, c)) * step(0.0, c);
    float broken = 1.0 - smoothstep(0.0, uW2[i].y, c);
    float band = exp(-sq((dz - c) / (uW2[i].z * 0.55)));
    gl += uW1[i].y * band * broken * exist * 1.0;
    foam += uW2[i].w * band * (0.25 + 0.75 * broken) * exist;
    float age = uTime - tA;
    gl += step(0.0, age) * uW1[i].y * exp(-max(age, 0.0) / uW1[i].z) * exp(-max(dz, 0.0) / 1.2) * 0.45;
    foam += step(0.0, age) * uW2[i].w * exp(-max(age, 0.0) / 0.9) * exp(-max(dz, 0.0) / 1.0) * 0.5;
  }
  col += uFoamCol * clamp(foam, 0.0, 1.0) * 0.55;
  col += mix(uGlow, uCore, clamp(gl - 0.8, 0.0, 1.0) * 0.6) * gl * uLevel;
  col = mix(col, uSky * 0.7, far * 0.55);
  gl_FragColor = vec4(col, 1.0);
}`;

const SWASH_VS = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.y += 0.012; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SWASH_FS = /* glsl */ `
${WAVES_GLSL}
uniform vec3 uFilm; uniform vec3 uFoamCol; uniform vec3 uGlow; uniform vec3 uCore; uniform float uLevel;
varying vec3 vW;
void main() {
  float d = vW.z - shoreZ(vW.x);
  float a = 0.0, foam = 0.0, gl = 0.0;
  for (int i = 0; i < 3; i++) {
    float tA = tArr(i, vW.x);
    float u = (uTime - tA) / uW0[i].y;
    float F = uW0[i].z * envU(u);
    float age = uTime - tA;
    float g = uW1[i].y * exp(-max(age, 0.0) / uW1[i].z);
    float inside = (1.0 - smoothstep(F - 0.25, F + 0.02, d)) * step(0.001, F);
    float front = exp(-sq((F - d) / 0.2)) * step(0.001, F);
    float rising = u < 0.3 ? 1.0 : 0.55;
    // the wet mark where the swash has been, drying slowly
    float maxF = u < 0.3 ? F : uW0[i].z;
    float wet = step(0.0, u) * (1.0 - smoothstep(maxF - 0.4, maxF + 0.05, d)) * exp(-max(age - uW0[i].y * 0.3, 0.0) / 3.5);
    a = max(a, max(inside * 0.5, wet * 0.28));
    foam = max(foam, front * rising * uW2[i].w);
    gl += g * (0.1 * inside + 0.85 * front * rising + 0.03 * wet);
  }
  vec3 col = uFilm * a + uFoamCol * foam * 0.6 + mix(uGlow, uCore, clamp(gl - 0.8, 0.0, 1.0) * 0.6) * gl * uLevel;
  float alpha = clamp(a + foam * 0.5, 0.0, 1.0);
  if (alpha < 0.002 && gl < 0.002) discard;
  gl_FragColor = vec4(col, alpha);
}`;

const STAMP_VS = /* glsl */ `
attribute vec4 aA;   // x, z, t0, kind
attribute vec4 aB;   // strength, r0, grow, tau
attribute vec4 aC;   // vx, vz, tauV, y
uniform float uTime;
varying vec2 vQ; varying float vI; varying float vKind; varying float vR; varying float vW;
void main() {
  float age = uTime - aA.z;
  float alive = step(0.0, age) * step(age, aB.w * 6.0 + 0.4);
  float ag = max(age, 0.0);
  float r = aB.y + aB.z * (1.0 - exp(-ag / 0.8));
  float dv = aC.z > 0.0 ? aC.z * (1.0 - exp(-ag / aC.z)) : 0.0;
  vec3 c = vec3(aA.x + aC.x * dv, aC.w, aA.y + aC.y * dv);
  float ring = step(0.5, aA.w);
  float wid = 0.1 + 0.08 * r;
  float R = r + ring * wid * 2.5;
  vec3 p = c + vec3(position.x * R, 0.0, -position.y * R);
  vQ = position.xy * R; vKind = ring; vR = r; vW = wid;
  vI = aB.x * smoothstep(0.0, 0.06, ag) * exp(-ag / aB.w) * alive;
  gl_Position = alive > 0.5 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const STAMP_FS = /* glsl */ `
uniform vec3 uGlow; uniform vec3 uCore; uniform float uLevel;
varying vec2 vQ; varying float vI; varying float vKind; varying float vR; varying float vW;
void main() {
  float d = length(vQ);
  float blob = exp(-3.0 * (d / vR) * (d / vR));
  float ring = exp(-(d - vR) * (d - vR) / (vW * vW)) + 0.12 * blob;
  float k = mix(blob, ring, vKind) * vI;
  if (k < 0.0005) discard;
  gl_FragColor = vec4(mix(uGlow, uCore, clamp(k - 0.7, 0.0, 1.0) * 0.5) * k * uLevel, 1.0);
}`;

const SPARK_VS = /* glsl */ `
attribute vec4 aP;   // x, y, z, tf
attribute vec4 aQ;   // bright, size, tau, vy
attribute vec4 aV;   // vx, vz, tauV, -
uniform float uTime; uniform float uPx;
varying float vI;
void main() {
  float age = uTime - aP.w;
  float alive = step(0.0, age) * step(age, aQ.z * 7.0 + 0.3);
  float ag = max(age, 0.0);
  float dv = aV.z > 0.0 ? aV.z * (1.0 - exp(-ag / aV.z)) : 0.0;
  float y = aP.y + (aQ.w > 0.0 ? max(0.0, aQ.w * ag - 4.9 * ag * ag) : 0.0);
  vec3 p = vec3(aP.x + aV.x * dv, y, aP.z + aV.y * dv);
  vI = aQ.x * smoothstep(0.0, 0.035, ag) * exp(-ag / aQ.z) * alive;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_PointSize = alive > 0.5 ? clamp(aQ.y * uPx / max(-mv.z, 0.05), 1.6, 24.0) : 0.0;
  gl_Position = alive > 0.5 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const SPARK_FS = /* glsl */ `
uniform vec3 uGlow; uniform vec3 uCore; uniform float uLevel;
varying float vI;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float a = exp(-dot(q, q) * 14.0);
  float k = a * vI;
  if (k < 0.001) discard;
  gl_FragColor = vec4(mix(uGlow, uCore, a * 0.6) * k * uLevel, 1.0);
}`;

const SPECK_VS = /* glsl */ `
attribute vec4 aC;   // closest point on the swirl (xyz), tc
attribute vec4 aT;   // tangent (xyz), fall
attribute vec4 aS;   // flash, size, tone, -
uniform float uTime; uniform float uPx; uniform float uTheta;
varying float vF; varying float vTone;
void main() {
  vec3 v = position - aC.xyz;
  float th = uTheta * aT.w * smoothstep(aC.w - 0.35, aC.w + 0.8, uTime);
  vec3 k = aT.xyz;
  float cs = cos(th), sn = sin(th);
  vec3 p = aC.xyz + v * cs + cross(k, v) * sn + k * dot(k, v) * (1.0 - cs);
  // a slow drift so the water never looks frozen
  p += vec3(0.05 * sin(uTime * 0.6 + position.y * 1.7), 0.04 * sin(uTime * 0.5 + position.x * 1.3), 0.0);
  float age = uTime - aC.w;
  float ag = max(age, 0.0);
  vF = aS.x * step(0.0, age) * (smoothstep(0.0, 0.05, ag) * exp(-ag / 0.42) + 0.14 * exp(-ag / 2.2));
  vTone = aS.z;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(aS.y * uPx / max(-mv.z, 0.05) * (1.0 + 1.7 * min(vF, 1.0)), 1.4, 56.0);
  gl_Position = projectionMatrix * mv;
}`;
const SPECK_FS = /* glsl */ `
uniform vec3 uSpeck; uniform vec3 uGlow; uniform vec3 uCore; uniform float uSpeckLevel; uniform float uFlash;
varying float vF; varying float vTone;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r = length(q) * 2.0;
  float body = (1.0 - smoothstep(0.55, 1.0, r));
  float rim = (1.0 - smoothstep(0.8, 1.0, r)) - (1.0 - smoothstep(0.55, 0.8, r));
  float glow = exp(-r * r * 3.5);
  vec3 c = uSpeck * vTone * uSpeckLevel * (0.55 * body + 0.6 * rim);
  c += mix(uGlow, uCore, glow * 0.7) * vF * uFlash * glow;
  if (max(max(c.r, c.g), c.b) < 0.002) discard;
  gl_FragColor = vec4(c, 1.0);
}`;
const DEEP_FS = /* glsl */ `
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBottom; uniform float uTime;
varying vec3 vDir;
void main() {
  float y = vDir.y;
  vec3 c = y > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.7, y)) : mix(uMid, uBottom, (1.0 - smoothstep(-0.6, 0.0, y)));
  // the surface far above: soft moving light cells
  float cell = 0.5 + 0.5 * sin(vDir.x * 21.0 + uTime * 0.7) * sin(vDir.z * 19.0 - uTime * 0.5);
  c += uTop * smoothstep(0.55, 0.95, y) * cell * 0.5;
  gl_FragColor = vec4(c, 1.0);
}`;
const SHAFT_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SHAFT_FS = /* glsl */ `
uniform vec3 uCol; uniform float uLevel; varying vec2 vUv;
void main() { float a = smoothstep(0.0, 1.0, vUv.y) * sin(vUv.x * 3.14159) * uLevel; gl_FragColor = vec4(uCol * a, 1.0); }`;

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
  const S = spec.shore;
  const G = spec.glow;

  // one set of uniforms shared by every glow material (time, glow colour, level, shore, waves)
  const U = {
    uTime: { value: 0 }, uShore: { value: new THREE.Vector2(S.z0, S.k) },
    uW0: { value: [0, 1, 2].map(() => new THREE.Vector4(1e4, 1, 0, 0)) },
    uW1: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 1, 1)) },
    uW2: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 1, 1, 0)) },
    uGlow: { value: col(G.color) }, uCore: { value: col(G.core) }, uLevel: { value: G.level }, uPx: { value: 600 },
  };
  const setWaves = (waves) => {
    const w = plan.waveUniforms(waves);
    for (let i = 0; i < 3; i++) { U.uW0.value[i].set(...w.w0[i]); U.uW1.value[i].set(...w.w1[i]); U.uW2.value[i].set(...w.w2[i]); }
  };
  const setTime = (t, fovDeg) => {
    U.uTime.value = t;
    if (fovDeg) U.uPx.value = (stage.height / 2) / Math.tan((fovDeg * PI) / 360);
  };
  const glowMat = (vs, fs, extra = {}, o = {}) => new THREE.ShaderMaterial({
    uniforms: { ...U, ...extra }, vertexShader: vs, fragmentShader: fs, blending: THREE.AdditiveBlending, transparent: true,
    depthWrite: false, fog: false, ...o,
  });

  // ---------------------------------------------------------------- sky, stars, moon, far ridge
  const moonDir = new THREE.Vector3(...spec.moon.dir).normalize();
  function sky() {
    const K = spec.sky;
    const g = new THREE.Group(); g.name = "sky";
    const dome = new THREE.Mesh(new THREE.SphereGeometry(K.radius, 64, 32), new THREE.ShaderMaterial({
      uniforms: { uTop: { value: col(K.top) }, uMid: { value: col(K.mid) }, uHorizon: { value: col(K.horizon) }, uBelow: { value: col(spec.water.deep) },
        uMoonDir: { value: moonDir }, uMoonCol: { value: col(spec.moon.color) } },
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
    }));
    dome.renderOrder = -10; dome.frustumCulled = false; g.add(dome);
    const R = rng(K.starSeed), n = K.stars;
    const pos = new Float32Array(n * 3), size = new Float32Array(n), br = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const y = 0.05 + 0.95 * Math.pow(R.next(), 0.9), a = R.next() * TAU, rr = Math.sqrt(1 - y * y), rad = K.radius * 0.95;
      pos.set([rr * Math.cos(a) * rad, y * rad, rr * Math.sin(a) * rad], i * 3);
      size[i] = 1.5 + 2.2 * Math.pow(R.next(), 3); br[i] = (0.3 + 0.7 * R.next()) * (0.5 + 0.5 * Math.min(1, y * 4));
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    sg.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    sg.setAttribute("aBright", new THREE.BufferAttribute(br, 1));
    const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ vertexShader: STAR_VS, fragmentShader: STAR_FS,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    stars.renderOrder = -9; stars.frustumCulled = false; g.add(stars);
    // the moon: a disc with a soft halo, always facing the bay
    const M = spec.moon;
    const moon = new THREE.Mesh(new THREE.PlaneGeometry(M.radius * 2 * M.halo / 2, M.radius * 2 * M.halo / 2), new THREE.ShaderMaterial({
      uniforms: { uCol: { value: col(M.color) }, uDisc: { value: 2 / M.halo } }, vertexShader: MOON_VS, fragmentShader: MOON_FS,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false,
    }));
    moon.position.copy(moonDir).multiplyScalar(M.dist);
    moon.lookAt(0, 0, 0);
    moon.renderOrder = -8; moon.frustumCulled = false; g.add(moon);
    return g;
  }
  function ridge() {
    const H = spec.headland, R = rng(H.seed);
    const xs = [], n = 90;
    for (let i = 0; i <= n; i++) xs.push(-700 + (1400 * i) / n);
    const ys = xs.map((x) => {
      let y = 0;
      for (let k = 0; k < 3; k++) y += Math.sin(x * (0.004 + k * 0.007) + k * 2.1 + H.seed) * (H.h[1] - H.h[0]) * (0.5 / (k + 1));
      return Math.max(4, H.h[0] + y + R.range(-3, 3) + Math.abs(x) * 0.03);
    });
    const pos = [];
    for (let i = 0; i < n; i++) {
      const a = [xs[i], -2, H.far], b = [xs[i + 1], -2, H.far], c = [xs[i + 1], ys[i + 1], H.far], d = [xs[i], ys[i], H.far];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col(H.color), fog: false }));
    m.name = "ridge"; m.frustumCulled = false;
    return m;
  }

  // ---------------------------------------------------------------- sand: a heightfield in (x, d) so it always meets the water
  const heightAt = (x, z) => plan.sandY(S, x, z) + armLift(x, z);
  function armLift(x, z) {
    const d = z - plan.shoreZ(S, x);
    const ax = clamp((Math.abs(x) - 20) / 20, 0, 1), ad = clamp(d / 9, 0, 1);
    return ax * ax * (3 - 2 * ax) * ad * ad * (3 - 2 * ad) * 7;
  }
  function sandGeometry({ dMin = -6, dMax = 40, segD } = {}) {
    const A = spec.sand;
    const nx = A.segX, nd = segD ?? A.segZ;
    const pos = new Float32Array((nx + 1) * (nd + 1) * 3), colr = new Float32Array((nx + 1) * (nd + 1) * 3);
    const dry = col(A.dry), wet = col(A.wet), damp = col(A.damp), tmp = new THREE.Color();
    for (let j = 0; j <= nd; j++) {
      const d = dMin + (dMax - dMin) * Math.pow(j / nd, 1.6);
      for (let i = 0; i <= nx; i++) {
        const x = A.x[0] + ((A.x[1] - A.x[0]) * i) / nx;
        const z = plan.shoreZ(S, x) + d;
        const k = (j * (nx + 1) + i) * 3;
        pos[k] = x; pos[k + 1] = heightAt(x, z); pos[k + 2] = z;
        const wt = clamp(1 - d / A.wetBand, 0, 1), dp = clamp(1 - (d - A.wetBand) / 3, 0, 1);
        tmp.copy(dry).lerp(damp, dp).lerp(wet, wt);
        // texture: soft blotches + wind ripples running along the beach (vertex colours, baked once)
        const bl = 0.86 + 0.24 * fbm2(x * 0.35 + 7, z * 0.35 + 3, { seed: A.seed, octaves: 3 });
        const rp = 1 + A.ripple * Math.sin(d * 5.2 + 2.5 * fbm2(x * 0.15, z * 0.15, { seed: A.seed + 1, octaves: 2 }) * 6) * clamp((d - 1.5) / 3, 0, 1);
        tmp.multiplyScalar(bl * rp);
        colr[k] = tmp.r; colr[k + 1] = tmp.g; colr[k + 2] = tmp.b;
      }
    }
    const idx = [];
    for (let j = 0; j < nd; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colr, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  function sand() {
    const m = new THREE.Mesh(sandGeometry(), materials.sand);
    m.name = "sand"; m.receiveShadow = true;
    return m;
  }
  function swash() {
    const geo = sandGeometry({ dMin: -0.4, dMax: 6, segD: 90 });
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uFilm: { value: col("#0d2a44") }, uFoamCol: { value: col("#c9d8f0") } },
      vertexShader: SWASH_VS, fragmentShader: SWASH_FS, transparent: true, depthWrite: false, fog: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    });
    const m = new THREE.Mesh(geo, mat); m.name = "swash"; m.renderOrder = 2; m.frustumCulled = false;
    return m;
  }

  // ---------------------------------------------------------------- water: denser rows near the shore
  function water() {
    const W = spec.water;
    const x0 = -300, x1 = 300, zNear = 16, zFar = -420, nx = 600, nz = 300;
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
    for (let j = 0; j <= nz; j++) {
      const z = zNear - (zNear - zFar) * Math.pow(j / nz, 1.9);
      for (let i = 0; i <= nx; i++) {
        const k = (j * (nx + 1) + i) * 3;
        pos[k] = x0 + ((x1 - x0) * i) / nx; pos[k + 1] = 0; pos[k + 2] = z;
      }
    }
    const idx = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uDeep: { value: col(W.deep) }, uShallow: { value: col(W.shallow) }, uSky: { value: col(W.sky) }, uSkyTop: { value: col(spec.sky.mid) },
        uGlade: { value: col(W.glade) }, uMoonDir: { value: moonDir }, uRipple: { value: W.ripple }, uSharp: { value: W.gladeSharp }, uBroad: { value: W.gladeBroad },
        uFoamCol: { value: col("#b8c8e6") } },
      vertexShader: WATER_VS, fragmentShader: WATER_FS, fog: false,
    });
    const m = new THREE.Mesh(geo, mat); m.name = "water"; m.frustumCulled = false;
    return m;
  }

  // ---------------------------------------------------------------- rocks: noisy icosahedra in clusters
  function rocks() {
    const g = new THREE.Group(); g.name = "rocks";
    const R = rng(spec.rocks.seed);
    for (const [cx, cz, n, size] of spec.rocks.clusters) {
      for (let i = 0; i < n; i++) {
        const geo = new THREE.IcosahedronGeometry(1, 1);
        const p = geo.attributes.position;
        const sd = R.next() * 100;
        for (let v = 0; v < p.count; v++) {
          const x = p.getX(v), y = p.getY(v), z = p.getZ(v);
          const k = 1 + 0.22 * Math.sin(x * 3.1 + sd) * Math.sin(y * 2.7 + sd * 0.7) + 0.12 * Math.sin(z * 4.3 + sd * 1.3);
          p.setXYZ(v, x * k, y * k * 0.75, z * k);
        }
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, materials.rock);
        const s = size * R.range(0.45, 1.0);
        const x = cx + R.range(-1.6, 1.6) * size * 0.6, z = cz + R.range(-1.6, 1.6) * size * 0.6;
        m.scale.set(s * R.range(0.9, 1.4), s * R.range(0.7, 1.1), s * R.range(0.9, 1.3));
        m.position.set(x, Math.min(heightAt(x, z), 0.4) + s * 0.25, z);
        m.rotation.set(R.range(-0.3, 0.3), R.range(0, TAU), R.range(-0.3, 0.3));
        m.castShadow = m.receiveShadow = true;
        g.add(m);
      }
    }
    return g;
  }

  // ---------------------------------------------------------------- glow stamps (instanced) and sparkles (points)
  function glowStamps(list) {
    const n = list.length;
    const base = new THREE.PlaneGeometry(2, 2, 1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute("position", base.attributes.position);
    const A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 4);
    list.forEach((s, i) => {
      A.set([s.x, s.z, s.t0, s.kind], i * 4);
      B.set([s.s, s.r0, s.grow, s.tau], i * 4);
      C.set([s.vx ?? 0, s.vz ?? 0, s.tv ?? 0, s.y ?? 0.05], i * 4);
    });
    geo.setAttribute("aA", new THREE.InstancedBufferAttribute(A, 4));
    geo.setAttribute("aB", new THREE.InstancedBufferAttribute(B, 4));
    geo.setAttribute("aC", new THREE.InstancedBufferAttribute(C, 4));
    geo.instanceCount = n;
    const m = new THREE.Mesh(geo, glowMat(STAMP_VS, STAMP_FS));
    m.frustumCulled = false; m.renderOrder = 3; m.name = "glowStamps";
    return m;
  }
  function sparkles(list) {
    const n = list.length;
    const geo = new THREE.BufferGeometry();
    const Pp = new Float32Array(n * 4), Q = new Float32Array(n * 4), V = new Float32Array(n * 4), pos = new Float32Array(n * 3);
    list.forEach((s, i) => {
      Pp.set([s.x, s.y, s.z, s.tf], i * 4);
      Q.set([s.b, s.size, s.tau, s.vy ?? 0], i * 4);
      V.set([s.vx ?? 0, s.vz ?? 0, s.tv ?? 0, 0], i * 4);
      pos.set([s.x, s.y, s.z], i * 3);
    });
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aP", new THREE.BufferAttribute(Pp, 4));
    geo.setAttribute("aQ", new THREE.BufferAttribute(Q, 4));
    geo.setAttribute("aV", new THREE.BufferAttribute(V, 4));
    const m = new THREE.Points(geo, glowMat(SPARK_VS, SPARK_FS, { uLevel: { value: G.sparkle } }));
    m.frustumCulled = false; m.renderOrder = 4; m.name = "sparkles";
    return m;
  }

  // ---------------------------------------------------------------- the cove (everything above the surface)
  function cove({ waves = [] } = {}) {
    const g = new THREE.Group(); g.name = "cove";
    setWaves(waves);
    g.add(sky(), ridge(), sand(), water(), swash(), rocks());
    g.userData.update = (t) => { U.uTime.value = t; };
    return g;
  }

  // ---------------------------------------------------------------- pebble, fish, boat
  function pebble() {
    const geo = new THREE.DodecahedronGeometry(0.11, 1); geo.scale(1.3, 0.5, 1);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col("#9aa1ad"), roughness: 0.5, emissive: col("#2ee8ff"), emissiveIntensity: 0.05 }));
    m.name = "pebble";
    m.userData.set = (p) => { m.visible = p.visible; m.position.set(...p.p); m.rotation.set(0.3, p.spin, 0.2); };
    return m;
  }
  function school(n) {
    const body = new THREE.SphereGeometry(1, 16, 10); body.scale(0.13, 0.08, 0.38);
    const tail = new THREE.ConeGeometry(0.11, 0.22, 4); tail.rotateX(-PI / 2); tail.scale(1, 0.35, 1); tail.translate(0, 0, 0.45);
    const merged = mergeGeos([body, tail]);
    const m = new THREE.InstancedMesh(merged, materials.fish, n);
    m.name = "school"; m.frustumCulled = false; m.renderOrder = 5;
    const o = new THREE.Object3D();
    m.userData.set = (poses) => {
      for (let i = 0; i < n; i++) {
        const p = poses[i];
        if (!p) { o.position.set(0, -50, 0); o.scale.setScalar(0); }
        else { o.position.set(p.x, 0.09, p.z); o.rotation.set(0, Math.atan2(-p.hx, -p.hz) + p.tail * 0.3, 0); o.scale.setScalar(1.6 * p.size); }
        o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    };
    return m;
  }
  function mergeGeos(list) {
    const pos = [], nor = [], idx = [];
    let off = 0;
    for (const gg of list) {
      const g2 = gg; const p = g2.attributes.position, nn = g2.attributes.normal;
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(nn.getX(i), nn.getY(i), nn.getZ(i)); }
      if (g2.index) for (let i = 0; i < g2.index.count; i++) idx.push(g2.index.getX(i) + off);
      else for (let i = 0; i < p.count; i++) idx.push(i + off);
      off += p.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    out.setIndex(idx);
    return out;
  }
  function boat({ len = 4.4, beam = 1.5 } = {}) {
    const g = new THREE.Group(); g.name = "boat";
    const hb = beam / 2, hl = len / 2;
    const outline = (k) => {
      const s = new THREE.Shape();
      s.moveTo(-hb * 0.78 * k, -hl * k);
      s.lineTo(hb * 0.78 * k, -hl * k);
      s.bezierCurveTo(hb * 1.02 * k, -hl * 0.3 * k, hb * 1.0 * k, hl * 0.25 * k, 0, hl * k);
      s.bezierCurveTo(-hb * 1.0 * k, hl * 0.25 * k, -hb * 1.02 * k, -hl * 0.3 * k, -hb * 0.78 * k, -hl * k);
      return s;
    };
    const hullGeo = new THREE.ExtrudeGeometry(outline(1), { depth: 0.55, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 18 });
    hullGeo.rotateX(-PI / 2);   // shape +y -> world -z (bow forward = -z), extrusion -> up
    const hull = new THREE.Mesh(hullGeo, materials.hull); hull.position.y = -0.25; g.add(hull);
    const outer = outline(1), inner = outline(0.86);
    outer.holes.push(new THREE.Path(inner.getPoints(36).reverse()));
    const rimGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.07, bevelEnabled: false, curveSegments: 18 });
    rimGeo.rotateX(-PI / 2);
    const gun = new THREE.Mesh(rimGeo, materials.gunwale); gun.position.y = 0.36; g.add(gun);
    const floorGeo = new THREE.ShapeGeometry(outline(0.84), 18); floorGeo.rotateX(-PI / 2);
    const floor = new THREE.Mesh(floorGeo, materials.hullInside); floor.position.y = 0.28; g.add(floor);
    for (const z of [-0.55, 0.75]) {
      const th = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.86, 0.06, 0.28), materials.gunwale);
      th.position.set(0, 0.36, z); g.add(th);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData.set = (p, visible = true) => {
      g.visible = visible;
      g.position.set(p.x, 0.1 + p.bob, p.z);
      g.rotation.set(0, Math.atan2(-p.hx, -p.hz), p.roll);
    };
    return g;
  }

  // ---------------------------------------------------------------- the macro world under the surface
  function micro({ specks }) {
    const M = spec.micro;
    const g = new THREE.Group(); g.name = "micro";
    g.position.set(...M.origin);
    const MU = { uTime: U.uTime, uTop: { value: col(M.top) }, uMid: { value: col(M.mid) }, uBottom: { value: col(M.bottom) } };
    const back = new THREE.Mesh(new THREE.SphereGeometry(90, 48, 24), new THREE.ShaderMaterial({ uniforms: MU, vertexShader: SKY_VS, fragmentShader: DEEP_FS,
      side: THREE.BackSide, depthWrite: false, fog: false }));
    back.renderOrder = -10; back.frustumCulled = false; g.add(back);
    // light shafts from the surface
    const R = rng(77);
    for (let i = 0; i < M.shafts; i++) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(R.range(1.2, 3.2), 34), new THREE.ShaderMaterial({
        uniforms: { uCol: { value: col(M.top) }, uLevel: { value: R.range(0.18, 0.35) } }, vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      sh.position.set(R.range(-16, 16), 6, R.range(-30, -8));
      sh.rotation.set(0, R.range(-0.4, 0.4), R.range(-0.28, -0.12));
      sh.renderOrder = -5; g.add(sh);
    }
    const n = specks.length;
    const pos = new Float32Array(n * 3), aC = new Float32Array(n * 4), aT = new Float32Array(n * 4), aS = new Float32Array(n * 4);
    specks.forEach((s, i) => {
      pos.set(s.p, i * 3); aC.set([...s.c, s.tc], i * 4); aT.set([...s.T, s.fall], i * 4); aS.set([s.flash, s.size, s.tone, 0], i * 4);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aC", new THREE.BufferAttribute(aC, 4));
    geo.setAttribute("aT", new THREE.BufferAttribute(aT, 4));
    geo.setAttribute("aS", new THREE.BufferAttribute(aS, 4));
    const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uPx: U.uPx, uTheta: { value: M.theta }, uSpeck: { value: col(M.speck) }, uGlow: U.uGlow, uCore: U.uCore,
        uSpeckLevel: { value: M.speckLevel }, uFlash: { value: M.flash } },
      vertexShader: SPECK_VS, fragmentShader: SPECK_FS, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false,
    }));
    pts.frustumCulled = false; pts.name = "plankton"; g.add(pts);
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: a vertical roll (ct-scan / aurora pattern)
  /** caption() -> overlay chip; userData.show({ a, b, u }) — a = current, b = next, u = 0..1 transition. */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 28;
    const font = `${Q.weight} ${Math.round(Q.cap / Q.capRatio)}px ${Q.font}`;
    const mc = document.createElement("canvas"); mc.width = mc.height = 8;
    const mx = mc.getContext("2d", { willReadFrequently: true });
    const widths = new Map();
    const widthOf = (s) => { if (!s) return 0; if (!widths.has(s)) { mx.font = font; widths.set(s, Math.ceil(mx.measureText(s).width)); } return widths.get(s); };
    const pad = Math.round(Q.h * 0.26), ic = Math.round(Q.h * 0.46);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const pw = Math.min(W - 16, pad + ic + pad + st.w + pad), ph = Q.h, ox = 6, oy = 6;
      x.fillStyle = "rgba(0,4,14,0.5)"; x.beginPath(); x.roundRect(ox + 4, oy + 9, pw, ph, 20); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 20); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 18); x.stroke();
      // icon: a glowing drop with three sparks
      const cx = ox + pad + ic / 2, cy = oy + ph / 2 + 4;
      const gr = x.createRadialGradient(cx, cy + 4, 2, cx, cy + 4, ic * 0.55);
      gr.addColorStop(0, "#e6feff"); gr.addColorStop(0.45, Q.icon); gr.addColorStop(1, "rgba(63,240,255,0.15)");
      x.fillStyle = gr; x.beginPath();
      x.moveTo(cx, cy - ic * 0.52);
      x.bezierCurveTo(cx + ic * 0.1, cy - ic * 0.3, cx + ic * 0.38, cy - ic * 0.05, cx + ic * 0.34, cy + ic * 0.16);
      x.arc(cx, cy + ic * 0.16, ic * 0.34, 0, PI, false);
      x.bezierCurveTo(cx - ic * 0.38, cy - ic * 0.05, cx - ic * 0.1, cy - ic * 0.3, cx, cy - ic * 0.52);
      x.fill();
      x.fillStyle = "#e6feff";
      for (const [dx, dy, r] of [[0.55, -0.45, 4], [0.68, 0.05, 3], [-0.6, -0.3, 3]]) { x.beginPath(); x.arc(cx + dx * ic, cy + dy * ic, r, 0, TAU); x.fill(); }
      const tx = ox + pad + ic + pad;
      x.save(); x.beginPath(); x.rect(tx - 4, oy + 6, pw - (tx - ox) - 6, ph - 12); x.clip();
      x.font = font; x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const ty = oy + Math.round(ph / 2) + 3, roll = ph * 0.9;
      if (st.e < 1) x.fillText(st.a, tx, ty - st.e * roll);
      if (st.b) x.fillText(st.b, tx, ty + (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (L) => {
      const u = Math.round(clamp(L.u) * 1000) / 1000;
      const b = u > 0 ? L.b : "";
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      const wa = widthOf(L.a), wb = b ? widthOf(b) : wa;
      mesh.userData.set({ a: L.a, b, e, w: Math.round(wa + (wb - wa) * e) });
      mesh.userData.opacity(1);
    };
    mesh.userData.plateWidth = (s) => pad + ic + pad + widthOf(s) + pad;
    return mesh;
  }

  const props = { cove, sky, ridge, sand, swash, water, rocks, glowStamps, sparkles, pebble, school, boat, micro, caption, heightAt };
  return {
    spec,
    palette: P,
    materials,
    lights,
    post,
    textStyle,
    props,
    helpers: { setTime, setWaves, uniforms: U },
    factories: {},
    sfx: spec.sfx,
    camera: spec.camera,
    plan,
  };
}
