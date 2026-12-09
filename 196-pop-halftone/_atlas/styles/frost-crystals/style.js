// styles/frost-crystals/style.js — "Frost Crystals" (style contract, kit-api §3).
//
// One window: a honey-wood frame and sill on a pale wall, and a pane whose fragment shader draws everything seen in it:
//  - the winter garden behind, as an out-of-focus painting on a plane 6 m out (the camera ray through each pane point
//    is intersected with it, so it has true parallax), with a sun that rises at the end;
//  - breathing mist in the corners;
//  - the frost: two baked arrival-time fields (dendrite.bakeField: a 2048² detail square around the hero seed and a
//    2048 × 1184 field over the whole pane), read with linear filtering. Ice is drawn where T < t and the signed edge
//    distance D > 0 (anti-aliased with fwidth), a milky film just outside, spine shading from the ridge channel's
//    gradient, seeded twinkling facets, a gold glow when the sun is up, and a melt front (dendrite.meltAt) that thins
//    and clears the ice from the middle outward.
// The scene never animates anything itself: window.userData.update(t) sets uniforms from t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture } from "../../kit/textures.js";
import { GLSL_SAFE } from "../../kit/materials.js";
import { clamp, ease } from "../../kit/time.js";
import * as dendrite from "./dendrite.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ GLSL
const PANE_VS = /* glsl */ `
varying vec2 vP; varying vec3 vW;
uniform vec2 uPaneSize;
void main() {
  vP = (uv - 0.5) * uPaneSize;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const PANE_FS = /* glsl */ `
varying vec2 vP; varying vec3 vW;
uniform sampler2D uHero, uGlob;
uniform vec4 uHeroR, uGlobR;       // x0, y0, x1, y1 (pane metres)
uniform vec2 uHeroTx, uGlobTx;      // texel size (pane metres)
uniform vec2 uHeroN, uGlobN;        // texture size (texels)
uniform float uT, uFront, uFilm, uFilmLevel, uIce, uSpine;
uniform vec4 uSpark;                // cell, density, level, rate
uniform vec3 uMist;                 // level, breathe, reach
uniform vec4 uMelt;                 // cx, cy, squash, speed
uniform vec2 uMelt2;                // t0, edge
uniform vec4 uSun;                  // x, y, r, amount (0..1)
uniform vec3 uSeed;                 // hero seed x, y (pane m), glint level
uniform float uSunGlow, uGold, uReflect, uGardenZ;
uniform vec3 uPaneC;                // pane centre (world)
uniform vec2 uPaneHalf;
uniform vec3 uSkyTop, uSkyLow, uHorizon, uTrees, uTreesNear, uSnow, uSnowShade, uIceC, uIceShade, uIceFilm, uSunCore, uSunGoldC, uSunPink, uGoldC;
${GLSL_SAFE}
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0)), c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }

