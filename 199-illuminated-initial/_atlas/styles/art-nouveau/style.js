// styles/art-nouveau/style.js — "Art Nouveau": the line that grows. The look lives in spec.js; WHAT grows, WHEN each
// point of each line is drawn, where leaves and blossoms sit, which cells close and when they flood, and the lily's petal
// order live in vine-plan.js (a THREE-free planner shared with the SCORE). This file turns the plan into pictures:
//   * the gilded lines are ONE BufferGeometry of half-elliptic ridges (metal), rewritten from t every frame: samples behind
//     a growing tip get the full cross-section, the last ones close into a round nose, samples ahead collapse onto the tip;
//     a small hot bead rides each growing tip (HDR, so only it and the strongest glints bloom);
//   * the cream field is one ShapeGeometry with a patched MeshStandardMaterial: a half-float DataTexture from the plan holds
//     each texel's cell colour and flood time, so a cell floods with flat enamel from where its outline closed;
//   * leaves and blossom petals are bevelled enamel slabs with raised gilt rims that grow, swing out and unroll;
//   * the lily's six petals are parametric shells morphing from a wrapped bud to a recurved open petal while their frame
//     slerps from the bud pose to the open pose; gilt rims are live tubes along their edges; stamens spring up last;
//   * room: a papered wall with a teal dado and a rail, a plank floor; the panel leans back against the wall;
//   * an overlay caption (Optima, teal on cream, gilt rules) whose old line rolls up and out as the new one rolls in.
// Props never animate themselves: the scene calls nouveau.update(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { woodTexture, canvasTexture, uploadTexture, newCanvas } from "../../kit/textures.js";
import { valueNoise2 } from "../../kit/noise.js";
import { clamp, lerp, ease } from "../../kit/time.js";
import { liveTube } from "../../kit/paths.js";
import * as VP from "./vine-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (h) => new THREE.Color(h);
/** round-cap profile: 0 at d = 0, 1 at d >= r (a half circle of radius r seen from the side) */
const capK = (d, r) => (r <= 0 || d >= r ? 1 : d <= 0 ? 0 : Math.sqrt(Math.max(0, 1 - (1 - d / r) * (1 - d / r))));

