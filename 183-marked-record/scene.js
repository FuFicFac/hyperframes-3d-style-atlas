// scene.js — 183-marked-record: "What the record says". The plan (record-plan.js: page layout, highlighter strokes,
// type-on times, sheet poses, ghost country), beats, camera keys and SCORE live in scene.config.js; the sheets, the
// year stamp, the ghost map and the caption come from the style. Every frame is a pure function of t: the sheet poses
// and the lift are closed forms of t, each highlighter stroke is (t - t0) / dur, the typed count is the number of
// planned key times <= t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/marked-record/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, LABELS, stackDimAt, yearLevelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.1, far: 80 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;

const pile = P.pile(PLAN);
const year = P.yearBlock(PLAN, pile.meshes[0]);
const ghost = P.ghost(PLAN);
const caption = P.caption();

function renderAt(t) {
  pile.update(t, { dim: stackDimAt(t) });
  year.update(t, yearLevelAt(t));
  ghost.update(t);
  caption.show(LABELS, t);
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
