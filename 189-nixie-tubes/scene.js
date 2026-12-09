// scene.js — 189-nixie-tubes: "Ten digits, one glows". The plan (counter, digit table, glow levels), beats, camera
// keys and SCORE live in scene.config.js; the bench, the six tubes and the caption come from the style. Every frame is
// a pure function of t: renderAt asks the plan for every cathode level at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/nixie-tubes/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.04, far: 30 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
const display = style.props.display(PLAN);
stage.scene.add(display);
const caption = style.props.caption();

function renderAt(t) {
  rig.update(t);
  display.userData.update(t, stage.camera); // after the rig: transparent layers are ordered far tube first
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
