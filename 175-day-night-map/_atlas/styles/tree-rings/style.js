// styles/tree-rings/style.js — "Tree Rings" (style contract, kit-api §3).
//
// A freshly sawn trunk slice on a bright maple bench. The planner (dendro.js) holds the ring-width table, the wobble
// harmonics and the fire wound; style.js copies those numbers into uniforms and evaluates the SAME ring function in
// GLSL (evalRings), per pixel on the sawn face and per vertex on the side wall. slice.userData.update(state) takes
// { years, glow, char, t, pins } and nothing else: every frame is a pure function of the scene's t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { uploadTexture } from "../../kit/textures.js";
import { contactShadow } from "../../kit/builders.js";
import { fresnelGlass } from "../../kit/materials.js";
import { clamp, ease } from "../../kit/time.js";
import * as dendro from "./dendro.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { N, C, JA, JP, WIDTHS, WOB, FIRE, SLICE } = dendro;
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ GLSL: shared rings
const RINGS_GLSL = /* glsl */ `
#define NR 40
uniform vec4 uRing[41];   // C (mean outer radius), JA (wobble amp), JP (wobble phase), width
uniform vec4 uWa, uWp;    // wobble harmonics n = 1, 2, 3, 5: amplitudes, phases
uniform vec4 uFire;       // theta, half width, edge, close years
uniform vec4 uFire2;      // fire year, lip, -, -
uniform vec4 uGrow;       // years, bark thickness, inner bark, slice height
const float PI_ = 3.14159265358979;
float angd(float a, float b) { float d = mod(a - b + PI_, 2.0 * PI_); return abs(d - PI_); }
float wob(float th) {
  return uWa.x * cos(th - uWp.x) + uWa.y * cos(2.0 * th - uWp.y) + uWa.z * cos(3.0 * th - uWp.z) + uWa.w * cos(5.0 * th - uWp.w);
}
// idx: fractional ring coordinate of radius r (ring k spans [k-1, k); < 0 inside the pith; 99 beyond ring 40)
// rOut: wood radius at uGrow.x years; RF: the fire boundary; cNow: wound closure of the growing ring; wK: width of r's ring
void evalRings(float th, float r, out float idx, out float rOut, out float RF, out float cNow, out float wK) {
  float W = 1.0 + wob(th);
  float dth = angd(th, uFire.x);
  float F = uFire2.x;
  float Y = clamp(uGrow.x, 0.0, 40.0);
  float n = min(39.0, floor(Y));
  float f = Y - n;
  float prev = uRing[0].x * W;
  float Rn = prev, Rn1 = prev, RFv = 0.0;
  idx = r < prev ? r / prev - 1.0 : 99.0;
  wK = prev;
  cNow = 1.0;
  for (int k = 1; k <= NR; k++) {
    float fk = float(k);
    vec4 rg = uRing[k];
    float R0 = rg.x * W + rg.y * sin(2.0 * th + rg.z);
    float delta = uFire.y * (1.0 - (fk - F) / uFire.w);
    float c = fk <= F ? 1.0 : smoothstep(delta, delta + uFire.z, dth);
    float lp = 0.0;
    if (fk > F && delta > 0.0) {
      float x = (dth - delta - uFire.z * 0.5) / (uFire.z * 0.7);
      lp = uFire2.y * rg.w * exp(-x * x) * min(1.0, delta / (uFire.y * 0.25));
    }
    float R = fk <= F ? R0 : RFv + (R0 + lp - RFv) * c;
    R = max(R, prev);
    if (idx > 90.0 && r < R) { idx = fk - 1.0 + (r - prev) / max(R - prev, 1e-6); wK = R - prev; }
    if (fk == n) Rn = R;
    if (fk == n + 1.0) { Rn1 = R; cNow = c; }
    if (fk == F) RFv = R;
    prev = R;
  }
  rOut = mix(Rn, Rn1, f);
  RF = RFv;
}
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
}
`;

