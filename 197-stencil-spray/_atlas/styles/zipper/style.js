// styles/zipper/style.js — "Zipper" (style contract, kit-api §3).
//
// A giant macro of a metal zipper on a bright cutting mat. teeth.js owns every number that moves: the slider's throat
// position s(t), every tooth pose as a closed form of its distance ahead of the throat, the tab hinge and the cutaway.
// Here: the cutting mat, two indigo woven tapes (ribbon meshes rewritten from t, beaded edge), 2 x N instanced brass
// teeth (one extruded outline with a bump on the +x face and a hollow on the -x face; row B is the mirror image), the
// bottom and top stops, and the slider (flared top plate, side walls hugging the jaws, a centre wedge, a lug and a
// hinged pull tab) whose shell can fade to a ghost. Nothing animates itself: zipper.userData.update(t) asks the plan.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { canvasTexture } from "../../kit/textures.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { depthOfField } from "../../kit/studio.js";
import { clamp, ease } from "../../kit/time.js";
import * as teeth from "./teeth.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const C3 = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

/** creased normals, then every (nearly) horizontal triangle gets its own face normal: flat caps, smooth bevels */
function smoothBevelFlatCaps(geo, creaseDeg = 40) {
  const g = toCreasedNormals(geo, (creaseDeg * Math.PI) / 180);
  const p = g.attributes.position.array, n = g.attributes.normal.array;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < p.length; t += 9) {
    a.set(p[t], p[t + 1], p[t + 2]); b.set(p[t + 3], p[t + 4], p[t + 5]); c.set(p[t + 6], p[t + 7], p[t + 8]);
    b.sub(a); c.sub(a); b.cross(c);
    const L = b.length();
    if (L < 1e-12) continue;
    b.multiplyScalar(1 / L);
    if (Math.abs(b.y) > 0.999) for (let k = 0; k < 9; k += 3) { n[t + k] = b.x; n[t + k + 1] = b.y; n[t + k + 2] = b.z; }
  }
  g.attributes.normal.needsUpdate = true;
  return g;
}

