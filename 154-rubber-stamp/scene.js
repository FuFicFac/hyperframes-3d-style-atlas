// scene.js — 154-rubber-stamp: "Ink, press, repeat". The plan (stamp keys, ink dabs, presses), beats, camera keys and
// SCORE live in scene.config.js; the desk, pads, stamp, prints and caption come from the style. Every frame is a pure
// function of t: renderAt asks the plan for the stamp pose and ink state at t; a print shows iff t >= its contact time.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { smoothstep } from "./_atlas/kit/time.js";
import { createStyle } from "./_atlas/styles/rubber-stamp/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.02, far: 20 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.desk());
stage.scene.add(style.props.pads());
const prints = style.props.prints(PLAN);
stage.scene.add(prints);
const stamp = style.props.stamp();
stage.scene.add(stamp);
const caption = style.props.caption();
const rake = style.lights.rake, RAKE = style.spec.face.rake;

function renderAt(t) {
  stamp.userData.update(PLAN.poseAt(t), PLAN.inkAt(t));
  prints.userData.update(t);
  rake.intensity = RAKE * (1 - smoothstep(2.3, 3.1, t)); // grazing light on the carved face, beat 1 only
  caption.userData.show(labelAt(t));
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
