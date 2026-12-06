// scene.js — 155-hourglass: "Time you can pour". The plan (flip, sim clock, pit, cone, grains, avalanches), beats,
// camera keys and SCORE live in scene.config.js; the room, the hourglass (dynamic sand lathes, thread, instanced
// grains) and the caption come from the style. Every frame is a pure function of t: renderAt asks the plan for t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/hourglass/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.004, far: 6 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const room = style.props.room();
stage.scene.add(room);
const glass = style.props.hourglass(PLAN);
stage.scene.add(glass);
const caption = style.props.caption();

function renderAt(t) {
  glass.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
