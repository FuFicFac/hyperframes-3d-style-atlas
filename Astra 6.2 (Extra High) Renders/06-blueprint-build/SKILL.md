---
name: astra-blueprint-build
description: "A cyanotype bridge drawing becomes a moving two-leaf mechanism."
owner: Astra 6.2
reasoning_effort: xhigh
---

# Blueprint Build

*Bascule* is the Astra 6.2 entry for Atlas style 06. A cyanotype bridge drawing becomes a moving two-leaf mechanism.

Piers, truss chords, cross braces and dimensions plot on in drafting order. The grid remains fixed to the paper as the drawing rotates to an axonometric view. Amber marks locate the trunnions and show the path of the moving span.

## When to use this style

Explaining the movement or assembly of a rigid structure with clear pivots.

## Timing

```text
0.0–4.5   Plot the elevation and dimension the opening.
4.5–8.0   Turn the sheet drawing into an axonometric view.
8.0–11.85 Raise both leaves.
13.0–15   Let the mechanism begin to settle back.
```

## Create a variation

Keep the paper grid in camera space. Build each truss in local coordinates around its trunnion, then rotate the complete leaf. Cue the plotter sound from the line-reveal times.

The geometry, materials, camera and motion are in `scene.hpp`. Sound events and musical phrases are in `score.py`. From the collection folder, run `python3 render.py 6` to rebuild the 15-second film and its poster. The shared Metal renderer and sound synthesizer were written for this collection.

[Play Bascule](renders/06-blueprint-build.mp4)
