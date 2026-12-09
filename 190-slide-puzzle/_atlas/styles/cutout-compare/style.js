// styles/cutout-compare/style.js — "Cutout compare": the collage-atlas look on a MERCATOR world sheet, with scissors.
// The look lives in spec.js; WHERE things are and WHEN they happen comes from compare-plan.js (THREE-free, shared with
// the SCORE). This file turns plans into pictures:
//   - desk(): dark walnut desk.
//   - sheet({ piece }): the paper sheet (curled margins, soft shadow on the desk) and the whole engraving in ONE shader,
//     drawn from a field baked once by the planner (coast distance, the piece's own distance, hatch angle): firm coast,
//     waterline echoes, ruled seas, diagonal hatching, a Mercator graticule (parallels spread toward the pole), a
//     graduated border whose latitude bars grow with the stretch. setHole(on) cuts the piece's shape out of the sheet;
//     the dark hole floor below gets a stylised inner shadow along its north-west rim.
//   - piece(...) / copies(...): thick paper pieces. Their top face is a quad whose fragments are mapped BACK through the
//     inverse of the piece's sphere rotation to where they were printed on the sheet, so the engraving (and the outline)
//     is exactly the true shape re-projected at the new centre. Teal wash, offset shadow, side walls.
//   - scissors(): engraved black-and-white scissors (drawn in code), two halves turning about the pivot.
//   - cutLine(cut): the coast turns into a dashed cut line behind the scissors (ribbon revealed by arc length).
//   - pen(strokes), strips(list), squares(rows), caption(plans), engraving(names, rose): the collage-atlas parts, teal.
// Props never animate themselves: the scene calls update(t) from renderAt.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { clamp, smoothstep, ease, rng } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { uploadTexture, canvasTexture, softRectTexture, newCanvas, paintPixels } from "../../kit/textures.js";
import { fbm2 } from "../../kit/noise.js";
import { typedCount } from "../../kit/choreo.js";
import * as V from "./compare-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (c) => new THREE.Color(c);

// ------------------------------------------------------------------------------------------------ canvas art
/** one half of a pair of engraved scissors in a 1024 x 512 box: the pivot at (400, 256), tips to the right (+x).
 *  upper = the blade above the axis (its handle ring below); the lower half is its mirror image. */
function scissorPaths(upper) {
  const f = upper ? (y) => y : (y) => 512 - y;
  const P = (fn) => { const p = new Path2D(); fn(p); return p; };
  const blade = P((p) => {
    p.moveTo(330, f(262)); p.lineTo(1004, f(257));
    p.quadraticCurveTo(840, f(214), 560, f(204)); p.quadraticCurveTo(440, f(200), 384, f(218));
    p.quadraticCurveTo(340, f(234), 330, f(262)); p.closePath();
  });
  const bevel = P((p) => { p.moveTo(420, f(246)); p.quadraticCurveTo(700, f(246), 990, f(255)); });
  const shank = P((p) => { p.moveTo(404, f(262)); p.quadraticCurveTo(330, f(300), 262, f(318)); });
  const ring = { cx: 170, cy: f(342), rx: 94, ry: 64, rot: upper ? -0.22 : 0.22, hx: 64, hy: 37 };
  return { blade, bevel, shank, ring };
}
function ringPath(r, inner) {
  const p = new Path2D();
  p.ellipse(r.cx, r.cy, inner ? r.hx : r.rx, inner ? r.hy : r.ry, r.rot, 0, Math.PI * 2);
  return p;
}
function drawScissorHalf(x, upper, { paper, ink }) {
  const S = scissorPaths(upper);
  // cut-out margin: the half fattened, in paper white
  x.save();
  x.fillStyle = paper; x.strokeStyle = paper; x.lineJoin = "round"; x.lineCap = "round";
  x.lineWidth = 30;
  x.fill(S.blade); x.stroke(S.blade);
  x.lineWidth = 64; x.stroke(S.shank);
  const outer = ringPath(S.ring, false);
  x.lineWidth = 30; x.fill(outer); x.stroke(outer);
  x.restore();
  // ink
  x.save();
  x.strokeStyle = ink; x.fillStyle = ink; x.lineJoin = "round"; x.lineCap = "round";
  // handle: a solid ink ring with a hollow middle and a thin highlight
  x.save();
  x.beginPath(); x.ellipse(S.ring.cx, S.ring.cy, S.ring.rx, S.ring.ry, S.ring.rot, 0, Math.PI * 2);
  x.ellipse(S.ring.cx, S.ring.cy, S.ring.hx, S.ring.hy, S.ring.rot, 0, Math.PI * 2, true);
  x.fill("evenodd");
  x.restore();
  x.save(); x.fillStyle = paper; x.fill(ringPath(S.ring, true)); x.restore();
  x.strokeStyle = paper; x.lineWidth = 4;
  x.beginPath(); x.ellipse(S.ring.cx, S.ring.cy, (S.ring.rx + S.ring.hx) / 2, (S.ring.ry + S.ring.hy) / 2, S.ring.rot, upper ? 3.6 : 2.0, upper ? 4.6 : 3.0); x.stroke();
  x.strokeStyle = ink;
  // shank: thick ink bar
  x.lineWidth = 36; x.stroke(S.shank);
  // blade: paper, hatched toward the back, a bevel line, firm outline
  x.fillStyle = paper; x.fill(S.blade);
  x.save(); x.clip(S.blade);
  x.lineWidth = 2.2;
  for (let k = -40; k < 80; k++) {
    const x0 = 300 + k * 11;
    x.beginPath(); x.moveTo(x0, upper ? 180 : 332); x.lineTo(x0 + 30, upper ? 236 : 276); x.stroke();
  }
  x.restore();
  x.lineWidth = 3; x.stroke(S.bevel);
  x.lineWidth = 6; x.stroke(S.blade);
  // pivot screw
  x.beginPath(); x.arc(400, 256, 17, 0, Math.PI * 2); x.fillStyle = ink; x.fill();
  x.strokeStyle = paper; x.lineWidth = 4; x.beginPath(); x.moveTo(390, upper ? 248 : 264); x.lineTo(410, upper ? 264 : 248); x.stroke();
  x.restore();
}
/** soft shadow canvas of one scissor half (silhouette, box-blurred) */
function scissorShadowCanvas(upper, W = 256) {
  const H = W / 2, c = newCanvas(W, H), x = c.getContext("2d");
  x.scale(W / 1024, H / 512);
  const S = scissorPaths(upper);
  x.fillStyle = "#fff"; x.strokeStyle = "#fff"; x.lineJoin = "round"; x.lineCap = "round";
  x.lineWidth = 30; x.fill(S.blade); x.stroke(S.blade);
  x.lineWidth = 64; x.stroke(S.shank);
  const outer = ringPath(S.ring, false); x.fill(outer); x.lineWidth = 30; x.stroke(outer);
  boxBlurAlpha(c, 4, 3);
  return c;
}
/** in-place separable box blur of a canvas' alpha (deterministic, CPU) */
function boxBlurAlpha(c, r, passes) {
  const x = c.getContext("2d"), W = c.width, H = c.height, img = x.getImageData(0, 0, W, H), d = img.data;
  const a = new Float32Array(W * H), b = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) a[i] = d[i * 4 + 3];
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
      let s = 0;
      for (let k = -r; k <= r; k++) { const q = xx + k; if (q >= 0 && q < W) s += a[y * W + q]; }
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

