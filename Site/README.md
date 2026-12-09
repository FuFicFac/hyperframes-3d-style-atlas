# 3D Style Atlas by Fable 5.2

Serve `dist/` over HTTP to preview the gallery and numbered films. The catalog starts with the five-second Proof 00 and continues with the fifteen-second styles. Every group of 25 entries has its own HLS playlist. The complete film and the shorter reels share numbered segments with stereo sound.

To add a film, append its metadata and actual duration in seconds to `src/catalog.json`. Place its poster JPEG in the matching gallery folder and its numbered H.264/AAC segment in `dist/reels/`. The gallery plays this same segment muted through a single-scene playlist. Set the source revision for the original MP4 fallback in the card template when adding a batch. Continue the prior MPEG-TS timeline or mark the new encoding boundary in the playlist generator. Run `python3 build.py` to rebuild gallery cards, filters, timestamps, reel ranges and playlists. The player supports direct links such as `reels.html?style=124`, a cut such as `?cut=100-124`, and single-scene playback with `&only=1`.

Full-resolution numbered MP4s are in the atlas archive’s `_ALL VIDEOS/` folder. The web player uses native HLS or the bundled hls.js library.
