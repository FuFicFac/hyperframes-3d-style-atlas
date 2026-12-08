// scene.js — 178-flow-line: "Whoever is upstream decides". The plan (river-plan.js: terrain, river path, flow budget,
// dams, markers, borders, names), beats, camera keys and SCORE live in scene.config.js; every prop comes from the
// style. Every frame is a pure function of t: the ribbon and terrain shaders evaluate the flow budget from uniforms
// set from t, markers and dams read closed-form pose functions of t, the caption rolls by t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/flow-line/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, LABELS, LABEL_ROLL } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.3, far: 90 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;

const map = P.terrain(PLAN);
const river = P.river(PLAN);
const markers = P.markers(PLAN);
const dams = P.dams(PLAN);
P.borders(PLAN);
const names = P.names(PLAN);
const ring = P.deltaRing(PLAN);
const caption = P.caption();

function renderAt(t) {
  map.update(t);
  river.update(t);
  markers.update(t);
  dams.update(t);
  names.update(t);
  ring.update(t);
  caption.show(LABELS, t, LABEL_ROLL);
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
