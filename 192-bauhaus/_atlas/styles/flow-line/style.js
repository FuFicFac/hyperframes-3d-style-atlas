// styles/flow-line/style.js — "Flow Line" (style contract, kit-api §3): news-explainer map graphics as a 3D terrain
// slab. The look lives in spec.js; WHERE everything is and WHEN things happen lives in river-plan.js (THREE-free
// planner shared with the SCORE). The scene builds the plan once and hands it to these props:
//   - terrain(plan): the carved height grid as one mesh (vertex colours = the dusty "satellite" stand-in), with a
//     shader that fades the fertile strip where less water arrives and washes / dims whole countries; the sea plane.
//   - river(plan): ONE strip mesh along the river; its fragment shader evaluates the flow budget per pixel (the same
//     closed form as plan.flowAt) so the ribbon draws on, glows and steps thinner below each landed dam.
//   - markers(plan): instanced triangles on the banks pointing downstream (pop in downstream order).
//   - dams(plan): coral bars that drop, squash and send a ring; borders(plan): hairline screen-space lines draped on
//     the land; names(plan): big wide-tracked semi-transparent caps floating over each country, casting real shadows;
//     ring(plan): the amber accent at the delta in the last beat; caption(): one overlay plate, labels roll.
// Props never animate themselves: the scene calls update(t) from renderAt.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { clamp, smoothstep, ease } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { screenLines } from "../../kit/lines.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { paintPixels, canvasTexture, uploadTexture } from "../../kit/textures.js";
import { fbm2 } from "../../kit/noise.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import * as plan from "./river-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex) => new THREE.Color(hex); // three converts sRGB hex to the linear working space

/** GLSL: the flow budget (fraction of the source's water at arc length s) — mirrors plan.flowAt */
const FLOW_GLSL = /* glsl */ `
uniform float uDamS[3]; uniform float uKeep[3]; uniform float uFront[3]; uniform float uSoft;
float flowFrac(float s) {
  float f = 1.0;
  for (int k = 0; k < 3; k++) {
    float on = step(uDamS[k], s);
    f -= uKeep[k] * on * smoothstep(-uSoft, 0.0, uFront[k] - (s - uDamS[k]));
  }
  return f;
}
// the same budget eased over ~0.4 m below each dam (the land beside the river has no hard edge at the bar)
float flowFracSoft(float s) {
  float f = 1.0;
  for (int k = 0; k < 3; k++) {
    float on = smoothstep(uDamS[k] - 0.05, uDamS[k] + 0.4, s);
    f -= uKeep[k] * on * smoothstep(-uSoft, 0.0, uFront[k] - (s - uDamS[k]));
  }
  return f;
}`;

