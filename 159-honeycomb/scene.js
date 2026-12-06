// scene.js — 159-honeycomb: "Six sides, no gaps". The plan (cell windows, gap highlight, glow), beats, camera keys and
// SCORE live in scene.config.js; the comb and the caption come from the style. Every frame is a pure function of t:
// renderAt asks the plan for every cell's state at t and uploads it.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/honeycomb/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 35, near: 0.1, far: 200 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const comb = style.props.honeycomb(PLAN);
stage.scene.add(comb);
const caption = style.props.caption();

function renderAt(t) {
  comb.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
