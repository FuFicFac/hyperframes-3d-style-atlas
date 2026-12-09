// styles/marked-record/style.js — "Marked Record": a paper record in dark charcoal space (news-explainer document
// graphics). The look lives in spec.js; WHERE every word bar, sentence line, sheet and ghost-coast point sits and WHEN
// the highlighter, the type-on and the lift happen live in record-plan.js (THREE-free, shared with the SCORE). This
// file turns a plan into pictures:
//   - pile(plan):      the sheets: thin boxes with real thickness (paper faces, darker cut edges), cast and receive
//                      soft shadows. The key sheet's face is a canvas painted once (tag strip, heading, rule, greek bars
//                      on a typewriter grid, the one typed sentence); its material multiplies a coral highlighter into
//                      the paper behind the ink (onBeforeCompile), wiping left to right line by line.
//   - yearBlock(plan): beside the key sheet (its child, so it rides the lift): a thin amber bar that grows down, a big
//                      condensed year and a sentence-case phrase that type on through a per-character cut, a caret,
//                      and a small SAMPLE tag.
//   - ghost(plan):     the charcoal floor far below and the invented country's outline, lake and river at ~10 % white
//                      (screen-space lines, MAX blend, dimmed by COLOUR: level stays 1).
//   - caption():       one overlay plate bottom centre; labels roll up at each beat start (exactly one at a time).
// Props never animate themselves: the scene calls update(...) from renderAt.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { clamp, smoothstep, ease } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas } from "../../kit/canvas.js";
import { screenLines } from "../../kit/lines.js";
import * as plan from "./record-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

