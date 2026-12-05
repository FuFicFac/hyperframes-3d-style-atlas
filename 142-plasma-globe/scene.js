// scene.js — 142-plasma-globe: "Lightning you can touch". The plan (core switch-on, streamer births, wander, forks,
// probe approach / touch / slide / lift / leave and the split rule), beats, camera keys and SCORE live in
// scene.config.js; the room, the globe (streamers drawn inside the glass shader), the probes and the caption come from
// the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/plasma-globe/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.05, far: 20 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const room = style.props.room();
stage.scene.add(room);
const globe = style.props.plasmaGlobe(PLAN);
stage.scene.add(globe);
const caption = style.props.caption();

function renderAt(t) {
  const { lit } = globe.userData.update(t);
  room.userData.setGlow(lit);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
