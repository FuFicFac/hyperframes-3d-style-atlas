// styles/canal-lock/style.js — "Canal Lock" (style contract, kit-api §3).
//
// A sunny miniature lock in a green hillside. Everything is procedural: brick walls with world-scaled UVs (so the
// courses are a fixed ruler the boat rises past), stone coping that follows the hill (levels.bankTop), a terrain in
// two grids that meet the coping exactly, black mitre-gate leaves with white balance beams on hinge pivots, paddle
// jets as free-fall ribbon shaders, three water planes (MeshPhysical + injected ripples, churn and foam, each clipped
// to the closed mitre lines so the pounds can never show through a gate), a red narrowboat, a lock cottage and trees.
// Props never animate themselves: the scene calls `update(t)` hooks, which read the plan (levels.js).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { fbm2 } from "../../kit/noise.js";
import { noiseTexture } from "../../kit/textures.js";
import { clamp, smoothstep, rng, hash01, ease } from "../../kit/time.js";
import * as levels from "./levels.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { LOCK, bankTop, G } = levels;
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ terrain height
/** terrain height (Node-safe maths): meets the coping exactly at the wall backs, a hill rises behind the lock */
export function terrainHeight(x, z, T = STYLE_SPEC.terrain) {
  const edge = LOCK.hw + LOCK.wallT;
  const az = Math.abs(z);
  const w = smoothstep(0, 2.2, az - edge);
  let h = bankTop(x);
  if (z < 0) h += T.hill * smoothstep(T.hillFrom, T.hillTo, az) * (0.75 + 0.25 * smoothstep(-20, 10, x));
  else h += 0.35 * smoothstep(5, 16, az);
  h += w * T.bumps * (fbm2(x * 0.18 + 40, z * 0.18 + 40, { seed: T.seed, octaves: 3 }) - 0.5) * 2;
  return h;
}

// ------------------------------------------------------------------------------------------------ GLSL
const WATER_HEAD = /* glsl */ `
uniform float uTime, uClipLo, uClipHi, uMitre, uHw, uRipAmp, uChurnAmp;
uniform vec4 uFoam[4];          // x, z, strength, radius
uniform vec3 uFoamCol, uDeep;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float ripH(vec2 p) {
  float t = uTime;
  float h = 0.0;
  h += sin(dot(p, vec2(1.9, 0.7)) * 3.1 + t * 1.7) * 1.0;
  h += sin(dot(p, vec2(-0.8, 1.6)) * 4.3 + t * 2.3 + 1.3) * 0.7;
  h += sin(dot(p, vec2(1.2, -1.4)) * 6.7 + t * 3.1 + 2.1) * 0.45;
  h += sin(dot(p, vec2(0.3, 2.0)) * 9.5 - t * 3.7 + 0.4) * 0.3;
  h += (wNoise(p * 7.0 + vec2(t * 0.6, -t * 0.4)) - 0.5) * 0.6;
  h *= uRipAmp;
  for (int i = 0; i < 4; i++) {
    vec2 d = p - uFoam[i].xy; float r = length(d); float R = max(uFoam[i].w, 0.05);
    h += uChurnAmp * uFoam[i].z * exp(-r * r / (R * R)) * (0.6 * sin(r * 22.0 - t * 11.0) + 0.5 * (wNoise(p * 9.0 + t * 3.0) - 0.5));
  }
  return h;
}
float foamAt(vec2 p) {
  float f = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 d = p - uFoam[i].xy; float R = max(uFoam[i].w, 0.05);
    float g = exp(-dot(d, d) / (R * R));
    float n = wNoise(p * 11.0 + vec2(uTime * 2.3, uTime * 1.1)) * 0.6 + wNoise(p * 23.0 - uTime * 3.0) * 0.4;
    f += uFoam[i].z * smoothstep(0.25, 0.75, g * (0.55 + 0.9 * n));
  }
  return clamp(f, 0.0, 1.0);
}
float gateX(float gx, float z) { return gx + uMitre * (1.0 - min(1.0, abs(z) / uHw)); }
`;

