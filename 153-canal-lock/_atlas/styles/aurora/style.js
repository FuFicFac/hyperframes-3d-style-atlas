// styles/aurora/style.js — "Aurora": a snowy tundra under curtains of green light, and a sun -> field -> pole diagram.
// Contract: createStyle(stage) -> { spec, palette, materials, lights, post, textStyle, camera, props, factories, sfx, plan }.
// Props (all synchronous, seeded; time enters only through update(t) hooks):
//   tundra()                   -> group: sky dome (mirror-symmetric gradient + stars), terrain with a lake hole, the frozen
//                                 lake (glossy ice that shows the mirrored world beneath it), cabin, spruces, far ridge, smoke.
//   curtains(planCurtains(..)) -> group of ribbon meshes (one ShaderMaterial each) + their mirror copy for the ice.
//   diagram(cfg)               -> group: sun, Earth, dipole field lines (screen-space lines), particle stream, polar rings.
//   shootingStar(cfg)          -> a streak across the sky (beat 1 "something moves in the first second").
//   caption()                  -> overlay chip; show({ a, b, u }) rolls one label out and the next in (exactly one label).
//   mirrorOf(obj)              -> a y-flipped clone sharing geometry and materials (three flips the winding itself).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { screenLines } from "../../kit/lines.js";
import { paintPixels, canvasTexture, blobTexture, uploadTexture } from "../../kit/textures.js";
import { clamp, ease, hash01, rng } from "../../kit/time.js";
import { fbm2 } from "../../kit/noise.js";
import * as plan from "./curtain.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const PI = Math.PI, TAU = PI * 2;

// ---------------------------------------------------------------- shaders
const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FS = /* glsl */ `
uniform vec3 uZenith, uMid, uHorizon, uGlowCol, uGlowDir;
uniform float uGlow, uFaint;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float y = abs(d.y);                       // mirror-symmetric: the lake shows the same sky below
  vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.22, y));
  c = mix(c, uZenith, smoothstep(0.18, 0.75, y));
  vec3 g = normalize(vec3(uGlowDir.x, 0.0, uGlowDir.z));
  float toward = max(dot(normalize(vec3(d.x, 0.0, d.z)), g), 0.0);
  float band = exp(-y * 9.0) * (0.35 + 0.65 * pow(toward, 2.0));
  c += uGlowCol * (uFaint * band + uGlow * (0.55 * exp(-y * 3.0) + 0.18));
  gl_FragColor = vec4(c, 1.0);
}`;

const STAR_VS = /* glsl */ `
attribute float aSize; attribute float aBright;
varying float vB;
void main() { vB = aBright; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize; gl_Position = projectionMatrix * mv; }`;
const STAR_FS = /* glsl */ `
uniform float uLevel;
varying float vB;
void main() { vec2 p = gl_PointCoord - 0.5; float d = length(p); float a = smoothstep(0.5, 0.15, d);
  gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * vB * a * uLevel, 1.0); }`;

const CURTAIN_VS = /* glsl */ `
uniform float uTime, uLean;
uniform vec4 uFold[4];
attribute vec2 aN; attribute vec2 aSV; attribute vec2 aYH;
varying vec2 vSV;
void main() {
  float s = aSV.x, v = aSV.y;
  float off = 0.0;
  for (int k = 0; k < 4; k++) { vec4 f = uFold[k]; off += f.x * sin(f.y * s + f.z * uTime + f.w); }
  off *= 1.0 + uLean * v * 2.0;            // folds billow a little more higher up
  vec3 p = vec3(position.x + aN.x * off, aYH.x + v * aYH.y, position.z + aN.y * off);
  vSV = aSV;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const CURTAIN_FS = /* glsl */ `
