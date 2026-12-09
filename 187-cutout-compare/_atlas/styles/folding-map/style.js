// styles/folding-map/style.js — "Folding Map" (style contract, kit-api §3).
//
// A printed paper road map on a light birch table. The sheet is eight rigid panels (custom box geometry in sheet
// coordinates: front = map art, back = legend / index / cover art, sides = paper edge) whose world matrices come from
// fold-plan.js every frame; ten rounded crease bends are rebuilt from the same matrices. The map art is painted once
// at load into one canvas per panel (soft land-cover base + vector water, roads, towns, border, crease wear). The
// highlighter is a multiply-blended ribbon on the route panel revealed by arc length (uHead), the pin, ripple ring and
// highlighter pen ride the route panel's frame. Nothing animates itself: map.userData.update(t) reads the plan.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, uploadTexture } from "../../kit/textures.js";
import { fbm2 } from "../../kit/noise.js";
import { clamp, ease, smoothstep } from "../../kit/time.js";
import * as plan from "./fold-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { SHEET, SHEET_W, SHEET_H, PANELS, MAP, HILITE } = plan;
const W = SHEET.w, H = SHEET.h, KT = SHEET.k * SHEET.t;

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette, A = spec.art;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };

  const setM = (obj, M) => {
    obj.matrix.set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1);
    obj.matrixWorldNeedsUpdate = true;
  };
  const tex = (cv, { mip = true } = {}) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.generateMipmaps = mip;
    t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    uploadTexture(stage, t);
    return t;
  };
  const hex3 = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

  // ================================================================ map art
  // ---- soft land-cover base for the whole sheet (low-res; pastel patches, no hard edges)
  const [BW, BH] = A.basePx;
  const base = newCanvas(BW, BH), bx = canvas2d(base);
  {
    const img = bx.createImageData(BW, BH), d = img.data;
    const cl = hex3(P.land), cf = hex3(P.forest), cd = hex3(P.field), ch = hex3(P.hill);
    for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) {
      const u = ((i + 0.5) / BW) * SHEET_W, v = (1 - (j + 0.5) / BH) * SHEET_H;
      const hl = smoothstep(0.52, 0.68, fbm2(u * 4.2, v * 4.2, { seed: 13, octaves: 2 })) * 0.85;
      const fd = smoothstep(0.55, 0.6, fbm2(u * 7 + 3.1, v * 7, { seed: 9, octaves: 3 }));
      const fo = smoothstep(0.56, 0.6, fbm2(u * 8.5, v * 8.5, { seed: 5, octaves: 3 }));
      const o = (j * BW + i) * 4;
      for (let q = 0; q < 3; q++) {
        let c = cl[q] + (ch[q] - cl[q]) * hl;
        c += (cd[q] - c) * fd;
        c += (cf[q] - c) * fo;
        d[o + q] = Math.round(c);
      }
      d[o + 3] = 255;
    }
    bx.putImageData(img, 0, 0);
  }
  const path = (x, pts, close = false) => {
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])));
    if (close) x.closePath();
  };
  const blob = (c, r, seed) => {
    const out = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const k = 1 + 0.22 * (fbm2(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3, { seed: 77, octaves: 2 }) - 0.5) * 2;
      out.push([c[0] + r * k * Math.cos(a), c[1] + r * k * Math.sin(a)]);
    }
    return out;
  };

  // ---- the front (map side) of one panel, drawn in sheet metres
  function drawFront(x, p, px) {
    const s = px / W;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = "high";
    x.setTransform(s, 0, 0, s, -p.u0 * s, -(SHEET_H - p.v1) * s);
    x.drawImage(base, 0, 0, SHEET_W, SHEET_H);
    x.setTransform(s, 0, 0, -s, -p.u0 * s, p.v1 * s); // sheet coords, v up
    x.lineCap = "round"; x.lineJoin = "round";
    // regional boundary (dashed)
    x.save();
    x.setLineDash([0.006, 0.0042]);
    x.strokeStyle = "rgba(150,110,185,0.75)"; x.lineWidth = 0.0013;
    path(x, [[0.47, -0.01], [0.49, 0.08], [0.455, 0.17], [0.5, 0.26], [0.48, 0.35], [0.53, 0.49]]);
    x.stroke();
    x.restore();
    // sea: fill, a pale water-lining band inside the coast, the coast line
    x.fillStyle = P.water; path(x, MAP.sea, true); x.fill();
    x.save(); path(x, MAP.sea, true); x.clip();
    x.strokeStyle = "rgba(255,255,255,0.45)"; x.lineWidth = 0.009; path(x, MAP.coast); x.stroke();
    x.strokeStyle = "rgba(95,167,212,0.35)"; x.lineWidth = 0.0009; x.setLineDash([]);
    path(x, MAP.coast.map((q) => [q[0] - 0.006, q[1] + 0.0085])); x.stroke();
    x.restore();
    x.strokeStyle = P.waterEdge; x.lineWidth = 0.0012; path(x, MAP.coast); x.stroke();
    // lakes
    for (const L of MAP.lakes) {
      x.fillStyle = P.water; path(x, L.poly, true); x.fill();
      x.strokeStyle = P.waterEdge; x.lineWidth = 0.0011; x.stroke();
    }
    // river
    x.strokeStyle = P.waterEdge; x.lineWidth = 0.0036; path(x, MAP.river); x.stroke();
    x.strokeStyle = P.river; x.lineWidth = 0.0024; path(x, MAP.river); x.stroke();
    // urban patches
    x.fillStyle = P.urban;
    for (const q of MAP.towns) { const r = [0.0055, 0.0095, 0.0155][q.kind]; path(x, blob(q.p, r, q.i * 1.7), true); x.fill(); }
    // roads: casings, then fills, by class
    const RW = A.roadWidth;
    const fills = [P.minor, P.main, P.highway], cases = [P.minorCase, P.mainCase, P.highwayCase];
    for (let c = 0; c < 3; c++) for (const e of MAP.edges) if (e.cls === c) { x.strokeStyle = cases[c]; x.lineWidth = RW[c] + 0.0012; path(x, e.pl); x.stroke(); }
    for (let c = 0; c < 3; c++) for (const e of MAP.edges) if (e.cls === c) { x.strokeStyle = fills[c]; x.lineWidth = RW[c]; path(x, e.pl); x.stroke(); }
    // towns
    for (const q of MAP.towns) {
      const [u, v] = q.p;
      if (q.kind === 0) { x.fillStyle = P.townInk; x.beginPath(); x.arc(u, v, 0.0019, 0, Math.PI * 2); x.fill(); }
      else if (q.kind === 1) {
        x.fillStyle = P.townFill; x.strokeStyle = P.townInk; x.lineWidth = 0.0011;
        x.beginPath(); x.arc(u, v, 0.0034, 0, Math.PI * 2); x.fill(); x.stroke();
      } else {
        x.fillStyle = P.city; x.strokeStyle = "#7a2a1c"; x.lineWidth = 0.0008;
        x.beginPath(); x.roundRect(u - 0.0052, v - 0.0052, 0.0104, 0.0104, 0.002); x.fill(); x.stroke();
        x.fillStyle = "#ffffff"; x.beginPath(); x.arc(u, v, 0.0018, 0, Math.PI * 2); x.fill();
      }
    }
    // compass rose in the sea
    {
      const [cu, cv] = [0.085, 0.418], r = 0.02;
      x.save(); x.translate(cu, cv);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4, rr = k % 2 ? r * 0.55 : r;
        x.fillStyle = k % 2 ? "rgba(47,79,116,0.65)" : P.border;
        x.beginPath(); x.moveTo(0, 0);
        x.lineTo(Math.cos(a + 0.22) * rr * 0.3, Math.sin(a + 0.22) * rr * 0.3);
        x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        x.lineTo(Math.cos(a - 0.22) * rr * 0.3, Math.sin(a - 0.22) * rr * 0.3);
        x.closePath(); x.fill();
      }
      x.strokeStyle = P.border; x.lineWidth = 0.0007; x.beginPath(); x.arc(0, 0, r * 0.72, 0, Math.PI * 2); x.stroke();
      x.restore();
      // the letter N (upright text: undo the v flip locally)
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
      x.fillStyle = P.border; x.font = `800 ${Math.round(0.012 * s)}px "Avenir Next", "Helvetica Neue", Arial, sans-serif`;
      x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("N", (cu - p.u0) * s, (p.v1 - (cv + r + 0.0075)) * s);
      x.restore();
    }
    // white margin + double border round the whole sheet
    const m = SHEET.margin;
    x.fillStyle = P.margin;
    x.beginPath(); x.rect(-0.01, -0.01, SHEET_W + 0.02, SHEET_H + 0.02); x.rect(m, m, SHEET_W - 2 * m, SHEET_H - 2 * m); x.fill("evenodd");
    x.strokeStyle = P.border; x.lineWidth = 0.0012; x.strokeRect(m, m, SHEET_W - 2 * m, SHEET_H - 2 * m);
    x.lineWidth = 0.0005; x.strokeRect(m - 0.0024, m - 0.0024, SHEET_W - 2 * m + 0.0048, SHEET_H - 2 * m + 0.0048);
    // crease wear: a soft pale band and a faint line along this panel's crease edges
    const cw = A.creaseWear;
    const wear = (ax, ay, bx2, by2, nx, ny) => {
      const g = x.createLinearGradient(ax, ay, ax + nx * cw, ay + ny * cw);
      g.addColorStop(0, "rgba(255,253,245,0.55)"); g.addColorStop(1, "rgba(255,253,245,0)");
      x.fillStyle = g; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx2, by2); x.lineTo(bx2 + nx * cw, by2 + ny * cw); x.lineTo(ax + nx * cw, ay + ny * cw); x.closePath(); x.fill();
      x.strokeStyle = "rgba(120,105,85,0.24)"; x.lineWidth = 0.0006; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx2, by2); x.stroke();
    };
    // soft shading baked beside the creases: the resting sheet has valley creases at u = w, 3w and v = h (a little
    // shade) and a mountain crease at u = 2w (a little light), so the folds read even where the sun is flat
    const shade = (ax, ay, bx2, by2, nx, ny, col, wd) => {
      const g = x.createLinearGradient(ax, ay, ax + nx * wd, ay + ny * wd);
      g.addColorStop(0, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, "0)"));
      x.fillStyle = g; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx2, by2); x.lineTo(bx2 + nx * wd, by2 + ny * wd); x.lineTo(ax + nx * wd, ay + ny * wd); x.closePath(); x.fill();
    };
    const VAL = "rgba(110,85,50,0.13)", MTN = "rgba(255,255,250,0.5)";
    const kind = (k) => (k === 2 ? MTN : VAL);
    if (p.c > 0) shade(p.u0, p.v0, p.u0, p.v1, 1, 0, kind(p.c), 0.009);
    if (p.c < 3) shade(p.u1, p.v0, p.u1, p.v1, -1, 0, kind(p.c + 1), 0.009);
    if (p.r === 0) shade(p.u0, p.v1, p.u1, p.v1, 0, -1, VAL, 0.007);
    if (p.r === 1) shade(p.u0, p.v0, p.u1, p.v0, 0, 1, VAL, 0.007);
    if (p.c > 0) wear(p.u0, p.v0, p.u0, p.v1, 1, 0);
    if (p.c < 3) wear(p.u1, p.v0, p.u1, p.v1, -1, 0);
    if (p.r === 0) wear(p.u0, p.v1, p.u1, p.v1, 0, -1);
    if (p.r === 1) wear(p.u0, p.v0, p.u1, p.v0, 0, 1);
  }

  // ---- the back of one panel: legend, index grids, an inset, and the cover
  function drawBack(x, p, px) {
    const s = px / W;
    x.setTransform(s, 0, 0, s, 0, 0); // panel-local metres, y down = +v (reads upright when the panel lies face down)
    x.fillStyle = P.back; x.fillRect(0, 0, W, H);
    const bar = (bx0, by0, w, h, c) => { x.fillStyle = c; x.beginPath(); x.roundRect(bx0, by0, w, h, h / 2); x.fill(); };
    if (p.i === plan.COVER_PANEL) {
      // cover: navy band, sun, teal hills, a yellow road running into them, a compass, a frame (no text)
      x.fillStyle = P.coverRed; x.fillRect(0, 0, W, H);
      x.fillStyle = P.coverNavy; x.fillRect(0, 0, W, 0.062);
      x.fillStyle = "#f6eedc"; x.fillRect(0, 0.064, W, 0.004); x.fillRect(0, 0.071, W, 0.002);
      bar(0.022, 0.018, 0.12, 0.013, "#f6eedc"); bar(0.022, 0.037, 0.075, 0.008, "rgba(246,238,220,0.7)");
      x.fillStyle = "#f6eedc"; x.beginPath(); x.arc(0.2, 0.031, 0.018, 0, Math.PI * 2); x.fill();
      x.fillStyle = P.coverNavy; x.beginPath(); x.moveTo(0.2, 0.016); x.lineTo(0.206, 0.031); x.lineTo(0.2, 0.046); x.lineTo(0.194, 0.031); x.closePath(); x.fill();
      x.fillStyle = P.coverSun; x.beginPath(); x.arc(0.17, 0.112, 0.026, 0, Math.PI * 2); x.fill();
      const ridge = (y0, amp, ph, c) => {
        x.fillStyle = c; x.beginPath(); x.moveTo(0, H);
        for (let i = 0; i <= 48; i++) { const u = (i / 48) * W; x.lineTo(u, y0 - amp * (0.6 * Math.sin(u * 26 + ph) + 0.4 * Math.sin(u * 61 + ph * 2))); }
        x.lineTo(W, H); x.closePath(); x.fill();
      };
      ridge(0.142, 0.016, 0.4, "#3aa293");
      ridge(0.165, 0.012, 2.1, P.coverTeal);
      x.fillStyle = "#e8d9b8"; x.fillRect(0, 0.19, W, H - 0.19);
      // road: widening toward the viewer
      x.fillStyle = P.coverRoad; x.beginPath();
      const road = (k) => { const y = 0.158 + k * (H - 0.158); return [0.12 + 0.05 * Math.sin(k * 3.2 + 0.3) - 0.025 * k, y, 0.003 + 0.034 * k * k + 0.004 * k]; };
      for (let i = 0; i <= 30; i++) { const [cx, cy, hw] = road(i / 30); i ? x.lineTo(cx - hw, cy) : x.moveTo(cx - hw, cy); }
      for (let i = 30; i >= 0; i--) { const [cx, cy, hw] = road(i / 30); x.lineTo(cx + hw, cy); }
      x.closePath(); x.fill();
      x.strokeStyle = "#ffffff"; x.lineWidth = 0.0022; x.setLineDash([0.008, 0.007]);
      x.beginPath(); for (let i = 4; i <= 30; i++) { const [cx, cy] = road(i / 30); i > 4 ? x.lineTo(cx, cy) : x.moveTo(cx, cy); } x.stroke();
      x.setLineDash([]);
      x.strokeStyle = "rgba(246,238,220,0.9)"; x.lineWidth = 0.0016; x.strokeRect(0.006, 0.006, W - 0.012, H - 0.012);
      return;
    }
    if (p.i === plan.pid(0, 0)) {
      // legend: swatches with grey "text" bars
      bar(0.02, 0.02, 0.09, 0.01, "#7d8a99");
      const rows = [[P.highwayCase, P.highway, 0.006], [P.mainCase, P.main, 0.005], [P.minorCase, P.minor, 0.004]];
      rows.forEach(([c0, c1, w], k) => {
        const y = 0.055 + k * 0.026;
        x.strokeStyle = c0; x.lineWidth = w + 0.0016; x.lineCap = "round"; x.beginPath(); x.moveTo(0.022, y); x.lineTo(0.07, y); x.stroke();
        x.strokeStyle = c1; x.lineWidth = w; x.beginPath(); x.moveTo(0.022, y); x.lineTo(0.07, y); x.stroke();
        bar(0.085, y - 0.004, 0.07 + 0.02 * ((k * 7) % 3), 0.008, "#b3bcc6");
      });
      [[P.water, 0.14], [P.forest, 0.166], [P.urban, 0.192]].forEach(([c, y]) => {
        x.fillStyle = c; x.fillRect(0.022, y - 0.008, 0.048, 0.016);
        x.strokeStyle = "rgba(0,0,0,0.15)"; x.lineWidth = 0.0006; x.strokeRect(0.022, y - 0.008, 0.048, 0.016);
        bar(0.085, y - 0.004, 0.06 + 0.03 * ((y * 100) % 2), 0.008, "#b3bcc6");
      });
      x.fillStyle = P.city; x.beginPath(); x.roundRect(0.165, 0.05, 0.016, 0.016, 0.003); x.fill();
      return;
    }
    if (p.i === plan.pid(1, 1)) {
      // inset of the whole country (coast and highways) in a box
      x.fillStyle = "#e6eef2"; x.fillRect(0.02, 0.03, 0.2, 0.1);
      x.save(); x.beginPath(); x.rect(0.02, 0.03, 0.2, 0.1); x.clip();
      x.translate(0.02, 0.13); x.scale(0.2 / SHEET_W, -0.1 / SHEET_H);
      x.fillStyle = "#b9d9ee"; path(x, MAP.sea, true); x.fill();
      x.lineCap = "round"; x.strokeStyle = P.highway; x.lineWidth = 0.009;
      for (const e of MAP.edges) if (e.cls >= 1) { path(x, e.pl); x.stroke(); }
      x.strokeStyle = "#d33"; x.lineWidth = 0.008; x.strokeRect(plan.PANELS[plan.ROUTE_PANEL].u0, 0, W, H);
      x.restore();
      x.strokeStyle = "#7d8a99"; x.lineWidth = 0.0008; x.strokeRect(0.02, 0.03, 0.2, 0.1);
      for (let k = 0; k < 5; k++) bar(0.02, 0.15 + k * 0.016, 0.07 + 0.11 * (((k + 2) * 37) % 10) / 10, 0.007, "#c2c9d0");
      return;
    }
    // index pages: a navy header band, then a grid with soft coloured cells and grey "names"
    x.fillStyle = P.coverNavy; x.fillRect(0, 0, W, 0.03);
    bar(0.016, 0.009, 0.08 + 0.03 * (p.i % 3), 0.011, "#f6eedc");
    x.fillStyle = [P.coverRed, P.coverTeal, P.coverSun][p.i % 3]; x.fillRect(0, 0.03, W, 0.006);
    const n = 6, g = (W - 0.03) / n, y0 = 0.05, tints = ["rgba(169,214,240,0.55)", "rgba(207,229,182,0.65)", "rgba(247,205,182,0.6)", "rgba(247,213,72,0.35)"];
    for (let a = 0; a < n; a++) for (let b = 0; b < n - 1; b++) if ((a + b + p.i) % 3 === 0) { x.fillStyle = tints[(a * 3 + b + p.i) % 4]; x.fillRect(0.015 + a * g, y0 + b * g, g, g); }
    x.strokeStyle = P.backGrid; x.lineWidth = 0.0009;
    for (let k = 0; k <= n; k++) { x.beginPath(); x.moveTo(0.015 + k * g, y0); x.lineTo(0.015 + k * g, y0 + (n - 1) * g); x.stroke(); }
    for (let k = 0; k < n; k++) { x.beginPath(); x.moveTo(0.015, y0 + k * g); x.lineTo(0.015 + n * g, y0 + k * g); x.stroke(); }
    for (let a = 0; a < n; a++) for (let b = 0; b < n - 1; b++) if ((a * 5 + b * 3 + p.i) % 4 === 1) bar(0.015 + a * g + 0.005, y0 + b * g + g / 2 - 0.003, g * (0.45 + 0.4 * (((a + b * 7) % 5) / 5)), 0.0055, "#9aa6b4");
  }

  // ================================================================ table
  function table() {
    const wood = woodTexture({ size: 1024, boards: 6, seed: 169, contrast: 0.2, dark: "#d6c19d", mid: "#e6d8bd", light: "#f3eadb", seam: "#c2a680", repeat: [2.2, 1.6] });
    uploadTexture(stage, wood);
    const m = materials.table.clone(); m.map = wood;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.6), m);
    top.rotation.x = -Math.PI / 2; top.receiveShadow = true;
    return top;
  }

  // ================================================================ the sheet
  function panelGeometry(p) {
    const n0 = -KT / 2, n1 = KT / 2, pos = [], nor = [], uv = [], idx = [], g = new THREE.BufferGeometry();
    let v0 = 0;
    const quad = (pts, n, uvs) => { pts.forEach((q, k) => { pos.push(...q); nor.push(...n); uv.push(...uvs[k]); }); idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3); v0 += 4; };
    const { u0, u1 } = p, va = p.v0, vb = p.v1;
    quad([[u0, va, n1], [u1, va, n1], [u1, vb, n1], [u0, vb, n1]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    quad([[u0, va, n0], [u0, vb, n0], [u1, vb, n0], [u1, va, n0]], [0, 0, -1], [[0, 1], [0, 0], [1, 0], [1, 1]]);
    quad([[u0, va, n0], [u1, va, n0], [u1, va, n1], [u0, va, n1]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    quad([[u1, vb, n0], [u0, vb, n0], [u0, vb, n1], [u1, vb, n1]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    quad([[u0, vb, n0], [u0, va, n0], [u0, va, n1], [u0, vb, n1]], [-1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    quad([[u1, va, n0], [u1, vb, n0], [u1, vb, n1], [u1, va, n1]], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.addGroup(0, 6, 0); g.addGroup(6, 6, 1); g.addGroup(12, 24, 2);
    return g;
  }

  // the highlighter: a ribbon along HILITE in sheet coords, multiply-blended over the printed face
  function hiliteRibbon() {
    const pts = HILITE.pts, cum = HILITE.cum, hw = spec.hilite.width / 2, n = pts.length;
    const pos = new Float32Array(n * 2 * 3), aS = new Float32Array(n * 2), aSide = new Float32Array(n * 2), idx = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      for (let k = 0; k < 2; k++) {
        const sd = k ? 1 : -1, o = (i * 2 + k) * 3;
        pos[o] = pts[i][0] + nx * hw * sd; pos[o + 1] = pts[i][1] + ny * hw * sd; pos[o + 2] = KT / 2 + 0.00006;
        aS[i * 2 + k] = cum[i]; aSide[i * 2 + k] = sd;
      }
      if (i < n - 1) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aS", new THREE.BufferAttribute(aS, 1));
    g.setAttribute("aSide", new THREE.BufferAttribute(aSide, 1));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: { uHead: { value: 0 }, uHalf: { value: hw }, uCol: { value: new THREE.Color(spec.hilite.color) }, uK: { value: spec.hilite.strength } },
      vertexShader: `attribute float aS; attribute float aSide; varying float vS; varying float vSide;
        void main() { vS = aS; vSide = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uHead; uniform float uHalf; uniform vec3 uCol; uniform float uK; varying float vS; varying float vSide;
        void main() {
          float ds = vS - uHead;
          float capHead = length(vec2(max(ds, 0.0) / uHalf, vSide));
          float capTail = length(vec2(max(uHalf - vS, 0.0) / uHalf, vSide));
          if (max(capHead, capTail) > 1.0) discard;
          float edge = smoothstep(0.55, 1.0, abs(vSide));
          float streak = 0.5 + 0.5 * sin(vSide * 6.3 + 1.1 + vS * 9.0);
          float k = clamp(uK * (0.9 + 0.1 * streak) * (1.0 + 0.16 * edge), 0.0, 1.0);
          gl_FragColor = vec4(mix(vec3(1.0), uCol, k), 1.0);
        }`,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    return mesh;
  }

  // local frame on a panel: x = u, y = n (up from the printed face), z = -v
  const Q = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  const tmpM = new THREE.Matrix4();
  const frameOn = (obj, M, u, v, n) => {
    tmpM.set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1);
    obj.matrix.copy(tmpM).multiply(new THREE.Matrix4().makeTranslation(u, v, n)).multiply(Q);
    obj.matrixWorldNeedsUpdate = true;
  };

  function mapPin() {
    const g = new THREE.Group();
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.00055, 0.00012, 0.026, 12), materials.steel);
    needle.position.y = 0.013;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0021, 0.0016, 0.0032, 20), materials.pinHead);
    collar.position.y = 0.0262;
    const head = new THREE.Mesh(new THREE.SphereGeometry(plan.PIN.head, 32, 20), materials.pinHead);
    head.position.y = 0.0262 + plan.PIN.head * 0.92;
    for (const m of [needle, collar, head]) { m.castShadow = true; g.add(m); }
    return g;
  }
  function ringMesh() {
    const m = new THREE.ShaderMaterial({
      uniforms: { uR: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector2() }, uCol: { value: new THREE.Color(P.ring) } },
      vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec2 uR; uniform vec2 uA; uniform vec3 uCol; varying vec2 vP;
        void main() {
          float d = length(vP);
          float w = 0.0012;
          float a = uA.x * (1.0 - smoothstep(w * 0.5, w * 1.6, abs(d - uR.x))) + uA.y * (1.0 - smoothstep(w * 0.4, w * 1.3, abs(d - uR.y)));
          if (a < 0.003) discard;
          gl_FragColor = vec4(uCol, clamp(a, 0.0, 1.0));
        }`,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.08), m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.00008;
    mesh.renderOrder = 3;
    return mesh;
  }
  function pen() {
    const g = new THREE.Group(); // tip at the origin, axis along +y
    const add = (geo, mat, y, x = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); m.castShadow = true; g.add(m); return m; };
    add(new THREE.BoxGeometry(0.0046, 0.0062, 0.0024), materials.penFelt, 0.0031).rotation.y = 0.5;
    add(new THREE.CylinderGeometry(0.0066, 0.0028, 0.012, 28), materials.penBody, 0.0118);
    add(new THREE.CylinderGeometry(0.0074, 0.0074, 0.09, 28), materials.penBody, 0.0628);
    add(new THREE.CylinderGeometry(0.0078, 0.0078, 0.006, 28), materials.penCap, 0.0168);
    add(new THREE.CylinderGeometry(0.0079, 0.0072, 0.014, 28), materials.penCap, 0.1143);
    add(new THREE.BoxGeometry(0.0022, 0.04, 0.0034), materials.penCap, 0.094, 0.0082);
    return g;
  }

  // paper edge: light in the middle, darker at the faces, so a stack of layers reads as layers
  const edgeMat = materials.paperEdge.clone();
  {
    const ec = newCanvas(4, 32), ex = canvas2d(ec);
    const g = ex.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, "#b9ab90"); g.addColorStop(0.22, "#efe6d2"); g.addColorStop(0.5, "#f7f0e0"); g.addColorStop(0.78, "#efe6d2"); g.addColorStop(1, "#b9ab90");
    ex.fillStyle = g; ex.fillRect(0, 0, 4, 32);
    edgeMat.map = tex(ec, { mip: false });
  }

  function map() {
    const root = new THREE.Group();
    // ---- panels
    const panels = PANELS.map((p) => {
      const isR = p.i === plan.ROUTE_PANEL, px = isR ? A.routePanelPx : A.panelPx;
      const fc = newCanvas(px, px); drawFront(canvas2d(fc), p, px);
      const bc = newCanvas(A.backPx, A.backPx); drawBack(canvas2d(bc), p, A.backPx);
      const fm = materials.paperFront.clone(); fm.map = tex(fc);
      const bm = materials.paperBack.clone(); bm.map = tex(bc);
      const mesh = new THREE.Mesh(panelGeometry(p), [fm, bm, edgeMat]);
      mesh.matrixAutoUpdate = false; mesh.castShadow = true; mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    });
    // ---- crease bends
    const NS = plan.CREASE_SEGS, NV = 2 * (NS + 1);
    const bends = plan.CREASES.map(() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(2 * NV * 3), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(2 * NV * 3), 3));
      const idx = [];
      for (let sfc = 0; sfc < 2; sfc++) for (let i = 0; i < NS; i++) {
        const b0 = sfc * NV, a = b0 + i, b = b0 + i + 1, c = b0 + NS + 1 + i, d = b0 + NS + 2 + i;
        idx.push(a, b, c, b, d, c);
      }
      g.setIndex(idx);
      g.addGroup(0, NS * 6, 0); g.addGroup(NS * 6, NS * 6, 1);
      const mesh = new THREE.Mesh(g, [materials.bendFront, materials.bendBack]);
      mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    });
    // ---- route panel extras: highlighter, pin, ring, pen
    const rFrame = new THREE.Group(); rFrame.matrixAutoUpdate = false; root.add(rFrame);
    const ribbon = hiliteRibbon(); rFrame.add(ribbon);
    const S = MAP.towns[plan.PIN.town].p;
    const pinFrame = new THREE.Group(); pinFrame.matrixAutoUpdate = false; root.add(pinFrame);
    const pin = mapPin(); pinFrame.add(pin);
    const ring = ringMesh(); pinFrame.add(ring);
    const penFrame = new THREE.Group(); penFrame.matrixAutoUpdate = false; root.add(penFrame);
    const penObj = pen(); penFrame.add(penObj);
    const up = new THREE.Vector3(0, 1, 0), lean = new THREE.Vector3(0.55, 0, -0.84).normalize().multiplyScalar(Math.sin(0.5)).add(new THREE.Vector3(0, Math.cos(0.5), 0)).normalize();
    penObj.quaternion.setFromUnitVectors(up, lean);
    const pinLean = new THREE.Euler(0, 0, 0);

    root.userData.update = (t) => {
      const st = plan.foldState(t), M = plan.panelMatrices(st);
      panels.forEach((m, i) => setM(m, M[i]));
      const strips = plan.creaseStrips(M);
      strips.forEach((sd, k) => {
        const g = bends[k].geometry, pa = g.attributes.position.array;
        pa.set(sd.front, 0); pa.set(sd.back, NV * 3);
        g.attributes.position.needsUpdate = true;
        g.computeVertexNormals();
      });
      const MR = M[plan.ROUTE_PANEL];
      setM(rFrame, MR);
      ribbon.material.uniforms.uHead.value = plan.hiliteHead(t);
      ribbon.visible = t >= plan.TM.pen.td;
      // pin + ring
      const ps = plan.pinState(t);
      frameOn(pinFrame, MR, S[0], S[1], KT / 2);
      pin.visible = ps.visible;
      pin.position.set(0, ps.drop * 0.14 - (ps.sink ?? 0) * 0.0024, 0);
      pinLean.set(-0.14 + ps.tilt * 0.5, 0, 0.2 + ps.tilt);
      pin.rotation.copy(pinLean);
      const rs = plan.ringState(t);
      ring.material.uniforms.uR.value.set(rs[0].r, rs[1].r);
      ring.material.uniforms.uA.value.set(rs[0].a, rs[1].a);
      ring.visible = rs[0].a > 0 || rs[1].a > 0;
      // pen
      const pn = plan.penState(t);
      penObj.visible = !!pn.visible;
      if (pn.visible) {
        frameOn(penFrame, MR, pn.uv[0], pn.uv[1], KT / 2);
        penObj.position.set(0.05 * pn.away, pn.lift, -0.03 * pn.away);
      } else frameOn(penFrame, MR, 0, 0, 0);
    };
    root.userData.panels = panels;
    return root;
  }

  // ================================================================ overlay caption: fixed plate, one line
  function caption(o = {}) {
    const Qc = { ...spec.caption, ...o };
    const Wp = Qc.w + 24, Hp = Qc.h + 24;
    const fontPx = Math.round(Qc.cap / Qc.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Qc.weight} ${fontPx}px ${Qc.font}`;
      const w = mx.measureText(s).width, avail = Qc.w - 150;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, Wc, Hc, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Qc.w, ph = Qc.h;
      x.fillStyle = "rgba(30,25,15,0.25)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Qc.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Qc.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // accent: a highlighter swoosh and a red pin
      x.strokeStyle = P.hilite; x.lineWidth = 13; x.lineCap = "round"; x.globalAlpha = 0.9;
      x.beginPath(); x.moveTo(ox + 26, oy + ph / 2 + 16); x.quadraticCurveTo(ox + 52, oy + ph / 2 - 22, ox + 82, oy + ph / 2 + 4); x.stroke();
      x.globalAlpha = 1;
      x.fillStyle = "#e0302a"; x.beginPath(); x.arc(ox + 50, oy + ph / 2 - 14, 11, 0, Math.PI * 2); x.fill();
      x.strokeStyle = "#e9edf2"; x.lineWidth = 3; x.beginPath(); x.moveTo(ox + 50, oy + ph / 2 - 3); x.lineTo(ox + 50, oy + ph / 2 + 18); x.stroke();
      const tx = ox + pw / 2 + 40;
      x.save(); x.beginPath(); x.rect(ox + 100, oy + 6, pw - 112, ph - 12); x.clip();
      x.fillStyle = Qc.ink; x.textBaseline = "middle"; x.textAlign = "center";
      const roll = ph * 0.9;
      const line = (s, size, dy) => { x.font = `${Qc.weight} ${size}px ${Qc.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * roll);
      if (st.b) line(st.b, st.sb, (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Qc.x, Qc.y);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, sa: sizeFor(Lb.a), sb: b ? sizeFor(b) : 0 });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { table, map, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan, motion: plan,
  };
}
