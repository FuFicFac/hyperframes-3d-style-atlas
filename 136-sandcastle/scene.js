// scene.js — 136-sandcastle: "Just add water". The plan (heap collapse, pour, tool poses, castle, tide), beats, camera
// keys and SCORE live in scene.config.js; the beach, the moulded pieces, the tools, the caption and the macro inset come
// from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/sandcastle/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt, INSET_ANCHOR } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.05, far: 40 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const beach = style.props.beach(PLAN);
const castle = style.props.castle(PLAN);
const bucket = style.props.bucket();
const spade = style.props.spade();
const bits = style.props.particles(PLAN);
stage.scene.add(beach, castle, bucket, spade, bits);
const inset = style.props.inset(INSET_ANCHOR);
const caption = style.props.caption();

function renderAt(t) {
  const st = beach.userData.update(t);
  castle.userData.update(t, st);
  bucket.userData.set(PLAN.bucketAt(t));
  spade.userData.set(PLAN.spadeAt(t));
  bits.userData.update(t);
  inset.userData.show(PLAN.insetAt(t));
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
