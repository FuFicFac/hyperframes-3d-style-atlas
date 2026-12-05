// scene.js — 148-kaleidoscope: "Three mirrors, a few beads". The plan (chips, rest layouts, tube angle, lid), beats,
// camera keys and SCORE live in scene.config.js; the table, the instrument, the fold pass and the caption come from
// the style. Every frame is a pure function of t: the chips are posed from the plan, the real chips are rendered
// head-on into the cell target, and both fold shaders (eyepiece window, full-frame pass) sample that target.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/kaleidoscope/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, LIFT, labelAt, wedgeAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 35, near: 0.004, far: 6 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.table());
const kal = style.props.kaleidoscope(PLAN, { lift: LIFT });
stage.scene.add(kal);
const pass = style.props.patternPass(kal);
stage.scene.add(pass);
const caption = style.props.caption();

function renderAt(t) {
  kal.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.sync();
  kal.userData.renderCell(stage.renderer);
  pass.userData.set(wedgeAt(t));
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
