// scene.js — 179-contested-hatch: "Claimed by both". The plan (relief, regions, floods, stripes, camera keys, times)
// lives in claim-plan.js; beats, captions and SCORE in scene.config.js; the map, its lines, the angled plates, the tag
// plates and the caption come from the style. Every frame is a pure function of t: renderAt asks each prop for its
// state at t and the camera rig samples the planner's keys.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/contested-hatch/style.js";
import { DURATION, CAMERA, SCORE, DUCK, labelAt, PLAN_HASH_NOW } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.1, far: 40 });
const style = createStyle(stage);
if (style.fingerprint !== PLAN_HASH_NOW) throw new Error(`179-contested-hatch: page plan ${style.fingerprint} != config ${PLAN_HASH_NOW}`);
const P = style.props;
stage.scene.add(P.backdrop());
const map = P.map();
stage.scene.add(map);
const lines = P.lines();
stage.scene.add(lines);
const plates = P.plates();
stage.scene.add(plates);
const legend = P.legend();
const caption = P.caption();
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });

function renderAt(t) {
  map.userData.update(t);
  lines.userData.update(t);
  plates.userData.update(t);
  legend.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
