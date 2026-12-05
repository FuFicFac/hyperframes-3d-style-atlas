// styles/soap-film/style.js — "Soap Film": colour from thickness. The look lives in spec.js; every time-dependent
// quantity (wand pose, thickness field, black front, pop, droplets, drips, ripples, inset) lives in film.js (THREE-free
// planner shared with the SCORE). This file turns a plan into pictures:
//   - velvet(): a black velvet backdrop + floor (unlit canvas folds, so the set stays black whatever the lights do).
//   - tray(): a white enamel tray with a dark-blue rim; liquid(): its milky soapy water (a ShaderMaterial: pale
//     interference sheen from the same table at a few microns, ripple rings from the plan).
//   - wand(): a polished steel superellipse loop with a bent handle (tubes), rim-lit.
//   - film: ONE ShaderMaterial on a plane inside the loop: thickness h(x, y, t) evaluated per pixel exactly as
//     film.js does (twirls, waves, sqrt drainage profile, Plateau-border thickening, black front), colour = 4-tap
//     box-filtered lookup in the thin-film table (anti-aliased by fwidth(h)), lit by a soft window; additive over the
//     velvet. The pop: a bright rim retracting from one point (film present only outside it).
//   - droplets(): one InstancedMesh of glinting drops (custom unlit glint shader, per-instance tint); drips(): 4 more.
//   - caption() (overlay, vertical roll) and inset() (overlay cutaway: the film's cross-section as a wedge in its own
//     interference colours, with liquid draining down inside it).
// Props never animate themselves: the scene calls soap.update(t).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { clamp, ease } from "../../kit/time.js";
import * as film from "./film.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const PI = Math.PI, TAU = Math.PI * 2;
const col = (h) => new THREE.Color(h);
const r3 = (v) => Math.round(v * 1000) / 1000;
const lin2srgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

// ------------------------------------------------------------------------------------------------ shared GLSL
const GLSL_TABLE = /* glsl */ `
uniform sampler2D uTable;
uniform float uHmax;
uniform float uEnc;
vec3 tableAt(float h) {
  vec3 c = texture2D(uTable, vec2(clamp(h / uHmax, 0.0, 1.0) * (1.0 - 1.0 / 2048.0) + 0.5 / 2048.0, 0.5)).rgb;
  return pow(max(c, vec3(0.0)), vec3(2.2)) * uEnc;
}
// 4-tap box filter over +-1 fwidth(h): fine bands (thick film, steep gradients) average out instead of aliasing
vec3 tableAA(float h, float fw, float k) {
  float s = max(fw, 0.5) * k;
  return 0.25 * (tableAt(h - 1.5 * s) + tableAt(h - 0.5 * s) + tableAt(h + 0.5 * s) + tableAt(h + 1.5 * s));
}
vec3 saturateCol(vec3 c, float s) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return max(vec3(0.0), vec3(l) + (c - vec3(l)) * s); }
`;

