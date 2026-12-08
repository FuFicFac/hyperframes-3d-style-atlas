// scene.js — 171-isochrone: "How far can you get?". The plan (reach-plan.js: road graph, Dijkstra, lots, buildings),
// beats, camera keys and SCORE live in scene.config.js; the town, the pin and the caption come from the style. Every
// frame is a pure function of t: the shaders compare each surface's arrival time (a field baked once at load) with
// tau(t); the buildings' fill heights and the pin's drop are closed forms of t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/isochrone/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, LABELS, LABEL_ROLL, riseAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.3, far: 120 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;

const town = P.town(PLAN);
const pin = P.pin(PLAN);
const caption = P.caption();

function renderAt(t) {
  town.update(t, PLAN.tau(t), riseAt(t));
  pin.update(t);
  caption.show(LABELS, t, LABEL_ROLL);
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
