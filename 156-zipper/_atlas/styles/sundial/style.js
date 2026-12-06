// styles/sundial/style.js — "Sundial" (style contract, kit-api §3).
//
// A limestone garden dial with a bronze gnomon in a sunny walled garden. The planner (sunpath.js) gives the sun
// vector for any t; sundial.userData.update(t) points the one key light along it (colour and strength by altitude),
// feeds the same vector to the dial-face shader and the sky dome. The dial face is a custom shader: limestone with
// slow mottling, an engraving mask (hour lines, ticks, rings, numerals, motto) baked once into a CPU canvas, dark fill
// in the grooves and a sun-lit bevel from the mask gradient, and the gnomon's shadow computed exactly per pixel (a ray
// toward each of 5 sun-disc samples, clipped against the gnomon plate as a convex prism with a round hole). Everything
// else uses standard materials and the sun's shadow map. Nothing animates itself: the scene calls update(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { GLSL_SAFE } from "../../kit/materials.js";
import { clamp, ease, rng, smoothstep, lerp } from "../../kit/time.js";
import * as sunpath from "./sunpath.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { DIAL, SITE, TAN_PHI, GNOMON_H } = sunpath;
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const ROMAN = { 6: "VI", 7: "VII", 8: "VIII", 9: "IX", 10: "X", 11: "XI", 12: "XII", 13: "I", 14: "II", 15: "III", 16: "IIII", 17: "V", 18: "VI" };

