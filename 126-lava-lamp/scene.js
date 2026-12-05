// scene.js — 126-lava-lamp: "Heat makes it rise". The plan (switch, warmth, domes, necks, pinch-offs, blobs, merge),
// beats, camera keys and SCORE live in scene.config.js; the room, the lamp (ray-marched wax inside the glass shader)
// and the caption come from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/lava-lamp/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.05, far: 30 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const room = style.props.room();
stage.scene.add(room);
const lamp = style.props.lavaLamp(PLAN);
stage.scene.add(lamp);
const caption = style.props.caption();

function renderAt(t) {
  const { bulb, warm } = lamp.userData.update(t);
  room.userData.setGlow(bulb * (0.3 + 0.7 * warm));
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
