// styles/slate-network/style.js — "Slate Network": news-explainer map graphics on a charcoal slab. The look lives in
// spec.js; WHERE the coasts, countries, nodes and routes are and WHEN each line grows or dies lives in network-plan.js
// (THREE-free, shared with the SCORE). This file turns a plan into pictures:
//   - slab(plan):      the map as one displaced, vertex-coloured, lit mesh (sea flat at 0, land a hair above it with
//                      faint hills), receiving the soft shadows of everything that floats above it.
//   - glowLayer():     ONE instanced screen-space ribbon mesh per family (links, their glow on the slab, country outlines,
//                      box outlines, the island outline). Exact pixel widths, analytic AA, a bright core plus a gaussian
//                      halo, per-path uniform arrays: grown length (draw-on at constant speed), level (dimming) and the
//                      cut wave (dead to `dead` behind a bright front). MAX blending: bundles never double up.
//   - network(plan):   the links + their slab glow + node boxes (dark floating blocks with glowing square outlines).
//   - outlines(plan):  the two rivals' outlines draped on the land, and the choke island's outline (amber).
//   - countryLabel():  two-tier condensed caps lying on the map, floating a little above it, with a soft shadow
//                      decal on the land; both wipe in left to right.
//   - islePlate():     the cream plate (a thin lit block, real shadow) that names the choke island.
//   - caption():       one overlay plate bottom centre; labels roll up like a counter wheel at each beat start.
// Props never animate themselves: the scene calls update(...) from renderAt.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { clamp, smoothstep, ease } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas } from "../../kit/canvas.js";
import * as plan from "./network-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const MAXBLEND = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

// ======================================================================== glow ribbon shader
const GLOW_VS = /* glsl */ `
attribute vec3 iA; attribute vec3 iB; attribute vec2 iS; attribute vec2 iD; attribute float iI;
uniform vec2 uRes; uniform float uExt; uniform float uBias;
varying vec2 vP; varying vec2 vA; varying vec2 vB; varying vec2 vS; varying vec2 vD; varying float vI;
void main() {
  vec4 a = modelViewMatrix * vec4(iA, 1.0);
  vec4 b = modelViewMatrix * vec4(iB, 1.0);
  a.xyz += normalize(-a.xyz) * uBias; b.xyz += normalize(-b.xyz) * uBias;
  vec4 ca = projectionMatrix * a; vec4 cb = projectionMatrix * b;
  vec2 hr = uRes * 0.5;
  vec2 sa = ca.xy / ca.w * hr; vec2 sb = cb.xy / cb.w * hr;
  vec2 d = sb - sa; float L = length(d);
  vec2 dir = L > 1e-4 ? d / L : vec2(1.0, 0.0);
  vec2 nr = vec2(-dir.y, dir.x);
  vec2 p = (position.x < 0.5 ? sa - dir * uExt : sb + dir * uExt) + nr * position.y * uExt;
  vec4 c = position.x < 0.5 ? ca : cb;
  gl_Position = vec4(p / hr * c.w, c.z, c.w);
  vP = p; vA = sa; vB = sb; vS = iS; vD = iD; vI = iI;
}`;
const GLOW_FS = /* glsl */ `
uniform vec3 uColor[NP]; uniform float uHead[NP]; uniform float uLevel[NP]; uniform float uWave[NP];
uniform float uCore; uniform float uHalo; uniform float uCoreGain; uniform float uHaloGain;
uniform float uDead; uniform float uFlash; uniform float uFlashLen; uniform float uSoft;
varying vec2 vP; varying vec2 vA; varying vec2 vB; varying vec2 vS; varying vec2 vD; varying float vI;
void main() {
  int i = int(vI + 0.5);
  float head = uHead[i];
  float lvl0 = uLevel[i];
  if (head <= vS.x || lvl0 <= 0.0005) discard;
  vec2 ab = vB - vA; float L2 = dot(ab, ab);
  float hRaw = L2 > 1e-6 ? dot(vP - vA, ab) / L2 : 0.0;
  float ds = vS.y - vS.x;
  float hEnd = (head < vS.y && ds > 1e-7) ? (head - vS.x) / ds : 1.0;
  float h = clamp(hRaw, 0.0, hEnd);
  float d = length(vP - (vA + ab * h));
  float core = clamp(uCore * 0.5 + 0.5 - d, 0.0, 1.0);
  float halo = exp(-(d * d) / (uHalo * uHalo));
  float dist = mix(vD.x, vD.y, clamp(hRaw, 0.0, 1.0));   // m from the choke along the line (< 0: not on a trunk)
  float r = uWave[i];
  float on = step(0.0, r) * step(0.0, dist);
  float dead = on * clamp((r - dist) / uSoft, 0.0, 1.0);
  float x = (r - dist) / (r > dist ? uFlashLen : uFlashLen * 0.3);
  float flash = on * exp(-x * x);
  float lvl = lvl0 * mix(1.0, uDead, dead);
  vec3 rgb = uColor[i] * (core * uCoreGain + halo * uHaloGain) * lvl
           + vec3(1.0, 0.9, 0.8) * flash * lvl0 * (core * uFlash + halo * uFlash * 0.22);
  if (max(rgb.r, max(rgb.g, rgb.b)) < 0.0008) discard;
  gl_FragColor = vec4(rgb, 1.0);
}`;

