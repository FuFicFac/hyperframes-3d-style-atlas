// styles/coin-relief/style.js — "Coin Relief" (style contract, kit-api §3).
//
// Relief: each face design is drawn as four white-on-black layers (unit disc coordinates, Y up), baked ONCE with
// kit relief.bakeHeightLayers (sharp shoulder + wide pillow per layer), then combined on the CPU into one RGBA
// DataTexture per face: R = height 0..1 (max over layers of amp x sharp x pillow), G = roughness (mirror field,
// frosted relief). Stock MeshPhysicalMaterial reads it as displacementMap (.x), bumpMap (.x) and roughnessMap (.g):
// the hero coin and the dies use a 256 x 256 squircle-mapped disc mesh (displacement + bump), the instanced heap and
// pour coins use bump + roughness only. The upper die carries the same height map sunk (negative scales) and is
// therefore mirrored when it turns to the camera. Nothing animates itself: the scene calls the props' update(t) /
// set*(...) hooks with values from the strike plan (strike.js).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { bakeHeightLayers } from "../../kit/relief.js";
import { clamp, ease } from "../../kit/time.js";
import * as strike from "./strike.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { COIN, PRESS, BIN, CHUTE } = strike;
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ face artwork
// Every painter draws in unit-disc coordinates with Y UP (the canvas transform below maps Y up to texture v up).
const unit = (ctx, W, H) => ctx.setTransform(W / 2, 0, 0, H / 2, W / 2, H / 2);
function rimAndBeads(x) {
  x.beginPath(); x.arc(0, 0, 1.02, 0, Math.PI * 2); x.arc(0, 0, 0.9, 0, Math.PI * 2, true); x.fill("evenodd");
  for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; x.beginPath(); x.arc(0.86 * Math.cos(a), 0.86 * Math.sin(a), 0.0135, 0, Math.PI * 2); x.fill(); }
}
function arcText(x, text, { r = 0.7, size = 15, step = 0.2, at = Math.PI / 2, font = "Helvetica Neue, Arial, sans-serif" } = {}) {
  const chars = [...text], k = (chars.length - 1) / 2, s = 0.01;
  x.font = `800 ${size}px ${font}`;
  x.textAlign = "center"; x.textBaseline = "alphabetic";
  chars.forEach((ch, i) => {
    if (ch === " ") return;
    const a = at + (k - i) * step;
    x.save();
    x.translate(r * Math.cos(a), r * Math.sin(a));
    x.rotate(a - Math.PI / 2);
    x.scale(s, -s);
    x.fillText(ch, 0, 0);
    x.restore();
  });
}
const clipInner = (x, r = 0.84) => { x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.clip(); };
const poly = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };

