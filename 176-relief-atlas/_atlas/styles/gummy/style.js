// styles/gummy/style.js — "Gummy" (style contract, kit-api §3).
//
// Jelly sweets are opaque meshes with one custom shader (JELLY_FS): a deep saturated core, lighter glowing rims, inner
// glow from the key light, marble bounce underneath, a back-light transmission lobe weighted by an approximate thickness
// (thick where the surface faces the viewer, thin at the rims), a key highlight + window-softbox reflection that go from
// sharp (wet syrup) to broad (set sheen), and a frost haze. Squash and stretch is the mesh MATRIX (translate · shear ·
// yaw · scale), so the shadow pass and normals stay right. Under each sweet a decal shader draws a coloured soft shadow
// with a bright caustic and, when back-lit, a coloured light spill on the marble toward the camera.
// Nothing animates itself: each prop's userData.update(t) reads the plan (wobble.js) for t.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, paintPixels, canvasTexture } from "../../kit/textures.js";
import { fbm2 } from "../../kit/noise.js";
import { strokeOutline } from "../../kit/pathmath.js";
import { GLSL_SAFE } from "../../kit/materials.js";
import { clamp, ease } from "../../kit/time.js";
import * as wobble from "./wobble.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ shapes (metres)
export const STAR = { ro: 0.045, ri: 0.026, points: 5, depth: 0.02, bevel: 0.008, bevelSize: 0.007 };
export const RINGG = { R: 0.033, tube: 0.016 };
export const DOME = { R: 0.047, h: 0.042 };
export const WORM = { r: 0.015, len: 0.112, amp: 0.02 };
const starR = (a, grow = 0) => {
  const k = 0.5 + 0.5 * Math.cos(a * STAR.points);
  return STAR.ri + (STAR.ro - STAR.ri) * Math.pow(k, 1.35) + grow;
};
/** wormPath() -> centreline points [x, z] (local) */
export function wormPath(n = 24) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const u = k / n;
    pts.push([-WORM.len / 2 + WORM.len * u, WORM.amp * Math.sin(u * Math.PI * 2 * 0.95 - 0.3)]);
  }
  return pts;
}
/** footprint(kind, margin) -> closed outline [x, z] (local, before yaw) */
export function footprint(kind, m = 0) {
  const out = [];
  if (kind === "star") {
    for (let k = 0; k < 120; k++) { const a = (k / 120) * Math.PI * 2; const r = starR(a, STAR.bevelSize + m); out.push([r * Math.sin(a), r * Math.cos(a)]); }
  } else if (kind === "ring" || kind === "dome") {
    const r = kind === "ring" ? RINGG.R + RINGG.tube + m : DOME.R + m;
    for (let k = 0; k < 64; k++) { const a = (k / 64) * Math.PI * 2; out.push([r * Math.cos(a), r * Math.sin(a)]); }
  } else {
    return strokeOutline(wormPath(24).map(([x, z]) => [x, z, 0]), WORM.r + m, { cap: 10 }).map((p) => [p[0], p[1]]);
  }
  return out;
}

function starGeometry() {
  const sh = new THREE.Shape();
  const n = 160;
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2, r = starR(a);
    const x = r * Math.sin(a), y = r * Math.cos(a);
    if (k === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: STAR.depth, bevelEnabled: true, bevelThickness: STAR.bevel, bevelSize: STAR.bevelSize, bevelSegments: 6, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, STAR.bevel, 0);
  g.deleteAttribute("uv"); g.deleteAttribute("normal");
  const m = mergeVertices(g, 1e-5);
  m.computeVertexNormals();
  const uv = new Float32Array(m.attributes.position.count * 2).fill(0.5);
  m.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return m;
}
function ringGeometry() {
  const g = new THREE.TorusGeometry(RINGG.R, RINGG.tube, 28, 72);
  g.rotateX(Math.PI / 2);
  g.translate(0, RINGG.tube, 0);
  return g;
}
function domeGeometry() {
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(DOME.R * 0.92, 0), new THREE.Vector2(DOME.R * 0.985, 0.0025)];
  const n = 28;
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(DOME.R * Math.cos(a) ** 0.85, 1e-4), 0.006 + (DOME.h - 0.006) * Math.sin(a) ** 1.0));
  }
  pts[pts.length - 1].x = 0;
  const g = new THREE.LatheGeometry(pts, 72);
  g.computeVertexNormals();
  return g;
}
function wormGeometry() {
  const path = wormPath(32).map(([x, z]) => new THREE.Vector3(x, WORM.r, z));
  const curve = new THREE.CatmullRomCurve3(path);
  const tube = new THREE.TubeGeometry(curve, 96, WORM.r, 20, false);
  const cap = (p, u) => {
    const s = new THREE.SphereGeometry(WORM.r, 20, 12);
    s.translate(p.x, p.y, p.z);
    const uv = s.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u, uv.getY(k));
    return s;
  };
  const g = mergeGeometries([tube.toNonIndexed(), cap(path[0], 0).toNonIndexed(), cap(path[path.length - 1], 1).toNonIndexed()]);
  return g;
}

