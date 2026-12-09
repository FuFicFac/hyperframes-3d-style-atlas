// styles/collage-atlas/style.js — "Collage atlas": an engraved antique paper world map on a dark desk, with collage pieces
// laid on top. The look lives in spec.js; WHERE things are and WHEN they happen comes from voyage-plan.js (THREE-free,
// shared with the SCORE). This file turns plans into pictures:
//   - desk(): dark walnut desk.
//   - sheet(proj, { regions }): the paper sheet (curled margins, soft shadow on the desk) and the whole engraving in ONE
//     shader: a coast distance field (baked once by the planner) gives the firm coastline, the waterline echoes and where
//     the ruled seas start; land gets diagonal hatching (one direction per landmass); a dashed graticule; a graduated
//     border. Two region masks take the mustard fill (setFill). Paper mottling + grain from a small tiling noise texture.
//   - engraving(proj, names, rose): engraved serif place names (italic seas) and a compass rose, printed on the sheet.
//   - route(routePlan): the dashed voyage line (ribbon; width in map units with a pixel floor; reveal by arc length).
//   - pen(strokes): felt-pen scribbles drawn stroke by stroke (same ribbon shader, solid).
//   - fleet(n): engraved ship cut-outs (drawn in code) with offset shadows; lost ships settle into faded ghosts.
//   - strips(list): mustard typewriter tape strips; squares(rows): cut-out "ransom note" letter squares that slap down.
//   - caption(plans): the torn paper caption card with a FIG tag (overlay, exact pixels), its line typed on.
// Props never animate themselves: the scene calls update(t) from renderAt.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { clamp, smoothstep, ease, rng } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { uploadTexture, canvasTexture, softRectTexture, newCanvas, paintPixels } from "../../kit/textures.js";
import { fbm2 } from "../../kit/noise.js";
import { typedCount } from "../../kit/choreo.js";
import * as V from "./voyage-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (c) => new THREE.Color(c);

// ------------------------------------------------------------------------------------------------ canvas art
/** the engraved ship (bow to the LEFT), as paths in a 640 x 512 box */
function shipPaths() {
  const P = (f) => { const p = new Path2D(); f(p); return p; };
  const hull = P((p) => {
    p.moveTo(92, 318); p.quadraticCurveTo(120, 382, 204, 394); p.lineTo(468, 394); p.quadraticCurveTo(542, 382, 558, 300);
    p.lineTo(562, 248); p.lineTo(458, 254); p.lineTo(456, 286); p.lineTo(204, 296); p.lineTo(178, 266); p.lineTo(116, 270); p.closePath();
  });
  const sail = (x0, y0, x1, y1, b = 18) => P((p) => {
    p.moveTo(x0, y0); p.lineTo(x1, y0); p.quadraticCurveTo(x1 + b, (y0 + y1) / 2, x1 + 6, y1);
    p.quadraticCurveTo((x0 + x1) / 2, y1 + b * 0.9, x0 - 6, y1); p.quadraticCurveTo(x0 - b, (y0 + y1) / 2, x0, y0); p.closePath();
  });
  const boxes = [[142, 104, 250, 176, 18], [130, 192, 262, 262, 20], [252, 64, 384, 150, 20], [238, 166, 398, 262, 22]];
  const sails = boxes.map(([a, b, c, d, e]) => sail(a, b, c, d, e));
  const lateen = P((p) => { p.moveTo(426, 124); p.lineTo(528, 222); p.quadraticCurveTo(482, 236, 440, 240); p.quadraticCurveTo(448, 180, 426, 124); p.closePath(); });
  const flag = (x, y, l) => P((p) => { p.moveTo(x, y); p.quadraticCurveTo(x - l * 0.45, y - 12, x - l, y - 2); p.quadraticCurveTo(x - l * 0.6, y + 6, x, y + 13); p.closePath(); });
  const flags = [flag(196, 92, 54), flag(318, 50, 66), flag(470, 120, 44)];
  const masts = [[196, 296, 196, 88, 7], [318, 292, 318, 44, 8], [470, 258, 470, 116, 6], [120, 286, 38, 236, 6], [420, 118, 532, 226, 4]];
  const waves = P((p) => {
    for (const [y, x0, x1] of [[408, 60, 600], [428, 96, 560]]) {
      p.moveTo(x0, y);
      for (let x = x0; x < x1; x += 30) p.quadraticCurveTo(x + 15, y - 9, x + 30, y);
    }
  });
  return { hull, sails, boxes, lateen, flags, masts, waves };
}

function drawShip(x, S, { paper, ink }) {
  // cut-out margin: the union of every part, fattened, in paper white
  x.save();
  x.fillStyle = paper; x.strokeStyle = paper; x.lineJoin = "round"; x.lineCap = "round";
  x.lineWidth = 34;
  for (const p of [S.hull, ...S.sails, S.lateen, ...S.flags]) { x.fill(p); x.stroke(p); }
  for (const [a, b, c, d] of S.masts) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); }
  x.lineWidth = 40; x.stroke(S.waves);
  x.beginPath(); x.rect(96, 380, 470, 50); x.fill();
  x.restore();
  // ink
  x.save();
  x.strokeStyle = ink; x.fillStyle = ink; x.lineJoin = "round"; x.lineCap = "round";
  const hatch = (clip, sp, w, a, xmin = -1e9) => {
    x.save(); x.clip(clip);
    x.lineWidth = w; x.beginPath();
    const c = Math.cos(a), s = Math.sin(a);
    for (let k = -900; k < 900; k += sp) {
      const ox = 320 + c * k, oy = 256 + s * k;
      x.moveTo(Math.max(xmin, ox - s * 700), oy + c * 700); x.lineTo(ox + s * 700, oy - c * 700);
    }
    x.stroke(); x.restore();
  };
  // waves
  x.lineWidth = 4; x.stroke(S.waves);
  // masts and yards
  for (const [a, b, c, d, w] of S.masts) { x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); }
  // sails: paper, shaded side hatched, two seams, outline
  for (const sp of S.sails) { x.fillStyle = paper; x.fill(sp); }
  hatchSails(x, S, ink);
  x.fillStyle = paper; x.fill(S.lateen);
  hatch(S.lateen, 9, 2.2, -0.9);
  x.lineWidth = 4.5;
  for (const sp of [...S.sails, S.lateen]) x.stroke(sp);
  // hull: hatched, planks, a dark wale, gunports
  x.fillStyle = paper; x.fill(S.hull);
  hatch(S.hull, 10, 2.6, 0.75);
  x.save(); x.clip(S.hull);
  x.lineWidth = 3;
  for (const y of [318, 342, 366]) { x.beginPath(); x.moveTo(80, y); x.quadraticCurveTo(330, y + 14, 580, y - 18); x.stroke(); }
  x.lineWidth = 9; x.beginPath(); x.moveTo(90, 306); x.quadraticCurveTo(330, 316, 576, 280); x.stroke();
  for (let gx = 230; gx < 450; gx += 44) { x.beginPath(); x.rect(gx, 324, 14, 11); x.fill(); }
  x.restore();
  x.lineWidth = 5.5; x.stroke(S.hull);
  // flags (solid ink)
  for (const f of S.flags) { x.fillStyle = ink; x.fill(f); }
  x.restore();
}
function hatchSails(x, S, ink) {
  x.save();
  x.strokeStyle = ink; x.lineCap = "round";
  S.sails.forEach((sp, i) => {
    const [x0, y0, x1, y1] = S.boxes[i], xm = x0 + 0.5 * (x1 - x0);
    x.save(); x.clip(sp);
    // the shaded (trailing) side: slanted hatching that thins toward the middle of the sail
    x.beginPath(); x.rect(xm, y0 - 30, x1 - xm + 40, y1 - y0 + 60); x.clip();
    for (let k = 0; k < 22; k++) {
      const xx = xm - 30 + k * 8.5, w = 1.2 + 1.6 * clamp((xx - xm) / (x1 - xm), 0, 1);
      x.lineWidth = w; x.beginPath(); x.moveTo(xx, y0 - 20); x.lineTo(xx + 34, y1 + 20); x.stroke();
    }
    x.restore();
    // two seams following the billow
    x.save(); x.clip(sp); x.lineWidth = 2;
    for (const f of [0.33, 0.66]) { const sx = x0 + (x1 - x0) * f; x.beginPath(); x.moveTo(sx, y0); x.quadraticCurveTo(sx + 8, (y0 + y1) / 2, sx + 2, y1 + 8); x.stroke(); }
    x.restore();
  });
  x.restore();
}

