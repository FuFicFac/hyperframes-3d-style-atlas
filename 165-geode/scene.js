// scene.js — 165-geode: "Plain outside, stars inside". The plan (facets.js), beats, camera keys and SCORE live in
// scene.config.js; the bench, stone halves (shell, crack, cut face, hollow, crystals, star glints), chisel, loupe,
// chips, dust, drips and caption come from the style. Every frame is a pure function of t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/geode/style.js";
import { dustPlan } from "./_atlas/styles/geode/facets.js";
import { DURATION, CAMERA, SCORE, DUCK, labelAt, chiselState, stoneState, dripsAt, DRIP_PTS } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.004, far: 20 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.bench());
const stone = style.props.stone();
stage.scene.add(stone);
stone.userData.shadows.forEach((s) => stage.scene.add(s));
const chisel = style.props.chisel();
stage.scene.add(chisel);
const loupe = style.props.loupe();
loupe.position.set(0.19, 0, 0.07); loupe.rotation.y = 0.5;
stage.scene.add(loupe);
stage.scene.add(style.props.chips([[0.12, 0.1, 0.009, 0.3], [0.145, 0.065, 0.006, 1.2], [-0.15, 0.09, 0.008, 2.1], [-0.12, 0.13, 0.005, 0.7], [0.07, 0.15, 0.005, 2.6]]));
const dust = style.props.dust(dustPlan());
stone.add(dust);
const drips = style.props.drips(DRIP_PTS.length);
stage.scene.add(drips);
const caption = style.props.caption();

function renderAt(t) {
  stone.userData.update(stoneState(t));
  chisel.userData.set(chiselState(t));
  dust.userData.update(t);
  drips.userData.set(dripsAt(t));
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
