---
name: astra-tiny-diorama
description: "A toy dairy truck delivers three bottles before the street wakes."
owner: Astra 6.2
reasoning_effort: xhigh
---

# Tiny Diorama

*The Milk Run* is the Astra 6.2 entry for Atlas style 05. A toy dairy truck delivers three bottles before the street wakes.

A creamery and three houses share a layered floating tile. Roofs, tank, street trees, tiny wheels and kerb marks establish scale. The camera arcs across the tile as the truck travels, pauses for the bottle drop and pulls away.

## When to use this style

An everyday route in a bounded location where the viewer needs to see origin, delivery and destination together.

## Timing

```text
0.0–2.5   The layered model settles.
2.5–8.4   The truck rolls down Juniper Lane.
8.1–10.7  Three glass bottles arrive at the stop.
10.7–15   The truck pulls away.
```

## Create a variation

Rearrange the buildings along the street and set the delivery stop along the same truck path. Give delivered objects enough contrast and a quiet beat before the vehicle moves again.

The geometry, materials, camera and motion are in `scene.hpp`. Sound events and musical phrases are in `score.py`. From the collection folder, run `python3 render.py 5` to rebuild the 15-second film and its poster. The shared Metal renderer and sound synthesizer were written for this collection.

[Play The Milk Run](renders/05-tiny-diorama.mp4)
