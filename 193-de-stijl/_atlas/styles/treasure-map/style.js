// styles/treasure-map/style.js — "Treasure Map": a parchment on a plank table, a trail that inks itself, cut-outs that
// stand up. The look lives in spec.js; WHERE everything is and WHEN it happens lives in trail-plan.js (a THREE-free
// planner shared with the SCORE). This file turns the plan into pictures:
//   * the parchment is ONE mesh built from the plan's height grid (curl, fold ridges, embossed island, pressed creek)
//     with a torn alpha edge, a thin edge wall for thickness and a static ink canvas (coast, hatching, hills, creek
//     banks, compass rose, border, stains); a patched MeshStandardMaterial draws everything that APPEARS from baked
//     fields: the dashed trail (exact at any zoom), the creek flood and the X, with wet-ink sheen;
//   * landmark cards (oak, skull rock, palms): extruded cut-outs printed with ink art, on a hinge at their base;
//   * the quill (nib, barrel, feather vane), the wax blot, the plank table and an overlay caption.
// Props never animate themselves: the scene calls map.update(t, { camDist }).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { woodTexture, canvasTexture, newCanvas } from "../../kit/textures.js";
import { cardMesh } from "../../kit/shapes.js";
import { fbm2 } from "../../kit/noise.js";
import { rng, clamp, lerp, smoothstep, ease } from "../../kit/time.js";
import * as plan from "./trail-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (h) => new THREE.Color(h);

/** fragment code shared by the parchment's ink layers */
const INK_GLSL = /* glsl */ `
uniform sampler2D uTrailF;
uniform sampler2D uCreekF;
uniform sampler2D uPassT;
uniform sampler2D uNoise;
uniform vec2 uPaper;
uniform float uT, uHead, uP, uDashL, uC0, uHalfW, uWScale, uLen, uKmax, uKg0, uKg1, uBloom, uWetFor;
uniform float uFlood, uCreekLen, uHw0, uHw1;
uniform vec4 uX1, uX2;
uniform vec2 uXP;
uniform float uXW, uXT, uWetRough;
uniform vec3 cTrail, cTrailRim, cWater, cWaterEdge, cX, cBack;
varying vec2 vPXZ;
float tmOutBack(float x) { float s = 1.70158; x -= 1.0; return 1.0 + (s + 1.0) * x * x * x + s * x * x; }
float tmBrush(vec2 p, vec4 seg, float prog, float w) {
  vec2 A = seg.xy, e = seg.zw - seg.xy;
  float L = max(length(e), 1e-5);
  vec2 dir = e / L;
  vec2 q = p - A;
  float u = dot(q, dir), v = dot(q, vec2(-dir.y, dir.x));
  float uc = clamp(u, 0.0, L * prog);
  float tt = uc / L;
  float hw = w * (0.3 + 0.7 * pow(sin(3.14159265 * clamp(0.05 + 0.9 * tt, 0.0, 1.0)), 0.5)) * (1.12 - 0.3 * tt);
  float on = step(0.002, prog);
  return length(vec2(u - uc, v)) - hw * on + (1.0 - on);
}
`;

