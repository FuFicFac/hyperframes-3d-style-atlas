// scene.js — 182-choropleth-ring: "Same map, bigger number". The plan (continent, forty regions, adjacency graph, both
// waves, flip table, ring times, camera keys) lives in spread-plan.js; beats, captions and SCORE in scene.config.js; the
// slab, the tiles, the rings and the caption come from the style. Every frame is a pure function of t: renderAt asks
// each prop for its state at t and the camera rig samples the planner's keys.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/choropleth-ring/style.js";
import { DURATION, CAMERA, SCORE, DUCK, labelAt, PLAN_HASH_NOW } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.2, far: 60 });
const style = createStyle(stage);
if (style.fingerprint !== PLAN_HASH_NOW) throw new Error(`182-choropleth-ring: page plan ${style.fingerprint} != config ${PLAN_HASH_NOW}`);
const P = style.props;
stage.scene.add(P.slab());
const tiles = P.tiles();
stage.scene.add(tiles);
const rings = P.rings();
stage.scene.add(rings);
const caption = P.caption();
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });

function renderAt(t) {
  tiles.userData.update(t);
  rings.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