/** triangle indices for a ridge of nS samples × nC cross-section vertices (front faces outward) */
function ridgeIndex(nS, nC, base, out) {
  for (let i = 0; i < nS - 1; i++) for (let j = 0; j < nC - 1; j++) {
    const a = base + i * nC + j, b = a + nC, c = a + 1, d = b + 1;
    out.push(a, c, b, b, c, d);
  }
  return out;
}

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const PN = spec.panel, LN = spec.line, EN = spec.enamel;
  const NC = LN.cross;
  const COS = [], SIN = [];
  for (let j = 0; j < NC; j++) { const th = (Math.PI * j) / (NC - 1); COS.push(Math.cos(th)); SIN.push(Math.sin(th)); }
  const shadow = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m; };
  for (const k of ["gilt", "giltSoft"]) materials[k].envMapIntensity = LN.giltEnv;

  /** write one cross-section (NC vertices) of a half-elliptic ridge at (x, y), tangent (tx, ty) */
  function writeCross(pos, nor, v, x, y, tx, ty, hw, hh, k, base) {
    const sx = -ty, sy = tx;
    const nw = Math.max(hw, 1e-5), nh = Math.max(hh, 1e-5);
    for (let j = 0; j < NC; j++) {
      const c = COS[j], s = SIN[j], o = (v + j) * 3;
      pos[o] = x + sx * c * hw * k; pos[o + 1] = y + sy * c * hw * k; pos[o + 2] = base + s * hh * k;
      // ellipse normal (b cos, a sin) in (side, up), from the unscaled section so it never degenerates
      let a = sx * c * nh, b = sy * c * nh, z = s * nw;
      const l = Math.sqrt(a * a + b * b + z * z) || 1;
      nor[o] = a / l; nor[o + 1] = b / l; nor[o + 2] = z / l;
    }
  }

  /** static ridge along 2D points (closed or open), half-width from hwOf(u) (u = 0..1 along) */
  function ridgeGeometry(pts, hwOf, { ratio = LN.heightRatio, base = LN.base, closed = false, caps = true } = {}) {
    const Q = closed ? [...pts, pts[0]] : pts;
    const n = Q.length, m = closed ? n - 1 : n;
    const S = [0];
    for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
    const L = S[n - 1];
    const pos = new Float32Array(n * NC * 3), nor = new Float32Array(n * NC * 3);
    for (let i = 0; i < n; i++) {
      const ia = closed ? (i - 1 + m) % m : Math.max(0, i - 1), ib = closed ? (i + 1) % m : Math.min(n - 1, i + 1);
      let tx = Q[ib][0] - Q[ia][0], ty = Q[ib][1] - Q[ia][1];
      const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const hw = hwOf(S[i] / L);
      const k = caps && !closed ? Math.min(capK(S[i], hw), capK(L - S[i], hw)) : 1;
      writeCross(pos, nor, i * NC, Q[i][0], Q[i][1], tx, ty, hw, hw * 2 * ratio, k, base);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setIndex(ridgeIndex(n, NC, 0, []));
    return g;
  }

  /** resample a closed polyline at ~step spacing */
  function resampleClosed(pts, step) {
    const n = pts.length, S = [0];
    for (let i = 1; i <= n; i++) { const a = pts[i - 1], b = pts[i % n]; S.push(S[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const L = S[n], m = Math.max(8, Math.round(L / step)), out = [];
    let j = 0;
    for (let k = 0; k < m; k++) {
      const s = (k * L) / m;
      while (j < n - 1 && S[j + 1] < s) j++;
      const a = pts[j], b = pts[(j + 1) % n], f = (s - S[j]) / Math.max(1e-9, S[j + 1] - S[j]);
      out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
    return out;
  }

  // ---------------------------------------------------------------- room: papered wall, teal dado, rail, plank floor
  function wallpaperTexture() {
    const WP = spec.wallpaper, N = WP.px;
    const cv = newCanvas(N, N), x = cv.getContext("2d");
    x.fillStyle = WP.ground; x.fillRect(0, 0, N, N);
    // a large, low-contrast whiplash lily motif (one per tile, offset half-drop by drawing it twice)
    const motif = (ox, oy, s) => {
      x.save(); x.translate(ox, oy); x.scale(s, s);
      x.strokeStyle = WP.line; x.lineWidth = 7; x.lineCap = "round";
      x.beginPath(); x.moveTo(0, 120); x.bezierCurveTo(-40, 60, 50, 20, 0, -70); x.stroke();
      x.fillStyle = WP.motif;
      for (const sd of [-1, 1]) {
        x.beginPath(); x.moveTo(0, -70); x.bezierCurveTo(sd * 30, -95, sd * 55, -120, sd * 18, -150); x.bezierCurveTo(sd * 8, -120, sd * 4, -100, 0, -70); x.fill();
        x.beginPath(); x.moveTo(0, 60); x.bezierCurveTo(sd * 40, 40, sd * 70, 60, sd * 80, 20); x.bezierCurveTo(sd * 50, 30, sd * 30, 40, 0, 60); x.fill();
      }
      x.beginPath(); x.ellipse(0, -160, 16, 26, 0, 0, Math.PI * 2); x.fill();
      x.restore();
    };
    motif(N * 0.25, N * 0.52, 1.05);
    motif(N * 0.75, N * 0.02, 1.05); motif(N * 0.75, N * 1.02, 1.05);
    motif(N * -0.25, N * 0.02, 1.05); motif(N * 1.25, N * 0.02, 1.05);
    motif(N * -0.25, N * 1.02, 1.05); motif(N * 1.25, N * 1.02, 1.05);
    const R = spec.room;
    const tex = canvasTexture(cv, { repeat: [R.wallW / WP.tile, (R.wallH - R.dadoY) / WP.tile] });
    tex.anisotropy = 8;
    return tex;
  }
  function room() {
    const R = spec.room, g = new THREE.Group(); g.name = "room";
    const fm = materials.floor.clone();
    const wt = woodTexture({ ...spec.wood, repeat: [R.floorW / 1.6, R.floorD / 1.6] }); wt.anisotropy = 8;
    fm.map = wt;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(R.floorW, R.floorD), fm);
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, R.wallZ + R.floorD / 2);
    floor.receiveShadow = true; g.add(floor);
    const wm = materials.wall.clone(); wm.map = wallpaperTexture();
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.wallH - R.dadoY), wm);
    wall.position.set(0, R.dadoY + (R.wallH - R.dadoY) / 2, R.wallZ); wall.receiveShadow = true; g.add(wall);
    const dado = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.dadoY), materials.dado);
    dado.position.set(0, R.dadoY / 2, R.wallZ + 0.012); dado.receiveShadow = true; g.add(dado);
    // dado panels: shallow raised rectangles
    for (let k = -6; k <= 6; k++) {
      const pnl = new THREE.Mesh(new THREE.BoxGeometry(0.52, R.dadoY - 0.22, 0.012), materials.dado);
      pnl.position.set(k * 0.62, R.dadoY / 2 + 0.02, R.wallZ + 0.018); shadow(pnl); g.add(pnl);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(R.wallW, R.railH, 0.035), materials.rail);
    rail.position.set(0, R.dadoY, R.wallZ + 0.02); shadow(rail); g.add(rail);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(R.wallW, 0.09, 0.025), materials.rail);
    skirt.position.set(0, 0.045, R.wallZ + 0.024); shadow(skirt); g.add(skirt);
    return g;
  }

  // ---------------------------------------------------------------- the panel: body, moulding, border band, studs, rule
  function cyclicSweep(pts, profile) {
    // hard-edged moulding swept round a closed outline (mitred: the section widens by 1/cos at corners)
    const n = pts.length, nP = profile.length;
    const pos = [], idx = [];
    const fr = pts.map((p, i) => {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      let e1x = p[0] - a[0], e1y = p[1] - a[1], e2x = b[0] - p[0], e2y = b[1] - p[1];
      const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
      e1x /= l1; e1y /= l1; e2x /= l2; e2y /= l2;
      let mx = e1y + e2y, my = -e1x - e2x;
      const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
      const sc = 1 / Math.max(0.5, mx * e1y - my * e1x);
      return { p, bx: mx * sc, by: my * sc };
    });
    for (let e = 0; e < nP; e++) {
      const q0 = profile[e], q1 = profile[(e + 1) % nP];
      const base = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const f = fr[i % n];
        for (const q of [q0, q1]) pos.push(f.p[0] + f.bx * q[0], f.p[1] + f.by * q[0], q[1]);
      }
      for (let i = 0; i < n; i++) { const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); }
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g = g.toNonIndexed();
    g.computeVertexNormals();
    return g;
  }

  function cellTexture(plan) {
    const C = plan.cells, N = C.W * C.H;
    const pal = C.palette.map((k) => col(k === "ground" ? P.ground : P[k] ?? P.ground));
    const data = new Uint16Array(N * 4);
    const h = THREE.DataUtils.toHalfFloat;
    const lut = pal.map((c) => [h(c.r), h(c.g), h(c.b)]);
    for (let p = 0; p < N; p++) {
      const L = lut[C.colourIdx[p]], o = p * 4;
      data[o] = L[0]; data[o + 1] = L[1]; data[o + 2] = L[2]; data[o + 3] = h(Math.min(99, C.time[p]));
    }
    const tex = new THREE.DataTexture(data, C.W, C.H, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }
  function mottleTexture() {
    const N = 256, cv = newCanvas(N, N), x = cv.getContext("2d"), img = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const v = 0.55 * valueNoise2(i / 32, j / 32, 7, 8) + 0.3 * valueNoise2(i / 12, j / 12, 9, 21.333) + 0.15 * valueNoise2(i / 5, j / 5, 13, 51.2);
      const o = (j * N + i) * 4, g = Math.round(clamp(v) * 255);
      img.data[o] = img.data[o + 1] = img.data[o + 2] = g; img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
    return t;
  }

  function fieldMaterial(plan, U) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: EN.roughGround, metalness: 0 });
    m.name = "field";
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vField;\nuniform vec4 uBox;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvField = (position.xy - uBox.xy) / uBox.zw;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec2 vField;
uniform sampler2D uCells; uniform sampler2D uMottle;
uniform float uT, uSoft, uWet, uWetT, uRG, uRE, uMott;
uniform vec3 uGround;
float gFill = 0.0;`)
        .replace("#include <map_fragment>", `
