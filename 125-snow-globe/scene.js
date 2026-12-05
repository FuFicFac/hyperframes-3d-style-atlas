// scene.js — 125-snow-globe: "Shake, then wait". The plan (flake rest spots, settle times, swirl paths, tip, haze,
// caps, lamp), beats, camera keys and SCORE live in scene.config.js; the room, globe, glass and caption come from the
// style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/snow-globe/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt, heroOn } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.05, far: 60 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
style.props.room();
const globe = style.props.globe(PLAN);
const caption = style.props.caption();

function renderAt(t) {
  rig.update(t);
  globe.update(t, { heroOn: heroOn(t), heroGrow: 2.0 });
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  style.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
