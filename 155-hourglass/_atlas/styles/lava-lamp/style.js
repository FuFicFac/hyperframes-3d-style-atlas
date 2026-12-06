// styles/lava-lamp/style.js — "Lava Lamp" (style contract, kit-api §3).
//
// The lamp's glass is a LatheGeometry whose fragment shader IS the inside of the lamp: one refraction at the outer
// surface (glass + liquid), then a ray march (<= spec.lamp.steps) through the vessel of a signed-distance field —
// the wax pool (a height field with gaussian domes), the necks (vertical capsules) and the blobs (stretched
// ellipsoids), smooth-unioned and clipped to the vessel's inner profile. Glowing liquid builds up with path length and
// falls off with height; wax is lit from below by the bulb, glows hotter near the bottom and cools toward the cap;
// the glass adds a Fresnel reflection of a warm room and a window softbox. The scene never animates anything itself:
// lamp.userData.update(t) reads the plan (blobs.js) for t and uploads uniforms.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, paintPixels, canvasTexture } from "../../kit/textures.js";
import { GLSL_SAFE } from "../../kit/materials.js";
import { clamp, ease } from "../../kit/time.js";
import * as blobs from "./blobs.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ GLSL
const GLASS_VS = /* glsl */ `
varying vec3 vW; varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const glassFS = (NB, A) => /* glsl */ `
#define NB ${NB}
varying vec3 vW; varying vec3 vN;
uniform vec3 uOrigin;
uniform vec4 uBlob[NB];     // centre xyz, radius
uniform float uBlobS[NB];   // vertical stretch
uniform vec4 uNeck[NB];     // x, z, top y, radius
uniform vec4 uDome[NB];     // x, z, height, sigma
uniform float uPoolY, uK, uBulb, uWarm;
uniform vec3 uLiq, uLiqDeep, uWaxHot, uWaxWarm, uWaxCool, uWaxCold, uRoomLo, uRoomHi, uWin, uBulbCol;
uniform vec4 uWinR;         // az, el, half-width, half-height
uniform vec4 uL;            // liquidSigma, waxSigma, liquidFall, waxEmit
uniform vec4 uL2;           // liquid off, liquid on, waxAmbient, coolTop
uniform vec4 uG;            // F0, rim, window level, ior
${GLSL_SAFE}
const float H = ${A.H.toFixed(4)};
float glassR(float y) {
  y = clamp(y, 0.0, H);
  if (y < ${A.yMax.toFixed(4)}) return ${A.R0.toFixed(4)} + ${(A.Rmax - A.R0).toFixed(4)} * sin(1.5707963 * y / ${A.yMax.toFixed(4)});
  float u = (y - ${A.yMax.toFixed(4)}) / ${(A.H - A.yMax).toFixed(4)};
  return ${A.Rmax.toFixed(4)} - ${(A.Rmax - A.Rtop).toFixed(4)} * safePow(u, ${A.taper.toFixed(4)});
}
float innerR(float y) { return glassR(y) - ${A.wall.toFixed(4)}; }
bool outside(vec3 q) { return q.y < 0.0 || q.y > H || length(q.xz) > innerR(q.y) + 0.002; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float sdEll(vec3 p, vec3 r) { float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / max(k1, 1e-6); }
float field(vec3 p) {
  float s = uPoolY;
  for (int i = 0; i < NB; i++) { vec4 D = uDome[i]; vec2 q = p.xz - D.xy; s += D.z * exp(-dot(q, q) / max(D.w * D.w, 1e-6)); }
  float d = (p.y - s) * 0.62;
  for (int i = 0; i < NB; i++) {
    vec4 N = uNeck[i];
    vec3 q = p - vec3(N.x, 0.0, N.y);
    q.y -= clamp(q.y, uPoolY - 0.03, N.z);
    float dn = N.w > 0.0 ? length(q) - N.w : 1e3;
    d = smin(d, dn, uK);
  }
  for (int i = 0; i < NB; i++) {
    vec4 B = uBlob[i];
    float sy = max(uBlobS[i], 0.3);
    vec3 rad = vec3(B.w / sqrt(sy), B.w * sy, B.w / sqrt(sy));
    float db = B.w > 0.0 ? sdEll(p - B.xyz, max(rad, vec3(1e-3))) : 1e3;
    d = smin(d, db, uK);
  }
  float dv = length(p.xz) - innerR(p.y);
  return max(d, dv);
}
vec3 normalAt(vec3 p) {
  const vec2 k = vec2(1.0, -1.0); const float e = 0.0025;
  return safeNorm(k.xyy * field(p + k.xyy * e) + k.yyx * field(p + k.yyx * e) + k.yxy * field(p + k.yxy * e) + k.xxx * field(p + k.xxx * e));
}
vec3 liquidAt(float y) {
  float g = mix(uL2.x, uL2.y, uBulb * (0.35 + 0.65 * uWarm)) * (0.45 + 0.8 * exp(-y * uL.z));
  return mix(uLiqDeep, uLiq, clamp(exp(-y * 1.1) * 1.1, 0.0, 1.0)) * g;
}
vec3 env(vec3 r) {
  vec3 col = mix(uRoomLo, uRoomHi, smoothstep(-0.35, 0.7, r.y));
  float az = atan(r.z, r.x);
  float da = abs(mod(az - uWinR.x + 3.14159265, 6.2831853) - 3.14159265);
  float m = (1.0 - smoothstep(uWinR.z - 0.07, uWinR.z, da)) * (1.0 - smoothstep(uWinR.w - 0.1, uWinR.w, abs(r.y - sin(uWinR.y))));
  return col + uWin * uG.z * m;
}
void main() {
  vec3 ro = cameraPosition - uOrigin;
  vec3 p0 = vW - uOrigin;
  vec3 rd = normalize(p0 - ro);
  vec3 n = safeNorm(vN);
  if (dot(n, rd) > 0.0) n = -n;
  float ndv = clamp(dot(n, -rd), 0.0, 1.0);
  vec3 rdi = refract(rd, n, 1.0 / uG.w);
  if (dot(rdi, rdi) < 0.5) rdi = rd;
  vec3 p = p0 + rdi * 0.009;
  float t = 0.0, tPrev = 0.0, sHit = -1.0;
  bool gone = false;
  vec3 q = p;
  for (int i = 0; i < ${A.steps}; i++) {
    q = p + rdi * t;
    if (outside(q)) { gone = true; break; }
    float d = field(q);
    if (d < 0.0012) { sHit = t; break; }
    tPrev = t;
    t += max(d * 0.9, 0.003);
  }
  if (gone) {                                    // refine the exit point: smooth liquid path length (no contour rings)
    float a = tPrev, b = t;
    for (int j = 0; j < 7; j++) { float m = 0.5 * (a + b); if (outside(p + rdi * m)) b = m; else a = m; }
    t = 0.5 * (a + b); q = p + rdi * t;
  }
  float L = max(t, 0.0);
  float yMid = (p.y + q.y) * 0.5;
  vec3 liq = liquidAt(yMid);
  vec3 col;
  if (sHit >= 0.0) {
    vec3 wn = normalAt(q);
    float y = q.y;
    float heat = uWarm * (1.0 - uL2.w * smoothstep(0.28, 0.9, y / H));
    vec3 hotCol = mix(uWaxCool, mix(uWaxWarm, uWaxHot, smoothstep(0.5, 1.0, heat)), smoothstep(0.08, 0.6, heat));
    vec3 base = mix(uWaxCold, hotCol, clamp(uWarm * 1.4, 0.0, 1.0));
    vec3 toBulb = safeNorm(vec3(0.0, -0.12, 0.0) - q);
    float under = 0.5 + 0.5 * dot(wn, toBulb);
    float wv = clamp(dot(wn, -rdi), 0.0, 1.0);
    float core = 0.3 + 0.7 * smoothstep(0.05, 0.95, wv);                 // translucent: bright core, deeper rim
    float room = uL2.z * (0.5 + 0.5 * clamp(dot(wn, safeNorm(vec3(-0.5, 0.6, 0.7))), 0.0, 1.0));
    vec3 lit = base * room * (0.55 + 0.45 * core) + base * uBulb * 0.55 * under * under
             + base * heat * uBulb * uL.w * core * (0.6 + 0.4 * under);
    lit = mix(lit, liq * 0.5, safePow(1.0 - wv, 2.0) * 0.6);           // the liquid colour wraps the silhouette
    vec3 wd = safeNorm(vec3(cos(uWinR.x) * cos(uWinR.y), sin(uWinR.y), sin(uWinR.x) * cos(uWinR.y)));
    lit += uWin * safePow(max(dot(reflect(rdi, wn), wd), 0.0), 24.0) * 0.32;   // wet sheen from the window
    float tw = exp(-uL.y * sHit);
    col = lit * tw + liq * (1.0 - exp(-uL.x * sHit)) * (1.0 - tw * 0.6);
  } else {
    col = liq * (0.12 + 0.88 * (1.0 - exp(-uL.x * L)));
  }
  // bulb glow seen through the foot of the glass
  col += uBulbCol * uBulb * 0.9 * exp(-q.y * 9.0) * (sHit < 0.0 ? 1.0 : 0.35);
  // glass: Fresnel reflection of the room + window softbox
  float fr = uG.x + (1.0 - uG.x) * safePow(1.0 - ndv, 5.0);
  vec3 refl = env(reflect(rd, n));
  col = col * (1.0 - fr) + refl * fr * uG.y;
  gl_FragColor = vec4(col, 1.0);
}`;

const GLOW_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GLOW_FS = /* glsl */ `
varying vec2 vUv;
uniform vec3 uA, uB; uniform float uLevel; uniform vec2 uStretch;
void main() {
  vec2 q = (vUv - 0.5) * 2.0 * uStretch;
  float r2 = dot(q, q);
  float g = exp(-r2 * 2.6) * 0.75 + exp(-r2 * 9.0) * 0.5;
  vec3 c = mix(uB, uA, smoothstep(-0.6, 0.5, q.y));
  gl_FragColor = vec4(c * g * uLevel, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, LS = spec.lamp;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const A = { ...blobs.LAMP, steps: LS.steps };

  // ---------------------------------------------------------------- the room: wall, sideboard, glow
  function room() {
    const R = spec.room;
    const g = new THREE.Group(); g.name = "room";
    // wallpaper: broad soft vertical bands (>= 100 px on screen: no moire)
    const st = R.stripes;
    const wallTex = canvasTexture(paintPixels([256, 4], (u) => 1 - st.contrast * (0.5 + 0.5 * Math.cos(u * Math.PI * 2))), { repeat: [st.count, 1] });
    const wallMat = materials.wall.clone();
    wallMat.map = wallTex; wallMat.name = "wallpaper";
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.wallH), wallMat);
    wall.position.set(0, R.wallH / 2 - 0.3, R.wallZ);
    wall.receiveShadow = true; wall.name = "wall";
    g.add(wall);
    // sideboard: walnut top + darker front edge
    const B = R.board;
    const wood = woodTexture({ size: 512, boards: 3, seed: 126, grainFreq: 14, contrast: 0.55, dark: "#3e2214", mid: "#6b3d24", light: "#8f5a36", seam: "#2a170d" });
    wood.repeat?.set?.(1.4, 0.7);
    const woodMat = materials.wood.clone(); woodMat.map = wood; woodMat.name = "walnut";
    const top = new THREE.Mesh(new THREE.BoxGeometry(B.w, B.h, B.d), [materials.woodEdge, materials.woodEdge, woodMat, materials.woodEdge, materials.woodEdge, materials.woodEdge]);
    top.position.set(0, -B.h / 2, B.z);
    top.receiveShadow = true; top.castShadow = true; top.name = "sideboard";
    g.add(top);
    const body = new THREE.Mesh(new THREE.BoxGeometry(B.w - 0.08, 1.2, B.d - 0.1), materials.woodEdge);
    body.position.set(0, -B.h - 0.6, B.z - 0.03); body.receiveShadow = true;
    g.add(body);
    // the lamp's glow on the wall (additive, before tone mapping) and a warm pool on the board
    const glowMat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: lin(P.glow) }, uB: { value: lin(P.glowWarm) }, uLevel: { value: 0 }, uStretch: { value: new THREE.Vector2(1, 0.62) } },
      vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    glowMat.name = "wallGlow";
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(R.glow.size, R.glow.size * 1.4), glowMat);
    glow.position.set(0, R.glow.y, R.wallZ + 0.004); glow.renderOrder = 2; glow.userData.noDepth = true;
    g.add(glow);
    const poolMat = glowMat.clone(); poolMat.uniforms = THREE.UniformsUtils.clone(glowMat.uniforms); poolMat.uniforms.uStretch.value.set(1, 1);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), poolMat);
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.002, 0.0); pool.renderOrder = 2; pool.userData.noDepth = true;
    g.add(pool);
    g.userData = {
      wall, top,
      /** setGlow(level) — 0 off .. 1 the working lamp */
      setGlow(level) { glowMat.uniforms.uLevel.value = R.glow.level * level; poolMat.uniforms.uLevel.value = R.glow.level * 0.35 * level; glow.visible = level > 0.001; pool.visible = level > 0.001; },
    };
    return g;
  }

  // ---------------------------------------------------------------- the lamp
  function lathe(points, segs = 96) { return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs); }
  function lavaLamp(plan) {
    const L = blobs.LAMP, BA = L.base, CA = L.cap;
    const g = new THREE.Group(); g.name = "lavaLamp";
    // base: a concave cone with a rolled foot and a lip under the glass
    const baseProfile = [[0.0, 0.0], [BA.rBottom, 0.0], [BA.rBottom + 0.008, 0.012], [BA.rBottom, 0.03]];
    for (let i = 1; i <= 24; i++) {
      const u = i / 24, y = 0.03 + (BA.h - 0.05) * u;
      const r = BA.rBottom + (BA.rTop - BA.rBottom) * (u + 0.12 * Math.sin(Math.PI * u));
      baseProfile.push([r, y]);
    }
    baseProfile.push([BA.rTop + BA.lip, BA.h - 0.012], [BA.rTop + BA.lip, BA.h], [L.R0 - 0.004, BA.h], [0.0, BA.h]);
    const base = new THREE.Mesh(lathe(baseProfile), materials.metal);
    base.castShadow = true; base.receiveShadow = true; base.name = "base";
    g.add(base);
    // a dark gasket ring + the bulb glow ring at the foot of the glass
    const gasket = new THREE.Mesh(new THREE.TorusGeometry(L.R0 + 0.002, 0.008, 12, 96), materials.metalDark);
    gasket.rotation.x = Math.PI / 2; gasket.position.y = BA.h + 0.004; g.add(gasket);
    const ringMat = new THREE.MeshBasicMaterial({ color: lin(LS.bulb.color, 0) }); ringMat.name = "bulbRing";
    const ring = new THREE.Mesh(new THREE.TorusGeometry(L.R0 - 0.012, 0.007, 10, 96), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = BA.h + 0.012; g.add(ring);
    // the glass (and everything inside it)
    const NB = plan.blobs.length;
    const v4 = () => Array.from({ length: NB }, () => new THREE.Vector4());
    const U = {
      uOrigin: { value: new THREE.Vector3() },
      uBlob: { value: v4() }, uBlobS: { value: new Array(NB).fill(1) }, uNeck: { value: v4() }, uDome: { value: v4() },
      uPoolY: { value: L.pool }, uK: { value: LS.k }, uBulb: { value: 0 }, uWarm: { value: 0 },
      uLiq: { value: lin(P.liquid) }, uLiqDeep: { value: lin(P.liquidDeep) },
      uWaxHot: { value: lin(P.waxHot) }, uWaxWarm: { value: lin(P.waxWarm) }, uWaxCool: { value: lin(P.waxCool) }, uWaxCold: { value: lin(P.waxCold) },
      uRoomLo: { value: lin("#4a3550") }, uRoomHi: { value: lin("#b9c4f2") }, uWin: { value: lin(LS.window.color) }, uBulbCol: { value: lin(LS.bulb.color) },
      uWinR: { value: new THREE.Vector4(LS.window.az, LS.window.el, LS.window.w, LS.window.h) },
      uL: { value: new THREE.Vector4(LS.liquidSigma, LS.waxSigma, LS.liquidFall, LS.waxEmit) },
      uL2: { value: new THREE.Vector4(LS.liquidLevel[0], LS.liquidLevel[1], LS.waxAmbient, LS.coolTop) },
      uG: { value: new THREE.Vector4(LS.glassF0, LS.glassRim, LS.window.level, LS.ior) },
    };
    const glassMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: GLASS_VS, fragmentShader: glassFS(NB, A) });
    glassMat.name = "lavaGlass";
    const glass = new THREE.Mesh(lathe(blobs.latheProfile(72).map(([r, y]) => [r, y]), 128), glassMat);
    glass.position.y = BA.h; glass.castShadow = true; glass.name = "glass";
    g.add(glass);
    // cap: a short cone with a rounded top
    const capProfile = [[L.Rtop - 0.004, 0.0], [CA.rBottom, 0.0], [CA.rBottom + 0.006, 0.01]];
    for (let i = 1; i <= 16; i++) { const u = i / 16; capProfile.push([CA.rBottom + 0.006 + (CA.rTop - CA.rBottom - 0.006) * u, 0.01 + (CA.h - 0.03) * u]); }
    for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); capProfile.push([CA.rTop * Math.cos(a) + 0.0001, CA.h - 0.02 + 0.02 * Math.sin(a)]); }
    const cap = new THREE.Mesh(lathe(capProfile), materials.metal);
    cap.position.y = BA.h + L.H - 0.006; cap.castShadow = true; cap.name = "cap";
    g.add(cap);
    // the lamp's light on the room
    const pl = new THREE.PointLight(LS.point.color, 0, 0, 2);
    pl.position.set(0, BA.h + LS.point.y, 0.05); pl.name = "lampLight";
    g.add(pl);

    const tmpBlob = plan.blobs.map(() => null);
    g.userData = {
      glass, base, cap, ring, light: pl, uniforms: U,
      glassY: BA.h,
      /** update(t): every uniform from the plan at t */
      update(t) {
        g.updateWorldMatrix(true, false);
        U.uOrigin.value.set(g.matrixWorld.elements[12], g.matrixWorld.elements[13] + BA.h, g.matrixWorld.elements[14]);
        const b = plan.bulbAt(t), w = plan.warmAt(t);
        U.uBulb.value = b; U.uWarm.value = w;
        const bl = plan.blobsAt(t), nk = plan.necksAt(t), pool = plan.poolAt(t);
        for (let i = 0; i < NB; i++) {
          const s = bl[i];
          if (s) { U.uBlob.value[i].set(s.c[0], s.c[1], s.c[2], s.r); U.uBlobS.value[i] = s.sy; }
          else { U.uBlob.value[i].set(0, -1, 0, 0); U.uBlobS.value[i] = 1; }
          const n = nk[i];
          if (n) U.uNeck.value[i].set(n.x, n.z, n.y1, n.r); else U.uNeck.value[i].set(0, 0, 0, 0);
          const d = pool.domes[i];
          if (d) U.uDome.value[i].set(d.x, d.z, d.h, d.s); else U.uDome.value[i].set(0, 0, 0, 0.05);
          tmpBlob[i] = s;
        }
        U.uPoolY.value = pool.y;
        ringMat.color.copy(lin(LS.bulb.color, LS.bulb.ring * b));
        pl.intensity = LS.point.intensity * b * (0.45 + 0.55 * w);
        return { bulb: b, warm: w };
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
      const avail = Q.w - 84;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(20,4,24,0.35)"; x.beginPath(); x.roundRect(ox + 5, oy + 10, pw, ph, 26); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 26); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 24); x.stroke();
      // a little rising wax blob as the accent: two drops on the left edge
      x.fillStyle = Q.blob; x.beginPath(); x.ellipse(ox + 30, oy + ph * 0.66, 11, 14, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = Q.blob2; x.beginPath(); x.ellipse(ox + 30, oy + ph * 0.34, 8, 10, 0, 0, Math.PI * 2); x.fill();
      const tx = ox + 60;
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

  const props = { room, lavaLamp, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: blobs, motion: blobs,
  };
}
