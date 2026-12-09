// styles/marquetry/style.js — "Marquetry" (style contract, kit-api §3).
//
// Every piece of veneer is a thin extrusion of a planner polygon (veneer.js) laid flat in the XZ plane, with a
// MeshPhysicalMaterial whose fragment shader is patched (one shared onBeforeCompile, so one program) to draw the wood:
// a grain angle, ring frequency, slow warp, long streaks, AA-faded pores and an optional ripple figure, all in the
// piece's OWN coordinates, so a piece keeps its grain while it is sawn out, lifted and dropped. The same patch applies
// oil: a front line (uniform) with a wavy edge; behind it the colour deepens and saturates and a clearcoat appears, and
// a narrow wet band rides just behind the front. Props never animate themselves: each has userData.update(t) that reads
// the plan for t.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, canvasTexture } from "../../kit/textures.js";
import { clamp, ease, rng } from "../../kit/time.js";
import * as veneer from "./veneer.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex) => new THREE.Color(hex);

// ------------------------------------------------------------------------------------------------ the wood patch
const WOOD_VS_PARS = /* glsl */ `varying vec2 vPic;`;
const WOOD_FS_PARS = /* glsl */ `
varying vec2 vPic;
uniform vec3 uC0, uC1, uC2;
uniform vec4 uGr;      // grain angle, ring freq (1/m), warp (m), contrast
uniform vec4 uGr2;     // seed, figure amount, figure freq, pore amount
uniform float uPoreF;
uniform float uOilX, uWetOn;
uniform vec4 uDry;     // grey, lift, scale, rough
uniform vec4 uOil;     // gamma, sat, scale, rough
uniform vec3 uTint;
uniform vec4 uWet;     // width, rough, front softness, coat
float wHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x), u.y);
}`;
const WOOD_FS_COLOR = /* glsl */ `
#include <color_fragment>
vec2 gd = vec2(cos(uGr.x), sin(uGr.x));
float ga = dot(vPic, gd), gc = dot(vPic, vec2(-gd.y, gd.x));
vec2 sp = vec2(ga, gc) + vec2(uGr2.x * 7.31, uGr2.x * 3.17);
float warp = wNoise(sp * vec2(1.7, 3.2)) * 0.65 + wNoise(sp * vec2(4.3, 9.1)) * 0.35;
float wave = uGr2.y * sin(ga * uGr2.z + warp * 3.0 + uGr2.x);   // figure: rippled (wavy) grain lines
float ring = (gc + warp * uGr.z + wave) * uGr.y;
float fwR = fwidth(ring);
float band = 0.5 + 0.5 * sin(6.2831853 * ring);
band = mix(band, 0.5, clamp(fwR * 1.4, 0.0, 1.0));
float late = smoothstep(0.55, 0.97, band);
float streak = wNoise(vec2(ga * 2.3, gc * 48.0) + sp);
float pz = gc * uPoreF;
float fwP = fwidth(pz);
float pore = (wNoise(vec2(ga * 38.0, pz) + sp) - 0.5) * (1.0 - clamp(fwP * 0.9, 0.0, 1.0));
float k = 0.56 + (streak - 0.5) * 0.6 * uGr.w - late * 0.42 * uGr.w + pore * uGr2.w * 2.0;
k = clamp(k, 0.0, 1.0);
vec3 wc = mix(mix(uC0, uC1, clamp(k * 2.0, 0.0, 1.0)), uC2, clamp(k * 2.0 - 1.0, 0.0, 1.0));
const vec3 LUMW = vec3(0.2126, 0.7152, 0.0722);
float wl = dot(wc, LUMW);
vec3 dryC = mix(wc, vec3(wl), uDry.x) * uDry.z + uDry.y;
vec3 richC = pow(max(wc, vec3(0.0)), vec3(uOil.x));
float rl = dot(richC, LUMW);
richC = max(mix(vec3(rl), richC, uOil.y), vec3(0.0)) * uTint * uOil.z;
float oFront = uOilX + 0.028 * sin(vPic.y * 10.0 + 1.3) + 0.012 * sin(vPic.y * 29.0 + 0.4);
float oilK = smoothstep(oFront + uWet.z, oFront - uWet.z, vPic.x);
float wetK = uWetOn * oilK * exp(-max(oFront - vPic.x, 0.0) / max(uWet.x, 1e-4));
diffuseColor.rgb = mix(dryC, richC, oilK) * (1.0 - 0.12 * wetK);
`;
const WOOD_FS_ROUGH = /* glsl */ `
float roughnessFactor = mix(mix(uDry.w, uOil.w, oilK), uWet.y, wetK);
`;
const WOOD_FS_COAT = /* glsl */ `
#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat = uWet.w * oilK;
material.clearcoatRoughness = mix(0.22, 0.12, wetK);
#endif
`;
// ONE function object for every wood material -> one program; uniforms come from this material's userData.wood
function woodCompile(shader) {
  Object.assign(shader.uniforms, this.userData.wood);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${WOOD_VS_PARS}`)
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPic = vec2(position.x, -position.z);");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${WOOD_FS_PARS}`)
    .replace("#include <color_fragment>", WOOD_FS_COLOR)
    .replace("#include <roughnessmap_fragment>", WOOD_FS_ROUGH)
    .replace("#include <lights_physical_fragment>", WOOD_FS_COAT);
}

