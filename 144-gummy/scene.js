// scene.js — 144-gummy: "Squish and spring back". The plan (pour, breath front, demould, backlight sweep, pokes),
// beats, camera keys and SCORE live in scene.config.js; the marble set, mould, sweets, breath, backlight, stick and
// caption come from the style. Every frame is a pure function of t: each prop asks the plan for its state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/gummy/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.03, far: 20 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;
const set = P.set(); stage.scene.add(set);
const mould = P.mould(PLAN); stage.scene.add(mould);
const sweets = P.sweets(PLAN); stage.scene.add(sweets);
const breath = P.frost(PLAN); stage.scene.add(breath);
const back = P.backlight(PLAN); stage.scene.add(back);
const stick = P.stick(PLAN); stage.scene.add(stick);
const caption = P.caption();

function renderAt(t) {
  rig.update(t);
  style.helpers.setLighting(t, PLAN);
  mould.userData.update(t);
  const backPos = back.userData.update(t, stage.camera);
  sweets.userData.update(t, { backPos });
  breath.userData.update(t, stage.camera);
  stick.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
