// styles/scratchboard/style.js — "Scratchboard": scratch light out of black. The look lives in spec.js; WHAT is cut,
// WHEN and WHERE the blade is, live in scratch-plan.js (a THREE-free planner shared with the SCORE).
// This file turns the plan into pictures:
//   * every stroke of the plan is ONE ribbon in a merged geometry (per vertex: arc length s, signed across offset,
//     tangent, and the stroke's t0 / duration / length / half width). A fragment is scratched when its distance to the
//     REVEALED part of the centre line (s in [0, sTip(t)]) is under the half width: the tip is round and advances
//     exactly with the blade, and nothing is stored per frame. Two passes over the same geometry: first the burnished
//     black lip beside every groove (it catches the lamp), then the white clay floor and walls (normals from the groove
//     profile), so a later cut never paints its lip over an earlier white line;
//   * a hardboard panel with a white clay layer under a matte black ink top, on a wooden table, under a desk lamp;
//   * a scratch knife (spear-point blade, chrome collet, turned handle) that keeps one lean like a held tool;
//   * tiny curls of black coating (white underneath) as one instanced mesh; an overlay caption plate.
// Props never animate themselves: the scene calls desk.update(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { woodTexture, canvasTexture, paintPixels } from "../../kit/textures.js";
import { valueNoise2 } from "../../kit/noise.js";
import { clamp, lerp, ease } from "../../kit/time.js";
import * as planner from "./scratch-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (h) => new THREE.Color(h);
const smooth01 = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