const RIBBON_VS = /* glsl */ `
attribute float aS; attribute float aLat;
uniform float uDamS[3]; uniform float uLakeY[3]; uniform float uLakeLen; uniform float uLift;
varying float vS; varying float vLat;
void main() {
  vS = aS; vLat = aLat;
  vec3 p = position;
  // behind a dam the water stands as a flat lake (the terrain clips its shore)
  for (int k = 0; k < 3; k++) {
    float inside = step(uDamS[k] - uLakeLen, aS) * step(aS, uDamS[k]);
    p.y = mix(p.y, max(p.y, uLakeY[k] + uLift), inside);
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const RIBBON_FS = /* glsl */ `
${FLOW_GLSL}
uniform float uHead, uEnd, uFade, uW0, uTaper0, uTaperLen, uHalo, uHaloA, uTime, uFlowV, uStreak, uStreakAmt, uCoreGain, uEmit, uHeadGlow;
uniform float uLakeK[3]; uniform float uLakeLen, uLakeW, uLakeShape, uLakeDeep;
uniform vec3 uWater; uniform vec3 uCore;
varying float vS; varying float vLat;
float lakeExtra(float s, float side) {
  float e = 0.0;
  for (int k = 0; k < 3; k++) {
    float u = clamp((uDamS[k] - s) / uLakeLen, 0.0, 1.0);
    float inside = step(1e-4, u) * step(u, 0.9999);
    // an irregular shore: two seeded lobes per bank (differ left / right and per dam)
    float fk = float(k);
    float lobe = 0.78 + 0.22 * sin(7.5 * s + 2.3 * side + 1.7 * fk);
    e += uLakeK[k] * uLakeW * inside * sin(3.14159265 * pow(u, uLakeShape)) * lobe;
  }
  return e;
}
void main() {
  float s = vS;
  float a = abs(vLat);
  float aa = max(fwidth(vLat), 1e-5);
  float ff = flowFrac(s);
  float taper = mix(uTaper0, 1.0, smoothstep(0.0, uTaperLen, s));
  float side = vLat < 0.0 ? -1.0 : 1.0;
  float lx = lakeExtra(s, side);
  float hw = 0.5 * uW0 * ff * taper + lx;
  // rounded cap at the draw head
  float dh = max(0.0, s - (uHead - hw));
  float lim = sqrt(max(0.0, hw * hw - dh * dh));
  float drawn = step(s, uHead);
  float core = (1.0 - smoothstep(lim - aa, lim + aa, a)) * drawn;
  float halo = exp(-max(0.0, a - lim) / uHalo) * (1.0 - core) * drawn * step(1e-4, lim);
  // colour: mid-blue body, a lighter line down the middle, slow streaks travelling downstream
  float mid = 1.0 - clamp(a / max(lim, 1e-4), 0.0, 1.0);
  float streak = 0.5 + 0.5 * sin(6.2831853 * (s - uFlowV * uTime) / uStreak);
  vec3 col = mix(uWater, uCore, mid * mid * uCoreGain * (1.0 - uStreakAmt + uStreakAmt * streak)) * uEmit;
  col *= 1.0 - uLakeDeep * smoothstep(0.0, 0.12, lx) * (1.0 - mid * 0.6);  // a lake reads a little deeper
  // the head glows while it travels
  float head = exp(-max(0.0, uHead - s) / 0.18) * uHeadGlow;
  col += uCore * head;
  float fade = 1.0 - smoothstep(uEnd - uFade, uEnd, s);
  float alpha = clamp(core + halo * uHaloA, 0.0, 1.0) * fade;
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const PAL = spec.palette, LK = spec.look;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  stage.scene.background = new THREE.Color(PAL.bg);
  if (lights.sun) lights.sun.castShadow = true;
  const sunSpec = spec.lights.find((l) => l.id === "sun");
  const sunDir = new THREE.Vector3(...sunSpec.position).sub(new THREE.Vector3(...sunSpec.target)).normalize();

  // shared flow uniforms (terrain strip + ribbon read the same values)
  const FU = {
    uDamS: { value: [1e9, 1e9, 1e9] }, uKeep: { value: [0, 0, 0] }, uFront: { value: [-1e9, -1e9, -1e9] }, uSoft: { value: 0.14 },
  };
  function setFlow(R, t) {
    R.dams.forEach((d, k) => {
      FU.uDamS.value[k] = d.s;
      FU.uKeep.value[k] = d.keep / R.budget.start;
      FU.uFront.value[k] = R.frontAt(k, t);
    });
    FU.uSoft.value = R.P.front.soft;
  }

  // ---------------------------------------------------------------- the terrain slab + the sea
  /** terrain(R) -> { group, update(t) } */
  function terrain(R) {
    const G = R.grid, { nx, nz, cell: C } = G;
    const N = nx * nz;
    const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 3);
    const near = new Float32Array(N * 2), cty = new Float32Array(N * 3);
    const c = {
      sand: lin(PAL.sand), sandDark: lin(PAL.sandDark), sandWarm: lin(PAL.sandWarm), rock: lin(PAL.rock), rockDark: lin(PAL.rockDark),
      bed: lin(PAL.bed), beach: lin(PAL.beach), seaDeep: lin(PAL.seaDeep), seaShelf: lin(PAL.seaShelf),
    };
    const mix3 = (o, a, b, u) => { o[0] = a.r + (b.r - a.r) * u; o[1] = a.g + (b.g - a.g) * u; o[2] = a.b + (b.b - a.b) * u; return o; };
    const lerpInto = (o, b, u) => { o[0] += (b.r - o[0]) * u; o[1] += (b.g - o[1]) * u; o[2] += (b.b - o[2]) * u; };
    const tmp = [0, 0, 0];
    const H = G.H, HB = G.HB, SEA = R.P.sea.level;
    for (let j = 0; j < nz; j++) {
      const z = G.z0 + j * C;
      const m = R.mountainW(z);
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i, x = G.x0 + i * C, h = H[k];
        // the sea floor is flattened just under the water line: the sea is a flat sheet, the coast is drawn analytically
        const wet = h < SEA;
        pos[3 * k] = x; pos[3 * k + 1] = wet ? SEA - 0.002 : h; pos[3 * k + 2] = z;
        const i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nz - 1, j + 1);
        const hx = (Math.max(SEA, H[j * nx + i1]) - Math.max(SEA, H[j * nx + i0])) / ((i1 - i0) * C), hz = (Math.max(SEA, H[j1 * nx + i]) - Math.max(SEA, H[j0 * nx + i])) / ((j1 - j0) * C);
        const flat = 1 - smoothstep(SEA, SEA + LK.beachFlat, h);  // beach: lean the normal up (no faceted teeth)
        const fx = -hx * (1 - flat), fz = -hz * (1 - flat), l = Math.sqrt(fx * fx + 1 + fz * fz);
        nor[3 * k] = fx / l; nor[3 * k + 1] = 1 / l; nor[3 * k + 2] = fz / l;
        const slope = Math.sqrt(hx * hx + hz * hz);
        const i2 = Math.max(0, i - 2), i3 = Math.min(nx - 1, i + 2), j2 = Math.max(0, j - 2), j3 = Math.min(nz - 1, j + 2);
        // cavity from the UNcarved ground (the carve's crease lines would otherwise dot the bank tops)
        const lap = (Math.max(SEA, HB[j * nx + i2]) + Math.max(SEA, HB[j * nx + i3]) + Math.max(SEA, HB[j2 * nx + i]) + Math.max(SEA, HB[j3 * nx + i]) - 4 * Math.max(SEA, HB[k])) / (4 * C * C);
        const cav = 1 + LK.cavity.k * Math.max(-LK.cavity.max, Math.min(LK.cavity.max, -lap));
        // colour
        {  // land colours everywhere: the shader paints the sea from the analytic coastline
          const p1 = fbm2(x / LK.patch + 4.1, z / LK.patch + 8.3, { seed: 1785, octaves: 3, period: 4096 });
          const p2 = fbm2(x / (LK.patch * 0.45) + 1.9, z / (LK.patch * 0.45) + 2.2, { seed: 1786, octaves: 2, period: 4096 });
          mix3(tmp, c.sand, c.sandDark, smoothstep(0.38, 0.72, p1) * LK.patchMix);
          lerpInto(tmp, c.sandWarm, smoothstep(0.45, 0.8, p2) * LK.warmMix);
          // high ground: pale rock, darker in the steep and the creases
          const hi = smoothstep(LK.rockFrom, LK.rockTo, h) * (0.4 + 0.6 * m);
          lerpInto(tmp, c.rock, hi * 0.85);
          lerpInto(tmp, c.rockDark, smoothstep(LK.steep[0], LK.steep[1], slope) * (0.25 + 0.55 * m) * LK.steepMix);
          // beach and the dry river bed / delta silt
          lerpInto(tmp, c.beach, (1 - smoothstep(0.0, LK.beach, h - SEA)) * 0.8);
          const d = G.NEAR_D[k], s = G.NEAR_S[k];
          if (s >= 0) lerpInto(tmp, c.bed, (1 - smoothstep(R.river.floorW(s) - 0.01, R.river.floorW(s) + 0.05, d)) * 0.9);
          const v = (0.96 + 0.08 * p2) * cav;
          tmp[0] *= v; tmp[1] *= v; tmp[2] *= v;
        }
        col[3 * k] = tmp[0]; col[3 * k + 1] = tmp[1]; col[3 * k + 2] = tmp[2];
        near[2 * k] = G.NEAR_S[k]; near[2 * k + 1] = G.NEAR_D[k];
        const ci = G.CTY[k];
        cty[3 * k] = ci === 0 ? 1 : 0; cty[3 * k + 1] = ci === 1 ? 1 : 0; cty[3 * k + 2] = ci === 2 ? 1 : 0;
      }
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let q = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
      idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("aNear", new THREE.BufferAttribute(near, 2));
    geo.setAttribute("aCty", new THREE.BufferAttribute(cty, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const detailTex = canvasTexture(paintPixels(256, (u, v) => {
      const a = fbm2(u * 8, v * 8, { seed: 1789, octaves: 5, period: 8 });
      return Math.min(1, Math.max(0, 0.5 + (a - 0.5) * 1.8));
    }), { srgb: false, anisotropy: 8 });
    detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping; detailTex.name = "terrainDetail";
    uploadTexture(stage, detailTex);
    const U = {
      ...FU,
      uFertile: { value: lin(PAL.fertile) }, uFertBed: { value: LK.fertile.bed }, uFertIn: { value: LK.fertile.inner }, uFertOut: { value: LK.fertile.outer }, uFertMix: { value: LK.fertile.mix },
      uFertMin: { value: LK.fertile.min }, uHead: { value: -1 },
      uCream: { value: lin(PAL.cream) }, uWash: { value: new THREE.Vector3() }, uDim: { value: new THREE.Vector3() },
      uWashMix: { value: LK.wash.mix }, uWashEmit: { value: LK.wash.emit }, uDimMix: { value: LK.dim.mix }, uDimTone: { value: LK.dim.tone },
      uSea: { value: SEA }, uCoast: { value: R.coast.z + R.coast.off },
      uWaves: { value: R.coast.waves.map((w) => new THREE.Vector3(w.amp, w.freq, w.ph)) },
      uDetail: { value: detailTex }, uDetailP: { value: new THREE.Vector2(1 / LK.detail.fine, 1 / LK.detail.coarse) }, uDetailAmt: { value: new THREE.Vector2(LK.detail.fineAmt, LK.detail.coarseAmt) },
      uShelf: { value: lin(PAL.seaShelf) }, uDeep: { value: lin(PAL.seaDeep) }, uShelfW: { value: LK.sea.shelf }, uSurf: { value: lin(PAL.surf) }, uSurfW: { value: LK.sea.surf },
    };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    mat.name = "terrain";
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aNear; attribute vec3 aCty;\nvarying vec2 vNear; varying vec3 vCty; varying vec2 vXZ;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvNear = aNear; vCty = aCty; vXZ = position.xz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
          ${FLOW_GLSL}
          varying vec2 vNear; varying vec3 vCty; varying vec2 vXZ;
          uniform vec3 uFertile; uniform float uFertBed, uFertIn, uFertOut, uFertMix, uFertMin, uHead;
          uniform vec3 uCream; uniform vec3 uWash; uniform vec3 uDim; uniform float uWashMix, uWashEmit, uDimMix, uDimTone, uSea;
          uniform sampler2D uDetail; uniform vec2 uDetailP; uniform vec2 uDetailAmt;
          uniform float uCoast; uniform vec3 uWaves[3]; uniform vec3 uShelf; uniform vec3 uDeep; uniform float uShelfW; uniform vec3 uSurf; uniform float uSurfW;
          float inlandAt(vec2 p) {
            float zc = uCoast;
            for (int k = 0; k < 3; k++) zc += uWaves[k].x * sin(uWaves[k].y * p.x + uWaves[k].z);
            return zc - p.y;
          }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          {
            // satellite grain: one tileable noise at two world scales (mipmapped, so it averages out in wide shots)
            float d1 = texture2D(uDetail, vXZ * uDetailP.x).r, d2 = texture2D(uDetail, vXZ * uDetailP.y + 0.37).r;
            diffuseColor.rgb *= 1.0 + uDetailAmt.x * (d1 - 0.5) * 2.0 + uDetailAmt.y * (d2 - 0.5) * 2.0;
            float inl = inlandAt(vXZ);
            float caa = max(fwidth(inl), 1e-5) * 0.75;
            float land = smoothstep(-caa, caa, inl);
            // fertile strip: as wide and as green as the water that reaches this station
            float ff = flowFracSoft(vNear.x);
            float reach = mix(uFertIn, uFertOut, ff);
            float strip = smoothstep(uFertBed, uFertBed + 0.05, vNear.y) * (1.0 - smoothstep(uFertIn, reach, vNear.y)) * step(0.0, vNear.x) * land;
            diffuseColor.rgb = mix(diffuseColor.rgb, uFertile, strip * uFertMix * mix(uFertMin, 1.0, ff));
            float w = dot(vCty, uWash) * land, dm = dot(vCty, uDim) * land;
            diffuseColor.rgb = mix(diffuseColor.rgb, uCream, w * uWashMix);
            float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum * uDimTone), dm * uDimMix);
            // the sea: shelf colour at the coast deepening offshore, a pale surf line on the water side
            vec3 seaC = mix(uShelf, uDeep, smoothstep(0.0, uShelfW, -inl));
            seaC = mix(seaC, uSurf, exp(max(0.0, -inl) / -uSurfW) * 0.55);
            diffuseColor.rgb = mix(seaC, diffuseColor.rgb, land);
          }`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance += uCream * dot(vCty, uWash) * uWashEmit * smoothstep(0.0, 0.02, inlandAt(vXZ));`);
    };
    mat.customProgramCacheKey = () => "flow-line-terrain";
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = "terrain"; mesh.castShadow = true; mesh.receiveShadow = true;
    const group = new THREE.Group(); group.name = "map";
    group.add(mesh);
    stage.scene.add(group);
    return {
      group, mesh, uniforms: U,
      update(t) {
        setFlow(R, t);
        const w = R.wash(t), d = R.dim(t);
        U.uWash.value.set(w, 0, 0);
        U.uDim.value.set(0, 0, d);
      },
    };
  }

  // ---------------------------------------------------------------- the river ribbon
  /** river(R) -> { mesh, update(t) } */
  function river(R) {
    const RV = R.river, RB = R.P.ribbon, LR = LK.river;
    const n = RV.n, RS = R.P.reservoir;
    const pos = new Float32Array(n * 2 * 3), aS = new Float32Array(n * 2), aLat = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const tg = R.tangentAt(RV.S[i]), nx = -tg[1], nz = tg[0];
      const nearLake = R.dams.some((d) => RV.S[i] > d.s - RS.len - 0.03 && RV.S[i] < d.s + 0.03);
      const half = 0.5 * RB.w0 + LR.haloWidth + (nearLake ? RS.extra : 0);
      const y = RV.lv[i] + RB.lift;
      for (let r = 0; r < 2; r++) {
        const sgn = r === 0 ? -1 : 1, v = 2 * i + r;
        pos[3 * v] = RV.X[i] + sgn * half * nx; pos[3 * v + 1] = y; pos[3 * v + 2] = RV.Z[i] + sgn * half * nz;
        aS[v] = RV.S[i]; aLat[v] = sgn * half;
      }
    }
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = 2 * i, b = a + 2; idx.push(a, a + 1, b, a + 1, b + 1, b); } // faces up
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aS", new THREE.BufferAttribute(aS, 1));
    geo.setAttribute("aLat", new THREE.BufferAttribute(aLat, 1));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const U = {
      ...FU,
      uHead: { value: -1 }, uEnd: { value: RV.L }, uFade: { value: LR.fade }, uW0: { value: RB.w0 }, uTaper0: { value: RB.taper0 }, uTaperLen: { value: RB.taperLen },
      uHalo: { value: LR.halo }, uHaloA: { value: LR.haloAlpha }, uTime: { value: 0 }, uFlowV: { value: LR.flowSpeed }, uStreak: { value: LR.streak },
      uStreakAmt: { value: LR.streakAmt }, uCoreGain: { value: LR.coreGain }, uEmit: { value: LR.emit }, uHeadGlow: { value: 0 },
      uWater: { value: lin(PAL.water) }, uCore: { value: lin(PAL.waterCore) },
      uLakeK: { value: [0, 0, 0] }, uLakeY: { value: [-9, -9, -9] }, uLakeLen: { value: RS.len }, uLakeW: { value: RS.extra }, uLakeShape: { value: RS.shape }, uLakeDeep: { value: LR.lakeDeep },
      uLift: { value: RB.lift },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: U, vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    mat.name = "ribbon";
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = "river"; mesh.renderOrder = 5; mesh.frustumCulled = false;
    stage.scene.add(mesh);
    return {
      mesh, uniforms: U,
      update(t) {
        const s = R.drawS(t);
        U.uHead.value = s <= 0 ? -1 : s >= RV.L ? RV.L + 1 : s;
        U.uTime.value = t;
        R.dams.forEach((d, k) => { U.uLakeK.value[k] = R.lakeK(k, t); U.uLakeY.value[k] = R.lakeY(k, t); });
        U.uHeadGlow.value = LR.headGlow * (1 - smoothstep(R.T.draw[1] - 0.25, R.T.draw[1] + 0.1, t));
        mesh.visible = s > 0;
      },
    };
  }

  // ---------------------------------------------------------------- bank markers (instanced triangles)
  function markers(R) {
    const MK = R.P.markers, sz = MK.size, th = LK.markerThick;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.62 * sz); shape.lineTo(0.5 * sz, -0.38 * sz); shape.lineTo(-0.5 * sz, -0.38 * sz); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false });
    geo.rotateX(Math.PI / 2); geo.translate(0, th, 0);
    const mat = materials.marker.clone(); mat.name = "markers";
    const c0 = mat.color.clone(), e0 = mat.emissiveIntensity;
    const lum = 0.2126 * c0.r + 0.7152 * c0.g + 0.0722 * c0.b;
    const cMid = new THREE.Color(lum, lum, lum).lerp(c0, 0.35); // the marker's own muted mid-tone (not the ground)
    const mesh = new THREE.InstancedMesh(geo, mat, R.markers.length);
    mesh.castShadow = true; mesh.receiveShadow = false; mesh.name = "markers";
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    stage.scene.add(mesh);
    return {
      mesh,
      update(t) {
        let any = false;
        for (const m of R.markers) {
          const k = R.popScale(m, t);
          if (k > 0) any = true;
          e.set(0, m.yaw, 0); qt.setFromEuler(e);
          v.set(m.x, m.y + 0.04 * (1 - Math.min(1, k)), m.z);
          sc.setScalar(Math.max(k, 1e-5));
          m4.compose(v, qt, sc); mesh.setMatrixAt(m.i, m4);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.visible = any;
        const k = R.markerDim(t) * LK.markerDim;
        mat.color.copy(c0).lerp(cMid, k);
        mat.emissiveIntensity = e0 * (1 - k);
      },
    };
  }

  // ---------------------------------------------------------------- dams
  function dams(R) {
    const D = LK.dam;
    const group = new THREE.Group(); group.name = "dams";
    const items = R.dams.map((d) => {
      const len = 2 * d.fw + D.overhang;
      const g = new THREE.Group(); g.name = `dam${d.k}`;
      const bar = new THREE.Mesh(new RoundedBoxGeometry(len, D.height, D.thick, 3, D.radius), materials.dam);
      bar.castShadow = true; bar.receiveShadow = true;
      g.add(bar);
      g.position.set(d.p[0], d.p[1] - R.P.channel.under + D.height / 2 - D.sink, d.p[2]);
      g.rotation.y = Math.atan2(d.tg[0], d.tg[1]);
      // the landing ring is a graphic pulse on the water: drawn over the banks (no depth test) so it never breaks into dashes
      const ringMat = new THREE.MeshBasicMaterial({ color: PAL.dam, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
      ringMat.name = `damRing${d.k}`;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 64), ringMat);
      ring.rotation.x = -Math.PI / 2; ring.position.set(d.p[0], d.p[1] + 0.01, d.p[2]); ring.renderOrder = 6; ring.name = `damRing${d.k}`;
      group.add(g, ring);
      return { d, g, bar, ring, base: g.position.y };
    });
    stage.scene.add(group);
    return {
      group,
      update(t) {
        for (const it of items) {
          const P = R.damPose(it.d, t);
          it.g.visible = P.on;
          it.g.position.y = it.base + P.y;
          it.bar.scale.set(1 / Math.sqrt(P.sq), P.sq, 1 / Math.sqrt(P.sq));
          const e = t - it.d.land;
          const u = clamp(e / D.ringDur);
          it.ring.visible = e > 0 && u < 1;
          const r = D.ring0 + (D.ring1 - D.ring0) * ease.outCubic(u);
          it.ring.scale.set(r, r, r);
          it.ring.material.opacity = 0.85 * (1 - u) * (1 - u);
        }
      },
    };
  }

  // ---------------------------------------------------------------- borders (hairlines draped on the land)
  function borders(R) {
    const polys = R.borderLines.flat();
    const mesh = screenLines(stage, polys, { width: LK.border.width, color: PAL.border, level: LK.border.level, depth: "visible", bias: 0.02, blending: "normal", name: "borders", renderOrder: 4 });
    stage.scene.add(mesh);
    return { mesh, update() {} };
  }

  // ---------------------------------------------------------------- country names (floating, real shadows)
  function names(R) {
    const NM = LK.names;
    const group = new THREE.Group(); group.name = "names";
    const items = R.names.map((n) => {
      const fpx = NM.fontPx, track = NM.tracking * fpx;
      const mc = newCanvas(8, 8), mx = canvas2d(mc);
      const font = `${spec.text.weight} ${fpx}px ${spec.text.font}`;
      mx.font = font; if ("letterSpacing" in mx) mx.letterSpacing = `${track}px`;
      const tw = Math.ceil(mx.measureText(n.text).width), pad = Math.round(fpx * 0.25);
      const W = tw + 2 * pad, Hc = Math.round(fpx * 1.2) + 2 * pad;
      const cv = newCanvas(W, Hc), x = canvas2d(cv);
      x.font = font; if ("letterSpacing" in x) x.letterSpacing = `${track}px`;
      x.fillStyle = PAL.name; x.textBaseline = "middle"; x.textAlign = "left";
      // letterSpacing adds space after the last glyph too: centre the ink, not the advance
      x.fillText(n.text, pad + track / 2, Hc / 2 + fpx * 0.04);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: NM.opacity, depthWrite: false, toneMapped: false });
      mat.name = `name:${n.text}`;
      const hWorld = NM.height * (Hc / (fpx * 1.2));
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(hWorld * (W / Hc), hWorld), mat);
      mesh.rotation.set(-Math.PI / 2, 0, 0, "YXZ");
      mesh.rotation.order = "YXZ"; mesh.rotation.y = R.P.nameYaw;
      mesh.position.set(n.x, n.y, n.z);
      mesh.castShadow = false; mesh.renderOrder = 7; mesh.name = `name:${n.text}`;
      // the shadow comes from an invisible twin with an alpha test (three copies the CASTER material's alphaTest into
      // the depth pass, so the visible, softly-blended label could only cast its whole rectangle)
      const casterMat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
      casterMat.shadowSide = THREE.DoubleSide; casterMat.name = `nameShadow:${n.text}`;
      const caster = new THREE.Mesh(mesh.geometry, casterMat);
      caster.rotation.copy(mesh.rotation); caster.position.copy(mesh.position);
      caster.castShadow = true; caster.name = `nameShadow:${n.text}`;
      group.add(mesh, caster);
      return { n, mesh, mat };
    });
    stage.scene.add(group);
    return {
      group, items,
      update(t) {
        const w = R.wash(t), d = R.dim(t);
        for (const it of items) {
          const k = it.n.k;
          it.mat.opacity = NM.opacity * (k === 0 ? 1 + NM.washBoost * w : k === 2 ? 1 - NM.dimDrop * d : 1);
        }
      },
    };
  }

  // ---------------------------------------------------------------- amber ring at the delta (last beat only)
  function deltaRing(R) {
    const RG = LK.ring;
    const p = R.pointAt(R.river.sCoast + RG.ahead);
    const mat = new THREE.MeshBasicMaterial({ color: PAL.accent, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    mat.name = "deltaRing";
    const mesh = new THREE.Mesh(new THREE.RingGeometry(1 - RG.width, 1, 96), mat);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(p[0], R.P.sea.level + 0.02, p[2]); mesh.renderOrder = 8; mesh.name = "deltaRing";
    stage.scene.add(mesh);
    return {
      mesh,
      update(t) {
        const u = clamp((t - R.T.ring[0]) / (R.T.ring[1] - R.T.ring[0]));
        mesh.visible = u > 0;
        const k = ease.outBack(u);
        mesh.scale.setScalar(Math.max(1e-4, RG.radius * (0.4 + 0.6 * k)));
        mat.opacity = RG.opacity * Math.min(1, u * 2);
      },
    };
  }

  // ---------------------------------------------------------------- caption plate (overlay, one fixed region)
  /** caption() -> { show(labels, t, { roll }) } — labels: [{ text, on }]; label i rolls in over [on, on + roll] */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const m = 12, Wc = Q.w + 2 * m, Hc = Q.h + 2 * m;
    const markW = 64;
    const plate = screenCanvas(stage, Wc, Hc, (x) => {
      x.fillStyle = Q.plate; x.fillRect(m, m, Q.w, Q.h);
      // mark: a solid flow triangle pointing down (the bank markers' shape)
      const cx = m + 34, cy = m + Q.h / 2;
      x.fillStyle = Q.mark; x.beginPath(); x.moveTo(cx - 13, cy - 11); x.lineTo(cx + 13, cy - 11); x.lineTo(cx, cy + 14); x.closePath(); x.fill();
    }, { upload: true, willReadFrequently: true });
    plate.userData.place(Q.x - m, Q.y - m);
    plate.userData.set({ v: 1 });
    plate.userData.opacity(1);
    plate.renderOrder = 10;
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const avail = Q.w - markW - 30;
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${Q.cap}px ${Q.font}`;
      const w = mx.measureText(s).width;
      return w > avail ? Math.floor((Q.cap * avail) / w) : Q.cap;
    };
    const text = screenCanvas(stage, Wc, Hc, (x, Wd, Hd, st) => {
      if (!st.text) return;
      x.save();
      x.beginPath(); x.rect(m + markW, m, Q.w - markW, Q.h); x.clip();
      x.globalAlpha = st.a;
      x.font = `${Q.weight} ${st.size}px ${Q.font}`;
      x.fillStyle = Q.text; x.textAlign = "left"; x.textBaseline = "middle";
      x.fillText(st.text, m + markW + 4, m + Q.h / 2 + st.size * 0.06 + st.dy);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    text.renderOrder = 11;
    text.userData.place(Q.x - m, Q.y - m);
    text.userData.opacity(1);
    /**
     * show(labels, t, { pop }): exactly one label at every instant. Label i replaces label i-1 AT its beat (never
     * ahead of its picture) and pops in: a short ease-out rise of a few pixels and fade-up over `pop` seconds.
     */
    function show(labels, t, o2 = {}) {
      const pop = o2.pop ?? 0.25;
      let i = 0;
      for (let k = 1; k < labels.length; k++) if (t >= labels[k].on) i = k;
      const u = i === 0 ? 1 : clamp((t - labels[i].on) / pop);
      const e = ease.outCubic(u);
      const T1 = labels[i].text.toUpperCase();
      text.userData.set({ text: T1, size: sizeFor(T1), dy: Math.round((1 - e) * Q.popRise * 2) / 2, a: Math.round((Q.popAlpha + (1 - Q.popAlpha) * e) * 100) / 100 });
      return i;
    }
    return { plate, text, show, sizeFor };
  }

  const props = { terrain, river, markers, dams, borders, names, deltaRing, caption };
  return {
    spec, palette: PAL, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan, motion: plan, sunDir,
  };
}
