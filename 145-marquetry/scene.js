// scene.js — 145-marquetry: "Painting with wood". The plan (fan, saw, grain, drops, oil), beats, camera keys and SCORE
// live in scene.config.js; the bench, the veneer fan, the saw station, the swatches, the panel and the caption come from
// the style. Every frame is a pure function of t: renderAt asks each prop for its state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/marquetry/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, SPOTS, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.05, far: 40 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;
stage.scene.add(P.bench());
const fan = P.veneerFan(PLAN, SPOTS.fan);
const saw = P.cutStation(PLAN, SPOTS.saw);
const sw = P.swatches(PLAN, SPOTS.swatch);
const panel = P.panel(PLAN);
stage.scene.add(fan, saw, sw, panel);
const caption = P.caption();

function renderAt(t) {
  fan.userData.update(t);
  saw.userData.update(t);
  sw.userData.update(t);
  panel.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
