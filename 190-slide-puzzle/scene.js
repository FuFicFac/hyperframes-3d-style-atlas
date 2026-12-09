// scene.js — 190-slide-puzzle: "One gap moves everything". The plan (scramble, staged IDA* solve, timed groups,
// outlines, trail, locks, sweep), beats, camera keys and SCORE live in scene.config.js; the desk, the tray, the tiles,
// the trail and the caption come from the style. Every frame is a pure function of t: renderAt asks the plan for the
// state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/slide-puzzle/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.05, far: 20 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
stage.scene.add(style.props.tray());
const tiles = style.props.tiles(PLAN);
stage.scene.add(tiles);
const trail = style.props.trail(PLAN);
stage.scene.add(trail);
const caption = style.props.caption();

function renderAt(t) {
  tiles.userData.update(t);
  trail.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