function waterMaterial(W, P) {
  const m = new THREE.MeshPhysicalMaterial({ color: lin(W.color), roughness: W.roughness, metalness: 0, envMapIntensity: W.envLevel,
    clearcoat: 0.0, specularIntensity: 1.0 });
  m.name = "water";
  const U = {
    uTime: { value: 0 }, uClipLo: { value: -1e4 }, uClipHi: { value: 1e4 }, uMitre: { value: LOCK.mitre }, uHw: { value: LOCK.hw },
    uRipAmp: { value: W.ripple.amp }, uChurnAmp: { value: W.churn.amp },
    uFoam: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0.3)) },
    uFoamCol: { value: lin(W.foam) }, uDeep: { value: lin(W.deep) },
  };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWPos;\n${WATER_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
        transformed.y += ripH(wp0.xz) * 0.9;`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWPos;\n${WATER_HEAD}`)
      .replace("void main() {", `void main() {
        if (vWPos.x < gateX(uClipLo, vWPos.z) || vWPos.x > gateX(uClipHi, vWPos.z)) discard;
        float wFoam = foamAt(vWPos.xz);`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float wFac = clamp(abs(normalize(vViewPosition).z), 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDeep, 0.35 * (1.0 - wFac));
        diffuseColor.rgb = mix(diffuseColor.rgb, uFoamCol, wFoam);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.85, wFoam);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          float e = 0.02;
          float h0 = ripH(vWPos.xz), hx = ripH(vWPos.xz + vec2(e, 0.0)), hz = ripH(vWPos.xz + vec2(0.0, e));
          vec3 nW = normalize(vec3(-(hx - h0) / e, 1.0, -(hz - h0) / e));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }`);
  };
  m.customProgramCacheKey = () => "canal-water-v1";
  return m;
}

const JET_VS = /* glsl */ `
attribute float side;
uniform vec3 uO; uniform float uDir, uV, uTau, uW0, uW1, uG;
varying vec2 vUv;
void main() {
  vUv = uv;
  float s = uv.y, w = uv.x - 0.5;
  float tau = uTau * s;
  vec3 p = uO + vec3(uDir * uV * tau, -0.5 * uG * tau * tau, 0.0);
  float wid = mix(uW0, uW1, s * s);
  vec2 vel = normalize(vec2(uDir * uV + 1e-4, -uG * tau - 1e-4));
  vec3 across = side < 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(-vel.y, vel.x, 0.0);
  p += across * w * wid;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const JET_FS = /* glsl */ `
uniform float uTime, uLevel, uRate; uniform vec3 uCol;
varying vec2 vUv;
float jh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
float jn(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(jh(i), jh(i + vec2(1.0, 0.0)), u.x), mix(jh(i + vec2(0.0, 1.0)), jh(i + vec2(1.0, 1.0)), u.x), u.y); }
void main() {
  float w = abs(vUv.x - 0.5) * 2.0;
  float streak = jn(vec2(vUv.x * 9.0, vUv.y * 5.0 - uTime * uRate)) * 0.6 + jn(vec2(vUv.x * 23.0, vUv.y * 11.0 - uTime * uRate * 1.6)) * 0.4;
  float core = 1.0 - smoothstep(0.35, 1.0, w);
  float a = uLevel * core * (0.45 + 0.75 * streak) * smoothstep(0.0, 0.06, vUv.y);
  vec3 c = uCol * (0.85 + 0.35 * streak);
  gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
}`;

const SKY_FS = /* glsl */ `
varying vec3 vDir; uniform vec3 uTop, uHor, uGround, uSun; uniform vec3 uSunDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = d.y > 0.0 ? mix(uHor, uTop, smoothstep(0.0, 0.6, d.y)) : mix(uHor, uGround, smoothstep(0.0, 0.15, -d.y));
  c += uSun * pow(max(dot(d, uSunDir), 0.0), 400.0) * 30.0;
  gl_FragColor = vec4(c, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const shadow = (o, cast = true, recv = true) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return o; };

  // ---------------------------------------------------------------- sky environment (PMREM of a gradient sphere)
  {
    const sunL = spec.lights.find((l) => l.id === "sun");
    const sd = new THREE.Vector3(...sunL.position).sub(new THREE.Vector3(...sunL.target)).normalize();
    const envScene = new THREE.Scene();
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uTop: { value: lin(P.skyTop) }, uHor: { value: lin(P.horizon) }, uGround: { value: lin(P.grassDark, 0.8) }, uSun: { value: lin("#fff4dd") }, uSunDir: { value: sd } },
      vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: SKY_FS,
    });
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), skyMat));
    const pm = new THREE.PMREMGenerator(stage.renderer);
    stage.scene.environment = pm.fromScene(envScene, 0.0).texture;
    stage.scene.environmentIntensity = spec.world.environmentIntensity ?? 1;
    pm.dispose();
  }

  // ---------------------------------------------------------------- brick textures (world-scaled: course = LOCK.course)
  const B = spec.bricks;
  const TILE_W = B.len * 4, TILE_H = LOCK.course * 4; // metres per texture tile
  function brickTextures() {
    const W = 512, H = 256, rows = 4, cols = 4, ch = H / rows, cw = W / cols;
    const mort = Math.max(2, Math.round((B.mortar / LOCK.course) * ch));
    const cv = newCanvas(W, H), x = canvas2d(cv);
    const bc = newCanvas(W, H), bx = canvas2d(bc);
    x.fillStyle = P.mortar; x.fillRect(0, 0, W, H);
    bx.fillStyle = "#000"; bx.fillRect(0, 0, W, H);
    const base = new THREE.Color(P.brick), dark = new THREE.Color(P.brickDark), light = new THREE.Color(P.brickLight);
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? cw / 2 : 0;
      for (let c = -1; c <= cols; c++) {
        const x0 = c * cw + off, y0 = r * ch;
        const h = hash01(r, c + 7, B.seed), h2 = hash01(c, r + 3, B.seed + 1);
        const col = base.clone().lerp(h < 0.5 ? dark : light, Math.abs(h - 0.5) * 2 * 0.75 + h2 * B.jitter);
        x.fillStyle = `#${col.getHexString()}`;
        x.fillRect(x0 + mort / 2, y0 + mort / 2, cw - mort, ch - mort);
        // a little speckle and a darker lower edge per brick
        x.fillStyle = "rgba(60,20,10,0.18)"; x.fillRect(x0 + mort / 2, y0 + ch - mort / 2 - 4, cw - mort, 4);
        for (let k = 0; k < 10; k++) {
          const sx = x0 + mort / 2 + hash01(r, c, k, 9) * (cw - mort), sy = y0 + mort / 2 + hash01(r, c, k, 11) * (ch - mort);
          x.fillStyle = hash01(k, r, c) < 0.5 ? "rgba(40,10,5,0.18)" : "rgba(255,220,190,0.14)"; x.fillRect(sx, sy, 3, 2);
        }
        bx.fillStyle = "#fff"; bx.fillRect(x0 + mort / 2 + 1, y0 + mort / 2 + 1, cw - mort - 2, ch - mort - 2);
      }
    }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    const bump = new THREE.CanvasTexture(bc);
    for (const t of [map, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    return { map, bump };
  }
  const BT = brickTextures();
  const brickMat = new THREE.MeshStandardMaterial({ map: BT.map, bumpMap: BT.bump, bumpScale: B.bump * 30, roughness: 0.88, metalness: 0 });
  brickMat.name = "brick";

  // ---------------------------------------------------------------- walls + coping along the whole canal
  function wallSide(zs) {
    const [xa, xb] = LOCK.span, N = Math.round((xb - xa) / 0.2);
    const zi = zs * LOCK.hw, y0 = LOCK.floor - 0.1;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const x = xa + ((xb - xa) * i) / N, top = bankTop(x) - 0.06;
      pos.push(x, y0, zi, x, top, zi);
      uv.push(x / TILE_W, y0 / TILE_H, x / TILE_W, top / TILE_H);
      if (i < N) { const a = i * 2; zs < 0 ? idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const wall = new THREE.Mesh(g, brickMat); wall.name = `wall${zs > 0 ? "Near" : "Far"}`;
    // coping: a lip face + a top strip, 3 cm proud of the terrain
    const cp = [], ci = [];
    const zf = zs * (LOCK.hw - 0.03), zb = zs * (LOCK.hw + LOCK.wallT + 0.06);
    for (let i = 0; i <= N; i++) {
      const x = xa + ((xb - xa) * i) / N, top = bankTop(x) + 0.03;
      cp.push(x, top - 0.1, zf, x, top, zf, x, top, zb);
      if (i < N) {
        const a = i * 3, b = a + 3;
        if (zs < 0) ci.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
        else ci.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
      }
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute("position", new THREE.Float32BufferAttribute(cp, 3)); cg.setIndex(ci);
    const cgn = cg.toNonIndexed(); cgn.computeVertexNormals();
    const coping = new THREE.Mesh(cgn, materials.coping); coping.name = `coping${zs > 0 ? "Near" : "Far"}`;
    const grp = new THREE.Group(); grp.add(wall, coping);
    return shadow(grp);
  }

  const grassTex = noiseTexture({ size: 256, scale: 16, octaves: 4, seed: spec.terrain.seed, colorA: "#cddcbc", colorB: "#ffffff", contrast: 1.0, repeat: [1, 1] });
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
  const grassMat = materials.terrain.clone(); grassMat.map = grassTex; grassMat.name = "grass";

  // ---------------------------------------------------------------- terrain (two grids meeting the coping backs)
  function terrainSide(zs) {
    const T = spec.terrain, edge = LOCK.hw + LOCK.wallT + 0.02;
    const [W, D] = T.size, nx = T.seg[0], nz = T.seg[1];
    const pos = [], col = [], idx = [], uvs = [];
    const cGrass = new THREE.Color(P.grass), cLight = new THREE.Color(P.grassLight), cDark = new THREE.Color(P.grassDark), cPath = new THREE.Color(P.towpath);
    for (let j = 0; j <= nz; j++) {
      const u = j / nz, az = edge + Math.pow(u, 1.6) * (D / 2 - edge), z = zs * az;
      for (let i = 0; i <= nx; i++) {
        const x = -W / 2 + (W * i) / nx;
        const y = terrainHeight(x, z);
        pos.push(x, y, z); uvs.push(x / 3.2, z / 3.2);
        const n = fbm2(x * 0.35 + 9, z * 0.35 + 3, { seed: T.seed + 5, octaves: 3 });
        const stripe = 0.5 + 0.5 * Math.sin(x * 1.1 + z * 0.15);
        const c = cGrass.clone().lerp(cLight, clamp(0.25 + 0.5 * stripe * (zs > 0 ? 0.6 : 0.3) + (n - 0.5)));
        c.lerp(cDark, clamp((0.5 - n) * 0.9 + smoothstep(6, 20, az) * 0.15 * (zs < 0 ? 1 : 0)));
        if (zs > 0) c.lerp(cPath, smoothstep(edge + 0.95, edge + 0.75, az) * smoothstep(edge, edge + 0.12, az) * 0.92);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      zs > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, grassMat); m.name = `terrain${zs > 0 ? "Near" : "Far"}`;
    m.receiveShadow = true; m.castShadow = true;
    return m;
  }

  // ---------------------------------------------------------------- cill, chamber floor, gauge board, bollards
  function lockFurniture() {
    const g = new THREE.Group(); g.name = "furniture";
    const cillW = 0.5;
    const cillGeo = new THREE.BoxGeometry(cillW, LOCK.cill - LOCK.floor, 2 * LOCK.hw);
    // world UVs on the cill's chamber face
    const cill = new THREE.Mesh(cillGeo, brickMat);
    cill.position.set(LOCK.x1 + cillW / 2 - 0.05, (LOCK.cill + LOCK.floor) / 2, 0);
    g.add(cill);
    // upper bed: a box under the upper pound (hidden under water but seals the cill top)
    // gauge board: white strip with a black tick per brick course on the far chamber wall
    const Gs = spec.gauge, h = LOCK.highBank - 0.12 - (LOCK.low - 0.12);
    const cv = newCanvas(64, 1024), x = canvas2d(cv);
    x.fillStyle = Gs.color; x.fillRect(0, 0, 64, 1024);
    x.strokeStyle = "#e9e3d2"; x.lineWidth = 3; x.strokeRect(1.5, 1.5, 61, 1021);
    const pxm = 1024 / h;
    for (let k = 0; k * LOCK.course <= h + 1e-6; k++) {
      const yy = 1024 - (k * LOCK.course + 0.12) * pxm;
      const major = k % 5 === 0;
      x.fillStyle = Gs.tick; x.fillRect(0, yy - (major ? 7 : 4), major ? 64 : 40, major ? 14 : 8);
    }
    x.fillStyle = P.captionRed; x.fillRect(0, 1024 - (LOCK.high - LOCK.low + 0.12) * pxm - 9, 64, 18); // the upper level mark
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const gm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }); gm.name = "gauge";
    const gauge = new THREE.Mesh(new THREE.PlaneGeometry(Gs.w, h), gm);
    gauge.position.set(Gs.x, LOCK.low - 0.12 + h / 2, -LOCK.hw + 0.006);
    gauge.name = "gauge"; g.add(gauge);
    // bollards on the coping near the gates
    const bolGeo = new THREE.CylinderGeometry(0.07, 0.085, 0.24, 18);
    const capGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.05, 18);
    for (const [bx, bz] of [[-2.2, 1], [-2.2, -1], [4.8, -1], [4.8, 1], [-6.2, 1]]) {
      const y = bankTop(bx) + 0.03, z = bz * (LOCK.hw + LOCK.wallT * 0.55);
      const b = new THREE.Mesh(bolGeo, materials.timber); b.position.set(bx, y + 0.12, z);
      const c = new THREE.Mesh(capGeo, materials.white); c.position.set(bx, y + 0.25, z);
      g.add(b, c);
    }
    return shadow(g);
  }

  // ---------------------------------------------------------------- gates
  const LEAF_HINGE = LOCK.hw - LOCK.leafT / 2 - 0.01;
  const LEAF_LEN = Math.hypot(LEAF_HINGE, LOCK.mitre) + 0.006;
  function gatePair(gx, bottom, { paddles = false } = {}) {
    const g = new THREE.Group(); g.name = paddles ? "upperGates" : "lowerGates";
    const height = LOCK.gateTop - bottom;
    const leaves = [];
    for (const zs of [1, -1]) {
      const pivot = new THREE.Group();
      pivot.position.set(gx, 0, zs * LEAF_HINGE);
      const body = new THREE.Mesh(new THREE.BoxGeometry(LEAF_LEN, height, LOCK.leafT), materials.timber);
      body.position.set(LEAF_LEN / 2, bottom + height / 2, 0);
      pivot.add(body);
      // frame rails (proud) and a white top cap
      for (const fy of [0.25, 0.55, 0.85]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(LEAF_LEN - 0.04, 0.05, LOCK.leafT + 0.03), materials.timber);
        rail.position.set(LEAF_LEN / 2, bottom + height * fy, 0); pivot.add(rail);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(LEAF_LEN + 0.02, 0.045, LOCK.leafT + 0.05), materials.white);
      cap.position.set(LEAF_LEN / 2, LOCK.gateTop + 0.02, 0); pivot.add(cap);
      // heel post and the balance beam over the bank (white, black tip)
      const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, height + 0.12, 16), materials.timber);
      heel.position.set(0, bottom + height / 2 + 0.06, 0); pivot.add(heel);
      const bl = 2.15, by = LOCK.gateTop + 0.13;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(bl, 0.15, 0.17), materials.white);
      beam.position.set(0.28 - bl / 2, by, 0); pivot.add(beam);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.155, 0.175), materials.beamTip);
      tip.position.set(0.28 - bl + 0.17, by, 0); pivot.add(tip);
      // handrail along the top
      const rail = new THREE.Mesh(new THREE.BoxGeometry(LEAF_LEN - 0.05, 0.035, 0.035), materials.white);
      rail.position.set(LEAF_LEN / 2, LOCK.gateTop + 0.36, LOCK.leafT * 0.25); pivot.add(rail);
      for (const px of [0.05, LEAF_LEN / 2, LEAF_LEN - 0.04]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.03), materials.white);
        post.position.set(px, LOCK.gateTop + 0.2, LOCK.leafT * 0.25); pivot.add(post);
      }
      let rod = null;
      if (paddles) {
        // paddle gear: an iron stand on top, a rod that rises as the paddle opens, and the dark sluice opening below
        const sAlong = (LEAF_HINGE - LOCK.holeZ) / (LEAF_HINGE / LEAF_LEN);
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.1), materials.iron);
        stand.position.set(sAlong, LOCK.gateTop + 0.17, -LOCK.leafT * 0.1); pivot.add(stand);
        rod = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.5, 0.035), materials.iron);
        rod.position.set(sAlong, LOCK.gateTop + 0.25, -LOCK.leafT * 0.1); pivot.add(rod);
        const knob = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), materials.white);
        knob.position.set(0, 0.25, 0); rod.add(knob);
        const hole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, LOCK.leafT + 0.012), new THREE.MeshBasicMaterial({ color: "#07100f" }));
        hole.position.set(sAlong, LOCK.holeY + 0.06, 0); pivot.add(hole);
      }
      const closed = Math.atan2(zs * LEAF_HINGE, LOCK.mitre);
      leaves.push({ pivot, closed, rod, zs });
      g.add(pivot);
    }
    shadow(g);
    g.userData = {
      leaves,
      /** set(closed 0..1, paddle 0..1) */
      set(c, paddle = 0) {
        for (const L of leaves) {
          L.pivot.rotation.y = L.closed * c;
          if (L.rod) L.rod.position.y = LOCK.gateTop + 0.25 + 0.22 * paddle;
        }
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- water: three planes clipped to the mitre lines
  const W = spec.water;
  function waterPlane(x0, x1, segX, segZ, name) {
    const geo = new THREE.PlaneGeometry(x1 - x0, 2 * LOCK.hw + 0.02, segX, segZ);
    geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0, 0);
    const m = new THREE.Mesh(geo, waterMaterial(W, P)); m.name = name;
    m.receiveShadow = true;
    return m;
  }
  function water() {
    const g = new THREE.Group(); g.name = "water";
    const lo = waterPlane(LOCK.span[0], LOCK.x0 + LOCK.mitre + 0.1, 120, 6, "lowerPound");
    const ch = waterPlane(LOCK.x0 - 0.05, LOCK.x1 + LOCK.mitre + 0.08, 90, 24, "chamber");
    const hi = waterPlane(LOCK.x1 - 0.05, LOCK.span[1], 120, 6, "upperPound");
    lo.material.userData.U.uClipHi.value = LOCK.x0;
    ch.material.userData.U.uClipLo.value = LOCK.x0; ch.material.userData.U.uClipHi.value = LOCK.x1;
    hi.material.userData.U.uClipLo.value = LOCK.x1;
    g.add(lo, ch, hi);
    g.userData = {
      lo, ch, hi,
      /** update(t, plan): levels, ripple time, churn/foam centres from the jets */
      update(t, plan) {
        const lv = plan.levels(t), J = plan.jets(t);
        lo.position.y = lv.low; ch.position.y = lv.chamber; hi.position.y = lv.high;
        for (const m of [lo, ch, hi]) m.material.userData.U.uTime.value = t;
        const F = ch.material.userData.U.uFoam.value;
        const ox = jetOriginX();
        // free jets: foam where they land; drowned jets: a boil right in front of the gate
        const land = ox - J.reach, s = Math.max(J.free, J.boil);
        const fx = J.free > J.boil ? land : ox - 0.25 - 0.35 * J.boil;
        const r = W.churn.radius * (0.55 + 0.6 * s);
        F[0].set(fx, LOCK.holeZ, s * 1.1, r); F[1].set(fx, -LOCK.holeZ, s * 1.1, r);
        const L = plan.leaks(t);
        F[2].set(LOCK.x1 + LOCK.mitre - 0.2, 0, 0.55 * L.up, 0.22);
        F[3].set(LOCK.x0 - 0.35, 0, 0, 0.2);
        const FL = lo.material.userData.U.uFoam.value;
        FL[0].set(LOCK.x0 + LOCK.mitre - 0.25, 0, 0.75 * L.dn, 0.3);
        for (let i = 1; i < 4; i++) FL[i].set(0, 0, 0, 0.3);
        return lv;
      },
    };
    return g;
  }
  function jetOriginX() {
    const s = (LEAF_HINGE - LOCK.holeZ) / (LEAF_HINGE / LEAF_LEN);
    return LOCK.x1 + s * (LOCK.mitre / LEAF_LEN) - LOCK.leafT / 2 - 0.01;
  }

  // ---------------------------------------------------------------- jets and leaks (free-fall ribbons)
  const JS = spec.jets;
  function jetRibbon(name) {
    const geo = new THREE.BufferGeometry();
    const nS = 28, pos = [], uv = [], side = [], idx = [];
    for (let k = 0; k < 2; k++) {
      const base = pos.length / 3;
      for (let i = 0; i <= nS; i++) for (let j = 0; j < 2; j++) { pos.push(0, 0, 0); uv.push(j, i / nS); side.push(k); }
      for (let i = 0; i < nS; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("side", new THREE.Float32BufferAttribute(side, 1)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uO: { value: new THREE.Vector3() }, uDir: { value: -1 }, uV: { value: 1 }, uTau: { value: 0.3 }, uW0: { value: JS.width0 },
        uW1: { value: JS.width1 }, uG: { value: G }, uTime: { value: 0 }, uLevel: { value: 0 }, uRate: { value: 6 }, uCol: { value: lin(JS.color, JS.level) } },
      vertexShader: JET_VS, fragmentShader: JET_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    mat.name = name;
    const m = new THREE.Mesh(geo, mat); m.name = name; m.frustumCulled = false; m.renderOrder = 3; m.userData.noDepth = true;
    return m;
  }
  function jets() {
    const g = new THREE.Group(); g.name = "jets";
    const pj = [jetRibbon("jetNear"), jetRibbon("jetFar")];
    const lu = jetRibbon("leakUpper"), ld = jetRibbon("leakLower");
    g.add(...pj, lu, ld);
    const ox = jetOriginX();
    const setJ = (m, o, v, tau, lev, w0, w1, rate, t) => {
      const U = m.material.uniforms;
      U.uO.value.set(...o); U.uV.value = v; U.uTau.value = Math.max(0.001, tau); U.uLevel.value = lev;
      U.uW0.value = w0; U.uW1.value = w1; U.uRate.value = rate; U.uTime.value = t;
      m.visible = lev > 0.004 && tau > 0.004;
    };
    g.userData = {
      update(t, plan) {
        const J = plan.jets(t);
        pj.forEach((m, i) => setJ(m, [ox, J.holeY + 0.04, (i ? -1 : 1) * LOCK.holeZ], J.v, J.tau, J.free * 0.95,
          JS.width0 + 0.05 * J.open, JS.width1 + 0.1 * J.open, 7, t));
        const L = plan.leaks(t);
        const fu = Math.max(0, L.upFrom - L.upTo), fd = Math.max(0, L.dnFrom - L.dnTo);
        setJ(lu, [LOCK.x1 + LOCK.mitre - LOCK.leafT / 2 - 0.015, L.upFrom, 0], 0.35, Math.sqrt((2 * fu) / G), 0.6 * L.up * smoothstep(0.02, 0.1, fu),
          JS.leakWidth, JS.leakWidth * 2.2, 4, t);
        setJ(ld, [LOCK.x0 + LOCK.mitre - LOCK.leafT / 2 - 0.015, L.dnFrom, 0], 0.4, Math.sqrt((2 * fd) / G), 0.75 * L.dn * smoothstep(0.02, 0.1, fd),
          JS.leakWidth * 1.2, JS.leakWidth * 2.6, 4, t);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the narrowboat
  function narrowboat() {
    const g = new THREE.Group(); g.name = "narrowboat";
    const Lh = LOCK.boatLen / 2, Wh = LOCK.boatW / 2;
    const plan = (s = 1) => {
      const sh = new THREE.Shape();
      sh.moveTo(-Lh * s + 0.18, -Wh * s);
      sh.lineTo(Lh * 0.55, -Wh * s);
      sh.quadraticCurveTo(Lh * 0.9, -Wh * s * 0.9, Lh * s, 0);
      sh.quadraticCurveTo(Lh * 0.9, Wh * s * 0.9, Lh * 0.55, Wh * s);
      sh.lineTo(-Lh * s + 0.18, Wh * s);
      sh.quadraticCurveTo(-Lh * s, Wh * s * 0.95, -Lh * s, 0);
      sh.quadraticCurveTo(-Lh * s, -Wh * s * 0.95, -Lh * s + 0.18, -Wh * s);
      return sh;
    };
    const ext = (sh, depth, y) => {
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 16 });
      geo.rotateX(-Math.PI / 2); geo.translate(0, y, 0);
      return geo;
    };
    const hull = new THREE.Mesh(ext(plan(1), 0.42, -0.26), materials.hull); hull.name = "hull";
    const strake = new THREE.Mesh(ext(plan(1.025), 0.035, 0.08), materials.boatCream); strake.name = "strake";
    const gun = new THREE.Mesh(ext(plan(1.012), 0.03, 0.155), materials.boatRoof);
    g.add(hull, strake, gun);
    // cabin
    const cL = 2.7, cx = -0.28, cy0 = 0.17, cH = 0.37, cW = 0.8;
    const cabin = new THREE.Mesh(new RoundedBoxGeometry(cL, cH, cW, 3, 0.035), materials.boatRed);
    cabin.position.set(cx, cy0 + cH / 2, 0); cabin.name = "cabin"; g.add(cabin);
    const roof = new THREE.Mesh(new RoundedBoxGeometry(cL + 0.06, 0.06, cW + 0.06, 2, 0.025), materials.boatRoof);
    roof.position.set(cx, cy0 + cH + 0.02, 0); g.add(roof);
    for (const zs of [1, -1]) {
      for (const yy of [cy0 + cH - 0.07, cy0 + 0.06]) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(cL - 0.12, 0.022, 0.01), materials.boatCream);
        line.position.set(cx, yy, zs * (cW / 2 + 0.003)); g.add(line);
      }
      for (let k = 0; k < 6; k++) {
        const px = cx - cL / 2 + 0.32 + k * ((cL - 0.64) / 5);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 8, 20), materials.brass);
        ring.position.set(px, cy0 + cH * 0.55, zs * (cW / 2 + 0.006)); g.add(ring);
        const gl = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), materials.glass);
        gl.position.set(px, cy0 + cH * 0.55, zs * (cW / 2 + 0.004)); gl.rotation.y = zs > 0 ? 0 : Math.PI; g.add(gl);
      }
    }
    // cream end panels
    for (const ex of [cx - cL / 2 - 0.004, cx + cL / 2 + 0.004]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(cW * 0.72, cH * 0.62), materials.boatCream);
      p.position.set(ex, cy0 + cH * 0.5, 0); p.rotation.y = ex < cx ? -Math.PI / 2 : Math.PI / 2; g.add(p);
    }
    // cratch board (bow) and the well deck
    const tri = new THREE.Shape(); tri.moveTo(-0.34, 0); tri.lineTo(0.34, 0); tri.lineTo(0, 0.36); tri.closePath();
    const cratch = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.03, bevelEnabled: false }), materials.boatCream);
    cratch.rotation.y = Math.PI / 2; cratch.position.set(cx + cL / 2 + 0.42, cy0, 0); g.add(cratch);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.035, 0.035), materials.boatRed);
    ridge.position.set(cx + cL / 2 + 0.22, cy0 + 0.35, 0); ridge.rotation.z = -0.03; g.add(ridge);
    // chimney, roof pots, tiller, rudder, fenders
    const chim = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.24, 14), materials.timber);
    chim.position.set(cx + cL / 2 - 0.35, cy0 + cH + 0.14, 0.1); g.add(chim);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 14), materials.brass);
    band.position.set(cx + cL / 2 - 0.35, cy0 + cH + 0.24, 0.1); g.add(band);
    const potMat = new THREE.MeshStandardMaterial({ color: "#c46a3a", roughness: 0.8 }); potMat.name = "pot";
    const flMat = new THREE.MeshStandardMaterial({ color: "#f2c230", roughness: 0.7 }); flMat.name = "flowers";
    for (const [px, pz, fc] of [[cx - 0.4, -0.18, flMat], [cx + 0.1, -0.2, materials.boatRed], [cx - 0.95, 0.15, flMat]]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.1, 12), potMat);
      pot.position.set(px, cy0 + cH + 0.1, pz); g.add(pot);
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 0), materials.tree); leaf.position.set(px, cy0 + cH + 0.19, pz);
      leaf.geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Array(leaf.geometry.attributes.position.count * 3).fill(0).map((_, i) => [0.25, 0.6, 0.2][i % 3]), 3));
      g.add(leaf);
      const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), fc); fl.position.set(px + 0.03, cy0 + cH + 0.25, pz + 0.02); g.add(fl);
    }
    const tiller = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.62, 8), materials.brass);
    tiller.position.set(-Lh - 0.05, 0.42, 0); tiller.rotation.z = 1.15; g.add(tiller);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 8), materials.timber);
    post.position.set(-Lh + 0.06, 0.3, 0); g.add(post);
    const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.035), materials.hull);
    rudder.position.set(-Lh - 0.12, -0.04, 0); g.add(rudder);
    const fMat = new THREE.MeshStandardMaterial({ color: "#8a6a44", roughness: 0.95 }); fMat.name = "fender";
    const f1 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), fMat); f1.position.set(Lh + 0.04, 0.05, 0); f1.scale.set(1, 0.8, 1.2); g.add(f1);
    const f2 = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), fMat); f2.position.set(-Lh - 0.03, -0.02, 0); f2.scale.set(0.8, 0.8, 1.6); g.add(f2);
    shadow(g);
    g.userData = {
      /** update(pose) — pose from plan.boat(t) */
      set(p) { g.position.set(p.x, p.y, 0); g.rotation.set(p.roll, 0, p.pitch); },
    };
    return g;
  }

  // ---------------------------------------------------------------- scenery: cottage, trees
  function cottage(at = [7.0, -4.3]) {
    const g = new THREE.Group(); g.name = "cottage";
    const [x, z] = at, y = terrainHeight(x, z) - 0.05;
    const w = 2.4, d = 1.5, h = 1.35;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat); body.position.set(0, h / 2, 0); g.add(body);
    const tri = new THREE.Shape(); tri.moveTo(-d / 2 - 0.12, 0); tri.lineTo(d / 2 + 0.12, 0); tri.lineTo(0, 0.75); tri.closePath();
    const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: w + 0.24, bevelEnabled: false }), materials.roof);
    roof.rotation.y = Math.PI / 2; roof.position.set(-w / 2 - 0.12, h, 0); g.add(roof);
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.6, 0.28), brickMat); chim.position.set(w * 0.32, h + 0.65, 0); g.add(chim);
    const win = new THREE.MeshStandardMaterial({ color: "#1f2a33", roughness: 0.2 }); win.name = "window";
    for (const wx of [-0.7, 0.75]) {
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.04), materials.white); fr.position.set(wx, h * 0.55, d / 2 + 0.01); g.add(fr);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.05), win); gl.position.set(wx, h * 0.55, d / 2 + 0.015); g.add(gl);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.72, 0.05), materials.boatRoof); door.position.set(0.02, 0.36, d / 2 + 0.01); g.add(door);
    g.position.set(x, y, z);
    return shadow(g);
  }
  function trees() {
    const T = spec.trees, r = rng(T.seed);
    const pts = [];
    let guard = 0;
    while (pts.length < T.count && guard++ < 4000) {
      const far = r.next() < 0.78;
      const x = r.range(-32, 32), z = far ? -r.range(3.2, 20) : r.range(6.5, 20);
      if (far && Math.abs(x - 7) < 2.6 && z > -6.5) continue;          // the cottage
      if (!far && x > -12 && x < 12 && z < 12) continue;                  // keep the camera side open
      if (pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.6)) continue;
      pts.push([x, z, r.range(0.75, 1.35), r.next()]);
    }
    const crownGeo = new THREE.IcosahedronGeometry(0.75, 1);
    const cols = [];
    const c1 = new THREE.Color(P.tree), c2 = new THREE.Color(P.treeDark), c3 = new THREE.Color(P.grassLight);
    for (let i = 0; i < crownGeo.attributes.position.count; i++) {
      const y = crownGeo.attributes.position.getY(i), h = hash01(i, 31);
      const c = c2.clone().lerp(c1, clamp(0.45 + y * 0.6 + (h - 0.5) * 0.3)).lerp(c3, y > 0.4 ? 0.2 : 0);
      cols.push(c.r, c.g, c.b);
    }
    crownGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    const crowns = new THREE.InstancedMesh(crownGeo, materials.tree, pts.length * 2);
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.12, 1, 8), materials.trunk, pts.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3();
    pts.forEach(([x, z, s, k], i) => {
      const y = terrainHeight(x, z);
      M.compose(V.set(x, y + 0.5 * s, z), Q.identity(), S.set(s, s, s)); trunks.setMatrixAt(i, M);
      Q.setFromEuler(new THREE.Euler(0, k * 6.28, 0));
      M.compose(V.set(x, y + 1.35 * s, z), Q, S.set(s * 1.05, s * 1.25, s * 1.05)); crowns.setMatrixAt(i * 2, M);
      M.compose(V.set(x + 0.3 * s, y + 1.95 * s, z - 0.1 * s), Q, S.set(s * 0.7, s * 0.8, s * 0.7)); crowns.setMatrixAt(i * 2 + 1, M);
    });
    crowns.instanceMatrix.needsUpdate = true; trunks.instanceMatrix.needsUpdate = true;
    crowns.castShadow = trunks.castShadow = true; crowns.receiveShadow = true;
    const g = new THREE.Group(); g.name = "trees"; g.add(crowns, trunks);
    return g;
  }

  function hedges() {
    const r = rng(spec.trees.seed + 7), pts = [];
    const lines = [
      { z: (x) => -3.1 - 0.15 * Math.sin(x * 0.3), x0: -32, x1: 32, skip: [4.2, 9.8] },
      { z: (x) => -9.5 + 1.2 * Math.sin(x * 0.12), x0: -32, x1: 32 },
      { z: (x) => 6.8 + 0.3 * Math.sin(x * 0.2), x0: -32, x1: 32 },
    ];
    for (const L of lines) for (let x = L.x0; x < L.x1; x += 0.42) {
      if (L.skip && x > L.skip[0] && x < L.skip[1]) continue;
      pts.push([x + r.range(-0.08, 0.08), L.z(x) + r.range(-0.1, 0.1), r.range(0.36, 0.5)]);
    }
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const cols = [], c1 = new THREE.Color(P.treeDark), c2 = new THREE.Color(P.tree);
    for (let i = 0; i < geo.attributes.position.count; i++) { const c = c1.clone().lerp(c2, clamp(0.4 + geo.attributes.position.getY(i) * 0.5 + (hash01(i, 77) - 0.5) * 0.3)); cols.push(c.r, c.g, c.b); }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    const im = new THREE.InstancedMesh(geo, materials.tree, pts.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3();
    pts.forEach(([x, z, s], i) => { M.compose(V.set(x, terrainHeight(x, z) + s * 0.55, z), Q, S.set(s * 1.25, s, s)); im.setMatrixAt(i, M); });
    im.instanceMatrix.needsUpdate = true; im.castShadow = true; im.receiveShadow = true; im.name = "hedges";
    return im;
  }

  /** the whole set: walls, terrain, furniture, gates, water, jets, boat, cottage, trees. update(t, plan) drives it all. */
  function canalLock(plan) {
    const g = new THREE.Group(); g.name = "canalLock";
    g.add(wallSide(1), wallSide(-1), terrainSide(1), terrainSide(-1), lockFurniture(), cottage(), trees(), hedges());
    const lower = gatePair(LOCK.x0, LOCK.floor);
    const upper = gatePair(LOCK.x1, LOCK.cill, { paddles: true });
    const wat = water(), jet = jets(), boat = narrowboat();
    g.add(lower, upper, wat, jet, boat);
    g.userData = {
      lower, upper, water: wat, jets: jet, boat,
      update(t) {
        lower.userData.set(plan.lowerGate(t), 0);
        upper.userData.set(plan.upperGate(t), plan.paddleAt(t));
        wat.userData.update(t, plan);
        jet.userData.update(t, plan);
        const pose = plan.boat(t);
        boat.userData.set(pose);
        return pose;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 cross-fade */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => { mx.font = `${Q.weight} ${fontPx}px ${Q.font}`; const w = mx.measureText(s).width, avail = Q.w - 120; return w > avail ? Math.floor((fontPx * avail) / w) : fontPx; };
    const mesh = screenCanvas(stage, Wp, Hp, (x, Wc, Hc, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(10,25,15,0.35)"; x.beginPath(); x.roundRect(ox + 5, oy + 9, pw, ph, 20); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 20); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 18); x.stroke();
      // accent: two little steps (the lock) in red and cream at the left
      x.fillStyle = Q.red; x.fillRect(ox + 26, oy + ph * 0.58, 26, ph * 0.2);
      x.fillStyle = Q.edge; x.fillRect(ox + 52, oy + ph * 0.34, 26, ph * 0.44);
      const tx = ox + 100;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 6, pw - (tx - ox) - 8, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const slide = ph * 0.55;
      const line = (s, size, dy, a) => { x.globalAlpha = a; x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * slide, 1 - st.e);
      if (st.b) line(st.b, st.sb, (1 - st.e) * slide, st.e);
      x.globalAlpha = 1;
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x - 6, Q.y - 6);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutCubic(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, sa: sizeFor(Lb.a), sb: b ? sizeFor(b) : 0 });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { canalLock, narrowboat, gatePair, water, jets, caption, cottage, trees };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: levels, motion: levels, helpers: { terrainHeight, jetOriginX },
  };
}
