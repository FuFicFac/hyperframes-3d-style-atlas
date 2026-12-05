// scene.config.js — 130-claw-machine: "So close" (style "claw-machine").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: servo whirs on every traverse, a clack when the
// prongs open and grip, a rustle as the claw touches the pile, a click + snag when the capsule slips, a creak at every
// turning point of its swing, a thud in the chute, a pop and a win jingle.
// World: cabinet interior x -1..1, z -0.5..0.5, deck y = 0, ceiling y = 1.25, front glass z = 0.52; chute front-left.
import { STYLE_SPEC as S } from "./_atlas/styles/claw-machine/spec.js";
import { createPlan, fingerprint, CAB, CHUTE } from "./_atlas/styles/claw-machine/grab.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "130-claw-machine";
export const STYLE = "claw-machine";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 130: times + labels verbatim)
export const BEATS = [
  { id: "x", t: 0, dur: 3, label: "Line it up left to right" },
  { id: "z", t: 3, dur: 3, label: "Then front to back" },
  { id: "drop", t: 6, dur: 3, label: "Drop, close, and hope" },
  { id: "hold", t: 9, dur: 3, label: "It holds... it holds..." },
  { id: "win", t: 12, dur: 3, label: "Down the chute: a win!" },
];
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below (a quick expo crossing), so the new label is fully in by b.t + LAG.
const ROLL = S.caption.roll, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - ROLL + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - ROLL + LAG)) / ROLL;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (grab.js)
const GX = 0.3, GZ = -0.04, GOLDY = 0.37;
export const PLAN = createPlan({
  seed: 130,
  home: CHUTE.c, target: [GX, GZ], goldY: GOLDY, goldYaw: 0.35,
  restL: 0.135, liftL: 0.135,
  times: {
    x0: 0.2, x1: 2.55, z0: 3.15, z1: 5.25, aim: 5.55, inset0: 3.0, inset1: 6.0,
    open0: 5.75, open1: 6.1, drop0: 6.15, drop1: 7.25, close0: 7.35, close1: 7.95,
    lift0: 9.05, lift1: 10.2, slip0: 9.6, slipMove: 9.7, hang: 9.92,
    carry0: 12.05, carry1: 13.35, rel0: 13.45, detach: 13.55, land: 13.9, pop: 14.1,
  },
  swing: { theta0: -0.85, w: 6.6, zeta: 0.4, claw: 0.16, clawW: 6.5, clawZeta: 2.6, react: 0.12, carryKick: 0.32, creaks: 6 },
  burst: { count: 44, speed: [0.5, 1.2], spread: 1.5, up: [0.9, 1.75], g: 2.5, life: 1.7 },
});
const T = PLAN.T;
// The plan runs in Node (sound) and in the page (picture). Recorded from this code in Node; the page and Node both
// recompute it and throw on any mismatch (CLAW_RECORD=1 to re-record after a deliberate plan change).
export const PLAN_HASH = "fdf4fcef";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__clawHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.CLAW_RECORD) {
  throw new Error(`130-claw-machine: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const shot = (sub, o) => { const s = fitShot(sub, { fov, ...o }); return { pos: s.pos, target: s.target, fov }; };
const C = S.caption;
const CAPWIN = { x0: -0.9, x1: 0.9, y0: -0.5, y1: 0.9 };
const box = (x0, y0, z0, x1, y1, z1) => ({ box: [[x0, y0, z0], [x1, y1, z1]] });
const fw = S.cabinet.frameW;
// beat 1: the left two thirds, then the right two thirds (the claw crosses, its shadow on the pile)
const B1A = shot(box(-0.98, 0.1, 0.0, 0.42, 1.2, 0.0), { azimuth: 0.1, elevation: 0.16, fill: 1.0 });
const B1B = shot(box(-0.42, 0.1, 0.0, 0.98, 1.2, 0.0), { azimuth: -0.08, elevation: 0.16, fill: 1.0 });
// beat 2: from higher up so depth reads as up/down the frame; the inset sits top right
const B2 = shot(box(-0.35, 0.2, -0.5, 0.95, 1.0, 0.45), { azimuth: -0.12, elevation: 0.5, fill: 1.0, window: { x0: -0.9, x1: 0.92, y0: -0.75, y1: 0.92 } });
// beat 3: push in on the claw over the gold capsule, then tighter on the grip
const B3A = shot(box(GX - 0.32, 0.26, GZ, GX + 0.32, 1.02, GZ), { azimuth: 0.0, elevation: 0.2, fill: 1.0, window: CAPWIN });
const B3B = shot(box(GX - 0.27, 0.27, GZ, GX + 0.27, 0.86, GZ), { azimuth: -0.12, elevation: 0.14, fill: 1.0, window: CAPWIN });
// beat 4: follow the lift; the hanging capsule swings in frame
const B4 = shot(box(GX - 0.24, 0.4, GZ, GX + 0.34, 1.07, GZ), { azimuth: -0.06, elevation: 0.08, fill: 1.0, window: CAPWIN });
// beat 5: the hero wide — the glass opening fills the WIDTH (frame posts at the edges), chute bottom-left
const WIDE = shot(box(CAB.x0 - fw * 0.55, 0.06, CAB.glassZ, CAB.x1 + fw * 0.55, 1.2, CAB.glassZ), { azimuth: 0, elevation: 0.1, fill: 1.0, window: { x0: -1, x1: 1, y0: -1, y1: 1 } });
// the pop: ease in toward the chute (the cabinet still fills the frame, chute + burst large, left of the caption)
const POP = shot(box(CAB.x0 - 0.04, 0.04, CAB.glassZ, 0.66, 0.99, CAB.glassZ), { azimuth: 0.0, elevation: 0.12, fill: 1.0, window: { x0: -1, x1: 1, y0: -1, y1: 1 } });
export const SHOTS = { B1A, B1B, B2, B3A, B3B, B4, WIDE, POP };
export const CAMERA = [
  { t: 0, ...B1A },
  { t: 2.9, ...B1B, ease: "inOutSine" },
  { t: 3.7, ...B2, ease: "inOutCubic" },
  { t: 5.5, ...B2 },
  { t: 6.5, ...B3A, ease: "inOutCubic" },
  { t: 7.2, ...B3A },
  { t: 8.0, ...B3B, ease: "inOutSine" },
  { t: 9.1, ...B3B },
  { t: 10.6, ...B4, ease: "inOutSine" },
  { t: 12.05, ...B4 },
  { t: 13.4, ...WIDE, ease: "inOutCubic" },
  { t: 13.85, ...WIDE },
  { t: DURATION, ...POP, ease: "inOutSine" },
];

// ---------------------------------------------------------------- framing check (camera replay; kit/framing.js)
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 12);
const IN = S.inset;
const KEEPOUT = [
  { id: "caption", ...CAPTION_RECT },
  { id: "inset", ...pxRect(IN.x, IN.y, IN.w + 12, IN.h + 12), from: T.inset0, to: T.inset1 },
];
const clawPts = (t) => {
  const h = PLAN.hubWorld(t);
  const [x, y, z] = h.p;
  return [[x - 0.12, y + 0.07, z], [x + 0.12, y + 0.07, z], [x - 0.12, y - 0.34, z], [x + 0.12, y - 0.34, z]];
};
const capPts = (t) => { const c = PLAN.capsuleAt(t).p, r = 0.09; return [[c[0] - r, c[1] - r, c[2]], [c[0] + r, c[1] + r, c[2]]]; };
export const FRAMING = framingReport((t) => {
  const R = [];
  if (t < 2.9 || (t >= 3.7 && t < 5.5)) R.push({ id: "claw", pts: clawPts(t) });
  if (t >= 6.5 && t < 12.05) R.push({ id: "grab", pts: [...clawPts(t), ...capPts(t)] });
  if (t >= 13.4) R.push({ id: "chute", pts: capPts(t) });
  return R;
}, CAMERA, { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -0.95, x1: 0.95, y0: -0.95, y1: 0.95 }, keepOut: KEEPOUT });
if (!FRAMING.ok && !globalThis.process?.env?.CLAW_NOGATE) {
  throw new Error(`130-claw-machine framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  start: () => [{ type: "blip", dur: 0.07, notes: [0, 7, 12], pitch: 1.0, gain: 0.22 }],
  moveX: (e) => [{ type: "servo", dur: e.dur, hz: 150, hz2: 185, grit: 0.25, gain: SND.servo.gain }],
  moveZ: (e) => [{ type: "servo", dur: e.dur, hz: 140, hz2: 170, grit: 0.25, gain: SND.servo.gain }],
  stop: () => [{ type: "click", dur: 0.03, pitch: 0.8, gain: 0.3 }],
  aim: () => [{ type: "blip", dur: 0.08, notes: [0, 4, 7], pitch: 1.0, gain: 0.24 }],
  open: () => [{ type: "clack", dur: 0.1, pitch: 1.25, gain: SND.clack.gain * 0.7 }],
  drop: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, gain: 0.2 }, { type: "servo", dur: e.dur, hz: 210, hz2: 120, grit: 0.15, gain: 0.18 }],
  touch: () => [{ type: "paper", dur: 0.35, density: 0.5, pitch: 0.9, gain: 0.32 }, { type: "thud", dur: 0.25, pitch: 1.5, gain: 0.25 }],
  close: (e) => [{ type: "servo", dur: e.dur, hz: 95, hz2: 70, grit: 0.35, gain: 0.2 }],
  grip: () => [{ type: "clack", dur: 0.12, pitch: 0.95, gain: SND.clack.gain * 1.3 }],
  lift: (e) => [{ type: "servo", dur: e.dur, hz: 120, hz2: 175, grit: 0.3, gain: SND.servo.gain }],
  slip: () => [{ type: "click", dur: 0.03, pitch: 0.6, gain: 0.4 }, { type: "paper", dur: 0.22, density: 0.3, pitch: 1.3, gain: 0.18 }],
  catch: () => [{ type: "clack", dur: 0.1, pitch: 0.75, gain: SND.clack.gain }, { type: "thud", dur: 0.2, pitch: 1.8, gain: 0.2 }],
  creak: (e) => [{ type: "tick", dur: 0.05, pitch: 0.45 + 0.03 * e.k, gain: SND.creak.gain * Math.pow(0.82, e.k - 1) }],
  carry: (e) => [{ type: "servo", dur: e.dur, hz: 160, hz2: 190, grit: 0.25, gain: SND.servo.gain }],
  release: () => [{ type: "clack", dur: 0.1, pitch: 1.3, gain: SND.clack.gain * 0.8 }],
  fall: (e) => [{ type: "whoosh", dir: "in", dur: e.dur + 0.05, pitch: 1.1, gain: 0.18 }],
  land: () => [{ type: "thud", dur: 0.35, pitch: 1.0, gain: 0.8 }],
  pop: () => [{ type: "pop", dur: 0.14, pitch: 0.9, gain: 0.85 }, { type: "chime", dur: 1.0, sparkle: 0.9, notes: 8, pitch: 1.4, gain: 0.35 }],
  win: () => [{ type: "blip", dur: 0.09, notes: [0, 4, 7, 12, 16], pitch: 1.0, gain: SND.win.gain * 0.6 }, { type: "chime", dur: 0.9, pitch: 1.0, gain: SND.win.gain * 0.5, offset: 0.45 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 130, pan: (e) => (e.kind === "creak" ? (e.k % 2 ? 0.25 : -0.25) : e.kind === "land" || e.kind === "pop" || e.kind === "win" ? -0.35 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "grab.js: a phase plan (traverse X, traverse Z, open, drop, close, lift, slip, damped-pendulum swing, carry, release, planned fall, bounce, pop); the claw lags its moves via the smootherstep acceleration; the capsule's grip state is planned.",
  pile: `${PLAN.pile.items.length} instanced prizes (seeded layers; chute and gold kept clear)`,
  planHash: PLAN_HASH_NOW,
  framing: FRAMING.ok ? `ok (worst ${JSON.stringify(FRAMING.worst)})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
