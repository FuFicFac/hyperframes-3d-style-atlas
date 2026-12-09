// scene.js — 198-scratchboard: "Scratch light out of black". Beats, plan, camera keys and SCORE live in scene.config.js;
// the table, board, grooves, blade, flakes, lamp and the caption come from the style.
// Every frame is a pure function of t: desk.update(t) sets every uniform and pose from the plan.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { smoothstep } from "./_atlas/kit/time.js";
import { createStyle } from "./_atlas/styles/scratchboard/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, LABELS, BEATS } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 34, near: 0.01, far: 6 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const desk = style.props.scratchDesk(PLAN);
const caption = style.props.caption();
const bloom0 = style.spec.post.bloom.strength, glow = style.spec.post.bloom.glow;
const owlT = BEATS[BEATS.length - 1].t;

/** exactly one label at all times: at each beat change the old line rolls up and out while the new one rolls in */
function labelAt(t) {
  let i = 0;
  while (i + 1 < LABELS.length && t >= LABELS[i + 1].on) i++;
  const L = LABELS[i];
  if (i === 0) return ["", L.text, 1];
  return [LABELS[i - 1].text, L.text, Math.min(1, (t - L.on) / L.roll)];
}

function renderAt(t) {
  desk.update(t);
  caption.userData.show(...labelAt(t));
  // the finished owl glows a little more once the camera opens up (bloom strength from t, never accumulated)
  if (style.post) style.post.set({ bloom: { strength: bloom0 + glow * smoothstep(owlT + 0.4, owlT + 2.0, t) } });
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
