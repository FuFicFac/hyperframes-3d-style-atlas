// scene.js — 193-de-stijl: "Only lines and three colours". The plan (seeded split, bar order and times, pockets,
// rulers, sweep), beats, camera keys and SCORE live in scene.config.js; the gallery, the easel, the slab and the caption
// come from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/de-stijl/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt, lightAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.05, far: 20 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
stage.scene.add(style.props.easel());
const slab = style.props.slab(PLAN);
stage.scene.add(slab);
const caption = style.props.caption();

function renderAt(t) {
  slab.userData.update(t);
  style.light.update(t, lightAt(t));
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