/** soft shadow canvas of the ship cut-out (silhouette, box-blurred) */
function shipShadowCanvas(S, size = 160) {
  const W = size, H = Math.round(size * 0.8), c = newCanvas(W, H), x = c.getContext("2d");
  x.scale(W / 640, H / 512);
  x.fillStyle = "#fff"; x.strokeStyle = "#fff"; x.lineJoin = "round"; x.lineCap = "round"; x.lineWidth = 34;
  for (const p of [S.hull, ...S.sails, S.lateen, ...S.flags]) { x.fill(p); x.stroke(p); }
  for (const [a, b, cc, d] of S.masts) { x.beginPath(); x.moveTo(a, b); x.lineTo(cc, d); x.stroke(); }
  x.lineWidth = 40; x.stroke(S.waves); x.beginPath(); x.rect(96, 380, 470, 50); x.fill();
  boxBlurAlpha(c, 4, 3);
  return c;
}
/** in-place separable box blur of a canvas' alpha (deterministic, CPU) */
function boxBlurAlpha(c, r, passes) {
  const x = c.getContext("2d"), W = c.width, H = c.height, img = x.getImageData(0, 0, W, H), d = img.data;
  let a = new Float32Array(W * H), b = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) a[i] = d[i * 4 + 3];
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const q = xx + k; if (q >= 0 && q < W) { s += a[y * W + q]; n++; } }
      b[y * W + xx] = s / (2 * r + 1);
    }
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
      let s = 0;
      for (let k = -r; k <= r; k++) { const q = y + k; if (q >= 0 && q < H) s += b[q * W + xx]; }
      a[y * W + xx] = s / (2 * r + 1);
    }
  }
  for (let i = 0; i < W * H; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = Math.round(a[i]); }
  x.putImageData(img, 0, 0);
}

/** a jagged (torn / cut) polygon around a w x h rectangle: tornX tears the left/right ends */
function tornRect(R, w, h, { tear = 6, teeth = 9, tornX = true, tornY = false }) {
  const pts = [];
  const nx = Math.max(2, Math.round(w / 40)), ny = Math.max(2, teeth);
  for (let i = 0; i <= nx; i++) pts.push([(w * i) / nx, tornY ? R.range(-tear, tear * 0.4) : R.range(-0.6, 0.6)]);
  for (let j = 1; j <= ny; j++) pts.push([w + (tornX ? R.range(-tear, tear) : R.range(-0.6, 0.6)), (h * j) / ny]);
  for (let i = nx - 1; i >= 0; i--) pts.push([(w * i) / nx, h + (tornY ? R.range(-tear * 0.4, tear) : R.range(-0.6, 0.6))]);
  for (let j = ny - 1; j >= 1; j--) pts.push([tornX ? R.range(-tear, tear) : R.range(-0.6, 0.6), (h * j) / ny]);
  return pts;
}
const polyPath = (x, pts, ox = 0, oy = 0) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a + ox, b + oy) : x.moveTo(a + ox, b + oy))); x.closePath(); };

