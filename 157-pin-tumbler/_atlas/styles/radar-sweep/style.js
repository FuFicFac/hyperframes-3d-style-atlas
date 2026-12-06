// styles/radar-sweep/style.js — "Radar Sweep" (style contract, kit-api §3).
//
// Two looks, one layout. The coast: a terrain mesh (headland from echo.landField, vertex colours), one sea shader that
// draws gentle waves, shallow water + surf from a baked land-mask texture, boat wakes (centre foam + Kelvin V), the
// plane's shadow, the outgoing pulse arcs and the returning echo rings (all from uniforms filled from the plan at t),
// a white station whose dish turns with the plan's bearing, three extruded toy boats and a small plane.
// The scope: one big horizontal plane (depth test off) whose shader draws the phosphor disc (range rings, bearing
// ticks, sweep + afterglow, land clutter from the SAME mask, blips from the plan's paint table) inside a grey console;
// its alpha is a wipe by bearing that follows the sweep, so one turn of the beam repaints the sea into the scope.
// Nothing animates itself: every update(t) reads the plan.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { clamp, ease, rng } from "../../kit/time.js";
import * as echo from "./echo.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const NP = 8, NE = 8, NB = 3, NBLIP = 24;

// ------------------------------------------------------------------------------------------------ GLSL
const WORLD_VS = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const SEA_FS = /* glsl */ `
#define NP ${NP}
#define NE ${NE}
#define NB ${NB}
#define TAU 6.283185307
varying vec3 vW;
uniform float uTime, uWaveAmp, uWaveScale;
uniform vec3 uSea, uSeaDeep, uShallow, uFoam, uHaze, uPulseCol, uEchoCol, uSunDir;
uniform sampler2D uMask; uniform vec4 uMaskRect;
uniform vec4 uPulse[NP];   // r, bearing, level, -
uniform vec4 uEcho[NE];    // x, z, r, level
uniform vec4 uBoat[NB];    // x, z, heading, speed
uniform vec4 uPlane;       // x, z, alt, heading
uniform float uRingW, uRingGlow, uRingLevel, uEchoLevel, uSector, uEdgeIn, uEdgeOut;
uniform float uWakeW, uWakeSpread, uWakeLen, uWakeLevel;
uniform float uBeam, uBeamLevel, uOmega;
float wrapPi(float a) { return mod(a + 3.14159265, TAU) - 3.14159265; }
void main() {
  vec2 p = vW.xz;
  float r = length(p);
  // gentle directional waves (low frequency: cheap to encode)
  float k = uWaveScale;
  vec2 g = vec2(0.0);
  g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * k + uTime * 1.1);
  g += vec2(-0.3, 0.95) * cos(dot(p, vec2(-0.3, 0.95)) * k * 1.7 + uTime * 1.5) * 0.6;
  g += vec2(0.95, -0.2) * cos(dot(p, vec2(0.95, -0.2)) * k * 2.9 + uTime * 2.0) * 0.35;
  vec3 n = normalize(vec3(-g.x * uWaveAmp * 3.0, 1.0, -g.y * uWaveAmp * 3.0));
  vec2 muv = (p - uMaskRect.xy) / (uMaskRect.zw - uMaskRect.xy);
  float m = texture2D(uMask, clamp(muv, 0.0, 1.0)).r;
  vec3 col = mix(uSea, uSeaDeep, smoothstep(40.0, 160.0, r));
  col = mix(col, uShallow, smoothstep(0.24, 0.47, m));
  float lit = 0.9 + 0.16 * dot(n, uSunDir);
  col *= lit;
  // surf along the coast
  float surf = 1.0 - smoothstep(0.0, 0.035, abs(m - 0.475 - 0.008 * sin(uTime * 1.6 + p.y * 0.2)));
  col = mix(col, uFoam, surf * 0.85);
  // wakes: centre foam + Kelvin V behind each boat
  float foam = 0.0;
  for (int i = 0; i < NB; i++) {
    vec4 B = uBoat[i];
    vec2 dir = vec2(sin(B.z), -cos(B.z)), perp = vec2(cos(B.z), sin(B.z));
    vec2 rel = p - B.xy;
    float s = dot(rel, -dir) - 3.6, q = dot(rel, perp);
    float on = smoothstep(-1.5, 0.5, s);
    float L = uWakeLen * (0.7 + 0.1 * B.w);
    float sp = max(s, 0.0);
    float cw = uWakeW + uWakeSpread * sp * 0.5;
    float churn = 0.75 + 0.25 * sin(sp * 1.9 - uTime * 4.0 + q * 2.0);
    float centre = exp(-q * q / (cw * cw)) * exp(-sp / L) * on * churn;
    float kv = (abs(q) - sp * 0.36) / (0.3 + 0.04 * sp);
    float vee = exp(-kv * kv) * exp(-sp / (L * 0.7)) * on * (0.55 + 0.45 * sin(sp * 2.3 - uTime * 3.0));
    float bow = exp(-dot(rel - dir * 4.2, rel - dir * 4.2) / 2.2) * 0.6;
    foam = max(foam, max(centre, vee * 0.45) * min(1.0, 0.35 + 0.25 * B.w) + bow * min(1.0, B.w * 0.3));
  }
  col = mix(col, uFoam, clamp(foam * uWakeLevel, 0.0, 1.0));
  // the plane's shadow (sun from the north-west, high)
  vec2 sp = uPlane.xy + vec2(-uSunDir.x, -uSunDir.z) / max(uSunDir.y, 0.2) * uPlane.z;
  vec2 pr = p - sp; vec2 pd = vec2(sin(uPlane.w), -cos(uPlane.w)), pp = vec2(cos(uPlane.w), sin(uPlane.w));
  float sh = exp(-pow(dot(pr, pd) / 3.2, 2.0) - pow(dot(pr, pp) / 0.7, 2.0)) + exp(-pow(dot(pr, pd) / 0.9, 2.0) - pow(dot(pr, pp) / 4.6, 2.0));
  col *= 1.0 - 0.28 * clamp(sh, 0.0, 1.0);
  // a faint beam wedge (only when the camera looks down, before the scope takes over)
  float b = mod(atan(p.x, -p.y + 1e-5), TAU);
  float ab = mod(uBeam - b, TAU) / uOmega;
  col += uPulseCol * uBeamLevel * exp(-ab / 0.22) * 0.32 * (1.0 - smoothstep(55.0, 64.0, r)) * smoothstep(2.0, 8.0, r);
  // outgoing pulse arcs
  float P = 0.0;
  for (int i = 0; i < NP; i++) {
    vec4 Q = uPulse[i];
    float db = abs(wrapPi(b - Q.y));
    float ang = 1.0 - smoothstep(uSector - uEdgeIn, uSector + uEdgeOut, db);
    float d = r - Q.x;
    float ring = exp(-d * d / (uRingW * uRingW)) + 0.35 * exp(-d * d / (uRingW * uRingW * 9.0));
    float glow = exp(min(d, 0.0) / uRingGlow) * step(d, 0.0) * 0.3;
    ang *= 0.55 + 0.45 * cos(min(db / uSector, 1.0) * 1.5707963);
    P += Q.z * ang * (ring + glow);
  }
  // returning echo rings
  float E = 0.0;
  for (int i = 0; i < NE; i++) {
    vec4 Q = uEcho[i];
    float d = length(p - Q.xy) - Q.z;
    E += Q.w * exp(-d * d / (uRingW * uRingW * 0.64));
  }
  col += uPulseCol * P * uRingLevel + uEchoCol * E * uEchoLevel;
  // distance haze toward the horizon in the low shots
  float dc = length(vW - cameraPosition);
  col = mix(col, uHaze, smoothstep(160.0, 760.0, dc) * 0.85);
  gl_FragColor = vec4(col, 1.0);
}`;