vec4 cd = texture2D(uCells, vField);
gFill = smoothstep(cd.a, cd.a + uSoft, uT);
float front = gFill * (1.0 - smoothstep(cd.a + uSoft, cd.a + uSoft + uWetT, uT));
float mo = texture2D(uMottle, vField * vec2(5.5, 4.0)).r;
vec3 gr = uGround * (1.0 + uMott * (mo - 0.5));
vec3 en = cd.rgb * (1.0 - uWet * front) * (1.0 + 0.35 * uMott * (mo - 0.5));
diffuseColor.rgb = mix(gr, en, gFill);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(uRG, uRE, gFill);");
    };
    m.customProgramCacheKey = () => "art-nouveau-field";
    return m;
  }

  function panel(plan, U) {
    const g = new THREE.Group(); g.name = "panel";
    const field = plan.outline;
    const bandOuter = VP.offsetOutline(field, PN.border);
    const frameMid = VP.offsetOutline(field, PN.border + PN.frame / 2);
    const frameOuter = VP.offsetOutline(field, PN.border + PN.frame);
    const shapeOf = (pts) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    // body (behind the face)
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shapeOf(frameOuter), { depth: PN.depth, bevelEnabled: false, curveSegments: 4 }), materials.panelEdge);
    body.position.z = -PN.depth - 0.0004; shadow(body); g.add(body);
    // field face (cells shader)
    const face = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(field), 4), fieldMaterial(plan, U));
    face.receiveShadow = true; face.name = "field"; g.add(face);
    // border band
    const bandShape = shapeOf(bandOuter); bandShape.holes.push(new THREE.Path([...field].reverse().map((p) => new THREE.Vector2(p[0], p[1]))));
    const band = new THREE.Mesh(new THREE.ShapeGeometry(bandShape, 4), materials.border);
    band.receiveShadow = true; g.add(band);
    // frame moulding (teal lacquer) with a gilt bead along its inner edge
    const fw = PN.frame / 2, fh = PN.frameH;
    const prof = [[-fw, 0], [fw, 0], [fw, fh * 0.55], [fw * 0.82, fh * 0.8], [fw * 0.45, fh], [0, fh * 0.92], [-fw * 0.35, fh * 0.62], [-fw * 0.62, fh * 0.55], [-fw * 0.8, fh * 0.75], [-fw, fh * 0.7]];
    const frame = new THREE.Mesh(cyclicSweep(resampleClosed(frameMid, 0.012), prof), materials.frame);
    shadow(frame); g.add(frame);
    const bead = new THREE.Mesh(ridgeGeometry(resampleClosed(VP.offsetOutline(field, PN.border + 0.006), 0.008), () => 0.0075, { closed: true, ratio: 0.9 }), materials.gilt);
    shadow(bead); g.add(bead);
    // the inner gold rule round the field (there from the start: the lines grow out of its bottom corners)
    const rule = new THREE.Mesh(ridgeGeometry(resampleClosed(field, 0.006), () => PN.rule / 2, { closed: true }), materials.gilt);
    shadow(rule); g.add(rule);
    // gilt studs along the middle of the border band
    const mid = resampleClosed(VP.offsetOutline(field, PN.border / 2), PN.dots);
    const stud = new THREE.SphereGeometry(PN.dotR, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); stud.rotateX(Math.PI / 2);
    const studs = new THREE.InstancedMesh(stud, materials.gilt, mid.length);
    const M = new THREE.Matrix4();
    mid.forEach((p, i) => { M.makeScale(1, 1, 0.75).setPosition(p[0], p[1], 0); studs.setMatrixAt(i, M); });
    shadow(studs); g.add(studs);
    return g;
  }

  // ---------------------------------------------------------------- the growing gilded lines (one geometry, rewritten from t)
  function lines(plan) {
    const curves = plan.curves;
    let nV = 0;
    const off = curves.map((c) => { const o = nV; nV += c.n * NC; return o; });
    const pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), idx = [];
    curves.forEach((c, k) => ridgeIndex(c.n, NC, off[k] / 1, idx));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, materials.gilt);
    mesh.frustumCulled = false; mesh.name = "lines"; shadow(mesh);
    // the hot bead on each growing tip
    const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...LN.sparkColor) });
    const sparks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), sparkMat, curves.length);
    sparks.frustumCulled = false; sparks.castShadow = false; sparks.name = "sparks";
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3();
    const R = LN.heightRatio, B = LN.base;
    function update(t) {
      curves.forEach((c, k) => {
        const sTip = plan.sAt(c, t), done = t >= c.t1, started = sTip > 1e-6;
        const tip = plan.pointAt(c, sTip);
        const capStart = c.role !== "ring", capEnd = c.end === "curl";
        for (let i = 0; i < c.n; i++) {
          const v = off[k] + i * NC;
          const s = c.S[i], hw = c.W[i] / 2, hh = c.W[i] * R;
          if (!started || s > sTip) { writeCross(pos, nor, v, tip.x, tip.y, tip.tx, tip.ty, 0, 0, 0, B); continue; }
          let kk = capStart ? capK(s, hw) : 1;
          if (!done) kk = Math.min(kk, capK(sTip - s, hw));
          else if (capEnd) kk = Math.min(kk, capK(c.L - s, hw));
          writeCross(pos, nor, v, c.X[i], c.Y[i], c.TX[i], c.TY[i], hw, hh, kk, B);
        }
        // spark: on while growing, fading for 0.25 s after
        const fade = !started ? 0 : !done ? 1 : 1 - clamp((t - c.t1) / 0.25);
        const r = LN.sparkR * (c.role === "vine" ? 1 : 0.75) * fade;
        const i = Math.max(0, Math.min(c.n - 1, Math.round(sTip / c.ds)));
        V.set(tip.x, tip.y, B + c.W[i] * R * 0.75);
        Sv.set(r, r, r * 0.8);
        M.compose(V, Q, Sv);
        sparks.setMatrixAt(k, M);
      });
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
      geo.computeBoundingSphere(); // keep three's depth sort a function of t (it caches the sphere from the first render)
      sparks.instanceMatrix.needsUpdate = true;
    }
    return { mesh, sparks, update };
  }

  // ---------------------------------------------------------------- leaves
  function leafPiece(outline, colourMat, rimW, veinPts, veinW) {
    const LL = spec.leafLook;
    const g = new THREE.Group();
    const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p[0], p[1])));
    const fill = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: LL.depth, bevelEnabled: true, bevelThickness: LL.bevel, bevelSize: LL.bevel * 0.7, bevelSegments: 2, curveSegments: 4 }), colourMat);
    fill.position.z = LL.bevel + 0.0006; shadow(fill); g.add(fill);
    const top = LL.depth + 2 * LL.bevel - 0.0004;
    const rim = new THREE.Mesh(ridgeGeometry(outline, () => rimW / 2, { closed: true, base: top, ratio: 0.5 }), materials.gilt);
    shadow(rim); g.add(rim);
    if (veinPts) {
      const vein = new THREE.Mesh(ridgeGeometry(veinPts, (u) => (veinW / 2) * (1 - 0.55 * u), { base: top, ratio: 0.5 }), materials.gilt);
      shadow(vein); g.add(vein);
    }
    return g;
  }
  function leaves(plan) {
    const LL = spec.leafLook;
    const mats = {};
    for (const [k, c] of Object.entries(LL.colours)) { const m = materials.leaf.clone(); m.color = col(c); m.name = `leaf-${k}`; mats[k] = m; }
    return plan.leaves.map((l) => {
      const T = VP.LEAF_TEMPLATES[l.type];
      const out = VP.templateOutline(T, 18).map(([u, v]) => [u * l.len, v * l.len * l.mirror]);
      const vein = VP.templateVein(T, 16).map(([u, v]) => [u * l.len, v * l.len * l.mirror]);
      const anchor = new THREE.Group(), yaw = new THREE.Group(), roll = new THREE.Group();
      anchor.position.set(l.x, l.y, 0);
      anchor.add(yaw); yaw.add(roll);
      roll.add(leafPiece(out, mats[l.type], LL.rim, vein, LL.vein));
      const aF = Math.atan2(l.uy, l.ux), aT = Math.atan2(l.ty, l.tx);
      let dA = aF - aT; while (dA > Math.PI) dA -= 2 * Math.PI; while (dA < -Math.PI) dA += 2 * Math.PI;
      anchor.userData.update = (t) => {
        const u = clamp((t - l.t0) / l.dur);
        anchor.visible = t > l.t0;
        if (!anchor.visible) return;
        const e = ease.outCubic(u), b = ease.outBack(u);
        yaw.rotation.z = aT + dA * e;
        roll.rotation.x = (1 - e) * LL.roll * -l.mirror * (l.side >= 0 ? 1 : -1);
        const s = Math.max(0.02, 0.12 + 0.88 * b);
        roll.scale.set(s, s, s);
        anchor.position.z = LL.lift * Math.sin(Math.PI * u);
      };
      return anchor;
    });
  }

  // ---------------------------------------------------------------- blossoms at the tendril ends
  function blossoms(plan) {
    const BL = spec.bloomLook;
    const pm = materials.leaf.clone(); pm.color = col(BL.colour); pm.name = "blossom";
    return plan.blossoms.map((b) => {
      const anchor = new THREE.Group();
      anchor.position.set(b.x, b.y, 0.002);
      const aT = Math.atan2(b.ty, b.tx);
      const outline = VP.templateOutline(VP.PETAL_TEMPLATE, 14).map(([u, v]) => [u * b.r, v * b.r]);
      const petals = [];
      for (let i = 0; i < b.petals; i++) {
        const yaw = new THREE.Group(), roll = new THREE.Group();
        yaw.add(roll); roll.add(leafPiece(outline, pm, BL.rim, null, 0));
        anchor.add(yaw);
        petals.push({ yaw, roll, rel: ((i - (b.petals - 1) / 2) * 2 * Math.PI) / b.petals });
      }
      const centre = shadow(new THREE.Mesh(new THREE.SphereGeometry(b.r * 0.26, 16, 10), materials.gilt));
      centre.scale.z = 0.55; centre.position.z = 0.008; anchor.add(centre);
      anchor.userData.update = (t) => {
        const pre = clamp((t - (b.t0 - 0.3)) / 0.3), u = clamp((t - b.t0) / b.dur);
        anchor.visible = pre > 0;
        if (!anchor.visible) return;
        const sp = ease.outCubic(u), gr = ease.outBack(u);
        for (const p of petals) {
          p.yaw.rotation.z = aT + p.rel * sp;
          p.roll.rotation.x = (1 - sp) * 1.1 * Math.sign(p.rel || 1);
          const s = Math.max(0.02, 0.32 * ease.outCubic(pre) + 0.68 * gr);
          p.roll.scale.set(s, s, s);
        }
        centre.scale.setScalar(Math.max(0.001, gr)); centre.scale.z = 0.55 * Math.max(0.001, gr);
      };
      return anchor;
    });
  }

  // ---------------------------------------------------------------- the lily (the wow): six petals open one by one
  function lily(plan) {
    const LY = spec.lilyLook, BD = LY.bud, L = plan.lily;
    const g = new THREE.Group(); g.name = "lily";
    g.position.set(L.cx, L.cy, 0);
    const NU = 22, NV = 9;
    const white = col(LY.white), flush = col(LY.flush);
    const lilyMat = materials.lily;
    const petals = L.petals.map((p) => {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(NU * NV * 3), clr = new Float32Array(NU * NV * 3), idx = [];
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
        const u = i / (NU - 1), o = (i * NV + j) * 3, v = (j / (NV - 1)) * 2 - 1;
        const f = THREE.MathUtils.smoothstep(u, 0.04, 0.5) * (1 - 0.25 * (1 - Math.abs(v)) * (1 - THREE.MathUtils.smoothstep(u, 0.0, 0.6)));
        const c = flush.clone().lerp(white, f);
        clr[o] = c.r; clr[o + 1] = c.g; clr[o + 2] = c.b;
        if (i < NU - 1 && j < NV - 1) { const a = i * NV + j, b = a + NV; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(NU * NV * 3), 3));
      geo.setAttribute("color", new THREE.BufferAttribute(clr, 3));
      geo.setIndex(idx);
      const mesh = shadow(new THREE.Mesh(geo, lilyMat)); mesh.frustumCulled = false; mesh.name = `petal${p.i}`;
      // a fixed draw order: three sorts same-material meshes by a bounding sphere it computes once, at the first render
      mesh.renderOrder = 1 + p.i;
      const rim = liveTube(2 * (NU - 3) - 1, 6, LY.rimR, materials.gilt); rim.name = `petalRim${p.i}`;
      const frame = new THREE.Group(); frame.add(mesh); frame.add(rim); g.add(frame);
      // bud frame: X along the bud axis (up, leaning out of the panel), Z radial at azimuth a = 90° - phi
      const beta = BD.tilt, A = new THREE.Vector3(0, Math.cos(beta), Math.sin(beta));
      const E1 = new THREE.Vector3(1, 0, 0), E2 = new THREE.Vector3(0, -Math.sin(beta), Math.cos(beta));
      const a = Math.PI / 2 - p.phi;
      const Zb = E2.clone().multiplyScalar(Math.cos(a)).addScaledVector(E1, Math.sin(a)).normalize();
      const Yb = new THREE.Vector3().crossVectors(Zb, A).normalize();
      const qBud = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(A, Yb, Zb));
      // open frame: X along phi in the panel, tilted toward the viewer by tilt
      const al = LY.tilt;
      const Xo = new THREE.Vector3(Math.cos(p.phi) * Math.cos(al), Math.sin(p.phi) * Math.cos(al), Math.sin(al));
      const Zo = new THREE.Vector3(-Math.cos(p.phi) * Math.sin(al), -Math.sin(p.phi) * Math.sin(al), Math.cos(al));
      const Yo = new THREE.Vector3().crossVectors(Zo, Xo).normalize();
      const qOpen = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xo, Yo, Zo));
      return { p, mesh, rim, frame, pos, geo, qBud, qOpen };
    });
    const R0 = 3; // the rims start a little out from the base, so the centre stays clean
    const NR = 2 * (NU - R0) - 1;
    const rimPts = [];
    for (let k = 0; k < NR; k++) rimPts.push([0, 0, 0]);
    /** petal shell at opening o (0 = wrapped in the bud, 1 = open and recurved) */
    function shapePetal(P, o, budScale) {
      const m = THREE.MathUtils.smoothstep(o, 0, 0.85), Lp = lerp(BD.len, LY.len, m) * budScale;
      for (let i = 0; i < NU; i++) {
        const u = i / (NU - 1);
        // never zero width (base and tip rows keep a 2-3 mm span), so no triangle degenerates and every normal is defined
        const hwO = Math.max(0.0025, LY.width * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.62))), 0.85) * (1 - 0.1 * u));
        const rho = Math.max(0.0035, BD.radius * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.7))), 0.9) * budScale);
        for (let j = 0; j < NV; j++) {
          const v = (j / (NV - 1)) * 2 - 1, o3 = (i * NV + j) * 3;
          // wrapped (bud): on a surface of revolution round the local X axis
          const by = rho * Math.sin(v * BD.wrap), bz = rho * Math.cos(v * BD.wrap);
          // open: a cupped, recurved shell
          const oy = v * hwO, oz = (LY.cup * v * v + LY.crease * Math.abs(v)) * (hwO / LY.width) + LY.rise * u - LY.recurve * u * u * u;
          P.pos[o3] = Lp * u; P.pos[o3 + 1] = lerp(by, oy, m); P.pos[o3 + 2] = lerp(bz, oz, m);
        }
      }
      // rim: along v = -1 from base to tip, then along v = +1 from tip back to the base
      let w = 0;
      for (let i = R0; i < NU; i++) { const a = (i * NV) * 3; rimPts[w][0] = P.pos[a]; rimPts[w][1] = P.pos[a + 1]; rimPts[w][2] = P.pos[a + 2] + 0.0012; w++; }
      for (let i = NU - 2; i >= R0; i--) { const a = (i * NV + NV - 1) * 3; rimPts[w][0] = P.pos[a]; rimPts[w][1] = P.pos[a + 1]; rimPts[w][2] = P.pos[a + 2] + 0.0012; w++; }
      P.geo.attributes.position.needsUpdate = true;
      P.geo.computeVertexNormals();
      P.geo.computeBoundingSphere(); // from the current shape, never from whichever frame rendered first
      P.rim.userData.set(rimPts);
    }
    // stamens + pistil (static shapes, scaled in)
    const st = new THREE.Group(); g.add(st);
    for (let k = 0; k < 7; k++) {
      const pistil = k === 6;
      const ang = pistil ? Math.PI / 2 : Math.PI / 2 + Math.PI / 6 + (k * Math.PI) / 3;
      const len = pistil ? LY.stamenLen * 1.1 : LY.stamenLen * (0.92 + 0.1 * ((k * 7) % 3) / 2);
      const pts = [];
      // the filaments rise out of the throat (above the petals) and then lean outward
      for (let q = 0; q <= 12; q++) {
        const u = q / 12;
        const r = pistil ? 0.03 * u : len * 0.75 * (0.12 * u + 0.88 * u * u);
        const z = LY.base + (pistil ? 0.155 * u : 0.13 * Math.sin((Math.PI / 2) * Math.min(1, u * 1.15)));
        pts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, z));
      }
      const tube = shadow(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, LY.stamenR, 6), materials.giltSoft));
      st.add(tube);
      const an = shadow(new THREE.Mesh(new THREE.SphereGeometry(LY.antherR, 14, 8), pistil ? materials.giltSoft : materials.anther));
      an.position.copy(pts[pts.length - 1]); an.scale.set(1.9, 0.75, 0.75); an.rotation.z = ang + Math.PI / 2;
      st.add(an);
    }
    const boss = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 12), materials.gilt));
    boss.scale.z = 0.6; boss.position.z = LY.base - 0.005; g.add(boss);
    const qTmp = new THREE.Quaternion();
    g.userData.update = (t) => {
      const budU = clamp((t - L.bud[0]) / (L.bud[1] - L.bud[0]));
      g.visible = budU > 0;
      if (!g.visible) return;
      const budScale = 0.25 + 0.75 * ease.outCubic(budU);
      for (const P of petals) {
        const o = clamp((t - P.p.t0) / P.p.dur);
        const e = ease.outBack(o) ;
        qTmp.copy(P.qBud).slerp(P.qOpen, clamp(e, 0, 1.08));
        P.frame.quaternion.copy(qTmp);
        P.frame.position.set(0, 0, LY.base);
        shapePetal(P, clamp(e, 0, 1), budScale);
      }
      const sU = clamp((t - L.stamens[0]) / (L.stamens[1] - L.stamens[0]));
      st.visible = sU > 0;
      const ss = Math.max(0.001, ease.outBack(sU));
      st.scale.set(ss, ss, ss);
      const bU = clamp((t - L.petals[0].t0) / 0.6);
      boss.visible = bU > 0;
      boss.scale.set(Math.max(0.001, bU), Math.max(0.001, bU), 0.6 * Math.max(0.001, bU));
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: one plate; old line rolls out up, new rolls in
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 24;
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      const font = `${Q.weight} ${Math.round(Q.cap * 1.45)}px ${Q.font}`;
      x.font = font;
      const pad = Math.round(Q.cap * 0.95);
      const wOf = (s) => (s ? Math.round(x.measureText(s).width) : 0);
      const wa = wOf(st.a), wb = wOf(st.b), e = st.u;
      const tw = Math.round(lerp(wa, wb, e));
      const pw = Math.min(W - 14, pad + tw + pad), ph = Q.h, ox = Math.round((W - pw) / 2), oy = 4;
      x.fillStyle = Q.shadow; x.beginPath(); x.roundRect(ox + 2, oy + 6, pw, ph, ph / 2); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, ph / 2); x.fill();
      x.strokeStyle = Q.gilt; x.lineWidth = 3; x.beginPath(); x.roundRect(ox + 7, oy + 7, pw - 14, ph - 14, (ph - 14) / 2); x.stroke();
      x.lineWidth = 1.5; x.beginPath(); x.roundRect(ox + 12, oy + 12, pw - 24, ph - 24, (ph - 24) / 2); x.stroke();
      x.save();
      x.beginPath(); x.rect(ox + 14, oy + 14, pw - 28, ph - 28); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      const cy = oy + Math.round(ph / 2) + 2, tx = Math.round(W / 2);
      if (st.a && e < 1) x.fillText(st.a, tx, cy - Math.round(e * ph));
      if (st.b) x.fillText(st.b, tx, cy + Math.round((1 - e) * ph));
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.cx - Wp / 2, Q.y);
    mesh.userData.show = (a, b, u) => {
      const q = Math.round(clamp(u) * 48) / 48;
      mesh.userData.set(q >= 1 ? { a: "", b, u: 1 } : { a, b, u: +ease.inOutCubic(q).toFixed(4) });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  // ---------------------------------------------------------------- everything, from one plan
  /** nouveau(plan) -> { group, panel, lines, leaves, blossoms, lily, uniforms, update(t) }; adds itself to the scene */
  function nouveau(plan) {
    const root = new THREE.Group(); root.name = "art-nouveau";
    root.add(room());
    const pg = new THREE.Group(); pg.name = "panelGroup";
    const w0 = VP.panelToWorld(PN, 0, 0, 0);
    pg.rotation.x = -PN.lean;
    pg.position.set(0, w0[1], w0[2]);
    root.add(pg);
    const C = plan.cells;
    const U = {
      uCells: { value: cellTexture(plan) }, uMottle: { value: mottleTexture() }, uT: { value: 0 },
      uBox: { value: new THREE.Vector4(C.x0, 0, C.W * C.px, C.H * C.px) },
      uSoft: { value: EN.soft }, uWet: { value: EN.wet }, uWetT: { value: EN.wetTime }, uRG: { value: EN.roughGround }, uRE: { value: EN.roughEnamel },
      uMott: { value: EN.groundMottle }, uGround: { value: col(P.ground) },
    };
    uploadTexture(stage, U.uCells.value, U.uMottle.value);
    pg.add(panel(plan, U));
    const ln = lines(plan); pg.add(ln.mesh); pg.add(ln.sparks);
    const lv = leaves(plan); lv.forEach((m) => pg.add(m));
    const bl = blossoms(plan); bl.forEach((m) => pg.add(m));
    const ly = lily(plan); pg.add(ly);
    stage.scene.add(root);
    const key = lights.key, kBase = key ? key.position.clone() : null, kTarget = key ? key.target.position.clone() : null;
    const LS = spec.lightSweep;
    function update(t) {
      U.uT.value = t;
      if (key) {
        // the light sweep (pure function of t): rotate the key round +Y through its target
        const a = LS.swing * THREE.MathUtils.smoothstep(t, LS.t0, LS.t1);
        const dx = kBase.x - kTarget.x, dz = kBase.z - kTarget.z, c = Math.cos(a), sn = Math.sin(a);
        key.position.set(kTarget.x + dx * c + dz * sn, kBase.y, kTarget.z - dx * sn + dz * c);
      }
      ln.update(t);
      for (const m of lv) m.userData.update(t);
      for (const m of bl) m.userData.update(t);
      ly.userData.update(t);
    }
    return { group: root, panelGroup: pg, lines: ln, leaves: lv, blossoms: bl, lily: ly, uniforms: U, update };
  }

  const props = { room, panel, lines, leaves, blossoms, lily, caption, nouveau };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: VP, motion: VP,
  };
}
