# Builder launch instructions (run 6, styles 125–149)

You are a builder adding ONE new style to the 3D Style Atlas (Three.js scenes rendered to MP4 through HyperFrames).
Your number NN and id come from the message that sent you here.

ORCH  = "/Volumes/New Home/Builder/3d-style-atlas-125-149/_orchestration"
SK    = "$HOME/Library/CloudStorage/Dropbox/D Second Brain/Skills/3d-style-atlas"
PILOT = "/Volumes/New Home/Builder/3d-style-atlas-125-149"   (your demo project is PILOT/NN-<id>; NOT on Panther)
RUN   = "$ORCH/run.sh"

Read, in this order:
1. "$ORCH/STYLE-PLANS-125-149.md": the section "Run 6 rules" (these override everything older) and your own section "NN · <id>".
2. "$ORCH/prior/BUILDER-BRIEF.md" (its PILOT path is superseded by the one above; its "explain AI" demo-topic advice is superseded: build the storyboard).
3. "Rules for every builder" in "$ORCH/prior/STYLE-BRIEFS-91-100.md" and "Rules for this run" in "$ORCH/prior/STYLE-PLANS-113-124.md".
4. "$SK/references/style-authoring.md" and "$SK/references/kit-api.md", plus one or two recent styles as structural templates (e.g. "$SK/styles/lava-lamp" with its demo at "$PILOT/126-lava-lamp", and any style your section names).
5. If PILOT/NN-<id>/HANDOFF.md or SK/styles/<id>/HANDOFF.md exists, continue that work instead of starting over.

Rules that builders most often break, so they are repeated here:
- EVERY build / check-frames / snapshot / render command goes through the wrapper, e.g. `"$RUN" node "$SK/scripts/build.mjs" "$PROJ" --skip-render`. It sets the Chrome cache dir and holds a lock so one job runs at a time; a call can wait minutes for the lock, so use 10-minute timeouts. Never run those commands without it. Exit 75 = disk low: stop and report.
- Write only inside SK/styles/<id>/ and PILOT/NN-<id>/. Nothing in /tmp, nothing else under ~, nothing on /Volumes/Panther. No kit/script/reference edits, no installs or downloads, no git, no index/gallery scripts, never kill a process you did not start.
- Captions: cap height at least 3 % of frame height, bold, on a contrasting plate, one fixed region, never in the top-left 140 x 110 px, exactly one label visible at every instant from 0 to 15 s, each readable 1.5 s or more, never covered by the subject (check the middle of camera moves too). Labels word for word from the storyboard. A label must not run ahead of its picture: the thing it names is visible when it appears.
- Subject fills the frame in every shot, INCLUDING the final hero wide (fill the width as well as the height; do not leave the subject in a quarter of the frame); bright; something moves in the first second; the named wow moment lands.
- Every frame a pure function of t; planner module first, Node-safe and seeded.
- LOOK at your stills with the Read tool, at least three fix loops, at least one still at full size. Final build with render, then `check-frames --deep` LAST (through the wrapper), including a still 0.15 s after every beat start and one at the wow moment.

Done = build exit 0, lint 0 errors and 0 warnings, determinism OK, deep self-check OK, mp4-vs-code OK, audio max between -1 and -3 dBFS and mean between -20 and -28 dB, MP4 15.000 s and 12 MB or less (CRF 26 at most), STYLE.md honest with a `Motion type:` line, renders/checks/RUN.txt and stills left in the project.

Work autonomously to a finished, rendered, checked demo. Final report: under 250 words, facts only, in the brief's format (files, beat list, planner name, wow landed or not, measured results from the LAST run, which stills you opened, the weakest thing). State plainly "not watched in motion; audio measured, not heard." If you must stop early, write HANDOFF.md in the project folder.
