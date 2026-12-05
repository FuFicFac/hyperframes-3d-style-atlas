// scene.js — 135-frost-crystals: "Ice draws itself". The plan (seeds, arms, side arms, where ferns meet), beats,
// camera keys and SCORE live in scene.config.js; the wall, frame and the pane (garden, mist, frost, melt in one shader)
// and the caption come from the style. Every frame is a pure function of t: renderAt sets uniforms from t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/frost-crystals/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, HERO, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.01, far: 40 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
const pane = style.props.pane(PLAN, { hero: HERO });
stage.scene.add(pane);
const caption = style.props.caption();

function renderAt(t) {
  pane.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
