---
name: astra-exploded-view
description: "A fictional 50 mm lens opens along its optical axis to reveal a moving iris."
owner: Astra 6.2
reasoning_effort: xhigh
---

# Exploded View

*Inside the Iris* is the Astra 6.2 entry for Atlas style 10. A fictional 50 mm lens opens along its optical axis to reveal a moving iris.

Seven independently modelled parts include a screw-fastened mount, knurled barrel, two glass elements, spacer, engraved bezel and overlapping diaphragm blades. The optical axis stays visible across the spread, with a projected callout tied to each featured part.

## When to use this style

A manufactured object whose parts are best understood by separation and reassembly along one axis.

## Timing

```text
0.0–2.2   Hold the assembled lens.
2.2–6.1   Turn it and spread seven parts along the axis.
6.1–11.7  Identify the rear glass, working iris and front glass.
11.7–15   Reassemble the lens and return to the hero view.
```

## Create a variation

Set the assembled pitch and exploded offset for every part. Place leader anchors in part coordinates before projecting to screen. Animate the blade opening independently of the rigid parts.

The geometry, materials, camera and motion are in `scene.hpp`. Sound events and musical phrases are in `score.py`. From the collection folder, run `python3 render.py 10` to rebuild the 15-second film and its poster. The shared Metal renderer and sound synthesizer were written for this collection.

[Play Inside the Iris](renders/10-exploded-view.mp4)
