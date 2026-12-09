// styles/archimedes-screw/style.js — "Archimedes Screw" (style contract, kit-api §3).
//
// A sunny tilt-shift miniature: a honey-pine helix on an oak shaft turning in an open oak-stave trough with iron hoops,
// foot in a teal pond, head over a stone cistern on a terrace; a stone channel and an earth head-ditch feed a tilled
// field of furrows. Everything is procedural. Water is one shader family (MeshStandard + injected ripples): the pond,
// the pockets (horizontal planes clipped in the shader to their own turn of the helical channel — helix.js's chamber
// phase q — so each surface is exactly flat and level), the basin and the running fronts in channel, ditch and furrows.
// Props never animate themselves: the scene calls `update(t)`, which reads the plan (helix.js).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { fbm2 } from "../../kit/noise.js";
import { woodTexture, canvasTexture, blobTexture } from "../../kit/textures.js";
import { clamp, smoothstep, rng, hash01, ease } from "../../kit/time.js";
import * as helix from "./helix.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { SCREW, worldAt } = helix;
const TAU = Math.PI * 2;
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ ground heights
/** lower ground (pond side): grass at pond.ground with a pond bowl and a gentle hill far behind (+z) */
export function lowerHeight(x, z, S = STYLE_SPEC) {
  const P = S.pond;
  const r = Math.hypot((x - P.cx) / P.rx, (z - P.cz) / P.rz);
  let h = P.ground - P.depth * smoothstep(1.0, 0.5, r);
  h += 0.05 * (fbm2(x * 0.4 + 11, z * 0.4 + 7, { seed: 164, octaves: 3 }) - 0.5) * smoothstep(0.9, 1.3, r);
  h += 1.2 * smoothstep(-4, -12, x);
  return h;
}
/** the terrace: flat grass at terrace.y, carved for the cistern, channel and head ditch, furrowed field beyond */
export function terraceHeight(x, z, S = STYLE_SPEC) {
  const T = S.terrace, B = S.basin, C = S.channel, D = S.ditch, F = S.field;
  let h = T.y + 0.035 * (fbm2(x * 0.5 + 3, z * 0.5 + 5, { seed: 165, octaves: 3 }) - 0.5);
  const inBasin = x > B.x0 - B.wall - 0.02 && x < B.x1 + B.wall + 0.02 && z > B.z0 - B.wall - 0.02 && z < B.z1 + B.wall + 0.02;
  if (inBasin) return B.floor - 0.1;
  if (x >= C.x0 - 0.05 && x <= C.x1 && Math.abs(z) < C.half + 0.08) return C.bottom - 0.04;
  // head ditch: a rounded earth trench along z
  if (x > D.x0 - 0.06 && x < D.x1 + 0.06 && Math.abs(z) < D.half + 0.05) {
    const u = (x - (D.x0 + D.x1) / 2) / ((D.x1 - D.x0) / 2 + 0.06);
    const prof = Math.min(1, u * u);
    return D.bottom + (T.y - D.bottom) * prof;
  }
  // furrowed field: ridges along x, furrow bottoms on the furrow lines (every 0.5 m)
  if (x >= D.x1 && x <= F.x1 + 0.3 && Math.abs(z) <= F.z1 + 0.25) {
    const edge = smoothstep(F.z1 + 0.05, F.z1 + 0.25, Math.abs(z)) + smoothstep(F.x1, F.x1 + 0.3, x);
    const k = Math.pow(0.5 - 0.5 * Math.cos((TAU * z) / F.spacing), 0.6);   // flat-topped ridges, V-ish furrows
    const fy = F.furrowBottom + (F.ridge - F.furrowBottom) * k;
    return fy + (h - fy) * clamp(edge);
  }
  return h;
}

// ------------------------------------------------------------------------------------------------ GLSL
const WATER_HEAD = /* glsl */ `
varying vec3 vWPos;
uniform float uTime, uRip, uRimW;
uniform vec3 uFoamCol, uDeep;
uniform vec4 uBox;          // x0, x1, z0, z1 (non-pocket water): discard outside, foam at the edges
uniform float uBoxFoam;
#ifdef POCKET
uniform vec3 uA, uAx, uE1, uE2;
uniform float uP, uR0, uRt, uTurn, uN, uLt, uPsiC;
#endif
float ripH(vec2 p) {
  float t = uTime;
  float h = sin(dot(p, vec2(2.1, 0.8)) * 3.3 + t * 1.9) * 1.0;
  h += sin(dot(p, vec2(-0.9, 1.7)) * 4.6 + t * 2.4 + 1.3) * 0.7;
  h += sin(dot(p, vec2(1.3, -1.5)) * 7.1 + t * 3.2 + 2.1) * 0.45;
  h += sin(dot(p, vec2(0.4, 2.1)) * 10.3 - t * 3.9 + 0.4) * 0.3;
  return h * uRip;
}
`;