// ------------------------------------------------------------------------------------------------ GLSL
const JELLY_VS = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vN = normalize(transpose(inverse(mat3(modelMatrix))) * normal);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const JELLY_FS = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
uniform vec3 uCol, uCol2, uKey, uKeyCol, uBackPos, uBackCol, uWin, uFrost;
uniform float uTwo, uRough, uHaze, uLit, uKeyLvl;
uniform vec4 uJ;    // core, rim, inner, bounce
uniform vec4 uJ2;   // sigma, backGlow, backPow, sheen
uniform vec4 uSp;   // wet exp, wet str, set exp, set str
uniform vec4 uWinR; // az, el, half-w, half-h
uniform vec4 uWL;   // wet level, set level, F0, fresnel strength
${GLSL_SAFE}
void main() {
  vec3 V = safeNorm(cameraPosition - vW);
  vec3 N = safeNorm(vN);
  if (dot(N, V) < 0.0) N = -N;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  vec3 col = mix(uCol, uCol2, uTwo * smoothstep(0.38, 0.62, vUv.x));
  float thin = safePow(1.0 - ndv, 1.2);                       // 0 facing (thick), 1 at the rims (thin)
  vec3 deep = col * col * uJ.x + col * 0.03;                  // thick middle: darker and more saturated
  float diff = clamp(dot(N, uKey) * 0.5 + 0.5, 0.0, 1.0);
  vec3 body = mix(deep, col * uJ.y, thin) * (0.5 + 0.6 * diff) * uKeyLvl;
  // key light that entered the jelly scatters and leaves on the far / lower side (translucency)
  float away = clamp(dot(N, -uKey) * 0.5 + 0.5, 0.0, 1.0);
  body += col * uJ.z * (0.35 * thin + 0.65 * away * away) * uKeyLvl;
  body += col * uJ.w * clamp(-N.y * 0.7 + 0.3, 0.0, 1.0) * (0.4 + 0.6 * uKeyLvl);
  // back light: forward-scatter lobe along the view, weighted by thinness
  vec3 Bd = safeNorm(uBackPos - vW);
  float lobe = safePow(clamp(dot(V, -Bd), 0.0, 1.0), uJ2.z);
  float wrapB = clamp(dot(-N, Bd) * 0.5 + 0.5, 0.0, 1.0);
  float T = exp(-uJ2.x * (1.0 - thin));
  vec3 colB = col * (0.85 + 0.15 * sqrt(col));                 // stays saturated (no white-out)
  vec3 back = colB * uBackCol * uLit * uJ2.y * (0.35 + 0.65 * lobe) * (0.45 + 0.55 * wrapB) * (0.5 + 0.9 * T);
  // highlights: key + window softbox (sharp when wet, broad when set)
  vec3 H = safeNorm(uKey + V);
  float ex = mix(uSp.x, uSp.z, uRough), st = mix(uSp.y, uSp.w, uRough);
  vec3 spec = uKeyCol * st * safePow(max(dot(N, H), 0.0), ex) * uKeyLvl;
  vec3 R = reflect(-V, N);
  float fr = uWL.z + (1.0 - uWL.z) * safePow(1.0 - ndv, 5.0);
  vec3 env = mix(col * 0.5 + 0.25, vec3(1.0, 0.99, 0.97), smoothstep(-0.1, 0.7, R.y));
  float az = atan(R.x, R.z);
  float da = abs(mod(az - uWinR.x + 3.14159265, 6.2831853) - 3.14159265);
  float soft = mix(0.04, 0.3, uRough);
  float wm = (1.0 - smoothstep(uWinR.z - soft, uWinR.z + soft, da)) * (1.0 - smoothstep(uWinR.w - soft, uWinR.w + soft, abs(asin(clamp(R.y, -1.0, 1.0)) - uWinR.y)));
  vec3 refl = env * fr * uWL.w + uWin * wm * mix(uWL.x, uWL.y, uRough) * (0.05 + fr) * uKeyLvl;
  vec3 sheen = vec3(1.0) * uJ2.w * uRough * safePow(1.0 - ndv, 2.0) * uKeyLvl;
  vec3 c = body + back + spec + refl + sheen;
  c = mix(c, uFrost * 1.1, clamp(uHaze, 0.0, 1.0) * 0.4);
  gl_FragColor = vec4(c, 1.0);
}`;

const DECAL_VS = /* glsl */ `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const DECAL_FS = /* glsl */ `
varying vec3 vW;
uniform vec3 uCol, uShadow;
uniform vec2 uC, uOff, uSpread;
uniform float uR, uOp, uCaus, uLit, uSpill, uKeyLvl;
void main() {
  vec2 q = vW.xz - uC;
  vec2 qs = (q - uOff) / (uR * uSpread);
  float sh = 1.0 - smoothstep(0.45, 1.12, length(qs));
  vec2 qc = (q - uOff * 1.5) / (uR * uSpread * 0.55);
  float caus = exp(-dot(qc, qc) * 2.2);
  vec2 qb = vec2(q.x / (uR * 1.35), (q.y - uR * 1.7) / (uR * 2.4));
  float spill = exp(-dot(qb, qb) * 1.4);
  float a = sh * uOp * uKeyLvl;
  vec3 rgb = uShadow * a + uCol * (caus * uCaus * sh * uKeyLvl + spill * uLit * uSpill);
  gl_FragColor = vec4(rgb, a);
}`;

