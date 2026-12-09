# Marked Record (`marked-record`)

**Look.** News-explainer document graphics built as a physical object, dark by design. A loose stack of seven
off-white paper sheets (2.1 × 2.97 m, 14 mm thick, so the cut edges read) floats in charcoal space at a slight tilt,
throwing soft shadows on each other; far below it, on an invisible floor, a ghosted outline of an invented country
(plus a lake and a river) is drawn at about 12–14 % white over the void. The top sheet is a typed report: a small dark
source-tag strip ("TESKAR DISTRICT ARCHIVE · SAMPLE"), a heavy condensed caps heading ("WATER BOARD REVIEW"), a rule,
and body text as rows of grey greeked bars on a 34-column typewriter grid, with ONE readable typed sentence ("THE
RESERVOIR WILL NOT REFILL.", American Typewriter Bold, drawn one character per cell). The sheet lifts off the stack and
turns to face the camera; a flat coral highlighter is multiplied into the paper behind the sentence (ink stays black),
wiping left to right line by line; then a charcoal card beside the page takes a thin amber bar that grows down, a big
cream condensed year ("1987") and a sentence-case phrase ("Filed, then shelved") that type on, and a small grey
SAMPLE tag. Neutral tone mapping, light vignette, fine film grain, no bloom to speak of. Overlay: one flat cream
caption plate bottom centre in heavy condensed caps; labels roll up at each beat start. All names, places and the year
are invented (the year carries a SAMPLE tag); no wordmark, no title card.

Motion type: exact plan with art-directed timing. `record-plan.js` lays the page out on an integer typewriter grid
(seeded word lengths; the lead words before the sentence are searched by seed so the word wrap breaks after "WILL"),
derives one highlighter rectangle per sentence line and wipes each at ONE even speed (1.0 m/s on the page, 0.2 s pause
between lines), and times the type-on with the kit's `choreo.typePlan` (18 characters a second, seeded jitter, a pause
after the comma). Sheet poses, the stack opening in depth, the lift, the card pop, the dims and every camera key are
closed forms of t; camera keys are computed from page points replayed through the same Euler-XYZ transforms Three
applies, with a roll that levels the text baselines on screen. The ghost country is a seeded harmonic outline, not
geography. Nothing is simulated.

## Files
| file | what |
|---|---|
| `spec.js` | STYLE_SPEC: palette, light rig (hemisphere fill, soft-shadow key from the upper left, cool rim), the `plan` block (page grid, key sentence, heading, tag, wipe, year, sheets, lift, ghost), pile tilt, type faces, year card, highlighter, ghost look, dims, caption, post, sound. |
| `style.js` | `createStyle(stage)`: the props below. |
| `record-plan.js` | THREE-free planner (`style.plan` / `style.motion`), imported by the page AND by `scene.config.js` (SCORE, camera keys, framing gate). |

## Planner (`record-plan.js`)
| call | what |
|---|---|
| `layoutPage(P, key, seed)` | rows of greek words as `[c0, c1)` column spans, paragraphs with indents and ragged last rows, the key sentence split by word wrap (lead words searched until the break lands after `key.breakAfter` words). Fillers: same grid, no readable text. |
| `createPlan(L)` | `page`, `fillers`, `wipe` (per line: page-metre rectangle, `t0`, `t1`), `wipeAt(t)`, `yearType` / `phraseType` (per-character times), `typedAt(t)`, `barAt(t)`, `cardAt(t)`, `sheets` + `sheetPose(k, t)` (stack pose → fan target, depth gaps growing, lift of sheet 0), `ghost` (outline, lake, river), `events` (every sound cue), FNV `hash` of the integer tables and times. |
| `pageToLocal`, `eulerXYZ`, `compose`, `chainT`, `applyT` | page metres → sheet frame, and three.js-identical transforms so Node can place camera targets and gate the framing. |

Demo numbers (from the run): plan builds in ~8 ms in Node; hash `beafd3ba` recorded in `scene.config.js` and checked in
Node and in the page; wipes 6.080–6.985 s and 7.185–7.749 s; type-on 9.58–11.18 s (21 key strikes).

