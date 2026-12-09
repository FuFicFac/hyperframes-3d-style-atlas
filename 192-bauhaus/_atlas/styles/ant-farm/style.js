// styles/ant-farm/style.js — "Ant Farm" (style contract, kit-api §3).
//
// A thin upright habitat on a bright desk: a pale maple frame, two fresnel-glass panes and a sand slab between them.
// The sand's front face is ONE displaced plane with a custom shader: three soft colour bands, low-frequency mottle, and
// tunnels carved from a baked field texture (R = time the texel opens, G = signed distance to the final tunnel wall,
// B = position along the store road). A texel is open when uTime passes its opening time; the hollow has a half-pipe
// profile (deepest on the tunnel axis, a flat back wall in chambers), so the vertex shader pushes it back, and the
// fragment shader takes its normal from the same field (lit floors and back walls, dark ceilings, a soft self-shadow
// from the upper-left lip). The top of the sand is a strip rewritten each frame from the plan's surface + mound; the
// mound's cross-section shows each grain's source band (a static layer map: layers only ever add on top).
// Ants are instanced (three ellipsoids each + 16 thin leg / antenna segments), posed from plan.antAt(i, t).
// Nothing animates by itself: every update(t) reads the dig plan (dig-plan.js) for t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, paintPixels, canvasTexture, uploadTexture } from "../../kit/textures.js";
import { fresnelGlass, GLSL_SAFE } from "../../kit/materials.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { clamp, ease } from "../../kit/time.js";
import * as dig from "./dig-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const v3 = (c) => new THREE.Vector3(c.r, c.g, c.b);

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, H = spec.habitat, F = spec.farm, SL = spec.sandLook;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const Y0 = H.baseH + H.bottomBar;           // inner floor of the habitat (world y)
  const zFace = H.gap / 2 - 0.0002;           // the sand's front face (world z), just behind the front pane
  const zAnt = zFace - F.sand.tunnelDepth * 0.5;
  const IW = H.innerW;

  /** world(x, y) from inner coordinates */
  const W = (x, y, z = zAnt) => new THREE.Vector3(x, Y0 + y, z);

  // ---------------------------------------------------------------- the room: birch desk, warm wall with window light
  function room() {
    const R = spec.room;
    const g = new THREE.Group(); g.name = "room";
    const wallTex = canvasTexture(paintPixels([512, 256], (u, v) => {
      // a soft warm window patch upper left, gentle falloff; very low frequency (cheap to encode)
      const dx = (u - 0.3) / 0.42, dy = (v - 0.3) / 0.5;
      const k = 0.9 + 0.12 * Math.exp(-(dx * dx + dy * dy)) - 0.05 * v;
      return [k, k * 0.985, k * 0.955];
    }), { srgb: true });
    const wallMat = materials.wall.clone(); wallMat.map = wallTex; wallMat.name = "wallPlaster";
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.wallH), wallMat);
    wall.position.set(0, R.wallH / 2 - 0.2, R.wallZ); wall.receiveShadow = true; wall.name = "wall";
    g.add(wall);
    const birch = woodTexture({ size: 512, boards: 2, seed: 1881, grainFreq: 10, contrast: 0.16, dark: "#d4b58a", mid: "#e2c79c", light: "#ecd6b0", seam: "#c9a77a" });
    birch.repeat.set(2.6, 1.6);
    const topMat = materials.desk.clone(); topMat.map = birch; topMat.name = "deskTop";
    const desk = new THREE.Mesh(new THREE.BoxGeometry(R.deskW, R.deskH, R.deskD), [materials.mapleEdge, materials.mapleEdge, topMat, materials.mapleEdge, materials.mapleEdge, materials.mapleEdge]);
    desk.position.set(0, -R.deskH / 2, R.wallZ + R.deskD / 2); desk.receiveShadow = true; desk.name = "desk";
    g.add(desk);
    return g;
  }

  // ---------------------------------------------------------------- the habitat
  function habitat(plan) {
    const g = new THREE.Group(); g.name = "habitat";
    // ---- maple frame + plinth
    const mapleTex = woodTexture({ size: 512, boards: 1, seed: 1882, grainFreq: 14, contrast: 0.22, dark: "#dcbf92", mid: "#ecd3a8", light: "#f6e4c2", seam: "#c9a576" });
    const maple = materials.maple.clone(); maple.map = mapleTex; maple.name = "mapleFrame";
    const r = H.radius, D = H.depth;
    const outerW = IW + 2 * H.bar, sideH = H.innerH + H.bar + H.bottomBar;
    const bar = (w, h, d, x, y, z, name) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), maple);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; m.name = name; g.add(m); return m;
    };
    bar(outerW, H.bar, D, 0, Y0 + H.innerH + H.bar / 2, 0, "frameTop");
    bar(outerW, H.bottomBar, D, 0, H.baseH + H.bottomBar / 2, 0, "frameBottom");
    bar(H.bar, sideH, D, -(IW / 2 + H.bar / 2), H.baseH + sideH / 2, 0, "frameLeft");
    bar(H.bar, sideH, D, IW / 2 + H.bar / 2, H.baseH + sideH / 2, 0, "frameRight");
    const plinth = bar(H.baseW, H.baseH, H.baseD, 0, H.baseH / 2, 0, "plinth");
    plinth.material = maple;
    // ---- glass panes (fresnel; no transmission pass) + edge glints + one soft reflection streak
    const GL = spec.glassLook;
    const glassMat = fresnelGlass({ color: GL.color, alphaFace: GL.alphaFace, alphaRim: GL.alphaRim, fresnelPower: GL.fresnelPower, rimStrength: GL.rimStrength, envIntensity: GL.envIntensity, doubleSide: false });
    glassMat.name = "glass";
    const paneGeo = new THREE.BoxGeometry(IW + 0.008, H.innerH + 0.008, H.glassT);
    const front = new THREE.Mesh(paneGeo, glassMat); front.position.set(0, Y0 + H.innerH / 2, H.gap / 2 + H.glassT / 2);
    const back = new THREE.Mesh(paneGeo, glassMat); back.position.set(0, Y0 + H.innerH / 2, -(H.gap / 2 + H.glassT / 2));
    front.renderOrder = 6; back.renderOrder = 5; front.name = "paneFront"; back.name = "paneBack";
    g.add(front, back);
    const edgeMat = new THREE.MeshBasicMaterial({ color: lin(GL.edge, GL.edgeLevel), transparent: true, opacity: 0.85, depthWrite: false });
    edgeMat.name = "glassEdge";
    const edges = new THREE.Group(); edges.name = "glassEdges";
    for (const [z, k] of [[H.gap / 2 + H.glassT, 1], [-(H.gap / 2), 0.6]]) {
      const t = 0.0007;
      const mk = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), edgeMat); m.position.set(x, y, z + 0.0002); m.scale.setScalar(1); m.renderOrder = 7; m.userData.noDepth = true; edges.add(m); return m; };
      mk(IW, t * k + 0.0002, 0, Y0 + H.innerH - t / 2);           // under the top bar
      mk(t * k + 0.0002, H.innerH, -IW / 2 + t / 2, Y0 + H.innerH / 2);
      mk(t * k + 0.0002, H.innerH, IW / 2 - t / 2, Y0 + H.innerH / 2);
    }
    g.add(edges);
    const streakTex = canvasTexture(paintPixels([256, 256], (u, v) => {
      const d = (u - v) * 0.7071; // a diagonal band
      const k = Math.exp(-((d / 0.11) ** 2)) * 0.8 + Math.exp(-(((d - 0.2) / 0.035) ** 2)) * 0.5;
      const e = Math.min(1, u * 6, (1 - u) * 6, v * 6, (1 - v) * 6);
      return [k * e, k * e, k * e];
    }), { srgb: false });
    const streakMat = new THREE.MeshBasicMaterial({ color: lin("#ffffff", GL.streak), map: streakTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    streakMat.name = "reflectionStreak";
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.2, H.innerH * 0.98), streakMat);
    streak.position.set(0.1, Y0 + H.innerH / 2, H.gap / 2 + H.glassT + 0.0004); streak.renderOrder = 8; streak.name = "streak"; streak.userData.noDepth = true;
    g.add(streak);

    // ---- the sand face
    const FL = F.field;
    const fw = FL.w, fh = FL.h, y1 = FL.y1;
    const raw = dig.fieldBake(plan, { w: fw, h: fh, x0: -IW / 2, x1: IW / 2, y0: 0, y1 });
    const half = new Uint16Array(raw.length);
    for (let i = 0; i < raw.length; i++) half[i] = THREE.DataUtils.toHalfFloat(raw[i]);
    const fieldTex = new THREE.DataTexture(half, fw, fh, THREE.RGBAFormat, THREE.HalfFloatType);
    fieldTex.minFilter = THREE.LinearFilter; fieldTex.magFilter = THREE.LinearFilter; fieldTex.generateMipmaps = false;
    fieldTex.wrapS = fieldTex.wrapT = THREE.ClampToEdgeWrapping; fieldTex.needsUpdate = true;
    // mound layers (static) and the per-frame surface line
    const hMax = 0.034, LW = 512, LH = 40;
    const layers = dig.moundLayers(plan, { w: LW, h: LH, x0: -IW / 2, x1: IW / 2, hMax });
    const layerTex = new THREE.DataTexture(layers, LW, LH, THREE.RGFormat, THREE.UnsignedByteType);
    layerTex.minFilter = THREE.LinearFilter; layerTex.magFilter = THREE.LinearFilter; layerTex.generateMipmaps = false; layerTex.needsUpdate = true;
    const TW = 512;
    const topHalf = new Uint16Array(TW);
    const topTex = new THREE.DataTexture(topHalf, TW, 1, THREE.RedFormat, THREE.HalfFloatType);
    topTex.minFilter = THREE.LinearFilter; topTex.magFilter = THREE.LinearFilter; topTex.generateMipmaps = false; topTex.needsUpdate = true;
    const S = F.sand;
    const wv = (ws) => new THREE.Vector4(ws[0][0], ws[0][1], ws[0][2], 0);
    const wv2 = (ws) => new THREE.Vector4(ws[1][0], ws[1][1], ws[1][2], 0);
    const cols = [P.sandPale, P.sandOchre, P.sandRust].map((h) => v3(lin(h)));
    const sun = lights.sun;
    const L = new THREE.Vector3(sun.position.x - sun.target.position.x, sun.position.y - sun.target.position.y, sun.position.z - sun.target.position.z).normalize();
    const U = {
      uTime: { value: 0 }, uField: { value: fieldTex }, uLayers: { value: layerTex }, uTop: { value: topTex },
      uW: { value: IW }, uY1: { value: y1 }, uHMax: { value: hMax }, uTexel: { value: new THREE.Vector2(1 / fw, 1 / fh) },
      uDepth: { value: S.tunnelDepth }, uRad: { value: F.network.r * 1000 * 0.92 },
      uSurf: { value: S.surface.y }, uSurfA: { value: wv(S.surface.waves) }, uSurfB: { value: wv2(S.surface.waves) },
      uB0: { value: new THREE.Vector4(S.bands[0].y, 0, 0, 0) }, uB0A: { value: wv(S.bands[0].waves) }, uB0B: { value: wv2(S.bands[0].waves) },
      uB1: { value: new THREE.Vector4(S.bands[1].y, 0, 0, 0) }, uB1A: { value: wv(S.bands[1].waves) }, uB1B: { value: wv2(S.bands[1].waves) },
      uSoft: { value: S.soft }, uCol0: { value: cols[0] }, uCol1: { value: cols[1] }, uCol2: { value: cols[2] },
      uLook: { value: new THREE.Vector4(SL.mottle, SL.mottleCell, SL.speckle, SL.speckleCell) },
      uLook2: { value: new THREE.Vector4(SL.backWall, SL.ao, SL.rim, SL.shadow) },
      uFade: { value: new THREE.Vector2(...SL.speckleFade) }, uMound: { value: SL.mound }, uWall: { value: SL.wall },
      uLight: { value: new THREE.Vector2(L.x / L.z, L.y / L.z) },
      uRoad: { value: 0 }, uRoadFront: { value: 0 }, uGlow: { value: v3(lin(P.glow, SL.glow)) }, uTint: { value: v3(lin(P.glowTint)) },
    };
    // Two layers, no displacement: the FRONT face (at the glass) is see-through where the hollow is open (alpha, so its
    // edges are anti-aliased); the BACK layer, one tunnel depth behind, is the hollow's back wall with a half-pipe
    // normal, self-shadow, rim and AO. Ants and stored seeds live between the two; parallax between them is real.
    const COMMON = /* glsl */ `
uniform float uTime; uniform sampler2D uField; uniform float uW; uniform float uY1; uniform float uDepth; uniform float uRad;
float openT(vec4 f) { return smoothstep(f.r - 0.035, f.r + 0.035, uTime); }
// half-pipe hollow: 0 at the wall, 1 on the axis (and across chambers)
float profileOf(vec4 f) { float s = clamp(f.g / uRad, 0.0, 1.0); return sqrt(max(s * (2.0 - s), 0.0)); }
float hollowAt(vec2 uv) { vec4 f = textureLod(uField, uv, 0.0); return profileOf(f) * openT(f); }
`;
    const FRAG_PARS = /* glsl */ `
${GLSL_SAFE}
varying vec2 vIn; varying vec2 vFUv; vec3 vRoadGlow = vec3(0.0);
uniform sampler2D uLayers; uniform sampler2D uTop; uniform float uHMax; uniform vec2 uTexel;
uniform float uSurf; uniform vec4 uSurfA; uniform vec4 uSurfB;
uniform vec4 uB0; uniform vec4 uB0A; uniform vec4 uB0B; uniform vec4 uB1; uniform vec4 uB1A; uniform vec4 uB1B;
uniform float uSoft; uniform vec3 uCol0; uniform vec3 uCol1; uniform vec3 uCol2;
uniform vec4 uLook; uniform vec4 uLook2; uniform vec2 uFade; uniform float uMound; uniform float uWall; uniform vec2 uLight;
uniform float uRoad; uniform float uRoadFront; uniform vec3 uGlow; uniform vec3 uTint;
float wv(float x, vec4 a, vec4 b) { return a.x * sin(a.y * x + a.z) + b.x * sin(b.y * x + b.z); }
float hh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), u.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), u.x), u.y); }
vec3 bandCol(vec2 p) {
  // bands with a slightly ragged boundary (sand is poured, not ruled)
  float rag = (vnoise(vec2(p.x / 0.0035, 3.1)) - 0.5) * 0.0018 + (vnoise(vec2(p.x / 0.0011, 8.7)) - 0.5) * 0.0006;
  float b0 = uB0.x + wv(p.x, uB0A, uB0B) + rag, b1 = uB1.x + wv(p.x, uB1A, uB1B) - rag;
  vec3 c = mix(uCol2, uCol1, smoothstep(b1 - uSoft, b1 + uSoft, p.y));
  return mix(c, uCol0, smoothstep(b0 - uSoft, b0 + uSoft, p.y));
}
// packed grains: nearest jittered point per cell (Worley F1): a bead with a darker gap, its own tint
vec2 grains(vec2 q) {
  vec2 ip = floor(q), fp = fract(q);
  float d1 = 8.0, id = 0.5;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), c = ip + o;
    vec2 jp = 0.15 + 0.7 * vec2(hh(c), hh(c + 17.13));
    vec2 d = o + jp - fp;
    float dd = dot(d, d);
    float take = step(dd, d1);
    id = mix(id, hh(c + 5.31), take);
    d1 = min(d1, dd);
  }
  return vec2(d1, id);
}
`;
    const COLOR = (back) => /* glsl */ `
{
  vec2 p = vIn;
  // derivatives first, for every pixel (uniform control flow), then any discard
  vec2 q = p / uLook.w;
  float fwq = length(fwidth(q));
  float mpp = length(fwidth(p));                     // metres per pixel
  float top = texture(uTop, vec2(p.x / uW + 0.5, 0.5)).r * 0.001 + 0.15;
  vec4 f = texture(uField, vFUv);
  float ot = openT(f);
  float aaw = max(mpp * 1000.0 * 0.8, 0.04);         // the sdf is in mm
  float inside = smoothstep(-aaw, aaw, f.g) * ot;
  float topA = 1.0 - smoothstep(top - mpp * 0.7, top + mpp * 0.7, p.y);
  if (topA <= 0.001) discard;
  float surf = uSurf + wv(p.x, uSurfA, uSurfB);
  // body sand: the bands; mound sand (above the original surface): the band each grain came from
  vec3 col = bandCol(p);
  float inMound = smoothstep(-0.0004, 0.0004, p.y - surf);
  vec2 lay = texture(uLayers, vec2(p.x / uW + 0.5, clamp((p.y - surf) / uHMax, 0.0, 1.0))).rg;
  vec3 mc = lay.r < 0.5 ? mix(uCol0, uCol1, lay.r * 2.0) : mix(uCol1, uCol2, lay.r * 2.0 - 1.0);
  mc *= uMound * (0.95 + 0.1 * lay.g);
  mc *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.0012, top - p.y)) * smoothstep(0.0, 0.002, p.y - surf); // the pile's rim
  col = mix(col, mc, inMound);
  // soft low-frequency mottle + packed grains (faded where a grain is under ~2.5 px: no shimmer, no bitrate)
  float m = vnoise(p / uLook.y) * 0.6 + vnoise(p / (uLook.y * 3.0) + 7.1) * 0.4;
  col *= 1.0 + uLook.x * (m - 0.5) * 2.0;
  vec2 gr = grains(q);
  float gk = (1.0 - smoothstep(uFade.x, uFade.y, fwq)) * uLook.z * (1.0 + 0.6 * inMound);
  float bead = (0.8 + 0.4 * gr.y) * (1.03 - 0.16 * smoothstep(0.1, 0.5, gr.x));
  col *= mix(1.0, bead, gk);
${back ? `
  // ---- BACK: the hollow's back wall (only ever seen through the openings)
  float hol = profileOf(f) * ot;
  float sh = 0.0;
  for (int k = 1; k <= 3; k++) {
    float fr = float(k) / 3.0;
    vec2 o = uLight * uDepth * hol * fr;
    float hq = hollowAt(vFUv + vec2(o.x / uW, o.y / uY1));
    sh += smoothstep(0.1, 0.0, hq - hol * (1.0 - fr) + 0.03) / 3.0;
  }
  float ao = mix(1.0 - uLook2.y, 1.0, smoothstep(0.0, 3.5, f.g));
  float rim = mix(1.0 - uLook2.z, 1.0, smoothstep(0.0, 1.3, f.g));
  float lit = uLook2.x * ao * rim * (1.0 - uLook2.w * sh * inside);
  col *= mix(uWall, lit, inside);     // outside the opening = the tunnel's side wall (seen only by parallax)
  // the store road glows faintly warm in beat 5 (B = position along the road, < 0 off it)
  float road = smoothstep(-0.02, 0.02, f.b) * (1.0 - smoothstep(uRoadFront - 0.06, uRoadFront, f.b)) * uRoad * inside;
  col = mix(col, col * uTint * 1.32, road * 0.9);
  vRoadGlow = uGlow * road * (0.35 + 0.65 * hol);
  diffuseColor.rgb = col;
