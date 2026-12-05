// scene.js — 133-orrery: "Clockwork solar system". The plan (crank, gear train, arms, laps, alignment), beats, camera
// keys and SCORE live in scene.config.js; the study, the orrery, the inset porthole and the caption come from the
// style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/orrery/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt, focusAt, trailAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 34, near: 0.01, far: 30 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.room());
const orrery = style.props.orrery(PLAN);
stage.scene.add(orrery);
const inset = style.props.inset(stage.scene);
const caption = style.props.caption();

function renderAt(t) {
  const f = focusAt(t);
  orrery.userData.update(t, { focus: f.focus, focusLevel: f.focusLevel, trail: trailAt(t) });
  inset.userData.update(f.inset, f.planet >= 0 ? PLAN.planetPos(f.planet, t) : null, f.planet >= 0 ? PLAN.O.planets[f.planet].r : 0.03);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
