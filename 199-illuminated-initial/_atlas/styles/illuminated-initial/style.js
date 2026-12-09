// styles/illuminated-initial/style.js — "Illuminated initial": a vellum page whose big first letter is inked, gilded,
// burnished, painted and flourished. The look lives in spec.js; WHAT is drawn and WHEN lives in initial-plan.js (a
// THREE-free planner shared with the SCORE). This file turns the plan into pictures:
//   * the page is ONE tensor-grid mesh (0.4 mm vertices over the initial, 4 mm elsewhere) with the cockle baked into its
//     vertices and a patched MeshStandardMaterial: the vertex shader raises the gesso bed from the letter's signed
//     distance (baked texture) times the swell; the fragment shader draws, from t alone, vellum, ruling, pen-stroke text
//     rows, the blue/red grounds flooding in, bole, gold leaf (matte crinkled -> mirror after its burnish time), the ink
//     outline and the white filigree, and re-derives the bed normal from the same texture;
//   * falling gold-leaf squares (one instanced mesh, closed-form flutter; the part over the letter hands over to the
//     page's gold at landing and the overhang crumbles), the burnisher (agate tooth, brass ferrule, turned handle), green
//     vines (ribbons revealed by arc length), ivy leaves and berries (instanced pops), a shell of gold and a quill;
//   * a procedural scriptorium environment (kit studio) for the gold, and an overlay caption whose old line rolls out.
// Props never animate themselves: the scene calls scriptorium.update(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { woodTexture, paintPixels, canvasTexture } from "../../kit/textures.js";
import { newCanvas } from "../../kit/canvas.js";
import { studioEnvironment } from "../../kit/studio.js";
import { valueNoise2 } from "../../kit/noise.js";
import { clamp, lerp, ease, hash01, smoothstep } from "../../kit/time.js";
import * as planner from "./initial-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (h) => new THREE.Color(h);
const NROWS = 20;

const PAGE_COMMON_V = /* glsl */ `
uniform sampler2D uFills;
uniform float uArtHalf, uSwell;
uniform vec4 uBed;
varying vec3 vPagePos;
float bedProfile(float s) {
  float d = -s, e = clamp(d / uBed.z, 0.0, 1.0), a = 1.0 - e;
  return 0.001 * (uBed.x * (1.0 - a * a * a) + uBed.y * smoothstep(0.0, uBed.w, d));
}
float bedAtV(vec2 xz) {
  vec2 auv = xz / (2.0 * uArtHalf) + 0.5;
  float inA = step(0.0, auv.x) * step(auv.x, 1.0) * step(0.0, auv.y) * step(auv.y, 1.0);
  return bedProfile(textureLod(uFills, clamp(auv, 0.0, 1.0), 0.0).r) * inA;
}`;

const PAGE_COMMON_F = /* glsl */ `
#define NROWS ${NROWS}
uniform float uT, uSwell, uArtHalf, uFillTexel;
uniform sampler2D uLines, uFills, uFx, uCrinkle, uMottleTex;
uniform vec4 uBed, uRule, uVX, uGlyph, uGoldK, uGoldK2, uPaintK, uPageK;
uniform vec3 uRuleT;
uniform vec2 uVZ, uVT, uGlyph2, uPanel;
uniform float uRuleN, uRuleW, uRuleA, uRowV, uRowsN, uInkRough;
uniform vec4 uRows[NROWS];
uniform vec3 cVellum, cVellum2, cRule, cInk, cRubric, cBole, cGold, cGoldMatte, cBlue, cBlue2, cRed, cRed2, cWhite;
varying vec3 vPagePos;
float hsh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-14), 0.0, 1.0); return length(pa - ba * h); }
float lineCov(float d, float hw, float px) { float h = max(hw, 0.5 * px); return clamp((h - d) / px + 0.5, 0.0, 1.0) * (hw / h); }
float bedProfile(float s) {
  float d = -s, e = clamp(d / uBed.z, 0.0, 1.0), a = 1.0 - e;
  return 0.001 * (uBed.x * (1.0 - a * a * a) + uBed.y * smoothstep(0.0, uBed.w, d));
}
float bedAt(vec2 xz) {
  vec2 auv = xz / (2.0 * uArtHalf) + 0.5;
  float inA = step(0.0, auv.x) * step(auv.x, 1.0) * step(0.0, auv.y) * step(auv.y, 1.0);
  return bedProfile(textureLod(uFills, clamp(auv, 0.0, 1.0), 0.0).r) * inA;
}
float cellOn(float k, float c) { return step(0.15, hsh(vec2(k * 7.13 + 1.7, c * 1.37 + 0.3))) ; }
/** ink coverage of text row k at p (pen-stroke minims; not letters) */
float rowInk(vec2 p, float k, float px) {
  float valid = step(-0.5, k) * step(k, uRowsN - 0.5);
  vec4 R = uRows[int(clamp(k, 0.0, float(NROWS - 1)))];
  float cell = uGlyph.x, sw = uGlyph.y, xh = uGlyph.z, asc = uGlyph.w, desc = uGlyph2.x, hair = uGlyph2.y;
  float lx = p.x - R.y;
  float c = floor(lx / cell);
  float h2 = hsh(vec2(k * 3.1 + 11.0, c * 2.3 + 5.0));
  float on = max(cellOn(k, c), step(abs(c), 0.5)) * step(R.y + (c + 1.0) * cell, R.z);
  float xc = R.y + (c + 0.5) * cell + (hsh(vec2(c, k + 40.0)) - 0.5) * 0.00025;
  float isAsc = step(h2, 0.13), isDesc = step(0.13, h2) * step(h2, 0.21), isDot = step(0.21, h2) * step(h2, 0.27);
  float topZ = R.x - xh - isAsc * asc, botZ = R.x + isDesc * desc;
  float d = sdSeg(p, vec2(xc, topZ + sw * 0.35), vec2(xc, botZ - sw * 0.35)) - sw * 0.5;
  d = min(d, sdSeg(p, vec2(xc - sw * 0.95, topZ + sw * 0.75), vec2(xc + sw * 0.15, topZ)) - hair);
  d = min(d, sdSeg(p, vec2(xc - sw * 0.15, botZ), vec2(xc + sw * 1.05, botZ - sw * 0.75)) - hair + isDesc);
  d = min(d, length(p - vec2(xc + sw * 0.25, R.x - xh - 0.0016)) - 0.00055 + (1.0 - isDot));
  d += 1.0 - on;
  // hairline joins between neighbouring minims (top or bottom), evaluated for the cell pair straddling p
  float cj = floor(lx / cell - 0.5);
  float jOn = cellOn(k, cj) * cellOn(k, cj + 1.0) * step(R.y + (cj + 2.0) * cell, R.z) * step(0.0, cj);
  float hj = hsh(vec2(k * 5.7 + 3.0, cj * 4.1 + 9.0));
  float xa = R.y + (cj + 0.5) * cell, xb = xa + cell;
  float dTop = sdSeg(p, vec2(xa, R.x - xh + hair), vec2(xb, R.x - xh + hair * 2.0)) - hair + (1.0 - step(hj, 0.36));
  float dBot = sdSeg(p, vec2(xa, R.x - hair * 1.5), vec2(xb, R.x - hair)) - hair + (1.0 - step(0.66, hj));
  d = min(d, min(dTop, dBot) + (1.0 - jOn));
  float head = R.y + (uT - R.w) * uRowV;
  float written = 1.0 - smoothstep(head - 0.0006, head, p.x);
  float dens = 0.84 + 0.16 * hsh(vec2(k + 3.0, floor(lx / 0.021)));
  return clamp(0.5 - d / px, 0.0, 1.0) * step(R.y, p.x) * written * valid * dens;
}`;

