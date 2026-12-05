// styles/holo-foil/style.js — "Holo Foil" (style contract, kit-api §3).
//
// Each card is a rounded slab (kit shapes.cardGeometry) with three materials: a printed back, white card-stock edges and
// a FOIL front. The foil front is one ShaderMaterial: per pixel it reads two baked canvases — the ink (transparent tints
// and opaque keylines/panels) and the GRATING map (the groove direction of each region, encoded as (cos 2phi, sin 2phi),
// and how much foil shows) — then evaluates the reflection-grating equation from foil.js for the key light and the eye:
// u = (L+V).g, w = (L+V).b, colour = spectral(d|u|/m) * exp(-(w/sigma)^2). The embossed silver frame is analytic
// (rounded-rect distance: a raised ridge that tilts the normal, grooves running along the frame). The flat card's
// tangent frame comes from its model matrix (the cards are flat, so no computeTangents is needed).
// Nothing here animates itself: the scene calls card.userData.setPose(pose) and macro.userData.update(state).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { canvasTexture, paperTexture, uploadTexture } from "../../kit/textures.js";
import { shapes, cardGeometry } from "../../kit/shapes.js";
import { GLSL_SAFE } from "../../kit/materials.js";
import { clamp, ease } from "../../kit/time.js";
import * as foil from "./foil.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const { CARD, OPTICS } = foil;

// ------------------------------------------------------------------------------------------------ GLSL
const FOIL_VS = /* glsl */ `
varying vec2 vUv; varying vec3 vW; varying vec3 vT; varying vec3 vB; varying vec3 vN;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vT = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
  vB = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FOIL_FS = /* glsl */ `
