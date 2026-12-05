# Gemini 4 Neon Renders — 3D Style Atlas (01–10 Clean-Room Edition)

Clean-room reproduction of styles **01 through 10** of the 3D Style Atlas, built completely from scratch from the short style descriptions alone (zero code read from any existing style or `kit/`).

## What's Inside

- `01-low-poly/` through `10-exploded-view/` — Each folder is a standalone 15-second, 1920×1080, 30 fps HyperFrames + Three.js composition with deterministic `hf-seek` animation, bespoke procedural 48 kHz stereo `sfx.wav`, rendered `renders/<id>.mp4`, and `renders/poster.jpg`.
- `contact-sheet.jpg` — 5×2 overview of all 10 rendered styles.
- `Site-Luminous-Cinema/` — **Mockup 3** working Scroll Craft website (midnight indigo spatial glass, floating frosted nav, left beat timeline pills, bottom `01–10` filmstrip dock, Scroll Craft scrub mode, and live Side-by-Side Compare).
- `Site-Swiss-Archival/` — **Mockup 2** working Scroll Craft website (warm cream archival print, ultra-tight Swiss grotesk, 1px charcoal grid, interactive left millimeter timecode ruler `00:00–15:00`, tactile Compare Mode + Scroll-Scrub switches, and numbered museum specimen plates).
- `Site-Mockups/` — The 3 original 2K Higgsfield (`nano_banana_pro`) website design mockups.
- `shared/` — Clean-room `neon-stage.js` (Three.js stage, PRNG, procedural textures, camera splines, caption driver), `synth-audio.mjs` (PCM stereo WAV synth), `make-index.mjs`, and `catalog.js`.

## Preview Both Websites (with Live Side-by-Side Compare)

Run from anywhere:
```bash
node "/Volumes/Panther/3D Style Atlas/Gemini 4 Neon Renders/serve.mjs" 4321
```
- **Mockup 3 (Luminous Cinema):** `http://127.0.0.1:4321/Gemini%204%20Neon%20Renders/Site-Luminous-Cinema/index.html`
- **Mockup 2 (Swiss Archival):** `http://127.0.0.1:4321/Gemini%204%20Neon%20Renders/Site-Swiss-Archival/index.html`

Because `serve.mjs` serves the parent `/Volumes/Panther/3D Style Atlas/` directory with HTTP Range support, toggling **Compare Mode** on either site plays the Gemini 4 Neon render and the original 3D Style Atlas render side by side in sync.