const PAGE_COLOR = /* glsl */ `
  vec2 xz = vPagePos.xz;
  vec2 fwv = fwidth(xz);
  float px = max(max(fwv.x, fwv.y), 1e-6);
  vec4 mt = texture2D(uMottleTex, xz * uPageK.w);
  vec2 auv = xz / (2.0 * uArtHalf) + 0.5;
  float inArt = step(0.0, auv.x) * step(auv.x, 1.0) * step(0.0, auv.y) * step(auv.y, 1.0);
  vec2 cuv = clamp(auv, 0.0, 1.0);
  vec4 Ln = mix(vec4(3.0, 99.0, 3.0, 99.0), textureLod(uLines, cuv, 0.0), inArt);
  vec4 Fl = mix(vec4(5.0, 99.0, 99.0, 99.0), textureLod(uFills, cuv, 0.0), inArt);
  vec4 Fx = mix(vec4(5.0, 3.0, 99.0, 0.0), textureLod(uFx, cuv, 0.0), inArt);
  vec4 crk = texture2D(uCrinkle, xz * uGoldK.w + vec2(Fx.b * 0.37, Fx.b * 0.61));
  float aaMM = px * 1000.0 * 0.7;
  // vellum
  vec3 pcol = mix(cVellum2, cVellum, clamp(0.66 + (mt.r - 0.5) * uPageK.x * 8.0, 0.0, 1.0));
  pcol *= 1.0 - uPageK.y * smoothstep(0.82, 0.97, mt.g);
  float pRough = uPageK.z, pMetal = 0.0;
  // ruling: horizontal (staggered, left to right) and four vertical bounding rules (top to bottom)
  float kr = floor((xz.y - uRule.x) / uRule.y + 0.5);
  float tS = uRuleT.x + kr * uRuleT.y;
  float headR = uRule.z + (uRule.w - uRule.z) * clamp((uT - tS) / uRuleT.z, 0.0, 1.0);
  float hA = step(-0.5, kr) * step(kr, uRuleN - 0.5) * step(uRule.z, xz.x) * step(xz.x, uRule.w) * (1.0 - smoothstep(headR - px, headR, xz.x)) * step(tS, uT)
    * lineCov(abs(xz.y - (uRule.x + kr * uRule.y)), uRuleW, px);
  vec4 dv = abs(vec4(xz.x) - uVX);
  float headV = uVZ.x + (uVZ.y - uVZ.x) * clamp((uT - uVT.x) / uVT.y, 0.0, 1.0);
  float vA = step(uVZ.x, xz.y) * (1.0 - smoothstep(headV - px, headV, xz.y)) * step(uVT.x, uT) * lineCov(min(min(dv.x, dv.y), min(dv.z, dv.w)), uRuleW, px);
  pcol = mix(pcol, cRule, uRuleA * max(hA, vA));
  // text rows (row kt and the descenders of the row above)
  float kt = floor((xz.y - uRule.x) / uRule.y);
  float ink0 = rowInk(xz, kt, px), ink1 = rowInk(xz, kt - 1.0, px);
  float inkA = max(ink0, ink1);
  float rubA = clamp(ink0 * step(abs(kt), 0.5) + ink1 * step(abs(kt - 1.0), 0.5), 0.0, 1.0);
  pcol = mix(pcol, mix(cInk, cRubric, clamp(rubA / max(inkA, 1e-4), 0.0, 1.0)), inkA * 0.95);
  pRough = mix(pRough, uInkRough, inkA);
  // painted grounds: blue field, red counter and red border band, flooding in from their seeds
  float sq = max(abs(xz.x), abs(xz.y));
  float inPanel = 1.0 - smoothstep(uPanel.x - px * 0.5, uPanel.x + px * 0.5, sq);
  float band = smoothstep(uPanel.y - px * 0.5, uPanel.y + px * 0.5, sq);
  float gIn = 1.0 - smoothstep(-aaMM, aaMM, Fl.r);
  float redAmt = max(band, 1.0 - smoothstep(-aaMM, aaMM, Fx.r));
  float fA = smoothstep(Fl.a, Fl.a + uPaintK.w, uT);
  float wet = 1.0 - smoothstep(0.0, uPaintK.z, uT - Fl.a);
  vec3 paintC = mix(mix(cBlue, cBlue2, 0.15 + mt.b * 0.4), mix(cRed, cRed2, 0.1 + mt.b * 0.35), redAmt) * (1.0 - uPaintK.y * wet);
  float paintA = inPanel * (1.0 - gIn) * inArt * fA;
  pcol = mix(pcol, paintC, paintA);
  pRough = mix(pRough, uPaintK.x, paintA);
  // contact darkening at the foot of the raised bed
  pcol *= 1.0 - 0.2 * uSwell * (1.0 - smoothstep(0.0, 1.4, Fl.r)) * step(0.0, Fl.r) * inArt;
  // gesso bed (bole), then gold leaf: crinkled matte until the burnisher passes, mirror after
  float boleA = gIn * smoothstep(0.0, 0.3, uSwell) * inArt;
  pcol = mix(pcol, cBole * (0.88 + 0.24 * mt.r), boleA);
  pRough = mix(pRough, 0.62, boleA);
  float leafA = gIn * smoothstep(Fl.g, Fl.g + 0.03, uT) * inArt;
  float burn = smoothstep(Fl.b, Fl.b + uGoldK2.y, uT);
  float seamA = (1.0 - smoothstep(0.05, 0.2, Fx.g)) * step(Fx.b, uT) * (1.0 - burn);
  vec3 goldC = mix(cGoldMatte * (0.74 + 0.5 * crk.b), cGold, burn) * (1.0 - uGoldK2.x * seamA);
  pcol = mix(pcol, goldC, leafA);
  pRough = mix(pRough, mix(uGoldK.x, uGoldK.y, burn), leafA);
  pMetal = leafA;
  // ink outline (drawn first in time, kept on top), then white filigree on the painted ground
  float oA = (1.0 - smoothstep(-aaMM, aaMM, Ln.r)) * smoothstep(Ln.g, Ln.g + 0.025, uT) * inArt;
  pcol = mix(pcol, cInk, oA * 0.96);
  pRough = mix(pRough, uInkRough, oA);
  pMetal *= 1.0 - oA;
  float wA = (1.0 - smoothstep(-aaMM, aaMM, Ln.b)) * smoothstep(Ln.a, Ln.a + 0.04, uT) * inArt * paintA;
  pcol = mix(pcol, cWhite, wA);
  pRough = mix(pRough, 0.62, wA);
  pMetal *= 1.0 - wA;
  // bed slope (finite differences of the same profile the vertex shader uses) + leaf crinkle before burnishing
  float fe = uFillTexel;
  vec2 gH = vec2(bedAt(xz + vec2(fe, 0.0)) - bedAt(xz - vec2(fe, 0.0)), bedAt(xz + vec2(0.0, fe)) - bedAt(xz - vec2(0.0, fe))) / (2.0 * fe) * uSwell;
  vec3 pPert = vec3(crk.r * 2.0 - 1.0, 0.0, crk.g * 2.0 - 1.0) * uGoldK.z * leafA * (1.0 - 0.97 * burn);
  diffuseColor.rgb = pcol;`;

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const studio = studioEnvironment(stage, spec.studio, { lights: {} });
  const EI = spec.envIntensity;
  for (const m of Object.values(materials)) m.envMapIntensity = EI.props;
  const shadow = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m; };

  // ---------------------------------------------------------------- tileable helper textures
  function crinkleTexture() {
    // crumpled-foil height: ridged value noise (8/16/32 cells), normals by central differences; RG = normal xz, B = height
    const Hf = (u, v) => {
      let h = 0, a = 0.55;
      for (const [cells, sd] of [[8, 71], [16, 72], [32, 73]]) {
        const n = valueNoise2(u * cells, v * cells, sd, cells);
        h += a * (1 - Math.abs(2 * n - 1)) ** 2;
        a *= 0.55;
      }
      return h;
    };
    const S = 256, e = 1 / S;
    const tex = canvasTexture(paintPixels(S, (u, v) => {
      const hx = (Hf((u + e) % 1, v) - Hf((u - e + 1) % 1, v)) * 3.2, hz = (Hf(u, (v + e) % 1) - Hf(u, (v - e + 1) % 1)) * 3.2;
      return [clamp(0.5 - hx * 4), clamp(0.5 - hz * 4), clamp(Hf(u, v) * 1.25)];
    }), { srgb: false });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }
  function mottleTexture() {
    // R vellum mottle (soft blotches), G follicle specks, B paint brush texture
    const tex = canvasTexture(paintPixels(512, (u, v) => {
      const r = 0.6 * valueNoise2(u * 6, v * 6, 81, 6) + 0.4 * valueNoise2(u * 18, v * 18, 82, 18);
      const g = valueNoise2(u * 140, v * 140, 83, 140) * (0.6 + 0.4 * valueNoise2(u * 9, v * 9, 84, 9));
      const b = 0.6 * valueNoise2(u * 30, v * 30, 85, 30) + 0.4 * valueNoise2(u * 70, v * 70, 86, 70);
      return [r, g, b];
    }), { srgb: false });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }
  function floatTex(data, n) {
    const half = new Uint16Array(data.length);
    for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
    const tex = new THREE.DataTexture(half, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // ---------------------------------------------------------------- desk
  function desk(center = [0.09, 0.16]) {
    const D = spec.desk;
    const tex = woodTexture({ ...spec.wood, repeat: D.woodRepeat });
    tex.anisotropy = 8;
    const m = materials.desk.clone();
    m.map = tex;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(D.w, D.d), m);
    g.rotation.x = -Math.PI / 2;
    g.position.set(center[0], 0, center[1]);
    g.receiveShadow = true;
    g.name = "desk";
    return g;
  }

  // ---------------------------------------------------------------- page geometry (tensor grid, cockle baked in)
  function axis(a0, a1, f0, f1, fine, coarse) {
    const xs = [];
    const n1 = Math.max(1, Math.ceil((f0 - a0) / coarse));
    for (let i = 0; i < n1; i++) xs.push(a0 + ((f0 - a0) * i) / n1);
    const n2 = Math.ceil((f1 - f0) / fine);
    for (let i = 0; i < n2; i++) xs.push(f0 + ((f1 - f0) * i) / n2);
    const n3 = Math.max(1, Math.ceil((a1 - f1) / coarse));
    for (let i = 0; i <= n3; i++) xs.push(f1 + ((a1 - f1) * i) / n3);
    return xs;
  }
  function pageGeometry(PG, TOP) {
    const LK = spec.page;
    const xs = axis(PG.left, PG.left + PG.w, LK.fine[0], LK.fine[1], LK.gridFine, LK.gridCoarse);
    const zs = axis(PG.top, PG.top + PG.h, LK.fine[0], LK.fine[1], LK.gridFine, LK.gridCoarse);
    const nx = xs.length, nz = zs.length;
    const pos = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 3;
      pos[k] = xs[i]; pos[k + 1] = TOP + planner.cockle(xs[i], zs[j], PG); pos[k + 2] = zs[j];
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let q = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return { geo: g, xs, zs };
  }
  function pageEdges(PG, TOP, xs, zs) {
    const pos = [], nrm = [], idx = [];
    const strip = (pts, n) => {
      const base = pos.length / 3;
      for (const [x, z] of pts) {
        pos.push(x, 0, z, x, TOP + planner.cockle(x, z, PG), z);
        nrm.push(...n, ...n);
      }
      for (let i = 0; i < pts.length - 1; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    };
    const L = PG.left, R = PG.left + PG.w, T = PG.top, Bm = PG.top + PG.h;
    strip(xs.map((x) => [x, Bm]), [0, 0, 1]);
    strip(xs.map((x) => [x, T]).reverse(), [0, 0, -1]);
    strip(zs.map((z) => [R, z]).reverse(), [1, 0, 0]);
    strip(zs.map((z) => [L, z]), [-1, 0, 0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, materials.pageEdge.clone());
    m.material.side = THREE.DoubleSide;
    m.castShadow = true; m.receiveShadow = true;
    m.name = "pageEdge";
    return m;
  }

  // ---------------------------------------------------------------- the page material
  function pageMaterial(U) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: spec.page.roughness, metalness: 0, envMapIntensity: EI.page });
    const vtx = (s) => s
      .replace("#include <common>", `#include <common>\n${PAGE_COMMON_V}`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n  transformed.y += bedAtV(position.xz) * uSwell;\n  vPagePos = vec3(position.x, transformed.y, position.z);");
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = vtx(sh.vertexShader);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${PAGE_COMMON_F}`)
        .replace("#include <color_fragment>", `#include <color_fragment>\n${PAGE_COLOR}`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = pRough;")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n  metalnessFactor = pMetal;")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  vec3 nGeoW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  normal = normalize((viewMatrix * vec4(normalize(nGeoW + vec3(-gH.x, 0.0, -gH.y) + pPert), 0.0)).xyz);`)
        .replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  radiance *= mix(1.0, uGoldK2.w, pMetal);
#endif`);
    };
    mat.customProgramCacheKey = () => "illuminated-page";
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = vtx(sh.vertexShader); };
    depth.customProgramCacheKey = () => "illuminated-page-depth";
    return { mat, depth };
  }

  // ---------------------------------------------------------------- falling gold leaf (instanced)
  const LEAF_V = /* glsl */ `
attribute float aBend;
attribute vec3 aLeafS;
varying vec3 vLeafW;
varying vec2 vLeafUv;
varying vec3 vLeafS;`;
  const LEAF_BEGIN = /* glsl */ `#include <begin_vertex>
  transformed.y += aBend * (position.x * position.x * 4.0 - 0.33) * 0.12;
  vLeafUv = position.xz + 0.5;
  vLeafS = aLeafS;
  {
    vec4 lw = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
    lw = instanceMatrix * lw;
#endif
    vLeafW = (modelMatrix * lw).xyz;
  }`;
  const LEAF_F = /* glsl */ `
uniform sampler2D uFills, uCrinkle;
uniform float uArtHalf;
uniform vec3 cLeaf;
varying vec3 vLeafW;
varying vec2 vLeafUv;
varying vec3 vLeafS;
float lh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float lnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lh(i), lh(i + vec2(1.0, 0.0)), f.x), mix(lh(i + vec2(0.0, 1.0)), lh(i + vec2(1.0, 1.0)), f.x), f.y); }
float leafKill() {
  vec2 a = vLeafW.xz / (2.0 * uArtHalf) + 0.5;
  float inA = step(0.0, a.x) * step(a.x, 1.0) * step(0.0, a.y) * step(a.y, 1.0);
  float s = mix(5.0, textureLod(uFills, clamp(a, 0.0, 1.0), 0.0).r, inA);
  float cn = 0.65 * lnoise(vLeafUv * 9.0 + vLeafS.z * 17.0) + 0.35 * lnoise(vLeafUv * 24.0 + vLeafS.z * 5.0);
  float edge = min(min(vLeafUv.x, 1.0 - vLeafUv.x), min(vLeafUv.y, 1.0 - vLeafUv.y));
  return max(vLeafS.x * step(s, 0.1), step(0.001, vLeafS.y) * step(cn + edge * 0.6, vLeafS.y * 1.35));
}`;
  function goldLeaves(plan, U) {
    const n = plan.leaves.length;
    const geo = new THREE.PlaneGeometry(1, 1, 8, 8);
    geo.rotateX(-Math.PI / 2);
    const aBend = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    const aLeafS = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    for (let i = 0; i < n; i++) aLeafS.setXYZ(i, 0, 0, hash01(199, i) * 3.7);
    geo.setAttribute("aBend", aBend);
    geo.setAttribute("aLeafS", aLeafS);
    const G = spec.gold;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: spec.leafLook.rough, side: THREE.DoubleSide, envMapIntensity: EI.gold });
    const LU = { uFills: U.uFills, uCrinkle: U.uCrinkle, uArtHalf: U.uArtHalf, cLeaf: { value: col(spec.leafLook.color) }, uLeafCr: { value: spec.leafLook.crinkle } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, LU);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n${LEAF_V}`).replace("#include <begin_vertex>", LEAF_BEGIN);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${LEAF_F}\nuniform float uLeafCr;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  vec4 lcr = texture2D(uCrinkle, vLeafUv * 0.55 + vLeafS.z);
  if (leafKill() > 0.5) discard;
  diffuseColor.rgb = cLeaf * (0.78 + 0.5 * lcr.b);`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  normal = normalize(normal + (viewMatrix * vec4(lcr.r * 2.0 - 1.0, 0.0, lcr.g * 2.0 - 1.0, 0.0)).xyz * uLeafCr);`);
    };
    mat.customProgramCacheKey = () => "illuminated-leaf";
    const m = new THREE.InstancedMesh(geo, mat, n);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depth.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, LU);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n${LEAF_V}`).replace("#include <begin_vertex>", LEAF_BEGIN);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${LEAF_F}`)
        .replace("void main() {", "void main() {\n  if (leafKill() > 0.5) discard;");
    };
    depth.customProgramCacheKey = () => "illuminated-leaf-depth";
    m.customDepthMaterial = depth;
    m.castShadow = true; m.receiveShadow = true;
    m.frustumCulled = false;
    m.name = "goldLeaves";
    m.userData = { aBend, aLeafS };
    return m;
  }

  // ---------------------------------------------------------------- burnisher (tip at the origin, handle up along +Y before posing)
  function burnisher() {
    const BS = spec.burnisher;
    const root = new THREE.Group(); root.name = "burnisher";
    const yaw = new THREE.Group(); root.add(yaw);
    const pitch = new THREE.Group(); pitch.rotation.z = -BS.pitch; yaw.add(pitch);
    // agate tooth: a slightly curved, tapering horn with a rounded tip
    const prof = [];
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const r = u < 0.06 ? BS.toothR * 0.32 * Math.sqrt(Math.max(0, 1 - ((0.06 - u) / 0.06) ** 2)) : BS.toothR * (0.32 + 0.68 * Math.pow((u - 0.06) / 0.94, 0.7));
      prof.push(new THREE.Vector2(Math.max(0.00005, r), u * BS.toothLen));
    }
    const tg = new THREE.LatheGeometry(prof, 32);
    const tp = tg.attributes.position;
    for (let i = 0; i < tp.count; i++) { const y = tp.getY(i), u = y / BS.toothLen; tp.setX(i, tp.getX(i) + 0.006 * (1 - u) * (1 - u)); }
    tg.computeVertexNormals();
    const tooth = shadow(new THREE.Mesh(tg, materials.agate));
    tooth.position.x = -0.006;
    pitch.add(tooth);
    const fer = shadow(new THREE.Mesh(new THREE.CylinderGeometry(BS.handleR * 0.92, BS.toothR * 1.05, BS.ferrule, 32), materials.brass));
    fer.position.y = BS.toothLen + BS.ferrule / 2 - 0.001;
    pitch.add(fer);
    const hp = [];
    for (let i = 0; i <= 26; i++) {
      const u = i / 26;
      const r = BS.handleR * (0.78 + 0.32 * Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 0.6) * (u > 0.9 ? Math.sqrt(Math.max(0.02, 1 - ((u - 0.9) / 0.1) ** 2)) : 1);
      hp.push(new THREE.Vector2(Math.max(0.0004, r), u * BS.handleLen));
    }
    const hg = new THREE.LatheGeometry(hp, 32);
    hg.translate(0, BS.toothLen + BS.ferrule - 0.002, 0);
    const hm = materials.wood.clone();
    hm.map = woodTexture({ size: 256, boards: 1, seed: 9, grainFreq: 9, grainWarp: 1.2, contrast: 0.3, dark: "#a87446", mid: "#c99560", light: "#ddb07a", seam: "#a87446" });
    pitch.add(shadow(new THREE.Mesh(hg, hm)));
    root.userData = { yaw, pitch, tipR: BS.toothR * 0.32 };
    return root;
  }

  // ---------------------------------------------------------------- vines: ribbons revealed by arc length
  const VINE_V = /* glsl */ `