varying vec2 vUv; varying vec3 vW; varying vec3 vT; varying vec3 vB; varying vec3 vN;
uniform sampler2D uArt, uGrat;
uniform vec3 uL, uKey, uSilver, uSkyCol, uGroundCol;
uniform vec4 uOpt;      // d (nm), sigma, order-1 gain, order-2 gain
uniform vec4 uCard;     // w, h, corner r, emboss
uniform vec4 uFrame;    // border, frame inner edge, diffGain, frameTint
uniform vec4 uEnv;      // envTop, envHorizon, glint power, glint level
uniform vec4 uInk;      // ink ambient, ink key, sky level, ground level
uniform vec3 uFrameTint;
uniform vec3 uChirp;    // amount, direction (card plane): groove spacing d * (1 + amount * q), q = -1..1 along it
${GLSL_SAFE}
float sdRound(vec2 p) {
  vec2 q = abs(p) - (uCard.xy * 0.5 - vec2(uCard.z));
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uCard.z;
}
float gss(float x, float m, float s) { float k = (x - m) / s; return exp(-k * k); }
vec3 spectral(float l) {
  float e = smoothstep(380.0, 415.0, l) * (1.0 - smoothstep(680.0, 720.0, l));
  return e * vec3(gss(l, 610.0, 48.0) + 0.55 * gss(l, 660.0, 38.0) + 0.32 * gss(l, 425.0, 26.0),
                  gss(l, 540.0, 46.0) + 0.18 * gss(l, 600.0, 30.0),
                  gss(l, 455.0, 38.0) + 0.12 * gss(l, 500.0, 30.0));
}
vec3 diffract(float u, float w, float d) {
  float k = w / uOpt.y;
  float gate = exp(-k * k);
  return (spectral(d * abs(u)) * uOpt.z + spectral(d * abs(u) * 0.5) * uOpt.w) * gate;
}
void main() {
  vec3 V = safeNorm(cameraPosition - vW);
  vec3 T = safeNorm(vT), B = safeNorm(vB), N0 = safeNorm(vN);
  vec2 p = (vUv - 0.5) * uCard.xy;
  // ---- frame band: analytic distance, inward normal, emboss ridge
  float sd = sdRound(p);
  float inset = -sd;
  const float e = 0.0006;
  vec2 gd = vec2(sdRound(p + vec2(e, 0.0)) - sdRound(p - vec2(e, 0.0)), sdRound(p + vec2(0.0, e)) - sdRound(p - vec2(0.0, e)));
  vec2 out2 = gd / max(length(gd), 1e-6);                         // outward 2D normal of the outline
  float f0 = uFrame.x, f1 = uFrame.y;
  float band = smoothstep(f0, f0 + 0.002, inset) * (1.0 - smoothstep(f1 - 0.002, f1, inset));
  float s01 = clamp((inset - f0) / (f1 - f0), 0.0, 1.0);
  float slope = uCard.w * cos(3.14159265 * s01) * band;           // a raised rounded ridge
  vec3 N = safeNorm(N0 + (T * out2.x + B * out2.y) * slope);
  // ---- maps
  vec4 art = texture2D(uArt, vUv);
  vec3 gm = texture2D(uGrat, vUv).rgb;
  vec2 cs = gm.rg * 2.0 - 1.0;
  float conf = smoothstep(0.15, 0.55, length(cs));
  float th = 0.5 * atan(cs.y, cs.x + 1e-5);
  vec2 g = mix(vec2(cos(th), sin(th)), out2, band);              // the frame's grooves run along the frame
  float foilAmt = max(gm.b * (1.0 - band), band) * step(f0, inset);
  // ---- grating: u along g, w along the grooves, in the card's own plane (unbumped: the grooves follow the sheet)
  vec3 S = uL + V;
  float sT = dot(S, T), sB = dot(S, B);
  float u = sT * g.x + sB * g.y;
  float w = -sT * g.y + sB * g.x;
  float dEff = uOpt.x * (1.0 + uChirp.x * dot(p, uChirp.yz) / (0.5 * length(uCard.xy)));
  vec3 rainbow = diffract(u, w, dEff) * uKey * uFrame.z * mix(conf, 1.0, band);
  // ---- silver: mirror of a dim ceiling and a brighter horizon, plus a narrow key glint
  vec3 r = reflect(-V, N);
  float env = mix(uEnv.y, uEnv.x, smoothstep(0.05, 0.95, r.y));
  float glint = safePow(max(dot(r, uL), 0.0), uEnv.z) * uEnv.w;
  vec3 silver = uSilver * env + uKey * glint;
  float rb = clamp(max(rainbow.r, max(rainbow.g, rainbow.b)), 0.0, 1.0);
  vec3 foilCol = (silver * (1.0 - 0.6 * rb) + rainbow) * mix(vec3(1.0), art.rgb, art.a);   // colour replaces the grey
  foilCol = mix(foilCol, foilCol * uFrameTint, band * uFrame.w);
  // ---- printed ink (opaque where there is no foil)
  float ndl = max(dot(N, uL), 0.0);
  vec3 sky = mix(uGroundCol, uSkyCol, 0.5 + 0.5 * N.y);
  vec3 inkCol = art.rgb * (sky * uInk.x + uKey * ndl * uInk.y);
  inkCol += uKey * safePow(max(dot(r, uL), 0.0), 60.0) * 0.08;   // a soft satin sheen on the print
  vec3 col = mix(inkCol, foilCol, foilAmt);
  gl_FragColor = vec4(col, 1.0);
}`;

const BEAM_FS = /* glsl */ `uniform vec3 uCol; uniform float uLevel; varying vec2 vUv;
void main() { float k = 1.0 - abs(vUv.x - 0.5) * 2.0; gl_FragColor = vec4(uCol * uLevel * (0.35 + 0.65 * k * k), 1.0); }`;
const BEAM_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// ------------------------------------------------------------------------------------------------ painters
const dirColor = (phi, foilAmt = 1) => {
  const a = (2 * phi * Math.PI) / 180;
  return `rgb(${Math.round(127.5 + 127.5 * Math.cos(a))},${Math.round(127.5 + 127.5 * Math.sin(a))},${Math.round(255 * foilAmt)})`;
};
function roundRectPath(x, x0, y0, w, h, r) { x.beginPath(); x.roundRect(x0, y0, w, h, r); }

/** paintCard(design, ppm) -> { art, grat } canvases (art: sRGB ink + tint alpha; grat: linear groove direction + foil) */
function paintCard(D, ppm) {
  const W = Math.round(CARD.w * ppm), H = Math.round(CARD.h * ppm);
  const X = (x) => (x + CARD.w / 2) * ppm, Y = (y) => (CARD.h / 2 - y) * ppm;
  const art = newCanvas(W, H), grat = newCanvas(W, H);
  const a = canvas2d(art), g = canvas2d(grat);
  const f0 = CARD.frame[0] * ppm, f1 = CARD.frame[1] * ppm, R = CARD.r * ppm;
  const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(X(px), Y(py)) : ctx.moveTo(X(px), Y(py)))); ctx.closePath(); };
  // ---- grating: interior = background field (stripes or sunburst), then the region polygons; border = no foil
  if (D.bg === "sun") {
    const img = g.createImageData(W, H), d = img.data;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / ppm - CARD.w / 2 - D.sun[0], y = CARD.h / 2 - (j + 0.5) / ppm - D.sun[1];
      const a2 = 2 * Math.atan2(y, x), k = (j * W + i) * 4;
      d[k] = Math.round(127.5 + 127.5 * Math.cos(a2)); d[k + 1] = Math.round(127.5 + 127.5 * Math.sin(a2)); d[k + 2] = 255; d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  } else {
    g.fillStyle = dirColor(D.bg, 1); g.fillRect(0, 0, W, H);
  }
  if (D.foil === "window") {
    // printed field outside the window: no foil
    const [x0, y0, x1, y1] = D.window;
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.roundRect(X(x0), Y(y1), (x1 - x0) * ppm, (y1 - y0) * ppm, 0.02 * ppm); g.clip("evenodd");
    g.fillStyle = "rgb(128,128,0)"; g.fillRect(0, 0, W, H); g.restore();
  }
  for (const q of D.polys) { g.fillStyle = dirColor(q.phi, 1); poly(g, q.pts); g.fill(); }
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.roundRect(f0, f0, W - 2 * f0, H - 2 * f0, Math.max(1, R - f0)); g.clip("evenodd");
  g.fillStyle = "rgb(128,128,0)"; g.fillRect(0, 0, W, H); g.restore();

  // ---- art
  a.clearRect(0, 0, W, H);
  const border = D.border ?? D.palette?.border ?? "#1a1d4a";
  a.fillStyle = border; a.fillRect(0, 0, W, H);
  // frame band: a light tint over the silver (the shader's frame mask decides where the band is)
  a.save(); roundRectPath(a, f0, f0, W - 2 * f0, H - 2 * f0, Math.max(1, R - f0)); a.clip();
  a.clearRect(0, 0, W, H);
  a.fillStyle = `rgba(233,236,245,0.25)`; a.fillRect(0, 0, W, H);
  a.restore();
  a.save(); roundRectPath(a, f1, f1, W - 2 * f1, H - 2 * f1, Math.max(1, R - f1 + 2)); a.clip();
  a.clearRect(0, 0, W, H);
  if (D.foil === "full") {
    const gr = a.createLinearGradient(0, f1, 0, H - f1);
    const al = D.tint.alpha;
    const rgba = (hex, k) => { const c = new THREE.Color(hex); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${k})`; };
    gr.addColorStop(0, rgba(D.tint.top, al)); gr.addColorStop(1, rgba(D.tint.bottom, al));
    a.fillStyle = gr; a.fillRect(0, 0, W, H);
    // region tints: stars / comet head near-clear (pure foil), shards pale, the comet tail pale cyan
    for (const q of D.polys) {
      a.save(); poly(a, q.pts); a.clip(); a.clearRect(0, 0, W, H);
      a.fillStyle = q.kind === "tail" ? "rgba(160,235,255,0.22)" : q.kind === "shard" ? "rgba(235,225,255,0.12)" : "rgba(255,255,255,0.04)";
      a.fillRect(0, 0, W, H); a.restore();
    }
  } else {
    const P = D.palette;
    const gr = a.createLinearGradient(0, f1, 0, H - f1);
    gr.addColorStop(0, P.base); gr.addColorStop(1, P.deep);
    a.fillStyle = gr; a.fillRect(0, 0, W, H);
    const [x0, y0, x1, y1] = D.window;
    a.save(); a.beginPath(); a.roundRect(X(x0), Y(y1), (x1 - x0) * ppm, (y1 - y0) * ppm, 0.02 * ppm); a.clip();
    a.clearRect(0, 0, W, H);
    a.fillStyle = "rgba(255,255,255,0.18)"; a.fillRect(0, 0, W, H);
    a.fillStyle = `${P.base}55`; a.fillRect(0, 0, W, H);
    a.restore();
    // window keyline
    a.strokeStyle = P.border; a.lineWidth = 0.006 * ppm;
    a.beginPath(); a.roundRect(X(x0), Y(y1), (x1 - x0) * ppm, (y1 - y0) * ppm, 0.02 * ppm); a.stroke();
    g.strokeStyle = "rgb(128,128,0)"; g.lineWidth = 0.006 * ppm;
    g.beginPath(); g.roundRect(X(x0), Y(y1), (x1 - x0) * ppm, (y1 - y0) * ppm, 0.02 * ppm); g.stroke();
    // little printed pips under the window
    a.fillStyle = "rgba(255,255,255,0.85)";
    for (let k = 0; k < 3; k++) { a.beginPath(); a.arc(X(-0.12 + k * 0.12), Y(-0.17), 0.026 * ppm, 0, Math.PI * 2); a.fill(); }
  }
  // keylines around every region polygon (printed: no foil under the line)
  a.lineJoin = g.lineJoin = "round";
  const kl = (D.foil === "full" ? 0.0028 : 0.0035) * ppm;
  a.strokeStyle = D.foil === "full" ? "rgba(26,29,74,0.9)" : D.palette.border; a.lineWidth = kl;
  g.strokeStyle = "rgb(128,128,0)"; g.lineWidth = kl;
  for (const q of D.polys) if (q.kind === "shard" || q.kind === "tail" || (q.kind === "star" && D.id !== "rare")) { poly(a, q.pts); a.stroke(); poly(g, q.pts); g.stroke(); }
  // name bar: an opaque panel with abstract printed marks (no text)
  const [bx, by, bw, bh] = D.ink.bar;
  a.fillStyle = D.foil === "full" ? "rgba(240,242,250,1)" : "rgba(255,255,255,0.92)";
  a.beginPath(); a.roundRect(X(bx), Y(by + bh), bw * ppm, bh * ppm, bh * 0.5 * ppm); a.fill();
  g.fillStyle = "rgb(128,128,0)"; g.beginPath(); g.roundRect(X(bx), Y(by + bh), bw * ppm, bh * ppm, bh * 0.5 * ppm); g.fill();
  a.fillStyle = D.foil === "full" ? "#2a2f7a" : D.palette.deep;
  const marks = [0.07, 0.05, 0.09, 0.04, 0.06];
  let mx = bx + 0.03;
  for (const m of marks) { a.beginPath(); a.roundRect(X(mx), Y(by + bh * 0.62), m * ppm, bh * 0.24 * ppm, 0.004 * ppm); a.fill(); mx += m + 0.018; }
  a.restore();
  // border stays printed (foil = 0 there in the grating map; the art border colour shows)
  a.save(); a.beginPath(); a.rect(0, 0, W, H); a.roundRect(f0, f0, W - 2 * f0, H - 2 * f0, Math.max(1, R - f0)); a.clip("evenodd");
  a.fillStyle = border; a.fillRect(0, 0, W, H); a.restore();
  return { art, grat };
}

