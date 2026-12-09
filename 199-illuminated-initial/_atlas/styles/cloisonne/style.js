// styles/cloisonne/style.js — "Cloisonné" (style contract, kit-api §3).
//
// A round copper disc on a pale maple jeweller's bench, under a soft studio environment that the glossy enamel and the
// brass reflect. Built from:
//   - the wires: one mesh per brass wire (a hard-edged flat-topped ribbon swept along the planner's polyline), each in
//     a pivot at its centroid so it can drop and settle; brass shader adds the firing glow, the polish (rough -> mirror
//     tops) with a flash that rides behind the stone, and a glint that runs along the numeral wires;
//   - the enamel: ONE displaced grid (512 x 512) over the disc. Its vertex and fragment shaders read the planner's cell
//     raster (cell id: nearest-texel texture; paste arrival + distance to the nearest wire: linear texture) and a small
//     uniform table of per-cell fill fronts, so every cell fills from its seed, rises toward the wire tops, turns from
//     grainy pastel paste into deep glossy glass behind the firing front, sinks and curls up at the wires, and is levelled
//     flush by the polishing stone. Normals come from finite differences of the same height function (no derivatives);
//   - the copper body (lathe), the polishing stone, the bench props (paste dishes, a brass wire coil, a spatula);
//   - an overlay caption: an enamel cartouche (cobalt plate, brass border, ivory serif-less caps).
// Nothing animates itself: medallion.userData.update(t) reads the plan (cell-plan.js) for every value at t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, noiseTexture, canvasTexture } from "../../kit/textures.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { studioEnvironment } from "../../kit/studio.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { clamp, ease, envelope } from "../../kit/time.js";
import * as cellPlan from "./cell-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const C3 = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
// kit texture painters convert their hex colours to linear before writing 0..255 sRGB pixels; pre(hex) hands them the
// hex whose LINEAR value equals the wanted sRGB value, so the painted texture shows the colour as designed.
const pre = (hex) => "#" + new THREE.Color().setRGB(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255, THREE.LinearSRGBColorSpace).getHexString();