attribute float aS;
attribute float aA;
attribute vec2 aAcross;
varying float vS;
varying float vA;
varying vec2 vAcross;`;
  const VINE_F = /* glsl */ `
uniform float uGrow, uHeadW;
uniform vec3 cG, cGL, cGD;
varying float vS;
varying float vA;
varying vec2 vAcross;`;
  function vineRibbon(pts, c, L, halfW, tipHalfW, PG, TOP, lift) {
    const n = pts.length, pos = [], aS = [], aA = [], acr = [], idx = [];
    const widthAt = (s) => lerp(halfW, tipHalfW, smoothstep(L * 0.5, L, s)) * (0.6 + 0.4 * smoothstep(0, 0.004, s));
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const w = widthAt(c[i]), nx = -dz, nz = dx;
      for (const side of [-1, 1]) {
        const x = pts[i][0] + nx * w * side, z = pts[i][1] + nz * w * side;
        pos.push(x, TOP + planner.cockle(x, z, PG) + lift, z);
        aS.push(c[i]); aA.push(side); acr.push(nx * side, nz * side);
      }
      if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute("aS", new THREE.Float32BufferAttribute(aS, 1));
    g.setAttribute("aA", new THREE.Float32BufferAttribute(aA, 1));
    g.setAttribute("aAcross", new THREE.Float32BufferAttribute(acr, 2));
    g.setIndex(idx);
    const V = spec.vineLook;
    const VU = { uGrow: { value: 0 }, uHeadW: { value: halfW }, cG: { value: col(V.green) }, cGL: { value: col(V.greenLight) }, cGD: { value: col(V.greenDark) } };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, side: THREE.DoubleSide, envMapIntensity: EI.paint });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, VU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\n${VINE_V}`)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vS = aS; vA = aA; vAcross = aAcross;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${VINE_F}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  float hd = (vS - (uGrow - uHeadW)) / uHeadW;
  if (vS > uGrow || (hd > 0.0 && hd * hd + vA * vA > 1.0)) discard;
  float aa = abs(vA);
  diffuseColor.rgb = mix(mix(cGL, cG, smoothstep(0.0, 0.5, aa)), cGD, smoothstep(0.6, 0.92, aa));`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(normalize(vec3(0.0, 1.0, 0.0) + vec3(vAcross.x, 0.0, vAcross.y) * vA * 0.6), 0.0)).xyz);`);
    };
    mat.customProgramCacheKey = () => "illuminated-vine";
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.castShadow = false;
    m.userData = { VU, widthAt, len: L };
    m.name = "vine";
    return m;
  }
  function leafAtlas() {
    const V = spec.vineLook;
    const cv = newCanvas(768, 256), x = cv.getContext("2d");
    const variants = [[V.greenLight, V.green, V.greenDark], ["#5a7fd0", V.leafBlue, "#14286a"], ["#e5704f", V.leafRed, "#7a2414"]];
    variants.forEach(([light, mid, dark], i) => {
      x.save();
      x.translate(i * 256, 0);
      const path = new Path2D();
      path.moveTo(18, 128);
      path.bezierCurveTo(26, 70, 70, 36, 112, 58);
      path.bezierCurveTo(124, 30, 172, 30, 186, 66);
      path.bezierCurveTo(214, 78, 236, 104, 244, 128);
      path.bezierCurveTo(236, 152, 214, 178, 186, 190);
      path.bezierCurveTo(172, 226, 124, 226, 112, 198);
      path.bezierCurveTo(70, 220, 26, 186, 18, 128);
      path.closePath();
      const gr = x.createLinearGradient(18, 40, 200, 220);
      gr.addColorStop(0, light); gr.addColorStop(0.55, mid); gr.addColorStop(1, dark);
      x.fillStyle = gr; x.fill(path);
      x.lineWidth = 9; x.strokeStyle = dark; x.stroke(path);
      x.lineCap = "round";
      x.strokeStyle = dark; x.lineWidth = 6;
      x.beginPath(); x.moveTo(20, 128); x.quadraticCurveTo(130, 122, 228, 128); x.stroke();
      x.lineWidth = 3.5;
      for (const [a, b] of [[[96, 126], [140, 80]], [[96, 130], [140, 176]], [[150, 127], [192, 96]], [[150, 129], [192, 160]]]) { x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); }
      x.fillStyle = "rgba(255,250,235,0.9)";
      x.beginPath(); x.arc(150, 104, 7, 0, Math.PI * 2); x.fill();
      x.restore();
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }
  function vineLeaves(list, atlas, PG, TOP, lift) {
    // one instanced mesh per colour variant
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0.5, 0, 0);
    const meshes = [];
    for (let v = 0; v < 3; v++) {
      const items = list.filter((l) => l.color === v);
      const tex = atlas.clone();
      tex.repeat.set(1 / 3, 1); tex.offset.set(v / 3, 0);
      tex.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0, envMapIntensity: EI.paint });
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
      m.count = items.length;
      m.receiveShadow = true; m.castShadow = false;
      m.frustumCulled = false;
      m.userData.items = items.map((l) => ({ ...l, y: TOP + planner.cockle(l.x, l.z, PG) + lift * 1.6 }));
      meshes.push(m);
    }
    return meshes;
  }
  function berries(list, PG, TOP) {
    const V = spec.vineLook;
    const geo = new THREE.SphereGeometry(1, 18, 10);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0, envMapIntensity: EI.paint * 1.5 });
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    m.count = list.length;
    list.forEach((b, i) => m.setColorAt(i, col(b.color ? V.berryBlue : V.berryRed)));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = true; m.receiveShadow = true;
    m.frustumCulled = false;
    m.userData.items = list.map((b) => ({ ...b, y: TOP + planner.cockle(b.x, b.z, PG) }));
    return m;
  }

  // ---------------------------------------------------------------- still props: a shell of gold, a quill
  function shellOfGold() {
    const S = spec.props.shell;
    const g = new THREE.Group(); g.name = "shell";
    const nu = 48, nv = 18, R = S.r, pos = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const th = lerp(-1.2, 1.2, i / nu), r = (j / nv) * R;
      const rr = r * (1 + 0.035 * Math.abs(Math.cos(th * 8.5)) * (r / R)); // scalloped rim
      const rib = 0.0022 * Math.abs(Math.cos(th * 8.5)) * (r / R);
      const y = 0.013 * Math.pow(r / R, 1.6) + rib + 0.0015;
      pos.push(rr * Math.sin(th), y, -rr * Math.cos(th));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    sg.setIndex(idx); sg.computeVertexNormals();
    const sm = materials.shell.clone(); sm.side = THREE.DoubleSide;
    g.add(shadow(new THREE.Mesh(sg, sm)));
    const pool = shadow(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), materials.shellGold));
    pool.scale.set(R * 0.5, 0.0035, R * 0.4);
    pool.position.set(0, 0.003, -R * 0.45);
    g.add(pool);
    g.position.set(S.pos[0], 0, S.pos[1]);
    g.rotation.y = S.yaw;
    return g;
  }
  function quill() {
    const Q = spec.props.quill;
    const g = new THREE.Group(); g.name = "quill";
    const a = new THREE.Vector3(Q.from[0], 0.0025, Q.from[1]), b = new THREE.Vector3(Q.to[0], 0.006, Q.to[1]);
    const mid = a.clone().lerp(b, 0.5); mid.y += 0.004; mid.x += 0.006;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    g.add(shadow(new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.0016, 10, false), materials.quillShaft)));
    // vane: a feather-shaped ribbon either side of the shaft over its last 70 %, barbs painted on a canvas
    const cv = newCanvas(512, 128), x = cv.getContext("2d");
    x.fillStyle = "#000"; x.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 260; i++) {
      const u = i / 260, xx = u * 512;
      x.strokeStyle = `rgba(255,255,255,${0.75 + 0.25 * hash01(i, 5)})`; x.lineWidth = 2.2;
      x.beginPath(); x.moveTo(xx, 0); x.quadraticCurveTo(xx + 14, 64, xx + 26 + 8 * hash01(i, 6), 128); x.stroke();
    }
    const alpha = new THREE.CanvasTexture(cv);
    const vm = materials.quillVane.clone();
    vm.alphaMap = alpha; vm.alphaTest = 0.4; vm.side = THREE.DoubleSide;
    for (const side of [-1, 1]) {
      const pos = [], uv = [], idx = [], n = 60;
      for (let i = 0; i <= n; i++) {
        const u = 0.3 + 0.7 * (i / n), p = curve.getPoint(u), tg = curve.getTangent(u);
        const nx = -tg.z * side, nz = tg.x * side;
        const w = Q.vane * Math.sin(Math.PI * Math.min(1, (u - 0.3) / 0.7 * 0.92 + 0.08)) ** 0.7 * (side > 0 ? 1 : 0.62);
        pos.push(p.x, p.y, p.z, p.x + nx * w, p.y - 0.001 + 0.0015 * side, p.z + nz * w);
        uv.push(i / n, 0, i / n, 1);
        if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const vg = new THREE.BufferGeometry();
      vg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      vg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      vg.setIndex(idx); vg.computeVertexNormals();
      g.add(shadow(new THREE.Mesh(vg, vm)));
    }
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: one plate; old line rolls up and out
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 12, Hp = Q.h + 16;
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      x.font = `${Q.weight} ${Math.round(Q.cap * 1.42)}px ${Q.font}`;
      const ox = 4, oy = 4, pw = Q.w, ph = Q.h;
      x.fillStyle = Q.shadow; x.beginPath(); x.roundRect(ox + 3, oy + 6, pw, ph, 9); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 9); x.fill();
      x.strokeStyle = Q.rule; x.lineWidth = 2; x.beginPath(); x.roundRect(ox + 6, oy + 6, pw - 12, ph - 12, 5); x.stroke();
      // two small vermilion lozenges (a rubricator's mark) at the ends
      for (const cx of [ox + 26, ox + pw - 26]) {
        x.fillStyle = Q.mark; x.beginPath(); x.moveTo(cx, oy + ph / 2 - 9); x.lineTo(cx + 7, oy + ph / 2); x.lineTo(cx, oy + ph / 2 + 9); x.lineTo(cx - 7, oy + ph / 2); x.closePath(); x.fill();
      }
      x.save();
      x.beginPath(); x.rect(ox + 44, oy + 8, pw - 88, ph - 16); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      const cy = oy + Math.round(ph / 2) + 2, cx = ox + pw / 2, e = st.u;
      if (st.a && e < 1) x.fillText(st.a, cx, cy - Math.round(e * ph));
      if (st.b) x.fillText(st.b, cx, cy + Math.round((1 - e) * ph));
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Math.round((stage.width - Wp) / 2), Q.y);
    mesh.userData.show = (a, b, u) => {
      const q = Math.round(clamp(u) * 48) / 48;
      mesh.userData.set(q >= 1 ? { a: "", b, u: 1 } : { a, b, u: +ease.inOutCubic(q).toFixed(4) });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  // ---------------------------------------------------------------- everything, from one plan
  /**
   * scriptorium(plan) -> { group, page, leaves, burnisher, vines, uniforms, update(t) }   Adds itself to the scene.
   */
  function scriptorium(plan) {
    const C = plan.cfg, PG = C.page, TOP = PG.thick, W = C.windows;
    const group = new THREE.Group(); group.name = "scriptorium";
    group.add(desk([PG.left + PG.w / 2, PG.top + PG.h / 2]));
    const LB = plan.bakeLines(), FB = plan.bakeFills();
    const linesTex = floatTex(LB.data, LB.n), fillsTex = floatTex(FB.fills, FB.n), fxTex = floatTex(FB.fx, FB.n);
    const G = spec.gold, PA = spec.paint, LK = spec.page, RU = C.rule, GL = C.glyph;
    const rowVecs = [];
    for (let i = 0; i < NROWS; i++) { const r = plan.rows[Math.min(i, plan.rows.length - 1)]; rowVecs.push(new THREE.Vector4(r.zb, r.x0, r.x1, r.t0)); }
    const U = {
      uT: { value: 0 }, uSwell: { value: 0 },
      uLines: { value: linesTex }, uFills: { value: fillsTex }, uFx: { value: fxTex },
      uCrinkle: { value: crinkleTexture() }, uMottleTex: { value: mottleTexture() },
      uArtHalf: { value: C.art.half }, uFillTexel: { value: (2 * C.art.half) / FB.n },
      uBed: { value: new THREE.Vector4(C.bed.edge, C.bed.dome, C.bed.ramp, C.bed.domeR) },
      uRule: { value: new THREE.Vector4(-C.panel.half, RU.pitch, RU.x0 - RU.bound, RU.x1 + RU.bound) },
      uRuleT: { value: new THREE.Vector3(RU.t0, RU.step, RU.dur) }, uRuleN: { value: RU.lines }, uRuleW: { value: RU.halfW }, uRuleA: { value: LK.ruleAlpha },
      uVX: { value: new THREE.Vector4(...plan.vLines) },
      uVZ: { value: new THREE.Vector2(-C.panel.half - RU.over, -C.panel.half + (RU.lines - 1) * RU.pitch + RU.over) },
      uVT: { value: new THREE.Vector2(RU.vT0, RU.vDur) },
      uRows: { value: rowVecs }, uRowV: { value: plan.rows.v }, uRowsN: { value: plan.rows.length },
      uGlyph: { value: new THREE.Vector4(GL.cell, GL.sw, GL.xh, GL.asc) }, uGlyph2: { value: new THREE.Vector2(GL.desc, GL.hair) },
      uPanel: { value: new THREE.Vector2(C.panel.half, C.panel.inner) },
      uGoldK: { value: new THREE.Vector4(G.roughMatte, G.roughMirror, G.crinkle, G.crinkleScale) },
      uGoldK2: { value: new THREE.Vector4(G.seam, G.burnSoft, G.sparkle, EI.gold / EI.page) },
      uPaintK: { value: new THREE.Vector4(PA.rough, PA.wetEdge, PA.wetTime, PA.soft) },
      uPageK: { value: new THREE.Vector4(LK.mottle, LK.follicle, LK.roughness, 1 / 0.19) },
      uInkRough: { value: LK.inkRough },
      cVellum: { value: col(LK.vellum) }, cVellum2: { value: col(LK.vellum2) }, cRule: { value: col(LK.ruleColor) }, cInk: { value: col(LK.ink) }, cRubric: { value: col(LK.rubric) },
      cBole: { value: col(G.bole) }, cGold: { value: col(G.color) }, cGoldMatte: { value: col(G.matte) },
      cBlue: { value: col(PA.blue) }, cBlue2: { value: col(PA.blueDeep) }, cRed: { value: col(PA.red) }, cRed2: { value: col(PA.redDeep) }, cWhite: { value: col(PA.white) },
    };
    const pg = pageGeometry(PG, TOP);
    const { mat, depth } = pageMaterial(U);
    const page = new THREE.Mesh(pg.geo, mat);
    page.customDepthMaterial = depth;
    page.castShadow = true; page.receiveShadow = true;
    page.name = "page";
    group.add(page);
    group.add(pageEdges(PG, TOP, pg.xs, pg.zs));
    const leaves = goldLeaves(plan, U); group.add(leaves);
    const tool = burnisher(); group.add(tool);
    // vines
    const lift = spec.vineLook.lift;
    const ribbons = [];
    const allLeaves = [], allBerries = [];
    for (const v of plan.vines) {
      const m = vineRibbon(v.pts, v.c, v.len, v.halfW, v.tipHalfW, PG, TOP, lift);
      ribbons.push({ v, m }); group.add(m);
      for (const tr of v.tendrils) { const mt = vineRibbon(tr.pts, tr.c, tr.len, tr.halfW, tr.tipHalfW, PG, TOP, lift * 0.9); ribbons.push({ v: tr, m: mt }); group.add(mt); }
      allLeaves.push(...v.leaves); allBerries.push(...v.berries);
    }
    const leafMeshes = vineLeaves(allLeaves, leafAtlas(), PG, TOP, lift);
    leafMeshes.forEach((m) => group.add(m));
    const berryMesh = berries(allBerries, PG, TOP); group.add(berryMesh);
    group.add(shellOfGold());
    group.add(quill());
    stage.scene.add(group);

    const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const popS = (t, at) => (t < at ? 0 : ease.outBack(clamp((t - at) / W.pop)));
    function update(t) {
      U.uT.value = t;
      const sw = ease.inOutCubic(clamp((t - W.swell[0]) / (W.swell[1] - W.swell[0])));
      U.uSwell.value = sw;
      // falling leaves
      const { aBend, aLeafS } = leaves.userData;
      for (let i = 0; i < plan.leaves.length; i++) {
        const L = plan.leafAt(i, t);
        if (!L.visible) { leaves.setMatrixAt(i, zero); aBend.setX(i, 0); aLeafS.setXY(i, 0, 0); continue; }
        tmpE.set(L.tiltX, -L.yaw, L.tiltZ, "YXZ");
        tmpQ.setFromEuler(tmpE);
        tmpP.set(L.x, TOP + L.y, L.z);
        tmpS.set(L.size, L.size, L.size);
        tmpM.compose(tmpP, tmpQ, tmpS);
        leaves.setMatrixAt(i, tmpM);
        aBend.setX(i, L.bend);
        aLeafS.setXY(i, L.landed, L.crumble);
      }
      leaves.instanceMatrix.needsUpdate = true; aBend.needsUpdate = true; aLeafS.needsUpdate = true;
      // burnisher: tip rides the bed
      const b = plan.burnisherAt(t);
      tool.visible = !!b.visible;
      if (b.visible) {
        const bed = plan.bedHeight(plan.gAt(b.x, b.z), sw);
        tool.position.set(b.x, TOP + bed + b.lift + tool.userData.tipR * 0.6, b.z);
        tool.userData.yaw.rotation.y = spec.burnisher.yaw + b.rock;
      }
      // vines, leaves, berries
      for (const { v, m } of ribbons) {
        const g = plan.grown(v, t);
        m.visible = g > 0;
        m.userData.VU.uGrow.value = g;
        m.userData.VU.uHeadW.value = Math.max(1e-5, m.userData.widthAt(g));
      }
      for (const m of leafMeshes) {
        m.userData.items.forEach((l, i) => {
          const s = l.size * popS(t, l.t);
          if (s <= 0) { m.setMatrixAt(i, zero); return; }
          tmpE.set(0, -l.th, 0, "YXZ"); tmpQ.setFromEuler(tmpE);
          tmpP.set(l.x, l.y, l.z); tmpS.set(s, 1, s);
          tmpM.compose(tmpP, tmpQ, tmpS);
          m.setMatrixAt(i, tmpM);
        });
        m.instanceMatrix.needsUpdate = true;
      }
      berryMesh.userData.items.forEach((q, i) => {
        const s = q.r * popS(t, q.t);
        if (s <= 0) { berryMesh.setMatrixAt(i, zero); return; }
        tmpQ.identity(); tmpP.set(q.x, q.y + s * 0.2, q.z); tmpS.set(s, s * 0.5, s);
        tmpM.compose(tmpP, tmpQ, tmpS);
        berryMesh.setMatrixAt(i, tmpM);
      });
      berryMesh.instanceMatrix.needsUpdate = true;
    }
    return { group, page, leaves, burnisher: tool, ribbons, uniforms: U, bakes: { leafMiss: FB.leafMiss, burnMiss: FB.burnMiss, floodMiss: FB.floodMiss }, studio, update };
  }

  const props = { desk, burnisher, shellOfGold, quill, caption, scriptorium };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: planner, motion: planner, studio,
  };
}
