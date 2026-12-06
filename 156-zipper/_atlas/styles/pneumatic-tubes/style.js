// styles/pneumatic-tubes/style.js — "Pneumatic Tubes": messages by air. The look lives in spec.js; the tube graph, every
// capsule pose, the flap, the lid and the note state live in network.js (THREE-free, shared with SCORE). This file turns
// a plan into pictures:
//   - building(net): the cutaway office wall (three floors, sage wainscot, trim, slab sections with gaps where tubes pass,
//     warm sconces, framed notice panels) and the station desks.
//   - system(plan): glass tubes swept along the routes, brass couplings and slab collars, the S1 inlet flare + loading
//     cradle, the blower, the diverter box (brass frame, glass front, swinging flap), the two catch trays, the desk bell,
//     the hero capsule (teal, felt rings, brass lid), the express capsule (coral), the air chevrons and the note.
//   - capsule(material), note(), caption().
// Props never animate themselves: the scene calls sys.userData.update(t).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { canvasTexture } from "../../kit/textures.js";
import { sweepGeometry } from "../../kit/paths.js";
import { fresnelGlass } from "../../kit/materials.js";
import { clamp, ease, lerp } from "../../kit/time.js";
import * as network from "./network.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const PI = Math.PI;
const UP = new THREE.Vector3(0, 1, 0);
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const qFromDir = (d) => new THREE.Quaternion().setFromUnitVectors(UP, v3(d).normalize());

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const { materials: M, lights, post } = applyStyleSpec(stage, spec, opts);
  const P = spec.palette;
  const textStyle = { ...spec.text };
  const mat = (o) => new THREE.MeshStandardMaterial(o);
  const shadow = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m; };
  const box = (w, h, d, m, x, y, z, rnd = 0) => {
    const g = rnd ? new RoundedBoxGeometry(w, h, d, 2, rnd) : new THREE.BoxGeometry(w, h, d);
    const o = shadow(new THREE.Mesh(g, m)); o.position.set(x, y, z); return o;
  };
  const brass2 = M.brass.clone(); brass2.side = THREE.DoubleSide;
  const brassIn = M.brassDark.clone(); brassIn.side = THREE.BackSide;
  const glass = fresnelGlass({ color: P.glass, alphaFace: 0.07, alphaRim: 0.62, rimStrength: 0.35, fresnelPower: 2.2, envIntensity: 1.1 });

  // ---------------------------------------------------------------- building
  function building(net) {
    const g = new THREE.Group();
    const W = spec.wall, Z = W.z;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(W.x1 - W.x0, W.y1 - W.y0), M.wall);
    wall.position.set((W.x0 + W.x1) / 2, (W.y0 + W.y1) / 2, Z); wall.receiveShadow = true; g.add(wall);
    const ww = W.x1 - W.x0, cx = (W.x0 + W.x1) / 2;
    const ceilings = [3.0, 6.3, 9.6];
    spec.floors.forEach((f, i) => {
      // wainscot, chair rail, skirting, picture rail
      g.add(box(ww, spec.wainscotH, 0.03, M.wainscot, cx, f.y + spec.wainscotH / 2, Z + 0.015));
      g.add(box(ww, 0.06, 0.06, M.trim, cx, f.y + spec.wainscotH, Z + 0.03));
      g.add(box(ww, 0.14, 0.05, M.trim, cx, f.y + 0.07, Z + 0.025));
      g.add(box(ww, 0.04, 0.04, M.trim, cx, ceilings[i] - 0.32, Z + 0.02));
      // framed notice panels (parallax for the ride), clear of the tubes
      for (const x of i === 0 ? [-3.3, 3.3] : i === 1 ? [-4.0, 4.0] : [-5.6, 5.6]) {
        const fy = f.y + 1.95;
        g.add(box(0.95, 0.7, 0.04, M.trim, x, fy, Z + 0.02));
        g.add(box(0.83, 0.58, 0.05, mat({ color: P.wallShade, roughness: 0.9 }), x, fy, Z + 0.03));
        g.add(box(0.5, 0.05, 0.055, mat({ color: P.wainscotEdge, roughness: 0.8 }), x - 0.1, fy + 0.12, Z + 0.035));
        g.add(box(0.62, 0.05, 0.055, mat({ color: P.wainscotEdge, roughness: 0.8 }), x, fy - 0.02, Z + 0.035));
      }
      // sconces
      for (const x of i === 0 ? [-2.3, 2.1] : i === 1 ? [-2.7, 2.7] : [-4.75, 4.75]) {
        const y = f.y + 2.35;
        g.add(box(0.12, 0.22, 0.05, M.brass, x, y, Z + 0.03));
        const glob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), M.sconce);
        glob.position.set(x, y + 0.08, Z + 0.17); g.add(glob);
      }
    });
    // slabs: a cut section (front face = the cutaway), floorboards on top, ceiling below; gaps where tubes pass
    const S = spec.slab;
    for (const f of spec.floors) {
      if (!f.slab) continue;
      const [y0, y1] = f.slab;
      const holes = net.collars.filter((c) => Math.abs(c.y - y0) < 1e-6).map((c) => net.routes[c.route].at(c.s).p[0]).sort((a, b) => a - b);
      let x = W.x0;
      const pieces = [];
      for (const hx of holes) { pieces.push([x, hx - S.gap]); x = hx + S.gap; }
      pieces.push([x, W.x1]);
      for (const [a, b] of pieces) {
        const w = b - a, c = (a + b) / 2, d = S.front - Z;
        g.add(box(w, y1 - y0 - 0.06, d, mat({ color: P.section, roughness: 0.95 }), c, (y0 + y1) / 2 - 0.01, Z + d / 2));
        g.add(box(w, 0.05, d, M.floor, c, y1 - 0.025, Z + d / 2));
        g.add(box(w, 0.03, d + 0.01, M.ceiling, c, y0 + 0.015, Z + d / 2));
        g.add(box(w, 0.045, 0.02, mat({ color: P.sectionHatch, roughness: 0.9 }), c, (y0 + y1) / 2, S.front + 0.005));
      }
    }
    // top slab (ceiling of floor 3)
    g.add(box(ww, 0.3, spec.slab.front - Z, mat({ color: P.section, roughness: 0.95 }), cx, 9.75, Z + (spec.slab.front - Z) / 2));
    // station desks
    for (const st of Object.values(spec.stations)) {
      const [a, b] = st.desk, w = b - a, c = (a + b) / 2, base = st.top < 3 ? 0 : 6.6;
      g.add(box(w, 0.06, 0.82, M.desk, c, st.top - 0.03, Z + 0.41, 0.02));
      g.add(box(w - 0.1, st.top - 0.06 - base, 0.04, M.deskDark, c, base + (st.top - 0.06 - base) / 2, Z + 0.78));
    }
    return g;
  }

  // ---------------------------------------------------------------- capsule (local +y = lid end, centred)
  function capsule(bodyMat) {
    const C = spec.capsule, g = new THREE.Group();
    const yb = -0.2, yt = 0.18;
    const body = shadow(new THREE.Mesh(new THREE.CylinderGeometry(C.r, C.r, yt - yb, 48, 1, true), bodyMat));
    body.position.y = (yt + yb) / 2; g.add(body);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(C.r - 0.007, C.r - 0.007, yt - yb, 40, 1, true), M.tealInside);
    inner.position.y = (yt + yb) / 2; g.add(inner);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(C.r - 0.006, 32), M.tealInside);
    floor.rotation.x = -PI / 2; floor.position.y = yb + 0.02; g.add(floor);
    const lip = shadow(new THREE.Mesh(new THREE.TorusGeometry(C.r - 0.002, 0.007, 10, 48), M.brass));
    lip.rotation.x = PI / 2; lip.position.y = yt; g.add(lip);
    const dome = shadow(new THREE.Mesh(new THREE.SphereGeometry(C.r, 40, 12, 0, PI * 2, PI / 2, PI / 2), M.brass));
    dome.scale.y = 0.45; dome.position.y = yb; g.add(dome);
    for (const y of [-0.155, 0.115]) {
      const f = shadow(new THREE.Mesh(new THREE.CylinderGeometry(C.feltR, C.feltR, C.feltW, 40), M.felt));
      f.position.y = y; g.add(f);
    }
    // lid (own group so it can twist / leave); origin at its seat
    const lid = new THREE.Group();
    const cap = shadow(new THREE.Mesh(new THREE.CylinderGeometry(C.r + 0.006, C.r + 0.006, C.lidH, 48), M.brass));
    cap.position.y = C.lidH / 2; lid.add(cap);
    const top = shadow(new THREE.Mesh(new THREE.SphereGeometry(C.r + 0.006, 40, 10, 0, PI * 2, 0, PI / 2), M.brass));
    top.scale.y = 0.3; top.position.y = C.lidH; lid.add(top);
    const felt = shadow(new THREE.Mesh(new THREE.CylinderGeometry(C.feltR, C.feltR, C.feltW * 0.8, 40), M.felt));
    felt.position.y = C.lidH * 0.45; lid.add(felt);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * PI * 2, rib = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.012, C.lidH * 0.8, 0.012), M.brassDark));
      rib.position.set(Math.cos(a) * (C.r + 0.008), C.lidH * 0.5, Math.sin(a) * (C.r + 0.008)); rib.rotation.y = -a; lid.add(rib);
    }
    // a teal grip knob on the lid so the twist reads
    const knob = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.026), bodyMat));
    knob.position.y = C.lidH + 0.03; lid.add(knob);
    lid.position.y = yt;
    g.add(lid);
    g.userData.lid = lid; g.userData.seat = yt;
    return g;
  }

  // ---------------------------------------------------------------- note: a rolled sheet that unrolls (pure f(unroll))
  function note() {
    const N = spec.note, rows = N.rows, w = N.w, h = N.h;
    const cv = newCanvas(512, Math.round((512 * h) / w)), x = canvas2d(cv);
    const W = cv.width, Hh = cv.height;
    x.fillStyle = P.paper; x.fillRect(0, 0, W, Hh);
    x.strokeStyle = "rgba(29,58,110,0.18)"; x.lineWidth = 3;
    for (let y = 250; y < Hh - 40; y += 92) { x.beginPath(); x.moveTo(36, y); x.lineTo(W - 36, y); x.stroke(); }
    x.fillStyle = "#c8452f"; x.fillRect(36, 40, W - 72, 10);
    x.font = `800 44px "Avenir Next", "Helvetica Neue", Arial, sans-serif`; x.fillStyle = "#c8452f"; x.textAlign = "left"; x.textBaseline = "alphabetic";
    x.fillText("MEMO", 36, 108);
    x.fillStyle = P.ink; x.font = `700 92px ${N.font}`;
    const words = N.text.split(" "), l1 = words.slice(0, 2).join(" "), l2 = words.slice(2).join(" ");
    x.fillText(l1, 40, 330); x.fillText(l2, 40, 422);
    x.strokeStyle = P.ink; x.lineWidth = 7; x.lineCap = "round";
    x.beginPath(); x.moveTo(44, 460); x.bezierCurveTo(150, 486, 300, 440, 440, 470); x.stroke();
    const tex = canvasTexture(cv, { anisotropy: 8 });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    stage.renderer.initTexture(tex);
    const pos = new Float32Array(rows * 2 * 3), uv = new Float32Array(rows * 2 * 2), idx = [];
    for (let i = 0; i < rows; i++) {
      const vv = i / (rows - 1);
      for (let j = 0; j < 2; j++) { uv[(i * 2 + j) * 2] = j; uv[(i * 2 + j) * 2 + 1] = 1 - vv; }
      if (i < rows - 1) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide });
    const mesh = shadow(new THREE.Mesh(geo, m));
    const g = new THREE.Group(); g.add(mesh);
    const a = N.rOuter, b = (N.rOuter - N.r0) / h;
    const rOf = (v) => a - b * v, Phi = (v) => -Math.log(rOf(v) / a) / b;
    /** unroll 0..1: the flat part hangs from the top edge (local origin) down -y; the rest is a spiral roll curling back to -z
     *  (printed side out, like a blind) */
    g.userData.setUnroll = (u) => {
      const Lf = clamp(u) * h, R = rOf(Lf), P0 = Phi(Lf);
      for (let i = 0; i < rows; i++) {
        const v = (i / (rows - 1)) * h;
        let y, z;
        if (v <= Lf) { y = -v; z = 0; } else { const ph = Phi(v) - P0, r = rOf(v); y = -Lf - r * Math.sin(ph); z = -(R - r * Math.cos(ph)); }
        for (let j = 0; j < 2; j++) { const k = (i * 2 + j) * 3; pos[k] = (j - 0.5) * w; pos[k + 1] = y; pos[k + 2] = z; }
      }
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
    };
    g.userData.rollRadius = a;
    g.userData.setUnroll(0);
    return g;
  }

  // ---------------------------------------------------------------- fittings
  const lathe = (pts, m, seg = 48) => shadow(new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m));
  const alongTangent = (o, p, t) => { o.position.set(p[0], p[1], p[2]); o.quaternion.copy(qFromDir(t)); return o; };

  function tray(x0, x1, y, side) {
    const g = new THREE.Group(), len = x1 - x0, r = 0.112;
    // half cylinder theta PI..2PI = local x <= 0, which the z-rotation turns into the lower half (open on top)
    const trough = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 40, 1, true, PI, PI), M.brass));
    trough.rotation.z = PI / 2; trough.position.set((x0 + x1) / 2, y, 0);
    g.add(trough);
    const inside = new THREE.Mesh(trough.geometry, brassIn);
    inside.rotation.copy(trough.rotation); inside.position.copy(trough.position); inside.scale.setScalar(0.995); g.add(inside);
    const end = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r + 0.01, r + 0.01, 0.02, 40, 1, false, PI, PI), M.brass));
    end.rotation.z = PI / 2; end.position.set(side < 0 ? x0 : x1, y, 0); g.add(end);
    const lipL = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 8), M.brassDark));
    for (const zz of [-r, r]) { const l = lipL.clone(); l.rotation.z = PI / 2; l.position.set((x0 + x1) / 2, y, zz); g.add(l); }
    for (const xx of [x0 + 0.12, x1 - 0.12]) g.add(box(0.03, y - r - 7.22 + 0.02, 0.05, M.brassDark, xx, (y - r + 7.22) / 2, 0));
    return g;
  }

  /** desk bell on a wall bracket: dome hangs from the arm end, a striker on a pivot beside it (swing = rotation.z) */
  function bell(at) {
    const g = new THREE.Group(), [x, y] = at, Z = spec.wall.z;
    g.add(box(0.16, 0.4, 0.03, M.brassDark, x, y + 0.2, Z + 0.015, 0.01));
    g.add(box(0.045, 0.045, 0.56, M.brass, x, y + 0.36, Z + 0.28));
    g.add(box(0.2, 0.035, 0.035, M.brass, x + 0.1, y + 0.36, 0.04));
    const dome = new THREE.Group();
    dome.add(lathe([[0.002, 0.0], [0.05, -0.004], [0.085, -0.035], [0.105, -0.09], [0.115, -0.13], [0.102, -0.13]], M.brass));
    const stem = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 10), M.brassDark)); stem.position.y = 0.02; dome.add(stem);
    dome.position.set(x, y + 0.32, 0.04); g.add(dome);
    const arm = new THREE.Group();
    const rod = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 8), M.dark)); rod.position.y = -0.1; arm.add(rod);
    const ball = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), M.brassDark)); ball.position.y = -0.2; arm.add(ball);
    const pv = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 12), M.brassDark)); pv.rotation.x = PI / 2; arm.add(pv);
    arm.position.set(x + 0.2, y + 0.36, 0.04); g.add(arm);
    g.userData.dome = dome; g.userData.arm = arm;
    return g;
  }

  // ---------------------------------------------------------------- caption: a teal enamel sign, label flips
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 28;
    const font = `${Q.weight} ${Math.round(Q.cap / Q.capRatio)}px ${Q.font}`;
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const widths = new Map();
    const widthOf = (s) => { if (!s) return 0; if (!widths.has(s)) { mx.font = font; widths.set(s, Math.ceil(mx.measureText(s).width)); } return widths.get(s); };
    const pad = Math.round(Q.h * 0.26), ic = Math.round(Q.h * 0.34);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const pw = Math.min(W - 16, pad + ic * 2 + pad + st.w + pad), ph = Q.h, ox = 6, oy = 6;
      x.fillStyle = "rgba(40,30,20,0.3)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 16); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 16); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 7, oy + 7, pw - 14, ph - 14, 10); x.stroke();
      // icon: a capsule (teal body, brass ends)
      const ix = ox + pad, iy = oy + ph / 2, iw = ic * 2, ih = ic * 0.78;
      x.fillStyle = "#f3c766"; x.beginPath(); x.roundRect(ix, iy - ih / 2, iw, ih, ih / 2); x.fill();
      x.fillStyle = "#2cc6b9"; x.fillRect(ix + iw * 0.22, iy - ih / 2, iw * 0.56, ih);
      x.fillStyle = "#b8344a"; x.fillRect(ix + iw * 0.17, iy - ih / 2, iw * 0.06, ih); x.fillRect(ix + iw * 0.77, iy - ih / 2, iw * 0.06, ih);
      const tx = ox + pad + iw + pad, ty = oy + Math.round(ph / 2) + 3;
      const showB = st.b && st.e >= 0.5, k = st.b ? Math.abs(1 - 2 * st.e) : 1;
      x.save(); x.beginPath(); x.rect(tx - 4, oy + 9, pw - (tx - ox) - 10, ph - 18); x.clip();
      x.translate(0, ty); x.scale(1, Math.max(0.04, k)); x.translate(0, -ty);
      x.font = font; x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      x.fillText(showB ? st.b : st.a, tx, ty);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 ? Lb.b : "";
      const e = b ? Math.round(ease.inOutSine(u) * 1000) / 1000 : 0;
      const wa = widthOf(Lb.a), wb = b ? widthOf(b) : wa;
      mesh.userData.set({ a: Lb.a, b, e, w: e >= 0.5 ? wb : wa });
      mesh.userData.opacity(1);
    };
    mesh.userData.plateWidth = (s) => pad + ic * 2 + pad + widthOf(s) + pad;
    return mesh;
  }

  // ---------------------------------------------------------------- the whole system, driven by a plan
  function system(plan) {
    const net = plan.net, T = spec.tube, C = spec.capsule;
    const root = new THREE.Group();
    root.add(building(net));
    // glass tubes (the hero starts above the inlet flare)
    const sub = (r, s0) => { const out = [r.at(s0).p]; r.pts.forEach((p, i) => { if (r.cum[i] > s0 + 1e-6) out.push(p); }); return out; };
    for (const [name, r] of Object.entries(net.routes)) {
      const pts = name === "hero" ? sub(r, 0.3) : r.pts;
      const tube = new THREE.Mesh(sweepGeometry(pts, T.r, T.radial), glass);
      tube.renderOrder = 2; root.add(tube);
      // a faint inner wall so the tube has body on the cream wall
      const back = new THREE.Mesh(sweepGeometry(pts, T.r - 0.004, T.radial), new THREE.MeshBasicMaterial({ color: "#cfe9e4", transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false }));
      back.renderOrder = 1; root.add(back);
      // brass rims at open ends
      const ends = name === "hero" ? [r.length] : name === "right" ? [r.length] : [0, r.length];
      for (const s of ends) {
        const a = r.at(s), rim = shadow(new THREE.Mesh(new THREE.CylinderGeometry(T.couplingR + 0.01, T.couplingR + 0.01, 0.06, 40, 1, true), brass2));
        root.add(alongTangent(rim, a.p, a.t));
      }
    }
    // couplings + collars
    const cg = new THREE.CylinderGeometry(T.couplingR, T.couplingR, T.couplingW, 40);
    for (const c of net.couplings) {
      const o = shadow(new THREE.Mesh(cg, M.brass)); root.add(alongTangent(o, c.p, c.t));
      for (const k of [-1, 1]) {
        const ring = shadow(new THREE.Mesh(new THREE.TorusGeometry(T.couplingR, 0.012, 8, 40), M.brassDark));
        const q = qFromDir(c.t), off = v3(c.t).multiplyScalar(k * T.couplingW / 2);
        ring.position.set(c.p[0] + off.x, c.p[1] + off.y, c.p[2] + off.z);
        ring.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), PI / 2));
        root.add(ring);
      }
    }
    for (const c of net.collars) {
      const a = net.routes[c.route].at(c.s);
      const o = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.035, 40), M.brass));
      root.add(alongTangent(o, a.p, a.t));
    }
    // S1: inlet flare above the cradle, cradle rail + carriage
    const st1 = spec.stations.s1, p0 = net.hero.at(0).p;
    const flare = lathe([[0.2, 0], [0.17, 0.04], [0.135, 0.12], [0.118, 0.2], [0.118, 0.24]], brass2);
    flare.position.set(p0[0], 1.38, 0); root.add(flare);
    root.add(box(1.1, 0.03, 0.06, M.brassDark, (st1.cradleX + p0[0]) / 2, st1.top + 0.015, -0.06));
    root.add(box(1.1, 0.03, 0.06, M.brassDark, (st1.cradleX + p0[0]) / 2, st1.top + 0.015, 0.06));
    const carriage = new THREE.Group();
    carriage.add(box(0.3, 0.03, 0.24, M.brass, 0, st1.top + 0.012, 0, 0.01));
    const cup = lathe([[0.06, 0], [0.12, 0.0], [0.12, 0.07], [0.105, 0.07], [0.1, 0.02], [0.0, 0.02]], M.brass);
    cup.position.y = st1.top + 0.0; carriage.add(cup);
    root.add(carriage);
    // blower: a brass drum on the wall, a duct into the riser, a fan behind a grille
    const B = spec.blower;
    const drum = shadow(new THREE.Mesh(new THREE.CylinderGeometry(B.r, B.r, 0.26, 48), M.brass));
    drum.rotation.x = PI / 2; drum.position.set(B.x, B.y, -0.22); root.add(drum);
    const face = new THREE.Mesh(new THREE.CircleGeometry(B.r - 0.025, 40), M.dark); face.position.set(B.x, B.y, -0.088); root.add(face);
    const fan = new THREE.Group();
    for (let k = 0; k < 5; k++) { const bl = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.05, B.r - 0.04, 0.01), M.brassDark)); bl.position.y = (B.r - 0.04) / 2; const h = new THREE.Group(); h.rotation.z = (k / 5) * PI * 2; h.add(bl); fan.add(h); }
    fan.position.set(B.x, B.y, -0.08); root.add(fan);
    const grille = shadow(new THREE.Mesh(new THREE.TorusGeometry(B.r - 0.012, 0.014, 10, 48), M.brassDark)); grille.position.set(B.x, B.y, -0.08); root.add(grille);
    const duct = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, B.x - B.r - 0.08, 24), M.brass));
    duct.rotation.z = PI / 2; duct.position.set((B.x - B.r + 0.08) / 2 + 0.0, B.y, -0.06); root.add(duct);
    // diverter box: brass back plate + frame, glass front, the flap
    const D = spec.diverter;
    root.add(box(D.w, D.h, 0.03, M.brassDark, 0, D.cy, -D.d / 2));
    for (const [w, h, x, y] of [[D.w + 0.06, 0.06, 0, D.cy + D.h / 2], [D.w + 0.06, 0.06, 0, D.cy - D.h / 2], [0.06, D.h, -D.w / 2, D.cy], [0.06, D.h, D.w / 2, D.cy]]) {
      root.add(box(w, h, D.d, M.brass, x, y, 0, 0.015));
    }
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(D.w - 0.04, D.h - 0.04), fresnelGlass({ color: P.glass, alphaFace: 0.05, alphaRim: 0.4, rimStrength: 0.2 }));
    pane.position.set(0, D.cy, D.d / 2 - 0.005); pane.renderOrder = 3; root.add(pane);
    for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const rv = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), M.brassDark)); rv.position.set(x * (D.w / 2), D.cy + y * (D.h / 2), D.d / 2 + 0.01); root.add(rv);
    }
    const flap = new THREE.Group();
    const blade = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.03, D.blade, 0.2), M.coral)); blade.position.y = D.blade / 2; flap.add(blade);
    const pin = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 20), M.brassDark)); pin.rotation.x = PI / 2; flap.add(pin);
    flap.position.set(0, D.pivot, 0); root.add(flap);
    // trays + bell
    const st3 = spec.stations.s3, st2 = spec.stations.s2;
    root.add(tray(st3.tray[0] - 0.37, st3.tray[0] + 0.39, st3.tray[1], -1));
    root.add(tray(st2.tray[0] - 0.39, st2.tray[0] + 0.37, st2.tray[1], 1));
    const bl = bell(st3.bell); root.add(bl);
    // capsules
    const hero = capsule(M.teal); root.add(hero);
    const express = capsule(M.coral); root.add(express);
    const looseLid = capsule(M.teal).userData.lid; looseLid.removeFromParent(); root.add(looseLid);
    // note
    const nt = note(); root.add(nt);
    // air chevrons (instanced, in the riser below the capsule)
    const A = spec.air;
    const shp = new THREE.Shape([[-1, -0.35], [0, 0.45], [1, -0.35], [1, -0.75], [0, 0.05], [-1, -0.75]].map(([x, y]) => new THREE.Vector2(x * A.size, y * A.size)));
    const air = new THREE.InstancedMesh(new THREE.ShapeGeometry(shp), new THREE.MeshBasicMaterial({ color: P.air, transparent: true, opacity: 0.95, depthWrite: false }), A.count);
    air.renderOrder = 1; air.frustumCulled = false; root.add(air);
    // a pale blue pressure column filling the tube below the capsule
    const colGeo = new THREE.CylinderGeometry(T.inner - 0.01, T.inner - 0.01, 1, 32, 1, true); colGeo.translate(0, 0.5, 0);
    const column = new THREE.Mesh(colGeo, new THREE.MeshBasicMaterial({ color: P.air, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    column.renderOrder = 1; root.add(column);
    const dummy = new THREE.Object3D();

    const st = { carriage, fan, flap, hero, express, looseLid, nt, air, column, bl };
    const capQ = new THREE.Quaternion(), tilt = new THREE.Quaternion();
    root.userData.update = (t) => {
      // hero capsule
      const hp = plan.heroPose(t);
      hero.position.set(hp.p[0], hp.p[1] + (hp.phase === "land" || hp.phase === "rest" ? 0 : 0), hp.p[2]);
      capQ.copy(qFromDir(hp.dir));
      tilt.setFromAxisAngle(new THREE.Vector3(0, 0, 1), hp.tilt);
      hero.quaternion.copy(tilt).multiply(capQ);
      carriage.position.x = (hp.phase === "cradle" || hp.phase === "slide" ? hp.p[0] : net.hero.at(0).p[0]) - 0;
      // lid
      const L = plan.lidState(t), lid = hero.userData.lid;
      const off = L.off ?? 0, loose = off > 0.55;
      lid.visible = L.visible && !loose;
      lid.position.y = hero.userData.seat + L.lift;
      lid.rotation.set(0, L.spin, 0);
      looseLid.visible = loose;
      if (loose) {
        const u = clamp((off - 0.55) / 0.45), k = ease.inOutSine(u);
        const d = v3(hp.dir), start = v3(hp.p).addScaledVector(d, hero.userData.seat + 0.06);
        const end = v3(plan.P.lidRest);
        looseLid.position.lerpVectors(start, end, k); looseLid.position.y += Math.sin(u * PI) * 0.16;
        looseLid.quaternion.copy(qFromDir(hp.dir)).slerp(new THREE.Quaternion(), k);
        looseLid.rotateY(L.spin);
      }
      // express capsule
      const xp = plan.crossPose(t);
      express.visible = !!xp;
      if (xp) { express.position.set(...xp.p); express.quaternion.copy(qFromDir(xp.dir)); }
      // flap
      flap.rotation.z = plan.flapAngle(t);
      // blower fan: closed-form spin (ramp up from 2.3 s)
      const ts = 2.3, ramp = 0.6, w = 26;
      const tt = Math.max(0, t - ts);
      fan.rotation.z = -(tt < ramp ? (w * tt * tt) / (2 * ramp) : w * (tt - ramp / 2));
      // air chevrons below the capsule while it climbs the riser
      const onRiser = hp.phase === "route" && hp.p[1] < 4.25;
      const level = onRiser ? clamp((t - 2.45) / 0.3) * (1 - clamp((t - 7.0) / 0.5)) : 0;
      const yTop = hp.p[1] - 0.25, yBot = A.from, ph = (t * A.speed) % A.spacing;
      column.visible = level > 0.01 && yTop > yBot + 0.02;
      column.position.set(0, yBot, 0); column.scale.set(1, Math.max(0.01, yTop + 0.03 - yBot), 1);
      column.material.opacity = A.column * level;
      for (let i = 0; i < A.count; i++) {
        const y = yBot + ph + i * A.spacing;
        const vis = level > 0.01 && y < yTop;
        const fadeTop = clamp((yTop - y) / 0.12), fadeBot = clamp((y - yBot) / 0.1);
        const s = vis ? level * Math.min(fadeTop, fadeBot) : 0;
        dummy.position.set(0, y, 0); dummy.scale.set(s, s, s); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        air.setMatrixAt(i, dummy.matrix);
      }
      air.instanceMatrix.needsUpdate = true;
      // note
      const ns = plan.noteState(t), N = spec.note, R0 = nt.userData.rollRadius;
      nt.visible = ns.phase === "drop" || ns.phase === "above" || ns.phase === "out" || ns.phase === "unroll";
      nt.userData.setUnroll(ns.unroll);
      if (ns.phase === "above" || ns.phase === "drop") {
        const c0 = plan.heroPose(0).p;
        const y = c0[1] + plan.P.noteFrom * (1 - ns.u);
        nt.rotation.set(0, 0, PI / 2);
        nt.position.set(c0[0], y, c0[2] + R0);
      } else if (ns.phase === "out" || ns.phase === "unroll") {
        const rest = plan.heroPose(plan.times.settle + 1).p, top = plan.P.noteTop;
        const u = ns.phase === "out" ? ns.u : 1;
        const slideU = ease.outCubic(clamp(u / 0.35)), riseU = ease.inOutCubic(clamp((u - 0.3) / 0.7));
        const xs = rest[0] - 0.36 * slideU;
        const x = lerp(xs, top[0], riseU), y = lerp(rest[1], top[1], riseU) + Math.sin(riseU * PI) * 0.12;
        const z = lerp(rest[2], top[2], riseU);
        nt.rotation.set(0, 0, 0);
        nt.position.set(x, y, z + R0 * (1 - riseU));
      }
      // bell: striker hit + dome shiver
      const tb = plan.times.bell, db = t - tb;
      const back = 0.35, hit = -0.42;
      const swing = db < -0.3 ? 0 : db < -0.12 ? back * ease.inOutSine((db + 0.3) / 0.18) : db < 0 ? back + (hit - back) * ease.inQuad((db + 0.12) / 0.12) : hit * Math.exp(-db * 7) * Math.cos(db * 11);
      bl.userData.arm.rotation.z = swing;
      bl.userData.dome.rotation.z = db > 0 ? 0.07 * Math.exp(-db * 4) * Math.sin(db * 46) : 0;
    };
    root.userData.parts = st;
    return root;
  }

  const props = { building, system, capsule, note, caption, tray, bell };
  return {
    spec, palette: P, materials: M, lights, post, textStyle, camera: spec.camera,
    props, factories: {}, sfx: spec.sfx, plan: network,
  };
}
