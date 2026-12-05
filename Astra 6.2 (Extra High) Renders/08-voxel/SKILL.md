---
name: astra-voxel
description: "A scattering of cubes resolves into a kingfisher watching a fish."
owner: Astra 6.2
reasoning_effort: xhigh
---

# Voxel Studio

*Kingfisher* is the Astra 6.2 entry for Atlas style 08. A scattering of cubes resolves into a kingfisher watching a fish.

Equal-size cells describe a long pointed bill, white throat, orange breast and patterned blue wing. The same grid becomes a branch, water, fish and expanding surface ripples. The camera orbits as the scattered cells settle and the plumage gains colour.

## When to use this style

A recognizable silhouette or creature assembled from discrete information.

## Timing

```text
0.0–6.8   Assemble the bird above its branch.
7.5–10.5  Resolve the wing and breast colours.
8.2–15    Let the fish move through the pool beneath the perch.
```

## Create a variation

Adjust the occupied integer cells in carve(), then assign colors using anatomical regions. Keep the eye highlight and long beak readable in the final three-quarter view.

The geometry, materials, camera and motion are in `scene.hpp`. Sound events and musical phrases are in `score.py`. From the collection folder, run `python3 render.py 8` to rebuild the 15-second film and its poster. The shared Metal renderer and sound synthesizer were written for this collection.

[Play Kingfisher](renders/08-voxel.mp4)