// ---------------------------------------------------------------------------------------------- colour helpers
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
/** neutral tone curve for a grey below the shoulder: y = 6.25 x^2 (x < .08), else x - .04 */
const neutralGrey = (x) => (x < 0.08 ? 6.25 * x * x : x - 0.04);
const neutralGreyInv = (y) => (y < 0.04 ? Math.sqrt(y / 6.25) : y + 0.04);
/** the LINEAR scene value of a grey that lands `mix` of the way from the void's on-screen grey to white */
function screenMixGrey(voidHex, mix) {
  const vLin = new THREE.Color(voidHex).r;                 // linear scene value of the void
  const vScreen = linToSrgb(neutralGrey(vLin));             // its sRGB on screen
  const target = vScreen + mix * (1 - vScreen);
  return neutralGreyInv(srgbToLin(target));
}

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const Pal = spec.palette;
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const TY = spec.type;

  // ---------------------------------------------------------------- canvas helpers
  /** font px such that the cap height of `face` is capPx */
  const capCache = new Map();
  function fontFor(weight, face, capPx) {
    const key = `${weight}|${face}`;
    if (!capCache.has(key)) {
      const x = newCanvas(8, 8).getContext("2d");
      x.font = `${weight} 200px ${face}`;
      capCache.set(key, (x.measureText("H").actualBoundingBoxAscent || 140) / 200);
    }
    return `${weight} ${(capPx / capCache.get(key)).toFixed(2)}px ${face}`;
  }
  function roundBar(x, x0, y0, x1, y1) {
    const r = Math.min((y1 - y0) / 2, (x1 - x0) / 2);
    x.beginPath();
    x.moveTo(x0 + r, y0); x.lineTo(x1 - r, y0); x.arc(x1 - r, y0 + r, r, -Math.PI / 2, Math.PI / 2);
    x.lineTo(x0 + r, y1); x.arc(x0 + r, y0 + r, r, Math.PI / 2, Math.PI * 1.5);
    x.closePath(); x.fill();
  }
  /** paper ground: flat tone + very low-contrast blotches (static) */
  function paperGround(x, W, H, seed) {
    x.fillStyle = Pal.paper; x.fillRect(0, 0, W, H);
    let s = seed >>> 0;
    const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let q = s; q = Math.imul(q ^ (q >>> 15), q | 1); q ^= q + Math.imul(q ^ (q >>> 7), q | 61); return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
    for (let i = 0; i < 26; i++) {
      const cx = rnd() * W, cy = rnd() * H, rr = (0.12 + rnd() * 0.3) * W;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
      const dark = rnd() < 0.6;
      g.addColorStop(0, dark ? "rgba(120,105,80,0.035)" : "rgba(255,255,255,0.05)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
  }

  /** paint one sheet face. layout = plan.page (key) or a filler; key = true paints the readable text */
  function paintSheet(pl, layout, { key, pxPerM, seed }) {
    const P = pl.P, L = pl.L;
    const W = Math.round(P.w * pxPerM), H = Math.round(P.h * pxPerM);
    const s = W / P.w;
    const c = newCanvas(W, H), x = c.getContext("2d");
    paperGround(x, W, H, seed);
    const colX = (col) => (P.left + col * pl.cell) * s;
    // source tag strip (dark, top left)
    const T = L.tag;
    x.fillStyle = Pal.tag;
    x.fillRect(P.left * s, T.y * s, T.w * s, T.h * s);
    if (key) {
      x.font = fontFor(TY.tagWeight, TY.tagFont, T.cap * s);
      x.fillStyle = Pal.tagText; x.textBaseline = "alphabetic"; x.textAlign = "left";
      if ("letterSpacing" in x) x.letterSpacing = `${Math.round(T.cap * s * 0.12)}px`;
      x.fillText(T.text, (P.left + 0.05) * s, (T.y + T.h / 2 + T.cap / 2) * s);
      if ("letterSpacing" in x) x.letterSpacing = "0px";
    } else {
      x.fillStyle = "#77746e";
      roundBar(x, (P.left + 0.05) * s, (T.y + T.h / 2 - 0.012) * s, (P.left + T.w * 0.7) * s, (T.y + T.h / 2 + 0.012) * s);
    }
    // heading (key: heavy condensed caps; filler: a heavy bar of the same height)
    const Hd = L.heading;
    if (key) {
      x.font = fontFor(TY.headingWeight, TY.heading, Hd.cap * s);
      const hw = x.measureText(Hd.text).width;
      if (hw > Hd.maxW * s) x.font = fontFor(TY.headingWeight, TY.heading, Hd.cap * s * (Hd.maxW * s) / hw); // fit the text width
      x.fillStyle = Pal.heading; x.textAlign = "left"; x.textBaseline = "alphabetic";
      x.fillText(Hd.text, P.left * s, Hd.base * s);
    } else {
      x.fillStyle = "#3a3936";
      const len = 0.8 + 0.5 * ((seed % 7) / 7);
      roundBar(x, P.left * s, (Hd.base - Hd.cap) * s, (P.left + len) * s, Hd.base * s);
    }
    // rule
    x.fillStyle = Pal.rule;
    x.fillRect(P.left * s, L.rule.y * s, (P.w - P.left - P.right) * s, Math.max(2, L.rule.h * s));
    // dateline stand-in (greek)
    x.fillStyle = Pal.greek;
    let cc = 0;
    for (const n of L.sub.words) {
      roundBar(x, colX(cc), (L.sub.base - P.barH * 0.85) * s, colX(cc + n) - pl.cell * 0.1 * s, L.sub.base * s);
      cc += n + 1;
    }
    // body: greek bars (+ the typed sentence on the key sheet)
    let wi = 0;
    for (const row of layout.rows) {
      const y1 = (row.base - P.barRise) * s, y0 = (row.base - P.barRise - P.barH) * s;
      for (const [c0, c1] of row.bars) {
        const k = ((wi++ * 2654435761) >>> 0) / 4294967296;
        const g = Math.round(170 + (k - 0.5) * 14);
        x.fillStyle = `rgb(${g + 4},${g + 1},${g - 4})`;
        roundBar(x, colX(c0) + P.inset * pl.cell * s, y0, colX(c1) - P.inset * pl.cell * s, y1);
      }
      if (key && row.text) {
        x.font = fontFor(TY.weight, TY.font, P.cap * s);
        x.fillStyle = Pal.ink; x.textAlign = "center"; x.textBaseline = "alphabetic";
        for (let i = 0; i < row.text.s.length; i++) {
          const ch = row.text.s[i];
          if (ch !== " ") x.fillText(ch, colX(row.text.c0 + i + 0.5), row.base * s);
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = spec.texture.anisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    return tex;
  }

  // ---------------------------------------------------------------- highlighter (multiplied into the key face)
  const HL = spec.highlighter;
  function highlightMaterial(base, pl) {
    const P = pl.P;
    const rects = pl.wipe.map((w) => new THREE.Vector4(w.x0 / P.w, w.x1 / P.w, 1 - w.y1 / P.h, 1 - w.y0 / P.h));
    while (rects.length < 2) rects.push(new THREE.Vector4(0, 0, 0, 0));
    const paperLin = new THREE.Color(Pal.paper), coralLin = new THREE.Color(Pal.coral);
    const tint = new THREE.Vector3(coralLin.r / paperLin.r, coralLin.g / paperLin.g, coralLin.b / paperLin.b);
    const U = {
      uHl0: { value: rects[0] }, uHl1: { value: rects[1] }, uHp: { value: new THREE.Vector2(0, 0) },
      uTint: { value: tint }, uHlLevel: { value: HL.level },
      uEdgeU: { value: HL.edge / P.w }, uWobV: { value: HL.wobble / P.h },
    };
    base.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
uniform vec4 uHl0; uniform vec4 uHl1; uniform vec2 uHp; uniform vec3 uTint; uniform float uHlLevel; uniform float uEdgeU; uniform float uWobV;
// one marker stroke: rect r = (u0, u1, v0, v1) wiped to fraction p. Every pixel runs the same code (no derivative in a branch).
float hlStroke(vec2 uv, vec4 r, float p, vec2 fw, float seed) {
  float head = mix(r.x, r.y, p);
  float mid = 0.5 * (r.z + r.w);
  // chisel tip: the front edge leans a little; the bar edges wobble by a hair (felt on paper)
  float lean = (uv.y - mid) * 0.35;
  float wob = uWobV * (sin(uv.x * 71.0 + seed) * 0.6 + sin(uv.x * 29.0 + seed * 2.3) * 0.4);
  float inX = smoothstep(r.x - fw.x, r.x + fw.x + uEdgeU, uv.x + lean * 0.2) * (1.0 - smoothstep(head - fw.x - uEdgeU, head + fw.x, uv.x + lean));
  float inY = smoothstep(r.z + wob - fw.y, r.z + wob + fw.y, uv.y) * (1.0 - smoothstep(r.w - wob - fw.y, r.w - wob + fw.y, uv.y));
  return inX * inY * step(0.0001, p);
}`)
        .replace("#include <map_fragment>", `#include <map_fragment>
  {
    vec2 fwHl = max(fwidth(vMapUv), vec2(1e-5));
    float m = max(hlStroke(vMapUv, uHl0, uHp.x, fwHl, 1.7), hlStroke(vMapUv, uHl1, uHp.y, fwHl, 4.1)) * uHlLevel;
    diffuseColor.rgb *= mix(vec3(1.0), uTint, m);
  }`);
    };
    base.customProgramCacheKey = () => "marked-record-highlighter";
    return U;
  }

  // ---------------------------------------------------------------- the pile of sheets
  const Q = spec.pile;
  function pile(pl) {
    const P = pl.P;
    const group = new THREE.Group();
    group.name = "pile";
    group.position.set(0, Q.y, 0);
    group.rotation.set(-Math.PI / 2 + Q.tilt, 0, Q.spin);
    stage.scene.add(group);
    const edgeMat = new THREE.MeshStandardMaterial({ color: Pal.edge, roughness: 0.95, metalness: 0 });
    const backMat = new THREE.MeshStandardMaterial({ color: Pal.paperBack, roughness: 0.95, metalness: 0 });
    const fillerTex = pl.fillers.map((f, i) => paintSheet(pl, f, { key: false, pxPerM: spec.texture.pxPerM * 0.5, seed: 9000 + i * 17 }));
    const keyTex = paintSheet(pl, pl.page, { key: true, pxPerM: spec.texture.pxPerM, seed: 4321 });
    let hlU = null;
    const meshes = pl.sheets.map((sh) => {
      const geo = new THREE.BoxGeometry(P.w, P.h, P.thick);
      const face = new THREE.MeshStandardMaterial({ map: sh.k === 0 ? keyTex : fillerTex[sh.layout], roughness: 0.92, metalness: 0 });
      if (sh.k === 0) hlU = highlightMaterial(face, pl);
      const edgeK = sh.k === 0 ? edgeMat : edgeMat.clone();
      const backK = sh.k === 0 ? backMat : backMat.clone();
      const m = new THREE.Mesh(geo, [edgeK, edgeK, edgeK, edgeK, face, backK]);
      m.castShadow = true; m.receiveShadow = true;
      m.name = sh.k === 0 ? "sheet:key" : `sheet:${sh.k}`;
      m.userData.mats = { face, edge: edgeK, back: backK };
      group.add(m);
      return m;
    });
    const cEdge = new THREE.Color(Pal.edge), cBack = new THREE.Color(Pal.paperBack);
    /** update(t, { dim (0..1 level of the sheets behind) }) */
    function update(t, s) {
      pl.sheets.forEach((sh, k) => {
        const ps = pl.sheetPose(k, t);
        const m = meshes[k];
        m.position.set(ps.pos[0], ps.pos[1], ps.pos[2]);
        m.rotation.set(ps.rot[0], ps.rot[1], ps.rot[2]);
        if (k > 0) {
          const lv = s.dim;
          m.userData.mats.face.color.setScalar(lv);
          m.userData.mats.edge.color.copy(cEdge).multiplyScalar(lv);
          m.userData.mats.back.color.copy(cBack).multiplyScalar(lv);
        }
      });
      const w = pl.wipeAt(t);
      hlU.uHp.value.set(w[0] ?? 0, w[1] ?? 0);
    }
    return { group, meshes, update, keyTex };
  }

  // ---------------------------------------------------------------- the year stamp beside the key sheet
  const YB = spec.yearBlock;
  const TEXT_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const TEXT_FS = /* glsl */ `
uniform sampler2D map; uniform float uCut; uniform float uLevel; uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv);
  float a = c.a * step(vUv.x, uCut) * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(c.rgb * uLevel, a);
  #include <colorspace_fragment>
}`;
  /** a text plane whose characters can be cut on one by one: { mesh, cuts[n] (u after n chars), capWorld } */
  function typePlane(text, { cap, font, weight, color }) {
    const px = 900; // canvas px per metre
    const capPx = cap * px;
    const f = fontFor(weight, font, capPx);
    const probe = newCanvas(8, 8).getContext("2d");
    probe.font = f;
    const pad = Math.round(capPx * 0.25);
    const full = probe.measureText(text).width;
    const W = Math.ceil(full + pad * 2), Hc = Math.ceil(capPx * 1.6 + pad * 2);
    const c = newCanvas(W, Hc), x = c.getContext("2d");
    x.font = f; x.fillStyle = color; x.textBaseline = "alphabetic"; x.textAlign = "left";
    const base = pad + capPx * 1.22;
    x.fillText(text, pad, base);
    const cuts = [];
    for (let n = 0; n <= text.length; n++) {
      const w = n === 0 ? 0 : probe.measureText(text.slice(0, n)).width;
      cuts.push(n === 0 ? -1 : n === text.length ? 2 : (pad + w + capPx * 0.02) / W);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const s = 1 / px;
    const geo = new THREE.PlaneGeometry(W * s, Hc * s);
    // anchor: left end of the baseline at the origin
    geo.translate(W * s / 2 - pad * s, base * s - Hc * s / 2, 0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: TEXT_VS, fragmentShader: TEXT_FS,
      uniforms: { map: { value: tex }, uCut: { value: -1 }, uLevel: { value: 1 }, uOpacity: { value: 1 } },
      transparent: true, depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 4;
    // x position of the caret after n chars (m, from the anchor)
    const caretX = (n) => (n === 0 ? 0 : probe.measureText(text.slice(0, n)).width * s + capPx * 0.06 * s);
    const widths = Array.from({ length: text.length + 1 }, (_, n) => caretX(n));
    return { mesh, cuts, widths, width: full * s, mat };
  }

  function yearBlock(pl, keySheet) {
    const P = pl.P, Y = pl.L.year, CD = YB.card;
    const ln0 = pl.page.keyLines[0];
    // pivot = the card's top-left corner, in the key sheet's local frame (x right, y up, z out of the face)
    const g = new THREE.Group();
    g.name = "yearBlock";
    keySheet.add(g);
    const top = P.h / 2 - (ln0.base - P.cap) + YB.above;
    g.position.set(P.w / 2 + YB.x, top, P.thick / 2 + YB.z);
    const inner = new THREE.Group();   // everything on the card; scaled from the card's left edge as it pops
    g.add(inner);
    const [padX, padY] = CD.pad;
    const tx = padX + YB.bar.w + YB.gapX;
    const yearBase = -(padY + YB.year.cap);
    const phraseBase = yearBase - YB.phrase.dy - YB.phrase.cap;
    const barTop = -padY * 0.75, barBot = phraseBase - 0.04;
    const cardH = -barBot + padY * 0.85;
    const yr = typePlane(Y.text, { cap: YB.year.cap, font: YB.year.font, weight: YB.year.weight, color: Pal.cream });
    yr.mesh.position.set(tx, yearBase, 0.002);
    const ph = typePlane(Y.phrase, { cap: YB.phrase.cap, font: YB.phrase.font, weight: YB.phrase.weight, color: Pal.cream });
    ph.mesh.position.set(tx, phraseBase, 0.002);
    // SAMPLE tag: a small flat plate right of the year, its top on the year's cap line
    const ST = YB.sampleTag;
    const tagPx = 1400;
    const tf = fontFor(700, YB.year.font, ST.cap * tagPx);
    const pr = newCanvas(8, 8).getContext("2d"); pr.font = tf;
    if ("letterSpacing" in pr) pr.letterSpacing = `${Math.round(ST.cap * tagPx * 0.18)}px`;
    const tw = pr.measureText(ST.text).width;
    const TW = Math.ceil(tw + 2 * ST.padX * tagPx), TH = Math.ceil((ST.cap + 2 * ST.padY) * tagPx);
    const tc = newCanvas(TW, TH), tx2 = tc.getContext("2d");
    tx2.fillStyle = ST.plate; tx2.fillRect(0, 0, TW, TH);
    tx2.font = tf; tx2.fillStyle = ST.ink; tx2.textBaseline = "alphabetic"; tx2.textAlign = "left";
    if ("letterSpacing" in tx2) tx2.letterSpacing = `${Math.round(ST.cap * tagPx * 0.18)}px`;
    tx2.fillText(ST.text, ST.padX * tagPx, (ST.padY + ST.cap) * tagPx);
    const ttex = new THREE.CanvasTexture(tc); ttex.colorSpace = THREE.SRGBColorSpace; ttex.anisotropy = 8;
    const tagMat = new THREE.MeshBasicMaterial({ map: ttex, transparent: true });
    const tagW = TW / tagPx, tagH = TH / tagPx;
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(tagW, tagH), tagMat);
    tag.geometry.translate(tagW / 2, -tagH / 2, 0);
    tag.position.set(tx + yr.width + 0.06, yearBase + YB.year.cap, 0.003);
    tag.renderOrder = 4;
    const cardW = Math.max(CD.w, tx + Math.max(yr.width + 0.06 + tagW, ph.width) + padX);
    // the card: a thin charcoal board (lit, casts a soft shadow on the page and the stack)
    const cardMat = new THREE.MeshStandardMaterial({ color: CD.color, roughness: 0.85, metalness: 0 });
    const cardEdge = new THREE.MeshStandardMaterial({ color: CD.edge, roughness: 0.9, metalness: 0 });
    const card = new THREE.Mesh(new THREE.BoxGeometry(cardW, cardH, CD.t), [cardEdge, cardEdge, cardEdge, cardEdge, cardMat, cardEdge]);
    card.position.set(cardW / 2, -cardH / 2, -CD.t / 2);
    card.castShadow = true; card.receiveShadow = true;
    card.name = "yearCard";
    // amber bar (grows down from its top); unlit, flat
    const barMat = new THREE.MeshBasicMaterial({ color: Pal.amber });
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(YB.bar.w, 1), barMat);
    bar.geometry.translate(YB.bar.w / 2, -0.5, 0);
    bar.position.set(padX, barTop, 0.002);
    bar.name = "yearBar";
    const barH = barTop - barBot;
    // caret
    const caretMat = new THREE.MeshBasicMaterial({ color: YB.caret.color });
    const caret = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), caretMat);
    caret.geometry.translate(0.5, 0.5, 0);
    caret.renderOrder = 5;
    inner.add(card, bar, yr.mesh, ph.mesh, tag, caret);
    const cCream = new THREE.Color(Pal.cream), cAmber = new THREE.Color(Pal.amber), cCard = new THREE.Color(CD.color), cEdgeC = new THREE.Color(CD.edge);
    /** update(t, level 0..1) */
    function update(t, level) {
      const pop = pl.cardAt(t);
      g.visible = pop > 0.001;
      const sc = Math.max(0.001, pop);
      inner.scale.set(sc, sc, 1);
      const lvMat = 0.45 + 0.55 * level;
      cardMat.color.copy(cCard).multiplyScalar(lvMat); cardEdge.color.copy(cEdgeC).multiplyScalar(lvMat);
      const b = pl.barAt(t);
      bar.visible = b > 0.001;
      bar.scale.set(1, Math.max(0.001, b * barH), 1);
      barMat.color.copy(cAmber).multiplyScalar(0.35 + 0.65 * level);
      const n = pl.typedAt(t);
      yr.mat.uniforms.uCut.value = yr.cuts[n.year];
      ph.mat.uniforms.uCut.value = ph.cuts[n.phrase];
      yr.mesh.visible = n.year > 0; ph.mesh.visible = n.phrase > 0;
      const lv = YB.glow * (0.35 + 0.65 * level);
      yr.mat.uniforms.uLevel.value = lv; ph.mat.uniforms.uLevel.value = lv;
      // tag pops (scale) once the year is typed
      const tu = clamp((t - (pl.yearType.end + 0.05)) / 0.3);
      tag.visible = tu > 0;
      const ts = tu >= 1 ? 1 : ease.outBack(tu);
      tag.scale.set(Math.max(0.001, ts), Math.max(0.001, ts), 1);
      tagMat.color.setScalar(0.35 + 0.65 * level);
      // caret: solid while typing, blinks briefly after, then gone
      const typing0 = Y.at - 0.02, typing1 = pl.typingEnd + 0.9;
      let on = t >= typing0 && t < typing1;
      if (on && t > pl.typingEnd + 0.12) on = Math.floor((t - pl.typingEnd) * 3.2) % 2 === 1;
      caret.visible = on;
      if (on) {
        const inPhrase = n.year >= Y.text.length && t >= pl.phraseType.times[0] - 0.12;
        const cap = inPhrase ? YB.phrase.cap : YB.year.cap;
        const w = inPhrase ? ph.widths[n.phrase] : yr.widths[n.year];
        caret.position.set(tx + w + 0.01, (inPhrase ? phraseBase : yearBase) - cap * 0.12, 0.003);
        caret.scale.set(YB.caret.w * (inPhrase ? 1 : 1.6), cap * 1.2, 1);
        caretMat.color.copy(cCream).multiplyScalar(lv);
      }
    }
    return { group: g, update, top, cardW, cardH };
  }

  // ---------------------------------------------------------------- the ghost map on the floor far below
  const GL = spec.ghostLook;
  function ghost(pl) {
    const G = pl.ghost, y = Q.y - G.floor;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({ color: Pal.void }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = y;
    floor.name = "floor";
    stage.scene.add(floor);
    const grey = (mix) => { const v = screenMixGrey(Pal.void, mix); return new THREE.Color().setRGB(v, v, v, THREE.LinearSRGBColorSpace); };
    // a barely-there land fill (+3 % white) so the outline reads as a country, not a loop
    const shape = new THREE.Shape(G.outline.map(([px, pz]) => new THREE.Vector2(px, -pz)));
    const fill = new THREE.Mesh(new THREE.ShapeGeometry(shape, 1), new THREE.MeshBasicMaterial({ color: grey(0.03) }));
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = y + 0.003;
    fill.name = "ghostFill";
    stage.scene.add(fill);
    const at = (pts, lift) => pts.map(([px, pz]) => [px, y + lift, pz]);
    const coast = screenLines(stage, [at(G.outline, 0.01)], { width: GL.width, color: grey(GL.level), level: 1, bias: 0.05, name: "ghostCoast" });
    const lake = screenLines(stage, [at(G.lake, 0.01)], { width: GL.width * 0.85, color: grey(GL.lakeLevel), level: 1, bias: 0.05, name: "ghostLake" });
    const river = screenLines(stage, [at(G.river, 0.01)], { width: GL.width * 0.7, color: grey(GL.riverLevel), level: 1, bias: 0.05, name: "ghostRiver" });
    stage.scene.add(coast, lake, river);
    const fillCol = grey(0.03), voidCol = new THREE.Color(Pal.void);
    function update(t) {
      const p = clamp((t - G.draw[0]) / (G.draw[1] - G.draw[0]));
      coast.userData.setProgress(ease.inOutSine(p));
      const q = smoothstep(G.draw[0] + 0.5, G.draw[1] + 0.4, t);
      lake.userData.setProgress(q);
      river.userData.setProgress(q);
      fill.material.color.copy(voidCol).lerp(fillCol, smoothstep(G.draw[0] + 0.8, G.draw[1] + 0.6, t));
    }
    return { floor, fill, coast, lake, river, update, y };
  }

  // ---------------------------------------------------------------- caption plate (overlay, bottom centre)
  function caption() {
    const C = spec.caption;
    const m = 10, Wc = C.w + 2 * m, Hc = C.h + 2 * m;
    const plate = screenCanvas(stage, Wc, Hc, (x) => {
      x.fillStyle = C.plate; x.fillRect(m, m, C.w, C.h);
    }, { upload: true, willReadFrequently: true });
    plate.userData.place(C.x - m, C.y - m);
    plate.userData.set({ v: 1 });
    plate.userData.opacity(1);
    plate.renderOrder = 10;
    const rollH = Math.round(C.h * 0.8);
    const texts = [0, 1].map(() => {
      const c = screenCanvas(stage, Wc, Hc, (x, Wd, Hd, st) => {
        if (!st.text) return;
        x.save();
        x.beginPath(); x.rect(m, m, C.w, C.h); x.clip();
        x.font = `${C.weight} ${C.cap}px ${C.font}`;
        x.fillStyle = C.text; x.textAlign = "center"; x.textBaseline = "middle";
        if ("letterSpacing" in x) x.letterSpacing = "1px";
        x.fillText(st.text.toUpperCase(), m + C.w / 2, m + C.h / 2 + 3 + (st.dy ?? 0));
        x.restore();
      }, { upload: true, willReadFrequently: true });
      c.renderOrder = 11;
      c.userData.place(C.x - m, C.y - m);
      return c;
    });
    /** show(labels, t): exactly one label at every instant; at each beat start the old rolls up out, the new up in */
    function show(labels, t) {
      const roll = C.roll;
      let i = 0;
      for (let k = 1; k < labels.length; k++) if (t >= labels[k].on) i = k;
      const u = i === 0 ? 1 : smoothstep(labels[i].on, labels[i].on + roll, t);
      const cur = texts[i % 2], prev = texts[(i + 1) % 2];
      if (u >= 1) {
        cur.userData.set({ text: labels[i].text, dy: 0 }); cur.userData.opacity(1);
        prev.userData.set({ text: "" }); prev.userData.opacity(0);
      } else {
        const qz = (v) => Math.round(v * 2) / 2;
        prev.userData.set({ text: labels[i - 1].text, dy: qz(-u * rollH) }); prev.userData.opacity(1);
        cur.userData.set({ text: labels[i].text, dy: qz((1 - u) * rollH) }); cur.userData.opacity(1);
      }
      return i;
    }
    return { plate, texts, show };
  }

  const props = { pile, yearBlock, ghost, caption };
  return {
    spec, palette: Pal, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    helpers: { paintSheet, typePlane, screenMixGrey }, plan, motion: plan,
  };
}
