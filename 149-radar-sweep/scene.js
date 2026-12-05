// scene.js — 149-radar-sweep: "Echoes on a clock face". The plan (antenna, pulses, echoes, paints), beats, camera keys
// and SCORE live in scene.config.js; the coast, the station, the traffic, the scope and the caption come from the style.
// Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage, THREE } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/radar-sweep/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt, beamLevel, HIDE_AT, SCOPE_CENTER, PANEL } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 35, near: 0.5, far: 900 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const world = new THREE.Group(); world.name = "coast";
const land = style.props.land();
const sea = style.props.sea(PLAN);
const station = style.props.station(PLAN);
const traffic = style.props.traffic(PLAN);
world.add(sea, land, station, traffic);
stage.scene.add(world);
const scope = style.props.scope(PLAN, { center: SCOPE_CENTER, panel: PANEL });
stage.scene.add(scope);
const caption = style.props.caption();

function renderAt(t) {
  world.visible = t < HIDE_AT;
  sea.userData.update(t, { beamLevel: beamLevel(t) });
  station.userData.update(t);
  traffic.userData.update(t);
  scope.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
