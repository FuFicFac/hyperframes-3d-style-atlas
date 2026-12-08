// scene.config.js — 183-marked-record: "What the record says" (style "marked-record"). Plain data + the style's pure
// planner. No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan (record-plan.js) is the single source of truth: the page layout, the highlighter's two strokes and their
// times, the type-on times of the year and the phrase, the sheet poses, the camera targets (page points replayed
// through the same transforms Three uses), the framing gate and every sound cue.
import { STYLE_SPEC as S } from "./_atlas/styles/marked-record/spec.js";
import { createPlan, pageToLocal, compose, chainT, applyT } from "./_atlas/styles/marked-record/record-plan.js";
import { framingReport, pxRect, projectPoint } from "./_atlas/kit/framing.js";
import { ease } from "./_atlas/kit/time.js";

export const ID = "183-marked-record";
export const STYLE = "marked-record";
export const TITLE = "What the record says";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 183, labels word for word)
export const BEATS = [
  { id: "filed", t: 0.0, dur: 3.0, label: "A report, filed and dark" },
  { id: "push", t: 3.0, dur: 3.0, label: "Push in on one page" },
  { id: "mark", t: 6.0, dur: 3.0, label: "Highlight the key line" },
  { id: "stamp", t: 9.0, dur: 3.0, label: "Stamp the year it was said" },
  { id: "record", t: 12.0, dur: 3.0, label: "The record, on the record" },
];
const Bt = Object.fromEntries(BEATS.map((b) => [b.id, b]));
export const LABELS = BEATS.map((b) => ({ text: b.label, on: b.t }));
for (const b of BEATS) if (b.label.length > 26) throw new Error(`label too long: ${b.label}`);