// ------------------------------------------------------------------------------------------------ GLSL: dial face
const FACE_VS = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FACE_FS = /* glsl */ `
varying vec3 vW;
uniform sampler2D uMask;
uniform vec3 uOrigin;        // dial centre (world)
uniform vec3 uSun;           // unit vector toward the sun
uniform vec3 uSunCol;        // colour x intensity
uniform vec3 uSky, uGround;  // hemisphere (colour x intensity)
uniform vec3 uStone, uStone2, uFill;
uniform vec4 uG;             // rootZ, backZ, half thickness, tan(lat)
uniform vec4 uHole;          // z, y, r, -
uniform vec4 uF;             // R, texel (uv), groove depth, mottle
uniform vec4 uS;             // sample radius (rad), edge soft (m), env ambient, -
${GLSL_SAFE}
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
}
// clip s-interval [lo, hi] by a*s <= b
void clipS(float a, float b, inout float lo, inout float hi) {
  if (abs(a) < 1e-9) { if (b < 0.0) { lo = 1.0; hi = 0.0; } }
  else if (a > 0.0) hi = min(hi, b / a);
  else lo = max(lo, b / a);
}
// occlusion of one ray p + s d (s > 0) by the gnomon plate (convex prism, minus a round hole); 0 = lit, 1 = shadow
float occ(vec3 p, vec3 d) {
  float lo = 0.0, hi = 4.0;
  clipS(d.x, uG.z - p.x, lo, hi);           // x <= +W/2
  clipS(-d.x, uG.z + p.x, lo, hi);          // x >= -W/2
  clipS(-d.z, p.z - uG.y, lo, hi);          // z >= backZ
  clipS(d.y + d.z * uG.w, (uG.x - p.z) * uG.w - p.y, lo, hi); // y <= (rootZ - z) tan(lat)
  clipS(-d.y, p.y, lo, hi);                 // y >= 0
  float overlap = hi - lo;
  float o = smoothstep(0.0, uS.y, overlap);
  // the hole: if the whole in-plate segment lies inside the hole's circle (in the plate's z-y plane), light passes
  vec3 a = p + d * lo, b = p + d * hi;
  float da = uHole.z - length(vec2(a.z - uHole.x, a.y - uHole.y));
  float db = uHole.z - length(vec2(b.z - uHole.x, b.y - uHole.y));
  float inHole = smoothstep(-0.0006, 0.0006, min(da, db));
  return overlap > 0.0 ? o * (1.0 - inHole) : 0.0;
}
void main() {
  vec3 p = vW - uOrigin;                    // dial-local
  vec2 uv = vec2(p.x / (2.0 * uF.x) + 0.5, 0.5 - p.z / (2.0 * uF.x));
  float e = uF.y;
  float m = texture2D(uMask, uv).r;
  float mx = texture2D(uMask, uv + vec2(e, 0.0)).r - texture2D(uMask, uv - vec2(e, 0.0)).r;
  float mz = texture2D(uMask, uv - vec2(0.0, e)).r - texture2D(uMask, uv + vec2(0.0, e)).r; // +z = south = -v
  // groove = depression: height -m; normal tilts toward the groove centre
  vec3 n = normalize(vec3(mx * uF.z, 1.0, mz * uF.z));
  // limestone: two slow noise scales, low contrast
  float mot = vnoise(p.xz * 9.0) * 0.6 + vnoise(p.xz * 31.0 + 7.0) * 0.4;
  vec3 stone = mix(uStone2, uStone, 0.55 + uF.w * 8.0 * (mot - 0.5));
  stone = mix(stone, uStone2, smoothstep(0.42, 0.5, length(p.xz)) * 0.35); // weathered outer band
  vec3 alb = mix(stone, uFill, smoothstep(0.25, 0.75, m));
  // the gnomon's shadow, exact: 5 rays toward a small sun disc
  vec3 s = normalize(uSun);
  vec3 t1 = safeNorm(cross(s, vec3(0.0, 1.0, 0.0001)));
  vec3 t2 = cross(s, t1);
  float r = uS.x;
  vec3 q = vec3(p.x, 0.0, p.z);
  float sh = occ(q, s) * 0.4
           + occ(q, normalize(s + r * t1)) * 0.15 + occ(q, normalize(s - r * t1)) * 0.15
           + occ(q, normalize(s + r * t2)) * 0.15 + occ(q, normalize(s - r * t2)) * 0.15;
  float vis = 1.0 - clamp(sh, 0.0, 1.0);
  float ndl = max(dot(n, s), 0.0) * step(0.0, s.y);
  vec3 hemi = mix(uGround, uSky, 0.5 * n.y + 0.5);
  vec3 col = alb * (uSunCol * ndl * vis + hemi) * 0.31830989 + alb * uS.z;
  gl_FragColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ GLSL: sky dome
const SKY_VS = /* glsl */ `
varying vec3 vD;
void main() { vD = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; }`;
const SKY_FS = /* glsl */ `
varying vec3 vD;
uniform vec3 uSun, uTop, uHor, uWarmCol, uDisc;
uniform float uWarm, uDiscCos, uArc, uSinDecl;
uniform vec3 uPole;
${GLSL_SAFE}
void main() {
  vec3 d = normalize(vD);
  float el = max(d.y, 0.0);
  vec3 hor = mix(uHor, uWarmCol, uWarm * 0.55 * (0.4 + 0.6 * smoothstep(0.2, 1.0, dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSun.x, 0.0, uSun.z) + 1e-5)))));
  vec3 col = mix(hor, uTop, safePow(el, 0.55));
  float c = dot(d, normalize(uSun));
  col += uWarmCol * (0.25 + 0.35 * uWarm) * safePow(max(c, 0.0), 12.0);   // glow around the sun
  col += uDisc * smoothstep(uDiscCos - 0.00004, uDiscCos + 0.00004, c);   // the disc
  // the day's arc: directions at the sun's declination (a small circle round the pole), dashed every 10 minutes
  float dec = dot(d, uPole) - uSinDecl;
  vec3 ref = normalize(cross(uPole, vec3(0.0, 1.0, 0.0)));                // east
  vec3 ref2 = cross(uPole, ref);
  float ha = atan(dot(d, ref), dot(d, ref2));
  float dash = smoothstep(0.32, 0.36, fract(ha / 0.0436332 + 0.5)) * (1.0 - smoothstep(0.64, 0.68, fract(ha / 0.0436332 + 0.5)));
  float line = 1.0 - smoothstep(0.003, 0.0055, abs(dec));
  col = mix(col, vec3(1.6, 1.55, 1.45), uArc * line * dash * smoothstep(0.0, 0.03, d.y));
  gl_FragColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, SU = spec.sun, F = spec.face, G = spec.garden;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const sunLight = lights.sun, hemiLight = lights.sky;
  materials.bronze.envMapIntensity = G.bronzeEnv;

  // ---------------------------------------------------------------- engraving mask (baked once, CPU canvas)
  function engravingCanvas() {
    const N = F.texSize, R = DIAL.R, px = N / (2 * R);
    const c = newCanvas(N, N), x = canvas2d(c);
    x.fillStyle = "#000"; x.fillRect(0, 0, N, N);
    const X = (v) => (v + R) * px; // dial-local x (east) / z (south) -> canvas px
    x.strokeStyle = "#fff"; x.fillStyle = "#fff"; x.lineCap = "round";
    const seg = (a, b, w) => { x.lineWidth = w * px; x.beginPath(); x.moveTo(X(a[0]), X(a[2])); x.lineTo(X(b[0]), X(b[2])); x.stroke(); };
    const ring = (r, w) => { x.lineWidth = w * px; x.beginPath(); x.arc(X(0), X(0), r * px, 0, Math.PI * 2); x.stroke(); };
    ring(DIAL.ringIn, F.ringW); ring(DIAL.ringOut, F.ringW);
    ring(DIAL.R - 0.022, F.ringW * 0.8);
    // hour lines (root -> outer ring), twin noon lines
    const lines = [];
    for (const h of DIAL.hours) {
      if (h === 12) { for (const L of sunpath.noonLines()) lines.push({ ...L, h }); continue; }
      lines.push({ ...sunpath.hourLine(h), h });
    }
    for (const L of lines) {
      const out = rayToR(L.root, L.dir, DIAL.ringOut);
      seg(L.root, out, F.lineW);
    }
    // half-hour ticks between the rings
    for (let h = 6.5; h < 18; h += 1) {
      const L = sunpath.hourLine(h);
      seg(rayToR(L.root, L.dir, DIAL.tickIn), rayToR(L.root, L.dir, DIAL.tickOut), F.tickW);
    }
    // the root: a small engraved rosette arc south of the gnomon
    x.lineWidth = F.tickW * px; x.beginPath(); x.arc(X(0), X(DIAL.rootZ), 0.03 * px, 0, Math.PI); x.stroke();
    // numerals: radial, tops outward, centred where each hour line meets the numeral radius
    const cap = F.numeralCap, fpx = Math.round((cap / 0.66) * px);
    x.font = `700 ${fpx}px ${F.numeralFont}`; x.textAlign = "center"; x.textBaseline = "middle";
    const seen = new Set();
    for (const L of lines) {
      if (L.h === 12 && seen.has(12)) continue;
      seen.add(L.h);
      const root = L.h === 12 ? [0, 0, DIAL.rootZ] : L.root;
      const e = rayToR(root, L.dir, DIAL.numR);
      const ang = Math.atan2(e[0], -e[2]); // bearing from north toward east
      x.save(); x.translate(X(e[0]), X(e[2])); x.rotate(ang);
      x.fillText(ROMAN[L.h], 0, cap * px * 0.04);
      x.restore();
    }
    // motto along the south arc, readable from the south (tops toward the centre)
    const mcap = F.mottoCap, mpx = Math.round((mcap / 0.7) * px);
    x.font = `700 ${mpx}px ${F.numeralFont}`;
    const txt = F.motto, track = 0.012 * px;
    const widths = [...txt].map((ch) => x.measureText(ch).width + track);
    const total = widths.reduce((a, b) => a + b, 0) - track;
    const rr = F.mottoR * px;
    let a = Math.PI / 2 + total / 2 / rr; // start at the west end of the southern arc (canvas angle, y down = south)
    [...txt].forEach((ch, i) => {
      const w = widths[i], mid = a - w / 2 / rr;
      x.save(); x.translate(X(0) + rr * Math.cos(mid), X(0) + rr * Math.sin(mid)); x.rotate(mid - Math.PI / 2);
      x.fillText(ch, 0, 0); x.restore();
      a -= w / rr;
    });
    return c;
  }
  function rayToR(p, d, r) {
    const b = p[0] * d[0] + p[2] * d[2], cc = p[0] * p[0] + p[2] * p[2] - r * r;
    const s = -b + Math.sqrt(Math.max(0, b * b - cc));
    return [p[0] + s * d[0], 0, p[2] + s * d[2]];
  }

  // ---------------------------------------------------------------- the dial: plinth, plate, face, gnomon
  function sundial() {
    const g = new THREE.Group(); g.name = "sundial";
    const Y = DIAL.y, T = DIAL.thick;
    // step + turned plinth (lathe)
    const step = new THREE.Mesh(new THREE.CylinderGeometry(G.stepR, G.stepR + 0.02, G.stepH, 96), materials.stoneShade);
    step.position.y = G.stepH / 2; step.castShadow = true; step.receiveShadow = true; step.name = "step"; g.add(step);
    const prof = [];
    const add = (r, y) => prof.push(new THREE.Vector2(r, y));
    const y0 = G.stepH, y1 = Y - T - 0.035;
    add(0, y0); add(0.36, y0); add(0.36, y0 + 0.07); add(0.33, y0 + 0.09); add(0.3, y0 + 0.11);
    for (let i = 0; i <= 20; i++) { const u = i / 20, yy = lerp(y0 + 0.13, y1 - 0.14, u); add(0.2 + 0.05 * Math.pow(Math.sin(Math.PI * (0.15 + 0.85 * u)), 2) - 0.03 * u, yy); }
    add(0.25, y1 - 0.12); add(0.3, y1 - 0.08); add(0.34, y1 - 0.05); add(0.36, y1 - 0.03); add(0.36, y1); add(0, y1);
    const plinth = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), materials.stone);
    plinth.castShadow = true; plinth.receiveShadow = true; plinth.name = "plinth"; g.add(plinth);
    const under = new THREE.Mesh(new THREE.CylinderGeometry(DIAL.R - 0.035, DIAL.R - 0.06, 0.035, 128), materials.stoneShade);
    under.position.y = Y - T - 0.0175; under.castShadow = true; under.receiveShadow = true; g.add(under);
    // plate: side band (standard) + top face (custom shader)
    const faceTex = new THREE.CanvasTexture(engravingCanvas());
    faceTex.colorSpace = THREE.NoColorSpace; faceTex.anisotropy = 8; faceTex.generateMipmaps = true;
    faceTex.minFilter = THREE.LinearMipmapLinearFilter; faceTex.magFilter = THREE.LinearFilter;
    const U = {
      uMask: { value: faceTex }, uOrigin: { value: new THREE.Vector3(0, Y, 0) },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
      uSky: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uStone: { value: lin(P.stone) }, uStone2: { value: lin(P.stone2) }, uFill: { value: lin(P.grooveFill) },
      uG: { value: new THREE.Vector4(DIAL.rootZ, DIAL.backZ, DIAL.W / 2, TAN_PHI) },
      uHole: { value: new THREE.Vector4(DIAL.hole.z, DIAL.hole.y, DIAL.hole.r, 0) },
      uF: { value: new THREE.Vector4(DIAL.R, F.bevelTexels / F.texSize, F.grooveDepth, F.mottle) },
      uS: { value: new THREE.Vector4((SU.sampleRadiusDeg * Math.PI) / 180, SU.edgeSoft, F.envAmb, 0) },
    };
    const faceMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: FACE_VS, fragmentShader: FACE_FS });
    faceMat.name = "dialFace";
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(DIAL.R, DIAL.R - 0.008, T, 192, 1, false), [materials.stone, faceMat, materials.stoneShade]);
    plate.position.y = Y - T / 2; plate.castShadow = true; plate.receiveShadow = true; plate.name = "plate";
    g.add(plate);
    // gnomon: a bronze plate in the noon plane (shape in (north, up)), with a round hole
    const sh = new THREE.Shape();
    sh.moveTo(-DIAL.rootZ, 0); sh.lineTo(-DIAL.backZ, 0); sh.lineTo(-DIAL.backZ, GNOMON_H); sh.closePath();
    const hole = new THREE.Path(); hole.absarc(-DIAL.hole.z, DIAL.hole.y, DIAL.hole.r, 0, Math.PI * 2, true);
    sh.holes.push(hole);
    const gGeo = new THREE.ExtrudeGeometry(sh, { depth: DIAL.W, bevelEnabled: false, curveSegments: 64 });
    gGeo.rotateY(Math.PI / 2); gGeo.translate(-DIAL.W / 2, 0, 0);
    const gnomon = new THREE.Mesh(gGeo, materials.bronze);
    gnomon.position.y = Y; gnomon.castShadow = true; gnomon.receiveShadow = true; gnomon.name = "gnomon";
    g.add(gnomon);
    // a bronze foot strip along the noon line under the plate
    const foot = new THREE.Mesh(new THREE.BoxGeometry(DIAL.W + 0.012, 0.006, DIAL.rootZ - DIAL.backZ + 0.02), materials.bronze);
    foot.position.set(0, Y + 0.003, (DIAL.rootZ + DIAL.backZ) / 2); foot.castShadow = false; foot.receiveShadow = true; g.add(foot);

    const tmp = new THREE.Vector3();
    g.userData = {
      plate, gnomon, plinth, faceUniforms: U,
      /** update(plan, t) -> sun state; points the key light, feeds the face shader */
      update(plan, t) {
        const s = plan.sunAt(t);
        const d = s.dir;
        const altDeg = (s.alt * 180) / Math.PI;
        const warm = 1 - smoothstep(SU.warmAlt[0], SU.warmAlt[1], altDeg);
        const col = lin(P.sunHigh).lerp(lin(P.sunWarm), warm);
        const I = lerp(SU.intensity[0], SU.intensity[1], smoothstep(10, 50, altDeg));
        sunLight.color.copy(col); sunLight.intensity = I;
        sunLight.position.set(d[0] * SU.lightDistance, Y + d[1] * SU.lightDistance, d[2] * SU.lightDistance);
        sunLight.target.position.set(0, Y, 0);
        sunLight.target.updateMatrixWorld();
        const hI = lerp(SU.hemi[0], SU.hemi[1], smoothstep(10, 50, altDeg));
        hemiLight.intensity = hI;
        U.uSun.value.set(d[0], d[1], d[2]);
        U.uSunCol.value.copy(col).multiplyScalar(I);
        U.uSky.value.copy(hemiLight.color).multiplyScalar(hI);
        U.uGround.value.copy(hemiLight.groundColor).multiplyScalar(hI);
        tmp.set(0, 0, 0);
        return { dir: d, alt: s.alt, warm, hour: plan.hourAt(t) };
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the garden + sky
  function garden() {
    const g = new THREE.Group(); g.name = "garden";
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(30, 96), materials.lawn);
    lawn.rotation.x = -Math.PI / 2; lawn.receiveShadow = true; lawn.name = "lawn"; g.add(lawn);
    const gravel = new THREE.Mesh(new THREE.CircleGeometry(G.gravelR, 128), materials.gravel);
    gravel.rotation.x = -Math.PI / 2; gravel.position.y = 0.006; gravel.receiveShadow = true; gravel.name = "gravel"; g.add(gravel);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(G.gravelR, 0.035, 8, 160), materials.edging);
    edge.rotation.x = Math.PI / 2; edge.position.y = 0.01; edge.receiveShadow = true; g.add(edge);
    // box hedge ring (no shadow onto the dial)
    const hedge = new THREE.Mesh(new THREE.TorusGeometry(G.hedgeR, G.hedgeTube, 18, 200), materials.hedge);
    hedge.rotation.x = Math.PI / 2; hedge.scale.set(1, 1, 1.35); hedge.position.y = G.hedgeTube * 0.85; hedge.receiveShadow = true; hedge.name = "hedge"; g.add(hedge);
    // the wall: honey stone with a pale coping
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(G.wallR, G.wallR, G.wallH, 200, 1, true), materials.wall);
    wall.position.y = G.wallH / 2; wall.material = materials.wall.clone(); wall.material.side = THREE.BackSide; wall.receiveShadow = false; wall.name = "wall"; g.add(wall);
    const cope = new THREE.Mesh(new THREE.TorusGeometry(G.wallR - 0.02, 0.12, 8, 200), materials.coping);
    cope.rotation.x = Math.PI / 2; cope.position.y = G.wallH; cope.scale.set(1, 1, 0.7); g.add(cope);
    // flower border along the wall (instanced, seeded)
    const R = rng(150);
    const FL = G.flowers;
    const fGeo = new THREE.IcosahedronGeometry(0.11, 0);
    const fMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }); fMat.name = "flowers";
    const flowers = new THREE.InstancedMesh(fGeo, fMat, FL.count);
    const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 1), materials.tree, 120);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), Pv = new THREE.Vector3(), C = new THREE.Color();
    for (let i = 0; i < FL.count; i++) {
      const a = R.range(0, Math.PI * 2), r = R.range(FL.r[0], FL.r[1]);
      const s = R.range(0.7, 1.3);
      Pv.set(Math.cos(a) * r, 0.25 + R.range(0, 0.5) * (r - FL.r[0]) / (FL.r[1] - FL.r[0] + 1e-6) + R.range(0, 0.15), Math.sin(a) * r);
      Q.setFromEuler(new THREE.Euler(R.range(0, 3), R.range(0, 3), 0)); Sv.set(s, s, s);
      M.compose(Pv, Q, Sv); flowers.setMatrixAt(i, M);
      flowers.setColorAt(i, C.set(R.pick(FL.colors)));
    }
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2 + R.range(-0.02, 0.02), r = G.wallR - 0.55;
      const s = R.range(0.8, 1.3);
      Pv.set(Math.cos(a) * r, 0.3 * s, Math.sin(a) * r); Q.identity(); Sv.set(s, s * 0.9, s);
      M.compose(Pv, Q, Sv); bush.setMatrixAt(i, M);
    }
    g.add(bush); g.add(flowers);
    // round trees beyond the wall
    const tGeo = new THREE.SphereGeometry(1, 40, 28);
    for (let i = 0; i < G.trees; i++) {
      const a = (i / G.trees) * Math.PI * 2 + R.range(-0.2, 0.2), r = R.range(G.treeR[0], G.treeR[1]);
      const s = R.range(2.2, 3.2);
      const tr = new THREE.Mesh(tGeo, materials.tree);
      tr.position.set(Math.cos(a) * r, G.wallH + s * 0.55, Math.sin(a) * r); tr.scale.set(s, s * 1.05, s);
      g.add(tr);
    }
    // sky dome with the sun disc and the day's arc
    const pole = new THREE.Vector3(0, Math.sin((SITE.lat * Math.PI) / 180), -Math.cos((SITE.lat * Math.PI) / 180));
    const SU2 = {
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uTop: { value: lin(P.skyTop) }, uHor: { value: lin(P.skyHorizon) },
      uWarmCol: { value: lin(P.skyWarm) }, uDisc: { value: lin("#fff2d6", SU.discLevel) },
      uWarm: { value: 0 }, uDiscCos: { value: Math.cos((SU.discRadiusDeg * Math.PI) / 180) }, uArc: { value: 0 },
      uSinDecl: { value: Math.sin((SITE.decl * Math.PI) / 180) }, uPole: { value: pole },
    };
    const skyMat = new THREE.ShaderMaterial({ uniforms: SU2, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false });
    skyMat.name = "skyDome";
    const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 64, 32), skyMat);
    sky.position.y = DIAL.y; sky.renderOrder = -1; sky.name = "sky"; sky.userData.noDepth = true;
    g.add(sky);
    g.userData = {
      sky,
      /** update(sunState, arc) — sun direction into the sky; arc = 0..1 visibility of the day's path */
      update(st, arc = 0) {
        SU2.uSun.value.set(st.dir[0], st.dir[1], st.dir[2]);
        SU2.uWarm.value = st.warm;
        SU2.uArc.value = arc;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed bronze plaque, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(30,18,8,0.35)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 18); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 18); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 6, oy + 6, pw - 12, ph - 12, 13); x.stroke();
      // two small bronze screw heads, as on a plaque
      for (const sx of [ox + 26, ox + pw - 26]) {
        x.fillStyle = Q.edge; x.beginPath(); x.arc(sx, oy + ph / 2, 7, 0, Math.PI * 2); x.fill();
        x.strokeStyle = Q.plate; x.lineWidth = 2; x.beginPath(); x.moveTo(sx - 4.5, oy + ph / 2 - 2); x.lineTo(sx + 4.5, oy + ph / 2 + 2); x.stroke();
      }
      x.save(); x.beginPath(); x.rect(ox + 44, oy + 9, pw - 88, ph - 18); x.clip();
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

  const props = { sundial, garden, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: sunpath, motion: sunpath,
  };
}
