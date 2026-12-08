// scene.js — 170-map-projection: "Flattening the globe". The plan (projection-plan.js: shapes, turn, scissors, snips),
// beats, camera and SCORE live in scene.config.js; the paper sheet, scissors, ghost globe, wall, lights and caption come
// from the style. Every frame is a pure function of t: the sheet's vertices are rewritten from the exact shape at t,
// the scissors are posed from the plan, the camera is read from its keys.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { smoothstep } from "./_atlas/kit/time.js";
import { createStyle } from "./_atlas/styles/map-projection/style.js";
import { DURATION, SCORE, DUCK, CAMERA, PLAN, LABELS } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.05, far: 60 });
const style = createStyle(stage);
const P = style.props;

P.backdrop();
const sheet = P.sheet(PLAN);
const scissors = P.scissors(PLAN, sheet.group);
const ghost = P.ghostGlobe(sheet);
const caption = P.caption(LABELS);
const lightRig = P.lightRig();
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const GH = PLAN.cfg.ghost, OL = PLAN.cfg.outline, UN = PLAN.cfg.unroll;

function renderAt(t) {
  sheet.update(t);
  scissors.update(t);
  ghost.update(t, { t0: GH.t0, pop: GH.pop, outline: smoothstep(OL.t0, OL.t0 + OL.dur, t) });
  caption.show(t);
  lightRig.update(t, { t0: UN.t0 - 0.4, t1: UN.t1 + 0.2 });
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
