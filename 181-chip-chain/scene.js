// scene.js — 181-chip-chain: "One product, four places". The plan (chain-plan.js: invented coasts and regions, four
// boxes, chips, rule pieces with time knots), beats, camera keys and SCORE live in scene.config.js; the slab map, the
// hovering layer and the caption come from the style. Every frame is a pure function of t: box fades and strengths,
// chip pops, how much of each rule is drawn and the finale sweep are closed forms of t in the planner.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/chip-chain/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, LABELS, LABEL_ROLL } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.5, far: 200 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;

const slab = P.slab(PLAN);
const layer = P.layer(PLAN);
const caption = P.caption();

function renderAt(t) {
  slab.update(t);
  layer.update(t);
  caption.show(LABELS, t, LABEL_ROLL);
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