/**
 * glowLayer(stage, paths, look, { bias, renderOrder, depthTest }) -> Mesh (InstancedBufferGeometry)
 *   paths: [{ pts: [[x,y,z], ...], s: [cum m per vertex], d: [m from the choke per vertex] | null, color }]
 *   look:  { core px, halo px (gaussian sigma), coreGain, haloGain, dead, flash, flashLen, soft }
 *   userData.set(i, { head, level, wave, color }) per path; userData.n
 */
export function glowLayer(stage, paths, look, o = {}) {
  const segs = [];
  paths.forEach((p, pi) => {
    for (let k = 1; k < p.pts.length; k++) {
      const d0 = p.d ? p.d[k - 1] : -1, d1 = p.d ? p.d[k] : -1;
      segs.push([p.pts[k - 1], p.pts[k], p.s[k - 1], p.s[k], d0, d1, pi]);
    }
  });
  const n = segs.length;
  const A = new Float32Array(n * 3), B = new Float32Array(n * 3), S = new Float32Array(n * 2), D = new Float32Array(n * 2), I = new Float32Array(n);
  segs.forEach(([a, b, s0, s1, d0, d1, pi], k) => {
    A.set(a, k * 3); B.set(b, k * 3); S.set([s0, s1], k * 2); D.set([d0, d1], k * 2); I[k] = pi;
  });
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.BufferGeometry();
  quad.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]), 3));
  quad.setIndex([0, 2, 1, 2, 3, 1]);
  geo.index = quad.index;
  geo.setAttribute("position", quad.attributes.position);
  geo.setAttribute("iA", new THREE.InstancedBufferAttribute(A, 3));
  geo.setAttribute("iB", new THREE.InstancedBufferAttribute(B, 3));
  geo.setAttribute("iS", new THREE.InstancedBufferAttribute(S, 2));
  geo.setAttribute("iD", new THREE.InstancedBufferAttribute(D, 2));
  geo.setAttribute("iI", new THREE.InstancedBufferAttribute(I, 1));
  geo.instanceCount = n;
  const NP = Math.max(1, paths.length);
  const core = look.core ?? 0, halo = look.halo ?? 6;
  const mat = new THREE.ShaderMaterial({
    vertexShader: GLOW_VS,
    fragmentShader: GLOW_FS,
    defines: { NP },
    uniforms: {
      uRes: { value: new THREE.Vector2(stage.width, stage.height) },
      uExt: { value: core * 0.5 + halo * 2.6 + 1.5 },
      uBias: { value: o.bias ?? 0.03 },
      uColor: { value: paths.map((p) => new THREE.Color(p.color ?? "#ffffff")) },
      uHead: { value: new Float32Array(NP).fill(1e6) },
      uLevel: { value: new Float32Array(NP).fill(1) },
      uWave: { value: new Float32Array(NP).fill(-1) },
      uCore: { value: core }, uHalo: { value: halo },
      uCoreGain: { value: look.coreGain ?? 0 }, uHaloGain: { value: look.haloGain ?? 0.5 },
      uDead: { value: look.dead ?? 0.15 }, uFlash: { value: look.flash ?? 0 }, uFlashLen: { value: look.flashLen ?? 0.5 }, uSoft: { value: look.soft ?? 0.25 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: o.depthTest !== false,
    side: THREE.DoubleSide,
    ...MAXBLEND,
  });
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = o.renderOrder ?? 3;
  mesh.name = o.name ?? "glowLayer";
  const U = mat.uniforms;
  mesh.userData = {
    n: paths.length,
    set(i, q) {
      if (q.head !== undefined) U.uHead.value[i] = q.head;
      if (q.level !== undefined) U.uLevel.value[i] = q.level;
      if (q.wave !== undefined) U.uWave.value[i] = q.wave;
      if (q.color !== undefined) U.uColor.value[i].copy(q.color);
    },
  };
  return mesh;
}

/** subdivide a 3D polyline into pieces of at most `step` m (keeps vertices), returning pts + interpolated s and d */
function densify(pts, s, d, step) {
  const P = [pts[0]], Sx = [s[0]], Dx = d ? [d[0]] : null;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const m = Math.max(1, Math.ceil(L / step));
    for (let j = 1; j <= m; j++) {
      const u = j / m;
      P.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]);
      Sx.push(s[k - 1] + (s[k] - s[k - 1]) * u);
      if (Dx) Dx.push(d[k - 1] + (d[k] - d[k - 1]) * u);
    }
  }
  return { pts: P, s: Sx, d: Dx };
}

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const P = spec.palette;
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const C = (hex) => new THREE.Color(hex);
  const sideColor = { coral: P.coral, sky: P.sky, choke: P.cream };

  // ---------------------------------------------------------------- the slab (terrain)
  function slab(pl) {
    const Q = spec.slab, F = pl.fields;
    const w = Q.x1 - Q.x0, d = Q.z1 - Q.z0;
    const nx = Math.round(w / Q.step), nz = Math.round(d / Q.step);
    const geo = new THREE.PlaneGeometry(w, d, nx, nz);
    geo.rotateX(-Math.PI / 2);
    geo.translate((Q.x0 + Q.x1) / 2, 0, (Q.z0 + Q.z1) / 2);
    const pos = geo.attributes.position, cnt = pos.count;
    const col = new Float32Array(cnt * 3);
    const cG = C(P.ground), cL = C(P.land), cH = C(P.landHi), tmp = new THREE.Color();
    const hMax = pl.L.height.plateau + pl.L.height.relief;
    for (let i = 0; i < cnt; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const f = F.land(x, z);
      const y = F.height(x, z);
      pos.setY(i, y);
      const land = smoothstep(-0.03, 0.06, f);
      const hi = clamp((y - pl.L.height.plateau) / (hMax - pl.L.height.plateau), 0, 1);
      tmp.copy(cG).lerp(cL, land).lerp(cH, land * hi * 0.8);
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.95, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = "slab";
    // the slab's thickness: a dark skirt under the edge (only ever seen if a shot strays past the map)
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(w, Q.thickness, d), new THREE.MeshStandardMaterial({ color: P.ground, roughness: 1 }));
    skirt.position.set((Q.x0 + Q.x1) / 2, -Q.thickness / 2 - 0.002, (Q.z0 + Q.z1) / 2);
    const g = new THREE.Group();
    g.add(mesh, skirt);
    g.name = "slabGroup";
    stage.scene.add(g);
    return g;
  }

  // ---------------------------------------------------------------- the network: links, slab glow, node boxes
  function network(pl) {
    const G = spec.glow, F = pl.fields, h = pl.hover;
    const linePaths = pl.lines.map((l) => ({
      pts: l.pts.map(([x, z]) => [x, h, z]), s: l.s.slice(), d: l.kind === "trunk" ? l.s.map((s) => Math.abs(s - l.sX)) : null,
      color: sideColor[l.side],
    }));
    const groundPaths = linePaths.map((p) => {
      const q = densify(p.pts, p.s, p.d, 0.2);
      return { ...q, pts: q.pts.map(([x, , z]) => [x, F.height(x, z) + 0.015, z]), color: p.color };
    });
    const lines = glowLayer(stage, linePaths, G.line, { name: "links", renderOrder: 5, bias: 0.03 });
    const glow = glowLayer(stage, groundPaths, { core: 0, halo: G.ground.halo, coreGain: 0, haloGain: G.ground.gain, dead: G.line.dead, flash: G.line.flash * 0.18, flashLen: G.line.flashLen, soft: G.line.soft }, { name: "linkGlow", renderOrder: 1, bias: 0.12 });
    stage.scene.add(lines, glow);
    // node boxes
    const bodyMat = new THREE.MeshStandardMaterial({ color: P.box, roughness: 0.7, metalness: 0 });
    const boxes = pl.nodes.map((n) => {
      const top = new THREE.MeshStandardMaterial({ color: P.boxTop, roughness: 0.6, metalness: 0, emissive: new THREE.Color(0, 0, 0) });
      const m = new THREE.Mesh(new THREE.BoxGeometry(n.box, 0.24, n.box), [bodyMat, bodyMat, top, bodyMat, bodyMat, bodyMat]);
      m.castShadow = true; m.receiveShadow = false;
      m.position.set(n.at[0], h + 0.04, n.at[1]);
      m.name = `node:${n.id}`;
      m.userData.top = top;
      stage.scene.add(m);
      return m;
    });
    const boxPaths = pl.nodes.map((n) => {
      const a = n.box / 2, y = h + 0.162, [x, z] = n.at;
      const pts = [[x - a, y, z - a], [x + a, y, z - a], [x + a, y, z + a], [x - a, y, z + a], [x - a, y, z - a]];
      return { pts, s: [0, 1, 2, 3, 4].map((k) => k * n.box), d: null, color: P.idle };
    });
    const boxLines = glowLayer(stage, boxPaths, G.box, { name: "boxOutlines", renderOrder: 6, bias: 0.07 });
    stage.scene.add(boxLines);
    const cIdle = C(P.idle), cSide = { coral: C(P.coral), sky: C(P.sky), choke: C(P.cream) }, cAmber = C(P.amber), tmp = new THREE.Color();
    /**
     * update(t, s): s = { dim (0..1 level of everything not the island), boxIn(n) -> 0..1 pop, isle (0..1 amber on the
     *   choke box), isleOut (0..1 the choke box's light is out) }
     */
    function update(t, s) {
      pl.lines.forEach((l, i) => {
        const head = pl.headAt(l, t) + (t >= l.t0 ? 0.001 : 0);
        const lev = t >= l.t0 ? s.dim : 0;
        const wave = pl.waveOf(l, t);
        lines.userData.set(i, { head, level: lev, wave });
        glow.userData.set(i, { head, level: lev, wave });
      });
      pl.nodes.forEach((n, i) => {
        const pop = s.boxIn(n);
        const b = boxes[i];
        b.visible = pop > 0.001;
        b.scale.set(Math.max(0.001, pop), Math.max(0.001, pop), Math.max(0.001, pop));
        const lit = smoothstep(n.lit, n.lit + 0.3, t);
        const flash = Math.exp(-Math.pow((t - n.lit - 0.08) / 0.18, 2));
        const deadK = Number.isFinite(n.dies) ? smoothstep(n.dies, n.dies + 0.25, t) : 0;
        let level, color;
        if (n.side === "choke") {
          tmp.copy(cIdle).lerp(cSide.choke, lit).lerp(cAmber, s.isle);
          color = tmp;
          level = (0.55 + 0.45 * lit + 0.9 * flash * lit) * (1 - 0.88 * s.isleOut);
        } else {
          tmp.copy(cIdle).lerp(cSide[n.litSide], lit);
          color = tmp;
          level = (0.55 + 0.45 * lit + 0.9 * flash * lit) * s.dim * (1 - 0.85 * deadK);
        }
        boxLines.userData.set(i, { head: pop >= 1 ? 1e6 : pop * 4 * n.box, level: pop > 0.001 ? level : 0, color });
        const glowTop = n.side === "choke" ? (0.1 * lit + 0.22 * s.isle) * (1 - s.isleOut) : 0.04 * lit * s.dim * (1 - deadK);
        b.userData.top.emissive.copy(color).multiplyScalar(glowTop);
      });
    }
    return { lines, glow, boxes, boxLines, update };
  }

  // ---------------------------------------------------------------- outlines (country + choke island)
  function outlines(pl) {
    const G = spec.glow, F = pl.fields;
    const drape = (loop, lift) => {
      const pts = loop.map(([x, z]) => [x, F.height(x, z) + lift, z]);
      const s = [0];
      for (let k = 1; k < pts.length; k++) s.push(s[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][2] - pts[k - 1][2]));
      return { pts, s };
    };
    const names = Object.keys(pl.L.countries);
    const cPaths = names.map((nm) => ({ ...drape(pl.outlines[nm], 0.03), d: null, color: sideColor[pl.L.countries[nm].side] }));
    const countries = glowLayer(stage, cPaths, G.outline, { name: "countryOutlines", renderOrder: 4, bias: 0.08 });
    const iso = drape(pl.outlines.choke, 0.03);
    const isle = glowLayer(stage, [{ ...iso, d: null, color: P.amber }], G.isle, { name: "isleOutline", renderOrder: 4, bias: 0.08 });
    stage.scene.add(countries, isle);
    const lens = cPaths.map((p) => p.s[p.s.length - 1]);
    /** update({ draw: [0..1 per country], level, isleDraw, isleLevel }) */
    function update(q) {
      names.forEach((nm, i) => countries.userData.set(i, { head: q.draw[i] >= 1 ? 1e6 : q.draw[i] * lens[i], level: q.draw[i] > 0 ? q.level : 0 }));
      isle.userData.set(0, { head: q.isleDraw >= 1 ? 1e6 : q.isleDraw * iso.s[iso.s.length - 1], level: q.isleDraw > 0 ? q.isleLevel : 0 });
    }
    return { countries, isle, names, lens, update };
  }

  // ---------------------------------------------------------------- flat map labels (two tiers) + shadow decals
  const LBL = spec.labels;
  const lightDir = (() => { const k = spec.lights.find((l) => l.id === "key"); const p = k.position; return [p[0] / p[1], p[2] / p[1]]; })();
  function textCanvas(text, capPx, color, { shadow = false } = {}) {
    const font = `${LBL.weight} ${Math.round(capPx / 0.7)}px ${LBL.font}`;
    const probe = newCanvas(8, 8).getContext("2d");
    probe.font = font;
    const m = probe.measureText(text);
    const capH = probe.measureText("H").actualBoundingBoxAscent || capPx;
    const pad = shadow ? LBL.shadow.blur * 2 + 8 : 12;
    const W = Math.ceil(m.width + pad * 2), H = Math.ceil(capH * 1.32 + pad * 2);
    const c = newCanvas(W, H), x = c.getContext("2d");
    x.font = font; x.textBaseline = "alphabetic"; x.textAlign = "left";
    if (shadow) { x.filter = `blur(${LBL.shadow.blur * 0.5}px)`; x.fillStyle = "#000000"; }
    else x.fillStyle = color;
    x.fillText(text, pad, pad + capH * 1.08);
    return { canvas: c, W, H, capH, pad, baseY: pad + capH * 1.08 };
  }
  const LABEL_FS = /* glsl */ `
uniform sampler2D map; uniform float uWipe; uniform float uLevel; uniform float uOpacity; uniform float uShadow;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv);
  float w = smoothstep(vUv.x - 0.06, vUv.x, uWipe * 1.08 - 0.02);
  float a = c.a * w * uOpacity;
  if (a < 0.003) discard;
  vec3 rgb = uShadow > 0.5 ? vec3(0.0) : c.rgb * uLevel;
  gl_FragColor = vec4(rgb, a);
  #include <colorspace_fragment>
}`;
  const LABEL_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  function labelPlane(tc, capWorld, { shadow = false, renderOrder = 3 } = {}) {
    const s = capWorld / tc.capH;
    const geo = new THREE.PlaneGeometry(tc.W * s, tc.H * s);
    // anchor: left end of the cap baseline at the origin (canvas row baseY; the plane's top edge is canvas row 0)
    geo.translate(tc.W * s / 2 - tc.pad * s, tc.baseY * s - tc.H * s / 2, 0);
    const tex = new THREE.CanvasTexture(tc.canvas);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.ShaderMaterial({
      vertexShader: LABEL_VS, fragmentShader: LABEL_FS,
      uniforms: { map: { value: tex }, uWipe: { value: 0 }, uLevel: { value: 1 }, uOpacity: { value: shadow ? LBL.shadow.opacity : 1 }, uShadow: { value: shadow ? 1 : 0 } },
      transparent: true, depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = renderOrder;
    return m;
  }
  /** countryLabel(pl, name) -> { group, update(wipeSmall, wipeBig, level) }: lies flat on the map (north up) */
  function countryLabel(pl, name) {
    const Q = LBL[name], F = pl.fields, color = sideColor[pl.L.countries[name].side];
    const [x0, z0] = Q.at;
    const tiers = [
      { text: Q.small, cap: Q.smallCap, dz: -(Q.cap + Q.smallCap * 0.6) },
      { text: Q.big, cap: Q.cap, dz: 0 },
    ];
    const capPxFor = (cap) => Math.round(cap * 240);
    // the land under the label: float a fixed distance above its highest point
    let top = 0;
    for (let i = 0; i <= 24; i++) for (let j = 0; j <= 8; j++) top = Math.max(top, F.height(x0 + i * 0.16, z0 - 1.4 + j * 0.2));
    const y = top + LBL.hover;
    const group = new THREE.Group();
    const parts = tiers.map((tr) => {
      const tc = textCanvas(tr.text, capPxFor(tr.cap), color);
      const ts = textCanvas(tr.text, capPxFor(tr.cap), color, { shadow: true });
      const lab = labelPlane(tc, tr.cap, { renderOrder: 3 });
      lab.rotation.x = -Math.PI / 2;
      lab.position.set(x0, y, z0 + tr.dz);
      const sh = labelPlane(ts, tr.cap, { shadow: true, renderOrder: 2 });
      sh.rotation.x = -Math.PI / 2;
      // the decal sits on the land where the key light throws the floating label: offset away from the light
      sh.position.set(x0 - lightDir[0] * LBL.hover, top + 0.012, z0 + tr.dz - lightDir[1] * LBL.hover);
      group.add(lab, sh);
      return { lab, sh };
    });
    group.name = `label:${name}`;
    stage.scene.add(group);
    function update(wSmall, wBig, level) {
      [wSmall, wBig].forEach((w, k) => {
        const { lab, sh } = parts[k];
        lab.visible = sh.visible = w > 0.001 && level > 0.001;
        lab.material.uniforms.uWipe.value = w; sh.material.uniforms.uWipe.value = w;
        lab.material.uniforms.uLevel.value = LBL.level * level;
        lab.material.uniforms.uOpacity.value = clamp(level * 1.6, 0, 1);
        sh.material.uniforms.uOpacity.value = LBL.shadow.opacity * level;
      });
    }
    return { group, update, y };
  }

  // ---------------------------------------------------------------- the island's cream plate (a thin lit block)
  function islePlate() {
    const Q = spec.plate;
    const px = 512 / Q.w, W = 512, H = Math.round(Q.d * px);
    const c = newCanvas(W, H), x = c.getContext("2d");
    x.fillStyle = P.cream; x.fillRect(0, 0, W, H);
    const fBig = `${LBL.weight} ${Math.round(Q.cap * px / 0.7)}px ${LBL.font}`, fSmall = `${LBL.weight} ${Math.round(Q.smallCap * px / 0.7)}px ${LBL.font}`;
    x.textAlign = "center"; x.textBaseline = "alphabetic";
    x.font = fSmall; x.fillStyle = "#b8650f";
    x.fillText(Q.small, W / 2, H * 0.36);
    x.font = fBig; x.fillStyle = P.plateText;
    x.fillText(Q.big, W / 2, H * 0.84);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    // the face is a flat solid plate (unlit: exact cream, kept under the bloom threshold); the block's edges are lit
    const topMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(Q.face, Q.face, Q.face) });
    const sideMat = new THREE.MeshStandardMaterial({ color: "#cfc8b3", roughness: 0.85, metalness: 0 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(Q.w, Q.t, Q.d), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    m.castShadow = true;
    const pivot = new THREE.Group();
    pivot.position.set(Q.at[0], Q.y, Q.at[1]);
    pivot.rotation.x = Q.tilt; // top face leans toward the camera (south)
    pivot.add(m);
    pivot.name = "islePlate";
    stage.scene.add(pivot);
    /** update(pop 0..1 (outBack scale), level 0..1) */
    function update(pop, level) {
      pivot.visible = pop > 0.001;
      const s = Math.max(0.001, pop);
      pivot.scale.set(s, s, s);
      topMat.color.setScalar(Q.face * (0.35 + 0.65 * level));
      sideMat.color.set("#cfc8b3").multiplyScalar(0.35 + 0.65 * level);
    }
    return { pivot, update };
  }

  // ---------------------------------------------------------------- caption plate (overlay, bottom centre)
  function caption() {
    const Q = spec.caption;
    const m = 10, Wc = Q.w + 2 * m, Hc = Q.h + 2 * m;
    const plate = screenCanvas(stage, Wc, Hc, (x) => {
      x.fillStyle = Q.plate; x.fillRect(m, m, Q.w, Q.h);
    }, { upload: true, willReadFrequently: true });
    plate.userData.place(Q.x - m, Q.y - m);
    plate.userData.set({ v: 1 });
    plate.userData.opacity(1);
    plate.renderOrder = 10;
    const rollH = Math.round(Q.h * 0.8);
    const texts = [0, 1].map(() => {
      const c = screenCanvas(stage, Wc, Hc, (x, Wd, Hd, st) => {
        if (!st.text) return;
        x.save();
        x.beginPath(); x.rect(m, m, Q.w, Q.h); x.clip();
        x.font = `${Q.weight} ${Q.cap}px ${Q.font}`;
        x.fillStyle = Q.text; x.textAlign = "center"; x.textBaseline = "middle";
        if ("letterSpacing" in x) x.letterSpacing = "1px";
        x.fillText(st.text.toUpperCase(), m + Q.w / 2, m + Q.h / 2 + 3 + (st.dy ?? 0));
        x.restore();
      }, { upload: true, willReadFrequently: true });
      c.renderOrder = 11;
      c.userData.place(Q.x - m, Q.y - m);
      return c;
    });
    /**
     * show(labels, t): label i is shown from its `on`; the change rolls over [on, on + roll] (old rolls up out of the
     * plate window, new rolls up into it, clipped, never overprinting). Exactly one label at every instant.
     */
    function show(labels, t) {
      const roll = Q.roll;
      let i = 0;
      for (let k = 1; k < labels.length; k++) if (t >= labels[k].on) i = k;
      const u = i === 0 ? 1 : smoothstep(labels[i].on, labels[i].on + roll, t);
      const cur = texts[i % 2], prev = texts[(i + 1) % 2];
      if (u >= 1) {
        cur.userData.set({ text: labels[i].text, dy: 0 }); cur.userData.opacity(1);
        prev.userData.set({ text: "" }); prev.userData.opacity(0);
      } else {
        const qz = (v) => Math.round(v * 2) / 2;
        prev.userData.set({ text: labels[i - 1].text, dy: qz(-u * rollH) }); prev.userData.opacity(1);
        cur.userData.set({ text: labels[i].text, dy: qz((1 - u) * rollH) }); cur.userData.opacity(1);
      }
      return i;
    }
    return { plate, texts, show };
  }

  const props = { slab, network, outlines, countryLabel, islePlate, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    helpers: { glowLayer, densify }, plan, motion: plan,
  };
}
