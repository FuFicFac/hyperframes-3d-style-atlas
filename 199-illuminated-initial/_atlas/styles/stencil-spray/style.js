// styles/stencil-spray/style.js — "Stencil Spray": cut, spray, lift. The look lives in spec.js; WHAT is cut, WHERE the can
// goes, WHEN each card moves and how much paint lands where, live in spray-plan.js (a THREE-free planner shared with
// the SCORE). This file turns the plan into pictures:
//   * the wall is ~1200 instanced rounded bricks in running bond over a recessed mortar plane, all painted coral with
//     worn blotches; ONE patched MeshStandardMaterial shades both, adding the three spray layers from world x, y:
//     deposit (closed-form erf integral for the layer being sprayed, a baked texture for finished layers) x the layer's
//     hole mask (a baked signed-distance field, anti-aliased with fwidth), speckle-thresholded for the droplet fringe,
//     plus drips that run down at a fixed speed;
//   * three slate card stencils (kit cardGeometry with real holes, 4 mm thick, lighter cut edge) whose front face shows
//     its own layer's deposit UNMASKED (the full fuzzy pass), masking-tape corners, hinge poses from the plan;
//   * three plain spray cans (lathe body, metal dome, actuator, nozzle) that hang from their nozzle on the path;
//   * the mist: a closed cone (rendered BackSide) whose fragment shader ray-marches a Gaussian plume along the view ray
//     (14 steps, swirls drifting toward the wall) and turns the optical depth into opacity, so it reads as a soft volume
//     with depth, not a sprite; plus ~240 droplets streaming along the cone (positions a pure function of t);
//   * a concrete pavement and an overlay caption whose old line rolls up and out as the new one rolls in.
// Props never animate themselves: the scene calls set.update(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { cardGeometry, shapes } from "../../kit/shapes.js";
import { valueNoise2 } from "../../kit/noise.js";
import { hash01, clamp, lerp, ease } from "../../kit/time.js";
import * as plan from "./spray-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (h) => new THREE.Color(h);
const MAXSEG = 64, MAXDRIP = 4;

