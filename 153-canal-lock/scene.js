// scene.js — 153-canal-lock: "A staircase for boats". The step plan (boat, gates, paddles, chamber level), beats,
// camera keys and SCORE live in scene.config.js; the lock, boat, water, jets and caption come from the style.
// Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { focusOn } from "./_atlas/kit/post.js";
import { createStyle } from "./_atlas/styles/canal-lock/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.08, far: 140 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const lock = style.props.canalLock(PLAN);
stage.scene.add(lock);
const caption = style.props.caption();

function renderAt(t) {
  const boat = lock.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (cross-fading between beats)
  rig.update(t);
  focusOn(stage, [boat.x, boat.y + 0.3, 0], { range: 0.32, min: 0.35, max: 0.65 });
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