const GLOW_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GLOW_FS = /* glsl */ `
varying vec2 vUv;
uniform vec3 uCol; uniform float uLevel;
void main() {
  vec2 q = (vUv - 0.5) * 2.0;
  float r2 = dot(q, q);
  float g = exp(-r2 * 3.0) * 0.8 + exp(-r2 * 14.0) * 1.4;
  gl_FragColor = vec4(uCol * g * uLevel * (1.0 - smoothstep(0.85, 1.0, sqrt(r2))), 1.0);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, J = spec.jelly;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const keyLight = lights.key;
  const keyBase = keyLight?.intensity ?? 1;
  const skyBase = lights.sky?.intensity ?? 1;
  const fillBase = lights.fill?.intensity ?? 1;
  const envBase = stage.scene.environmentIntensity ?? 1;

  // ---------------------------------------------------------------- the set: marble slab + pale backsplash
  function set() {
    const M = spec.marble;
    const g = new THREE.Group(); g.name = "set";
    const W = 2.4, D = 1.6, px = [M.texPx, Math.round((M.texPx * D) / W)];
    const vein = new THREE.Color(P.vein), base = new THREE.Color(P.marble);
    const canvas = paintPixels(px, (u, v) => {
      const x = u * W * 2.2, y = v * D * 2.2;
      const n = fbm2(x * 1.3, y * 1.3, { seed: M.seed, octaves: 5 });
      const n2 = fbm2(x * 3.1 + 7, y * 3.1, { seed: M.seed + 9, octaves: 4 });
      const s1 = Math.abs(Math.sin((x * 0.9 + y * 0.45 + n * 3.4) * Math.PI));
      const s2 = Math.abs(Math.sin((x * 0.35 - y * 1.1 + n2 * 2.6) * Math.PI * 1.3));
      const l1 = 1 - Math.min(1, s1 / M.veinWidth), l2 = 1 - Math.min(1, s2 / (M.veinWidth * 0.6));
      const line = Math.max(l1 * l1, 0.55 * l2 * l2);
      const cloud = 0.035 * (n2 - 0.5);
      const k = M.veinDark * line;
      return [base.r * (1 - k) + vein.r * k + cloud, base.g * (1 - k) + vein.g * k + cloud, base.b * (1 - k) + vein.b * k + cloud];
    });
    const tex = canvasTexture(canvas, { srgb: true });
    const mm = materials.marble.clone(); mm.map = tex; mm.name = "marbleTop";
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mm);
    slab.rotation.x = -Math.PI / 2; slab.receiveShadow = true; slab.name = "marble";
    g.add(slab);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(W, spec.wall.h), materials.wall);
    wall.position.set(0, spec.wall.h / 2 - 0.01, -D / 2); wall.receiveShadow = true; wall.name = "backsplash";
    g.add(wall);
    g.userData = { slab, wall };
    return g;
  }

  // ---------------------------------------------------------------- the mould: a silicone frame with shaped through-holes
  function mould(plan) {
    const Mo = wobble.MOULD, bt = 0.004;
    const sh = new THREE.Shape();
    const w = Mo.w / 2, d = Mo.d / 2, r = 0.04;
    sh.moveTo(-w + r, -d); sh.lineTo(w - r, -d); sh.quadraticCurveTo(w, -d, w, -d + r); sh.lineTo(w, d - r);
    sh.quadraticCurveTo(w, d, w - r, d); sh.lineTo(-w + r, d); sh.quadraticCurveTo(-w, d, -w, d - r); sh.lineTo(-w, -d + r);
    sh.quadraticCurveTo(-w, -d, -w + r, -d);
    for (const s of plan.sweets) {
      const fp = footprint(s.kind, 0.008);
      const c = Math.cos(s.yaw), si = Math.sin(s.yaw);
      const pts = fp.map(([x, z]) => {
        const wx = s.x + x * c + z * si, wz = s.z - x * si + z * c;
        return new THREE.Vector2(wx, -wz);
      });
      sh.holes.push(new THREE.Path(pts));
    }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: Mo.h - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bt, bevelSegments: 3, curveSegments: 6 });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, bt, 0);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, materials.mould);
    m.castShadow = true; m.receiveShadow = true; m.name = "mould";
    const g = new THREE.Group(); g.name = "mouldPivot";
    m.position.y = -Mo.h / 2; // pivot at its middle (it flips about x)
    g.add(m);
    g.userData = {
      mesh: m,
      update(t) {
        const p = plan.mouldAt(t);
        g.visible = p.on;
        g.position.set(0, Mo.h / 2 + p.y, p.z);
        g.rotation.set(p.rx, 0, 0);
        m.castShadow = p.y < 0.12;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the sweets (+ streams + decals)
  const GEO = { star: starGeometry(), ring: ringGeometry(), dome: domeGeometry(), worm: wormGeometry() };
  const RADIUS = { star: STAR.ro + STAR.bevelSize, ring: RINGG.R + RINGG.tube, dome: DOME.R, worm: WORM.len / 2 + WORM.r * 0.4 };
  function jellyMaterial(hex, hex2 = null) {
    const L = J.window;
    const U = {
      uCol: { value: lin(hex) }, uCol2: { value: lin(hex2 ?? hex) }, uTwo: { value: hex2 ? 1 : 0 },
      uKey: { value: new THREE.Vector3(...(spec.lights.find((l) => l.id === "key")?.position ?? [0, 1, 0])).normalize() },
      uKeyCol: { value: lin("#fff4e6") }, uKeyLvl: { value: 1 },
      uBackPos: { value: new THREE.Vector3(0, 0.05, -0.4) }, uBackCol: { value: lin(spec.backlight.color) },
      uWin: { value: lin(L.color) }, uFrost: { value: lin(J.frost) },
      uRough: { value: 0 }, uHaze: { value: 0 }, uLit: { value: 0 },
      uJ: { value: new THREE.Vector4(J.core, J.rim, J.inner, J.bounce) },
      uJ2: { value: new THREE.Vector4(J.sigma, J.backGlow, J.backPow, J.sheen) },
      uSp: { value: new THREE.Vector4(J.wetSpec[0], J.wetSpec[1], J.setSpec[0], J.setSpec[1]) },
      uWinR: { value: new THREE.Vector4(L.az, L.el, L.w, L.h) },
      uWL: { value: new THREE.Vector4(L.wet, L.set, J.fresnel[0], J.fresnel[1]) },
    };
    const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: JELLY_VS, fragmentShader: JELLY_FS, side: THREE.DoubleSide });
    m.name = "jelly";
    return m;
  }
  function sweets(plan) {
    const g = new THREE.Group(); g.name = "sweets";
    const cylGeo = new THREE.CylinderGeometry(0.0042, 0.0055, 1, 16, 1, false); cylGeo.translate(0, 0.5, 0);
    const decalGeo = new THREE.PlaneGeometry(0.36, 0.42); decalGeo.rotateX(-Math.PI / 2); decalGeo.translate(0, 0, 0.05);
    const items = plan.sweets.map((s) => {
      const hex = P.sweets[s.color];
      const hex2 = s.kind === "worm" ? P.sweets[(s.color + 2) % 6] : null;
      const mat = jellyMaterial(hex, hex2);
      const mesh = new THREE.Mesh(GEO[s.kind], mat);
      mesh.matrixAutoUpdate = false; mesh.name = `sweet${s.i}-${s.kind}`;
      mesh.castShadow = false; mesh.receiveShadow = false;
      g.add(mesh);
      const stream = new THREE.Mesh(cylGeo, mat);
      stream.matrixAutoUpdate = false; stream.name = `stream${s.i}`; stream.visible = false;
      g.add(stream);
      const dU = {
        uCol: { value: lin(hex) }, uShadow: { value: lin(hex).multiplyScalar(0.3).add(lin("#5a5f6a", 0.06)) },
        uC: { value: new THREE.Vector2(s.x, s.z) }, uOff: { value: new THREE.Vector2(...spec.shadow.offset) },
        uSpread: { value: new THREE.Vector2(1, 1) }, uR: { value: RADIUS[s.kind] },
        uOp: { value: spec.shadow.opacity }, uCaus: { value: spec.shadow.caustic }, uLit: { value: 0 }, uSpill: { value: spec.shadow.litSpill }, uKeyLvl: { value: 1 },
      };
      const dm = new THREE.ShaderMaterial({
        uniforms: dU, vertexShader: DECAL_VS, fragmentShader: DECAL_FS, transparent: true, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      dm.name = "jellyShadow";
      const decal = new THREE.Mesh(decalGeo, dm);
      decal.position.set(s.x, 0.0008, s.z); decal.renderOrder = 1; decal.userData.noDepth = true; decal.name = `shadow${s.i}`;
      g.add(decal);
      return { s, mesh, mat, stream, decal, dU };
    });
    const M4 = new THREE.Matrix4(), Ry = new THREE.Matrix4(), Sh = new THREE.Matrix4(), Sc = new THREE.Matrix4();
    const backPos = new THREE.Vector3();
    g.userData = {
      items,
      /** update(t, { backPos }) */
      update(t, o = {}) {
        const kl = plan.keyLevel(t);
        if (o.backPos) backPos.copy(o.backPos);
        for (const it of items) {
          const { s, mesh, mat, stream, dU } = it;
          const f = plan.fillAt(s.i, t);
          const w = plan.wobbleAt(s.i, t);
          const dy = plan.dropAt(s.i, t);
          const shown = f > 0;
          mesh.visible = shown; it.decal.visible = shown;
          let sy, sxz;
          if (f < 1) { sy = Math.max(0.05, f) * w.sy; sxz = 1 / Math.sqrt(Math.max(0.3, w.sy)); }
          else { sy = w.sy; sxz = 1 / Math.sqrt(Math.max(0.3, w.sy)); }
          Ry.makeRotationY(s.yaw);
          Sc.makeScale(sxz, sy, sxz);
          Sh.set(1, w.shx, 0, 0, 0, 1, 0, 0, 0, w.shz, 1, 0, 0, 0, 0, 1);
          M4.makeTranslation(s.x, dy, s.z).multiply(Sh).multiply(Ry).multiply(Sc);
          mesh.matrix.copy(M4);
          mesh.matrixWorldNeedsUpdate = true;
          const U = mat.uniforms;
          U.uRough.value = plan.setAt(s.i, t);
          U.uHaze.value = plan.hazeAt(s.i, t);
          U.uLit.value = plan.litAt(s.i, t);
          U.uKeyLvl.value = kl;
          U.uBackPos.value.copy(backPos);
          // stream
          const st = plan.streamAt(s.i, t);
          stream.visible = !!st;
          if (st) {
            M4.makeTranslation(s.x, st.yBot, s.z).multiply(Sc.makeScale(1, st.yTop - st.yBot, 1));
            stream.matrix.copy(M4); stream.matrixWorldNeedsUpdate = true;
          }
          // decal: wider when squashed, fainter when lifted
          dU.uSpread.value.set(sxz * (1 + 0.5 * Math.abs(w.shx)), sxz * (1 + 0.5 * Math.abs(w.shz)));
          dU.uOff.value.set(spec.shadow.offset[0] + w.shx * s.h * 0.6, spec.shadow.offset[1] + w.shz * s.h * 0.6);
          dU.uOp.value = spec.shadow.opacity * (f < 1 ? 0 : 1) * Math.max(0, 1 - dy / 0.05);
          dU.uCaus.value = spec.shadow.caustic * (f < 1 ? 0 : 1);
          dU.uLit.value = plan.litAt(s.i, t);
          dU.uKeyLvl.value = kl;
        }
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the cold breath (soft puffs)
  function frost(plan) {
    const g = new THREE.Group(); g.name = "frost";
    const tex = canvasTexture(paintPixels(128, (u, v) => {
      const dx = u - 0.5, dy = v - 0.5, r = Math.sqrt(dx * dx + dy * dy) * 2;
      const n = fbm2(u * 6, v * 6, { seed: 41, octaves: 3 });
      const a = Math.max(0, 1 - r) ** 1.6 * (0.55 + 0.9 * n);
      return [a, a, a];
    }));
    const mats = [], meshes = [];
    for (let k = 0; k < plan.puffs.length; k++) {
      const m = new THREE.MeshBasicMaterial({ color: lin(J.frost), alphaMap: tex, transparent: true, depthWrite: false, opacity: 0 });
      m.name = "breath";
      const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
      q.renderOrder = 3; q.userData.noDepth = true; q.visible = false;
      g.add(q); mats.push(m); meshes.push(q);
    }
    const rz = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
    g.userData = {
      update(t, camera) {
        const P2 = plan.puffsAt(t);
        camera.updateWorldMatrix(true, false);
        P2.forEach((p, k) => {
          const q = meshes[k];
          q.visible = p.a > 0.004;
          if (!q.visible) return;
          q.position.set(...p.p);
          q.quaternion.copy(camera.quaternion).multiply(rz.setFromAxisAngle(Z, p.spin));
          q.scale.setScalar(p.s);
          mats[k].opacity = p.a;
        });
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the backlight: a soft light behind the tray
  function backlight(plan) {
    const BL = spec.backlight;
    const g = new THREE.Group(); g.name = "backlight";
    const gm = new THREE.ShaderMaterial({
      uniforms: { uCol: { value: lin(BL.color) }, uLevel: { value: 0 } }, vertexShader: GLOW_VS, fragmentShader: GLOW_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    gm.name = "backGlow";
    const orb = new THREE.Mesh(new THREE.PlaneGeometry(BL.size, BL.size), gm);
    orb.renderOrder = 2; orb.userData.noDepth = true; g.add(orb);
    const wm = gm.clone(); wm.uniforms = THREE.UniformsUtils.clone(gm.uniforms); wm.name = "wallGlow";
    const wallGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.7), wm);
    wallGlow.renderOrder = 2; wallGlow.userData.noDepth = true; g.add(wallGlow);
    const pl = new THREE.PointLight(BL.color, 0, 0, 2); pl.name = "backPoint"; g.add(pl);
    const pos = new THREE.Vector3();
    g.userData = {
      pos,
      update(t, camera) {
        const lv = plan.backLevel(t);
        pos.set(plan.backX(t), 0.06, -0.31);
        orb.position.copy(pos);
        camera.updateWorldMatrix(true, false);
        orb.quaternion.copy(camera.quaternion);
        gm.uniforms.uLevel.value = lv * spec.backlight.orb;
        orb.visible = wallGlow.visible = lv > 0.002;
        wallGlow.position.set(pos.x, 0.2, -0.795);
        wm.uniforms.uLevel.value = lv * BL.wallGlow;
        pl.position.copy(pos); pl.intensity = lv * spec.backlight.point;
        return pos;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the wooden stick
  function stick(plan) {
    const L = 0.19, Wd = 0.019, th = 0.0026, r = Wd / 2;
    const sh = new THREE.Shape();
    sh.moveTo(-r, 0); sh.absarc(0, 0, r, Math.PI, 0, false); sh.lineTo(r, L - r); sh.absarc(0, L - r, r, 0, Math.PI, false); sh.lineTo(-r, 0);
    // the shape's round end sits at y = -r..0; shift so the tip is at the origin
    const geo = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 16 });
    geo.translate(0, r, -th / 2);
    const tex = woodTexture({ size: 256, boards: 1, seed: 144, grainFreq: 30, contrast: 0.35, dark: "#c79a62", mid: "#e2c08d", light: "#f1d9ae", seam: "#c79a62" });
    const sm = materials.stick.clone(); sm.map = tex; sm.name = "lollyStick";
    const m = new THREE.Mesh(geo, sm); m.castShadow = true; m.name = "stick";
    const g = new THREE.Group(); g.name = "stickPivot"; g.add(m);
    const dir = new THREE.Vector3(0.42, 0.86, 0.28).normalize();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.userData = {
      update(t) {
        const s = plan.stickAt(t);
        g.visible = !!s;
        if (s) g.position.set(...s.tip);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- lights that follow the plan
  function setLighting(t, plan) {
    const k = plan.keyLevel(t);
    if (keyLight) keyLight.intensity = keyBase * k;
    if (lights.sky) lights.sky.intensity = skyBase * (0.22 + 0.78 * k);
    if (lights.fill) lights.fill.intensity = fillBase * k;
    stage.scene.environmentIntensity = envBase * (0.2 + 0.8 * k);
    // lights-down for the backlight: bloom reaches further down so the glowing sweets get coloured halos
    const d = clamp((1 - k) / (1 - plan.cfg.back.dim));
    const B0 = spec.post.bloom;
    post?.set?.({ bloom: { threshold: B0.threshold - (B0.threshold - spec.backlight.bloomThreshold) * d, strength: B0.strength + (spec.backlight.bloomStrength - B0.strength) * d } });
  }

  // ---------------------------------------------------------------- overlay caption: fixed bottom plate, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const avail = Q.w - 150;
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(30,10,40,0.28)"; x.beginPath(); x.roundRect(ox + 4, oy + 9, pw, ph, ph / 2); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, ph / 2); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, ph / 2 - 2.5); x.stroke();
      // three jelly drops as the accent
      Q.dots.forEach((c, k) => { x.fillStyle = c; x.beginPath(); x.ellipse(ox + 46 + k * 22, oy + ph / 2 + (k === 1 ? -4 : 3), 9, 11, 0, 0, Math.PI * 2); x.fill(); });
      const cx = ox + pw / 2 + 40;
      x.save(); x.beginPath(); x.rect(ox + 110, oy + 8, pw - 130, ph - 16); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      const roll = ph * 0.9;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, cx, oy + ph / 2 + size * 0.04 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * roll);
      if (st.b) line(st.b, st.sb, (1 - st.e) * roll);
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

  const props = { set, mould, sweets, frost, backlight, stick, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    helpers: { setLighting, footprint, wormPath }, plan: wobble, motion: wobble,
  };
}