vec3 garden(vec2 g, float sun) {
  // sky
  float sk = smoothstep(1.4, 5.2, g.y);
  vec3 col = mix(uSkyLow, uSkyTop, sk);
  col = mix(col, uHorizon, exp(-pow(max(g.y - 1.75, 0.0) / 0.9, 2.0)) * 0.75);
  // sunrise tint
  vec2 sd = g - uSun.xy;
  float sr = length(sd);
  vec3 warm = mix(uSunPink, uSunGoldC, exp(-sr * sr / 9.0));
  col = mix(col, warm, sun * (0.25 + 0.55 * exp(-sr * sr / 14.0)) * (1.0 - 0.5 * sk));
  col += uSunCore * sun * uSunGlow * (exp(-sr * sr / (uSun.z * uSun.z)) + 0.35 * exp(-sr * sr / (uSun.z * uSun.z * 16.0)));
  // far tree line (soft, out of focus)
  float hT = 1.75 + 0.32 * sin(g.x * 1.15 + 0.4) + 0.18 * sin(g.x * 2.9 + 1.3) + 0.1 * sin(g.x * 5.3 + 2.1);
  float trees = smoothstep(hT + 0.22, hT - 0.22, g.y) * smoothstep(0.35, 0.75, g.y);
  vec3 treeC = mix(uTrees, uSkyLow, 0.18 + 0.15 * fbm(g * vec2(1.2, 0.6)));
  treeC = mix(treeC, uSunPink * 0.55 + uSunGoldC * 0.25 + uTrees * 0.35, sun * 0.55);
  col = mix(col, treeC, trees);
  // two near conifers, very soft
  for (int i = 0; i < 2; i++) {
    float cx = i == 0 ? -2.7 : 2.9, top = i == 0 ? 3.4 : 3.0, wd = i == 0 ? 1.15 : 1.0;
    float hw = wd * clamp((top - g.y) / (top - 0.3), 0.0, 1.0);
    float m = smoothstep(hw + 0.35, hw - 0.35, abs(g.x - cx)) * smoothstep(top + 0.3, top - 0.3, g.y) * smoothstep(0.1, 0.5, g.y);
    col = mix(col, mix(uTreesNear, uTrees, 0.3) * (1.0 + 0.25 * sun), m * 0.92);
  }
  // snowy ground
  float gy = 0.62 + 0.08 * sin(g.x * 0.9 + 0.7) + 0.05 * sin(g.x * 2.3);
  float snow = smoothstep(gy + 0.2, gy - 0.2, g.y);
  vec3 sn = mix(uSnowShade, uSnow, smoothstep(-1.5, 0.6, g.y) * (0.7 + 0.3 * fbm(g * 0.7)));
  sn = mix(sn, uSunPink * 0.6 + uSnow * 0.6, sun * 0.3);
  col = mix(col, sn, snow);
  return col;
}

// manual bilinear filtering of the half-float fields (texelFetch, same code on every pixel)
vec4 bil(sampler2D s, vec2 uv, vec2 size) {
  vec2 x = uv * size - 0.5;
  vec2 i = floor(x), f = x - i;
  ivec2 a = ivec2(clamp(i, vec2(0.0), size - 1.0)), b = ivec2(clamp(i + 1.0, vec2(0.0), size - 1.0));
  vec4 c00 = texelFetch(s, a, 0), c10 = texelFetch(s, ivec2(b.x, a.y), 0);
  vec4 c01 = texelFetch(s, ivec2(a.x, b.y), 0), c11 = texelFetch(s, b, 0);
  return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}
vec4 field(vec2 p, out float inHero) {
  vec2 uh = (p - uHeroR.xy) / (uHeroR.zw - uHeroR.xy);
  vec2 ug = (p - uGlobR.xy) / (uGlobR.zw - uGlobR.xy);
  vec4 h = bil(uHero, uh, uHeroN);
  vec4 g = bil(uGlob, ug, uGlobN);
  vec2 e = min(uh, 1.0 - uh);
  inHero = smoothstep(0.0, 0.04, min(e.x, e.y));
  return mix(g, h, inHero);
}