/** flat ribbon along a 2D polyline (panel coords -> XZ at height y); non-indexed, 6 vertices per segment */
function ribbonGeometry(pts, width, y = 0, closed = false) {
  const P = closed ? [...pts, pts[0]] : pts;
  const pos = [];
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, ay] = P[i], [bx, by] = P[i + 1];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    const nx = (-dy / L) * width * 0.5, ny = (dx / L) * width * 0.5;
    const ex = (dx / L) * width * 0.35, ey = (dy / L) * width * 0.35; // small overlap closes corner gaps
    const a0 = [ax - ex + nx, ay - ey + ny], a1 = [ax - ex - nx, ay - ey - ny], b0 = [bx + ex + nx, by + ey + ny], b1 = [bx + ex - nx, by + ey - ny];
    for (const [x, z] of [a0, a1, b0, b0, a1, b1]) pos.push(x, y, -z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
  g.userData.segments = P.length - 1;
  return g;
}

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const PAL = spec.palette, W = spec.wood;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const shared = {
    uDry: { value: new THREE.Vector4(W.dry.grey, W.dry.lift, W.dry.scale, W.dry.rough) },
    uOil: { value: new THREE.Vector4(W.oil.gamma, W.oil.sat, W.oil.scale, W.oil.rough) },
    uTint: { value: new THREE.Vector3(...W.oil.tint) },
    uWet: { value: new THREE.Vector4(W.wet.width, W.wet.rough, W.wet.front, W.oil.coat) },
    uPoreF: { value: W.pores.freq },
  };
  const panelOil = { uOilX: { value: -10 }, uWetOn: { value: 0 } };   // shared by every panel material
  const noOil = () => ({ uOilX: { value: -10 }, uWetOn: { value: 0 } });

  /** woodMaterial(species, { grain, seed, figure, oil }) -> MeshPhysicalMaterial with the wood patch */
  function woodMaterial(species, o = {}) {
    const S = spec.species[species];
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: W.dry.rough, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.2 });
    m.name = `veneer-${species}`;
    const oil = o.oil ?? noOil();
    m.userData.wood = {
      uC0: { value: lin(S.dark) }, uC1: { value: lin(S.mid) }, uC2: { value: lin(S.light) },
      uGr: { value: new THREE.Vector4(o.grain ?? 0, S.freq, S.warp, S.contrast) },
      uGr2: { value: new THREE.Vector4(o.seed ?? 1, (o.figure ?? 0) * W.figure.amount, W.figure.freq, W.pores.amount) },
      ...shared, ...oil,
    };
    m.onBeforeCompile = woodCompile;
    return m;
  }
  /** a thin veneer slab from a polygon (panel coords) — top face at y = thick */
  function slabGeometry(pts, thick, holes = []) {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 6 });
    g.rotateX(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  }
  const rect = (cx, cy, w, h) => [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
  const lineMat = (hex, name) => { const m = new THREE.MeshBasicMaterial({ color: lin(hex), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.name = name; return m; };

  // ---------------------------------------------------------------- the bench
  function bench() {
    const B = spec.bench, T = B.tones;
    const tex = woodTexture({ size: 1024, boards: B.boards, seed: 145, grainFreq: 10, grainWarp: 1.6, contrast: 0.32, dark: T[0], mid: T[1], light: T[2], seam: T[3] });
    tex.repeat.set(...B.repeat);
    const m = materials.bench.clone(); m.map = tex; m.name = "birchBench";
    const top = new THREE.Mesh(new THREE.PlaneGeometry(B.w, B.d), m);
    top.rotation.x = -Math.PI / 2; top.position.set(0, 0, B.z); top.receiveShadow = true; top.name = "bench";
    return top;
  }

  // ---------------------------------------------------------------- a dark cutting mat under the work (contrast for pale veneer)
  function cuttingMat(w, d) {
    const M = spec.mat;
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, M.h, d, 2, M.h * 0.45), materials.mat);
    m.position.y = M.h / 2; m.receiveShadow = true; m.name = "cuttingMat";
    const g = new THREE.Group(); g.add(m); g.userData.top = M.h;
    return g;
  }

  // ---------------------------------------------------------------- beat 1: the veneer fan
  function veneerFan(plan, at = [0, 0, 0]) {
    const F = spec.fan, g = new THREE.Group(); g.name = "veneerFan"; g.position.set(...at);
    const sheets = veneer.SPECIES.map((sp, i) => {
      const r = rng(1450 + i);
      const pts = [[-F.width / 2, -F.pivot], [F.width / 2, -F.pivot]];
      for (let k = 0; k <= 10; k++) pts.push([F.width / 2 - (F.width * k) / 10, F.len - F.pivot - (k % 2 ? 0.006 : 0) - r.range(0, 0.018)].map((v) => Math.round(v * 1e5) / 1e5));
      const pts2 = [pts[0], pts[1], ...pts.slice(2)];
      const mesh = new THREE.Mesh(slabGeometry(pts2, 0.0015), woodMaterial(sp, { grain: Math.PI / 2 + r.range(-0.04, 0.04), seed: 40 + i * 3 }));
      mesh.position.y = 0.0004 + i * F.lift; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = `leaf-${sp}`;
      g.add(mesh);
      return mesh;
    });
    const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 32), materials.brass);
    rivet.position.y = 0.007; rivet.castShadow = true; g.add(rivet);
    g.userData = {
      sheets,
      update(t) { sheets.forEach((s, i) => { s.rotation.y = plan.fanAt(t, i); }); },
    };
    return g;
  }

  // ---------------------------------------------------------------- beat 2: the fret saw and the cut leaf
  function cutStation(plan, at = [0, 0, 0]) {
    const CS = spec.cutSheet, SW = spec.saw, piece = plan.cutPiece, bb = veneer.bbox(piece.pts);
    const g = new THREE.Group(); g.name = "cutStation";
    // panel coords (bb centre) -> world `at`
    const inner = new THREE.Group(); inner.position.set(at[0] - bb.cx, at[1], at[2] + bb.cy); g.add(inner);
    const th = 0.004;
    const sheetRect = rect(bb.cx, bb.cy, CS.w, CS.h);
    const mat0 = cuttingMat(CS.w + 0.16, CS.h + 0.14); mat0.position.set(at[0], 0, at[2]); g.add(mat0);
    inner.position.y += mat0.userData.top;
    const mat = woodMaterial(piece.species, { grain: piece.grain, seed: piece.seed });
    const full = new THREE.Mesh(slabGeometry(sheetRect, th), mat); full.receiveShadow = true; full.castShadow = true; full.name = "leafFull";
    const holed = new THREE.Mesh(slabGeometry(sheetRect, th, [piece.pts]), mat); holed.receiveShadow = true; holed.castShadow = true; holed.name = "leafHoled";
    const cut = new THREE.Mesh(slabGeometry(piece.pts, th), mat); cut.castShadow = true; cut.receiveShadow = true; cut.name = "cutPiece";
    const pivot = new THREE.Group(); pivot.position.set(bb.cx, 0, -bb.cy); pivot.add(cut); cut.position.set(-bb.cx, 0, bb.cy);
    inner.add(full, holed, pivot);
    // pencil line (full outline) + kerf (revealed with the saw)
    const pencil = new THREE.Mesh(ribbonGeometry(plan.cutPath.pts, SW.pencil, th + 0.0003), lineMat(PAL.pencil, "pencil"));
    const kerfGeo = ribbonGeometry(plan.cutPath.pts, SW.kerf, th + 0.0005);
    const kerf = new THREE.Mesh(kerfGeo, lineMat(PAL.kerf, "kerf"));
    inner.add(pencil, kerf);
    // sawdust: pale specks along the path, appearing as the blade passes
    const r = rng(14502);
    const dust = new THREE.InstancedMesh(new THREE.BoxGeometry(0.006, 0.003, 0.006), new THREE.MeshStandardMaterial({ color: lin("#f2d9a8"), roughness: 0.9 }), SW.dust);
    const dustS = [], dustP = [];
    for (let i = 0; i < SW.dust; i++) {
      const s = (i + r.range(0.1, 0.9)) / SW.dust, a = plan.cutPath.at(s);
      const side = r.sign(), off = r.range(0.006, 0.03);
      dustS.push(s); dustP.push([a.p[0] - a.dir[1] * off * side + r.range(-0.006, 0.006), th + 0.0015, -(a.p[1] + a.dir[0] * off * side + r.range(-0.006, 0.006)), r.range(0, Math.PI), r.range(0.6, 1.4)]);
    }
    dust.castShadow = false; inner.add(dust);
    const dm = new THREE.Matrix4(), dq = new THREE.Quaternion(), dv = new THREE.Vector3(), ds = new THREE.Vector3(), yAx = new THREE.Vector3(0, 1, 0);
    // the saw: blade, clamp, C-frame arching away from the camera, handle
    const saw = new THREE.Group(); saw.name = "fretSaw";
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(SW.blade, SW.blade, SW.bladeLen, 10), materials.steelDark);
    blade.position.y = SW.bladeLen / 2 - 0.03; saw.add(blade);
    const clamp1 = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.03, 0.026), materials.brass); clamp1.position.y = SW.bladeLen - 0.03; saw.add(clamp1);
    // the C-frame: up from the blade clamp, arching right and back (stays in view above the work), into a handle
    const L = SW.bladeLen - 0.03, A = SW.arm;
    const curve = new THREE.CatmullRomCurve3([
      [0, L, 0], [0.004, L + 0.05, -0.01], [A[0] * 0.3, L + A[1], A[2] * 0.4], [A[0] * 0.75, L + A[1] * 0.9, A[2]], [A[0], L + A[1] * 0.35, A[2]],
    ].map((p) => new THREE.Vector3(...p)));
    const frame = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, SW.frameR, 12, false), materials.steel); saw.add(frame);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.17, 20), materials.handle);
    handle.position.set(A[0] + 0.02, L + A[1] * 0.35 - 0.02, A[2]); handle.rotation.z = Math.PI / 2 + 0.5; saw.add(handle);
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 16), materials.brass);
    ferrule.position.set(A[0] - 0.045, L + A[1] * 0.35 + 0.02, A[2]); ferrule.rotation.z = Math.PI / 2 + 0.5; saw.add(ferrule);
    saw.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    inner.add(saw);

    g.userData = {
      saw, full, holed, cut, pivot,
      update(t) {
        const sa = plan.sawAt(t), li = plan.liftAt(t);
        saw.position.set(sa.p[0], sa.stroke + sa.lift, -sa.p[1]);
        saw.visible = t < plan.cfg.cut.t1 + 0.6;
        kerf.geometry.setDrawRange(0, 6 * Math.round(kerfGeo.userData.segments * sa.s));
        full.visible = !li.cut; holed.visible = li.cut; pivot.visible = li.cut;
        pivot.position.set(bb.cx, li.h, -bb.cy + li.slide); pivot.rotation.x = li.tilt; pivot.rotation.z = li.tilt * 0.3;
        for (let i = 0; i < dustS.length; i++) {
          const on = sa.s >= dustS[i] && t >= plan.cfg.cut.t0;
          const [x, y, z, rot, sc] = dustP[i];
          dq.setFromAxisAngle(yAx, rot); dv.set(x, y, z); ds.setScalar(on ? sc : 0);
          dust.setMatrixAt(i, dm.compose(dv, dq, ds));
        }
        dust.instanceMatrix.needsUpdate = true;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- beat 3: two pale swatches, grain turned
  function swatches(plan, at = [0, 0, 0]) {
    const SWT = spec.swatch, g = new THREE.Group(); g.name = "swatches"; g.position.set(...at);
    const sky = veneer.pieceById("sky"), river = veneer.pieceById("river");
    const th = 0.004, hs = SWT.size / 2, dx = hs + SWT.gap / 2;
    const mat0 = cuttingMat(SWT.size * 2 + SWT.gap + 0.14, SWT.size + 0.14); g.add(mat0);
    const left = new THREE.Mesh(slabGeometry(rect(0, 0, SWT.size, SWT.size), th), woodMaterial("pale", { grain: sky.grain, seed: sky.seed }));
    const rmat = woodMaterial("pale", { grain: 0, seed: river.seed, figure: 0 });
    const right = new THREE.Mesh(slabGeometry(rect(0, 0, SWT.size, SWT.size), th), rmat);
    left.position.set(-dx, mat0.userData.top, 0); right.position.set(dx, mat0.userData.top, 0);
    for (const m of [left, right]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
    // pencil marks: a sun and a skyline on the left, two river banks on the right
    const sunPts = Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * Math.PI * 2 + 1.2; return [-dx - 0.12 + 0.075 * Math.cos(a), 0.13 + 0.075 * Math.sin(a)]; });
    const skyline = Array.from({ length: 41 }, (_, i) => { const u = i / 40, x = -hs + 0.03 + (SWT.size - 0.06) * u; return [-dx + x, -0.16 + 0.1 * Math.exp(-(((u - 0.32) / 0.25) ** 2)) + 0.06 * u * u]; });
    const bank = (sgn) => Array.from({ length: 41 }, (_, i) => { const v = i / 40, cx = 0.03 + 0.1 * Math.sin(Math.PI * v * 1.2) - 0.06 * v, w = 0.03 + 0.26 * v ** 1.3; return [dx + cx + (sgn * w) / 2, hs - 0.04 - (SWT.size - 0.08) * v]; });
    const marks = [[sunPts, skyline], [bank(-1), bank(1)]].map((list) => list.map((pts) => {
      const geo = ribbonGeometry(pts, spec.saw.pencil * 1.25, th + 0.0003);
      const m = new THREE.Mesh(geo, lineMat(PAL.pencil, "pencilMark")); m.position.y = mat0.userData.top; g.add(m); return m;
    }));
    g.userData = {
      left, right,
      update(t) {
        const s = plan.grainAt(t);
        rmat.userData.wood.uGr.value.x = s.angle;
        rmat.userData.wood.uGr2.value.y = s.ripple * W.figure.amount;
        marks.forEach((pair, i) => pair.forEach((m) => {
          const n = m.geometry.userData.segments;
          m.geometry.setDrawRange(0, 6 * Math.round(n * s.pencil[i]));
          m.visible = s.pencil[i] > 0;
        }));
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- beats 4-5: the panel, its pieces, the oil pad
  function panel(plan) {
    const PN = veneer.PANEL, g = new THREE.Group(); g.name = "panel";
    const OW = PN.W + PN.border * 2, OH = PN.H + PN.border * 2;
    const sub = new THREE.Mesh(new THREE.BoxGeometry(OW, PN.thick, OH), materials.ply);
    sub.position.y = PN.thick / 2; sub.castShadow = true; sub.receiveShadow = true; sub.name = "substrate";
    g.add(sub);
    const borderMat = woodMaterial("brown", { grain: 0, seed: 31, oil: panelOil });
    const inner = rect(0, 0, PN.W, PN.H);
    const border = new THREE.Mesh(slabGeometry(rect(0, 0, OW, OH), PN.veneer, [inner]), borderMat);
    border.position.y = PN.thick; border.receiveShadow = true; border.castShadow = true; border.name = "border";
    g.add(border);
    const sw = 0.009; // pale stringing just outside the picture
    const string = new THREE.Mesh(slabGeometry(rect(0, 0, PN.W + 2 * sw, PN.H + 2 * sw), 0.0004, [inner]), woodMaterial("pale", { grain: 0, seed: 37, oil: panelOil }));
    string.position.y = PN.thick + PN.veneer; string.receiveShadow = true; string.name = "stringing";
    g.add(string);
    // the pattern: pencil outlines of every piece on cream paper
    const px = 1400, cw = Math.round(px), ch = Math.round((px * PN.H) / PN.W);
    const cv = newCanvas(cw, ch), x = canvas2d(cv);
    x.fillStyle = PAL.paper; x.fillRect(0, 0, cw, ch);
    const X = (v) => ((v + PN.W / 2) / PN.W) * cw, Y = (v) => ((PN.H / 2 - v) / PN.H) * ch;
    x.strokeStyle = PAL.pencil; x.lineWidth = 2.6; x.lineJoin = "round";
    for (const p of plan.pieces) { x.beginPath(); p.pts.forEach(([a, b], i) => (i ? x.lineTo(X(a), Y(b)) : x.moveTo(X(a), Y(b)))); x.closePath(); x.stroke(); }
    const paperMat = materials.paper.clone(); paperMat.map = canvasTexture(cv); paperMat.name = "pattern";
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(PN.W, PN.H), paperMat);
    paper.rotation.x = -Math.PI / 2; paper.position.y = PN.thick + 0.0004; paper.receiveShadow = true; paper.name = "pattern";
    g.add(paper);
    // the pieces
    const pieces = plan.pieces.map((p) => {
      const m = new THREE.Mesh(slabGeometry(p.pts, PN.veneer), woodMaterial(p.species, { grain: p.grain, seed: p.seed, figure: p.figure, oil: panelOil }));
      m.castShadow = true; m.receiveShadow = true; m.name = `piece-${p.id}`;
      const bb = veneer.bbox(p.pts);
      const pv = new THREE.Group(); pv.position.set(bb.cx, PN.thick + p.layer * 0.0007, -bb.cy); pv.add(m); m.position.set(-bb.cx, 0, bb.cy);
      pv.userData.base = pv.position.clone(); pv.userData.id = p.id;
      g.add(pv);
      return pv;
    });
    // the oil pad: a folded cotton pad, its leading edge stained with oil
    const PD = spec.pad;
    const pc = newCanvas(256, 256), px2 = canvas2d(pc);
    px2.fillStyle = PAL.cloth; px2.fillRect(0, 0, 256, 256);
    const rr = rng(14503);
    for (let i = 0; i < 900; i++) { px2.fillStyle = `rgba(150,130,100,${rr.range(0.03, 0.09).toFixed(3)})`; px2.fillRect(rr.range(0, 256), rr.range(0, 256), rr.range(4, 18), 1.4); }
    const grd = px2.createLinearGradient(0, 0, 256, 0);
    grd.addColorStop(0, "rgba(201,138,58,0)"); grd.addColorStop(0.55, "rgba(201,138,58,0.15)"); grd.addColorStop(1, "rgba(201,138,58,0.7)");
    px2.fillStyle = grd; px2.fillRect(0, 0, 256, 256);
    px2.strokeStyle = "rgba(120,90,55,0.35)"; px2.lineWidth = 3; px2.beginPath(); px2.moveTo(0, 150); px2.bezierCurveTo(80, 140, 170, 162, 256, 148); px2.stroke(); // the fold
    const clothMat = materials.cloth.clone(); clothMat.map = canvasTexture(pc); clothMat.name = "oilPad";
    const pad = new THREE.Mesh(new RoundedBoxGeometry(PD.w, PD.h, PD.d, 4, PD.r), clothMat);
    pad.castShadow = true; pad.name = "oilPad"; g.add(pad);

    g.userData = {
      pieces, pad, border,
      update(t) {
        for (const pv of pieces) {
          const d = plan.dropAt(t, pv.userData.id), b = pv.userData.base;
          pv.visible = d.visible;
          pv.position.set(b.x + d.off[0], b.y + d.off[1], b.z + d.off[2]);
          pv.rotation.x = -d.tilt; pv.rotation.z = d.tilt * 0.35;
        }
        const o = plan.oilAt(t);
        panelOil.uOilX.value = o.front; panelOil.uWetOn.value = o.wet;
        pad.visible = o.pad.visible;
        pad.position.set(o.pad.x + PD.w * 0.5 + o.pad.dx, PN.thick + PN.veneer + PD.h / 2 + 0.001 + o.pad.h, -o.pad.y);
        pad.rotation.y = 0.12 * Math.sin(Math.PI * plan.cfg.oil.strokes * o.u);
        paper.visible = t < plan.dropOrder[plan.dropOrder.length - 1].land + 0.1;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one-line labels rolling
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const tx0 = 70;
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - tx0 - 28;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, Wc, Hc, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(30,18,8,0.32)"; x.beginPath(); x.roundRect(ox + 5, oy + 9, pw, ph, 18); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 18); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 16); x.stroke();
      // inlay accent: four little veneer chips in a column, the picture's tones
      Q.inlay.forEach((c, i) => { x.fillStyle = c; x.fillRect(ox + 22 + (i % 2) * 15, oy + ph / 2 - 15 + Math.floor(i / 2) * 15, 13, 13); });
      x.save(); x.beginPath(); x.rect(ox + tx0 - 6, oy + 6, pw - tx0, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.9;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, ox + tx0, oy + ph / 2 + size * 0.04 + dy); };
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

  const props = { bench, veneerFan, cutStation, swatches, panel, caption };
  const factories = {};
  return {
    spec, palette: PAL, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    helpers: { woodMaterial, slabGeometry, ribbonGeometry }, plan: veneer, motion: veneer,
  };
}