function paintBack(B, ppm) {
  const W = Math.round(CARD.w * ppm), H = Math.round(CARD.h * ppm);
  const c = newCanvas(W, H), x = canvas2d(c);
  x.fillStyle = B.base; x.fillRect(0, 0, W, H);
  x.strokeStyle = B.line; x.globalAlpha = 0.35; x.lineWidth = 2;
  const s = 0.06 * ppm;
  for (let k = -H; k < W + H; k += s) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + H, H); x.stroke(); x.beginPath(); x.moveTo(k, H); x.lineTo(k + H, 0); x.stroke(); }
  x.globalAlpha = 1;
  x.strokeStyle = B.ring; x.lineWidth = 0.012 * ppm;
  x.beginPath(); x.roundRect(0.03 * ppm, 0.03 * ppm, W - 0.06 * ppm, H - 0.06 * ppm, 0.03 * ppm); x.stroke();
  x.fillStyle = B.base; x.beginPath(); x.arc(W / 2, H / 2, 0.16 * ppm, 0, Math.PI * 2); x.fill();
  x.lineWidth = 0.014 * ppm; x.beginPath(); x.arc(W / 2, H / 2, 0.15 * ppm, 0, Math.PI * 2); x.stroke();
  x.fillStyle = B.ring; x.beginPath();
  for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8, r = (k % 2 ? 0.045 : 0.115) * ppm; x.lineTo(W / 2 + r * Math.sin(a), H / 2 - r * Math.cos(a)); }
  x.closePath(); x.fill();
  return c;
}

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, FS = spec.foil;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  if (materials.groove) { materials.groove.iridescenceIOR = 1.8; materials.groove.iridescenceThicknessRange = [260, 720]; materials.groove.envMapIntensity = 2.6; }

  const L = new THREE.Vector3(...OPTICS.light).normalize();
  const keyLin = lin(FS.keyColor, 1);
  const stock = materials.stock;

  // ---------------------------------------------------------------- desk
  function desk(o = {}) {
    const tex = paperTexture({ size: 512, base: P.desk, fiber: 0.025, grain: 0.02, seed: 139, repeat: [6, 4], variant: "even" });
    const m = materials.desk.clone(); m.map = tex; m.name = "deskPaper";
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.w ?? 14, o.d ?? 9), m);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(o.x ?? 1, 0, o.z ?? 0);
    mesh.receiveShadow = true; mesh.name = "desk";
    uploadTexture(stage, tex);
    return mesh;
  }

  // ---------------------------------------------------------------- cards
  const cardGeo = (() => {
    const { geo } = cardGeometry(shapes.roundRect(CARD.w, CARD.h, CARD.r), CARD.t, 10, true);
    geo.translate(0, -CARD.h / 2, 0);
    return geo;
  })();
  function foilMaterial(D, ppm) {
    const { art, grat } = paintCard(D, ppm);
    const artTex = canvasTexture(art, { srgb: true, anisotropy: 8 });
    const gratTex = canvasTexture(grat, { srgb: false, anisotropy: 8 });
    artTex.wrapS = artTex.wrapT = gratTex.wrapS = gratTex.wrapT = THREE.ClampToEdgeWrapping;
    uploadTexture(stage, artTex, gratTex);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uArt: { value: artTex }, uGrat: { value: gratTex },
        uL: { value: L.clone() }, uKey: { value: keyLin.clone() }, uSilver: { value: lin(FS.silver) },
        uSkyCol: { value: lin("#ffffff") }, uGroundCol: { value: lin("#d9d2c6") },
        uOpt: { value: new THREE.Vector4(OPTICS.d, OPTICS.sigma, OPTICS.orderGain[0], OPTICS.orderGain[1]) },
        uCard: { value: new THREE.Vector4(CARD.w, CARD.h, CARD.r, CARD.emboss) },
        uFrame: { value: new THREE.Vector4(CARD.frame[0], CARD.frame[1], FS.diffGain, FS.frameTint) },
        uEnv: { value: new THREE.Vector4(FS.envTop, FS.envHorizon, FS.glint.power, FS.glint.level) },
        uInk: { value: new THREE.Vector4(FS.inkAmbient, FS.inkKey, 1, 1) },
        uFrameTint: { value: lin(D.frameTint ?? "#e9ecf5") },
        uChirp: { value: new THREE.Vector3(...(D.chirp ?? [0, 1, 0])) },
      },
      vertexShader: FOIL_VS, fragmentShader: FOIL_FS,
    });
    mat.name = `foil-${D.id}`;
    return mat;
  }
  const backTex = (() => { const t = canvasTexture(paintBack(spec_back(), 700), { srgb: true }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; uploadTexture(stage, t); return t; })();
  function spec_back() { return foil.makeDesigns(139).back; }
  const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.45, metalness: 0.05 }); backMat.name = "cardBack";

  /** card(design, { ppm }) -> group; userData.setPose({ p, yaw, a, b, flip }) */
  function card(D, o = {}) {
    const outer = new THREE.Group(), mid = new THREE.Group(), inner = new THREE.Group();
    outer.name = `card-${D.id}`;
    mid.rotation.x = -Math.PI / 2;
    outer.add(mid); mid.add(inner);
    const front = foilMaterial(D, o.ppm ?? 1000);
    const mesh = new THREE.Mesh(cardGeo, [front, backMat, stock]);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = `cardMesh-${D.id}`;
    inner.add(mesh);
    outer.userData = {
      inner, mesh, front,
      setPose(Pz) {
        outer.position.set(Pz.p[0], Pz.p[1], Pz.p[2]);
        outer.rotation.set(0, Pz.yaw, 0);
        inner.rotation.set(Pz.b, Pz.a + Math.PI * (1 - (Pz.flip ?? 1)), 0);
      },
    };
    return outer;
  }

  /** deck(o) -> a face-down stack of cards (a slab of card stock with a printed back on top) + two loose cards */
  function deck(o = {}) {
    const n = o.count ?? 14, g = new THREE.Group(); g.name = "deck";
    const { geo } = cardGeometry(shapes.roundRect(CARD.w, CARD.h, CARD.r), CARD.t * n, 10, true);
    geo.translate(0, -CARD.h / 2, 0);
    const slab = new THREE.Mesh(geo, [backMat, backMat, stock]);
    slab.rotation.x = -Math.PI / 2; slab.position.y = (CARD.t * n) / 2;
    slab.castShadow = slab.receiveShadow = true;
    g.add(slab);
    [[0.05, 0.03, 0.09], [-0.03, -0.02, -0.06]].forEach(([dx, dz, yaw], i) => {
      const m = new THREE.Mesh(cardGeo, [backMat, backMat, stock]);
      const w = new THREE.Group(); w.rotation.y = yaw; w.position.set(dx, CARD.t * (n + 0.5 + i), dz);
      m.rotation.x = -Math.PI / 2; m.castShadow = m.receiveShadow = true;
      w.add(m); g.add(w);
    });
    g.position.set(...(o.at ?? [0, 0, 0])); g.rotation.y = o.yaw ?? 0;
    return g;
  }

  // ---------------------------------------------------------------- the macro cutaway (parented to the hero card)
  function macroCutaway() {
    const M = spec.macro;
    const g = new THREE.Group(); g.name = "macro";
    g.position.set(M.at[0], M.at[1], CARD.t / 2);
    // sawtooth profile across the grooves (shape x = across, shape y = height), extruded along the grooves
    const sh = new THREE.Shape();
    const n = M.grooves, pw = M.w / n;
    sh.moveTo(-M.w / 2, 0);
    sh.lineTo(M.w / 2, 0);
    sh.lineTo(M.w / 2, M.base);
    for (let k = n - 1; k >= 0; k--) {
      const x0 = -M.w / 2 + k * pw;
      sh.lineTo(x0 + pw * 0.62, M.base + M.ridge);
      sh.lineTo(x0, M.base);
    }
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: M.len, bevelEnabled: false, curveSegments: 1 });
    geo.rotateX(Math.PI / 2);                 // shape y -> card z (height); extrusion -> card -y
    geo.translate(0, M.len / 2, 0);
    geo.computeVertexNormals();
    const block = new THREE.Mesh(geo, materials.groove);
    block.castShadow = true; block.name = "grooves";
    const stand = new THREE.Group(); stand.add(block); g.add(stand);
    // a thin white base slab under the grooves (the card stock, cut away)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(M.w * 1.04, M.len * 1.04, 0.0012), stock);
    slab.position.z = -0.0004; stand.add(slab);
    // beams: unit cylinders along +y, additive, scaled per frame
    const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); beamGeo.translate(0, 0.5, 0);
    const mk = (hex, level, r) => {
      const mat = new THREE.ShaderMaterial({ uniforms: { uCol: { value: lin(hex) }, uLevel: { value: level } }, vertexShader: BEAM_VS, fragmentShader: BEAM_FS,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(beamGeo, mat); m.userData.r = r; m.userData.noDepth = true; m.renderOrder = 3; m.frustumCulled = false; return m;
    };
    const beamIn = mk("#ffffff", M.beamLevel, M.beamR * 1.5);
    const beamSpec = mk("#ffffff", M.beamLevel * 0.45, M.beamR * 1.1);
    const fanBeams = M.lambdas.map((l) => {
      const c = foil.spectral(l); const mx = Math.max(...c);
      return { l, mesh: mk(new THREE.Color(c[0] / mx, c[1] / mx, c[2] / mx).getHex(), M.beamLevel * 1.15, M.beamR) };
    });
    const beams = new THREE.Group(); beams.name = "beams";
    beams.add(beamIn, beamSpec, ...fanBeams.map((f) => f.mesh));
    beams.position.z = M.base + M.ridge * 0.5;
    g.add(beams);
    const glowMat = new THREE.ShaderMaterial({
      uniforms: { uCol: { value: lin("#ffffff") }, uLevel: { value: 0 } }, vertexShader: BEAM_VS,
      fragmentShader: `uniform vec3 uCol; uniform float uLevel; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(uCol * uLevel * exp(-r * r * 6.0), 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.012), glowMat); glow.userData.noDepth = true; glow.renderOrder = 4;
    glow.position.z = 0.0004; beams.add(glow);
    const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
    const aim = (m, dir, len, r) => {
      tmp.set(dir[0], dir[1], dir[2]).normalize();
      m.quaternion.setFromUnitVectors(up, tmp);
      m.scale.set(r, Math.max(len, 1e-5), r);
      m.visible = len > 1e-4;
    };
    g.userData = {
      block, beams,
      /** update({ grow, beam, fan, on }, Lc) — Lc = key light direction in the card frame */
      update(s, Lc) {
        g.visible = s.on && s.grow > 0.002;
        stand.scale.set(1, 1, Math.max(0.002, s.grow));
        // incoming white beam: from far along Lc down to the hit point (grows toward the surface)
        const inL = M.inLen * s.beam;
        beamIn.position.set(Lc[0] * M.inLen, Lc[1] * M.inLen, Lc[2] * M.inLen);
        aim(beamIn, [-Lc[0], -Lc[1], -Lc[2]], inL, beamIn.userData.r);
        // mirror (order 0) and the spectrum fan (order -1, schematic spacing), both born at the hit point
        aim(beamSpec, [-Lc[0], -Lc[1], Lc[2]], M.specLen * s.fan, beamSpec.userData.r);
        for (const f of fanBeams) {
          const vx = -f.l / M.schematicD - Lc[0], vy = -Lc[1], vz = Math.sqrt(Math.max(0, 1 - vx * vx - vy * vy));
          aim(f.mesh, [vx, vy, vz], M.outLen * s.fan, f.mesh.userData.r);
        }
        glowMat.uniforms.uLevel.value = 2.2 * clamp(s.beam * 1.4 - 0.3) * (0.6 + 0.4 * s.fan);
        glow.visible = glowMat.uniforms.uLevel.value > 0.001;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, two-line labels
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current lines, b = next lines, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (lines) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = Math.max(...lines.map((s) => mx.measureText(s).width));
      const avail = Q.w - 90;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(10,12,40,0.28)"; x.beginPath(); x.roundRect(ox + 5, oy + 10, pw, ph, 24); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 24); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 22); x.stroke();
      // a holo stripe down the left edge (the accent)
      const sx = ox + 22, sy = oy + 26, sh = ph - 52;
      Q.stripe.forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.roundRect(sx, sy + (i * sh) / Q.stripe.length, 14, sh / Q.stripe.length - 3, 4); x.fill(); });
      const tx = ox + 58;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 8, pw - (tx - ox) - 10, ph - 16); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.92;
      const block = (lines, size, dy) => {
        x.font = `${Q.weight} ${size}px ${Q.font}`;
        const lh = size * Q.lineGap, h0 = oy + ph / 2 - ((lines.length - 1) * lh) / 2 + size * 0.04;
        lines.forEach((s, i) => x.fillText(s, tx, h0 + i * lh + dy));
      };
      if (st.e < 1) block(st.a, st.sa, -st.e * roll);
      if (st.b) block(st.b, st.sb, (1 - st.e) * roll);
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

  const props = { desk, card, deck, macroCutaway, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: foil, motion: foil,
  };
}