// ------------------------------------------------------------------------------------------------ ribbon (route + pen)
const RIBBON_VS = /* glsl */ `
  attribute vec2 aN; attribute float aSide; attribute float aS;
  uniform float uHW; uniform float uHWpx; uniform float uPxK;
  varying float vS; varying float vSide; varying float vHWpx;
  void main() {
    vec4 wc = modelMatrix * vec4(position, 1.0);
    float pxw = max(length(cameraPosition - wc.xyz) * uPxK, 1e-6);
    float hw = max(uHW, uHWpx * pxw);
    vec3 p = position + vec3(aN.x, 0.0, aN.y) * aSide * hw;
    vS = aS; vSide = aSide; vHWpx = hw / pxw;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const RIBBON_FS = /* glsl */ `
  uniform float uProg; uniform float uStart; uniform float uDash; uniform float uDuty; uniform vec3 uColor; uniform float uAlpha;
  uniform float uStreak;
  varying float vS; varying float vSide; varying float vHWpx;
  void main() {
    float fs = max(fwidth(vS), 1e-5);
    float cut = (1.0 - smoothstep(uProg - fs, uProg, vS)) * smoothstep(uStart, uStart + fs, vS);
    float q = fract(vS / uDash);
    float e = fs / uDash;
    float on = mix(1.0, smoothstep(0.0, e, q) * (1.0 - smoothstep(uDuty - e, uDuty, q)), step(0.5, uDuty) * step(uDuty, 0.99));
    float edge = 1.0 - smoothstep(1.0 - 1.2 / max(vHWpx, 0.6), 1.0, abs(vSide));
    float streak = 1.0 - uStreak * (0.5 + 0.5 * sin(vS * 2.7 + vSide * 1.3)) * (0.6 + 0.4 * abs(vSide));
    float a = cut * on * edge * uAlpha * streak;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** ribbonGeometry(polys: [[{x, y, s}]], toWorld, y) -> BufferGeometry (centre + aN + aSide + aS) */
function ribbonGeometry(polys, toWorld, yLift) {
  const pos = [], nrm = [], side = [], arc = [], idx = [];
  let base = 0;
  for (const poly of polys) {
    const n = poly.length;
    if (n < 2) continue;
    const W = poly.map((p) => toWorld(p.x, p.y));
    for (let i = 0; i < n; i++) {
      const a = W[Math.max(0, i - 1)], b = W[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      for (const sd of [-1, 1]) { pos.push(W[i][0], yLift, W[i][1]); nrm.push(-tz, tx); side.push(sd); arc.push(poly[i].s); }
    }
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    base += n * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aN", new THREE.Float32BufferAttribute(nrm, 2));
  g.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1));
  g.setAttribute("aS", new THREE.Float32BufferAttribute(arc, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, SH = spec.sheet;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  stage.scene.background = col(P.bg);
  const proj = V.makeProjection(SH.proj);
  const toWorld = proj.toWorld;
  const pxK = (2 * Math.tan(((spec.camera.fov ?? 28) * Math.PI) / 360)) / stage.height;
  const shadowTex = softRectTexture({ soft: spec.shadow.soft, radius: 0.06, size: 128 });
  const SOFT = 1 + 2 * spec.shadow.soft;

  // ---------------------------------------------------------------- shadows (offset decals; height -> offset + blur)
  const shadowMat = (tex) => new THREE.MeshBasicMaterial({ map: tex, color: col(P.shadow), transparent: true, depthWrite: false, opacity: 0, toneMapped: true });
  function shadowMesh(tex, w, d) {
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, shadowMat(tex));
    m.renderOrder = 4; m.name = "shadow";
    return m;
  }
  /** place a shadow decal under a piece at map (x, y) lifted by h; strength 0..1; rot = in-plane rotation */
  function placeShadow(m, x, y, h, rot, strength, size, k = 1) {
    const [X, Z] = toWorld(x, y);
    const D = spec.shadow.dir;
    m.position.set(X + D[0] * h, 0.14, Z + D[1] * h);
    m.rotation.y = rot;
    const blur = 1 + spec.shadow.blurK * (h / Math.max(size, 1e-3));
    m.scale.set(blur * k, 1, blur * k);
    m.material.opacity = clamp(strength / (blur * blur), 0, 1);
    m.visible = m.material.opacity > 0.003;
  }

  // ---------------------------------------------------------------- desk
  function desk() {
    const g = new THREE.PlaneGeometry(1600, 1100); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, materials.desk);
    if (materials.desk.map) { materials.desk.map.repeat.set(5, 3.4); materials.desk.map.anisotropy = 8; }
    m.position.y = -0.4; m.name = "desk";
    stage.scene.add(m);
    return { mesh: m };
  }

  // ---------------------------------------------------------------- the sheet + engraving shader
  const U = {
    uDist: { value: null }, uAux: { value: null }, uPaperTex: { value: null },
    uW: { value: proj.W }, uH: { value: proj.H }, uBot: { value: proj.bot }, uTop: { value: proj.top },
    uHalfW: { value: proj.W / 2 }, uYc: { value: proj.yc }, uK: { value: proj.k }, uL: { value: proj.L },
    uPaper: { value: col(P.paper) }, uInk: { value: col(P.ink) }, uMustard: { value: col(P.mustard) },
    uFill: { value: new THREE.Vector2(0, 0) },
    uCoast: { value: new THREE.Vector3(SH.coast.w, SH.coast.px[0], SH.coast.px[1]) },
    uEcho: { value: SH.echo.offsets.slice() }, uEchoA: { value: SH.echo.alpha.slice() }, uEchoK: { value: SH.echo.widthK.slice() },
    uEchoW: { value: new THREE.Vector3(SH.echo.w, SH.echo.px[0], SH.echo.px[1]) },
    uEchoEnd: { value: SH.echo.offsets[SH.echo.offsets.length - 1] + 0.5 },
    uRules: { value: new THREE.Vector2(SH.rules.spacing, SH.rules.alpha) },
    uRulesW: { value: new THREE.Vector3(SH.rules.w, SH.rules.px[0], SH.rules.px[1]) },
    uBare: { value: new THREE.Vector4(...SH.rules.bare) },
    uHatch: { value: new THREE.Vector2(SH.hatch.spacing, SH.hatch.alpha) },
    uHatchW: { value: new THREE.Vector3(SH.hatch.w, SH.hatch.px[0], SH.hatch.px[1]) },
    uHatchLod: { value: new THREE.Vector2(SH.hatch.lod[0], SH.hatch.lod[1]) },
    uRegionEdge: { value: SH.regionEdge },
    uGrat: { value: new THREE.Vector4(SH.grat.every, SH.grat.dash, SH.grat.duty, SH.grat.alpha) },
    uGratW: { value: new THREE.Vector3(SH.grat.w, SH.grat.px[0], SH.grat.px[1]) },
    uBorder: { value: SH.border },
    uGrain: { value: new THREE.Vector4(SH.grain.mottle, SH.grain.fine, SH.grain.mottleScale, SH.grain.fineScale) },
    uInkK: { value: new THREE.Vector2(SH.inkStrength, SH.grain.ink) },
    uCrease: { value: new THREE.Vector4(SH.creases.x[0] * proj.W, proj.bot + SH.creases.y[0] * proj.H, SH.creases.w, 0) },
    uCreaseK: { value: new THREE.Vector2(SH.creases.dark, SH.creases.light) },
  };
  const SHEET_HEAD = /* glsl */ `
    uniform sampler2D uDist; uniform sampler2D uAux; uniform sampler2D uPaperTex;
    uniform float uW; uniform float uH; uniform float uBot; uniform float uTop; uniform float uK; uniform float uL;
    uniform vec3 uPaper; uniform vec3 uInk; uniform vec3 uMustard; uniform vec2 uFill;
    uniform vec3 uCoast; uniform float uEcho[6]; uniform float uEchoA[6]; uniform float uEchoK[6]; uniform vec3 uEchoW; uniform float uEchoEnd;
    uniform vec2 uHatchLod; uniform float uRegionEdge;
    uniform vec2 uRules; uniform vec3 uRulesW; uniform vec4 uBare; uniform vec2 uHatch; uniform vec3 uHatchW;
    uniform vec4 uGrat; uniform vec3 uGratW; uniform float uBorder; uniform vec4 uGrain; uniform vec2 uInkK;
    uniform vec4 uCrease; uniform vec2 uCreaseK;
    varying vec2 vMap;
    float lineAA(float distPx, float wPx) {
      float w = max(wPx, 1.0);
      return (1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.5, distPx)) * min(wPx, 1.0);
    }`;
  const SHEET_FRAG = /* glsl */ `
    {
      vec2 m = vMap;
      vec2 fw = fwidth(m);
      float pxm = max(0.7071 * length(fw), 1e-6);
      float pxx = max(fw.x, 1e-6), pxy = max(fw.y, 1e-6);
      vec2 fuv = vec2(m.x / uW, (m.y - uBot) / uH);
      float d = texture2D(uDist, fuv).r;
      vec4 A = texture2D(uAux, fuv);
      float ang = A.r * 3.14159265;
      float mott = texture2D(uPaperTex, m / uGrain.z).r;
      float fine = texture2D(uPaperTex, m / uGrain.w).g;
      vec3 paper = uPaper * (1.0 + (mott - 0.5) * 2.0 * uGrain.x + (fine - 0.5) * 2.0 * uGrain.y);
      // foxing: a few faint warm age spots, printed into the stock (static)
      float fox = smoothstep(0.66, 0.8, texture2D(uPaperTex, m / 31.0 + vec2(0.37, 0.11)).b);
      paper *= mix(vec3(1.0), vec3(0.93, 0.88, 0.8), fox * 0.55);
      // inside the neatline (anti-aliased)
      vec2 qo = vec2(max(-m.x, m.x - uW), max(uBot - m.y, m.y - uTop));
      float outside = max(qo.x, qo.y);
      float inMap = 1.0 - smoothstep(-0.5 * pxm, 0.5 * pxm, outside);
      // mustard fills (region masks, crisp at the coast through d)
      float fb = fwidth(A.g) + 1e-3, fa = fwidth(A.b) + 1e-3;
      float landAA = 1.0 - smoothstep(-pxm, pxm, d);
      float fill = clamp(smoothstep(0.5 - fb, 0.5 + fb, A.g) * uFill.x + smoothstep(0.5 - fa, 0.5 + fa, A.b) * uFill.y, 0.0, 1.0) * landAA * inMap;
      paper = mix(paper, uMustard * (1.0 + (mott - 0.5) * 0.1), fill);
      // coastline + waterline echoes
      float coast = lineAA(abs(d) / pxm, clamp(uCoast.x / pxm, uCoast.y, uCoast.z));
      float wE = clamp(uEchoW.x / pxm, uEchoW.y, uEchoW.z);
      float echo = 0.0;
      for (int i = 0; i < 6; i++) echo = max(echo, lineAA(abs(d - uEcho[i]) / pxm, wE * uEchoK[i]) * uEchoA[i]);
      // ruled seas, bare in the open Pacific
      float lonU = m.x / uK + uL;
      float bare = smoothstep(uBare.x, uBare.y, lonU) * (1.0 - smoothstep(uBare.z, uBare.w, lonU));
      // ruled sea: every rule always; at close range the in-between rules fade in, so the ruling stays an engraver's
      // fine texture instead of opening up into notebook lines (spacing in px decides, smoothly with the zoom)
      float spx = uRules.x / pxy;
      float rW = clamp(uRulesW.x / pxy, uRulesW.y, uRulesW.z);
      float rd = abs(fract(m.y / uRules.x + 0.5) - 0.5) * uRules.x / pxy;
      float rd2 = abs(fract(m.y / uRules.x) - 0.5) * uRules.x / pxy;
      float rl = max(lineAA(rd, rW), lineAA(rd2, rW) * 0.8 * smoothstep(17.0, 30.0, spx));
      float rules = rl * uRules.y * smoothstep(uEchoEnd, uEchoEnd + 1.6, d) * (1.0 - bare);
      // land hatching, one direction per landmass
      float hv = m.x * cos(ang) + m.y * sin(ang);
      float hpx = max(fwidth(hv), 1e-6);
      float hd = abs(fract(hv / uHatch.x + 0.5) - 0.5) * uHatch.x / hpx;
      float hd2 = abs(fract(hv / uHatch.x) - 0.5) * uHatch.x / hpx;
      // engraved coastal shading: the hatch lines swell toward the coast and thin inland; at close range the in-between
      // lines fade in so the hatching keeps an engraver's density on screen
      float swell = 1.0 + 1.25 * exp(min(d, 0.0) / 1.1);
      float hW = clamp(uHatchW.x * swell / hpx, uHatchW.y, uHatchW.z * swell);
      float hl = max(lineAA(hd, hW), lineAA(hd2, hW) * 0.85 * smoothstep(uHatchLod.x, uHatchLod.y, uHatch.x / hpx));
      float hatch = hl * uHatch.y * (0.82 + 0.18 * swell / 2.25) * (1.0 - smoothstep(-0.32, -0.1, d));
      // dashed graticule
      float P30 = uGrat.x;
      float gxd = abs(fract(lonU / P30 + 0.5) - 0.5) * P30 * uK / pxx;
      float gyd = abs(fract(m.y / P30 + 0.5) - 0.5) * P30 / pxy;
      float wG = clamp(uGratW.x / pxm, uGratW.y, uGratW.z);
      float qy = abs(fract(m.y / uGrat.y) - 0.5) * 2.0, qx = abs(fract(m.x / uGrat.y) - 0.5) * 2.0;
      float ey = 2.0 * pxy / uGrat.y, ex = 2.0 * pxx / uGrat.y;
      float onY = 1.0 - smoothstep(uGrat.z - ey, uGrat.z + ey, qy);
      float onX = 1.0 - smoothstep(uGrat.z - ex, uGrat.z + ex, qx);
      float grat = max(lineAA(gxd, wG) * onY, lineAA(gyd, wG) * onX) * uGrat.w;
      // a filled region gets the coast's black edge along its inland border too (Spain's land frontier)
      float fbE = max(fwidth(A.g), 1e-4);
      float regionEdge = lineAA(abs(A.g - 0.5) / fbE, uRegionEdge) * (1.0 - smoothstep(-0.45, -0.2, d)) * clamp(uFill.x * 2.2, 0.0, 1.0);
      float ink = 1.0 - (1.0 - coast) * (1.0 - echo) * (1.0 - rules) * (1.0 - hatch) * (1.0 - grat) * (1.0 - regionEdge);
      ink *= inMap;
      // graduated border: neatline, a band of alternating bars every 10 degrees, an outer rule
      float B = uBorder;
      float o1 = lineAA(abs(outside) / pxm, 1.6);
      float o2 = lineAA(abs(outside - 0.45 * B) / pxm, 1.2);
      float o3 = lineAA(abs(outside - B) / pxm, 2.8);
      float sideBand = step(qo.y, qo.x);
      float along = mix(lonU, m.y, sideBand);
      float fa2 = max(fwidth(along), 1e-5);
      float ph = fract(along / 10.0);
      float bar = smoothstep(0.5 - fa2 / 10.0, 0.5 + fa2 / 10.0, ph) * (1.0 - smoothstep(1.0 - fa2 / 10.0, 1.0, ph));
      float inBand = smoothstep(0.0, pxm, outside) * (1.0 - smoothstep(0.45 * B - pxm, 0.45 * B, outside));
      float border = max(max(o1, o2), o3) * step(-pxm, outside) * (1.0 - smoothstep(B + 2.0 * pxm, B + 3.0 * pxm, outside));
      border = max(border, bar * inBand);
      ink = max(ink, border);
      ink = clamp(ink * uInkK.x * (1.0 - (fine - 0.5) * 2.0 * uInkK.y), 0.0, 1.0);
      // fold creases: a thin dark valley with a lighter shoulder on the lit (north-west) side
      float cx = (m.x - uCrease.x) / uCrease.z, cy = (m.y - uCrease.y) / uCrease.z;
      float crease = uCreaseK.x * (exp(-cx * cx * 6.0) + exp(-cy * cy * 6.0)) - uCreaseK.y * (exp(-(cx + 1.1) * (cx + 1.1) * 1.5) + exp(-(cy - 1.1) * (cy - 1.1) * 1.5));
      diffuseColor.rgb = mix(paper, uInk, ink) * (1.0 - crease);
    }`;

  function sheet({ regions } = {}) {
    const W = proj.W, H = proj.H, M = SH.margin;
    const F = V.bakeCoastField(proj, { ...SH.field, angles: SH.angles, regions, smooth: SH.smooth });
    const n = F.w * F.h, half = new Uint16Array(n), aux = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      half[i] = THREE.DataUtils.toHalfFloat(F.data[i * 4]);
      aux[i * 4] = Math.round(clamp(F.data[i * 4 + 1] / Math.PI, 0, 1) * 255);
      aux[i * 4 + 1] = F.data[i * 4 + 2] * 255;
      aux[i * 4 + 2] = F.data[i * 4 + 3] * 255;
      aux[i * 4 + 3] = 255;
    }
    const mk = (data, fmt, type) => {
      const t = new THREE.DataTexture(data, F.w, F.h, fmt, type);
      t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    };
    const dist = mk(half, THREE.RedFormat, THREE.HalfFloatType), auxT = mk(aux, THREE.RGBAFormat, THREE.UnsignedByteType);
    // paper: R = mottling (low frequency), G = fine grain; both tile
    const pc = paintPixels(256, (u, v) => [
      fbm2(u * 5, v * 5, { seed: 11, octaves: 4, period: 5 }),
      0.5 * fbm2(u * 48, v * 48, { seed: 23, octaves: 2, period: 48 }) + 0.5 * fbm2(u * 96, v * 96, { seed: 29, octaves: 1, period: 96 }),
      fbm2(u * 9, v * 9, { seed: 37, octaves: 3, period: 9 }),
    ]);
    const paperTex = canvasTexture(pc, { srgb: false, anisotropy: 4 });
    U.uDist.value = dist; U.uAux.value = auxT; U.uPaperTex.value = paperTex;
    uploadTexture(stage, dist, auxT, paperTex);

    const Ws = W + 2 * M, Hs = H + 2 * M;
    const g = new THREE.PlaneGeometry(Ws, Hs, Math.round(Ws), Math.round(Hs));
    g.rotateX(-Math.PI / 2);
    const pa = g.attributes.position, C = SH.curl;
    for (let i = 0; i < pa.count; i++) {
      const X = pa.getX(i), Z = pa.getZ(i);
      const sx = 1 - smoothstep(0, C.reach, Ws / 2 - Math.abs(X)), sz = 1 - smoothstep(0, C.reach, Hs / 2 - Math.abs(Z));
      pa.setY(i, C.edge * 0.5 * (sx * sx + sz * sz) + C.corner * sx * sx * sz * sz);
    }
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 });
    mat.name = "sheet";
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uHalfW; uniform float uYc; varying vec2 vMap;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMap = vec2(position.x + uHalfW, -position.z + uYc);");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + SHEET_HEAD)
        .replace("#include <map_fragment>", SHEET_FRAG);
    };
    mat.customProgramCacheKey = () => "collage-sheet-2";
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = "sheet";
    stage.scene.add(mesh);
    // the sheet's soft shadow on the desk
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat(softRectTexture({ soft: 0.08, radius: 0.01, size: 256 })));
    sh.scale.set(Ws * 1.18, 1, Hs * 1.3);
    sh.position.set(1.6, -0.38, 2.0);
    sh.material.opacity = 0.75; sh.renderOrder = 0; sh.name = "sheetShadow";
    stage.scene.add(sh);
    return {
      mesh, field: F, proj,
      setFill(a, b) { U.uFill.value.set(a, b); },
    };
  }

  // ---------------------------------------------------------------- engraved names + compass rose (printed on the sheet)
  function printedDecal(canvas, w, h, x, y, rot = 0) {
    const tex = canvasTexture(canvas, { anisotropy: 8 });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const [X, Z] = toWorld(x, y);
    m.position.set(X, 0.03, Z); m.rotation.y = rot; m.renderOrder = 1;
    stage.scene.add(m);
    return m;
  }
  /** engraving(names: [{ text, x, y, cap, italic, track, rot }], rose: { x, y, r }) */
  function engraving(names = [], rose = null) {
    const ppu = 40, out = [];
    for (const nm of names) {
      const fontPx = Math.round((nm.cap / 0.66) * ppu);
      const font = `${nm.italic ? "italic " : ""}600 ${fontPx}px ${spec.fonts.engraved}`;
      const probe = newCanvas(8, 8).getContext("2d");
      probe.font = font; probe.letterSpacing = `${Math.round(fontPx * (nm.track ?? 0.32))}px`;
      const tw = Math.ceil(probe.measureText(nm.text).width) + fontPx;
      const c = newCanvas(tw, Math.round(fontPx * 1.3)), x = c.getContext("2d");
      x.font = font; x.letterSpacing = `${Math.round(fontPx * (nm.track ?? 0.32))}px`;
      x.fillStyle = P.label; x.globalAlpha = 0.9; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(nm.text, tw / 2 + Math.round(fontPx * (nm.track ?? 0.32)) / 2, c.height * 0.53);
      out.push(printedDecal(c, tw / ppu, c.height / ppu, nm.x, nm.y, nm.rot ?? 0));
    }
    if (rose) {
      const N = 512, c = newCanvas(N, N), x = c.getContext("2d"), h = N / 2;
      x.translate(h, h);
      x.strokeStyle = P.ink; x.fillStyle = P.ink; x.lineWidth = 3;
      for (const r of [210, 196, 120]) { x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); }
      for (let k = 0; k < 32; k++) { const a = (k / 32) * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * 196, Math.sin(a) * 196); x.lineTo(Math.cos(a) * 210, Math.sin(a) * 210); x.stroke(); }
      const point = (a, L, w, fillLeft) => {
        const c1 = Math.cos(a), s1 = Math.sin(a), px = -s1, py = c1;
        x.beginPath(); x.moveTo(c1 * L, s1 * L); x.lineTo(px * w, py * w); x.lineTo(0, 0); x.closePath();
        if (fillLeft) x.fill(); else { x.fillStyle = P.paper; x.fill(); x.fillStyle = P.ink; } x.stroke();
        x.beginPath(); x.moveTo(c1 * L, s1 * L); x.lineTo(-px * w, -py * w); x.lineTo(0, 0); x.closePath();
        if (!fillLeft) x.fill(); else { x.fillStyle = P.paper; x.fill(); x.fillStyle = P.ink; } x.stroke();
      };
      for (let k = 0; k < 8; k++) point((k / 8) * Math.PI * 2 + Math.PI / 8, 120, 16, k % 2 === 0);
      for (let k = 0; k < 4; k++) point((k / 4) * Math.PI * 2 - Math.PI / 2, 236, 34, k % 2 === 0);
      x.font = `700 64px ${spec.fonts.engraved}`; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText("N", 0, -228 - 26);
      out.push(printedDecal(c, rose.r * 2.3, rose.r * 2.3, rose.x, rose.y, 0));
    }
    return out;
  }

  // ---------------------------------------------------------------- ribbons: the dashed route and the felt pen
  function ribbonMaterial({ hw, hwPx, dash = 1, duty = 1, color, alpha = 1, streak = 0, order = 2 }) {
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uHW: { value: hw }, uHWpx: { value: hwPx }, uPxK: { value: pxK },
        uProg: { value: 0 }, uStart: { value: -1 }, uDash: { value: dash }, uDuty: { value: duty },
        uColor: { value: col(color) }, uAlpha: { value: alpha }, uStreak: { value: streak },
      },
      vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    m.userData.order = order;
    return m;
  }
  function route(R) {
    const Q = spec.route;
    const mat = ribbonMaterial({ hw: Q.hw, hwPx: Q.hwPx, dash: Q.dash, duty: Q.duty, color: P.ink, alpha: 0.95 });
    const mesh = new THREE.Mesh(ribbonGeometry(R.pieces, toWorld, Q.lift), mat);
    mesh.renderOrder = 2; mesh.name = "route"; mesh.frustumCulled = false;
    stage.scene.add(mesh);
    return { mesh, update(s) { mat.uniforms.uProg.value = s; mesh.visible = s > 0.001; } };
  }
  /** pen(strokes from V.scribbleStrokes) -> { update(t) } */
  function pen(strokes) {
    const Q = spec.pen;
    const items = strokes.map((st) => {
      const pts = st.pts.map((p, i) => ({ x: p[0], y: p[1], s: st.cum[i] }));
      const mat = ribbonMaterial({ hw: st.width / 2, hwPx: Q.hwPx, color: P.pen, alpha: Q.alpha, streak: Q.streak });
      const mesh = new THREE.Mesh(ribbonGeometry([pts], toWorld, Q.lift), mat);
      mesh.renderOrder = 3; mesh.name = "pen-" + st.id; mesh.frustumCulled = false;
      stage.scene.add(mesh);
      return { st, mesh, mat };
    });
    return {
      items,
      update(t) {
        for (const it of items) {
          const u = clamp((t - it.st.start) / it.st.dur, 0, 1);
          const s = ease.inOutSine(u) * it.st.length;
          it.mat.uniforms.uProg.value = s;
          it.mesh.visible = u > 0;
        }
      },
    };
  }

  // ---------------------------------------------------------------- the fleet: engraved ship cut-outs
  const SHIP = shipPaths();
  function shipTexture() {
    const c = newCanvas(640, 512), x = c.getContext("2d");
    drawShip(x, SHIP, { paper: P.white, ink: P.ink });
    const t = canvasTexture(c, { anisotropy: 8 });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }
  const WHITE = col("#ffffff"), GHOST = col(spec.ship.ghostTint);
  function fleet(n = 5) {
    const Q = spec.ship;
    const tex = shipTexture(), stex = canvasTexture(shipShadowCanvas(SHIP), { anisotropy: 4 });
    stex.wrapS = stex.wrapT = THREE.ClampToEdgeWrapping;
    const geo = new THREE.PlaneGeometry(Q.aspect, 1).rotateX(-Math.PI / 2);
    const ships = Array.from({ length: n }, (_, i) => {
      const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: Q.alphaTest, transparent: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 6; mesh.name = "ship" + i;
      const sh = shadowMesh(stex, Q.aspect, 1);
      stage.scene.add(mesh, sh);
      return { mesh, mat, sh };
    });
    return {
      ships,
      /** update(t, states: [{ x, y, hx, hy, lost, lostT }], size) */
      update(t, states, size) {
        ships.forEach((S, i) => {
          const st = states[i];
          if (!st || !st.visible) { S.mesh.visible = false; S.sh.visible = false; return; }
          S.mesh.visible = true;
          const g = st.lost ? clamp((t - st.lostT) / Q.settle, 0, 1) : 0;
          const ge = ease.inOutSine(g);
          // -1 = sailing west (the drawing faces west); decided by the long-range direction so a ship heading north or
          // south never turns edge-on; it flips over quickly only where the voyage really reverses
          const facing = Math.tanh((st.fx ?? st.hx) * 10);
          const mirror = -facing;
          const pitch = clamp(Math.atan2(st.hy, Math.abs(st.hx) + 1e-6), -0.32, 0.32) * (1 - ge);
          const bob = Math.sin(t * 2.3 + i * 1.7) * Q.bob * (1 - ge);
          // ghosts stop growing with the frame (at most ghostGrow x their size when lost) and shrink a little as they settle
          const sz = st.lost ? Math.min(size, Q.ghostGrow * st.lostSize) * (1 - 0.18 * ge) : size;
          const lift = (Q.lift * (1 - ge) + 0.02) * sz;
          // the bow rides the tip of the line: the cut-out sits back along the heading
          const hl = Math.hypot(st.hx, st.hy) || 1, bo = Q.bow * Q.aspect * sz;
          const cx = st.x - (st.hx / hl) * bo, cy = st.y - (st.hy / hl) * bo;
          const [X, Z] = toWorld(cx, cy);
          S.mesh.position.set(X, 0.4 + lift, Z);
          S.mesh.rotation.set(bob * 0.6, -facing * pitch + 0.14 * ge * (i % 2 ? 1 : -1), Math.sin(t * 1.9 + i) * Q.bob * 0.5 * (1 - ge), "YXZ");
          const sx = Math.abs(mirror) < 0.08 ? 0.08 * Math.sign(mirror || 1) : mirror;
          S.mesh.scale.set(sx * sz, 1, sz);
          S.mat.opacity = 1 - (1 - Q.ghost) * ge;
          S.mat.color.copy(WHITE).lerp(GHOST, ge);
          placeShadow(S.sh, cx, cy, lift + 0.4, S.mesh.rotation.y, Q.shadow * (1 - ge), sz, 1);
          S.sh.scale.x *= sx * sz; S.sh.scale.z *= sz;
        });
      },
    };
  }

  // ---------------------------------------------------------------- mustard tape strips
  function stripCanvas(text, { italic = false, seed = 1 } = {}) {
    const R = rng(seed), fontPx = 44, padX = 28, H = 76;
    const font = `${italic ? "italic " : ""}700 ${fontPx}px ${spec.fonts.type}`;
    const probe = newCanvas(8, 8).getContext("2d"); probe.font = font; probe.letterSpacing = "5px";
    const tw = Math.ceil(probe.measureText(text).width), W = tw + 2 * padX + 10;
    const c = newCanvas(W, H + 12), x = c.getContext("2d");
    const pts = tornRect(R, W - 12, H, { tear: 7, teeth: 7, tornX: true });
    polyPath(x, pts, 6, 6);
    x.fillStyle = P.mustard; x.fill();
    // tape texture: faint lengthwise streaks
    x.save(); x.clip();
    for (let k = 0; k < 9; k++) { x.fillStyle = `rgba(255,240,190,${0.05 + 0.05 * R.next()})`; x.fillRect(0, 6 + R.range(0, H), W, R.range(1, 4)); }
    x.restore();
    x.font = font; x.letterSpacing = "5px"; x.fillStyle = P.black; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(text, W / 2 + 2.5, 6 + H / 2 + 2);
    return c;
  }
  /** strips(list: [{ text, x, y, h, rot, t, italic }]) -> { update(t) } */
  function strips(list) {
    const Q = spec.strip;
    const items = list.map((s, i) => {
      const c = stripCanvas(s.text, { italic: s.italic, seed: 40 + i });
      const tex = canvasTexture(c, { anisotropy: 8 }); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const w = (s.h * c.width) / c.height;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, s.h).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.75, metalness: 0, side: THREE.DoubleSide }));
      mesh.name = "strip-" + s.text;
      const sh = shadowMesh(shadowTex, w * 0.97 * SOFT, s.h * 0.86 * SOFT);
      stage.scene.add(mesh, sh);
      return { s, mesh, sh, w };
    });
    return {
      items,
      /** update(t, grow = (i, t) => 1): grow > 1 keeps a strip readable when the camera pulls back; it grows away from
       *  the place it labels (anchor "left": the left end stays put, "right": the right end, else the centre) */
      update(t, grow = () => 1) {
        items.forEach((it, i) => {
          const u = clamp((t - it.s.t) / Q.drop, 0, 1);
          if (u <= 0) { it.mesh.visible = false; it.sh.visible = false; return; }
          it.mesh.visible = true;
          const e = ease.outCubic(u), g = Math.max(1, grow(i, t));
          const h = (Q.h0 * (1 - e) + Q.lift) * it.s.h * g;
          const k = (1 + 0.12 * (1 - e)) * g;
          const rot = ((it.s.rot ?? 0) * Math.PI) / 180 + 0.12 * (1 - e);
          const side = it.s.anchor === "left" ? 1 : it.s.anchor === "right" ? -1 : 0;
          const shift = (side * (k - 1) * it.w) / 2;
          const cx = it.s.x + shift * Math.cos(rot), cy = it.s.y + shift * Math.sin(rot);
          const [X, Z] = toWorld(cx, cy);
          it.mesh.position.set(X, 0.3 + h, Z);
          it.mesh.rotation.set(0, rot, 0);
          it.mesh.scale.set(k, 1, k);
          placeShadow(it.sh, cx, cy, h + 0.3, rot, Q.shadow * smoothstep(0, 0.4, u), it.s.h * g, k);
        });
      },
    };
  }

  // ---------------------------------------------------------------- cut-out letter squares
  const PAPERS = { black: [P.black, P.white], white: [P.white, P.black], mustard: [P.mustard, P.black] };
  function squareCanvas(row, seed) {
    const R = rng(seed), N = 192, c = newCanvas(N, N), x = c.getContext("2d");
    const [bg, fg] = PAPERS[row.paper] ?? PAPERS.white;
    const j = () => R.range(-7, 5);
    const quad = [[8 + j(), 8 + j()], [N - 8 - j(), 8 + j()], [N - 8 - j(), N - 8 - j()], [8 + j(), N - 8 - j()]];
    polyPath(x, quad);
    x.fillStyle = bg; x.fill();
    if (row.paper === "white") { x.strokeStyle = "rgba(60,50,40,0.22)"; x.lineWidth = 2; x.stroke(); }
    // printed-paper speckle
    x.save(); x.clip();
    for (let k = 0; k < 40; k++) { x.fillStyle = row.paper === "black" ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)"; x.fillRect(R.range(0, N), R.range(0, N), R.range(1, 3), R.range(1, 3)); }
    x.restore();
    const face = spec.fonts.cutout[row.face % spec.fonts.cutout.length];
    let px = Math.round(150 * face.k);
    x.font = `${face.style} ${face.weight} ${px}px ${face.family}, Georgia, serif`;
    let m = x.measureText(row.ch);
    const gw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, gh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const fit = Math.min(1, 132 / Math.max(gw, 1), 138 / Math.max(gh, 1));
    if (fit < 1) { px = Math.floor(px * fit); x.font = `${face.style} ${face.weight} ${px}px ${face.family}, Georgia, serif`; m = x.measureText(row.ch); }
    x.save();
    x.translate(N / 2 + R.range(-5, 5), N / 2 + R.range(-4, 4));
    x.rotate(R.range(-0.07, 0.07));
    x.fillStyle = fg;
    x.fillText(row.ch, -(m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    x.restore();
    return c;
  }
  /** squares(rows from V.squaresPlan) -> { update(t) } */
  function squares(rows) {
    const Q = spec.square;
    const items = rows.map((r, i) => {
      const c = squareCanvas(r, 500 + i);
      const tex = canvasTexture(c, { anisotropy: 8 }); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }));
      mesh.name = `sq-${r.group}-${i}`;
      const sh = shadowMesh(shadowTex, 0.92 * SOFT, 0.92 * SOFT);
      stage.scene.add(mesh, sh);
      return { r, mesh, sh };
    });
    return {
      items,
      update(t) {
        for (const it of items) {
          const r = it.r, t0 = r.land - Q.fall;
          if (t < t0) { it.mesh.visible = false; it.sh.visible = false; continue; }
          it.mesh.visible = true;
          let h, k, spin;
          if (t < r.land) {
            const u = (t - t0) / Q.fall;
            h = Q.h0 * (1 - u * u); k = 1 + (Q.scale0 - 1) * (1 - u); spin = r.spin * (1 - u);
          } else {
            const v = t - r.land;
            const b = Math.exp(-v / 0.05) * Math.abs(Math.sin(v * 40)) * 0.12 * (v < Q.settle ? 1 : 0);
            h = b; k = 1 + 0.03 * Math.exp(-v / 0.04); spin = 0;
          }
          h = (h + Q.lift) * r.size;
          const [X, Z] = toWorld(r.x, r.y);
          const rot = r.angle + spin;
          it.mesh.position.set(X, 0.32 + h, Z);
          it.mesh.rotation.set(r.rot3[0], rot, r.rot3[1], "YXZ");
          it.mesh.scale.set(k * r.size, 1, k * r.size);
          placeShadow(it.sh, r.x, r.y, h + 0.32, rot, Q.shadow, r.size, k * r.size);
        }
      },
    };
  }

  // ---------------------------------------------------------------- caption card (overlay)
  /** caption(plans: [{ text, start, times, fig }]) -> { show(t) } — always exactly one card with one (typing) line */
  function caption(plans) {
    const C = spec.caption;
    const pad = C.pad, Wc = C.w + 2 * pad, Hc = C.h + 2 * pad;
    const R = rng(18401);
    const card = tornRect(R, C.w, C.h, { tear: 7, teeth: 8, tornX: true, tornY: false });
    const tag = tornRect(R, C.tagW, C.tagH, { tear: 4, teeth: 4, tornX: true });
    const fibres = Array.from({ length: 70 }, () => [R.range(8, C.w - 8), R.range(6, C.h - 6), R.range(3, 14), R.range(-0.6, 0.6), R.range(0.03, 0.07)]);
    // one font size for every label so the card never changes: fit the longest label
    const probe = newCanvas(8, 8).getContext("2d");
    let fontPx = C.cap;
    probe.font = `${C.weight} ${fontPx}px ${spec.fonts.card}`;
    const widest = Math.max(...plans.map((p) => probe.measureText(p.text).width));
    const room = C.w - 2 * 30;
    if (widest > room) fontPx = Math.floor((fontPx * room) / widest);
    const mesh = screenCanvas(stage, Wc, Hc, (x, w, h, st) => {
      x.save();
      x.translate(pad + C.w / 2, pad + C.h / 2); x.rotate((C.rot * Math.PI) / 180); x.translate(-C.w / 2, -C.h / 2);
      // card with its shadow
      x.save();
      x.shadowColor = "rgba(24,14,6,0.45)"; x.shadowBlur = 16; x.shadowOffsetX = 8; x.shadowOffsetY = 11;
      polyPath(x, card); x.fillStyle = P.card; x.fill();
      x.restore();
      x.save(); polyPath(x, card); x.clip();
      for (const [fx, fy, l, a, al] of fibres) { x.strokeStyle = `rgba(110,90,60,${al})`; x.lineWidth = 1; x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + l * Math.cos(a), fy + l * Math.sin(a)); x.stroke(); }
      const g = x.createLinearGradient(0, 0, 0, C.h); g.addColorStop(0, "rgba(255,255,255,0.0)"); g.addColorStop(1, "rgba(120,100,70,0.06)");
      x.fillStyle = g; x.fillRect(0, 0, C.w, C.h);
      x.restore();
      // FIG tag: mustard tape over the top-left corner
      x.save();
      x.translate(18, -14); x.rotate(-0.05);
      x.shadowColor = "rgba(24,14,6,0.3)"; x.shadowBlur = 5; x.shadowOffsetX = 2; x.shadowOffsetY = 3;
      polyPath(x, tag); x.fillStyle = P.mustard; x.fill();
      x.shadowColor = "transparent";
      x.font = `700 ${C.tagCap}px ${spec.fonts.type}`; x.letterSpacing = "2px"; x.fillStyle = P.black; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(st.fig, C.tagW / 2 + 1, C.tagH / 2 + 1);
      x.restore();
      // the typed line
      x.font = `${C.weight} ${fontPx}px ${spec.fonts.card}`; x.letterSpacing = "0px";
      x.fillStyle = C.color; x.textAlign = "left"; x.textBaseline = "alphabetic";
      x.fillText(st.text, 30, C.h * 0.5 + fontPx * 0.36 + 10);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(C.x - pad, C.y - pad);
    mesh.renderOrder = 20;
    return {
      mesh, fontPx,
      show(t) {
        let i = 0;
        for (let k = 1; k < plans.length; k++) if (t >= plans[k].start) i = k;
        const pl = plans[i];
        const n = Math.max(i === 0 ? 0 : 1, typedCount(t, pl));
        mesh.userData.set({ fig: pl.fig, text: pl.text.slice(0, n) });
        mesh.userData.opacity(1);
        return i;
      },
    };
  }

  const props = { desk, sheet, engraving, route, pen, fleet, strips, squares, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    proj, helpers: { shipPaths, drawShip, ribbonGeometry, tornRect }, plan: V, motion: V,
  };
}
