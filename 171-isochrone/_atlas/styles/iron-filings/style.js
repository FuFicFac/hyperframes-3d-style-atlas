// styles/iron-filings/style.js — "Iron Filings" (style contract, kit-api §3).
//
// A pale birch table; a sheet of white paper lying 5 cm above it (on a clear plate we never see); red-and-blue bar
// magnets on the table under the sheet. The paper is a transparent standard material: at rest it lets a faint ghost of
// the magnets through, and it goes semi-clear (a cutaway) on cue. The filings are ONE InstancedMesh of ~8 600 thin
// steel rods (MeshStandardMaterial, so the stock shader applies instanceMatrix and instanceColor); every frame
// filings.userData.update(t) asks the plan (field.js) for each rod's position, yaw and tilt at t and writes the
// instance matrices directly. Field lines are kit screenLines (normal blending, dark ink on paper). The caption is a
// fixed overlay plate with two-line labels that roll between beats. Nothing animates itself; the scene drives it all.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS, createTextLabel } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, paperTexture } from "../../kit/textures.js";
import { screenLines } from "../../kit/lines.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { clamp, ease, rng } from "../../kit/time.js";
import * as fieldPlan from "./field.js";
import { SHEET, MAG, ROD } from "./field.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };

  // ---------------------------------------------------------------- table + paper
  function table() {
    const T = spec.table;
    const tex = woodTexture({ size: 1024, ...T.wood });
    tex.repeat?.set?.(T.repeat[0], T.repeat[1]);
    const mat = materials.table.clone(); mat.map = tex; mat.name = "birch";
    const m = new THREE.Mesh(new THREE.PlaneGeometry(T.size[0], T.size[1]), mat);
    m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.name = "table";
    return m;
  }

  function paper() {
    const Q = spec.paper;
    const mat = materials.paper.clone();
    mat.map = paperTexture({ size: 512, base: P.paper, fiber: 0.035, grain: 0.03, seed: 140, variant: "even" });
    mat.map.repeat?.set?.(2, 1.2);
    mat.transparent = true; mat.opacity = Q.opacity; mat.depthWrite = true; mat.name = "paper";
    const m = new THREE.Mesh(new THREE.PlaneGeometry(SHEET.w, SHEET.d), mat);
    m.rotation.x = -Math.PI / 2; m.position.y = SHEET.y; m.receiveShadow = true; m.castShadow = false; m.name = "paper";
    m.renderOrder = 1;
    m.userData.setClear = (c) => { mat.opacity = Q.opacity + (Q.clearOpacity - Q.opacity) * clamp(c); };
    return m;
  }

  // ---------------------------------------------------------------- bar magnet (N half red at local +x)
  function magnet(name = "magnet") {
    const g = new THREE.Group(); g.name = name;
    const half = MAG.len / 2;
    const geo = new RoundedBoxGeometry(half, MAG.h, MAG.wid, 3, 0.006);
    const n = new THREE.Mesh(geo, materials.north); n.position.set(half / 2, MAG.h / 2, 0);
    const s = new THREE.Mesh(geo, materials.south); s.position.set(-half / 2, MAG.h / 2, 0);
    for (const m of [n, s]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
    const M = spec.magnet;
    for (const [ch, x] of [["N", half * 0.62], ["S", -half * 0.62]]) {
      const lab = createTextLabel(ch, { height: M.letter, color: M.letterColor, weight: 900, font: FONTS.sans, padding: 0.05 });
      lab.rotation.x = -Math.PI / 2;   // flat on the top face, upright on screen
      lab.position.set(x, MAG.h + 0.0008, 0);
      g.add(lab);
    }
    g.visible = false;
    /** setPose(m | null) — m = { x, z, a } from plan.magnetsAt(t) (a = angle of N end, 0 = +x, π/2 = +z) */
    g.userData.setPose = (m) => {
      g.visible = !!m;
      if (!m) return;
      g.position.set(m.x, 0, m.z);
      g.rotation.set(0, -m.a, 0);
    };
    return g;
  }

  // ---------------------------------------------------------------- filings: one InstancedMesh
  function filings(plan) {
    const F = spec.filings;
    const geo = new THREE.BoxGeometry(1, ROD.h, ROD.w);
    const mat = materials.iron.clone(); mat.name = "ironFilings";
    const mesh = new THREE.InstancedMesh(geo, mat, plan.N);
    mesh.name = "filings"; mesh.castShadow = spec.filings.shadows; mesh.receiveShadow = false; mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const R = rng(1401);
    const a = new THREE.Color(P.iron), b = new THREE.Color(P.ironHi), c = new THREE.Color();
    for (let k = 0; k < plan.N; k++) {
      const u = R.next();
      c.copy(a).lerp(b, u * u * F.colorJitter * 3);
      mesh.setColorAt(k, c);
    }
    mesh.instanceColor.needsUpdate = true;
    const buf = plan.newBuffers();
    const E = mesh.instanceMatrix.array;
    mesh.userData.update = (t) => {
      plan.rodsAt(t, buf);
      for (let k = 0; k < plan.N; k++) {
        const o = k * 16, L = buf.s[k];
        if (L <= 0) { for (let j = 0; j < 16; j++) E[o + j] = 0; E[o + 15] = 1; continue; }
        const cT = Math.cos(buf.yaw[k]), sT = Math.sin(buf.yaw[k]), cE = Math.cos(buf.el[k]), sE = Math.sin(buf.el[k]);
        // columns: X = rod axis × length, Y = rod "up", Z = side (right-handed)
        E[o] = cE * cT * L; E[o + 1] = sE * L; E[o + 2] = cE * sT * L; E[o + 3] = 0;
        E[o + 4] = -sE * cT; E[o + 5] = cE; E[o + 6] = -sE * sT; E[o + 7] = 0;
        E[o + 8] = -sT; E[o + 9] = 0; E[o + 10] = cT; E[o + 11] = 0;
        E[o + 12] = buf.x[k]; E[o + 13] = buf.y[k]; E[o + 14] = buf.z[k]; E[o + 15] = 1;
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    return mesh;
  }

  // ---------------------------------------------------------------- traced field lines (faint ink over the pattern)
  function fieldLines(polys2d, o = {}) {
    const L = { ...spec.lines, ...o };
    const polys = polys2d.map((p) => p.map(([x, z]) => [x, SHEET.y + 0.004, z]));
    const m = screenLines(stage, polys, { width: L.width, color: L.color, level: L.level, blending: "normal", depth: "none", order: "parallel", renderOrder: 3, name: "fieldLines" });
    m.userData.setProgress(0); m.userData.setLevel(0);
    return m;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, two-line labels
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current lines, b = next lines, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const tx0 = 78;
    const sizeFor = (lines) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = Math.max(...lines.map((s) => mx.measureText(s).width));
      const avail = Q.w - tx0 - 26;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(20,16,10,0.28)"; x.beginPath(); x.roundRect(ox + 4, oy + 9, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // accent: a little upright bar magnet, N red over S blue
      const bx = ox + 26, bw = 22, bh = ph - 58, by = oy + 29;
      x.fillStyle = Q.north; x.beginPath(); x.roundRect(bx, by, bw, bh / 2, [6, 6, 0, 0]); x.fill();
      x.fillStyle = Q.south; x.beginPath(); x.roundRect(bx, by + bh / 2, bw, bh / 2, [0, 0, 6, 6]); x.fill();
      const tx = ox + tx0;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 8, pw - (tx - ox) - 10, ph - 16); x.clip();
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

  const props = { table, paper, magnet, filings, fieldLines, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: fieldPlan, motion: fieldPlan,
  };
}
