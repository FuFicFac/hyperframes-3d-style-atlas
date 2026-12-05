// scene.js — 129-model-railway: "One train per block". The timetable (track, trains, blocks, signals, events), beats,
// camera keys and SCORE live in scene.config.js; the board, terrain, track, signals, trains, scenery and caption come
// from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/model-railway/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, PORTALS, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 35, near: 0.05, far: 80 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const layout = style.props.layout(PLAN, { portals: PORTALS });
stage.scene.add(layout);
const caption = style.props.caption();

function renderAt(t) {
  layout.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
