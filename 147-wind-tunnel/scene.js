// scene.js — 147-wind-tunnel: "Shape decides the drag". The plan (shapes, lines, wake, drag), beats, camera keys and
// SCORE live in scene.config.js; the test sections, plinth and caption come from the style. Every frame is a pure
// function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/wind-tunnel/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, SHOW_STACK, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.2, far: 40 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.plinth());
const tunnels = PLAN.tunnels.map((tu, i) => {
  const g = style.props.tunnel(PLAN, tu.id, { y: tu.y, floor: i === 0 });
  stage.scene.add(g);
  return g;
});
const caption = style.props.caption();
const TAN = Math.tan((30 * Math.PI) / 360);

function renderAt(t) {
  rig.update(t);
  // smoke ribbons keep a fixed width on screen: world width from the camera's distance to the smoke plane
  const mPerPx = (2 * stage.camera.position.z * TAN) / 1080;
  // in the stacked wide the lines sit ~11 px apart: thinner ribbons (>= 4.5 px) and softer dashes keep it from hatching
  const SMK = style.spec.smoke, gapPx = 0.046 / mPerPx;
  const w = Math.min(SMK.widthPx, Math.max(4.5, 0.45 * gapPx)) * mPerPx;
  const wide = Math.min(1, Math.max(0, (mPerPx * 1080 - 1.6) / 3.0));
  const dashBase = SMK.base + 0.3 * wide;
  tunnels.forEach((g, i) => {
    const show = i === 0 || t >= SHOW_STACK;
    g.visible = show;
    if (show) g.userData.update(t, w, dashBase);
  });
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
