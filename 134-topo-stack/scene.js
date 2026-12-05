// scene.js — 134-topo-stack: "A hill, sliced flat". The plan (contours, sweep, flatten, laser trace, lift, drops),
// beats, camera keys and SCORE live in scene.config.js / contours.js; the bench, hill, level plane, stack, laser and
// caption come from the style. Every frame is a pure function of t: renderAt asks each prop for its state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/topo-stack/style.js";
import { DURATION, CAMERA, SCORE, DUCK, labelAt, PLAN_HASH_NOW } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.05, far: 40 });
const style = createStyle(stage);
if (style.fingerprint !== PLAN_HASH_NOW) throw new Error(`134-topo-stack: page plan ${style.fingerprint} != config ${PLAN_HASH_NOW}`);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.bench());
const hill = style.props.hill();
stage.scene.add(hill);
const plane = style.props.levelPlane();
stage.scene.add(plane);
const stack = style.props.stack();
stage.scene.add(stack);
const laser = style.props.laser(stack.userData.path);
stage.scene.add(laser);
const caption = style.props.caption();

function renderAt(t) {
  hill.userData.update(t);
  plane.userData.update(t);
  stack.userData.update(t);
  laser.userData.update(t, stack.userData.piece.position.y);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
