// scene.js — 150-sundial: "Time, told by a shadow". The day plan (sunpath.js), beats, camera keys and SCORE live in
// scene.config.js; the garden, the dial (face shader with the exact gnomon shadow) and the caption come from the style.
// Every frame is a pure function of t: renderAt asks the plan for the sun at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/sundial/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt, arcAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 35, near: 0.02, far: 120 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const garden = style.props.garden();
stage.scene.add(garden);
const dial = style.props.sundial();
stage.scene.add(dial);
const caption = style.props.caption();

function renderAt(t) {
  const st = dial.userData.update(PLAN, t);
  garden.userData.update(st, arcAt(t));
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