` : `
  // ---- FRONT: the sand face against the glass, see-through where the hollow is open
  diffuseColor.rgb = col;
  diffuseColor.a = (1.0 - inside) * topA;
  if (diffuseColor.a < 0.002) discard;
`}
}`;
    const NORMAL = /* glsl */ `
{
  // the hollow's normal from the field (object space = world space: the layer is never rotated)
  float e = 1.5;
  float hx0 = hollowAt(vFUv - vec2(uTexel.x * e, 0.0)), hx1 = hollowAt(vFUv + vec2(uTexel.x * e, 0.0));
  float hy0 = hollowAt(vFUv - vec2(0.0, uTexel.y * e)), hy1 = hollowAt(vFUv + vec2(0.0, uTexel.y * e));
  float dzdx = -uDepth * (hx1 - hx0) / (2.0 * e * uTexel.x * uW);
  float dzdy = -uDepth * (hy1 - hy0) / (2.0 * e * uTexel.y * uY1);
  vec3 nObj = safeNorm(vec3(-dzdx, -dzdy, 1.0));
  normal = normalize((viewMatrix * vec4(nObj, 0.0)).xyz);
}`;
    const sandMaterial = (back) => {
      const m = materials.sand.clone(); m.name = back ? "sandBack" : "sandFront";
      m.userData.sand = U;
      if (!back) { m.transparent = true; m.depthWrite = false; }
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", `#include <common>\n${COMMON}\nvarying vec2 vIn; varying vec2 vFUv;`)
          .replace("#include <begin_vertex>", `#include <begin_vertex>
vec2 inXY = vec2(position.x, position.y + uY1 * 0.5);
vIn = inXY; vFUv = vec2(inXY.x / uW + 0.5, inXY.y / uY1);`);
        let fs = sh.fragmentShader
          .replace("#include <common>", `#include <common>\n${COMMON}\n${FRAG_PARS}`)
          .replace("#include <color_fragment>", `#include <color_fragment>\n${COLOR(back)}`);
        if (back) fs = fs
          .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>\n${NORMAL}`)
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vRoadGlow;");
        sh.fragmentShader = fs;
      };
      m.customProgramCacheKey = () => (back ? "ant-farm-sand-back-2" : "ant-farm-sand-front-2");
      return m;
    };
    const faceGeo = new THREE.PlaneGeometry(IW, y1, 1, 1);
    const face = new THREE.Mesh(faceGeo, sandMaterial(false));
    face.position.set(0, Y0 + y1 / 2, zFace); face.receiveShadow = true; face.castShadow = false; face.name = "sandFront";
    face.renderOrder = 2;
    const backWall = new THREE.Mesh(faceGeo, sandMaterial(true));
    backWall.position.set(0, Y0 + y1 / 2, zFace - S.tunnelDepth); backWall.receiveShadow = true; backWall.castShadow = false; backWall.name = "sandBack";
    g.add(backWall, face);

    // ---- the top strip (surface + mound), rewritten each frame from the plan
    const NT = 300;
    const tPos = new Float32Array((NT + 1) * 2 * 3), tNor = new Float32Array((NT + 1) * 2 * 3), tCol = new Float32Array((NT + 1) * 2 * 3);
    const tIdx = [];
    for (let i = 0; i < NT; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; tIdx.push(a, c, b, b, c, d); }
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute("position", new THREE.BufferAttribute(tPos, 3));
    tGeo.setAttribute("normal", new THREE.BufferAttribute(tNor, 3));
    tGeo.setAttribute("color", new THREE.BufferAttribute(tCol, 3));
    tGeo.setIndex(tIdx);
    const topMat = materials.sand.clone(); topMat.vertexColors = true; topMat.name = "sandTop";
    const strip = new THREE.Mesh(tGeo, topMat); strip.name = "sandTop"; strip.receiveShadow = true; strip.castShadow = false; strip.frustumCulled = false;
    g.add(strip);
    const zB = -H.gap / 2 + 0.0002;
    const colAt = (band, k) => { const c = band < 0.5 ? new THREE.Color(P.sandPale).lerp(new THREE.Color(P.sandOchre), band * 2) : new THREE.Color(P.sandOchre).lerp(new THREE.Color(P.sandRust), band * 2 - 1); return c.multiplyScalar(k); };
    const layerBandAt = (x, hgt) => {
      const i = Math.max(0, Math.min(LW - 1, Math.floor(((x + IW / 2) / IW) * LW)));
      const j = Math.max(0, Math.min(LH - 1, Math.floor((hgt / hMax) * LH - 0.5)));
      return layers[(j * LW + i) * 2] / 255;
    };
    const baseTop = new THREE.Color(P.sandPale).multiplyScalar(0.98);
    const tmpC = new THREE.Color();

    g.userData = {
      face, backWall, strip, front, back, streak, fieldTex, topTex, U,
      /** update(t, { camX }) — every mesh from the plan at t */
      update(t, o = {}) {
        U.uTime.value = t;
        // surface line texture (mm above 0.15 m)
        for (let i = 0; i < TW; i++) {
          const x = -IW / 2 + ((i + 0.5) / TW) * IW;
          topHalf[i] = THREE.DataUtils.toHalfFloat((plan.topAt(x, t) - 0.15) * 1000);
        }
        uploadTexture(stage, topTex);
        // top strip
        for (let i = 0; i <= NT; i++) {
          const x = -IW / 2 + (i / NT) * IW;
          const y = plan.topAt(x, t), yl = plan.topAt(x - 0.0008, t), yr = plan.topAt(x + 0.0008, t);
          const sy = plan.surfaceY(x);
          const nx = -(yr - yl) / 0.0016, nl = Math.sqrt(nx * nx + 1);
          for (let k = 0; k < 2; k++) {
            const v = (i * 2 + k) * 3;
            tPos[v] = x; tPos[v + 1] = Y0 + y; tPos[v + 2] = k === 0 ? zFace : zB;
            tNor[v] = nx / nl; tNor[v + 1] = 1 / nl; tNor[v + 2] = 0;
            const hm = y - sy;
            if (hm > 0.0006) tmpC.copy(colAt(layerBandAt(x, hm - 0.0004), SL.mound * 0.98)); else tmpC.copy(baseTop);
            tCol[v] = tmpC.r; tCol[v + 1] = tmpC.g; tCol[v + 2] = tmpC.b;
          }
        }
        tGeo.attributes.position.needsUpdate = true; tGeo.attributes.normal.needsUpdate = true; tGeo.attributes.color.needsUpdate = true;
        // the reflection streak drifts against the camera (a reflection of the window, not a mark on the glass)
        streak.position.x = 0.12 - (o.camX ?? 0) * 0.9;
        // road glow (beat 5): level and front from the scene
        U.uRoad.value = o.road ?? 0; U.uRoadFront.value = o.roadFront ?? 0;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the colony: ants, carried grains, seeds
  function colony(plan) {
    const A = spec.ant, n = plan.ants.length;
    const g = new THREE.Group(); g.name = "colony";
    const antMat = materials.ant.clone(); antMat.name = "antBody";
    const legMat = materials.antLeg.clone(); legMat.name = "antLeg";
    const bodies = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), antMat, n * 3);
    bodies.name = "antBodies"; bodies.castShadow = true; bodies.receiveShadow = false; bodies.frustumCulled = false;
    const NL = 16;
    const legGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, false);
    const legs = new THREE.InstancedMesh(legGeo, legMat, n * NL);
    legs.name = "antLegs"; legs.castShadow = true; legs.frustumCulled = false;
    const grainMat = materials.grain.clone(); grainMat.name = "grainCarried";
    const carried = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), grainMat, n);
    carried.name = "grainsCarried"; carried.castShadow = true; carried.frustumCulled = false;
    const bandCol = [lin(P.sandPale, 0.95), lin(P.sandOchre, 0.95), lin(P.sandRust, 0.95)];
    for (let i = 0; i < n; i++) carried.setColorAt(i, bandCol[0]);
    const seedMat = materials.seed.clone(); seedMat.name = "seeds";
    const NS = plan.pile.length;
    const seeds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), seedMat, NS);
    seeds.name = "seeds"; seeds.castShadow = true; seeds.receiveShadow = true; seeds.frustumCulled = false;
    g.add(bodies, legs, carried, seeds);

    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion();
    const V = new THREE.Vector3(), Sc = new THREE.Vector3(), AX = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
    const A0 = new THREE.Vector3(), A1 = new THREE.Vector3(), Dv = new THREE.Vector3();
    const antM = new THREE.Matrix4(), antQ = new THREE.Quaternion(), antP = new THREE.Vector3();
    const parts = [A.head, A.thorax, A.gaster];
    // legs in the ant's local frame: x forward, y left, z dorsal (toward the camera in the tunnels)
    const LEGS = [
      { x: 0.0011, a: 0.85, t: 0.45, grp: 0 }, { x: 0.0003, a: 1.62, t: 1.75, grp: 1 }, { x: -0.0005, a: 2.35, t: 2.75, grp: 0 },
    ];
    const FEM = 0.0021, TIB = 0.0027;
    const seg = (k, a, b, rad) => {
      a.applyMatrix4(antM); b.applyMatrix4(antM);
      Dv.subVectors(b, a); const len = Dv.length();
      if (len < 1e-7) { M.makeScale(0, 0, 0); legs.setMatrixAt(k, M); return; }
      Dv.divideScalar(len);
      Q.setFromUnitVectors(UP, Dv);
      V.addVectors(a, b).multiplyScalar(0.5);
      Sc.set(rad, len, rad);
      M.compose(V, Q, Sc); legs.setMatrixAt(k, M);
    };
    const hash = (i, j) => { const x = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return x - Math.floor(x); };

    /** antFrame(pose, i) -> sets antM (local -> world) */
    const antFrame = (p, i) => {
      // lane offset: to the right of the direction of travel, in the glass plane
      const rx = Math.sin(p.h), ry = -Math.cos(p.h);
      antP.copy(W(p.x + rx * p.lane, p.y + ry * p.lane, zAnt + (hash(i, 3) - 0.5) * 0.0005));
      // on the surface the ant rolls onto its legs (seen from the side); in the tunnels it shows its back to the glass
      const facingLeft = Math.cos(p.h) < 0;
      const roll = -(facingLeft ? -1 : 1) * (Math.PI / 2) * 0.78 * p.surf;
      Qa.setFromAxisAngle(Z, p.h);
      Qb.setFromAxisAngle(X, roll);
      antQ.copy(Qa).multiply(Qb);
      antM.compose(antP, antQ, Sc.set(1, 1, 1));
    };

    g.userData = {
      bodies, legs, carried, seeds,
      update(t) {
        let kc = 0;
        for (let i = 0; i < n; i++) {
          const p = plan.antAt(i, t);
          antFrame(p, i);
          // body: three ellipsoids
          for (let j = 0; j < 3; j++) {
            const [x, y, rx, ry, rz] = parts[j];
            const bob = j === 2 ? Math.sin(t * 9 + i) * 0.00012 * p.moving : 0;
            V.set(x, y + bob, 0).applyMatrix4(antM);
            M.compose(V, antQ, Sc.set(rx, ry, rz)); bodies.setMatrixAt(i * 3 + j, M);
          }
          // legs: tripod gait at a fixed 6.5 Hz while walking (time-based: no aliasing at 30 fps), drooping on the surface
          const ph = t * Math.PI * 2 * 6.5 + hash(i, 1) * 6.283;
          const droop = 1.25 * p.surf;
          for (let l = 0; l < 6; l++) {
            const Lg = LEGS[l % 3], side = l < 3 ? 1 : -1;
            const grp = (Lg.grp + (side > 0 ? 0 : 1)) % 2;
            const sw = 0.3 * Math.sin(ph + grp * Math.PI) * p.moving + (p.dig ? 0.12 * Math.sin(t * 40 + l) : 0);
            const a = Lg.a + sw, tb = Lg.t + sw;
            A0.set(Lg.x, side * 0.0005, 0);
            A1.set(Lg.x + Math.cos(a) * FEM, side * (0.0005 + Math.sin(a) * FEM), 0.0004 * p.surf);
            const k0 = i * NL + l * 2;
            const B0 = A1.clone(), B1 = new THREE.Vector3(A1.x + Math.cos(tb) * TIB * (1 - 0.35 * p.surf), side * (Math.abs(A1.y) + Math.abs(Math.sin(tb)) * TIB * (1 - 0.35 * p.surf)), -droop * TIB * 0.85);
            seg(k0, A0.clone(), A1.clone(), A.legR);
            seg(k0 + 1, B0, B1, A.legR * 0.85);
          }
          // antennae
          for (let s2 = 0; s2 < 2; s2++) {
            const side = s2 ? -1 : 1;
            const wig = 0.18 * Math.sin(t * 7 + i * 1.7 + s2 * 2.1);
            const a = 0.55 + wig, b = 0.12 + wig * 0.5;
            const h0 = new THREE.Vector3(0.0039, side * 0.00035, 0.0002);
            const h1 = new THREE.Vector3(h0.x + Math.cos(a) * 0.0016, side * (0.00035 + Math.sin(a) * 0.0016), 0.0003);
            const h2 = new THREE.Vector3(h1.x + Math.cos(b) * 0.0019, side * (Math.abs(h1.y) + Math.sin(b) * 0.0019), 0.0003);
            const k0 = i * NL + 12 + s2 * 2;
            seg(k0, h0, h1.clone(), A.legR * 0.7);
            seg(k0 + 1, h1, h2, A.legR * 0.55);
          }
          // carried grain (a pellet of the band it was dug from); seeds are drawn below
          if (p.carry && p.carry.type === "grain") {
            const gr = plan.grains.find((q) => q.id === p.carry.id);
            V.set(0.0049, 0, 0.0002).applyMatrix4(antM);
            M.compose(V, antQ, Sc.set(0.00115, 0.00105, 0.001)); carried.setMatrixAt(kc, M);
            carried.setColorAt(kc, bandCol[gr ? gr.band : 0]); kc++;
          }
        }
        carried.count = kc; carried.visible = kc > 0;
        // seeds: on the pile, in a mandible, or in the store (put down, then settling into the slot)
        const SZ = F.seedSize;
        const holder = new Map();
        for (let i = 0; i < n; i++) { const L = plan.legAt(plan.ants[i], t); if (L.carry && L.carry.type === "seed") holder.set(L.carry.id, i); }
        for (let k = 0; k < NS; k++) {
          const s = plan.seedAt(k, t);
          if (s.where === "pile") {
            const z = zFace - 0.0016 - s.z * 0.0042 - 0.0011;
            V.set(s.x, Y0 + plan.surfaceY(s.x) + s.h, z);
            Q.setFromAxisAngle(Z, s.rot * 0.4);
          } else if (s.where === "carried") {
            const ai = holder.get(k);
            if (ai === undefined) { M.makeScale(0, 0, 0); seeds.setMatrixAt(k, M); continue; }
            antFrame(plan.antAt(ai, t), ai);
            V.set(0.0052, 0, 0.0003).applyMatrix4(antM);
            Q.copy(antQ).multiply(Qa.setFromAxisAngle(Z, 1.35));
          } else if (s.where === "store") {
            V.set(s.x, Y0 + s.y, zAnt - 0.0006);
            Q.setFromAxisAngle(Z, s.rot);
          } else { M.makeScale(0, 0, 0); seeds.setMatrixAt(k, M); continue; }
          M.compose(V, Q, Sc.set(SZ[0], SZ[1], SZ[2])); seeds.setMatrixAt(k, M);
        }
        bodies.instanceMatrix.needsUpdate = true; legs.instanceMatrix.needsUpdate = true;
        carried.instanceMatrix.needsUpdate = true; if (carried.instanceColor) carried.instanceColor.needsUpdate = true;
        seeds.instanceMatrix.needsUpdate = true;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line, roll between labels
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - 150;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, Wc, Hc, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(40,22,10,0.28)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // a little three-band swatch on the left (the sand)
      const sx = ox + 30, sy = oy + 22, sw = 44, shh = ph - 44;
      Q.bands.forEach((c, i) => { x.fillStyle = c; x.fillRect(sx, sy + (i * shh) / 3, sw, shh / 3 + 0.5); });
      x.strokeStyle = "rgba(255,255,255,0.55)"; x.lineWidth = 2; x.strokeRect(sx, sy, sw, shh);
      const tx = ox + 100;
      x.save(); x.beginPath(); x.rect(tx - 8, oy + 6, pw - (tx - ox) - 12, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.95;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * roll);
      if (st.b) line(st.b, st.sb, (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutCubic(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, sa: sizeFor(Lb.a), sb: b ? sizeFor(b) : 0 });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { room, habitat, colony, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: dig, motion: dig, frame: { Y0, zFace, zAnt, innerW: IW },
  };
}