/** water material: kind "pocket" (clipped to one turn of the helical channel) or "box" (clipped to an x/z box) */
function waterMaterial(W, { color, deep, pocket = false, name = "water", rim = 0, foamCol = "#ffffff" }) {
  const m = new THREE.MeshStandardMaterial({ color: lin(color), roughness: W.roughness, metalness: 0, envMapIntensity: W.envLevel });
  m.name = name;
  const U = {
    uTime: { value: 0 }, uRip: { value: W.ripple }, uRimW: { value: rim }, uFoamCol: { value: lin(foamCol) }, uDeep: { value: lin(deep) },
    uBox: { value: new THREE.Vector4(-1e4, 1e4, -1e4, 1e4) }, uBoxFoam: { value: 0 },
    uA: { value: new THREE.Vector3(...SCREW.A) }, uAx: { value: new THREE.Vector3(SCREW.cos, SCREW.sin, 0) },
    uE1: { value: new THREE.Vector3(-SCREW.sin, SCREW.cos, 0) }, uE2: { value: new THREE.Vector3(0, 0, 1) },
    uP: { value: SCREW.p }, uR0: { value: SCREW.r0 }, uRt: { value: SCREW.rt }, uTurn: { value: 0 }, uN: { value: 0 }, uLt: { value: 1e4 }, uPsiC: { value: helix.psiCrest() },
  };
  m.userData.U = U;
  if (pocket) { m.defines = { POCKET: 1 }; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n${WATER_HEAD}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${WATER_HEAD}`)
      .replace("void main() {", `void main() {
        float wEdge = 1e3, wTone = 1.0;
#ifdef POCKET
        vec3 dq = vWPos - uA; float sq = dot(dq, uAx); vec3 vq = dq - sq * uAx;
        float c1 = dot(vq, uE1), c2 = dot(vq, uE2); float rho = length(vec2(c1, c2));
        float psi = atan(c2, c1); psi += psi < 0.0 ? 6.2831853 : 0.0;
        float fq = sq / uP - uTurn + psi / 6.2831853 - uN;
        if (fq < 0.0 || fq >= 1.0 || rho > uRt || rho < uR0 || sq > uLt || psi > uPsiC) discard;
        wEdge = min(min(fq, 1.0 - fq) * uP * 0.62, min(uRt - rho, rho - uR0));
        wEdge = min(wEdge, uLt - sq);
        wTone = smoothstep(0.02, 0.75, fq);
#else
        if (vWPos.x < uBox.x || vWPos.x > uBox.y || vWPos.z < uBox.z || vWPos.z > uBox.w) discard;
        wEdge = mix(1e3, min(min(vWPos.x - uBox.x, uBox.y - vWPos.x), min(vWPos.z - uBox.z, uBox.w - vWPos.z)), uBoxFoam);
#endif
        float wFoam = uRimW > 0.0 ? 1.0 - smoothstep(uRimW * 0.45, uRimW, wEdge) : 0.0;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb = mix(uDeep, diffuseColor.rgb, wTone);
        diffuseColor.rgb = mix(diffuseColor.rgb, uFoamCol, wFoam);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.8, wFoam);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          float e = 0.02;
          float h0 = ripH(vWPos.xz), hx = ripH(vWPos.xz + vec2(e, 0.0)), hz = ripH(vWPos.xz + vec2(0.0, e));
          vec3 nW = normalize(vec3(-(hx - h0) / e, 1.0, -(hz - h0) / e));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }`);
  };
  m.customProgramCacheKey = () => `archimedes-water-${pocket ? "pocket" : "box"}-v1`;
  return m;
}

const SKY_FS = /* glsl */ `
varying vec3 vDir; uniform vec3 uTop, uHor, uGround, uSun; uniform vec3 uSunDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = d.y > 0.0 ? mix(uHor, uTop, smoothstep(0.0, 0.6, d.y)) : mix(uHor, uGround, smoothstep(0.0, 0.15, -d.y));
  c += uSun * pow(max(dot(d, uSunDir), 0.0), 400.0) * 30.0;
  gl_FragColor = vec4(c, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const shadow = (o, cast = true, recv = true) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return o; };

  // ---------------------------------------------------------------- sky environment (PMREM of a gradient sphere)
  {
    const sunL = spec.lights.find((l) => l.id === "sun");
    const sd = new THREE.Vector3(...sunL.position).sub(new THREE.Vector3(...sunL.target)).normalize();
    const envScene = new THREE.Scene();
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uTop: { value: lin(P.skyTop) }, uHor: { value: lin(P.horizon) }, uGround: { value: lin(P.grassDark, 0.8) }, uSun: { value: lin("#fff4dd") }, uSunDir: { value: sd } },
      vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: SKY_FS,
    });
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), skyMat));
    const pm = new THREE.PMREMGenerator(stage.renderer);
    stage.scene.environment = pm.fromScene(envScene, 0.0).texture;
    stage.scene.environmentIntensity = spec.world.environmentIntensity ?? 1;
    pm.dispose();
  }

  // ---------------------------------------------------------------- textures
  const oakTex = woodTexture({ size: 512, boards: 8, seed: 164, grainFreq: 18, contrast: 0.45, dark: P.oakDark, mid: P.oak, light: "#c99158", seam: "#4a2c16" });
  oakTex.wrapS = oakTex.wrapT = THREE.RepeatWrapping;
  const oakMat = materials.oak; oakMat.map = oakTex; oakMat.side = THREE.DoubleSide; oakMat.needsUpdate = true;
  const plainOak = new THREE.MeshStandardMaterial({ color: lin(P.oak), roughness: 0.75 }); plainOak.name = "oakPlain";

  function stoneTexture(seed, { course = 64, w = 512, h = 256 } = {}) {
    const c = newCanvas(w, h), x = canvas2d(c);
    const r = rng(seed);
    x.fillStyle = P.stoneDark; x.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += course) {
      let px = -r.range(0, 60);
      while (px < w) {
        const bw = r.range(70, 130), tone = r.range(-0.07, 0.07);
        const base = new THREE.Color(P.stone).offsetHSL(0, 0, tone);
        x.fillStyle = `#${base.getHexString()}`;
        x.beginPath(); x.roundRect(px + 3, y + 3, bw - 6, course - 6, 7); x.fill();
        x.fillStyle = "rgba(255,255,255,0.18)"; x.fillRect(px + 6, y + 5, bw - 12, 4);
        px += bw;
      }
    }
    const t = canvasTexture(c, { repeat: [1, 1] });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const stoneTex = stoneTexture(7);
  const stoneMat = materials.stone; stoneMat.map = stoneTex; stoneMat.needsUpdate = true;
  /** a stone box with world-scaled UVs (course height 0.2 m) */
  function stoneBox(x0, x1, y0, y1, z0, z1, name = "stone") {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    const uv = g.attributes.uv, pos = g.attributes.position, nor = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const px = pos.getX(i) + (x0 + x1) / 2, py = pos.getY(i) + (y0 + y1) / 2, pz = pos.getZ(i) + (z0 + z1) / 2;
      const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
      const u = ny > 0.5 ? px : nx > 0.5 ? pz : px, v = ny > 0.5 ? pz : py;
      uv.setXY(i, u / 1.6, v / 0.8);
    }
    const m = new THREE.Mesh(g, stoneMat); m.name = name;
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return shadow(m);
  }

  // ---------------------------------------------------------------- ground
  function gridMesh(name, x0, x1, z0, z1, nx, nz, hf, colorAt) {
    const pos = [], col = [], idx = [];
    for (let j = 0; j <= nz; j++) {
      const z = z0 + ((z1 - z0) * j) / nz;
      for (let i = 0; i <= nx; i++) {
        const x = x0 + ((x1 - x0) * i) / nx, y = hf(x, z);
        pos.push(x, y, z);
        const c = colorAt(x, y, z);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, materials.ground); m.name = name; m.receiveShadow = true; m.castShadow = true;
    return m;
  }
  const cGrass = new THREE.Color(P.grass), cLight = new THREE.Color(P.grassLight), cDark = new THREE.Color(P.grassDark);
  const cMud = new THREE.Color(P.mud), cSand = new THREE.Color(P.sand), cSoil = new THREE.Color(P.soil), cSoilD = new THREE.Color(P.soilDark), cSoilL = new THREE.Color(P.soilLight);
  const cStoneD = new THREE.Color(P.stoneDark);
  const grassAt = (x, z) => {
    const n = fbm2(x * 0.45 + 9, z * 0.45 + 3, { seed: 170, octaves: 3 });
    const stripe = 0.5 + 0.5 * Math.sin(x * 1.3 + z * 0.4);
    return cGrass.clone().lerp(cLight, clamp(0.2 + 0.35 * stripe + (n - 0.5))).lerp(cDark, clamp((0.45 - n) * 0.9));
  };
  function lowerGround() {
    const T = spec.terrace;
    return gridMesh("groundLow", -12, T.wallX - 0.05, -9, 13, 190, 230, (x, z) => lowerHeight(x, z), (x, y, z) => {
      const c = grassAt(x, z);
      const Pd = spec.pond, r = Math.hypot((x - Pd.cx) / Pd.rx, (z - Pd.cz) / Pd.rz);
      c.lerp(cSand, smoothstep(1.12, 0.98, r) * 0.85);
      c.lerp(cMud, smoothstep(0.96, 0.84, r));
      return c;
    });
  }
  function terraceGround() {
    const T = spec.terrace, F = spec.field, D = spec.ditch;
    return gridMesh("groundHigh", T.wallX - 0.05, 13, -9, 13, 179, 440, (x, z) => terraceHeight(x, z), (x, y, z) => {
      const inField = x >= D.x0 - 0.06 && x <= F.x1 + 0.3 && Math.abs(z) <= F.z1 + 0.25;
      if (!inField) return grassAt(x, z);
      const k = clamp((y - F.furrowBottom) / (F.ridge - F.furrowBottom));
      const n = fbm2(x * 3.1, z * 3.1, { seed: 171, octaves: 2 });
      const c = cSoilD.clone().lerp(cSoil, clamp(k * 1.1)).lerp(cSoilL, clamp((k - 0.75) * 2.2));
      c.offsetHSL(0, 0, (n - 0.5) * 0.06);
      const edge = smoothstep(F.z1 + 0.05, F.z1 + 0.25, Math.abs(z)) + smoothstep(F.x1, F.x1 + 0.3, x);
      return c.lerp(grassAt(x, z), clamp(edge));
    });
  }
  function terraceWall() {
    const T = spec.terrace;
    const g = new THREE.Group(); g.name = "terraceWall";
    g.add(stoneBox(T.wallX - T.wallT, T.wallX, -0.4, T.y + 0.02, -9, 13, "wall"));
    g.add(stoneBox(T.wallX - T.wallT - 0.04, T.wallX + 0.06, T.y + 0.02, T.y + 0.09, -9, 13, "wallCoping"));
    return g;
  }
  function cistern() {
    const B = spec.basin, C = spec.channel, w = B.wall, top = B.coping;
    const g = new THREE.Group(); g.name = "cistern";
    g.add(stoneBox(B.x0 - w, B.x1 + w, B.floor - 0.12, B.floor, B.z0 - w, B.z1 + w, "basinFloor"));
    g.add(stoneBox(B.x0 - w, B.x0, B.floor, top, B.z0 - w, B.z1 + w, "basinNear"));
    // the outlet wall has a notch where the channel leaves
    g.add(stoneBox(B.x1, B.x1 + w, B.floor, top, B.z0 - w, -C.half, "basinFarA"));
    g.add(stoneBox(B.x1, B.x1 + w, B.floor, top, C.half, B.z1 + w, "basinFarB"));
    g.add(stoneBox(B.x1, B.x1 + w, B.floor, C.bottom, -C.half, C.half, "basinSill"));
    g.add(stoneBox(B.x0, B.x1, B.floor, top, B.z0 - w, B.z0, "basinSideA"));
    g.add(stoneBox(B.x0, B.x1, B.floor, top, B.z1, B.z1 + w, "basinSideB"));
    // the stone channel to the head ditch
    g.add(stoneBox(C.x0, C.x1 + 0.04, C.bottom - 0.08, C.bottom, -C.half - 0.08, C.half + 0.08, "channelBed"));
    g.add(stoneBox(C.x0, C.x1 + 0.04, C.bottom, top - 0.03, -C.half - 0.08, -C.half, "channelWallA"));
    g.add(stoneBox(C.x0, C.x1 + 0.04, C.bottom, top - 0.03, C.half, C.half + 0.08, "channelWallB"));
    return g;
  }

  // ---------------------------------------------------------------- the screw
  const Lt = helix.troughLen();
  function troughGeometry(r0, r1, s0, s1, a0, a1, ns, na) {
    // inner and outer sector surfaces + the two long rims + the two end lips, local frame (x = axis)
    const pos = [], uv = [], idx = [];
    const ring = (r, flip, vOff) => {
      const base = pos.length / 3;
      for (let j = 0; j <= na; j++) {
        const a = a0 + ((a1 - a0) * j) / na;
        for (let i = 0; i <= ns; i++) {
          const s = s0 + ((s1 - s0) * i) / ns;
          pos.push(s, r * Math.cos(a), r * Math.sin(a)); uv.push(s / 1.4, vOff + (a * r) / 0.75);
        }
      }
      for (let j = 0; j < na; j++) for (let i = 0; i < ns; i++) {
        const a = base + j * (ns + 1) + i, b = a + 1, c = a + ns + 1, d = c + 1;
        flip ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d);
      }
    };
    ring(r0, true, 0); ring(r1, false, 0.37);
    const quad = (p0, p1, p2, p3) => {
      const b = pos.length / 3;
      [p0, p1, p2, p3].forEach((p, k) => { pos.push(...p); uv.push(k === 1 || k === 2 ? 1 : 0, k >= 2 ? 0.05 : 0); });
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    for (const a of [a0, a1]) {
      const c = Math.cos(a), n = Math.sin(a);
      quad([s0, r0 * c, r0 * n], [s1, r0 * c, r0 * n], [s1, r1 * c, r1 * n], [s0, r1 * c, r1 * n]);
    }
    for (let j = 0; j < na; j++) {
      const a = a0 + ((a1 - a0) * j) / na, b = a0 + ((a1 - a0) * (j + 1)) / na;
      for (const s of [s0, s1]) quad([s, r0 * Math.cos(a), r0 * Math.sin(a)], [s, r0 * Math.cos(b), r0 * Math.sin(b)], [s, r1 * Math.cos(b), r1 * Math.sin(b)], [s, r1 * Math.cos(a), r1 * Math.sin(a)]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  /** the trough in two halves: the near (+z, camera) half can turn to ghosted glass (userData.setGhost(k), k 0..1) */
  function trough() {
    const S = SCREW, g = new THREE.Group(); g.name = "trough";
    const nearMat = oakMat.clone(); nearMat.name = "oakNear"; nearMat.transparent = true;
    const nearIron = materials.iron.clone(); nearIron.name = "ironNear"; nearIron.transparent = true;
    const halves = [[S.rimPos, Math.PI, nearMat, nearIron, "Near"], [Math.PI, S.rimNeg, oakMat, materials.iron, "Far"]];
    const near = [];
    for (const [a0, a1, mat, iron, tag] of halves) {
      const na = Math.max(8, Math.round(((a1 - a0) / (S.rimNeg - S.rimPos)) * 40));
      const shell = new THREE.Mesh(troughGeometry(S.rt, S.rt + 0.05, -0.05, Lt, a0, a1, 140, na), mat);
      shell.name = `trough${tag}`; g.add(shadow(shell));
      const hoops = [];
      for (let s = 0.45; s < Lt - 0.1; s += 0.95) hoops.push([s, s + 0.07]);
      hoops.push([Lt - 0.09, Lt]);
      const e0 = a0 === S.rimPos ? a0 - 0.04 : a0, e1 = a1 === S.rimNeg ? a1 + 0.04 : a1;
      hoops.forEach(([h0, h1], i) => { const h = new THREE.Mesh(troughGeometry(S.rt + 0.048, S.rt + 0.068, h0, h1, e0, e1, 2, na), iron); h.name = `hoop${tag}${i}`; g.add(shadow(h)); if (tag === "Near") near.push(h); });
      if (tag === "Near") near.push(shell);
    }
    g.userData.setGhost = (k) => {
      const o = 1 - 0.8 * clamp(k);
      nearMat.opacity = o; nearIron.opacity = o;
      near.forEach((m) => { m.castShadow = k < 0.5; });
    };
    g.userData.setGhost(0);
    return g;
  }
  /** water skin on the trough's inner wall: wet wherever the wall is below a pocket's level (in that pocket's chamber)
   *  or below the pond. Only seen through the ghosted near half — the x-ray of beat 4. userData.update(t) */
  function waterSkin(plan) {
    const S = SCREW, N = plan.pockets.length;
    const mat = new THREE.MeshStandardMaterial({ color: lin(P.pocket), roughness: 0.25, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 });
    mat.name = "waterSkin";
    const U = {
      uA: { value: new THREE.Vector3(...S.A) }, uAx: { value: new THREE.Vector3(S.cos, S.sin, 0) },
      uE1: { value: new THREE.Vector3(-S.sin, S.cos, 0) }, uE2: { value: new THREE.Vector3(0, 0, 1) },
      uP: { value: S.p }, uTurn: { value: 0 }, uPond: { value: S.pond }, uLt: { value: Lt }, uPsiC: { value: helix.psiCrest() },
      uLv: { value: plan.pockets.map(() => new THREE.Vector2(0, -1e3)) }, uDeep: { value: lin(P.pocketDeep) }, uFoamCol: { value: lin(P.foam) },
    };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      const head = `varying vec3 vWPos;
        uniform vec3 uA, uAx, uE1, uE2, uDeep, uFoamCol; uniform float uP, uTurn, uPond, uLt, uPsiC; uniform vec2 uLv[${N}];`;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n${head}`)
        .replace("#include <project_vertex>", `#include <project_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${head}`)
        .replace("void main() {", `void main() {
          vec3 dq = vWPos - uA; float sq = dot(dq, uAx); vec3 vq = dq - sq * uAx;
          float psi = atan(dot(vq, uE2), dot(vq, uE1)); psi += psi < 0.0 ? 6.2831853 : 0.0;
          float qb = sq / uP - uTurn + psi / 6.2831853;
          float best = uPond - vWPos.y;
          for (int i = 0; i < ${N}; i++) {
            float f = qb - uLv[i].x;
            float inC = step(0.0, f) * (1.0 - step(1.0, f)) * step(psi, uPsiC);
            best = max(best, inC > 0.5 ? uLv[i].y - vWPos.y : -1e3);
          }
          if (best <= 0.0 || sq > uLt) discard;
          float sTone = smoothstep(0.0, 0.3, best), sLine = 1.0 - smoothstep(0.008, 0.02, best);`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, uDeep, 0.55 * sTone);
          diffuseColor.rgb = mix(diffuseColor.rgb, uFoamCol, sLine);`);
    };
    mat.customProgramCacheKey = () => `archimedes-skin-${N}-v1`;
    const m = new THREE.Mesh(troughGeometry(S.rt - 0.004, S.rt - 0.0041, 0, Lt, S.rimPos, S.rimNeg, 160, 48), mat);
    m.name = "waterSkin"; m.receiveShadow = true;
    m.userData.update = (t) => {
      U.uTurn.value = plan.theta(t);
      plan.pocketsAt(t).forEach((pk, i) => U.uLv.value[i].set(pk.n, pk.visible ? pk.level : -1e3));
    };
    return m;
  }
  function helicoidGeometry() {
    // single-start flight: local point (s, ρ cos φ, ρ sin φ), φ = −2π s / p, with a thickness (two faces + outer rim)
    const S = SCREW, perTurn = 84, nr = 6, th = 0.014;
    const s0 = 0.02, s1 = Lt - 0.015, ns = Math.ceil(((s1 - s0) / S.p) * perTurn);
    const pos = [], col = [], idx = [];
    const cPine = new THREE.Color(P.pine), cPineD = new THREE.Color(P.pineDark), cEdge = new THREE.Color(P.oakDark);
    const face = (off, flip) => {
      const base = pos.length / 3;
      for (let i = 0; i <= ns; i++) {
        const s = s0 + ((s1 - s0) * i) / ns, f = (-TAU * s) / S.p;
        for (let j = 0; j <= nr; j++) {
          const r = S.r0 + ((S.R - S.r0) * j) / nr;
          pos.push(s + off, r * Math.cos(f), r * Math.sin(f));
          const grain = 0.5 + 0.5 * Math.sin(r * 90 + hash01(i >> 3, 5) * 2);
          const c = cPine.clone().lerp(cPineD, 0.15 + 0.25 * grain * (j / nr)).lerp(cEdge, j === nr ? 0.55 : 0);
          col.push(c.r, c.g, c.b);
        }
      }
      for (let i = 0; i < ns; i++) for (let j = 0; j < nr; j++) {
        const a = base + i * (nr + 1) + j, b = a + 1, c = a + nr + 1, d = c + 1;
        flip ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d);
      }
    };
    face(-th, false); face(th, true);
    // outer rim band
    const base = pos.length / 3;
    for (let i = 0; i <= ns; i++) {
      const s = s0 + ((s1 - s0) * i) / ns, f = (-TAU * s) / S.p;
      for (const off of [-th, th]) { pos.push(s + off, S.R * Math.cos(f), S.R * Math.sin(f)); col.push(cEdge.r, cEdge.g, cEdge.b); }
    }
    for (let i = 0; i < ns; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  function spinner() {
    const S = SCREW, g = new THREE.Group(); g.name = "spinner";
    const len = Lt + S.shaftOver + 0.25;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(S.r0, S.r0, len, 28, 1), materials.shaft);
    shaft.rotation.z = -Math.PI / 2; shaft.position.x = -0.25 + len / 2; shaft.name = "shaft";
    const blade = new THREE.Mesh(helicoidGeometry(), materials.pine); blade.name = "flight";
    materials.pine.side = THREE.DoubleSide;
    // crank at the head: hub, arm, handle (turns with the shaft; nothing turns it but the plan)
    const cs = Lt + S.shaftOver - 0.05;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(S.r0 * 1.25, S.r0 * 1.25, 0.1, 24), materials.iron);
    hub.rotation.z = -Math.PI / 2; hub.position.set(cs, 0, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.07), materials.iron); arm.position.set(cs + 0.06, 0.2, 0);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 14), plainOak);
    handle.rotation.z = -Math.PI / 2; handle.position.set(cs + 0.2, 0.39, 0);
    const bands = [];
    for (const s of [Lt + 0.04, Lt + 0.3]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(S.r0 + 0.012, S.r0 + 0.012, 0.05, 24), materials.iron);
      b.rotation.z = -Math.PI / 2; b.position.x = s; bands.push(b);
    }
    g.add(shaft, blade, hub, arm, handle, ...bands);
    return shadow(g);
  }
  function supports() {
    const S = SCREW, T = spec.terrace, g = new THREE.Group(); g.name = "supports";
    const post = (x0, y0, z0, x1, y1, z1, r = 0.055) => {
      const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), L = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.BoxGeometry(r * 2, L, r * 2), plainOak);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      g.add(m); return m;
    };
    // head frame: a gallows on the far (−z) side — two posts and a beam reaching over to a bearing block on the shaft,
    // so nothing stands between the camera and the pour
    const sb = Lt + 0.32, [bx, by] = worldAt(sb, 0, 0), top = by + S.r0 + 0.16;
    for (const dx of [-0.26, 0.26]) post(bx + dx, T.y, -0.95, bx + dx * 0.5, top + 0.06, -0.95, 0.06);
    post(bx - 0.18, top + 0.06, -0.95, bx + 0.18, top + 0.06, -0.95, 0.06);
    post(bx, top, -1.0, bx, top, 0.16, 0.065);
    post(bx, T.y + 0.25, -0.95, bx - 0.5, T.y, -0.95, 0.04);
    const brg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.34), plainOak); brg.position.set(bx, by + S.r0 + 0.07, 0); g.add(brg);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(S.r0 + 0.025, 0.018, 8, 28), materials.iron); strap.position.set(bx, by, 0); strap.rotation.y = Math.PI / 2; g.add(strap);
    // trestles under the trough
    for (const s of [2.75, 3.85]) {
      const [x, y] = worldAt(s, S.rt + 0.05, Math.PI);
      const gy = lowerHeight(x, 0) - 0.05;
      for (const z of [-0.34, 0.34]) post(x, gy, z, x, y + 0.02, z * 1.25, 0.045);
      post(x, y - 0.03, -0.5, x, y - 0.03, 0.5, 0.05);
      post(x, gy + 0.25, -0.36, x, gy + 0.25, 0.36, 0.035);
    }
    return shadow(g);
  }
  function screw() {
    const S = SCREW, g = new THREE.Group(); g.name = "screw";
    const frame = new THREE.Group(); frame.name = "screwFrame";
    frame.position.set(...S.A);
    frame.rotation.z = Math.atan2(S.sin, S.cos);
    const sp = spinner(), tr = trough();
    frame.add(tr, sp);
    g.add(frame, supports());
    g.userData = { spinner: sp, trough: tr, frame, set(turnsTotal) { sp.rotation.x = TAU * (turnsTotal - Math.floor(turnsTotal)); } };
    return g;
  }

  // ---------------------------------------------------------------- water
  const W = spec.water;
  function pond() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 12, 1, 1), waterMaterial(W, { color: P.pond, deep: P.pondDeep, name: "pondWater" }));
    m.rotation.x = -Math.PI / 2; m.position.set(spec.pond.cx, SCREW.pond, spec.pond.cz); m.name = "pond"; m.receiveShadow = true;
    return m;
  }
  function pockets(plan) {
    const g = new THREE.Group(); g.name = "pockets";
    const list = plan.pockets.map((pk) => {
      const mat = waterMaterial(W, { color: P.pocket, deep: P.pocketDeep, pocket: true, name: `pocket${pk.j}`, rim: W.rim, foamCol: P.foam });
      mat.userData.U.uN.value = pk.n; mat.userData.U.uLt.value = Lt;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.1, 1, 1), mat);
      m.rotation.x = -Math.PI / 2; m.name = `pocket${pk.j}`; m.receiveShadow = true; m.visible = false;
      g.add(m);
      return m;
    });
    g.userData.update = (t) => {
      const th = plan.theta(t);
      plan.pocketsAt(t).forEach((pk, i) => {
        const m = list[i];
        m.visible = pk.visible;
        if (!pk.visible) return;
        const [cx] = worldAt(pk.s + 0.05, 0, Math.PI);
        m.position.set(cx, pk.level, 0);
        const U = m.material.userData.U; U.uTurn.value = th; U.uTime.value = t;
      });
    };
    return g;
  }
  function boxWater(name, color, deep, box, y, foam = true) {
    const mat = waterMaterial(W, { color, deep, name, rim: foam ? 0.05 : 0, foamCol: P.foam });
    mat.userData.U.uBoxFoam.value = foam ? 1 : 0;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(box[1] - box[0], box[3] - box[2], 1, 1), mat);
    m.rotation.x = -Math.PI / 2; m.position.set((box[0] + box[1]) / 2, y, (box[2] + box[3]) / 2); m.name = name; m.receiveShadow = true;
    m.userData.box = box;
    return m;
  }
  function fieldWater(plan) {
    const B = spec.basin, C = spec.channel, D = spec.ditch, F = spec.field;
    const g = new THREE.Group(); g.name = "fieldWater";
    const basin = boxWater("basinWater", P.pocket, P.pocketDeep, [B.x0 - 0.01, B.x1 + 0.13, B.z0 - 0.01, B.z1 + 0.01], B.floor + 0.01, false);
    const chan = boxWater("channelWater", P.pocket, P.pocketDeep, [C.x0 - 0.02, C.x1 + 0.1, -C.half, C.half], F.waterY - 0.01);
    const ditch = boxWater("ditchWater", P.pocket, P.pocketDeep, [D.x0 - 0.02, D.x1 + 0.05, -D.half, D.half], F.waterY - 0.005);
    const furrows = F.furrows.map((z, i) => boxWater(`furrow${i}`, P.pocket, P.pocketDeep, [D.x1 - 0.02, F.x1 + 0.2, z - 0.16, z + 0.16], F.waterY));
    g.add(basin, chan, ditch, ...furrows);
    g.userData.update = (t) => {
      const wet = plan.basinWet(t);
      basin.visible = wet;
      if (wet) { basin.position.y = plan.basinLevel(t) + 0.01; basin.material.userData.U.uTime.value = t; }
      const cf = plan.channelFront(t);
      chan.visible = cf > 0.01;
      chan.material.userData.U.uBox.value.set(C.x0 - 0.2, C.x0 + cf, -C.half, C.half); chan.material.userData.U.uTime.value = t;
      const df = plan.ditchFront(t);
      ditch.visible = df > 0.01;
      ditch.material.userData.U.uBox.value.set(D.x0 - 0.2, D.x1 + 0.2, -Math.max(df, C.half), Math.max(df, C.half)); ditch.material.userData.U.uTime.value = t;
      F.furrows.forEach((z, i) => {
        const ff = plan.furrowFront(z, t), m = furrows[i];
        m.visible = ff > 0.01;
        m.material.userData.U.uBox.value.set(D.x1 - 0.3, D.x1 + ff, z - 0.3, z + 0.3); m.material.userData.U.uTime.value = t;
      });
    };
    return g;
  }
  /** the pour: a tapering stream from the trough lip, on a free-fall parabola, into the basin, plus a foam ring */
  function stream(plan) {
    const n = spec.stream.segs, radial = 12;
    const pos = new Float32Array(n * radial * 3), nor = new Float32Array(n * radial * 3), idx = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) {
      const a = i * radial + j, b = i * radial + ((j + 1) % radial), c = a + radial, d = b + radial;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({ color: lin("#d8f6ff"), roughness: 0.1, metalness: 0, emissive: lin("#7fd8ee"), emissiveIntensity: 0.55, envMapIntensity: 1.0 });
    mat.name = "stream";
    const mesh = new THREE.Mesh(geo, mat); mesh.name = "stream"; mesh.frustumCulled = false; mesh.castShadow = true;
    const foam = new THREE.Mesh(new THREE.CircleGeometry(0.3, 40), new THREE.MeshBasicMaterial({ color: lin("#ffffff"), alphaMap: blobTexture(), transparent: true, depthWrite: false }));
    foam.material.name = "foam"; foam.rotation.x = -Math.PI / 2; foam.name = "splash";
    const g = new THREE.Group(); g.name = "pour"; g.add(mesh, foam);
    const S = SCREW;
    g.userData.update = (t) => {
      const f = Math.min(1, plan.flowAt(t));
      mesh.visible = foam.visible = f > 0.02;
      if (!mesh.visible) return;
      const v = S.p * plan.rate(t) + 0.55;                   // leaves the lip along the axis
      const p0 = worldAt(Lt + 0.01, S.rt - 0.05 - 0.06 * f, Math.PI);
      const yEnd = plan.basinLevel(t);
      const vx = v * S.cos, vy = v * S.sin;
      const tEnd = (vy + Math.sqrt(vy * vy + 2 * 9.81 * Math.max(0.01, p0[1] - yEnd))) / 9.81;
      const r0 = spec.stream.radius * (0.35 + 0.65 * f);
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1), tau = u * tEnd;
        const c = [p0[0] + vx * tau, p0[1] + vy * tau - 4.905 * tau * tau, p0[2]];
        const r = r0 * (1.0 - 0.35 * u) * (i === 0 ? 0.8 : 1) * (1 + 0.08 * Math.sin(t * 23 + i * 1.7));
        // tangent and a fixed side vector (z): the stream stays in the x-y plane
        const dx = vx, dy = vy - 9.81 * tau, L = Math.hypot(dx, dy);
        const tx = dx / L, ty = dy / L, nx = -ty, ny = tx;
        for (let j = 0; j < radial; j++) {
          const a = (j / radial) * TAU, ca = Math.cos(a), sa = Math.sin(a);
          const ox = nx * ca * r, oy = ny * ca * r, oz = sa * r * 1.25;
          const k = (i * radial + j) * 3;
          pos[k] = c[0] + ox; pos[k + 1] = c[1] + oy; pos[k + 2] = c[2] + oz;
          nor[k] = nx * ca; nor[k + 1] = ny * ca; nor[k + 2] = sa;
        }
        if (i === n - 1) foam.position.set(c[0], yEnd + 0.006, c[2]);
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
      geo.computeBoundingSphere();
      const sc = 0.45 + 0.75 * f + 0.06 * Math.sin(t * 17);
      foam.scale.set(sc, sc, sc); foam.material.opacity = 0.85 * f;
    };
    return g;
  }

  // ---------------------------------------------------------------- scenery
  function trees() {
    const T = spec.trees, r = rng(T.seed);
    const pts = [];
    let guard = 0;
    while (pts.length < T.count && guard++ < 5000) {
      const x = r.range(-11, 12.5), z = -r.range(3.4, 12);
      if (x > 3.0 && x < 10.4 && z > -4.6) continue;                       // keep the field and cistern clear
      if (Math.hypot((x - 0.5) / 2.6, (z - 0.1) / 2.3) < 1.15) continue;   // the pond
      if (pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.5)) continue;
      pts.push([x, z, r.range(0.7, 1.25), r.next()]);
    }
    const crownGeo = new THREE.IcosahedronGeometry(0.75, 1);
    const cols = [];
    const c1 = new THREE.Color(P.tree), c2 = new THREE.Color(P.treeDark), c3 = new THREE.Color(P.grassLight);
    for (let i = 0; i < crownGeo.attributes.position.count; i++) {
      const y = crownGeo.attributes.position.getY(i), h = hash01(i, 31);
      const c = c2.clone().lerp(c1, clamp(0.45 + y * 0.6 + (h - 0.5) * 0.3)).lerp(c3, y > 0.4 ? 0.2 : 0);
      cols.push(c.r, c.g, c.b);
    }
    crownGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    const crowns = new THREE.InstancedMesh(crownGeo, materials.tree, pts.length * 2);
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.12, 1, 8), materials.trunk, pts.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), V = new THREE.Vector3();
    pts.forEach(([x, z, s, k], i) => {
      const y = x > spec.terrace.wallX ? terraceHeight(x, z) : lowerHeight(x, z);
      M.compose(V.set(x, y + 0.5 * s, z), Q.identity(), Sv.set(s, s, s)); trunks.setMatrixAt(i, M);
      Q.setFromEuler(new THREE.Euler(0, k * 6.28, 0));
      M.compose(V.set(x, y + 1.35 * s, z), Q, Sv.set(s * 1.05, s * 1.25, s * 1.05)); crowns.setMatrixAt(i * 2, M);
      M.compose(V.set(x + 0.3 * s, y + 1.95 * s, z - 0.1 * s), Q, Sv.set(s * 0.7, s * 0.8, s * 0.7)); crowns.setMatrixAt(i * 2 + 1, M);
    });
    crowns.instanceMatrix.needsUpdate = true; trunks.instanceMatrix.needsUpdate = true;
    crowns.castShadow = trunks.castShadow = true; crowns.receiveShadow = true;
    const g = new THREE.Group(); g.name = "trees"; g.add(crowns, trunks);
    return g;
  }
  function reeds() {
    const Pd = spec.pond, r = rng(166), pts = [];
    for (let i = 0; i < 200 && pts.length < 70; i++) {
      const a = r.range(0, TAU), rr = r.range(0.9, 1.02);
      const x = Pd.cx + Math.cos(a) * Pd.rx * rr, z = Pd.cz + Math.sin(a) * Pd.rz * rr;
      if (x > 1.2 && Math.abs(z) < 1.0) continue;           // keep the screw's path clear
      if (z > 0.4 && Math.abs(x - 0.8) < 1.6) continue;      // keep the camera side open
      pts.push([x, z, r.range(0.35, 0.75), r.range(-0.2, 0.2), r.range(-0.2, 0.2)]);
    }
    const m = new THREE.InstancedMesh(new THREE.ConeGeometry(0.018, 1, 5), materials.reed, pts.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), V = new THREE.Vector3();
    pts.forEach(([x, z, h, rx, rz], i) => {
      Q.setFromEuler(new THREE.Euler(rx, 0, rz));
      M.compose(V.set(x, lowerHeight(x, z) + h / 2 - 0.02, z), Q, Sv.set(1, h, 1)); m.setMatrixAt(i, M);
    });
    m.instanceMatrix.needsUpdate = true; m.castShadow = true; m.name = "reeds";
    return m;
  }

  /** the whole set; update(t) drives the screw, pockets, pour and field water from the plan */
  function screwSet(plan) {
    const g = new THREE.Group(); g.name = "archimedesScrew";
    const sc = screw(), pd = pond(), pk = pockets(plan), pr = stream(plan), fw = fieldWater(plan), skin = waterSkin(plan);
    sc.userData.frame.add(skin);
    g.add(lowerGround(), terraceGround(), terraceWall(), cistern(), sc, pd, pk, pr, fw, trees(), reeds());
    g.userData = {
      screw: sc, pockets: pk, pour: pr, fieldWater: fw, skin,
      /** update(t, { ghost }) — ghost 0..1 turns the near half of the trough to glass (the x-ray) */
      update(t, o = {}) {
        sc.userData.set(plan.theta(t));
        sc.userData.trough.userData.setGhost(o.ghost ?? 0);
        skin.userData.update(t);
        pd.material.userData.U.uTime.value = t;
        pk.userData.update(t);
        pr.userData.update(t);
        fw.userData.update(t);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 cross-fade */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => { mx.font = `${Q.weight} ${fontPx}px ${Q.font}`; const w = mx.measureText(s).width, avail = Q.w - 120; return w > avail ? Math.floor((fontPx * avail) / w) : fontPx; };
    const mesh = screenCanvas(stage, Wp, Hp, (x, Wc, Hc, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(10,25,35,0.35)"; x.beginPath(); x.roundRect(ox + 5, oy + 9, pw, ph, 20); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 20); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 18); x.stroke();
      // accent: a little screw thread (three slanted strokes) over a water line
      x.strokeStyle = Q.edge; x.lineWidth = 7; x.lineCap = "round";
      for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(ox + 28 + i * 16, oy + ph * 0.66); x.lineTo(ox + 40 + i * 16, oy + ph * 0.28); x.stroke(); }
      x.fillStyle = Q.accent; x.beginPath(); x.roundRect(ox + 22, oy + ph * 0.7, 56, 9, 4); x.fill();
      const tx = ox + 100;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 6, pw - (tx - ox) - 8, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const slide = ph * 0.55;
      const line = (s, size, dy, a) => { x.globalAlpha = a; x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * slide, 1 - st.e);
      if (st.b) line(st.b, st.sb, (1 - st.e) * slide, st.e);
      x.globalAlpha = 1;
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x - 6, Q.y - 6);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutCubic(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, sa: sizeFor(Lb.a), sb: b ? sizeFor(b) : 0 });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { screwSet, screw, trough, waterSkin, pond, pockets, stream, fieldWater, cistern, trees, reeds, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: helix, motion: helix, helpers: { lowerHeight, terraceHeight, worldAt },
  };
}
