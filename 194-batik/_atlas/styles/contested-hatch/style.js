// styles/contested-hatch/style.js — "Contested Hatch" (style contract, kit-api §3).
//
// Everything comes from claim-plan.js (Node-safe, computed once at load): the relief becomes one displaced grid whose
// vertices carry the region data (signed distance to the valley outline, to the west/east border, to the coast, and the
// two flood arrival times); one fragment shader turns that into the tints, the moving flood fronts, the map-space
// stripes and the amber wipe edge, all from uniforms set for t. Borders, coast, river and the valley outline are
// screen-space lines draped on the relief. The two angled plates are thin floating boards with real shadows that slide
// out of a clipping "slot" along their own long axis. Tag plates and the caption are exact-colour overlay canvases.
// The scene never animates anything itself: each prop's userData.update(t) reads the plan for t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { screenCanvas } from "../../kit/overlay.js";
import { screenLines } from "../../kit/lines.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { fbm2 } from "../../kit/noise.js";
import { clamp, ease } from "../../kit/time.js";
import * as P from "./claim-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex) => new THREE.Color(hex);
const hexMix = (a, b, k) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const PAL = spec.palette, MP = P.MAP;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  stage.renderer.localClippingEnabled = true; // the angled plates slide out of a clipping slot
  const FL = P.buildFloods();
  const fp = P.fingerprint(FL);
  if (typeof window !== "undefined") window.__claimHash = fp;
  const PERIOD = 2 * P.stripePeriod(); // one green + one orange band, measured along x
  const QR = P.wipeRange();

  // ---------------------------------------------------------------- beyond the sheet (never in frame; a safety net)
  function backdrop() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: PAL.paperDeep }));
    m.material.name = "backdrop";
    m.rotation.x = -Math.PI / 2; m.position.y = -0.004; m.name = "backdrop";
    return m;
  }

  // ---------------------------------------------------------------- the relief map
  const MS = spec.map;
  function mapGeometry() {
    const sx = Math.round((MP.x1 - MP.x0) / MP.cell), sz = Math.round((MP.z1 - MP.z0) / MP.cell);
    const nx = sx + 1, nz = sz + 1, N = nx * nz;
    const dx = (MP.x1 - MP.x0) / sx, dz = (MP.z1 - MP.z0) / sz;
    const H = new Float32Array(N);
    const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 3), reg = new Float32Array(N * 4), cst = new Float32Array(N);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = MP.x0 + dx * i, z = MP.z0 + dz * j, k = j * nx + i;
      const h = P.heightAt(x, z);
      H[k] = h;
      pos[3 * k] = x; pos[3 * k + 1] = h; pos[3 * k + 2] = z;
      const m = 1 + MS.mottle * 2 * (fbm2(x / 0.9 + 3.3, z / 0.9 + 1.7, { seed: 1799, octaves: 4, period: 4096 }) - 0.5);
      col[3 * k] = m; col[3 * k + 1] = m; col[3 * k + 2] = m;
      const sv = P.valleySD(x, z);
      reg[4 * k] = sv;
      reg[4 * k + 1] = Math.max(-0.5, Math.min(0.5, P.borderSD(x, z)));
      reg[4 * k + 2] = sv > -0.45 ? FL.arrG(x, z) : (x < P.borderX(z) ? 0 : 1);
      reg[4 * k + 3] = sv > -0.45 ? FL.arrE(x, z) : (x < P.borderX(z) ? 1 : 0);
      cst[k] = Math.max(-0.3, Math.min(0.3, P.coastSD(x, z)));
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nz - 1, j + 1);
      const hx = (H[j * nx + i1] - H[j * nx + i0]) / (dx * (i1 - i0)), hz = (H[j1 * nx + i] - H[j0 * nx + i]) / (dz * (j1 - j0));
      const l = Math.hypot(hx, 1, hz);
      nor[3 * k] = -hx / l; nor[3 * k + 1] = 1 / l; nor[3 * k + 2] = -hz / l;
    }
    const idx = new Uint32Array(sx * sz * 6);
    let q = 0;
    for (let j = 0; j < sz; j++) for (let i = 0; i < sx; i++) {
      const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
      idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aReg", new THREE.BufferAttribute(reg, 4));
    g.setAttribute("aCoast", new THREE.BufferAttribute(cst, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  }
  function map() {
    const geo = mapGeometry();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
    mat.name = "reliefMap";
    const U = {
      uPaper: { value: lin(PAL.paper) }, uLand: { value: lin(PAL.land) }, uGreen: { value: lin(PAL.green) }, uOrange: { value: lin(PAL.orange) },
      uAmber: { value: lin(PAL.amber) }, uCountry: { value: 1 }, uShadeTint: { value: MS.shadeTint },
      uFG: { value: -1 }, uFE: { value: -1 }, uSoft: { value: P.TIMES.front.soft }, uBand: { value: P.TIMES.front.band }, uFrontLight: { value: MS.frontLight },
      uP: { value: PERIOD }, uWipe: { value: QR[0] - 1 }, uWipeLive: { value: 0 }, uEdgeW: { value: MS.edge },
      uGrat: { value: MS.graticule.every }, uGratSea: { value: MS.graticule.sea }, uGratLand: { value: MS.graticule.land }, uGratW: { value: MS.graticule.width },
    };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 aReg; attribute float aCoast;\nvarying vec4 vReg; varying float vCoast; varying vec2 vMap;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvReg = aReg; vCoast = aCoast; vMap = position.xz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec4 vReg; varying float vCoast; varying vec2 vMap;
uniform vec3 uPaper, uLand, uGreen, uOrange, uAmber;
uniform float uCountry, uShadeTint, uFG, uFE, uSoft, uBand, uFrontLight, uP, uWipe, uWipeLive, uEdgeW, uGrat, uGratSea, uGratLand, uGratW;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  // every derivative is taken unconditionally (no per-pixel branches)
  float fC = max(fwidth(vCoast), 1e-5), fV = max(fwidth(vReg.x), 1e-5), fB = max(fwidth(vReg.y), 1e-5);
  float land = smoothstep(-fC, fC, vCoast);
  float inV = smoothstep(-fV, fV, vReg.x) * land;
  float eastS = smoothstep(-fB, fB, vReg.y);
  vec3 mott = diffuseColor.rgb;
  vec3 base = mix(uPaper, uLand, land) * mott;
  vec3 gA = uGreen * mott, eA = uOrange * mott;          // tints laid over the relief (shading comes from the light)
  // the two countries (dimmed by uCountry once the story moves to the valley)
  vec3 col = mix(base, mix(gA, eA, eastS), uCountry * uShadeTint * land * (1.0 - inV));
  // the valley: green front, orange front, then the stripes
  float g = 1.0 - smoothstep(uFG - uSoft, uFG, vReg.z);
  float e = 1.0 - smoothstep(uFE - uSoft, uFE, vReg.w);
  float hg = g * smoothstep(uFG - uBand, uFG - uSoft, vReg.z);
  float he = e * smoothstep(uFE - uBand, uFE - uSoft, vReg.w);
  vec3 v = base;
  v = mix(v, gA * (1.0 + uFrontLight * hg), g);
  v = mix(v, eA * (1.0 + uFrontLight * he), e);
  float sc = (vMap.x + vMap.y) / uP;
  float fs = max(fwidth(sc), 1e-5);
  float band = smoothstep(0.5 - fs, 0.5 + fs, abs(fract(sc) - 0.5) * 2.0);
  vec3 st = mix(gA, eA, band);
  float q = (vMap.x - vMap.y) * 0.70710678;
  float fq = max(fwidth(q), 1e-5);
  float wp = 1.0 - smoothstep(uWipe - fq, uWipe + fq, q);
  v = mix(v, st, wp);
  float edge = (1.0 - smoothstep(uEdgeW - 0.6, uEdgeW + 0.6, abs(q - uWipe) / fq)) * uWipeLive;
  v = mix(v, uAmber, edge);
  col = mix(col, v, inV);
  // faint graticule, stronger on the open paper than on the land
  vec2 gq = vMap / uGrat;
  vec2 fg = max(fwidth(gq), vec2(1e-5));
  vec2 dg = abs(fract(gq + 0.5) - 0.5) / fg;
  float gl = 1.0 - smoothstep(uGratW - 0.6, uGratW + 0.6, min(dg.x, dg.y));
  col *= 1.0 - gl * mix(uGratSea, uGratLand, land);
  diffuseColor.rgb = col;`);
    };
    mat.customProgramCacheKey = () => "contested-hatch-map";
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = "reliefMap";
    mesh.userData = {
      U,
      update(t) {
        U.uCountry.value = P.countryLevel(t) * MS.countryTint;
        U.uFG.value = t < P.TIMES.floodG.t0 ? -1 : P.frontG(t);
        U.uFE.value = t < P.TIMES.floodE.t0 ? -1 : P.frontE(t);
        const W = P.wipeAt(t, QR);
        U.uWipe.value = t < P.TIMES.wipe.t0 ? QR[0] - 1 : W.q;
        U.uWipeLive.value = W.live;
      },
    };
    return mesh;
  }

  // ---------------------------------------------------------------- lines draped on the relief
  const LS = spec.lines;
  // hz: where to read the height (the coast line sits on the land's top edge, read 1.5 cm landward)
  const drape = (pts2, step = 0.014, hz = 0) => {
    const out = [];
    const at = (x, z) => [x, P.heightAt(x, z + hz) + LS.lift, z];
    for (let i = 0; i < pts2.length - 1; i++) {
      const [ax, az] = pts2[i], [bx, bz] = pts2[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
      for (let k = 0; k < n; k++) { const u = k / n; out.push(at(ax + (bx - ax) * u, az + (bz - az) * u)); }
    }
    const [x, z] = pts2[pts2.length - 1];
    out.push(at(x, z));
    return out;
  };
  function lines() {
    const g = new THREE.Group(); g.name = "mapLines";
    const B = P.borderLines(), O = P.valleyOutline();
    const ln = (polys, q, name, order) => screenLines(stage, polys, { width: q.width, color: q.color, level: 1, depth: "visible", bias: 0.03, blending: "normal", name, renderOrder: order });
    const border = ln([drape(B.north), drape(B.south), drape(O)], LS.border, "borders", 20);
    const coast = ln([drape(P.coastLine(), 0.02, 0.015)], LS.coast, "coast", 20);
    const river = ln([drape(P.riverLine())], LS.river, "river", 21);
    const outline = ln([drape(O)], LS.outline, "valleyOutline", 22);
    g.add(coast, river, border, outline);
    g.userData = {
      update(t) { outline.userData.setProgress(P.outlineAt(t)); },
    };
    return g;
  }

  // ---------------------------------------------------------------- the two angled plates
  const PS = spec.plate;
  function plateTexture(text, tone) {
    const L = P.PLATE.L, W = P.PLATE.W;
    const cw = Math.round(L * PS.pxPerM), ch = Math.round(W * PS.pxPerM);
    const c = newCanvas(cw, ch), x = canvas2d(c);
    x.fillStyle = tone; x.fillRect(0, 0, cw, ch);
    let px = Math.round((PS.cap * PS.pxPerM) / PS.capRatio);
    const font = (s) => `${spec.text.weight} ${s}px ${spec.text.font}`;
    x.font = font(px);
    const avail = cw - 2 * PS.pad * PS.pxPerM;
    const w = x.measureText(text).width;
    if (w > avail) { px = Math.floor((px * avail) / w); x.font = font(px); }
    x.fillStyle = PAL.white; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(text, cw / 2, ch / 2 + px * 0.04);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    return tex;
  }
  function plates() {
    const g = new THREE.Group(); g.name = "angledPlates";
    const L = P.PLATE.L, W = P.PLATE.W, T = P.PLATE.T;
    const items = P.platePlacement().map((pl) => {
      const tone = pl.tone === "green" ? PAL.green : PAL.orange;
      const plane = new THREE.Plane(new THREE.Vector3(pl.axis[0], 0, pl.axis[1]), 0);
      const top = new THREE.MeshBasicMaterial({ map: plateTexture(pl.text, tone), clippingPlanes: [plane], clipShadows: true });
      top.name = `plateTop${pl.k}`;
      const side = new THREE.MeshBasicMaterial({ color: hexMix(tone, "#000000", 0.35), clippingPlanes: [plane], clipShadows: true });
      side.name = `plateSide${pl.k}`;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(L, T, W), [side, side, top, side, side, side]);
      mesh.rotation.y = pl.rotY; mesh.castShadow = true; mesh.receiveShadow = false; mesh.name = `plate${pl.k}`;
      // the slot: the plate's final start end; only the part beyond it is drawn (and casts a shadow)
      const a = new THREE.Vector3(pl.axis[0], 0, pl.axis[1]);
      plane.constant = -(a.x * pl.c[0] + a.z * pl.c[2] - L / 2);
      g.add(mesh);
      return { pl, mesh, a };
    });
    g.userData = {
      items,
      update(t) {
        for (const it of items) {
          const s = P.plateAt(it.pl.k, t);
          it.mesh.visible = s > 0.002;
          const off = (1 - s) * L;
          it.mesh.position.set(it.pl.c[0] - it.a.x * off, it.pl.c[1], it.pl.c[2] - it.a.z * off);
        }
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay: tag plates on the left margin
  const LG = spec.legend;
  const toneOf = (k) => (k === "green" ? PAL.green : PAL.orange);
  const grey = (hex, lift = 1.18) => { const c = new THREE.Color(hex); const l = Math.min(1, (0.3 * c.r + 0.59 * c.g + 0.11 * c.b) * lift); return "#" + new THREE.Color(l, l, l).getHexString(); };
  function legend() {
    const sh = LG.shadow, Wc = LG.w + 2 * sh + 8, Hc = LG.nameH + LG.descrH + 2 * sh + 8;
    const fontName = `${spec.text.weight} ${Math.round(LG.cap / spec.caption.capRatio)}px ${spec.text.font}`;
    const fontDescr = `500 ${LG.descrPx}px ${spec.text.descr}`;
    const out = LG.items.map((it, k) => {
      const tone = toneOf(it.tone);
      const cv = screenCanvas(stage, Wc, Hc, (x, W, H, st) => {
        const dimK = st.dim;
        const fill = hexMix(tone, grey(tone), 0.72 * dimK);
        const ox = sh, oy = sh;
        // soft floating shadow, then the solid plates (no border, no gradient)
        x.save(); x.shadowColor = "rgba(30,28,24,0.34)"; x.shadowBlur = 12; x.shadowOffsetX = 3; x.shadowOffsetY = 6;
        x.fillStyle = fill; x.fillRect(ox, oy, LG.w, LG.nameH);
        x.restore();
        x.fillStyle = fill; x.fillRect(ox, oy, LG.w, LG.nameH);
        x.fillStyle = PAL.white; x.font = fontName; x.textBaseline = "middle"; x.textAlign = "left";
        x.fillText(it.name, ox + 24, oy + LG.nameH / 2 + 3);
        if (st.d > 0) {
          x.globalAlpha = st.d;
          x.save(); x.shadowColor = "rgba(30,28,24,0.26)"; x.shadowBlur = 10; x.shadowOffsetX = 3; x.shadowOffsetY = 5;
          x.fillStyle = PAL.cream; x.fillRect(ox, oy + LG.nameH, LG.w * 0.86, LG.descrH);
          x.restore();
          x.fillStyle = PAL.cream; x.fillRect(ox, oy + LG.nameH, LG.w * 0.86, LG.descrH);
          x.fillStyle = hexMix(PAL.descrInk, "#8a8780", 0.55 * dimK); x.font = fontDescr; x.textBaseline = "middle";
          x.fillText(it.descr, ox + 24, oy + LG.nameH + LG.descrH / 2 + 1);
          x.globalAlpha = 1;
        }
      }, { upload: true, willReadFrequently: true });
      return { cv, k };
    });
    return {
      items: out,
      update(t) {
        for (const { cv, k } of out) {
          const s = P.legendAt(k, t);
          const dim = Math.round(((1 - s.strength) / (1 - P.TIMES.dim.legend)) * 100) / 100;
          cv.userData.set({ dim, d: Math.round(s.descr * 100) / 100 });
          const x0 = LG.x - sh, hidden = -(Wc + 4);
          cv.userData.place(Math.round(hidden + (x0 - hidden) * s.slide), LG.y[k] - sh);
          cv.userData.opacity(s.slide > 0.001 ? 1 : 0);
        }
      },
    };
  }

  // ---------------------------------------------------------------- overlay caption: one fixed plate, rolling labels
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption() {
    const Q = spec.caption;
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const tx0 = 96;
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
      // the style's mark: a small tile of two-colour 45-degree stripes
      const bx = ox + 24, by = oy + (ph - 52) / 2, bs = 52;
      x.save(); x.beginPath(); x.rect(bx, by, bs, bs); x.clip();
      x.fillStyle = PAL.orange; x.fillRect(bx, by, bs, bs);
      x.fillStyle = PAL.green;
      for (let k = -4; k < 6; k++) { const o = k * 18; x.beginPath(); x.moveTo(bx + o, by + bs); x.lineTo(bx + o + 9, by + bs); x.lineTo(bx + o + 9 + bs, by); x.lineTo(bx + o + bs, by); x.closePath(); x.fill(); }
      x.restore();
      const tx = ox + tx0;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 6, pw - (tx - ox) - 8, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.92;
      const line = (s, size, dy) => { x.font = `${spec.text.weight} ${size}px ${spec.text.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.05 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * roll);
      if (st.b) line(st.b, st.sb, (1 - st.e) * roll);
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

  const props = { backdrop, map, lines, plates, legend, caption };
  return {
    spec, palette: PAL, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: P, motion: P, floods: FL, fingerprint: fp,
  };
}