/** GLSL shared by the wall and the card fronts: deposit (live closed form / baked), masks, speckle coverage, drips */
const PAINT_GLSL = /* glsl */ `
#define MAXSEG ${MAXSEG}
#define MAXDRIP ${MAXDRIP}
uniform sampler2D uFinal;
uniform sampler2D uSdf;
uniform sampler2D uSpeck;
uniform vec4 uBounds;
uniform vec2 uImg;
uniform vec4 uSeg[${MAXSEG * 2}];
uniform vec2 uLive;
uniform vec3 uMode;
uniform float uT;
uniform vec3 uSig;
uniform float uKc, uSpeckScale, uSpeckSoft, uSmooth;
uniform vec4 uDrip[MAXDRIP];
uniform vec4 uDripB[MAXDRIP];
float erfA(float x) {
  float s = sign(x), a = abs(x);
  float t = 1.0 / (1.0 + 0.3275911 * a);
  float y = 1.0 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-a * a);
  return s * y;
}
float PhiA(float x) { return 0.5 * (1.0 + erfA(x * 0.70710678)); }
float liveDeposit(vec2 p) {
  float a = 0.0, h = 0.0;
  for (int i = 0; i < MAXSEG; i++) {
    if (float(i) > uLive.y - 0.5) break;
    int j = 2 * (int(uLive.x + 0.5) + i);
    vec4 g = uSeg[j];
    vec4 q = uSeg[j + 1];
    vec2 d = g.zw - g.xy;
    float len = max(length(d), 1e-6);
    vec2 ud = d / len;
    vec2 r = p - g.xy;
    float s = dot(r, ud);
    float d2 = max(0.0, dot(r, r) - s * s);
    float L = len * clamp((uT - q.x) / max(q.y - q.x, 1e-6), 0.0, 1.0);
    a += q.z * exp(-d2 / (2.0 * uSig.x * uSig.x)) * (PhiA(s / uSig.x) - PhiA((s - L) / uSig.x));
    h += q.z * exp(-d2 / (2.0 * uSig.y * uSig.y)) * (PhiA(s / uSig.y) - PhiA((s - L) / uSig.y));
  }
  return a + uSig.z * h;
}
vec2 bakeUv(vec2 p) { return (p - uBounds.xy) * uBounds.zw; }
vec3 deposits(vec2 p) {
  vec3 fin = texture(uFinal, bakeUv(p)).rgb;
  float live = liveDeposit(p);
  return vec3(
    uMode.x > 1.5 ? fin.x : (uMode.x > 0.5 ? live : 0.0),
    uMode.y > 1.5 ? fin.y : (uMode.y > 0.5 ? live : 0.0),
    uMode.z > 1.5 ? fin.z : (uMode.z > 0.5 ? live : 0.0));
}
float coverage(float D, float n) {
  float c = (1.0 - exp(-uKc * max(D - 0.01, 0.0))) * 1.1;
  float nn = mix(uSpeckSoft + 0.03, 1.0, n);
  float sp = smoothstep(nn - uSpeckSoft, nn + uSpeckSoft, c);
  return mix(sp, clamp(c, 0.0, 1.0), uSmooth);
}
float dripA(vec2 p, vec4 d) {
  float dy = d.y - p.y;
  float w = d.w * (0.7 + 0.3 * clamp(dy / max(d.z, 1e-4), 0.0, 1.0));
  float body = (1.0 - smoothstep(w * 0.45, w, abs(p.x - d.x))) * step(0.0, dy) * (1.0 - smoothstep(d.z - 0.0015, d.z, dy));
  float bead = 1.0 - smoothstep(w * 0.95, w * 1.3, length(p - vec2(d.x, d.y - d.z)));
  return max(body, bead) * step(0.0004, d.z);
}
/** drip cover for layer k on surface kind w (0 wall, 1 card) */
float drips(vec2 p, float k, float w) {
  float a = 0.0;
  for (int i = 0; i < MAXDRIP; i++) {
    float sel = (1.0 - step(0.5, abs(uDripB[i].x - k))) * (1.0 - step(0.5, abs(uDripB[i].y - w)));
    a = max(a, dripA(p, uDrip[i]) * sel);
  }
  return a;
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
  const shadow = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m; };
  const WL = spec.wall, PT = spec.paint;

  // ---------------------------------------------------------------- data textures
  /** RGBA8 512^2, tiles: R = speckle (one random value per texel, linear filtered), G = tileable wear fbm, B = card mottle */
  function speckTexture() {
    const N = 512, data = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 4;
      data[k] = Math.round(255 * hash01(i, j, 977));
      const g = 0.55 * valueNoise2(i / 64, j / 64, 41, 8) + 0.3 * valueNoise2(i / 24, j / 24, 42, 21.333333333333332) + 0.15 * valueNoise2(i / 9, j / 9, 43, 56.888888888888886);
      data[k + 1] = Math.round(255 * clamp(g));
      data[k + 2] = Math.round(255 * clamp(0.6 * valueNoise2(i / 32, j / 32, 44, 16) + 0.4 * valueNoise2(i / 8, j / 8, 45, 64)));
      data[k + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }
  function halfTexture(B) {
    const half = new Uint16Array(B.data.length);
    for (let i = 0; i < B.data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(B.data[i]);
    const tex = new THREE.DataTexture(half, B.nx, B.ny, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  // ---------------------------------------------------------------- shared paint uniforms
  function paintUniforms(P0) {
    const B = P0.BOUNDS;
    const seg = Array.from({ length: MAXSEG * 2 }, () => new THREE.Vector4());
    const starts = [], counts = [];
    let n = 0;
    P0.layers.forEach((L) => {
      starts.push(n);
      for (const g of L.segs) {
        if (n >= MAXSEG) throw new Error("stencil-spray: too many spray segments");
        seg[2 * n].set(g.ax, g.ay, g.bx, g.by);
        seg[2 * n + 1].set(g.t0, g.t1, g.P, 0);
        n++;
      }
      counts.push(L.segs.length);
    });
    const U = {
      uFinal: { value: halfTexture(P0.bakeFinal(360, 190)) },
      uSdf: { value: halfTexture(P0.bakeSDF(860, 460)) },
      uSpeck: { value: speckTexture() },
      uBounds: { value: new THREE.Vector4(B.u0, B.v0, 1 / (B.u1 - B.u0), 1 / (B.v1 - B.v0)) },
      uImg: { value: new THREE.Vector2(plan.IMG.x0, plan.IMG.y0) },
      uSeg: { value: seg },
      uLive: { value: new THREE.Vector2(0, 0) },
      uMode: { value: new THREE.Vector3() },
      uT: { value: 0 },
      uSig: { value: new THREE.Vector3(0.06, 0.15, 0.1) },
      uKc: { value: PT.kc }, uSpeckScale: { value: PT.speckScale / 512 }, uSpeckSoft: { value: PT.speckSoft }, uSmooth: { value: PT.smooth },
      uDrip: { value: Array.from({ length: MAXDRIP }, () => new THREE.Vector4(0, 0, 0, 0)) },
      uDripB: { value: Array.from({ length: MAXDRIP }, () => new THREE.Vector4(-9, -9, 0, 0)) },
      cP0: { value: col(P.white) }, cP1: { value: col(P.teal) }, cP2: { value: col(P.black) },
    };
    U.starts = starts; U.counts = counts;
    return U;
  }

  // ---------------------------------------------------------------- the painted brick wall (bricks + mortar share one shader)
  function wallMaterial(U, { brick }) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: brick ? WL.rough : WL.mortarRough, metalness: 0 });
    const own = {
      cWall: { value: col(brick ? P.wall : P.wallMortar) }, cRaw: { value: col(brick ? P.brickRaw : P.mortarRaw) },
      uWear: { value: new THREE.Vector3(WL.wear.lo, WL.wear.hi, 1 / WL.wear.scale) },
      rWall: { value: brick ? WL.rough : WL.mortarRough }, rPaint: { value: PT.rough },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, own);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vWP;\nvarying float vTone;${brick ? "\nattribute float aTone;" : ""}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
  vec4 wpS = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  wpS = instanceMatrix * wpS;
#endif
  vWP = (modelMatrix * wpS).xyz;
  vTone = ${brick ? "aTone" : "1.0"};`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${PAINT_GLSL}
