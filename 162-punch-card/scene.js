// scene.js — 162-punch-card: "Holes that give orders". The plan (card steps, needle carriage, griffe, rows woven),
// beats, camera keys and SCORE live in scene.config.js; the bench, chain, reader head, strip and caption come from the
// style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/punch-card/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.2, far: 160 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.set());
const chain = style.props.chain(PLAN);
const head = style.props.head(PLAN);
const cloth = style.props.cloth(PLAN);
stage.scene.add(chain, head, cloth);
const caption = style.props.caption();

function renderAt(t) {
  chain.userData.update(t);
  head.userData.update(t);
  cloth.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
