// scene.js — 161-gyroscope: "Spin keeps it standing". The plan (fall, cord pull, spin decay, precession, lean,
// nutation), beats, camera keys and SCORE live in scene.config.js; the set, the tower, the toy and the caption come from
// the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/gyroscope/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.02, far: 20 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
stage.scene.add(style.props.tower());
const gyro = style.props.gyro(PLAN);
stage.scene.add(gyro);
const caption = style.props.caption();

function renderAt(t) {
  gyro.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