const FILM_VS = /* glsl */ `
varying vec2 vL;
void main() { vL = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const FILM_FS = /* glsl */ `
${GLSL_TABLE}
uniform float uT, uHb, uZ0, uEdge, uEdgeW, uHBlack, uZb, uWave;
uniform vec4 uTw0; uniform vec4 uTw1; uniform vec4 uTw2;
uniform vec4 uWavePh; uniform vec2 uBlackPh;
uniform vec3 uLoop;      // a, b, n
uniform vec4 uPop;       // x, y, R (< 0: not yet), on
uniform vec4 uWob;
uniform float uGain, uSat, uAA, uAlpha, uPow;
uniform vec4 uWin; uniform vec2 uWinBP;   // window centre xy, radii; base, peak
uniform vec3 uRimCol; uniform vec4 uRim;  // strength, width, glow width, glow strength
varying vec2 vL;
float loopF(vec2 p) { return pow(abs(p.x / uLoop.x), uLoop.z) + pow(abs(p.y / uLoop.y), uLoop.z); }
vec2 twirl(vec2 p, vec4 T) {
  vec2 d = p - T.xy;
  float a = T.w * exp(-dot(d, d) / (T.z * T.z));
  float c = cos(a), s = sin(a);
  return T.xy + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
}
void main() {
  vec2 p = vL;
  vec2 q = twirl(twirl(twirl(p, uTw0), uTw1), uTw2);
  float z = (uLoop.y - q.y) / (2.0 * uLoop.y);
  float w = uWave * (0.3 + z);
  z += w * (0.03 * sin(3.3 * q.x + 0.9 * uT + uWavePh.x) + 0.017 * sin(7.1 * q.x - 1.3 * uT + uWavePh.y)
          + 0.012 * sin(5.3 * q.y + 2.1 * q.x + 0.7 * uT + uWavePh.z));
  float zc = clamp(z, 0.0, 1.25);
  float h = uHb * sqrt((zc + uZ0) / (1.0 + uZ0));
  float f = loopF(p);
  float e = max(0.0, 1.0 - f);
  h *= 1.0 + uEdge * exp(-e / uEdgeW);
  float xi = p.x / uLoop.x;
  float zbw = uZb * (1.0 + 0.2 * sin(5.3 * xi + uBlackPh.x) + 0.1 * sin(12.1 * xi + uBlackPh.y));
  float wdt = max(1e-3, min(0.17, uZb * 0.9));
  float S = mix(1.0, smoothstep(zbw, zbw + wdt, z), step(1e-6, uZb));
  h = max(uHBlack, h * S);
  float fw = fwidth(h);
  vec3 c = pow(saturateCol(tableAA(h, fw, uAA), uSat), vec3(uPow));
  // the soft window reflected in the film (brightest upper-left, never below 'base')
  vec2 wd = (p - uWin.xy) / uWin.zw;
  float L = uWinBP.x + uWinBP.y * exp(-dot(wd, wd));
  // the pop: film only outside the retracting rim; the rim itself is a bright thickened lip
  vec2 dp = p - uPop.xy;
  float dist = length(dp);
  float phi = atan(dp.y, dp.x + 1e-6);
  float reff = uPop.z * (1.0 + uWob.x * sin(5.0 * phi + uWob.y) + uWob.z * sin(11.0 * phi + uWob.w));
  float popOn = uPop.w;
  float pres = mix(1.0, smoothstep(reff, reff + 0.006, dist), popOn);
  float rd = (dist - reff);
  float rim = popOn * (exp(-(rd * rd) / (uRim.y * uRim.y)) * uRim.x + exp(-(rd * rd) / (uRim.z * uRim.z)) * uRim.w * step(0.0, rd));
  float inside = 1.0 - smoothstep(0.975, 1.0, f);
  vec3 outc = (c * L * uGain * pres + uRimCol * rim) * inside * uAlpha;
  gl_FragColor = vec4(outc, 1.0);
}
`;

const LIQ_VS = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;
const LIQ_FS = /* glsl */ `
${GLSL_TABLE}
uniform float uT, uSheen, uHBase, uHVar;
uniform vec3 uBase, uDeep;
uniform vec4 uRing[8];
uniform vec4 uRingP;     // speed, width, decay, k
varying vec3 vW;
void main() {
  float wave = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 r = uRing[i];
    float tau = uT - r.z;
    float on = step(0.0, tau) * r.w;
    float d = length(vW.xz - r.xy);
    float front = uRingP.x * max(tau, 0.0);
    float wdt = uRingP.y + 0.12 * max(tau, 0.0);
    float env = exp(-pow((d - front) / wdt, 2.0)) * exp(-max(tau, 0.0) / uRingP.z) * on;
    wave += env * sin(uRingP.w * (d - front));
  }
  float n = 0.5 * sin(2.1 * vW.x + 1.3 * vW.z + 0.25 * uT) + 0.3 * sin(-3.7 * vW.x + 2.9 * vW.z - 0.31 * uT + 1.7)
          + 0.2 * sin(5.3 * vW.x - 4.1 * vW.z + 0.4 * uT + 0.6);
  float h = uHBase + uHVar * n + 380.0 * wave;
  vec3 sheen = saturateCol(tableAA(h, fwidth(h), 0.5), 1.25);
  vec3 V = normalize(cameraPosition - vW);
  float fres = 0.35 + 0.65 * pow(1.0 - clamp(V.y, 0.0, 1.0), 2.0);
  vec3 base = mix(uDeep, uBase, 0.55 + 0.45 * smoothstep(-0.8, 0.8, vW.z));
  vec3 c = base + sheen * uSheen * fres + vec3(0.35) * max(wave, 0.0);
  gl_FragColor = vec4(c, 1.0);
}
`;

const GLINT_VS = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vC;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
#ifdef USE_INSTANCING
  p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
#endif
  vec4 mv = modelViewMatrix * p;
  vN = normalMatrix * n; vV = -mv.xyz;
#ifdef USE_INSTANCING_COLOR
  vC = instanceColor;
#else
  vC = vec3(1.0);
#endif
  gl_Position = projectionMatrix * mv;
}
`;
const GLINT_FS = /* glsl */ `
uniform float uGain, uEmit;
uniform vec3 uL1; uniform vec3 uL2;
varying vec3 vN; varying vec3 vV; varying vec3 vC;
void main() {
  vec3 N = normalize(vN + vec3(0.0, 0.0, 1e-6));
  vec3 V = normalize(vV + vec3(0.0, 0.0, 1e-6));
  float nv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - nv, 2.5);
  float s1 = pow(max(dot(N, normalize(uL1 + V)), 0.0), 70.0);
  float s2 = pow(max(dot(N, normalize(uL2 + V)), 0.0), 40.0);
  vec3 c = vC * (uEmit + 0.95 * fres) + vec3(2.6 * s1 + 1.2 * s2);
  gl_FragColor = vec4(c * uGain, 1.0);
}
`;

