// scene.js — 143-oscilloscope: "Two waves, one shape". The plan (beam, trail, phase, ratio stages, knobs), beats,
// camera keys and SCORE live in scene.config.js; the bench, the instrument (phosphor + strip shaders) and the caption
// come from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/oscilloscope/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 28, near: 0.05, far: 20 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
const scope = style.props.oscilloscope(PLAN);
stage.scene.add(scope);
const caption = style.props.caption();

function renderAt(t) {
  scope.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
