// styles/vinyl-groove/style.js — "Vinyl Groove" (style contract, kit-api §3).
//
// The groove is REAL geometry: one V-section strip swept along the whole spiral (groove.js gives the centre line at
// every unwrapped angle phi), 8 vertices per row (flat lands up, two walls), built once and turned with the disc.
// The vinyl is one ShaderMaterial: gloss reflection of a procedural studio (softbox + strip), an anisotropic
// highlight streak (sharp along the groove direction, broad across it) with a diffraction rainbow, a pale scatter
// that grows with loudness (loud bands), a warm shimmer that can run along the spiral, a cyan glow on a stretch of
// the centre line, and a fake shadow of the arm. Nothing here animates itself: props expose userData.update(t)-style
// hooks the scene calls with values read from the plan.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { canvasTexture, makeCanvas } from "../../kit/textures.js";
import { liveTube } from "../../kit/paths.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { GLSL_SAFE } from "../../kit/materials.js";
import { clamp, ease, TAU } from "../../kit/time.js";
import * as groove from "./groove.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const G = groove.G;
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const v3 = (a) => new THREE.Vector3(...a).normalize();

// ------------------------------------------------------------------------------------------------ GLSL
const VINYL_VS = /* glsl */ `
attribute float aEnv; attribute float aPhi; attribute float aWall; attribute vec3 aTan;
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying float vEnv; varying float vPhi; varying float vWall;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vT = normalize(mat3(modelMatrix) * aTan);
  vEnv = aEnv; vPhi = aPhi; vWall = aWall;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const VINYL_FS = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying float vEnv; varying float vPhi; varying float vWall;
uniform vec3 uBase, uTop, uWall, uFloor, uBoxDir, uStripDir, uKeyDir, uKeyCol, uShimCol, uGlowCol;
uniform vec4 uBox;     // level, size, strip level, strip size
uniform vec4 uStreak;  // width, level, rainbow width, rainbow level
uniform vec4 uMisc;    // f0, loud scatter, rainbow scale, shimmer level
uniform vec3 uWallL;   // diffuse, spec, power
uniform vec4 uShim;    // head phi, head width, tail length, on (0..1)
uniform vec4 uGlow;    // phi0, phi1, level, edge softness (rad)
uniform vec4 uArm;     // shadow segment A.xz, B.xz
uniform vec2 uArmW;    // width, strength
uniform vec2 uTip;     // cartridge shadow centre xz
${GLSL_SAFE}
vec3 spectrum(float x) {          // x 0..1 -> violet..red, smooth
  vec3 c = vec3(
    smoothstep(0.45, 0.75, x) + 0.35 * (1.0 - smoothstep(0.0, 0.18, x)),
    smoothstep(0.15, 0.45, x) * (1.0 - smoothstep(0.62, 0.86, x)),
    1.0 - smoothstep(0.3, 0.55, x));
  return c;
}
vec3 envColor(vec3 R) {
  float up = R.y;
  vec3 c = mix(uFloor, uWall, smoothstep(-0.25, 0.08, up));
  c = mix(c, uTop, smoothstep(0.35, 0.95, up));
  float b = smoothstep(1.0 - uBox.y, 1.0, dot(R, uBoxDir));
  float s = smoothstep(1.0 - uBox.w, 1.0, dot(R, uStripDir));
  return c + vec3(1.0, 0.97, 0.92) * (b * uBox.x + s * uBox.z);
}
float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  if (dot(N, V) < 0.0) N = -N;
  vec3 T = normalize(vT - N * dot(vT, N));
  vec3 Bh = normalize(cross(N, T));
  float NdV = clamp(dot(N, V), 0.0, 1.0);
  float F = uMisc.x + (1.0 - uMisc.x) * safePow(1.0 - NdV, 5.0);
  vec3 R = reflect(-V, N);
  // gloss reflection of the studio (blurred a little on the walls where the micro-surface is rougher)
  vec3 refl = envColor(R) * F;
  // key light: a dull diffuse + the anisotropic streak (sharp along the groove direction, broad across it)
  vec3 L = normalize(uKeyDir);
  vec3 H = normalize(L + V);
  float NdL = clamp(dot(N, L), 0.0, 1.0);
  float along = dot(H, T);
  float across = dot(H, Bh);
  float lobe = smoothstep(0.0, 0.5, dot(N, H));
  float sw = uStreak.x * (1.0 + 1.6 * vEnv);
  float streak = exp(-(along * along) / (sw * sw)) * lobe;
  float rw = uStreak.z;
  float rb = exp(-(along * along) / (rw * rw)) * lobe;
  // hue follows the grating geometry: across-groove tilt plus the groove's local swing (along), so colours run along the snake
  float lam = clamp(0.5 + uMisc.z * 0.001 * (dot(L, Bh) + dot(V, Bh)) + 3.2 * along, 0.0, 1.0);
  vec3 rainbow = spectrum(lam) * rb * uStreak.w * (0.55 + 0.45 * vWall);
  // loud passages scatter light: a pale sheen that grows with loudness
  float scatter = uMisc.y * vEnv * (0.35 + 0.65 * NdL);
  // walls (where the sound lives) catch the key light; lands stay gloss black with sharp reflections
  float spec = safePow(clamp(dot(N, H), 0.0, 1.0), uWallL.z);
  float wallLit = uWallL.x * NdL * vWall;
  vec3 col = uBase * (0.3 + 0.7 * NdL) + refl
    + uKeyCol * (wallLit + spec * uWallL.y * (0.35 + 0.65 * vWall))
    + uKeyCol * (streak * uStreak.y * (0.5 + 0.5 * vWall))
    + rainbow * uKeyCol * (0.4 + 0.6 * vWall)
    + vec3(scatter);
  // arm shadow (key light projected onto the record plane)
  float d = segDist(vW.xz, uArm.xy, uArm.zw);
  float dc = length(vW.xz - uTip);
  float sh = max(1.0 - smoothstep(uArmW.x * 0.35, uArmW.x, d), 1.0 - smoothstep(uArmW.x * 0.6, uArmW.x * 1.7, dc));
  col *= 1.0 - uArmW.y * sh;
  // shimmer running along the spiral (warm), and a cyan glow on a stretch of the centre line
  float dh = uShim.x - vPhi;
  float sm = dh > 0.0 ? exp(-dh / uShim.z) : exp(-(dh * dh) / (uShim.y * uShim.y));
  col += uShimCol * (uShim.w * uMisc.w * sm * (0.35 + 0.65 * vWall));
  float g = smoothstep(uGlow.x - uGlow.w, uGlow.x, vPhi) * (1.0 - smoothstep(uGlow.y, uGlow.y + uGlow.w, vPhi));
  col += uGlowCol * (uGlow.z * g * vWall);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// flat vinyl (lead-in ring, run-out area): same shading, no grooves (constant env 0, wall 0, tangent = circle)
// handled by the same material with aEnv = 0, aWall = 0 and a circular aTan.

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const P = spec.palette;
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const VS = spec.vinyl;

  // ---------------------------------------------------------------- the vinyl material
  const keyLight = spec.lights.find((l) => l.id === "key");
  const keyDir = v3(keyLight.position);
  const vinylMat = new THREE.ShaderMaterial({
    vertexShader: VINYL_VS,
    fragmentShader: VINYL_FS,
    side: THREE.DoubleSide,
    uniforms: {
      uBase: { value: lin(VS.base) },
      uTop: { value: lin(VS.envTop) }, uWall: { value: lin(VS.envWall) }, uFloor: { value: lin(VS.envFloor) },
      uBoxDir: { value: v3(VS.softbox.dir) }, uStripDir: { value: v3(VS.strip.dir) },
      uKeyDir: { value: keyDir }, uKeyCol: { value: lin(keyLight.color) },
      uShimCol: { value: lin(VS.shimmer.color) }, uGlowCol: { value: lin(VS.glow.color) },
      uBox: { value: new THREE.Vector4(VS.softbox.level, VS.softbox.size, VS.strip.level, VS.strip.size) },
      uStreak: { value: new THREE.Vector4(VS.streak.width, VS.streak.level, VS.rainbow.width, VS.rainbow.level) },
      uMisc: { value: new THREE.Vector4(VS.f0, VS.loud.scatter, VS.rainbow.scale, VS.shimmer.level) },
      uWallL: { value: new THREE.Vector3(VS.wallLight.diffuse, VS.wallLight.spec, VS.wallLight.power) },
      uShim: { value: new THREE.Vector4(-100, VS.shimmer.head, VS.shimmer.tail, 0) },
      uGlow: { value: new THREE.Vector4(-100, -99, 0, 0.25) },
      uArm: { value: new THREE.Vector4(0, 0, 0, 0) },
      uArmW: { value: new THREE.Vector2(VS.armShadow.width, VS.armShadow.strength) },
      uTip: { value: new THREE.Vector2(100, 100) },
    },
  });
  vinylMat.name = "vinyl";

  // ---------------------------------------------------------------- the groove geometry (one strip, whole spiral)
  function grooveGeometry({ step = 0.0035 } = {}) {
    const rows = [];
    let phi = 0;
    while (phi < groove.PHI_END) { rows.push(phi); phi += step / groove.rMean(phi); }
    rows.push(groove.PHI_END);
    const n = rows.length, NV = 8;
    const pos = new Float32Array(n * NV * 3), nor = new Float32Array(n * NV * 3), tan = new Float32Array(n * NV * 3);
    const env = new Float32Array(n * NV), aphi = new Float32Array(n * NV), wall = new Float32Array(n * NV);
    const rOuterLand = G.rOut + G.pitch / 2, rInnerLand = groove.rMean(groove.PHI_END) - G.pitch / 2;
    const y0 = G.y0;
    for (let i = 0; i < n; i++) {
      const f = rows[i];
      const fade = Math.min(1, f / 0.6, (groove.PHI_END - f) / 0.6);
      const kk = fade * fade * (3 - 2 * fade);
      const W = G.W * (0.25 + 0.75 * kk), D = G.D * kk;
      const rc = groove.rCentre(f);
      const midPrev = f < TAU ? rOuterLand : (rc + groove.rCentre(f - TAU)) / 2;
      const midNext = f > groove.PHI_END - TAU ? rInnerLand : (rc + groove.rCentre(f + TAU)) / 2;
      const c = Math.cos(f), s = Math.sin(f);
      const er = [c, 0, -s], et = [-s, 0, -c];
      // groove direction: slope of the centre line against the arc
      const e = 1e-4;
      const m = (groove.rCentre(f + e) - groove.rCentre(f - e)) / (2 * e * rc);
      let tx = et[0] + m * er[0], tz = et[2] + m * er[2];
      const tl = Math.hypot(tx, tz); tx /= tl; tz /= tl;
      // horizontal unit across the groove, pointing outward (perpendicular to the groove direction)
      let hx = tz, hz = -tx;
      if (hx * er[0] + hz * er[2] < 0) { hx = -hx; hz = -hz; }
      const nOut = new THREE.Vector3(-D * hx, W, -D * hz).normalize();  // outer wall faces inward + up
      const nIn = new THREE.Vector3(D * hx, W, D * hz).normalize();
      const P8 = [
        [midPrev, y0, [0, 1, 0], 0], [rc + W, y0, [0, 1, 0], 0],
        [rc + W, y0, nOut.toArray(), 1], [rc, y0 - D, nOut.toArray(), 1],
        [rc, y0 - D, nIn.toArray(), 1], [rc - W, y0, nIn.toArray(), 1],
        [rc - W, y0, [0, 1, 0], 0], [midNext, y0, [0, 1, 0], 0],
      ];
      const ev = groove.envAt(f);
      for (let j = 0; j < NV; j++) {
        const [r, y, nn, wl] = P8[j], k = (i * NV + j) * 3;
        pos[k] = r * c; pos[k + 1] = y; pos[k + 2] = -r * s;
        nor[k] = nn[0]; nor[k + 1] = nn[1]; nor[k + 2] = nn[2];
        tan[k] = tx; tan[k + 1] = 0; tan[k + 2] = tz;
        env[i * NV + j] = ev * kk; aphi[i * NV + j] = f; wall[i * NV + j] = wl;
      }
    }
    const idx = new Uint32Array((n - 1) * 4 * 6);
    let q = 0;
    for (let i = 0; i < n - 1; i++) for (const j of [0, 2, 4, 6]) {
      const a = i * NV + j, b = a + 1, cc = a + NV, d = cc + 1;
      idx[q++] = a; idx[q++] = cc; idx[q++] = b; idx[q++] = b; idx[q++] = cc; idx[q++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("aTan", new THREE.BufferAttribute(tan, 3));
    g.setAttribute("aEnv", new THREE.BufferAttribute(env, 1));
    g.setAttribute("aPhi", new THREE.BufferAttribute(aphi, 1));
    g.setAttribute("aWall", new THREE.BufferAttribute(wall, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  }
  /** a flat vinyl annulus r0..r1 at the record top (lead-in, run-out), with the same attributes */
  function flatRing(r0, r1, seg = 256, phiTag = -1000) {
    const g = new THREE.RingGeometry(r0, r1, seg, 2);
    g.rotateX(-Math.PI / 2);
    g.translate(0, G.y0, 0);
    const n = g.attributes.position.count, p = g.attributes.position.array;
    const tan = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = p[i * 3], z = p[i * 3 + 2], l = Math.hypot(x, z) || 1;
      tan[i * 3] = z / l; tan[i * 3 + 2] = -x / l;
    }
    g.setAttribute("aTan", new THREE.BufferAttribute(tan, 3));
    g.setAttribute("aEnv", new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setAttribute("aPhi", new THREE.BufferAttribute(new Float32Array(n).fill(phiTag), 1));
    g.setAttribute("aWall", new THREE.BufferAttribute(new Float32Array(n), 1));
    return g;
  }

  // ---------------------------------------------------------------- label texture (plain colour, no text)
  function labelTexture() {
    const S = 512, cv = makeCanvas(S, S), x = canvas2d(cv);
    const c = S / 2;
    x.fillStyle = P.label; x.beginPath(); x.arc(c, c, c, 0, TAU); x.fill();
    x.strokeStyle = P.labelDeep; x.lineWidth = 10; x.beginPath(); x.arc(c, c, c * 0.94, 0, TAU); x.stroke();
    x.strokeStyle = P.labelInk; x.lineWidth = 5;
    x.beginPath(); x.arc(c, c, c * 0.86, 0, TAU); x.stroke();
    x.beginPath(); x.arc(c, c, c * 0.3, 0, TAU); x.stroke();
    // a cream band with two short dark bars (so the turn reads) — no text, no marks of any maker
    x.fillStyle = P.labelInk;
    x.beginPath(); x.arc(c, c, c * 0.72, -0.5, 0.5); x.arc(c, c, c * 0.56, 0.5, -0.5, true); x.closePath(); x.fill();
    x.fillStyle = P.labelDeep;
    x.beginPath(); x.arc(c, c, c * 0.72, Math.PI - 0.32, Math.PI + 0.32); x.arc(c, c, c * 0.6, Math.PI + 0.32, Math.PI - 0.32, true); x.closePath(); x.fill();
    return canvasTexture(cv, { srgb: true });
  }

  // ---------------------------------------------------------------- props
  /** the turntable set: floor, plinth, platter; returns a Group */
  function deck() {
    const S = spec.set, g = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), materials.floor);
    floor.rotation.x = -Math.PI / 2; floor.position.y = S.floorY; floor.receiveShadow = true;
    g.add(floor);
    const pl = S.plinth;
    const box = new THREE.Mesh(new RoundedBoxGeometry(pl.x1 - pl.x0, pl.h, pl.z1 - pl.z0, 4, pl.radius), materials.plinth);
    box.position.set((pl.x0 + pl.x1) / 2, -pl.h / 2, (pl.z0 + pl.z1) / 2);
    box.castShadow = box.receiveShadow = true;
    g.add(box);
    // platter: brushed rim with strobe dots, rubber mat top
    const pt = S.platter;
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(pt.r, pt.r, pt.h, 128), materials.platter);
    plat.position.y = 0.002 + pt.h / 2; plat.castShadow = plat.receiveShadow = true;
    g.add(plat);
    const dotGeo = new THREE.BoxGeometry(0.03, 0.025, 0.012);
    const dots = new THREE.InstancedMesh(dotGeo, materials.metalDark, pt.dots);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < pt.dots; i++) {
      const a = (i / pt.dots) * TAU;
      Q.setFromAxisAngle(Y, a + Math.PI / 2);
      M.compose(new THREE.Vector3(Math.cos(a) * (pt.r + 0.003), 0.002 + pt.h * 0.55, -Math.sin(a) * (pt.r + 0.003)), Q, new THREE.Vector3(1, 1, 1));
      dots.setMatrixAt(i, M);
    }
    g.add(dots);
    g.userData.platter = plat; g.userData.dots = dots;
    return g;
  }

  /** the record: groove mesh + flat rings + edge + label + spindle. userData.update({ angle, shimmer, glow, arm }) */
  function record() {
    const g = new THREE.Group();
    const spin = new THREE.Group();
    g.add(spin);
    const grooveMesh = new THREE.Mesh(grooveGeometry(), vinylMat);
    grooveMesh.frustumCulled = false;
    spin.add(grooveMesh);
    const rOuterLand = G.rOut + G.pitch / 2, rInnerLand = groove.rMean(groove.PHI_END) - G.pitch / 2;
    spin.add(new THREE.Mesh(flatRing(rOuterLand, G.rRim, 256), vinylMat));
    spin.add(new THREE.Mesh(flatRing(G.rLabel, rInnerLand, 192), vinylMat));
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(G.rRim, G.rRim, 0.026, 160, 1, true), materials.edge);
    edge.position.y = G.y0 - 0.013; edge.castShadow = true;
    g.add(edge);
    const lab = new THREE.Mesh(new THREE.CircleGeometry(G.rLabel, 96), new THREE.MeshStandardMaterial({ map: labelTexture(), roughness: 0.62, metalness: 0 }));
    lab.rotation.x = -Math.PI / 2; lab.position.y = G.y0 + 0.0015; lab.receiveShadow = true;
    spin.add(lab);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.12, 32), materials.metal);
    spindle.position.y = G.y0 + 0.045; spindle.castShadow = true;
    g.add(spindle);
    const U = vinylMat.uniforms;
    g.userData.spin = spin;
    g.userData.update = ({ angle, shimmer, glow, arm }) => {
      spin.rotation.y = -angle;
      if (shimmer) U.uShim.value.set(shimmer.phi, VS.shimmer.head, VS.shimmer.tail, shimmer.on);
      else U.uShim.value.set(-100, VS.shimmer.head, VS.shimmer.tail, 0);
      if (glow) U.uGlow.value.set(glow.phi0, glow.phi1, glow.level * VS.glow.level, 0.25);
      else U.uGlow.value.set(-100, -99, 0, 0.25);
      if (arm) { U.uArm.value.set(arm.a[0], arm.a[1], arm.b[0], arm.b[1]); U.uTip.value.set(arm.tip[0], arm.tip[1]); }
    };
    return g;
  }

  /** the tonearm. userData.update(N) with N = groove.needleAt(t); returns the arm shadow segment for the vinyl */
  function tonearm() {
    const A = spec.arm, g = new THREE.Group();
    const PV = G.arm.pivot, L = groove.ARM_L;
    const yA = G.y0 + A.height;
    // base + pivot post
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.05, 48), materials.metal);
    base.position.set(PV[0], 0.025, PV[1]); base.castShadow = base.receiveShadow = true;
    g.add(base);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, yA - 0.03, 32), materials.metal);
    post.position.set(PV[0], (yA - 0.03) / 2 + 0.03, PV[1]); post.castShadow = true;
    g.add(post);
    // arm rest
    const rest = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, yA - 0.01, 24), materials.metal);
    rest.position.set(G.arm.rest[0] + 0.05, (yA - 0.01) / 2, G.arm.rest[1] - 0.25); rest.castShadow = true;
    g.add(rest);
    // the swinging part: pivot frame -> local +x points at the tip
    const swing = new THREE.Group();
    swing.position.set(PV[0], yA, PV[1]);
    g.add(swing);
    const gimbal = new THREE.Mesh(new THREE.SphereGeometry(0.085, 32, 16), materials.metal);
    gimbal.castShadow = true; swing.add(gimbal);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(A.tube, A.tube, L - 0.14, 24), materials.metal);
    tube.rotation.z = -Math.PI / 2; tube.position.x = (L - 0.14) / 2; tube.castShadow = true;
    swing.add(tube);
    const cw = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 40), materials.metalDark);
    cw.rotation.z = -Math.PI / 2; cw.position.x = -0.26; cw.castShadow = true;
    swing.add(cw);
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 16), materials.metal);
    stub.rotation.z = -Math.PI / 2; stub.position.x = -0.12; swing.add(stub);
    // headshell + cartridge (body hangs below the arm, front face at the tip)
    const [cl, ch, cwid] = A.cart;
    const shell = new THREE.Mesh(new RoundedBoxGeometry(cl + 0.06, 0.014, cwid + 0.03, 3, 0.006), materials.metal);
    shell.position.set(L - 0.05, 0.0, 0); shell.castShadow = true; swing.add(shell);
    const cart = new THREE.Mesh(new RoundedBoxGeometry(cl, ch, cwid, 3, 0.008), materials.cart);
    const cartBottom = G.y0 + 0.028 - yA; // local y of the cartridge underside
    cart.position.set(L - 0.04 - 0.012, cartBottom + ch / 2, 0); cart.castShadow = true; swing.add(cart);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, cwid * 0.55), materials.rubber);
    lip.position.set(L - 0.04 + cl / 2 - 0.012, cartBottom + 0.006, 0); swing.add(lip);
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.09, 12), materials.metal);
    finger.rotation.x = Math.PI / 2; finger.position.set(L - 0.02, 0.004, cwid / 2 + 0.05); swing.add(finger);
    // cantilever + diamond, placed in WORLD each frame (exact tip)
    const canti = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0032, 1, 12), materials.metal);
    canti.castShadow = true; g.add(canti);
    const diamond = new THREE.Mesh(new THREE.ConeGeometry(A.stylus, A.stylus * 2.2, 8), new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.05, metalness: 0, emissive: new THREE.Color("#cfefff"), emissiveIntensity: 0.6, clearcoat: 1 }));
    diamond.rotation.x = Math.PI; g.add(diamond);
    const root = new THREE.Vector3(), tip = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const rootLocal = new THREE.Vector3(L - 0.03, cartBottom - 0.002, 0);
    g.userData.update = (N) => {
      const pitch = Math.asin(clamp(N.lift / L, -1, 1));
      swing.rotation.set(0, -N.yaw, pitch);
      swing.updateWorldMatrix(true, false);
      root.copy(rootLocal).applyMatrix4(swing.matrixWorld);
      tip.set(N.tip[0], N.tip[1] + A.stylus * 1.1, N.tip[2]);
      const d = new THREE.Vector3().subVectors(tip, root);
      const len = d.length();
      canti.position.copy(root).addScaledVector(d, 0.5);
      canti.scale.set(1, len, 1);
      canti.quaternion.setFromUnitVectors(up, d.clone().normalize());
      diamond.position.set(N.tip[0], N.tip[1] + A.stylus * 1.1, N.tip[2]);
      // shadow of the arm on the record plane: project along the key light
      const kd = keyDir;
      const proj = (p) => { const k = (p.y - G.y0) / kd.y; return [p.x - kd.x * k, p.z - kd.z * k]; };
      const a = proj(new THREE.Vector3(0, 0, 0).applyMatrix4(swing.matrixWorld));
      const b = proj(new THREE.Vector3(L - 0.1, 0, 0).applyMatrix4(swing.matrixWorld));
      const c = proj(new THREE.Vector3(L - 0.05, cartBottom, 0).applyMatrix4(swing.matrixWorld));
      return { a, b, tip: c };
    };
    return g;
  }

  /** the scope strip on the plinth: housing + dark screen + glowing trace. userData.update(points01, head, level) */
  function scopeStrip() {
    const S = spec.scope, g = new THREE.Group();
    g.position.set(S.center[0], 0, S.center[1]);
    // a low foot on the plinth and a panel leaning back toward the viewer (tilt = lean from vertical)
    const foot = new THREE.Mesh(new RoundedBoxGeometry(S.len + 0.16, 0.05, 0.3, 3, 0.02), materials.housing);
    foot.position.y = 0.025; foot.castShadow = foot.receiveShadow = true;
    g.add(foot);
    const face = new THREE.Group();
    face.position.set(0, 0.05 + (S.h / 2 + 0.05) * Math.cos(Math.PI / 2 - S.tilt), 0.02);
    face.rotation.x = -(Math.PI / 2 - S.tilt);
    g.add(face);
    const housing = new THREE.Mesh(new RoundedBoxGeometry(S.len + 0.12, S.h + 0.1, 0.06, 3, 0.025), materials.housing);
    housing.position.z = -0.031; housing.castShadow = housing.receiveShadow = true;
    face.add(housing);
    // grid texture on the screen
    const cv = makeCanvas(1024, 192), x = canvas2d(cv);
    x.fillStyle = P.screen; x.fillRect(0, 0, 1024, 192);
    x.strokeStyle = "rgba(120,220,255,0.16)"; x.lineWidth = 2;
    for (let i = 1; i < 16; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, 192); x.stroke(); }
    for (let j = 1; j < 4; j++) { x.beginPath(); x.moveTo(0, j * 48); x.lineTo(1024, j * 48); x.stroke(); }
    x.strokeStyle = "rgba(120,220,255,0.35)"; x.beginPath(); x.moveTo(0, 96); x.lineTo(1024, 96); x.stroke();
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(S.len, S.h), new THREE.MeshStandardMaterial({ map: canvasTexture(cv, { srgb: true }), roughness: 0.7, metalness: 0, envMapIntensity: 0.3, emissive: new THREE.Color("#ffffff"), emissiveMap: canvasTexture(cv, { srgb: true }), emissiveIntensity: 0.6 }));
    face.add(scr);
    const traceMat = new THREE.MeshStandardMaterial({ color: "#000000", emissive: new THREE.Color(P.trace), emissiveIntensity: 2.2, roughness: 1 });
    const N = S.samples;
    const trace = liveTube(N, 6, S.tube, traceMat);
    trace.castShadow = trace.receiveShadow = false;
    face.add(trace);
    const head = new THREE.Mesh(new THREE.SphereGeometry(S.tube * 2.4, 16, 12), new THREE.MeshBasicMaterial({ color: lin("#ffffff", 3) }));
    face.add(head);
    const pts = Array.from({ length: N }, () => [0, 0, 0]);
    g.userData.face = face;
    /** values: N signal samples (oldest first, -1..1), level: glow multiplier, live: head visible */
    g.userData.update = (values, level, live) => {
      for (let i = 0; i < N; i++) {
        pts[i][0] = -S.len / 2 + 0.02 + (i / (N - 1)) * (S.len - 0.04);
        pts[i][1] = values[i] * S.amp;
        pts[i][2] = 0.004;
      }
      trace.userData.set(pts);
      traceMat.emissiveIntensity = 2.2 * level;
      head.visible = live;
      head.position.set(pts[N - 1][0], pts[N - 1][1], 0.006);
    };
    return g;
  }

  /** the lifted trace (a glowing tube whose points the scene sets each frame) */
  function liftTrace() {
    const T = spec.trace;
    const mat = new THREE.MeshStandardMaterial({ color: "#000000", emissive: new THREE.Color(P.trace), emissiveIntensity: 3, roughness: 1 });
    const m = liveTube(T.samples, 8, T.tube, mat);
    m.castShadow = m.receiveShadow = false;
    m.userData.level = (k) => { mat.emissiveIntensity = 3 * k; m.visible = k > 0.002; };
    m.userData.level(0);
    return m;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const avail = Q.w - 96;
    const sizeFor = (s) => { mx.font = `${Q.weight} ${fontPx}px ${Q.font}`; const w = mx.measureText(s).width; return w > avail ? Math.floor((fontPx * avail) / w) : fontPx; };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(40,30,20,0.25)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 20); x.stroke();
      // a tiny record as the accent
      const cx = ox + 44, cy = oy + ph / 2;
      x.fillStyle = "#2a2a30"; x.beginPath(); x.arc(cx, cy, 22, 0, TAU); x.fill();
      x.strokeStyle = "#4a4a52"; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, 16, 0, TAU); x.stroke();
      x.fillStyle = Q.dot; x.beginPath(); x.arc(cx, cy, 8, 0, TAU); x.fill();
      const tx = ox + 82;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 7, pw - (tx - ox) - 10, ph - 14); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.9;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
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

  const props = { deck, record, tonearm, scopeStrip, liftTrace, caption };
  return {
    spec, palette: P, materials: { ...materials, vinyl: vinylMat }, lights, post, textStyle, camera: spec.camera, props,
    factories: {}, sfx: spec.sfx, plan: groove, motion: groove,
  };
}
