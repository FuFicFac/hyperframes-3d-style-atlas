---
name: astra-split-flap-board
description: "Three night services resolve on a mechanical departure board and change status."
owner: Astra 6.2
reasoning_effort: xhigh
---

# Split-Flap Board

*The Night Post* is the Astra 6.2 entry for Atlas style 07. Three night services resolve on a mechanical departure board and change status.

Each character advances along a circular belt. An outgoing top half falls toward the audience, then the new lower half completes the turn. Real gaps, axle spools, uneven start times, a dial clock and tiny pilot lamps sell the scale.

## When to use this style

A timed set of short status changes, places, rankings or calls.

## Timing

```text
0.0–4.9   Three rows cascade into their scheduled services.
4.9–8.1   Read the board and hear the hall chime.
8.1–12.7  Status flaps roll and the row lamps change.
12.7–15   Hold the new departures.
```

## Create a variation

Change destinations and statuses within their field widths. Add characters to the belt in both scene and score. The audio combines coincident flips into a clatter based on the number of moving cells.

The geometry, materials, camera and motion are in `scene.hpp`. Sound events and musical phrases are in `score.py`. From the collection folder, run `python3 render.py 7` to rebuild the 15-second film and its poster. The shared Metal renderer and sound synthesizer were written for this collection.

[Play The Night Post](renders/07-split-flap-board.mp4)
