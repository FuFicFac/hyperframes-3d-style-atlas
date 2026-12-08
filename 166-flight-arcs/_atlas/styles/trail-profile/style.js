// styles/trail-profile/style.js — "Trail Profile" (style contract, kit-api §3).
//
// Everything comes from terrain-plan.js (Node-safe, computed once at load): the height field becomes a displaced grid
// with side skirts (the model), the least-cost trail becomes screen-space lines, cairns and a pin, and the curtain is
// one quad strip (two vertices per trail station) whose columns the planner places for any t (drop, peel, chart).
// The scene never animates anything itself: each prop's userData.update(t) reads the plan for t.
//
// Draw order (all transparent queue, explicit renderOrder): while the terrain is see-through the curtain lives INSIDE
// it, so the curtain (depth pre-pass + colour) is drawn first and the terrain (depth pre-pass + colour, front surface
// only) blends over it; once the terrain is opaque again the order flips so the translucent chart blends over the model.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { screenLines } from "../../kit/lines.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { noiseTexture, fbm2 } from "../../kit/textures.js";
import { pop } from "../../kit/motion.js";
import { clamp, ease, smoothstep } from "../../kit/time.js";
import * as P from "./terrain-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

const CURTAIN_VS = /* glsl */ `
attribute vec3 aCol; attribute vec3 aNrm;
attribute float aS; attribute float aV; attribute float aRed; attribute float aFlat; attribute float aHgt;
varying vec3 vCol; varying vec3 vN; varying float vS; varying float vTop; varying float vRed; varying float vFlat; varying float vY;
void main() {
  vCol = aCol; vN = aNrm; vS = aS; vTop = aV * aHgt; vRed = aRed; vFlat = aFlat; vY = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const CURTAIN_FS = /* glsl */ `
