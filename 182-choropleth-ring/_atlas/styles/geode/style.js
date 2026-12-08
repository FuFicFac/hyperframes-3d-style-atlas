// styles/geode/style.js — "Geode" (style contract, kit-api §3).
//
// A dull knobbly nodule on a bright birch geology bench, a cold chisel and a folding loupe. The planner (facets.js)
// holds the shell and cavity shape, the crystal table, the crack and the opening; style.js turns those numbers into
// meshes and shader uniforms. Every time-dependent thing goes through stone.userData.update(state), chisel.userData.set,
// dust.userData.update(t), drips.userData.set(list): every frame is a pure function of the scene's t.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { contactShadow } from "../../kit/builders.js";
import { objectSpaceBump, fresnelGlass } from "../../kit/materials.js";
import { noise3 } from "../../kit/noise.js";
import { clamp, ease } from "../../kit/time.js";
import * as facets from "./facets.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { R, CAV, BAND, RIND, CRACK, CRACK_H } = facets;
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const HALVES = [-1, 1];

// ------------------------------------------------------------------------------------------------ shared GLSL
const COMMON = /* glsl */ `
const float PI_ = 3.14159265358979;
uniform vec4 uCav[4];      // n, amplitude, phase, -
uniform float uR, uCavR;
float cavR(float b) { float s = 1.0; for (int i = 0; i < 4; i++) s += uCav[i].y * cos(uCav[i].x * b + uCav[i].z); return uCavR * s; }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
}
`;
const LIGHTS = /* glsl */ `
uniform vec3 uL, uLCol, uSky, uGround;   // key direction (to light), key colour x intensity, hemisphere
uniform vec3 uGL;                        // glint light position (world)
uniform float uGLI;                      // glint light level
uniform vec3 uGlowCol;
uniform float uGlow;                     // violet spill 0..1
float glintAtt(vec3 w) { vec3 d = uGL - w; return uGLI * 0.012 / max(dot(d, d), 1e-4); }
`;

