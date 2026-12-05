// scene.js — 141-sky-lanterns: "Warm air wants up". The plan (flame, inflate, warmth, cutaway, tugs, lift-off, ascent,
// wind drift, the crowd), beats, camera keys and SCORE live in scene.config.js; the sky, lake, jetty, lanterns, arrows
// and caption come from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/sky-lanterns/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 36, near: 0.05, far: 2000 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;

stage.scene.add(P.sky());
const world = P.lakeWorld(); stage.scene.add(world);
const jetty = P.jetty(); stage.scene.add(jetty); stage.scene.add(P.mirrorOf(jetty));
const hero = P.lantern(PLAN); stage.scene.add(hero);
// the hero's reflection: a y-flipped clone whose parts copy the hero's local transforms every frame
const heroMirror = P.mirrorOf(hero); stage.scene.add(heroMirror);
const pairs = [];
{
  const a = [], b = [];
  hero.traverse((o) => { if (!o.isLight) a.push(o); });
  heroMirror.children[0].traverse((o) => b.push(o));
  a.forEach((o, i) => pairs.push([o, b[i]]));
  // reflected glows draw before the water so the lake tints them
  heroMirror.traverse((o) => { if (o.material?.transparent) o.renderOrder = 1; });
}
const crowd = P.crowd(PLAN); stage.scene.add(crowd);
const arrows = P.arrows(); stage.scene.add(arrows);
const caption = P.caption();

function renderAt(t) {
  rig.update(t);
  world.userData.update(t);
  const s = hero.userData.update(t, stage.camera);
  for (const [a, b] of pairs) { b.position.copy(a.position); b.quaternion.copy(a.quaternion); b.scale.copy(a.scale); b.visible = a.visible; }
  crowd.userData.update(t);
  arrows.userData.update(t, PLAN.arrowsAt(t), s.pose.p, PLAN.lantern.H * s.hs, stage.camera);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