// ---------------------------------------------------------------- shared GLSL: firing heat, polish front
const HEAT_GLSL = `
uniform float uFireX, uFireLevel, uHeatAhead, uHeatTail, uGlass0, uGlass1;
uniform float uPolishZ, uPolishOn;
uniform vec3 uRamp0, uRamp1, uRamp2, uRamp3, uRamp4;
float fireWob(float z) { return 0.05 * sin(z * 4.2 + 1.3) + 0.012 * sin(z * 9.0 - 0.4); }
float fireBehind(vec2 xz) { return uFireX - (xz.x + fireWob(xz.y)); }
float heatAt(vec2 xz) {
  float d = fireBehind(xz);
  return smoothstep(-uHeatAhead, 0.0, d) * exp(-max(d, 0.0) / uHeatTail) * uFireLevel;
}
float glassAt(vec2 xz) { return smoothstep(uGlass0, uGlass1, fireBehind(xz)); }
float polishedAt(vec2 xz) { return smoothstep(uPolishZ + 0.012, uPolishZ - 0.07, xz.y + 0.02 * sin(xz.x * 9.0)); }
vec3 heatColour(float h) {
  float s = clamp(h, 0.0, 1.0) * 4.0;
  vec3 c = mix(uRamp0, uRamp1, clamp(s, 0.0, 1.0));
  c = mix(c, uRamp2, clamp(s - 1.0, 0.0, 1.0));
  c = mix(c, uRamp3, clamp(s - 2.0, 0.0, 1.0));
  return mix(c, uRamp4, clamp(s - 3.0, 0.0, 1.0));
}
`;

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette, D = cellPlan.DISC;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const studio = studioEnvironment(stage, spec.studio, { lights: {} });
  stage.scene.environmentIntensity = spec.envIntensity;
  // polished brass gets its own brighter reflection room (a neutral lit room), so the wire tops read as gold from every
  // angle without washing the glass, which reflects the darker studio above
  const brassEnv = (() => { const pm = new THREE.PMREMGenerator(stage.renderer); const rt = pm.fromScene(new RoomEnvironment(), 0.03); pm.dispose(); return rt.texture; })();

  // uniforms shared by every material that heats / polishes (one set of objects, referenced by all programs)
  const H = spec.heat;
  const shared = {
    uFireX: { value: -9 }, uFireLevel: { value: 0 }, uHeatAhead: { value: 0.07 }, uHeatTail: { value: 0.42 },
    uGlass0: { value: 0.04 }, uGlass1: { value: 0.13 }, uPolishZ: { value: -9 }, uPolishOn: { value: 0 },
    uRamp0: { value: C3(H.ramp[0]) }, uRamp1: { value: C3(H.ramp[1]) }, uRamp2: { value: C3(H.ramp[2]) }, uRamp3: { value: C3(H.ramp[3]) }, uRamp4: { value: C3(H.ramp[4]) },
  };

  // ---------------------------------------------------------------- the set: maple bench + plaster wall
  function room() {
    const R = spec.room, g = new THREE.Group();
    const Wd = spec.wood;
    const benchTex = woodTexture({ size: 1024, boards: 5, seed: 200, contrast: 0.2, dark: pre(Wd.dark), mid: pre(Wd.mid), light: pre(Wd.light), seam: pre(Wd.seam), repeat: R.bench.repeat });
    const benchMat = materials.bench.clone(); benchMat.map = benchTex;
    const bench = new THREE.Mesh(new THREE.PlaneGeometry(R.bench.w, R.bench.d), benchMat);
    bench.rotation.x = -Math.PI / 2; bench.receiveShadow = true;
    g.add(bench);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wall.w, R.wall.h), materials.wall);
    wall.position.set(0, R.wall.h / 2, R.wall.z); wall.receiveShadow = true;
    g.add(wall);
    return g;
  }

  // ---------------------------------------------------------------- brass wire: flat-topped ribbon along a 2D path
  /** wireGeometry(pts (design x,y), closed, centroid) -> BufferGeometry in pivot space (world x, z = -y), with aS (0..1 arc) */
  function wireGeometry(pts, closed, cen) {
    const w = D.wireW / 2, h = D.wireH, bev = 0.0022, sink = -0.003;
    // profile edges (b across, n up) with their outward normals: right side, right bevel, top, left bevel, left side
    const prof = [
      [[w, sink], [w, h - bev], [1, 0]],
      [[w, h - bev], [w - bev, h], [0.7071, 0.7071]],
      [[w - bev, h], [-w + bev, h], [0, 1]],
      [[-w + bev, h], [-w, h - bev], [-0.7071, 0.7071]],
      [[-w, h - bev], [-w, sink], [-1, 0]],
    ];
    const n = pts.length, X = pts.map((p) => [p[0] - cen[0], -(p[1] - cen[1])]); // pivot-space x, z
    const S = [0];
    for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(X[i][0] - X[i - 1][0], X[i][1] - X[i - 1][1]));
    const L = S[n - 1] + (closed ? Math.hypot(X[0][0] - X[n - 1][0], X[0][1] - X[n - 1][1]) : 0);
    // side direction per point (miter), in the xz plane: B = T x up -> (T.z, -T.x)... with T = (tx, tz): B = (-tz, tx)
    const side = [], scale = [];
    const seg = (i) => { const a = X[i], b = X[(i + 1) % n]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    for (let i = 0; i < n; i++) {
      const tp = closed ? seg((i - 1 + n) % n) : seg(Math.max(0, i - 1)), tn = closed ? seg(i) : seg(Math.min(n - 2, i));
      const bp = [-tp[1], tp[0]], bn = [-tn[1], tn[0]];
      let m = [bp[0] + bn[0], bp[1] + bn[1]]; const ml = Math.hypot(m[0], m[1]) || 1; m = [m[0] / ml, m[1] / ml];
      side.push(m); scale.push(1 / Math.max(0.35, m[0] * bn[0] + m[1] * bn[1]));
    }
    const pos = [], nor = [], aS = [], idx = [];
    const rows = closed ? n + 1 : n;
    for (const [q0, q1, qn] of prof) {
      const base = pos.length / 3;
      for (let r = 0; r < rows; r++) {
        const i = r % n, s = r === n ? L : S[i];
        const m = side[i], k = scale[i];
        for (const q of [q0, q1]) {
          pos.push(X[i][0] + m[0] * q[0] * k, q[1], X[i][1] + m[1] * q[0] * k);
          nor.push(m[0] * qn[0], qn[1], m[1] * qn[0]);
          aS.push(s / L);
        }
      }
      for (let r = 0; r < rows - 1; r++) { const a = base + r * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); } // outward winding
    }
    if (!closed) { // flat end caps
      for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
        const t = seg(i === 0 ? 0 : n - 2), m = side[i], base = pos.length / 3;
        const ring = [[w, sink], [w, h - bev], [w - bev, h], [-w + bev, h], [-w, h - bev], [-w, sink]];
        for (const q of ring) { pos.push(X[i][0] + m[0] * q[0], q[1], X[i][1] + m[1] * q[0]); nor.push(t[0] * sg, 0, t[1] * sg); aS.push(i === 0 ? 0 : 1); }
        for (let k = 1; k < ring.length - 1; k++) idx.push(...(sg > 0 ? [base, base + k + 1, base + k] : [base, base + k, base + k + 1]));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("aS", new THREE.Float32BufferAttribute(aS, 1));
    g.setIndex(idx);
    return g;
  }

  const Pl = spec.polish;
  function brassMaterial(glint) {
    const m = materials.brass.clone();
    m.envMap = brassEnv;
    m.envMapIntensity = Pl.brassEnv;
    const U = { uScaleCol: { value: C3(H.brassScale) }, uScaleRough: { value: H.brassScaleRough }, uPolRough: { value: Pl.wireRough }, uFlash: { value: Pl.flash }, uFlashLen: { value: Pl.flashLen }, uGlintS: { value: 0 }, uGlintA: { value: 0 }, uGlintLen: { value: Pl.glintLen }, uGlintK: { value: glint ? Pl.glint : 0 }, uHeatK: { value: H.strength * H.wire } };
    m.userData.u = U;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aS;\nvarying float vS;\nvarying vec3 vWP;\nvarying vec3 vON;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvS = aS;\nvON = normal;\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying float vS;\nvarying vec3 vWP;\nvarying vec3 vON;\nuniform vec3 uScaleCol;\nuniform float uScaleRough, uPolRough, uFlash, uFlashLen, uGlintS, uGlintA, uGlintLen, uGlintK, uHeatK;\n${HEAT_GLSL}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          float bTop = smoothstep(0.55, 0.95, vON.y);
          float bPol = polishedAt(vWP.xz);
          float bScale = smoothstep(0.08, 0.45, fireBehind(vWP.xz)) * (1.0 - bPol);
          diffuseColor.rgb = mix(diffuseColor.rgb, uScaleCol, bScale);`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, uScaleRough, bScale);
          roughnessFactor = mix(roughnessFactor, uPolRough, bPol * (0.35 + 0.65 * bTop));`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          {
            float hh = heatAt(vWP.xz);
            totalEmissiveRadiance += heatColour(hh) * hh * uHeatK;
            float behind = uPolishZ - (vWP.z + 0.02 * sin(vWP.x * 9.0));
            float fl = bTop * smoothstep(-0.01, 0.01, behind) * exp(-max(behind, 0.0) / uFlashLen) * uPolishOn;
            totalEmissiveRadiance += diffuseColor.rgb * fl * uFlash;
            float gd = (vS - uGlintS) / uGlintLen;
            totalEmissiveRadiance += vec3(1.0, 0.93, 0.78) * exp(-gd * gd) * uGlintA * uGlintK * (0.35 + 0.65 * bTop);
          }`);
    };
    m.customProgramCacheKey = () => "cloisonne-brass";
    return m;
  }

  // ---------------------------------------------------------------- the enamel: displaced grid over the disc
  const E = spec.enamel;
  function enamelMesh(plan) {
    const ras = plan.raster, N = ras.N, NN = N * N;
    const idData = new Uint8Array(NN * 4), fData = new Uint8Array(NN * 4);
    for (let k = 0; k < NN; k++) {
      idData[k * 4] = ras.id[k]; idData[k * 4 + 3] = 255;
      fData[k * 4] = ras.arrival[k]; fData[k * 4 + 1] = ras.dist[k]; fData[k * 4 + 3] = 255;
    }
    const mk = (data, filter) => {
      const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.minFilter = t.magFilter = filter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
      return t;
    };
    const idTex = mk(idData, THREE.NearestFilter), fieldTex = mk(fData, THREE.LinearFilter);
    const MAXC = 72, cells = plan.cells;
    if (cells.length > MAXC) throw new Error("cloisonne: too many cells");
    const cellState = Array.from({ length: MAXC }, () => new THREE.Vector4(0, 0, 0, 0));
    const cellCol = Array.from({ length: MAXC }, (_, c) => (cells[c]?.colour ? C3(P[cells[c].colour]) : new THREE.Color(0, 0, 0)));
    const U = {
      uId: { value: idTex }, uField: { value: fieldTex }, uCell: { value: cellState }, uCol: { value: cellCol },
      uN: { value: N }, uR: { value: D.R }, uTexel: { value: ras.h }, uWireH: { value: D.wireH }, uPaste: { value: D.paste }, uSink: { value: D.sink },
      uMenP: { value: E.meniscus.paste }, uMenG: { value: E.meniscus.glass }, uMenW: { value: E.meniscus.width },
      uPasteWhite: { value: C3(E.pasteWhite) }, uPasteMix: { value: E.pasteMix }, uPasteRough: { value: E.pasteRough },
      uGrain: { value: new THREE.Vector4(E.grain.freq, E.grain.amp, E.grain.bump, E.grain.speck) },
      uGlassRough: { value: E.glassRough }, uGlassCoat: { value: E.glassCoat }, uGlassCoatRough: { value: E.glassCoatRough },
      uGlassDeep: { value: E.glassDeep }, uGlassGlow: { value: E.glassGlow },
      uDepth: { value: new THREE.Vector3(...E.depth) }, uMottle: { value: new THREE.Vector2(E.mottle.freq, E.mottle.amp) },
      uCopperMetal: { value: E.copperMetal }, uCopper: { value: C3(P.copper) }, uOxide: { value: C3(H.oxide) }, uCopperRough: { value: E.copperRough },
      uHeatK: { value: H.strength * H.enamel }, uHeatCu: { value: H.strength * H.copper },
    };
    const m = materials.enamel.clone();
    m.userData.u = U;
    const FUNCS = `
      uniform sampler2D uId, uField;
      uniform vec4 uCell[${MAXC}];
      uniform vec3 uCol[${MAXC}];
      uniform float uN, uR, uTexel, uWireH, uPaste, uSink, uMenP, uMenG, uMenW;
      ${HEAT_GLSL}
      vec2 xzToUv(vec2 xz) { return vec2(xz.x / (2.0 * uR) + 0.5, -xz.y / (2.0 * uR) + 0.5); }
      float eHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float eNoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(eHash(i), eHash(i + vec2(1.0, 0.0)), u.x), mix(eHash(i + vec2(0.0, 1.0)), eHash(i + vec2(1.0, 1.0)), u.x), u.y); }
      // paste cover for cell state cs at xz: 0 = bare copper .. 1 = full; the front is roughened by a little noise
      float pasteCover(vec2 xz, float arr, vec4 cs) { return (1.0 - smoothstep(cs.x - 0.4, cs.x, arr + 0.1 * (eNoise(xz * 14.0) - 0.5))) * cs.y; }
      int cellAt(vec2 uv) { ivec2 ij = clamp(ivec2(uv * uN), ivec2(0), ivec2(int(uN) - 1)); return int(texelFetch(uId, ij, 0).r * 255.0 + 0.5); }
      // enamel surface height above the copper floor (metres) for cell state cs at xz
      float enamelH(vec2 xz, vec4 cs) {
        vec4 f = textureLod(uField, xzToUv(xz), 0.0);
        float d = f.g * 255.0 / 8.0 * uTexel;
        float cover = pasteCover(xz, f.r, cs);
        float men = exp(-d / uMenW);
        float hp = uWireH * (uPaste * cover + uMenP * men * cover);
        float hg = uWireH * (uPaste * uSink + uMenG * men) * cover;
        float hh = mix(hp, hg, glassAt(xz) * cs.y);
        hh = mix(hh, uWireH - 0.0009, polishedAt(xz) * cs.y);
        return min(hh, uWireH - 0.0009);
      }
    `;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\n${FUNCS}\nvarying vec3 vEP;\nvarying vec3 vTx;\nvarying vec3 vTy;\nvarying vec3 vTz;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          {
            vec2 xz = transformed.xz;
            int cid = cellAt(xzToUv(xz));
            float hh = enamelH(xz, uCell[cid]);
            transformed.y += hh;
            vEP = vec3(xz.x, hh, xz.y);
            vTx = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
            vTy = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
            vTz = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
          }`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${FUNCS}\nvarying vec3 vEP;\nvarying vec3 vTx;\nvarying vec3 vTy;\nvarying vec3 vTz;
          uniform vec3 uPasteWhite, uCopper, uOxide;
          uniform vec4 uGrain;
          uniform vec3 uDepth;
          uniform vec2 uMottle;
          uniform float uCopperMetal, uPasteMix, uPasteRough, uGlassRough, uGlassCoat, uGlassCoatRough, uGlassDeep, uGlassGlow, uCopperRough, uHeatK, uHeatCu;
          float ePres, eGlass, eRough, eMetal, eCoat, eCoatRough, eHeat;
          vec3 eNorm;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          {
            vec2 xz = vEP.xz;
            if (dot(xz, xz) > (uR - 0.011) * (uR - 0.011)) discard;
            int cid = cellAt(xzToUv(xz));
            vec4 cs = uCell[cid];
            vec3 jewel = uCol[cid];
            vec4 f = textureLod(uField, xzToUv(xz), 0.0);
            float cover = pasteCover(xz, f.r, cs);
            ePres = smoothstep(0.0, 0.14, cover);
            eGlass = glassAt(xz) * cs.y;
            float pol = polishedAt(xz);
            eHeat = heatAt(xz);
            // normal: finite differences of the same height function (+ paste grain)
            float e = uTexel * 2.5;
            float hxp = enamelH(xz + vec2(e, 0.0), cs), hxm = enamelH(xz - vec2(e, 0.0), cs);
            float hzp = enamelH(xz + vec2(0.0, e), cs), hzm = enamelH(xz - vec2(0.0, e), cs);
            vec2 gq = xz * uGrain.x;
            float g0 = eNoise(gq), gx = eNoise(gq + vec2(0.37, 0.0)), gz = eNoise(gq + vec2(0.0, 0.37));
            float grainK = uGrain.z * (1.0 - eGlass) * ePres;
            vec3 nO = normalize(vec3(-(hxp - hxm) / (2.0 * e) - (gx - g0) * grainK, 1.0, -(hzp - hzm) / (2.0 * e) - (gz - g0) * grainK));
            eNorm = normalize(nO.x * vTx + nO.y * vTy + nO.z * vTz);
            // colours: copper (fire-scaled after firing, polished back), paste (pastel, speckled), glass (deep)
            float oxide = smoothstep(0.08, 0.45, fireBehind(xz)) * (1.0 - pol);
            vec3 cu = mix(uCopper, uOxide, oxide * 0.85);
            float sp = eHash(floor(xz * uGrain.x * 0.9));
            vec3 paste = mix(jewel, uPasteWhite, uPasteMix) * (1.0 + uGrain.y * (g0 - 0.5) * 2.0) * (1.0 - uGrain.w * step(0.93, sp)) + uGrain.w * step(sp, 0.035);
            float dW = f.g * 255.0 / 8.0 * uTexel;
            float mot = eNoise(xz * uMottle.x) * 0.65 + eNoise(xz * uMottle.x * 3.1 + 7.0) * 0.35;
            vec3 glass = pow(max(jewel, vec3(0.0)), vec3(1.0 + 0.35 * uGlassDeep));
            glass *= mix(uDepth.x, uDepth.y, smoothstep(0.0, uDepth.z, dW)) * (1.0 + uMottle.y * (mot - 0.5) * 2.0);
            vec3 enam = mix(paste, glass, eGlass);
            // hot glass darkens under its own glow (the emissive carries it)
            enam *= 1.0 - 0.55 * clamp(eHeat * 1.6, 0.0, 1.0);
            cu *= 1.0 - 0.4 * clamp(eHeat * 1.6, 0.0, 1.0);
            diffuseColor.rgb = mix(cu, enam, ePres);
            eMetal = uCopperMetal * (1.0 - ePres);
            eRough = mix(mix(uCopperRough, 0.72, oxide), mix(uPasteRough, uGlassRough, eGlass), ePres);
            eCoat = ePres * eGlass * uGlassCoat;
            eCoatRough = uGlassCoatRough;
          }`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = eRough;")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = eMetal;")
        .replace("#include <normal_fragment_maps>", "normal = eNorm;")
        .replace("#include <clearcoat_normal_fragment_begin>", "vec3 clearcoatNormal = eNorm;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance += heatColour(eHeat) * eHeat * mix(uHeatCu, uHeatK, ePres);
          totalEmissiveRadiance += diffuseColor.rgb * uGlassGlow * eGlass * ePres;`)
        .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
          material.clearcoat = eCoat;
          material.clearcoatRoughness = max(eCoatRough, 0.0001);`);
    };
    m.customProgramCacheKey = () => "cloisonne-enamel";
    const geo = new THREE.PlaneGeometry(2 * D.R, 2 * D.R, 512, 512);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.y = D.thick + 0.0004;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData = { U, cellState };
    return mesh;
  }

  // ---------------------------------------------------------------- copper body (lathe) with heat + fire-scale
  function bodyMaterial() {
    const m = materials.copper.clone();
    const U = { uHeatCu: { value: H.strength * H.copper }, uOxide: { value: C3(H.oxide) } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vWP;\nuniform float uHeatCu;\nuniform vec3 uOxide;\n${HEAT_GLSL}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          float bOx = smoothstep(0.08, 0.45, fireBehind(vWP.xz)) * (1.0 - polishedAt(vWP.xz));
          diffuseColor.rgb = mix(diffuseColor.rgb, uOxide, bOx * 0.85);`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.72, bOx);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ float hh = heatAt(vWP.xz); totalEmissiveRadiance += heatColour(hh) * hh * uHeatCu; }");
    };
    m.customProgramCacheKey = () => "cloisonne-copper";
    return m;
  }

  // ---------------------------------------------------------------- the medallion: body + enamel + wires (+ stone)
  function medallion(plan) {
    const g = new THREE.Group();
    const R = D.R, T = D.thick, e = 0.014, Fc = plan.cfg.fire;
    shared.uHeatAhead.value = Fc.ahead; shared.uHeatTail.value = Fc.tail; shared.uGlass0.value = Fc.glass[0]; shared.uGlass1.value = Fc.glass[1];
    const prof = [[0, 0.002], [R - e, 0.002], [R - e * 0.3, e * 0.3], [R, e], [R, T - e], [R - e * 0.3, T - e * 0.3], [R - e, T], [0, T]];
    const body = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 160), bodyMaterial());
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    const enamel = enamelMesh(plan);
    g.add(enamel);
    const brass = brassMaterial(false);
    const wires = plan.wires.map((w) => {
      let cx = 0, cy = 0; for (const p of w.pts) { cx += p[0]; cy += p[1]; } cx /= w.pts.length; cy /= w.pts.length;
      const mat = w.kind === "numeral" ? brassMaterial(true) : brass;
      const mesh = new THREE.Mesh(wireGeometry(w.pts, w.closed, [cx, cy]), mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      const pivot = new THREE.Group();
      pivot.position.set(cx, T, -cy);
      pivot.add(mesh);
      // tilt axis: across the wire's long direction (seeded by id so neighbours lean differently)
      pivot.userData = { w, base: [cx, T, -cy], ax: (w.id * 2.39996) % (Math.PI * 2) };
      g.add(pivot);
      return pivot;
    });
    const st = stone();
    g.add(st);
    const lightBase = Object.values(lights).filter((l) => l?.isLight).map((l) => [l, l.intensity]);
    const envBase = spec.envIntensity;
    g.userData = {
      plan, wires, enamel, stone: st,
      update(t) {
        // wires
        for (const pv of wires) {
          const s = plan.wire(pv.userData.w.id, t);
          pv.visible = s.vis;
          const [bx, by, bz] = pv.userData.base;
          pv.position.set(bx, by + s.y, bz);
          const a = pv.userData.ax;
          pv.rotation.set(Math.cos(a) * s.tilt, 0, Math.sin(a) * s.tilt);
          const mm = pv.children[0].material;
          if (mm !== brass) { const gl = plan.glint(pv.userData.w.id, t); mm.userData.u.uGlintS.value = gl.s; mm.userData.u.uGlintA.value = gl.a; }
        }
        // cells
        const cs = enamel.userData.cellState;
        for (let c = 0; c < plan.cells.length; c++) cs[c].set(plan.spread(c, t), plan.cells[c].kind === "rim" ? 0 : 1, 0, 0);
        // firing
        const f = plan.fire(t);
        shared.uFireX.value = f.x; shared.uFireLevel.value = f.level;
        // polish
        const sn = plan.stone(t);
        shared.uPolishZ.value = sn.front; shared.uPolishOn.value = sn.on;
        st.visible = sn.vis;
        st.position.set(sn.x, T + D.wireH + st.userData.h / 2 + sn.y, sn.z);
        // room light dips while the disc glows
        const dim = 1 - (1 - H.dim) * envelope(t, plan.cfg.fire.t0 - 0.1, plan.cfg.fire.off[1], 0.45, 0.55, "inOutSine", "inOutSine");
        for (const [l, b] of lightBase) l.intensity = b * dim;
        stage.scene.environmentIntensity = envBase * (0.5 + 0.5 * dim);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- polishing stone (alundum bar)
  function stone() {
    const L = 2.3, Hh = 0.11, W = 0.2;
    const tex = noiseTexture({ size: 256, scale: 48, octaves: 3, seed: 2001, colorA: pre("#85878c"), colorB: pre("#c3c5ca"), contrast: 1.4, repeat: [9, 1] });
    const m = materials.stone.clone(); m.map = tex;
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(L, Hh, W, 3, 0.012), m);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData = { h: Hh };
    mesh.visible = false;
    return mesh;
  }

  // ---------------------------------------------------------------- bench props: paste dishes, wire coil, spatula
  function props() {
    const g = new THREE.Group();
    const dishProf = [[0, 0.002], [0.17, 0.002], [0.2, 0.012], [0.215, 0.07], [0.205, 0.075], [0.19, 0.03], [0.16, 0.018], [0, 0.018]];
    const dishGeo = new THREE.LatheGeometry(dishProf.map(([r, y]) => new THREE.Vector2(r, y)), 64);
    const keys = ["cobalt", "turquoise", "emerald", "ruby", "ivory"];
    const places = [[-1.45, -1.62], [-0.74, -1.84], [0.02, -1.92], [0.78, -1.84], [1.48, -1.62]];
    keys.forEach((k, i) => {
      const d = new THREE.Mesh(dishGeo, materials.porcelain);
      d.position.set(places[i][0], 0, places[i][1]); d.castShadow = d.receiveShadow = true; g.add(d);
      const pm = new THREE.MeshStandardMaterial({ color: new THREE.Color(P[k]).lerp(new THREE.Color(spec.enamel.pasteWhite), spec.enamel.pasteMix), roughness: 0.95 });
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.16, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), pm);
      mound.scale.set(1, 0.32, 1); mound.position.set(places[i][0], 0.016, places[i][1]); mound.receiveShadow = true; g.add(mound);
    });
    // brass wire coil (a flat helix of wire)
    const pts = [];
    for (let i = 0; i <= 900; i++) { const a = (i / 900) * Math.PI * 2 * 9, r = 0.2 + 0.0025 * Math.sin(a * 3.1); pts.push(new THREE.Vector3(r * Math.cos(a), 0.012 + (i / 900) * 0.11, r * Math.sin(a))); }
    const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 1400, 0.0075, 6, false), materials.brass);
    coil.position.set(-1.72, 0, 0.55); coil.castShadow = coil.receiveShadow = true; g.add(coil);
    // a small steel spatula
    const blade = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.012, 0.07, 2, 0.005), materials.steel);
    blade.position.set(1.72, 0.006, 0.62); blade.rotation.y = 0.5; blade.castShadow = true; g.add(blade);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.42, 20), new THREE.MeshStandardMaterial({ color: "#5b3a24", roughness: 0.55 }));
    handle.rotation.z = Math.PI / 2; handle.rotation.y = 0.5; handle.position.set(1.72 + 0.4 * Math.cos(0.5), 0.026, 0.62 - 0.4 * Math.sin(0.5));
    handle.castShadow = true; g.add(handle);
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: enamel cartouche, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - 190;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const lozenge = (x, cx, cy, s, fill) => {
      x.beginPath(); x.moveTo(cx - s, cy); x.lineTo(cx, cy - s * 0.62); x.lineTo(cx + s, cy); x.lineTo(cx, cy + s * 0.62); x.closePath();
      x.fillStyle = fill; x.fill(); x.lineWidth = 2.5; x.strokeStyle = Q.edge; x.stroke();
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(40,24,10,0.35)"; x.beginPath(); x.roundRect(ox + 3, oy + 6, pw, ph, 16); x.fill();
      const gr = x.createLinearGradient(0, oy, 0, oy + ph);
      gr.addColorStop(0, Q.plate2); gr.addColorStop(0.55, Q.plate); gr.addColorStop(1, Q.plate);
      x.fillStyle = gr; x.beginPath(); x.roundRect(ox, oy, pw, ph, 16); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 14); x.stroke();
      x.lineWidth = 1.6; x.beginPath(); x.roundRect(ox + 10, oy + 10, pw - 20, ph - 20, 9); x.stroke();
      // cloisonné end pieces: a ruby lozenge with an ivory dot, left and right
      for (const cx of [ox + 50, ox + pw - 50]) {
        lozenge(x, cx, oy + ph / 2, 26, "#b3132f");
        x.beginPath(); x.arc(cx, oy + ph / 2, 6.5, 0, Math.PI * 2); x.fillStyle = "#f2ead3"; x.fill(); x.lineWidth = 2; x.strokeStyle = Q.edge; x.stroke();
      }
      x.save(); x.beginPath(); x.rect(ox + 92, oy + 12, pw - 184, ph - 24); x.clip();
      x.textBaseline = "middle"; x.textAlign = "center";
      const tx = ox + pw / 2, roll = ph * 0.9;
      const lineAt = (s, size, dy) => {
        x.font = `${Q.weight} ${size}px ${Q.font}`;
        x.fillStyle = "rgba(0,0,0,0.35)"; x.fillText(s, tx + 1.5, oy + ph / 2 + size * 0.04 + dy + 2);
        x.fillStyle = Q.ink; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy);
      };
      if (st.e < 1) lineAt(st.a, st.sa, -st.e * roll);
      if (st.b) lineAt(st.b, st.sb, (1 - st.e) * roll);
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

  const props_ = { room, medallion, stone, props, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props: props_, factories: {}, sfx: spec.sfx,
    studio, plan: cellPlan, motion: cellPlan,
  };
}
