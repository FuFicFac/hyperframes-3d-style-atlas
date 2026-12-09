// styles/punch-card/style.js — "Punch Card" (style contract, kit-api §3).
//
// A card reader on a bright workshop bench. cards.js owns every number that moves (chain advance, needle drop, hook
// lift, rows woven); here: the bench with a slot, a glowing light table under the incoming chain, side rails, the
// maple reader block with a brass plate and nose roller, a chain of cream cards (one extruded geometry per card, real
// holes, printed border, lacing cords), eight spring needles in a brass bar, eight colour-coded hooks on a brass
// griffe, glowing links from dropped needles to their hooks, and the woven strip (one painted cloth whose rows slide
// out from under the reed). Nothing animates itself: each prop's userData.update(t) asks the plan.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { canvasTexture, woodTexture, paperTexture } from "../../kit/textures.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { clamp, ease } from "../../kit/time.js";
import * as cards from "./cards.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const C3 = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const shade = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette, C = cards.CARD;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const X = (i) => cards.colX(i, C);

  const benchTex = (() => {
    const B = spec.benchTex;
    return woodTexture({ size: B.size, boards: B.boards, seed: B.seed, dark: B.dark, mid: B.mid, light: B.light, contrast: B.contrast });
  })();
  const mapleMat = (() => {
    const B = spec.mapleTex, m = materials.maple.clone();
    m.map = woodTexture({ size: B.size, boards: B.boards, seed: B.seed, dark: B.dark, mid: B.mid, light: B.light, contrast: B.contrast });
    return m;
  })();
  const box = (w, h, d, mat, r = 0.04) => shade(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)), mat));
  const colMats = P.cols.map((c) => { const m = materials.plastic.clone(); m.color = C3(c); m.emissive = C3(c); m.emissiveIntensity = 0; return m; });

  // ---------------------------------------------------------------- the bench, slot, light table, reader, frames
  function set() {
    const g = new THREE.Group();
    const B = spec.benchTex, slot = [C.path.zB + C.path.R - 0.42, C.path.zB + C.path.R + 0.42], sx = 6.5;
    const benchPiece = (x0, x1, z0, z1) => {
      const tex = benchTex.clone(); tex.needsUpdate = true;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set((x1 - x0) * B.repeatPerUnit, (z1 - z0) * B.repeatPerUnit);
      tex.offset.set(x0 * B.repeatPerUnit, z0 * B.repeatPerUnit);
      const m = materials.bench.clone(); m.map = tex;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m);
      mesh.rotation.x = -Math.PI / 2; mesh.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
      mesh.receiveShadow = true; g.add(mesh);
    };
    benchPiece(-70, 70, -70, slot[0]);
    benchPiece(-70, 70, slot[1], 70);
    benchPiece(-70, -sx, slot[0], slot[1]);
    benchPiece(sx, 70, slot[0], slot[1]);
    const cav = new THREE.Mesh(new THREE.BoxGeometry(2 * sx, 3, slot[1] - slot[0]), materials.cavity);
    cav.position.set(0, -1.52, (slot[0] + slot[1]) / 2); g.add(cav);
    // light table under the incoming run
    const LT = spec.lightTable;
    const frame = box(11.6, LT.y, LT.z1 - LT.z0 + 0.6, mapleMat, 0.08);
    frame.position.set(0, LT.y / 2 - 0.02, (LT.z0 + LT.z1) / 2); g.add(frame);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(10.6, LT.z1 - LT.z0), materials.glow);
    panel.rotation.x = -Math.PI / 2; panel.position.set(0, LT.y + 0.005, (LT.z0 + LT.z1) / 2); g.add(panel);
    // side rails + posts along the top run
    for (const sd of [-1, 1]) {
      const rail = box(0.28, 0.16, 30, materials.brass, 0.05);
      rail.position.set(sd * 5.82, C.Yc - 0.08, -1.3 - 15); g.add(rail);
      for (let z = -2; z > -30; z -= 4.5) {
        const post = box(0.22, C.Yc - 0.16, 0.22, materials.brass, 0.05);
        post.position.set(sd * 5.82, (C.Yc - 0.16) / 2, z); g.add(post);
      }
    }
    // reader block + brass plate with eight holes (+ nose roller under the turn)
    const blk = box(13.2, C.Yc - 0.24, 2.2, mapleMat, 0.08);
    blk.position.set(0, (C.Yc - 0.24) / 2, -0.25); g.add(blk);
    const ps = new THREE.Shape();
    ps.moveTo(-6.5, -0.9); ps.lineTo(6.5, -0.9); ps.lineTo(6.5, 1.35); ps.lineTo(-6.5, 1.35); ps.closePath(); // shape y = -z
    for (let i = 0; i < C.cols; i++) { const h = new THREE.Path(); h.absarc(X(i), 0, C.holeR * 0.95, 0, Math.PI * 2, true); ps.holes.push(h); }
    const pg = new THREE.ExtrudeGeometry(ps, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1, curveSegments: 20 });
    pg.rotateX(-Math.PI / 2); // (x, y, z) -> (x, z, -y)
    const plate = shade(new THREE.Mesh(pg, materials.brass));
    plate.position.set(0, C.Yc - 0.27, 0); g.add(plate);
    // dark hole bottoms in the reader (so the holes read as holes)
    const dk = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 2.0), materials.cavity);
    dk.rotation.x = -Math.PI / 2; dk.position.set(0, C.Yc - 0.235, -0.2); g.add(dk);
    const roller = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 12.6, 32), materials.brass));
    roller.rotation.z = Math.PI / 2; roller.position.set(0, C.Yc - C.path.R, C.path.zB); g.add(roller);
    // needle bar + uprights + top beam
    const N = C.needle, H = C.hook;
    const bar = box(11.6, N.barH, 0.7, materials.brass, 0.06);
    bar.position.set(0, N.barY, 0); g.add(bar);
    for (let i = 0; i < C.cols; i++) { // colour key on the bar's front face
      const k = box(0.5, 0.18, 0.06, colMats[i], 0.03);
      k.position.set(X(i) + 0.42, N.barY, 0.37); g.add(k);
    }
    for (const sd of [-1, 1]) {
      const up = box(0.42, 10.6 - C.Yc, 0.6, materials.brass, 0.06);
      up.position.set(sd * 6.1, C.Yc + (10.6 - C.Yc) / 2, 0); g.add(up);
    }
    const beam = box(13.0, 0.5, 0.9, mapleMat, 0.08);
    beam.position.set(0, 10.6, 0); g.add(beam);
    // reed (the fell) + front beam + bare warp threads on the bench
    const CL = C.cloth;
    const reed = box(11.2, 0.5, 0.55, mapleMat, 0.08);
    reed.position.set(0, 0.25, CL.zF - 0.3); g.add(reed);
    const zEnd = CL.zF + CL.rows * CL.cell + 0.5;
    const fb = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 11.2, 32), mapleMat));
    fb.rotation.z = Math.PI / 2; fb.position.set(0, 0.38, zEnd); g.add(fb);
    for (let i = 0; i < C.cols; i++) {
      const th = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, zEnd - CL.zF, 8), colMats[i]));
      th.rotation.x = Math.PI / 2; th.position.set(X(i), 0.07, (CL.zF + zEnd) / 2); g.add(th);
    }
    return g;
  }

  // ---------------------------------------------------------------- one card (real holes), shared print + paper
  const cardTexture = (() => {
    const T = spec.cardTex, Pp = spec.cardPrint, S = 1024, h = Math.round((S * C.L) / C.W);
    const paper = paperTexture({ size: T.size, base: T.base, fiber: T.fiber, grain: T.grain, seed: T.seed, variant: "even" });
    const cv = newCanvas(S, h), x = canvas2d(cv);
    // tile the paper canvas, then print a border and column ticks
    const pat = x.createPattern(paper.image, "repeat");
    x.fillStyle = pat; x.fillRect(0, 0, S, h);
    const ppu = S / C.W;
    x.strokeStyle = Pp.line; x.lineWidth = 3;
    x.strokeRect(0.25 * ppu, 0.18 * ppu, S - 0.5 * ppu, h - 0.36 * ppu);
    x.fillStyle = Pp.line;
    for (let i = 0; i < C.cols; i++) {
      const cx = (X(i) + C.W / 2) * ppu;
      x.fillRect(cx - 2, 0.18 * ppu, 4, Pp.tick * ppu * 3);
      x.fillRect(cx - 2, h - 0.18 * ppu - Pp.tick * ppu * 3, 4, Pp.tick * ppu * 3);
    }
    const tex = canvasTexture(cv, { anisotropy: 8 });
    tex.repeat.set(1 / C.W, 1 / C.L); tex.offset.set(0.5, 0.5);
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  })();
  function cardGeometry(bits) {
    const s = new THREE.Shape(), w = C.W / 2, l = C.L / 2, r = 0.16;
    s.moveTo(-w + r, -l); s.lineTo(w - r, -l); s.quadraticCurveTo(w, -l, w, -l + r); s.lineTo(w, l - r);
    s.quadraticCurveTo(w, l, w - r, l); s.lineTo(-w + r, l); s.quadraticCurveTo(-w, l, -w, l - r); s.lineTo(-w, -l + r);
    s.quadraticCurveTo(-w, -l, -w + r, -l);
    const hole = (x, y, rr) => { const h = new THREE.Path(); h.absarc(x, y, rr, 0, Math.PI * 2, true); s.holes.push(h); };
    bits.forEach((b, i) => { if (b) hole(X(i), 0, C.holeR); });
    for (const sd of [-1, 1]) {
      hole(sd * C.pegX, 0, C.pegR);
      for (const lx of C.laceX) for (const ly of [-1, 1]) hole(sd * lx, ly * (l - C.laceIn), C.laceR);
    }
    const geo = new THREE.ExtrudeGeometry(s, { depth: C.T, bevelEnabled: false, curveSegments: 18 });
    // the shape is symmetric in y: rotateX(-90deg) maps (x, y, z) -> (x, z, -y): along -> Z, extrusion -> +Y
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }

  // ---------------------------------------------------------------- the chain
  function chain(plan) {
    const g = new THREE.Group();
    const mFace = materials.card.clone(); mFace.map = cardTexture;
    const mEdge = materials.card.clone(); mEdge.color = C3(P.cardEdge);
    const list = [];
    for (let k = C.kMin; k <= C.kMax; k++) {
      const m = new THREE.Mesh(cardGeometry(cards.cardBits(k)), [mFace, mEdge]);
      m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true;
      g.add(m); list.push({ k, m });
    }
    // lacing cords between neighbours (4 per joint)
    const nJ = list.length - 1, lace = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 6), materials.cavity, nJ * 4);
    lace.castShadow = true; lace.frustumCulled = false; g.add(lace);
    const M4 = new THREE.Matrix4(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3();
    const local = (pose, x, al, h) => new THREE.Vector3(x, pose.c[0] + pose.up[0] * h + pose.u[0] * al, pose.c[1] + pose.up[1] * h + pose.u[1] * al);
    g.userData.update = (t) => {
      const poses = list.map(({ k, m }) => {
        const pose = cards.cardPose(cards.cardArc(plan, k, t, C), C);
        const [cy, cz] = pose.c, [uy, uz] = pose.u, [ny, nz] = pose.up;
        m.matrix.set(1, 0, 0, 0, 0, ny, uy, cy, 0, nz, uz, cz, 0, 0, 0, 1);
        m.matrixWorldNeedsUpdate = true;
        return pose;
      });
      let n = 0;
      for (let j = 0; j < nJ; j++) {
        // list is ordered k ascending: card k+1 is UPSTREAM of card k (behind it on the chain)
        const a = poses[j + 1], b = poses[j]; // a trails b
        for (const sd of [-1, 1]) for (const lx of C.laceX) {
          v0.copy(local(a, sd * lx, C.L / 2 - C.laceIn, C.T + 0.03));
          v1.copy(local(b, sd * lx, -C.L / 2 + C.laceIn, C.T + 0.03));
          dir.subVectors(v1, v0); const len = dir.length();
          q.setFromUnitVectors(Y, dir.multiplyScalar(1 / Math.max(1e-6, len)));
          sc.set(1, len, 1);
          M4.compose(v0.clone().add(v1).multiplyScalar(0.5), q, sc);
          lace.setMatrixAt(n++, M4);
        }
      }
      lace.instanceMatrix.needsUpdate = true;
    };
    return g;
  }

  // ---------------------------------------------------------------- needles, hooks, griffe, links
  function head(plan) {
    const g = new THREE.Group(), N = C.needle, H = C.hook, L = spec.link;
    const needles = [], hooks = [], links = [];
    const rodGeo = new THREE.CylinderGeometry(0.075, 0.075, N.len, 12); rodGeo.translate(0, N.len / 2, 0);
    const tipGeo = new THREE.ConeGeometry(0.075, 0.22, 12); tipGeo.rotateX(Math.PI); tipGeo.translate(0, -0.11, 0);
    // spring: a helix of unit height (scaled between the bar top and the knob)
    const helix = new THREE.Curve();
    helix.getPoint = (u) => new THREE.Vector3(0.17 * Math.cos(u * Math.PI * 2 * 7), u, 0.17 * Math.sin(u * Math.PI * 2 * 7));
    const springGeo = new THREE.TubeGeometry(helix, 160, 0.028, 6, false);
    const barTop = N.barY + N.barH / 2;
    for (let i = 0; i < C.cols; i++) {
      const ng = new THREE.Group();
      ng.add(shade(new THREE.Mesh(rodGeo, materials.steel)));
      ng.add(shade(new THREE.Mesh(tipGeo, materials.steel)));
      const bead = shade(new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), colMats[i])); bead.position.y = N.bead; ng.add(bead);
      const knob = shade(new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 14), colMats[i])); knob.position.y = N.len + 0.12; ng.add(knob);
      ng.position.set(X(i), N.tip0, 0);
      g.add(ng);
      const spring = shade(new THREE.Mesh(springGeo, materials.steel));
      spring.position.set(X(i), barTop, 0); g.add(spring);
      needles.push({ ng, spring });
      // hook: coloured body, steel wire, curl over the griffe
      const hg = new THREE.Group();
      const body = shade(new THREE.Mesh(new THREE.CapsuleGeometry(0.27, H.body - 0.54, 6, 18), colMats[i]));
      body.position.y = H.body / 2; hg.add(body);
      const wire = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, H.wire, 10), materials.steel));
      wire.position.y = H.body + H.wire / 2; hg.add(wire);
      const curl = shade(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.055, 10, 24, Math.PI), materials.steel));
      curl.rotation.y = Math.PI / 2; curl.position.set(0, H.body + H.wire, -0.2); hg.add(curl);
      const lip = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 10), materials.steel));
      lip.position.set(0, H.body + H.wire - 0.11, -0.4); hg.add(lip);
      hg.position.set(X(i), H.bottom, 0);
      g.add(hg); hooks.push(hg);
      // glowing link (unit-height cylinder, scaled) + travelling bead
      const lm = new THREE.MeshStandardMaterial({ color: C3(P.cols[i]), emissive: C3(P.cols[i]), emissiveIntensity: 0, roughness: 0.4, transparent: true, opacity: 0 });
      const lg = new THREE.CylinderGeometry(L.radius, L.radius, 1, 10); lg.translate(0, 0.5, 0);
      const link = new THREE.Mesh(lg, lm); link.position.set(X(i), 0, 0); g.add(link);
      const lb = new THREE.Mesh(new THREE.SphereGeometry(L.bead, 16, 12), lm); g.add(lb);
      links.push({ link, lb, lm });
    }
    const griffe = box(11.4, 0.2, 0.36, materials.brass, 0.05);
    g.add(griffe);
    g.userData.update = (t) => {
      const gl = plan.griffeLift(t);
      griffe.position.set(0, H.griffeY + gl, -0.4);
      for (let i = 0; i < C.cols; i++) {
        const d = plan.needleDrop(i, t);
        const { ng, spring } = needles[i];
        ng.position.y = N.tip0 - d;
        const knobBottom = N.tip0 - d + N.len + 0.12 - 0.21;
        spring.scale.set(1, Math.max(0.05, knobBottom - barTop), 1);
        const lift = plan.hookLift(i, t);
        hooks[i].position.y = H.bottom + lift;
        hooks[i].rotation.x = cards.cardBitAt(plan, i, t) ? 0 : H.tilt * clamp(d / N.shallow);
        const lf = lift / H.lift;
        colMats[i].emissiveIntensity = spec.hookGlow * Math.max(lf, plan.pulseAt(i, t).glow * 0.6);
        // link from the knob top to the hook bottom, drawn as far as the pulse has climbed
        const pu = plan.pulseAt(i, t), { link, lb, lm } = links[i];
        const y0 = knobBottom + 0.42, y1 = H.bottom + lift;
        const yH = y0 + (y1 - y0) * pu.p;
        link.position.y = y0; link.scale.set(1, Math.max(1e-3, yH - y0), 1);
        lb.position.set(X(i), yH, 0);
        lm.opacity = pu.glow; lm.emissiveIntensity = L.glow * pu.glow;
        link.visible = lb.visible = pu.glow > 0.003;
      }
    };
    return g;
  }

  // ---------------------------------------------------------------- the woven strip
  function cloth(plan) {
    const CL = C.cloth, Wv = spec.weave, cp = Wv.cellPx, NRw = CL.rows;
    const Wpx = C.cols * cp, Hpx = NRw * cp;
    const cv = newCanvas(Wpx, Hpx), x = canvas2d(cv);
    const bv = newCanvas(Wpx, Hpx), b = canvas2d(bv);
    b.fillStyle = "#000"; b.fillRect(0, 0, Wpx, Hpx);
    for (let k = 0; k < NRw; k++) {
      const bits = cards.cardBits(C.lead + k), y0 = Hpx - (k + 1) * cp;
      for (let i = 0; i < C.cols; i++) {
        const x0 = i * cp;
        if (bits[i]) {
          const col = new THREE.Color(P.cols[i]), dk = col.clone().multiplyScalar(Wv.warpShade);
          x.fillStyle = `#${dk.getHexString()}`; x.fillRect(x0, y0, cp, cp);
          const n = 3, w = cp / n;
          for (let j = 0; j < n; j++) {
            const gx = x.createLinearGradient(x0 + j * w, 0, x0 + (j + 1) * w, 0);
            gx.addColorStop(0, `#${dk.getHexString()}`); gx.addColorStop(0.45, `#${col.getHexString()}`); gx.addColorStop(0.7, `#${col.clone().lerp(new THREE.Color("#ffffff"), 0.25).getHexString()}`); gx.addColorStop(1, `#${dk.getHexString()}`);
            x.fillStyle = gx; x.beginPath(); x.roundRect(x0 + j * w + 1.5, y0 + 2, w - 3, cp - 4, w * 0.45); x.fill();
            const gb = b.createLinearGradient(x0 + j * w, 0, x0 + (j + 1) * w, 0);
            gb.addColorStop(0, "#222"); gb.addColorStop(0.5, "#fff"); gb.addColorStop(1, "#222");
            b.fillStyle = gb; b.beginPath(); b.roundRect(x0 + j * w + 1.5, y0 + 2, w - 3, cp - 4, w * 0.45); b.fill();
          }
        } else {
          x.fillStyle = Wv.weftShade; x.fillRect(x0, y0, cp, cp);
          const n = Wv.ribs, h = cp / n;
          for (let j = 0; j < n; j++) {
            const gy = x.createLinearGradient(0, y0 + j * h, 0, y0 + (j + 1) * h);
            gy.addColorStop(0, Wv.weftShade); gy.addColorStop(0.5, Wv.weft); gy.addColorStop(1, Wv.weftShade);
            x.fillStyle = gy; x.beginPath(); x.roundRect(x0 + 1.5, y0 + j * h + 1.2, cp - 3, h - 2.4, h * 0.45); x.fill();
            const gb = b.createLinearGradient(0, y0 + j * h, 0, y0 + (j + 1) * h);
            gb.addColorStop(0, "#222"); gb.addColorStop(0.5, "#ddd"); gb.addColorStop(1, "#222");
            b.fillStyle = gb; b.beginPath(); b.roundRect(x0 + 1.5, y0 + j * h + 1.2, cp - 3, h - 2.4, h * 0.45); b.fill();
          }
        }
      }
    }
    const map = canvasTexture(cv, { anisotropy: 8 });
    const bump = canvasTexture(bv, { anisotropy: 8, srgb: false });
    for (const t of [map, bump]) { t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping; }
    const m = materials.cloth.clone(); m.map = map; m.bumpMap = bump; m.bumpScale = Wv.bump;
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, m);
    mesh.receiveShadow = true;
    mesh.userData.update = (t) => {
      const w = Math.min(NRw, plan.wovenAt(t));
      mesh.visible = w > 1e-3;
      const len = Math.max(1e-3, w) * CL.cell;
      mesh.scale.set(C.cols * C.P, 1, len);
      mesh.position.set(0, CL.y, CL.zF + len / 2);
      map.repeat.set(1, w / NRw); bump.repeat.set(1, w / NRw);
      map.offset.set(0, 0); bump.offset.set(0, 0);
    };
    return mesh;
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
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(20,16,10,0.25)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // accent: a tiny punched card with coloured holes
      const cx = ox + 26, cy = oy + ph / 2 - 26;
      x.fillStyle = Q.card; x.beginPath(); x.roundRect(cx, cy, 70, 52, 6); x.fill();
      const holes = [1, 0, 1, 1, 0, 1];
      holes.forEach((h, k) => {
        x.fillStyle = h ? P.cols[k + 1] : "rgba(0,0,0,0.12)";
        x.beginPath(); x.arc(cx + 10 + k * 10, cy + 26, h ? 4.2 : 2, 0, Math.PI * 2); x.fill();
      });
      const tx = ox + pw / 2 + 45;
      x.save(); x.beginPath(); x.rect(ox + 110, oy + 6, pw - 122, ph - 12); x.clip();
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

  const props = { set, chain, head, cloth, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: cards, motion: cards,
  };
}
