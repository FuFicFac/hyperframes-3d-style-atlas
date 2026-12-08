// scene.js — 168-trail-profile: "The climb, laid bare". The plan (terrain, trail, curtain columns, camera, times)
// lives in terrain-plan.js; beats, captions and SCORE in scene.config.js; the table, model, trail, cairns, pin,
// curtain, chart rail and caption come from the style. Every frame is a pure function of t: renderAt asks each prop
// for its state at t and points the camera with the planner's camAt(t).
import { createStage } from "./_atlas/kit/core.js";
import { createStyle } from "./_atlas/styles/trail-profile/style.js";
import { DURATION, SCORE, DUCK, labelAt, PLAN_HASH_NOW } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.05, far: 60 });
const style = createStyle(stage);
if (style.fingerprint !== PLAN_HASH_NOW) throw new Error(`168-trail-profile: page plan ${style.fingerprint} != config ${PLAN_HASH_NOW}`);
const P = style.props;
stage.scene.add(P.table());
const model = P.model();
stage.scene.add(model);
const trail = P.trail();
stage.scene.add(trail);
const cairns = P.cairns();
stage.scene.add(cairns);
const pin = P.pin();
stage.scene.add(pin);
const curtain = P.curtain();
stage.scene.add(curtain);
const rail = P.chartRail();
stage.scene.add(rail);
const caption = P.caption();

function renderAt(t) {
  model.userData.update(t);
  trail.userData.update(t);
  cairns.userData.update(t);
  pin.userData.update(t);
  curtain.userData.update(t);
  rail.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  style.aim(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
