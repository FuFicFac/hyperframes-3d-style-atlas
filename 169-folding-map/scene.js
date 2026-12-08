// scene.js — 169-folding-map: "Unfold the road ahead". The plan (fold kinematics, map, route, pin, highlighter, pen),
// beats, camera keys and SCORE live in scene.config.js / fold-plan.js; the table, sheet and caption come from the
// style. Every frame is a pure function of t: renderAt asks the plan for every panel's matrix and every prop's state.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/folding-map/style.js";
import { DURATION, CAMERA, SCORE, DUCK, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.02, far: 12 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.table());
const map = style.props.map();
stage.scene.add(map);
const caption = style.props.caption();

function renderAt(t) {
  map.userData.update(t);
  caption.userData.show(labelAt(t));
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