const SCOPE_FS = /* glsl */ `
#define NBLIP ${NBLIP}
#define TAU 6.283185307
varying vec3 vW;
uniform float uSweep, uOmega, uSweepTau, uLandTau, uLandLevel, uR, uBezel, uSigma, uBlipLevel, uSweepLevel;
uniform float uWipe0, uSwept, uWipeSoft, uRings, uTick;
uniform vec4 uBlip[NBLIP];  // x, z, level, -
uniform sampler2D uMask; uniform vec4 uMaskRect;
uniform vec3 uBg, uPh, uPhHot, uLandCol, uConsole, uConsoleDark, uBezelCol;
uniform vec2 uPanel; // console panel centre (x, z) on the right of the screen
float lineAA(float d, float w) { float fw = max(fwidth(d), 1e-4); return 1.0 - smoothstep(w - fw, w + fw, abs(d)); }
float h21(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float boxD(vec2 p, vec2 c, vec2 hs, float rad) { vec2 q = abs(p - c) - hs + rad; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad; }
void main() {
  vec2 p = vW.xz;
  float r = length(p);
  float b = mod(atan(p.x, -p.y + 1e-5), TAU);
  float ab = mod(uSweep - b, TAU) / uOmega;          // seconds since the beam passed this bearing
  float fw = max(fwidth(r), 1e-4);
  float inDisc = 1.0 - smoothstep(uR - fw, uR + fw, r);
  float inBezel = (1.0 - smoothstep(uR + uBezel - fw, uR + uBezel + fw, r)) * (1.0 - inDisc);
  // ---- phosphor disc
  vec3 disc = uBg * (0.75 + 0.5 * (1.0 - smoothstep(0.0, uR, r)));
  float ringStep = uR / uRings;
  float rd = (fract(r / ringStep + 0.5) - 0.5) * ringStep;
  float rings = lineAA(rd, 0.16) * step(ringStep * 0.5, r);
  float cross = max(lineAA(p.x, 0.09), lineAA(p.y, 0.09)) * 0.55;
  float tickA = 0.17453293 * uTick / 10.0;           // tick spacing (rad)
  float ta = abs(fract(b / tickA + 0.5) - 0.5) * tickA * r;
  float big = 1.0 - step(0.02, abs(fract(b / (tickA * 3.0) + 0.5) - 0.5));
  float tickLen = mix(1.8, 3.6, big);
  float ticks = lineAA(ta, mix(0.13, 0.2, big)) * smoothstep(uR - tickLen - 0.3, uR - tickLen, r);
  disc += uPh * (rings * 0.34 + cross * 0.22 + ticks * 0.6);
  // land clutter, repainted by the sweep
  vec2 muv = (p - uMaskRect.xy) / (uMaskRect.zw - uMaskRect.xy);
  float m = texture2D(uMask, clamp(muv, 0.0, 1.0)).r;
  vec2 nq = p * 0.9, ni = floor(nq), nf = fract(nq); nf = nf * nf * (3.0 - 2.0 * nf);
  float vn = mix(mix(h21(ni), h21(ni + vec2(1.0, 0.0)), nf.x), mix(h21(ni + vec2(0.0, 1.0)), h21(ni + vec2(1.0, 1.0)), nf.x), nf.y);
  float land = smoothstep(0.5, 0.56, m) * (0.62 + 0.38 * vn);
  float landLit = uLandLevel + (1.0 - uLandLevel) * exp(-ab / uLandTau);
  disc += uLandCol * land * landLit * 1.15;
  // sweep line + afterglow wedge
  float dth = mod(b - uSweep + 3.14159265, TAU) - 3.14159265;
  float line = lineAA(sin(dth) * r, 0.2) * step(0.0, cos(dth));
  disc += uPh * exp(-ab / uSweepTau) * 0.5 + (uPh * 0.6 + uPhHot * 0.4) * line * uSweepLevel;
  // blips
  float I = 0.0;
  for (int i = 0; i < NBLIP; i++) {
    vec4 B = uBlip[i];
    vec2 d = p - B.xy;
    I += B.z * exp(-dot(d, d) / (2.0 * uSigma * uSigma));
  }
  disc += (uPh * I + uPhHot * I * I * 0.35) * uBlipLevel;
  // curved glass: soft reflection top-left, darker rim
  vec2 gq = (p - vec2(-0.35, -0.45) * uR) / uR * vec2(1.0, 1.6);
  disc += vec3(0.6, 0.75, 0.7) * 0.05 * exp(-dot(gq, gq) * 5.0);
  disc *= 0.6 + 0.4 * (1.0 - smoothstep(0.82 * uR, uR, r));
  // ---- bezel: dark ring lit from the top-left
  vec2 nrm = p / max(r, 1e-3);
  float bev = (r - uR) / uBezel;
  vec3 bez = uBezelCol * (0.75 + 0.9 * max(0.0, dot(nrm, vec2(-0.55, -0.83))) * (1.0 - bev)) + vec3(0.25) * exp(-pow((bev - 0.85) / 0.08, 2.0)) * 0.6;
  // ---- console: grey panel, recessed tray around the screen, keys + grille on the right
  vec3 con = mix(uConsole, uConsole * 0.86, smoothstep(-80.0, 80.0, p.y));
  float tray = boxD(p, vec2(0.0, 0.0), vec2(uR + 11.0, uR + 4.0), 9.0);
  con *= 1.0 - 0.1 * (1.0 - smoothstep(-0.6, 0.6, tray));
  con = mix(con, uConsoleDark, lineAA(tray, 0.35) * 0.8);
  float keys = 0.0, leds = 0.0;
  for (int j = 0; j < 3; j++) for (int i = 0; i < 2; i++) {
    vec2 c = uPanel + vec2(float(i) * 15.0 - 7.5, float(j) * 11.0 - 30.0);
    float kd = boxD(p, c, vec2(5.6, 3.6), 1.2);
    keys = max(keys, 1.0 - smoothstep(-0.25, 0.25, kd));
    leds = max(leds, exp(-dot(p - c - vec2(-3.6, -1.6), p - c - vec2(-3.6, -1.6)) / 0.35));
  }
  float grille = 0.0;
  for (int i = 0; i < 6; i++) {
    float gd = boxD(p, uPanel + vec2(0.0, -56.0 + float(i) * 3.2), vec2(13.0, 0.55), 0.5);
    grille = max(grille, 1.0 - smoothstep(-0.2, 0.2, gd));
  }
  con = mix(con, uConsoleDark * 1.15, keys * 0.85);
  con = mix(con, uConsoleDark * 0.7, grille);
  con += uPh * leds * 1.4;
  vec3 col = con;
  col = mix(col, bez, inBezel);
  col = mix(col, disc, inDisc);
  // ---- the repaint wipe: a bearing becomes scope once the sweep has passed it
  float rel = mod(b - uWipe0, TAU);
  float a = clamp(((uSwept - rel) * max(r, 6.0) + uWipeSoft) / uWipeSoft, 0.0, 1.0); // fully scope at the sweep line itself
  a = a * a * (3.0 - 2.0 * a);
  gl_FragColor = vec4(col, a);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const field = echo.landField(spec.land);
  const sunPos = new THREE.Vector3(...spec.lights[1].position).sub(new THREE.Vector3(...spec.lights[1].target)).normalize();

  // ---------------------------------------------------------------- land mask (baked once): 0.5 = coastline
  const MT = spec.maskTex;
  function maskTexture() {
    const N = MT.size, data = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) {
      const z = MT.z0 + ((j + 0.5) / N) * (MT.z1 - MT.z0);
      for (let i = 0; i < N; i++) {
        const x = MT.x0 + ((i + 0.5) / N) * (MT.x1 - MT.x0);
        const v = clamp(field.inside(x, z) / 16 + 0.5);
        const o = (j * N + i) * 4;
        data[o] = Math.round(v * 255); data[o + 1] = data[o]; data[o + 2] = data[o]; data[o + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.flipY = false;
    tex.needsUpdate = true;
    stage.renderer.initTexture(tex);
    return tex;
  }
  const mask = maskTexture();
  const maskRect = new THREE.Vector4(MT.x0, MT.z0, MT.x1, MT.z1); // texture v runs with z (row j = z)

  // ---------------------------------------------------------------- land (terrain mesh, vertex colours)
  function land() {
    const G = spec.landGrid;
    const nx = Math.round((G.x1 - G.x0) / G.step) + 1, nz = Math.round((G.z1 - G.z0) / G.step) + 1;
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3);
    const H = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = G.x0 + i * G.step, z = G.z0 + j * G.step, k = j * nx + i;
      H[k] = field.height(x, z);
      pos.set([x, H[k], z], k * 3);
    }
    const idx = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      if (H[a] < -2 && H[b] < -2 && H[c] < -2 && H[d] < -2) continue;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    const sand = lin(P.sand), grass = lin(P.grass), grassD = lin(P.grassDark), rock = lin(P.rock);
    const c = new THREE.Color();
    for (let k = 0; k < nx * nz; k++) {
      const h = H[k], ny = nrm.getY(k);
      const x = pos[k * 3], z = pos[k * 3 + 2];
      const v = (Math.sin(x * 0.21 + z * 0.13) * 0.5 + 0.5) * 0.35 + 0.65 * (Math.sin(x * 0.05 - z * 0.07) * 0.5 + 0.5);
      c.copy(grassD).lerp(grass, v);
      const steep = clamp((0.9 - ny) / 0.3);
      c.lerp(rock, steep * 0.85);
      const beach = clamp((1.4 - h) / 1.2);
      c.lerp(sand, beach);
      col.set([c.r, c.g, c.b], k * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geo, materials.land);
    mesh.receiveShadow = true; mesh.name = "land";
    // low round bushes for scale (seeded, flat-shaded, one draw call)
    const BU = spec.bushes, R = rng(BU.seed);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }); bushMat.name = "bush";
    const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), bushMat, BU.count);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), cc = new THREE.Color();
    let n = 0;
    for (let tries = 0; n < BU.count && tries < BU.count * 40; tries++) {
      const x = R.range(BU.x0, BU.x1), z = R.range(-30, 30);
      if (field.inside(x, z) < 3 || Math.hypot(x, z) < BU.clear) continue;
      const sc = R.range(0.7, 1.5), y = field.height(x, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R.range(0, 6.28));
      M.compose(new THREE.Vector3(x, y + sc * 0.35, z), q, new THREE.Vector3(sc * 1.2, sc * 0.75, sc * 1.2));
      bushes.setMatrixAt(n, M);
      bushes.setColorAt(n, cc.copy(lin(P.grassDark)).lerp(lin("#3f8a3c"), R.next()));
      n++;
    }
    bushes.count = n; bushes.castShadow = true; bushes.receiveShadow = true; bushes.name = "bushes";
    const g = new THREE.Group(); g.name = "landGroup"; g.add(mesh, bushes);
    return g;
  }

  // ---------------------------------------------------------------- sea (one shader)
  function sea(plan) {
    const S = spec.sea, RG = spec.ring, WK = spec.wake;
    const U = {
      uTime: { value: 0 }, uWaveAmp: { value: S.waveAmp }, uWaveScale: { value: S.waveScale },
      uSea: { value: lin(P.sea) }, uSeaDeep: { value: lin(P.seaDeep) }, uShallow: { value: lin(P.shallow) }, uFoam: { value: lin(P.foam, 1.05) },
      uHaze: { value: lin(P.skyHorizon) }, uPulseCol: { value: lin(P.pulse) }, uEchoCol: { value: lin(P.echo) }, uSunDir: { value: sunPos.clone() },
      uMask: { value: mask }, uMaskRect: { value: maskRect },
      uPulse: { value: Array.from({ length: NP }, () => new THREE.Vector4()) },
      uEcho: { value: Array.from({ length: NE }, () => new THREE.Vector4()) },
      uBoat: { value: Array.from({ length: NB }, () => new THREE.Vector4(0, 9999, 0, 0)) },
      uPlane: { value: new THREE.Vector4(0, 9999, 10, 0) },
      uRingW: { value: RG.width }, uRingGlow: { value: RG.glow }, uRingLevel: { value: RG.level }, uEchoLevel: { value: RG.echoLevel },
      uSector: { value: plan.cfg.sector }, uEdgeIn: { value: (RG.edgeIn * Math.PI) / 180 }, uEdgeOut: { value: (RG.edgeOut * Math.PI) / 180 },
      uWakeW: { value: WK.width }, uWakeSpread: { value: WK.spread }, uWakeLen: { value: WK.length }, uWakeLevel: { value: WK.level },
      uBeam: { value: 0 }, uBeamLevel: { value: 0 }, uOmega: { value: plan.omega },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: WORLD_VS, fragmentShader: SEA_FS });
    mat.name = "sea";
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(S.size, S.size, 1, 1), mat);
    mesh.rotation.x = -Math.PI / 2; mesh.name = "sea";
    mesh.userData.update = (t, { beamLevel = 0 } = {}) => {
      U.uTime.value = t;
      const ps = plan.pulsesAt(t).slice(-NP);
      for (let i = 0; i < NP; i++) { const q = ps[i]; U.uPulse.value[i].set(q ? q.r : -99, q ? q.bearing : 0, q ? q.level : 0, 0); }
      const es = plan.echoesAt(t).slice(-NE);
      for (let i = 0; i < NE; i++) { const q = es[i]; U.uEcho.value[i].set(q ? q.x : 0, q ? q.z : 9999, q ? q.r : 0, q ? q.level : 0); }
      let bi = 0;
      for (const T of plan.targets) {
        const [x, z] = plan.pos(T.i, t);
        if (T.kind === "boat" && bi < NB) U.uBoat.value[bi++].set(x, z, T.heading, T.speed);
        if (T.kind === "plane") U.uPlane.value.set(x, z, T.alt, T.heading);
      }
      U.uBeam.value = plan.dish(t); U.uBeamLevel.value = beamLevel;
    };
    return mesh;
  }

  // ---------------------------------------------------------------- the station + turning dish
  function station(plan) {
    const ST = spec.station;
    const g = new THREE.Group(); g.name = "station";
    const gy = field.height(0, 0);
    g.position.set(0, gy - 0.1, 0);
    const [hw, hh, hd] = ST.house;
    const house = new THREE.Mesh(new RoundedBoxGeometry(hw, hh, hd, 3, 0.12), materials.white);
    house.position.y = hh / 2; house.castShadow = true; house.receiveShadow = true; g.add(house);
    const band = new THREE.Mesh(new THREE.BoxGeometry(hw + 0.06, 0.32, hd + 0.06), materials.red);
    band.position.y = hh - 0.35; g.add(band);
    const roof = new THREE.Mesh(new RoundedBoxGeometry(hw + 0.5, 0.25, hd + 0.5, 2, 0.08), materials.roof);
    roof.position.y = hh + 0.12; roof.castShadow = true; g.add(roof);
    for (const [x, z, ry] of [[0, hd / 2 + 0.01, 0], [hw / 2 + 0.01, 0, Math.PI / 2], [-hw / 2 - 0.01, 0, -Math.PI / 2]]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.06), materials.glass);
      w.position.set(x, hh * 0.52, z); w.rotation.y = ry; g.add(w);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.06), materials.roof);
    door.position.set(0, 0.8, -hd / 2 - 0.01); g.add(door);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, ST.mast, 20), materials.steel);
    mast.position.y = hh + 0.25 + ST.mast / 2; mast.castShadow = true; g.add(mast);
    // turning head
    const yaw = new THREE.Group(); yaw.position.y = hh + 0.25 + ST.mast; g.add(yaw);
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 0.5), materials.dark);
    yoke.position.y = 0.45; yoke.castShadow = true; yaw.add(yoke);
    const tiltG = new THREE.Group(); tiltG.position.set(0, 1.0, -0.15); tiltG.rotation.x = ST.tilt; yaw.add(tiltG);
    const R = ST.dishR, f = (R * R) / (4 * ST.dishDepth);
    const prof = [];
    for (let i = 0; i <= 24; i++) { const rr = (i / 24) * R; prof.push(new THREE.Vector2(Math.max(rr, 0.001), (rr * rr) / (4 * f))); }
    const dishMesh = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), materials.dish);
    dishMesh.rotation.x = -Math.PI / 2; dishMesh.castShadow = true; dishMesh.name = "dish";
    tiltG.add(dishMesh);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.06, 8, 64), materials.red);
    rim.position.z = -ST.dishDepth; tiltG.add(rim);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 0.4, 20), materials.dark);
    back.rotation.x = Math.PI / 2; back.position.z = 0.15; tiltG.add(back);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
      const p0 = new THREE.Vector3(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92, -ST.dishDepth);
      const p1 = new THREE.Vector3(0, 0, -f);
      const len = p0.distanceTo(p1);
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 6), materials.steel);
      strut.position.copy(p0).add(p1).multiplyScalar(0.5);
      strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
      tiltG.add(strut);
    }
    const hornMat = new THREE.MeshStandardMaterial({ color: lin(P.white), roughness: 0.4, emissive: lin(P.echo), emissiveIntensity: 0 });
    hornMat.name = "horn";
    const horn = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 12), hornMat);
    horn.position.z = -f; tiltG.add(horn);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: lin(P.red, 1.6) }));
    beacon.position.set(0, 0.06, 0.45); yaw.add(beacon);
    g.userData = {
      top: new THREE.Vector3(0, gy + hh + ST.mast + 1.2, 0),
      update(t) {
        yaw.rotation.y = -plan.dishAngle(t);
        const fl = plan.dishFlash(t);
        hornMat.emissive.copy(lin(fl.echo > fl.ping * 0.5 ? P.echo : P.pulse));
        hornMat.emissiveIntensity = 3.2 * Math.max(fl.echo, fl.ping * 0.7);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- a toy boat (forward = +X before heading)
  function boat(colorHex, B = spec.boat) {
    const g = new THREE.Group(); g.name = "boat";
    const L = B.len, W = B.beam;
    const sh = new THREE.Shape();
    sh.moveTo(-L / 2, -W / 2); sh.lineTo(L * 0.12, -W / 2);
    sh.quadraticCurveTo(L * 0.42, -W * 0.42, L / 2, 0);
    sh.quadraticCurveTo(L * 0.42, W * 0.42, L * 0.12, W / 2);
    sh.lineTo(-L / 2, W / 2); sh.closePath();
    const hullGeo = new THREE.ExtrudeGeometry(sh, { depth: B.depth, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2, curveSegments: 16 });
    const hull = new THREE.Mesh(hullGeo, [materials.deck, materials.hull]);
    hull.rotation.x = Math.PI / 2; hull.position.y = B.depth * 0.5; hull.castShadow = true;
    const body = new THREE.Group(); body.add(hull); g.add(body);
    const stripeMat = new THREE.MeshStandardMaterial({ color: lin(colorHex), roughness: 0.45 }); stripeMat.name = "boatStripe";
    const stripe = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: false, curveSegments: 16 }), stripeMat);
    stripe.rotation.x = Math.PI / 2; stripe.scale.set(1.02, 1.04, 1); stripe.position.y = B.depth * 0.5 - 0.1; body.add(stripe);
    const [cl, ch, cw] = B.cabin;
    const cabin = new THREE.Mesh(new RoundedBoxGeometry(cl, ch, cw, 3, 0.18), stripeMat);
    cabin.position.set(-0.7, B.depth * 0.5 + ch / 2, 0); cabin.castShadow = true; body.add(cabin);
    const roofM = new THREE.Mesh(new RoundedBoxGeometry(cl + 0.3, 0.16, cw + 0.25, 2, 0.06), materials.white);
    roofM.position.set(-0.7, B.depth * 0.5 + ch + 0.08, 0); body.add(roofM);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(0.08, ch * 0.45, cw * 0.86), materials.glass);
    wind.position.set(-0.7 + cl / 2 + 0.01, B.depth * 0.5 + ch * 0.62, 0); body.add(wind);
    const side = new THREE.Mesh(new THREE.BoxGeometry(cl * 0.7, ch * 0.32, cw + 0.04), materials.glass);
    side.position.set(-0.8, B.depth * 0.5 + ch * 0.62, 0); body.add(side);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 8), materials.steel);
    mast.position.set(-1.0, B.depth * 0.5 + ch + 0.8, 0); body.add(mast);
    g.userData.body = body;
    return g;
  }

  // ---------------------------------------------------------------- a small plane (forward = +X before heading)
  function plane() {
    const g = new THREE.Group(); g.name = "plane";
    const fus = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 5.6, 8, 16), materials.plane);
    fus.rotation.z = Math.PI / 2; fus.castShadow = true; g.add(fus);
    const redMat = materials.red;
    const wing = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.18, 10.5, 2, 0.08), materials.plane);
    wing.position.set(0.6, 0.35, 0); wing.castShadow = true; g.add(wing);
    for (const s of [-1, 1]) { const tip = new THREE.Mesh(new RoundedBoxGeometry(1.72, 0.2, 1.2, 2, 0.08), redMat); tip.position.set(0.6, 0.35, s * 4.7); g.add(tip); }
    const tail = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.14, 3.6, 2, 0.05), materials.plane); tail.position.set(-3.1, 0.15, 0); g.add(tail);
    const fin = new THREE.Mesh(new RoundedBoxGeometry(1.2, 1.5, 0.14, 2, 0.05), redMat); fin.position.set(-3.1, 0.85, 0); g.add(fin);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), redMat); nose.position.set(3.45, 0, 0); g.add(nose);
    const cock = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10), materials.glass); cock.scale.set(1.6, 0.8, 0.9); cock.position.set(1.2, 0.5, 0); g.add(cock);
    return g;
  }

  // ---------------------------------------------------------------- traffic: boats + plane placed from the plan
  function traffic(plan) {
    const g = new THREE.Group(); g.name = "traffic";
    const cols = [P.boatA, P.boatB, P.boatC];
    let bi = 0;
    const items = plan.targets.map((T) => {
      const o = T.kind === "plane" ? plane() : boat(cols[bi++ % 3]);
      g.add(o);
      return { T, o };
    });
    g.userData.update = (t) => {
      for (const { T, o } of items) {
        const [x, z] = plan.pos(T.i, t);
        o.rotation.set(0, Math.PI / 2 - T.heading, 0);
        if (T.kind === "plane") {
          o.position.set(x, T.alt, z);
        } else {
          o.position.set(x, 0.05 * Math.sin(1.9 * t + T.i * 1.3) - 0.1, z);
          const b = o.userData.body;
          b.rotation.set(0.025 * Math.sin(1.3 * t + T.i), 0, 0.02 * Math.sin(1.7 * t + 2 * T.i));
        }
      }
    };
    return g;
  }

  // ---------------------------------------------------------------- the scope (console + phosphor), a wipe by bearing
  function scope(plan, { center = [0, 0], panel = [90, 0] } = {}) {
    const SC = spec.scope;
    const U = {
      uSweep: { value: 0 }, uOmega: { value: plan.omega }, uSweepTau: { value: SC.sweepTau }, uLandTau: { value: SC.landTau },
      uLandLevel: { value: SC.landLevel }, uR: { value: plan.cfg.range }, uBezel: { value: SC.bezel }, uSigma: { value: SC.blipSigma },
      uBlipLevel: { value: SC.blipLevel }, uSweepLevel: { value: SC.sweepLevel },
      uWipe0: { value: plan.dish(plan.cfg.scopeOn) }, uSwept: { value: 0 }, uWipeSoft: { value: SC.wipeSoft },
      uRings: { value: SC.rings }, uTick: { value: SC.tick },
      uBlip: { value: Array.from({ length: NBLIP }, () => new THREE.Vector4(0, 9999, 0, 0)) },
      uMask: { value: mask }, uMaskRect: { value: maskRect },
      uBg: { value: lin(P.phosphorBg) }, uPh: { value: lin(P.phosphor) }, uPhHot: { value: lin(P.phosphorHot) }, uLandCol: { value: lin(P.land) },
      uConsole: { value: lin(P.console) }, uConsoleDark: { value: lin(P.consoleDark) }, uBezelCol: { value: lin(P.bezel) },
      uPanel: { value: new THREE.Vector2(panel[0], panel[1]) },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: WORLD_VS, fragmentShader: SCOPE_FS, transparent: true, depthTest: false, depthWrite: false });
    mat.name = "scope";
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SC.size, SC.size, 1, 1), mat);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(center[0], SC.y, center[1]); mesh.renderOrder = 5; mesh.name = "scope";
    mesh.userData.update = (t) => {
      const on = plan.cfg.scopeOn;
      const swept = Math.max(0, plan.omega * (t - on));
      U.uSwept.value = swept;
      mesh.visible = t >= on;
      U.uSweep.value = plan.dish(t);
      const bl = plan.blipsAt(t, NBLIP / plan.targets.length);
      for (let i = 0; i < NBLIP; i++) { const q = bl[i]; U.uBlip.value[i].set(q ? q.x : 0, q ? q.z : 9999, q ? q.level : 0, 0); }
      return swept;
    };
    return mesh;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, two lines, rolls up
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const tx0 = 70, avail = Q.w - tx0 - 26;
    const layout = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const words = s.split(" "), lines = [];
      let cur = "";
      for (const w of words) {
        const tryS = cur ? `${cur} ${w}` : w;
        if (mx.measureText(tryS).width <= avail || !cur) cur = tryS; else { lines.push(cur); cur = w; }
      }
      if (cur) lines.push(cur);
      const widest = Math.max(...lines.map((l) => mx.measureText(l).width));
      const size = widest > avail ? Math.floor((fontPx * avail) / widest) : fontPx;
      return { lines, size };
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(5,25,40,0.35)"; x.beginPath(); x.roundRect(ox + 5, oy + 9, pw, ph, 26); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 26); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 24); x.stroke();
      // accent: a tiny scope with a sweep and one blip
      const cx = ox + 38, cy = oy + ph / 2;
      x.strokeStyle = Q.dot; x.lineWidth = 3.5;
      x.beginPath(); x.arc(cx, cy, 19, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.arc(cx, cy, 9, 0, Math.PI * 2); x.stroke();
      x.lineWidth = 4; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 13, cy - 13); x.stroke();
      x.fillStyle = Q.dot; x.beginPath(); x.arc(cx - 8, cy - 11, 3.6, 0, Math.PI * 2); x.fill();
      const tx = ox + tx0;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 8, pw - (tx - ox) - 10, ph - 16); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.95;
      const block = (L, dy) => {
        x.font = `${Q.weight} ${L.size}px ${Q.font}`;
        const lh = L.size * Q.lineH, y0 = oy + ph / 2 - ((L.lines.length - 1) * lh) / 2 + L.size * 0.04;
        L.lines.forEach((s, i) => x.fillText(s, tx, y0 + i * lh + dy));
      };
      if (st.e < 1) block(st.la, -st.e * roll);
      if (st.b) block(st.lb, (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.layout = layout;
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, la: layout(Lb.a), lb: b ? layout(b) : null });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { land, sea, station, boat, plane, traffic, scope, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: echo, motion: echo, field, mask,
  };
}
