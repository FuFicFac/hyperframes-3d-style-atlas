// Gemini 4 Neon (High) — Refined HyperFrames HTML Wrapper Generator
import fs from 'node:fs';
import path from 'node:path';

export function writeStyleHtml(dir, { id, badge, accent = '#38bdf8', darkCaption = true }) {
  const pillBg = darkCaption ? 'rgba(8, 12, 22, 0.74)' : 'rgba(255, 253, 248, 0.88)';
  const pillText = darkCaption ? '#f8fafc' : '#141416';
  const pillSub = darkCaption ? 'rgba(226, 232, 240, 0.78)' : 'rgba(39, 39, 42, 0.74)';
  const pillBorder = darkCaption ? 'rgba(255, 255, 255, 0.16)' : 'rgba(20, 20, 22, 0.14)';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${badge} — Gemini 4 Neon (High)</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #07090f; }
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
      padding: 46px 60px;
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
      gap: 10px;
      padding: 9px 18px;
      border-radius: 999px;
      background: ${pillBg};
      border: 1.5px solid ${pillBorder};
      color: ${pillText};
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      backdrop-filter: blur(14px);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.24);
    }
    .badge-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: ${accent};
      box-shadow: 0 0 12px ${accent};
    }
    .model-tag {
      padding: 9px 16px;
      border-radius: 999px;
      background: ${pillBg};
      border: 1.5px solid ${pillBorder};
      color: ${pillSub};
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      backdrop-filter: blur(14px);
    }
    #caption-pill {
      align-self: flex-start;
      max-width: 820px;
      padding: 18px 28px;
      border-radius: 16px;
      background: ${pillBg};
      border: 1.5px solid ${pillBorder};
      border-left: 5px solid ${accent};
      backdrop-filter: blur(18px);
      box-shadow: 0 18px 44px rgba(0, 0, 0, 0.30);
      opacity: 0;
    }
    #caption-text {
      color: ${pillText};
      font-size: 36px;
      font-weight: 800;
      letter-spacing: -0.025em;
      line-height: 1.12;
    }
    #caption-sub {
      margin-top: 6px;
      color: ${pillSub};
      font-size: 20px;
      font-weight: 500;
      line-height: 1.28;
    }
  </style>
</head>
<body>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080" data-duration="15" data-fps="30">
    <canvas id="three-layer"></canvas>
    <div id="hud">
      <div class="top-bar">
        <div class="style-badge"><span class="badge-dot"></span><span>${badge}</span></div>
        <div class="model-tag">Gemini 4 Neon · High</div>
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
