// scene.js — 200-cloisonne: "Wire, enamel, fire". The plan (wires, cell raster, fill windows, firing front, polishing
// stone, glints), beats, camera keys and SCORE live in scene.config.js; the bench, the medallion and the caption come
// from the style. Every frame is a pure function of t: renderAt asks the plan for every value at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/cloisonne/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.05, far: 40 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
stage.scene.add(style.props.props());
const medallion = style.props.medallion(PLAN);
stage.scene.add(medallion);
const caption = style.props.caption();

function renderAt(t) {
  rig.update(t);
  medallion.userData.update(t);
  style.studio.set({ rotation: t < 12 ? 0 : -0.35 * Math.sin(((t - 12) / 3) * Math.PI * 0.5) });
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
