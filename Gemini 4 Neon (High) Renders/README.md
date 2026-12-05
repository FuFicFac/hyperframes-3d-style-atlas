# Gemini 4 Neon (High) Renders — 3D Style Atlas (01–10 Clean-Room Edition)

Upgraded **High**-tier clean-room reproduction of styles **01 through 10** of the 3D Style Atlas (zero code read from the original Atlas or `kit/`), paired side-by-side against `Gemini 4 Neon (Medium) Renders` and the original Panther renders.

## Key Engine & Craft Upgrades Over Medium
- **Procedural Studio HDR Environment Map (`PMREMGenerator`)** for realistic reflections on brass, titanium, glass, lacquer, and copper.
- **Selective HDR `UnrealBloomPass`** for authentic glass-tube neon, holographic cyanotypes, laser LiDAR scans, and theatrical spotlights.
- **Significantly denser multi-part 3D geometry & environmental storytelling**:
  - `01-low-poly`: Golden-hour floating archipelago with twin waterfalls, mountain village, spinning windmill, crimson Local Trap ring, golden Global Minimum shrine, and 3D callouts.
  - `02-paper-pop-up`: Illustrated printed mid-century folio pages (Chapters I–IV), brass magnifying glass, crimson silk bookmark ribbon, and multi-layer die-cut spreads.
  - `03-neon-sign`: Bent glass tubes with rubber electrode boots, steel conduit mounts, wall transformer, rain-slicked reflecting sill, and HDR bloom.
  - `04-soft-clay`: Stop-motion claymation workbench with pinned sketch wall, clay tubs, sculpted books/camera ingredients, crank-gear clay press, and waving articulated character.
  - `05-tiny-diorama`: Walnut-and-brass floating 16:10 desk plinth with cutaway subterranean fiber pulses, arched river bridge, studio loft, relay tower, and glass-curtain GPU campus.
  - `06-blueprint-build`: Cyanotype drafting table with CAD title block, brass scale ruler, multi-ring LLM core, interlocking gears, 3D callouts, and blooming agent bus loop.
  - `07-split-flap-board`: Grand Central suspended Solari board with cove lamp, brushed-steel suspension rods, color-coded emerald/cyan/coral/gold status paddles, and zero edge clipping.
  - `08-voxel`: 2,200+ voxel coastal lighthouse island with keeper's cottage, chimney smoke, pier, moored sailboat, and revolving volumetric beacon on a degree-marked studio turntable.
  - `09-spotlight-stage`: Ornate Victorian toy theatre with fluted Corinthian pillars, pleated velvet curtains, clamshell footlights, moonlit sky backdrop, banker's lamp desk, and clockwork automaton.
  - `10-exploded-view`: Flagship hardware teardown with studio HDR reflections on titanium/copper, sweeping 360° cyan LiDAR fan, SMD-populated neural SoC PCB, and 4 floating 3D leader callouts.
- **Lush stereo reverb synth** in `shared/synth-audio.mjs`.
- **3-Way Compare Websites** (`Site-Luminous-Cinema/` & `Site-Swiss-Archival/`) comparing **High · Medium · Original Atlas** in real-time sync.

## Launch the 3-Way Compare Showcase Server
```bash
node "/Volumes/Panther/3D Style Atlas/Gemini 4 Neon (High) Renders/serve.mjs" 4322
```