/** GLSL shared by both groove passes: distance to the revealed centre line + the groove/lip normal */
const GROOVE_GLSL = /* glsl */ `
uniform float uT, uRim, uFloor, uDepth, uGain, uRimLift, uStreak, uShadowLen, uShadowK;
uniform vec2 uLh; // horizontal direction toward the lamp (world xz)
uniform vec3 cClay, cWall, cInk;
varying float vS, vX;
varying vec2 vTan;
varying vec4 vInfo; // t0, dur, len, hw
float dsm(float e0, float e1, float x) { float u = clamp((x - e0) / (e1 - e0), 0.0, 1.0); return 6.0 * u * (1.0 - u) / (e1 - e0); }
`;

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const BD = spec.board, GR = spec.groove;
  const TOP = BD.hardboard + BD.clay; // inked top above the table
  const shadow = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m; };

  // ---------------------------------------------------------------- table
  function table() {
    const T = spec.table;
    const tex = woodTexture({ ...spec.wood, repeat: T.woodRepeat });
    tex.anisotropy = 8;
    const m = materials.table.clone();
    m.map = tex;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(T.w, T.d), m);
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = true;
    g.name = "table";
    return g;
  }

  // ---------------------------------------------------------------- board: hardboard + clay layer + inked top
  function board() {
    const g = new THREE.Group(); g.name = "board";
    const hb = shadow(new THREE.Mesh(new THREE.BoxGeometry(BD.w, BD.hardboard, BD.h), materials.hardboard));
    hb.position.y = BD.hardboard / 2;
    g.add(hb);
    // the clay layer stops 0.15 mm under the ink plane (its top face never competes with the ink for depth)
    const clayH = BD.clay - 0.00015;
    const clay = shadow(new THREE.Mesh(new THREE.BoxGeometry(BD.w - 0.0004, clayH, BD.h - 0.0004), materials.clayEdge));
    clay.position.y = BD.hardboard + clayH / 2;
    g.add(clay);
    // ink top: uniform matte black (one soft lamp sheen) with only a faint low-contrast tone mottle in the colour map
    const mot = canvasTexture(paintPixels(512, (u, v) => {
      const f = BD.mottleFreq, n = 0.55 * valueNoise2(u * f, v * f, 1981, f) + 0.45 * valueNoise2(u * f * 3, v * f * 3, 1982, f * 3);
      const g = 1 - BD.inkMottle + 2 * BD.inkMottle * n;
      return [g, g, g];
    }), { srgb: false, repeat: [1, 1] });
    const ink = materials.ink.clone();
    ink.map = mot;
    ink.envMapIntensity = BD.inkEnv; // a faint glossy reflection at grazing angles: the black reads as a surface
    const top = new THREE.Mesh(new THREE.PlaneGeometry(BD.w, BD.h), ink);
    top.rotation.x = -Math.PI / 2;
    top.position.y = TOP;
    top.receiveShadow = true;
    top.name = "inkTop";
    g.add(top);
    return g;
  }

  // ---------------------------------------------------------------- grooves: one ribbon per stroke, two passes
  function grooveGeometry(plan) {
    const pos = [], nrm = [], aS = [], aX = [], aT = [], aI = [], idx = [];
    let base = 0;
    const y = TOP + GR.lift;
    for (const s of plan.strokes) {
      const hw = s.hw, W = hw + GR.rim + 0.0003;
      const rows = [];
      if (!(s.len > 0)) {
        const p = s.pts[0];
        rows.push({ p: [p[0] - W, p[1]], t: [1, 0], s: -W, wl: W, wr: W });
        rows.push({ p: [p[0] + W, p[1]], t: [1, 0], s: W, wl: W, wr: W });
      } else {
        const Pp = s.pts, n = Pp.length;
        const tan = (i) => { const a = Pp[Math.max(0, i - 1)], b = Pp[Math.min(n - 1, i + 1)]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
        const t0 = tan(0), tn = tan(n - 1);
        rows.push({ p: [Pp[0][0] - t0[0] * W, Pp[0][1] - t0[1] * W], t: t0, s: -W, wl: W, wr: W });
        for (let i = 0; i < n; i++) {
          const t = tan(i);
          // curvature-limited offset on the inner side of a bend (keeps the ribbon from folding over itself)
          let wl = W, wr = W;
          if (i > 0 && i < n - 1) {
            const a = Pp[i - 1], b = Pp[i], c = Pp[i + 1];
            const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
            const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
            const k = (2 * cross) / ((l1 * l2 * (l1 + l2)) || 1); // signed curvature (+ = turning left)
            const R = 1 / Math.max(1e-6, Math.abs(k));
            if (k > 0) wl = Math.min(W, 0.92 * R); else wr = Math.min(W, 0.92 * R);
          }
          rows.push({ p: Pp[i], t, s: s.cum[i], wl, wr });
        }
        rows.push({ p: [Pp[n - 1][0] + tn[0] * W, Pp[n - 1][1] + tn[1] * W], t: tn, s: s.len + W, wl: W, wr: W });
      }
      for (const r of rows) {
        const nx = -r.t[1], ny = r.t[0];
        for (const [sg, w] of [[1, r.wl], [-1, r.wr]]) {
          pos.push(r.p[0] + nx * w * sg, y, -(r.p[1] + ny * w * sg));
          nrm.push(0, 1, 0);
          aS.push(r.s); aX.push(sg * w);
          aT.push(r.t[0], r.t[1]);
          aI.push(s.t0, Math.max(1e-4, s.t1 - s.t0), s.len, hw);
        }
      }
      for (let k = 0; k + 1 < rows.length; k++) { const a = base + 2 * k; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      base += rows.length * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute("aS", new THREE.Float32BufferAttribute(aS, 1));
    g.setAttribute("aX", new THREE.Float32BufferAttribute(aX, 1));
    g.setAttribute("aT", new THREE.Float32BufferAttribute(aT, 2));
    g.setAttribute("aI", new THREE.Float32BufferAttribute(aI, 4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
  function grooveMaterial(U, pass) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: pass ? GR.floorRough : GR.rimRough, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.forceSinglePass = true;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
attribute float aS, aX; attribute vec2 aT; attribute vec4 aI;
varying float vS, vX; varying vec2 vTan; varying vec4 vInfo;`)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vS = aS; vX = aX; vTan = aT; vInfo = aI;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${GROOVE_GLSL}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  float hw = vInfo.w;
  float sTip = vInfo.z * clamp((uT - vInfo.x) / vInfo.y, 0.0, 1.0);
  float on = step(vInfo.x, uT);
  float along = vS - clamp(vS, 0.0, sTip);
  float dd = length(vec2(along, vX));
  float aa = max(fwidth(dd), 1e-7) * 0.85;
  vec3 Tw = vec3(vTan.x, 0.0, -vTan.y), Nw = vec3(-vTan.y, 0.0, -vTan.x);
  vec3 gW = (along * Tw + vX * Nw) / max(dd, 1e-7);
#if ${pass} == 1
  float cov = on * (1.0 - smoothstep(hw - aa, hw + aa, dd));
  float fl = 1.0 - smoothstep(hw * uFloor, hw, dd);
  float dhdd = uDepth * dsm(hw * uFloor, hw, dd) * uGain;
  float streak = 1.0 + uStreak * sin(vX * 5200.0 + sin(vS * 260.0) * 1.7);
  // the lamp-side wall faces away from the lamp (darker) and casts a thin shadow band onto the floor;
  // the far wall faces the lamp and stays bright: this asymmetry is what reads as CUT INTO the board
  float side = dot(gW.xz, uLh);
  float wallDark = (1.0 - fl) * clamp(0.45 + 0.8 * side, 0.0, 1.0);
  float sl = uShadowLen * max(side, 0.0);
  float shade = sl > 1e-7 ? 1.0 - smoothstep(sl * 0.45, sl * 1.15, hw - dd) : 0.0;
  diffuseColor.rgb = mix(cClay, cWall, wallDark) * streak * (1.0 - uShadowK * shade);
#else
  float xr = clamp((dd - hw) / uRim, 0.0, 1.0);
  float cov = on * (1.0 - smoothstep(hw + uRim - aa, hw + uRim + aa, dd));
  float dhdd = dd < hw ? 0.0 : uRimLift * 4.0 * (1.0 - 2.0 * xr) / uRim * uGain;
  diffuseColor.rgb = cInk;
#endif
  vec3 nGroove = normalize(vec3(0.0, 1.0, 0.0) - gW * dhdd);
  diffuseColor.a = cov;
  if (cov < 0.002) discard;`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(nGroove, 0.0)).xyz);`);
    };
    m.customProgramCacheKey = () => `scratchboard-groove-${pass}`;
    return m;
  }
  function grooves(plan, U) {
    const geo = grooveGeometry(plan);
    const lip = new THREE.Mesh(geo, grooveMaterial(U, 0));
    const floor = new THREE.Mesh(geo, grooveMaterial(U, 1));
    for (const m of [lip, floor]) { m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false; }
    lip.renderOrder = 2; floor.renderOrder = 3;
    lip.name = "grooveLip"; floor.name = "grooveFloor";
    const g = new THREE.Group(); g.name = "grooves"; g.add(lip, floor);
    return g;
  }

  // ---------------------------------------------------------------- the scratch knife (tip at the origin, axis +Y)
  function blade() {
    const B = spec.blade;
    const root = new THREE.Group(); root.name = "blade";
    const body = new THREE.Group(); root.add(body);
    // spear-point blade: a flat extruded steel plate, point at the origin
    const b = B.blade, sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(b.w / 2, b.point); sh.lineTo(b.w / 2, b.len); sh.lineTo(-b.w / 2, b.len); sh.lineTo(-b.w / 2, b.point); sh.lineTo(0, 0);
    const bg = new THREE.ExtrudeGeometry(sh, { depth: b.th, bevelEnabled: true, bevelThickness: b.th * 0.3, bevelSize: b.th * 0.35, bevelSegments: 1 });
    bg.translate(0, 0, -b.th / 2);
    const steel = materials.steel.clone(); steel.envMapIntensity = spec.flake.envBoost;
    body.add(shadow(new THREE.Mesh(bg, steel)));
    const c = B.collet;
    const cg = new THREE.CylinderGeometry(c.r * 0.82, c.r, c.len, 28, 1);
    cg.translate(0, b.len - 0.002 + c.len / 2, 0);
    const chrome = materials.chrome.clone(); chrome.envMapIntensity = spec.flake.envBoost;
    body.add(shadow(new THREE.Mesh(cg, chrome)));
    // turned handle (lathe along +Y)
    const H = B.handle, prof = [], n = 26;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      let r = u < 0.35 ? lerp(H.r0, H.r1, Math.sin((u / 0.35) * Math.PI * 0.5)) : lerp(H.r1, H.r2, (u - 0.35) / 0.65);
      if (u > 0.93) r *= Math.sqrt(Math.max(0, 1 - ((u - 0.93) / 0.07) ** 2));
      prof.push(new THREE.Vector2(Math.max(0.0003, r), u * H.len));
    }
    const hg = new THREE.LatheGeometry(prof, 32);
    hg.translate(0, b.len - 0.002 + c.len, 0);
    const hm = materials.handle.clone();
    hm.map = woodTexture({ size: 256, boards: 1, seed: 7, grainFreq: 7, grainWarp: 1.1, contrast: 0.22, ...spec.blade.wood });
    body.add(shadow(new THREE.Mesh(hg, hm)));
    // lean: the axis points up at `elevation`, its horizontal heading set per frame by setHeading(w) (0 = left, 1 = right)
    const el = B.elevation, up = new THREE.Vector3(0, 1, 0), axis = new THREE.Vector3();
    const hL = new THREE.Vector2(...B.headingL).normalize(), hR = new THREE.Vector2(...B.headingR).normalize(), hd = new THREE.Vector2();
    root.userData.setHeading = (w) => {
      hd.copy(hL).lerp(hR, w).normalize();
      axis.set(hd.x * Math.cos(el), Math.sin(el), hd.y * Math.cos(el)).normalize();
      body.quaternion.setFromUnitVectors(up, axis);
    };
    root.userData.setHeading(0.5);
    return root;
  }

  // ---------------------------------------------------------------- flakes: tiny curls of coating (black over white)
  function flakeGeometry() {
    const F = spec.flake, N = 30, pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, th = u * F.turns * Math.PI * 2, r = F.r * (1 - 0.5 * u);
      const x = -r * Math.sin(th), y = F.r - r * Math.cos(th);
      const wv = F.width * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.1)));
      pos.push(x, y, -wv / 2, x, y, wv / 2);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  function flakes(plan) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.cOut = { value: col(P.ink) }; sh.uniforms.cIn = { value: col(spec.flake.under) };
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 cOut, cIn;")
        .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb = mix(cIn, cOut, float(gl_FrontFacing));");
    };
    mat.customProgramCacheKey = () => "scratchboard-flake";
    const m = new THREE.InstancedMesh(flakeGeometry(), mat, Math.max(1, plan.flakes.length));
    m.castShadow = true; m.receiveShadow = true;
    m.frustumCulled = false;
    m.name = "flakes";
    return m;
  }

  // ---------------------------------------------------------------- desk lamp head (shade, warm inside, bulb)
  function lamp(lightPos, target) {
    const L = spec.lamp;
    const g = new THREE.Group(); g.name = "lamp";
    const prof = [];
    for (let i = 0; i <= 16; i++) { const u = i / 16; prof.push(new THREE.Vector2(lerp(0.012, L.shadeR, Math.pow(u, 1.35)), -u * L.shadeH)); }
    const shadeGeo = new THREE.LatheGeometry(prof, 40);
    const outer = new THREE.Mesh(shadeGeo, materials.lampShade.clone()); outer.material.side = THREE.FrontSide;
    const inner = new THREE.Mesh(shadeGeo, materials.lampInner.clone()); inner.material.side = THREE.BackSide;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.018, 24, 16), materials.bulb);
    bulb.position.y = -0.03;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.03, 20), materials.lampShade);
    cap.position.y = 0.012;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 12), materials.lampShade);
    arm.position.set(0, 0.26, 0.0);
    for (const m of [outer, inner, cap, arm]) { m.castShadow = false; m.receiveShadow = false; }
    g.add(outer, inner, bulb, cap, arm);
    // orient: local -Y (the opening) toward the target, bulb at the light position
    const dir = new THREE.Vector3().subVectors(new THREE.Vector3(...target), new THREE.Vector3(...lightPos)).normalize();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    g.position.set(...lightPos).addScaledVector(dir, 0.03);
    // the arm goes straight up in the world regardless of the head's tilt
    arm.quaternion.copy(g.quaternion).invert();
    arm.position.copy(new THREE.Vector3(0, 0.26, 0).applyQuaternion(arm.quaternion));
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: one plate; old line rolls up, new rolls in
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 24;
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      x.font = `${Q.weight} ${Q.size}px ${Q.font}`;
      const pad = 30;
      const wOf = (s) => (s ? Math.round(x.measureText(s).width) : 0);
      const wa = wOf(st.a), wb = wOf(st.b), e = st.u;
      const tw = Math.round(lerp(wa, wb, e));
      const pw = Math.min(W - 14, pad + tw + pad), ph = Q.h, ox = 4, oy = 4;
      x.fillStyle = Q.shadow; x.fillRect(ox + 4, oy + 6, pw, ph);
      x.fillStyle = Q.plate; x.fillRect(ox, oy, pw, ph);
      // engraved double rule
      x.strokeStyle = Q.rule; x.lineWidth = 3; x.strokeRect(ox + 7.5, oy + 7.5, pw - 15, ph - 15);
      x.lineWidth = 1; x.strokeRect(ox + 12.5, oy + 12.5, pw - 25, ph - 25);
      x.save();
      x.beginPath(); x.rect(ox + 14, oy + 14, pw - 28, ph - 28); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "alphabetic"; x.textAlign = "left";
      const base = oy + Math.round(ph / 2 + Q.cap / 2) + 1, tx = ox + pad;
      if (st.a && e < 1) x.fillText(st.a, tx, base - Math.round(e * ph));
      if (st.b) x.fillText(st.b, tx, base + Math.round((1 - e) * ph));
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    /** show(prev, text, u): u = 0 shows prev, 1 shows text; in between prev rolls up and out while text rolls in */
    mesh.userData.show = (a, b, u) => {
      const q = Math.round(clamp(u) * 48) / 48;
      mesh.userData.set(q >= 1 ? { a: "", b, u: 1 } : { a, b, u: +ease.inOutCubic(q).toFixed(4) });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  // ---------------------------------------------------------------- everything, from one plan
  /**
   * scratchDesk(plan) -> { group, board, grooves, blade, flakes, lamp, uniforms, top, update(t) }   (adds itself to the scene)
   */
  function scratchDesk(plan) {
    const group = new THREE.Group(); group.name = "scratchboard";
    group.add(table());
    group.add(board());
    const U = {
      uT: { value: 0 }, uRim: { value: GR.rim }, uFloor: { value: GR.floor }, uDepth: { value: GR.depth }, uGain: { value: GR.normalGain },
      uRimLift: { value: GR.rimLift }, uStreak: { value: GR.streak },
      cClay: { value: col(GR.clay) }, cWall: { value: col(GR.wall) }, cInk: { value: col(P.ink) },
      uLh: { value: new THREE.Vector2(1, 0) }, uShadowLen: { value: 0 }, uShadowK: { value: GR.shadowK },
    };
    // the groove's self-shadow follows the lamp: horizontal direction toward it and the band width depth / tan(elevation)
    const ls = spec.lights.find((l) => l.id === "lamp");
    if (ls) {
      const L = new THREE.Vector3(...ls.position).sub(new THREE.Vector3(...ls.target));
      const h = Math.hypot(L.x, L.z);
      U.uLh.value.set(L.x / h, L.z / h);
      U.uShadowLen.value = (GR.depth * GR.shadowGain) / (L.y / h);
    }
    const gv = grooves(plan, U); group.add(gv);
    const bl = blade(); group.add(bl);
    const fk = flakes(plan); group.add(fk);
    let lp = null;
    const lampSpec = spec.lights.find((l) => l.id === "lamp");
    if (spec.lamp.show && lampSpec) { lp = lamp(lampSpec.position, lampSpec.target); group.add(lp); }
    stage.scene.add(group);

    const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpP = new THREE.Vector3();
    const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    function update(t) {
      U.uT.value = t;
      // blade
      const tl = plan.toolAt(t);
      bl.visible = tl.visible;
      bl.position.set(tl.x, TOP + tl.lift, -tl.y);
      const sx = plan.smoothTip(t)[0] - plan.design.cfg.offset[0], hb = spec.blade.headingBlend;
      bl.userData.setHeading(smooth01(-hb, hb, sx));
      // flakes
      for (let k = 0; k < plan.flakes.length; k++) {
        const f = plan.flakeAt(k, t);
        if (!f) { fk.setMatrixAt(k, ZERO); continue; }
        tmpE.set(f.roll + f.tumble, f.yaw, 0, "YXZ");
        tmpQ.setFromEuler(tmpE);
        tmpV.set(f.scale, f.scale, f.scale);
        tmpP.set(f.x, TOP + 0.00005 + f.h, -f.y);
        tmpM.compose(tmpP, tmpQ, tmpV);
        fk.setMatrixAt(k, tmpM);
      }
      fk.instanceMatrix.needsUpdate = true;
    }
    return { group, grooves: gv, blade: bl, flakes: fk, lamp: lp, uniforms: U, top: TOP, update };
  }

  const props = { table, board, grooves, blade, flakes, lamp, caption, scratchDesk };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: planner, motion: planner, top: TOP,
  };
}