uniform vec3 uHem; uniform vec3 uSun;
uniform float uOpacity, uOpacityFlat, uHemW, uHemWChart, uPulse, uPulseGain, uColEvery, uColDark, uShade, uGridEvery, uGridDark, uBase, uE;
varying vec3 vCol; varying vec3 vN; varying float vS; varying float vTop; varying float vRed; varying float vFlat; varying float vY;
void main() {
  vec3 c = vCol;
  // column seams every uColEvery metres of trail (analytic AA, computed for every pixel)
  float cs = vS / uColEvery;
  float dc = abs(fract(cs + 0.5) - 0.5) / max(fwidth(cs), 1e-4);
  c *= 1.0 - uColDark * (1.0 - smoothstep(0.5, 1.5, dc));
  // elevation lines once the chart is flat
  float gy = (vY - uBase) / (uE * uGridEvery);
  float dg = abs(fract(gy + 0.5) - 0.5) / max(fwidth(gy), 1e-4);
  c *= 1.0 - uGridDark * (1.0 - smoothstep(0.5, 1.5, dg)) * smoothstep(0.97, 1.0, vFlat) * step(0.5, gy);
  // the red stretch pulses
  c *= 1.0 + uPulseGain * uPulse * vRed;
  // two-sided soft shading from the sun direction
  vec3 n = vN / max(length(vN), 1e-4);
  c *= 1.0 - uShade + uShade * abs(dot(n, uSun));
  // the hem: the trail line itself, along the top edge
  float hw = mix(uHemW, uHemWChart, vFlat);
  float fw = max(fwidth(vTop), 1e-5);
  float hem = 1.0 - smoothstep(hw - fw, hw + fw, vTop);
  c = mix(c, uHem * (1.0 + 0.5 * uPulse * vRed), hem);
  gl_FragColor = vec4(c, mix(uOpacity, uOpacityFlat, vFlat));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const PAL = spec.palette, M = P.MODEL;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const TR = P.buildTrail();
  const fp = P.fingerprint(TR);
  if (typeof window !== "undefined") window.__trailHash = fp;
  const cam = P.makeCamera(TR);
  const sunL = spec.lights.find((l) => l.id === "sun");
  const sunDir = new THREE.Vector3(...sunL.position).sub(new THREE.Vector3(...sunL.target)).normalize();

  // ---------------------------------------------------------------- the x-ray window
  // A quarter-resolution mask of where the curtain covers the screen, rendered every frame just before the main
  // render. The terrain reads it: inside the mask it turns see-through (it is glass over the curtain), elsewhere it
  // stays solid, so only the ground in front of the curtain is "laid bare".
  const maskRT = new THREE.WebGLRenderTarget(Math.round(stage.width / 4), Math.round(stage.height / 4), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  maskRT.texture.name = "curtainMask";
  const maskScene = new THREE.Scene();
  maskScene.background = null;
  const maskMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false });
  maskMat.name = "curtainMaskMat";
  const clearTmp = new THREE.Color();
  /** renderMask(): draw the curtain's screen coverage into maskRT with the current camera (call after aim) */
  function renderMask() {
    const R = stage.renderer;
    R.getClearColor(clearTmp);
    const ca = R.getClearAlpha(), prev = R.getRenderTarget();
    R.setRenderTarget(maskRT);
    R.setClearColor(0x000000, 1);
    R.clear(true, false, false);
    R.render(maskScene, stage.camera);
    R.setRenderTarget(prev);
    R.setClearColor(clearTmp, ca);
  }

  // ---------------------------------------------------------------- the table
  function table() {
    const tex = noiseTexture({ size: 256, scale: 5, octaves: 3, seed: 168, colorA: "#d6dcdf", colorB: "#e4e9eb", contrast: 0.5 });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(10, 10);
    const mat = materials.table.clone(); mat.map = tex; mat.name = "tableTop";
    const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat);
    m.rotation.x = -Math.PI / 2; m.position.y = M.table; m.receiveShadow = true; m.name = "table";
    return m;
  }

  // ---------------------------------------------------------------- the terrain model
  const T = spec.terrain;
  const bandCols = T.bands.map(([h, k]) => [h, lin(PAL[k])]);
  const rockC = lin(PAL.rock), rockD = lin(PAL.rockDark), skirtC = lin(PAL.skirt);
  function colourAt(h, slope, x, z, out) {
    let c = bandCols[0][1].clone();
    for (let k = 1; k < bandCols.length; k++) {
      const [h0, c0] = bandCols[k - 1], [h1, c1] = bandCols[k];
      if (h >= h1) c = c1.clone();
      else if (h > h0) { c = c0.clone().lerp(c1, smoothstep(h1 - 0.06, h1, h)); break; }
    }
    // steep faces turn to rock below the snow line (cliffs read as cliffs)
    const st = smoothstep(T.steepRock[0], T.steepRock[1], slope) * (1 - smoothstep(0.9, 1.0, h));
    c.lerp(rockD.clone().lerp(rockC, 0.5), st * 0.85);
    const v = 0.94 + 0.12 * fbm2(x * 3 + 20, z * 3 + 20, { seed: 1681, octaves: 3, period: 4096 });
    return out.copy(c).multiplyScalar(v);
  }
  function terrainGeometry() {
    const [sx, sz] = M.seg, nx = sx + 1, nz = sz + 1;
    const W = M.x1 - M.x0, D = M.z1 - M.z0;
    const H = new Float64Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = P.heightAt(M.x0 + (W * i) / sx, M.z0 + (D * j) / sz);
    const pos = [], nor = [], col = [], idx = [];
    const c = new THREE.Color();
    const dx = W / sx, dz = D / sz;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = M.x0 + dx * i, z = M.z0 + dz * j, h = H[j * nx + i];
      const hx = (H[j * nx + Math.min(nx - 1, i + 1)] - H[j * nx + Math.max(0, i - 1)]) / (dx * (Math.min(nx - 1, i + 1) - Math.max(0, i - 1)));
      const hz = (H[Math.min(nz - 1, j + 1) * nx + i] - H[Math.max(0, j - 1) * nx + i]) / (dz * (Math.min(nz - 1, j + 1) - Math.max(0, j - 1)));
      const l = Math.hypot(hx, 1, hz);
      pos.push(x, h, z); nor.push(-hx / l, 1 / l, -hz / l);
      colourAt(h, Math.hypot(hx, hz), x, z, c); col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < sz; j++) for (let i = 0; i < sx; i++) {
      const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    // skirts: the four sides, from the surface edge down to the plinth top (y = base)
    const edge = (pts, nrm) => {
      const s0 = pos.length / 3;
      for (const [x, z, h] of pts) {
        pos.push(x, h, z, x, M.base, z);
        nor.push(...nrm, ...nrm);
        col.push(skirtC.r, skirtC.g, skirtC.b, skirtC.r * 0.92, skirtC.g * 0.92, skirtC.b * 0.92);
      }
      for (let k = 0; k < pts.length - 1; k++) {
        const a = s0 + 2 * k, b = a + 2;
        // wind so the face points along nrm
        const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
        const ex = bx - ax, ez = bz - az, flip = -ez * nrm[0] + ex * nrm[2] < 0;
        if (!flip) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    };
    const row = (j) => Array.from({ length: nx }, (_, i) => [M.x0 + dx * i, M.z0 + dz * j, H[j * nx + i]]);
    const colm = (i) => Array.from({ length: nz }, (_, j) => [M.x0 + dx * i, M.z0 + dz * j, H[j * nx + i]]);
    edge(row(sz), [0, 0, 1]); edge(row(0), [0, 0, -1]); edge(colm(0), [-1, 0, 0]); edge(colm(sx), [1, 0, 0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
  function model() {
    const g = new THREE.Group(); g.name = "model";
    const geo = terrainGeometry();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, transparent: true, depthWrite: false });
    mat.name = "terrain";
    const U = {
      uContour: { value: M.contour }, uLineDark: { value: T.contourDark }, uLineW: { value: T.contourWidth }, uBandStep: { value: T.bandStep },
      uMask: { value: maskRT.texture }, uRes: { value: new THREE.Vector2(stage.width, stage.height) }, uGhost: { value: 1 },
    };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vHy;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHy = position.y;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vHy;\nuniform float uContour, uLineDark, uLineW, uBandStep, uGhost;\nuniform sampler2D uMask; uniform vec2 uRes;")
        .replace("#include <color_fragment>", `#include <color_fragment>
  float hh = vHy / uContour;
  float fr = fract(hh);
  float dl = abs(fract(hh + 0.5) - 0.5) / max(fwidth(hh), 1e-4);
  diffuseColor.rgb *= 1.0 + uBandStep * (fr - 0.5);
  diffuseColor.rgb *= 1.0 - uLineDark * (1.0 - smoothstep(uLineW - 0.5, uLineW + 0.5, dl));
  float xray = smoothstep(0.45, 0.95, texture2D(uMask, gl_FragCoord.xy / uRes).r);
  diffuseColor.a *= mix(1.0, uGhost, xray);`);
    };
    mat.customProgramCacheKey = () => "trail-profile-terrain";
    const terrain = new THREE.Mesh(geo, mat);
    terrain.castShadow = true; terrain.receiveShadow = true; terrain.name = "terrain";
    const preMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    preMat.name = "terrainDepth";
    const pre = new THREE.Mesh(geo, preMat); pre.name = "terrainDepth";
    g.add(pre, terrain);
    // the walnut plinth (4 cm rim) and the cream base level inside (seen only through the see-through terrain)
    const W = M.x1 - M.x0, D = M.z1 - M.z0, rim = 0.04;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 2 * rim, M.base - M.table, D + 2 * rim), materials.plinth);
    plinth.position.set((M.x0 + M.x1) / 2, (M.base + M.table) / 2, (M.z0 + M.z1) / 2);
    plinth.castShadow = true; plinth.receiveShadow = true; plinth.name = "plinth";
    g.add(plinth);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.002, D - 0.002), materials.floor);
    floor.rotation.x = -Math.PI / 2; floor.position.set((M.x0 + M.x1) / 2, M.base + 0.002, (M.z0 + M.z1) / 2); floor.name = "baseLevel";
    g.add(floor);
    g.userData = {
      terrain, pre,
      /** update(t): see-through level and draw order */
      update(t) {
        U.uGhost.value = P.ghostAt(t);
        const first = P.curtainFirst(t);
        pre.renderOrder = first ? 3 : 1;
        terrain.renderOrder = first ? 4 : 2;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the trail: guide, bold ink, red stretch
  const TS = spec.trail;
  const trailPts = Array.from({ length: TR.n }, (_, i) => [TR.x[i], TR.y[i] + P.TRAIL.lift, TR.z[i]]);
  function trail() {
    const g = new THREE.Group(); g.name = "trail";
    const guide = screenLines(stage, [trailPts], { width: TS.guideWidth, color: PAL.trailGuide, level: TS.guideLevel, dash: [0.045, 0.035, 0, 0], depth: "visible", bias: 0.02, blending: "normal", name: "trailGuide", renderOrder: 20 });
    const ink = screenLines(stage, [trailPts], { width: TS.width, color: PAL.trail, depth: "visible", bias: 0.02, blending: "normal", name: "trailInk", renderOrder: 21 });
    const R = TR.red;
    const redPts = trailPts.slice(R.i0, R.i1 + 1);
    const red = screenLines(stage, [redPts], { width: TS.redWidth, color: PAL.redHot, depth: "visible", bias: 0.02, blending: "normal", name: "trailRed", renderOrder: 22 });
    g.add(guide, ink, red);
    g.userData = {
      guide, ink, red,
      update(t) {
        const s = P.drawS(TR, t);
        ink.userData.setProgress(s <= 0 ? 0 : P.l3At(TR, s));
        guide.userData.setLevel(1 - 0.6 * smoothstep(2.4, 3.2, t));
        red.userData.setLevel(P.pulseAt(t));
        return s;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- cairns (three stacked stones each)
  function cairns() {
    const C = spec.cairn, per = 3, n = TR.cairns.length * per;
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mesh = new THREE.InstancedMesh(geo, materials.cairn, n);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = "cairns";
    const times = P.planEvents(TR).filter((e) => e.kind === "cairn").map((e) => e.t);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const stones = [];
    TR.cairns.forEach((c, k) => {
      let y = c.y - 0.004;
      for (let j = 0; j < per; j++) {
        const r = C.size * [1.0, 0.78, 0.55][j];
        const h = r * 0.62;
        stones.push({ x: c.x + 0.003 * Math.sin(k * 7 + j), y: y + h, z: c.z + 0.003 * Math.cos(k * 5 + j), r, h, rot: k * 1.3 + j * 0.9, k, j });
        y += 2 * h * 0.9;
      }
    });
    mesh.userData = {
      times,
      update(t) {
        let any = false;
        stones.forEach((s, i) => {
          const a = pop(t, times[s.k] + 0.05 * s.j, 0.34, 1.6);
          any = any || a > 0;
          e.set(0, s.rot, 0); q.setFromEuler(e);
          v.set(s.x, s.y * (0.4 + 0.6 * Math.min(1, a)), s.z);
          sc.set(s.r * a, s.h * a, s.r * a);
          m4.compose(v, q, sc); mesh.setMatrixAt(i, m4);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.visible = any;
      },
    };
    return mesh;
  }

  // ---------------------------------------------------------------- the map pin that runs the trail
  function pin() {
    const S = spec.pin;
    const g = new THREE.Group(); g.name = "pin";
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, S.stem, 12), materials.pinStem);
    stem.position.y = S.stem / 2; stem.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(S.head, 24, 16), materials.pinHead);
    head.position.y = S.stem + S.head * 0.6; head.castShadow = true;
    g.add(stem, head);
    g.userData.update = (t) => {
      const k = P.pinScale(t);
      g.visible = k > 0.002;
      if (!g.visible) return;
      const [x, y, z] = P.trailPoint(TR, P.pinS(TR, t));
      g.position.set(x, y, z);
      g.scale.setScalar(k);
    };
    return g;
  }

  // ---------------------------------------------------------------- the curtain (and, later, the chart)
  const CU = spec.curtain;
  function curtain() {
    const n = TR.n;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 2 * 3), nrm = new Float32Array(n * 2 * 3), flat = new Float32Array(n * 2), hgt = new Float32Array(n * 2);
    const colA = new Float32Array(n * 2 * 3), sA = new Float32Array(n * 2), vA = new Float32Array(n * 2), redA = new Float32Array(n * 2);
    const cls = [lin(PAL.green), lin(PAL.amber), lin(PAL.red)];
    for (let i = 0; i < n; i++) {
      // soft class blend over +-2 stations so the bands do not alias
      const c = new THREE.Color(0, 0, 0);
      let w = 0;
      for (let k = -2; k <= 2; k++) { const j = Math.min(n - 1, Math.max(0, i + k)); c.add(cls[TR.cls[j]].clone().multiplyScalar(1)); w++; }
      c.multiplyScalar(1 / w);
      const isRed = i >= TR.red.i0 && i <= TR.red.i1 ? 1 : 0;
      for (let r = 0; r < 2; r++) {
        const v = 2 * i + r;
        colA.set([c.r, c.g, c.b], v * 3); sA[v] = TR.s[i]; vA[v] = r; redA[v] = isRed;
      }
    }
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = 2 * i, b = a + 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    geo.setIndex(idx);
    const dyn = (arr, k) => new THREE.BufferAttribute(arr, k).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", dyn(pos, 3));
    geo.setAttribute("aNrm", dyn(nrm, 3));
    geo.setAttribute("aFlat", dyn(flat, 1));
    geo.setAttribute("aHgt", dyn(hgt, 1));
    geo.setAttribute("aCol", new THREE.BufferAttribute(colA, 3));
    geo.setAttribute("aS", new THREE.BufferAttribute(sA, 1));
    geo.setAttribute("aV", new THREE.BufferAttribute(vA, 1));
    geo.setAttribute("aRed", new THREE.BufferAttribute(redA, 1));
    const uniforms = {
      uHem: { value: lin(PAL.trail) }, uSun: { value: sunDir.clone() },
      uOpacity: { value: CU.opacity }, uOpacityFlat: { value: CU.opacityFlat }, uHemW: { value: CU.hem }, uHemWChart: { value: CU.hemChart },
      uPulse: { value: 0 }, uPulseGain: { value: CU.pulseGain }, uColEvery: { value: CU.columnEvery }, uColDark: { value: CU.columnDark },
      uShade: { value: CU.shade }, uGridEvery: { value: CU.gridEvery }, uGridDark: { value: CU.gridDark }, uBase: { value: P.CHART.base }, uE: { value: P.CHART.E * Math.cos(P.CHART.lean) },
    };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: CURTAIN_VS, fragmentShader: CURTAIN_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    mat.name = "curtain";
    const preMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    preMat.name = "curtainDepth";
    const mesh = new THREE.Mesh(geo, mat); mesh.name = "curtain"; mesh.frustumCulled = false;
    const twin = new THREE.Mesh(geo, maskMat); twin.name = "curtainMask"; twin.frustumCulled = false;
    maskScene.add(twin);
    const pre = new THREE.Mesh(geo, preMat); pre.name = "curtainDepth"; pre.frustumCulled = false;
    const g = new THREE.Group(); g.name = "curtainRig"; g.add(pre, mesh);
    const col = {};
    const X = new Float64Array(n), Z = new Float64Array(n);
    g.userData = {
      mesh, pre,
      update(t) {
        const on = t >= P.TIMES.drop.t0;
        g.visible = on; twin.visible = on;
        const first = P.curtainFirst(t);
        pre.renderOrder = first ? 1 : 3;
        mesh.renderOrder = first ? 2 : 4;
        if (!on) return;
        let maxH = 0;
        for (let i = 0; i < n; i++) {
          P.columnAt(TR, i, t, col);
          X[i] = col.x; Z[i] = col.zBot;
          const dy = Math.max(0, col.yTop - col.yBot), h = Math.hypot(dy, col.zTop - col.zBot) * (dy > 0 ? 1 : 0);
          maxH = Math.max(maxH, h);
          pos[6 * i] = col.x; pos[6 * i + 1] = col.yTop; pos[6 * i + 2] = dy > 0 ? col.zTop : col.zBot;
          pos[6 * i + 3] = col.x; pos[6 * i + 4] = col.yTop - dy; pos[6 * i + 5] = col.zBot;
          flat[2 * i] = flat[2 * i + 1] = col.flat;
          hgt[2 * i] = hgt[2 * i + 1] = h;
        }
        for (let i = 0; i < n; i++) {
          const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
          // normal = (strip tangent along the base) x (column direction, base -> top)
          const tx = X[b] - X[a], tz = Z[b] - Z[a];
          const cx = 0, cy = pos[6 * i + 1] - pos[6 * i + 4], cz = pos[6 * i + 2] - pos[6 * i + 5];
          let nx = 0 * cz - tz * cy, ny = tz * cx - tx * cz, nz = tx * cy - 0 * cx;
          const l = Math.hypot(nx, ny, nz);
          if (l < 1e-9) { const m = Math.hypot(tx, tz) || 1; nx = -tz / m; ny = 0; nz = tx / m; } else { nx /= l; ny /= l; nz /= l; }
          nrm[6 * i] = nrm[6 * i + 3] = nx; nrm[6 * i + 1] = nrm[6 * i + 4] = ny; nrm[6 * i + 2] = nrm[6 * i + 5] = nz;
        }
        for (const k of ["position", "aNrm", "aFlat", "aHgt"]) geo.attributes[k].needsUpdate = true;
        uniforms.uPulse.value = P.pulseAt(t);
        g.visible = maxH > 0.0005; twin.visible = g.visible;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the chart's base rail (comes up once flat)
  function chartRail() {
    const C = P.CHART, h = C.base - M.table;
    const g = new THREE.Group(); g.name = "chartRail";
    const bar = new THREE.Mesh(new THREE.BoxGeometry(C.w + 2 * C.stand.rim, h, C.stand.d), materials.plinth);
    bar.position.y = h / 2; bar.castShadow = true; bar.receiveShadow = true;
    g.add(bar);
    g.position.set(0, M.table, C.z);
    g.userData.update = (t) => {
      const k = ease.outCubic(clamp((t - P.TIMES.chart.t0) / (P.TIMES.chart.t1 - P.TIMES.chart.t0)));
      g.visible = k > 0.002;
      g.scale.set(k, 1, 1);
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line, rolling
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - 130;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(10,20,25,0.28)"; x.beginPath(); x.roundRect(ox + 5, oy + 9, pw, ph, 18); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 18); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 16); x.stroke();
      // mark: a tiny elevation profile (green, amber, red) under an orange trail line
      const bx = ox + 22, by = oy + ph / 2 + 22, prof = [[0, 0.1], [0.3, 0.16], [0.5, 0.34], [0.62, 0.36], [0.92, 0.92], [1, 0.95]];
      const cols = [PAL.green, PAL.green, PAL.amber, PAL.green, PAL.red];
      for (let k = 0; k < prof.length - 1; k++) {
        const [u0, v0] = prof[k], [u1, v1] = prof[k + 1];
        x.fillStyle = cols[k]; x.beginPath();
        x.moveTo(bx + u0 * 52, by); x.lineTo(bx + u0 * 52, by - v0 * 40); x.lineTo(bx + u1 * 52, by - v1 * 40); x.lineTo(bx + u1 * 52, by); x.closePath(); x.fill();
      }
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.lineJoin = "round"; x.beginPath();
      prof.forEach(([u, v], k) => (k ? x.lineTo(bx + u * 52, by - v * 40) : x.moveTo(bx + u * 52, by - v * 40))); x.stroke();
      const tx = ox + 98;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 7, pw - (tx - ox) - 10, ph - 14); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.9;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * roll);
      if (st.b) line(st.b, st.sb, (1 - st.e) * roll);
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

  /** aim(t): the planner's camera for t, applied to stage.camera, then the x-ray mask for that view (call last, right before stage.render) */
  const aim = (t) => {
    const c = cam.camAt(t), C = stage.camera;
    C.position.set(c.pos[0], c.pos[1], c.pos[2]);
    if (C.fov !== c.fov) { C.fov = c.fov; C.updateProjectionMatrix(); }
    C.lookAt(c.target[0], c.target[1], c.target[2]);
    C.updateMatrixWorld(true);
    renderMask();
    return c;
  };

  const props = { table, model, trail, cairns, pin, curtain, chartRail, caption };
  return {
    spec, palette: PAL, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: P, motion: P, trail: TR, fingerprint: fp, aim, camAt: cam.camAt,
  };
}
