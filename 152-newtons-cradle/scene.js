// scene.js — 152-newtons-cradle: "In one side, out the other". The plan (lift, phases, impacts, slow-motion warp,
// pull threads, pulse), beats, camera keys and SCORE live in scene.config.js; the room, the cradle and the caption come
// from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/newtons-cradle/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.03, far: 30 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
const cradle = style.props.cradle(PLAN);
stage.scene.add(cradle);
const caption = style.props.caption();

function renderAt(t) {
  cradle.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
