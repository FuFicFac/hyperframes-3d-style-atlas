// styles/region-lift/style.js — "Region Lift" (style contract, kit-api §3).
//
// Everything comes from lift-plan.js (Node-safe, computed once at load). The land is ONE displaced grid on a 2.5 cm
// lattice (relief, dusty albedo, coast and hole as per-vertex signed distances); a patched MeshStandardMaterial sets the
// names-in-the-land, the dimming and the cut (sea side and hole discarded after every derivative). The chosen country is
// a separate piece built on the SAME lattice (so it matches the land exactly when seated): a top grid, strata walls, a
// bottom, its terracotta border, rivers, town dots and a floating name plate, all in one group that the plan lifts. The
// hole it leaves has inward strata walls and an amber rim; its floor is the navy base plate (the sea), darkened toward
// the walls. Borders, rivers and rims are kit screen lines at level 1 (dimmed by colour, never by level). The caption is
// an exact-colour overlay. The scene never animates anything itself: each prop's update(t) reads the plan for t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { screenCanvas } from "../../kit/overlay.js";
import { screenLines } from "../../kit/lines.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { clamp, ease } from "../../kit/time.js";
import * as P from "./lift-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex) => new THREE.Color(hex);
const hexMix = (a, b, k) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const r3 = (v) => Math.round(v * 1000) / 1000;

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, PAL = spec.palette, M = P.MAP, MS = spec.map;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const PL = P.plan();
  const fp = P.fingerprint();
  if (typeof window !== "undefined") window.__liftHash = fp;
  const PC = PL.piece, PF = PC.F;

  // ---------------------------------------------------------------- the shared lattice (land + piece use the same samples)
  const cell = M.cell;
  const NX = Math.round((M.x1 - M.x0) / cell) + 1, NZ = Math.round((M.z1 - M.z0) / cell) + 1, N = NX * NZ;
  const LX = (i) => M.x0 + i * cell, LZ = (j) => M.z0 + j * cell;
  const H = new Float32Array(N), COL = new Float32Array(N * 3), LAND = new Float32Array(N), SD = new Float32Array(N).fill(-0.5);
  const cD = lin(PAL.sandDark), cS = lin(PAL.sand), cL = lin(PAL.sandLight), cR = lin(PAL.rock), tmp = new THREE.Color();
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, x = LX(i), z = LZ(j);
    const s = P.sampleAt(x, z);
    H[k] = s.h; LAND[k] = Math.max(-0.5, Math.min(0.5, s.land));
    if (s.tone < 0.5) tmp.copy(cD).lerp(cS, s.tone / 0.5); else tmp.copy(cS).lerp(cL, (s.tone - 0.5) / 0.5);
    tmp.lerp(cR, s.rock * 0.7);
    COL[3 * k] = tmp.r; COL[3 * k + 1] = tmp.g; COL[3 * k + 2] = tmp.b;
  }
  // the chosen country's signed distance (+ inside), only near it
  const [bx0, bz0, bx1, bz1] = PC.bbox, pad = 0.1;
  const I0 = Math.max(0, Math.floor((bx0 - pad - M.x0) / cell)), I1 = Math.min(NX - 1, Math.ceil((bx1 + pad - M.x0) / cell));
  const J0 = Math.max(0, Math.floor((bz0 - pad - M.z0) / cell)), J1 = Math.min(NZ - 1, Math.ceil((bz1 + pad - M.z0) / cell));
  for (let j = J0; j <= J1; j++) for (let i = I0; i <= I1; i++) SD[j * NX + i] = Math.max(-0.5, Math.min(0.5, PF.sd(LX(i), LZ(j))));
  const NOR = new Float32Array(N * 3);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i;
    const i0 = Math.max(0, i - 1), i1 = Math.min(NX - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(NZ - 1, j + 1);
    const hx = (MS.shadeExag * (H[j * NX + i1] - H[j * NX + i0])) / (cell * (i1 - i0)), hz = (MS.shadeExag * (H[j1 * NX + i] - H[j0 * NX + i])) / (cell * (j1 - j0));
    const l = Math.hypot(hx, 1, hz);
    NOR[3 * k] = -hx / l; NOR[3 * k + 1] = 1 / l; NOR[3 * k + 2] = -hz / l;
  }
  /** a grid mesh over lattice range [i0..i1] x [j0..j1]; keepCell(a,b,c,d) decides which cells get triangles */
  function latticeGeometry(i0, i1, j0, j1, keepCell) {
    const nx = i1 - i0 + 1, nz = j1 - j0 + 1, n = nx * nz;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), sd = new Float32Array(n), land = new Float32Array(n);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const q = j * nx + i, k = (j + j0) * NX + (i + i0);
      pos[3 * q] = LX(i + i0); pos[3 * q + 1] = H[k]; pos[3 * q + 2] = LZ(j + j0);
      for (let c = 0; c < 3; c++) { nor[3 * q + c] = NOR[3 * k + c]; col[3 * q + c] = COL[3 * k + c]; }
      sd[q] = SD[k]; land[q] = LAND[k];
    }
    const idx = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
      if (!keepCell(a, b, d, e, sd, land)) continue;
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aSD", new THREE.BufferAttribute(sd, 1));
    g.setAttribute("aLand", new THREE.BufferAttribute(land, 1));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
    g.computeBoundingSphere();
    return g;
  }

  // ---------------------------------------------------------------- names set into the land (one mask texture)
  const NM = MS.names, [nrx, nrz, nrw, nrd] = NM.rect;
  const namesTex = (() => {
    const cw = Math.round(nrw * NM.pxPerM), ch = Math.round(nrd * NM.pxPerM);
    const c = newCanvas(cw, ch), x = canvas2d(c);
    x.fillStyle = "#000000"; x.fillRect(0, 0, cw, ch);
    x.fillStyle = "#ffffff"; x.textAlign = "center"; x.textBaseline = "middle";
    for (const n of PL.names) {
      let px = Math.round((P.NAMES.cap * NM.pxPerM) / NM.capRatio);
      const set = () => { x.font = `${spec.text.weight} ${px}px ${spec.text.font}`; x.letterSpacing = `${Math.round(px * NM.track)}px`; };
      set();
      const w = x.measureText(n.name).width, avail = n.w * NM.pxPerM;
      if (w > avail) { px = Math.floor((px * avail) / w); set(); }
      // letterSpacing adds a trailing gap: shift by half of it so the word is centred
      x.fillText(n.name, (n.c[0] - nrx) * NM.pxPerM + Math.round(px * NM.track) / 2, (n.c[1] - nrz) * NM.pxPerM + px * 0.03);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = 8;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  })();
  const nameC = PL.names.map((n) => new THREE.Vector2(n.c[0], n.c[1]));

  // ---------------------------------------------------------------- the top-surface material (land or piece)
  const DM = MS.dim, WM = MS.wash;
  function topMaterial(kind) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: MS.roughness, metalness: 0 });
    mat.name = kind === "land" ? "landTop" : "pieceTop";
    const U = {
      uNames: { value: namesTex }, uNameR: { value: new THREE.Vector4(nrx, nrz, nrw, nrd) },
      uNameC: { value: nameC }, uNameA: { value: PL.names.map(() => 0) }, uNameInk: { value: lin(PAL.nameInk) }, uNameK: { value: NM.strength },
      uDim: { value: 0 }, uDimAmt: { value: DM.amount }, uDimLevel: { value: DM.level }, uDimTint: { value: new THREE.Vector3(...DM.tint) },
      uWash: { value: 0 }, uWashC: { value: lin(PAL.wash) }, uSandC: { value: lin(PAL.sand) }, uWashCon: { value: WM.contrast },
      uLip: { value: MS.holeLip },
    };
    const cut = kind === "land" ? "if (vLand < 0.0 || vSD > uLip) discard;" : "if (vSD < 0.0) discard;";
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aSD; attribute float aLand;\nvarying float vSD; varying float vLand; varying vec2 vMap;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSD = aSD; vLand = aLand; vMap = position.xz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying float vSD; varying float vLand; varying vec2 vMap;
uniform sampler2D uNames; uniform vec4 uNameR; uniform vec2 uNameC[7]; uniform float uNameA[7]; uniform vec3 uNameInk; uniform float uNameK;
uniform float uDim, uDimAmt, uDimLevel; uniform vec3 uDimTint;
uniform float uWash, uWashCon, uLip; uniform vec3 uWashC, uSandC;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  // names set into the land: one mask, the nearest anchor says whose name a pixel belongs to (no branches)
  vec2 nuv = (vMap - uNameR.xy) / uNameR.zw;
  float inR = step(0.0, nuv.x) * step(nuv.x, 1.0) * step(0.0, nuv.y) * step(nuv.y, 1.0);
  float nm = texture2D(uNames, clamp(nuv, 0.0, 1.0)).r * inR;
  float na = 0.0, nb = 1e9;
  for (int k = 0; k < 7; k++) { float d = distance(vMap, uNameC[k]); float s = step(d, nb); nb = mix(nb, d, s); na = mix(na, uNameA[k], s); }
  vec3 c = diffuseColor.rgb;
  c = mix(c, uNameInk, clamp(nm * na * uNameK, 0.0, 1.0));
  // the lifted piece washes toward cream-white with lower contrast
  c = mix(c, max(uWashC + (c - uSandC) * uWashCon, vec3(0.0)), uWash);
  // the rest dims toward its own desaturated grey (lower contrast, darker), never toward black
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 dimC = mix(vec3(lum), vec3(0.42), 0.3) * uDimTint * uDimLevel;
  c = mix(c, dimC, uDim * uDimAmt);
  diffuseColor.rgb = c;
  ${cut}`);
    };
    mat.customProgramCacheKey = () => `region-lift-${kind}`;
    mat.userData.U = U;
    return mat;
  }

  // ---------------------------------------------------------------- strata walls (piece edge, hole walls, coast cliff)
  const ST = spec.strata;
  function strataMaterial(name, ao) {
    const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.97, metalness: 0, side: THREE.DoubleSide });
    mat.name = name;
    const U = {
      uA: { value: lin(PAL.strataA) }, uB: { value: lin(PAL.strataB) }, uTopC: { value: lin(PAL.topSoil) },
      uBandH: { value: ST.bandH }, uWarp: { value: new THREE.Vector2(...ST.warp) }, uWave: { value: new THREE.Vector4(...ST.wave) }, uTopW: { value: ST.top },
      uAo: { value: ao }, uD: { value: M.D }, uDim: { value: 0 }, uDimAmt: { value: DM.amount }, uDimLevel: { value: DM.level },
    };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aWall; varying vec3 vW;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = vec3(position.y, aWall.x, aWall.y);");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec3 vW;
uniform vec3 uA, uB, uTopC; uniform vec4 uWave; uniform vec2 uWarp; uniform float uBandH, uTopW, uAo, uD, uDim, uDimAmt, uDimLevel;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  float y = vW.x + uWave.x * sin(vW.y * uWave.y) + uWave.z * sin(vW.y * uWave.w + 1.3);
  // irregular layer thicknesses: the band coordinate is warped by a slow sine of height
  float q = (y + 1.0) / uBandH + uWarp.x * sin((y + 1.0) * uWarp.y);
  float fq = max(fwidth(q), 1e-4);
  float tri = abs(fract(q) - 0.5) * 2.0;
  vec3 c = mix(uA, uB, smoothstep(0.5 - fq, 0.5 + fq, tri));
  float depth = vW.z - vW.x;
  float fd = max(fwidth(depth), 1e-5);
  c = mix(c, uTopC, 1.0 - smoothstep(uTopW - fd, uTopW + fd, depth));
  c *= mix(1.0 - uAo, 1.0, smoothstep(-uD, -uD + 0.16, vW.x));
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, mix(vec3(lum), vec3(0.42), 0.3) * uDimLevel, uDim * uDimAmt);
  diffuseColor.rgb = c;`);
    };
    mat.customProgramCacheKey = () => "region-lift-strata";
    mat.userData.U = U;
    return mat;
  }
  /** vertical wall along a polyline from the land top down to -D; faces the side where faceOut(x, z) is true */
  function wallGeometry(pts, closed, faceOut) {
    const n = pts.length, m = closed ? n + 1 : n;
    const P2 = (k) => pts[k % n];
    // one orientation for the whole wall, from the majority of samples
    let vote = 0;
    for (let k = 0; k < n; k += Math.max(1, Math.floor(n / 40))) {
      const a = P2(k), b = closed ? P2(k + 1) : pts[Math.min(n - 1, k + 1)], c0 = closed ? a : pts[Math.max(0, k - 1)];
      const tx = b[0] - c0[0], tz = b[1] - c0[1], l = Math.hypot(tx, tz) || 1;
      vote += faceOut(a[0] + (tz / l) * 0.01, a[1] - (tx / l) * 0.01) ? 1 : -1;
    }
    const sgn = vote >= 0 ? 1 : -1; // normal = sgn * (tz, -tx)
    const pos = new Float32Array(m * 2 * 3), nor = new Float32Array(m * 2 * 3), wall = new Float32Array(m * 2 * 2);
    let s = 0;
    for (let k = 0; k < m; k++) {
      const p = P2(k);
      const prev = closed ? P2(k + n - 1) : pts[Math.max(0, k - 1)], next = closed ? P2(k + 1) : pts[Math.min(n - 1, k + 1)];
      const tx = next[0] - prev[0], tz = next[1] - prev[1], l = Math.hypot(tx, tz) || 1;
      const nx = (sgn * tz) / l, nz = (-sgn * tx) / l;
      if (k > 0) { const q = P2(k - 1); s += Math.hypot(p[0] - q[0], p[1] - q[1]); }
      const h = P.heightAt(p[0], p[1]);
      pos.set([p[0], h, p[1], p[0], -M.D, p[1]], k * 6);
      nor.set([nx, 0, nz, nx, 0, nz], k * 6);
      wall.set([s, h, s, h], k * 4);
    }
    const idx = [];
    for (let k = 0; k < m - 1; k++) {
      const t0 = 2 * k, b0 = t0 + 1, t1 = t0 + 2, b1 = t0 + 3;
      const a = P2(k), b = P2(k + 1), dx = b[0] - a[0], dz = b[1] - a[1];
      // geometric normal of (t0, b0, t1) points along (-dz, 0, dx); flip the winding when the wall faces the other way
      const want = [sgn * dz, -sgn * dx];
      if (-dz * want[0] + dx * want[1] >= 0) idx.push(t0, b0, t1, t1, b0, b1); else idx.push(t0, t1, b0, t1, b1, b0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("aWall", new THREE.BufferAttribute(wall, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  // ---------------------------------------------------------------- lines draped on the relief
  const LS = spec.lines;
  const drape = (pts2, dy = LS.lift) => pts2.map(([x, z]) => [x, P.heightAt(x, z) + dy, z]);
  const line = (polys, width, color, name, order) => screenLines(stage, polys, { width, color, level: 1, depth: "visible", bias: 0.03, blending: "normal", order: "parallel", name, renderOrder: order });
  const closedPoly = PC.poly.concat([PC.poly[0]]);

  // ---------------------------------------------------------------- the map: land, base plate (sea + hole floor), coast, borders
  function map() {
    const g = new THREE.Group(); g.name = "slabMap";
    // land top (deep sea and the middle of the hole carry no triangles; the edges are cut per pixel)
    const landGeo = latticeGeometry(0, NX - 1, 0, NZ - 1, (a, b, d, e, sd, land) =>
      Math.max(land[a], land[b], land[d], land[e]) > -0.04 && Math.min(sd[a], sd[b], sd[d], sd[e]) < 0.04);
    const landMat = topMaterial("land");
    const land = new THREE.Mesh(landGeo, landMat);
    land.receiveShadow = true; land.castShadow = false; land.name = "landTop";
    // base plate at -D: navy sea with a shallow band, a faint graticule, and the hole floor darkened toward its walls
    const bc = 0.05, bnx = Math.round((M.x1 - M.x0) / bc) + 1, bnz = Math.round((M.z1 - M.z0) / bc) + 1;
    const bpos = new Float32Array(bnx * bnz * 3), bland = new Float32Array(bnx * bnz), bsd = new Float32Array(bnx * bnz).fill(-0.5);
    for (let j = 0; j < bnz; j++) for (let i = 0; i < bnx; i++) {
      const k = j * bnx + i, x = M.x0 + i * bc, z = M.z0 + j * bc;
      bpos.set([x, -M.D, z], 3 * k);
      bland[k] = Math.max(-1, Math.min(0.5, P.landSD(x, z)));
      if (x > bx0 - 0.15 && x < bx1 + 0.15 && z > bz0 - 0.15 && z < bz1 + 0.15) bsd[k] = Math.max(-0.5, Math.min(0.5, PF.sd(x, z)));
    }
    const bidx = [];
    for (let j = 0; j < bnz - 1; j++) for (let i = 0; i < bnx - 1; i++) { const a = j * bnx + i, b = a + 1, d = a + bnx, e = d + 1; bidx.push(a, d, b, b, d, e); }
    const bgeo = new THREE.BufferGeometry();
    bgeo.setAttribute("position", new THREE.BufferAttribute(bpos, 3));
    bgeo.setAttribute("aLand", new THREE.BufferAttribute(bland, 1));
    bgeo.setAttribute("aSD", new THREE.BufferAttribute(bsd, 1));
    bgeo.setIndex(new THREE.BufferAttribute(new Uint32Array(bidx), 1));
    bgeo.computeVertexNormals();
    const SEA = MS.sea;
    const bmat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9, metalness: 0 });
    bmat.name = "basePlate";
    const BU = {
      uSea: { value: lin(PAL.sea) }, uShallow: { value: lin(PAL.shallow) }, uFloor: { value: lin(PAL.holeFloor) },
      uGrat: { value: SEA.grat }, uGratL: { value: SEA.gratLevel }, uGratW: { value: SEA.gratW }, uShW: { value: SEA.shallowW },
      uDim: { value: 0 }, uDimSea: { value: DM.sea },
    };
    bmat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, BU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aLand; attribute float aSD; varying float vLand; varying float vSD; varying vec2 vMap;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLand = aLand; vSD = aSD; vMap = position.xz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying float vLand; varying float vSD; varying vec2 vMap;
uniform vec3 uSea, uShallow, uFloor; uniform float uGrat, uGratL, uGratW, uShW, uDim, uDimSea;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  float shallow = 1.0 - smoothstep(0.0, uShW, -vLand);
  vec3 c = mix(uSea, uShallow, shallow * 0.75);
  vec2 gq = vMap / uGrat;
  vec2 fg = max(fwidth(gq), vec2(1e-5));
  vec2 dg = abs(fract(gq + 0.5) - 0.5) / fg;
  float gl = 1.0 - smoothstep(uGratW - 0.6, uGratW + 0.6, min(dg.x, dg.y));
  c = mix(c, uShallow * 1.6, gl * uGratL);
  float fs = max(fwidth(vSD), 1e-5);
  float inH = smoothstep(-fs, fs, vSD + 0.02);
  float ao = mix(0.45, 1.0, smoothstep(0.0, 0.32, vSD));
  c = mix(c, uFloor * ao, inH);
  c *= 1.0 - uDimSea * uDim * (1.0 - inH);
  diffuseColor.rgb = c;`);
    };
    bmat.customProgramCacheKey = () => "region-lift-base";
    const base = new THREE.Mesh(bgeo, bmat);
    base.receiveShadow = true; base.name = "basePlate";
    // the coast cliff: the land slab's cut edge facing the sea
    const coastMat = strataMaterial("coastStrata", ST.aoCoast);
    const coast = new THREE.Mesh(wallGeometry(PL.coast, false, (x, z) => P.landSD(x, z) < 0), coastMat);
    coast.castShadow = true; coast.receiveShadow = true; coast.name = "coastCliff";
    // hairline borders
    const B = PL.borderLines.map((b) => drape(b.pts));
    const borders = line(B, LS.border.width, PAL.hairline, "borders", 20);
    g.add(base, land, coast, borders);
    const hairL = lin(PAL.hairline), hairD = lin(PAL.hairlineDim);
    g.userData = {
      land, base, coast, borders,
      update(t) {
        const dim = P.dimAt(t);
        const U = landMat.userData.U;
        U.uDim.value = dim;
        for (let k = 1; k < 7; k++) U.uNameA.value[k] = P.nameAt(k, t);
        U.uNameA.value[0] = 0;
        BU.uDim.value = dim;
        coastMat.userData.U.uDim.value = dim;
        borders.material.uniforms.uColor.value.copy(hairL).lerp(hairD, dim);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the hole (static): inward strata walls + amber rim
  function hole() {
    const g = new THREE.Group(); g.name = "hole";
    const wm = strataMaterial("holeStrata", ST.aoHole);
    const walls = new THREE.Mesh(wallGeometry(PC.poly, true, (x, z) => PF.sd(x, z) > 0), wm);
    walls.castShadow = true; walls.receiveShadow = true; walls.name = "holeWalls";
    const rim = line([drape(closedPoly, 0.003)], spec.lines.rim.width, PAL.amber, "holeRim", 24);
    g.add(walls, rim);
    g.userData = {
      walls, rim,
      update(t) {
        const r = P.rimAt(t);
        rim.material.uniforms.uWidth.value = r3(LS.rim.width * r);
        rim.visible = r > 0.01;
        wm.userData.U.uDim.value = P.dimAt(t);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the piece: top, strata, bottom, border, rivers, towns, plate
  const PT = { ...spec.plate, ...P.PLATE }, TW = spec.towns;
  function plateTexture(text) {
    const cw = Math.round(PT.w * PT.pxPerM), ch = Math.round(PT.h * PT.pxPerM);
    const c = newCanvas(cw, ch), x = canvas2d(c);
    x.fillStyle = PAL.cream; x.fillRect(0, 0, cw, ch);
    let px = Math.round((PT.cap * PT.pxPerM) / PT.capRatio);
    const font = (s) => `${spec.text.weight} ${s}px ${spec.text.font}`;
    x.font = font(px); x.letterSpacing = `${Math.round(px * 0.06)}px`;
    const avail = cw * 0.86, w = x.measureText(text).width;
    if (w > avail) { px = Math.floor((px * avail) / w); x.font = font(px); x.letterSpacing = `${Math.round(px * 0.06)}px`; }
    x.fillStyle = PAL.terracotta; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(text, cw / 2 + Math.round(px * 0.03), ch / 2 + px * 0.04);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    return tex;
  }
  function piece() {
    const g = new THREE.Group(); g.name = "piece";
    // top: the same lattice as the land, only the cells touching the country
    const topGeo = latticeGeometry(I0, I1, J0, J1, (a, b, d, e, sd) => Math.max(sd[a], sd[b], sd[d], sd[e]) > -0.04);
    const topMat = topMaterial("piece");
    const top = new THREE.Mesh(topGeo, topMat);
    top.castShadow = true; top.receiveShadow = true; top.name = "pieceTop";
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aSD; varying float vSD;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSD = aSD;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSD;").replace("void main() {", "void main() {\n  if (vSD < 0.0) discard;");
    };
    depth.customProgramCacheKey = () => "region-lift-piece-depth";
    top.customDepthMaterial = depth;
    // strata edge
    const wm = strataMaterial("pieceStrata", ST.aoPiece);
    const walls = new THREE.Mesh(wallGeometry(PC.poly, true, (x, z) => PF.sd(x, z) < 0), wm);
    walls.castShadow = true; walls.receiveShadow = true; walls.name = "pieceWalls";
    // bottom
    const shape = new THREE.Shape(PC.poly.filter((_, i) => i % 3 === 0).map(([x, z]) => new THREE.Vector2(x, z)));
    const botGeo = new THREE.ShapeGeometry(shape);
    botGeo.rotateX(Math.PI / 2);
    botGeo.translate(0, -M.D, 0);
    const bottom = new THREE.Mesh(botGeo, new THREE.MeshStandardMaterial({ color: PAL.strataB, roughness: 1, side: THREE.DoubleSide }));
    bottom.material.name = "pieceBottom"; bottom.castShadow = true; bottom.name = "pieceBottom";
    // its border: hairline -> thick terracotta
    const border = line([drape(closedPoly, 0.006)], LS.chosen.width[0], PAL.hairline, "chosenBorder", 26);
    const cHair = lin(PAL.hairline), cTerra = lin(PAL.terracotta);
    // rivers (only here)
    const rivers = PL.rivers.map((r, k) => {
      const m = line([drape(r.pts, 0.0045)], k === 0 ? LS.river.width[0] : LS.river.width[1], PAL.river, `river${k}`, 23);
      m.visible = false;
      return m;
    });
    const lens = PL.rivers.map((r) => r.len);
    // towns: dark ring + cream core discs
    const ringMat = new THREE.MeshStandardMaterial({ color: PAL.townRing, roughness: 0.7 }); ringMat.name = "townRing";
    const coreMat = new THREE.MeshStandardMaterial({ color: PAL.townCore, roughness: 0.6 }); coreMat.name = "townCore";
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 28);
    const nT = PL.towns.length;
    const rings = new THREE.InstancedMesh(cyl, ringMat, nT), cores = new THREE.InstancedMesh(cyl, coreMat, nT);
    rings.castShadow = true; cores.castShadow = true; rings.name = "townRings"; cores.name = "townCores";
    rings.frustumCulled = false; cores.frustumCulled = false;
    const townY = PL.towns.map((tw) => P.heightAt(tw.p[0], tw.p[1]) + TW.above);
    // the name plate (faces the camera in yaw, leans back a little)
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTexture(P.COUNTRIES.names[0]) }); plateMat.name = "plateFace";
    const plateSide = new THREE.MeshBasicMaterial({ color: hexMix(PAL.cream, "#6a5f4c", 0.35) }); plateSide.name = "plateSide";
    const plate = new THREE.Mesh(new THREE.BoxGeometry(PT.w, PT.h, PT.t), [plateSide, plateSide, plateSide, plateSide, plateMat, plateSide]);
    plate.castShadow = true; plate.name = "namePlate";
    plate.rotation.order = "YXZ";
    const anchor = PL.plate.c, plateY = P.heightAt(anchor[0], anchor[1]) + PT.above;
    g.add(top, walls, bottom, border, ...rivers, rings, cores, plate);
    const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
    g.userData = {
      top, walls, bottom, border, rivers, rings, cores, plate, lens,
      /** update(t, camPos [x,y,z] for t) */
      update(t, cam) {
        const lift = P.liftAt(t);
        g.position.y = lift;
        const U = topMat.userData.U;
        U.uWash.value = P.washAt(t);
        for (let k = 0; k < 7; k++) U.uNameA.value[k] = k === 0 ? P.ownNameAt(t) : 0;
        const pk = P.pickAt(t);
        border.material.uniforms.uWidth.value = r3(LS.chosen.width[0] + (LS.chosen.width[1] - LS.chosen.width[0]) * pk);
        border.material.uniforms.uColor.value.copy(cHair).lerp(cTerra, pk);
        rivers.forEach((m, k) => { const p = P.riverAt(k, t, lens); m.visible = p > 0; m.userData.setProgress(p); });
        PL.towns.forEach((tw, k) => {
          const s = P.townAt(k, t);
          const rr = tw.capital ? TW.capRing : TW.ring, rc = tw.capital ? TW.capCore : TW.core;
          const sc = Math.max(1e-4, s);
          pv.set(tw.p[0], townY[k] + TW.h * 0.5, tw.p[1]); sv.set(rr * sc, TW.h * sc, rr * sc);
          rings.setMatrixAt(k, m4.compose(pv, q0, sv));
          pv.set(tw.p[0], townY[k] + TW.h * 0.75, tw.p[1]); sv.set(rc * sc, TW.h * sc, rc * sc);
          cores.setMatrixAt(k, m4.compose(pv, q0, sv));
        });
        rings.instanceMatrix.needsUpdate = true; cores.instanceMatrix.needsUpdate = true;
        rings.visible = cores.visible = P.townAt(0, t) > 0;
        const ps = P.plateAt(t);
        plate.visible = ps > 0.001;
        plate.scale.setScalar(Math.max(1e-3, ps));
        plate.position.set(anchor[0], plateY, anchor[1]);
        if (cam) {
          const dx = cam[0] - anchor[0], dy = cam[1] - (plateY + lift), dz = cam[2] - anchor[1];
          plate.rotation.y = Math.atan2(dx, dz);
          plate.rotation.x = -(Math.atan2(dy, Math.hypot(dx, dz)) + PT.tilt);
        }
        wm.userData.U.uDim.value = 0;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: one fixed plate, rolling labels
  function caption() {
    const Q = spec.caption;
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const tx0 = 100;
    const sizeFor = (s) => {
      mx.font = `${spec.text.weight} ${fontPx}px ${spec.text.font}`;
      const w = mx.measureText(s).width, avail = Q.w - tx0 - 30;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(20,18,15,0.26)"; x.fillRect(ox + 4, oy + 7, pw, ph);
      x.fillStyle = Q.plate; x.fillRect(ox, oy, pw, ph);
      // the style's mark: a cream piece (terracotta edge, strata side) lifted above its dark socket
      const bx = ox + 26, cy = oy + ph / 2;
      x.fillStyle = "#0f1013"; x.fillRect(bx, cy + 12, 52, 12);
      x.fillStyle = PAL.strataB; x.fillRect(bx + 2, cy - 4, 48, 9);
      x.fillStyle = PAL.cream; x.fillRect(bx + 2, cy - 24, 48, 20);
      x.strokeStyle = PAL.terracotta; x.lineWidth = 3; x.strokeRect(bx + 3.5, cy - 22.5, 45, 17);
      const tx = ox + tx0;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 6, pw - (tx - ox) - 8, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.92;
      const ln = (s, size, dy) => { x.font = `${spec.text.weight} ${size}px ${spec.text.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.05 + dy); };
      if (st.e < 1) ln(st.a, st.sa, -st.e * roll);
      if (st.b) ln(st.b, st.sb, (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x - 6, Q.y - 6);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const A = Lb.a.toUpperCase(), B = u > 0 && Lb.b ? Lb.b.toUpperCase() : null;
      const e = B ? Math.round(ease.inOutCubic(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: A, b: B, e, sa: sizeFor(A), sb: B ? sizeFor(B) : 0 });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { map, hole, piece, caption };
  return {
    spec, palette: PAL, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: P, motion: P, fingerprint: fp,
  };
}