const LH = { x: -0.24, base: -0.4, top: 0.2, wb: 0.135, wt: 0.085 };
export const OBVERSE = [
  { amp: 1.0, pillow: 0.12, draw: (x, W, H) => { unit(x, W, H); rimAndBeads(x); arcText(x, "ONE IDEA", { r: 0.69, size: 16.5, step: 0.205 }); } },
  { amp: 0.92, pillow: 0.5, draw: (x, W, H) => { // the tower, with recessed bands and a door
    unit(x, W, H);
    poly(x, [[LH.x - LH.wb, LH.base], [LH.x + LH.wb, LH.base], [LH.x + LH.wt, LH.top], [LH.x - LH.wt, LH.top]]);
    x.fillStyle = "#000";
    for (const y of [-0.24, -0.06, 0.1]) x.fillRect(LH.x - 0.2, y, 0.4, 0.04);
    x.beginPath(); x.moveTo(LH.x - 0.035, LH.base); x.lineTo(LH.x - 0.035, LH.base + 0.07); x.arc(LH.x, LH.base + 0.07, 0.035, Math.PI, 0, true); x.lineTo(LH.x + 0.035, LH.base); x.fill();
  } },
  { amp: 1.0, pillow: 0.3, draw: (x, W, H) => { // gallery, lantern with a sunk window, roof, finial
    unit(x, W, H);
    x.fillRect(LH.x - 0.14, LH.top, 0.28, 0.045);
    x.fillRect(LH.x - 0.07, LH.top + 0.045, 0.14, 0.11);
    poly(x, [[LH.x - 0.095, LH.top + 0.155], [LH.x + 0.095, LH.top + 0.155], [LH.x, LH.top + 0.255]]);
    x.beginPath(); x.arc(LH.x, LH.top + 0.275, 0.022, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#000"; x.fillRect(LH.x - 0.045, LH.top + 0.065, 0.09, 0.07);
  } },
  { amp: 0.5, pillow: 0.2, draw: (x, W, H) => { // rays to the right, rocks, three rows of waves
    unit(x, W, H);
    x.save(); clipInner(x, 0.84);
    const cx = LH.x, cy = LH.top + 0.1;
    for (const deg of [-24, -8, 8, 24, 40]) {
      const a = (deg * Math.PI) / 180, w = (3.4 * Math.PI) / 180, r0 = 0.15, r1 = deg > 30 ? 0.5 : 0.66;
      poly(x, [[cx + r0 * Math.cos(a - w * 0.4), cy + r0 * Math.sin(a - w * 0.4)], [cx + r1 * Math.cos(a - w), cy + r1 * Math.sin(a - w)],
        [cx + r1 * Math.cos(a + w), cy + r1 * Math.sin(a + w)], [cx + r0 * Math.cos(a + w * 0.4), cy + r0 * Math.sin(a + w * 0.4)]]);
    }
    poly(x, [[-0.58, -0.47], [-0.44, -0.37], [-0.3, -0.42], [-0.14, -0.38], [0.02, -0.45], [0.06, -0.52], [-0.6, -0.53]]);
    x.lineWidth = 0.032; x.lineCap = "round";
    for (const [y, ph] of [[-0.52, 0], [-0.62, 1.4], [-0.72, 2.6]]) {
      x.beginPath();
      for (let i = 0; i <= 80; i++) { const xx = -0.9 + (1.8 * i) / 80; const yy = y + 0.022 * Math.sin(xx * 15 + ph); i ? x.lineTo(xx, yy) : x.moveTo(xx, yy); }
      x.stroke();
    }
    x.restore();
  } },
];
export const REVERSE = [
  { amp: 1.0, pillow: 0.12, draw: (x, W, H) => { unit(x, W, H); rimAndBeads(x); } },
  { amp: 0.85, pillow: 0.55, draw: (x, W, H) => { // laurel leaves, two branches
    unit(x, W, H);
    for (const side of [1, -1]) {
      for (let i = 0; i < 11; i++) {
        const a = -Math.PI / 2 + side * (0.25 + i * 0.205), out = i % 2 ? 0.055 : -0.055, r = 0.62 + out;
        x.save(); x.translate(r * Math.cos(a), r * Math.sin(a));
        x.rotate(a + side * Math.PI / 2 + (out > 0 ? -0.55 : 0.55) * side);
        x.beginPath(); x.ellipse(0.045 * side, 0, 0.085, 0.032, 0, 0, Math.PI * 2); x.fill();
        x.restore();
      }
    }
  } },
  { amp: 0.65, pillow: 0.3, draw: (x, W, H) => { // stems, berries and the bow
    unit(x, W, H);
    x.lineWidth = 0.02; x.lineCap = "round";
    for (const side of [1, -1]) {
      x.beginPath(); x.arc(0, 0, 0.62, -Math.PI / 2 + side * 0.18, -Math.PI / 2 + side * 2.35, side < 0); x.stroke();
      for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + side * (0.6 + i * 0.45); x.beginPath(); x.arc(0.69 * Math.cos(a), 0.69 * Math.sin(a), 0.022, 0, Math.PI * 2); x.fill(); }
    }
    for (const s of [1, -1]) { x.beginPath(); x.ellipse(0.08 * s, -0.64, 0.085, 0.04, s * 0.35, 0, Math.PI * 2); x.fill(); }
    poly(x, [[-0.03, -0.66], [-0.11, -0.8], [-0.06, -0.8], [0, -0.69], [0.06, -0.8], [0.11, -0.8], [0.03, -0.66]]);
    x.beginPath(); x.arc(0, -0.64, 0.035, 0, Math.PI * 2); x.fill();
  } },
  { amp: 1.0, pillow: 0.75, draw: (x, W, H) => { // eight-point compass star and its ring
    unit(x, W, H);
    const pts = [];
    for (let i = 0; i < 16; i++) { const a = Math.PI / 2 + (i * Math.PI) / 8, r = i % 4 === 0 ? 0.4 : i % 2 === 0 ? 0.25 : 0.085; pts.push([r * Math.cos(a), r * Math.sin(a)]); }
    poly(x, pts);
    x.lineWidth = 0.022; x.beginPath(); x.arc(0, 0, 0.47, 0, Math.PI * 2); x.stroke();
  } },
];