// ------------------------------------------------------------------------------------------------ GLSL: sawn face
const FACE_VS = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const FACE_FS = /* glsl */ `
varying vec3 vW;
uniform vec3 uOrigin;
uniform vec3 uL, uLCol, uSky, uGround;
uniform vec3 uEarly, uLate, uHEarly, uHLate, uPith, uInner, uBark, uBarkL, uChar, uEmber;
uniform vec4 uF1;  // lateStart, lateEnd, lineDark, sapRings
uniform vec4 uF2;  // mottle, sawMarks, sawFreq, crackWidth
uniform vec4 uF3;  // bevel, charIn, charOut, envAmb
uniform vec4 uCrack[4];  // theta, length fraction, -, -
uniform vec4 uFx;  // glow 0..1, char 0..1, ember level, time
uniform vec4 uPin[4];    // x, z, height, head radius (0 = hidden)
uniform float uShaft, uHeadR;
${RINGS_GLSL}
float segDist(vec2 p, vec2 a, vec2 b) { vec2 ab = b - a; float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0); return length(p - a - ab * h); }
void main() {
  vec3 p = vW - uOrigin;
  vec2 q = p.xz;
  float r = length(q);
  float fw = max(fwidth(r), 1e-6);
  float th = atan(q.y, q.x);
  vec2 dir = q / max(r, 1e-6);
  float idx, rOut, RF, cNow, wK;
  evalRings(th, r, idx, rOut, RF, cNow, wK);
  float bark = uGrow.y * cNow;
  float rEdge = rOut + bark;
  if (r > rEdge) discard;

  // ---- wood: early / late wood, crisp ring line, sapwood vs heartwood
  float f = fract(max(idx, 0.0));
  float k = floor(max(idx, 0.0)) + 1.0;
  float df = fw / max(wK, 1e-6);
  float v = smoothstep(uF1.x, uF1.y, f) + uF1.z * smoothstep(0.86, 0.97, f);
  float vMid = 0.5 * (1.0 + uF1.z);
  float aa = max(smoothstep(1.0 - 1.6 * df, 1.0, f), 1.0 - smoothstep(0.0, 1.6 * df, f));
  v = mix(v, vMid, aa * 0.5);
  v = mix(v, 0.42, smoothstep(0.22, 0.55, df));           // rings narrower than a few pixels: average out (no aliasing)
  float hE = uGrow.x - uF1.w;
  float heart = hE > 0.0 ? 1.0 - smoothstep(hE - 0.45, hE + 0.45, idx) : 0.0;
  vec3 e = mix(uEarly, uHEarly, heart), l = mix(uLate, uHLate, heart);
  float tone = (h21(vec2(k, 3.7)) - 0.5) * 0.07;
  vec3 alb = mix(e, l, clamp(v, 0.0, 1.0)) * (1.0 - 0.35 * max(v - 1.0, 0.0)) * (1.0 + tone);
  // pith
  alb = mix(alb, uPith, 1.0 - smoothstep(-0.25, 0.05, idx));
  // mottling + bandsaw striations (low contrast)
  float mot = vnoise(q * 55.0) * 0.6 + vnoise(q * 170.0 + 3.1) * 0.4;
  alb *= 1.0 + uF2.x * (mot - 0.5) * 2.0;
  float saw = sin(dot(q, vec2(0.94, 0.34)) * uF2.z + 0.6 * sin(q.y * 41.0));
  alb *= 1.0 + uF2.y * saw;
  // radial drying checks (wedges from the edge inward)
  float crack = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 cr = uCrack[i];
    float r0 = rOut * (1.0 - cr.y);
    float w = uF2.w * pow(smoothstep(r0, rOut, r), 1.6) * 0.5;   // a wedge: widest at the bark, closing to a point
    float a = angd(th, cr.x) * r;
    crack = max(crack, (1.0 - smoothstep(w, w + fw, a)) * step(r0, r));
  }
  alb = mix(alb, uChar * 1.4, crack * 0.85 * smoothstep(33.0, 39.0, uGrow.x)); // drying checks: only on the grown slice
  // the fire scar: char band on the fire boundary inside the wound arc, with a scorched halo
  float dthF = angd(th, uFire.x);
  float arc = 1.0 - smoothstep(uFire.y + uFire.z * 0.1, uFire.y + uFire.z * 0.45, dthF);
  float rag = vnoise(vec2(th * 40.0, 1.0)) * 0.6 + 0.4;
  float charIn = uF3.y * (0.6 + 0.8 * rag);
  float band = smoothstep(RF - charIn - fw, RF - charIn + fw, r) * (1.0 - smoothstep(RF + uF3.z, RF + uF3.z + fw, r));
  float halo = smoothstep(RF - charIn * 3.2, RF - charIn, r) * (1.0 - smoothstep(RF, RF + uF3.z, r));
  float charM = uFx.y * arc * band;
  alb = mix(alb, alb * vec3(0.55, 0.38, 0.26), uFx.y * arc * halo * (1.0 - band) * 0.8);
  alb = mix(alb, uChar * (0.85 + 0.3 * vnoise(q * 160.0)), charM);

  // ---- bark band (inner bark, furrowed outer bark) + rounded bevel
  float inBark = step(rOut, r);
  float bu = (r - rOut) / max(bark, 1e-6);
  float fur = vnoise(dir * 70.0) * 0.65 + vnoise(dir * 23.0 + vec2(r * 300.0, 0.0)) * 0.35;
  vec3 barkC = mix(uBark, uBarkL, smoothstep(0.35, 0.8, fur) * smoothstep(0.3, 1.0, bu));
  float ib = min(uGrow.z, bark * 0.2);
  barkC = mix(uInner, barkC, smoothstep(ib * 0.8, ib * 1.3, r - rOut));
  alb = mix(alb, barkC, inBark);
  float tilt = smoothstep(rEdge - uF3.x, rEdge, r);
  vec3 n = normalize(vec3(dir.x * tilt * 1.5 + (fur - 0.5) * 0.5 * inBark, 1.0 - tilt * 0.55, dir.y * tilt * 1.5));

  // ---- light: key (with analytic pin shadows) + hemisphere + flat ambient
  vec3 L = normalize(uL);
  float vis = 1.0;
  vec2 sdir = -L.xz / max(L.y, 0.05);
  for (int i = 0; i < 4; i++) {
    vec4 pn = uPin[i];
    float on = step(1e-5, pn.w);
    vec2 b = pn.xy, tip = pn.xy + sdir * pn.z;
    float sc = pn.w / uHeadR;
    float ds = segDist(q, b, tip);
    float sh = 1.0 - smoothstep(uShaft * sc * 0.5, uShaft * sc * 1.6 + 0.0012, ds);
    float hd = 1.0 - smoothstep(pn.w * 0.6, pn.w * 1.25 + 0.0018, length(q - tip));
    vis *= 1.0 - 0.7 * on * max(sh, hd);
  }
  float ndl = max(dot(n, L), 0.0);
  vec3 hemi = mix(uGround, uSky, 0.5 * n.y + 0.5);
  vec3 col = alb * (uLCol * ndl * vis + hemi) * 0.31830989 + alb * uF3.w;
  // ember glow on the char (HDR, blooms)
  float flick = 0.25 + 0.75 * smoothstep(0.4, 0.8, vnoise(q * 140.0 + vec2(uFx.w * 4.0, 0.0)));
  col += uEmber * uFx.z * uFx.x * charM * flick;
  gl_FragColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ GLSL: side wall
const WALL_VS = /* glsl */ `
varying vec3 vW, vN;
varying float vC, vTh, vY;
${RINGS_GLSL}
void main() {
  float th = atan(position.z, position.x);
  float idx, rOut, RF, cNow, wK;
  evalRings(th, -1.0, idx, rOut, RF, cNow, wK);
  float R = rOut + uGrow.y * cNow;
  float th2 = th + 0.004;
  float idx2, rOut2, RF2, c2, wK2;
  evalRings(th2, -1.0, idx2, rOut2, RF2, c2, wK2);
  float R2 = rOut2 + uGrow.y * c2;
  vec3 P = vec3(cos(th) * R, position.y, sin(th) * R);
  vec3 P2 = vec3(cos(th2) * R2, position.y, sin(th2) * R2);
  vec3 T = P2 - P;
  vN = normalize(mat3(modelMatrix) * normalize(vec3(T.z, 0.0, -T.x)));
  vC = cNow; vTh = th; vY = position.y;
  vec4 w = modelMatrix * vec4(P, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const WALL_FS = /* glsl */ `
varying vec3 vW, vN;
varying float vC, vTh, vY;
uniform vec3 uL, uLCol, uSky, uGround;
uniform vec3 uBark, uBarkL, uChar, uEmber, uInner;
uniform vec4 uFx;
uniform vec4 uF3;
uniform float uH;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
}
void main() {
  vec2 dir = vec2(cos(vTh), sin(vTh));
  float fur = vnoise(dir * 70.0 + vec2(0.0, vY * 6.0)) * 0.65 + vnoise(dir * 23.0 + vec2(vY * 90.0, 0.0)) * 0.35;
  vec3 alb = mix(uBark, uBarkL, smoothstep(0.35, 0.8, fur));
  float wound = 1.0 - vC;
  alb = mix(alb, uChar * (0.85 + 0.3 * vnoise(dir * 90.0 + vec2(vY * 70.0, 0.0))), smoothstep(0.05, 0.6, wound));
  vec3 n = normalize(vN + vec3(dir.x, 0.0, dir.y) * (fur - 0.5) * 0.7);
  float topR = smoothstep(uH - uF3.x * 0.8, uH, vY);
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), topR * 0.55));
  vec3 L = normalize(uL);
  float ndl = max(dot(n, L), 0.0);
  vec3 hemi = mix(uGround, uSky, 0.5 * n.y + 0.5);
  vec3 col = alb * (uLCol * ndl + hemi) * 0.31830989 + alb * uF3.w;
  // glowing cracks in the char: a few soft veins (low frequency: no per-pixel speckle)
  float vein = 1.0 - abs(vnoise(vec2(vTh * 9.0 * 7.0, vY * 160.0 + uFx.w * 1.5)) * 2.0 - 1.0);
  float sp = smoothstep(0.9, 0.99, vein) * smoothstep(0.45, 0.75, vnoise(dir * 30.0 + vec2(vY * 50.0, uFx.w * 3.0)));
  col += uEmber * uFx.z * uFx.x * smoothstep(0.2, 0.8, wound) * sp * 0.6;
  gl_FragColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, F = spec.face, PN = spec.pins, VI = spec.vials;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const key = lights.key, hemi = lights.sky;
  key.target.position.set(0, 0, 0); key.target.updateMatrixWorld();
  const Lvec = new THREE.Vector3().copy(key.position).normalize();

  // ---------------------------------------------------------------- shared uniforms (the planner's numbers)
  const ringU = Array.from({ length: N + 1 }, (_, k) => new THREE.Vector4(C[k], JA[k], JP[k], WIDTHS[k]));
  const RU = {
    uRing: { value: ringU },
    uWa: { value: new THREE.Vector4(...WOB.map((h) => h[1])) },
    uWp: { value: new THREE.Vector4(...WOB.map((h) => h[2])) },
    uFire: { value: new THREE.Vector4(FIRE.theta, FIRE.halfWidth, FIRE.edge, FIRE.closeYears) },
    uFire2: { value: new THREE.Vector4(FIRE.year, FIRE.lip, 0, 0) },
    uGrow: { value: new THREE.Vector4(1, 0.002, SLICE.innerBark, SLICE.H) },
  };
  const lightCol = lin(key.color.getHex()).multiplyScalar(key.intensity);
  const LU = {
    uL: { value: Lvec.clone() }, uLCol: { value: lightCol },
    uSky: { value: lin(hemi.color.getHex()).multiplyScalar(hemi.intensity) },
    uGround: { value: lin(hemi.groundColor.getHex()).multiplyScalar(hemi.intensity) },
  };
  const FX = { uFx: { value: new THREE.Vector4(0, 0, F.emberLevel, 0) } };
  const F3 = { uF3: { value: new THREE.Vector4(F.bevel, F.charIn, F.charOut, F.envAmb) } };

  // ---------------------------------------------------------------- the slice
  function slice() {
    const g = new THREE.Group(); g.name = "slice";
    const H = SLICE.H;
    const maxR = dendro.envelope(N) + 0.01;
    const faceU = {
      ...RU, ...LU, ...FX, ...F3,
      uOrigin: { value: new THREE.Vector3(0, 0, 0) },
      uEarly: { value: lin(P.early) }, uLate: { value: lin(P.late) }, uHEarly: { value: lin(P.heartEarly) }, uHLate: { value: lin(P.heartLate) },
      uPith: { value: lin(P.pith) }, uInner: { value: lin(P.innerBark) }, uBark: { value: lin(P.bark) }, uBarkL: { value: lin(P.barkLight) },
      uChar: { value: lin(P.char) }, uEmber: { value: lin(P.ember) },
      uF1: { value: new THREE.Vector4(F.lateStart, F.lateEnd, F.lineDark, F.sapRings) },
      uF2: { value: new THREE.Vector4(F.mottle, F.sawMarks, F.sawFreq, F.crackWidth) },
      uCrack: { value: F.cracks.map(([a, l]) => new THREE.Vector4(a, l, 0, 0)) },
      uPin: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
      uShaft: { value: PN.shaft }, uHeadR: { value: PN.head },
    };
    const faceMat = new THREE.ShaderMaterial({ uniforms: faceU, vertexShader: FACE_VS, fragmentShader: FACE_FS });
    faceMat.name = "sawnFace";
    const faceGeo = new THREE.CircleGeometry(maxR, 256);
    faceGeo.rotateX(-Math.PI / 2);
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.y = H; face.name = "face"; face.renderOrder = 0;
    g.add(face);
    const wallU = {
      ...RU, ...LU, ...FX, ...F3,
      uBark: faceU.uBark, uBarkL: faceU.uBarkL, uChar: faceU.uChar, uEmber: faceU.uEmber, uInner: faceU.uInner,
      uH: { value: H },
    };
    const wallMat = new THREE.ShaderMaterial({ uniforms: wallU, vertexShader: WALL_VS, fragmentShader: WALL_FS });
    wallMat.name = "barkWall";
    const wallGeo = new THREE.CylinderGeometry(1, 1, H, 720, 1, true);
    wallGeo.translate(0, H / 2, 0);
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.name = "wall"; wall.frustumCulled = false;
    g.add(wall);
    const shadow = contactShadow({ w: 1, opacity: 0.42, color: "#3a2210", y: 0.0015 });
    g.add(shadow);
    g.userData = {
      face, wall,
      /** update({ years, glow, char, t, pins: [[x, z, h, head] x4] }) */
      update(st) {
        const Y = clamp(st.years, 0, N);
        RU.uGrow.value.set(Y, dendro.barkAt(Y), SLICE.innerBark, H);
        FX.uFx.value.set(st.glow ?? 0, st.char ?? 0, F.emberLevel, st.t ?? 0);
        const pins = st.pins ?? [];
        for (let i = 0; i < 4; i++) { const p = pins[i]; faceU.uPin.value[i].set(...(p ?? [0, 0, 0, 0])); }
        const env = dendro.envelope(Y);
        shadow.scale.set(env * 2.5, env * 2.5, 1);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- bench
  function bench() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), materials.bench);
    m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.name = "bench";
    return m;
  }

  // ---------------------------------------------------------------- brass pins (one with a paper flag for the count)
  const headGeo = new THREE.SphereGeometry(PN.head, 32, 20);
  const shaftGeo = new THREE.CylinderGeometry(PN.shaft, PN.shaft * 0.6, PN.h, 12);
  shaftGeo.translate(0, PN.h / 2 - 0.004, 0);
  function pin({ flag = false } = {}) {
    const g = new THREE.Group(); g.name = flag ? "counterPin" : "pin";
    const shaft = new THREE.Mesh(shaftGeo, materials.steel); shaft.castShadow = true; g.add(shaft);
    const head = new THREE.Mesh(headGeo, materials.brass); head.position.y = PN.h - 0.004 + PN.head * 0.6; head.castShadow = true; g.add(head);
    let tex = null, last = null, canvas = null;
    if (flag) {
      canvas = newCanvas(256, 168);
      tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mat = materials.flag.clone(); mat.map = tex; mat.name = "flag";
      const fg = new THREE.PlaneGeometry(PN.flagW, PN.flagH); fg.translate(-PN.flagW / 2 - PN.shaft, -PN.flagH / 2, 0); // the flag hangs inward, over the rings
      const fl = new THREE.Mesh(fg, mat); fl.castShadow = false;
      const hold = new THREE.Group(); hold.position.y = PN.h - 0.006; hold.rotation.x = -PN.lean; hold.add(fl);
      g.add(hold);
    }
    g.userData = {
      /** set({ x, z, y, scale, count }) */
      set({ x = 0, y = 0, z = 0, scale = 1, count = null }) {
        g.position.set(x, y, z); g.scale.setScalar(Math.max(1e-4, scale)); g.visible = scale > 1e-3;
        if (flag && count !== null && count !== last) {
          last = count;
          const c = canvas2d(canvas);
          c.reset?.(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
          c.fillStyle = P.flag; c.fillRect(0, 0, 256, 168);
          c.strokeStyle = P.captionEdge; c.lineWidth = 8; c.strokeRect(8, 8, 240, 152);
          c.fillStyle = P.flagInk; c.textAlign = "center"; c.textBaseline = "middle";
          c.font = `800 118px ${FONTS.sans}`;
          c.fillText(String(count), 128, 92);
          uploadTexture(stage, tex);
        }
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the rain-gauge strip: one vial per run year
  function rainGauges(years) {
    const g = new THREE.Group(); g.name = "rainGauges";
    const maxW = Math.max(...years.map((k) => WIDTHS[k]));
    const glass = fresnelGlass({ color: "#e8f4ff", alphaFace: 0.1, alphaRim: 0.6, rimStrength: 0.35, toLight: [Lvec.x, Lvec.y, Lvec.z] });
    glass.name = "vialGlass";
    const tubeGeo = new THREE.CylinderGeometry(VI.r, VI.r, VI.maxH + 0.012, 28, 1, true); tubeGeo.translate(0, (VI.maxH + 0.012) / 2 + VI.rackH, 0);
    const baseGeo = new THREE.CylinderGeometry(VI.r, VI.r, 0.002, 28); baseGeo.translate(0, VI.rackH + 0.001, 0);
    const waterGeo = new THREE.CylinderGeometry(VI.r * 0.86, VI.r * 0.86, 1, 28); waterGeo.translate(0, 0.5, 0);
    const len = (years.length - 1) * VI.gap + VI.r * 4;
    const rack = new THREE.Mesh(new THREE.BoxGeometry(len, VI.rackH, VI.r * 3.4), materials.rack);
    rack.position.set(((years.length - 1) * VI.gap) / 2, VI.rackH / 2, 0); rack.castShadow = true; rack.receiveShadow = true;
    g.add(rack);
    const waters = years.map((k, i) => {
      const x = i * VI.gap;
      const tube = new THREE.Mesh(tubeGeo, glass); tube.position.x = x; tube.renderOrder = 3; g.add(tube);
      const base = new THREE.Mesh(baseGeo, materials.water); base.position.x = x; g.add(base);
      const w = new THREE.Mesh(waterGeo, materials.water); w.position.set(x, VI.rackH + 0.002, 0); w.castShadow = true;
      w.userData.full = (VI.maxH * WIDTHS[k]) / maxW;
      g.add(w);
      return w;
    });
    g.userData = {
      waters,
      /** set({ x, z, rise 0..1, fills: [0..1] }) */
      set({ x = 0, z = 0, rise = 1, fills = [] }) {
        g.position.set(x, 0, z);
        g.visible = rise > 1e-3;
        g.scale.set(1, Math.max(1e-3, rise), 1);
        waters.forEach((w, i) => { const f = clamp(fills[i] ?? 0); w.scale.y = Math.max(1e-4, w.userData.full * f); w.visible = f > 1e-3; });
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed walnut plaque, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(40,22,8,0.32)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 20); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 20); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 3; x.beginPath(); x.roundRect(ox + 7, oy + 7, pw - 14, ph - 14, 14); x.stroke();
      // two little ring motifs at the plaque ends
      for (const sx of [ox + 30, ox + pw - 30]) {
        x.strokeStyle = Q.edge; x.lineWidth = 2.2;
        for (const rr of [4, 8.5, 13]) { x.beginPath(); x.arc(sx, oy + ph / 2, rr, 0, Math.PI * 2); x.stroke(); }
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

  const props = { slice, bench, pin, rainGauges, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: dendro, motion: dendro,
  };
}
