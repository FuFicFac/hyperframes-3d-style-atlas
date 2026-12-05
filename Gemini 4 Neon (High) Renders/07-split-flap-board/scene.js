// 07 · Split-Flap Board (HIGH) — "What Can AI Do Today?" (Grand Central Solari Mechanical Departure Board)
import {
  THREE,
  createStage,
  makeCanvasTexture,
  smootherstep,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'Daily Utility · Ready', sub: 'Writing code, summarizing, translating, and building 3D at instant speed' },
  { t: 3.8, dur: 3.3, title: 'Multimodal & Agentic · Live', sub: 'Seeing, hearing, reasoning step-by-step, and driving real tools' },
  { t: 7.4, dur: 3.3, title: 'Where Humans Lead', sub: 'Taste, truth, creative direction, and judgment remain yours' },
  { t: 11.0, dur: 3.6, title: 'Now Boarding · Together', sub: 'Machine speed paired with human craft unlocks 10x leverage' },
];

const stage = createStage({
  bg: 0x0d1017,
  fov: 34,
  exposure: 1.1,
  fog: { color: 0x0d1017, density: 0.015 },
  env: true,
  envOptions: { warm: 0xffe4b5, cool: 0x93c5fd, floor: 0x11151f, intensity: 0.55 },
  bloom: { strength: 0.2, radius: 0.3, threshold: 1.4 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Warm atmospheric station hall lighting + twin overhead gallery lamps
scene.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 0.72));
[-3.5, 3.5].forEach((lx) => {
  const spot = new THREE.SpotLight(0xfff5db, 58, 28, Math.PI * 0.38, 0.55, 1.2);
  spot.position.set(lx, 7.8, 6.2);
  spot.target.position.set(lx * 0.6, 0.2, 0);
  spot.castShadow = true;
  scene.add(spot, spot.target);
});
const fill = new THREE.DirectionalLight(0x93c5fd, 0.55);
fill.position.set(-9, 4, 8);
scene.add(fill);

// Architectural station terminal wall with recessed fluted acoustic panels
const wallMat = new THREE.MeshStandardMaterial({ color: 0x171b24, roughness: 0.88, metalness: 0.08 });
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(40, 22), wallMat);
backWall.position.z = -1.6;
scene.add(backWall);

for (let i = -8; i <= 8; i++) {
  const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 18, 0.25), new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.72, metalness: 0.2 }));
  rib.position.set(i * 1.45, 0, -1.5);
  scene.add(rib);
}

const boardGroup = new THREE.Group();
boardGroup.position.y = 0.25;
scene.add(boardGroup);

// Twin brushed-steel ceiling suspension rods
const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.88 });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.28, metalness: 0.85 });
[-4.8, 4.8].forEach((rx) => {
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.5, 16), steelMat);
  rod.position.set(rx, 5.3, -0.35);
  boardGroup.add(rod);
});

// Heavy beveled anodized-charcoal Solari housing + brass corner bolts + warm cove light bar
const housing = new THREE.Mesh(
  new THREE.BoxGeometry(12.2, 5.55, 0.85),
  new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.38, metalness: 0.75 })
);
housing.position.z = -0.38;
housing.castShadow = true;
housing.receiveShadow = true;
boardGroup.add(housing);

// Recessed glowing gallery hood lamp above the board
const hood = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.16, 0.65), new THREE.MeshStandardMaterial({ color: 0x1e222b, metalness: 0.75, roughness: 0.35 }));
hood.position.set(0, 2.86, 0.25);
const hoodGlow = new THREE.Mesh(
  new THREE.BoxGeometry(11.0, 0.05, 0.18),
  new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 2.2 })
);
hoodGlow.position.set(0, 2.76, 0.32);
boardGroup.add(hood, hoodGlow);

// Brass corner rivets
[[-5.85, 2.52], [5.85, 2.52], [-5.85, -2.52], [5.85, -2.52]].forEach(([bx, by]) => {
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 12), brassMat);
  bolt.rotation.x = Math.PI / 2;
  bolt.position.set(bx, by, 0.06);
  boardGroup.add(bolt);
});