void main() {
  vec2 p = vP;
  // ---- the garden through the glass (true parallax)
  vec3 rd = normalize(vW - cameraPosition);
  float s = (uGardenZ - cameraPosition.z) / min(rd.z, -1e-3);
  vec2 g = (cameraPosition + rd * s).xy;
  float sun = uSun.w;
  vec3 col = garden(g, sun);

  // ---- breathing mist in the corners
  vec2 q = abs(p) / uPaneHalf;
  float corner = smoothstep(1.0 - uMist.z * 1.9, 1.0, max(q.x, q.y) * 0.55 + length(q) * 0.45 - 0.08);
  float breathe = 0.72 + 0.28 * sin(uT * uMist.y * 6.2831853 / 2.6 + 0.6) + 0.12 * sin(uT * 1.7 + p.x * 3.0);
  float mist = uMist.x * corner * breathe * (0.55 + 0.45 * fbm(p * 7.0 + vec2(uT * 0.05, -uT * 0.03)));

  // ---- frost
  float inH;
  vec4 F = field(p, inH);
  vec2 tx = mix(uGlobTx, uHeroTx, step(0.5, inH)) * 1.25;
  float d0; float d1; float d2; float d3;
  vec4 Fx0 = field(p - vec2(tx.x, 0.0), d0), Fx1 = field(p + vec2(tx.x, 0.0), d1);
  vec4 Fy0 = field(p - vec2(0.0, tx.y), d2), Fy1 = field(p + vec2(0.0, tx.y), d3);
  float T = F.r, D = F.g, hR = F.b;
  float age = uT - T;
  float grow = smoothstep(0.0, uFront, age);
  // melt: thins the ice and the film as the front passes, then clears it
  vec2 md = (p - uMelt.xy) * vec2(1.0, uMelt.z);
  float mT = uMelt2.x + length(md) / uMelt.w + 0.18 * (vnoise(p * 9.0) - 0.5);
  float melt = clamp((uT - (mT - uMelt2.y)) / uMelt2.y, 0.0, 1.0);
  float Dm = D - melt * 1.6;
  float aa = fwidth(D) * 0.9 + 0.004;
  float cov = smoothstep(-aa, aa, Dm) * grow * (1.0 - smoothstep(0.8, 1.0, melt));
  float filmA = (1.0 - smoothstep(0.0, uFilm, -D)) * smoothstep(0.0, 0.5, age - 0.04) * uFilmLevel * (1.0 - melt);
  // spine shading from the ridge gradient
  vec2 grad = vec2(Fx1.b - Fx0.b, Fy1.b - Fy0.b);
  vec3 n = safeNorm(vec3(-grad * 1.4, 1.0));
  vec3 L1 = safeNorm(vec3(-0.55, 0.65, 0.55));
  float lam = clamp(dot(n, L1), 0.0, 1.0);
  float shade = 0.55 + 0.45 * lam;
  vec3 ice = mix(uIceShade, uIceC, shade) * uIce + uIceC * uSpine * hR * hR;
  // sparkle: seeded facets that twinkle (cell size adapts to the pixel footprint in power-of-two steps)
  float px = max(fwidth(p.x), 1e-6);
  float lv = max(0.0, ceil(log2(px * 5.0 / uSpark.x)));
  float cs = uSpark.x * exp2(lv);
  vec2 cid = floor(p / cs);
  float r1 = hash21(cid + 7.0 * lv), r2 = hash21(cid + 31.7), r3 = hash21(cid + 91.3);
  vec2 cc = (cid + 0.25 + 0.5 * vec2(r2, r3)) * cs;
  float dot1 = 1.0 - smoothstep(cs * 0.08, cs * 0.2, length(p - cc));
  float tw = safePow(max(0.0, sin(uT * uSpark.w * (0.6 + r2) + r3 * 6.2831853)), 14.0);
  float spark = step(r1, uSpark.y) * dot1 * tw * uSpark.z * cov * (0.4 + 0.6 * hR);
  // gold glow from the rising sun behind
  vec2 sd = g - uSun.xy;
  float near = exp(-dot(sd, sd) / 10.0);
  vec3 goldIce = mix(ice, uGoldC * 1.25, sun * (0.35 + 0.5 * near));
  goldIce += uGoldC * sun * uGold * near * (0.5 + 0.5 * hR);
  vec3 filmC = mix(uIceFilm, uGoldC, sun * 0.45 * (0.4 + 0.6 * near));

  col = mix(col, vec3(0.93, 0.96, 1.0), clamp(mist * (1.0 - cov), 0.0, 0.85));
  col = mix(col, filmC, clamp(filmA, 0.0, 1.0) * (1.0 - cov));
  col = mix(col, goldIce, cov * 0.9);
  col += (uIceC * 0.6 + uGoldC * 0.4 * sun) * spark;
  // the nucleation glint: a small star that reads at any zoom (size follows the pixel footprint)
  vec2 sq = (p - uSeed.xy) / (px * 9.0);
  float star = exp(-dot(sq, sq)) + 0.5 * exp(-abs(sq.x) * 0.9 - sq.y * sq.y * 9.0) + 0.5 * exp(-abs(sq.y) * 0.9 - sq.x * sq.x * 9.0);
  col += vec3(0.9, 0.97, 1.0) * uSeed.z * star;
  // faint room reflection: a soft vertical sheen
  col += vec3(1.0, 0.97, 0.93) * uReflect * smoothstep(0.3, 0.0, abs(p.x + 0.55 - 0.25 * p.y));
  gl_FragColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, PS = spec.pane, WS = spec.window;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const PANE = dendrite.PANE;

  // ---------------------------------------------------------------- the room: wall, frame, sill
  function room() {
    const g = new THREE.Group(); g.name = "room";
    const [cx, cy] = WS.center;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 7), materials.wall);
    wall.position.set(cx, cy, WS.wallZ); wall.receiveShadow = true; wall.name = "wall";
    g.add(wall);
    const wood = woodTexture({ size: 512, boards: 1, seed: 135, grainFreq: 5, contrast: 0.22, dark: "#a8763f", mid: "#cf9f66", light: "#e6bf8c", seam: "#8a5a30" });
    const frameMat = materials.frame.clone(); frameMat.map = wood; frameMat.color.set("#ffffff"); frameMat.name = "frameWood";
    const F = WS.frame, Dp = WS.frameDepth, W = PANE.w, H = PANE.h;
    const bar = (w, h, x, y, name) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, Dp), frameMat);
      m.position.set(cx + x, cy + y, Dp / 2 - 0.01); m.castShadow = true; m.receiveShadow = true; m.name = name; g.add(m); return m;
    };
    bar(W + 2 * F, F, 0, H / 2 + F / 2, "frameTop");
    bar(W + 2 * F, F, 0, -H / 2 - F / 2, "frameBottom");
    bar(F, H, -W / 2 - F / 2, 0, "frameLeft");
    bar(F, H, W / 2 + F / 2, 0, "frameRight");
    // an inner bead (darker) so the glass edge reads
    const beadMat = materials.frameDark;
    const bead = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), beadMat); m.position.set(cx + x, cy + y, 0.004); g.add(m); };
    const b = 0.008;
    bead(W, b, 0, H / 2 - b / 2); bead(W, b, 0, -H / 2 + b / 2); bead(b, H, -W / 2 + b / 2, 0); bead(b, H, W / 2 - b / 2, 0);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(W + 2 * F + 0.12, WS.sill.h, WS.sill.d), frameMat);
    sill.position.set(cx, cy - H / 2 - F - WS.sill.h / 2, WS.sill.d / 2 - 0.01); sill.castShadow = true; sill.receiveShadow = true; sill.name = "sill";
    g.add(sill);
    return g;
  }

  // ---------------------------------------------------------------- the pane (garden + mist + frost + melt)
  const toHalf = (f32) => {
    const out = new Uint16Array(f32.length);
    for (let i = 0; i < f32.length; i++) out[i] = THREE.DataUtils.toHalfFloat(f32[i]);
    return out;
  };
  const fieldTexture = (data, W, H) => {
    const tex = new THREE.DataTexture(toHalf(data), W, H, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.flipY = false; tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  /** pane(plan, { hero: [x, y] }) -> mesh; userData.update(t, { sun }) */
  function pane(plan, o = {}) {
    const [hx, hy] = o.hero ?? [0, 0];
    const hs = PS.heroSize / 2;
    const heroR = { x0: hx - hs, y0: hy - hs, x1: hx + hs, y1: hy + hs };
    const globR = { x0: -PANE.w / 2, y0: -PANE.h / 2, x1: PANE.w / 2, y1: PANE.h / 2 };
    const [GW, GH] = PS.globalTex, HW = PS.heroTex;
    const heroTex = fieldTexture(dendrite.bakeField(plan, heroR, HW, HW, { film: PS.film }), HW, HW);
    const globTex = fieldTexture(dendrite.bakeField(plan, globR, GW, GH, { film: PS.film }), GW, GH);
    const v4 = (r) => new THREE.Vector4(r.x0, r.y0, r.x1, r.y1);
    const M = PS.melt, SN = PS.sun;
    const U = {
      uHero: { value: heroTex }, uGlob: { value: globTex },
      uHeroR: { value: v4(heroR) }, uGlobR: { value: v4(globR) },
      uHeroTx: { value: new THREE.Vector2((heroR.x1 - heroR.x0) / HW, (heroR.y1 - heroR.y0) / HW) },
      uGlobTx: { value: new THREE.Vector2(PANE.w / GW, PANE.h / GH) },
      uHeroN: { value: new THREE.Vector2(HW, HW) }, uGlobN: { value: new THREE.Vector2(GW, GH) },
      uPaneSize: { value: new THREE.Vector2(PANE.w, PANE.h) },
      uPaneHalf: { value: new THREE.Vector2(PANE.w / 2, PANE.h / 2) },
      uPaneC: { value: new THREE.Vector3(...WS.center) },
      uT: { value: 0 }, uFront: { value: PS.front }, uFilm: { value: PS.film * 1000 }, uFilmLevel: { value: PS.filmLevel },
      uIce: { value: PS.iceLevel }, uSpine: { value: PS.spine },
      uSpark: { value: new THREE.Vector4(PS.sparkle.cell, PS.sparkle.density, PS.sparkle.level, PS.sparkle.rate) },
      uMist: { value: new THREE.Vector3(PS.mist.level, PS.mist.breathe, PS.mist.reach) },
      uMelt: { value: new THREE.Vector4(M.cx, M.cy, M.squash, M.speed) }, uMelt2: { value: new THREE.Vector2(M.t0, M.edge) },
      uSun: { value: new THREE.Vector4(SN.x, SN.y0, SN.r, 0) }, uSunGlow: { value: SN.glow }, uGold: { value: PS.goldGlow },
      uReflect: { value: PS.reflect }, uSeed: { value: new THREE.Vector3(hx, hy, 0) }, uGardenZ: { value: WS.gardenZ },
      uSkyTop: { value: lin(P.skyTop) }, uSkyLow: { value: lin(P.skyLow) }, uHorizon: { value: lin(P.horizon) },
      uTrees: { value: lin(P.trees) }, uTreesNear: { value: lin(P.treesNear) }, uSnow: { value: lin(P.snow) }, uSnowShade: { value: lin(P.snowShade) },
      uIceC: { value: lin(P.ice) }, uIceShade: { value: lin(P.iceShade) }, uIceFilm: { value: lin(P.iceFilm) },
      uSunCore: { value: lin(P.sunCore) }, uSunGoldC: { value: lin(P.sunGold) }, uSunPink: { value: lin(P.sunPink) }, uGoldC: { value: lin(P.gold) },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: PANE_VS, fragmentShader: PANE_FS });
    mat.name = "frostPane";
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PANE.w, PANE.h), mat);
    mesh.position.set(...WS.center); mesh.name = "pane";
    mesh.userData = {
      uniforms: U, heroR, globR,
      /** update(t): time + the sun */
      update(t) {
        U.uT.value = t;
        const G = PS.glint;
        U.uSeed.value.z = G.level * clamp((t - G.t0) / (G.peak - G.t0)) * (1 - clamp((t - G.peak) / (G.t1 - G.peak)));
        const u = clamp((t - SN.t0) / (SN.t1 - SN.t0));
        U.uSun.value.set(SN.x, SN.y0 + (SN.y1 - SN.y0) * ease.outCubic(u), SN.r, ease.inOutSine(clamp((t - SN.t0) / SN.ramp)));
        return { sun: U.uSun.value.w };
      },
    };
    return mesh;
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
      const avail = Q.w - 96;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const flake = (x, cx, cy, r) => {
      x.strokeStyle = Q.mark; x.lineWidth = 4; x.lineCap = "round";
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
        x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + c * r, cy + s * r); x.stroke();
        for (const f of [0.5, 0.75]) {
          const bx = cx + c * r * f, by = cy + s * r * f, l = r * 0.28;
          for (const sg of [1, -1]) {
            const b = a + (sg * Math.PI) / 3;
            x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + Math.cos(b) * l, by + Math.sin(b) * l); x.stroke();
          }
        }
      }
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(8,16,40,0.35)"; x.beginPath(); x.roundRect(ox + 5, oy + 10, pw, ph, 26); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 26); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 24); x.stroke();
      flake(x, ox + 42, oy + ph / 2, 22);
      const tx = ox + 84;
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

  const props = { room, pane, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: dendrite, motion: dendrite,
  };
}
