// scene.js — 151-lighthouse-lens: "One flame, twenty miles". The plan (lamp, lens drop, traced section rays, ring
// snap, dusk, turntable angle), beats, camera keys and SCORE live in scene.config.js; the sky, sea, tower, lens, rays,
// flare and caption come from the style. Every frame is a pure function of t: renderAt asks the plan for the state.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/lighthouse-lens/style.js";
import { ray3D } from "./_atlas/styles/lighthouse-lens/rings.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 46, near: 0.05, far: 2500 });
const style = createStyle(stage);
const S = style.spec;
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const sky = style.props.skyDome(); stage.scene.add(sky);
const sea = style.props.sea(); stage.scene.add(sea);
const tower = style.props.tower(); stage.scene.add(tower);
const lens = style.props.lens(); stage.scene.add(lens);
const fan = style.props.rays({ fade: S.rays.fanFade, level: S.rays.fanLevel, capacity: 80 });
const par = style.props.rays({ capacity: 400 });
const sec = style.props.rays({ capacity: 160, width: S.rays.width * 1.15 });
lens.add(fan); lens.add(par); lens.add(sec);
const flare = style.props.flare(); flare.position.copy(lens.position); stage.scene.add(flare);
const caption = style.props.caption();

const L = PLAN.L;
// beat 1: the bare lamp's fan (static geometry; brightness and light front from the plan)
fan.userData.setPolys(PLAN.fan.map((r) => ({ pts: [[0, 0, 0], r.dir.map((v) => v * 2.6)], k: r.w })));
// beat 2: parallel bundles leaving every panel (exactly traced section rays turned about each panel axis)
const upRays = PLAN.rays.filter((r) => r.tr.hit && r.side >= 0 && [0, 1, 3, 5, 7].includes(r.ring));
const parPolys = [];
for (const k of [0, 2]) { // the two side panels (the same two the cutaway opens next)
  const A = (k * Math.PI * 2) / L.panels;
  for (const r of upRays) {
    const psis = r.ring === 0 && r.side === 0 ? [0] : [0, 1, 2, 3, 4, 5].map((q) => (q / 6) * Math.PI * 2 + 0.26 * k);
    for (const psi of psis) {
      // only the part that has left the glass: the parallel bundle (s0 keeps the light front honest)
      const pts = ray3D(r.tr, A, psi, 3.2);
      let s0 = 0;
      for (let i = 0; i < 2; i++) s0 += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]);
      parPolys.push({ pts: pts.slice(2), k: 0.85, s0 });
    }
  }
}
par.userData.setPolys(parPolys);
// beat 3: the section rays in the cut plane (z just in front of the section faces), panels +X and -X
const Z = 0.014, FAR = 2.6;
function sectionPolys(t) {
  const out = [];
  for (const side of [1, -1]) {
    for (const r of PLAN.rays) {
      const tr = r.tr, th = r.theta;
      const X = (a) => side * a;
      if (!tr.hit) { out.push({ pts: [[0, 0, Z], [X(tr.entry[0]), tr.entry[1], Z]], k: 0.7 }); continue; }
      const u = PLAN.snapAt(r.ring, t);
      const aIn = tr.exit[0];
      const straight = [aIn, Math.tan(th) * aIn];
      const ip = [straight[0] + (tr.exit[0] - straight[0]) * u, straight[1] + (tr.exit[1] - straight[1]) * u];
      const ang = th + (tr.out - th) * u;
      const far = [ip[0] + FAR * Math.cos(ang), ip[1] + FAR * Math.sin(ang)];
      out.push({ pts: [[0, 0, Z], [X(tr.entry[0]), tr.entry[1], Z], [X(ip[0]), ip[1], Z], [X(far[0]), far[1], Z]], k: 1 });
    }
  }
  return out;
}
const flash = new Array(PLAN.nR).fill(0);

function renderAt(t) {
  const dusk = PLAN.duskAt(t);
  const day = style.helpers.setDusk(dusk, { sky, sea });
  sea.userData.uniforms.uT.value = t;
  const lamp = PLAN.lampAt(t);
  const section = PLAN.sectionAt(t);
  for (let j = 0; j < PLAN.nR; j++) flash[j] = section ? PLAN.ringFlashAt(j, t) : 0;
  lens.userData.update({
    lamp, drop: PLAN.dropAt(t), rot: PLAN.rotAt(t), section, flash, dusk,
    glow: dusk ? 6 : 1, beam: dusk * lamp, lampLight: day.lampLight,
  });
  // rays
  const F = PLAN.fanAt(t);
  fan.userData.set({ front: F.front, level: S.rays.fanLevel * F.level });
  const F3 = PLAN.front3At(t);
  par.userData.set({ front: F3.front, level: S.rays.level * 0.55 * F3.level });
  if (section) {
    sec.userData.setPolys(sectionPolys(t));
    sec.userData.set({ front: PLAN.sectionFrontAt(t), level: S.rays.level });
  } else {
    sec.userData.set({ level: 0 });
  }
  // the camera, then the flare (beam azimuth vs the camera's bearing from the tower)
  rig.update(t);
  let fl = 0;
  if (dusk > 0) {
    const cp = stage.camera.position;
    const bearing = Math.atan2(cp.z, cp.x);
    for (let k = 0; k < L.panels; k++) {
      let d = PLAN.panelAngle(k, t) - bearing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      fl = Math.max(fl, Math.exp(-((d / 0.09) ** 2)));
    }
    if (Math.hypot(cp.x, cp.z) < 12) fl = 0;
  }
  flare.userData.set(fl);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
