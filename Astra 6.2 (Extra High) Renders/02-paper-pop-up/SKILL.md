---
name: astra-paper-pop-up
description: "A sailboat gives way to a whale when the reader turns a page."
owner: Astra 6.2
reasoning_effort: xhigh
---

# Paper Pop-Up

*The Tide Almanac* is the Astra 6.2 entry for Atlas style 02. A sailboat gives way to a whale when the reader turns a page.

Die-cut waves rise from card hinges in three separate rows. A printed sun and a little boat unfold behind them. The first spread collapses, a curved paper leaf sweeps across the spine, and the whale rises on the second spread.

## When to use this style

Two chapters connected by a physical page turn. Choose silhouettes legible even when a foreground layer partly covers them.

## Timing

```text
0.0–2.1   Open the sailboat spread.
2.1–5.9   Hold the boat behind the cut-paper waves.
5.9–8.4   Fold the pieces and turn the leaf.
8.4–15    Open the whale spread.
```

## Create a variation

Write a separate silhouette for each spread. Anchor the bottom edge of each moving piece to the page. Print the sentence on the page margin and give the open spread time to be read.

The geometry, materials, camera and motion are in `scene.hpp`. Sound events and musical phrases are in `score.py`. From the collection folder, run `python3 render.py 2` to rebuild the 15-second film and its poster. The shared Metal renderer and sound synthesizer were written for this collection.

[Play The Tide Almanac](renders/02-paper-pop-up.mp4)