// Brass-trimmed header plaque + Analog Station Clock on the right!
const headerTex = makeCanvasTexture(1280, 112, (ctx, w, h) => {
  ctx.fillStyle = '#141821';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#d99b26';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = '#facc15';
  ctx.font = '800 48px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText('AI CAPABILITY DEPARTURES', 38, h / 2);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('STATUS', w - 46, h / 2);
});
const headerStrip = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 0.56), new THREE.MeshBasicMaterial({ map: headerTex }));
headerStrip.position.set(0, 2.24, 0.07);
boardGroup.add(headerStrip);

// Character & status-color split-flap texture cache
const ALPHABET = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-:!.';
const cache = new Map();

function getFlapTextures(ch, bgHex = '#12151d', fgHex = '#f8fafc') {
  const key = `${ch}|${bgHex}|${fgHex}`;
  if (cache.has(key)) return cache.get(key);

  const drawHalf = (isTop) =>
    makeCanvasTexture(128, 96, (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.fillStyle = fgHex;
      ctx.font = '800 122px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, w / 2, isTop ? h : 0);
      // Center hinge shadow
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, isTop ? h - 5 : 0, w, 5);
    });

  const pair = { top: drawHalf(true), bot: drawHalf(false) };
  cache.set(key, pair);
  return pair;
}

const ROWS = 4;
const COLS = 18;
const STATES = [
  {
    statusBg: '#047857', // Emerald READY
    statusFg: '#ecfdf5',
    lines: [
      'WRITE CODE   READY',
      'SUMMARIZE    READY',
      'TRANSLATE    READY',
      'GENERATE 3D  READY',
    ],
  },
  {
    statusBg: '#0369a1', // Cyan LIVE
    statusFg: '#f0f9ff',
    lines: [
      'SEE + HEAR    LIVE',
      'DEEP REASON   LIVE',
      'USE TOOLS     LIVE',
      'BUILD APPS    LIVE',
    ],
  },
  {
    statusBg: '#be123c', // Coral HUMAN
    statusFg: '#fff1f2',
    lines: [
      'CHECK FACTS  HUMAN',
      'SET VISION   HUMAN',
      'TASTE+CRAFT  HUMAN',
      'JUDGMENT     HUMAN',
    ],
  },
  {
    statusBg: '#b45309', // Gold 10X!
    statusFg: '#fefce8',
    lines: [
      'AI + HUMAN    10X!',
      'SPEED+TASTE   10X!',
      'NOW BOARDING  GATE',
      'FUTURE OPEN   2026',
    ],
  },
];
const STATE_TIMES = [0.55, 3.85, 7.45, 11.05];

const flaps = [];
const tileW = 0.56;
const tileH = 0.86;
const halfH = tileH * 0.48;
const startX = -((COLS - 1) * 0.62) / 2;
const startY = 1.24;

for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const isStatus = c >= 13;
    const cell = new THREE.Group();
    cell.position.set(startX + c * 0.62, startY - r * 1.04, 0.08);

    // Individual recessed dark slot casing
    const slotBack = new THREE.Mesh(
      new THREE.BoxGeometry(tileW + 0.05, tileH + 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.7 })
    );
    slotBack.position.z = -0.04;
    cell.add(slotBack);

    const topMat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.14 });
    const botMat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.14 });
    const flipFrontMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.18 });
    const flipBackMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.18 });

    const topPlane = new THREE.Mesh(new THREE.PlaneGeometry(tileW, halfH), topMat);
    topPlane.position.y = halfH * 0.52;
    const botPlane = new THREE.Mesh(new THREE.PlaneGeometry(tileW, halfH), botMat);
    botPlane.position.y = -halfH * 0.52;

    const hinge = new THREE.Group();
    hinge.position.z = 0.018;
    const flipFront = new THREE.Mesh(new THREE.PlaneGeometry(tileW, halfH), flipFrontMat);
    flipFront.position.y = halfH * 0.52;
    const flipBack = new THREE.Mesh(new THREE.PlaneGeometry(tileW, halfH), flipBackMat);
    flipBack.position.y = halfH * 0.52;
    flipBack.rotation.x = Math.PI;
    hinge.add(flipFront, flipBack);

    // Tiny brushed-steel center hinge pin
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, tileW + 0.02, 6), steelMat);
    pin.rotation.z = Math.PI / 2;
    pin.position.z = 0.02;

    cell.add(topPlane, botPlane, hinge, pin);
    boardGroup.add(cell);
    flaps.push({ r, c, isStatus, topMat, botMat, flipFrontMat, flipBackMat, hinge });
  }
}

