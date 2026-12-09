// styles/fresco/style.js — "Fresco": paint before it dries. The look lives in spec.js; WHAT is painted, where the
// day-patches, trowel rows and brush strokes go and WHEN, live in patch-plan.js (a THREE-free planner shared with SCORE).
// This file turns the plan into pictures:
//   * a rough stone wall: one displaced plane (stone pillows, recessed mortar, baked once from a seeded course layout)
//     on a box for thickness, and a floor;
//   * the plaster: ONE dense plane over the painted area whose patched MeshStandardMaterial reads four baked tables
//     (trowel / paint / sinopia arrival times, per-texel dry time, seam distance, pigment colour + brush streak) and
//     sets height, colour, roughness and normal from t alone: coarse coat -> red sketch -> smooth wet layer (darker,
//     glossy, a raised edge) -> pigment (deep and dark while wet) -> dry (pale, matte, chalky), edges drying first;
//   * a plasterer's trowel and a broad flat brush that move on their own (poses from the plan);
//   * an overlay caption whose old line rolls up and out as the new one rolls in.
// Props never animate themselves: the scene calls fresco.update(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { noiseTexture } from "../../kit/textures.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { valueNoise2 } from "../../kit/noise.js";
import { rng, clamp, lerp, ease } from "../../kit/time.js";
import * as plan from "./patch-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (h) => new THREE.Color(h);
const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