// ------------------------------------------------------------------------------------------------ crack overlay
const CRACK_VS = /* glsl */ `
varying vec3 vP;
void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const CRACK_FS = /* glsl */ `
varying vec3 vP;
uniform vec4 uCrack;     // beta0, spread, width, glow
uniform vec3 uCH[3];     // crack zig-zag harmonics: n, amplitude, phase
uniform float uAmp, uHalo, uGlowLevel;
uniform vec3 uCrackCol, uDustCol, uGlowC;
const float PI_ = 3.14159265358979;
void main() {
  float b = atan(vP.z, vP.y);
  float cx = 0.0;
  for (int i = 0; i < 3; i++) cx += uCH[i].y * sin(uCH[i].x * b + uCH[i].z);
  cx *= uAmp;
  float dx = abs(vP.x - cx);
  float fw = max(fwidth(vP.x), 1e-6);
  float db = abs(mod(b - uCrack.x + PI_, 2.0 * PI_) - PI_);
  float run = 1.0 - smoothstep(uCrack.y - 0.05, uCrack.y + 0.005, db);
  float w = uCrack.z * (0.6 + 0.4 * run);
  float core = 1.0 - smoothstep(w, w + fw * 1.3, dx);
  float halo = 1.0 - smoothstep(w, w * uHalo + fw * 1.5, dx);
  float a = run * max(core, halo * 0.45);
  if (a < 0.003) discard;
  vec3 col = mix(uDustCol, uCrackCol, core);
  float hair = 1.0 - smoothstep(w * 0.22, w * 0.22 + fw, dx);   // the hairline glow: a thin thread inside the dark crack
  col = mix(col, uGlowC * uGlowLevel, uCrack.w * hair);
  gl_FragColor = vec4(col, a);
}`;

// ------------------------------------------------------------------------------------------------ cut face
const FACE_VS = /* glsl */ `
attribute vec2 aN;
varying vec3 vP; varying vec2 vN; varying vec3 vW;
void main() { vP = position; vN = aN; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FACE_FS = /* glsl */ `
varying vec3 vP; varying vec2 vN; varying vec3 vW;
${COMMON}
${LIGHTS}
uniform vec3 uFaceN;
uniform vec4 uF;           // bandW (R units), rindW, nBands, quartzRim (R units)
uniform vec4 uF2;          // bandAA, roughness, envAmb, -
uniform vec3 uRind, uChal, uBandA, uBandB, uBandC, uBandD, uQuartz, uAme;
void main() {
  vec2 q = vP.yz;
  float rho = length(q);
  float b = atan(q.y, q.x);
  float rc = cavR(b);
  float d = (rho - rc) / uR;
  float fwd = max(fwidth(d), 1e-6);
  float s = length(vN);
  // agate bands: offset from the hollow edge (they follow its shape), seeded widths, gentle wobble
  float u = d / uF.x + 0.018 * sin(b * 9.0 + 1.3) + 0.012 * sin(b * 23.0);
  float x = u * uF.z;
  float k = floor(x);
  float f = fract(x);
  float hk = h21(vec2(k, 7.0));
  float hk2 = h21(vec2(k + 1.0, 7.0));
  vec3 cA = hk < 0.3 ? uBandA : (hk < 0.55 ? uBandB : (hk < 0.8 ? uBandD : uBandC));
  vec3 cB = hk2 < 0.3 ? uBandA : (hk2 < 0.55 ? uBandB : (hk2 < 0.8 ? uBandD : uBandC));
  float fwx = fwd / uF.x * uF.z * uF2.x;
  vec3 band = mix(cA, cB, smoothstep(1.0 - fwx, 1.0, f));
  band *= 1.0 - 0.12 * smoothstep(0.82, 0.98, f);                     // fine dark line at each band edge
  band = mix(band, mix(uBandA, uBandB, 0.5), smoothstep(0.25, 0.6, fwx)); // too fine to resolve: average
  vec3 alb = band;
  // milky chalcedony beyond the bands, faint concentric lines
  float beyond = smoothstep(0.98, 1.06, u);
  alb = mix(alb, uChal * (1.0 + 0.04 * sin(u * 40.0)), beyond);
  // the rind: weathered crust on the outer edge of the face
  float rw = uF.y * (1.0 + 0.5 * (vnoise(vec2(b * 6.0, 1.7)) - 0.5));
  float rind = smoothstep(1.0 - rw - 0.012, 1.0 - rw + 0.004, s);
  float crust = vnoise(q * 900.0) * 0.5 + vnoise(q * 260.0) * 0.5;
  alb = mix(alb, uRind * (0.8 + 0.4 * crust), rind);
  alb *= 1.0 - 0.25 * smoothstep(0.975, 1.0, s);
  // a bright quartz rim where the crystals start, with a violet tinge
  float qz = 1.0 - smoothstep(uF.w * 0.6, uF.w, d);
  alb = mix(alb, mix(uQuartz, uAme, 0.25), qz);
  // broken-face roughness
  float grit = vnoise(q * 1400.0);
  vec3 n = normalize(uFaceN + 0.12 * uF2.y * vec3(grit - 0.5, vnoise(q * 1100.0 + 3.0) - 0.5, 0.0));
  float ndl = max(dot(n, normalize(uL)), 0.0);
  vec3 hemi = mix(uGround, uSky, 0.5 * n.y + 0.5);
  vec3 col = alb * (uLCol * ndl + hemi) * 0.31830989 + alb * uF2.z;
  vec3 Lg = normalize(uGL - vW);
  col += alb * max(dot(n, Lg), 0.0) * glintAtt(vW) * 0.5;
  col += uGlowCol * uGlow * 0.35 * exp(-d * 18.0);
  if (d < 0.0) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 6.0), 1.0);
}`;

// ------------------------------------------------------------------------------------------------ hollow wall
const DOME_VS = /* glsl */ `
varying vec3 vW; varying vec3 vP;
void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const DOME_FS = /* glsl */ `
varying vec3 vW; varying vec3 vP;
${COMMON}
${LIGHTS}
uniform vec3 uCavCol;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 V = normalize(cameraPosition - vW);
  n *= dot(n, V) < 0.0 ? -1.0 : 1.0;
  float dr = vnoise(vP.yz * 900.0 + vP.x * 300.0);
  vec3 alb = uCavCol * (0.7 + 0.6 * dr);
  vec3 Lg = normalize(uGL - vW);
  vec3 col = alb * (0.25 + max(dot(n, Lg), 0.0) * glintAtt(vW));
  col += uGlowCol * uGlow * 0.22;
  gl_FragColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ crystals
const XTAL_VS = /* glsl */ `
attribute float aTone;
varying vec3 vW; varying float vH; varying float vTone;
void main() {
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz; vH = position.y; vTone = aTone;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const XTAL_FS = /* glsl */ `
varying vec3 vW; varying float vH; varying float vTone;
${LIGHTS}
uniform vec3 uPale, uMid, uDeep;
uniform vec4 uX;   // sharp, glint, sheen, emissive
uniform float uWrap;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 V = normalize(cameraPosition - vW);
  n *= dot(n, V) < 0.0 ? -1.0 : 1.0;
  // amethyst zoning: milky base, violet body, deep violet tips
  vec3 alb = mix(uPale, uMid, smoothstep(0.08, 0.55, vH));
  alb = mix(alb, uDeep, smoothstep(0.62, 1.0, vH) * (0.55 + 0.45 * vTone));
  alb *= 0.85 + 0.3 * vTone;
  vec3 Lk = normalize(uL);
  vec3 Lg = uGL - vW; Lg = normalize(Lg);
  float att = glintAtt(vW);
  float dk = (dot(n, Lk) + uWrap) / (1.0 + uWrap);
  float dg = max(dot(n, Lg), 0.0);
  vec3 col = alb * (0.05 + 0.26 * max(dk, 0.0) + dg * att * 1.1);
  float g = pow(max(dot(reflect(-Lg, n), V), 0.0), uX.x);
  col += vec3(1.0, 0.96, 1.0) * g * uX.y * att;
  float sh = pow(max(dot(reflect(-Lk, n), V), 0.0), 18.0);
  col += vec3(0.95, 0.9, 1.0) * sh * uX.z * 0.35;
  float fr = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  col += uPale * fr * 0.18;
  col += uGlowCol * uGlow * uX.w * (0.3 + 0.7 * vH);
  gl_FragColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ star glints
const STAR_VS = /* glsl */ `
attribute vec3 aN;
varying float vG;
${LIGHTS}
uniform float uSharp, uSize, uMin, uOn;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * aN);
  vec3 L = normalize(uGL - w.xyz);
  vec3 V = normalize(cameraPosition - w.xyz);
  float g = pow(max(dot(reflect(-L, n), V), 0.0), uSharp) * uOn * min(glintAtt(w.xyz), 2.0) * step(0.0, dot(n, V));
  vG = g;
  vec4 mv = viewMatrix * w;
  mv.xyz += normalize(-mv.xyz) * 0.004;
  gl_Position = projectionMatrix * mv;
  float sz = uSize * sqrt(min(g, 1.5)) * clamp(0.32 / max(-mv.z, 1e-3), 0.7, 1.5);
  gl_PointSize = g > uMin ? min(sz, 96.0) : 0.0;
  if (g <= uMin) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const STAR_FS = /* glsl */ `
varying float vG;
uniform vec3 uStar;
uniform float uLevel;
void main() {
  vec2 u = gl_PointCoord * 2.0 - 1.0;
  float r = length(u);
  float rays = exp(-abs(u.x) * 16.0) * exp(-abs(u.y) * 2.4) + exp(-abs(u.y) * 16.0) * exp(-abs(u.x) * 2.4);
  float diag = (exp(-abs(u.x + u.y) * 12.0) + exp(-abs(u.x - u.y) * 12.0)) * exp(-r * 3.2) * 0.35;
  float core = exp(-r * r * 30.0);
  float a = (rays + diag) * (1.0 - smoothstep(0.75, 1.0, r)) + core;
  gl_FragColor = vec4(uStar * uLevel * min(vG, 1.5) * a, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ dust
const DUST_VS = /* glsl */ `
attribute vec3 aV; attribute vec4 aT;  // t0, life, size, tone
uniform float uT, uPx;
varying float vA; varying float vTone;
void main() {
  float tau = uT - aT.x;
  float on = step(0.0, tau) * step(tau, aT.y);
  float tt = clamp(tau, 0.0, aT.y);
  vec3 p = position + aV * (1.0 - exp(-3.0 * tt)) / 3.0 + vec3(0.0, -0.035, 0.0) * tt * tt;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float u = tt / aT.y;
  vA = on * pow(1.0 - u, 1.4) * smoothstep(0.0, 0.06, tt);
  vTone = aT.w;
  gl_PointSize = on > 0.5 ? clamp(aT.z * uPx * (1.0 + 1.6 * u) / max(-mv.z, 1e-3), 1.0, 40.0) : 0.0;
}`;
const DUST_FS = /* glsl */ `
varying float vA; varying float vTone;
uniform vec3 uDust;
void main() {
  vec2 u = gl_PointCoord * 2.0 - 1.0;
  float a = exp(-dot(u, u) * 3.0) * (1.0 - smoothstep(0.8, 1.0, length(u)));
  gl_FragColor = vec4(uDust * (0.85 + 0.25 * vTone), a * vA * 0.75);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, SH = spec.shell, F = spec.face, X = spec.crystal, ST = spec.stars, LT = spec.light;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const key = lights.key, hemi = lights.sky;
  key.target.position.set(0, 0, 0); key.target.updateMatrixWorld();
  const Lvec = new THREE.Vector3().copy(key.position).normalize();
  objectSpaceBump(materials.shell, { freq: SH.bumpFreq, strength: SH.bumpStrength });

  // ---------------------------------------------------------------- shared uniforms
  const LU = {
    uL: { value: Lvec.clone() },
    uLCol: { value: lin(key.color.getHex()).multiplyScalar(key.intensity) },
    uSky: { value: lin(hemi.color.getHex()).multiplyScalar(hemi.intensity) },
    uGround: { value: lin(hemi.groundColor.getHex()).multiplyScalar(hemi.intensity) },
    uGL: { value: new THREE.Vector3(0, 1, 1) },
    uGLI: { value: 0 },
    uGlowCol: { value: lin(P.glow) },
    uGlow: { value: 0 },
  };
  const CU = {
    uCav: { value: [0, 1, 2, 3].map((i) => { const h = CAV.h[i] ?? [0, 0, 0]; return new THREE.Vector4(h[0], h[1], h[2], 0); }) },
    uR: { value: R }, uCavR: { value: R * CAV.r },
  };

  // ---------------------------------------------------------------- materials (custom shaders)
  const crackMat = new THREE.ShaderMaterial({
    uniforms: {
      uCrack: { value: new THREE.Vector4(CRACK.beta0, 0, CRACK.w, 0) },
      uCH: { value: CRACK_H.map(([n, a, p]) => new THREE.Vector3(n, a, p)) },
      uAmp: { value: R * CRACK.amp }, uHalo: { value: spec.crackLook.halo }, uGlowLevel: { value: spec.crackLook.glowLevel },
      uCrackCol: { value: lin(P.crack) }, uDustCol: { value: lin(P.dust) }, uGlowC: { value: lin(P.glow) },
    },
    vertexShader: CRACK_VS, fragmentShader: CRACK_FS, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  crackMat.name = "crack";
  const faceMatFor = () => {
    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...LU, ...CU,
        uFaceN: { value: new THREE.Vector3(1, 0, 0) },
        uF: { value: new THREE.Vector4(BAND.w, RIND.w, F.bands, F.quartzRim) },
        uF2: { value: new THREE.Vector4(F.bandAA, F.roughness, F.envAmb, 0) },
        uRind: { value: lin(P.rind) }, uChal: { value: lin(P.chalcedony) },
        uBandA: { value: lin(P.bandA) }, uBandB: { value: lin(P.bandB) }, uBandC: { value: lin(P.bandC) }, uBandD: { value: lin(P.bandD) },
        uQuartz: { value: lin(P.quartz) }, uAme: { value: lin(P.amethyst) },
      },
      vertexShader: FACE_VS, fragmentShader: FACE_FS, side: THREE.DoubleSide,
    });
    m.name = "cutFace";
    return m;
  };
  const domeMat = new THREE.ShaderMaterial({ uniforms: { ...LU, ...CU, uCavCol: { value: lin(P.cavity) } }, vertexShader: DOME_VS, fragmentShader: DOME_FS, side: THREE.BackSide });
  domeMat.name = "hollowWall";
  const xtalMat = new THREE.ShaderMaterial({
    uniforms: { ...LU, uPale: { value: lin(P.amethystPale) }, uMid: { value: lin(P.amethyst) }, uDeep: { value: lin(P.amethystDeep) }, uX: { value: new THREE.Vector4(X.sharp, X.glint, X.sheen, X.emissive) }, uWrap: { value: X.wrap } },
    vertexShader: XTAL_VS, fragmentShader: XTAL_FS,
  });
  xtalMat.name = "amethyst";
  const starMat = new THREE.ShaderMaterial({
    uniforms: { ...LU, uSharp: { value: ST.sharp }, uSize: { value: ST.size }, uMin: { value: ST.min }, uOn: { value: 0 }, uStar: { value: lin(P.star) }, uLevel: { value: ST.level } },
    vertexShader: STAR_VS, fragmentShader: STAR_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  starMat.name = "starGlints";

  // ---------------------------------------------------------------- geometry builders
  const sh = new THREE.Color(P.shell), shD = new THREE.Color(P.shellDark), shL = new THREE.Color(P.shellLight);
  function shellGeometry(side) {
    const g = new THREE.SphereGeometry(1, SH.segW, SH.segH, side < 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (Math.abs(x) < 1e-7) x = 0;
      const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      const bump = facets.shellBump(x, y, z);
      const r = R * (1 + bump);
      pos.setXYZ(i, x * r, y * r, z * r);
      const m = noise3(x * 7 + 3, y * 7 + 1, z * 7 + 8, 77);
      const pit = clamp(0.5 - bump * 9 * SH.pit);
      c.copy(sh).lerp(shL, clamp((bump + 0.02) * 12) * 0.6).lerp(shD, pit * 0.45).multiplyScalar(0.86 + 0.28 * m);
      c.r *= 1.0 + (m - 0.5) * 0.08; c.b *= 1.0 - (m - 0.5) * 0.1; // brown / grey mottle
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  function faceGeometry() {
    const g = new THREE.CircleGeometry(1, 360);
    const pos = g.attributes.position, aN = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i), b = pos.getY(i);
      const l = Math.hypot(a, b);
      if (l < 1e-6) { pos.setXYZ(i, 0, 0, 0); continue; }
      const dy = a / l, dz = b / l;
      const r = facets.shellR(0, dy, dz) * 0.999;
      pos.setXYZ(i, 0, dy * r, dz * r);
      aN[i * 2] = dy; aN[i * 2 + 1] = dz;
    }
    g.setAttribute("aN", new THREE.BufferAttribute(aN, 2));
    g.computeBoundingSphere();
    return g;
  }
  function domeGeometry(side) {
    const g = new THREE.SphereGeometry(1, 128, 80, side < 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i); const y = pos.getY(i), z = pos.getZ(i);
      if (Math.abs(x) < 1e-7) x = 0;
      const rc = facets.cavR(Math.atan2(z, y));
      pos.setXYZ(i, x * rc, y * rc, z * rc);
    }
    g.computeBoundingSphere();
    return g;
  }
  // unit crystal: hexagonal prism (y 0..0.62) + hexagonal point (0.62..1)
  const TIP0 = 0.62;
  const prism = new THREE.CylinderGeometry(1, 1, TIP0, 6, 1, true).toNonIndexed(); prism.translate(0, TIP0 / 2, 0);
  const point = new THREE.ConeGeometry(1, 1 - TIP0, 6, 1, true).toNonIndexed(); point.translate(0, TIP0 + (1 - TIP0) / 2, 0);
  [prism, point].forEach((g) => { g.deleteAttribute("uv"); g.deleteAttribute("normal"); });
  const crystalGeo = mergeGeometries([prism, point]);
  function crystals(side, table) {
    const geo = crystalGeo.clone();
    const tone = new Float32Array(table.length);
    const mesh = new THREE.InstancedMesh(geo, xtalMat, table.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Qt = new THREE.Quaternion(), S = new THREE.Vector3(), Pp = new THREE.Vector3();
    const Y = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3();
    // star facets (big crystals only): facet centroid position + facet normal (stone-local)
    const starPos = [], starN = [];
    table.forEach((c, i) => {
      A.set(...c.axis);
      Q.setFromUnitVectors(Y, A).multiply(Qt.setFromAxisAngle(Y, c.twist));
      S.set(c.rad, c.len, c.rad);
      Pp.set(...c.base);
      mesh.setMatrixAt(i, M.compose(Pp, Q, S));
      tone[i] = c.tone;
      if (c.big) {
        const ph = (c.star + 0.5) * (Math.PI / 3);
        const h = 1 - TIP0, ap = Math.cos(Math.PI / 6);
        const nl = new THREE.Vector3((h * Math.sin(ph)) / c.rad, ap / c.len, (h * Math.cos(ph)) / c.rad).normalize().applyQuaternion(Q);
        const pl = new THREE.Vector3(0.42 * Math.sin(ph), TIP0 + 0.5 * h, 0.42 * Math.cos(ph)).multiply(S).applyQuaternion(Q).add(Pp);
        starPos.push(pl.x, pl.y, pl.z); starN.push(nl.x, nl.y, nl.z);
      }
    });
    geo.setAttribute("aTone", new THREE.InstancedBufferAttribute(tone, 1));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.name = side < 0 ? "crystalsL" : "crystalsR";
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
    sg.setAttribute("aN", new THREE.Float32BufferAttribute(starN, 3));
    const stars = new THREE.Points(sg, starMat);
    stars.frustumCulled = false; stars.renderOrder = 5; stars.name = side < 0 ? "starsL" : "starsR";
    return { mesh, stars };
  }

  // ---------------------------------------------------------------- the stone (two halves)
  function stone() {
    const root = new THREE.Group(); root.name = "stone";
    const halves = HALVES.map((side) => {
      const g = new THREE.Group(); g.name = side < 0 ? "halfL" : "halfR";
      const shellGeo = shellGeometry(side);
      const shell = new THREE.Mesh(shellGeo, materials.shell); shell.castShadow = true; shell.receiveShadow = true; shell.name = "shell";
      const crack = new THREE.Mesh(shellGeo, crackMat); crack.renderOrder = 2; crack.name = "crack";
      const faceMat = faceMatFor();
      const face = new THREE.Mesh(faceGeometry(), faceMat); face.castShadow = false; face.name = "face";
      const dome = new THREE.Mesh(domeGeometry(side), domeMat); dome.name = "hollow";
      const { mesh: xt, stars } = crystals(side, facets.crystalsFor(side));
      const spill = new THREE.PointLight(P.glow, 0, LT.spillDist, 2);
      spill.position.set(side * R * 0.3, 0, 0);
      const inner = new THREE.Group(); inner.name = "interior";
      inner.add(face, dome, xt, stars, spill);
      g.add(shell, crack, inner);
      g.userData = { side, face, faceMat, inner, spill, crack };
      root.add(g);
      return g;
    });
    const shadows = HALVES.map(() => { const s = contactShadow({ w: R * 2.9, opacity: 0.42, color: "#3a2a1c", y: 0.0012 }); return s; });
    const N = new THREE.Vector3(), Qh = new THREE.Quaternion(), E = new THREE.Euler();
    root.userData = {
      halves, shadows,
      /** update({ t, seat, turn, poses: [pL, pR], crack: { spread, width, glow, beta0 }, glow, light: [x,y,z] world, lightI }) */
      update(st) {
        root.position.set(0, st.seat, 0);
        root.rotation.set(0, st.turn, 0);
        const open = st.t >= facets.OPEN.t0;
        halves.forEach((h, i) => {
          const p = st.poses[i];
          h.position.set(p.x, p.y, p.z);
          h.rotation.set(p.rx, p.ry, 0, "XYZ");
          h.userData.inner.visible = open;
          h.userData.crack.visible = !open;
          h.userData.spill.intensity = LT.spill * st.glow;
          // world normal of the cut face (left half faces +x, right half -x, in stone-local)
          E.set(p.rx, p.ry + st.turn * 0, 0, "XYZ");
          N.set(-h.userData.side, 0, 0).applyQuaternion(Qh.setFromEuler(E)).normalize();
          h.userData.faceMat.uniforms.uFaceN.value.copy(N);
          shadows[i].position.set(p.x * Math.cos(st.turn), 0.0012, -p.x * Math.sin(st.turn));
          shadows[i].scale.setScalar(open ? 1 : 0.85);
          shadows[i].material.opacity = open ? 0.36 : 0.22;
        });
        shadows[1].visible = open; shadows[0].position.x = open ? shadows[0].position.x : 0;
        crackMat.uniforms.uCrack.value.set(st.crack.beta0, st.crack.spread, st.crack.width, st.crack.glow);
        LU.uGlow.value = st.glow;
        LU.uGL.value.set(...st.light);
        LU.uGLI.value = st.lightI;
        starMat.uniforms.uOn.value = open ? 1 : 0;
      },
    };
    return root;
  }

  // ---------------------------------------------------------------- bench
  function bench() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), materials.bench);
    m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.name = "bench";
    return m;
  }

  // ---------------------------------------------------------------- cold chisel (tip at the origin, axis +y)
  function chisel() {
    const g = new THREE.Group(); g.name = "chisel";
    const body = new THREE.Group(); body.scale.setScalar(1.55); g.add(body);
    const tip = new THREE.CylinderGeometry(0.0078, 0.0012, 0.03, 4); tip.translate(0, 0.015, 0);
    const tipM = new THREE.Mesh(tip, materials.steel); tipM.scale.set(1, 1, 0.42); tipM.rotation.y = Math.PI / 4;
    const tipW = new THREE.Group(); tipW.add(tipM); tipW.scale.set(1, 1, 0.45);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0074, 0.0078, 0.13, 6), materials.steel); shaft.position.y = 0.03 + 0.065;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0175, 0.062, 28), materials.grip); grip.position.y = 0.115;
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.006, 28), materials.grip); lip.position.y = 0.083;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.0098, 0.0076, 0.014, 18), materials.steelDark); head.position.y = 0.167;
    [tipW, shaft, grip, lip, head].forEach((m) => { body.add(m); m.traverse((o) => { if (o.isMesh) o.castShadow = true; }); });
    const Bm = new THREE.Matrix4(), Xv = new THREE.Vector3(), Yv = new THREE.Vector3(), Zv = new THREE.Vector3();
    g.userData = {
      /** set({ tip: [x,y,z] world, axis: [x,y,z], edge: [x,y,z] (seam tangent), visible }) */
      set({ tip, axis, edge, visible = true }) {
        g.visible = visible;
        g.position.set(...tip);
        Yv.set(...axis).normalize();
        Xv.set(...edge); Xv.addScaledVector(Yv, -Xv.dot(Yv)).normalize();
        Zv.crossVectors(Xv, Yv).normalize();
        Bm.makeBasis(Xv, Yv, Zv);
        g.quaternion.setFromRotationMatrix(Bm);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- folding loupe (lies on the bench)
  function loupe() {
    const g = new THREE.Group(); g.name = "loupe";
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.014, 40), materials.loupeBody); body.position.y = 0.007;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0215, 0.0028, 12, 48), materials.chrome); ring.rotation.x = Math.PI / 2; ring.position.y = 0.0145;
    const glass = fresnelGlass({ color: "#e8f2ff", alphaFace: 0.18, alphaRim: 0.7, rimStrength: 0.5, toLight: [Lvec.x, Lvec.y, Lvec.z] });
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.02, 32, 12, 0, Math.PI * 2, 0, 0.5), glass); lens.position.y = 0.0105; lens.scale.y = 0.5;
    const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 40), materials.loupeBody);
    const hinge = new THREE.Group(); hinge.position.set(0, 0.006, -0.027); hinge.rotation.x = -2.2;
    cover.position.set(0, 0, -0.027); hinge.add(cover);
    [body, ring, cover].forEach((m) => { m.castShadow = true; m.receiveShadow = true; });
    g.add(body, ring, lens, hinge);
    return g;
  }

  // ---------------------------------------------------------------- little rock chips (static)
  function chips(list) {
    const g = new THREE.Group(); g.name = "chips";
    list.forEach(([x, z, s, ry], i) => {
      const geo = new THREE.IcosahedronGeometry(s, 0);
      const pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) { const f = 0.75 + 0.5 * noise3(pos.getX(k) * 300, pos.getY(k) * 300, pos.getZ(k) * 300, 31 + i); pos.setXYZ(k, pos.getX(k) * f, pos.getY(k) * f * 0.6, pos.getZ(k) * f); }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, materials.chip); m.position.set(x, s * 0.4, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    });
    return g;
  }

  // ---------------------------------------------------------------- dust puffs (planned particles, stone-local)
  function dust(plan) {
    const n = plan.length;
    const pos = new Float32Array(n * 3), v = new Float32Array(n * 3), tt = new Float32Array(n * 4);
    plan.forEach((d, i) => { pos.set(d.p, i * 3); v.set(d.v, i * 3); tt.set([d.t0, d.life, d.size, d.tone], i * 4); });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aV", new THREE.BufferAttribute(v, 3));
    geo.setAttribute("aT", new THREE.BufferAttribute(tt, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uPx: { value: 3.2 }, uDust: { value: lin(P.dust) } },
      vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false,
    });
    mat.name = "dust";
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 4; pts.name = "dust";
    pts.userData.update = (t) => { mat.uniforms.uT.value = t; pts.visible = t > 1.8 && t < 6.9; };
    return pts;
  }

  // ---------------------------------------------------------------- water drips (world positions from the scene)
  function drips(count) {
    const g = new THREE.Group(); g.name = "drips";
    const geo = new THREE.SphereGeometry(0.0055, 20, 12);
    const list = Array.from({ length: count }, () => { const m = new THREE.Mesh(geo, materials.drip); m.visible = false; g.add(m); return m; });
    g.userData.set = (states) => {
      list.forEach((m, i) => {
        const s = states[i];
        m.visible = !!s && s.on;
        if (!m.visible) return;
        m.position.set(...s.p);
        m.scale.set(s.sx, s.sy, s.sx);
      });
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed slate plaque, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(30,18,40,0.3)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 20); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 20); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 3; x.beginPath(); x.roundRect(ox + 7, oy + 7, pw - 14, ph - 14, 14); x.stroke();
      // a small crystal-point motif at each end
      for (const sx of [ox + 30, ox + pw - 30]) {
        const cy = oy + ph / 2;
        x.fillStyle = Q.edge; x.beginPath();
        x.moveTo(sx, cy - 15); x.lineTo(sx + 7, cy - 6); x.lineTo(sx + 7, cy + 12); x.lineTo(sx - 7, cy + 12); x.lineTo(sx - 7, cy - 6); x.closePath(); x.fill();
      }
      x.save(); x.beginPath(); x.rect(ox + 50, oy + 9, pw - 100, ph - 18); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      x.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const roll = ph * 0.95, cy = oy + ph / 2 + fontPx * 0.04;
      if (st.e < 1) x.fillText(st.a, ox + pw / 2, cy - st.e * roll);
      if (st.b) x.fillText(st.b, ox + pw / 2, cy + (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.cx - Wp / 2, Q.y - 6);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { stone, bench, chisel, loupe, chips, dust, drips, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: facets, motion: facets,
  };
}
