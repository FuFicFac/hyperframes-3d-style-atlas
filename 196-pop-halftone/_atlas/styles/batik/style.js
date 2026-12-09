// styles/batik/style.js — "Batik": wax first, then dye. The look lives in spec.js; WHAT is drawn and WHEN lives in
// wax-plan.js (a THREE-free planner shared with the SCORE). This file turns the plan into pictures:
//   * the cloth is ONE dense grid mesh with a patched MeshStandardMaterial. The vertex shader maps cloth coordinates to
//     the stretched flat area, the two drapes wrapped over round rails into troughs, the end ripple and the raised wax
//     beads (from a baked wax texture: height + laid time for each wax pass, melted behind the hot bar). The fragment
//     shader does the plain weave, subtractive dye (indigo, brown) from the baked arrival-time field, crackle veins,
//     the translucent glossy wax with its own normals and shade, the wet front and the molten band;
//   * a copper wax pen (cup, curved spout, bamboo handle), a hot iron bar with a glowing underside, the frame (legs,
//     battens with brass tacks, round rails), two enamel troughs with dye that rises, table and wall;
//   * an overlay caption on an indigo plate; the old line rolls up and out as the new one rolls in.
// Props never animate themselves: the scene calls workshop.update(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { woodTexture } from "../../kit/textures.js";
import { clamp, lerp, ease } from "../../kit/time.js";
import { sweepGeometry, rodGeometry } from "../../kit/paths.js";
import * as waxPlan from "./wax-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (h) => new THREE.Color(h);
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/** GLSL shared by the cloth's vertex and fragment shaders */
const CLOTH_GLSL = /* glsl */ `
uniform sampler2D uWax;
uniform float uW, uH, uCY, uR, uSTip, uT, uWaxH1, uWaxH2, uGrow1, uGrow2, uMeltY;
uniform vec3 uRip;
uniform float uRipLen, uRipSig;
float meltLine(float x) { return uMeltY + 0.008 * sin(x * 9.1 + 1.3) + 0.005 * sin(x * 23.7 + 0.4); }
float meltK(vec2 c) { float yl = meltLine(c.x); return 1.0 - smoothstep(yl - 0.042, yl - 0.012, c.y); }
float hotK(vec2 c) { float yl = meltLine(c.x); float d = (c.y - (yl - 0.02)) / 0.016; return exp(-d * d); }
float flatK(vec2 c) { return step(0.0, c.x) * step(c.x, uW); }
/** wax height (m) at cloth point c, time uT: grown in after it is laid, gone behind the melt line */
float waxAt(vec2 c) {
  vec4 w = textureLod(uWax, c / vec2(uW, uH), 0.0);
  float h1 = w.r * smoothstep(w.g, w.g + uGrow1, uT);
  float h2 = w.b * smoothstep(w.a, w.a + uGrow2, uT);
  float m = 1.0 - meltK(c);
  return max(h1 * uWaxH1, h2 * uWaxH2) * m * (1.0 - 0.45 * hotK(c)) * flatK(c);
}
float rippleAt(vec2 c) {
  float d = (c.x - uRip.y) / uRipSig;
  float win = sin(3.14159265 * clamp(c.y / uH, 0.0, 1.0)) * sin(3.14159265 * clamp(c.x / uW, 0.0, 1.0));
  return uRip.x * uRip.z * exp(-d * d) * sin(6.2831853 * (c.x - uRip.y) / uRipLen) * win;
}
/** cloth coords -> object position (flat stretch, drapes over the round rails, ripple); no wax */
vec3 clothPos(vec2 c) {
  float z = 0.5 * uH - c.y;
  float yc = uCY - uR; // rail centre height
  float arc = 1.5707963 * uR;
  if (c.x < 0.0) {
    float s = -c.x;
    if (s < arc) { float th = s / uR; return vec3(-0.5 * uW - (uR + 0.0008) * sin(th), yc + (uR + 0.0008) * cos(th), z); }
    return vec3(-0.5 * uW - uR - 0.0008, yc - (s - arc), z);
  }
  if (c.x > uW) {
    float s = c.x - uW;
    if (s < arc) { float th = s / uR; return vec3(0.5 * uW + (uR + 0.0008) * sin(th), yc + (uR + 0.0008) * cos(th), z); }
    return vec3(0.5 * uW + uR + 0.0008, yc - (s - arc), z);
  }
  return vec3(c.x - 0.5 * uW, uCY + rippleAt(c), z);
}
`;

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const C = spec.cloth, WL = spec.waxLook, DL = spec.dyeLook, FR = spec.frame, TR = spec.trough;
  const shadow = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m; };
  const railY = C.y - C.railR;

  // ---------------------------------------------------------------- table + wall
  function room() {
    const g = new THREE.Group(); g.name = "room";
    const T = spec.table;
    const tex = woodTexture({ ...spec.wood, repeat: [3, 2] });
    tex.anisotropy = 8;
    const tm = materials.table.clone(); tm.map = tex;
    const table = new THREE.Mesh(new THREE.PlaneGeometry(T.w, T.d), tm);
    table.rotation.x = -Math.PI / 2; table.receiveShadow = true; table.name = "table";
    g.add(table);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(T.w * 2, 2.4), materials.wall);
    wall.position.set(0, 1.2, T.wallZ); wall.receiveShadow = true; wall.name = "wall";
    g.add(wall);
    return g;
  }

  // ---------------------------------------------------------------- frame: legs, battens + tacks, round rails
  function frame() {
    const g = new THREE.Group(); g.name = "frame";
    const tex = woodTexture({ size: 512, boards: 1, seed: 61, grainFreq: 12, grainWarp: 1.1, contrast: 0.28, dark: "#a87849", mid: "#bf8f5d", light: "#d4a774", seam: "#a87849" });
    const fm = materials.frame.clone(); fm.map = tex;
    const xL = C.W / 2 + 0.03, zL = C.H / 2 + 0.03, leg = 0.034;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const m = shadow(new THREE.Mesh(new THREE.BoxGeometry(leg, C.y - 0.003, leg), fm));
      m.position.set(sx * xL, (C.y - 0.003) / 2, sz * zL); g.add(m);
    }
    // near/far battens: the cloth's edges lie on them, tacked
    const bw = FR.board, bh = 0.02, bl = C.W + 0.11;
    for (const sz of [-1, 1]) {
      const m = shadow(new THREE.Mesh(new THREE.BoxGeometry(bl, bh, bw), fm));
      m.position.set(0, C.y - 0.0016 - bh / 2, sz * (C.H / 2 + bw / 2 - 0.009)); g.add(m);
    }
    // round rails (left/right) over which the cloth drapes into the troughs
    for (const sx of [-1, 1]) {
      const m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(C.railR, C.railR, C.H + 0.1, 40), fm));
      m.rotation.x = Math.PI / 2; m.position.set(sx * C.W / 2, railY, 0); g.add(m);
    }
    // brass tacks along the near and far edges
    const n = Math.floor(C.W / FR.tackEvery);
    const tg = new THREE.SphereGeometry(FR.tackR, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const tacks = new THREE.InstancedMesh(tg, materials.brass, (n + 1) * 2);
    const M4 = new THREE.Matrix4();
    let k = 0;
    for (const sz of [-1, 1]) for (let i = 0; i <= n; i++) {
      M4.makeScale(1, 0.55, 1).setPosition(-C.W / 2 + (C.W * i) / n, C.y + 0.0004, sz * (C.H / 2 - 0.005));
      tacks.setMatrixAt(k++, M4);
    }
    tacks.castShadow = true; tacks.receiveShadow = true;
    g.add(tacks);
    return g;
  }

  // ---------------------------------------------------------------- troughs (enamel) + dye liquid
  function trough(side) {
    const g = new THREE.Group(); g.name = `trough-${side}`;
    const w = TR.w, h = TR.h, L = C.H - 0.01, t = TR.wall;
    const parts = [
      [[w, t, L], [0, t / 2, 0]],
      [[t, h, L], [-w / 2 + t / 2, h / 2, 0]], [[t, h, L], [w / 2 - t / 2, h / 2, 0]],
      [[w, h, t], [0, h / 2, -L / 2 + t / 2]], [[w, h, t], [0, h / 2, L / 2 - t / 2]],
    ];
    for (const [d, p] of parts) { const m = shadow(new THREE.Mesh(new THREE.BoxGeometry(...d), materials.enamel)); m.position.set(...p); g.add(m); }
    for (const [d, p] of [[[t * 1.4, 0.004, L], [-w / 2 + t / 2, h, 0]], [[t * 1.4, 0.004, L], [w / 2 - t / 2, h, 0]], [[w, 0.004, t * 1.4], [0, h, -L / 2 + t / 2]], [[w, 0.004, t * 1.4], [0, h, L / 2 - t / 2]]]) {
      const m = shadow(new THREE.Mesh(new THREE.BoxGeometry(...d), materials.enamelRim)); m.position.set(...p); g.add(m);
    }
    const lm = new THREE.MeshPhysicalMaterial({ color: side === "indigo" ? TR.indigo : TR.brown, roughness: 0.07, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 });
    const liq = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * t, L - 2 * t), lm);
    liq.rotation.x = -Math.PI / 2; liq.receiveShadow = true; liq.name = `dye-${side}`;
    g.add(liq);
    g.position.set((side === "indigo" ? -1 : 1) * (C.W / 2 + C.railR), 0, 0);
    g.userData.setLevel = (u) => { liq.position.y = lerp(TR.empty, TR.level, u); liq.visible = u > 0.002; };
    g.userData.setLevel(0);
    return g;
  }

  // ---------------------------------------------------------------- the cloth
  function texturesFromPlan(plan) {
    const W = plan.bakeWax();
    const D = plan.bakeDye(W);
    const K = plan.bakeCrackle(W);
    const half = (arr) => { const o = new Uint16Array(arr.length); for (let i = 0; i < arr.length; i++) o[i] = THREE.DataUtils.toHalfFloat(arr[i]); return o; };
    const mk = (data, nx, ny, fmt, type) => {
      const tx = new THREE.DataTexture(data, nx, ny, fmt, type);
      tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.generateMipmaps = false;
      tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping; tx.needsUpdate = true; return tx;
    };
    const wax = mk(half(W.data), W.nx, W.ny, THREE.RGBAFormat, THREE.HalfFloatType);
    const rg = new Float32Array(D.nx * D.ny * 2);
    for (let i = 0; i < D.nx * D.ny; i++) { rg[i * 2] = D.arr1[i]; rg[i * 2 + 1] = D.arr2[i]; }
    const dye = mk(half(rg), D.nx, D.ny, THREE.RGFormat, THREE.HalfFloatType);
    const crk = mk(K.data, K.nx, K.ny, THREE.RedFormat, THREE.UnsignedByteType);
    return { wax, dye, crk, stats: D.stats, waxN: [W.nx, W.ny] };
  }

  function clothGeometry() {
    const x0 = -C.drape, x1 = C.W + C.drape;
    const nx = Math.round((x1 - x0) * C.segPerM), ny = Math.round(C.H * C.segPerM);
    const nv = (nx + 1) * (ny + 1);
    const aC = new Float32Array(nv * 2), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i, cx = x0 + ((x1 - x0) * i) / nx, cy = (C.H * j) / ny;
      aC[k * 2] = cx; aC[k * 2 + 1] = cy;
      pos[k * 3] = clamp(cx, 0, C.W) - C.W / 2; pos[k * 3 + 1] = C.y; pos[k * 3 + 2] = C.H / 2 - cy;
      nor[k * 3 + 1] = 1;
    }
    const idx = new Uint32Array(nx * ny * 6);
    let q = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("aCloth", new THREE.BufferAttribute(aC, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, C.y, 0), 1.2);
    return g;
  }

  function cloth(plan, U) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: DL.dryRough, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\n${CLOTH_GLSL}\nattribute vec2 aCloth;\nvarying vec2 vC;\nvarying vec3 vWN;`)
        .replace("#include <beginnormal_vertex>", `vec2 c0 = aCloth;
  vec3 P0 = clothPos(c0);
  vec3 objectNormal = normalize(cross(clothPos(c0 + vec2(0.0015, 0.0)) - P0, clothPos(c0 + vec2(0.0, 0.0015)) - P0));
  vWN = objectNormal;
  vC = c0;
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`)
        .replace("#include <begin_vertex>", "vec3 transformed = P0 + objectNormal * waxAt(c0);");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
${CLOTH_GLSL}
uniform sampler2D uDye, uCrk;
uniform vec2 uClimb1, uClimb2;
uniform vec3 cCloth, cTint, cScatter, cWaxHot, cHot, absInd, absBrn;
uniform float uTint2;
uniform float uPitch, uWeaveDepth, uWeaveNormal, uWeaveFade, uMottle, uDyeMottle;
uniform float uRamp, uFringe, uTide, uWetRough, uDryRough, uWetDark, uCrack, uDry;
uniform float uCover1, uCover2, uWaxRough, uWaxNormal, uTexel, uShadeLen, uShade, uBarGlow;
uniform vec2 uToLight;
varying vec2 vC;
varying vec3 vWN;
float concAt(float a) { return uFringe * smoothstep(a, a + 0.06, uT) + (1.0 - uFringe) * smoothstep(a + 0.03, a + uRamp, uT); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  float fl = flatK(vC);
  vec2 bUv = clamp(vC / vec2(uW, uH), 0.0, 1.0);
  vec4 wx = textureLod(uWax, bUv, 0.0);
  // ---- weave (plain weave; fades out before it can alias)
  vec2 wp = vC / uPitch;
  vec2 wf = fract(wp), wi = floor(wp);
  float topW = mod(wi.x + wi.y, 2.0);
  float sx = sin(3.14159265 * wf.x), sy = sin(3.14159265 * wf.y);
  float qx = 3.14159265 * cos(3.14159265 * wf.x), qy = 3.14159265 * cos(3.14159265 * wf.y);
  float hw = mix(sy * (0.55 + 0.45 * sx), sx * (0.55 + 0.45 * sy), topW);
  vec2 gw = mix(vec2(sy * 0.45 * qx, qy * (0.55 + 0.45 * sx)), vec2(qx * (0.55 + 0.45 * sy), sx * 0.45 * qy), topW);
  float fwp = max(fwidth(wp.x), fwidth(wp.y));
  float wfade = 1.0 - smoothstep(uWeaveFade, uWeaveFade * 2.2, fwp);
  float mot = 0.5 + 0.25 * sin(vC.x * 37.1 + 2.0 * sin(vC.y * 23.3)) * sin(vC.y * 29.7 + 1.6 * sin(vC.x * 19.1)) + 0.25 * sin(vC.x * 7.3 + vC.y * 5.1);
  vec3 bBase = cCloth * (1.0 - uWeaveDepth * (1.0 - hw) * wfade) * (1.0 + uMottle * (mot - 0.5));
  // ---- dye arrival: the baked field on the flat cloth, the climb up the source drape, the run down the far drape
  vec2 dA = textureLod(uDye, bUv, 0.0).rg;
  float sL = max(-vC.x, 0.0), sR = max(vC.x - uW, 0.0);
  float isL = step(0.00001, -vC.x), isR = step(0.00001, vC.x - uW);
  float aCl = uClimb1.x + (1.0 - sL / uSTip) * (uClimb1.y - uClimb1.x);
  float aCr = uClimb2.x + (1.0 - sR / uSTip) * (uClimb2.y - uClimb2.x);
  float a1 = mix(mix(dA.x, aCl, isL), dA.x + sR * 4.0, isR);
  float a2 = mix(mix(dA.y, aCr, isR), dA.y + sL * 4.0, isL);
  float wob = 0.035 * (1.0 - hw);
  a1 += wob; a2 += wob;
  float res1 = smoothstep(0.02, 0.14, wx.r) * fl;
  float res2 = max(res1, smoothstep(0.02, 0.14, wx.b) * fl);
  float crk = textureLod(uCrk, bUv, 0.0).r * fl;
  float c1 = concAt(a1), c2 = concAt(a2);
  float dm = 1.0 + uDyeMottle * (mot - 0.5) * 2.0;
  float k1 = c1 * ((1.0 - res1) + res1 * crk * uCrack) * dm;
  float k2 = c2 * ((1.0 - res2) + res2 * crk * uCrack) * dm;
  float tide1 = smoothstep(a1, a1 + 0.05, uT) * (1.0 - smoothstep(a1 + 0.08, a1 + 0.3, uT)) * (1.0 - res1);
  float tide2 = smoothstep(a2, a2 + 0.05, uT) * (1.0 - smoothstep(a2 + 0.08, a2 + 0.3, uT)) * (1.0 - res2);
  vec3 dyed = bBase * exp(-(absInd * (k1 + uTide * tide1) + absBrn * (k2 + uTide * tide2)));
  float wet = max(smoothstep(a1, a1 + 0.1, uT) * (1.0 - res1), smoothstep(a2, a2 + 0.1, uT) * (1.0 - res2)) * (1.0 - uDry);
  dyed *= 1.0 - uWetDark * wet;
  // ---- wax: translucent amber over whatever is under it, glossy, raised
  float hNow = waxAt(vC);
  float h1n = wx.r * smoothstep(wx.g, wx.g + uGrow1, uT) * fl, h2n = wx.b * smoothstep(wx.a, wx.a + uGrow2, uT) * fl;
  float mk = 1.0 - meltK(vC);
  float bHot = hotK(vC) * uBarGlow * fl;
  float bCover = max(smoothstep(0.0, 0.3, h1n) * uCover1, smoothstep(0.0, 0.35, h2n) * uCover2) * mk;
  float w2only = step(h1n, h2n * 0.999);
  vec3 tint = mix(cTint, pow(cTint, vec3(uTint2)), w2only);
  vec3 waxC = dyed * tint + cScatter * mix(1.0, 1.7, w2only);
  waxC = mix(waxC, dyed * 0.6 + cWaxHot * 0.5, bHot * 0.85);
  // contact bShade beside the beads, on the side away from the light
  float hs = max(waxAt(vC + uToLight * uShadeLen), waxAt(vC + uToLight * uShadeLen * 2.0));
  float bShade = uShade * smoothstep(0.0, uWaxH1 * 0.8, hs - hNow) * (1.0 - bCover);
  vec3 cc = mix(dyed, waxC, bCover) * (1.0 - bShade);
  diffuseColor.rgb = cc;`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
  roughnessFactor = mix(mix(uDryRough, uWetRough, wet), uWaxRough, bCover);
  roughnessFactor = mix(roughnessFactor, 0.07, clamp(bHot * bCover * 1.5, 0.0, 1.0));`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  float bE = uTexel;
  float gx = (waxAt(vC + vec2(bE, 0.0)) - waxAt(vC - vec2(bE, 0.0))) / (2.0 * bE);
  float gy = (waxAt(vC + vec2(0.0, bE)) - waxAt(vC - vec2(0.0, bE))) / (2.0 * bE);
  vec2 bG = vec2(gx, gy) * uWaxNormal + gw * (uWeaveNormal * wfade * (1.0 - bCover) * fl);
  vec3 nW = normalize(normalize(vWN) - bG.x * vec3(1.0, 0.0, 0.0) + bG.y * vec3(0.0, 0.0, 1.0));
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  totalEmissiveRadiance += cHot * bHot * (0.35 + 1.2 * bCover);`);
    };
    mat.customProgramCacheKey = () => "batik-cloth";
    const m = new THREE.Mesh(clothGeometry(), mat);
    m.receiveShadow = true;
    m.castShadow = false;
    m.frustumCulled = false;
    m.name = "cloth";
    return m;
  }

  // ---------------------------------------------------------------- copper wax pen (spout tip at the origin)
  function pen() {
    const Pn = spec.pen;
    const root = new THREE.Group(); root.name = "pen";
    const body = new THREE.Group(); root.add(body);
    // local frame: +x points from the cup to the tip; the cup sits back (-x) and up
    const cupC = [-Pn.spout * 0.78, Pn.spout * 0.92, 0];
    const spoutPts = [];
    for (let k = 0; k <= 16; k++) {
      const u = k / 16;
      // tip (0,0,0) -> up and back to the cup's lower front wall
      const a = [0, 0.0012, 0], c = [cupC[0] + Pn.cupR * 0.75, cupC[1] - Pn.cupH * 0.3, 0], b = [0.002, c[1] * 0.75, 0];
      const v = 1 - u;
      spoutPts.push([v * v * a[0] + 2 * v * u * b[0] + u * u * c[0], v * v * a[1] + 2 * v * u * b[1] + u * u * c[1], 0]);
    }
    body.add(shadow(new THREE.Mesh(sweepGeometry(spoutPts, Pn.spoutR, 12), materials.copper)));
    const nib = shadow(new THREE.Mesh(new THREE.SphereGeometry(Pn.spoutR * 1.05, 12, 8), materials.copper));
    nib.position.set(0, 0.0012, 0); body.add(nib);
    // cup: open copper cylinder (tilted a little forward), a bottom, molten wax inside
    const cup = new THREE.Group(); cup.position.set(...cupC); cup.rotation.z = -0.18; body.add(cup);
    const wallM = materials.copper.clone(); wallM.side = THREE.DoubleSide;
    cup.add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(Pn.cupR, Pn.cupR * 0.86, Pn.cupH, 40, 1, true), wallM)));
    const bottom = shadow(new THREE.Mesh(new THREE.CircleGeometry(Pn.cupR * 0.86, 40), materials.copper));
    bottom.rotation.x = Math.PI / 2; bottom.position.y = -Pn.cupH / 2; cup.add(bottom);
    const rim = shadow(new THREE.Mesh(new THREE.TorusGeometry(Pn.cupR, 0.0011, 8, 48), materials.copper));
    rim.rotation.x = Math.PI / 2; rim.position.y = Pn.cupH / 2; cup.add(rim);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(Pn.cupR * 0.95, 40), materials.waxPool);
    pool.rotation.x = -Math.PI / 2; pool.position.y = Pn.cupH * 0.22; cup.add(pool);
    // bamboo handle from the cup's back wall, rising away
    const hd = [-Math.cos(Pn.tilt), Math.sin(Pn.tilt), 0];
    const h0 = [cupC[0] - Pn.cupR * 0.9, cupC[1] + Pn.cupH * 0.05, 0];
    const h1 = [h0[0] + hd[0] * Pn.handleLen, h0[1] + hd[1] * Pn.handleLen, 0];
    body.add(shadow(new THREE.Mesh(rodGeometry(h0, h1, Pn.handleR, 18), materials.bamboo)));
    for (const f of [0.32, 0.68]) {
      const ring = shadow(new THREE.Mesh(new THREE.TorusGeometry(Pn.handleR * 1.04, Pn.handleR * 0.22, 8, 24), materials.bamboo));
      ring.position.set(lerp(h0[0], h1[0], f), lerp(h0[1], h1[1], f), 0);
      ring.rotation.y = Math.PI / 2; ring.rotation.x = 0; ring.rotation.z = 0;
      ring.lookAt(ring.position.clone().add(v3(hd)));
      body.add(ring);
    }
    const cap = shadow(new THREE.Mesh(new THREE.SphereGeometry(Pn.handleR * 1.02, 16, 10), materials.bamboo));
    cap.position.set(...h1); body.add(cap);
    // ferrule where the handle meets the cup
    body.add(shadow(new THREE.Mesh(rodGeometry([h0[0] + hd[0] * 0.004, h0[1] + hd[1] * 0.004, 0], [h0[0] + hd[0] * 0.02, h0[1] + hd[1] * 0.02, 0], Pn.handleR * 1.18, 18), materials.copper)));
    root.rotation.y = Pn.yaw;
    return root;
  }

  // ---------------------------------------------------------------- hot bar (spans the cloth, glowing underside)
  function heatBar() {
    const B = spec.bar;
    const g = new THREE.Group(); g.name = "bar";
    const iron = shadow(new THREE.Mesh(new THREE.BoxGeometry(B.len, B.h, B.w), materials.iron));
    iron.position.y = B.h / 2 + 0.003; g.add(iron);
    const glowM = new THREE.MeshStandardMaterial({ color: "#3a1a0a", emissive: col(B.glow), emissiveIntensity: B.glowStrength, roughness: 0.5 });
    const glow = new THREE.Mesh(new THREE.BoxGeometry(B.len * 0.985, 0.004, B.w * 0.8), glowM);
    glow.position.y = 0.002; g.add(glow);
    for (const sx of [-1, 1]) {
      const kt = woodTexture({ size: 128, boards: 1, seed: 9, grainFreq: 6, contrast: 0.3, dark: "#3a2418", mid: "#4a2e1e", light: "#5a3a26", seam: "#3a2418" });
      const km = materials.frame.clone(); km.map = kt;
      const knob = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.05, 24), km));
      knob.position.set(sx * (B.len / 2 - 0.03), B.h + 0.028, 0); g.add(knob);
    }
    g.userData.glow = glowM;
    return g;
  }

  // ---------------------------------------------------------------- overlay caption
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 24;
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      x.font = `${Q.weight} ${Math.round(Q.cap * 1.42)}px ${Q.font}`;
      const pad = Math.round(Q.cap * 0.62), bar = 12;
      const wOf = (s) => (s ? Math.round(x.measureText(s).width) : 0);
      const e = st.u, tw = Math.round(lerp(wOf(st.a), wOf(st.b), e));
      const pw = Math.min(W - 14, bar + pad + tw + pad), ph = Q.h, ox = 4, oy = 4;
      x.fillStyle = Q.shadow; x.beginPath(); x.roundRect(ox + 3, oy + 6, pw, ph, 8); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 8); x.fill();
      x.fillStyle = Q.accent; x.beginPath(); x.roundRect(ox, oy, bar, ph, [8, 0, 0, 8]); x.fill();
      // a row of small resist dots along the top and bottom of the plate
      x.fillStyle = Q.dots; x.globalAlpha = 0.55;
      for (let px = ox + bar + 14; px < ox + pw - 10; px += 16) {
        x.beginPath(); x.arc(px, oy + 8, 2.2, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.arc(px + 8, oy + ph - 8, 2.2, 0, Math.PI * 2); x.fill();
      }
      x.globalAlpha = 1;
      x.save();
      x.beginPath(); x.rect(ox + bar, oy + 14, pw - bar - 3, ph - 28); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const cy = oy + Math.round(ph / 2) + 2, tx = ox + bar + pad;
      if (st.a && e < 1) x.fillText(st.a, tx, cy - Math.round(e * ph));
      if (st.b) x.fillText(st.b, tx, cy + Math.round((1 - e) * ph));
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (a, b, u) => {
      const q = Math.round(clamp(u) * 48) / 48;
      mesh.userData.set(q >= 1 ? { a: "", b, u: 1 } : { a, b, u: +ease.inOutCubic(q).toFixed(4) });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  // ---------------------------------------------------------------- everything, from one plan
  function workshop(plan) {
    const group = new THREE.Group(); group.name = "batik";
    group.add(room());
    group.add(frame());
    const tL = trough("indigo"), tR = trough("brown");
    group.add(tL, tR);
    const tex = texturesFromPlan(plan);
    const T = plan.cfg.times;
    const kl = spec.lights.find((l) => l.id === "key").position;
    const toL = new THREE.Vector2(kl[0], -kl[2]).normalize(); // toward the light, in cloth coords (y = -world z)
    const sTip = C.drape;
    const U = {
      uWax: { value: tex.wax }, uDye: { value: tex.dye }, uCrk: { value: tex.crk },
      uW: { value: C.W }, uH: { value: C.H }, uCY: { value: C.y }, uR: { value: C.railR }, uSTip: { value: sTip },
      uT: { value: 0 }, uWaxH1: { value: WL.height1 }, uWaxH2: { value: WL.height2 }, uGrow1: { value: WL.grow }, uGrow2: { value: WL.grow2 },
      uMeltY: { value: -1 }, uRip: { value: new THREE.Vector3(0, -1, plan.cfg.rippleAmp) }, uRipLen: { value: plan.cfg.rippleLen }, uRipSig: { value: plan.cfg.rippleSig },
      uClimb1: { value: new THREE.Vector2(...T.dye1.climb) }, uClimb2: { value: new THREE.Vector2(...T.dye2.climb) },
      cCloth: { value: col(C.color) }, cTint: { value: new THREE.Vector3(...WL.tint) }, cScatter: { value: new THREE.Vector3(...WL.scatter) }, uTint2: { value: WL.tint2 }, cWaxHot: { value: col(WL.hot) }, cHot: { value: col(spec.bar.heat) },
      absInd: { value: new THREE.Vector3(...DL.absIndigo) }, absBrn: { value: new THREE.Vector3(...DL.absBrown) },
      uPitch: { value: C.weave.pitch }, uWeaveDepth: { value: C.weave.depth }, uWeaveNormal: { value: C.weave.normal }, uWeaveFade: { value: C.weave.fadePx },
      uMottle: { value: C.mottle }, uDyeMottle: { value: DL.mottle },
      uRamp: { value: DL.ramp }, uFringe: { value: DL.fringe }, uTide: { value: DL.tide }, uWetRough: { value: DL.wetRough }, uDryRough: { value: DL.dryRough },
      uWetDark: { value: DL.wetDark }, uCrack: { value: DL.crack }, uDry: { value: 0 },
      uCover1: { value: WL.cover }, uCover2: { value: WL.cover2 }, uWaxRough: { value: WL.rough }, uWaxNormal: { value: WL.normalGain },
      uTexel: { value: C.W / tex.waxN[0] }, uShadeLen: { value: WL.shadeLen }, uShade: { value: WL.shade }, uToLight: { value: toL }, uBarGlow: { value: 0 },
    };
    const cl = cloth(plan, U);
    group.add(cl);
    const pn = pen(); group.add(pn);
    const bar = heatBar(); group.add(bar);
    stage.scene.add(group);

    function update(t) {
      U.uT.value = t;
      U.uMeltY.value = plan.meltY(t);
      const rp = plan.ripple(t);
      U.uRip.value.set(rp.on, rp.x, plan.cfg.rippleAmp);
      U.uDry.value = clamp((t - T.bar.in[0]) / (T.bar.sweep[1] - T.bar.in[0]));
      tL.userData.setLevel(plan.troughLevel("indigo", t));
      tR.userData.setLevel(plan.troughLevel("brown", t));
      // pen
      const p = plan.penAt(t);
      pn.visible = p.visible;
      pn.position.set(p.x - C.W / 2, C.y + WL.height1 * 0.75 + p.lift, C.H / 2 - p.y);
      // bar
      const b = plan.barAt(t);
      bar.visible = b.visible;
      bar.position.set(0, C.y + spec.bar.lift + b.rise, C.H / 2 - b.y);
      bar.userData.glow.emissiveIntensity = spec.bar.glowStrength * (0.25 + 0.75 * b.glow);
      U.uBarGlow.value = b.visible ? b.glow : 0;
    }
    return { group, cloth: cl, pen: pn, bar, troughs: [tL, tR], uniforms: U, stats: tex.stats, update };
  }

  const props = { room, frame, trough, cloth, pen, heatBar, caption, workshop };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: waxPlan, motion: waxPlan,
  };
}
