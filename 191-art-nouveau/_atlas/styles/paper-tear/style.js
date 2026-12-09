// styles/paper-tear/style.js — "Paper tear": an engraved paper chart torn away in strips to show a glowing charcoal map
// of the same place beneath. The look lives in spec.js; WHERE things are and WHEN they tear, wake and light comes from
// tear-plan.js (THREE-free, shared with the SCORE). This file turns plans into pictures:
//   - slab(field):       the under-map: a charcoal plane, land a shade lighter, the same coastline as a faint outline;
//                        lit and shadowed (the torn paper's shadow falls on it); outside the sheet it wakes late.
//   - glow(paths, look): ONE instanced screen-space ribbon mesh per family: exact pixel widths, a bright core and a
//                        gaussian halo, per-VERTEX switch-on times (light follows the rip; drawn routes grow; boxes light).
//   - nodes(list):       small dark node blocks (real shadows) whose top outline glows (dim grey once exposed, blue when lit).
//   - underLabels(list): small heavy condensed caps printed on the slab, fading in when their place wakes.
//   - paper(o):          the chart as four band meshes (one per strip + the island). Each band is a column grid between
//                        two tear lines; its vertex shader bends the part behind the moving fold round a cylinder and lays
//                        it back over itself (closed form), then lifts it off; its fragment shader draws the whole
//                        engraving (coast field + print canvas), the felt-pen dashed line, the carved teeth and the white
//                        fibre band of every torn edge, the old deckled sheet edge, and the pale underside (print showing
//                        through, mirrored). A matching depth material gives the curling strips real shadows.
//   - squares(rows):     cut-out "ransom note" letter squares that slap down (real shadows).
//   - caption(plans):    the torn paper caption card with a blue FIG tag (overlay, exact pixels), its line typed on.
// Props never animate themselves: the scene calls update(t) from renderAt.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { clamp, rng } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { uploadTexture, canvasTexture, newCanvas, paintPixels } from "../../kit/textures.js";
import { fbm2 } from "../../kit/noise.js";
import { typedCount } from "../../kit/choreo.js";
import * as TP from "./tear-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (c) => new THREE.Color(c);
const MAXBLEND = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

/** a jagged (torn) polygon around a w x h rectangle (caption card, FIG tag) — from collage-atlas */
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

// ================================================================================================ glow ribbons
const GLOW_VS = /* glsl */ `
attribute vec3 iA; attribute vec3 iB; attribute vec2 iT;
uniform vec2 uRes; uniform float uExt; uniform float uBias;
varying vec2 vP; varying vec2 vA; varying vec2 vB; varying vec2 vT;
void main() {
  vec4 a = modelViewMatrix * vec4(iA, 1.0);
  vec4 b = modelViewMatrix * vec4(iB, 1.0);
  a.xyz += normalize(-a.xyz) * uBias; b.xyz += normalize(-b.xyz) * uBias;
  vec4 ca = projectionMatrix * a; vec4 cb = projectionMatrix * b;
  vec2 hr = uRes * 0.5;
  vec2 sa = ca.xy / ca.w * hr; vec2 sb = cb.xy / cb.w * hr;
  vec2 d = sb - sa; float L = length(d);
  vec2 dir = L > 1e-4 ? d / L : vec2(1.0, 0.0);
  vec2 nr = vec2(-dir.y, dir.x);
  vec2 p = (position.x < 0.5 ? sa - dir * uExt : sb + dir * uExt) + nr * position.y * uExt;
  vec4 c = position.x < 0.5 ? ca : cb;
  gl_Position = vec4(p / hr * c.w, c.z, c.w);
  vP = p; vA = sa; vB = sb; vT = iT;
}`;
const GLOW_FS = /* glsl */ `
uniform vec3 uColor; uniform vec3 uCoreCol; uniform float uTime; uniform float uLevel;
uniform float uCore; uniform float uHalo; uniform float uCoreGain; uniform float uHaloGain;
uniform float uRamp; uniform float uFlash; uniform float uFlashLen;
varying vec2 vP; varying vec2 vA; varying vec2 vB; varying vec2 vT;
void main() {
  vec2 ab = vB - vA; float L2 = dot(ab, ab);
  float hRaw = L2 > 1e-6 ? dot(vP - vA, ab) / L2 : 0.0;
  float h = clamp(hRaw, 0.0, 1.0);
  float on = mix(vT.x, vT.y, h);
  float age = uTime - on;
  float d = length(vP - (vA + ab * h));
  float core = clamp(uCore * 0.5 + 0.5 - d, 0.0, 1.0);
  float halo = uHalo > 0.0 ? exp(-(d * d) / (uHalo * uHalo)) : 0.0;
  float lit = clamp(age / uRamp, 0.0, 1.0);
  float fx = age / uFlashLen;
  float flash = exp(-fx * fx) * uFlash * step(0.0, age);
  vec3 rgb = (uCoreCol * core * uCoreGain + uColor * halo * uHaloGain) * lit * uLevel
           + vec3(0.85, 0.96, 1.0) * flash * (core + halo * 0.3) * uLevel;
  if (age <= 0.0 || max(rgb.r, max(rgb.g, rgb.b)) < 0.0008) discard;
  gl_FragColor = vec4(rgb, 1.0);
}`;

// ================================================================================================ paper band shader
const PEEL_HEAD = /* glsl */ `
attribute vec2 aSheet;
uniform vec4 uPeel;      // active, dir, fold (u units), lift-off progress
uniform vec3 uLiftVec;   // world translation at full lift-off
uniform vec3 uCurl;      // R, bend angle, drift of the tail toward the camera per unit of tail
uniform vec3 uSheetGeo;  // h0, W/2, H/2
varying vec2 vSheet;
void peelAt(vec2 s, out vec3 P, out vec3 N) {
  float dir = uPeel.y;
  float u = dir * s.x;
  float d = (uPeel.z - u) * uPeel.x;
  float R = uCurl.x, th = uCurl.y;
  float dd = max(d, 0.0);
  float phi = min(dd / R, th);
  float e = max(dd - R * th, 0.0);
  float du = -R * sin(phi) - e * cos(th);
  float w = R * (1.0 - cos(phi)) + e * sin(th);
  float uP = d > 0.0 ? uPeel.z + du : u;
  P = vec3(dir * uP - uSheetGeo.y, uSheetGeo.x + w, -(s.y - uSheetGeo.z) + e * uCurl.z);
  N = vec3(dir * sin(phi), cos(phi), 0.0);
  P += uLiftVec * uPeel.w;
}`;

