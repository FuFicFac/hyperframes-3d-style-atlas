// scene.js — 167-treasure-map: "X marks the spot". Beats, the plan, camera keys and SCORE live in scene.config.js; the
// table, parchment, trail ink, creek, cards, quill, wax blot and caption come from the style.
// Every frame is a pure function of t: map.update(t) sets every uniform and pose from the plan.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/treasure-map/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, LABELS, camDistAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.02, far: 12 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const map = style.props.treasureMap(PLAN);
const caption = style.props.caption();

/** exactly one label at all times: at each beat the old line rolls up and out while the new one rolls in */
function labelAt(t) {
  let i = 0;
  while (i + 1 < LABELS.length && t >= LABELS[i + 1].on) i++;
  const L = LABELS[i];
  if (i === 0) return ["", L.text, 1];
  return [LABELS[i - 1].text, L.text, Math.min(1, (t - L.on) / L.roll)];
}

function renderAt(t) {
  map.update(t, { camDist: camDistAt(t) });
  caption.userData.show(...labelAt(t));
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
