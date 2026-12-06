// styles/topo-stack/style.js — "Topo Stack" (style contract, kit-api §3).
//
// Every outline comes from contours.js (marching squares on one kit height field, once at load). A sheet is the
// region { h >= level k } turned into geometry: the convex cell polygons fan-triangulated as the top face (vertex
// colour darkens toward the boundary = the burnt laser rim), and every boundary segment extruded into a wall of three
// plies. The smooth hill is the same height field as a displaced grid; the contour lines are the same loops drawn as
// kit screenLines. The scene never animates anything itself: each prop's userData.update(t) reads the plan for t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { screenLines } from "../../kit/lines.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { noiseTexture, blobTexture, paintPixels, canvasTexture, fbm2 } from "../../kit/textures.js";
import { clamp, ease, smoothstep } from "../../kit/time.js";
import * as C from "./contours.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const beat = (t, a, b, e = "inOutCubic") => ease[e](clamp((t - a) / (b - a)));

const SMOKE_VS = /* glsl */ `
attribute float aSize; attribute float aAlpha;
uniform float uScale; varying float vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(-mv.z, 0.05);
  gl_Position = projectionMatrix * mv; vA = aAlpha;
}`;
const SMOKE_FS = /* glsl */ `
uniform sampler2D uMap; uniform vec3 uCol; varying float vA;
void main() {
  float a = texture2D(uMap, gl_PointCoord).a * vA;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uCol, a);
  #include <colorspace_fragment>
}`;

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, M = C.MODEL, T = M.T;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const plan = C.buildSheets();
  const fp = C.fingerprint(plan);
  if (typeof window !== "undefined") window.__topoHash = fp;

  // ---------------------------------------------------------------- shared plywood materials
  // birch-ply face: long soft grain along x, no tile seams (one texture over the model, mirrored repeats)
  const SH = spec.sheet, cA = new THREE.Color(P.ply), cB = new THREE.Color(P.plyDark), cL = new THREE.Color(P.plyLight);
  const wood = canvasTexture(paintPixels(SH.woodPx, (u, v) => {
    const w = fbm2(u * 3, v * 3, { seed: 134, octaves: 2, period: 3 });
    const g = fbm2(u * 4 + 1.7 * w, v * 64, { seed: 135, octaves: 3, period: 4 });
    const band = Math.pow(Math.abs(Math.sin((v * 22 + 2.2 * w) * Math.PI)), 6);
    const k = Math.min(1, Math.max(0, (g - 0.42) * 2.2)) * SH.grain + band * SH.figure;
    const base = cA.clone().lerp(cL, Math.max(0, 0.5 - g) * 0.8);
    const c = base.lerp(cB, Math.min(1, k));
    return [c.r, c.g, c.b];
  }));
  wood.wrapS = wood.wrapT = THREE.MirroredRepeatWrapping;
  const plyTop = new THREE.MeshStandardMaterial({ map: wood, vertexColors: true, roughness: 0.78, metalness: 0 });
  plyTop.name = "plyTop";
  const plyEdge = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  plyEdge.name = "plyEdge";

  /** sheetGeometry(region, { thick, charRim, uvShift, walls }) -> BufferGeometry (group 0 top, group 1 walls), y 0..thick */
  function sheetGeometry(R, { thick = T, charRim = spec.sheet.charRim, uvShift = 0, walls = true, topY = thick } = {}) {
    const S = spec.sheet, W = M.grid.x1 - M.grid.x0;
    const char = lin(P.char), white = new THREE.Color(1, 1, 1);
    const pos = [], nor = [], col = [], uv = [];
    const nt = R.tris.length / 3;
    for (let i = 0; i < nt; i++) {
      const x = R.tris[i * 3], z = R.tris[i * 3 + 1], c = R.tris[i * 3 + 2] * charRim;
      pos.push(x, topY, z); nor.push(0, 1, 0);
      const k = white.clone().lerp(char, c);
      col.push(k.r, k.g, k.b);
      uv.push((x - M.grid.x0) / W + uvShift, (z - M.grid.z0) / W + uvShift * 0.61);
    }
    const nTop = nt;
    if (walls) {
      const plies = P.plies.map((h) => lin(h));
      const bands = S.plyBands;
      for (const [ax, az, bx, bz, nx, nz] of R.segs) {
        let y0 = 0;
        bands.forEach((fr, bi) => {
          const y1 = bi === bands.length - 1 ? topY : y0 + fr * topY;
          const k = plies[bi];
          // two triangles, facing (nx, nz)
          const quad = [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y0, az], [bx, y1, bz], [ax, y1, az]];
          // winding: triangle (A0, B0, B1) faces (-ez, 0, ex) with e = B - A; flip it if that points inward
          const ex = bx - ax, ez = bz - az;
          const flip = -ez * nx + ex * nz < 0;
          const order = flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5];
          for (const o of order) { const q = quad[o]; pos.push(q[0], q[1], q[2]); nor.push(nx, 0, nz); col.push(k.r, k.g, k.b); uv.push(0, 0); }
          y0 = y1;
        });
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.addGroup(0, nTop, 0);
    if (pos.length / 3 > nTop) g.addGroup(nTop, pos.length / 3 - nTop, 1);
    g.computeBoundingSphere();
    return g;
  }
  const sheetMesh = (geo, name) => {
    const m = new THREE.Mesh(geo, [plyTop, plyEdge]);
    m.castShadow = true; m.receiveShadow = true; m.name = name;
    return m;
  };
  const closed = (loop, y) => { const p = loop.map(([x, z]) => [x, y, z]); p.push(p[0]); return p; };

  // ---------------------------------------------------------------- the workbench
  function bench() {
    const g = new THREE.Group(); g.name = "bench";
    const tex = noiseTexture({ size: 256, scale: 6, octaves: 3, seed: 34, colorA: "#ecebe6", colorB: "#fbfaf7", contrast: 0.6 });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(5, 4);
    const mat = materials.bench.clone(); mat.map = tex; mat.name = "benchTop";
    const top = new THREE.Mesh(new THREE.BoxGeometry(12, 0.2, 8), mat);
    top.position.set(0, -0.1, 0); top.receiveShadow = true; top.name = "benchTop";
    g.add(top);
    return g;
  }

  // ---------------------------------------------------------------- the smooth hill (beat 1-2) + glowing contour lines
  function hill() {
    const g = new THREE.Group(); g.name = "hillRig";
    const flat = new THREE.Group(); flat.name = "hillFlat"; g.add(flat);
    const { x0, x1, z0, z1 } = M.grid;
    const nx = 150, nz = 92;
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
    geo.rotateX(-Math.PI / 2);
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i) + (x0 + x1) / 2, z = pa.getZ(i) + (z0 + z1) / 2;
      pa.setXYZ(i, x, Math.max(C.yOf(C.heightAt(x, z)), -0.03), z);
    }
    geo.computeVertexNormals();
    const mat = materials.hill.clone(); mat.name = "frostedHill";
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = "hill";
    flat.add(mesh);
    const G = spec.lines.glow;
    const lines = plan.sheets.map((s) => {
      const l = screenLines(stage, s.loops.map((lp) => closed(lp, T * (s.k + 1))), { width: G.width, color: G.color, depth: "none", blending: "normal", name: `contour${s.k}`, renderOrder: 4 });
      flat.add(l);
      return l;
    });
    const glowA = lin(G.color, 1.35), ink = lin(spec.lines.map.color);
    const tmp = new THREE.Color();
    g.userData = {
      mesh, lines,
      /** update(t) -> visible */
      update(t) {
        const F = C.TIMES.flatten;
        const on = t < 6.0;
        g.visible = on;
        if (!on) return false;
        g.rotation.y = C.spinAngle(t);
        const f = beat(t, F.t0, F.t1, "inOutCubic");
        flat.scale.y = Math.max(1 - f, 0.0015);
        mat.opacity = materials.hill.opacity * (1 - smoothstep(0.35, 0.95, f));
        mesh.visible = mat.opacity > 0.004;
        tmp.copy(glowA).lerp(ink, smoothstep(0.2, 0.9, f));
        lines.forEach((l, k) => {
          const t0 = C.lineTime(k);
          const a = clamp((t - t0) / 0.12);
          l.userData.setLevel(a);
          l.userData.materials[0].uniforms.uColor.value.copy(tmp).multiplyScalar(1 + 1.6 * Math.exp(-Math.max(t - t0, 0) * 6) * (1 - f));
        });
        return true;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the glass level plane
  function levelPlane() {
    const { x0, x1, z0, z1 } = M.grid;
    const w = x1 - x0 + 0.1, d = z1 - z0 + 0.1;
    const g = new THREE.Group(); g.name = "levelPlane";
    const mat = new THREE.MeshBasicMaterial({ color: lin(P.plane), transparent: true, opacity: spec.plane.opacity, depthWrite: false, side: THREE.DoubleSide });
    mat.name = "levelGlass";
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    sheet.rotation.x = -Math.PI / 2; g.add(sheet);
    const edgeMat = new THREE.MeshBasicMaterial({ color: lin(P.plane, spec.plane.edge) }); edgeMat.name = "levelEdge";
    const bar = (bw, bd, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.012, bd), edgeMat); m.position.set(x, 0, z); g.add(m); };
    bar(w, 0.02, 0, d / 2); bar(w, 0.02, 0, -d / 2); bar(0.02, d, w / 2, 0); bar(0.02, d, -w / 2, 0);
    g.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    g.userData.update = (t) => {
      const S = C.TIMES.sweep;
      const on = t >= S.t0 - 0.12 && t < S.t1 + 0.25;
      g.visible = on;
      if (!on) return;
      g.position.y = C.sweepY(t);
      const a = clamp((t - (S.t0 - 0.12)) / 0.12) * (1 - clamp((t - S.t1) / 0.25));
      mat.opacity = spec.plane.opacity * a;
      g.scale.setScalar(0.96 + 0.04 * a);
    };
    return g;
  }

  // ---------------------------------------------------------------- the blank, the cut and the stack
  function stack() {
    const g = new THREE.Group(); g.name = "stack";
    const S0 = plan.sheets[0];
    const path = C.closedPath(S0.loops[0], [1.3, 0.6]);
    // blank = base piece + offcut (clean until the cut is done, then charred)
    const blank = new THREE.Group(); blank.name = "blank"; g.add(blank);
    const piece = new THREE.Group(); piece.name = "basePiece"; blank.add(piece);
    const pieceClean = sheetMesh(sheetGeometry(S0, { charRim: 0 }), "sheet0clean");
    const pieceBurnt = sheetMesh(sheetGeometry(S0, {}), "sheet0");
    piece.add(pieceClean, pieceBurnt);
    const offClean = sheetMesh(sheetGeometry(plan.offcut, { charRim: 0 }), "offcutClean");
    const offBurnt = sheetMesh(sheetGeometry(plan.offcut, {}), "offcut");
    const off = new THREE.Group(); off.name = "offcut"; off.add(offClean, offBurnt); blank.add(off);
    // the pencil map on the blank (every contour, incl. the lake)
    const Mp = spec.lines.map;
    const mapPolys = [];
    for (const s of plan.sheets) for (const lp of s.loops) mapPolys.push(closed(lp, T + 0.0008));
    const map = screenLines(stage, mapPolys, { width: Mp.width, color: Mp.color, depth: "visible", blending: "normal", bias: 0.01, name: "pencilMap", renderOrder: 3 });
    piece.add(map);
    // the char line the laser leaves
    const Cu = spec.lines.cut;
    const cut = screenLines(stage, [path.map(([x, z]) => [x, T + 0.001, z])], { width: Cu.width, color: Cu.color, depth: "visible", blending: "normal", bias: 0.012, name: "laserCut", renderOrder: 4 });
    piece.add(cut);
    // sheets 1..N-1 and the blue acrylic lake
    const sheets = [null];
    for (let k = 1; k < M.N; k++) {
      const m = sheetMesh(sheetGeometry(plan.sheets[k], { uvShift: k * spec.sheet.woodShift }), `sheet${k}`);
      g.add(m); sheets.push(m);
    }
    const lakeMat = materials.acrylic.clone(); lakeMat.name = "blueAcrylic";
    const lakeEdge = new THREE.MeshStandardMaterial({ color: lin("#1f6fc0"), roughness: 0.2, metalness: 0, transparent: true, opacity: 0.92 });
    lakeEdge.name = "acrylicEdge";
    const lakeGeo = sheetGeometry(plan.lake, { charRim: 0, topY: T * 0.84 });
    const lake = new THREE.Mesh(lakeGeo, [lakeMat, lakeEdge]);
    lake.castShadow = false; lake.receiveShadow = true; lake.name = "lake";
    g.add(lake);

    g.userData = {
      path, sheets, lake, piece, blank, map, cut,
      /** update(t) -> { traceU, dot:[x,y,z] | null } */
      update(t) {
        const Tm = C.TIMES;
        const on = t >= Tm.blank.t0;
        g.visible = on;
        if (!on) return { traceU: 0 };
        // blank rises out of the bench
        blank.scale.y = Math.max(beat(t, Tm.blank.t0, Tm.blank.t1, "outCubic"), 0.0015);
        // trace
        const u = clamp((t - Tm.trace.t0) / (Tm.trace.t1 - Tm.trace.t0));
        cut.userData.setProgress(u);
        const burnt = t >= Tm.trace.t1;
        cut.userData.setLevel(1 - clamp((t - Tm.trace.t1) / 0.12));
        pieceClean.visible = !burnt; pieceBurnt.visible = burnt;
        offClean.visible = !burnt; offBurnt.visible = burnt;
        // lift, offcut away, settle
        const lift = beat(t, Tm.lift.t0, Tm.lift.t1, "outCubic") * (1 - beat(t, Tm.settle.t0, Tm.settle.t1, "inQuad"));
        piece.position.y = Tm.lift.h * lift;
        const so = beat(t, Tm.offcut.t0, Tm.offcut.t1, "inCubic");
        off.position.y = -T * 1.3 * so;
        off.visible = so < 1;
        // pencil map fades once the stack covers it (it stays under the sheets anyway)
        map.userData.setLevel(1 - 0.0 * so);
        // drops
        for (let k = 1; k < M.N; k++) {
          const y = C.dropOffset(t, C.dropStart(k));
          const m = sheets[k];
          m.visible = Number.isFinite(y);
          if (m.visible) m.position.y = k * T + y;
        }
        const ly = C.dropOffset(t, C.lakeStart());
        lake.visible = Number.isFinite(ly);
        if (lake.visible) lake.position.y = M.lake.layer * T + ly;
        const dot = u > 0 && u < 1 ? C.along(path, u) : null;
        return { traceU: u, dot };
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the laser head, beam, dot and smoke
  function laser(path) {
    const L = spec.laser;
    const g = new THREE.Group(); g.name = "laser";
    const head = new THREE.Group(); head.name = "laserHead"; g.add(head);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, 0.17), materials.head); body.position.y = 0.11; head.add(body);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.034, 0.06, 20), materials.metal); nozzle.position.y = 0.03; head.add(nozzle);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.005), new THREE.MeshBasicMaterial({ color: lin(P.laser, 2.2) }));
    led.position.set(0.04, 0.14, 0.0855); head.add(led);
    const beamMat = new THREE.MeshBasicMaterial({ color: lin(P.laser, L.glow * 0.6), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    beamMat.name = "laserBeam";
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(L.beam, L.beam, 1, 8), beamMat); beam.userData.noDepth = true;
    g.add(beam);
    const blob = blobTexture({ size: 128 });
    const dotMat = new THREE.SpriteMaterial({ map: blob, color: lin(P.laserHot, L.glow), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    dotMat.name = "laserDot";
    const dot = new THREE.Sprite(dotMat); dot.scale.setScalar(L.dot); g.add(dot);
    const haloMat = new THREE.SpriteMaterial({ map: blob, color: lin(P.laser, 1.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    haloMat.name = "laserHalo";
    const halo = new THREE.Sprite(haloMat); halo.scale.setScalar(L.dot * 3.2); g.add(halo);

    // smoke puffs
    const puffs = C.smokePlan(path);
    const n = puffs.length;
    const sg = new THREE.BufferGeometry();
    const sp = new Float32Array(n * 3), ss = new Float32Array(n), sa = new Float32Array(n);
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute("aSize", new THREE.BufferAttribute(ss, 1).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute("aAlpha", new THREE.BufferAttribute(sa, 1).setUsage(THREE.DynamicDrawUsage));
    const smokeMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: blob }, uCol: { value: lin(P.smoke) }, uScale: { value: stage.height / (2 * Math.tan(((spec.camera.fov * Math.PI) / 180) / 2)) } },
      vertexShader: SMOKE_VS, fragmentShader: SMOKE_FS, transparent: true, depthWrite: false,
    });
    smokeMat.name = "smoke";
    const smoke = new THREE.Points(sg, smokeMat); smoke.frustumCulled = false; smoke.renderOrder = 5; smoke.name = "smoke";
    g.add(smoke);
    const SM = spec.smoke;

    g.userData = {
      /** update(t, traceU, pieceY) */
      update(t, pieceY = 0) {
        const Tm = C.TIMES;
        const inA = beat(t, Tm.laserIn.t0, Tm.laserIn.t1, "outCubic"), outA = beat(t, Tm.laserOut.t0, Tm.laserOut.t1, "inCubic");
        const on = t >= Tm.laserIn.t0 && t < Tm.laserOut.t1 + 0.6;
        const u = clamp((t - Tm.trace.t0) / (Tm.trace.t1 - Tm.trace.t0));
        const [x, z] = C.along(path, u);
        const hy = T + L.headY + (1 - inA) * 1.1 + outA * 1.3;
        head.visible = on;
        head.position.set(x, hy, z);
        const firing = t >= Tm.trace.t0 && t < Tm.trace.t1;
        beam.visible = firing; dot.visible = firing; halo.visible = firing;
        if (firing) {
          const flick = 0.85 + 0.15 * Math.sin(t * 97.0) * Math.sin(t * 41.0);
          dot.position.set(x, T + 0.004, z); halo.position.set(x, T + 0.003, z);
          dot.scale.setScalar(L.dot * flick);
          beam.position.set(x, T + L.headY / 2, z); beam.scale.set(1, L.headY, 1);
        }
        // smoke
        let any = false;
        for (let i = 0; i < n; i++) {
          const p = puffs[i], a = (t - p.tb) / p.life;
          if (a < 0 || a >= 1) { sa[i] = 0; ss[i] = 0; sp[i * 3 + 1] = -5; continue; }
          any = true;
          const r = ease.outCubic(a);
          sp[i * 3] = p.x + p.dx * r; sp[i * 3 + 1] = T + 0.01 + p.rise * r + (p.lift ? pieceY : 0); sp[i * 3 + 2] = p.z + p.dz * r;
          ss[i] = SM.size * p.size * (0.45 + 1.3 * r);
          sa[i] = SM.alpha * smoothstep(0, 0.12, a) * (1 - a) * (1 - a);
        }
        smoke.visible = any;
        sg.attributes.position.needsUpdate = true; sg.attributes.aSize.needsUpdate = true; sg.attributes.aAlpha.needsUpdate = true;
        g.visible = on || any;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line, rolling
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - 120;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(20,10,4,0.30)"; x.beginPath(); x.roundRect(ox + 5, oy + 9, pw, ph, 18); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 18); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 16); x.stroke();
      // accent: three stacked contour rings (a tiny topo map) on the left
      x.strokeStyle = Q.edge; x.lineWidth = 3.5;
      for (let i = 0; i < 3; i++) { x.beginPath(); x.ellipse(ox + 46, oy + ph / 2, 26 - i * 8.5, 19 - i * 6.5, -0.3, 0, Math.PI * 2); x.stroke(); }
      const tx = ox + 92;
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

  const props = { bench, hill, levelPlane, stack, laser, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: C, motion: C, sheets: plan, fingerprint: fp,
  };
}
