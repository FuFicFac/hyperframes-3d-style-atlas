// styles/honeycomb/style.js — "Honeycomb" (style contract, kit-api §3).
//
// A macro of new wax comb glowing gold with backlight. comb.js owns every number that moves (the lattice, the spiral
// build order and every cell's rise / reshape / draw / fill / cap windows). Here: one RGBA float state texture
// (h, m, fill, cap per cell, indexed by axial q, r), rewritten from t and uploaded each frame; four instanced meshes
// whose vertex shaders read it — wax walls (cross-section r(theta) = mix(a, a / cos(phi), m): circle -> hexagon, with
// a rounded lip), honey surfaces (curved meniscus), wax caps (growing inward from the rim) — and the foundation sheet,
// whose fragment shader finds each pixel's cell and lights the triangular gaps between round cells. Backlight is a
// fake: emissive gold through walls, floors and honey; one real back light throws the honey speculars at the lens.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { uploadTexture } from "../../kit/textures.js";
import { depthOfField } from "../../kit/studio.js";
import { clamp, ease } from "../../kit/time.js";
import * as comb from "./comb.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const GLSL_COMMON = /* glsl */ `
uniform sampler2D uState;
uniform float uA, uW, uH, uGlow, uGap, uFillTop;
#define HC_PI3 1.0471975511965976
float hexR(float th, float m, out float dR) {
  float phi = mod(th + HC_PI3 * 0.5, HC_PI3) - HC_PI3 * 0.5;
  float c = cos(phi);
  dR = m * uA * sin(phi) / (c * c);
  return mix(uA, uA / c, m);
}
vec4 cellState(vec2 qr) {
  ivec2 ij = clamp(ivec2(floor(qr + vec2(${comb.COMB.OFF}.5))), ivec2(0), ivec2(${comb.COMB.N - 1}));
  return texelFetch(uState, ij, 0);
}
`;

function shareUniforms(shader, U) { for (const k of Object.keys(U)) shader.uniforms[k] = U[k]; }

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette, SH = spec.shade, C = comb.COMB;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const dof = spec.dof && post && opts.dof !== false
    ? depthOfField(stage, { relativeAperture: spec.dof.relativeAperture, maxblur: spec.dof.maxblur, focus: "target" })
    : null;
  const col = (hex) => new THREE.Color(hex);

  // ---------------------------------------------------------------- shared state texture + uniforms
  const N = C.N;
  const stateData = new Float32Array(N * N * 4);
  const stateTex = new THREE.DataTexture(stateData, N, N, THREE.RGBAFormat, THREE.FloatType);
  stateTex.minFilter = THREE.NearestFilter; stateTex.magFilter = THREE.NearestFilter; stateTex.generateMipmaps = false;
  stateTex.needsUpdate = true;
  const U = {
    uState: { value: stateTex },
    uA: { value: C.a }, uW: { value: C.w }, uH: { value: C.H }, uGlow: { value: 1 }, uGap: { value: 0 }, uFillTop: { value: C.fillTop },
  };

  const nA = SH.angles;
  // ---------------------------------------------------------------- geometry builders (profile space + winding check)
  function gridIndex(rows, cols, posOf, nrmOf) {
    // quads between consecutive rows and columns; each triangle wound so its face normal agrees with the intended one
    const idx = [];
    const v = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
    const tri = (a, b, c) => {
      const pa = posOf(a), pb = posOf(b), pc = posOf(c);
      e1.subVectors(pb, pa); e2.subVectors(pc, pa); v.crossVectors(e1, e2);
      n.copy(nrmOf(a)).add(nrmOf(b)).add(nrmOf(c));
      if (v.dot(n) >= 0) idx.push(a, b, c); else idx.push(a, c, b);
    };
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = i * cols + j + 1, c = (i + 1) * cols + j, d = (i + 1) * cols + j + 1;
      tri(a, b, d); tri(a, d, c);
    }
    return idx;
  }

  function instancing(geo) {
    const cells = plan.cells;
    const cell = new Float32Array(cells.length * 2), cen = new Float32Array(cells.length * 2);
    cells.forEach((c, i) => { cell[i * 2] = c.q; cell[i * 2 + 1] = c.r; cen[i * 2] = c.x; cen[i * 2 + 1] = c.z; });
    geo.setAttribute("aCell", new THREE.InstancedBufferAttribute(cell, 2));
    geo.setAttribute("aCenter", new THREE.InstancedBufferAttribute(cen, 2));
    geo.instanceCount = cells.length;
    return geo;
  }

  // wall: rows = outer foot, lip (L rows, alpha 0..pi), inner foot; columns = angles 0..2pi (seam duplicated)
  function wallGeometry() {
    const L = SH.lipRows, w = C.w;
    const rows = [{ dr: 0, yf: 0, yo: -0.03, nr: 1, ny: 0 }];
    for (let i = 0; i < L; i++) {
      const al = (Math.PI * i) / (L - 1);
      rows.push({ dr: -w / 2 + (w / 2) * Math.cos(al), yf: 1, yo: (w / 2) * Math.sin(al), nr: Math.cos(al), ny: Math.sin(al) });
    }
    rows.push({ dr: -w, yf: 0, yo: -0.03, nr: -1, ny: 0 });
    const cols = nA + 1, nv = rows.length * cols;
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), prof = new Float32Array(nv * 4), pn = new Float32Array(nv * 2);
    rows.forEach((r, i) => {
      for (let j = 0; j < cols; j++) {
        const th = (j / nA) * Math.PI * 2, k = i * cols + j;
        const rad = C.a + r.dr;
        pos.set([rad * Math.cos(th), r.yf * C.H + r.yo, rad * Math.sin(th)], k * 3);
        nrm.set([r.nr * Math.cos(th), r.ny, r.nr * Math.sin(th)], k * 3);
        prof.set([th, r.dr, r.yf, r.yo], k * 4);
        pn.set([r.nr, r.ny], k * 2);
      }
    });
    const P3 = (k) => new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
    const N3 = (k) => new THREE.Vector3(nrm[k * 3], nrm[k * 3 + 1], nrm[k * 3 + 2]);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    g.setAttribute("aProf", new THREE.BufferAttribute(prof, 4));
    g.setAttribute("aPn", new THREE.BufferAttribute(pn, 2));
    g.setIndex(gridIndex(rows.length, cols, P3, N3));
    return instancing(g);
  }

  // disc (honey surface / cap): rows = rho, columns = angles
  function discGeometry(rhos) {
    const cols = nA + 1, nv = rhos.length * cols;
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), prof = new Float32Array(nv * 2);
    rhos.forEach((rho, i) => {
      for (let j = 0; j < cols; j++) {
        const th = (j / nA) * Math.PI * 2, k = i * cols + j;
        pos.set([rho * Math.cos(th), 0, rho * Math.sin(th)], k * 3);
        nrm.set([0, 1, 0], k * 3);
        prof.set([th, rho], k * 2);
      }
    });
    const P3 = (k) => new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
    const N3 = () => new THREE.Vector3(0, 1, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    g.setAttribute("aProf", new THREE.BufferAttribute(prof, 2));
    g.setIndex(gridIndex(rhos.length, cols, P3, N3));
    return instancing(g);
  }

  // ---------------------------------------------------------------- materials (standard/physical + vertex rewrite)
  function wallMaterial() {
    const m = materials.wax.clone();
    m.emissive = col(P.glow);
    const UG = { uGlowCol: { value: col(P.glow) }, uWallGlow: { value: SH.wallGlow }, uWallRim: { value: SH.wallRim }, uDeep: { value: col(P.waxDeep) } };
    m.onBeforeCompile = (s) => {
      shareUniforms(s, U); shareUniforms(s, UG);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\n${GLSL_COMMON}\nattribute vec2 aCell; attribute vec2 aCenter; attribute vec4 aProf; attribute vec2 aPn;\nvarying float vYf; varying float vSide;`)
        .replace("#include <beginnormal_vertex>", `
          vec4 st = cellState(aCell);
          float h = st.x, mm = st.y;
          float th = aProf.x;
          float dR; float Rr = hexR(th, mm, dR);
          vec2 dir = vec2(cos(th), sin(th)), perp = vec2(-sin(th), cos(th));
          vec2 nh = normalize(Rr * dir - dR * perp);
          float kk = (uA + aProf.y) / uA;
          vec2 xz = aCenter + dir * Rr * kk;
          float alive = step(0.004, h);
          vec3 cellPos = vec3(xz.x, aProf.z * uH * h + aProf.w * (0.35 + 0.65 * clamp(h * 4.0, 0.0, 1.0)), xz.y);
          cellPos = mix(vec3(aCenter.x, -0.2, aCenter.y), cellPos, alive);
          vYf = aProf.z; vSide = aPn.x;
          vec3 objectNormal = normalize(vec3(nh.x * aPn.x, aPn.y, nh.y * aPn.x));`)
        .replace("#include <begin_vertex>", "vec3 transformed = cellPos;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform float uGlow; uniform vec3 uGlowCol, uDeep; uniform float uWallGlow, uWallRim;\nvarying float vYf; varying float vSide;`)
        .replace("#include <color_fragment>", `#include <color_fragment>\n  diffuseColor.rgb = mix(uDeep, diffuseColor.rgb, 0.55 + 0.45 * vYf);`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float ndv = abs(dot(normal, normalize(vViewPosition)));
          float rim = pow(1.0 - ndv, 2.0);
          totalEmissiveRadiance = uGlowCol * uGlow * (uWallGlow * (0.45 + 0.55 * vYf) + uWallRim * rim);`);
    };
    return m;
  }

  function honeyMaterial() {
    const m = materials.honey.clone();
    m.emissive = col(P.honeyMid);
    const UH = { uDeepH: { value: col(P.honeyDeep) }, uMidH: { value: col(P.honeyMid) }, uRimH: { value: col(P.honeyRim) }, uHoneyGlow: { value: SH.honeyGlow }, uMen: { value: SH.meniscus } };
    m.onBeforeCompile = (s) => {
      shareUniforms(s, U); shareUniforms(s, UH);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\n${GLSL_COMMON}\nuniform float uMen;\nattribute vec2 aCell; attribute vec2 aCenter; attribute vec2 aProf;\nvarying float vRho; varying float vFill;`)
        .replace("#include <beginnormal_vertex>", `
          vec4 st = cellState(aCell);
          float h = st.x, mm = st.y, fill = st.z;
          float th = aProf.x, rho = aProf.y;
          float dR; float Rr = hexR(th, mm, dR);
          vec2 dir = vec2(cos(th), sin(th));
          float rin = Rr * (uA - uW - 0.012) / uA;
          vec2 xz = aCenter + dir * rin * rho;
          float men = uMen * smoothstep(0.0, 0.35, fill);
          float y = fill * uFillTop * uH * h + men * pow(rho, 5.0);
          float dydr = men * 5.0 * pow(rho, 4.0) / max(rin, 0.2);
          float alive = step(0.006, fill) * step(0.004, h);
          vec3 cellPos = mix(vec3(aCenter.x, -0.3, aCenter.y), vec3(xz.x, y, xz.y), alive);
          vRho = rho; vFill = fill;
          vec3 objectNormal = normalize(vec3(-dydr * dir.x, 1.0, -dydr * dir.y));`)
        .replace("#include <begin_vertex>", "vec3 transformed = cellPos;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform float uGlow; uniform vec3 uDeepH, uMidH, uRimH; uniform float uHoneyGlow;\nvarying float vRho; varying float vFill;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          vec3 hc = mix(uRimH, uMidH, smoothstep(0.05, 0.45, vFill));
          float depthK = smoothstep(0.35, 1.0, vFill) * (1.0 - smoothstep(0.25, 0.97, vRho));
          hc = mix(hc, uDeepH, depthK * 0.9);
          diffuseColor.rgb = hc;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float edge = smoothstep(0.6, 1.0, vRho);
          totalEmissiveRadiance = mix(uMidH, uRimH, edge) * uGlow * uHoneyGlow * (0.55 + 0.45 * edge);`);
    };
    return m;
  }

  function capMaterial() {
    const m = materials.cap.clone();
    m.emissive = col(P.glow);
    const UC = { uCapDome: { value: SH.capDome }, uCapGlow: { value: SH.capGlow }, uShade: { value: col(P.capShade) }, uGlowCol: { value: col(P.glow) } };
    m.onBeforeCompile = (s) => {
      shareUniforms(s, U); shareUniforms(s, UC);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\n${GLSL_COMMON}\nuniform float uCapDome;\nattribute vec2 aCell; attribute vec2 aCenter; attribute vec2 aProf;\nvarying float vRf; varying vec2 vCapXZ;`)
        .replace("#include <beginnormal_vertex>", `
          vec4 st = cellState(aCell);
          float h = st.x, mm = st.y, cp = st.w;
          float th = aProf.x, rho = aProf.y;
          float dR; float Rr = hexR(th, mm, dR);
          vec2 dir = vec2(cos(th), sin(th));
          float rc = Rr * (uA - uW * 0.95) / uA;
          float rf = 1.0 - cp * (1.0 - rho);
          vec2 xz = aCenter + dir * rc * rf;
          float dome = uCapDome * cp;
          float y = uH * h - 0.03 + dome * (1.0 - rf * rf);
          float dydr = -2.0 * dome * rf / max(rc, 0.2);
          float alive = step(0.004, cp);
          vec3 cellPos = mix(vec3(aCenter.x, -0.4, aCenter.y), vec3(xz.x, y, xz.y), alive);
          vRf = rf; vCapXZ = xz;
          vec3 objectNormal = normalize(vec3(-dydr * dir.x, 1.0, -dydr * dir.y));`)
        .replace("#include <begin_vertex>", "vec3 transformed = cellPos;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform float uGlow, uCapGlow; uniform vec3 uShade, uGlowCol;\nvarying float vRf; varying vec2 vCapXZ;
          float capHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          float mottle = capHash(floor(vCapXZ * 26.0)) * 0.5 + capHash(floor(vCapXZ * 9.0)) * 0.5;
          diffuseColor.rgb = mix(diffuseColor.rgb, uShade, 0.22 * mottle + 0.7 * smoothstep(0.6, 1.0, vRf));`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance = uGlowCol * uGlow * uCapGlow * (0.6 + 0.4 * vRf);`);
    };
    return m;
  }

  function sheetMaterial() {
    const m = materials.sheet.clone();
    m.emissive = col(P.glow);
    const US = {
      uGlowCol: { value: col(P.glow) }, uFloor: { value: col(P.floor) }, uGapCol: { value: col(P.gap) }, uGapEdge: { value: col(P.gapEdge) },
      uSheetGlow: { value: SH.sheetGlow }, uFloorGlow: { value: SH.floorGlow }, uGapGlow: { value: SH.gapGlow },
    };
    const D = comb.DIRS_BY_ANGLE.map(([q, r]) => `vec2(${q}.0, ${r}.0)`).join(", ");
    m.onBeforeCompile = (s) => {
      shareUniforms(s, U); shareUniforms(s, US);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vSheetXZ;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n  vSheetXZ = (modelMatrix * vec4(transformed, 1.0)).xz;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\n${GLSL_COMMON}
          uniform vec3 uGlowCol, uFloor, uGapCol, uGapEdge; uniform float uSheetGlow, uFloorGlow, uGapGlow;
          varying vec2 vSheetXZ;
          const vec2 HC_DIRS[6] = vec2[6](${D});
          float sheetGap; float sheetFloor; float sheetAo;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          {
            vec2 p = vSheetXZ;
            float rf = p.y / (1.7320508075688772 * uA);
            float qf = p.x / (2.0 * uA) - rf * 0.5;
            float sf = -qf - rf;
            float q = floor(qf + 0.5), r = floor(rf + 0.5), s3 = floor(sf + 0.5);
            float dq = abs(q - qf), dr = abs(r - rf), ds = abs(s3 - sf);
            float fixQ = (dq > dr && dq > ds) ? 1.0 : 0.0;
            float fixR = (1.0 - fixQ) * ((dr > ds) ? 1.0 : 0.0);
            q = mix(q, -r - s3, fixQ);
            r = mix(r, -q - s3, fixR);
            vec2 qr = vec2(q, r);
            vec2 c = vec2(2.0 * uA * (q + r * 0.5), 1.7320508075688772 * uA * r);
            vec2 d = p - c;
            float rho = length(d);
            float th = atan(d.y, d.x + 1e-6);
            th = th < 0.0 ? th + 6.283185307179586 : th;
            int k = int(clamp(floor(th / HC_PI3), 0.0, 5.0));
            vec4 sc = cellState(qr);
            vec4 s1 = cellState(qr + HC_DIRS[k]);
            vec4 s2 = cellState(qr + HC_DIRS[(k + 1) % 6]);
            float dR; float Rc = hexR(th, sc.y, dR);
            float built = smoothstep(0.08, 0.3, min(sc.x, min(s1.x, s2.x)));
            sheetGap = built * smoothstep(Rc + 0.005, Rc + 0.03, rho);
            float inner = Rc * (uA - uW) / uA;
            sheetFloor = step(0.004, sc.x) * (1.0 - smoothstep(inner + 0.005, inner + 0.03, rho));
            sheetAo = sheetFloor * smoothstep(inner - 0.6, inner, rho) * clamp(sc.x * 1.5, 0.0, 1.0);
            diffuseColor.rgb = mix(diffuseColor.rgb, uFloor, sheetFloor * 0.85);
            diffuseColor.rgb *= 1.0 - 0.32 * sheetAo;
            vec2 mp = floor(p * 3.0);
            float mot = fract(sin(dot(mp, vec2(12.9898, 78.233))) * 43758.5453);
            vec2 mp2 = floor(p * 0.9);
            float mot2 = fract(sin(dot(mp2, vec2(39.3468, 11.135))) * 43758.5453);
            diffuseColor.rgb *= 1.0 + (1.0 - sheetFloor) * (0.05 * (mot - 0.5) + 0.08 * (mot2 - 0.5));
            float g = sheetGap * uGap;
            diffuseColor.rgb = mix(diffuseColor.rgb, uGapCol, g);
          }`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance = uGlowCol * uGlow * (uSheetGlow + uFloorGlow * sheetFloor * (1.0 - 0.5 * sheetAo))
            + mix(uGapCol, uGapEdge, 0.08) * uGapGlow * sheetGap * uGap;`);
    };
    return m;
  }

  // ---------------------------------------------------------------- props
  let plan = null;
  /** comb(plan) -> Group (sheet, walls, honey, caps); userData.update(t) rewrites the state texture from the plan */
  function honeycomb(thePlan) {
    plan = thePlan;
    const g = new THREE.Group();
    const R = C.region;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), sheetMaterial());
    sheet.rotation.x = -Math.PI / 2;
    sheet.position.set((R.x0 + R.x1) / 2, 0, (R.z0 + R.z1) / 2);
    const walls = new THREE.Mesh(wallGeometry(), wallMaterial());
    const honey = new THREE.Mesh(discGeometry([0, 0.22, 0.45, 0.65, 0.8, 0.9, 0.95, 0.98, 1]), honeyMaterial());
    const caps = new THREE.Mesh(discGeometry([0, 0.25, 0.5, 0.7, 0.85, 0.94, 1]), capMaterial());
    for (const m of [walls, honey, caps]) m.frustumCulled = false;
    g.add(sheet, walls, honey, caps);
    const cellIndex = plan.cells.map((c) => ((c.r + C.OFF) * N + (c.q + C.OFF)) * 4);
    const buf = new Float32Array(plan.cells.length * 4);
    g.userData.update = (t) => {
      plan.stateAt(t, buf);
      for (let i = 0; i < cellIndex.length; i++) {
        const o = cellIndex[i];
        stateData[o] = buf[i * 4]; stateData[o + 1] = buf[i * 4 + 1]; stateData[o + 2] = buf[i * 4 + 2]; stateData[o + 3] = buf[i * 4 + 3];
      }
      uploadTexture(stage, stateTex);
      U.uGap.value = plan.gapAt(t);
      U.uGlow.value = plan.glowAt(t);
    };
    g.userData.parts = { sheet, walls, honey, caps };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - 150;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(40,20,0,0.3)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // accent: three little hexagons, left of the text
      const hx = (cx, cy, r) => { x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; x.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); } x.closePath(); };
      const cx = ox + 58, cy = oy + ph / 2, r = 13;
      x.lineWidth = 4; x.strokeStyle = Q.accent; x.fillStyle = Q.accent;
      hx(cx - r * 0.87, cy - r * 0.75, r); x.stroke();
      hx(cx + r * 0.87, cy - r * 0.75, r); x.fill();
      hx(cx, cy + r * 0.75, r); x.stroke();
      const tx = ox + pw / 2 + 40;
      x.save(); x.beginPath(); x.rect(ox + 100, oy + 6, pw - 112, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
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

  const props = { honeycomb, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: comb, motion: comb, dof,
  };
}