// ---------------------------------------------------------------- the one plan
export const PLAN = createPlan(S.plan);
// Node (sound, camera gate) and Chrome (picture) each build the plan from integer tables and plain arithmetic;
// RUN_HASH was recorded from this code in Node and is confirmed in the page (window.__recordHash).
export const RUN_HASH = "beafd3ba";
if (typeof globalThis.window !== "undefined") globalThis.window.__recordHash = PLAN.hash;
if (PLAN.hash !== RUN_HASH && !globalThis.process?.env?.REC_RECORD) {
  throw new Error(`183-marked-record: plan hash ${PLAN.hash} != recorded ${RUN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
if (PLAN.wipe[0].t0 < Bt.mark.t || PLAN.L.year.bar[0] < Bt.stamp.t || PLAN.L.lift.at < Bt.push.t) throw new Error("183: a reveal runs ahead of its beat");

// ---------------------------------------------------------------- choreography (pure functions of t)
const cl = (x) => Math.min(1, Math.max(0, x));
const sm = (a, b, t) => { const u = cl((t - a) / (b - a)); return u * u * (3 - 2 * u); };
/** "dim, don't remove": the sheets behind step back when the page lifts, and again for the final pull back */
export const stackDimAt = (t) => 1 - (1 - 0.74) * sm(3.2, 4.8, t) - (0.74 - S.dim.stack) * sm(12.0, 13.2, t);
export const yearLevelAt = (t) => 1 - (1 - S.dim.year) * sm(12.6, 13.8, t);

// ---------------------------------------------------------------- world transforms (the same ones Three applies)
const Q = S.pile, PP = PLAN.P;
export const PILE_T = compose([0, Q.y, 0], [-Math.PI / 2 + Q.tilt, 0, Q.spin]);
const sheetT = (k, t) => { const ps = PLAN.sheetPose(k, t); return chainT(PILE_T, compose(ps.pos, ps.rot)); };
/** world point of a page point (page metres: x right, y down from the top-left) on sheet k at time t */
export const pageWorld = (k, t, x, y, z = 0) => applyT(sheetT(k, t), pageToLocal(PP, x, y, z));
const sub = (a, b) => a.map((v, i) => v - b[i]);
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
/** unit normal of sheet k's face at time t */
const faceNormal = (k, t) => norm(sub(pageWorld(k, t, 1, 1, 1), pageWorld(k, t, 1, 1, 0)));

// key places on the key sheet (page metres)
const KL = PLAN.wipe;
export const KEY_CENTER = [(KL[0].x0 + KL[0].x1 + KL[1].x0 + KL[1].x1) / 4 - 0.1, (KL[0].y0 + KL[1].y1) / 2];
const YB = S.yearBlock;
// the year card (page metres; its height is laid out by the style from the caps, estimated here for the gate)
const CARD = { x0: PP.w + YB.x, x1: PP.w + YB.x + YB.card.w + 0.05, h: 0.66 };
CARD.y0 = PLAN.page.keyLines[0].base - PP.cap - YB.above;
CARD.y1 = CARD.y0 + CARD.h;

// ---------------------------------------------------------------- camera (keys from page points)
const FOV = S.camera.fov;
const r4 = (v) => Math.round(v * 1e4) / 1e4;
/**
 * a camera key looking at `target` from direction `dir` (unit, target -> camera), turned by yaw / pitch (rad), rolled
 * so the page's text baselines lean by only (1 - level) of what they would (level 1 = baselines horizontal on screen)
 */
function look(t, target, dir, dist, { yaw = 0, pitch = 0, level = 1, ease: e = "inOutSine" } = {}) {
  const az = Math.atan2(dir[0], dir[2]) + yaw;
  const el = Math.asin(Math.max(-1, Math.min(1, dir[1]))) + pitch;
  const pos = [target[0] + dist * Math.sin(az) * Math.cos(el), target[1] + dist * Math.sin(el), target[2] + dist * Math.cos(az) * Math.cos(el)];
  const cam = { pos, target, fov: FOV, roll: 0 };
  const yRef = KEY_CENTER[1];
  const a = projectPoint(cam, pageWorld(0, t, PP.left, yRef)), b = projectPoint(cam, pageWorld(0, t, PP.w - PP.right, yRef));
  const ang = Math.atan2((b[1] - a[1]) * 9, (b[0] - a[0]) * 16);
  return { t, pos: pos.map(r4), target: target.map(r4), fov: FOV, roll: r4(ang * level), ease: e };
}
const pileN = norm(applyT({ R: PILE_T.R, p: [0, 0, 0] }, [0, 0, 1]));
const at = (t, x, y) => pageWorld(0, t, x, y);
export const CAMERA = [
  look(0, at(0, PP.w * 0.56, PP.h * 0.53), pileN, 5.95, { yaw: 0.3, pitch: -0.36, level: 0.75 }),
  look(3.0, at(3.0, PP.w * 0.54, PP.h * 0.5), pileN, 5.55, { yaw: 0.26, pitch: -0.34, level: 0.75, ease: "linear" }),
  look(5.9, at(5.9, PP.w * 0.5, 1.12), faceNormal(0, 5.9), 3.75, { yaw: 0.14, pitch: -0.1, level: 0.95 }),
  look(7.5, at(7.5, KEY_CENTER[0], KEY_CENTER[1] + 0.03), faceNormal(0, 7.5), 2.5, { yaw: 0.06, pitch: -0.05, level: 1 }),
  look(9.15, at(9.15, (PP.left + CARD.x1) / 2 + 0.02, (CARD.y0 + CARD.y1) / 2 + 0.06), faceNormal(0, 9.15), 3.55, { yaw: -0.02, pitch: -0.06, level: 1 }),
  look(11.9, at(11.9, (PP.left + CARD.x1) / 2 + 0.0, (CARD.y0 + CARD.y1) / 2 + 0.05), faceNormal(0, 11.9), 3.5, { yaw: -0.05, pitch: -0.07, level: 1 }),
  look(DURATION, at(DURATION, PP.w * 0.82, PP.h * 0.53), faceNormal(0, DURATION), 5.85, { yaw: 0.16, pitch: -0.2, level: 0.85 }),
];

// ---------------------------------------------------------------- framing gate (replays the rig exactly)
const CAPR = pxRect(S.caption.x - 14, S.caption.y - 14, S.caption.w + 28, S.caption.h + 28);
const BADGE = pxRect(0, 0, 150, 120);
const keyPts = (t) => KL.flatMap((w) => [at(t, w.x0, w.y0), at(t, w.x1, w.y0), at(t, w.x0, w.y1), at(t, w.x1, w.y1)]);
const headPts = (t) => [at(t, PP.left, S.plan.heading.base - S.plan.heading.cap), at(t, PP.left + S.plan.heading.maxW, S.plan.heading.base)];
const pagePts = (t) => [at(t, 0, 0), at(t, PP.w, 0), at(t, 0, PP.h * 0.72), at(t, PP.w, PP.h * 0.72)];   // top of the sheet down past the sentence
const cardPts = (t) => [pageWorld(0, t, CARD.x0, CARD.y0, YB.z), pageWorld(0, t, CARD.x1, CARD.y0, YB.z), pageWorld(0, t, CARD.x0, CARD.y1, YB.z), pageWorld(0, t, CARD.x1, CARD.y1, YB.z)];
const gate = (t) => {
  const out = [];
  if (t < 3.6) out.push({ id: "page", pts: pagePts(t), keepOut: false });     // the top sheet (its lower edge may crop) in the opening
  if (t >= 4.4 && t < 6.3) out.push({ id: "heading", pts: headPts(t) });
  if (t >= 5.0) out.push({ id: "key", pts: keyPts(t) });
  if (t >= 9.05) out.push({ id: "card", pts: cardPts(t) });
  return out;
};
export const FRAMING = framingReport(gate, CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov: FOV, window: { x0: -0.96, x1: 0.96, y0: -0.97, y1: 0.97 },
  keepOut: [{ id: "badge", ...BADGE }, { id: "caption", ...CAPR }],
});
// the gate fails the build in Node (render-sfx / export-spec run this file); the page itself never throws on it
if (!FRAMING.ok && typeof globalThis.window === "undefined" && !globalThis.process?.env?.REC_NOGATE) {
  throw new Error(`183-marked-record framing: ${JSON.stringify({ spans: FRAMING.spans.slice(0, 8), worst: FRAMING.worst })}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan's event list
const SND = S.sound;
const keyHash = (i, part) => (((i + 1) * 2654435761 + (part === "year" ? 97 : 0)) >>> 0) / 4294967296;
const cues = PLAN.events.flatMap((e, k) => {
  switch (e.kind) {
    case "rustle": return [{ t: e.t, type: "rustle", dur: 1.6, density: 0.22, gain: 0.12, pitch: 0.8, seed: 20 + k }];
    case "slide": return [
      { t: e.t, type: "paper", dur: e.dur, density: 0.5, gain: SND.slide.gain, pitch: 0.9, seed: 30 + k },
      { t: e.t + 0.05, type: "whoosh", dir: "in", dur: 1.4, pitch: 0.7, gain: 0.12, seed: 31 + k },
    ];
    case "marker": return [
      { t: e.t, type: "penScratch", dur: e.dur, speed: SND.marker.speed, pitch: SND.marker.pitch, gain: SND.marker.gain, pan: e.line ? -0.15 : 0.15, seed: 40 + k },
      { t: e.t, type: "tick", gain: 0.12, pitch: 0.6, seed: 41 + k },
    ];
    case "card": return [{ t: e.t, type: "paper", dur: 0.3, density: 0.6, gain: 0.22, pitch: 1.3, seed: 45 + k }, { t: e.t + 0.02, type: "thud", dur: 0.2, gain: 0.12, pitch: 1.6, seed: 46 + k }];
    case "bar": return [{ t: e.t, type: "whoosh", dir: "in", dur: 0.5, pitch: 1.4, gain: 0.12, seed: 50 + k }];
    case "key": {
      const h = keyHash(e.i, e.part);
      return [{ t: +e.t.toFixed(4), type: "clack", gain: SND.key.gain * (0.85 + 0.3 * h), pitch: (e.part === "year" ? 0.85 : 1.0) * (0.92 + 0.16 * h), pan: 0.3, seed: 100 + k }];
    }
    default: return [];
  }
});
export const SCORE = [
  // low room tone: a dark pad under everything
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: [0, 7, 12], attack: 1.0, release: 2.0, brightness: SND.bed.brightness, seed: 3 },
  ...cues,
  // the SAMPLE tag lands once the year is typed
  { t: +(PLAN.yearType.end + 0.05).toFixed(4), type: "click", gain: 0.18, pitch: 0.8, seed: 70 },
  // beat 5: the pull back and a low final note
  { t: Bt.record.t, type: "whoosh", dir: "out", dur: 1.8, pitch: 0.5, gain: 0.14, seed: 80 },
  { t: Bt.record.t + 0.1, type: "marimba", hz: SND.final.hz, decay: 1.1, dur: 2.6, mallet: 0.3, gain: SND.final.gain, seed: 81 },
  { t: Bt.record.t + 0.1, type: "pluck", hz: SND.final.hz / 2, decay: 2.2, dur: 2.8, bright: 0.25, gain: 0.7, seed: 82 },
].sort((a, b) => a.t - b.t);
export const DUCK = [];

export const NOTES_INFO = {
  mechanism: "record-plan.js: seeded typewriter layout (34 cols x 20 rows, greek words as column spans, lead words searched so the sentence wraps after 'WILL'); highlighter = one rectangle per line at one even speed; type-on via choreo.typePlan (18 cps, seeded jitter); sheet poses and lift as closed forms of t; ghost country = seeded harmonic outline.",
  hash: PLAN.hash,
  wipe: PLAN.wipe.map((w) => [w.text, +w.t0.toFixed(3), +w.t1.toFixed(3)]),
  typing: [+PLAN.yearType.times[0].toFixed(3), +PLAN.typingEnd.toFixed(3)],
  framing: FRAMING.ok ? `ok (worst ${FRAMING.worst?.ndc} at ${FRAMING.worst?.t}s, ${FRAMING.worst?.id})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 4))}`,
};
