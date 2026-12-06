# Kaleidoscope

**Look.** A brass kaleidoscope with a tan leather wrap on two small wooden cradles, on a white table in soft studio light,
shown as a clean technical cutaway: coral section faces, black velvet lining, three long silver mirrors (the one facing
the window lifts out). At the far end a shallow brass drum holds a handful of jewel-coloured glass chips, beads and one
glass rod on a frosted cream floor inside a bright opal triangular chamber; a frosted lid swings open on a hinge. The
pattern is the real chips, rendered head-on and folded by three mirror lines: a breathing rosette of saturated colour.

Motion type: exact symmetry (the fold is repeated reflection across three mirror lines, sampled from a render of the
real chips), with art-directed chip motion (closed form of the tube angle between seeded rest layouts, not physics).

## Good for / avoid for
- Good for: symmetry, "one rule, many copies", reflection, how an optical toy works, "small input, big output" stories.
- Avoid for: anything needing real optical reflections in 3D (the long mirrors reflect the studio environment only,
  not each other or the chips), dense data, or dark moods.

## Props (`createStyle(stage).props`)
| prop | what |
|---|---|
| `table()` | white table plane with faint fbm tone |
| `kaleidoscope(plan, { lift })` | the instrument: tube, cutaway, mirrors (middle of mirror 2 lifts in `lift` window), eyepiece window (fold shader), drum, opal chamber, frosted floor, chips, hinged lid, cradles. `userData.update(t)` poses chips/lid/eyepiece from the plan; `userData.renderCell(renderer)` renders the real chips head-on (layer 1, orthographic) into the cell target |
| `patternPass(kal)` | full-frame fold pass; its fundamental triangle is the chamber projected through the main camera, so it lines up with the real chips. `userData.set({ realA, reveal, dim, outline })`: real wedge alpha, unfold cascade (one ring of copies per `revealStep`), copies dim toward their own mid-tone, gold outline |
| `caption()` | fixed bottom-left overlay plate, two-line labels that roll at beat changes |

## Planner: `mirror.js` (Node-safe, `style.plan`)
`KALEIDO` geometry; `createChips(seed)`; `createPlan({ seed, turns, lid, breathe, jiggle })` -> `thetaAt`, `chipsAt`,
`breath`, `lidAt`, `events`, `layouts`; `foldPoint(p, tri)` (same fold as the GLSL); `fingerprint(plan)` (Node and page
compare it: `PLAN_HASH` in the demo); `minGapRatio`. Rest layouts are rejection-sampled with a seeded rng using only
arithmetic, sqrt and comparisons, so Node and Chrome agree bit for bit.

## Signature motion
Two eased 120-degree turns: the eyepiece rosette spins while every chip slides along a gravity bulge from one rest layout
to the next (per-chip lag and spin). Pull out of the eyepiece to the cutaway; the facing mirror lifts out. The lid opens
on the chips. Head-on, the real wedge fades in over the real chips, copies unfold ring by ring, then dim; a gold outline
marks the one real wedge while all copies follow its small jiggle.

## Sound palette
Warm bright pad bed; whir + paper rattle per turn; one clack/tick per chip as it lands (pitch by size, from the plan);
whooshes on camera moves; a chime when the mirror lifts; click + servo for the lid; a rising blip per ring of copies;
a low two-note swell as the copies dim; a chime on the outline.

## Tuning knobs (spec.js)
`pattern.eyeSide` (rosette scale), `pattern.seam`, `pattern.mid` / `dim` (how far the copies quieten), `pattern.outline`,
`pattern.revealStep/revealFade`, `chips.opacity/emissive`, `cellTarget.size`, `lift.dist`, `sound.*`.

## Known limitations
- The eyepiece window shows the pattern directly on the end glass (a shortcut: a real eyepiece is a peephole).
- The long mirrors are environment-reflective metal; they do not reflect the chips or each other.
- The whole tube does not visibly rotate in beat 2 (we are inside the eyepiece); after two 120-degree turns the chamber
  is back in its start orientation, so the 3D model stays consistent.
- Chips can overlap slightly mid-tumble (thin layer, small depth offsets); rest layouts keep gap ratio >= 0.65.
- The unfold reveal steps per ring of copies (hard edge between a revealed and a not-yet-revealed copy for ~0.25 s).
- The lifted mirror catches a broad env glare at its far end in beat 3.