const PAPER_HEAD = /* glsl */ `
uniform sampler2D uDist; uniform sampler2D uAng; uniform sampler2D uPaperTex; uniform sampler2D uPrint; uniform sampler2D uLines;
uniform vec2 uFieldMin; uniform vec2 uFieldSize; uniform vec2 uSheetWH; uniform vec2 uLinesX; uniform vec4 uLineY0;
uniform vec3 uPaper; uniform vec3 uPaperBack; uniform vec3 uFibre; uniform vec3 uAged; uniform vec3 uInk; uniform vec3 uPenCol;
uniform vec3 uCoast; uniform float uEcho[6]; uniform float uEchoA[6]; uniform float uEchoK[6]; uniform vec3 uEchoW; uniform float uEchoEnd;
uniform vec2 uRules; uniform vec3 uRulesW; uniform vec2 uHatch; uniform vec3 uHatchW; uniform vec2 uHatchLod;
uniform vec4 uGrat; uniform vec3 uGratW; uniform vec2 uBorder; uniform vec4 uGrain; uniform vec2 uInkK; uniform vec4 uCrease; uniform vec2 uCreaseK;
uniform vec4 uPen; uniform vec4 uPen2;
uniform float uTearDir[3]; uniform float uTearFold[3]; uniform vec2 uFib; uniform vec4 uTeeth; uniform vec2 uAgedP; uniform float uTearSoft; uniform float uShow;
uniform float uBandLo; uniform float uBandHi;
varying vec2 vSheet;
float lineAA(float distPx, float wPx) {
  float w = max(wPx, 1.0);
  return (1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.5, distPx)) * min(wPx, 1.0);
}
float hsh(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float vn(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hsh(i), hsh(i + 1.0), f); }
float lineRaw(float row, float x) { return texture2D(uLines, vec2((x - uLinesX.x) * uLinesX.y, (row + 0.5) / 4.0)).r; }
float lineY(float k, float x) {
  float kk = clamp(k, 0.0, 2.0);
  float y0 = kk < 0.5 ? uLineY0.x : (kk < 1.5 ? uLineY0.y : uLineY0.z);
  return lineRaw(kk, x) + y0;
}
float tornAt(float k, float x) {
  float kk = clamp(k, 0.0, 2.0);
  float dir = kk < 0.5 ? uTearDir[0] : (kk < 1.5 ? uTearDir[1] : uTearDir[2]);
  float fold = kk < 0.5 ? uTearFold[0] : (kk < 1.5 ? uTearFold[1] : uTearFold[2]);
  return 1.0 - smoothstep(fold - uTearSoft, fold, dir * x);
}
float teethF(float x, float s) {
  return uTeeth.x + uTeeth.y * vn(x * 3.1 + s * 17.3) + uTeeth.z * pow(vn(x * 9.7 + s * 31.1), 2.0) + uTeeth.w * pow(vn(x * 26.0 + s * 7.7), 3.0);
}
float agedCut(float e, float along, float s, float pxm) {
  float th = uAgedP.y * (0.35 + 0.65 * vn(along * 2.3 + s * 13.0)) * (0.6 + 0.4 * vn(along * 11.0 + s * 3.0));
  return 1.0 - smoothstep(th - pxm * 0.6, th + pxm * 0.6, e);
}`;

