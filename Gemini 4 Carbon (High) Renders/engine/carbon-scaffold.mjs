// Gemini 4 Carbon (High) — Independent Swiss Film-Slate Composition Wrapper Scaffolder
import fs from 'node:fs';
import path from 'node:path';

const ROOT = '/Volumes/Panther/3D Style Atlas/Gemini 4 Carbon (High) Renders';
const CORE_FILE = path.join(ROOT, 'engine/carbon-core.js');

const SPECIMENS = [
  { id: '01-low-poly', index: '01', name: 'Low-Poly Miniature', accent: '#f59e0b', dark: false },
  { id: '02-paper-pop-up', index: '02', name: 'Paper Pop-Up', accent: '#c84b31', dark: false },
  { id: '03-neon-sign', index: '03', name: 'Neon Sign', accent: '#22d3ee', dark: true },
  { id: '04-soft-clay', index: '04', name: 'Soft Clay', accent: '#e11d48', dark: false },
  { id: '05-tiny-diorama', index: '05', name: 'Tiny Diorama', accent: '#0284c7', dark: false },
  { id: '06-blueprint-build', index: '06', name: 'Blueprint Build', accent: '#7dd3fc', dark: true },
  { id: '07-split-flap-board', index: '07', name: 'Split-Flap Board', accent: '#facc15', dark: true },
  { id: '08-voxel', index: '08', name: 'Voxel Studio', accent: '#ec4899', dark: false },
  { id: '09-spotlight-stage', index: '09', name: 'Spotlight Stage', accent: '#f59e0b', dark: true },
  { id: '10-exploded-view', index: '10', name: 'Exploded View', accent: '#38bdf8', dark: true },
];

for (const sp of SPECIMENS) {
  const dir = path.join(ROOT, sp.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(CORE_FILE, path.join(dir, 'carbon-core.js'));

  const bg = sp.dark ? 'rgba(9, 12, 18, 0.80)' : 'rgba(250, 247, 240, 0.90)';
  const fg = sp.dark ? '#f8fafc' : '#141416';
  const sub = sp.dark ? 'rgba(203, 213, 225, 0.82)' : 'rgba(63, 63, 70, 0.82)';
  const line = sp.dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(20, 20, 22, 0.18)';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${sp.index} · ${sp.name} — Gemini 4 Carbon (High)</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #090b10; }
    #root {
      position: relative;
      width: 100%;
      height: 100%;
      overflow: hidden;
      font-family: "Helvetica Neue", -apple-system, BlinkMacSystemFont, Arial, sans-serif;
    }
    #carbon-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    #overlay {
      position: absolute;
      inset: 0;
      pointer-events: none;
      padding: 44px 56px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .header-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .specimen-chip {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 8px 16px;
      background: ${bg};
      border: 1px solid ${line};
      border-radius: 6px;
      color: ${fg};
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      backdrop-filter: blur(14px);
    }
    .specimen-idx {
      font-family: ui-monospace, monospace;
      padding: 2px 7px;
      background: ${sp.accent};
      color: #090b10;
      border-radius: 3px;
      font-weight: 900;
    }
    .carbon-sig {
      padding: 8px 14px;
      background: ${bg};
      border: 1px solid ${line};
      border-radius: 6px;
      font-family: ui-monospace, monospace;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: ${sub};
      text-transform: uppercase;
      backdrop-filter: blur(14px);
    }
    #slate-card {
      align-self: flex-start;
      max-width: 760px;
      background: ${bg};
      border: 1px solid ${line};
      border-radius: 10px;
      padding: 16px 24px 18px;
      backdrop-filter: blur(16px);
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.26);
      position: relative;
      overflow: hidden;
      opacity: 0;
    }
    #slate-step {
      font-family: ui-monospace, monospace;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.14em;
      color: ${sp.accent};
      text-transform: uppercase;
      margin-bottom: 4px;
    }
    #slate-head {
      color: ${fg};
      font-size: 34px;
      font-weight: 800;
      letter-spacing: -0.025em;
      line-height: 1.1;
    }
    #slate-body {
      margin-top: 5px;
      color: ${sub};
      font-size: 19px;
      font-weight: 500;
      line-height: 1.28;
    }
    .bar-track {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 3.5px;
      background: ${line};
    }
    #slate-bar {
      height: 100%;
      width: 0%;
      background: ${sp.accent};
    }
  </style>
</head>
<body>
  <div id="root" data-composition-id="${sp.id}" data-width="1920" data-height="1080" data-duration="15" data-fps="30">
    <canvas id="carbon-canvas"></canvas>
    <div id="overlay">
      <div class="header-strip">
        <div class="specimen-chip"><span class="specimen-idx">${sp.index}</span><span>${sp.name}</span></div>
        <div class="carbon-sig">Gemini 4 Carbon · High</div>
      </div>
      <div id="slate-card">
        <div id="slate-step">BEAT 01 / 04</div>
        <div id="slate-head"></div>
        <div id="slate-body"></div>
        <div class="bar-track"><div id="slate-bar"></div></div>
      </div>
    </div>
    <audio id="sfx-track" src="./sfx.wav" data-start="0" data-duration="15"></audio>
  </div>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.12.7/dist/gsap.min.js"></script>
  <script>
    (function () {
      window.__timelines = window.__timelines || {};
      var tl = gsap.timeline({ paused: true });
      tl.to({}, {
        duration: 15,
        ease: 'none',
        onUpdate: function () {
          var t = tl.time();
          window.__hfThreeTime = t;
          window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: t } }));
        },
      });
      window.__timelines['${sp.id}'] = tl;
    })();
  </script>
  <script type="module" src="./scene.js"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  console.log('Scaffolded Carbon:', sp.id);
}
