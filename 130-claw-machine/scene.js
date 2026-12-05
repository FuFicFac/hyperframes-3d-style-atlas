// scene.js — 130-claw-machine: "So close". The plan (traverse X/Z, drop, close, lift, slip, swing, carry, release,
// fall, pop), beats, camera keys and SCORE live in scene.config.js; the cabinet, pile, claw, gold capsule, caption and
// top-down inset come from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/claw-machine/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 34, near: 0.05, far: 30 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const machine = style.props.clawMachine(PLAN);
stage.scene.add(machine);
const inset = style.props.inset(PLAN);
const caption = style.props.caption();

function renderAt(t) {
  machine.userData.update(t);
  inset.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
