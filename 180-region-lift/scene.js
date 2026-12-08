// scene.js — 180-region-lift: "Lift it out to look closer". The plan (countries, relief, the chosen piece, rivers, towns,
// names, camera keys, times) lives in lift-plan.js; beats, captions and SCORE in scene.config.js; the slab map, the hole,
// the piece and the caption come from the style. Every frame is a pure function of t: renderAt asks each prop for its
// state at t and the camera rig samples the planner's keys (the plate reads the camera position the rig just set).
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/region-lift/style.js";
import { DURATION, CAMERA, SCORE, DUCK, labelAt, PLAN_HASH_NOW } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.1, far: 60 });
const style = createStyle(stage);
if (style.fingerprint !== PLAN_HASH_NOW) throw new Error(`180-region-lift: page plan ${style.fingerprint} != config ${PLAN_HASH_NOW}`);
const P = style.props;
const map = P.map();
stage.scene.add(map);
const hole = P.hole();
stage.scene.add(hole);
const piece = P.piece();
stage.scene.add(piece);
const caption = P.caption();
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });

function renderAt(t) {
  rig.update(t);
  const c = stage.camera.position;
  map.userData.update(t);
  hole.userData.update(t);
  piece.userData.update(t, [c.x, c.y, c.z]);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
