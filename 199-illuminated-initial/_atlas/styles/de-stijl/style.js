// styles/de-stijl/style.js — "De Stijl" (style contract, kit-api §3).
//
// A thick white lacquered square slab on a small beech table easel in a pale gallery. The composition comes from
// grid-plan.js (a seeded recursive split; never a copy of a known painting). Black bars are separate raised lacquer
// strips that slide in through the slab edge: each entry edge has its own world-space clipping plane, so a bar
// appears to come out of a slot in the edge. Coloured cells are recessed pockets: the white face of the body is
// discarded inside the pocket rectangle (colour AND shadow-depth pass, so the pocket floor is lit and shadowed
// correctly), and a BackSide box shows the pocket floor and walls; its shader floods colour up from the bottom edge
// behind a wavy front that levels out. Measuring rulers are kit screenLines drawn on the face.
// Nothing animates itself: slab.userData.update(t) asks the plan for every bar, pocket and ruler; light.update(t) moves
// the gallery strip that sweeps the gloss.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, gradientTexture } from "../../kit/textures.js";
import { RoundedBoxGeometry, contactShadow } from "../../kit/builders.js";
import { studioEnvironment } from "../../kit/studio.js";
import { screenLines } from "../../kit/lines.js";
import { clamp, ease } from "../../kit/time.js";
import * as grid from "./grid-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const C3 = (hex) => new THREE.Color(hex);

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  stage.renderer.localClippingEnabled = true;
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const B = spec.slab, S = B.side, T = B.thick, half = S / 2;
  const pose = grid.slabPose(B);

  // ---------------------------------------------------------------- gallery light: reflections + the sweeping strip
  const studio = studioEnvironment(stage, spec.studio, { lights: {} });
  const light = {
    studio,
    /** update(t, { rotation, sweepU, sweepLevel }) — the scene passes values derived from t only */
    update(t, o = {}) {
      studio.set({ level: 1, rotation: o.rotation ?? 0, sweepU: o.sweepU ?? 0, sweepLevel: o.sweepLevel ?? 0, yaw: o.yaw ?? 0 });
    },
  };

  // ---------------------------------------------------------------- textures
  const beechTex = woodTexture({ size: 512, boards: 2, seed: 193, contrast: 0.3, grainFreq: 10, dark: "#c79e6c", mid: "#d9b88c", light: "#ead2ad", seam: "#c49a68", repeat: [1, 1] });
  const tableTex = woodTexture({ size: 1024, boards: 6, seed: 31, contrast: 0.16, grainFreq: 30, grainWarp: 0.55, dark: "#d6c9b2", mid: "#e4dac8", light: "#efe8dc", seam: "#cbbb9f", repeat: [3, 2] });
  const wallTex = gradientTexture({ size: 256, stops: [[0, "#e6e5e1"], [0.55, "#f0efec"], [1, "#f5f4f1"]], angle: 90 });

  // ---------------------------------------------------------------- the gallery: table top + wall
  function room() {
    const g = new THREE.Group();
    const R = spec.room;
    const tm = materials.table.clone(); tm.map = tableTex;
    const table = new THREE.Mesh(new THREE.BoxGeometry(R.table.w, 0.04, R.table.d), tm);
    table.position.set(0, -0.02, -0.15);
    table.receiveShadow = true;
    g.add(table);
    const wm = materials.wall.clone(); wm.map = wallTex; wm.color.set("#ffffff");
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), wm);
    wall.position.set(0, 1.2, R.wallZ);
    wall.receiveShadow = true;
    g.add(wall);
    const cs = contactShadow({ w: S + 0.16, d: 0.42, opacity: 0.32, color: "#3a2e20", y: 0.0008 });
    cs.position.z = -0.12;
    g.add(cs);
    return g;
  }

  // ---------------------------------------------------------------- the easel (beech): ledge, legs, mast, back leg, clamp
  function easel() {
    const g = new THREE.Group();
    const E = spec.easel, m = materials.beech.clone();
    m.map = beechTex;
    const add = (geo, pos, rotX = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(...pos);
      mesh.rotation.x = rotX;
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    const beam = (a, b, w, d) => {
      const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), L = A.distanceTo(Bv);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, L, d), m);
      mesh.position.copy(A).add(Bv).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize());
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    const lw = half + 0.035;
    // ledge the slab stands on, with a low front lip
    add(new RoundedBoxGeometry(2 * lw, E.wood, E.ledgeDepth, 2, 0.002), [0, B.ledgeY - E.wood / 2, -0.021]);
    add(new RoundedBoxGeometry(2 * lw, E.lip, 0.009, 2, 0.002), [0, B.ledgeY + E.lip / 2 - 0.001, 0.0075]);
    // two short splayed front legs under the ledge ends
    for (const sx of [-1, 1]) beam([sx * (half - 0.03), B.ledgeY - E.wood, -0.03], [sx * (half + 0.015), 0, 0.03], E.wood, E.wood);
    // the mast behind the slab, parallel to it, from the table to above the top edge
    const zm = -T - E.mast / 2 - 0.001;
    const yLow = -(pose.centre[1] + zm * Math.sin(pose.lean)) / Math.cos(pose.lean);
    const a = pose.toWorld(0, yLow, zm), b = pose.toWorld(0, half + 0.07, zm);
    beam(a, b, E.mast, E.mast);
    // the clamp block sitting on the top edge
    const cTop = pose.toWorld(0, half + 0.011, -T / 2);
    add(new RoundedBoxGeometry(E.clamp, 0.022, T + 0.012, 2, 0.003), cTop, -pose.lean);
    // back leg from high on the mast down to the table
    beam(pose.toWorld(0, half * 0.45, zm - 0.01), [0, 0, -0.42], E.wood, E.wood);
    return g;
  }

  // ---------------------------------------------------------------- the slab: body with pockets, bars, fills, rulers
  function slab(plan) {
    const g = new THREE.Group();
    g.position.set(...pose.centre);
    g.rotation.x = -pose.lean;
    g.updateMatrixWorld(true);

    // body: rounded white lacquer box, front face at z = 0 of the group; pockets are cut by discard (colour + depth)
    const holeU = {
      uHole: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(9, 9, 9, 9)) },
      uHoleOn: { value: [0, 0, 0, 0] },
      uFaceZ: { value: T / 2 - 0.0002 },
    };
    const HOLE_DECL = `
varying vec3 vHolePos;
uniform vec4 uHole[4];
uniform float uHoleOn[4];
uniform float uFaceZ;
float holeMask(vec3 p) {
  float m = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 r = uHole[i];
    float inside = step(r.x, p.x) * step(p.x, r.z) * step(r.y, p.y) * step(p.y, r.w);
    m = max(m, inside * uHoleOn[i]);
  }
  return m * step(uFaceZ, p.z);
}`;
    const patchHoles = (mat, key, atEnd) => {
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, holeU);
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vHolePos;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHolePos = position;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${HOLE_DECL}`);
        sh.fragmentShader = atEnd
          ? sh.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (holeMask(vHolePos) > 0.5) discard;")
          : sh.fragmentShader.replace("void main() {", "void main() {\nif (holeMask(vHolePos) > 0.5) discard;");
      };
      mat.customProgramCacheKey = () => key;
    };
    const bodyMat = materials.lacquer.clone();
    patchHoles(bodyMat, "de-stijl-body", true);
    const body = new THREE.Mesh(new RoundedBoxGeometry(S, S, T, 4, B.radius), bodyMat);
    body.position.z = -T / 2;
    body.castShadow = body.receiveShadow = true;
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    patchHoles(depthMat, "de-stijl-body-depth", false);
    body.customDepthMaterial = depthMat;
    body.name = "slabBody";
    g.add(body);

    // bars: one material per entry edge, clipped by a world-space plane through that slab edge
    const Bar = spec.bar, barH = Bar.proud + Bar.embed;
    const clipMat = new Map();
    const planeFor = (o, entry) => {
      // keep the slab side of the edge: local normal points inward
      const n = o === "h" ? new THREE.Vector3(entry === "lo" ? 1 : -1, 0, 0) : new THREE.Vector3(0, entry === "lo" ? 1 : -1, 0);
      const pl = new THREE.Plane(n, half);
      return pl.applyMatrix4(g.matrixWorld);
    };
    const matFor = (o, entry) => {
      const k = `${o}-${entry}`;
      if (!clipMat.has(k)) {
        const m = materials.bar.clone();
        m.clippingPlanes = [planeFor(o, entry)];
        m.clipShadows = true;
        m.side = THREE.DoubleSide;
        clipMat.set(k, m);
      }
      return clipMat.get(k);
    };
    const bars = new Map();
    for (const b of plan.bars) {
      const L = b.L + 2 * Bar.overlap;
      const geo = b.o === "h" ? new RoundedBoxGeometry(L, plan.w, barH, 2, Bar.radius) : new RoundedBoxGeometry(plan.w, L, barH, 2, Bar.radius);
      const mesh = new THREE.Mesh(geo, matFor(b.o, b.entry));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = `bar${b.id}`;
      mesh.visible = false;
      g.add(mesh);
      bars.set(b.id, mesh);
    }
    const zBar = (Bar.proud - Bar.embed) / 2;

    // pockets: BackSide boxes (floor + walls seen from inside), colour floods up from the bottom edge
    const K = spec.pocket;
    const pockets = plan.fills.map((F, k) => {
      const r = F.rect, pw = r.x1 - r.x0, ph = r.y1 - r.y0;
      const geo = new THREE.BoxGeometry(pw, ph, 1);
      geo.translate(0, 0, -0.5);
      const m = materials.colour.clone();
      m.side = THREE.BackSide;
      const U = {
        uFront: { value: -9 },
        uWave: { value: 0 },
        uWaveK: { value: (Math.PI * 2) / K.waveLength },
        uWavePhase: { value: 0 },
        uCol: { value: C3(P[F.name]) },
        uPrimer: { value: C3(P.primer) },
        uMen: { value: K.meniscus },
        uGloss: { value: 0 },
      };
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vPk;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPk = position;");
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <common>", `#include <common>
varying vec3 vPk;
uniform float uFront, uWave, uWaveK, uWavePhase, uMen, uGloss;
uniform vec3 uCol, uPrimer;`)
          .replace("#include <color_fragment>", `#include <color_fragment>