// ------------------------------------------------------------------------------------------------ ribbon (cut line + pen)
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
    float on = mix(1.0, smoothstep(0.0, e, q) * (1.0 - smoothstep(uDuty - e, uDuty, q)), step(0.05, uDuty) * step(uDuty, 0.99));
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

// ------------------------------------------------------------------------------------------------ engraving GLSL
const ENGRAVE_HEAD = /* glsl */ `
  uniform sampler2D uField; uniform sampler2D uPaperTex;
  uniform float uW; uniform float uBot; uniform float uTop; uniform float uL;
  uniform vec3 uPaper; uniform vec3 uInk;
  uniform vec3 uCoast; uniform float uEcho[6]; uniform float uEchoA[6]; uniform float uEchoK[6]; uniform vec3 uEchoW; uniform float uEchoEnd;
  uniform vec2 uHatchLod; uniform vec2 uHatchFlat;
  uniform vec2 uRules; uniform vec3 uRulesW; uniform vec4 uBare; uniform vec2 uHatch; uniform vec3 uHatchW;
  uniform vec4 uGrat; uniform float uGratLat; uniform vec3 uGratW; uniform vec3 uEqW; uniform float uEqA;
  uniform float uBorder; uniform vec4 uGrain; uniform vec2 uInkK;
  uniform vec4 uCrease; uniform vec2 uCreaseK;
  varying vec2 vMap;
  float lineAA(float distPx, float wPx) {
    float w = max(wPx, 1.0);
    return (1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.5, distPx)) * min(wPx, 1.0);
  }
  float latOf(float y) { return degrees(2.0 * atan(exp(radians(y))) - 1.5707963); }
  vec4 fieldAt(vec2 m) { return texture2D(uField, vec2(m.x / uW, (m.y - uBot) / (uTop - uBot))); }
  struct Eng { vec3 paper; float ink; float pd; float mott; };
  Eng engrave(vec2 m) {
    vec2 fw = fwidth(m);
    float pxm = max(0.7071 * length(fw), 1e-6);
    float pxx = max(fw.x, 1e-6), pxy = max(fw.y, 1e-6);
    vec4 F = fieldAt(m);
    float d = F.r, pd = F.g, ang = F.b;
    float mott = texture2D(uPaperTex, m / uGrain.z).r;
    float fine = texture2D(uPaperTex, m / uGrain.w).g;
    vec3 paper = uPaper * (1.0 + (mott - 0.5) * 2.0 * uGrain.x + (fine - 0.5) * 2.0 * uGrain.y);
    // foxing: a few faint warm age spots, printed into the stock (static)
    float fox = smoothstep(0.66, 0.8, texture2D(uPaperTex, m / 41.0 + vec2(0.37, 0.11)).b);
    paper *= mix(vec3(1.0), vec3(0.93, 0.88, 0.8), fox * 0.55);
    // inside the neatline (anti-aliased)
    vec2 qo = vec2(max(-m.x, m.x - uW), max(uBot - m.y, m.y - uTop));
    float outside = max(qo.x, qo.y);
    float inMap = 1.0 - smoothstep(-0.5 * pxm, 0.5 * pxm, outside);
    // coastline + waterline echoes
    float coast = lineAA(abs(d) / pxm, clamp(uCoast.x / pxm, uCoast.y, uCoast.z));
    float wE = clamp(uEchoW.x / pxm, uEchoW.y, uEchoW.z);
    float echo = 0.0;
    for (int i = 0; i < 6; i++) echo = max(echo, lineAA(abs(d - uEcho[i]) / pxm, wE * uEchoK[i]) * uEchoA[i]);
    // ruled seas, bare in the open Pacific
    float lonU = m.x + uL;
    float bare = smoothstep(uBare.x, uBare.y, lonU) * (1.0 - smoothstep(uBare.z, uBare.w, lonU));
    float spx = uRules.x / pxy;
    float rW = clamp(uRulesW.x / pxy, uRulesW.y, uRulesW.z);
    float rd = abs(fract(m.y / uRules.x + 0.5) - 0.5) * uRules.x / pxy;
    float rd2 = abs(fract(m.y / uRules.x) - 0.5) * uRules.x / pxy;
    float rl = max(lineAA(rd, rW), lineAA(rd2, rW) * 0.8 * smoothstep(17.0, 30.0, spx));
    float rules = rl * uRules.y * smoothstep(uEchoEnd, uEchoEnd + 2.0, d) * (1.0 - bare);
    // land hatching, one direction per landmass; swelling toward the coast; crowded lines fade to their mean tone
    float hv = m.x * cos(ang) + m.y * sin(ang);
    float hpx = max(fwidth(hv), 1e-6);
    float hsp = uHatch.x / hpx;
    float hd = abs(fract(hv / uHatch.x + 0.5) - 0.5) * hsp;
    float hd2 = abs(fract(hv / uHatch.x) - 0.5) * hsp;
    float swell = 1.0 + 1.25 * exp(min(d, 0.0) / 1.4);
    float hW = clamp(uHatchW.x * swell / hpx, uHatchW.y, uHatchW.z * swell);
    float hl = max(lineAA(hd, hW), lineAA(hd2, hW) * 0.85 * smoothstep(uHatchLod.x, uHatchLod.y, hsp));
    float tone = clamp(hW / max(hsp, 1e-3), 0.0, 1.0) * 0.85;
    hl = mix(tone, hl, smoothstep(uHatchFlat.x, uHatchFlat.y, hsp));
    float hatch = hl * uHatch.y * (0.82 + 0.18 * swell / 2.25) * (1.0 - smoothstep(-0.42, -0.13, d));
    // dashed graticule: meridians every uGrat.x degrees; parallels every uGratLat degrees of LATITUDE (they spread apart
    // toward the pole on this projection)
    float lat = latOf(m.y);
    float gxd = abs(fract(lonU / uGrat.x + 0.5) - 0.5) * uGrat.x / pxx;
    float fl = max(fwidth(lat), 1e-6);
    float gyd = abs(fract(lat / uGratLat + 0.5) - 0.5) * uGratLat / fl;
    float wG = clamp(uGratW.x / pxm, uGratW.y, uGratW.z);
    float qy = abs(fract(m.y / uGrat.y) - 0.5) * 2.0, qx = abs(fract(m.x / uGrat.y) - 0.5) * 2.0;
    float ey = 2.0 * pxy / uGrat.y, ex = 2.0 * pxx / uGrat.y;
    float onY = 1.0 - smoothstep(uGrat.z - ey, uGrat.z + ey, qy);
    float onX = 1.0 - smoothstep(uGrat.z - ex, uGrat.z + ex, qx);
    float grat = max(lineAA(gxd, wG) * onY, lineAA(gyd, wG) * onX) * uGrat.w;
    float eq = lineAA(abs(m.y) / pxy, clamp(uEqW.x / pxm, uEqW.y, uEqW.z)) * onX * uEqA;
    float ink = 1.0 - (1.0 - coast) * (1.0 - echo) * (1.0 - rules) * (1.0 - hatch) * (1.0 - grat) * (1.0 - eq);
    ink *= inMap;
    // graduated border: neatline, a band of alternating bars (every 10 degrees of longitude along the top and bottom,
    // every 10 degrees of LATITUDE up the sides, so the side bars grow toward the pole), an outer rule
    float B = uBorder;
    float o1 = lineAA(abs(outside) / pxm, 1.6);
    float o2 = lineAA(abs(outside - 0.45 * B) / pxm, 1.2);
    float o3 = lineAA(abs(outside - B) / pxm, 2.8);
    float sideBand = step(qo.y, qo.x);
    float along = mix(lonU, lat, sideBand);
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
    paper *= (1.0 - crease);
    return Eng(paper, ink, pd, mott);
  }
  // the inverse of a piece's placement: a map point now -> where it was printed (sphere rotation R^T, Mercator both ways)
  vec2 invMap(vec2 m, mat3 Rinv) {
    float lon = radians(m.x + uL);
    float la = 2.0 * atan(exp(radians(m.y))) - 1.5707963;
    vec3 p = vec3(cos(la) * cos(lon), cos(la) * sin(lon), sin(la));
    vec3 q = Rinv * p;
    float lon0 = degrees(atan(q.y, q.x));
    float lat0 = asin(clamp(q.z, -1.0, 1.0));
    return vec2(mod(lon0 - uL, 360.0), degrees(log(tan(0.78539816 + 0.5 * lat0))));
  }`;

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, SH = spec.sheet, PC = spec.piece;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  stage.scene.background = col(P.bg);
  const proj = V.makeProjection(SH.proj);
  const toWorld = proj.toWorld;
  const pxK = (2 * Math.tan(((spec.camera.fov ?? 28) * Math.PI) / 360)) / stage.height;
  const shadowTex = softRectTexture({ soft: spec.shadow.soft, radius: 0.06, size: 128 });
  const SOFT = 1 + 2 * spec.shadow.soft;
  const D = spec.shadow.dir;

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
    m.position.set(X + D[0] * h, 0.14, Z + D[1] * h);
    m.rotation.y = rot;
    const blur = 1 + spec.shadow.blurK * (h / Math.max(size, 1e-3));
    m.scale.set(blur * k, 1, blur * k);
    m.material.opacity = clamp(strength / (blur * blur), 0, 1);
    m.visible = m.material.opacity > 0.003;
  }

  // ---------------------------------------------------------------- desk
  function desk() {
    const g = new THREE.PlaneGeometry(2000, 1400); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, materials.desk);
    if (materials.desk.map) { materials.desk.map.repeat.set(6, 4.2); materials.desk.map.anisotropy = 8; }
    m.position.y = -0.4; m.name = "desk";
    stage.scene.add(m);
    return { mesh: m };
  }

  // ---------------------------------------------------------------- shared engraving uniforms
  const U = {
    uField: { value: null }, uPaperTex: { value: null },
    uW: { value: proj.W }, uBot: { value: proj.bot }, uTop: { value: proj.top }, uL: { value: proj.L },
    uHalfW: { value: proj.W / 2 }, uYc: { value: proj.yc },
    uPaper: { value: col(P.paper) }, uInk: { value: col(P.ink) },
    uCoast: { value: new THREE.Vector3(SH.coast.w, SH.coast.px[0], SH.coast.px[1]) },
    uEcho: { value: SH.echo.offsets.slice() }, uEchoA: { value: SH.echo.alpha.slice() }, uEchoK: { value: SH.echo.widthK.slice() },
    uEchoW: { value: new THREE.Vector3(SH.echo.w, SH.echo.px[0], SH.echo.px[1]) },
    uEchoEnd: { value: SH.echo.offsets[SH.echo.offsets.length - 1] + 0.6 },
    uRules: { value: new THREE.Vector2(SH.rules.spacing, SH.rules.alpha) },
    uRulesW: { value: new THREE.Vector3(SH.rules.w, SH.rules.px[0], SH.rules.px[1]) },
    uBare: { value: new THREE.Vector4(...SH.rules.bare) },
    uHatch: { value: new THREE.Vector2(SH.hatch.spacing, SH.hatch.alpha) },
    uHatchW: { value: new THREE.Vector3(SH.hatch.w, SH.hatch.px[0], SH.hatch.px[1]) },
    uHatchLod: { value: new THREE.Vector2(SH.hatch.lod[0], SH.hatch.lod[1]) },
    uHatchFlat: { value: new THREE.Vector2(SH.hatch.flat[0], SH.hatch.flat[1]) },
    uGrat: { value: new THREE.Vector4(SH.grat.lonEvery, SH.grat.dash, SH.grat.duty, SH.grat.alpha) },
    uGratLat: { value: SH.grat.latEvery },
    uGratW: { value: new THREE.Vector3(SH.grat.w, SH.grat.px[0], SH.grat.px[1]) },
    uEqW: { value: new THREE.Vector3(SH.equator.w, SH.equator.px[0], SH.equator.px[1]) }, uEqA: { value: SH.equator.alpha },
    uBorder: { value: SH.border },
    uGrain: { value: new THREE.Vector4(SH.grain.mottle, SH.grain.fine, SH.grain.mottleScale, SH.grain.fineScale) },
    uInkK: { value: new THREE.Vector2(SH.inkStrength, SH.grain.ink) },
    uCrease: { value: new THREE.Vector4(SH.creases.x[0] * proj.W, proj.bot + SH.creases.y[0] * proj.H, SH.creases.w, 0) },
    uCreaseK: { value: new THREE.Vector2(SH.creases.dark, SH.creases.light) },
  };
  const MAP_VARYING_VS = "#include <begin_vertex>\n{ vec4 wpM = modelMatrix * vec4(transformed, 1.0); vMap = vec2(wpM.x + uHalfW, -wpM.z + uYc); }";
  const UNLIT_VS = /* glsl */ `
    uniform float uHalfW; uniform float uYc; varying vec2 vMap;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vMap = vec2(wp.x + uHalfW, -wp.z + uYc);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`;

  // ---------------------------------------------------------------- the sheet + engraving shader + the hole
  const holeU = { uHole: { value: 0 } };
  function sheet({ piece, outline }) {
    const W = proj.W, H = proj.H, M = SH.margin;
    const F = V.bakeField(proj, { ...SH.field, angles: SH.angles, outline, piece: { ring: piece.ring, band: SH.field.pieceBand } });
    const n = F.w * F.h, half = new Uint16Array(n * 4);
    for (let i = 0; i < n; i++) {
      half[i * 4] = THREE.DataUtils.toHalfFloat(F.dist[i * 2]);
      half[i * 4 + 1] = THREE.DataUtils.toHalfFloat(F.dist[i * 2 + 1]);
      half[i * 4 + 2] = THREE.DataUtils.toHalfFloat(F.angle[i]);
      half[i * 4 + 3] = 0;
    }
    const field = new THREE.DataTexture(half, F.w, F.h, THREE.RGBAFormat, THREE.HalfFloatType);
    field.minFilter = THREE.LinearFilter; field.magFilter = THREE.LinearFilter; field.generateMipmaps = false;
    field.wrapS = THREE.RepeatWrapping; field.wrapT = THREE.ClampToEdgeWrapping; field.colorSpace = THREE.NoColorSpace;
    field.needsUpdate = true;
    // paper: R = mottling (low frequency), G = fine grain, B = foxing; all tile
    const pc = paintPixels(256, (u, v) => [
      fbm2(u * 5, v * 5, { seed: 11, octaves: 4, period: 5 }),
      0.5 * fbm2(u * 48, v * 48, { seed: 23, octaves: 2, period: 48 }) + 0.5 * fbm2(u * 96, v * 96, { seed: 29, octaves: 1, period: 96 }),
      fbm2(u * 9, v * 9, { seed: 37, octaves: 3, period: 9 }),
    ]);
    const paperTex = canvasTexture(pc, { srgb: false, anisotropy: 4 });
    U.uField.value = field; U.uPaperTex.value = paperTex;
    uploadTexture(stage, field, paperTex);

    const Ws = W + 2 * M, Hs = H + 2 * M;
    const g = new THREE.PlaneGeometry(Ws, Hs, Math.round(Ws / 1.5), Math.round(Hs / 1.5));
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
      Object.assign(sh.uniforms, U, holeU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uHalfW; uniform float uYc; varying vec2 vMap;")
        .replace("#include <begin_vertex>", MAP_VARYING_VS);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + ENGRAVE_HEAD + "\nuniform float uHole;")
        .replace("#include <map_fragment>", /* glsl */ `
          {
            Eng e = engrave(vMap);
            diffuseColor.rgb = mix(e.paper, uInk, e.ink);
            if (uHole > 0.5 && e.pd < 0.0) discard;
          }`);
    };
    mat.customProgramCacheKey = () => "cutout-sheet-1";
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = "sheet";
    stage.scene.add(mesh);
    // the sheet's soft shadow on the desk
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat(softRectTexture({ soft: 0.08, radius: 0.01, size: 256 })));
    sh.scale.set(Ws * 1.16, 1, Hs * 1.26);
    sh.position.set(2.0, -0.38, 2.6);
    sh.material.opacity = 0.75; sh.renderOrder = 0; sh.name = "sheetShadow";
    stage.scene.add(sh);
    // the hole's floor (the desk seen through the cut), with a stylised inner shadow along the north-west rim
    const HO = PC.hole, b = piece.box, pad = 3;
    const floorMat = new THREE.ShaderMaterial({
      uniforms: {
        ...U, uDark: { value: HO.dark }, uSoft: { value: HO.soft },
        uToLight: { value: new THREE.Vector2(-HO.offset * 0.7071, HO.offset * 0.7071) },
        uWoodA: { value: col(HO.woodA) }, uWoodB: { value: col(HO.woodB) },
      },
      vertexShader: UNLIT_VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D uField; uniform sampler2D uPaperTex; uniform float uW; uniform float uBot; uniform float uTop;
        uniform float uDark; uniform float uSoft; uniform vec2 uToLight; uniform vec3 uWoodA; uniform vec3 uWoodB;
        varying vec2 vMap;
        vec4 fieldAt(vec2 m) { return texture2D(uField, vec2(m.x / uW, (m.y - uBot) / (uTop - uBot))); }
        void main() {
          float pd = fieldAt(vMap).g;
          float pd2 = fieldAt(vMap + uToLight).g;
          float sh = smoothstep(-uSoft, uSoft, pd2) * uDark;
          // the walnut desk seen through the cut: long east-west grain streaks from the stretched paper noise
          float g1 = texture2D(uPaperTex, vec2(vMap.x / 70.0, vMap.y / 3.2)).r;
          float g2 = texture2D(uPaperTex, vec2(vMap.x / 26.0 + 0.3, vMap.y / 1.1)).g;
          float grain = clamp(0.6 * g1 + 0.4 * g2, 0.0, 1.0);
          vec3 wood = mix(uWoodA, uWoodB, smoothstep(0.32, 0.72, grain));
          if (pd > 0.25) discard;
          gl_FragColor = vec4(wood * (1.0 - sh), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(b.x1 - b.x0 + 2 * pad, b.y1 - b.y0 + 2 * pad).rotateX(-Math.PI / 2), floorMat);
    const [fx, fz] = toWorld((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    floor.position.set(fx, -0.36, fz); floor.name = "holeFloor"; floor.visible = false;
    stage.scene.add(floor);
    return {
      mesh, field: F, proj, floor,
      setHole(on) { holeU.uHole.value = on ? 1 : 0; floor.visible = !!on; },
    };
  }

  // ---------------------------------------------------------------- paper pieces (the cut piece and its copies)
  function pieceTopMaterial() {
    const own = {
      uRinv: { value: new THREE.Matrix3() }, uTealK: { value: 0 }, uTeal: { value: col(P.teal) },
      uScaleC: { value: new THREE.Vector3(0, 0, 1) }, uRimPx: { value: PC.rim.px }, uRimK: { value: 0 },
    };
    // same roughness as the sheet: at rest the piece must look exactly like the paper it was cut from
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0, transparent: true, depthWrite: true });
    mat.name = "pieceTop";
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, own);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uHalfW; uniform float uYc; varying vec2 vMap;")
        .replace("#include <begin_vertex>", MAP_VARYING_VS);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + ENGRAVE_HEAD + "\nuniform mat3 uRinv; uniform float uTealK; uniform vec3 uTeal; uniform vec3 uScaleC; uniform float uRimPx; uniform float uRimK;")
        .replace("#include <map_fragment>", /* glsl */ `
          {
            vec2 mm = uScaleC.xy + (vMap - uScaleC.xy) / uScaleC.z;
            vec2 m0 = invMap(mm, uRinv);
            Eng e = engrave(m0);
            vec3 tealPaper = uTeal * (1.0 + (e.mott - 0.5) * 0.14);
            vec3 base = mix(e.paper, tealPaper, uTealK);
            float px0 = max(0.7071 * length(fwidth(m0)), 1e-6);
            // a firm ink rim just inside the cut (about 2 px whatever the piece's size on screen)
            float rim = (1.0 - smoothstep(-uRimPx * px0 - px0, -uRimPx * px0, e.pd)) ;
            float inkAll = max(e.ink, (1.0 - rim) * uRimK);
            diffuseColor.rgb = mix(base, uInk, inkAll);
            diffuseColor.a = 1.0 - smoothstep(-0.6 * px0, 0.6 * px0, e.pd);
            if (diffuseColor.a < 0.004) discard;
          }`);
    };
    mat.customProgramCacheKey = () => "cutout-piece-1";
    return { mat, own };
  }
  function pieceShadowMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uField: U.uField, uW: U.uW, uBot: U.uBot, uTop: U.uTop, uL: U.uL, uHalfW: U.uHalfW, uYc: U.uYc,
        uRinv: { value: new THREE.Matrix3() }, uOff: { value: new THREE.Vector2() }, uBlur: { value: 0.5 },
        uStrength: { value: 0 }, uK: { value: 1 }, uColor: { value: col(P.shadow) }, uScaleC: { value: new THREE.Vector3(0, 0, 1) },
      },
      vertexShader: UNLIT_VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D uField; uniform float uW; uniform float uBot; uniform float uTop; uniform float uL;
        uniform mat3 uRinv; uniform vec2 uOff; uniform float uBlur; uniform float uStrength; uniform float uK; uniform vec3 uColor;
        uniform vec3 uScaleC;
        varying vec2 vMap;
        vec2 invMap(vec2 m, mat3 Rinv) {
          float lon = radians(m.x + uL);
          float la = 2.0 * atan(exp(radians(m.y))) - 1.5707963;
          vec3 p = vec3(cos(la) * cos(lon), cos(la) * sin(lon), sin(la));
          vec3 q = Rinv * p;
          float lon0 = degrees(atan(q.y, q.x));
          float lat0 = asin(clamp(q.z, -1.0, 1.0));
          return vec2(mod(lon0 - uL, 360.0), degrees(log(tan(0.78539816 + 0.5 * lat0))));
        }
        void main() {
          vec2 mm = uScaleC.xy + (vMap - uOff - uScaleC.xy) / uScaleC.z;
          vec2 m0 = invMap(mm, uRinv);
          float pd = texture2D(uField, vec2(m0.x / uW, (m0.y - uBot) / (uTop - uBot))).g * uK;
          float a = uStrength * (1.0 - smoothstep(-uBlur, uBlur, pd));
          if (a < 0.003) discard;
          gl_FragColor = vec4(uColor, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false,
    });
  }
  const setRinv = (m3, R) => m3.set(R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]); // R^T, row-major args
  const wallMat = new THREE.MeshStandardMaterial({ color: col(P.paperEdge).multiplyScalar(PC.edgeShade), roughness: 0.95, metalness: 0 });
  /** side walls of a piece: a vertical band along the ring, from 0 to `thick` (local y), positions relative to `c` */
  function wallGeometry(n) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((n + 1) * 2 * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array((n + 1) * 2 * 3), 3));
    const idx = [];
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    g.setIndex(idx);
    return g;
  }
  function writeWall(g, ring, c, thick) {
    const pos = g.attributes.position.array, nor = g.attributes.normal.array, n = ring.length;
    const area = V.polyArea(ring), sgn = area > 0 ? 1 : -1; // outward normal side
    for (let i = 0; i <= n; i++) {
      const p = ring[i % n], a = ring[(i - 1 + n) % n], b = ring[(i + 1) % n];
      const [X, Z] = toWorld(p[0], p[1]);
      const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
      // outward normal in map space (ty, -tx) for a counter-clockwise ring; world z = -y
      const nx = (sgn * ty) / l, ny = (-sgn * tx) / l;
      const k = i * 6;
      pos[k] = X - c[0]; pos[k + 1] = 0; pos[k + 2] = Z - c[1];
      pos[k + 3] = X - c[0]; pos[k + 4] = thick; pos[k + 5] = Z - c[1];
      nor[k] = nx; nor[k + 1] = 0; nor[k + 2] = -ny; nor[k + 3] = nx; nor[k + 4] = 0; nor[k + 5] = -ny;
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
    g.computeBoundingSphere();
  }
  /**
   * one paper piece: top (inverse-mapped engraving), shadow, walls.
   *   set({ R, ring, h, teal, k, visible, shadow }) — R: 9 numbers (pieceMatrix); ring: its re-projected outline (map);
   *   h: height of its underside above the sheet; k: drop scale about the centre.
   */
  function paperPiece(nRing, name) {
    const { mat, own } = pieceTopMaterial();
    const top = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
    top.renderOrder = 5; top.name = name + "-top";
    const smat = pieceShadowMaterial();
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), smat);
    sh.renderOrder = 4; sh.name = name + "-shadow";
    const wg = wallGeometry(nRing);
    const wall = new THREE.Mesh(wg, wallMat);
    wall.name = name + "-wall"; wall.frustumCulled = false;
    stage.scene.add(top, sh, wall);
    let lastRing = null;
    return {
      top, sh, wall,
      set({ R, ring, h, teal = 1, k = 1, visible = true, shadow = PC.shadow, rim = null }) {
        top.visible = sh.visible = wall.visible = visible;
        if (!visible) return;
        const b = V.polyBox(ring), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, pad = 2.5;
        const bw = (b.x1 - b.x0) * k + 2 * pad, bh = (b.y1 - b.y0) * k + 2 * pad;
        const [X, Z] = toWorld(cx, cy);
        setRinv(own.uRinv.value, R);
        own.uTealK.value = teal * PC.teal;
        own.uRimK.value = clamp(rim ?? teal, 0, 1) * PC.rim.k;
        own.uScaleC.value.set(cx, cy, k);
        top.position.set(X, h + PC.thick, Z);
        top.scale.set(bw, 1, bh);
        // walls
        if (ring !== lastRing) { writeWall(wg, ring, [X, Z], PC.thick); lastRing = ring; }
        wall.position.set(X, h, Z);
        wall.scale.set(k, 1, k);
        // shadow: offset by height (light from the north-west), softer and weaker as it rises
        const hh = h + PC.thick, blur = 0.3 + 0.16 * hh;
        const u = sh.material.uniforms;
        setRinv(u.uRinv.value, R);
        u.uOff.value.set(D[0] * hh, -D[1] * hh);
        u.uBlur.value = blur; u.uK.value = 1;
        // no shadow while it still lies flush in its hole (it must look like the uncut paper)
        u.uStrength.value = (shadow * smoothstep(0.05, 0.3, hh)) / (1 + 0.025 * hh);
        sh.visible = u.uStrength.value > 0.003;
        u.uScaleC.value.set(cx, cy, k);
        const [SX, SZ] = toWorld(cx + D[0] * hh, cy - D[1] * hh);
        sh.position.set(SX, 0.12, SZ);
        sh.scale.set(bw + 2 * blur + 2, 1, bh + 2 * blur + 2);
      },
    };
  }
  /** piece(piece) -> { set(state) } the cut piece */
  function piece(pc) { return paperPiece(pc.ring.length, "piece"); }
  /** copies(items from V.copiesPlan) -> { update(t) }: each lands at its `land` time (falls, slaps, settles) */
  function copies(items) {
    const Q = PC.copy;
    const list = items.map((it, i) => ({ it, p: paperPiece(it.ring.length, "copy" + i) }));
    return {
      list,
      update(t) {
        for (const { it, p } of list) {
          const t0 = it.land - Q.fall;
          if (t < t0) { p.set({ visible: false }); continue; }
          let h, k;
          if (t < it.land) { const u = (t - t0) / Q.fall; h = Q.h0 * (1 - u * u); k = 1 + (Q.scale0 - 1) * (1 - u); }
          else {
            const v = t - it.land;
            h = Math.exp(-v / 0.05) * Math.abs(Math.sin(v * 38)) * 0.6 * (v < Q.settle ? 1 : 0);
            k = 1 + 0.02 * Math.exp(-v / 0.04);
          }
          p.set({ R: it.R, ring: it.ring, h: PC.rest + h, teal: 1, k });
        }
      },
    };
  }

  // ---------------------------------------------------------------- the scissors
  function scissorTexture(upper) {
    const c = newCanvas(1024, 512), x = c.getContext("2d");
    drawScissorHalf(x, upper, { paper: P.white, ink: P.ink });
    const t = canvasTexture(c, { anisotropy: 8 }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }
  function scissors() {
    const Q = spec.scissors, S = Q.length;
    const halves = [true, false].map((upper) => {
      const tex = scissorTexture(upper);
      const stex = canvasTexture(scissorShadowCanvas(upper), { anisotropy: 4 }); stex.wrapS = stex.wrapT = THREE.ClampToEdgeWrapping;
      const geo = new THREE.PlaneGeometry(S, S / 2).rotateX(-Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: Q.alphaTest, transparent: true, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat); mesh.position.x = ((512 - 400) / 1024) * S; mesh.renderOrder = 6;
      const grp = new THREE.Group(); grp.add(mesh); grp.name = upper ? "scissorsA" : "scissorsB";
      const smesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: stex, color: col(P.shadow), transparent: true, depthWrite: false, opacity: 0 }));
      smesh.position.x = mesh.position.x; smesh.renderOrder = 4;
      const sgrp = new THREE.Group(); sgrp.add(smesh);
      stage.scene.add(grp, sgrp);
      return { upper, grp, mesh, sgrp, smesh };
    });
    return {
      halves,
      /** set({ x, y (pivot, map), dir (radians, map: 0 = east, ccw), open (0..1), h, k, visible }) */
      set({ x, y, dir, open, h, k = 1, visible }) {
        for (const H of halves) {
          H.grp.visible = H.sgrp.visible = visible;
          if (!visible) continue;
          const a = dir + (H.upper ? 1 : -1) * 0.5 * Q.open * open;
          const [X, Z] = toWorld(x, y);
          H.grp.position.set(X, h + (H.upper ? 0.08 : 0), Z);
          H.grp.rotation.set(0, a, 0);
          H.grp.scale.setScalar(k);
          const hh = h + 0.1;
          H.sgrp.position.set(X + D[0] * hh, 0.15, Z + D[1] * hh);
          H.sgrp.rotation.set(0, a, 0);
          const blur = 1 + spec.shadow.blurK * (hh / S) * 2;
          H.sgrp.scale.setScalar(k * blur);
          H.smesh.material.opacity = clamp(Q.shadow / (blur * blur), 0, 1);
        }
      },
    };
  }

  // ---------------------------------------------------------------- ribbons: the cut line and the felt pen
  function ribbonMaterial({ hw, hwPx, dash = 1, duty = 1, color, alpha = 1, streak = 0 }) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uHW: { value: hw }, uHWpx: { value: hwPx }, uPxK: { value: pxK },
        uProg: { value: 0 }, uStart: { value: -1 }, uDash: { value: dash }, uDuty: { value: duty },
        uColor: { value: col(color) }, uAlpha: { value: alpha }, uStreak: { value: streak },
      },
      vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
  }
  /** cutLine(cut) -> { update(s, visible) }: behind the scissors the firm coast becomes a bold dashed cut line (a paper
   *  band blanks the solid coast, ink dashes are laid on it), revealed by arc length */
  function cutLine(cut) {
    const Q = spec.cut;
    const pts = cut.pts.map((p, i) => ({ x: p[0], y: p[1], s: cut.cum[i] }));
    const geo = ribbonGeometry([pts], toWorld, Q.lift);
    const base = ribbonMaterial({ hw: 0.0, hwPx: Q.basePx, color: P.paper, alpha: 1 });
    const dash = ribbonMaterial({ hw: 0.0, hwPx: Q.hwPx, dash: Q.dash, duty: Q.duty, color: P.ink, alpha: 1 });
    const m1 = new THREE.Mesh(geo, base), m2 = new THREE.Mesh(geo, dash);
    m1.renderOrder = 3; m2.renderOrder = 3.5; m1.name = "cutBase"; m2.name = "cutDash"; m1.frustumCulled = m2.frustumCulled = false;
    stage.scene.add(m1, m2);
    return {
      meshes: [m1, m2],
      update(s, visible = true) {
        base.uniforms.uProg.value = dash.uniforms.uProg.value = s;
        m1.visible = m2.visible = visible && s > 0.001;
      },
    };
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
          it.mat.uniforms.uProg.value = ease.inOutSine(u) * it.st.length;
          it.mesh.visible = u > 0;
        }
      },
    };
  }

  // ---------------------------------------------------------------- engraved compass rose (printed on the sheet)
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

  // ---------------------------------------------------------------- teal tape strips
  function stripCanvas(text, { italic = false, seed = 1 } = {}) {
    const R = rng(seed), fontPx = 44, padX = 28, H = 76;
    const font = `${italic ? "italic " : ""}700 ${fontPx}px ${spec.fonts.type}`;
    const probe = newCanvas(8, 8).getContext("2d"); probe.font = font; probe.letterSpacing = "5px";
    const tw = Math.ceil(probe.measureText(text).width), W = tw + 2 * padX + 10;
    const c = newCanvas(W, H + 12), x = c.getContext("2d");
    const pts = tornRect(R, W - 12, H, { tear: 7, teeth: 7, tornX: true });
    polyPath(x, pts, 6, 6);
    x.fillStyle = P.tealLight; x.fill();
    x.save(); x.clip();
    for (let k = 0; k < 9; k++) { x.fillStyle = `rgba(220,255,245,${0.05 + 0.05 * R.next()})`; x.fillRect(0, 6 + R.range(0, H), W, R.range(1, 4)); }
    x.restore();
    x.font = font; x.letterSpacing = "5px"; x.fillStyle = P.black; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(text, W / 2 + 2.5, 6 + H / 2 + 2);
    return c;
  }
  /** strips(list: [{ text, x, y, h, rot, t, italic, anchor }]) -> { update(t, grow) } */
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
      /** update(t, grow = (i, t) => 1): a size factor with the frame (strips are sized for the wide); a strip scales
       *  about the end that touches the place it labels (anchor "left" / "right", else its centre) */
      update(t, grow = () => 1) {
        items.forEach((it, i) => {
          const u = clamp((t - it.s.t) / Q.drop, 0, 1);
          if (u <= 0) { it.mesh.visible = false; it.sh.visible = false; return; }
          it.mesh.visible = true;
          const e = ease.outCubic(u), g = grow(i, t);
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
  const PAPERS = { black: [P.black, P.white], white: [P.white, P.black], accent: [P.tealLight, P.black] };
  function squareCanvas(row, seed) {
    const R = rng(seed), N = 192, c = newCanvas(N, N), x = c.getContext("2d");
    const [bg, fg] = PAPERS[row.paper] ?? PAPERS.white;
    const j = () => R.range(-7, 5);
    const quad = [[8 + j(), 8 + j()], [N - 8 - j(), 8 + j()], [N - 8 - j(), N - 8 - j()], [8 + j(), N - 8 - j()]];
    polyPath(x, quad);
    x.fillStyle = bg; x.fill();
    if (row.paper === "white") { x.strokeStyle = "rgba(60,50,40,0.22)"; x.lineWidth = 2; x.stroke(); }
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
          it.mesh.position.set(X, 1.2 + h, Z);
          it.mesh.rotation.set(r.rot3[0], rot, r.rot3[1], "YXZ");
          it.mesh.scale.set(k * r.size, 1, k * r.size);
          placeShadow(it.sh, r.x, r.y, h + 1.2, rot, Q.shadow, r.size, k * r.size);
        }
      },
    };
  }

  // ---------------------------------------------------------------- caption card (overlay)
  /** caption(plans: [{ text, start, times, fig }]) -> { show(t) } — always exactly one card with one (typing) line */
  function caption(plans) {
    const C = spec.caption;
    const pad = C.pad, Wc = C.w + 2 * pad, Hc = C.h + 2 * pad;
    const R = rng(18701);
    const card = tornRect(R, C.w, C.h, { tear: 7, teeth: 8, tornX: true, tornY: false });
    const tag = tornRect(R, C.tagW, C.tagH, { tear: 4, teeth: 4, tornX: true });
    const fibres = Array.from({ length: 70 }, () => [R.range(8, C.w - 8), R.range(6, C.h - 6), R.range(3, 14), R.range(-0.6, 0.6), R.range(0.03, 0.07)]);
    const probe = newCanvas(8, 8).getContext("2d");
    let fontPx = C.cap;
    probe.font = `${C.weight} ${fontPx}px ${spec.fonts.card}`;
    const widest = Math.max(...plans.map((p) => probe.measureText(p.text).width));
    const room = C.w - 2 * 30;
    if (widest > room) fontPx = Math.floor((fontPx * room) / widest);
    const mesh = screenCanvas(stage, Wc, Hc, (x, w, h, st) => {
      x.save();
      x.translate(pad + C.w / 2, pad + C.h / 2); x.rotate((C.rot * Math.PI) / 180); x.translate(-C.w / 2, -C.h / 2);
      x.save();
      x.shadowColor = "rgba(24,14,6,0.45)"; x.shadowBlur = 16; x.shadowOffsetX = 8; x.shadowOffsetY = 11;
      polyPath(x, card); x.fillStyle = P.card; x.fill();
      x.restore();
      x.save(); polyPath(x, card); x.clip();
      for (const [fx, fy, l, a, al] of fibres) { x.strokeStyle = `rgba(110,90,60,${al})`; x.lineWidth = 1; x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + l * Math.cos(a), fy + l * Math.sin(a)); x.stroke(); }
      const g = x.createLinearGradient(0, 0, 0, C.h); g.addColorStop(0, "rgba(255,255,255,0.0)"); g.addColorStop(1, "rgba(120,100,70,0.06)");
      x.fillStyle = g; x.fillRect(0, 0, C.w, C.h);
      x.restore();
      // FIG tag: teal tape over the top-left corner
      x.save();
      x.translate(18, -14); x.rotate(-0.05);
      x.shadowColor = "rgba(24,14,6,0.3)"; x.shadowBlur = 5; x.shadowOffsetX = 2; x.shadowOffsetY = 3;
      polyPath(x, tag); x.fillStyle = P.tealLight; x.fill();
      x.shadowColor = "transparent";
      x.font = `700 ${C.tagCap}px ${spec.fonts.type}`; x.letterSpacing = "2px"; x.fillStyle = P.black; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(st.fig, C.tagW / 2 + 1, C.tagH / 2 + 1);
      x.restore();
      x.font = `${C.weight} ${fontPx}px ${spec.fonts.card}`; x.letterSpacing = "0px";
      x.fillStyle = C.color; x.textAlign = "left"; x.textBaseline = "alphabetic";
      x.fillText(st.text, 30, C.h * 0.5 + fontPx * 0.36 + 8);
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

  const props = { desk, sheet, piece, copies, scissors, cutLine, pen, engraving, strips, squares, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    proj, helpers: { scissorPaths, drawScissorHalf, ribbonGeometry, tornRect }, plan: V, motion: V,
  };
}
