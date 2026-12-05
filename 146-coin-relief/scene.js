// scene.js — 146-coin-relief: "Struck in one blow". The strike plan, beats, camera keys and SCORE live in
// scene.config.js; the room, press, coin, bin, chute, coin field, flash and caption come from the style. Every frame is
// a pure function of t: renderAt asks the plan for the state at t and assigns it.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/coin-relief/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.03, far: 40 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;
const room = P.room(); stage.scene.add(room);
const press = P.press(); stage.scene.add(press);
const coin = P.heroCoin(); stage.scene.add(coin);
const bin = P.bin(); stage.scene.add(bin);
const chute = P.chute(); stage.scene.add(chute);
const field = P.coinField(PLAN, chute); stage.scene.add(field);
const flash = P.flash(); stage.scene.add(flash);
const caption = P.caption();

function renderAt(t) {
  const die = PLAN.dieAt(t);
  press.userData.set({ drop: die.drop, tilt: die.tilt, spin: die.spin, lift: PLAN.lowerDieAt(t) });
  coin.userData.set(PLAN.heroAt(t));
  field.userData.update(t);
  caption.userData.show(labelAt(t));
  rig.update(t);
  const [sx, sy] = PLAN.shakeAt(t); // assigned from t after the rig pose, never accumulated
  if (sx || sy) { stage.camera.position.x += sx; stage.camera.position.y += sy; }
  stage.camera.updateMatrixWorld();
  flash.userData.set(PLAN.flashAt(t), stage.camera);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
