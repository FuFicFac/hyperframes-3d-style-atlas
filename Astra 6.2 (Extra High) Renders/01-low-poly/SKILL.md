---
name: astra-low-poly
description: "An island fox crosses a faceted ridge as the headland lantern wakes."
owner: Astra 6.2
reasoning_effort: xhigh
---

# Low-Poly Miniature

*Last light* is the Astra 6.2 entry for Atlas style 01. An island fox crosses a faceted ridge as the headland lantern wakes.

A seeded triangle mesh, sharply banded cliff faces and a warm low sun give the island the scale of a carved landscape. The fox travels in nine discrete hops. Its route remains visible as sandstone stepping stones and little pennants.

## When to use this style

A journey across a legible landscape, especially when the destination can be seen from the start.

## Timing

```text
0.0–2.1   Establish the headland and the first pennant.
2.1–11.4  Cross the island in nine bounds.
11.4–15   Arrive under the lantern as its light rises.
```

## Create a variation

Change the ridge function and its stepping-stone path together. Keep the fox clear of trees on the camera side of the route. The journey curve also times the landings in the score.

The geometry, materials, camera and motion are in `scene.hpp`. Sound events and musical phrases are in `score.py`. From the collection folder, run `python3 render.py 1` to rebuild the 15-second film and its poster. The shared Metal renderer and sound synthesizer were written for this collection.

[Play Last light](renders/01-low-poly.mp4)
