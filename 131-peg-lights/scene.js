// scene.js — 131-peg-lights: "One peg at a time". The plan (picture, insertion order, flights, pushes, lights), beats,
// camera keys and SCORE live in scene.config.js; the room, the lightbox + pegboard and the caption come from the style.
// Every frame is a pure function of t: renderAt asks the plan for every peg's state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { clamp, ease } from "./_atlas/kit/time.js";
import { createStyle } from "./_atlas/styles/peg-lights/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.01, far: 10 });
const style = createStyle(stage);
const S = style.spec;
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const room = style.props.room();
stage.scene.add(room);
const board = style.props.pegBoard(PLAN);
stage.scene.add(board);
const caption = style.props.caption();
const bloom0 = S.post.bloom.strength;

function renderAt(t) {
  const dark = ease.inOutSine(clamp((t - S.dark.t0) / (S.dark.t1 - S.dark.t0)));
  const k = board.userData.update(t, dark);
  room.userData.setLevel(k);
  style.post?.set({ bloom: { strength: bloom0 + (S.dark.bloom - bloom0) * dark } });
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