/** mirror a non-indexed geometry across z and keep its faces outward (swap two vertices per triangle) */
function mirrorZ(geo) {
  const g = geo.clone();
  g.scale(1, 1, -1);
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name], n = a.itemSize, arr = a.array;
    for (let t = 0; t < a.count; t += 3) {
      for (let k = 0; k < n; k++) { const i1 = (t + 1) * n + k, i2 = (t + 2) * n + k; const tmp = arr[i1]; arr[i1] = arr[i2]; arr[i2] = tmp; }
    }
    a.needsUpdate = true;
  }
  return g;
}

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette, Z = teeth.ZIP;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const dof = spec.dof && post && opts.dof !== false
    ? depthOfField(stage, { relativeAperture: spec.dof.relativeAperture, maxblur: spec.dof.maxblur, focus: "target" })
    : null;

  // ---------------------------------------------------------------- the cutting mat (painted once)
  function mat() {
    const M = spec.matTex, S = M.size, cv = newCanvas(S, S), x = canvas2d(cv);
    x.fillStyle = P.mat; x.fillRect(0, 0, S, S);
    const cell = S / M.cells; // one cell = M.cellWorld units
    const px = (w) => (w / M.cellWorld) * cell;
    x.fillStyle = P.matLine;
    for (let k = 0; k < M.cells; k++) {
      const p = k * cell;
      const major = k % M.majorEvery === 0;
      const lw = px(major ? M.majorLine : M.line);
      x.fillStyle = major ? P.matMajor : P.matLine;
      x.fillRect(p - lw / 2, 0, lw, S); x.fillRect(0, p - lw / 2, S, lw);
      if (p - lw / 2 < 0) { x.fillRect(S - lw / 2 + p, 0, lw, S); x.fillRect(0, S - lw / 2 + p, S, lw); }
    }
    const tex = canvasTexture(cv, { repeat: [M.size_world / (M.cells * M.cellWorld), M.size_world / (M.cells * M.cellWorld)], anisotropy: 8 });
    const m = materials.mat.clone(); m.map = tex;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(M.size_world, M.size_world), m);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(8, 0, 0); mesh.receiveShadow = true;
    return mesh;
  }

  // ---------------------------------------------------------------- woven indigo tape texture (plain weave + bump)
  function weaveTextures() {
    const W = spec.weave, S = W.size, n = W.threads, c = S / n;
    const cv = newCanvas(S, S), x = canvas2d(cv);
    const bv = newCanvas(S, S), b = canvas2d(bv);
    x.fillStyle = W.edge; x.fillRect(0, 0, S, S);
    b.fillStyle = "#000"; b.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const over = (i + j) % 2 === 0; // warp over weft or weft over warp
      const x0 = i * c, y0 = j * c;
      // a thread crossing: an elongated pillow along its own direction
      const g = over ? x.createLinearGradient(x0, y0, x0, y0 + c) : x.createLinearGradient(x0, y0, x0 + c, y0);
      const base = over ? W.warp : W.weft;
      g.addColorStop(0, W.edge); g.addColorStop(0.22, base); g.addColorStop(0.5, over ? W.hiWarp : W.hiWeft); g.addColorStop(0.78, base); g.addColorStop(1, W.edge);
      x.fillStyle = g; x.beginPath(); x.roundRect(x0 + 1.5, y0 + 1.5, c - 3, c - 3, c * 0.28); x.fill();
      const gb = over ? b.createLinearGradient(x0, y0, x0, y0 + c) : b.createLinearGradient(x0, y0, x0 + c, y0);
      gb.addColorStop(0, "#111"); gb.addColorStop(0.5, "#fff"); gb.addColorStop(1, "#111");
      b.fillStyle = gb; b.beginPath(); b.roundRect(x0 + 1.5, y0 + 1.5, c - 3, c - 3, c * 0.28); b.fill();
    }
    const map = canvasTexture(cv, { anisotropy: 8 });
    const bump = canvasTexture(bv, { anisotropy: 8, srgb: false });
    return { map, bump };
  }

  // ---------------------------------------------------------------- the tooth outline (local: X = along, Z = across)
  function toothGeometry() {
    const T = Z.tooth, hw = T.halfW, s = new THREE.Shape();
    const jw = 0.215, ww = 0.185;
    s.moveTo(-jw + 0.05, T.jawU);
    s.lineTo(jw - 0.05, T.jawU);
    s.quadraticCurveTo(jw, T.jawU, jw, T.jawU + 0.05);
    s.lineTo(jw, -0.42);
    s.quadraticCurveTo(ww, -0.36, ww, -0.3);
    s.quadraticCurveTo(ww, -0.2, hw, -0.16);
    s.lineTo(hw, T.bumpU - T.bumpR);
    s.absarc(hw, T.bumpU, T.bumpR, -Math.PI / 2, Math.PI / 2, false); // the BUMP on the +x face
    s.lineTo(hw, T.tipU - 0.11);
    s.quadraticCurveTo(hw, T.tipU, hw - 0.11, T.tipU);
    s.lineTo(-hw + 0.11, T.tipU);
    s.quadraticCurveTo(-hw, T.tipU, -hw, T.tipU - 0.11);
    s.lineTo(-hw, T.bumpU + T.hollowR);
    s.absarc(-hw, T.bumpU, T.hollowR, Math.PI / 2, -Math.PI / 2, true); // the HOLLOW on the -x face
    s.lineTo(-hw, -0.16);
    s.quadraticCurveTo(-ww, -0.2, -ww, -0.3);
    s.quadraticCurveTo(-ww, -0.36, -jw, -0.42);
    s.lineTo(-jw, T.jawU + 0.05);
    s.quadraticCurveTo(-jw, T.jawU, -jw + 0.05, T.jawU);
    const depth = T.thick - 2 * T.bevel;
    const geo = new THREE.ExtrudeGeometry(s, {
      depth, bevelEnabled: true, bevelThickness: T.bevel, bevelSize: T.bevel, bevelOffset: -T.bevel, bevelSegments: 5, curveSegments: 14,
    });
    // shape (x = along, y = across) -> local (X = along, Z = across), extruded upward
    geo.rotateX(Math.PI / 2);         // shape y -> +Z, extrusion z -> -Y
    geo.translate(0, T.y0 + T.thick - T.bevel, 0);
    return smoothBevelFlatCaps(geo, 40); // flat caps, smooth 5-step bevels
  }

  // ---------------------------------------------------------------- the slider (local: x = d from the throat)
  function extrudeY(shape, y0, h, bevel = 0.03, seg = 2) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, h - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 16 });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, y0 + h - bevel, 0);
    return toCreasedNormals(geo, (40 * Math.PI) / 180); // soft facets read as a pressed, slightly domed shell
  }
  function slider(ghostMats) {
    const SL = Z.slider, g = new THREE.Group();
    const half = (d) => teeth.sliderHalf(d, Z);
    const n = 40, ds = [];
    for (let k = 0; k <= n; k++) ds.push(SL.back + ((SL.front - SL.back) * k) / n);
    // top plate: flared outline following the converging jaws
    const plate = new THREE.Shape();
    plate.moveTo(ds[0], -half(ds[0]));
    for (const d of ds) plate.lineTo(d, -half(d));
    for (let k = ds.length - 1; k >= 0; k--) plate.lineTo(ds[k], half(ds[k]));
    plate.closePath();
    const plateMesh = new THREE.Mesh(extrudeY(plate, SL.plateY, SL.plateT, 0.045, 3), ghostMats.shell);
    g.add(plateMesh);
    // side walls (footprint = thin curved strips just outside the jaws)
    const walls = [];
    for (const sd of [-1, 1]) {
      const w = new THREE.Shape();
      w.moveTo(ds[0], sd * half(ds[0]));
      for (const d of ds) w.lineTo(d, sd * half(d));
      for (let k = ds.length - 1; k >= 0; k--) w.lineTo(ds[k], sd * (half(ds[k]) - SL.wall));
      w.closePath();
      const m = new THREE.Mesh(extrudeY(w, 0.16, SL.plateY - 0.16 + 0.01, 0.012, 1), ghostMats.wall);
      g.add(m); walls.push(m);
    }
    // the centre wedge (stays solid in the cutaway: the thing that splits / guides the rows)
    const W = SL.wedge, wd = new THREE.Shape();
    wd.moveTo(W.apex, 0);
    wd.quadraticCurveTo(W.apex + 0.35, -W.half * 0.55, W.front - 0.12, -W.half);
    wd.quadraticCurveTo(W.front, -W.half, W.front, -W.half + 0.12);
    wd.lineTo(W.front, W.half - 0.12);
    wd.quadraticCurveTo(W.front, W.half, W.front - 0.12, W.half);
    wd.quadraticCurveTo(W.apex + 0.35, W.half * 0.55, W.apex, 0);
    const wedge = new THREE.Mesh(extrudeY(wd, 0.05, SL.plateY - 0.05 + 0.02, 0.03, 2), materials.wedge);
    g.add(wedge);
    // lug (bridge) and the hinged pull tab
    const L = SL.lug, top = SL.plateY + SL.plateT;
    const lug = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.075, 12, 28, Math.PI), ghostMats.shell);
    lug.position.set(L.d, top - 0.02, 0);
    g.add(lug);
    const TB = SL.tab, tab = new THREE.Shape();
    const r0 = 0.3, r1 = TB.w / 2;
    tab.moveTo(-0.32, -r0);
    tab.lineTo(TB.len - r1, -r1);
    tab.absarc(TB.len - r1, 0, r1, -Math.PI / 2, Math.PI / 2, false);
    tab.lineTo(-0.32, r0);
    tab.absarc(-0.32, 0, r0, Math.PI / 2, (3 * Math.PI) / 2, false);
    const slot = new THREE.Path();
    slot.absellipse(-0.25, 0, 0.13, 0.2, 0, Math.PI * 2, true);
    tab.holes.push(slot);
    const pull = new THREE.Path();
    pull.absellipse(TB.len - r1 - 0.05, 0, 0.2, 0.26, 0, Math.PI * 2, true);
    tab.holes.push(pull);
    const tabGeo = extrudeY(tab, -TB.t / 2, TB.t, 0.03, 2);
    const tabMesh = new THREE.Mesh(tabGeo, ghostMats.shell);
    const hinge = new THREE.Group();
    hinge.position.set(L.d, top + L.h, 0);
    hinge.add(tabMesh);
    g.add(hinge);
    const shell = [plateMesh, ...walls, lug, tabMesh];
    for (const m of [...shell, wedge]) { m.castShadow = true; m.receiveShadow = true; }
    // ghost edges (top plate + tab outline), only shown in the cutaway
    const edgeMat = new THREE.LineBasicMaterial({ color: C3(spec.ghost.edge, spec.ghost.edgeLevel), transparent: true, opacity: 0, depthWrite: false });
    const plateEdges = new THREE.LineSegments(new THREE.EdgesGeometry(plateMesh.geometry, 30), edgeMat);
    const tabEdges = new THREE.LineSegments(new THREE.EdgesGeometry(tabGeo, 30), edgeMat);
    g.add(plateEdges); tabMesh.add(tabEdges);
    g.userData = { hinge, shell, edgeMat, wedge };
    return g;
  }

  // ---------------------------------------------------------------- the zipper
  function zipper(plan) {
    const g = new THREE.Group();
    const N = Z.N;
    // ---- tapes: one ribbon per row, rewritten from t
    const { map, bump } = weaveTextures();
    const tapeMat = materials.tape.clone();
    tapeMat.map = map; tapeMat.bumpMap = bump; tapeMat.bumpScale = spec.weave.bump * 30;
    const prof = [ // [u (across, toward the other row = +), height]
      [0.04, Z.tape.y + 0.004], [-0.3, 0.045], [-0.4, 0.1], // the inner edges overlap a hair at the centre (no mat line) [-0.47, 0.125], [-0.55, 0.12], [-0.62, 0.09], [-0.72, 0.055], [-0.9, 0.035],
      [-1.4, Z.tape.y], [-2.2, Z.tape.y], [-3.0, Z.tape.y], [-0.5 - Z.tape.width + 0.02, Z.tape.y], [-0.5 - Z.tape.width, 0.012],
    ];
    const TP = spec.tape, nx = TP.segX + 1, np = prof.length;
    const tapes = [0, 1].map((row) => {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(nx * np * 3), uv = new Float32Array(nx * np * 2);
      const idx = [];
      for (let i = 0; i < nx; i++) for (let j = 0; j < np; j++) {
        const xw = TP.xFrom + ((TP.xTo - TP.xFrom) * i) / (nx - 1);
        uv[(i * np + j) * 2] = xw * spec.weave.perUnit;
        uv[(i * np + j) * 2 + 1] = -prof[j][0] * spec.weave.perUnit;
        if (i < nx - 1 && j < np - 1) {
          const a = i * np + j, b = (i + 1) * np + j, c = a + 1, d = b + 1;
          if (row === 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); // faces up
        }
      }
      geo.setIndex(idx);
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      const mesh = new THREE.Mesh(geo, tapeMat);
      mesh.receiveShadow = true; mesh.castShadow = true;
      mesh.frustumCulled = false;
      g.add(mesh);
      return { row, mesh, geo, pos };
    });
    const setTape = (tp, s) => {
      const sd = teeth.sideOf(tp.row), p = tp.pos;
      for (let i = 0; i < nx; i++) {
        const xw = TP.xFrom + ((TP.xTo - TP.xFrom) * i) / (nx - 1);
        const L = teeth.rowLine(tp.row, xw, s, Z);
        // unit normal toward the other row: U = (-sd*slope... ) -> (sd*slope, -sd) normalised, in (x, z)
        const nrm = Math.hypot(1, L.slope);
        const ux = (sd * L.slope) / nrm, uz = -sd / nrm;
        for (let j = 0; j < np; j++) {
          const [u, h0] = prof[j], k = (i * np + j) * 3;
          const h = j === 0 && tp.row ? h0 + 0.004 : h0; // the two overlapping edges never share a depth
          p[k] = xw + ux * u; p[k + 1] = h; p[k + 2] = L.z + uz * u;
        }
      }
      tp.geo.attributes.position.needsUpdate = true;
      tp.geo.computeVertexNormals();
      tp.geo.computeBoundingSphere();
    };

    // ---- teeth: 2 instanced meshes (row B = mirror image)
    const geoA = toothGeometry(), geoB = mirrorZ(geoA);
    const toothMat = materials.brass.clone();
    const rows = [geoA, geoB].map((geo) => {
      const m = new THREE.InstancedMesh(geo, toothMat, N);
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      for (let i = 0; i < N; i++) m.setColorAt(i, new THREE.Color(1, 1, 1));
      g.add(m);
      return m;
    });
    const M4 = new THREE.Matrix4(), Rt = new THREE.Matrix4(), Tp = new THREE.Matrix4(), col = new THREE.Color();
    const setTeeth = (s) => {
      for (let row = 0; row < 2; row++) {
        const sd = teeth.sideOf(row), im = rows[row];
        for (let i = 0; i < N; i++) {
          const q = teeth.toothPose(row, i, s, Z);
          const L = teeth.rowLine(row, q.x, s, Z);
          const nrm = Math.hypot(1, L.slope);
          const vx = 1 / nrm, vz = L.slope / nrm;          // along the row
          const ux = (sd * L.slope) / nrm, uz = -sd / nrm; // across, toward the other row
          // local Z axis = U for row A; row B's geometry is mirrored, so its local Z = -U (right-handed basis)
          const zx = row ? -ux : ux, zz = row ? -uz : uz;
          M4.set(vx, 0, zx, q.x, 0, 1, 0, q.y, vz, 0, zz, q.z, 0, 0, 0, 1);
          // head-up tilt about the row line, pivoting at the jaw (local Z = jawU for A, -jawU for B)
          const pz = row ? -Z.tooth.jawU : Z.tooth.jawU, a = row ? q.tilt : -q.tilt;
          Rt.makeRotationX(a);
          Tp.makeTranslation(0, Z.tooth.y0, pz); M4.multiply(Tp); M4.multiply(Rt); Tp.makeTranslation(0, -Z.tooth.y0, -pz); M4.multiply(Tp);
          im.setMatrixAt(i, M4);
          // a glint as the tooth seats (peaks where the bump drops into the hollow)
          const gl = Math.exp(-(((q.d - Z.ENGAGE) / spec.glint.width) ** 2)) * (q.d > -0.6 ? 1 : 0);
          col.setRGB(1 + spec.glint.gain * gl, 1 + spec.glint.gain * gl * 0.92, 1 + spec.glint.gain * gl * 0.7);
          im.setColorAt(i, col);
        }
        im.instanceMatrix.needsUpdate = true;
        im.instanceColor.needsUpdate = true;
      }
    };

    // ---- stops
    const stopMat = materials.brass;
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 1.5, 2, 1, 2), stopMat);
    bottom.position.set(Z.bottomStop, 0.2, 0); bottom.castShadow = bottom.receiveShadow = true;
    g.add(bottom);
    const tops = [0, 1].map(() => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.62, 2, 1, 2), stopMat);
      m.castShadow = m.receiveShadow = true; g.add(m); return m;
    });

    // ---- half-step guides (beat 2): dashed lines from each row-A tooth across to the gap in row B
    const GD = spec.guides, gx = [];
    for (let x = GD.x0; x <= GD.x1 + 1e-9; x += Z.pitch) gx.push(x);
    const guideMat = new THREE.MeshBasicMaterial({ color: C3(GD.color), transparent: true, opacity: 0, depthWrite: false });
    const guides = new THREE.InstancedMesh(new THREE.PlaneGeometry(GD.width, GD.dash).rotateX(-Math.PI / 2), guideMat, gx.length * GD.perLine);
    guides.frustumCulled = false; guides.renderOrder = 2; guides.userData.noDepth = true;
    g.add(guides);
    const setGuides = (t, s) => {
      const al = plan.guidesAt(t);
      guideMat.opacity = GD.opacity * al;
      guides.visible = al > 0.001;
      let k = 0;
      for (const x of gx) {
        const half = teeth.off(x - s, Z) - Z.tooth.tipU - GD.inset;
        const len = 2 * half, nd = Math.max(0, Math.min(GD.perLine, Math.floor((len + GD.gap) / (GD.dash + GD.gap))));
        const used = nd * GD.dash + (nd - 1) * GD.gap;
        for (let j = 0; j < GD.perLine; j++, k++) {
          if (j < nd) { M4.makeTranslation(x, GD.y, -used / 2 + GD.dash / 2 + j * (GD.dash + GD.gap)); }
          else M4.makeScale(0, 0, 0);
          guides.setMatrixAt(k, M4);
        }
      }
      guides.instanceMatrix.needsUpdate = true;
    };

    // ---- slider
    const shellMat = materials.slider.clone(); shellMat.transparent = true;
    const wallMat = materials.slider.clone(); wallMat.transparent = true;
    const sl = slider({ shell: shellMat, wall: wallMat });
    g.add(sl);

    g.userData.update = (t) => {
      const s = plan.sAt(t);
      for (const tp of tapes) setTape(tp, s);
      setTeeth(s);
      setGuides(t, s);
      tops.forEach((m, row) => {
        const L = teeth.rowLine(row, Z.topStop, s, Z);
        m.position.set(Z.topStop, 0.19, L.z - teeth.sideOf(row) * 0.42);
        m.rotation.y = -Math.atan(L.slope);
      });
      sl.position.set(s, 0, 0);
      sl.userData.hinge.rotation.z = plan.tabAt(t);
      const gh = plan.ghostAt(t);
      const op = 1 - (1 - spec.ghost.opacity) * gh;
      shellMat.opacity = op; wallMat.opacity = 1 - (1 - spec.ghost.opacity * 1.6) * gh;
      shellMat.depthWrite = gh < 0.5; wallMat.depthWrite = gh < 0.5;
      sl.userData.edgeMat.opacity = gh;
      for (const m of sl.userData.shell) m.castShadow = gh < 0.5;
      return s;
    };
    g.userData.slider = sl;
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - 150;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(10,14,40,0.28)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // accent: a tiny closed zipper (two staggered rows of teeth), left of the text
      const cx = ox + 58, cy = oy + ph / 2;
      x.fillStyle = Q.tooth;
      for (let k = 0; k < 5; k++) {
        const yy = cy - 30 + k * 12;
        x.beginPath(); x.roundRect(cx - 16, yy, 18, 8, 3); x.fill();
        x.beginPath(); x.roundRect(cx - 2, yy + 6, 18, 8, 3); x.fill();
      }
      const tx = ox + pw / 2 + 40;
      x.save(); x.beginPath(); x.rect(ox + 100, oy + 6, pw - 112, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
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

  const props = { mat, zipper, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: teeth, motion: teeth, dof,
  };
}
