// scene.js — 192-bauhaus: "Circle, square, triangle". The plan (keyframe table, solved stack, ring rocking, closed-form
// camera with its dolly zoom), beats and SCORE live in scene.config.js; the studio, the solids and the caption come from
// the style. Every frame is a pure function of t: renderAt asks the plan for every pose and the camera at t.
import { createStage } from "./_atlas/kit/core.js";
import { createStyle } from "./_atlas/styles/bauhaus/style.js";
import { DURATION, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.3, far: 80 });
const style = createStyle(stage);
stage.scene.add(style.props.studio());
const solids = style.props.solids(PLAN);
stage.scene.add(solids);
const caption = style.props.caption();

function renderAt(t) {
  solids.userData.update(t);
  style.helpers.applyCamera(PLAN.camAt(t));
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
