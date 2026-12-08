// scene.js — 176-relief-atlas: "One line, two sides". The plan (island, relief, border, sides, camera, times) lives
// in atlas-plan.js; beats, captions and SCORE in scene.config.js; the map, border, beads, labels and caption come from
// the style. Every frame is a pure function of t: renderAt asks each prop for its state at t, swings the sun, and
// points the camera with the planner's camAt(t).
import { createStage } from "./_atlas/kit/core.js";
import { createStyle } from "./_atlas/styles/relief-atlas/style.js";
import { DURATION, SCORE, DUCK, labelAt, PLAN_HASH_NOW } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.1, far: 80 });
const style = createStyle(stage);
if (style.fingerprint !== PLAN_HASH_NOW) throw new Error(`176-relief-atlas: page plan ${style.fingerprint} != config ${PLAN_HASH_NOW}`);
const P = style.props;
const map = P.map();
stage.scene.add(map);
const border = P.border();
stage.scene.add(border);
const beads = P.beads();
stage.scene.add(beads);
const labels = P.labels();
stage.scene.add(labels);
const caption = P.caption();

function renderAt(t) {
  map.userData.update(t);
  border.userData.update(t);
  beads.userData.update(t);
  labels.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  style.sun(t);
  style.aim(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
