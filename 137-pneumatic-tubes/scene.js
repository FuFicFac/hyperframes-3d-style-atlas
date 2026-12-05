// scene.js — 137-pneumatic-tubes: "Messages by air". The plan (routes, capsule poses, flap, lid, note, events), beats,
// camera keys and SCORE live in scene.config.js; the wall, tubes, diverter, trays, bell, capsules, air and caption come
// from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/pneumatic-tubes/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 35, near: 0.05, far: 60 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const sys = style.props.system(PLAN);
stage.scene.add(sys);
const caption = style.props.caption();

function renderAt(t) {
  sys.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (flips between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