varying vec3 vWP;
varying float vTone;
uniform vec3 cWall, cRaw, cP0, cP1, cP2, uWear;
uniform float rWall, rPaint;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  vec2 pI = vWP.xy - uImg;
  vec3 Dp = deposits(pI);
  vec3 sd = texture(uSdf, bakeUv(pI)).rgb;
  vec3 aa = max(fwidth(sd), vec3(1e-5)) * 0.75;
  vec3 hole = vec3(1.0) - smoothstep(-aa, aa, sd);
  float n0 = texture(uSpeck, pI * uSpeckScale + vec2(0.37, 0.11)).r;
  float n1 = texture(uSpeck, pI * uSpeckScale + vec2(0.71, 0.53)).r;
  float n2 = texture(uSpeck, pI * uSpeckScale + vec2(0.13, 0.83)).r;
  float wearN = texture(uSpeck, vWP.xy * uWear.z).g;
  float wear = smoothstep(uWear.x, uWear.y, wearN);
  vec3 wallC = mix(cWall * vTone, cRaw, wear);
  float c0 = max(coverage(Dp.x * hole.x, n0), drips(pI, 0.0, 0.0));
  float c1 = max(coverage(Dp.y * hole.y, n1), drips(pI, 1.0, 0.0));
  float c2 = max(coverage(Dp.z * hole.z, n2), drips(pI, 2.0, 0.0));
  vec3 cc = mix(mix(mix(wallC, cP0, c0), cP1, c1), cP2, c2);
  float paintK = max(c0, max(c1, c2));
  diffuseColor.rgb = cc;`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
  roughnessFactor = mix(rWall + 0.05 * wear, rPaint, paintK);`);
    };
    m.customProgramCacheKey = () => (brick ? "stencil-wall-brick" : "stencil-wall-mortar");
    return m;
  }

  function wall(U) {
    const g = new THREE.Group(); g.name = "wall";
    const BR = WL.brick, px = BR.w + BR.joint, py = BR.h + BR.joint;
    const geo = new RoundedBoxGeometry(BR.w, BR.h, BR.d, 2, BR.radius);
    const items = [];
    const nRows = Math.ceil(WL.y1 / py);
    for (let r = 0; r < nRows; r++) {
      const off = (r % 2) * px * 0.5;
      for (let x = WL.x0 - px + off; x < WL.x1 + px; x += px) items.push([x, BR.joint * 0.5 + BR.h / 2 + r * py, r, Math.round((x - WL.x0) / px)]);
    }
    const mesh = new THREE.InstancedMesh(geo, wallMaterial(U, { brick: true }), items.length);
    const tone = new Float32Array(items.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    items.forEach(([x, y, r, c], i) => {
      const h = (a) => hash01(r, c, a) * 2 - 1;
      e.set(h(2) * BR.jitterRot, h(3) * BR.jitterRot, h(4) * BR.jitterRot * 0.5);
      q.setFromEuler(e);
      v.set(x, y, -BR.d / 2 + h(1) * BR.jitterZ);
      m4.compose(v, q, s);
      mesh.setMatrixAt(i, m4);
      tone[i] = 1 + WL.tone * h(5);
    });
    geo.setAttribute("aTone", new THREE.InstancedBufferAttribute(tone, 1));
    mesh.instanceMatrix.needsUpdate = true;
    shadow(mesh);
    mesh.name = "bricks";
    g.add(mesh);
    const mortar = new THREE.Mesh(new THREE.PlaneGeometry(WL.x1 - WL.x0 + 0.6, WL.y1 + 0.1), wallMaterial(U, { brick: false }));
    mortar.position.set((WL.x0 + WL.x1) / 2, (WL.y1 + 0.1) / 2, -WL.mortarDepth);
    mortar.receiveShadow = true;
    mortar.name = "mortar";
    g.add(mortar);
    return g;
  }

  // ---------------------------------------------------------------- pavement
  function pavement() {
    const L = spec.pavementLook, W = 7.2, D = 3.0;
    const N = 1024, ppm = N / 3.2;
    const data = new Uint8Array(N * N * 4), base = col(L.color), jc = col(L.jointColor);
    base.convertLinearToSRGB(); jc.convertLinearToSRGB();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i / ppm, z = j / ppm, k = (j * N + i) * 4;
      const n = 1 + L.noise * (valueNoise2(i / 40, j / 40, 61, N / 40) * 1.2 + valueNoise2(i / 7, j / 7, 62, N / 7) * 0.6 - 0.9);
      const gx = Math.abs(((x / L.slab) % 1 + 1) % 1 - 0.5) * L.slab, gz = Math.abs(((z / L.slab) % 1 + 1) % 1 - 0.5) * L.slab;
      const jt = Math.max(clamp(1 - (L.slab / 2 - gx) / L.joint), clamp(1 - (L.slab / 2 - gz) / L.joint));
      const c = [lerp(base.r * n, jc.r, jt), lerp(base.g * n, jc.g, jt), lerp(base.b * n, jc.b, jt)];
      data[k] = Math.round(255 * clamp(c[0])); data[k + 1] = Math.round(255 * clamp(c[1])); data[k + 2] = Math.round(255 * clamp(c[2])); data[k + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(W / 3.2, D / 3.2);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8;
    tex.needsUpdate = true;
    const m = materials.pavement.clone(); m.map = tex;
    const p = new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, D), m);
    p.position.set(0, -0.05, D / 2 - 0.12);
    p.receiveShadow = true;
    p.name = "pavement";
    return p;
  }

  // ---------------------------------------------------------------- the card stencils
  const toPath = (h) => {
    if (h.kind === "circle") { const p = new THREE.Path(); p.absarc(h.c[0], h.c[1], h.r, 0, Math.PI * 2, true); return p; }
    if (h.kind === "poly") return new THREE.Path(h.pts.map((q) => new THREE.Vector2(q[0], q[1])));
    // capsule: two half circles joined by straight sides
    const dx = h.b[0] - h.a[0], dy = h.b[1] - h.a[1], a = Math.atan2(dy, dx);
    const p = new THREE.Path();
    p.absarc(h.b[0], h.b[1], h.r, a - Math.PI / 2, a + Math.PI / 2, false);
    p.absarc(h.a[0], h.a[1], h.r, a + Math.PI / 2, a + Math.PI * 1.5, false);
    p.closePath();
    return p;
  };
  function cardFrontMaterial(U, k) {
    const C = spec.card;
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: C.rough, metalness: 0 });
    const own = {
      uSel: { value: new THREE.Vector3(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0) },
      uK: { value: k }, cCard: { value: col(P.card) }, cPaint: { value: col([P.white, P.teal, P.black][k]) },
      uSpOff: { value: new THREE.Vector2([0.37, 0.71, 0.13][k], [0.11, 0.53, 0.83][k]) },
      uMottle: { value: C.mottle }, rCard: { value: C.rough }, rPaint: { value: PT.rough },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, own);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vLoc;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vLoc = position.xy;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${PAINT_GLSL}
