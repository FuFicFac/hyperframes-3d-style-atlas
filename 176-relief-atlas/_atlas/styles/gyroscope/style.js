// styles/gyroscope/style.js — "Gyroscope" (style contract, kit-api §3).
//
// A polished brass toy gyroscope (holed flywheel in a two-ring cage, steel tip, red pull cord on the axle) on the cup
// of a teal-enamel pedestal tower, on a pale round ash tabletop inside a cream cylinder backdrop. Brass only reads as
// brass with something bright to reflect: env() bakes a small procedural room (window, overhead softbox, dark cabinet,
// warm walls) ONCE into a PMREM. The flywheel web is one transparent disc whose shader cuts the holes and smears them
// over an angular window that grows with spin (a 14-tap box blur) — a fast wheel reads as a translucent disc, a slowing
// one shows its holes again, and nothing strobes at 30 fps. Nothing animates itself: gyro.userData.update(t) asks the
// plan (precess.js) for every angle, the cord, the arrows and the knob trail at t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, canvasTexture } from "../../kit/textures.js";
import { liveTube } from "../../kit/paths.js";
import { clamp, ease } from "../../kit/time.js";
import * as precess from "./precess.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const C3 = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const Y = new THREE.Vector3(0, 1, 0);

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const G = precess.GYRO;

  // ---------------------------------------------------------------- environment: a bright room, baked once
  function env() {
    const E = spec.env, room = new THREE.Scene();
    const flat = (color, level, w, h, shape) => new THREE.Mesh(shape ?? new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C3(color, level), side: THREE.DoubleSide, toneMapped: false }));
    const { w: RW, h: RH, d: RD, floorY } = E.room;
    const top = floorY + RH;
    const put = (m, pos, rotY = 0, rotX = 0) => { m.position.set(...pos); m.rotation.set(rotX, rotY, 0); room.add(m); return m; };
    put(flat(E.floor.color, E.floor.level, RW, RD), [0, floorY, 0], 0, -Math.PI / 2);
    put(flat(E.ceiling.color, E.ceiling.level, RW, RD), [0, top - 0.001, 0], 0, Math.PI / 2);
    put(flat(E.wall.color, E.wall.level, RW, RH), [0, floorY + RH / 2, -RD / 2]);
    put(flat(E.wall.color, E.wall.level * 0.95, RW, RH), [0, floorY + RH / 2, RD / 2], Math.PI);
    put(flat(E.wall.color, E.wall.level * 0.92, RD, RH), [-RW / 2, floorY + RH / 2, 0], Math.PI / 2);
    put(flat(E.wall.color, E.wall.level * 0.9, RD, RH), [RW / 2, floorY + RH / 2, 0], -Math.PI / 2);
    const Wd = E.window, x = -RW / 2 + 0.02;
    const [nx, ny] = Wd.panes, pw = Wd.w / nx, ph = Wd.h / ny;
    put(flat(Wd.frame, 1, Wd.w + 0.24, Wd.h + 0.24), [x - 0.005, Wd.y, 0.3], Math.PI / 2);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      put(flat(Wd.color, Wd.level * (1 - 0.06 * j), pw - Wd.mullion, ph - Wd.mullion), [x, Wd.y - Wd.h / 2 + ph * (j + 0.5), 0.3 - Wd.w / 2 + pw * (i + 0.5)], Math.PI / 2);
    }
    const Sb = E.softbox;
    put(flat(Sb.color, Sb.level, Sb.w, Sb.h), [0.3, top - 0.02, -0.4], 0, Math.PI / 2);
    const B = E.back;
    put(flat(B.color, B.level, B.w, B.h), [0.4, B.y, RD / 2 - 0.02], Math.PI);
    const D = E.dark;
    put(flat(D.color, D.level, D.w, D.h), [RW / 2 - 0.02, D.y, -0.8], -Math.PI / 2);
    const Su = E.sun;
    put(flat(Su.color, Su.level, 0, 0, new THREE.CircleGeometry(Su.r, 32)), Su.pos, Math.PI / 2);
    const pmrem = new THREE.PMREMGenerator(stage.renderer);
    const rt = pmrem.fromScene(room, E.sigma, 0.05, 50);
    stage.scene.environment = rt.texture;
    stage.scene.environmentIntensity = E.intensity;
    pmrem.dispose();
    return rt;
  }
  env();

  // ---------------------------------------------------------------- the set: round ash table, cream cylinder backdrop
  function room() {
    const S = spec.set, g = new THREE.Group();
    const ashTex = woodTexture({ size: 1024, boards: 5, seed: 161, contrast: 0.3, dark: P.ashDark, mid: P.ashMid, light: P.ashLight, seam: "#b8996f", repeat: S.table.repeat });
    const ash = materials.ash.clone(); ash.map = ashTex;
    const table = new THREE.Mesh(new THREE.CircleGeometry(S.table.r, 96), ash);
    table.rotation.x = -Math.PI / 2; table.receiveShadow = true;
    g.add(table);
    const cv = newCanvas(16, 512), x = canvas2d(cv);
    const grd = x.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, P.backdropTop); grd.addColorStop(0.7, P.backdropTop); grd.addColorStop(1, P.backdropLow);
    x.fillStyle = grd; x.fillRect(0, 0, 16, 512);
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(S.backdrop.r, S.backdrop.r, S.backdrop.h, 96, 1, true),
      new THREE.MeshBasicMaterial({ map: canvasTexture(cv), side: THREE.BackSide }),
    );
    back.position.y = S.backdrop.y0 + S.backdrop.h / 2;
    g.add(back);
    return g;
  }

  // ---------------------------------------------------------------- pedestal tower (teal enamel, brass trim, steel pin)
  function tower() {
    const T = G.tower, g = new THREE.Group();
    const teal = materials.teal; teal.envMapIntensity = spec.look.tealEnv;
    const brass = materials.brass; brass.envMapIntensity = spec.look.brassEnv;
    const lathe = (pts, mat, seg = 64) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    // base: a stepped foot
    lathe([[0, 0], [T.baseR, 0], [T.baseR, T.baseH * 0.6], [T.baseR * 0.96, T.baseH], [T.baseR * 0.55, T.baseH * 1.25], [T.colR * 1.6, T.baseH * 1.9], [0, T.baseH * 1.9]], teal);
    const band = new THREE.Mesh(new THREE.TorusGeometry(T.baseR * 0.985, 0.0022, 10, 96), brass);
    band.rotation.x = Math.PI / 2; band.position.y = T.baseH * 0.62; g.add(band);
    // column: a turned shaft with a collar
    const y0 = T.baseH * 1.8, y1 = T.trayY - T.trayH / 2;
    const col = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24, y = y0 + (y1 - y0) * u;
      const r = T.colR + (T.colTopR - T.colR) * u + 0.0035 * Math.exp(-(((u - 0.55) / 0.05) ** 2));
      col.push([r, y]);
    }
    lathe([[0, y0], ...col, [0, y1]], teal, 48);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(T.colR * 0.86, 0.0026, 10, 48), brass);
    collar.rotation.x = Math.PI / 2; collar.position.y = y0 + (y1 - y0) * 0.55; g.add(collar);
    // tray: a shallow dish with a brass rim
    const ty = T.trayY, th = T.trayH;
    lathe([[0, ty - th / 2], [T.trayR * 0.3, ty - th / 2], [T.trayR, ty - th * 0.1], [T.trayR, ty + th / 2], [T.trayR * 0.94, ty + th / 2], [T.trayR * 0.86, ty + th * 0.05], [0, ty + th * 0.05]], teal, 96);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(T.trayR * 0.985, 0.0032, 12, 128), brass);
    rim.rotation.x = Math.PI / 2; rim.position.y = ty + th / 2; rim.castShadow = true; g.add(rim);
    // pin + cup
    const pinTop = precess.PIVOT[1];
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(T.pinR * 0.8, T.pinR * 1.25, T.pinH - 0.006, 24), materials.steel);
    pin.position.y = ty + th * 0.05 + (T.pinH - 0.006) / 2; pin.castShadow = true; g.add(pin);
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(T.pinR * 2.2, T.pinR * 2.8, 0.005, 32), brass);
    boss.position.y = ty + th * 0.05 + 0.0025; g.add(boss);
    lathe([[0, pinTop - 0.0075], [T.pinR * 0.9, pinTop - 0.0075], [T.cupR, pinTop - 0.0025], [T.cupR * 1.05, pinTop], [T.cupR * 0.7, pinTop - 0.0005], [0, pinTop - 0.004]], brass, 32);
    return g;
  }

  // ---------------------------------------------------------------- flywheel web: holes cut and smeared in the shader
  function webMaterial() {
    const m = materials.brassSatin.clone();
    m.transparent = true; m.side = THREE.DoubleSide; m.depthWrite = false;
    m.envMapIntensity = spec.look.brassEnv;
    const U = { uSmear: { value: 0 }, uSheen: { value: 0 } };
    m.userData.u = U;
    const N = spec.look.web.taps;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vWebP;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWebP = position.xy;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec2 vWebP;
uniform float uSmear, uSheen;
float gyHole(float r, float a) {
  float per = 6.28318530718 / ${G.holes.toFixed(1)};
  float a0 = floor(a / per + 0.5) * per;
  vec2 p = r * vec2(cos(a), sin(a));
  vec2 c = ${G.holeAt.toFixed(5)} * vec2(cos(a0), sin(a0));
  float d = length(p - c);
  return 1.0 - smoothstep(${(G.holeR - 0.0004).toFixed(5)}, ${(G.holeR + 0.0004).toFixed(5)}, d);
}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
{
  float r = length(vWebP);
  float a = atan(vWebP.y, vWebP.x);
  float cov = 0.0;
  for (int i = 0; i < ${N}; i++) {
    float s = (float(i) + 0.5) / ${N.toFixed(1)};
    cov += 1.0 - gyHole(r, a - uSmear * s);
  }
  cov /= ${N.toFixed(1)};
  diffuseColor.a *= cov;
  diffuseColor.rgb *= 1.0 + uSheen;
}`);
    };
    m.customProgramCacheKey = () => "gyro-web-smear";
    return m;
  }

  // ---------------------------------------------------------------- rim: dark engraved marks that streak into arcs
  function rimMaterial() {
    const m = materials.brass.clone();
    m.envMapIntensity = spec.look.brassEnv;
    const U = { uSmear: { value: 0 } };
    m.userData.u = U;
    const N = spec.look.web.taps, RM = spec.look.rimMarks;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRimP;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRimP = position;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec3 vRimP;
uniform float uSmear;
float gyMark(float a) {
  float per = 6.28318530718 / ${RM.n.toFixed(1)};
  float d = abs(a - floor(a / per + 0.5) * per);
  return 1.0 - smoothstep(${(RM.half - 0.012).toFixed(4)}, ${(RM.half + 0.012).toFixed(4)}, d);
}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
{
  float a = atan(vRimP.z, vRimP.x);
  float mk = 0.0, wsum = 0.0;
  for (int i = 0; i < ${N}; i++) {
    float s = (float(i) + 0.5) / ${N.toFixed(1)};
    float w = 1.0 - 0.8 * s;
    mk += w * gyMark(a - uSmear * s);
    wsum += w;
  }
  mk /= wsum;
  float k = clamp(mk * (1.0 + 1.6 * clamp(uSmear, 0.0, 1.0)), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${RM.ink}), ${RM.strength.toFixed(2)} * k);
}`);
    };
    m.customProgramCacheKey = () => "gyro-rim-streak";
    return m;
  }

  // ---------------------------------------------------------------- arrows (overlay-like: drawn over the toy)
  const A = spec.arrows;
  const arrowMat = (hex) => new THREE.MeshBasicMaterial({ color: C3(hex, A.level), transparent: true, depthTest: false, depthWrite: false });
  function arrow(hex) {
    const g = new THREE.Group(), mat = arrowMat(hex);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(A.shaft, A.shaft, 1, 10).translate(0, 0.5, 0), mat);
    const head = new THREE.Mesh(new THREE.ConeGeometry(A.head[0], A.head[1], 18).translate(0, -A.head[1] / 2, 0), mat);
    g.add(shaft, head);
    g.traverse((o) => { o.renderOrder = 20; });
    const d = new THREE.Vector3();
    g.userData.set = (from, dir, len, a) => {
      g.visible = a > 0.003 && len > 1e-4;
      if (!g.visible) return;
      mat.opacity = a;
      d.set(dir[0], dir[1], dir[2]).normalize();
      g.position.set(from[0], from[1], from[2]);
      g.quaternion.setFromUnitVectors(Y, d);
      const L = Math.max(len - A.head[1], 0.002);
      shaft.scale.set(1, L, 1);
      head.position.set(0, len, 0);
    };
    return g;
  }
  function arcArrow(hex) {
    const g = new THREE.Group(), mat = arrowMat(hex);
    const n = 24;
    const tube = liveTube(n, 8, A.shaft, mat);
    tube.castShadow = tube.receiveShadow = false;
    const head = new THREE.Mesh(new THREE.ConeGeometry(A.head[0], A.head[1], 18).translate(0, -A.head[1] / 2, 0), mat);
    g.add(tube, head);
    g.traverse((o) => { o.renderOrder = 20; });
    const d = new THREE.Vector3();
    /** arc around the vertical axis through `centre` at radius rho, height y, from angle a0 over span (rad) */
    g.userData.set = (centre, rho, y, a0, span, a) => {
      g.visible = a > 0.003;
      if (!g.visible) return;
      mat.opacity = a;
      const at = (q) => [centre[0] + rho * Math.cos(q), y, centre[2] + rho * Math.sin(q)];
      const headAng = A.head[1] / Math.max(rho, 1e-3);
      const pts = [];
      for (let i = 0; i < n; i++) pts.push(at(a0 + ((span - headAng) * i) / (n - 1)));
      tube.userData.set(pts);
      const qe = a0 + span;
      head.position.set(...at(qe));
      d.set(-Math.sin(qe), 0, Math.cos(qe));
      head.quaternion.setFromUnitVectors(Y, d);
    };
    return g;
  }

  // ---------------------------------------------------------------- the toy gyroscope
  function gyro(plan) {
    const root = new THREE.Group(), yaw = new THREE.Group(), tilt = new THREE.Group(), wheel = new THREE.Group();
    root.add(yaw); yaw.add(tilt); tilt.add(wheel);
    const brass = materials.brass, steel = materials.steel;
    const add = (parent, m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
    const R = G.cageR;
    // cage: meridian ring (in the tilt plane) + equator ring, bearing bosses at the poles
    const ringGeo = new THREE.TorusGeometry(R, G.cageTube, 14, 128);
    const mer = add(tilt, new THREE.Mesh(ringGeo, brass)); mer.position.y = G.c;
    const eq = add(tilt, new THREE.Mesh(ringGeo, brass)); eq.position.y = G.c; eq.rotation.x = Math.PI / 2;
    // little rivet bosses where the rings cross
    for (let k = 0; k < 2; k++) {
      const s = add(tilt, new THREE.Mesh(new THREE.SphereGeometry(G.cageTube * 1.7, 16, 12), brass));
      s.position.set(k ? R : -R, G.c, 0);
    }
    for (const yy of [G.tip, G.topPole]) {
      const bo = add(tilt, new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.006, 24), brass));
      bo.position.y = yy;
    }
    // steel tip (point down) and the axle with its knob
    const tipM = add(tilt, new THREE.Mesh(new THREE.ConeGeometry(0.0034, G.tip - 0.002, 24).rotateX(Math.PI), steel));
    tipM.position.y = (G.tip - 0.002) / 2 + 0.0003;
    const axle = add(wheel, new THREE.Mesh(new THREE.CylinderGeometry(G.axleR, G.axleR, G.knobY - G.tip, 16), steel));
    axle.position.y = (G.knobY + G.tip) / 2;
    const knob = add(tilt, new THREE.Mesh(new THREE.SphereGeometry(G.knobR, 24, 16), brass));
    knob.position.y = G.knobY;
    // flywheel: rim (lathe), hub, holed web
    const rr = [[G.wheelIn, -G.wheelW / 2 + 0.001], [G.wheelIn + 0.001, -G.wheelW / 2], [G.wheelR - 0.0015, -G.wheelW / 2], [G.wheelR, -G.wheelW / 2 + 0.0015],
      [G.wheelR, G.wheelW / 2 - 0.0015], [G.wheelR - 0.0015, G.wheelW / 2], [G.wheelIn + 0.001, G.wheelW / 2], [G.wheelIn, G.wheelW / 2 - 0.001], [G.wheelIn, -G.wheelW / 2 + 0.001]];
    const rimMat = rimMaterial();
    const rim = add(wheel, new THREE.Mesh(new THREE.LatheGeometry(rr.map(([r, y]) => new THREE.Vector2(r, y)), 128), rimMat));
    rim.position.y = G.c;
    const hub = add(wheel, new THREE.Mesh(new THREE.CylinderGeometry(G.hubR, G.hubR, G.hubW, 32), brass));
    hub.position.y = G.c;
    const webMat = webMaterial();
    const web = new THREE.Mesh(new THREE.RingGeometry(G.hubR * 0.95, G.webR + 0.0012, 128, 6), webMat);
    web.rotation.x = -Math.PI / 2; web.position.y = G.c; web.renderOrder = 2; web.castShadow = false; web.receiveShadow = false;
    wheel.add(web);
    // the spun disc also needs to cast a soft shadow: an invisible-ish caster is not worth it; the rim and hub cast.
    // pull cord: a helix wound on the axle (drawRange unwinds it) + a live free length
    const Cd = G.cord, segs = Cd.turns * 24;
    const helixPts = [];
    for (let i = 0; i <= segs; i++) { const u = i / segs, q = u * Cd.turns * Math.PI * 2; helixPts.push(new THREE.Vector3(Cd.r * Math.cos(q), Cd.y0 + (Cd.y1 - Cd.y0) * u, Cd.r * Math.sin(q))); }
    const helixGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), segs, Cd.tube, 8, false);
    const helix = add(tilt, new THREE.Mesh(helixGeo, materials.cord));
    const helixIdx = helixGeo.index.count;
    const free = liveTube(30, 8, Cd.tube, materials.cord);
    root.add(free);
    // arrows + knob trail
    const aSpin = arrow(P.spin), aWeight = arrow(P.weight), aDrift = arcArrow(P.drift);
    const trailMat = new THREE.MeshBasicMaterial({ color: C3(A.trail.color, A.trail.level), transparent: true, depthWrite: false });
    const trail = liveTube(A.trail.n, 6, A.trail.r, trailMat);
    trail.castShadow = trail.receiveShadow = false; trail.renderOrder = 15;
    const overlays = new THREE.Group(); overlays.add(aSpin, aWeight, aDrift, trail);
    root.add(overlays);
    // world transform of an axle-frame point (Ry(-phi) Rz(-theta)), from the plan's numbers (no matrices read)
    const toWorld = (st, p) => {
      const ct = Math.cos(st.theta), s_t = Math.sin(st.theta), cp = Math.cos(st.phi), sp = Math.sin(st.phi);
      const x1 = p[0] * ct + p[1] * s_t, y1 = -p[0] * s_t + p[1] * ct, z1 = p[2];
      return [st.pivot[0] + x1 * cp - z1 * sp, st.pivot[1] + y1, st.pivot[2] + x1 * sp + z1 * cp];
    };
    const pullDir = plan.cfg.pull.dir;

    root.userData.update = (t) => {
      const st = plan.stateAt(t);
      root.position.set(0, 0, 0);
      yaw.position.set(st.pivot[0], st.pivot[1], st.pivot[2]);
      yaw.rotation.set(0, -st.phi, 0);
      tilt.rotation.set(0, 0, -st.theta);
      const dsp = plan.displayAt(t);
      wheel.rotation.set(0, -(dsp.angle % (Math.PI * 2)), 0);
      webMat.userData.u.uSmear.value = dsp.blur * ((Math.PI * 2) / G.holes) * 1.15;
      webMat.userData.u.uSheen.value = spec.look.blurSheen * dsp.blur;
      rimMat.userData.u.uSmear.value = spec.look.rimMarks.smear * dsp.blur;
      // cord
      const cd = plan.cordAt(t);
      helix.visible = cd.on && cd.wound > 0.002;
      const keep = Math.round(segs * cd.wound);
      helixGeo.setDrawRange(0, Math.min(helixIdx, keep * 8 * 6));
      free.visible = cd.on;
      if (cd.on) {
        const q = cd.wound * Cd.turns * Math.PI * 2;
        const hl = [Cd.r * Math.cos(q), Cd.y0 + (Cd.y1 - Cd.y0) * cd.wound, Cd.r * Math.sin(q)];
        const H = toWorld(st, hl);
        const pts = [];
        if (cd.u < 0) {
          // the tail hangs: out from the axle, then down
          const out = toWorld(st, [hl[0] * 3.2, hl[1] - 0.002, hl[2] * 3.2]);
          const o = [out[0] - H[0], out[1] - H[1], out[2] - H[2]];
          for (let i = 0; i < 30; i++) {
            const s = i / 29;
            pts.push([H[0] + o[0] * Math.min(1, s * 3), H[1] + o[1] * Math.min(1, s * 3) - Cd.tail * Math.max(0, s - 0.2) * 1.1, H[2] + o[2] * Math.min(1, s * 3)]);
          }
        } else {
          const u = cd.u, reach = 0.02 + 0.9 * u * u;
          const dir = [Math.cos(pullDir), 0.12, Math.sin(pullDir)];
          for (let i = 0; i < 30; i++) {
            const s = i / 29;
            const whip = 0.018 * Math.sin(Math.PI * s) * Math.sin(Math.PI * 2 * (2.5 * u - 1.2 * s)) * (1 - u);
            pts.push([H[0] + dir[0] * reach * s, H[1] + dir[1] * reach * s + whip - (1 - u) * 0.02 * Math.sin(Math.PI * s), H[2] + dir[2] * reach * s]);
          }
        }
        free.userData.set(pts);
      }
      // arrows (numbers from the plan)
      const ar = plan.arrowsAt(t);
      const a = precess.axleDir(st.theta, st.phi);
      const top = toWorld(st, [0, G.top + 0.002, 0]);
      aSpin.userData.set(top, a, ar.spinLen, ar.on);
      const cm = toWorld(st, [0, G.c, 0]);
      aWeight.userData.set(cm, [0, -1, 0], ar.gravLen, ar.on);
      const rho = Math.hypot(top[0] - st.pivot[0], top[2] - st.pivot[2]);
      const ang = Math.atan2(top[2] - st.pivot[2], top[0] - st.pivot[0]);
      aDrift.userData.set(st.pivot, rho, top[1], ang + 0.16, ar.driftSpan, ar.on);
      const tr = plan.trailAt(t, A.trail.n);
      const tOn = plan.trailOn(t);
      trail.visible = !!tr && tOn > 0.003;
      if (trail.visible) { trail.userData.set(tr); trailMat.opacity = 0.9 * tOn; }
      return st;
    };
    root.userData.parts = { wheel, tilt, web };
    return root;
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
      x.fillStyle = "rgba(20,16,10,0.26)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // accent: a tiny gyroscope (cage circle, wheel ellipse, axle)
      const cx = ox + 58, cy = oy + ph / 2;
      x.strokeStyle = Q.icon; x.lineWidth = 3.5;
      x.beginPath(); x.arc(cx, cy, 24, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.ellipse(cx, cy, 24, 8, 0, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.moveTo(cx, cy - 34); x.lineTo(cx, cy + 32); x.stroke();
      x.fillStyle = Q.icon; x.beginPath(); x.arc(cx, cy - 35, 4, 0, Math.PI * 2); x.fill();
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

  const props = { room, tower, gyro, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: precess, motion: precess,
  };
}