## Props (`style.props`)
| prop | what |
|---|---|
| `pile(plan)` | seven thin boxes (paper face from a canvas painted once, darker cut edges, plain back), cast and receive soft shadows; the key face's MeshStandardMaterial multiplies the coral highlighter into the paper in `map_fragment` (chisel-leaning front edge, hair-fine edge wobble, analytic AA, no derivative in a branch). `update(t, { dim })` sets every pose from `sheetPose` and dims the sheets behind by colour. |
| `yearBlock(plan, keySheet)` | child of the key sheet (rides the lift): charcoal card (lit, casts a shadow), amber bar (unlit, grows down), year and phrase as canvas planes revealed per character by a uv cut from measured prefix widths, a caret (solid while typing, blinks after), SAMPLE tag (pops once the year is typed). `update(t, level)`. |
| `ghost(plan)` | void-coloured floor 2.6 m below the pile, a +3 % land fill, and the coast / lake / river as kit `screenLines` (MAX blend, level 1, dimmed by COLOUR: the target grey is computed through the neutral tone curve's toe so "12 % white" means 12 % on screen). Coast strokes on over 0–2.6 s. |
| `caption()` | overlay plate + two clipped text layers; `show(labels, t)` rolls old up / new up over 0.14 s from each beat start; exactly one label at every instant. |
| `helpers.paintSheet`, `typePlane`, `screenMixGrey` | page painter, type-on text plane, toe-aware grey mixer. |

## Signature motion
- The stack opens slowly in depth and sideways from t = 0 (outSine: moving in the first frame); the ghost coast strokes on below.
- The top sheet lifts off the stack toward the camera and tilts to face it (2.5 s, inOutCubic); its shadow slides off the stack.
- The camera pushes in until the heading reads, then onto the sentence while the coral bar wipes it, line by line, at one speed.
- The camera slides right; a charcoal card pops beside the page, the amber bar grows down, the year and phrase type on.
- A slow pull back: the highlighted page in front, the fanned stack behind dimmed to ~42 % of its paper level, the card to ~55 %.

## Sound palette (all from the plan's event list)
- Low `pad` room tone (55 Hz, fifth + octave, 360 Hz cutoff). A soft `rustle` at the start.
- A `paper` slide + soft `whoosh` as the sheet lifts.
- One `penScratch` per highlighter stroke (pitch 0.55, slowed: a felt marker), its length = the stroke's duration, + a tap.
- The card: a short `paper` + light `thud`; the bar: a short `whoosh`; one `clack` per typed character from the same
  time table (pitch and gain varied by a hash of the index); a `click` when the SAMPLE tag lands.
- Beat 5: an outgoing `whoosh` and a low final note (`marimba` 98 Hz + `pluck` 49 Hz).
- Measured, never listened to (see the demo's RUN.txt).

## Tuning knobs
- `spec.plan.page` (grid, cap, bar height, paragraphs, word lengths), `plan.key` (text, `breakAfter`, lead range),
  `plan.wipe` (start, speed, gap, pad, extent), `plan.year` (text, phrase, card / bar windows, start, cps, jitter),
  `plan.sheets` (count, gaps, stack jitter, fan targets), `plan.lift` (move, tilt), `plan.ghost`. Changing any of these
  changes the hash: re-record `RUN_HASH` (`REC_RECORD=1`).
- `spec.pile.tilt`, `spec.highlighter`, `spec.yearBlock`, `spec.ghostLook`, `spec.dim`, `spec.lights`, `spec.post`, `spec.sound`.
- The framing gate in `scene.config.js` (top sheet in the opening, heading during the push, key line from 5 s, card
  from 9.05 s; all clear of the caption plate and the badge corner) fails the build in Node; `REC_NOGATE=1` skips it.

## Good for / avoid for
- Good for: "the record says X" moments, quoting a finding, dating a statement, evidence beats between map scenes,
  leaked memos, reports, minutes, any one line that matters in a page that does not.
- Avoid for: long quotes (one or two lines only; the type must read at 640 px), real documents or letterheads (never),
  bright daytime looks, many highlights at once (the coral is the one accent).

## Known limitations
- The ghost country is faint by design and mostly hidden behind the stack; it shows at the frame edges in the wide
  shots only (left and top in the opening, right in the end). It reads as "a coastline", not clearly as a country.
- The year card is a plate, not type directly on the dark: beside the page the fanned sheets sit behind it, and cream
  type over pale paper did not read.
- The lifted page throws a large soft shadow on the sheets behind (right side in beats 4–5); physically right, a little heavy.
- Greek bars and the typed sentence are canvas textures (980 px/m, mipmapped, 16× anisotropy); at the widest shot the
  sentence is ~9 px cap at 640 px wide (the coral bars still read, the words do not).
- Fonts are macOS system faces (Avenir Next Condensed, American Typewriter, Avenir Next): pixel-identical on this Mac only.
