// styles/orrery/style.js — "Orrery" (style contract, kit-api §3).
//
// A brass desk orrery built from the planner's numbers (gears.js): every gear outline is an involute wheel with the
// planner's tooth count and module, every gear sits at the planner's arbor position and turns to plan.gearAngle(id, t)
// (meshing phase solved in the planner), every arm turns to plan.arm(i, t). Nothing animates itself:
// orrery.userData.update(t, { focus }) poses the whole machine for t. Brass reflects a procedural study baked once.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas, pinToScreen } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, paintPixels, canvasTexture, uploadTexture } from "../../kit/textures.js";
import { studioEnvironment } from "../../kit/studio.js";
import { fbm2 } from "../../kit/noise.js";
import { clamp, ease, lerp } from "../../kit/time.js";
import * as gears from "./gears.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const TAU = Math.PI * 2;

// ------------------------------------------------------------------------------------------------ GLSL
const TRAIL_VS = /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const TRAIL_FS = /* glsl */ `
varying vec2 vP;
uniform float uHead, uLen, uLevel, uR, uW;
uniform vec3 uColor;
void main() {
  float a = atan(vP.y, vP.x);
  float behind = mod(uHead - a + 12.566370614, 6.283185307);
  float k = behind < uLen ? 1.0 - behind / max(uLen, 1e-4) : 0.0;
  k = pow(clamp(k, 0.0, 1.0), 0.8);
  float dr = abs(length(vP) - uR) / (0.5 * uW);
  float edge = 1.0 - smoothstep(0.55, 1.0, dr);
  float head = smoothstep(0.0, 0.06, behind);       // no hard step at the planet itself
  float al = k * edge * head * uLevel;
  if (al < 0.002) discard;
  gl_FragColor = vec4(uColor * (0.75 + 0.5 * k), clamp(al, 0.0, 1.0));
}`;
const INSET_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const INSET_FS = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uTex; uniform float uOpacity, uExposure;
vec3 neutralTM(vec3 c) {   // Khronos PBR Neutral (same family as the main look)
  const float sc = 0.8 - 0.04, ds = 0.15;
  float x = min(c.r, min(c.g, c.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float pk = max(c.r, max(c.g, c.b));
  if (pk < sc) return c;
  float d = 1.0 - sc;
  float np = 1.0 - d * d / (pk + d - sc);
  c *= np / pk;
  float g = 1.0 - 1.0 / (ds * (pk - np) + 1.0);
  return mix(c, np * vec3(1.0), g);
}
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec2 q = vUv - 0.5;
  float r = length(q) * 2.0;
  float m = 1.0 - smoothstep(0.985, 1.0, r);
  vec3 c = texture2D(uTex, vUv).rgb * uExposure;
  c = toSRGB(clamp(neutralTM(c), 0.0, 1.0));
  c *= 1.0 - 0.25 * smoothstep(0.6, 1.0, r);        // a little lens vignette
  gl_FragColor = vec4(c, m * uOpacity);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const studio = studioEnvironment(stage, spec.studio, { lights: {} });
  for (const k of ["brass", "brassGear", "brassPlate", "brassDark"]) materials[k].envMapIntensity = spec.envIntensity.brass;
  materials.steel.envMapIntensity = spec.envIntensity.steel;

  // ---------------------------------------------------------------- the study: walnut desk, plaster wall
  function room() {
    const D = spec.desk;
    const g = new THREE.Group(); g.name = "study";
    const wood = woodTexture({ size: 1024, boards: 4, seed: 133, grainFreq: 16, contrast: 0.5, dark: "#3e2213", mid: "#6a3f22", light: "#91603a", seam: "#2a170c" });
    wood.repeat?.set?.(1.2, 1.0);
    const woodMat = materials.walnut.clone(); woodMat.map = wood; woodMat.name = "deskWalnut";
    const top = new THREE.Mesh(new THREE.BoxGeometry(D.w, D.h, D.d), [materials.walnutEdge, materials.walnutEdge, woodMat, materials.walnutEdge, materials.walnutEdge, materials.walnutEdge]);
    top.position.set(0, -D.h / 2, 0.1); top.receiveShadow = true; top.name = "desk";
    g.add(top);
    // green leather blotter with a tooled gold line, under the orrery
    const M = D.mat;
    const lc = newCanvas(1024, 846), lx = canvas2d(lc);
    lx.fillStyle = "#ffffff"; lx.fillRect(0, 0, 1024, 846);
    for (let i = 0; i < 2600; i++) {   // seeded pebble grain (fixed hash, no Math.random)
      const h1 = Math.sin(i * 12.9898) * 43758.5453, h2 = Math.sin(i * 78.233) * 12543.123, h3 = Math.sin(i * 39.425) * 9631.77;
      const fx = h1 - Math.floor(h1), fy = h2 - Math.floor(h2), fr = h3 - Math.floor(h3);
      lx.fillStyle = `rgba(0,0,0,${0.04 + fr * 0.05})`; lx.beginPath(); lx.arc(fx * 1024, fy * 846, 2 + fr * 4, 0, TAU); lx.fill();
    }
    lx.strokeStyle = M.line; lx.lineWidth = 7; lx.strokeRect(34, 34, 1024 - 68, 846 - 68);
    lx.lineWidth = 2.5; lx.strokeRect(52, 52, 1024 - 104, 846 - 104);
    const leatherMat = materials.leather.clone(); leatherMat.map = canvasTexture(lc); leatherMat.name = "blotter";
    leatherMat.color.set(P.leather ?? "#2f5a46");
    const blot = new THREE.Mesh(new THREE.BoxGeometry(M.w, 0.006, M.d), [materials.walnutEdge, materials.walnutEdge, leatherMat, materials.walnutEdge, materials.walnutEdge, materials.walnutEdge]);
    blot.position.set(0, 0.003, M.z); blot.receiveShadow = true; blot.name = "blotter";
    g.add(blot);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), materials.wall);
    wall.position.set(0, 1.2, D.wallZ); wall.receiveShadow = true; wall.name = "wall";
    g.add(wall);
    return g;
  }

  // ---------------------------------------------------------------- textures for the plate and the planets
  function plateTexture(R, orbits, engrave = true) {
    const N = 2048;
    const c = newCanvas(N, N), x = canvas2d(c);
    const S = N / (2 * R);
    const cx = N / 2, cy = N / 2;
    // brushed brass: concentric fine grain (circular lathe marks), ~0.5-1 % tone variation (no moire at distance)
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, N / 2);
    g.addColorStop(0, "#ecc062"); g.addColorStop(0.7, "#e2b354"); g.addColorStop(1, "#d6a548");
    x.fillStyle = g; x.fillRect(0, 0, N, N);
    for (let r = 6; r < N / 2; r += 5) {
      const k = fbm2(r * 0.05, 3.1, { seed: 17, octaves: 2, period: 512 });
      x.strokeStyle = `rgba(${k > 0.5 ? "255,236,190" : "120,80,20"},${0.05 + Math.abs(k - 0.5) * 0.12})`;
      x.lineWidth = 2.5; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke();
    }
    if (engrave) {
      const ink = spec.plate.ringInk, w = spec.plate.engraveWidth * S;
      x.strokeStyle = ink; x.lineWidth = w;
      for (const r of orbits) { x.beginPath(); x.arc(cx, cy, r * S, 0, TAU); x.stroke(); }
      // outer chapter ring with 72 ticks (every 5 degrees), long ticks every 30
      const r0 = (R - 0.07) * S, r1 = (R - 0.02) * S;
      x.lineWidth = w; x.beginPath(); x.arc(cx, cy, r0, 0, TAU); x.stroke();
      x.beginPath(); x.arc(cx, cy, r1, 0, TAU); x.stroke();
      for (let i = 0; i < spec.plate.ticks; i++) {
        const a = (i / spec.plate.ticks) * TAU, long = i % 6 === 0;
        const ra = long ? r0 : r0 + (r1 - r0) * 0.45;
        x.lineWidth = long ? w * 1.3 : w * 0.8;
        x.beginPath(); x.moveTo(cx + Math.cos(a) * ra, cy - Math.sin(a) * ra); x.lineTo(cx + Math.cos(a) * r1, cy - Math.sin(a) * r1); x.stroke();
      }
      // sun rays engraved round the centre
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU, ra = 0.035 * S, rb = (i % 2 ? 0.075 : 0.105) * S;
        x.lineWidth = w * 0.9; x.beginPath(); x.moveTo(cx + Math.cos(a) * ra, cy - Math.sin(a) * ra); x.lineTo(cx + Math.cos(a) * rb, cy - Math.sin(a) * rb); x.stroke();
      }
    }
    return canvasTexture(c, { anisotropy: 8 });
  }
  // the top plate's printed dial: ivory paper face, ink orbit rings, a pale-blue calendar band, gold stars and sun rays
  function dialTexture(R, orbits) {
    const D = spec.dial, N = 2048;
    const c = newCanvas(N, N), x = canvas2d(c);
    const S = N / (2 * R), cx = N / 2, cy = N / 2;
    const P2 = (r, a) => [cx + Math.cos(a) * r * S, cy - Math.sin(a) * r * S];
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, N / 2);
    g.addColorStop(0, D.paper); g.addColorStop(1, D.paperEdge);
    x.fillStyle = g; x.fillRect(0, 0, N, N);
    for (let i = 0; i < 900; i++) {        // soft paper mottling (fixed hash)
      const h = (k) => { const v = Math.sin(i * k) * 43758.5453; return v - Math.floor(v); };
      x.fillStyle = `rgba(150,110,60,${0.015 + h(3.7) * 0.025})`;
      x.beginPath(); x.arc(h(12.99) * N, h(78.23) * N, 10 + h(5.1) * 40, 0, TAU); x.fill();
    }
    // calendar band
    const b0 = D.band[0], b1 = D.band[1];
    for (let i = 0; i < 12; i++) {
      x.fillStyle = i % 2 ? D.bandA : D.bandB;
      x.beginPath(); x.arc(cx, cy, b1 * S, -(i / 12) * TAU, -((i + 1) / 12) * TAU, true); x.arc(cx, cy, b0 * S, -((i + 1) / 12) * TAU, -(i / 12) * TAU, false); x.closePath(); x.fill();
    }
    x.strokeStyle = D.ink; x.lineWidth = D.line * S;
    for (const r of [b0, b1, b1 + 0.012]) { x.beginPath(); x.arc(cx, cy, r * S, 0, TAU); x.stroke(); }
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU, long = i % 6 === 0;
      const [x0, y0] = P2(long ? b0 : b0 + (b1 - b0) * 0.55, a), [x1, y1] = P2(b1, a);
      x.lineWidth = D.line * S * (long ? 1.3 : 0.8); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
    }
    // orbit rings: ink with a faint second line
    for (const r of orbits) {
      x.lineWidth = D.line * S; x.beginPath(); x.arc(cx, cy, r * S, 0, TAU); x.stroke();
      x.lineWidth = D.line * S * 0.5; x.globalAlpha = 0.4; x.beginPath(); x.arc(cx, cy, (r + 0.008) * S, 0, TAU); x.stroke(); x.globalAlpha = 1;
    }
    // gold stars between the orbits
    x.fillStyle = D.gold;
    for (let i = 0; i < 70; i++) {
      const h = (k) => { const v = Math.sin((i + 7) * k) * 24634.6345; return v - Math.floor(v); };
      const r = 0.13 + h(1.7) * (b0 - 0.16), a = h(9.3) * TAU, rs = (0.004 + h(4.4) * 0.005) * S;
      if (orbits.some((o) => Math.abs(o - r) < 0.02)) continue;
      const [px, py] = P2(r, a);
      x.beginPath();
      for (let k = 0; k < 10; k++) { const aa = (k / 10) * TAU - Math.PI / 2, rr = k % 2 ? rs * 0.42 : rs; x.lineTo(px + Math.cos(aa) * rr, py + Math.sin(aa) * rr); }
      x.closePath(); x.fill();
    }
    // sun rays round the centre
    x.strokeStyle = D.gold;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU, [x0, y0] = P2(0.04, a), [x1, y1] = P2(i % 2 ? 0.08 : 0.11, a);
      x.lineWidth = D.line * S * 1.4; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
    }
    return canvasTexture(c, { anisotropy: 8 });
  }
  function earthTexture() {
    const sea = new THREE.Color(P.earthSea), land = new THREE.Color(P.earthLand), ice = new THREE.Color("#f4f6f8");
    return canvasTexture(paintPixels([256, 128], (u, v) => {
      const n = fbm2(u * 6, v * 3, { seed: 3, octaves: 4, period: 6 });
      const lat = Math.abs(v - 0.5) * 2;
      if (lat > 0.86) return [ice.r, ice.g, ice.b];
      const c = n > 0.53 ? land : sea;
      const k = 0.85 + 0.3 * fbm2(u * 24, v * 12, { seed: 9, octaves: 2, period: 24 });
      return [c.r * k, c.g * k, c.b * k];
    }));
  }
  function mottled(a, b, seed) {
    const A = new THREE.Color(a), B = new THREE.Color(b);
    return canvasTexture(paintPixels([256, 128], (u, v) => {
      const n = fbm2(u * 8, v * 4, { seed, octaves: 4, period: 8 });
      const k = clamp((n - 0.5) * 1.8 + 0.5);
      return [lerp(A.r, B.r, k), lerp(A.g, B.g, k), lerp(A.b, B.b, k)];
    }));
  }

  // ---------------------------------------------------------------- the orrery
  function gearGeometry(z, m, thick, hub) {
    const outline = gears.gearOutline(z, m);
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const rf = gears.rootR(z, m);
    if (rf > 0.05) {
      const n = rf > 0.1 ? 6 : 5;
      for (const w of gears.spokeWindows(hub + 0.008, rf - 0.012, n, 0.009)) shape.holes.push(new THREE.Path(w.map(([x, y]) => new THREE.Vector2(x, y))));
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 4 });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }
  const rod = (r, y0, y1, mat, seg = 20) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, seg), mat);
    m.position.y = (y0 + y1) / 2; m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const lathe = (pts, segs = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);

  function orrery(plan) {
    const O = plan.O, LAY = plan.LAY;
    const g = new THREE.Group(); g.name = "orrery";
    const W = (p, y = 0) => new THREE.Vector3(p[0], y, -p[1]); // planner -> world
    // walnut drum + brass band
    const wood = woodTexture({ size: 512, boards: 3, seed: 7, grainFreq: 12, contrast: 0.5, dark: "#3a1f10", mid: "#5f3519", light: "#87552f", seam: "#2a170c" });
    const drumMat = materials.walnut.clone(); drumMat.map = wood; drumMat.name = "drumWalnut";
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(O.base.r, O.base.r + 0.02, O.base.h, 96), [drumMat, drumMat, materials.walnutEdge]);
    drum.position.y = O.base.h / 2; drum.castShadow = true; drum.receiveShadow = true; drum.name = "drum";
    g.add(drum);
    const band = new THREE.Mesh(new THREE.TorusGeometry(O.base.r + 0.004, 0.009, 12, 128), materials.brass);
    band.rotation.x = Math.PI / 2; band.position.y = O.base.h - 0.006; g.add(band);
    // plates
    const orbits = O.planets.map((p) => p.orbit);
    const bp = O.bottomPlate, tp = O.topPlate;
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(bp.r, bp.r, bp.y1 - bp.y0, 128), materials.brass);
    bottom.position.y = (bp.y0 + bp.y1) / 2; bottom.receiveShadow = true; bottom.castShadow = true; bottom.name = "bottomPlate";
    g.add(bottom);
    const bottomFaceMat = materials.brassPlate.clone(); bottomFaceMat.map = plateTexture(bp.r, [], false); bottomFaceMat.name = "bottomFace"; bottomFaceMat.color.set(spec.dial.bottomTint);
    const bottomFace = new THREE.Mesh(new THREE.CircleGeometry(bp.r, 128), bottomFaceMat);
    bottomFace.rotation.x = -Math.PI / 2; bottomFace.position.y = bp.y1 + 0.0004; bottomFace.receiveShadow = true;
    g.add(bottomFace);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(tp.r, tp.r, tp.y1 - tp.y0, 128), materials.brass);
    top.position.y = (tp.y0 + tp.y1) / 2; top.receiveShadow = true; top.castShadow = true; top.name = "topPlate";
    g.add(top);
    const topFaceMat = new THREE.MeshStandardMaterial({ map: dialTexture(tp.r - 0.012, orbits), roughness: spec.dial.roughness, metalness: 0, envMapIntensity: 0.6 });
    topFaceMat.name = "dialFace";
    const topFace = new THREE.Mesh(new THREE.CircleGeometry(tp.r - 0.012, 128), topFaceMat);
    topFace.rotation.x = -Math.PI / 2; topFace.position.y = tp.y1 + 0.0004; topFace.receiveShadow = true;
    g.add(topFace);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(tp.r, 0.006, 10, 160), materials.brass);
    rim.rotation.x = Math.PI / 2; rim.position.y = tp.y1; g.add(rim);
    // pillars: turned balusters
    const ph = tp.y0 - bp.y1, PR = O.pillars.radius;
    const prof = [[0, 0], [PR * 1.5, 0], [PR * 1.5, 0.012], [PR, 0.02]];
    for (let i = 1; i <= 12; i++) { const u = i / 12; prof.push([PR * (0.75 + 0.35 * Math.sin(Math.PI * u) ** 2 * (u < 0.5 ? 1 : 0.6)), 0.02 + (ph - 0.04) * u]); }
    prof.push([PR * 1.5, ph - 0.012], [PR * 1.5, ph], [0, ph]);
    const pillarGeo = lathe(prof, 24);
    for (const d of O.pillars.anglesDeg) {
      const a = (d * Math.PI) / 180;
      const p = new THREE.Mesh(pillarGeo, materials.brass);
      p.position.set(O.pillars.r * Math.cos(a), bp.y1, -O.pillars.r * Math.sin(a));
      p.castShadow = true; p.receiveShadow = true;
      g.add(p);
    }
    // ---- gears (one material each, so a pair can be highlighted)
    const gearObjs = {};
    for (const G of LAY.gears) {
      const mat = materials.brassGear.clone();
      const hubR = G.arbor === "C" ? O.tubeR0 + G.planet * O.tubeStep + 0.007 : Math.max(0.014, G.m * 3);
      mat.name = `gear_${G.id}`;
      mat.userData.base = mat.color.clone();
      const mesh = new THREE.Mesh(gearGeometry(G.z, G.m, O.gearThick, hubR), mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      const grp = new THREE.Group(); grp.name = `gear_${G.id}`;
      grp.position.copy(W(G.pos, G.y));
      grp.add(mesh);
      // hub boss
      const boss = new THREE.Mesh(new THREE.CylinderGeometry(hubR, hubR, O.gearThick + 0.008, 24), materials.brassDark);
      boss.position.y = O.gearThick / 2; grp.add(boss);
      g.add(grp);
      gearObjs[G.id] = { grp, mat, G };
    }
    // ---- arbors
    const bpY = bp.y1, tpY = tp.y0;
    const layArbor = rod(0.006, bpY, tpY, materials.steel); layArbor.position.copy(W(LAY.L, (bpY + tpY) / 2)); g.add(layArbor);
    const idlerArbor = rod(0.006, bpY, O.crank.levelY + 0.02, materials.steel); idlerArbor.position.copy(W(LAY.I, (bpY + O.crank.levelY + 0.02) / 2)); g.add(idlerArbor);
    // concentric tubes, mercury innermost; each from its gear level up to its arm
    O.planets.forEach((Pl, i) => {
      const r = O.tubeR0 + i * O.tubeStep;
      const t = rod(r, Pl.levelY, Pl.armY + 0.006, materials.brass, 28);
      t.name = `tube_${Pl.id}`; g.add(t);
    });
    // sun post (fixed) and the sun lamp
    g.add(rod(O.sun.postR, bpY, O.sun.y - O.sun.r * 0.8, materials.steel));
    const SU = spec.sun;
    const sun = new THREE.Group(); sun.name = "sun"; sun.position.y = O.sun.y;
    const coreMat = new THREE.MeshStandardMaterial({ color: lin("#000000"), emissive: new THREE.Color(SU.core), emissiveIntensity: SU.emit, roughness: 1 });
    coreMat.name = "sunCore";
    const core = new THREE.Mesh(new THREE.SphereGeometry(O.sun.r * 0.66, 48, 32), coreMat);
    sun.add(core);
    const shellMat = new THREE.MeshPhysicalMaterial({ color: SU.shell, emissive: new THREE.Color(SU.glow), emissiveIntensity: 1.25, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.72, depthWrite: false });
    shellMat.name = "sunGlass"; shellMat.envMapIntensity = 1.2;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(O.sun.r, 64, 40), shellMat);
    sun.add(shell);
    const collar = new THREE.Mesh(lathe([[0, -O.sun.r * 1.02], [0.03, -O.sun.r * 1.02], [0.036, -O.sun.r * 0.92], [0.028, -O.sun.r * 0.82], [0, -O.sun.r * 0.82]], 40), materials.brass);
    collar.castShadow = true; sun.add(collar);
    const sunLight = new THREE.PointLight(SU.light.color, SU.light.intensity, SU.light.distance, 2);
    sun.add(sunLight);
    g.add(sun);
    // a warm working light inside the train (art-directed: keeps the under-plate shot bright)
    const CL = spec.chamberLight;
    const chamber = new THREE.PointLight(CL.color, CL.intensity, CL.distance, 2);
    chamber.position.set(-0.1, CL.y, 0.2); chamber.name = "chamberLight";
    g.add(chamber);
    // ---- crank: arbor through the top plate, arm and walnut knob (turns with the crank pinion)
    const KC = O.crank;
    const crank = new THREE.Group(); crank.name = "crank";
    crank.position.copy(W(LAY.K, 0));
    crank.add(rod(0.007, bpY, KC.armY + 0.008, materials.steel));
    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(KC.armLen + 0.02, 0.008, 0.016), materials.brass);
    crankArm.position.set(KC.armLen / 2, KC.armY, 0); crankArm.castShadow = true; crank.add(crankArm);
    const bossK = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 24), materials.brass);
    bossK.position.y = KC.armY; crank.add(bossK);
    const knobPost = rod(0.004, KC.armY, KC.knobY - 0.01, materials.steel); knobPost.position.x = KC.armLen; crank.add(knobPost);
    const knob = new THREE.Mesh(lathe([[0, 0], [0.012, 0.002], [KC.knobR, 0.02], [KC.knobR * 0.9, 0.04], [0.008, 0.05], [0, 0.05]], 32), drumMat);
    knob.position.set(KC.armLen, KC.knobY - 0.03, 0); knob.castShadow = true; crank.add(knob);
    g.add(crank);
    // ---- arms, posts, planets
    const planetMats = [
      (() => { const m = materials.mercury.clone(); m.map = mottled("#9d9184", "#d8cebf", 5); return m; })(),
      (() => { const m = materials.venus.clone(); m.map = mottled("#e0c27a", "#f6e6bd", 6); return m; })(),
      new THREE.MeshPhysicalMaterial({ map: earthTexture(), roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      (() => { const m = materials.mars.clone(); m.map = mottled("#a83d1f", "#df7a45", 8); return m; })(),
    ];
    const arms = O.planets.map((Pl, i) => {
      const arm = new THREE.Group(); arm.name = `arm_${Pl.id}`;
      const collarA = new THREE.Mesh(new THREE.CylinderGeometry(O.tubeR0 + i * O.tubeStep + 0.006, O.tubeR0 + i * O.tubeStep + 0.006, 0.014, 28), materials.brass);
      collarA.position.y = Pl.armY; arm.add(collarA);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(Pl.orbit + 0.06, 0.007, 0.016), materials.brass);
      bar.position.set((Pl.orbit - 0.06) / 2, Pl.armY, 0); bar.castShadow = true; bar.receiveShadow = true; arm.add(bar);
      const cw = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.012, 24), materials.brassDark);   // counterweight
      cw.position.set(-0.06, Pl.armY, 0); cw.castShadow = true; arm.add(cw);
      const post = rod(0.0042, Pl.armY, O.planetY - Pl.r * 0.6, materials.brass, 12); post.position.x = Pl.orbit; arm.add(post);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.005, 0.012, 16), materials.brass);
      cup.position.set(Pl.orbit, O.planetY - Pl.r - 0.002, 0); arm.add(cup);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(Pl.r, 48, 32), planetMats[i]);
      ball.position.set(Pl.orbit, O.planetY, 0); ball.castShadow = true; ball.receiveShadow = true; ball.name = `planet_${Pl.id}`;
      arm.add(ball);
      let moonArm = null;
      if (Pl.moon) {
        const M = Pl.moon;
        moonArm = new THREE.Group(); moonArm.name = "moonArm"; moonArm.position.set(Pl.orbit, 0, 0);
        const yA = O.planetY - Pl.r - 0.016;
        const mc = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 20), materials.brass); mc.position.y = yA; moonArm.add(mc);
        const mb = new THREE.Mesh(new THREE.BoxGeometry(M.dist, 0.004, 0.008), materials.brass); mb.position.set(M.dist / 2, yA, 0); moonArm.add(mb);
        const mp = rod(0.0025, yA, M.y - M.r * 0.6, materials.brass, 10); mp.position.x = M.dist; moonArm.add(mp);
        const mball = new THREE.Mesh(new THREE.SphereGeometry(M.r, 32, 20), materials.moon); mball.position.set(M.dist, M.y, 0); mball.castShadow = true;
        moonArm.add(mball);
        arm.add(moonArm);
      }
      g.add(arm);
      return { arm, moonArm, ball };
    });
    // ---- trails on the plate
    const TR = spec.trails;
    const trails = O.planets.map((Pl, i) => {
      const U = { uHead: { value: 0 }, uLen: { value: 0 }, uLevel: { value: 0 }, uR: { value: Pl.orbit }, uW: { value: TR.width }, uColor: { value: lin(TR.colors[i], 1.0) } };
      const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: TRAIL_VS, fragmentShader: TRAIL_FS, transparent: true, depthWrite: false });
      mat.name = `trail_${Pl.id}`;
      const mesh = new THREE.Mesh(new THREE.RingGeometry(Pl.orbit - TR.width / 2, Pl.orbit + TR.width / 2, 192, 1), mat);
      mesh.rotation.x = -Math.PI / 2; mesh.position.y = tp.y1 + 0.0012; mesh.renderOrder = 3; mesh.userData.noDepth = true;
      g.add(mesh);
      return { mesh, U };
    });

    const HL = spec.highlight;
    const hlCol = new THREE.Color(HL.color);
    const dimCol = new THREE.Color("#8f8068");
    g.userData = {
      gears: gearObjs, arms, trails, sun, crank, topFace,
      /**
       * update(t, { focus: [gearIds], focusLevel 0..1, trail 0..1 }) — pose everything for t.
       */
      update(t, o = {}) {
        for (const id in gearObjs) {
          const { grp, mat } = gearObjs[id];
          grp.rotation.y = plan.gearAngle(id, t);
          const f = o.focus && o.focus.includes(id);
          const k = o.focusLevel ?? 0;
          if (f) { mat.color.copy(mat.userData.base); mat.emissive.copy(hlCol).multiplyScalar(HL.emit * k); }
          else { mat.color.copy(mat.userData.base).lerp(dimCol, HL.dim * k); mat.emissive.setRGB(0, 0, 0); }
        }
        crank.rotation.y = plan.crank(t);
        arms.forEach((A, i) => {
          A.arm.rotation.y = plan.arm(i, t);
          if (A.moonArm) A.moonArm.rotation.y = plan.moon(t) - plan.arm(i, t);
        });
        const tl = o.trail ?? 0;
        trails.forEach((T, i) => {
          const head = plan.arm(i, t), back = plan.arm(i, Math.max(0, t - TR.seconds));
          T.U.uHead.value = ((head % TAU) + TAU) % TAU;
          T.U.uLen.value = Math.min(head - back, TAU * 0.92);
          T.U.uLevel.value = TR.level * tl;
          T.mesh.visible = tl > 0.001 && head - back > 1e-3;
        });
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- inset: a porthole on the planet that pair drives
  function inset(scene) {
    const I = spec.inset;
    const rt = new THREE.WebGLRenderTarget(I.rt, I.rt, { type: THREE.HalfFloatType, samples: 4 });
    const cam = new THREE.PerspectiveCamera(26, 1, 0.01, 20);
    const mat = new THREE.ShaderMaterial({ uniforms: { uTex: { value: rt.texture }, uOpacity: { value: 0 }, uExposure: { value: spec.world.exposure } }, vertexShader: INSET_VS, fragmentShader: INSET_FS, transparent: true, depthTest: false, depthWrite: false });
    mat.name = "insetLens";
    const grp = new THREE.Group(); grp.name = "inset";
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.5, 96), mat); disc.renderOrder = 12; grp.add(disc);
    const ringMat = new THREE.MeshBasicMaterial({ color: I.ring, transparent: true, depthTest: false, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.54, 96), ringMat); ring.renderOrder = 13; grp.add(ring);
    const ring2Mat = new THREE.MeshBasicMaterial({ color: I.ringDark, transparent: true, depthTest: false, depthWrite: false });
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.565, 96), ring2Mat); ring2.renderOrder = 13; grp.add(ring2);
    const H = stage.height, Wd = stage.width;
    pinToScreen(stage, grp, { x: (I.x / Wd) * 2 - 1, y: 1 - (I.y / H) * 2, height: I.size / H });
    const tmp = new THREE.Vector3();
    grp.userData = {
      rt, cam,
      /** update(level 0..1, planetWorld [x,y,z], planetR) — render the porthole view (only while visible) */
      update(level, p, pr = 0.03) {
        const a = Math.round(clamp(level) * 1000) / 1000;
        mat.uniforms.uOpacity.value = a; ringMat.opacity = a; ring2Mat.opacity = a;
        grp.visible = a > 0.003;
        const s = 0.9 + 0.1 * ease.outBack(a);
        grp.userData.pinScale = [s, s, 1];
        pinToScreen(stage, grp, { x: (I.x / Wd) * 2 - 1, y: 1 - (I.y / H) * 2, height: I.size / H });
        if (!grp.visible || !p) return;
        // look from the window side (the lit face), a little above, framing the planet and its post
        const out = tmp.set(-0.62, 0, 0.78).normalize();
        const d = pr * 6.0;
        cam.position.set(p[0] + out.x * d, p[1] + d * 0.5, p[2] + out.z * d);
        cam.up.set(0, 1, 0);
        cam.lookAt(p[0], p[1] - pr * 0.5, p[2]);
        cam.updateMatrixWorld(true);
        const r = stage.renderer;
        const prev = r.getRenderTarget();
        r.setRenderTarget(rt);
        r.clear();
        r.render(scene, cam);
        r.setRenderTarget(prev);
      },
    };
    return grp;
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
      const avail = Q.w - 104;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const gearGlyph = (x, cx, cy, r, teeth, col) => {
      x.fillStyle = col; x.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a0 = (i / (teeth * 2)) * TAU, a1 = ((i + 1) / (teeth * 2)) * TAU, rr = i % 2 ? r * 0.8 : r;
        x.lineTo(cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr); x.lineTo(cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr);
      }
      x.closePath(); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.arc(cx, cy, r * 0.36, 0, TAU); x.fill();
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(25,12,4,0.38)"; x.beginPath(); x.roundRect(ox + 5, oy + 10, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 20); x.stroke();
      x.strokeStyle = "rgba(224,178,89,0.45)"; x.lineWidth = 1.5; x.beginPath(); x.roundRect(ox + 11, oy + 11, pw - 22, ph - 22, 14); x.stroke();
      // two meshing gear glyphs as the accent (small drives large)
      gearGlyph(x, ox + 44, oy + ph * 0.36, 22, 10, Q.gear);
      gearGlyph(x, ox + 40, oy + ph * 0.68, 13, 7, "#f3d08a");
      const tx = ox + 82;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 12, pw - (tx - ox) - 14, ph - 24); x.clip();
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

  const props = { room, orrery, inset, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: gears, motion: gears, helpers: { studio, uploadTexture },
  };
}
