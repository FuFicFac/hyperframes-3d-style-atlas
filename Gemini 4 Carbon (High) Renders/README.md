# Gemini 4 Carbon (High) Renders — 3D Style Atlas (01–10 Independent Clean-Room Edition)

Completely independent clean-room build of styles **01 through 10** of the 3D Style Atlas by **Gemini 4 Carbon (High)** — authored from first principles using only the short style descriptions and demo topics (zero code or assets reused from the original Atlas, `kit/`, Astra, or Neon).

## Architecture (`engine/`)
- `carbon-core.js`: Independent Three.js 1920×1080 deterministic `hf-seek` stage with tangent-space Sobel `paintNormalMap` generator, soft radial AO contact shadows, custom per-scene `PMREMGenerator` studio softbox IBL, high-threshold (`>= 1.35`) `UnrealBloomPass` (zero white washout), 3D architectural tag sprites, and Swiss film-slate lower-third progress bar.
- `carbon-audio.mjs`: Independent 48 kHz 16-bit stereo physical-modeling synthesizer featuring Karplus-Strong plucked strings, Rhodes/felt-piano harmonic beds, filtered mechanical/clay/paper Foley transients, 60/120 Hz ballast hum, and stereo FDN hall diffusion.
- `carbon-scaffold.mjs`: Generates lint-clean HyperFrames `index.html` wrappers for `01-low-poly` through `10-exploded-view`.

## The 10 Specimen Worlds
1. `01-low-poly` — Carved limestone & folded-paper island with basalt stalactite keel, stepped tangent gradient arrows, local crater, and vermilion Torii shrine tarn.
2. `02-paper-pop-up` — Linen-bound mid-century screenprinted pop-up book on Sobel normal-mapped cherry planks with extruded die-cut cardstock spreads (spinning tape reels, neural lattice, `"BANK" ↔ "RIVER"` attention arches, and generative cosmos).
3. `03-neon-sign` — True 3D bent-glass vector-stroke neon tubing (`TubeGeometry` glyphs, zero bitmap text) on normal-mapped wet brick: `"SMARTEST"` parts on motorized rails into `"SMART" [#1408]` + `"EST" [#0392]`, then swaps to `"ING" [#0215]`.
4. `04-soft-clay` — 12 fps stop-motion claymation on a gridded sculptor's cutting mat: hand-pinched clay cat, apple, mug, and book ride a roller belt into a puffing terracotta clay kiln, emerging as a beret-wearing clay sculptor-golem holding a golden star.
5. `05-tiny-diorama` — Floating 16:10 balsa-and-slate cutaway island with brownstone studio, translucent resin canal cross-section revealing the subsea fiber cable, red steel truss bridge, and sawtooth-roofed AI compute hall.
6. `06-blueprint-build` — Prussian-blue cyanotype drafting board with T-square, construction circles, perception dish, geodesic LLM rotunda, episodic/vector memory towers, and tool gantry.
7. `07-split-flap-board` — Matte-satin Solari Udine concourse departure board (`4 × 20` zero-glare PVC flaps) cycling cleanly through 12 numbered capabilities.
8. `08-voxel` — 2,500+ studio voxels on a charcoal-and-brass degree turntable resolving from Gaussian static via a sweeping pink laser ring into a 3-tier Japanese Pagoda, sakura trees, and koi stream bridge.
9. `09-spotlight-stage` — Pollock's gilt-paper Victorian toy theatre (`"THE IMITATION GAME"`) with Judge's telegraph pulpit, hinged double-door Booths A & B (top-hatted quill poet vs. brass clockwork automaton), and descending gilded `?` emblem.
10. `10-exploded-view` — Multi-axis radial + vertical robot-vacuum teardown (vertical 5-deck core + forward IR bumper + rear HEPA cartridge + outward-sliding left/right suspension wheel pods) over a CAD reticle studio floor.
