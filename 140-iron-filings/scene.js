// scene.js — 140-iron-filings: "See the invisible field". The plan (magnets, cutaways, taps, snap, rods), beats,
// camera keys and SCORE live in scene.config.js; the table, paper, magnets, filings, field lines and caption come from
// the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { smoothstep } from "./_atlas/kit/time.js";
import { createStyle } from "./_atlas/styles/iron-filings/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, LINES, LINES_B, LINES_C, TIMES, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.1, far: 20 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;
stage.scene.add(P.table());
const paper = P.paper();
stage.scene.add(paper);
const magnets = [P.magnet("magnet1"), P.magnet("magnet2")];
for (const m of magnets) stage.scene.add(m);
const filings = P.filings(PLAN);
stage.scene.add(filings);
// traced field lines: beat 3 (one magnet), then fainter for beat 4 (bridge) and beat 5 (wall, held to the end)
const later = style.spec.lines.later;
const lineSets = [[P.fieldLines(LINES), TIMES.lines], [P.fieldLines(LINES_B, { level: later }), TIMES.linesB], [P.fieldLines(LINES_C, { level: later }), TIMES.linesC]];
for (const [m] of lineSets) stage.scene.add(m);
const caption = P.caption();

function renderAt(t) {
  PLAN.magnetsAt(t).forEach((m, i) => magnets[i].userData.setPose(m));
  paper.userData.setClear(PLAN.clearAt(t));
  filings.userData.update(t);
  for (const [m, [l0, l1, l2, l3]] of lineSets) {
    m.userData.setProgress(smoothstep(l0, l1, t));
    m.userData.setLevel(smoothstep(l0 - 0.1, l0 + 0.2, t) * (1 - smoothstep(l2, l3, t)));
  }
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