/** bakeFace(layers, { px, shoulder, pillowRadius, roughField, roughRelief }) -> DataTexture (R height, G roughness) */
export function bakeFace(layers, o) {
  const D = COIN.R * 2;
  const res = bakeHeightLayers(layers.map((L) => ({ draw: L.draw })), { width: D, height: D, pxPerMetre: o.px / D, shoulder: o.shoulder, pillowRadius: o.pillowRadius, wideDownsample: 4 });
  const [W, H] = res.size, ds = 4, Ww = Math.ceil(W / ds), Hw = Math.ceil(H / ds);
  const sharp = res.sharp.map((t) => t.image.data), wide = res.wide.map((t) => t.image.data);
  const wideAt = (L, x, y) => { // bilinear sample of the downsampled pillow channel
    const d = wide[L >> 2], c = L & 3;
    const fx = clamp((x + 0.5) / ds - 0.5, 0, Ww - 1), fy = clamp((y + 0.5) / ds - 0.5, 0, Hw - 1);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, Ww - 1), y1 = Math.min(y0 + 1, Hw - 1), ax = fx - x0, ay = fy - y0;
    const v = (xx, yy) => d[(yy * Ww + xx) * 4 + c];
    return ((v(x0, y0) * (1 - ax) + v(x1, y0) * ax) * (1 - ay) + (v(x0, y1) * (1 - ax) + v(x1, y1) * ax) * ay) / 255;
  };
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    let h = 0;
    layers.forEach((L, i) => {
      const s = sharp[i >> 2][p * 4 + (i & 3)] / 255;
      if (s <= 0) return;
      const w = Math.min(1, wideAt(i, x, y) * 1.25);
      h = Math.max(h, L.amp * s * (1 - L.pillow + L.pillow * w));
    });
    const fr = h < 0.06 ? 0 : h > 0.3 ? 1 : ((h - 0.06) / 0.24) ** 2 * (3 - (2 * (h - 0.06)) / 0.24);
    out[p * 4] = Math.round(h * 255);
    out[p * 4 + 1] = Math.round(255 * (o.roughField + (o.roughRelief - o.roughField) * fr));
    out[p * 4 + 2] = 0; out[p * 4 + 3] = 255;
  }
  for (const t of [...res.sharp, ...res.wide]) t.dispose();
  // cavity / patina tone (linear multiplier for material.map): darker field, darkest in the cavity at the foot of
  // every raised form (box-blurred height minus height), bright frosted relief
  const hgt = new Float32Array(W * H);
  for (let p = 0; p < W * H; p++) hgt[p] = out[p * 4] / 255;
  const blurAxis = (src, r, horiz) => {
    const dst = new Float32Array(W * H), n = 2 * r + 1;
    for (let a = 0; a < (horiz ? H : W); a++) {
      let acc = 0;
      const at = (b) => { b = b < 0 ? 0 : b >= (horiz ? W : H) ? (horiz ? W : H) - 1 : b; return horiz ? src[a * W + b] : src[b * W + a]; };
      for (let b = -r; b <= r; b++) acc += at(b);
      for (let b = 0; b < (horiz ? W : H); b++) {
        dst[horiz ? a * W + b : b * W + a] = acc / n;
        acc += at(b + r + 1) - at(b - r);
      }
    }
    return dst;
  };
  const rB = Math.max(2, Math.round(W / 110));
  let hb = blurAxis(hgt, rB, true); hb = blurAxis(hb, rB, false); hb = blurAxis(hb, rB, true); hb = blurAxis(hb, rB, false);
  const col = new Uint8Array(W * H * 4);
  const fd = o.fieldTone ?? 0.4, cav = o.cavity ?? 0.6;
  for (let p = 0; p < W * H; p++) {
    const h = hgt[p], f = Math.min(1, Math.max(0, (h - 0.05) / 0.25));
    const c = Math.min(1, Math.max(0, (hb[p] - h) * 4));
    const v = (fd + (1 - fd) * f * f * (3 - 2 * f)) * (1 - cav * c);
    const g = Math.round(255 * v);
    col[p * 4] = g; col[p * 4 + 1] = g; col[p * 4 + 2] = g; col[p * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  const ctex = new THREE.DataTexture(col, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  ctex.colorSpace = THREE.NoColorSpace;
  ctex.wrapS = ctex.wrapT = THREE.ClampToEdgeWrapping;
  ctex.magFilter = THREE.LinearFilter; ctex.minFilter = THREE.LinearMipmapLinearFilter;
  ctex.generateMipmaps = true; ctex.anisotropy = 8; ctex.needsUpdate = true;
  tex.userData.tone = ctex;
  return tex;
}

/** discGeometry(r, n, { up = true, vFlip = false }): squircle-mapped grid disc in the XZ plane, uv = disc coords */
export function discGeometry(r, n, { up = true, vFlip = false } = {}) {
  const g = new THREE.PlaneGeometry(2, 2, n, n);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const xs = x * Math.sqrt(Math.max(0, 1 - (y * y) / 2)), ys = y * Math.sqrt(Math.max(0, 1 - (x * x) / 2));
    pos.setXYZ(i, xs * r, ys * r, 0);
    uv.setXY(i, 0.5 + xs / 2, vFlip ? 0.5 - ys / 2 : 0.5 + ys / 2);
  }
  g.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
  g.computeBoundingSphere();
  return g;
}

/** reededBand(r, h, reeds, depth, segs): open cylinder side with rounded reeds (normals from the geometry) */
function reededBand(r, h, reeds, depth, segs) {
  const g = new THREE.CylinderGeometry(r, r, h, segs, 1, true);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), a = Math.atan2(z, x);
    const k = (r - depth * (0.5 - 0.5 * Math.cos(a * reeds))) / r;
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------------------------------------ shaders
const GLOW_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GLOW_FS = /* glsl */ `
varying vec2 vUv; uniform vec3 uCol; uniform float uLevel;
void main() { vec2 q = (vUv - 0.5) * 2.0; float r2 = dot(q, q);
  float g = exp(-r2 * 7.0) * 0.8 + exp(-r2 * 40.0) * 1.2;
  gl_FragColor = vec4(uCol * g * uLevel, 1.0); }`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, CS = spec.coin, DS = spec.die;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const bake = { px: CS.bake.px, shoulder: CS.bake.shoulder, pillowRadius: CS.bake.pillowRadius };

  // ---------------------------------------------------------------- textures + coin materials (baked once)
  let texCache = null;
  function faceTextures() {
    if (!texCache) {
      texCache = {
        obv: bakeFace(OBVERSE, { ...bake, roughField: CS.roughField, roughRelief: CS.roughRelief, fieldTone: CS.fieldTone, cavity: CS.cavity }),
        rev: bakeFace(REVERSE, { ...bake, roughField: CS.roughField, roughRelief: CS.roughRelief, fieldTone: CS.fieldTone, cavity: CS.cavity }),
        dieObv: bakeFace(OBVERSE, { ...bake, roughField: DS.roughField, roughRelief: DS.roughRecess }),
      };
      for (const t of Object.values(texCache)) { stage.renderer.initTexture(t); stage.renderer.initTexture(t.userData.tone); }
    }
    return texCache;
  }
  const gold = (o = {}) => {
    const m = new THREE.MeshPhysicalMaterial({ color: CS.gold, metalness: 1, roughness: 1, envMapIntensity: CS.envIntensity, ...o });
    return m;
  };
  function coinMaterials({ displace = true } = {}) {
    const T = faceTextures(), h = COIN.relief;
    const face = (tex, name) => {
      const m = gold({ metalness: CS.metalness, envMapIntensity: CS.faceEnv, map: tex.userData.tone, roughnessMap: tex, bumpMap: tex, bumpScale: h * CS.bumpBoost, ...(displace ? { displacementMap: tex, displacementScale: h } : {}) });
      m.name = name; return m;
    };
    const side = gold({ roughness: 0.3, side: THREE.DoubleSide }); side.name = "coinEdge";
    return { obv: face(T.obv, displace ? "coinObverse" : "coinObverseFlat"), rev: face(T.rev, displace ? "coinReverse" : "coinReverseFlat"), side };
  }

  // ---------------------------------------------------------------- the room
  function room() {
    const g = new THREE.Group(); g.name = "room";
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), materials.floor);
    floor.rotation.x = -Math.PI / 2; floor.position.set(2, PRESS.bed.floor, -2); floor.receiveShadow = true; floor.name = "floor";
    g.add(floor);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), materials.wall);
    wall.position.set(2, 5, -6.5); wall.receiveShadow = true; wall.name = "wall";
    g.add(wall);
    return g;
  }

  // ---------------------------------------------------------------- the press
  function box(w, h, d, mat, x, y, z, name) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; if (name) m.name = name; return m;
  }
  function cyl(r, h, mat, x, y, z, name, segs = 64) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, segs), mat);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; if (name) m.name = name; return m;
  }
  function press() {
    const B = PRESS.bed, Cc = PRESS.collar, Dd = PRESS.die, Y = PRESS.yoke;
    const g = new THREE.Group(); g.name = "press";
    // pedestal + bed: a slab with a round hole for the collar (caps steel, sides painted mint)
    const sh = new THREE.Shape();
    sh.moveTo(B.x0, B.z0); sh.lineTo(B.x1, B.z0); sh.lineTo(B.x1, B.z1); sh.lineTo(B.x0, B.z1); sh.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 0, Cc.rOut - 0.004, 0, Math.PI * 2, true); sh.holes.push(hole);
    const bedGeo = new THREE.ExtrudeGeometry(sh, { depth: B.top - B.floor, bevelEnabled: false, curveSegments: 96 });
    bedGeo.rotateX(Math.PI / 2); bedGeo.translate(0, B.top, 0);
    const bed = new THREE.Mesh(bedGeo, [materials.steel, materials.paint]);
    bed.castShadow = bed.receiveShadow = true; bed.name = "bed";
    g.add(bed);
    // collar (brass ring, top just proud of the bed)
    const csh = new THREE.Shape(); csh.absarc(0, 0, Cc.rOut, 0, Math.PI * 2, false);
    const ch = new THREE.Path(); ch.absarc(0, 0, Cc.rIn, 0, Math.PI * 2, true); csh.holes.push(ch);
    const cGeo = new THREE.ExtrudeGeometry(csh, { depth: Cc.top - Cc.y0, bevelEnabled: false, curveSegments: 128 });
    cGeo.rotateX(Math.PI / 2); cGeo.translate(0, Cc.top, 0);
    const collar = new THREE.Mesh(cGeo, materials.steelDark); collar.castShadow = collar.receiveShadow = true; collar.name = "collar";
    g.add(collar);
    // lower die (rises in beat 4)
    const lower = cyl(PRESS.lowerDie.r - 0.001, PRESS.lowerDie.h, materials.steel, 0, -PRESS.lowerDie.h / 2, 0, "lowerDie", 96);
    g.add(lower);
    // feeder rails
    const Rl = PRESS.rails, zr = COIN.R * COIN.blankR + 0.012 + Rl.w / 2;
    for (const s of [-1, 1]) g.add(box(Rl.x1 - Rl.x0, Rl.h, Rl.w, materials.brass, (Rl.x0 + Rl.x1) / 2, B.top + Rl.h / 2, s * zr, "rail"));
    // posts
    const Po = PRESS.posts;
    for (const s of [-1, 1]) g.add(cyl(Po.r, Po.top - B.top, materials.steel, s * Po.x, (Po.top + B.top) / 2, Po.z, "post", 48));
    // the moving head: ram, crosshead, yoke arms, trunnions; the die swings in the yoke
    const head = new THREE.Group(); head.name = "head";
    head.add(cyl(PRESS.ram.r, PRESS.ram.top - Y.top, materials.steel, 0, (PRESS.ram.top + Y.top) / 2 + 0.05, 0, "ram", 64));
    const armX = Dd.r + Y.gap + Y.arm / 2;
    head.add(box(2 * armX + Y.arm, 0.1, 0.16, materials.brass, 0, Y.top + 0.05, 0, "crosshead"));
    for (const s of [-1, 1]) {
      head.add(box(Y.arm, Y.top - Dd.pivot + 0.06, 0.09, materials.brass, s * armX, (Y.top + Dd.pivot - 0.06) / 2, 0, "yokeArm"));
      const pin = cyl(0.03, Y.gap + 0.03, materials.steelDark, s * (Dd.r + Y.gap / 2), Dd.pivot, 0, "trunnion", 32);
      pin.rotation.z = Math.PI / 2; head.add(pin);
    }
    const tilt = new THREE.Group(); tilt.position.set(0, Dd.pivot, 0); tilt.name = "dieTilt";
    const spin = new THREE.Group(); spin.name = "dieSpin";
    tilt.add(spin); head.add(tilt);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(Dd.r, Dd.r, Dd.h, 96, 1, true), materials.steel);
    body.castShadow = true; body.name = "dieBody"; spin.add(body);
    const topCap = new THREE.Mesh(new THREE.CircleGeometry(Dd.r, 96), materials.steel);
    topCap.rotation.x = -Math.PI / 2; topCap.position.y = Dd.h / 2; spin.add(topCap);
    const ring = new THREE.Mesh(new THREE.RingGeometry(COIN.R, Dd.r, 96, 1), new THREE.MeshPhysicalMaterial({ color: DS.color, metalness: 1, roughness: 0.22, envMapIntensity: DS.envIntensity }));
    ring.material.name = "dieShoulder"; ring.rotation.x = Math.PI / 2; ring.position.y = -Dd.h / 2; spin.add(ring);
    const T = faceTextures();
    const dieMat = new THREE.MeshPhysicalMaterial({
      color: DS.color, metalness: 1, roughness: 1, envMapIntensity: DS.envIntensity,
      roughnessMap: T.dieObv, bumpMap: T.dieObv, bumpScale: -COIN.relief * CS.bumpBoost, displacementMap: T.dieObv, displacementScale: -COIN.relief,
    });
    dieMat.name = "dieFace";
    const face = new THREE.Mesh(discGeometry(COIN.R, CS.grid, { up: false, vFlip: true }), dieMat);
    face.position.y = -Dd.h / 2; face.name = "dieFace"; spin.add(face);
    g.add(head);
    g.userData = {
      head, tilt, spin, lower, face,
      /** set({ drop, tilt, spin, lift }) */
      set(s) {
        head.position.y = s.drop;
        tilt.rotation.x = -s.tilt;
        spin.rotation.y = s.spin;
        lower.position.y = -PRESS.lowerDie.h / 2 + s.lift;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the hero coin (blank -> struck)
  function heroCoin() {
    const g = new THREE.Group(); g.name = "heroCoin";
    const M = coinMaterials({ displace: true });
    const blankMat = gold({ roughness: CS.blankRough }); blankMat.name = "blank";
    const blank = new THREE.Mesh(new THREE.CylinderGeometry(COIN.R * COIN.blankR, COIN.R * COIN.blankR, COIN.T * COIN.blankT, 128), blankMat);
    blank.castShadow = blank.receiveShadow = true; blank.name = "blank";
    g.add(blank);
    const struck = new THREE.Group(); struck.name = "struck";
    const top = new THREE.Mesh(discGeometry(COIN.R - CS.reedDepth - 0.001, CS.grid, { up: true }), M.obv); top.position.y = COIN.T / 2;
    const bot = new THREE.Mesh(discGeometry(COIN.R - CS.reedDepth - 0.001, CS.grid, { up: false }), M.rev); bot.position.y = -COIN.T / 2;
    const side = new THREE.Mesh(reededBand(COIN.R, COIN.T + 2 * COIN.relief, CS.reeds, CS.reedDepth, CS.reeds * 6), M.side);
    const capGeo = new THREE.RingGeometry(COIN.R - CS.reedDepth - 0.002, COIN.R - CS.reedDepth, CS.reeds * 3, 1);
    const capTop = new THREE.Mesh(capGeo, M.side); capTop.rotation.x = -Math.PI / 2; capTop.position.y = COIN.T / 2 + COIN.relief - 0.0003;
    const capBot = new THREE.Mesh(capGeo, M.side); capBot.rotation.x = Math.PI / 2; capBot.position.y = -COIN.T / 2 - COIN.relief + 0.0003;
    for (const m of [top, bot, side, capTop, capBot]) { m.castShadow = true; m.receiveShadow = true; struck.add(m); }
    g.add(struck);
    g.userData = {
      blank, struck,
      /** set({ pos, rot, struck }) */
      set(s) {
        g.position.set(...s.pos);
        g.rotation.set(...s.rot);
        blank.visible = !s.struck; struck.visible = s.struck;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- bin, heap, chute, pour
  function bin() {
    const g = new THREE.Group(); g.name = "bin";
    const w = BIN.wall, H = BIN.top - BIN.floor, cx = (BIN.x0 + BIN.x1) / 2, cz = (BIN.z0 + BIN.z1) / 2, W = BIN.x1 - BIN.x0, D = BIN.z1 - BIN.z0;
    g.add(box(W + 2 * w, 0.04, D + 2 * w, materials.binSteel, cx, BIN.floor + 0.02, cz, "binFloor"));
    g.add(box(W + 2 * w, H, w, materials.binSteel, cx, BIN.floor + H / 2, BIN.z1 + w / 2, "binFront"));
    g.add(box(W + 2 * w, H, w, materials.binSteel, cx, BIN.floor + H / 2, BIN.z0 - w / 2, "binBack"));
    g.add(box(w, H, D, materials.binSteel, BIN.x0 - w / 2, BIN.floor + H / 2, cz, "binLeft"));
    g.add(box(w, H, D, materials.binSteel, BIN.x1 + w / 2, BIN.floor + H / 2, cz, "binRight"));
    // brass rim
    const rw = w + 0.03, rh = 0.035;
    g.add(box(W + 2 * rw, rh, rw, materials.brass, cx, BIN.top + rh / 2, BIN.z1 + w / 2, "rim"));
    g.add(box(W + 2 * rw, rh, rw, materials.brass, cx, BIN.top + rh / 2, BIN.z0 - w / 2, "rim"));
    g.add(box(rw, rh, D, materials.brass, BIN.x0 - w / 2, BIN.top + rh / 2, cz, "rim"));
    g.add(box(rw, rh, D, materials.brass, BIN.x1 + w / 2, BIN.top + rh / 2, cz, "rim"));
    // the mound under the coins (fills the gaps)
    const nx = 64, nz = 48, mg = new THREE.PlaneGeometry(W - 0.02, D - 0.02, nx, nz);
    mg.rotateX(-Math.PI / 2); mg.translate(cx, 0, cz);
    const mp = mg.attributes.position;
    for (let i = 0; i < mp.count; i++) mp.setY(i, Math.max(BIN.floor + 0.04, strike.heapY(mp.getX(i), mp.getZ(i)) - 0.035));
    mg.computeVertexNormals();
    const moundMat = new THREE.MeshStandardMaterial({ color: "#b98a38", metalness: 0.7, roughness: 0.5 }); moundMat.name = "mound";
    const mound = new THREE.Mesh(mg, moundMat); mound.receiveShadow = true; mound.name = "mound";
    g.add(mound);
    return g;
  }
  function chute() {
    const g = new THREE.Group(); g.name = "chute";
    const a = new THREE.Vector3(...CHUTE.back), b = new THREE.Vector3(...CHUTE.lip);
    const dir = b.clone().sub(a), L = dir.length(); dir.normalize();
    const body = new THREE.Group();
    body.add(box(CHUTE.w, 0.02, L + 0.1, materials.steel, 0, -0.01, 0, "chuteFloor"));
    for (const s of [-1, 1]) body.add(box(0.02, 0.11, L + 0.1, materials.brass, s * (CHUTE.w / 2 + 0.01), 0.045, 0, "chuteSide"));
    body.position.copy(a.clone().add(b).multiplyScalar(0.5));
    body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    g.add(body);
    g.userData = { dir, quat: body.quaternion.clone() };
    return g;
  }
  /** coinField(plan): instanced heap (static) + pour (per frame). userData.update(t) */
  function coinField(plan, chuteObj) {
    const g = new THREE.Group(); g.name = "coinField";
    const M = coinMaterials({ displace: false });
    const geo = new THREE.CylinderGeometry(COIN.R, COIN.R, COIN.T, 48, 1, false);
    const mats = [M.side, M.obv, M.rev];
    const heap = new THREE.InstancedMesh(geo, mats, plan.heapCoins.length);
    heap.name = "heapCoins"; heap.castShadow = true; heap.receiveShadow = true; heap.frustumCulled = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const qFlip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    plan.heapCoins.forEach((c, i) => {
      q.setFromEuler(e.set(...c.rot)); if (c.flip) q.multiply(qFlip);
      heap.setMatrixAt(i, m4.compose(v.set(...c.pos), q, one));
    });
    heap.instanceMatrix.needsUpdate = true;
    g.add(heap);
    const pour = new THREE.InstancedMesh(geo, mats, plan.pourCoins.length);
    pour.name = "pourCoins"; pour.castShadow = true; pour.receiveShadow = true; pour.frustumCulled = false;
    g.add(pour);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const qChute = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0).applyQuaternion(chuteObj.userData.quat));
    const axis = new THREE.Vector3(), qa = new THREE.Quaternion(), qr = new THREE.Quaternion();
    const rests = plan.pourCoins.map((c) => { const r = new THREE.Quaternion().setFromEuler(new THREE.Euler(...c.rest)); if (c.flip) r.multiply(qFlip); return r; });
    g.userData = {
      heap, pour,
      update(t) {
        plan.pourCoins.forEach((c, i) => {
          const s = plan.pourAt(c, t);
          if (!s.vis) { pour.setMatrixAt(i, zero); return; }
          if (s.phase === "chute") q.copy(qChute);
          else if (s.phase === "air") {
            axis.set(...c.axis).normalize();
            qa.setFromAxisAngle(axis, c.spin * s.tau);
            q.copy(qChute).premultiply(qa);
            const w = clamp((s.u - 0.72) / 0.28);
            if (w > 0) q.slerp(rests[i], w * w * (3 - 2 * w));
          } else q.copy(rests[i]);
          pour.setMatrixAt(i, m4.compose(v.set(...s.pos), q, one));
        });
        pour.instanceMatrix.needsUpdate = true;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the flash
  function flash() {
    const g = new THREE.Group(); g.name = "flash";
    const mat = new THREE.ShaderMaterial({ uniforms: { uCol: { value: lin(spec.flash.color) }, uLevel: { value: 0 } }, vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    mat.name = "flashGlow";
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(spec.flash.size, spec.flash.size), mat);
    glow.renderOrder = 5; glow.userData.noDepth = true; glow.position.set(0, COIN.T, 0);
    g.add(glow);
    const light = new THREE.PointLight(spec.flash.color, 0, 0, 2); light.position.set(0, 0.08, 0.3); g.add(light);
    g.userData = {
      /** set(level, camera) */
      set(k, camera) {
        mat.uniforms.uLevel.value = spec.flash.glow * k;
        glow.visible = k > 0.002;
        glow.quaternion.copy(camera.quaternion);
        light.intensity = spec.flash.light * k;
        if (post?.passes?.bloom) post.set({ bloom: { strength: spec.post.bloom.strength + spec.flash.bloom * k } });
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: bottom-centre plate, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - 130;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(10,20,30,0.3)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 20); x.stroke();
      // a little coin as the accent: gold disc with a reeded ring
      const cx = ox + 52, cy = oy + ph / 2;
      x.fillStyle = Q.dot; x.beginPath(); x.arc(cx, cy, 25, 0, Math.PI * 2); x.fill();
      x.strokeStyle = Q.plate; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, 18, 0, Math.PI * 2); x.stroke();
      const tx = ox + 96;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 8, pw - (tx - ox) - 10, ph - 16); x.clip();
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

  const props = { room, press, heroCoin, bin, chute, coinField, flash, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: strike, motion: strike, helpers: { bakeFace, discGeometry, OBVERSE, REVERSE },
  };
}