/** a linear-filtered DataTexture (no mipmaps) */
function dataTex(data, w, h, type, srgb = false) {
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, type);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
function halfTex(f32, w, h) {
  const half = new Uint16Array(f32.length);
  for (let i = 0; i < f32.length; i++) half[i] = THREE.DataUtils.toHalfFloat(f32[i]);
  return dataTex(half, w, h, THREE.HalfFloatType);
}

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const PL = spec.plaster, WL = spec.wall, ST = spec.stone;
  const shadow = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m; };
  const surfZ = PL.z0 + PL.arr + PL.int; // top of a finished patch

  // ---------------------------------------------------------------- stone wall (displaced plane + box + floor)
  function stoneTexture() {
    const nx = WL.bakeX, ny = WL.bakeY, W = WL.w, H = WL.h, X0 = -W / 2, Y0 = WL.cy - H / 2;
    const R = rng(ST.seed);
    const courses = [];
    for (let y = Y0 - R.range(0, 0.1); y < Y0 + H;) {
      const h = R.range(ST.course[0], ST.course[1]), stones = [];
      for (let x = X0 - R.range(0.05, 0.35); x < X0 + W;) { const L = R.range(ST.len[0], ST.len[1]); stones.push([x, x + L, R.next(), R.int(0, ST.tones.length - 1)]); x += L; }
      courses.push([y, y + h, stones]); y += h;
    }
    const tones = ST.tones.map((c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
    const mo = [parseInt(ST.mortar.slice(1, 3), 16), parseInt(ST.mortar.slice(3, 5), 16), parseInt(ST.mortar.slice(5, 7), 16)];
    const data = new Uint8Array(nx * ny * 4), hMin = -0.006, hMax = 0.034, jh = ST.joint / 2;
    let ci = 0;
    for (let j = 0; j < ny; j++) {
      const y = Y0 + ((j + 0.5) / ny) * H;
      while (ci < courses.length - 1 && y > courses[ci][1]) ci++;
      const [cy0, cy1, stones] = courses[ci];
      let si = 0;
      for (let i = 0; i < nx; i++) {
        const x = X0 + ((i + 0.5) / nx) * W;
        while (si < stones.length - 1 && x > stones[si][1]) si++;
        const s = stones[si];
        const dEdge = Math.min(x - s[0], s[1] - x, y - cy0, cy1 - y) - jh + 0.012 * (valueNoise2(x * 22, y * 22, 7) - 0.5) + 0.005 * (valueNoise2(x * 90, y * 90, 8) - 0.5);
        const n1 = valueNoise2(x * 14, y * 14, 11), n2 = valueNoise2(x * 60, y * 60, 12), n3 = valueNoise2(x * 160, y * 160, 13);
        let h, c;
        if (dEdge < 0) {
          h = -0.006 + 0.002 * n2;
          const m = 0.8 + 0.12 * n2 + 0.1 * n3;
          c = [mo[0] * m, mo[1] * m, mo[2] * m];
        } else {
          // a dressed stone: a chamfered edge, a flat-ish face with tool marks and pits
          const face = ST.pillow * (0.7 + 0.3 * s[2]) * sstep(0, 0.018, dEdge) + ST.rough * (0.5 * n1 + 0.3 * n2 + 0.2 * n3 - 0.5);
          h = face - (n3 > 0.82 ? 0.002 * (n3 - 0.82) / 0.18 : 0);
          const t = tones[s[3]], m = 0.86 + 0.16 * n1 + 0.06 * n2 + 0.06 * n3;
          c = [t[0] * m, t[1] * m, t[2] * m];
        }
        const o = (j * nx + i) * 4;
        data[o] = clamp(Math.round(c[0]), 0, 255); data[o + 1] = clamp(Math.round(c[1]), 0, 255); data[o + 2] = clamp(Math.round(c[2]), 0, 255);
        data[o + 3] = Math.round(255 * clamp((h - hMin) / (hMax - hMin)));
      }
    }
    const tex = dataTex(data, nx, ny, THREE.UnsignedByteType, true);
    tex.userData = { hMin, hMax };
    return tex;
  }
  function stoneWall() {
    const g = new THREE.Group(); g.name = "stoneWall";
    const tex = stoneTexture();
    const U = { tStone: { value: tex }, hMin: { value: tex.userData.hMin }, hMax: { value: tex.userData.hMax }, uTexel: { value: new THREE.Vector2(1 / WL.bakeX, 1 / WL.bakeY) }, uSize: { value: new THREE.Vector2(WL.w, WL.h) } };
    const HG = /* glsl */ `
uniform sampler2D tStone; uniform float hMin, hMax; uniform vec2 uTexel, uSize;
float stoneH(vec2 uv) { return mix(hMin, hMax, textureLod(tStone, uv, 0.0).a); }`;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\n${HG}\nvarying vec2 vSUv;`)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vSUv = uv;\n  transformed.z += stoneH(uv);");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${HG}\nvarying vec2 vSUv;`)
        .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb *= textureLod(tStone, vSUv, 0.0).rgb;")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  float sx = (stoneH(vSUv + vec2(uTexel.x, 0.0)) - stoneH(vSUv - vec2(uTexel.x, 0.0))) / (2.0 * uTexel.x * uSize.x);
  float sy = (stoneH(vSUv + vec2(0.0, uTexel.y)) - stoneH(vSUv - vec2(0.0, uTexel.y))) / (2.0 * uTexel.y * uSize.y);
  normal = normalize((viewMatrix * vec4(normalize(vec3(-sx, -sy, 1.0)), 0.0)).xyz);`);
    };
    mat.customProgramCacheKey = () => "fresco-stone";
    const geo = new THREE.PlaneGeometry(WL.w, WL.h, WL.segX, WL.segY);
    const face = shadow(new THREE.Mesh(geo, mat));
    face.position.y = WL.cy;
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    dm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n${HG}`).replace("#include <begin_vertex>", "#include <begin_vertex>\n  transformed.z += stoneH(uv);");
    };
    dm.customProgramCacheKey = () => "fresco-stone-depth";
    face.customDepthMaterial = dm;
    face.name = "stones";
    g.add(face);
    const box = shadow(new THREE.Mesh(new THREE.BoxGeometry(WL.w, WL.h, WL.thick), materials.wallSide));
    box.position.set(0, WL.cy, -0.01 - WL.thick / 2);
    g.add(box);
    const fm = materials.floor.clone();
    fm.color.set(0xffffff);
    fm.map = noiseTexture({ size: 256, scale: 10, octaves: 4, seed: 23, colorA: "#a9977c", colorB: "#c9b89c", contrast: 1.1, repeat: [6, 4] });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), fm);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, WL.floorY, 2.5 - WL.thick);
    floor.receiveShadow = true;
    g.add(floor);
    return g;
  }

  // ---------------------------------------------------------------- the plaster (rough coat, sketch, patches, paint)
  const PLASTER_GLSL = /* glsl */ `
uniform sampler2D tT, tD, tS, tN, tC;
uniform float uT, hArr, hDrop, hInt, hSand, seamK, seamW, aSoft;
uniform vec2 uNRep;
float fHeight(vec2 uv) {
  vec4 T = textureLod(tT, uv, 0.0);
  vec4 Dq = textureLod(tD, uv, 0.0);
  float sg = Dq.g;
  float taper = textureLod(tS, uv, 0.0).r;
  float sand = textureLod(tN, uv * uNRep, 0.0).r;
  float base = (hArr + hDrop) * taper - hDrop;
  float a = smoothstep(T.r, T.r + aSoft, uT);
  // the edge ramps down to the rough coat while the neighbour patch is bare, and keeps only a faint groove once it is laid
  float aN = smoothstep(Dq.b, Dq.b + aSoft, uT);
  float sh = mix(seamK * aN, 1.0, smoothstep(0.0, seamW, sg));
  return base + mix(hSand * (sand - 0.5) * 2.0 * taper, hInt * sh, a);
}`;
  function plaster(planObj, o = {}) {
    const nx = PL.bakeX, ny = PL.bakeY;
    const pig = spec.pigments;
    const colors = [...plan.REGION_NAMES.map((n) => pig[n]), pig.skyTop, pig.skyHorizon];
    const B = planObj.bake(nx, ny, colors);
    const [X0, Y0, Wd, Hd] = B.domain;
    const tT = halfTex(B.T, nx, ny), tD = halfTex(B.D, nx, ny);
    const tC = dataTex(B.C, nx, ny, THREE.UnsignedByteType, true);
    const tS = dataTex(B.S, nx, ny, THREE.UnsignedByteType);
    // tileable grain: R sand, G wet ripple, B mottle
    const NN = 256, nd = new Uint8Array(NN * NN * 4);
    for (let j = 0; j < NN; j++) for (let i = 0; i < NN; i++) {
      const u = i / NN, v = j / NN, k = (j * NN + i) * 4;
      nd[k] = 255 * (0.55 * valueNoise2(u * 64, v * 64, 91, 64) + 0.45 * valueNoise2(u * 128, v * 128, 92, 128));
      nd[k + 1] = 255 * (0.6 * valueNoise2(u * 16, v * 16, 93, 16) + 0.4 * valueNoise2(u * 40, v * 40, 94, 40));
      nd[k + 2] = 255 * valueNoise2(u * 8, v * 8, 95, 8);
      nd[k + 3] = 255;
    }
    const tN = dataTex(nd, NN, NN, THREE.UnsignedByteType);
    tN.wrapS = tN.wrapT = THREE.RepeatWrapping;
    const nRep = new THREE.Vector2(Wd / 0.16, Hd / 0.16); // one noise tile per 16 cm
    const U = {
      tT: { value: tT }, tD: { value: tD }, tS: { value: tS }, tN: { value: tN }, tC: { value: tC },
      uT: { value: 0 }, hArr: { value: PL.arr }, hDrop: { value: PL.drop }, hInt: { value: PL.int }, hSand: { value: PL.sand },
      seamK: { value: PL.seamK }, seamW: { value: PL.seamW }, aSoft: { value: PL.soft }, uNRep: { value: nRep },
      uTexel: { value: new THREE.Vector2(1 / nx, 1 / ny) }, uSize: { value: new THREE.Vector2(Wd, Hd) },
      cArr: { value: col(P.arriccio) }, cSin: { value: col(P.sinopia) }, cPlWet: { value: col(P.plasterWet) }, cPlDry: { value: col(P.plasterDry) },
      preDry: { value: planObj.cfg.preDry }, preK: { value: planObj.cfg.preK }, dryLen: { value: planObj.cfg.dryLen },
      wetSat: { value: PL.wetSat }, wetDark: { value: PL.wetDark }, chalk: { value: PL.chalk }, freshTau: { value: PL.freshTau }, freshDark: { value: PL.freshDark },
      rArr: { value: PL.roughArr }, rWet: { value: PL.roughWet }, rDry: { value: PL.roughDry }, rPWet: { value: PL.roughPaintWet }, rPDry: { value: PL.roughPaintDry },
      edgeGloss: { value: PL.edgeGloss }, hRipple: { value: PL.wetRipple }, sinK: { value: PL.sinopiaK },
    };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\n${PLASTER_GLSL}\nvarying vec2 vPUv;`)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vPUv = uv;\n  transformed.z += fHeight(uv);");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${PLASTER_GLSL}
varying vec2 vPUv;
uniform vec2 uTexel, uSize;
uniform vec3 cArr, cSin, cPlWet, cPlDry;
uniform float preDry, preK, dryLen, wetSat, wetDark, chalk, freshTau, freshDark, rArr, rWet, rDry, rPWet, rPDry, edgeGloss, hRipple, sinK;
float wetness(float dT) {
  float pre = smoothstep(dT - preDry, dT, uT);
  return (1.0 - preK * pre) * (1.0 - smoothstep(dT, dT + dryLen, uT));
}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  vec4 T = textureLod(tT, vPUv, 0.0);
  vec4 Dd = textureLod(tD, vPUv, 0.0);
  vec4 C = textureLod(tC, vPUv, 0.0);
  vec4 N = textureLod(tN, vPUv * uNRep, 0.0);
  float a = smoothstep(T.r, T.r + aSoft, uT);
  float wet = wetness(Dd.r);
  float p = smoothstep(T.g, T.g + aSoft, uT) * a;
  float sinA = T.a * smoothstep(T.b, T.b + 0.04, uT) * (1.0 - a);
  vec3 arr = cArr * (0.8 + 0.4 * N.r) * (0.93 + 0.14 * N.b);
  arr = mix(arr, cSin * (0.88 + 0.24 * N.r), sinA * sinK);
  vec3 pl = mix(cPlDry * (0.975 + 0.05 * N.b), cPlWet * (0.94 + 0.12 * N.b), wet);
  float streak = C.a - 0.5;
  float fresh = exp(-max(uT - T.g, 0.0) / freshTau) * step(T.g, uT);
  vec3 dryC = mix(C.rgb, cPlDry, chalk) * (1.0 + 0.06 * streak) * (0.965 + 0.07 * N.r) * (0.95 + 0.1 * N.b);
  float lum = dot(C.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 wetC = max(mix(vec3(lum), C.rgb, wetSat), vec3(0.0)) * wetDark * (1.0 + 0.22 * streak) * (1.0 - freshDark * fresh);
  vec3 pig = mix(dryC, wetC, wet);
  vec3 fc = mix(mix(arr, pl, a), pig, p);
  diffuseColor.rgb = fc;
  float edge = 1.0 - smoothstep(0.0, 0.02, Dd.g);
  float rPl = mix(rDry, rWet * (1.0 - edgeGloss * edge), wet);
  float rPa = mix(rPDry, rPWet * (1.0 - edgeGloss * edge), wet) - 0.04 * fresh * wet;
  float fRough = mix(mix(rArr, rPl, a), rPa, p);`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = clamp(fRough, 0.05, 1.0);")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  float hx = (fHeight(vPUv + vec2(uTexel.x, 0.0)) - fHeight(vPUv - vec2(uTexel.x, 0.0))) / (2.0 * uTexel.x * uSize.x);
  float hy = (fHeight(vPUv + vec2(0.0, uTexel.y)) - fHeight(vPUv - vec2(0.0, uTexel.y))) / (2.0 * uTexel.y * uSize.y);
  vec2 rs = vec2(1.0 / 256.0) / uNRep;
  float rx = (textureLod(tN, (vPUv + vec2(rs.x, 0.0)) * uNRep, 0.0).g - textureLod(tN, (vPUv - vec2(rs.x, 0.0)) * uNRep, 0.0).g) / (2.0 * rs.x * uSize.x);
  float ry = (textureLod(tN, (vPUv + vec2(0.0, rs.y)) * uNRep, 0.0).g - textureLod(tN, (vPUv - vec2(0.0, rs.y)) * uNRep, 0.0).g) / (2.0 * rs.y * uSize.y);
  float rip = hRipple * a * wet;
  normal = normalize((viewMatrix * vec4(normalize(vec3(-hx - rip * rx, -hy - rip * ry, 1.0)), 0.0)).xyz);`);
    };
    mat.customProgramCacheKey = () => "fresco-plaster";
    const geo = new THREE.PlaneGeometry(Wd, Hd, PL.segX, PL.segY);
    const m = shadow(new THREE.Mesh(geo, mat));
    m.position.set(X0 + Wd / 2, Y0 + Hd / 2, PL.z0);
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    dm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n${PLASTER_GLSL}`).replace("#include <begin_vertex>", "#include <begin_vertex>\n  transformed.z += fHeight(uv);");
    };
    dm.customProgramCacheKey = () => "fresco-plaster-depth";
    m.customDepthMaterial = dm;
    m.frustumCulled = false;
    m.name = "plaster";
    m.userData.uniforms = U;
    m.userData.bake = B;
    return m;
  }

  // ---------------------------------------------------------------- trowel: blade centre at the origin, blade face on z = 0
  function trowel() {
    const T = spec.trowel;
    const root = new THREE.Group(); root.name = "trowel";
    const tilt = new THREE.Group(); root.add(tilt);
    const [bw, bh, bt] = T.blade, r = T.radius;
    const sh = new THREE.Shape();
    sh.moveTo(-bw / 2 + r, -bh / 2); sh.lineTo(bw / 2 - r, -bh / 2); sh.quadraticCurveTo(bw / 2, -bh / 2, bw / 2, -bh / 2 + r);
    sh.lineTo(bw / 2, bh / 2 - r); sh.quadraticCurveTo(bw / 2, bh / 2, bw / 2 - r, bh / 2); sh.lineTo(-bw / 2 + r, bh / 2);
    sh.quadraticCurveTo(-bw / 2, bh / 2, -bw / 2, bh / 2 - r); sh.lineTo(-bw / 2, -bh / 2 + r); sh.quadraticCurveTo(-bw / 2, -bh / 2, -bw / 2 + r, -bh / 2);
    const blade = shadow(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: bt, bevelEnabled: false, curveSegments: 6 }), materials.steel));
    tilt.add(blade);
    const bar = shadow(new THREE.Mesh(new THREE.BoxGeometry(bw * 0.55, 0.016, 0.004), materials.alu));
    bar.position.set(-bw * 0.08, 0, bt + 0.002); tilt.add(bar);
    const postG = new THREE.CylinderGeometry(0.0055, 0.0065, T.handleOff, 14); postG.rotateX(Math.PI / 2);
    const post = shadow(new THREE.Mesh(postG, materials.alu));
    post.position.set(-bw * 0.3, 0, bt + T.handleOff / 2); tilt.add(post);
    const prof = [];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20, rr = T.handleR * (0.78 + 0.22 * Math.sin(Math.PI * u)) * (u < 0.06 ? Math.sqrt(u / 0.06) : u > 0.94 ? Math.sqrt((1 - u) / 0.06) : 1);
      prof.push(new THREE.Vector2(Math.max(0.0008, rr), u * T.handleLen));
    }
    const hg = new THREE.LatheGeometry(prof, 24); hg.rotateZ(-Math.PI / 2); hg.translate(-T.handleLen / 2 - bw * 0.1, 0, bt + T.handleOff);
    tilt.add(shadow(new THREE.Mesh(hg, materials.wood)));
    root.userData.tilt = tilt;
    return root;
  }

  // ---------------------------------------------------------------- brush: bristle tip at the origin, handle along +Y
  function brush() {
    const Bs = spec.brush;
    const root = new THREE.Group(); root.name = "brush";
    const [hw, hl, ht] = Bs.head;
    const tipMat = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.25, metalness: 0 });
    const tip = shadow(new THREE.Mesh(new RoundedBoxGeometry(hw, hl * 0.38, ht, 2, 0.003), tipMat));
    tip.position.y = hl * 0.19; root.add(tip);
    const up = shadow(new THREE.Mesh(new RoundedBoxGeometry(hw * 1.0, hl * 0.64, ht * 1.05, 2, 0.003), materials.bristle));
    up.position.y = hl * 0.38 + hl * 0.3; root.add(up);
    const [fw, fl, ft] = Bs.ferrule;
    const fer = shadow(new THREE.Mesh(new RoundedBoxGeometry(fw, fl, ft, 2, 0.004), materials.tin));
    fer.position.y = hl + fl / 2 - 0.004; root.add(fer);
    const prof = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24, rr = Bs.handleR * (u < 0.25 ? 0.85 + 0.6 * u : 1 - 0.45 * (u - 0.25)) * (u > 0.96 ? Math.sqrt((1 - u) / 0.04) : 1);
      prof.push(new THREE.Vector2(Math.max(0.0008, rr), u * Bs.handleLen));
    }
    const hg = new THREE.LatheGeometry(prof, 20); hg.translate(0, hl + fl - 0.006, 0);
    root.add(shadow(new THREE.Mesh(hg, materials.handleRed)));
    root.userData.tipMat = tipMat;
    return root;
  }

  // ---------------------------------------------------------------- overlay caption: one plate; old line rolls out up, new rolls in
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 24;
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      x.font = `${Q.weight} ${Math.round(Q.cap * 1.42)}px ${Q.font}`;
      const pad = Math.round(Q.cap * 0.62), bar = 10;
      const wOf = (s) => (s ? Math.round(x.measureText(s).width) : 0);
      const wa = wOf(st.a), wb = wOf(st.b), e = st.u;
      const tw = Math.round(lerp(wa, wb, e));
      const pw = Math.min(W - 14, bar + pad + tw + pad), ph = Q.h, ox = 4, oy = 4;
      x.fillStyle = Q.shadow; x.beginPath(); x.roundRect(ox + 3, oy + 6, pw, ph, 8); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 8); x.fill();
      x.fillStyle = Q.accent; x.beginPath(); x.roundRect(ox, oy, bar, ph, [8, 0, 0, 8]); x.fill();
      x.save();
      x.beginPath(); x.rect(ox + bar, oy + 3, pw - bar - 3, ph - 6); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const cy = oy + Math.round(ph / 2) + 2, tx = ox + bar + pad;
      if (st.a && e < 1) x.fillText(st.a, tx, cy - Math.round(e * ph));
      if (st.b) x.fillText(st.b, tx, cy + Math.round((1 - e) * ph));
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    /** show(prev, text, u): u = 0 shows prev, 1 shows text; in between prev rolls up and out while text rolls in */
    mesh.userData.show = (a, b, u) => {
      const q = Math.round(clamp(u) * 48) / 48;
      mesh.userData.set(q >= 1 ? { a: "", b, u: 1 } : { a, b, u: +ease.inOutCubic(q).toFixed(4) });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  // ---------------------------------------------------------------- everything, from one plan
  /** frescoWall(planObj) -> { group, plaster, trowel, brush, uniforms, update(t) }. Adds itself to the scene. */
  function frescoWall(planObj) {
    const group = new THREE.Group(); group.name = "fresco";
    group.add(stoneWall());
    const pl = plaster(planObj); group.add(pl);
    const tr = trowel(); group.add(tr);
    const br = brush(); group.add(br);
    stage.scene.add(group);
    const U = pl.userData.uniforms;
    // wet pigment colour per region for the brush tip (linear, same formula as the shader)
    const tipCols = plan.REGION_NAMES.map((n) => {
      const c = col(spec.pigments[n]), l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, f = (v) => Math.max(0, l + (v - l) * PL.wetSat) * PL.wetDark;
      return new THREE.Color(f(c.r), f(c.g), f(c.b));
    });
    const Bs = spec.brush, Tw = spec.trowel, RK = spec.rake;
    const n = new THREE.Vector3(0, 0, 1), ax = new THREE.Vector3(), aV = new THREE.Vector3(), bV = new THREE.Vector3(), cV = new THREE.Vector3(), M4 = new THREE.Matrix4();
    const key = lights.key, keyBase = key.position.clone(), front = lights.front, frontBase = front.intensity;
    const kd = keyBase.length(), kFrom = { az: Math.atan2(keyBase.x, keyBase.z), el: Math.asin(keyBase.y / kd) };

    function update(t) {
      U.uT.value = t;
      // trowel: blade flat on the wall, leading edge lifted a little
      const a = planObj.trowelAt(t);
      tr.visible = a.visible;
      tr.position.set(a.x, a.y, PL.z0 + PL.arr + PL.int * 0.9 + 0.0004 + a.lift);
      tr.userData.tilt.rotation.set(0, -a.s * Tw.tilt, 0);
      // brush: bristle width across the row, handle leaning back along the stroke
      const b = planObj.brushAt(t);
      br.visible = b.visible;
      const th = b.theta, lam = Bs.lean * b.s;
      ax.set(Math.cos(th), Math.sin(th), 0);
      aV.copy(n).multiplyScalar(Math.cos(lam)).addScaledVector(ax, -Math.sin(lam)).normalize(); // handle axis (+Y)
      bV.set(-Math.sin(th), Math.cos(th), 0); // bristle width (+X)
      cV.crossVectors(bV, aV); // +Z
      M4.makeBasis(bV, aV, cV);
      br.quaternion.setFromRotationMatrix(M4);
      br.position.set(b.x, b.y, surfZ + b.lift - Bs.press * b.contact);
      br.userData.tipMat.color.copy(tipCols[b.region] ?? tipCols[0]);
      // raking key light: lower in the last beat
      const u = ease.inOutSine(clamp((t - RK.t0) / (RK.t1 - RK.t0)));
      if (u > 0) {
        const az = lerp(kFrom.az, RK.to.az, u), el = lerp(kFrom.el, RK.to.el, u);
        key.position.set(kd * Math.sin(az) * Math.cos(el), kd * Math.sin(el), kd * Math.cos(az) * Math.cos(el));
      } else key.position.copy(keyBase);
      front.intensity = frontBase * (1 - RK.frontDim * u); // less flat fill while the key rakes: the relief and seams show
    }
    return { group, plaster: pl, trowel: tr, brush: br, uniforms: U, update };
  }

  const props = { stoneWall, plaster, trowel, brush, caption, frescoWall };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan, motion: plan, surfZ,
  };
}