float pkF = uFront + uWave * sin(vPk.x * uWaveK + uWavePhase);
float pkBelow = 1.0 - smoothstep(pkF - 0.0004, pkF + 0.0004, vPk.y);
float pkMen = (1.0 - smoothstep(0.0, uMen, pkF - vPk.y)) * pkBelow * step(0.0001, uWave);
diffuseColor.rgb = mix(uPrimer, uCol, pkBelow);
diffuseColor.rgb = mix(diffuseColor.rgb, min(uCol * 1.25 + 0.06, vec3(1.0)), pkMen * 0.55);`)
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
totalEmissiveRadiance += (diffuseColor.rgb * 0.5 + 0.12) * uGloss * pkBelow;`);
      };
      m.customProgramCacheKey = () => "de-stijl-pocket";
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.visible = false;
      mesh.name = `pocket-${F.name}`;
      mesh.userData.U = U;
      mesh.userData.ph = ph;
      g.add(mesh);
      holeU.uHole.value[k].set(r.x0, r.y0, r.x1, r.y1);
      return mesh;
    });

    // measuring rulers: an L of two combs from the cell's top-left corner, along the top and down the left side
    // (drawn on together, blink once, fade)
    const TK = spec.ticks;
    const comb = (a, b, fixed, axis, sign) => {
      // axis "x": runs along x at y = fixed; axis "y": along y at x = fixed; ticks point `sign` across the line
      const pts = [], n = Math.max(1, Math.round(Math.abs(b - a) / TK.step));
      const P2 = (s, off) => (axis === "x" ? [s, fixed + sign * off, TK.z] : [fixed + sign * off, s, TK.z]);
      for (let i = 0; i <= n; i++) {
        const s = a + ((b - a) * i) / n, len = i === 0 || i === n ? TK.major : TK.minor;
        pts.push(P2(s, 0), P2(s, len), P2(s, 0));
      }
      return pts;
    };
    const rulers = plan.ticks.map((Kt) => {
      const r = Kt.rect, ins = TK.inset, cx = r.x0 + ins, cy = r.y1 - ins;
      const polys = [
        comb(cx, r.x1 - 0.006, cy, "x", -1),
        comb(cy, r.y0 + 0.006, cx, "y", 1),
      ];
      const lines = screenLines(stage, polys, { width: TK.width, color: TK.color, blending: "normal", order: "parallel", bias: 0.002, depth: "visible" });
      lines.visible = false;
      g.add(lines);
      return lines;
    });

    g.userData.update = (t) => {
      for (const b of plan.bars) {
        const st = plan.barAt(b.id, t), mesh = bars.get(b.id);
        mesh.visible = st.on;
        if (b.o === "h") mesh.position.set(st.c, b.P, zBar);
        else mesh.position.set(b.P, st.c, zBar);
      }
      plan.fills.forEach((F, k) => {
        const f = plan.fillAt(k, t), mesh = pockets[k], U = mesh.userData.U, ph = mesh.userData.ph;
        mesh.visible = f.on && f.sink > 0.001;
        holeU.uHoleOn.value[k] = mesh.visible ? 1 : 0;
        mesh.scale.z = Math.max(1e-4, K.depth * f.sink);
        const top = ph / 2 + K.wave + 0.002;
        U.uFront.value = f.front <= 0 ? -ph : -ph / 2 + f.front * (top + ph / 2);
        U.uWave.value = K.wave * f.wave;
        U.uWavePhase.value = (t - F.t0) * 7.5;
        U.uGloss.value = f.gloss * K.gloss;
      });
      plan.ticks.forEach((Kt, k) => {
        const s = plan.tickAt(k, t), L = rulers[k];
        L.userData.setProgress(s.progress);
        L.userData.setLevel(s.level);
        L.visible = s.level > 0.001 && s.progress > 0;
      });
    };
    g.userData.bars = bars;
    g.userData.pockets = pockets;
    g.userData.rulers = rulers;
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
      const w = mx.measureText(s).width, avail = Q.w - 160;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, Wc, Hc, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(20,18,14,0.22)"; x.fillRect(ox + 5, oy + 8, pw, ph);
      x.fillStyle = Q.plate; x.fillRect(ox, oy, pw, ph);
      // accent: a tiny original grid, white field, black lines, three primary blocks
      const gx = ox + 22, gy = oy + 18, gs = ph - 36, lw = 4;
      x.fillStyle = P.white; x.fillRect(gx, gy, gs, gs);
      x.fillStyle = P.red; x.fillRect(gx, gy, gs * 0.62, gs * 0.58);
      x.fillStyle = P.blue; x.fillRect(gx + gs * 0.62, gy + gs * 0.58, gs * 0.38, gs * 0.42);
      x.fillStyle = P.yellow; x.fillRect(gx, gy + gs * 0.8, gs * 0.3, gs * 0.2);
      x.fillStyle = P.black;
      x.fillRect(gx + gs * 0.62 - lw / 2, gy, lw, gs);
      x.fillRect(gx, gy + gs * 0.58 - lw / 2, gs, lw);
      x.fillRect(gx, gy + gs * 0.8 - lw / 2, gs * 0.62, lw);
      x.fillRect(gx + gs * 0.3 - lw / 2, gy + gs * 0.58, lw, gs * 0.42);
      x.strokeStyle = P.white; x.lineWidth = 2; x.strokeRect(gx - 1, gy - 1, gs + 2, gs + 2);
      const tx = ox + 100 + (pw - 100) / 2;
      x.save(); x.beginPath(); x.rect(ox + 96, oy + 4, pw - 104, ph - 8); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      const roll = ph * 0.9;
      const lineAt = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.05 + dy); };
      if (st.e < 1) lineAt(st.a, st.sa, -st.e * roll);
      if (st.b) lineAt(st.b, st.sb, (1 - st.e) * roll);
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

  const props = { room, easel, slab, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: grid, motion: grid, light, helpers: { pose },
  };
}