const PAPER_FRAG = /* glsl */ `
{
  vec2 m = vSheet;
  vec2 fw = fwidth(m);
  float pxm = max(0.7071 * length(fw), 1e-6);
  float pxx = max(fw.x, 1e-6), pxy = max(fw.y, 1e-6);
  vec2 fuv = (m - uFieldMin) / uFieldSize;
  float d = texture2D(uDist, fuv).r;
  float ang = texture2D(uAng, fuv).r * 3.14159265;
  float mott = texture2D(uPaperTex, m / uGrain.z).r;
  float fine = texture2D(uPaperTex, m / uGrain.w).g;
  float foxN = texture2D(uPaperTex, m / 27.0 + vec2(0.37, 0.11)).b;
  vec3 paper = uPaper * (1.0 + (mott - 0.5) * 2.0 * uGrain.x + (fine - 0.5) * 2.0 * uGrain.y);
  paper *= mix(vec3(1.0), vec3(0.93, 0.88, 0.8), smoothstep(0.66, 0.8, foxN) * 0.55);
  // inside the neatline
  vec2 qo = vec2(max(uBorder.x - m.x, m.x - (uSheetWH.x - uBorder.x)), max(uBorder.x - m.y, m.y - (uSheetWH.y - uBorder.x)));
  float outside = max(qo.x, qo.y);
  float inMap = 1.0 - smoothstep(-0.5 * pxm, 0.5 * pxm, outside);
  // the print canvas: ink (black) and white fills that clear the engraving under them (town blocks)
  vec4 pr = texture2D(uPrint, m / uSheetWH);
  float inkP = pr.a * (1.0 - pr.r);
  float clearP = clamp(pr.a * pr.r * 1.3, 0.0, 1.0);
  // coastline + waterline echoes
  float coast = lineAA(abs(d) / pxm, clamp(uCoast.x / pxm, uCoast.y, uCoast.z));
  float wE = clamp(uEchoW.x / pxm, uEchoW.y, uEchoW.z);
  float echo = 0.0;
  for (int i = 0; i < 6; i++) echo = max(echo, lineAA(abs(d - uEcho[i]) / pxm, wE * uEchoK[i]) * uEchoA[i]);
  // ruled sea (in-between rules fade in at close range)
  float spx = uRules.x / pxy;
  float rW = clamp(uRulesW.x / pxy, uRulesW.y, uRulesW.z);
  float rd = abs(fract(m.y / uRules.x + 0.5) - 0.5) * uRules.x / pxy;
  float rd2 = abs(fract(m.y / uRules.x) - 0.5) * uRules.x / pxy;
  float rl = max(lineAA(rd, rW), lineAA(rd2, rW) * 0.8 * smoothstep(17.0, 30.0, spx));
  float rules = rl * uRules.y * smoothstep(uEchoEnd, uEchoEnd + 1.4, d);
  // land hatching, swelling toward the coast
  float hv = m.x * cos(ang) + m.y * sin(ang);
  float hpx = max(fwidth(hv), 1e-6);
  float hd = abs(fract(hv / uHatch.x + 0.5) - 0.5) * uHatch.x / hpx;
  float hd2 = abs(fract(hv / uHatch.x) - 0.5) * uHatch.x / hpx;
  float swell = 1.0 + 1.25 * exp(min(d, 0.0) / 1.1);
  float hW = clamp(uHatchW.x * swell / hpx, uHatchW.y, uHatchW.z * swell);
  float hl = max(lineAA(hd, hW), lineAA(hd2, hW) * 0.85 * smoothstep(uHatchLod.x, uHatchLod.y, uHatch.x / hpx));
  float hatch = hl * uHatch.y * (0.82 + 0.18 * swell / 2.25) * (1.0 - smoothstep(-0.3, -0.1, d));
  // dashed graticule
  float P = uGrat.x;
  float gxd = abs(fract(m.x / P + 0.5) - 0.5) * P / pxx;
  float gyd = abs(fract(m.y / P + 0.5) - 0.5) * P / pxy;
  float wG = clamp(uGratW.x / pxm, uGratW.y, uGratW.z);
  float qy = abs(fract(m.y / uGrat.y) - 0.5) * 2.0, qx = abs(fract(m.x / uGrat.y) - 0.5) * 2.0;
  float ey = 2.0 * pxy / uGrat.y, ex = 2.0 * pxx / uGrat.y;
  float onY = 1.0 - smoothstep(uGrat.z - ey, uGrat.z + ey, qy);
  float onX = 1.0 - smoothstep(uGrat.z - ex, uGrat.z + ex, qx);
  float grat = max(lineAA(gxd, wG) * onY, lineAA(gyd, wG) * onX) * uGrat.w;
  float keep = 1.0 - clearP;
  float ink = 1.0 - (1.0 - coast) * (1.0 - echo * keep) * (1.0 - rules * keep) * (1.0 - hatch * keep) * (1.0 - grat * keep) * (1.0 - inkP);
  ink *= inMap;
  // graduated border: neatline, a band of alternating bars every 6 units, an outer rule
  float B = uBorder.y;
  float o1 = lineAA(abs(outside) / pxm, 1.6);
  float o2 = lineAA(abs(outside - 0.45 * B) / pxm, 1.2);
  float o3 = lineAA(abs(outside - B) / pxm, 2.6);
  float sideBand = step(qo.y, qo.x);
  float along = mix(m.x, m.y, sideBand);
  float fa2 = max(fwidth(along), 1e-5);
  float ph = fract(along / 6.0);
  float bar = smoothstep(0.5 - fa2 / 6.0, 0.5 + fa2 / 6.0, ph) * (1.0 - smoothstep(1.0 - fa2 / 6.0, 1.0, ph));
  float inBand = smoothstep(0.0, pxm, outside) * (1.0 - smoothstep(0.45 * B - pxm, 0.45 * B, outside));
  float border = max(max(o1, o2), o3) * step(-pxm, outside) * (1.0 - smoothstep(B + 2.0 * pxm, B + 3.0 * pxm, outside));
  border = max(border, bar * inBand);
  ink = max(ink, border);
  ink = clamp(ink * uInkK.x * (1.0 - (fine - 0.5) * 2.0 * uInkK.y), 0.0, 1.0);
  // felt-pen dashed line along the first tear (drawn on by uPen.x)
  float py = lineRaw(3.0, m.x) + uLineY0.w + uPen.y + uPen2.z * sin(m.x * 0.83 + 1.3);
  float pw = max(uPen.z, uPen.w * pxm);
  float pq = fract(m.x / uPen2.x);
  float pe = max(pxx / uPen2.x, 1e-4);
  float pon = smoothstep(0.0, pe * 1.5, pq) * (1.0 - smoothstep(uPen2.y - pe * 1.5, uPen2.y, pq));
  float pen = (1.0 - smoothstep(pw - pxm * 0.7, pw + pxm * 0.7, abs(m.y - py))) * pon * (1.0 - smoothstep(uPen.x - 0.15, uPen.x, m.x));
  pen *= uPen2.w * (0.9 + 0.1 * vn(m.x * 6.0));
  // fold creases
  float cx = (m.x - uCrease.x) / uCrease.z, cy = (m.y - uCrease.y) / uCrease.z;
  float crease = uCreaseK.x * (exp(-cx * cx * 6.0) + exp(-cy * cy * 6.0)) - uCreaseK.y * (exp(-(cx + 1.1) * (cx + 1.1) * 1.5) + exp(-(cy - 1.1) * (cy - 1.1) * 1.5));
  // ---- torn edges: carved teeth and a band of white fibre on every boundary that has been torn here
  float hasLo = step(-0.5, uBandLo), hasHi = step(uBandHi, 2.5);
  float yLo = mix(0.0, lineY(uBandLo, m.x), hasLo);
  float yHi = mix(uSheetWH.y, lineY(uBandHi, m.x), hasHi);
  float eLo = m.y - yLo, eHi = yHi - m.y;
  float tLo = hasLo * tornAt(uBandLo, m.x), tHi = hasHi * tornAt(uBandHi, m.x);
  float sLo = uBandLo * 2.0 + 1.0, sHi = uBandHi * 2.0;
  float thLo = teethF(m.x, sLo), thHi = teethF(m.x, sHi);
  float fbw = max(uFib.x, uFib.y * pxm);
  float bwLo = fbw * (0.7 + 0.6 * vn(m.x * 1.7 + sLo * 5.0));
  float bwHi = fbw * (0.7 + 0.6 * vn(m.x * 1.7 + sHi * 5.0));
  float fzLo = pxm * 1.2 * vn(m.x / max(pxm, 1e-4) * 0.45 + sLo * 9.0);
  float fzHi = pxm * 1.2 * vn(m.x / max(pxm, 1e-4) * 0.45 + sHi * 9.0);
  float cutLo = tLo * (1.0 - smoothstep(thLo - fzLo - pxm * 0.6, thLo - fzLo + pxm * 0.6, eLo));
  float cutHi = tHi * (1.0 - smoothstep(thHi - fzHi - pxm * 0.6, thHi - fzHi + pxm * 0.6, eHi));
  float whLo = tLo * (1.0 - smoothstep(thLo + bwLo - pxm, thLo + bwLo + pxm, eLo));
  float whHi = tHi * (1.0 - smoothstep(thHi + bwHi - pxm, thHi + bwHi + pxm, eHi));
  float lipLo = tLo * lineAA(abs(eLo - thLo - bwLo) / pxm, 1.2) * 0.22;
  float lipHi = tHi * lineAA(abs(eHi - thHi - bwHi) / pxm, 1.2) * 0.22;
  // the sheet's own old (deckled) edge
  float eL = m.x, eR = uSheetWH.x - m.x, eB = m.y, eT = uSheetWH.y - m.y;
  float cutO = max(max(agedCut(eL, m.y, 1.0, pxm), agedCut(eR, m.y, 2.0, pxm)), max(agedCut(eB, m.x, 3.0, pxm), agedCut(eT, m.x, 4.0, pxm)));
  float eO = min(min(eL, eR), min(eB, eT));
  float aged = (1.0 - smoothstep(uAgedP.y * 0.5, uAgedP.y * 0.5 + uAgedP.x, eO)) * 0.55;
  float cut = max(max(cutLo, cutHi), cutO);
  float white = max(whLo, whHi);
  vec3 fibreCol = uFibre * (0.955 + 0.045 * vn(m.x * 70.0 + floor(m.y * 9.0) * 3.1));
  vec3 top = mix(paper, uInk, ink) * (1.0 - crease);
  top = mix(top, top * uAged, aged);
  top = mix(top, uPenCol, pen);
  top = mix(top, fibreCol, white);
  top *= 1.0 - max(lipLo, lipHi);
  vec3 back = mix(uPaperBack * (1.0 + (mott - 0.5) * 0.12), uInk, (ink + pen) * uShow);
  back = mix(back, back * uAged, aged);
  back = mix(back, fibreCol * 0.97, white);
  diffuseColor.rgb = gl_FrontFacing ? top : back;
  diffuseColor.a = 1.0 - cut;
}`;