/**
 * createStyle(stage, opts?) -> style. props: velvet, tray, liquid, wand, filmMesh, droplets, drips, cutLine, caption,
 * inset, soapFilm(plan) (everything for one plan, with update(t)). style.plan = style.motion = film.js.
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };

  // ---------------------------------------------------------------- the thin-film table as a texture
  let tableTex = null, tableRef = null;
  function tableTexture(table) {
    if (tableRef === table) return tableTex;
    const tex = new THREE.DataTexture(table.bytes, table.size, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    stage.renderer.initTexture(tex);
    tableTex = tex; tableRef = table;
    return tex;
  }
  const tableUniforms = (table) => ({ uTable: { value: tableTexture(table) }, uHmax: { value: table.hMax }, uEnc: { value: table.enc } });

  // ---------------------------------------------------------------- velvet backdrop + floor (unlit)
  function velvet() {
    const V = spec.velvet;
    const g = new THREE.Group(); g.name = "velvet";
    const c = newCanvas(512, 256), x = canvas2d(c);
    const grd = x.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, V.top); grd.addColorStop(1, V.bottom);
    x.fillStyle = grd; x.fillRect(0, 0, 512, 256);
    // soft vertical folds: a few wide highlights and shadows
    for (let i = 0; i < V.folds; i++) {
      const cx = ((i + 0.5) / V.folds) * 512 + Math.sin(i * 2.3) * 18, w = 22 + 14 * Math.abs(Math.sin(i * 1.7));
      const fg = x.createLinearGradient(cx - w, 0, cx + w, 0);
      fg.addColorStop(0, "rgba(0,0,0,0)"); fg.addColorStop(0.5, V.hi); fg.addColorStop(1, "rgba(0,0,0,0)");
      x.globalAlpha = 0.55; x.fillStyle = fg; x.fillRect(cx - w, 0, 2 * w, 256);
    }
    x.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(V.w, V.h), new THREE.MeshBasicMaterial({ map: tex }));
    back.position.set(0, V.y, V.z); g.add(back);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(V.w, 8), new THREE.MeshBasicMaterial({ color: col(V.floor) }));
    floor.rotation.x = -PI / 2; floor.position.set(0, spec.tray.floorY - spec.tray.wall - 0.002, V.z + 4); g.add(floor);
    stage.scene.add(g);
    return g;
  }

  // ---------------------------------------------------------------- enamel tray + liquid
  function tray() {
    const T = spec.tray;
    const g = new THREE.Group(); g.name = "tray";
    const top = T.liquidY + 0.04, bot = T.floorY - T.wall, hh = top - bot;
    const box = (w, h, d, m) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(T.radius, w / 2.1, h / 2.1, d / 2.1)), m);
    const floor = box(T.w, T.wall, T.d, materials.enamel); floor.position.set(0, T.floorY - T.wall / 2, 0); g.add(floor);
    const walls = [
      [T.w, T.wall, 0, T.d / 2 - T.wall / 2], [T.w, T.wall, 0, -T.d / 2 + T.wall / 2],
      [T.wall, T.d, T.w / 2 - T.wall / 2, 0], [T.wall, T.d, -T.w / 2 + T.wall / 2, 0],
    ];
    for (const [w, d, px, pz] of walls) {
      const m = box(w, hh, d, materials.enamel); m.position.set(px, bot + hh / 2, pz); g.add(m);
      const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, 0.014, d + 0.004), materials.enamelRim); r.position.set(px, top - 0.004, pz); g.add(r);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    stage.scene.add(g);
    return g;
  }
  function liquid(plan) {
    const T = spec.tray, Q = spec.liquid;
    const geo = new THREE.PlaneGeometry(T.w - 2 * T.wall + 0.01, T.d - 2 * T.wall + 0.01);
    geo.rotateX(-PI / 2);
    const rings = plan.rings.map((r) => new THREE.Vector4(r.x, r.z, r.t0, r.amp * Q.ring.amp));
    while (rings.length < 8) rings.push(new THREE.Vector4(0, 0, 1e6, 0));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        ...tableUniforms(plan.table), uT: { value: 0 }, uSheen: { value: Q.sheen }, uHBase: { value: Q.hBase }, uHVar: { value: Q.hVar },
        uBase: { value: col(Q.base) }, uDeep: { value: col(Q.deep) }, uRing: { value: rings },
        uRingP: { value: new THREE.Vector4(Q.ring.speed, Q.ring.width, Q.ring.decay, Q.ring.k) },
      },
      vertexShader: LIQ_VS, fragmentShader: LIQ_FS,
    });
    const m = new THREE.Mesh(geo, mat); m.name = "liquid"; m.position.y = T.liquidY;
    stage.scene.add(m);
    return m;
  }

  // ---------------------------------------------------------------- the wand (loop + handle)
  class LoopCurve extends THREE.Curve {
    constructor(L) { super(); this.L = L; }
    getPoint(u, out = new THREE.Vector3()) { const [x, y] = film.loopPoint(u, this.L); return out.set(x, y, 0); }
  }
  function wand(L = film.LOOP) {
    const W = spec.wand;
    const g = new THREE.Group(); g.name = "wand";
    const loopGeo = new THREE.TubeGeometry(new LoopCurve(L), W.tubular, L.wire, W.radial, true);
    const loop = new THREE.Mesh(loopGeo, materials.steel); loop.name = "loopWire"; g.add(loop);
    const hc = new THREE.CatmullRomCurve3(W.handle.map((p) => new THREE.Vector3(...p)), false, "centripetal");
    const handle = new THREE.Mesh(new THREE.TubeGeometry(hc, 64, W.handleR, W.radial, false), materials.steel); handle.name = "handle"; g.add(handle);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(W.handleR * 1.25, 16, 12), materials.steel); knot.position.set(...W.handle[0]); g.add(knot);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    stage.scene.add(g);
    return g;
  }

  // ---------------------------------------------------------------- the film
  function filmMesh(plan) {
    const L = plan.loop, F = spec.film;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        ...tableUniforms(plan.table),
        uT: { value: 0 }, uHb: { value: 1000 }, uZ0: { value: plan.drain.z0 }, uEdge: { value: plan.drain.edge }, uEdgeW: { value: plan.drain.edgeW },
        uHBlack: { value: plan.black.hBlack }, uZb: { value: 0 }, uWave: { value: 0 },
        uTw0: { value: new THREE.Vector4() }, uTw1: { value: new THREE.Vector4() }, uTw2: { value: new THREE.Vector4() },
        uWavePh: { value: new THREE.Vector4(...plan.wavePh) }, uBlackPh: { value: new THREE.Vector2(...plan.blackPh) },
        uLoop: { value: new THREE.Vector3(L.a, L.b, L.n) },
        uPop: { value: new THREE.Vector4(plan.pop.x, plan.pop.y, -1, 0) }, uWob: { value: new THREE.Vector4(...plan.pop.wob) },
        uGain: { value: F.gain }, uPow: { value: F.pow }, uSat: { value: F.sat }, uAA: { value: F.aa }, uAlpha: { value: 1 },
        uWin: { value: new THREE.Vector4(F.window.c[0], F.window.c[1], F.window.r[0], F.window.r[1]) },
        uWinBP: { value: new THREE.Vector2(F.window.base, F.window.peak) },
        uRimCol: { value: col(F.rim.color) }, uRim: { value: new THREE.Vector4(F.rim.strength, F.rim.width, F.rim.glow, F.rim.glowStrength) },
      },
      vertexShader: FILM_VS, fragmentShader: FILM_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * L.a, 2 * L.b, 1, 1), mat);
    m.name = "film"; m.renderOrder = 2;
    m.userData.update = (t) => {
      const u = mat.uniforms;
      u.uT.value = t; u.uHb.value = plan.Hb(t); u.uZb.value = plan.blackFront(t); u.uWave.value = plan.waveAmp(t);
      const tw = plan.twirls(t);
      u.uTw0.value.set(...tw[0]); u.uTw1.value.set(...tw[1]); u.uTw2.value.set(...tw[2]);
      const R = plan.popR(t);
      u.uPop.value.set(plan.pop.x, plan.pop.y, Math.max(0, R), R >= 0 ? 1 : 0);
      // once the rim has crossed the whole loop the film is gone
      m.visible = !(R >= 0 && t > plan.pop.t + plan.cross * 1.25);
    };
    return m;
  }

  // ---------------------------------------------------------------- the dashed cut line (beat 2: where the inset cuts)
  function cutLine(plan) {
    const L = plan.loop;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOp: { value: 0 }, uCol: { value: col(spec.inset.edge) } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform float uOp; uniform vec3 uCol; varying vec2 vUv; void main(){ float f = fract(vUv.y * 22.0); float a = smoothstep(0.0, 0.08, f) * (1.0 - smoothstep(0.55, 0.63, f)); gl_FragColor = vec4(uCol, a * uOp); }",
      transparent: true, depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.009, 2 * L.b - 0.03), mat);
    m.position.z = 0.004; m.renderOrder = 3; m.name = "cutLine";
    m.userData.update = (t) => { const k = plan.insetOn(t); mat.uniforms.uOp.value = r3(k); m.visible = k > 0.002; };
    return m;
  }

  // ---------------------------------------------------------------- droplets (glint shader, per-instance tint)
  function glintMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: { uGain: { value: spec.drops.gain }, uEmit: { value: spec.drops.emissive }, uL1: { value: new THREE.Vector3(-0.5, 0.6, 0.6).normalize() }, uL2: { value: new THREE.Vector3(0.7, 0.3, -0.4).normalize() } },
      vertexShader: GLINT_VS, fragmentShader: GLINT_FS,
    });
  }
  function droplets(plan) {
    const n = plan.drops.length;
    const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), glintMaterial(), n);
    m.name = "droplets"; m.frustumCulled = false;
    const c = new THREE.Color();
    plan.drops.forEach((d, i) => { c.setRGB(d.tint[0], d.tint[1], d.tint[2]); m.setColorAt(i, c); });
    m.instanceColor.needsUpdate = true;
    const M = new THREE.Matrix4(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
    m.userData.update = (t, yOff) => {
      const any = t >= plan.pop.t;
      m.visible = any;
      for (let i = 0; i < n; i++) {
        if (!any) { m.setMatrixAt(i, Z); continue; }
        const p = plan.dropAt(i, t), r = plan.drops[i].r * p.s;
        if (r <= 0) m.setMatrixAt(i, Z);
        else { M.makeScale(r, r * (1 + 0.15 * (1 - p.s)), r); M.setPosition(p.x, p.y + yOff, p.z); m.setMatrixAt(i, M); }
      }
      m.instanceMatrix.needsUpdate = true;
    };
    return m;
  }
  function drips(plan) {
    const n = plan.drips.length;
    const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), glintMaterial(), n);
    m.name = "drips"; m.frustumCulled = false;
    const c = new THREE.Color(0.75, 0.85, 0.95);
    for (let i = 0; i < n; i++) m.setColorAt(i, c);
    m.instanceColor.needsUpdate = true;
    const M = new THREE.Matrix4(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
    m.userData.update = (t) => {
      for (let j = 0; j < n; j++) {
        const d = plan.dripAt(j, t);
        if (d.s <= 0) { m.setMatrixAt(j, Z); continue; }
        const r = 0.011 * d.s;
        M.makeScale(r, r * 1.25, r); M.setPosition(d.p[0], d.p[1] - r * 0.6, d.p[2]); m.setMatrixAt(j, M);
      }
      m.instanceMatrix.needsUpdate = true;
    };
    stage.scene.add(m);
    return m;
  }

  // ---------------------------------------------------------------- overlay caption: a vertical roll
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 28;
    const font = `${Q.weight} ${Math.round(Q.cap / Q.capRatio)}px ${Q.font}`;
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const widths = new Map();
    const widthOf = (s) => { if (!s) return 0; if (!widths.has(s)) { mx.font = font; widths.set(s, Math.ceil(mx.measureText(s).width)); } return widths.get(s); };
    const pad = Math.round(Q.h * 0.28), ic = Math.round(Q.h * 0.5);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const pw = Math.min(W - 16, pad + ic * 1.5 + pad + st.w + pad), ph = Q.h, ox = 6, oy = 6;
      x.fillStyle = "rgba(0,0,0,0.45)"; x.beginPath(); x.roundRect(ox + 4, oy + 9, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      // icon: a little wand loop filled with Newton colours (static)
      const ix = ox + pad, iy = oy + (ph - ic) / 2, iw = ic * 1.5;
      const gr = x.createLinearGradient(0, iy, 0, iy + ic);
      ["#1a1a1a", "#f4efd8", "#e9a33a", "#9b2f8f", "#2a62d8", "#36c2b8", "#e3d84c", "#d8467a"].forEach((cc, i, a) => gr.addColorStop(i / (a.length - 1), cc));
      x.fillStyle = gr; x.beginPath(); x.roundRect(ix, iy, iw, ic, ic * 0.42); x.fill();
      x.strokeStyle = Q.ink; x.lineWidth = 5; x.beginPath(); x.roundRect(ix, iy, iw, ic, ic * 0.42); x.stroke();
      const tx = ox + pad + iw + pad;
      x.save(); x.beginPath(); x.rect(tx - 4, oy + 6, pw - (tx - ox) - 6, ph - 12); x.clip();
      x.font = font; x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const ty = oy + Math.round(ph / 2) + 3, roll = ph * 0.9;
      if (st.e < 1) x.fillText(st.a, tx, ty - st.e * roll);
      if (st.b) x.fillText(st.b, tx, ty + (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 ? Lb.b : "";
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      const wa = widthOf(Lb.a), wb = b ? widthOf(b) : wa;
      mesh.userData.set({ a: Lb.a, b, e, w: Math.round(wa + (wb - wa) * e) });
      mesh.userData.opacity(1);
    };
    mesh.userData.widthOf = widthOf;
    mesh.userData.plateWidth = (s) => pad + ic * 1.5 + pad + widthOf(s) + pad;
    return mesh;
  }

  // ---------------------------------------------------------------- overlay inset: the film's cross-section
  /** inset(plan) -> overlay panel; userData.update(t): slides in/out with plan.insetOn(t), redrawn per frame (1/30 s). */
  function inset(plan) {
    const Q = spec.inset, L = plan.loop, F = spec.film;
    const mesh = screenCanvas(stage, Q.w, Q.h, (x, W, H, st) => {
      const t = st.t;
      x.fillStyle = "rgba(0,0,0,0.4)"; x.beginPath(); x.roundRect(10, 14, W - 16, H - 20, 26); x.fill();
      x.fillStyle = Q.panel; x.beginPath(); x.roundRect(4, 4, W - 16, H - 20, 26); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(6, 6, W - 20, H - 24, 24); x.stroke();
      const cx = (W - 12) / 2, yT = 74, yB = H - 96, wr = 17;
      // the wedge, row by row, in its own interference colours (exaggerated thickness)
      const rows = [];
      for (let y = yT; y <= yB; y += 2) {
        const z = (y - yT) / (yB - yT), ly = L.b - 2 * L.b * z;
        const h = plan.thickness(0, ly * 0.95, t);
        const hw = Math.min(cx - 110, Q.minW + Q.scale * h * 0.5);
        const c = plan.table.at(h);
        const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
        const rgb = c.map((v) => Math.round(255 * lin2srgb(clamp(Math.pow(Math.max(0, l + (v - l) * F.sat), F.pow) * F.gain * 0.95, 0, 1))));
        rows.push([y, hw]);
        x.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
        x.fillRect(cx - hw, y, 2 * hw, 2.2);
      }
      // the two surfaces
      x.strokeStyle = "rgba(255,255,255,0.85)"; x.lineWidth = 2.5;
      for (const s of [-1, 1]) { x.beginPath(); rows.forEach(([y, hw], i) => (i ? x.lineTo(cx + s * hw, y) : x.moveTo(cx + s * hw, y))); x.stroke(); }
      // liquid draining down inside the wedge: bright dots on three lanes, faster where it is thicker
      x.fillStyle = "rgba(255,255,255,0.92)";
      for (let lane = 0; lane < 3; lane++) {
        for (let k = 0; k < 7; k++) {
          const sp = (yB - yT) / 7, ph = (k * sp + (t - 3) * (70 + 25 * lane) + lane * 31) % (yB - yT);
          const y = yT + 10 + ph * 0.96, row = rows[Math.min(rows.length - 1, Math.max(0, Math.round((y - yT) / 2)))];
          const xx = cx + (lane - 1) * row[1] * 0.45;
          const rr = 3 + 3.5 * ((y - yT) / (yB - yT));
          x.beginPath(); x.arc(xx, y, rr, 0, TAU); x.fill();
        }
      }
      // the wire, cut through: top and bottom
      for (const y of [yT - wr + 4, yB + wr - 4]) {
        x.fillStyle = Q.wire; x.beginPath(); x.arc(cx, y, wr, 0, TAU); x.fill();
        x.fillStyle = "rgba(255,255,255,0.9)"; x.beginPath(); x.arc(cx - 5, y - 6, 5, 0, TAU); x.fill();
      }
      // a big down arrow beside the wedge (drainage)
      const ax = 64, a1 = yB - 60;
      x.strokeStyle = Q.edge; x.lineWidth = 9; x.lineCap = "round"; x.lineJoin = "round";
      x.beginPath(); x.moveTo(ax, yT + 60); x.lineTo(ax, a1); x.stroke();
      x.beginPath(); x.moveTo(ax - 22, a1 - 26); x.lineTo(ax, a1); x.lineTo(ax + 22, a1 - 26); x.stroke();
      x.beginPath(); x.moveTo(W - 12 - ax, yT + 60); x.lineTo(W - 12 - ax, a1); x.stroke();
      x.beginPath(); x.moveTo(W - 12 - ax - 22, a1 - 26); x.lineTo(W - 12 - ax, a1); x.lineTo(W - 12 - ax + 22, a1 - 26); x.stroke();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.update = (t) => {
      const k = plan.insetOn(t);
      if (k <= 0.002) { mesh.userData.opacity(0); return; }
      const tq = Math.round(t * 30) / 30;
      mesh.userData.set({ t: tq });
      mesh.userData.place(Math.round(Q.x + (1 - k) * 160), Q.y);
      mesh.userData.opacity(r3(k));
    };
    return mesh;
  }

  // ---------------------------------------------------------------- everything for one plan
  /** soapFilm(plan) -> { wand, film, update(t) } (adds itself to the scene). */
  function soapFilm(plan) {
    velvet(); tray();
    const liq = liquid(plan);
    const w = wand(plan.loop);
    const fm = filmMesh(plan); w.add(fm);
    const cl = cutLine(plan); w.add(cl);
    const dr = droplets(plan); stage.scene.add(dr);
    const dp = drips(plan);
    const ins = inset(plan);
    return {
      wand: w, film: fm, liquid: liq, inset: ins,
      update(t) {
        const p = plan.pose(t);
        w.position.set(0, p.cy, 0); w.rotation.set(p.theta, 0, 0);
        fm.userData.update(t); cl.userData.update(t);
        liq.material.uniforms.uT.value = t;
        dr.userData.update(t, p.cy);
        dp.userData.update(t);
        ins.userData.update(t);
      },
    };
  }

  const props = { velvet, tray, liquid, wand, filmMesh, cutLine, droplets, drips, caption, inset, soapFilm };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: film, motion: film,
  };
}