varying vec2 vLoc;
uniform vec3 uSel, cCard, cPaint;
uniform vec2 uSpOff;
uniform float uK, uMottle, rCard, rPaint;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  vec3 Dc = deposits(vLoc);
  float Dk = dot(Dc, uSel);
  float nk = texture(uSpeck, vLoc * uSpeckScale + uSpOff).r;
  float ck = max(coverage(Dk, nk), drips(vLoc, uK, 1.0));
  float mt = texture(uSpeck, vLoc * 0.9).b - 0.5;
  vec3 cardC = cCard * (1.0 + uMottle * 2.0 * mt);
  diffuseColor.rgb = mix(cardC, cPaint, ck);`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
  roughnessFactor = mix(rCard, rPaint, ck);`);
    };
    m.customProgramCacheKey = () => "stencil-card-front";
    return m;
  }
  function card(U, k, P0) {
    const L = P0.DESIGN.layers[k], c = L.card, th = plan.CARD.th;
    const shape = shapes.poly([[c.u0, c.v0], [c.u1, c.v0], [c.u1, c.v1], [c.u0, c.v1]]);
    for (const h of L.holes) shape.holes.push(toPath(h));
    const { geo } = cardGeometry(shape, th, 28, false);
    const mesh = shadow(new THREE.Mesh(geo, [cardFrontMaterial(U, k), materials.cardBack, materials.cardCore]));
    mesh.name = `card-${L.id}`;
    const uc = (c.u0 + c.u1) / 2;
    mesh.position.set(-uc, -c.v1, th / 2); // the back-top edge centre sits at the pivot
    const pivot = new THREE.Group(); pivot.name = `cardPivot-${L.id}`;
    pivot.add(mesh);
    // masking tape across the four corners (a third hangs past the card edge)
    const T = spec.tapeShape, tapes = [];
    const corners = [[c.u0, c.v1, -1, 1], [c.u1, c.v1, 1, 1], [c.u0, c.v0, -1, -1], [c.u1, c.v0, 1, -1]];
    corners.forEach(([x, y, sx, sy], i) => {
      const tg = new THREE.Group();
      const tm = shadow(new THREE.Mesh(new THREE.BoxGeometry(T.w, T.h, T.th), materials.tape), true, true);
      tg.add(tm);
      tg.position.set(x - sx * T.inset * 0.55, y - sy * T.inset * 0.55, th / 2 + T.th / 2 + 0.0002);
      tg.rotation.z = sx * sy > 0 ? -Math.PI / 4 : Math.PI / 4;
      tg.rotation.z += (hash01(k, i, 5) - 0.5) * 0.2;
      tg.visible = false;
      mesh.add(tg);
      tapes.push(tg);
    });
    pivot.userData = { mesh, tapes };
    return pivot;
  }

  // ---------------------------------------------------------------- spray cans (origin = bottom centre, nozzle faces -Z)
  function can(k) {
    const S = spec.can, R = plan.CAN.r;
    const g = new THREE.Group(); g.name = `can-${plan.LAYER_IDS[k]}`;
    const body = new THREE.MeshPhysicalMaterial({ color: col(S.colors[k]), roughness: S.rough, metalness: 0.05, clearcoat: S.clearcoat, clearcoatRoughness: 0.2 });
    const lathe = (pts, mat, seg = 40) => shadow(new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat));
    g.add(lathe([[0.0, 0.006], [0.024, 0.0045], [0.029, 0.0], [0.0315, 0.0025], [0.0325, 0.008], [R, 0.011]], materials.canMetal));
    g.add(lathe([[R, 0.011], [R, 0.168]], body));
    g.add(lathe([[R, 0.168], [0.0322, 0.174], [0.029, 0.182], [0.023, 0.189], [0.0165, 0.193], [0.0148, 0.1955], [0.0152, 0.1985], [0.0118, 0.1995], [0.0, 0.1998]], materials.canMetal));
    const act = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.0098, 0.0104, 0.015, 28), body));
    act.position.y = 0.2068;
    g.add(act);
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.004, 16), materials.canDark);
    noz.rotation.x = Math.PI / 2;
    noz.position.set(0, plan.CAN.nozzleY, plan.CAN.nozzleZ + 0.0015);
    g.add(noz);
    g.visible = false;
    return g;
  }

  // ---------------------------------------------------------------- the mist (ray-marched plume cone + droplets)
  const MIST_VS = /* glsl */ `
varying vec3 vL; varying vec3 vCamL;
void main() {
  vL = position;
  vCamL = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
  // local space: apex at the origin, axis +z, unit length and unit radius at the base (the mesh is scaled R, R, len).
  // The plume density is a Gaussian across the cone (width k z) with swirls drifting toward the wall; the fragment
  // integrates it along the view ray (14 steps, world step lengths) and turns the optical depth into opacity.
  const MIST_FS = /* glsl */ `
