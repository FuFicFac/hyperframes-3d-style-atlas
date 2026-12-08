// scene.js — 173-strip-map: "Straighten the road". The plan (strip-plan.js), beats, camera keys and SCORE live in
// scene.config.js; the desk, rubber map (warped band + far field + wood tufts), landmarks, car, ghost map and caption
// come from the style. Every frame is a pure function of t: the centreline is re-integrated from warpE(t) each frame.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/strip-map/style.js";
import { lineAt, newLine, warpE, carS, farFade, farSink, lift, ghostOn, clampOn } from "./_atlas/styles/strip-map/strip-plan.js";
import { DURATION, CAMERA, SCORE, DUCK, labelAt, GHOST } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 32, near: 0.05, far: 60 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.desk());
const map = style.props.map();
stage.scene.add(map);
const marks = style.props.landmarks();
stage.scene.add(marks);
const car = style.props.car();
stage.scene.add(car);
const clamps = style.props.clamps();
stage.scene.add(clamps);
const ghost = style.props.ghost();
stage.scene.add(ghost);
const caption = style.props.caption();
const LINE = newLine();

function renderAt(t) {
  const line = lineAt(warpE(t), LINE); // fully overwritten from e(t): no state carried between frames
  const lf = lift(t);
  map.userData.update({ line, lift: lf, farA: farFade(t), sink: farSink(t) });
  marks.userData.update({ line, lift: lf, t });
  car.userData.update({ line, lift: lf, s: carS(t), t });
  clamps.userData.update({ line, lift: lf, on: clampOn(t) });
  ghost.userData.update({ on: ghostOn(t), pose: GHOST });
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
