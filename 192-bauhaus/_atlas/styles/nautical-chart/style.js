// styles/nautical-chart/style.js — "Nautical Chart": a sea chart on a chart table, a model schooner that tacks upwind,
// brass dividers that walk the straight line. The look lives in spec.js; WHERE everything is and WHEN it moves lives in
// tack-plan.js (a THREE-free planner shared with the SCORE). This file turns the plan into pictures:
//   * the chart is ONE mesh from the plan's height grid (curled corners, rolled edges, land embossed in relief tiers)
//     with a thin edge wall for thickness and a static art canvas (shallows, buff land, contours, coast ink, moles,
//     compass rose, rhumb lines, depth dots, ladder border, light flares);
//   * the pencil line and the inked wake are ribbons lying on the paper, revealed by arc length in a patched
//     MeshStandardMaterial (exact at any zoom; round caps; the divider ticks are drawn in the pencil ribbon);
//   * the no-go wedge is a fan on the paper drawn by a patched material (fill + dashed edges + rim);
//   * the schooner (lofted hull, deck, two masts, booms, two cambered sails rebuilt from the pose every frame, a burgee),
//     the brass dividers (rigid pair placed by the plan's pose), five map-pin pennants, a pencil and an overlay caption.
// Props never animate themselves: the scene calls chart.update(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { woodTexture, canvasTexture, newCanvas } from "../../kit/textures.js";
import { fbm2 } from "../../kit/noise.js";
import { rng, clamp, lerp, smoothstep, ease } from "../../kit/time.js";
import * as plan from "./tack-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (h) => new THREE.Color(h);
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/** shared ribbon patch: attributes aS (arc length) and aV (-1..1 across); the fragment decides coverage */
const RIBBON_VERT = (src) => src
  .replace("#include <common>", "#include <common>\nattribute float aS;\nattribute float aV;\nvarying float vS;\nvarying float vV;")
  .replace("#include <begin_vertex>", "#include <begin_vertex>\nvS = aS; vV = aV;");

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };

  // ---------------------------------------------------------------- table
  function table() {
    const T = spec.table;
    const tex = woodTexture({ ...spec.wood, repeat: T.repeat });
    tex.anisotropy = 8;
    const m = materials.table.clone();
    m.map = tex;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(T.w, T.d), m);
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = true;
    g.name = "table";
    return g;
  }

  // ---------------------------------------------------------------- the chart art (one static canvas)
  function chartCanvas(pl) {
    const A = spec.art, ppm = A.ppm;
    const Wc = Math.round(pl.W * ppm), Hc = Math.round(pl.D * ppm);
    const c = newCanvas(Wc, Hc);
    const x = c.getContext("2d");
    const X = (wx) => (wx + pl.W / 2) * ppm, Y = (wz) => (wz + pl.D / 2) * ppm, M = (m) => m * ppm;
    const path = (pts, close = false) => {
      x.beginPath();
      pts.forEach((p, i) => (i ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(p[0]), Y(p[1]))));
      if (close) x.closePath();
    };
    const R = rng(pl.cfg.seed + 303);
    x.fillStyle = P.paper;
    x.fillRect(0, 0, Wc, Hc);
    // very low-frequency mottling (cheap for the encoder)
    {
      const B = A.mottle, nw = Math.round((B.res * pl.W) / pl.D), nh = B.res;
      const nb = newCanvas(nw, nh), nx = nb.getContext("2d"), img = nx.createImageData(nw, nh);
      const lo = col(B.dark); lo.convertLinearToSRGB();
      for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
        const v = fbm2(i / 7, j / 7, { seed: pl.cfg.seed + 11, octaves: 3, period: 4096 });
        const k = smoothstep(0.42, 0.8, v), o = (j * nw + i) * 4;
        img.data[o] = 255 * lerp(1, lo.r, k); img.data[o + 1] = 255 * lerp(1, lo.g, k); img.data[o + 2] = 255 * lerp(1, lo.b, k); img.data[o + 3] = 255;
      }
      nx.putImageData(img, 0, 0);
      x.save(); x.globalCompositeOperation = "multiply"; x.globalAlpha = B.alpha; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
      x.drawImage(nb, 0, 0, Wc, Hc); x.restore();
    }
    x.lineJoin = "round"; x.lineCap = "round";
    // shallows: wide pale-blue bands along every coast (the land fill covers their inner halves)
    for (const [wd, cl] of A.shallows) {
      x.strokeStyle = cl; x.lineWidth = M(wd);
      path(pl.mainCoast); x.stroke();
      path(pl.isle, true); x.stroke();
      for (const m of pl.moles) { path(m); x.stroke(); }
    }
    // dotted depth contour around the island
    {
      const Cd = A.contourDots, I0 = pl.cfg.land.island;
      const ring = pl.isle.map(([px, pz]) => [I0.cx + (px - I0.cx) * Cd.scale, I0.cz + (pz - I0.cz) * Cd.scale]);
      x.save();
      x.strokeStyle = P.depth; x.globalAlpha = 0.75; x.lineWidth = M(Cd.dot); x.setLineDash([0.001, M(Cd.gap)]);
      path(ring, true); x.stroke();
      // and along the mainland, away from the bay
      const off = pl.mainCoast.filter(([, z]) => Math.abs(z - pl.cfg.land.bay.z) > pl.cfg.land.bay.half + 0.08).map(([px, z]) => [px + 0.095, z]);
      const north = off.filter(([, z]) => z < pl.cfg.land.bay.z), south = off.filter(([, z]) => z > pl.cfg.land.bay.z);
      path(north); x.stroke(); path(south); x.stroke();
      x.restore();
    }
    // rhumb lines from the compass rose centre to the border
    {
      const Cp = pl.cfg.compass, cx = Cp.at[0], cz = Cp.at[1];
      x.save();
      x.strokeStyle = P.rhumb; x.globalAlpha = A.rhumbAlpha; x.lineWidth = M(A.rhumbW);
      x.beginPath();
      for (let k = 0; k < A.rhumbs; k++) {
        const a = (k / A.rhumbs) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
        x.moveTo(X(cx + dx * Cp.r * 1.02), Y(cz + dz * Cp.r * 1.02)); x.lineTo(X(cx + dx * 3), Y(cz + dz * 3));
      }
      x.stroke();
      x.restore();
    }
    // land: buff fill, relief tiers with contour lines, coast ink
    x.fillStyle = P.land; path(pl.mainPoly, true); x.fill();
    x.fillStyle = P.land; path(pl.isle, true); x.fill();
    pl.tiers.forEach((tr, i) => {
      x.fillStyle = i ? P.tier2 : P.tier1; path(tr, true); x.fill();
      x.strokeStyle = P.contour; x.lineWidth = M(A.contourW); path(tr, true); x.stroke();
    });
    // a contour on the mainland too (parallel to the coast)
    x.strokeStyle = P.contour; x.lineWidth = M(A.contourW);
    path(pl.mainCoast.map(([px, z]) => [px - 0.05 - 0.04 * pl.cfg.land.bay.depth * 0, z])); x.stroke();
    x.strokeStyle = P.coast; x.lineWidth = M(A.coastW);
    path(pl.mainCoast); x.stroke();
    path(pl.isle, true); x.stroke();
    // moles (breakwaters): buff strips with an ink outline
    for (const m of pl.moles) {
      x.strokeStyle = P.coast; x.lineWidth = M(2 * pl.cfg.land.moleR + 0.0024); path(m); x.stroke();
      x.strokeStyle = P.land; x.lineWidth = M(2 * pl.cfg.land.moleR - 0.0008); path(m); x.stroke();
    }
    // rocks awash near the island: coarse crosses with four dots
    {
      const I0 = pl.cfg.land.island;
      let placed = 0;
      for (let tries = 0; tries < 400 && placed < A.rocks; tries++) {
        const a = R.range(0, Math.PI * 2), rr = I0.r * R.range(1.18, 1.38);
        const px = I0.cx + Math.cos(a) * rr, pz = I0.cz + Math.sin(a) * rr;
        if (px < I0.cx - I0.r * 0.7 && Math.abs(pz - pl.z0) < 0.09) continue; // keep the landing clear
        if (pl.landDist(px, pz) < 0.012 || Math.abs(px) > pl.W / 2 - 0.08) continue;
        placed++;
        const s = M(0.006);
        x.strokeStyle = P.coast; x.lineWidth = M(0.0013);
        x.beginPath(); x.moveTo(X(px) - s, Y(pz)); x.lineTo(X(px) + s, Y(pz)); x.moveTo(X(px), Y(pz) - s); x.lineTo(X(px), Y(pz) + s); x.stroke();
        x.fillStyle = P.coast;
        for (const [ox, oz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.beginPath(); x.arc(X(px) + ox * s * 0.55, Y(pz) + oz * s * 0.55, M(0.0011), 0, Math.PI * 2); x.fill(); }
      }
    }
    // depth marks: coarse dots, no numerals
    x.fillStyle = P.depth;
    for (const [px, pz, r] of pl.dots) { x.beginPath(); x.arc(X(px), Y(pz), M(r), 0, Math.PI * 2); x.fill(); }
    // light flares (magenta teardrops) at the mole heads and the island's north-west point
    {
      const flare = (px, pz, ang) => {
        x.save(); x.translate(X(px), Y(pz)); x.rotate(ang);
        x.fillStyle = P.magenta; x.globalAlpha = 0.85;
        x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(M(0.008), -M(0.006), M(0.022), -M(0.007), M(0.026), 0); x.bezierCurveTo(M(0.022), M(0.007), M(0.008), M(0.006), 0, 0); x.fill();
        x.globalAlpha = 1; x.fillStyle = P.coast; x.beginPath(); x.arc(0, 0, M(0.0025), 0, Math.PI * 2); x.fill();
        x.restore();
      };
      const m0 = pl.moles[0], m1 = pl.moles[1];
      flare(m0[m0.length - 1][0], m0[m0.length - 1][1], -0.6);
      flare(m1[m1.length - 1][0], m1[m1.length - 1][1], 0.6);
      let nw = pl.isle[0], best = Infinity;
      for (const p of pl.isle) { const v = p[0] + p[1] * 1.4; if (v < best) { best = v; nw = p; } }
      flare(nw[0], nw[1], -2.4);
    }
    // anchor symbol in the harbour
    {
      const ax = X(-0.632), az = Y(-0.034), s = M(0.011);
      x.strokeStyle = P.chartInk; x.lineWidth = M(0.0017);
      x.beginPath(); x.arc(ax, az - s * 0.95, s * 0.22, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.moveTo(ax, az - s * 0.72); x.lineTo(ax, az + s * 0.9);
      x.moveTo(ax - s * 0.45, az - s * 0.35); x.lineTo(ax + s * 0.45, az - s * 0.35); x.stroke();
      x.beginPath(); x.arc(ax, az + s * 0.2, s * 0.7, Math.PI * 0.15, Math.PI * 0.85); x.stroke();
    }
    // compass rose: rings, coarse ticks, a 16-point star, N E S W
    {
      const Cp = pl.cfg.compass, cx = X(Cp.at[0]), cy = Y(Cp.at[1]), r = M(Cp.r);
      x.fillStyle = "rgba(255,252,244,0.55)"; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
      x.strokeStyle = P.chartInk; x.lineWidth = M(0.0024); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
      x.lineWidth = M(0.0012); x.beginPath(); x.arc(cx, cy, r * 0.9, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.arc(cx, cy, r * 0.76, 0, Math.PI * 2); x.stroke();
      x.lineWidth = M(0.0013); x.beginPath();
      for (let k = 0; k < 36; k++) {
        const a = (k / 36) * Math.PI * 2, l = k % 3 === 0 ? 0.1 : 0.05;
        x.moveTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9); x.lineTo(cx + Math.cos(a) * r * (0.9 + l), cy + Math.sin(a) * r * (0.9 + l));
      }
      x.stroke();
      const point = (ang, len, wid, fillL, fillR) => {
        const tip = [cx + Math.cos(ang) * len, cy + Math.sin(ang) * len];
        const l = [cx + Math.cos(ang - Math.PI / 2) * wid, cy + Math.sin(ang - Math.PI / 2) * wid];
        const rr = [cx + Math.cos(ang + Math.PI / 2) * wid, cy + Math.sin(ang + Math.PI / 2) * wid];
        for (const [side, f] of [[l, fillL], [rr, fillR]]) {
          x.beginPath(); x.moveTo(cx, cy); x.lineTo(...tip); x.lineTo(...side); x.closePath();
          x.fillStyle = f; x.fill(); x.lineWidth = M(0.0011); x.strokeStyle = P.chartInk; x.stroke();
        }
      };
      for (let k = 0; k < 8; k++) point(Math.PI / 8 + (k * Math.PI) / 4, r * 0.5, r * 0.05, P.rhumb, P.paper);
      for (let k = 0; k < 4; k++) point(Math.PI / 4 + (k * Math.PI) / 2, r * 0.66, r * 0.09, P.chartInk, P.paper);
      for (let k = 0; k < 4; k++) point(-Math.PI / 2 + (k * Math.PI) / 2, r * 0.88, r * 0.12, k === 0 ? P.magenta : P.chartInk, P.paper);
      x.beginPath(); x.arc(cx, cy, r * 0.06, 0, Math.PI * 2); x.fillStyle = P.paper; x.fill(); x.stroke();
      x.fillStyle = P.chartInk; x.font = `700 ${Math.round(M(0.03))}px Georgia, "Times New Roman", serif`;
      x.textAlign = "center"; x.textBaseline = "middle";
      const L = r * 1.13;
      x.fillText("N", cx, cy - L); x.fillText("S", cx, cy + L); x.fillText("E", cx + L, cy); x.fillText("W", cx - L, cy);
    }
    // ladder border (coarse blocks), inner rules
    {
      const B = A.border, w0 = pl.W / 2 - B.inset, d0 = pl.D / 2 - B.inset, w1 = w0 - B.band, d1 = d0 - B.band;
      x.fillStyle = P.paper; x.fillRect(X(-w0), Y(-d0), M(2 * w0), M(B.band)); x.fillRect(X(-w0), Y(d1), M(2 * w0), M(B.band));
      x.fillRect(X(-w0), Y(-d0), M(B.band), M(2 * d0)); x.fillRect(X(w1), Y(-d0), M(B.band), M(2 * d0));
      x.fillStyle = P.chartInk;
      const half = B.band / 2;
      for (let k = 0, s = -w0; s < w0 - 1e-6; s += B.block, k++) {
        const e = Math.min(w0, s + B.block);
        if (k % 2 === 0) { x.fillRect(X(s), Y(-d0), M(e - s), M(half)); x.fillRect(X(s), Y(d0 - half), M(e - s), M(half)); }
        else { x.fillRect(X(s), Y(-d0 + half), M(e - s), M(half)); x.fillRect(X(s), Y(d0 - B.band), M(e - s), M(half)); }
      }
      for (let k = 0, s = -d0; s < d0 - 1e-6; s += B.block, k++) {
        const e = Math.min(d0, s + B.block);
        if (k % 2 === 0) { x.fillRect(X(-w0), Y(s), M(half), M(e - s)); x.fillRect(X(w0 - half), Y(s), M(half), M(e - s)); }
        else { x.fillRect(X(-w0 + half), Y(s), M(half), M(e - s)); x.fillRect(X(w0 - B.band), Y(s), M(half), M(e - s)); }
      }
      x.strokeStyle = P.chartInk; x.lineWidth = M(0.0018);
      x.strokeRect(X(-w0), Y(-d0), M(2 * w0), M(2 * d0));
      x.strokeRect(X(-w1), Y(-d1), M(2 * w1), M(2 * d1));
      x.lineWidth = M(0.001);
      x.strokeRect(X(-w1 + B.inner), Y(-d1 + B.inner), M(2 * (w1 - B.inner)), M(2 * (d1 - B.inner)));
    }
    return c;
  }

  // ---------------------------------------------------------------- the chart sheet (one mesh from the height grid)
  function chartSheet(pl) {
    const pp = pl.paper, nx = pp.nx, nz = pp.nz, hs = pp.heights;
    const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = pp.x0 + i * pp.dx, z = pp.z0 + j * pp.dx;
      pos[k * 3] = x; pos[k * 3 + 1] = hs[k]; pos[k * 3 + 2] = z;
      uv[k * 2] = (x + pl.W / 2) / pl.W; uv[k * 2 + 1] = 1 - (z + pl.D / 2) / pl.D;
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let q = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const cv = chartCanvas(pl);
    const tex = canvasTexture(cv, { anisotropy: 16 });
    const m = materials.paper.clone();
    m.map = tex; m.side = THREE.DoubleSide;
    const back = col(P.paperBack);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.cBack = { value: back };
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 cBack;")
        .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = gl_FrontFacing ? diffuseColor.rgb : cBack;");
    };
    m.customProgramCacheKey = () => "nautical-chart-paper";
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = "chart";
    // edge wall: the sheet's thickness, all round
    const th = pl.cfg.paper.thick, ring = [];
    for (let i = 0; i < nx; i++) ring.push([i, 0, 0, -1]);
    for (let j = 1; j < nz; j++) ring.push([nx - 1, j, 1, 0]);
    for (let i = nx - 2; i >= 0; i--) ring.push([i, nz - 1, 0, 1]);
    for (let j = nz - 2; j > 0; j--) ring.push([0, j, -1, 0]);
    const n = ring.length, wp = new Float32Array(n * 6), wn = new Float32Array(n * 6), wi = [];
    ring.forEach(([i, j, ex, ez], k) => {
      const x = pp.x0 + i * pp.dx, z = pp.z0 + j * pp.dx, h = hs[j * nx + i];
      wp.set([x, h, z, x, Math.max(0.00005, h - th), z], k * 6);
      wn.set([ex, 0, ez, ex, 0, ez], k * 6);
      const k2 = (k + 1) % n;
      wi.push(k * 2, k * 2 + 1, k2 * 2, k2 * 2, k * 2 + 1, k2 * 2 + 1);
    });
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.BufferAttribute(wp, 3));
    wg.setAttribute("normal", new THREE.BufferAttribute(wn, 3));
    wg.setIndex(wi);
    const em = materials.paperEdge.clone(); em.side = THREE.DoubleSide;
    const wall = new THREE.Mesh(wg, em);
    wall.castShadow = wall.receiveShadow = true;
    wall.name = "chart-edge";
    return { mesh, wall, texture: tex };
  }

  // ---------------------------------------------------------------- ribbons on the paper (pencil line, wake)
  function ribbonGeometry(pl, pts, cum, hwGeo, lift) {
    const n = pts.length, pos = new Float32Array(n * 6), aS = new Float32Array(n * 2), aV = new Float32Array(n * 2), idx = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      for (let k = 0; k < 2; k++) {
        const sg = k ? 1 : -1, x = pts[i][0] - tz * hwGeo * sg, z = pts[i][1] + tx * hwGeo * sg;
        pos.set([x, pl.paper.heightAt(x, z) + lift, z], (i * 2 + k) * 3);
        aS[i * 2 + k] = cum[i]; aV[i * 2 + k] = sg;
      }
      if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); // wound to face up
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aS", new THREE.BufferAttribute(aS, 1));
    g.setAttribute("aV", new THREE.BufferAttribute(aV, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    // the paper is flat where the ribbons lie: force straight-up normals
    const nr = g.attributes.normal;
    for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
    g.computeBoundingSphere();
    return g;
  }
  function ribbonMaterial(color, rough, metal, uniforms, fragCore, key) {
    const m = new THREE.MeshStandardMaterial({ color: col(color), roughness: rough, metalness: metal, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = RIBBON_VERT(sh.vertexShader);
      const decl = Object.keys(uniforms).map((k) => {
        const v = uniforms[k].value;
        if (Array.isArray(v)) return `uniform float ${k}[${v.length}];`;
        if (v && v.isColor) return `uniform vec3 ${k};`;
        return `uniform float ${k};`;
      }).join("\n");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying float vS;\nvarying float vV;\n${decl}`)
        .replace("#include <map_fragment>", `#include <map_fragment>\n${fragCore}`);
    };
    m.customProgramCacheKey = () => key;
    return m;
  }

  function pencilLine(pl) {
    const I = spec.ink, hwGeo = I.tickHW + 0.0015;
    const n = 400, pts = [], cum = [];
    for (let i = 0; i <= n; i++) { const s = (pl.lineLen * i) / n; pts.push([pl.H[0] + s, pl.z0]); cum.push(s); }
    const geo = ribbonGeometry(pl, pts, cum, hwGeo, 0.0005);
    const ticks = new Array(pl.divider.N + 1).fill(0);
    const U = {
      uHead: { value: -1 }, uHW: { value: I.pencilHW }, uGeo: { value: hwGeo }, uLen: { value: pl.lineLen }, uSpan: { value: pl.divider.span },
      uTickHW: { value: I.tickHW }, uTickW: { value: I.tickW }, uPrick: { value: I.prick }, uTicks: { value: ticks },
      cTick: { value: col("#23272d") },
    };
    const N1 = pl.divider.N + 1;
    const core = /* glsl */ `
{
  float d = abs(vV) * uGeo;
  float along = vS - uHead;
  float dl = along > 0.0 ? length(vec2(along, d)) : d;
  float aa = fwidth(dl) * 0.9 + 1e-6;
  float line = (1.0 - smoothstep(uHW - aa, uHW + aa, dl)) * step(0.0, uHead);
  float grain = 0.86 + 0.14 * fract(sin(floor(vS * 900.0) * 12.9898 + floor(vV * 3.0) * 78.233) * 43758.5453);
  float tick = 0.0;
  for (int j = 0; j < ${N1}; j++) {
    float sj = uLen - float(j) * uSpan;
    float du = abs(vS - sj);
    float aT = fwidth(du) * 0.9 + 1e-6;
    float bar = (1.0 - smoothstep(uTickW * 0.5 - aT, uTickW * 0.5 + aT, du)) * (1.0 - smoothstep(uTickHW - aT, uTickHW + aT, d));
    float pr = 1.0 - smoothstep(uPrick - aT, uPrick + aT, length(vec2(du, d)));
    tick = max(tick, max(bar, pr) * uTicks[j]);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb * grain, cTick, tick);
  diffuseColor.a = max(line * 0.92, tick * 0.95);
  if (diffuseColor.a < 0.004) discard;
}`;
    const m = ribbonMaterial(P.pencil, 0.42, 0.25, U, core, "nautical-pencil");
    const mesh = new THREE.Mesh(geo, m);
    mesh.receiveShadow = true; mesh.renderOrder = 2; mesh.name = "pencil-line";
    return { mesh, U };
  }

  function wakeLine(pl) {
    const I = spec.ink, hwGeo = I.wakeHW + 0.0016, path = pl.path;
    const pts = [], cum = [];
    for (let i = 0; i < path.n; i += 2) if (path.S[i] >= pl.wakeFrom - 0.004) { pts.push([path.X[i], path.Z[i]]); cum.push(path.S[i]); }
    const geo = ribbonGeometry(pl, pts, cum, hwGeo, 0.0006);
    const U = { uHead: { value: -1 }, uFrom: { value: pl.wakeFrom }, uHW: { value: I.wakeHW }, uGeo: { value: hwGeo } };
    const core = /* glsl */ `
{
  float d = abs(vV) * uGeo;
  float a1 = vS - uHead, a0 = uFrom - vS;
  float dl = a1 > 0.0 ? length(vec2(a1, d)) : (a0 > 0.0 ? length(vec2(a0, d)) : d);
  float aa = fwidth(dl) * 0.9 + 1e-6;
  float ink = (1.0 - smoothstep(uHW - aa, uHW + aa, dl)) * step(uFrom, uHead);
  float n = fract(sin(floor(vS * 400.0) * 12.9898) * 43758.5453);
  diffuseColor.rgb *= 0.9 + 0.12 * n;
  diffuseColor.a = ink * 0.95;
  if (diffuseColor.a < 0.004) discard;
}`;
    const m = ribbonMaterial(P.wake, 0.5, 0, U, core, "nautical-wake");
    const mesh = new THREE.Mesh(geo, m);
    mesh.receiveShadow = true; mesh.renderOrder = 3; mesh.name = "wake";
    return { mesh, U };
  }

  // ---------------------------------------------------------------- the no-go wedge (a fan on the paper)
  function wedgeFan(pl) {
    const Wd = spec.wedge, nr = 14, na = 48, amax = (Math.PI / 4) * 1.12;
    const pos = [], pol = [], idx = [];
    for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) {
      const r = (Wd.r * 1.04 * j) / nr, a = -amax + (2 * amax * i) / na;
      pos.push(r * Math.cos(a), 0, -r * Math.sin(a)); pol.push(r, a);
    }
    for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) {
      const a = j * (na + 1) + i, b = a + 1, c = a + na + 1, d = c + 1;
      idx.push(a, c, b, b, c, d); // wound to face up
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aPol", new THREE.Float32BufferAttribute(pol, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nrm = g.attributes.normal; for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
    const U = { uOpen: { value: 0 }, uAlpha: { value: 0 }, uR: { value: Wd.r }, uFill: { value: Wd.fill }, uEdge: { value: Wd.edge }, uDash: { value: Wd.dash }, cEdge: { value: col(P.wedgeEdge) } };
    const m = new THREE.MeshStandardMaterial({ color: col(P.wedge), roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aPol;\nvarying vec2 vPol;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPol = aPol;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vPol;\nuniform float uOpen, uAlpha, uR, uFill, uEdge, uDash;\nuniform vec3 cEdge;")
        .replace("#include <map_fragment>", `#include <map_fragment>
{
  float r = vPol.x, a = abs(vPol.y);
  float hA = 0.78539816 * clamp(uOpen, 0.0, 1.08);
  float R = uR * clamp(uOpen * 1.5, 0.0, 1.0);
  float dRay = r * sin(clamp(a - hA, -1.2, 1.2));          // metres from the edge ray (negative inside)
  float dIn = max(dRay, r - R);
  float aa = fwidth(dIn) * 0.9 + 1e-6;
  float inside = 1.0 - smoothstep(-aa, aa, dIn);
  float aE = fwidth(dRay) * 0.9 + 1e-6;
  float dash = step(fract(r / uDash), 0.62) * step(0.004, r) * step(r, R);
  float edge = (1.0 - smoothstep(uEdge - aE, uEdge + aE, abs(dRay))) * dash * step(0.02, hA);
  float aR = fwidth(r) * 0.9 + 1e-6;
  float rim = (1.0 - smoothstep(uEdge * 0.7 - aR, uEdge * 0.7 + aR, abs(r - R))) * step(a, hA + 0.001);
  float lineK = max(edge, rim);
  diffuseColor.rgb = mix(diffuseColor.rgb, cEdge, lineK);
  diffuseColor.a = uAlpha * max(inside * uFill, lineK * 0.9);
  if (diffuseColor.a < 0.004) discard;
}`);
    };
    m.customProgramCacheKey = () => "nautical-wedge";
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true; mesh.renderOrder = 4; mesh.name = "no-go-wedge";
    return { mesh, U };
  }

  // ---------------------------------------------------------------- the model schooner
  function hullTexture() {
    const c = newCanvas(512, 256), x = c.getContext("2d");
    const H = 256, vY = (v) => H - v * H;
    x.fillStyle = P.bottom; x.fillRect(0, 0, 512, H);
    x.fillStyle = P.hull; x.fillRect(0, 0, 512, vY(0.33));
    // planks along the length (coarse), a cream sheer stripe and a dark rail
    x.strokeStyle = "rgba(40,18,6,0.35)"; x.lineWidth = 2;
    for (let k = 1; k < 7; k++) { const v = 0.33 + (k / 7) * 0.55; x.beginPath(); x.moveTo(0, vY(v)); x.lineTo(512, vY(v)); x.stroke(); }
    x.fillStyle = P.stripe; x.fillRect(0, vY(0.93), 512, (0.93 - 0.87) * H);
    x.fillStyle = "#3a1d0e"; x.fillRect(0, 0, 512, vY(0.97));
    x.fillStyle = "#e7e0cf"; x.fillRect(0, vY(0.345), 512, 0.03 * H); // boot top at the waterline
    return canvasTexture(c, { anisotropy: 8 });
  }
  function deckTexture() {
    const c = newCanvas(512, 128), x = c.getContext("2d");
    x.fillStyle = P.deck; x.fillRect(0, 0, 512, 128);
    x.strokeStyle = "rgba(70,40,15,0.55)"; x.lineWidth = 2;
    for (let k = 1; k < 8; k++) { const y = (k / 8) * 128; x.beginPath(); x.moveTo(0, y); x.lineTo(512, y); x.stroke(); }
    x.fillStyle = "#5a3418"; x.fillRect(0, 0, 512, 6); x.fillRect(0, 122, 512, 6); // covering boards
    return canvasTexture(c, { anisotropy: 8 });
  }
  function sailTexture() {
    const c = newCanvas(256, 512), x = c.getContext("2d");
    x.fillStyle = P.sail; x.fillRect(0, 0, 256, 512);
    x.strokeStyle = P.sailSeam; x.lineWidth = 3;
    for (let k = 1; k < 7; k++) { const y = 512 - (k / 7) * 512; x.beginPath(); x.moveTo(0, y); x.lineTo(256, y); x.stroke(); }
    // tapes: luff (u = 0), foot (v = 0) and leech (u = 1)
    x.fillStyle = "#cdb98c"; x.fillRect(0, 0, 10, 512); x.fillRect(0, 500, 256, 12); x.fillRect(244, 0, 12, 512);
    return canvasTexture(c, { anisotropy: 8 });
  }
  const rodBetween = (a, b, r0, r1, mat, seg = 12) => {
    const A = V3(a), B = V3(b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1);
    g.translate(0, L / 2, 0);
    const m = new THREE.Mesh(g, mat);
    m.position.copy(A);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  function ship() {
    const S = spec.ship, L = S.len, B = S.beam;
    const half = (u) => (B / 2) * (u < 0.5 ? 0.74 + 0.26 * Math.sin((Math.PI / 2) * (u / 0.5)) : Math.max(0, 1 - ((u - 0.5) / 0.5) ** 2) ** 0.7);
    const sheer = (u) => S.free + 0.004 * ((u - 0.4) / 0.6) ** 2 * (u > 0.4 ? 1 : 0) + 0.0015 * ((0.4 - u) / 0.4) ** 2 * (u < 0.4 ? 1 : 0);
    const draft = (u) => S.draft * (0.7 + 0.3 * Math.sin(Math.PI * u));
    const nu = 48, nv = 24;
    // hull skin
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, xx = -L / 2 + u * L, b = half(u), f = sheer(u), d = draft(u);
      for (let j = 0; j <= nv; j++) {
        const ph = -Math.PI / 2 + (Math.PI * j) / nv, s = Math.sin(ph), c = Math.cos(ph);
        const z = b * Math.sign(s) * Math.abs(s) ** 0.75, y = f - (f + d) * Math.abs(c) ** 1.35;
        pos.push(xx, y, z);
        uv.push(u, y >= 0 ? 0.33 + 0.67 * (y / f) : 0.33 * (1 + y / d));
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    hg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    hg.setIndex(idx);
    hg.computeVertexNormals();
    const hm = materials.hull.clone(); hm.map = hullTexture(); hm.side = THREE.DoubleSide;
    const hull = new THREE.Mesh(hg, hm);
    // deck
    const dp = [], du = [], di = [], nd = 8;
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, xx = -L / 2 + u * L, b = half(u) * 0.985, f = sheer(u);
      for (let k = 0; k <= nd; k++) { const q = (2 * k) / nd - 1; dp.push(xx, f + 0.0007 * (1 - q * q) - 0.0002, b * q); du.push(u, k / nd); }
    }
    for (let i = 0; i < nu; i++) for (let k = 0; k < nd; k++) {
      const a = i * (nd + 1) + k, b = a + 1, c = a + nd + 1, d = c + 1;
      di.push(a, c, b, b, c, d);
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.Float32BufferAttribute(dp, 3));
    dg.setAttribute("uv", new THREE.Float32BufferAttribute(du, 2));
    dg.setIndex(di);
    dg.computeVertexNormals();
    const dm = materials.deck.clone(); dm.map = deckTexture(); dm.side = THREE.DoubleSide;
    const deck = new THREE.Mesh(dg, dm);
    // transom: the stern section outline (u = 0) closed across the deck line, fanned from its centroid, facing aft
    const tpos = [], ti = [];
    let cxT = 0, cyT = 0;
    for (let j = 0; j <= nv; j++) { cxT += pos[j * 3 + 1]; cyT += pos[j * 3 + 2]; }
    tpos.push(-L / 2, cxT / (nv + 1), cyT / (nv + 1));
    for (let j = 0; j <= nv; j++) tpos.push(-L / 2, pos[j * 3 + 1], pos[j * 3 + 2]);
    for (let j = 0; j < nv; j++) ti.push(0, j + 1, j + 2); // counter-clockwise seen from astern: faces -x
    ti.push(0, nv + 1, 1);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.Float32BufferAttribute(tpos, 3));
    tg.setIndex(ti);
    const tn = new Float32Array(tpos.length);
    for (let i = 0; i < tn.length; i += 3) { tn[i] = -1; tn[i + 1] = 0; tn[i + 2] = 0; }
    tg.setAttribute("normal", new THREE.BufferAttribute(tn, 3));
    const tm = new THREE.MeshStandardMaterial({ color: col(P.hull), roughness: 0.55 });
    const transom = new THREE.Mesh(tg, tm);
    // deck furniture: cabin and hatch
    const wood = new THREE.MeshStandardMaterial({ color: col("#9a5a2c"), roughness: 0.55 });
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.0055, 0.011), wood);
    cabin.position.set(-0.025, sheer(0.28) + 0.0026, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.0012, 0.0125), new THREE.MeshStandardMaterial({ color: col(P.deck), roughness: 0.6 }));
    roof.position.set(-0.025, sheer(0.28) + 0.0058, 0);
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.003, 0.008), wood);
    hatch.position.set(0.036, sheer(0.9) + 0.0012, 0);

    const heelG = new THREE.Group();
    for (const m of [hull, deck, transom, cabin, roof, hatch]) { m.castShadow = m.receiveShadow = true; heelG.add(m); }
    // masts, booms, sails
    const sailTex = sailTexture();
    const rigs = S.masts.map((Mt) => {
      const u = (Mt.x + L / 2) / L, base = sheer(u);
      const mast = rodBetween([Mt.x, base - 0.002, 0], [Mt.x, base + Mt.h, 0], Mt.r, Mt.r * 0.65, materials.spar, 10);
      heelG.add(mast);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(Mt.r * 1.1, 10, 8), materials.brass);
      cap.position.set(Mt.x, base + Mt.h, 0); heelG.add(cap);
      const yb = base + S.gooseneck;
      const pivot = new THREE.Group(); pivot.position.set(Mt.x, yb, 0); heelG.add(pivot);
      const boom = rodBetween([0, 0, 0], [-Mt.boom, 0, 0], Mt.r * 0.75, Mt.r * 0.6, materials.spar, 8);
      pivot.add(boom);
      const nuS = 14, nvS = 14, sp = new Float32Array((nuS + 1) * (nvS + 1) * 3), suv = [], si = [];
      for (let j = 0; j <= nvS; j++) for (let i = 0; i <= nuS; i++) suv.push(i / nuS, j / nvS);
      for (let j = 0; j < nvS; j++) for (let i = 0; i < nuS; i++) {
        const a = j * (nuS + 1) + i, b = a + 1, c = a + nuS + 1, d = c + 1;
        si.push(a, b, c, b, d, c);
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
      sg.setAttribute("uv", new THREE.Float32BufferAttribute(suv, 2));
      sg.setIndex(si);
      const smat = materials.sail.clone(); smat.map = sailTex; smat.side = THREE.DoubleSide;
      const sail = new THREE.Mesh(sg, smat);
      sail.castShadow = sail.receiveShadow = true;
      sail.frustumCulled = false;
      heelG.add(sail);
      return { Mt, yb, hs: Mt.h - S.gooseneck - 0.0025, pivot, sail, nuS, nvS, phase: Mt.x * 40 };
    });
    // burgee at the main masthead (streams downwind)
    const bg = new THREE.BufferGeometry(), bn = 6, bpos = new Float32Array((bn + 1) * 2 * 3), bi = [];
    for (let i = 0; i < bn; i++) bi.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    bg.setAttribute("position", new THREE.BufferAttribute(bpos, 3)); bg.setIndex(bi);
    const burgee = new THREE.Mesh(bg, materials.burgee); burgee.castShadow = true; burgee.frustumCulled = false;
    heelG.add(burgee);
    const mainTop = [S.masts[0].x, sheer((S.masts[0].x + L / 2) / L) + S.masts[0].h, 0];

    const root = new THREE.Group(); root.name = "schooner";
    root.add(heelG);
    heelG.rotation.order = "XZY";
    /** update(pose, t, groundY) — everything assigned from the pose (pure function of t) */
    const update = (p, t, gy) => {
      root.position.set(p.x, gy + p.heave, p.z);
      root.rotation.y = p.yaw;
      heelG.rotation.set(p.heel, 0, p.pitch);
      const camb = -p.fill * S.camber, flut = S.flutter * p.luff * p.calm;
      for (const R of rigs) {
        R.pivot.rotation.y = p.boom;
        const cb = Math.cos(p.boom), sb = Math.sin(p.boom);
        const bx = -cb, bz = sb, nxv = sb, nzv = cb;
        const pa = R.sail.geometry.attributes.position, Lb = R.Mt.boom;
        let k = 0;
        for (let j = 0; j <= R.nvS; j++) {
          const v = j / R.nvS, chord = (1 - v) * Lb;
          for (let i = 0; i <= R.nuS; i++) {
            const u = i / R.nuS;
            const belly = camb * Lb * 4 * u * (1 - u) * Math.sqrt(1 - v);
            const fl = flut * Lb * u ** 1.1 * (1 - 0.55 * v) * (0.75 * Math.sin(2 * Math.PI * 3.1 * t + 0.4 - 9.5 * u + 3 * v + R.phase) + 0.25 * Math.sin(2 * Math.PI * 5.3 * t - 15 * u + 1.3 + R.phase));
            const off = belly + fl;
            pa.setXYZ(k++, R.Mt.x + bx * u * chord + nxv * off, R.yb + v * R.hs, bz * u * chord + nzv * off);
          }
        }
        pa.needsUpdate = true;
        R.sail.geometry.computeVertexNormals();
      }
      // burgee: local downwind = world -x turned into the ship frame
      const dx = -Math.cos(p.yaw), dz = -Math.sin(p.yaw), pa = burgee.geometry.attributes.position;
      for (let i = 0; i <= bn; i++) {
        const u = i / bn, l = 0.016 * u, hh = 0.0034 * (1 - u), wv = 0.0018 * u * Math.sin(2 * Math.PI * 4.2 * t - 5 * u);
        const cx = mainTop[0] + dx * l - dz * wv, cz = dz * l + dx * wv;
        pa.setXYZ(i * 2, cx, mainTop[1] - 0.0015 + hh, cz);
        pa.setXYZ(i * 2 + 1, cx, mainTop[1] - 0.0015 - hh, cz);
      }
      pa.needsUpdate = true;
      burgee.geometry.computeVertexNormals();
    };
    return { root, update };
  }

  // ---------------------------------------------------------------- map-pin pennants (stream downwind, to the west)
  function pennant(pn, pl) {
    const C = spec.pennant, PC = pl.cfg.pennants, g = new THREE.Group();
    const gy = pl.paper.heightAt(pn.x, pn.z);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(C.footR, C.footR * 1.1, 0.0016, 20), materials.brass);
    foot.position.set(pn.x, gy + 0.0008, pn.z);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(C.pinR, C.pinR, PC.h, 8), materials.steel);
    pin.position.set(pn.x, gy + PC.h / 2, pn.z);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(C.knobR, 14, 10), materials.brass);
    knob.position.set(pn.x, gy + PC.h + C.knobR * 0.6, pn.z);
    for (const m of [foot, pin, knob]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    const nu = 10, nv = 4, fp = new Float32Array((nu + 1) * (nv + 1) * 3), fi = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      fi.push(a, c, b, b, c, d);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.BufferAttribute(fp, 3)); fg.setIndex(fi);
    const flag = new THREE.Mesh(fg, materials.flag);
    flag.castShadow = flag.receiveShadow = true; flag.frustumCulled = false;
    g.add(flag);
    const top = gy + PC.h - 0.002;
    const update = (t) => {
      const pa = fg.attributes.position;
      let k = 0;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv;
        const y = top - PC.flagH / 2 + (v - 0.5) * PC.flagH * (1 - u) - 0.004 * u * u;
        const wv = 0.0055 * u ** 1.3 * Math.sin(2 * Math.PI * (2.6 * t) - 7 * u + pn.phase) + 0.0012 * u * Math.sin(2 * Math.PI * 5.3 * t + 3 * u + pn.phase);
        pa.setXYZ(k++, pn.x - PC.flagL * u * (1 - 0.04 * Math.sin(2 * Math.PI * 2.6 * t + pn.phase) * u), y, pn.z + wv);
      }
      pa.needsUpdate = true;
      fg.computeVertexNormals();
    };
    return { group: g, update };
  }

  // ---------------------------------------------------------------- brass dividers (pivot foot at the origin)
  function dividersProp(pl) {
    const C = spec.dividers, Dv = pl.divider, span = Dv.span, h = Dv.apexH;
    const g = new THREE.Group(); g.name = "dividers";
    const apex = [span / 2, h, 0];
    for (const footX of [0, span]) {
      const f = [footX, 0, 0], k = C.point, mid = [lerp(f[0], apex[0], k), lerp(f[1], apex[1], k), 0];
      g.add(rodBetween(mid, apex, C.legR[1], C.legR[0], materials.brass, 12));
      const pt = rodBetween(f, mid, 0.0002, C.legR[1] * 0.95, materials.steel, 10);
      g.add(pt);
    }
    const head = new THREE.Mesh(new THREE.CylinderGeometry(C.headR, C.headR, C.headT, 28), materials.brass);
    head.rotation.x = Math.PI / 2; head.position.set(...apex);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, C.headT + 0.003, 12), materials.steel);
    screw.rotation.x = Math.PI / 2; screw.position.set(...apex);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0026, C.handle, 12), materials.brass);
    stem.position.set(apex[0], h + C.headR * 0.6 + C.handle / 2, 0);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 16, 12), materials.brass);
    ball.position.set(apex[0], h + C.headR * 0.6 + C.handle, 0);
    for (const m of [head, screw, stem, ball]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    g.matrixAutoUpdate = false;
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
    const update = (dv) => {
      g.visible = !!dv.visible;
      if (!dv.visible) return;
      const cl = Math.cos(dv.lam), sl = Math.sin(dv.lam);
      X.set(dv.ex * cl, sl, dv.ez * cl);
      Y.set(-dv.ex * sl, cl, -dv.ez * sl);
      Z.crossVectors(X, Y);
      M.makeBasis(X, Y, Z);
      M.setPosition(dv.ox, pl.paper.heightAt(dv.ox, dv.oz) + dv.yOff + 0.0001, dv.oz);
      g.matrix.copy(M);
      g.matrixWorldNeedsUpdate = true;
    };
    return { group: g, update };
  }

  // ---------------------------------------------------------------- pencil (tip at the origin, leaning)
  function pencilProp() {
    const C = spec.pencilProp, g = new THREE.Group(), inner = new THREE.Group();
    const tip = new THREE.Mesh(new THREE.ConeGeometry(C.r * 0.3, C.tip, 12), materials.graphite);
    tip.rotation.x = Math.PI; tip.position.y = C.tip / 2;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(C.r * 0.96, C.r * 0.3, C.cone - C.tip, 6), materials.pencilWood);
    cone.position.y = C.tip + (C.cone - C.tip) / 2;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(C.r, C.r, C.len - C.cone, 6), materials.pencilBody);
    body.position.y = C.cone + (C.len - C.cone) / 2;
    const end = new THREE.Mesh(new THREE.CylinderGeometry(C.r * 0.98, C.r * 0.98, 0.002, 6), materials.pencilWood);
    end.position.y = C.len;
    for (const m of [tip, cone, body, end]) { m.castShadow = m.receiveShadow = true; inner.add(m); }
    const dir = V3(C.lean).normalize();
    inner.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(inner); g.name = "pencil";
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: one plate; old line rolls up, new rolls in
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 24;
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      x.font = `${Q.weight} ${Math.round(Q.cap * 1.38)}px ${Q.font}`;
      const pad = Math.round(Q.cap * 0.62), bar = 12;
      const wOf = (s) => (s ? Math.round(x.measureText(s).width) : 0);
      const e = st.u, wa = wOf(st.a), wb = wOf(st.b);
      const tw = Math.round(wb >= wa ? lerp(wa, wb, clamp(e * 3)) : lerp(wa, wb, clamp(e * 3 - 2)));
      const pw = Math.min(W - 14, bar + pad + tw + pad), ph = Q.h, ox = 4, oy = 4;
      x.fillStyle = Q.shadow; x.beginPath(); x.roundRect(ox + 3, oy + 6, pw, ph, 10); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 10); x.fill();
      x.fillStyle = Q.accent; x.beginPath(); x.roundRect(ox, oy, bar, ph, [10, 0, 0, 10]); x.fill();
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
      mesh.userData.set(q >= 1 ? { a: "", b, u: 1 } : { a, b, u: +ease.outCubic(q).toFixed(4) });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  // ---------------------------------------------------------------- everything, from one plan
  /**
   * chart(pl) -> { group, sheet, ship, dividers, pencil, pennants, update(t) }  (adds itself to the scene)
   */
  function chart(pl) {
    const group = new THREE.Group(); group.name = "nautical-chart";
    group.add(table());
    const sheet = chartSheet(pl);
    group.add(sheet.mesh, sheet.wall);
    const pLine = pencilLine(pl); group.add(pLine.mesh);
    const wake = wakeLine(pl); group.add(wake.mesh);
    const wedge = wedgeFan(pl); group.add(wedge.mesh);
    const sh = ship(); group.add(sh.root);
    const pens = pl.pennants.map((pn) => { const p = pennant(pn, pl); group.add(p.group); return p; });
    const dv = dividersProp(pl); group.add(dv.group);
    const pc = pencilProp(); group.add(pc);
    stage.scene.add(group);
    stage.renderer.initTexture(sheet.texture);
    const flatY = pl.cfg.paper.thick;

    function update(t) {
      // pencil + its line, divider ticks
      const pn = pl.pencil(t);
      pLine.U.uHead.value = pn.head;
      const tk = pLine.U.uTicks.value;
      for (let j = 0; j < tk.length; j++) tk[j] = smoothstep(pl.tickTimes[j] - 0.01, pl.tickTimes[j] + 0.08, t);
      pc.visible = pn.visible;
      pc.position.set(pn.x, flatY + 0.0002 + pn.lift, pn.z);
      // ship, wake, wedge
      const p = pl.shipPose(t);
      sh.update(p, t, pl.paper.heightAt(p.x, p.z));
      wake.U.uHead.value = pl.wakeHead(t);
      const wd = pl.wedge(t);
      wedge.mesh.visible = wd.visible;
      wedge.mesh.position.set(wd.x, flatY + 0.0009, wd.z);
      wedge.U.uOpen.value = wd.open;
      wedge.U.uAlpha.value = wd.alpha;
      // pennants, dividers
      for (const q of pens) q.update(t);
      dv.update(pl.dividers(t));
    }
    return { group, sheet, ship: sh, dividers: dv, pencil: pc, pennants: pens, update };
  }

  const props = { table, chart, ship, pennant, dividersProp, pencilProp, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan, motion: plan,
  };
}
