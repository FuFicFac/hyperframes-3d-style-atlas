// scene.js — 132-bioluminescence: "Light only when touched". The plan (waves, pebble, school, boat, plankton, cues,
// camera) lives in scene.config.js; the cove, glow stamps, sparkles, macro world and caption come from the style.
// Every frame is a pure function of t: stamps and sparkles carry their birth times, the shaders compute the ages.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/bioluminescence/style.js";
import { DURATION, CAMERA, SCORE, DUCK, WAVES, SHORE, SKIP, SCHOOL, BOAT, PLANKTON, labelAt, shotAt, shoreGlowAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 50, near: 0.1, far: 3000 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;
const L = style.lights;

const cove = P.cove({ waves: WAVES });
stage.scene.add(cove);
const shoreGlow = P.glowStamps([...SHORE.stamps, ...SKIP.stamps]);
const shoreSparks = P.sparkles([...SHORE.sparkles, ...SKIP.sparkles]);
const schoolGlow = P.glowStamps([...SCHOOL.stamps, ...BOAT.stamps]);
const schoolSparks = P.sparkles([...SCHOOL.sparkles, ...BOAT.sparkles]);
const pebble = P.pebble();
const fish = P.school(SCHOOL.n);
const boat = P.boat({ len: BOAT.len, beam: BOAT.beam });
cove.add(shoreGlow, shoreSparks, schoolGlow, schoolSparks, pebble, fish, boat);
const micro = P.micro({ specks: PLANKTON.specks });
stage.scene.add(micro);
const caption = P.caption();
const HIDDEN = { visible: false, p: [0, -50, 0], spin: 0 };

function renderAt(t) {
  rig.update(t);
  style.helpers.setTime(t, stage.camera.fov);
  const shot = shotAt(t);
  cove.visible = shot !== "micro";
  micro.visible = shot === "micro";
  const onSchool = shot === "school";
  shoreGlow.visible = shoreSparks.visible = !onSchool;
  schoolGlow.visible = schoolSparks.visible = fish.visible = onSchool;
  pebble.userData.set(t >= 3 && t < 6 ? SKIP.pose(t) : HIDDEN);
  const poses = [];
  for (let i = 0; i < SCHOOL.n; i++) poses.push(onSchool ? SCHOOL.pose(i, t) : null);
  fish.userData.set(poses);
  boat.userData.set(BOAT.pose(t), onSchool && t >= BOAT.t0);
  // the moon keys the cove; the glow tints the sand cyan while the shore is lit
  L.glowLight.intensity = shot === "shore" ? Math.min(0.35, 0.3 * shoreGlowAt(t)) : 0;
  caption.userData.show(labelAt(t));
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