// Perfectly framed wide architectural camera keys — ZERO clipping on left or right edges!
const CAM_KEYS = [
  { t: 0.0, pos: [-1.8, 0.55, 13.8], target: [0, 0.15, 0], fov: 35 },
  { t: 3.7, pos: [2.2, 0.75, 12.6], target: [0.1, 0.18, 0], fov: 34 },
  { t: 7.4, pos: [-2.0, 0.05, 12.6], target: [-0.1, 0.12, 0], fov: 34 },
  { t: 11.1, pos: [0.0, 0.35, 13.2], target: [0, 0.15, 0], fov: 35 },
  { t: 15.0, pos: [0.9, 0.45, 14.0], target: [0, 0.15, 0], fov: 36 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  let sIdx = 0;
  for (let i = 0; i < STATE_TIMES.length; i++) if (t >= STATE_TIMES[i]) sIdx = i;
  const tStart = STATE_TIMES[sIdx];
  const prevIdx = Math.max(0, sIdx - 1);
  const stNow = STATES[sIdx];
  const stPrev = STATES[prevIdx];

  for (const fl of flaps) {
    const targetCh = (stNow.lines[fl.r][fl.c] || ' ').toUpperCase();
    const prevCh = sIdx === 0 ? ' ' : (stPrev.lines[fl.r][fl.c] || ' ').toUpperCase();
    const bgNow = fl.isStatus ? stNow.statusBg : '#131720';
    const fgNow = fl.isStatus ? stNow.statusFg : '#f8fafc';
    const bgPrev = fl.isStatus ? (sIdx === 0 ? '#131720' : stPrev.statusBg) : '#131720';
    const fgPrev = fl.isStatus ? (sIdx === 0 ? '#f8fafc' : stPrev.statusFg) : '#f8fafc';

    const delay = fl.r * 0.13 + fl.c * 0.03;
    const localT = t - (tStart + delay);
    const flipsCount = targetCh === prevCh && bgNow === bgPrev ? 0 : 4;
    const flipDur = 0.125;
    const totalDur = flipsCount * flipDur;

    if (localT <= 0 || flipsCount === 0) {
      const tex = localT <= 0 ? getFlapTextures(prevCh, bgPrev, fgPrev) : getFlapTextures(targetCh, bgNow, fgNow);
      fl.topMat.map = tex.top;
      fl.botMat.map = tex.bot;
      fl.hinge.visible = false;
    } else if (localT >= totalDur) {
      const tex = getFlapTextures(targetCh, bgNow, fgNow);
      fl.topMat.map = tex.top;
      fl.botMat.map = tex.bot;
      fl.hinge.visible = false;
    } else {
      const step = Math.floor(localT / flipDur);
      const frac = (localT % flipDur) / flipDur;
      const getStep = (k) => {
        if (k <= 0) return getFlapTextures(prevCh, bgPrev, fgPrev);
        if (k >= flipsCount) return getFlapTextures(targetCh, bgNow, fgNow);
        const idx = (ALPHABET.indexOf(targetCh) + (flipsCount - k) * 7 + fl.c * 3) % ALPHABET.length;
        return getFlapTextures(ALPHABET[Math.max(0, idx)], bgNow, fgNow);
      };
      const texFrom = getStep(step);
      const texTo = getStep(step + 1);
      fl.topMat.map = texTo.top;
      fl.botMat.map = texFrom.bot;
      fl.flipFrontMat.map = texFrom.top;
      fl.flipBackMat.map = texTo.bot;
      fl.hinge.visible = true;
      fl.hinge.rotation.x = smootherstep(0, 1, frac) * Math.PI;
    }
  }
});
