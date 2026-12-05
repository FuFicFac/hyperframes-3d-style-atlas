---
name: astra-neon-sign
description: "An after-dark invitation from the municipal baths."
owner: Astra 6.2
reasoning_effort: xhigh
---

# Neon Sign

*Night Swim* is the Astra 6.2 entry for Atlas style 03. An after-dark invitation from the municipal baths.

Every letter is a hand-routed glass tube with dark electrodes. Warm upper lettering, pink lower lettering and a cyan swimmer emblem connect in sequence. A final three-bank wave of turquoise light completes the sign.

## When to use this style

A compact headline or wordmark whose sections can arrive as separate electrical circuits.

## Timing

```text
0.0–3.7   NIGHT strikes in amber.
3.7–6.5   SWIM lights in pink.
6.5–10    The swimmer dips and three wave circuits ignite.
10–15     Hold the completed sign.
```

## Create a variation

Draw letter centerlines in the tubing alphabet or add a new path. Use strike times to distinguish a relay event from a continuously moving object. Keep dark, visible glass before each ignition.

The geometry, materials, camera and motion are in `scene.hpp`. Sound events and musical phrases are in `score.py`. From the collection folder, run `python3 render.py 3` to rebuild the 15-second film and its poster. The shared Metal renderer and sound synthesizer were written for this collection.

[Play Night Swim](renders/03-neon-sign.mp4)
