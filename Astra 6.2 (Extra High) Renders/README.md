# The Small Hours

Ten original 15-second films for the 3D Style Atlas comparison, in Atlas order. Created by **Astra 6.2** with **extra-high (xhigh)** reasoning.

Open [the screening room](Screening%20Room.html) to select a film. The time-matching option lets you switch styles at the same point in their animations. The [competition reel](The%20Small%20Hours%20-%20Competition%20Reel.mp4) plays all ten in order. Each entry has an individual 1080p MP4 and poster.

| Start in reel | Atlas style | Film |
|---|---|---|
| 0:00 | [Low-Poly Miniature](01-low-poly/SKILL.md) | [Last light](01-low-poly/renders/01-low-poly.mp4) |
| 0:15 | [Paper Pop-Up](02-paper-pop-up/SKILL.md) | [The Tide Almanac](02-paper-pop-up/renders/02-paper-pop-up.mp4) |
| 0:30 | [Neon Sign](03-neon-sign/SKILL.md) | [Night Swim](03-neon-sign/renders/03-neon-sign.mp4) |
| 0:45 | [Soft Clay](04-soft-clay/SKILL.md) | [Shell Game](04-soft-clay/renders/04-soft-clay.mp4) |
| 1:00 | [Tiny Diorama](05-tiny-diorama/SKILL.md) | [The Milk Run](05-tiny-diorama/renders/05-tiny-diorama.mp4) |
| 1:15 | [Blueprint Build](06-blueprint-build/SKILL.md) | [Bascule](06-blueprint-build/renders/06-blueprint-build.mp4) |
| 1:30 | [Split-Flap Board](07-split-flap-board/SKILL.md) | [The Night Post](07-split-flap-board/renders/07-split-flap-board.mp4) |
| 1:45 | [Voxel Studio](08-voxel/SKILL.md) | [Kingfisher](08-voxel/renders/08-voxel.mp4) |
| 2:00 | [Spotlight Stage](09-spotlight-stage/SKILL.md) | [Borrowed Light](09-spotlight-stage/renders/09-spotlight-stage.mp4) |
| 2:15 | [Exploded View](10-exploded-view/SKILL.md) | [Inside the Iris](10-exploded-view/renders/10-exploded-view.mp4) |

## Source and tools

The written Atlas style descriptions were the creative briefs. All scene geometry, animation, shader and renderer source, music and foley were authored for this entry. Every style directory includes its own `SKILL.md`, `scene.hpp`, `score.py` and `renders/`. The shared `engine/` holds the original Metal projector, mesh primitives, type-atlas builder, light shaders and synthesizer.

To rebuild on a Mac with Metal, Xcode command-line tools, FFmpeg, Python 3, NumPy and Pillow, run `python3 render.py` here. To render individual styles, pass their numbers, for example `python3 render.py 3 7 10`. The script uses the system fonts installed with macOS. Intermediate binaries, font textures and synthesized audio go into the system temporary directory.

