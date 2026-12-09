// styles/bauhaus/style.js — "Bauhaus" (style contract, kit-api §3).
//
// A pale studio: a warm-grey table (a deep slab whose top is y = 0) pushed against a pale wall (z = 0). Big solid
// primitives in matte primary paint: a red cube, a blue sphere sitting on a flat blue disc, a yellow equilateral
// triangular prism, two black square bars and a white quarter-ring, all slightly bevelled so a lit edge reads. One
// hard key from just right of and below the camera axis throws the composition's flat twin onto the wall; a soft top
// light models the tops and leaves contact shadows on the table. Nothing animates itself: solids.userData.update(t)
// reads every pose from the plan (form-plan.js); the camera comes from plan.camAt(t) (see the demo's scene.js).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { clamp, ease } from "../../kit/time.js";
import * as formPlan from "./form-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette, F = spec.form;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const shade = (m) => { m.castShadow = m.receiveShadow = true; return m; };
  const centreBase = (geo) => {
    geo.computeBoundingBox();
    const b = geo.boundingBox;
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    geo.computeVertexNormals();
    return geo;
  };

  // ---------------------------------------------------------------- the set: wall + table
  function studio() {
    const g = new THREE.Group();
    const W = F.wall, Tb = F.table;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(W.w, W.h), materials.wall);
    wall.position.set(0, W.y0 + W.h / 2, 0);
    wall.receiveShadow = true;
    wall.name = "wall";
    g.add(wall);
    const table = new THREE.Mesh(new RoundedBoxGeometry(Tb.w, Tb.h, Tb.d, 3, Tb.edge), materials.table);
    table.position.set(0, -Tb.h / 2, Tb.d / 2 - 0.001);
    shade(table);
    // The table does not cast shadows. The key sits a little below the table plane (so the wall shadows climb ABOVE
    // the solids in the front-on view); with the table casting, its own shadow painted a grey band across the lower
    // wall and darkened the solids' bases. A deliberate cheat, like flagging the lamp: noted in STYLE.md.
    table.castShadow = false;
    table.name = "table";
    g.add(table);
    return g;
  }

  // ---------------------------------------------------------------- the solids
  /** prismGeometry(a, L, bevel): equilateral triangle (side a, apex up) extruded L along z, bevelled; origin bottom centre. */
  function prismGeometry(a, L, bv) {
    const ht = (a * Math.sqrt(3)) / 2;
    const sh = new THREE.Shape();
    sh.moveTo(-a / 2, 0); sh.lineTo(a / 2, 0); sh.lineTo(0, ht); sh.lineTo(-a / 2, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: L - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 3, curveSegments: 4 });
    return centreBase(geo);
  }
  /** ringGeometry(ro, ri, d, bevel): a quarter annulus (arc -135..-45 deg, a bowl) in xy, extruded d; origin = arc centre. */
  function ringGeometry(ro, ri, d, bv) {
    const a0 = (-135 * Math.PI) / 180, a1 = (-45 * Math.PI) / 180;
    const sh = new THREE.Shape();
    sh.absarc(0, 0, ro, a0, a1, false);
    sh.lineTo(ri * Math.cos(a1), ri * Math.sin(a1));
    sh.absarc(0, 0, ri, a1, a0, true);
    sh.lineTo(ro * Math.cos(a0), ro * Math.sin(a0));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: d - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 3, curveSegments: 48 });
    geo.translate(0, 0, -(d - 2 * bv) / 2);
    geo.computeVertexNormals();
    return geo;
  }
  function solids(plan) {
    const G = plan.G, bv = F.bevel;
    const root = new THREE.Group();
    root.name = "solids";
    const parts = {};
    const cubeGeo = new RoundedBoxGeometry(G.s, G.s, G.s, 4, bv);
    cubeGeo.translate(0, G.s / 2, 0);
    parts.cube = shade(new THREE.Mesh(cubeGeo, materials.red));
    const sg = new THREE.Group();
    const ball = shade(new THREE.Mesh(new THREE.SphereGeometry(G.r, 96, 64), materials.blue));
    ball.position.y = G.sphereY;
    const disc = shade(new THREE.Mesh(new THREE.CylinderGeometry(G.rd, G.rd, G.hd, 96), materials.blue));
    disc.position.y = G.hd / 2;
    sg.add(ball, disc);
    parts.sphere = sg;
    parts.prism = shade(new THREE.Mesh(prismGeometry(G.a, G.L, bv), materials.yellow));
    const barAGeo = new RoundedBoxGeometry(G.Lb, G.b, G.b, 2, 0.007);
    barAGeo.translate(-G.Lb / 2, G.b / 2, 0);
    parts.barA = shade(new THREE.Mesh(barAGeo, materials.black));
    const barBGeo = new RoundedBoxGeometry(G.post.len, G.b, G.b, 2, 0.007);
    barBGeo.translate(-G.post.len / 2, G.b / 2, 0); // origin = its right end, bottom edge (stands up with rotation z = -90 deg)
    parts.barB = shade(new THREE.Mesh(barBGeo, materials.black));
    parts.ring = shade(new THREE.Mesh(ringGeometry(G.ring.ro, G.ring.ri, G.ring.d, 0.01), materials.white));
    for (const [id, o] of Object.entries(parts)) { o.name = id; root.add(o); }
    root.userData.parts = parts;
    root.userData.update = (t) => {
      for (const id of plan.IDS) {
        const o = parts[id];
        o.visible = plan.visibleAt(id, t);
        const q = plan.poseAt(id, t);
        o.position.set(q.p[0], q.p[1], q.p[2]);
        o.rotation.set(q.r[0], q.r[1], q.r[2]);
      }
    };
    return root;
  }

  /** applyCamera(stage, cam): set stage.camera from a plan.camAt(t) sample (pos, target, fov). */
  function applyCamera(cam) {
    const c = stage.camera;
    c.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
    c.up.set(0, 1, 0);
    if (c.fov !== cam.fov) { c.fov = cam.fov; }
    c.updateProjectionMatrix();
    c.lookAt(cam.target[0], cam.target[1], cam.target[2]);
    c.updateMatrixWorld(true);
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, lower case
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const icon = 132; // room for the three little forms at the left
    const shown = (s) => (Q.lower ? s.toLowerCase() : s);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(shown(s)).width, avail = Q.w - icon - 34;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, Wc, Hc, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(30,24,16,0.22)"; x.fillRect(ox + 5, oy + 7, pw, ph);
      x.fillStyle = Q.plate; x.fillRect(ox, oy, pw, ph);
      x.fillStyle = Q.ink; x.fillRect(ox, oy, pw, Q.rule); // the one thick black rule
      // three little forms: red square, yellow triangle, blue circle
      const cy = oy + Q.rule + (ph - Q.rule) / 2, sz = 30;
      x.fillStyle = P.red; x.fillRect(ox + 22, cy - sz / 2, sz, sz);
      x.fillStyle = P.yellow; x.beginPath(); x.moveTo(ox + 58, cy + sz / 2); x.lineTo(ox + 58 + sz * 1.06, cy + sz / 2); x.lineTo(ox + 58 + sz * 0.53, cy - sz / 2 - 1); x.closePath(); x.fill();
      x.fillStyle = P.blue; x.beginPath(); x.arc(ox + 112, cy, sz / 2, 0, Math.PI * 2); x.fill();
      const tx = ox + icon + 8;
      x.save(); x.beginPath(); x.rect(ox + icon - 4, oy + Q.rule + 2, pw - icon, ph - Q.rule - 4); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = (ph - Q.rule) * 0.95;
      const lineAt = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(shown(s), tx, cy + size * 0.02 + dy); };
      if (st.e < 1) lineAt(st.a, st.sa, -st.e * roll);
      if (st.b) lineAt(st.b, st.sb, (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutCubic(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, sa: sizeFor(Lb.a), sb: b ? sizeFor(b) : 0 });
      mesh.userData.opacity(1);
    };
    mesh.userData.sizeFor = sizeFor;
    return mesh;
  }

  const props = { studio, solids, caption, prismGeometry, ringGeometry };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: formPlan, motion: formPlan, helpers: { applyCamera },
  };
}
