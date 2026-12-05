// Gemini 4 Neon — Clean-Room HyperFrames HTML Wrapper Generator
// Generates a lint-clean 1920x1080 15-second index.html for any style folder.
import fs from 'node:fs';
import path from 'node:path';

export function writeStyleHtml(dir, { id, badge, accent = '#38bdf8', darkCaption = true }) {
  const pillBg = darkCaption ? 'rgba(10, 14, 24, 0.78)' : 'rgba(255, 252, 246, 0.90)';
  const pillText = darkCaption ? '#f8fafc' : '#18181b';
  const pillSub = darkCaption ? 'rgba(226, 232, 240, 0.78)' : 'rgba(39, 39, 42, 0.74)';
  const pillBorder = darkCaption ? 'rgba(255, 255, 255, 0.16)' : 'rgba(24, 24, 27, 0.14)';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${badge} — Gemini 4 Neon</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #0a0c12; }
    #root {
      position: relative;
      width: 100%;
      height: 100%;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif;
    }
    #three-layer {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    #hud {
      position: absolute;
      inset: 0;
      pointer-events: none;
      padding: 56px 72px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .style-badge {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 10px 20px;
      border-radius: 999px;
      background: ${pillBg};
      border: 1.5px solid ${pillBorder};
      color: ${pillText};
      font-size: 18px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      backdrop-filter: blur(12px);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
    }
    .badge-dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: ${accent};
      box-shadow: 0 0 14px ${accent};
    }
    .model-tag {
      padding: 10px 18px;
      border-radius: 999px;
      background: ${pillBg};
      border: 1.5px solid ${pillBorder};
      color: ${pillSub};
      font-size: 16px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      backdrop-filter: blur(12px);
    }
    #caption-pill {
      align-self: flex-start;
      max-width: 980px;
      padding: 24px 34px;
      border-radius: 20px;
      background: ${pillBg};
      border: 1.5px solid ${pillBorder};
      border-left: 6px solid ${accent};
      backdrop-filter: blur(16px);
      box-shadow: 0 20px 48px rgba(0, 0, 0, 0.32);
      opacity: 0;
    }
    #caption-text {
      color: ${pillText};
      font-size: 42px;
      font-weight: 800;
      letter-spacing: -0.02em;
      line-height: 1.15;
    }
    #caption-sub {
      margin-top: 8px;
      color: ${pillSub};
      font-size: 23px;
      font-weight: 500;
      line-height: 1.3;
    }
  </style>
</head>
<body>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080" data-duration="15" data-fps="30">
    <canvas id="three-layer"></canvas>
    <div id="hud">
      <div class="top-bar">
        <div class="style-badge"><span class="badge-dot"></span><span>${badge}</span></div>
        <div class="model-tag">Gemini 4 Neon</div>
      </div>
      <div id="caption-pill">
        <div id="caption-text"></div>
        <div id="caption-sub"></div>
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
      window.__timelines['${id}'] = tl;
    })();
  </script>
  <script type="module" src="./scene.js"></script>
</body>
</html>
`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
}
