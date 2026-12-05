// scene.js — 138-ticker-tape: "News by the inch". The plan (tape speed, letters, stamp times, wheel steps, pulses, the
// heap), beats, camera keys and SCORE live in scene.config.js; the desk, the machine, the reel, the reading bar, the
// basket, the wire, the tape and the caption come from the style. Every frame is a pure function of t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/ticker-tape/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.03, far: 20 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;
const room = P.room();
const machine = P.machine(PLAN);
const reel = P.reel(PLAN);
const bar = P.readingBar(PLAN);
const basket = P.basket();
const wire = P.signalWire(PLAN);
const tape = P.tapeRun(PLAN);
stage.scene.add(room, machine, reel, bar, basket, wire, tape);
const caption = P.caption();

function renderAt(t) {
  machine.userData.update(t);
  reel.userData.update(t);
  bar.userData.update(t);
  wire.userData.update(t);
  tape.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (sliding between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
