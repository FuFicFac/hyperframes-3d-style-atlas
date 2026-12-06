// scene.js — 157-pin-tumbler: "The right key lines it up". The plan (code, bittings, key tracks, attempts, markers,
// glow, turn, bolt), beats, camera keys and SCORE live in scene.config.js; the bench, the lock and the caption come
// from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/pin-tumbler/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.05, far: 40 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
const lock = style.props.lock(PLAN);
stage.scene.add(lock);
const caption = style.props.caption();

function renderAt(t) {
  lock.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