uniform vec3 uColor, uScaleW; uniform float uLevel, uT, uTurb, uDensity, uK;
varying vec3 vL; varying vec3 vCamL;
float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
float dens(vec3 p) {
  float z = clamp(p.z, 0.0, 1.0);
  float inside = step(0.0, p.z) * step(p.z, 1.0);
  float sg = uK * z + 0.03;
  float g = exp(-dot(p.xy, p.xy) / (2.0 * sg * sg));
  float ax = smoothstep(0.0, 0.18, z) * (0.75 + 0.25 * z);
  float n = 1.0 - uTurb + uTurb * vn(vec2(atan(p.y, p.x + 1e-4) * 1.6 + 2.0, z * 6.0 - uT * 8.0));
  return inside * g * ax * n;
}
void main() {
  vec3 rd = vL - vCamL;
  float Lloc = max(length(rd), 1e-4);
  vec3 dir = rd / Lloc;
  float span = min(Lloc, 2.6);
  float stepL = span / 14.0;
  float wl = length(dir * uScaleW) * stepL;
  float tau = 0.0;
  for (int i = 0; i < 14; i++) tau += dens(vL - dir * (float(i) + 0.5) * stepL) * wl;
  float a = uLevel * (1.0 - exp(-uDensity * tau));
  gl_FragColor = vec4(uColor, a);
}`;
  const DROP_VS = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uNoz, uAx, uP1, uP2; uniform float uLen, uR, uT, uRate, uLevel, uSize;
varying float vA;
float h11(float x) { return fract(sin(x * 127.1) * 43758.5453); }
void main() {
  float ph = uT * uRate * (0.8 + 0.4 * aSeed.w) + aSeed.x;
  float cyc = floor(ph), f = fract(ph);
  float a1 = h11(cyc * 1.7 + aSeed.y * 91.0) * 6.2831853;
  float rr = sqrt(h11(cyc * 3.1 + aSeed.z * 57.0));
  vec3 pos = uNoz + uAx * (f * uLen) + (uP1 * cos(a1) + uP2 * sin(a1)) * rr * uR * f;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize / max(0.05, -mv.z);
  vA = uLevel * smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.8, 1.0, f));
}`;
  const DROP_FS = /* glsl */ `
uniform vec3 uColor; varying float vA;
void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uColor, vA * (1.0 - smoothstep(0.25, 0.5, d))); }`;
  function mist() {
    const M = spec.mist;
    const g = new THREE.Group(); g.name = "mist";
    const coneGeo = new THREE.CylinderGeometry(1, 0.04, 1, 48, 1, false);
    coneGeo.rotateX(Math.PI / 2); coneGeo.translate(0, 0, 0.5); // apex (small end) at z = 0, base radius 1 at z = 1
    const cone = new THREE.Mesh(coneGeo, new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color() }, uScaleW: { value: new THREE.Vector3(0.1, 0.1, 0.2) }, uLevel: { value: 0 }, uT: { value: 0 },
        uTurb: { value: M.turbulence }, uDensity: { value: M.density }, uK: { value: M.width } },
      vertexShader: MIST_VS, fragmentShader: MIST_FS, transparent: true, depthWrite: false, side: THREE.BackSide,
    }));
    cone.renderOrder = 5; cone.frustumCulled = false;
    const n = M.drops, seeds = new Float32Array(n * 4), pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) seeds[i * 4 + c] = hash01(i, c, 313);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    dg.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
    const dm = new THREE.ShaderMaterial({
      uniforms: {
        uNoz: { value: new THREE.Vector3() }, uAx: { value: new THREE.Vector3() }, uP1: { value: new THREE.Vector3() }, uP2: { value: new THREE.Vector3() },
        uLen: { value: 0.2 }, uR: { value: 0.1 }, uT: { value: 0 }, uRate: { value: M.dropRate }, uLevel: { value: 0 }, uSize: { value: M.dropSize }, uColor: { value: new THREE.Color() },
      },
      vertexShader: DROP_VS, fragmentShader: DROP_FS, transparent: true, depthWrite: false,
    });
    const drops = new THREE.Points(dg, dm);
    drops.frustumCulled = false; drops.renderOrder = 6;
    g.add(cone, drops);
    for (const o of [cone, drops]) { o.castShadow = false; o.receiveShadow = false; }
    g.userData = { cone, drops };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: one plate; old line rolls out up, new rolls in
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 24;
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      const font = `${Q.weight} ${Math.round(Q.cap * 1.42)}px ${Q.font}`;
      x.font = font;
      if ("letterSpacing" in x) x.letterSpacing = `${Q.tracking}px`;
      const up = (s) => (Q.upper ? s.toUpperCase() : s);
      const pad = Math.round(Q.cap * 0.6), bar = 12;
      const wOf = (s) => (s ? Math.round(x.measureText(up(s)).width) : 0);
      const wa = wOf(st.a), wb = wOf(st.b), e = st.u;
      const tw = Math.round(lerp(wa, wb, e));
      const pw = Math.min(W - 14, bar + pad + tw + pad), ph = Q.h, ox = 4, oy = 4;
      x.fillStyle = Q.shadow; x.beginPath(); x.roundRect(ox + 3, oy + 6, pw, ph, 6); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 6); x.fill();
      x.fillStyle = Q.accent; x.beginPath(); x.roundRect(ox, oy, bar, ph, [6, 0, 0, 6]); x.fill();
      x.save();
      x.beginPath(); x.rect(ox + bar, oy + 3, pw - bar - 3, ph - 6); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const cy = oy + Math.round(ph / 2) + 3, tx = ox + bar + pad;
      if (st.a && e < 1) x.fillText(up(st.a), tx, cy - Math.round(e * ph));
      if (st.b) x.fillText(up(st.b), tx, cy + Math.round((1 - e) * ph));
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    /** show(prev, text, u): u = 0 shows prev, 1 shows text; in between prev rolls up and out while text rolls in */
    mesh.userData.show = (a, b, u) => {
      const q = Math.round(clamp(u) * 48) / 48; // 48 roll steps: identical canvas for identical (a, b, q)
      mesh.userData.set(q >= 1 ? { a: "", b, u: 1 } : { a, b, u: +ease.inOutCubic(q).toFixed(4) });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  // ---------------------------------------------------------------- everything, from one plan
  /**
   * stencilWall(plan) -> { group, cards, cans, mist, uniforms, update(t) }. Adds itself to the scene.
   */
  function stencilWall(P0) {
    const group = new THREE.Group(); group.name = "stencil-spray";
    const U = paintUniforms(P0);
    group.add(wall(U));
    group.add(pavement());
    const cards = [0, 1, 2].map((k) => card(U, k, P0));
    cards.forEach((c) => group.add(c));
    const cans = [0, 1, 2].map((k) => can(k));
    cans.forEach((c) => group.add(c));
    const ms = mist();
    group.add(ms);
    stage.scene.add(group);
    // drips -> uniform slots
    P0.drips.forEach((d, i) => { if (i < MAXDRIP) U.uDripB.value[i].set(d.layer, d.on === "card" ? 1 : 0, 0, 0); });
    const paintCols = [P.white, P.teal, P.black].map(col);
    const sunC = col("#fff1de");
    const M = spec.mist;
    const vN = new THREE.Vector3(), vS = new THREE.Vector3(), ax = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

    function update(t) {
      U.uT.value = t;
      const modes = P0.layerModes(t);
      U.uMode.value.set(modes[0], modes[1], modes[2]);
      const live = modes.indexOf(1);
      if (live >= 0) {
        const c = P0.layers[live].cfg;
        U.uLive.value.set(U.starts[live], U.counts[live]);
        U.uSig.value.set(c.sigma, c.halo.sigma, c.halo.w);
      } else U.uLive.value.set(0, 0);
      P0.drips.forEach((d, i) => { if (i < MAXDRIP) U.uDrip.value[i].set(d.at[0], d.at[1], P0.dripLen(d, t), d.width); });
      // cards
      cards.forEach((pv, k) => {
        const c = P0.cardAt(k, t);
        pv.visible = c.visible && t >= P0.cfg.cards[k].in.t0;
        pv.position.set(c.pivot[0], c.pivot[1], c.pivot[2]);
        pv.quaternion.set(c.q[0], c.q[1], c.q[2], c.q[3]);
        pv.userData.tapes.forEach((tg, i) => {
          const u = P0.tapeAt(k, i, t);
          tg.visible = u > 0;
          tg.scale.set(Math.max(0.001, ease.outCubic(u)), 1, 1);
        });
      });
      // cans
      cans.forEach((g, k) => {
        const c = P0.canAt(k, t);
        g.visible = c.visible;
        g.position.set(c.origin[0], c.origin[1], c.origin[2]);
        g.quaternion.set(c.q[0], c.q[1], c.q[2], c.q[3]);
      });
      // mist from the can that is spraying now
      const { cone, drops } = ms.userData;
      let level = 0, k = live;
      let c = null;
      if (k >= 0) { c = P0.canAt(k, t); level = c.on; }
      ms.visible = level > 0.001;
      if (ms.visible) {
        const L = P0.layers[k].cfg, R = M.coneRadius * L.sigma;
        vN.set(c.nozzle[0], c.nozzle[1], c.nozzle[2]);
        vS.set(c.spotW[0], c.spotW[1], c.spotW[2]);
        ax.subVectors(vS, vN); const len = ax.length(); ax.normalize();
        const lenC = len - 0.004; // stop just short of the card face (no depth fight with the closed base)
        cone.position.copy(vN); cone.lookAt(vS); cone.scale.set(R, R, lenC);
        const mc = paintCols[k].clone().lerp(sunC, M.light[k]);
        const cu = cone.material.uniforms;
        cu.uColor.value.copy(mc); cu.uT.value = t; cu.uScaleW.value.set(R, R, lenC); cu.uLevel.value = M.level * level;
        p1.crossVectors(ax, up).normalize(); p2.crossVectors(ax, p1).normalize();
        const du = drops.material.uniforms;
        du.uNoz.value.copy(vN); du.uAx.value.copy(ax); du.uP1.value.copy(p1); du.uP2.value.copy(p2);
        du.uLen.value = len; du.uR.value = R * 0.9; du.uT.value = t; du.uLevel.value = level; du.uColor.value.copy(mc);
        du.uSize.value = M.dropSize * stage.height / 1080;
      }
    }
    return { group, cards, cans, mist: ms, uniforms: U, update };
  }

  const props = { wall, pavement, card, can, mist, caption, stencilWall };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan, motion: plan,
  };
}
