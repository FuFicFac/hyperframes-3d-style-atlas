// scene.js — 139-holo-foil: "Tilt for treasure". The plan (hero tilt keys, macro cutaway, the fan's flips, the rare
// card's rock), beats, camera keys and SCORE live in scene.config.js; desk, cards (foil shader), cutaway and caption
// come from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/holo-foil/style.js";
import { cardFrame, OPTICS, RARE } from "./_atlas/styles/holo-foil/foil.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, DESIGNS, DECK_AT, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 24, near: 0.05, far: 30 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.desk());
stage.scene.add(style.props.deck({ at: DECK_AT, yaw: 0.14 }));
const hero = style.props.card(DESIGNS.hero, { ppm: 1500 });
stage.scene.add(hero);
const macro = style.props.macroCutaway();
hero.userData.inner.add(macro);
let k = 0;
const fan = [0, 1, 2, 3, 4].map((i) => {
  const c = i === RARE ? style.props.card(DESIGNS.rare, { ppm: 1500 }) : style.props.card(DESIGNS.commons[k++], { ppm: 1000 });
  stage.scene.add(c);
  return c;
});
const caption = style.props.caption();
const L = OPTICS.light;

function renderAt(t) {
  const hp = PLAN.heroPose(t);
  hero.userData.setPose(hp);
  const F = cardFrame(hp);
  const Lc = [0, 1, 2].map((j) => [F.T, F.B, F.N][j].reduce((s, v, i) => s + v * L[i], 0));
  macro.userData.update(PLAN.macro(t), Lc);
  fan.forEach((c, i) => c.userData.setPose(PLAN.fanPose(i, t)));
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  // near plane scales with the shot (the macro sits 0.13 m from the lens, the wides 2-3 m)
  const cam = stage.camera, tg = cam.userData.rigTarget;
  const d = tg ? cam.position.distanceTo(tg) : 2;
  const near = Math.min(0.1, Math.max(0.003, d * 0.04));
  if (cam.near !== near) { cam.near = near; cam.updateProjectionMatrix(); }
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
