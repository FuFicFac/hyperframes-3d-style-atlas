// scene.js — 188-ant-farm: "Dig once, follow forever". The dig plan, beats, camera keys, road glow and SCORE live in
// scene.config.js; the room, the habitat (frame, glass, carved sand face, mound strip) and the colony (ants, carried
// grains, seeds) come from the style. Every frame is a pure function of t: renderAt asks the plan for t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/ant-farm/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt, roadAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.01, far: 6 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
const habitat = style.props.habitat(PLAN);
stage.scene.add(habitat);
const colony = style.props.colony(PLAN);
stage.scene.add(colony);
const caption = style.props.caption();

function renderAt(t) {
  rig.update(t);
  const road = roadAt(t);
  habitat.userData.update(t, { camX: stage.camera.position.x, road: road.level, roadFront: road.front });
  colony.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling at beat starts)
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
