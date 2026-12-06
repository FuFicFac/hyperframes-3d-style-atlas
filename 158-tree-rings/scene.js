// scene.js — 158-tree-rings: "One ring for every year". The growth plan (dendro.js), beats, camera keys and SCORE live
// in scene.config.js; the bench, the slice (sawn-face + bark-wall shaders), pins, rain gauges and caption come from
// the style. Every frame is a pure function of t: renderAt asks the plan for years(t) and the choreography helpers.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/tree-rings/style.js";
import { RUN } from "./_atlas/styles/tree-rings/dendro.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt, fireAt, pinsAt, vialsAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.004, far: 30 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.bench());
const slice = style.props.slice();
stage.scene.add(slice);
const pins = [style.props.pin({ flag: true }), style.props.pin(), style.props.pin(), style.props.pin()];
pins.forEach((p) => stage.scene.add(p));
const gauges = style.props.rainGauges(RUN);
stage.scene.add(gauges);
const caption = style.props.caption();
const PIN_H = style.spec.pins.h, HEAD = style.spec.pins.head;

function renderAt(t) {
  const P = pinsAt(t);
  P.forEach((p, i) => pins[i].userData.set(p));
  const fx = fireAt(t);
  // face-shadow slots: decade pins 0..2, counter pin 3 (height and head radius scaled with the pin)
  const shadowPins = [P[1], P[2], P[3], P[0]].map((p) => (p.scale > 1e-3 ? [p.x, p.z, PIN_H * p.scale, HEAD * p.scale] : [0, 0, 0, 0]));
  slice.userData.update({ years: PLAN.yearsAt(t), glow: fx.glow, char: fx.char, t, pins: shadowPins });
  gauges.userData.set(vialsAt(t));
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