const INK_APPLY = /* glsl */ `
float inkWet = 0.0;
{
  vec2 fuv = (vPXZ + 0.5 * uPaper) / uPaper;
  float paperLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float nse = texture2D(uNoise, vPXZ * 6.0).r;
  float nse2 = texture2D(uNoise, vPXZ * 1.7 + 0.37).r;
  diffuseColor.rgb *= (0.94 + 0.12 * nse2) * (0.97 + 0.06 * nse);
  // ---- creek: blue ink fills the channel from the source to the sea (rounded wet front)
  vec4 cf = texture2D(uCreekF, fuv);
  float hwc = mix(uHw0, uHw1, pow(clamp(cf.x / uCreekLen, 0.0, 1.0), 0.8));
  float frontS = uFlood - 0.5 * hwc * clamp(cf.y * cf.y / (hwc * hwc), 0.0, 1.0);
  float dWb = abs(cf.y) - hwc;
  float dWf = cf.x - frontS;
  float dW = max(dWb, dWf) + (nse - 0.5) * 0.0006;
  float aW = fwidth(dW) * 0.8 + 1e-5;
  float water = (1.0 - smoothstep(-aW, aW, dW)) * step(abs(cf.y), 0.025) * step(0.0005, uFlood);
  float wEdge = smoothstep(-hwc * 0.8, 0.0, max(dWb, dWf * 1.6));
  vec3 wCol = mix(cWater, cWaterEdge, wEdge) * (0.9 + 0.2 * nse2);
  diffuseColor.rgb = mix(diffuseColor.rgb, wCol * (0.8 + 0.3 * paperLum), water * 0.94);
  inkWet = max(inkWet, water * 0.7);
  // ---- trail: dash k is centred at s = uC0 + k uP; the field's phase is 0 at dash centres, +-pi mid-gap
  vec4 tf = texture2D(uTrailF, fuv);
  float a = atan(tf.w, tf.z) * 0.15915494 * uP;
  float k = floor((tf.x - uC0 - a) / uP + 0.5);
  float sA = uC0 + k * uP + a;
  float jit = fract(sin(k * 91.7 + 13.1) * 43758.5453);
  float r = uHalfW * uWScale * (0.9 + 0.2 * jit);
  float hl = max(0.0, 0.5 * uDashL * (0.96 + 0.08 * fract(jit * 7.3)) - r);
  float hA = uHead - (uC0 + k * uP);
  float hi = clamp(hA, -hl, hl);
  float ac = clamp(a, -hl, hi);
  float pt = texture2D(uPassT, vec2(clamp(sA / uLen, 0.0, 1.0), 0.5)).r;
  float age = uT - pt;
  float grow = 0.55 + 0.45 * tmOutBack(clamp(age / uBloom, 0.0, 1.0));
  float taper = 1.08 - 0.2 * clamp((ac + hl) / max(2.0 * hl, 1e-4), 0.0, 1.0);
  float rr = r * grow * taper * clamp((hA + 0.5 * uDashL) / max(r, 1e-4), 0.0, 1.0);
  float dD = length(vec2(a - ac, tf.y)) - rr + (nse - 0.5) * 0.0005;
  float valid = step(-0.5, k) * step(k, uKmax + 0.5) * (1.0 - step(uKg0 - 0.5, k) * step(k, uKg1 + 0.5))
              * step(abs(tf.y), 0.012) * step(-0.5 * uDashL, hA);
  float aD = fwidth(dD) * 0.8 + 1e-5;
  float dash = valid * (1.0 - smoothstep(-aD, aD, dD));
  float rim = smoothstep(-rr * 0.8, -rr * 0.12, dD);
  vec3 dCol = mix(cTrail, cTrailRim, rim * 0.7) * (0.92 + 0.16 * nse2);
  diffuseColor.rgb = mix(diffuseColor.rgb, dCol * (0.82 + 0.25 * paperLum), dash * 0.96);
  inkWet = max(inkWet, dash * (1.0 - smoothstep(0.0, uWetFor, age)));
  // ---- the X: two tapered brush strokes
  float dX = min(tmBrush(vPXZ, uX1, uXP.x, uXW), tmBrush(vPXZ, uX2, uXP.y, uXW * 0.95)) + (nse - 0.5) * 0.0008;
  float aX = fwidth(dX) * 0.8 + 1e-5;
  float xm = 1.0 - smoothstep(-aX, aX, dX);
  diffuseColor.rgb = mix(diffuseColor.rgb, cX * (0.84 + 0.22 * paperLum) * (0.9 + 0.2 * nse2), xm * 0.97);
  inkWet = max(inkWet, xm * (1.0 - smoothstep(0.0, uWetFor, uT - uXT)));
  // underside of the sheet (seen under the curled corners): plain parchment, no ink
  float front = gl_FrontFacing ? 1.0 : 0.0;
  diffuseColor.rgb = mix(cBack, diffuseColor.rgb, front);
  inkWet *= front;
}
`;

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

  // ---------------------------------------------------------------- the static ink on the parchment (one canvas)
  function paperCanvas(pl) {
    const A = spec.paperArt, ppm = A.ppm;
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
    x.clearRect(0, 0, Wc, Hc);
    x.save();
    path(pl.paper.outline, true);
    x.clip();
    x.fillStyle = P.parchment;
    x.fillRect(0, 0, Wc, Hc);
    // tea-stain mottling: a coarse noise canvas multiplied over the sheet (low frequency: cheap for the encoder)
    {
      const B = A.blotch, nw = Math.round(B.res * pl.W / pl.D), nh = B.res;
      const nb = newCanvas(nw, nh), nx = nb.getContext("2d"), img = nx.createImageData(nw, nh);
      const lo = col(B.dark), hi = col(B.light);
      lo.convertLinearToSRGB(); hi.convertLinearToSRGB();
      for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
        const v = fbm2(i / 9, j / 9, { seed: pl.cfg.seed + 11, octaves: 4, period: 4096 });
        const k = smoothstep(0.38, 0.78, v), o = (j * nw + i) * 4;
        img.data[o] = 255 * lerp(hi.r, lo.r, k); img.data[o + 1] = 255 * lerp(hi.g, lo.g, k); img.data[o + 2] = 255 * lerp(hi.b, lo.b, k); img.data[o + 3] = 255;
      }
      nx.putImageData(img, 0, 0);
      x.save();
      x.globalCompositeOperation = "multiply";
      x.globalAlpha = B.alpha;
      x.imageSmoothingEnabled = true;
      x.imageSmoothingQuality = "high";
      x.drawImage(nb, 0, 0, Wc, Hc);
      x.restore();
    }
    // sea wash bands hugging the coast (the land fill covers their inner halves)
    const coast = pl.island.coast;
    x.lineJoin = "round"; x.lineCap = "round";
    for (const [w, a] of A.seaBands) {
      x.strokeStyle = P.sea; x.globalAlpha = a; x.lineWidth = M(w);
      path(coast, true); x.stroke();
    }
    x.globalAlpha = 1;
    // coast normals (outward) for echo lines and hatching
    const n = coast.length, norms = coast.map((p, i) => {
      const a = coast[(i - 1 + n) % n], b = coast[(i + 1) % n];
      let nx = b[1] - a[1], nz = -(b[0] - a[0]);
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      // outward = away from the island centre
      if (nx * (p[0] - pl.cfg.island.cx) + nz * (p[1] - pl.cfg.island.cz) < 0) { nx = -nx; nz = -nz; }
      return [nx, nz];
    });
    x.strokeStyle = P.sepia;
    for (const [off, a] of A.echo) {
      x.globalAlpha = a; x.lineWidth = M(A.inkWidth * 0.95);
      path(coast.map((p, i) => [p[0] + norms[i][0] * off, p[1] + norms[i][1] * off]), true); x.stroke();
    }
    // shore hatching: clustered strokes out from the coast, lengths and tilt varying along the shore (hand-hatched,
    // not a ruler): a coarse noise along the arc length decides where the hatching thickens, thins out or stops
    {
      const H = A.hatch, hs = pl.cfg.seed + 41;
      let acc = 0, sArc = 0;
      x.globalAlpha = H.alpha; x.lineWidth = M(H.width); x.lineCap = "round";
      x.beginPath();
      for (let i = 0; i < n; i++) {
        const p = coast[i], q = coast[(i + 1) % n], seg = Math.hypot(q[0] - p[0], q[1] - p[1]);
        acc += seg; sArc += seg;
        if (acc < H.spacing) continue;
        acc = R.range(-0.0012, 0.0012);
        const n1 = fbm2(sArc * 34, 0.5, { seed: hs, octaves: 3, period: 4096 });
        if (n1 < 0.34) continue;
        const L = lerp(H.len[0], H.len[1], smoothstep(0.34, 0.78, n1)) * R.range(0.7, 1.1);
        const tilt = (fbm2(sArc * 21, 3.3, { seed: hs + 1, octaves: 2, period: 4096 }) - 0.5) * 0.9 + R.range(-0.08, 0.08);
        const c = Math.cos(tilt), sn = Math.sin(tilt), nm = norms[i];
        const dx = nm[0] * c - nm[1] * sn, dz = nm[0] * sn + nm[1] * c;
        x.moveTo(X(p[0] + nm[0] * 0.0022), Y(p[1] + nm[1] * 0.0022));
        x.lineTo(X(p[0] + nm[0] * 0.0022 + dx * L), Y(p[1] + nm[1] * 0.0022 + dz * L));
      }
      x.stroke();
    }
    x.globalAlpha = 1;
    // land wash + coastline
    x.fillStyle = P.land; x.globalAlpha = A.landAlpha;
    path(coast, true); x.fill();
    x.globalAlpha = 1;
    x.strokeStyle = P.sepia; x.lineWidth = M(A.coastWidth); x.lineJoin = "round";
    path(coast, true); x.stroke();
    // hills: mounds drawn in profile, hatched on the shaded (east) side
    for (const Hh of pl.hills) {
      const bx = Hh.x, bz = Hh.z + Hh.r * 0.42, w = Hh.r * 1.05, h = Hh.r * 0.95;
      const mound = [];
      for (let k = 0; k <= 24; k++) { const u = k / 24; mound.push([bx - w + 2 * w * u, bz - h * Math.sin(Math.PI * u) ** 0.85]); }
      x.fillStyle = "#c2bd84"; x.globalAlpha = 0.7; path(mound, true); x.fill();
      x.globalAlpha = 1; x.strokeStyle = P.sepia; x.lineWidth = M(A.inkWidth * 1.3); path(mound); x.stroke();
      x.lineWidth = M(A.inkWidth * 0.9); x.globalAlpha = 0.75;
      x.beginPath();
      for (let k = 0; k < 6; k++) {
        const u = 0.56 + k * 0.07, px = bx - w + 2 * w * u, top = bz - h * Math.sin(Math.PI * u) ** 0.85;
        x.moveTo(X(px), Y(top + 0.004)); x.lineTo(X(px - 0.006), Y(bz - 0.002));
      }
      x.stroke(); x.globalAlpha = 1;
    }
    // creek banks (the water itself appears in the shader)
    {
      const cp = pl.creek.pts, cum = pl.creek.cum, hw = pl.creek.hw;
      const side = (sg) => cp.map((p, i) => {
        const a = cp[Math.max(0, i - 1)], b = cp[Math.min(cp.length - 1, i + 1)];
        let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        const o = sg * (hw(cum[i]) + 0.0009);
        return [p[0] - tz * o, p[1] + tx * o];
      });
      x.strokeStyle = P.sepia; x.lineWidth = M(A.bankWidth); x.globalAlpha = 0.9;
      path(side(1)); x.stroke(); path(side(-1)); x.stroke();
      x.globalAlpha = 1;
    }
    // little tree symbols on empty land
    {
      const keep = (px, pz) => {
        if (!pl.island.insideIsland(px, pz)) return false;
        for (const c of coast) if (Math.hypot(c[0] - px, c[1] - pz) < 0.035) return false;
        if (pl.trail.closest(px, pz).d < 0.045) return false;
        if (pl.creek.closest(px, pz).d < 0.03) return false;
        for (const Hh of pl.hills) if (Math.hypot(Hh.x - px, Hh.z - pz) < Hh.r * 1.25) return false;
        for (const l of pl.landmarks) if (Math.abs(px - l.x) < l.w * 0.65 + 0.012 && pz < l.z + 0.022 && pz > l.z - l.h - 0.015) return false;
        const [xc, zc] = pl.xmark.at;
        return Math.hypot(px - xc, pz - zc) > 0.06;
      };
      let placed = 0;
      for (let tries = 0; tries < 900 && placed < A.trees; tries++) {
        const px = R.range(-0.6, 0.6), pz = R.range(-0.33, 0.3);
        if (!keep(px, pz)) continue;
        placed++;
        const s = R.range(0.85, 1.15);
        x.fillStyle = "#a9a868"; x.strokeStyle = P.sepia; x.lineWidth = M(A.inkWidth * 0.9);
        x.beginPath(); x.arc(X(px), Y(pz - 0.0085 * s), M(0.0058 * s), 0, Math.PI * 2); x.fill(); x.stroke();
        x.beginPath(); x.moveTo(X(px), Y(pz - 0.003 * s)); x.lineTo(X(px), Y(pz + 0.004 * s)); x.stroke();
      }
    }
    // sea: small wave marks
    {
      let placed = 0;
      const C = pl.cfg.compass;
      x.strokeStyle = P.sepia; x.lineWidth = M(A.inkWidth); x.globalAlpha = 0.7;
      for (let tries = 0; tries < 900 && placed < A.waves; tries++) {
        const px = R.range(-0.7, 0.7), pz = R.range(-0.47, 0.47);
        if (pl.island.insideIsland(px, pz)) continue;
        let near = false;
        for (const c of coast) if (Math.hypot(c[0] - px, c[1] - pz) < 0.05) { near = true; break; }
        if (near || Math.hypot(px - C.at[0], pz - C.at[1]) < C.r + 0.04) continue;
        if (Math.abs(px) > 0.69 || Math.abs(pz) > 0.46) continue;
        placed++;
        x.beginPath();
        for (let k = 0; k < 2; k++) {
          const cx = X(px + (k - 0.5) * 0.013), cy = Y(pz);
          x.moveTo(cx - M(0.0065), cy); x.quadraticCurveTo(cx, cy - M(0.007), cx + M(0.0065), cy);
        }
        x.stroke();
      }
      x.globalAlpha = 1;
    }
    // compass rose (sea, south-east): ring, ticks, 8 points (half filled), red north point, an N
    {
      const C = pl.cfg.compass, cx = X(C.at[0]), cy = Y(C.at[1]), r = M(C.r);
      x.strokeStyle = P.sepia; x.fillStyle = P.sepia;
      x.lineWidth = M(0.0016); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
      x.lineWidth = M(0.0009); x.beginPath(); x.arc(cx, cy, r * 0.9, 0, Math.PI * 2); x.stroke();
      x.beginPath();
      for (let k = 0; k < 32; k++) {
        const a = (k / 32) * Math.PI * 2, l = k % 4 === 0 ? 0.1 : 0.05;
        x.moveTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9); x.lineTo(cx + Math.cos(a) * r * (0.9 + l), cy + Math.sin(a) * r * (0.9 + l));
      }
      x.stroke();
      const point = (ang, len, wid, fillL, fillR) => {
        const tip = [cx + Math.cos(ang) * len, cy + Math.sin(ang) * len];
        const l = [cx + Math.cos(ang - Math.PI / 2) * wid, cy + Math.sin(ang - Math.PI / 2) * wid];
        const rr = [cx + Math.cos(ang + Math.PI / 2) * wid, cy + Math.sin(ang + Math.PI / 2) * wid];
        for (const [side, f] of [[l, fillL], [rr, fillR]]) {
          x.beginPath(); x.moveTo(cx, cy); x.lineTo(...tip); x.lineTo(...side); x.closePath();
          x.fillStyle = f; x.fill(); x.lineWidth = M(0.001); x.stroke();
        }
      };
      for (let k = 0; k < 4; k++) point(Math.PI / 4 + (k * Math.PI) / 2, r * 0.6, r * 0.11, P.sepia, P.parchment);
      for (let k = 0; k < 4; k++) {
        const ang = -Math.PI / 2 + (k * Math.PI) / 2;
        point(ang, r * 0.86, r * 0.15, k === 0 ? P.compassRed : P.sepia, P.parchment);
      }
      x.beginPath(); x.arc(cx, cy, r * 0.07, 0, Math.PI * 2); x.fillStyle = P.parchment; x.fill(); x.stroke();
      x.fillStyle = P.sepia; x.font = `700 ${Math.round(M(0.034))}px Georgia, "Times New Roman", serif`;
      x.textAlign = "center"; x.textBaseline = "alphabetic";
      x.fillText("N", cx, cy - r * 1.06);
    }
    // double border rule
    {
      const B = A.border, hw = pl.W / 2 - B.inset, hd = pl.D / 2 - B.inset;
      x.strokeStyle = P.sepia; x.globalAlpha = 0.8;
      x.lineWidth = M(B.w1); x.strokeRect(X(-hw), Y(-hd), M(2 * hw), M(2 * hd));
      x.lineWidth = M(B.w2); x.strokeRect(X(-hw + B.gap), Y(-hd + B.gap), M(2 * hw - 2 * B.gap), M(2 * hd - 2 * B.gap));
      x.globalAlpha = 1;
    }
    // stains: one tea ring, one blot
    {
      x.strokeStyle = "rgba(150,98,42,0.2)"; x.lineWidth = M(0.0045);
      x.beginPath(); x.arc(X(-0.6), Y(-0.36), M(0.058), 0.3, Math.PI * 2 - 0.5); x.stroke();
      x.fillStyle = "rgba(150,98,42,0.06)"; x.beginPath(); x.arc(X(-0.6), Y(-0.36), M(0.056), 0, Math.PI * 2); x.fill();
      x.fillStyle = "rgba(120,80,35,0.1)"; x.beginPath(); x.ellipse(X(0.25), Y(0.43), M(0.03), M(0.02), 0.4, 0, Math.PI * 2); x.fill();
    }
    // fold creases: a worn light line with a darker shoulder
    {
      const K = pl.cfg.paper.crease;
      x.strokeStyle = "rgba(255,250,236,0.45)"; x.lineWidth = M(0.0032);
      x.beginPath(); x.moveTo(X(K.x), 0); x.lineTo(X(K.x), Hc); x.moveTo(0, Y(K.z)); x.lineTo(Wc, Y(K.z)); x.stroke();
      x.strokeStyle = "rgba(110,78,40,0.16)"; x.lineWidth = M(0.0014);
      x.beginPath(); x.moveTo(X(K.x + 0.0028), 0); x.lineTo(X(K.x + 0.0028), Hc); x.moveTo(0, Y(K.z + 0.0028)); x.lineTo(Wc, Y(K.z + 0.0028)); x.stroke();
    }
    // burnt, darkened edge: many soft strokes along the torn outline (clipped to the sheet)
    {
      const Bn = A.burn;
      x.strokeStyle = P.burn; x.lineJoin = "round";
      for (let k = 0; k < Bn.steps; k++) {
        x.globalAlpha = Bn.alpha; x.lineWidth = M(Bn.width * (1 - k / Bn.steps));
        path(pl.paper.outline, true); x.stroke();
      }
      x.globalAlpha = 0.9; x.strokeStyle = Bn.rimColor; x.lineWidth = M(Bn.rim);
      path(pl.paper.outline, true); x.stroke();
      x.globalAlpha = 1;
    }
    x.restore();
    return c;
  }

  // ---------------------------------------------------------------- GPU data textures from the plan
  function halfTex(data, w, h, format = THREE.RGBAFormat) {
    const half = new Uint16Array(data.length);
    for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
    const tex = new THREE.DataTexture(half, w, h, format, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }
  function noiseTex() {
    const N = 256, d = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const v = fbm2(i / 16, j / 16, { seed: 909, octaves: 3, period: 16 }), o = (j * N + i) * 4;
      d[o] = d[o + 1] = d[o + 2] = Math.round(255 * v); d[o + 3] = 255;
    }
    const tex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  // ---------------------------------------------------------------- parchment
  function parchment(pl, U) {
    const G = pl.paper.grid, nx = G.nx, nz = G.nz;
    const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = G.x0 + i * G.dx, z = G.z0 + j * G.dz;
      pos[k * 3] = x; pos[k * 3 + 1] = pl.paper.heights[k]; pos[k * 3 + 2] = z;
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
    const cv = paperCanvas(pl);
    const tex = canvasTexture(cv, { anisotropy: 8 });
    const m = materials.paper.clone();
    m.map = tex; m.alphaTest = 0.5; m.side = THREE.DoubleSide;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vPXZ;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPXZ = position.xz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + INK_GLSL)
        .replace("#include <map_fragment>", "#include <map_fragment>\n" + INK_APPLY)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, uWetRough, inkWet);");
    };
    m.customProgramCacheKey = () => "treasure-parchment";
    const mesh = new THREE.Mesh(geo, m);
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = "parchment";
    // torn edge wall: the sheet's thickness
    const O = pl.paper.outline, th = pl.cfg.paper.thick, n = O.length;
    const wp = new Float32Array(n * 2 * 3), wn = new Float32Array(n * 2 * 3), wi = [];
    for (let i = 0; i < n; i++) {
      const p = O[i], a = O[(i - 1 + n) % n], b = O[(i + 1) % n];
      let ex = b[1] - a[1], ez = -(b[0] - a[0]); // outward for a clockwise-from-above outline (x east, z south)
      const l = Math.hypot(ex, ez) || 1; ex /= l; ez /= l;
      const h = pl.paper.heightAt(p[0], p[1]);
      wp.set([p[0], h - 0.0001, p[1], p[0], Math.max(0.0002, h - th), p[1]], i * 6);
      wn.set([ex, 0, ez, ex, 0, ez], i * 6);
      const j = (i + 1) % n;
      wi.push(i * 2, i * 2 + 1, j * 2, j * 2, i * 2 + 1, j * 2 + 1);
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.BufferAttribute(wp, 3));
    wg.setAttribute("normal", new THREE.BufferAttribute(wn, 3));
    wg.setIndex(wi);
    const em = materials.paperEdge.clone(); em.side = THREE.DoubleSide;
    const wall = new THREE.Mesh(wg, em);
    wall.castShadow = wall.receiveShadow = true;
    wall.name = "parchment-edge";
    return { mesh, wall, texture: tex, canvas: cv };
  }

  // ---------------------------------------------------------------- landmark cards: ink art printed on a cut-out
  const artCache = {};
  function cardArt(kind) {
    if (artCache[kind]) return artCache[kind];
    const C = spec.cards, CF = plan.PLAN_DEFAULTS.cards;
    const out = plan.cardOutline(kind, CF.margin, CF.res);
    const bb = out.bbox, A = plan.CARD_ART[kind], f = plan.cardSdf(kind);
    const W = Math.round(bb.w * C.ppm), H = Math.round(bb.h * C.ppm);
    const cv = newCanvas(W, H), x = cv.getContext("2d");
    const img = x.createImageData(W, H);
    const cc = (h) => { const c = col(h); c.convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; };
    const paper = cc(P.card), ink = cc(P.sepia);
    const wash = { oak: [cc("#9fa95d"), cc("#a98458")], rock: [cc("#c4bdab"), cc("#b5ac97")], palm: [cc("#86a855"), cc("#b48c58")] }[kind];
    const px = 1 / C.ppm, lw = C.outline;
    // sub-shapes (canopy vs trunk etc.) to pick the wash colour and the shading
    const trunkDist = (X, Y) => {
      if (kind === "oak") { const T = A.trunk; const u = clamp((Y - T.y0) / (T.y1 - T.y0)); return Math.max(Math.abs(X) - lerp(T.w0, T.w1, u) - T.flare * (1 - smoothstep(0, 0.018, Y)) ** 2, Y - T.y1); }
      if (kind === "palm") {
        let d = 1;
        for (let i = 0; i < A.trunk.length - 1; i++) {
          const [ax, ay] = A.trunk[i], [bx, by] = A.trunk[i + 1], ex = bx - ax, ey = by - ay;
          const u = clamp(((X - ax) * ex + (Y - ay) * ey) / (ex * ex + ey * ey));
          d = Math.min(d, Math.hypot(X - ax - ex * u, Y - ay - ey * u) - lerp(A.trunkR[0], A.trunkR[1], i / 2));
        }
        return d;
      }
      return 1;
    };
    const shadeAt = (X, Y) => {
      // light from the upper left: shade where the local surface faces lower right
      if (kind === "oak") {
        let best = 1e9, s = 0;
        for (const [cx, cy, r] of A.canopy) { const d = Math.hypot(X - cx, Y - cy) - r; if (d < best) { best = d; s = ((X - cx) * 0.62 - (Y - cy) * 0.78) / r; } }
        return s;
      }
      if (kind === "rock") { const [cx, cy, rx, ry] = A.cranium; return ((X - cx) / rx) * 0.7 - ((Y - cy) / ry) * 0.45; }
      return (X - A.crown[0]) / 0.04 - 0.2;
    };
    for (let j = 0; j < H; j++) {
      const Y = bb.maxY - (j + 0.5) * px;
      for (let i = 0; i < W; i++) {
        const X = bb.minX + (i + 0.5) * px, d = f(X, Y), o = (j * W + i) * 4;
        let c = paper;
        if (d < 0.0006) {
          const tr = trunkDist(X, Y) < 0;
          c = tr ? wash[1] : wash[0];
          // hatching in the shaded part (coarse, 45 degrees)
          const sh = shadeAt(X, Y);
          if (!tr && sh > 0.25) {
            const hv = Math.abs((((X + Y) / C.hatch) % 1 + 1) % 1 - 0.5) * C.hatch;
            const k = clamp(1 - (hv - C.hatchW * lerp(0.5, 1.3, clamp((sh - 0.25) / 0.6))) / px);
            c = c.map((v, q) => lerp(v, ink[q], 0.75 * k));
          }
          if (tr) { // trunk shading: darker on the right
            const k = kind === "oak" ? smoothstep(-0.002, 0.008, X) : smoothstep(0.0, 0.016, X - 0.004 - Y * 0.12);
            c = c.map((v, q) => lerp(v, ink[q], 0.28 * k));
          }
        }
        // ink outline with analytic AA
        const e = Math.abs(d) - lw / 2, k = clamp(0.5 - e / px);
        c = c.map((v, q) => lerp(v, ink[q], k));
        img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    // details with paths (card metres -> canvas px)
    const cx = (X) => (X - bb.minX) * C.ppm, cy = (Y) => (bb.maxY - Y) * C.ppm, M = (m) => m * C.ppm;
    x.strokeStyle = P.sepia; x.fillStyle = P.sepia; x.lineCap = "round"; x.lineJoin = "round";
    if (kind === "oak") {
      x.lineWidth = M(0.0009);
      x.beginPath();
      // bark lines and two branches into the canopy
      for (const [x0, y0, x1, y1] of [[-0.003, 0.006, -0.002, 0.05], [0.003, 0.012, 0.004, 0.044], [0, 0.03, -0.018, 0.068], [0.001, 0.034, 0.02, 0.07]]) {
        x.moveTo(cx(x0), cy(y0)); x.quadraticCurveTo(cx((x0 + x1) / 2 + 0.002), cy((y0 + y1) / 2), cx(x1), cy(y1));
      }
      x.stroke();
      // leaf scallops inside the canopy
      x.lineWidth = M(0.0008);
      const R2 = rng(41);
      for (let k = 0; k < 22; k++) {
        const a = R2.range(0, Math.PI * 2), rr = R2.range(0.008, 0.034), px0 = Math.cos(a) * rr * 1.2, py0 = 0.09 + Math.sin(a) * rr;
        x.beginPath(); x.arc(cx(px0), cy(py0), M(0.0042), Math.PI * 0.15, Math.PI * 0.85); x.stroke();
      }
    } else if (kind === "rock") {
      for (const [ex, ey, rx, ry] of A.eyes) {
        x.beginPath(); x.ellipse(cx(ex), cy(ey), M(rx), M(ry), ex < 0 ? 0.18 : -0.18, 0, Math.PI * 2); x.fill();
      }
      const [nx0, ny0, nr] = A.nose;
      x.beginPath(); x.moveTo(cx(nx0), cy(ny0 + nr)); x.lineTo(cx(nx0 - nr * 0.9), cy(ny0 - nr * 0.9)); x.lineTo(cx(nx0 + nr * 0.9), cy(ny0 - nr * 0.9)); x.closePath(); x.fill();
      // teeth and cracks
      x.lineWidth = M(0.0009);
      x.beginPath();
      x.moveTo(cx(-0.018), cy(0.019)); x.lineTo(cx(0.018), cy(0.019));
      for (let k = -2; k <= 2; k++) { x.moveTo(cx(k * 0.0072), cy(0.0235)); x.lineTo(cx(k * 0.0072), cy(0.0145)); }
      x.moveTo(cx(-0.03), cy(0.075)); x.lineTo(cx(-0.022), cy(0.067)); x.lineTo(cx(-0.026), cy(0.06));
      x.moveTo(cx(0.028), cy(0.07)); x.lineTo(cx(0.036), cy(0.062));
      x.moveTo(cx(-0.045), cy(0.006)); x.lineTo(cx(-0.03), cy(0.011)); x.moveTo(cx(0.03), cy(0.009)); x.lineTo(cx(0.046), cy(0.005));
      x.stroke();
    } else {
      // palm: trunk rings, frond midribs and leaflet strokes, coconuts
      x.lineWidth = M(0.0008);
      x.beginPath();
      for (let k = 1; k < 10; k++) {
        const u = k / 10, i = Math.min(2, Math.floor(u * 3)), uu = u * 3 - i;
        const [ax, ay] = A.trunk[i], [bx, by] = A.trunk[i + 1];
        const px0 = lerp(ax, bx, uu), py0 = lerp(ay, by, uu), r = lerp(A.trunkR[0], A.trunkR[1], u);
        x.moveTo(cx(px0 - r), cy(py0 + 0.0012)); x.quadraticCurveTo(cx(px0), cy(py0 - 0.0016), cx(px0 + r), cy(py0 + 0.0012));
      }
      x.stroke();
      for (const fp of plan.palmFronds(A)) {
        x.lineWidth = M(0.0009);
        x.beginPath(); fp.forEach(([X, Y], i) => (i ? x.lineTo(cx(X), cy(Y)) : x.moveTo(cx(X), cy(Y)))); x.stroke();
        x.lineWidth = M(0.0006);
        x.beginPath();
        for (let k = 1; k < 4; k++) {
          const [X0, Y0] = fp[k], [X1, Y1] = fp[k + 1], tx = X1 - X0, ty = Y1 - Y0, l = Math.hypot(tx, ty) || 1;
          for (const sg of [-1, 1]) { x.moveTo(cx(X0), cy(Y0)); x.lineTo(cx(X0 + (tx / l) * 0.004 - (ty / l) * 0.005 * sg), cy(Y0 + (ty / l) * 0.004 + (tx / l) * 0.005 * sg)); }
        }
        x.stroke();
      }
      x.fillStyle = "#5b3a1e";
      for (const [ox, oy] of [[-0.004, -0.006], [0.003, -0.0075], [0.009, -0.005]]) { x.beginPath(); x.arc(cx(A.crown[0] + ox), cy(A.crown[1] + oy), M(0.0034), 0, Math.PI * 2); x.fill(); x.stroke(); }
    }
    const tex = canvasTexture(cv, { anisotropy: 8 });
    const shape = new THREE.Shape(out.loop.map(([X, Y]) => new THREE.Vector2(X, Y)));
    const front = materials.cardFront.clone(); front.map = tex;
    artCache[kind] = { shape, front, back: materials.cardBack, edge: materials.cardEdge, bbox: bb };
    return artCache[kind];
  }

  /** landmark(lm) -> Group at the base line (hinge), yawed; userData.setAngle(a): a = pi/2 flat (art up), 0 standing */
  function landmark(lm) {
    const art = cardArt(lm.kind), th = plan.PLAN_DEFAULTS.cards.thick;
    const card = cardMesh(art.shape, { thickness: th, front: art.front, back: art.back, edge: art.edge, normalizedUV: true, curveSegments: 4 });
    card.position.z = th / 2;
    if (lm.flip) card.scale.x = -1;
    const pivot = new THREE.Group();
    pivot.add(card);
    const g = new THREE.Group();
    g.add(pivot);
    g.position.set(lm.x, lm.y, lm.z);
    g.rotation.y = lm.yaw;
    g.name = `card-${lm.id}`;
    g.userData.setAngle = (a) => { pivot.rotation.x = -a; };
    g.userData.setAngle(Math.PI / 2);
    return g;
  }

  // ---------------------------------------------------------------- quill (tip at the origin, shaft along +Y before leaning)
  // A stripped quill: a long slim barrel with the feather left only near the top, so it hides little of the map.
  function quill() {
    const Q = spec.quill, g = new THREE.Group();
    const nibG = new THREE.ConeGeometry(Q.barrelR[1] * 1.05, 0.016, 16, 1, false);
    nibG.rotateX(Math.PI); nibG.translate(0, 0.008, 0);
    const nib = new THREE.Mesh(nibG, materials.nib);
    const barG = new THREE.CylinderGeometry(Q.barrelR[0], Q.barrelR[1], Q.len - 0.011, 16);
    barG.translate(0, 0.011 + (Q.len - 0.011) / 2, 0);
    const bar = new THREE.Mesh(barG, materials.barrel);
    // vane: a cupped strip either side of the barrel, feather art on a canvas (alpha = the feather outline)
    const [v0, v1] = Q.vane, [wl, wr] = Q.vaneW, VW = 128, VH = 512;
    const cv = newCanvas(VW, VH), x = cv.getContext("2d");
    x.clearRect(0, 0, VW, VH);
    const half = VW / 2, scale = half / Math.max(wl, wr);
    const widthAt = (u, w) => w * Math.sin(Math.PI * clamp(u) ** 0.62) ** 0.7;
    x.beginPath();
    for (let k = 0; k <= 64; k++) { const u = k / 64; x.lineTo(half - widthAt(u, wl) * scale, VH - u * VH); }
    for (let k = 64; k >= 0; k--) { const u = k / 64; x.lineTo(half + widthAt(u, wr) * scale, VH - u * VH); }
    x.closePath();
    const grd = x.createLinearGradient(0, VH, 0, 0);
    grd.addColorStop(0, "#efe6d4"); grd.addColorStop(0.5, "#fbf7ee"); grd.addColorStop(1, "#ffffff");
    x.fillStyle = grd; x.fill();
    x.save(); x.clip();
    x.fillStyle = "rgba(122,84,50,0.55)";
    for (const [a, b] of [[0.1, 0.2], [0.34, 0.4]]) x.fillRect(0, VH - b * VH, VW, (b - a) * VH);
    x.fillStyle = "rgba(70,50,35,0.55)"; x.fillRect(0, 0, VW, 0.07 * VH);
    x.strokeStyle = "rgba(150,130,105,0.4)"; x.lineWidth = 2;
    x.beginPath();
    for (let y = 0; y < VH + 100; y += 12) { x.moveTo(half, y); x.lineTo(0, y - 60); x.moveTo(half, y); x.lineTo(VW, y - 45); }
    x.stroke();
    x.globalCompositeOperation = "destination-out";
    x.lineWidth = 4;
    for (const [u, side] of [[0.45, -1], [0.62, 1], [0.78, -1]]) {
      const y = VH - u * VH; x.beginPath(); x.moveTo(half + side * 16, y); x.lineTo(half + side * VW, y - 40); x.stroke();
    }
    x.restore();
    x.strokeStyle = "#eee5d2"; x.lineWidth = 4; x.beginPath(); x.moveTo(half, VH); x.lineTo(half, 0); x.stroke();
    const vtex = canvasTexture(cv, { anisotropy: 8 });
    const vg = new THREE.PlaneGeometry(2 * Math.max(wl, wr), v1 - v0, 6, 16);
    const pa = vg.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const X = pa.getX(i), Y = pa.getY(i), u = (Y + (v1 - v0) / 2) / (v1 - v0);
      pa.setXYZ(i, X, Y + (v0 + v1) / 2, -0.1 * X * X / Math.max(wl, wr) - 0.006 * u * u);
    }
    vg.computeVertexNormals();
    const vm = materials.vane.clone(); vm.map = vtex; vm.alphaTest = 0.5; vm.side = THREE.DoubleSide;
    const vane = new THREE.Mesh(vg, vm);
    vane.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: vtex, alphaTest: 0.5 });
    for (const m of [nib, bar, vane]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
    // orientation: shaft along Q.lean; the vane's face turned toward Q.face (roughly the camera)
    const Y = new THREE.Vector3(...Q.lean).normalize(), F = new THREE.Vector3(...Q.face).normalize();
    const Z = F.sub(Y.clone().multiplyScalar(F.dot(Y))).normalize(), X = new THREE.Vector3().crossVectors(Y, Z);
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    g.name = "quill";
    return g;
  }

  // ---------------------------------------------------------------- wax blot (a lathe dome with a wobbly rim)
  function waxBlot() {
    const Wx = spec.wax, prof = [];
    const pts = [[1.0, 0.0], [0.985, 0.16], [0.93, 0.38], [0.84, 0.58], [0.7, 0.76], [0.5, 0.9], [0.25, 0.98], [0, 1]];
    for (const [r, h] of pts) prof.push(new THREE.Vector2(r * Wx.r, h * Wx.h));
    const geo = new THREE.LatheGeometry(prof, 64);
    const pa = geo.attributes.position, R = rng(5150);
    const amp = [0, 0.05, 0.04, 0.03, 0.025].map((a) => [a, R.range(0, 6.28)]);
    for (let i = 0; i < pa.count; i++) {
      const X = pa.getX(i), Z = pa.getZ(i), Y = pa.getY(i), r = Math.hypot(X, Z);
      if (r < 1e-6) continue;
      const a = Math.atan2(Z, X);
      let f = 1;
      amp.forEach(([am, ph], k) => { f += am * Math.sin((k + 2) * a + ph); });
      f += 0.18 * Math.exp(-(((a - 0.9 + Math.PI) % (2 * Math.PI) - Math.PI) ** 2) / 0.02) + 0.12 * Math.exp(-(((a + 2.2 + Math.PI) % (2 * Math.PI) - Math.PI) ** 2) / 0.015);
      const k = r / Wx.r;
      pa.setXYZ(i, X * f, Y * (1 - 0.15 * k * k), Z * f);
    }
    geo.computeVertexNormals();
    const wm = materials.wax.clone(); wm.side = THREE.DoubleSide;
    const m = new THREE.Mesh(geo, wm);
    m.castShadow = m.receiveShadow = true;
    m.name = "wax";
    return m;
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
      // grow early / shrink late, so neither line is ever clipped by the plate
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
   * treasureMap(pl) -> { group, parchment, cards, quill, wax, uniforms, update(t, { camDist }) }  (adds itself to the scene)
   */
  function treasureMap(pl) {
    const group = new THREE.Group(); group.name = "treasure-map";
    group.add(table());
    const I = spec.ink, TR = pl.trail, CR = pl.creek;
    const tF = halfTex(pl.trailField(1152, 768), 1152, 768);
    const cF = halfTex(pl.creekField(1152, 768), 1152, 768);
    const passN = 2048, pT = halfTex(pl.passTable(passN), passN, 1, THREE.RedFormat);
    const S = pl.xmark.strokes;
    const U = {
      uTrailF: { value: tF }, uCreekF: { value: cF }, uPassT: { value: pT }, uNoise: { value: noiseTex() },
      uPaper: { value: new THREE.Vector2(pl.W, pl.D) },
      uT: { value: 0 }, uHead: { value: -1 }, uP: { value: TR.P }, uDashL: { value: TR.Ldash }, uC0: { value: TR.c0 },
      uHalfW: { value: I.halfWidth }, uWScale: { value: 1 }, uLen: { value: TR.length }, uKmax: { value: TR.kMax },
      uKg0: { value: TR.kG0 }, uKg1: { value: TR.kG1 }, uBloom: { value: I.bloom }, uWetFor: { value: I.wetFor },
      uFlood: { value: 0 }, uCreekLen: { value: CR.length }, uHw0: { value: pl.cfg.creek.hw0 }, uHw1: { value: pl.cfg.creek.hw1 },
      uX1: { value: new THREE.Vector4(...S[0].a, ...S[0].b) }, uX2: { value: new THREE.Vector4(...S[1].a, ...S[1].b) },
      uXP: { value: new THREE.Vector2(0, 0) }, uXW: { value: I.xWidth }, uXT: { value: S[0].t0 }, uWetRough: { value: I.wetRough },
      cTrail: { value: col(P.trail) }, cTrailRim: { value: col(P.trailRim) }, cWater: { value: col(P.water) }, cWaterEdge: { value: col(P.waterEdge) },
      cX: { value: col(P.xInk) }, cBack: { value: col(P.parchmentBack) },
    };
    const sheet = parchment(pl, U);
    group.add(sheet.mesh, sheet.wall);
    const cards = pl.landmarks.map((l) => { const c = landmark(l); group.add(c); return c; });
    const qu = quill(); group.add(qu);
    const wax = waxBlot(); group.add(wax);
    const [xc, zc] = pl.xmark.at, waxY = pl.paper.heightAt(xc, zc);
    stage.scene.add(group);
    stage.renderer.initTexture(sheet.texture);

    function update(t, o = {}) {
      U.uT.value = t;
      U.uHead.value = t < pl.cfg.timing.penIn[1] ? -1 : pl.head(t);
      U.uFlood.value = CR.flood(t);
      U.uXP.value.set(pl.xmark.strokeP(0, t), pl.xmark.strokeP(1, t));
      const W = I.widen;
      U.uWScale.value = lerp(1, W.max, smoothstep(W.near, W.far, o.camDist ?? W.near));
      pl.landmarks.forEach((l, i) => cards[i].userData.setAngle(pl.standAngle(l, t)));
      const pn = pl.pen(t);
      qu.visible = pn.visible;
      qu.position.set(pn.x, pl.paper.heightAt(pn.x, pn.z) + pn.lift, pn.z);
      const b = pl.blot(t);
      wax.visible = b.visible;
      wax.position.set(xc, waxY - 0.0003 + b.drop, zc);
      wax.scale.set(Math.max(1e-4, b.sxz), Math.max(1e-4, b.sy), Math.max(1e-4, b.sxz));
    }
    return { group, parchment: sheet, cards, quill: qu, wax, uniforms: U, update };
  }

  const props = { table, landmark, quill, waxBlot, caption, treasureMap };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan, motion: plan,
  };
}
