// scene.js — 164-archimedes-screw: "Turn it and water climbs". The plan (turns, pockets, spills, field water), beats,
// camera keys and SCORE live in scene.config.js; the screw, trough, pond, cistern, field and caption come from the style.
// Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { focusOn } from "./_atlas/kit/post.js";
import { createStyle } from "./_atlas/styles/archimedes-screw/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt, ghostAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.05, far: 120 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const set = style.props.screwSet(PLAN);
stage.scene.add(set);
const caption = style.props.caption();

function renderAt(t) {
  set.userData.update(t, { ghost: ghostAt(t) });
  caption.userData.show(labelAt(t)); // exactly one label (cross-fading between beats)
  const cam = rig.update(t);
  focusOn(stage, cam.target, { range: 0.34, min: 0.35, max: 0.65 });
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