const SLAB_HEAD = /* glsl */ `
uniform sampler2D uDist; uniform vec2 uFieldMin; uniform vec2 uFieldSize; uniform vec2 uSheetWH;
uniform vec3 uSea; uniform vec3 uLand; uniform vec3 uCoastLine; uniform vec2 uSlabK; uniform vec2 uOut; uniform float uTime;
varying vec2 vSlab;
float lineAA(float distPx, float wPx) {
  float w = max(wPx, 1.0);
  return (1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.5, distPx)) * min(wPx, 1.0);
}`;
const SLAB_FRAG = /* glsl */ `
{
  vec2 m = vSlab;
  vec2 fw = fwidth(m);
  float pxm = max(0.7071 * length(fw), 1e-6);
  vec2 fuv = (m - uFieldMin) / uFieldSize;
  float inF = step(0.0, fuv.x) * step(fuv.x, 1.0) * step(0.0, fuv.y) * step(fuv.y, 1.0);
  float d = mix(30.0, texture2D(uDist, clamp(fuv, 0.0, 1.0)).r, inF);
  float dx = max(0.0, max(-m.x, m.x - uSheetWH.x)), dy = max(0.0, max(-m.y, m.y - uSheetWH.y));
  float wt = uOut.x + length(vec2(dx, dy)) / uOut.y;
  float inSheet = 1.0 - step(1e-4, dx + dy);
  float awake = max(inSheet, smoothstep(wt, wt + 0.5, uTime));
  float landA = (1.0 - smoothstep(-pxm, pxm, d)) * awake;
  vec3 c = mix(uSea, uLand, landA);
  float cl = lineAA(abs(d) / pxm, uSlabK.y) * uSlabK.x * awake;
  diffuseColor.rgb = mix(c, uCoastLine, cl);
}`;

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, SH = spec.sheet, TR = spec.tear;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  stage.scene.background = col(P.bg);
  const sheet = TP.makeSheet({ W: SH.W, H: SH.H, h0: SH.h0 });
  const toWorld = sheet.toWorld;
  const timeU = { value: 0 };

  // ---------------------------------------------------------------- shared textures
  const textures = {};
  function fieldTextures(F) {
    if (textures.dist) return textures;
    const n = F.w * F.h, half = new Uint16Array(n), angB = new Uint8Array(n);
    for (let i = 0; i < n; i++) { half[i] = THREE.DataUtils.toHalfFloat(F.sd[i]); angB[i] = Math.round(clamp(F.ang[i] / Math.PI, 0, 1) * 255); }
    const mk = (data, type) => {
      const t = new THREE.DataTexture(data, F.w, F.h, THREE.RedFormat, type);
      t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
      return t;
    };
    textures.dist = mk(half, THREE.HalfFloatType);
    textures.ang = mk(angB, THREE.UnsignedByteType);
    textures.fieldMin = new THREE.Vector2(F.x0, F.y0);
    textures.fieldSize = new THREE.Vector2(F.w * F.step, F.h * F.step);
    uploadTexture(stage, textures.dist, textures.ang);
    return textures;
  }

  // ---------------------------------------------------------------- the slab (under-map ground)
  function slab(F, { outside = { t0: 11.6, speed: 40 } } = {}) {
    const T = fieldTextures(F);
    const U = {
      uDist: { value: T.dist }, uFieldMin: { value: T.fieldMin }, uFieldSize: { value: T.fieldSize },
      uSheetWH: { value: new THREE.Vector2(SH.W, SH.H) },
      uSea: { value: col(P.sea) }, uLand: { value: col(P.land) }, uCoastLine: { value: col(P.coastLine) },
      uSlabK: { value: new THREE.Vector2(spec.slab.coastA, spec.slab.coastPx) },
      uOut: { value: new THREE.Vector2(outside.t0, outside.speed) }, uTime: timeU,
    };
    const g = new THREE.PlaneGeometry(460, 320, 1, 1); g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
    mat.name = "slab";
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\nuniform vec2 uSheetHalf; varying vec2 vSlab;`)
        .replace("#include <worldpos_vertex>", `#include <worldpos_vertex>\nvec4 slabW = modelMatrix * vec4(transformed, 1.0);\nvSlab = vec2(slabW.x + uSheetHalf.x, -slabW.z + uSheetHalf.y);`);
      sh.uniforms.uSheetHalf = { value: new THREE.Vector2(SH.W / 2, SH.H / 2) };
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + SLAB_HEAD)
        .replace("#include <map_fragment>", SLAB_FRAG);
    };
    mat.customProgramCacheKey = () => "paper-tear-slab-1";
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = "slab"; mesh.receiveShadow = true;
    stage.scene.add(mesh);
    return { mesh };
  }

  // ---------------------------------------------------------------- glow ribbons
  /** glow(paths: [{ pts: [[x, y], ...] (sheet), on: [t per vertex] }], look, { y, color, coreColor, level, name, order }) */
  function glow(paths, look, o = {}) {
    const segs = [];
    const y = o.y ?? spec.glow.lift;
    for (const p of paths) for (let k = 1; k < p.pts.length; k++) {
      const a = p.pts[k - 1], b = p.pts[k];
      const [ax, az] = toWorld(a[0], a[1]), [bx, bz] = toWorld(b[0], b[1]);
      segs.push([ax, y, az, bx, y, bz, p.on[k - 1], p.on[k]]);
    }
    const n = segs.length;
    const A = new Float32Array(n * 3), Bv = new Float32Array(n * 3), T = new Float32Array(n * 2);
    segs.forEach((s, k) => { A.set(s.slice(0, 3), k * 3); Bv.set(s.slice(3, 6), k * 3); T.set(s.slice(6, 8), k * 2); });
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]), 3));
    geo.setIndex([0, 2, 1, 2, 3, 1]);
    geo.setAttribute("iA", new THREE.InstancedBufferAttribute(A, 3));
    geo.setAttribute("iB", new THREE.InstancedBufferAttribute(Bv, 3));
    geo.setAttribute("iT", new THREE.InstancedBufferAttribute(T, 2));
    geo.instanceCount = n;
    const core = look.core ?? 0, halo = look.halo ?? 0;
    const mat = new THREE.ShaderMaterial({
      vertexShader: GLOW_VS, fragmentShader: GLOW_FS,
      uniforms: {
        uRes: { value: new THREE.Vector2(stage.width, stage.height) },
        uExt: { value: core * 0.5 + halo * 2.6 + 1.5 }, uBias: { value: o.bias ?? 0.05 },
        uColor: { value: col(o.color ?? P.sky) }, uCoreCol: { value: col(o.coreColor ?? P.skyCore) },
        uTime: timeU, uLevel: { value: o.level ?? 1 },
        uCore: { value: core }, uHalo: { value: halo }, uCoreGain: { value: look.coreGain ?? 1 }, uHaloGain: { value: look.haloGain ?? 0 },
        uRamp: { value: look.ramp ?? 0.3 }, uFlash: { value: look.flash ?? 0 }, uFlashLen: { value: look.flashLen ?? 0.25 },
      },
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, ...MAXBLEND,
    });
    mat.toneMapped = false;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = o.order ?? 5; mesh.name = o.name ?? "glow";
    stage.scene.add(mesh);
    return { mesh, mat };
  }

  // ---------------------------------------------------------------- node boxes
  /** nodes(list: [{ id, x, y, size, wake, light }]) -> { boxes, dim, lit } */
  function nodes(list) {
    const Q = spec.node;
    const mat = new THREE.MeshStandardMaterial({ color: col(P.node), roughness: 0.7, metalness: 0 });
    const boxes = list.map((n) => {
      const s = n.size ?? Q.size;
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, Q.height, s), mat);
      const [X, Z] = toWorld(n.x, n.y);
      m.position.set(X, Q.height / 2, Z); m.castShadow = true; m.receiveShadow = true; m.name = "node-" + n.id;
      stage.scene.add(m);
      return m;
    });
    const sq = (n, on) => {
      const s = (n.size ?? Q.size) / 2 - 0.12;
      const c = [[n.x - s, n.y - s], [n.x + s, n.y - s], [n.x + s, n.y + s], [n.x - s, n.y + s], [n.x - s, n.y - s]];
      return { pts: c, on: c.map(() => on) };
    };
    const yTop = Q.height + 0.02;
    const dim = glow(list.map((n) => sq(n, n.wake)), spec.glow.dim, { y: yTop, color: P.nodeDim, coreColor: P.nodeDim, name: "nodeDim", order: 5 });
    const lit = glow(list.map((n) => sq(n, Math.max(n.wake, n.light))), spec.glow.box, { y: yTop + 0.005, name: "nodeLit", order: 6 });
    return { boxes, dim, lit };
  }

  // ---------------------------------------------------------------- labels printed on the slab
  /** underLabels(list: [{ text, x, y, on, cap?, rot?, align? }]) -> { update(t) } */
  function underLabels(list) {
    const Q = spec.underLabel, ppu = 64;
    const items = list.map((l) => {
      const cap = l.cap ?? Q.cap, fontPx = Math.round((cap / 0.7) * ppu);
      const font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const probe = newCanvas(8, 8).getContext("2d"); probe.font = font; probe.letterSpacing = `${Math.round(fontPx * Q.track)}px`;
      const tw = Math.ceil(probe.measureText(l.text).width) + 12;
      const c = newCanvas(tw, Math.round(fontPx * 1.2)), x = c.getContext("2d");
      x.font = font; x.letterSpacing = `${Math.round(fontPx * Q.track)}px`; x.fillStyle = P.skyLabel; x.textBaseline = "middle"; x.textAlign = "left";
      x.fillText(l.text, 6, c.height * 0.54);
      const tex = canvasTexture(c, { anisotropy: 8 }); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const w = tw / ppu, h = c.height / ppu;
      const g = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
      if (l.align === "right") g.translate(-w / 2, 0, 0); else if (l.align !== "center") g.translate(w / 2, 0, 0);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });
      mat.toneMapped = false;
      const mesh = new THREE.Mesh(g, mat);
      const [X, Z] = toWorld(l.x, l.y);
      mesh.position.set(X, 0.015, Z); mesh.rotation.y = l.rot ?? 0; mesh.renderOrder = 3; mesh.name = "ulabel-" + l.text;
      stage.scene.add(mesh);
      return { l, mesh, mat };
    });
    return {
      items,
      update(t) {
        for (const it of items) {
          const a = clamp((t - it.l.on) / 0.45, 0, 1);
          it.mat.opacity = a * a * (3 - 2 * a);
          it.mesh.visible = a > 0.002;
        }
      },
    };
  }

  // ---------------------------------------------------------------- the print canvas (names, rose, town, hills)
  function printCanvas({ names = [], rose = null, town = [], hills = [] }) {
    const ppu = SH.print.ppu, W = SH.W, H = SH.H;
    const c = newCanvas(Math.round(W * ppu), Math.round(H * ppu)), x = c.getContext("2d");
    const X = (sx) => sx * ppu, Y = (sy) => (H - sy) * ppu;
    x.lineCap = "round"; x.lineJoin = "round";
    // town blocks: a white fill clears the engraving under it; inked outline and a few hatch strokes
    for (const b of town) {
      x.save();
      x.translate(X(b.x), Y(b.y)); x.rotate(-(b.rot ?? 0));
      const w = b.w * ppu, h = b.h * ppu;
      x.fillStyle = "#ffffff"; x.fillRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6);
      x.save(); x.beginPath(); x.rect(-w / 2, -h / 2, w, h); x.clip();
      x.strokeStyle = "#000000"; x.lineWidth = 2.2;
      const sp = 0.42 * ppu;
      for (let k = -w - h; k < w + h; k += sp) { x.beginPath(); x.moveTo(-w / 2 + k, -h / 2); x.lineTo(-w / 2 + k + h, h / 2); x.stroke(); }
      x.restore();
      x.strokeStyle = "#000000"; x.lineWidth = 3; x.strokeRect(-w / 2, -h / 2, w, h);
      x.restore();
    }
    // hills: a curved spine with short hachures falling away from it
    for (const hl of hills) {
      const n = 14;
      x.strokeStyle = "#000000";
      for (let i = 0; i <= n; i++) {
        const u = i / n, a = Math.PI * (1 - u);
        const px = hl.x + hl.r * Math.cos(a), py = hl.y + hl.r * 0.45 * Math.sin(a);
        const L = (0.55 + 0.6 * Math.sin(Math.PI * u)) * hl.r * 0.42;
        x.lineWidth = 2.4;
        x.beginPath(); x.moveTo(X(px), Y(py)); x.lineTo(X(px + Math.cos(a) * L * 0.35), Y(py - L)); x.stroke();
      }
    }
    // engraved names (serif caps, wide tracked; italic for water)
    for (const nm of names) {
      const fontPx = Math.round((nm.cap / 0.66) * ppu);
      x.font = `${nm.italic ? "italic " : ""}600 ${fontPx}px ${spec.fonts.engraved}`;
      x.letterSpacing = `${Math.round(fontPx * (nm.track ?? 0.32))}px`;
      x.textAlign = "center"; x.textBaseline = "middle";
      const tw = x.measureText(nm.text).width;
      // a white knock-out behind the name so the engraving does not run through it
      x.fillStyle = "#ffffff"; x.globalAlpha = 1;
      x.fillRect(X(nm.x) - tw / 2 - fontPx * 0.3, Y(nm.y) - fontPx * 0.55, tw + fontPx * 0.6, fontPx * 1.1);
      x.fillStyle = "#000000"; x.globalAlpha = 0.9;
      x.fillText(nm.text, X(nm.x) + Math.round(fontPx * (nm.track ?? 0.32)) / 2, Y(nm.y));
      x.globalAlpha = 1;
    }
    x.letterSpacing = "0px";
    if (rose) {
      x.save(); x.translate(X(rose.x), Y(rose.y));
      const s = (rose.r * ppu) / 236;
      x.scale(s, s);
      x.fillStyle = "#ffffff"; x.beginPath(); x.arc(0, 0, 214, 0, Math.PI * 2); x.fill();
      x.strokeStyle = "#000000"; x.fillStyle = "#000000"; x.lineWidth = 3;
      for (const r of [210, 196, 120]) { x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); }
      for (let k = 0; k < 32; k++) { const a = (k / 32) * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * 196, Math.sin(a) * 196); x.lineTo(Math.cos(a) * 210, Math.sin(a) * 210); x.stroke(); }
      const point = (a, L, w, fillLeft) => {
        const c1 = Math.cos(a), s1 = Math.sin(a), px = -s1, py = c1;
        x.beginPath(); x.moveTo(c1 * L, s1 * L); x.lineTo(px * w, py * w); x.lineTo(0, 0); x.closePath();
        x.fillStyle = fillLeft ? "#000000" : "#ffffff"; x.fill(); x.stroke();
        x.beginPath(); x.moveTo(c1 * L, s1 * L); x.lineTo(-px * w, -py * w); x.lineTo(0, 0); x.closePath();
        x.fillStyle = fillLeft ? "#ffffff" : "#000000"; x.fill(); x.stroke();
      };
      for (let k = 0; k < 8; k++) point((k / 8) * Math.PI * 2 + Math.PI / 8, 120, 16, k % 2 === 0);
      for (let k = 0; k < 4; k++) point((k / 4) * Math.PI * 2 - Math.PI / 2, 236, 34, k % 2 === 0);
      x.fillStyle = "#000000"; x.font = `700 64px ${spec.fonts.engraved}`; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText("N", 0, -228 - 30);
      x.restore();
    }
    return c;
  }

  // ---------------------------------------------------------------- the paper chart, as four bands
  /**
   * paper({ field, lines: [tearLine], samples (TP.sampleLines), bands: [{ id, lo, hi, strip }], strips (TP.stripPlan),
   *         print: { names, rose, town, hills }, pen: f(t) -> head x })  -> { bands, update(t) }
   *   lo / hi: index of the tear line below / above the band, or -1 (sheet bottom) / 3 (sheet top).
   */
  function paper({ field, lines, samples, bands, strips, print, penHead }) {
    const T = fieldTextures(field);
    // tear lines (y - y0 per line + the smoothed first line for the pen), half float
    const n = samples.n, rowsN = samples.rows.length;
    const lineData = new Uint16Array(n * 4);
    for (let r = 0; r < 4; r++) for (let i = 0; i < n; i++) lineData[r * n + i] = THREE.DataUtils.toHalfFloat(samples.rows[Math.min(r, rowsN - 1)][i]);
    const lineTex = new THREE.DataTexture(lineData, n, 4, THREE.RedFormat, THREE.HalfFloatType);
    lineTex.minFilter = lineTex.magFilter = THREE.LinearFilter; lineTex.generateMipmaps = false;
    lineTex.wrapS = lineTex.wrapT = THREE.ClampToEdgeWrapping; lineTex.colorSpace = THREE.NoColorSpace; lineTex.needsUpdate = true;
    // paper: R = mottling, G = fine grain, B = foxing (tiling)
    const pc = paintPixels(256, (u, v) => [
      fbm2(u * 5, v * 5, { seed: 11, octaves: 4, period: 5 }),
      0.5 * fbm2(u * 48, v * 48, { seed: 23, octaves: 2, period: 48 }) + 0.5 * fbm2(u * 96, v * 96, { seed: 29, octaves: 1, period: 96 }),
      fbm2(u * 9, v * 9, { seed: 37, octaves: 3, period: 9 }),
    ]);
    const paperTex = canvasTexture(pc, { srgb: false, anisotropy: 4 });
    const printTex = canvasTexture(printCanvas(print), { srgb: false, anisotropy: 8 });
    printTex.wrapS = printTex.wrapT = THREE.ClampToEdgeWrapping;
    uploadTexture(stage, lineTex, paperTex, printTex);

    const E = SH.echo;
    const shared = {
      uDist: { value: T.dist }, uAng: { value: T.ang }, uPaperTex: { value: paperTex }, uPrint: { value: printTex }, uLines: { value: lineTex },
      uFieldMin: { value: T.fieldMin }, uFieldSize: { value: T.fieldSize }, uSheetWH: { value: new THREE.Vector2(SH.W, SH.H) },
      uLinesX: { value: new THREE.Vector2(samples.x0 - 0.5 * samples.step, 1 / (n * samples.step)) },
      uLineY0: { value: new THREE.Vector4(lines[0].y0, lines[1].y0, lines[2].y0, lines[0].y0) },
      uPaper: { value: col(P.paper) }, uPaperBack: { value: col(P.paperBack) }, uFibre: { value: col(P.fibre) }, uAged: { value: col(P.edgeAged) },
      uInk: { value: col(P.ink) }, uPenCol: { value: col(P.pen) },
      uCoast: { value: new THREE.Vector3(SH.coast.w, SH.coast.px[0], SH.coast.px[1]) },
      uEcho: { value: E.offsets.slice() }, uEchoA: { value: E.alpha.slice() }, uEchoK: { value: E.widthK.slice() },
      uEchoW: { value: new THREE.Vector3(E.w, E.px[0], E.px[1]) }, uEchoEnd: { value: E.offsets[E.offsets.length - 1] + 0.5 },
      uRules: { value: new THREE.Vector2(SH.rules.spacing, SH.rules.alpha) }, uRulesW: { value: new THREE.Vector3(SH.rules.w, SH.rules.px[0], SH.rules.px[1]) },
      uHatch: { value: new THREE.Vector2(SH.hatch.spacing, SH.hatch.alpha) }, uHatchW: { value: new THREE.Vector3(SH.hatch.w, SH.hatch.px[0], SH.hatch.px[1]) },
      uHatchLod: { value: new THREE.Vector2(SH.hatch.lod[0], SH.hatch.lod[1]) },
      uGrat: { value: new THREE.Vector4(SH.grat.every, SH.grat.dash, SH.grat.duty, SH.grat.alpha) }, uGratW: { value: new THREE.Vector3(SH.grat.w, SH.grat.px[0], SH.grat.px[1]) },
      uBorder: { value: new THREE.Vector2(SH.margin, SH.border) },
      uGrain: { value: new THREE.Vector4(SH.grain.mottle, SH.grain.fine, SH.grain.mottleScale, SH.grain.fineScale) },
      uInkK: { value: new THREE.Vector2(1.0, SH.grain.ink) },
      uCrease: { value: new THREE.Vector4(SH.creases.x * SH.W, SH.creases.y * SH.H, SH.creases.w, 0) }, uCreaseK: { value: new THREE.Vector2(SH.creases.dark, SH.creases.light) },
      uPen: { value: new THREE.Vector4(-10, spec.pen.offset, spec.pen.hw, spec.pen.px) },
      uPen2: { value: new THREE.Vector4(spec.pen.dash, spec.pen.duty, spec.pen.wobble, spec.pen.alpha) },
      uTearDir: { value: [1, 1, 1] }, uTearFold: { value: [-1e4, -1e4, -1e4] },
      uFib: { value: new THREE.Vector2(TR.fibre.w, TR.fibre.px) }, uTeeth: { value: new THREE.Vector4(...TR.teeth) },
      uAgedP: { value: new THREE.Vector2(TR.aged.w, TR.aged.teeth) }, uTearSoft: { value: TR.soft }, uShow: { value: SH.showThrough },
      uCurl: { value: new THREE.Vector3(TR.R, TR.theta, TR.drift) }, uSheetGeo: { value: new THREE.Vector3(SH.h0, SH.W / 2, SH.H / 2) },
    };
    const lineF = (k) => (k < 0 ? () => 0 : k > 2 ? () => SH.H : (x) => lines[k].f(x));
    const COL = 0.2, NR = 8;

    const out = bands.map((b) => {
      const lo = lineF(b.lo), hi = lineF(b.hi);
      const nc = Math.round(SH.W / COL);
      const pos = [], sht = [], nrm = [], idx = [];
      for (let i = 0; i <= nc; i++) {
        const x = (i / nc) * SH.W, y0 = lo(x), y1 = hi(x);
        for (let j = 0; j <= NR; j++) {
          const y = y0 + ((y1 - y0) * j) / NR, [X, Z] = toWorld(x, y);
          pos.push(X, SH.h0, Z); sht.push(x, y); nrm.push(0, 1, 0);
        }
      }
      const V = (i, j) => i * (NR + 1) + j;
      for (let i = 0; i < nc; i++) for (let j = 0; j < NR; j++) idx.push(V(i, j), V(i + 1, j), V(i, j + 1), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1));
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
      g.setAttribute("aSheet", new THREE.Float32BufferAttribute(sht, 2));
      g.setIndex(idx);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 400);
      const own = {
        uPeel: { value: new THREE.Vector4(0, 1, -1e4, 0) }, uLiftVec: { value: new THREE.Vector3(...(b.strip != null ? strips[b.strip].lift.vec : [0, 0, 0])) },
        uBandLo: { value: b.lo }, uBandHi: { value: b.hi },
      };
      const U = { ...shared, ...own };
      const VERT_BEGIN = "vec3 pkP; vec3 pkN; peelAt(aSheet, pkP, pkN);";
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true });
      mat.name = "paper-" + b.id;
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", "#include <common>\n" + PEEL_HEAD)
          .replace("#include <beginnormal_vertex>", `${VERT_BEGIN}\nvec3 objectNormal = pkN;\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3( tangent.xyz );\n#endif`)
          .replace("#include <begin_vertex>", "vec3 transformed = pkP;\nvSheet = aSheet;");
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <common>", "#include <common>\n" + PAPER_HEAD)
          .replace("#include <map_fragment>", PAPER_FRAG);
      };
      mat.customProgramCacheKey = () => "paper-tear-band-1";
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
      depth.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", "#include <common>\n" + PEEL_HEAD)
          .replace("#include <begin_vertex>", `${VERT_BEGIN}\nvec3 transformed = pkP;\nvSheet = aSheet;`);
      };
      depth.customProgramCacheKey = () => "paper-tear-band-depth-1";
      const mesh = new THREE.Mesh(g, mat);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.name = "band-" + b.id;
      stage.scene.add(mesh);
      return { b, mesh, own };
    });

    return {
      bands: out, shared,
      update(t) {
        // tear lines: line k is torn where its strip's fold has passed
        strips.forEach((s) => {
          shared.uTearDir.value[s.line] = s.dir;
          shared.uTearFold.value[s.line] = s.fold(t);
        });
        for (const o of out) {
          if (o.b.strip == null) continue;
          const s = strips[o.b.strip];
          o.own.uPeel.value.set(1, s.dir, s.fold(t), s.liftAt(t));
          o.mesh.visible = s.liftAt(t) < 0.999;
        }
        shared.uPen.value.x = penHead(t);
      },
    };
  }

  // ---------------------------------------------------------------- cut-out letter squares (real shadows)
  const PAPERS = { black: [P.black, P.white], white: [P.white, P.black], accent: [P.sky, P.black] };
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
  /** squares(rows from TP.squaresPlan, { base }) -> { update(t) }   base = height of the surface they land on */
  function squares(rows, { base = SH.h0 } = {}) {
    const Q = spec.square;
    const items = rows.map((r, i) => {
      const tex = canvasTexture(squareCanvas(r, 500 + i), { anisotropy: 8 }); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }));
      mesh.name = `sq-${r.group}-${i}`; mesh.castShadow = true; mesh.receiveShadow = false;
      stage.scene.add(mesh);
      return { r, mesh };
    });
    return {
      items,
      update(t) {
        for (const it of items) {
          const r = it.r, t0 = r.land - Q.fall;
          if (t < t0) { it.mesh.visible = false; continue; }
          it.mesh.visible = true;
          let h, k, spin;
          if (t < r.land) {
            const u = (t - t0) / Q.fall;
            h = Q.h0 * (1 - u * u); k = 1 + (Q.scale0 - 1) * (1 - u); spin = r.spin * (1 - u);
          } else {
            const v = t - r.land;
            const bb = Math.exp(-v / 0.05) * Math.abs(Math.sin(v * 40)) * 0.12 * (v < Q.settle ? 1 : 0);
            h = bb; k = 1 + 0.03 * Math.exp(-v / 0.04); spin = 0;
          }
          h = (h + Q.lift) * r.size;
          const [X, Z] = toWorld(r.x, r.y);
          it.mesh.position.set(X, base + 0.02 + h, Z);
          it.mesh.rotation.set(r.rot3[0], r.angle + spin, r.rot3[1], "YXZ");
          it.mesh.scale.set(k * r.size, 1, k * r.size);
        }
      },
    };
  }

  // ---------------------------------------------------------------- caption card (overlay)
  /** caption(plans: [{ text, start, times, fig }]) -> { show(t) } — always exactly one card with one (typing) line */
  function caption(plans) {
    const C = spec.caption;
    const pad = C.pad, Wc = C.w + 2 * pad, Hc = C.h + 2 * pad;
    const R = rng(18601);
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
      x.shadowColor = "rgba(10,10,10,0.5)"; x.shadowBlur = 16; x.shadowOffsetX = 8; x.shadowOffsetY = 11;
      polyPath(x, card); x.fillStyle = P.card; x.fill();
      x.restore();
      x.save(); polyPath(x, card); x.clip();
      for (const [fx, fy, l, a, al] of fibres) { x.strokeStyle = `rgba(110,90,60,${al})`; x.lineWidth = 1; x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + l * Math.cos(a), fy + l * Math.sin(a)); x.stroke(); }
      const g = x.createLinearGradient(0, 0, 0, C.h); g.addColorStop(0, "rgba(255,255,255,0.0)"); g.addColorStop(1, "rgba(120,100,70,0.06)");
      x.fillStyle = g; x.fillRect(0, 0, C.w, C.h);
      x.restore();
      // FIG tag: sky-blue tape over the top-left corner
      x.save();
      x.translate(18, -14); x.rotate(-0.05);
      x.shadowColor = "rgba(10,10,10,0.3)"; x.shadowBlur = 5; x.shadowOffsetX = 2; x.shadowOffsetY = 3;
      polyPath(x, tag); x.fillStyle = P.sky; x.fill();
      x.shadowColor = "transparent";
      x.font = `700 ${C.tagCap}px ${spec.fonts.type}`; x.letterSpacing = "2px"; x.fillStyle = P.black; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(st.fig, C.tagW / 2 + 1, C.tagH / 2 + 1);
      x.restore();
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

  const props = { slab, glow, nodes, underLabels, paper, squares, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    sheet, time: timeU, helpers: { tornRect, printCanvas }, plan: TP, motion: TP,
    /** setTime(t): the one uniform the glow layers and the slab read */
    setTime(t) { timeU.value = t; },
  };
}