uniform float uTime, uLevel, uSweep, uLength, uEdge;
uniform vec3 uGreen, uRed, uViolet, uRF, uRS;
varying vec2 vSV;
void main() {
  float s = vSV.x, v = vSV.y, u = s / uLength;
  float r = 0.5 * sin(s * uRF.x + uTime * uRS.x) + 0.3 * sin(s * uRF.y + uTime * uRS.y + 1.7) + 0.2 * sin(s * uRF.z + uTime * uRS.z + 4.1);
  float rays = 0.3 + 0.7 * clamp(0.5 + 0.5 * r, 0.0, 1.0);
  rays *= rays;
  float bottom = smoothstep(0.0, 0.03, v);
  float body = exp(-v * 3.6) + 0.9 * exp(-v * uEdge);
  float top = smoothstep(0.28, 0.55, v) * (1.0 - smoothstep(0.7, 1.0, v));
  vec3 col = uGreen * body * (1.0 - 0.6 * smoothstep(0.3, 0.6, v)) + mix(uRed, uViolet, smoothstep(0.6, 0.95, v)) * top * 0.6;
  float I = bottom * (1.0 - smoothstep(0.84, 1.0, v));
  I *= smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.94, 1.0, u));
  float gate = 1.0 - smoothstep(uSweep - 0.22, uSweep, u);
  gl_FragColor = vec4(col * I * rays * uLevel * gate, 1.0);
}`;

const LAKE_VS = /* glsl */ `
varying vec2 vL; varying vec3 vW;
void main() { vL = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const LAKE_FS = /* glsl */ `
uniform vec3 uIce, uRim, uCrack;
uniform float uAlpha, uRimAt;
varying vec2 vL; varying vec3 vW;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float e = length(vL) * 1.2;                            // 1 = the lake edge (the mesh is a unit disc scaled to 1.2 rx, 1.2 rz)
  float rim = smoothstep(1.0 - uRimAt, 0.985, e);         // opaque snow rim from 0.985 out, over the terrain's jagged hole
  // a few soft pale streaks of wind-blown snow on the ice
  float st = smoothstep(0.82, 1.0, sin(vW.x * 0.11 + vW.z * 0.31 + 2.0 * sin(vW.z * 0.05)));
  vec3 c = mix(uIce, uCrack, st * 0.35);
  c = mix(c, uRim, rim);
  float a = mix(uAlpha + st * 0.12, 1.0, rim) * (1.0 - smoothstep(1.12, 1.2, e));
  gl_FragColor = vec4(c, a);
}`;

const PART_VS = /* glsl */ `
uniform float uScale;
attribute float aA; attribute float aG; attribute float aS;
varying float vA; varying float vG;
void main() { vA = aA; vG = aG; vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aA > 0.001 ? max(1.5, aS * uScale / max(0.1, -mv.z)) : 0.0; gl_Position = projectionMatrix * mv; }`;
const PART_FS = /* glsl */ `
uniform vec3 uC0, uC1;
varying float vA; varying float vG;
void main() { vec2 p = gl_PointCoord - 0.5; float d = length(p); float a = smoothstep(0.5, 0.0, d); a *= a;
  if (vA < 0.001) discard;
  gl_FragColor = vec4(mix(uC0, uC1, vG) * a * vA, 1.0); }`;

const SUN_VS = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec3 vV;
void main() { vN = normalize(normalMatrix * normal); vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz;
  gl_Position = projectionMatrix * mv; }`;
const SUN_FS = /* glsl */ `
uniform float uTime, uR;
uniform vec3 uCore, uEdge, uSpot;
varying vec3 vN; varying vec3 vP; varying vec3 vV;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main() {
  float mu = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  vec3 q = vP / uR * 6.0;
  float g = 0.6 * n3(q + vec3(0.0, uTime * 0.35, 0.0)) + 0.4 * n3(q * 2.3 - vec3(uTime * 0.5, 0.0, 0.0));
  vec3 c = mix(uEdge, uCore, pow(mu, 0.6));
  c *= 0.78 + 0.42 * g;
  c = mix(c, uSpot, smoothstep(0.78, 0.9, n3(q * 0.7 + 3.0)) * 0.6);
  gl_FragColor = vec4(c, 1.0);
}`;

const HALO_VS = /* glsl */ `
varying vec3 vN; varying vec3 vV;
void main() { vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const HALO_FS = /* glsl */ `
uniform vec3 uColor; uniform float uPow, uLevel;
varying vec3 vN; varying vec3 vV;
void main() { float mu = abs(dot(normalize(vN), normalize(vV))); float a = pow(mu, uPow) * uLevel;
  gl_FragColor = vec4(uColor * a, 1.0); }`;

const RING_VS = /* glsl */ `
varying vec2 vUV;
void main() { vUV = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FS = /* glsl */ `
uniform vec3 uGreen, uRed; uniform float uLevel, uTime;
varying vec2 vUV;
void main() {
  float v = vUV.y;                                   // 0 at the surface, 1 at the top of the crown
  float rays = 0.55 + 0.45 * sin(vUV.x * 6.2831 * 22.0 + uTime * 1.7) * sin(vUV.x * 6.2831 * 9.0 - uTime * 0.9);
  float I = smoothstep(0.0, 0.08, v) * (exp(-v * 3.0) + 0.6 * exp(-v * 14.0)) * (1.0 - smoothstep(0.8, 1.0, v));
  vec3 c = mix(uGreen, uRed, smoothstep(0.35, 0.85, v));
  gl_FragColor = vec4(c * I * (0.6 + 0.4 * rays) * uLevel, 1.0);
}`;

const BG_FS = /* glsl */ `
uniform vec3 uTop, uBottom, uSunDir, uSunGlow;
varying vec3 vDir;
void main() { vec3 d = normalize(vDir); vec3 c = mix(uBottom, uTop, smoothstep(-0.6, 0.7, d.y));
  float s = max(dot(d, normalize(uSunDir)), 0.0); c += uSunGlow * pow(s, 6.0) * 0.55;
  gl_FragColor = vec4(c, 1.0); }`;

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

  // ---------------------------------------------------------------- mirror helper
  /** y-flipped clone about y = 0 (the ice). Shares geometry + materials; three flips the face winding for det < 0. */
  function mirrorOf(obj) {
    const m = obj.clone(true);
    const drop = [];
    m.traverse((o) => { if (o.isLight) drop.push(o); });
    drop.forEach((o) => o.parent.remove(o));
    const g = new THREE.Group(); g.name = `${obj.name || "obj"}:mirror`;
    g.scale.y = -1; g.add(m);
    return g;
  }

  // ---------------------------------------------------------------- sky + stars
  function sky() {
    const S = spec.sky;
    const g = new THREE.Group(); g.name = "sky";
    const U = {
      uZenith: { value: col(S.zenith) }, uMid: { value: col(S.mid) }, uHorizon: { value: col(S.horizon) },
      uGlowCol: { value: col(S.glow) }, uGlowDir: { value: new THREE.Vector3(...S.glowAt) }, uGlow: { value: 0 }, uFaint: { value: 0.3 },
    };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(S.radius, 64, 48), new THREE.ShaderMaterial({
      uniforms: U, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
    }));
    dome.renderOrder = -10; dome.frustumCulled = false; g.add(dome);
    // stars on the upper hemisphere and their mirror images (the ice shows them)
    const R = rng(S.starSeed), n = S.stars;
    const pos = new Float32Array(n * 2 * 3), size = new Float32Array(n * 2), br = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const y = 0.04 + 0.96 * Math.pow(R.next(), 0.8), a = R.next() * TAU, rr = Math.sqrt(1 - y * y), rad = S.radius * 0.96;
      const p = [rr * Math.cos(a) * rad, y * rad, rr * Math.sin(a) * rad];
      const sz = 1.6 + 2.2 * Math.pow(R.next(), 3), b = 0.35 + 0.65 * R.next();
      pos.set(p, i * 3); pos.set([p[0], -p[1], p[2]], (n + i) * 3);
      size[i] = size[n + i] = sz; br[i] = b; br[n + i] = b * 0.6;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    sg.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    sg.setAttribute("aBright", new THREE.BufferAttribute(br, 1));
    const starU = { uLevel: { value: 1 } };
    const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: starU, vertexShader: STAR_VS, fragmentShader: STAR_FS,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    stars.renderOrder = -9; stars.frustumCulled = false; g.add(stars);
    g.userData.set = ({ glow = 0, faint = 0.3, starLevel = 1 }) => { U.uGlow.value = glow; U.uFaint.value = faint; starU.uLevel.value = starLevel; };
    return g;
  }

  // ---------------------------------------------------------------- terrain (snow) with a hole for the lake
  const LK = spec.lake;
  const lakeE = (x, z) => Math.hypot((x - LK.c[0]) / LK.rx, (z - LK.c[2]) / LK.rz);
  function heightAt(x, z) {
    const T = spec.terrain;
    const e = lakeE(x, z);
    const near = T.drift * (fbm2(x * 0.035 + 40, z * 0.035 + 40, { seed: T.seed, octaves: 3 }) - 0.35) * 2;
    const dist = Math.hypot(x - 2, z - 30);
    const far = T.far * clamp((dist - 90) / 400) * fbm2(x * 0.006 + 7, z * 0.006 + 3, { seed: T.seed + 9, octaves: 3 }) * 2;
    const flat = clamp((e - 1.04) / 0.5);
    return (Math.max(0, near) + far) * flat * flat * (3 - 2 * flat);
  }
  function terrain() {
    const T = spec.terrain;
    const geo = new THREE.PlaneGeometry(T.w, T.d, T.segs, T.segs);
    geo.rotateX(-PI / 2);
    geo.translate(T.center[0], T.center[1], T.center[2]);
    const p = geo.attributes.position;
    const inside = new Uint8Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, heightAt(x, z));
      inside[i] = lakeE(x, z) < 1.0 ? 1 : 0;
    }
    const idx = geo.index.array, keep = [];
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      if (inside[a] || inside[b] || inside[c]) continue;   // the hole reaches e >= 1; the lake's rim covers 0.985..1.12
      keep.push(a, b, c);
    }
    geo.setIndex(keep);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, materials.snow);
    m.name = "terrain"; m.receiveShadow = true;
    return m;
  }
  function lake() {
    const U = {
      uIce: { value: col(LK.ice) }, uRim: { value: col(LK.rimColor) }, uCrack: { value: col(LK.cracks) },
      uAlpha: { value: LK.iceAlpha }, uRimAt: { value: LK.rim },
    };
    const geo = new THREE.CircleGeometry(1.0, 128);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: LAKE_VS, fragmentShader: LAKE_FS,
      transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.rotation.x = -PI / 2;
    m.scale.set(LK.rx * 1.2, LK.rz * 1.2, 1);
    m.position.set(LK.c[0], 0.06, LK.c[2]);
    m.renderOrder = 5; m.name = "lake";
    m.userData.set = ({ rim }) => { U.uRim.value.copy(rim); };
    return m;
  }

  // ---------------------------------------------------------------- cabin
  function cabin() {
    const C = spec.cabin;
    const g = new THREE.Group(); g.name = "cabin";
    const body = new THREE.Mesh(new THREE.BoxGeometry(C.w, C.h, C.d), materials.cabin);
    body.position.y = C.h / 2; g.add(body);
    // gable roof: an extruded triangle, snow on top
    const sh = new THREE.Shape();
    sh.moveTo(-C.d / 2 - 0.5, 0); sh.lineTo(C.d / 2 + 0.5, 0); sh.lineTo(0, C.roof); sh.lineTo(-C.d / 2 - 0.5, 0);
    const roofGeo = new THREE.ExtrudeGeometry(sh, { depth: C.w + 1.0, bevelEnabled: false });
    roofGeo.translate(0, 0, -(C.w + 1.0) / 2);
    const roof = new THREE.Mesh(roofGeo, materials.roofSnow);
    roof.rotation.y = PI / 2; roof.position.y = C.h - 0.05; g.add(roof);
    // eaves trim (dark) under the snow
    const trim = new THREE.Mesh(new THREE.BoxGeometry(C.w + 1.0, 0.18, C.d + 1.0), materials.cabinTrim);
    trim.position.y = C.h - 0.02; g.add(trim);
    // two lit windows on the long side + one on the gable end, a door
    const winGeo = new THREE.PlaneGeometry(1.15, 1.0);
    for (const x of [-1.5, 1.5]) {
      const w = new THREE.Mesh(winGeo, materials.window); w.position.set(x, C.h * 0.52, C.d / 2 + 0.02); g.add(w);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.2, 0.05), materials.cabinTrim); fr.position.set(x, C.h * 0.52, C.d / 2 + 0.005); g.add(fr);
    }
    const w3 = new THREE.Mesh(winGeo, materials.window); w3.rotation.y = PI / 2; w3.position.set(C.w / 2 + 0.02, C.h * 0.52, 0); g.add(w3);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.0, 0.06), materials.cabinTrim); door.position.set(-C.w / 2 + 0.01, 1.0, 0.6); door.rotation.y = PI / 2; g.add(door);
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), materials.stone); chim.position.set(C.w * 0.25, C.h + C.roof * 0.6, -0.6); g.add(chim);
    // snow banked against the walls
    const bank = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), materials.snow);
    bank.scale.set(C.w * 0.62, 0.55, C.d * 0.7); bank.position.y = 0; g.add(bank);
    g.position.set(...C.pos); g.position.y = heightAt(C.pos[0], C.pos[2]) - 0.15; g.rotation.y = C.yaw;
    g.userData.chimneyTop = new THREE.Vector3(C.w * 0.25, C.h + C.roof * 0.6 + 0.9, -0.6);
    // warm spill on the snow in front of the windows
    const lamp = new THREE.PointLight(P.window, 40, 22, 2);
    lamp.position.set(0, C.h * 0.5, C.d / 2 + 1.4); g.add(lamp);
    return g;
  }
  function smoke(cab) {
    const S = spec.smoke;
    const g = new THREE.Group(); g.name = "smoke";
    const tex = blobTexture();
    const top = cab.localToWorld(cab.userData.chimneyTop.clone());
    const puffs = [];
    for (let i = 0; i < S.puffs; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: "#c8d2ec", transparent: true, depthWrite: false, opacity: 0 }));
      g.add(sp); puffs.push(sp);
    }
    g.userData.update = (t) => {
      puffs.forEach((sp, i) => {
        const ph = (((t + (i * S.life) / S.puffs) % S.life) + S.life) % S.life / S.life; // 0..1, pure in t
        const h = hash01(31, i);
        sp.position.set(top.x + ph * 4.5 + Math.sin(ph * 5 + h * 6) * 0.4, top.y + ph * S.rise * S.life, top.z - ph * 1.5);
        const s = 0.8 + ph * 3.2;
        sp.scale.set(s, s, 1);
        sp.material.opacity = 0.42 * Math.min(1, ph * 6) * (1 - ph);
      });
    };
    return g;
  }

  // ---------------------------------------------------------------- spruces (instanced) and the far ridge
  function spruceGeometry() {
    const parts = [];
    const trunk = new THREE.CylinderGeometry(0.12, 0.16, 0.5, 6); trunk.translate(0, 0.25, 0); parts.push(trunk);
    const tiers = [[0.62, 0.55, 0.35], [0.5, 0.45, 0.6], [0.38, 0.38, 0.82], [0.24, 0.3, 1.0]];
    for (const [r, h, y] of tiers) { const c = new THREE.ConeGeometry(r, h, 8); c.translate(0, y - h * 0.2, 0); parts.push(c); }
    const geo = mergeGeometries(parts.map((g) => g.toNonIndexed()));
    geo.computeVertexNormals();
    const n = geo.attributes.normal, pos = geo.attributes.position, colr = new Float32Array(pos.count * 3);
    const green = new THREE.Color(P.spruce), snow = new THREE.Color("#e7eefc"), bark = new THREE.Color("#3a2a22");
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const c = y < 0.3 ? bark : (n.getY(i) > 0.55 ? snow : green);
      colr.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colr, 3));
    return geo;
  }
  function spruces(avoid = []) {
    const S = spec.spruces;
    const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.9, flatShading: true });
    const R = rng(S.seed);
    const mats = [];
    let tries = 0;
    while (mats.length < S.n && tries++ < 4000) {
      // clusters: the far shore (dense) and the cabin side
      const far = R.next() < 0.7;
      const x = far ? R.range(-160, 190) : R.range(-60, -8);
      const z = far ? R.range(-150, -40) : R.range(-30, 12);
      if (lakeE(x, z) < 1.25) continue;
      if (avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
      const h = R.range(S.h[0], S.h[1]) * (far ? 1.4 : 1);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - 0.2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R.next() * TAU),
        new THREE.Vector3(h * 0.85, h, h * 0.85));
      mats.push(m);
    }
    const im = new THREE.InstancedMesh(spruceGeometry(), mat, mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.name = "spruces"; im.frustumCulled = false;
    return im;
  }
  function ridge() {
    const Rg = spec.ridge;
    const R = rng(Rg.seed);
    const peaks = [];
    for (let i = 0; i < Rg.peaks; i++) peaks.push([-Rg.w / 2 + (i + R.range(0.1, 0.9)) * (Rg.w / Rg.peaks), R.range(Rg.h[0], Rg.h[1]), R.range(70, 160)]);
    const nx = 160, rows = 5;
    const pos = [], colr = [], idx = [];
    const rock = new THREE.Color(spec.materials.ridge.baseColor), snowC = new THREE.Color("#dfe8ff");
    const prof = (x) => { let h = 8; for (const [px, ph, pw] of peaks) h = Math.max(h, ph * Math.max(0, 1 - Math.abs(x - px) / pw)); return h; };
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = -Rg.w / 2 + (i / nx) * Rg.w, f = j / rows;
        const h = prof(x) * f * (1 + 0.06 * Math.sin(x * 0.05 + j));
        const y = -12 + h;
        pos.push(x, y, Rg.z + (1 - f) * 60);
        const c = f > 0.62 ? snowC : rock;
        colr.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colr, 3));
    geo.setIndex(idx);
    const ng = geo.toNonIndexed(); ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.95, flatShading: true }));
    m.name = "ridge";
    return m;
  }

  // ---------------------------------------------------------------- curtains
  /** curtains(planCurtains(...)) -> group; userData.update(t) sets time, ignition and sweep uniforms */
  function curtains(list) {
    const C = spec.curtain;
    const g = new THREE.Group(); g.name = "curtains";
    const items = list.map((c) => {
      const nu = c.n, nv = C.segV + 1;
      const pos = new Float32Array(nu * nv * 3), aN = new Float32Array(nu * nv * 2), aSV = new Float32Array(nu * nv * 2), aYH = new Float32Array(nu * nv * 2);
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const k = i * nv + j, v = j / C.segV;
        pos.set([c.x[i], 0, c.z[i]], k * 3); aN.set([c.nx[i], c.nz[i]], k * 2); aSV.set([c.s[i], v], k * 2); aYH.set([c.y0[i], c.h[i]], k * 2);
      }
      const idx = [];
      for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
        const a = i * nv + j, b = a + 1, cc = a + nv, d = cc + 1;
        idx.push(a, cc, b, b, cc, d);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("aN", new THREE.BufferAttribute(aN, 2));
      geo.setAttribute("aSV", new THREE.BufferAttribute(aSV, 2));
      geo.setAttribute("aYH", new THREE.BufferAttribute(aYH, 2));
      geo.setIndex(idx);
      const U = {
        uTime: { value: 0 }, uLean: { value: c.lean }, uFold: { value: c.folds.map((f) => new THREE.Vector4(...f)) },
        uLevel: { value: 0 }, uSweep: { value: 2 }, uLength: { value: c.length }, uEdge: { value: C.edge },
        uGreen: { value: col(C.green) }, uRed: { value: col(C.red) }, uViolet: { value: col(C.violet) },
        uRF: { value: new THREE.Vector3(...C.raysFreq) }, uRS: { value: new THREE.Vector3(...C.raysSpeed) },
      };
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: CURTAIN_VS, fragmentShader: CURTAIN_FS,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = `curtain:${c.id}`;
      g.add(mesh);
      return { c, U, mesh };
    });
    g.userData.update = (t, gain = 1) => {
      for (const { c, U, mesh } of items) {
        const ig = plan.igniteAt(c, t);
        U.uTime.value = t; U.uLevel.value = ig.level * C.level * gain; U.uSweep.value = ig.sweep;
        mesh.visible = ig.level * gain > 0.001;
      }
    };
    g.userData.items = items;
    return g;
  }

  // ---------------------------------------------------------------- shooting star (beat 1)
  function shootingStar(o) {
    const line = screenLines(stage, [[[0, 0, 0], [0, 0, 1]]], { width: 3, color: "#eaf2ff", blending: "normal", depth: "none", capacity: 1 });
    line.renderOrder = 3; line.name = "shootingStar";
    line.userData.update = (t) => {
      const u = (t - o.t0) / o.dur;
      if (u <= 0 || u >= 1) { line.visible = false; return; }
      const e = ease.outQuad(u);
      const lerp3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
      const head = lerp3(o.from, o.to, e), tail = lerp3(o.from, o.to, Math.max(0, e - o.tail));
      line.userData.setPolys([[tail, head]]);
      line.userData.setProgress(1);
      line.userData.setLevel(Math.sin(PI * u));
    };
    return line;
  }

  // ---------------------------------------------------------------- tundra (everything on the ground)
  function tundra(o = {}) {
    const g = new THREE.Group(); g.name = "tundra";
    const sk = sky(); g.add(sk);
    const ter = terrain(); g.add(ter);
    const lk = lake(); g.add(lk);
    const cab = cabin(); g.add(cab);
    cab.updateMatrixWorld(true);
    const sm = smoke(cab); g.add(sm);
    const spr = spruces([[spec.cabin.pos[0], spec.cabin.pos[2], 9], [2, 30, 22]]); g.add(spr);
    const rd = ridge(); g.add(rd);
    // the mirror world under the ice: cabin, trees, ridge (curtains get their own mirror in aurora())
    const mir = new THREE.Group(); mir.name = "mirror";
    for (const obj of [cab, spr, rd]) mir.add(mirrorOf(obj));
    g.add(mir);
    const snowBase = new THREE.Color(LK.rimColor), snowGreen = new THREE.Color(LK.rimGlow);
    g.userData = { sky: sk, terrain: ter, lake: lk, cabin: cab, smoke: sm, spruces: spr, ridge: rd, mirror: mir };
    g.userData.update = (t, { glow = 0, faint = 0.3 } = {}) => {
      sk.userData.set({ glow: glow * spec.sky.glowLevel, faint, starLevel: 1 - 0.35 * glow });
      sm.userData.update(t);
      // the ice rim is unlit: tint it like the lit snow (green as the aurora ignites)
      const rim = snowBase.clone().lerp(snowGreen, glow);
      lk.userData.set({ rim });
    };
    return g;
  }

  // ---------------------------------------------------------------- diagram: sun, Earth, field, particles, rings
  function earthTexture() {
    const W = 512, H = 256, D = spec.diagram;
    const ocean = new THREE.Color(P.ocean), land = new THREE.Color(P.land), sand = new THREE.Color("#cdb36d"), ice = new THREE.Color("#f2f7ff");
    const cv = paintPixels([W, H], (u, v) => {
      const lat = Math.abs(v - 0.5) * 2;
      const n = fbm2(u * 7, v * 5, { seed: 11, octaves: 5, period: 7 });
      const d = fbm2(u * 13 + 3, v * 9, { seed: 23, octaves: 3, period: 13 });
      let c = ocean.clone().multiplyScalar(0.85 + 0.3 * d);
      if (n > 0.53) c = land.clone().lerp(sand, clamp((d - 0.45) * 2.5) * (1 - lat)).multiplyScalar(0.85 + 0.3 * d);
      if (lat > 0.8 + 0.06 * (d - 0.5)) c = ice.clone();
      const cl = fbm2(u * 16 + 9, v * 10, { seed: 41, octaves: 4, period: 16 });
      if (cl > 0.6) c.lerp(new THREE.Color("#ffffff"), clamp((cl - 0.6) * 4) * 0.8);
      return [c.r, c.g, c.b];
    });
    void D;
    const tex = canvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
    uploadTexture(stage, tex);
    return tex;
  }
  /** diagram({ particles: planParticles(..), fieldCfg, ringL }) -> group; userData.update(t, { field, ring, stream }) */
  function diagram(o) {
    const D = spec.diagram;
    const g = new THREE.Group(); g.name = "diagram";
    // backdrop
    const sunDir = new THREE.Vector3(...D.sunC).normalize();
    const bgU = { uTop: { value: col(D.bgTop) }, uBottom: { value: col(D.bgBottom) }, uSunDir: { value: sunDir }, uSunGlow: { value: col(P.sun) } };
    const bg = new THREE.Mesh(new THREE.SphereGeometry(D.bgRadius, 48, 32), new THREE.ShaderMaterial({ uniforms: bgU, vertexShader: SKY_VS, fragmentShader: BG_FS, side: THREE.BackSide, depthWrite: false }));
    bg.renderOrder = -10; bg.frustumCulled = false; g.add(bg);
    {
      const R = rng(77), n = 900, pos = new Float32Array(n * 3), size = new Float32Array(n), br = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const y = R.range(-1, 1), a = R.next() * TAU, rr = Math.sqrt(1 - y * y), rad = D.bgRadius * 0.95;
        pos.set([rr * Math.cos(a) * rad, y * rad, rr * Math.sin(a) * rad], i * 3);
        size[i] = 1.5 + 2.0 * Math.pow(R.next(), 3); br[i] = 0.3 + 0.6 * R.next();
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      sg.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
      sg.setAttribute("aBright", new THREE.BufferAttribute(br, 1));
      const st = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: { uLevel: { value: 1 } }, vertexShader: STAR_VS, fragmentShader: STAR_FS, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      st.renderOrder = -9; st.frustumCulled = false; g.add(st);
    }
    // sun
    const sunU = { uTime: { value: 0 }, uR: { value: D.sunR }, uCore: { value: col(P.sunCore, 2.6) }, uEdge: { value: col(P.sun, 1.6) }, uSpot: { value: col("#ff7a1a", 1.2) } };
    const sun = new THREE.Mesh(new THREE.SphereGeometry(D.sunR, 96, 64), new THREE.ShaderMaterial({ uniforms: sunU, vertexShader: SUN_VS, fragmentShader: SUN_FS }));
    sun.position.set(...D.sunC); g.add(sun);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(D.sunR * 1.45, 64, 48), new THREE.ShaderMaterial({
      uniforms: { uColor: { value: col("#ff9a2e", 1.0) }, uPow: { value: 2.2 }, uLevel: { value: 0.9 } }, vertexShader: HALO_VS, fragmentShader: HALO_FS,
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.copy(sun.position); halo.renderOrder = 1; g.add(halo);
    // Earth + atmosphere
    const R = D.earthR;
    const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), new THREE.MeshStandardMaterial({ map: earthTexture(), roughness: 0.75, metalness: 0 }));
    earth.name = "earth"; g.add(earth);
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.07, 64, 48), new THREE.ShaderMaterial({
      uniforms: { uColor: { value: col("#6fb6ff", 1.0) }, uPow: { value: 3.0 }, uLevel: { value: 0.75 } }, vertexShader: HALO_VS, fragmentShader: HALO_FS,
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    atmo.renderOrder = 1; g.add(atmo);
    // field lines (screen-space, occluded by Earth)
    const lines = plan.fieldLines({ R, L: D.L, azimuths: D.fieldAzimuths, phase: D.fieldPhase });
    // each line draws from both feet toward the equator (two halves), so the field grows out of the poles
    const halves = [];
    for (const l of lines) { const m = Math.floor(l.pts.length / 2); halves.push(l.pts.slice(0, m + 1), l.pts.slice(m).reverse()); }
    const field = screenLines(stage, halves, { width: D.fieldWidth, color: D.fieldColor, level: 1, depth: "visible", order: "parallel", bias: 0.4 });
    field.name = "field"; field.renderOrder = 3; g.add(field);
    // polar rings: a thin crown of aurora round each pole (open cylinder with a ray shader)
    const ringU = { uGreen: { value: col(D.ringColor, 2.2) }, uRed: { value: col(P.red, 1.6) }, uLevel: { value: 0 }, uTime: { value: 0 } };
    const thf = plan.footColatitude(o.ringL);
    const rings = [];
    for (const hm of [1, -1]) {
      const rr = R * Math.sin(thf), y = R * Math.cos(thf);
      const cg = new THREE.CylinderGeometry(rr * 1.05, rr * 0.98, R * 0.32, 128, 1, true);
      cg.translate(0, R * 0.16, 0);
      const ring = new THREE.Mesh(cg, new THREE.ShaderMaterial({ uniforms: ringU, vertexShader: RING_VS, fragmentShader: RING_FS,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      ring.position.y = y * hm * 0.985; if (hm < 0) ring.rotation.x = PI;
      ring.renderOrder = 2; g.add(ring); rings.push(ring);
      const band = new THREE.Mesh(new THREE.TorusGeometry(rr * 1.0, R * 0.035, 8, 128), new THREE.ShaderMaterial({
        uniforms: { uColor: { value: col(D.ringColor, 2.4) }, uPow: { value: 0.5 }, uLevel: { value: 0 } }, vertexShader: HALO_VS, fragmentShader: HALO_FS,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      band.rotation.x = PI / 2; band.position.y = y * hm * 1.0; band.renderOrder = 2; g.add(band); rings.push(band);
    }
    // particles: K trail samples each
    const pp = o.particles, K = 4, n = pp.N * K;
    const ppos = new Float32Array(n * 3), pa = new Float32Array(n), pg = new Float32Array(n), ps = new Float32Array(n);
    const pgeo = new THREE.BufferGeometry();
    const attrs = { position: new THREE.BufferAttribute(ppos, 3), aA: new THREE.BufferAttribute(pa, 1), aG: new THREE.BufferAttribute(pg, 1), aS: new THREE.BufferAttribute(ps, 1) };
    for (const [k, a] of Object.entries(attrs)) { a.setUsage(THREE.DynamicDrawUsage); pgeo.setAttribute(k, a); }
    const fovScale = stage.height / (2 * Math.tan(((spec.camera.fov ?? 60) * PI) / 360));
    const partU = { uScale: { value: fovScale }, uC0: { value: col(D.particle, 2.0) }, uC1: { value: col(D.particleGreen, 2.4) } };
    const parts = new THREE.Points(pgeo, new THREE.ShaderMaterial({ uniforms: partU, vertexShader: PART_VS, fragmentShader: PART_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    parts.frustumCulled = false; parts.renderOrder = 4; parts.name = "particles"; g.add(parts);
    const tmp = {};
    g.userData.update = (t, { field: fp = 0, ring = 0, stream = 1, deflected = 1, fovNow } = {}) => {
      sunU.uTime.value = t;
      earth.rotation.y = 0.6 + t * 0.05;
      field.userData.setProgress(fp);
      field.userData.setLevel(fp > 0 ? 0.55 + 0.45 * clamp(fp * 1.5) : 0);
      ringU.uLevel.value = ring; ringU.uTime.value = t;
      rings.forEach((r) => { if (r.material.uniforms.uLevel !== ringU.uLevel) r.material.uniforms.uLevel.value = ring * 0.9; r.visible = ring > 0.001; });
      if (fovNow) partU.uScale.value = stage.height / (2 * Math.tan((fovNow * PI) / 360));
      for (let i = 0; i < pp.N; i++) {
        for (let k = 0; k < K; k++) {
          const j = i * K + k;
          const r = plan.positionAt(pp, i, t - k * 0.045, tmp);
          if (!r) { pa[j] = 0; ppos[j * 3] = ppos[j * 3 + 1] = ppos[j * 3 + 2] = 0; pg[j] = 0; ps[j] = 0; continue; }
          ppos[j * 3] = r.x; ppos[j * 3 + 1] = r.y; ppos[j * 3 + 2] = r.z;
          pa[j] = r.a * stream * (pp.funnel[i] ? 1 : deflected) * (1 - k / K) * (k === 0 ? 1 : 0.75);
          pg[j] = r.g; ps[j] = (k === 0 ? 1.15 : 0.85 - 0.1 * k) * (1 + 0.25 * r.g);
        }
      }
      for (const a of Object.values(attrs)) a.needsUpdate = true;
    };
    g.userData.earth = earth; g.userData.sun = sun;
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: a vertical roll (ct-scan pattern)
  /** caption() -> overlay chip; userData.show({ a, b, u }) — a = current, b = next, u = 0..1 transition. */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 28;
    const font = `${Q.weight} ${Math.round(Q.cap / Q.capRatio)}px ${Q.font}`;
    const mc = document.createElement("canvas"); mc.width = mc.height = 8;
    const mx = mc.getContext("2d", { willReadFrequently: true });
    const widths = new Map();
    const widthOf = (s) => { if (!s) return 0; if (!widths.has(s)) { mx.font = font; widths.set(s, Math.ceil(mx.measureText(s).width)); } return widths.get(s); };
    const pad = Math.round(Q.h * 0.26), ic = Math.round(Q.h * 0.46);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const pw = Math.min(W - 16, pad + ic + pad + st.w + pad), ph = Q.h, ox = 6, oy = 6;
      x.fillStyle = "rgba(2,8,24,0.45)"; x.beginPath(); x.roundRect(ox + 4, oy + 9, pw, ph, 20); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 20); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 18); x.stroke();
      // icon: a little curtain — five rays rising off a wavy bright border
      const ix = ox + pad, iy = oy + (ph - ic) / 2;
      for (let k = 0; k < 5; k++) {
        const rx = ix + 4 + (k * (ic - 8)) / 4, base = iy + ic * (0.82 - 0.08 * Math.sin(k * 1.4));
        const gr = x.createLinearGradient(0, base, 0, iy);
        gr.addColorStop(0, Q.icon); gr.addColorStop(0.7, "rgba(255,61,122,0.75)"); gr.addColorStop(1, "rgba(154,92,255,0)");
        x.strokeStyle = gr; x.lineWidth = 6; x.lineCap = "round"; x.beginPath(); x.moveTo(rx, base); x.lineTo(rx, iy + 2); x.stroke();
      }
      const tx = ox + pad + ic + pad;
      x.save(); x.beginPath(); x.rect(tx - 4, oy + 6, pw - (tx - ox) - 6, ph - 12); x.clip();
      x.font = font; x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const ty = oy + Math.round(ph / 2) + 3, roll = ph * 0.9;
      if (st.e < 1) x.fillText(st.a, tx, ty - st.e * roll);
      if (st.b) x.fillText(st.b, tx, ty + (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (L) => {
      const u = Math.round(clamp(L.u) * 1000) / 1000;
      const b = u > 0 ? L.b : "";
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      const wa = widthOf(L.a), wb = b ? widthOf(b) : wa;
      mesh.userData.set({ a: L.a, b, e, w: Math.round(wa + (wb - wa) * e) });
      mesh.userData.opacity(1);
    };
    mesh.userData.plateWidth = (s) => pad + ic + pad + widthOf(s) + pad;
    return mesh;
  }

  const props = { sky, terrain, lake, cabin, smoke, spruces, ridge, curtains, shootingStar, tundra, diagram, caption, mirrorOf, heightAt };
  return {
    spec,
    palette: P,
    materials,
    lights,
    post,
    textStyle,
    props,
    factories: {},
    sfx: spec.sfx,
    camera: spec.camera,
    plan,
  };
}
