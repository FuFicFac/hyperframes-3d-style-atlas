// 07 · Split-Flap Board — "What Can AI Do Today?" (Mechanical Station Departure Board)
import {
  THREE,
  createStage,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'Daily Utility', sub: 'Writing, coding, summarizing, and translating at instant speed' },
  { t: 3.8, dur: 3.3, title: 'Multimodal & Agentic', sub: 'Seeing, hearing, reasoning, and using real software tools' },
  { t: 7.4, dur: 3.3, title: 'Where Humans Lead', sub: 'Taste, truth, judgment, and choosing what matters next' },
  { t: 11.0, dur: 3.6, title: 'Now Boarding: Together', sub: 'The sharpest results combine machine speed with human craft' },
];

const stage = createStage({
  bg: 0x0f1117,
  fov: 34,
  exposure: 1.08,
  fog: { color: 0x0f1117, density: 0.018 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Warm dim station hall lighting + overhead gallery strip
scene.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 0.7));
const topLight = new THREE.SpotLight(0xfffbeb, 55, 26, Math.PI * 0.36, 0.55, 1.2);
topLight.position.set(0, 7.5, 5.5);
topLight.castShadow = true;
scene.add(topLight);

const sideFill = new THREE.DirectionalLight(0x93c5fd, 0.65);
sideFill.position.set(-8, 4, 6);
scene.add(sideFill);

// Station wall behind the board
const backWall = new THREE.Mesh(
  new THREE.PlaneGeometry(34, 20),
  new THREE.MeshStandardMaterial({ color: 0x181c26, roughness: 0.92 })
);
backWall.position.z = -1.2;
scene.add(backWall);

// Heavy brushed-metal housing for the departure board
const boardGroup = new THREE.Group();
scene.add(boardGroup);

const housing = new THREE.Mesh(
  new THREE.BoxGeometry(11.6, 5.2, 0.75),
  new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.42, metalness: 0.72 })
);
housing.position.z = -0.35;
housing.castShadow = true;
housing.receiveShadow = true;
boardGroup.add(housing);

// Brass header bar
const headerBar = new THREE.Mesh(
  new THREE.BoxGeometry(11.2, 0.55, 0.15),
  new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.6 })
);
headerBar.position.set(0, 2.15, 0.06);
boardGroup.add(headerBar);

// Header text strip
const headerTex = makeCanvasTexture(1024, 96, (ctx, w, h) => {
  ctx.fillStyle = '#181b22';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#facc15';
  ctx.font = '800 44px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText('AI CAPABILITY BOARD', 34, h / 2);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('STATUS', w - 34, h / 2);
});
const headerStrip = new THREE.Mesh(
  new THREE.PlaneGeometry(11.0, 0.5),
  new THREE.MeshBasicMaterial({ map: headerTex })
);
headerStrip.position.set(0, 2.15, 0.145);
boardGroup.add(headerStrip);

// Build character texture cache for crisp Solari split-flap glyphs
const ALPHABET = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-:!.';
const topCache = new Map();
const botCache = new Map();

function getFlapTextures(ch, accent = false) {
  const key = ch + (accent ? '*' : '');
  if (topCache.has(key)) return { top: topCache.get(key), bot: botCache.get(key) };

  const drawHalf = (isTop) =>
    makeCanvasTexture(128, 96, (ctx, w, h) => {
      ctx.fillStyle = accent ? '#b45309' : '#14171f';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.fillStyle = accent ? '#fefce8' : '#f8fafc';
      ctx.font = '800 124px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Offset glyph so top half shows upper half, bottom half shows lower half
      ctx.fillText(ch, w / 2, isTop ? h : 0);
      // Subtle split hinge shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, isTop ? h - 4 : 0, w, 4);
    });

  const tTex = drawHalf(true);
  const bTex = drawHalf(false);
  topCache.set(key, tTex);
  botCache.set(key, bTex);
  return { top: tTex, bot: bTex };
}

// 4 rows x 18 columns of real 3D mechanical split-flaps
const ROWS = 4;
const COLS = 18;
const STATES = [
  [
    'WRITE CODE   READY',
    'SUMMARIZE    READY',
    'TRANSLATE    READY',
    'GENERATE 3D  READY',
  ],
  [
    'SEE + HEAR    LIVE',
    'DEEP REASON   LIVE',
    'USE TOOLS     LIVE',
    'BUILD APPS    LIVE',
  ],
  [
    'CHECK FACTS  HUMAN',
    'SET VISION   HUMAN',
    'TASTE+CRAFT  HUMAN',
    'JUDGMENT     HUMAN',
  ],
  [
    'AI + HUMAN    10X!',
    'SPEED+TASTE   10X!',
    'NOW BOARDING  GATE',
    'FUTURE OPEN   2026',
  ],
];
const STATE_TIMES = [0.6, 3.9, 7.5, 11.1];

const flaps = [];
const tileW = 0.56;
const tileH = 0.84;
const halfH = tileH * 0.48;
const startX = -((COLS - 1) * 0.61) / 2;
const startY = 1.22;

for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const isStatusCol = c >= 13;
    const cell = new THREE.Group();
    cell.position.set(startX + c * 0.61, startY - r * 1.02, 0.08);

    const topMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.1 });
    const botMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.1 });
    const flipFrontMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 });
    const flipBackMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 });

    const topPlane = new THREE.Mesh(new THREE.PlaneGeometry(tileW, halfH), topMat);
    topPlane.position.y = halfH * 0.52;

    const botPlane = new THREE.Mesh(new THREE.PlaneGeometry(tileW, halfH), botMat);
    botPlane.position.y = -halfH * 0.52;

    const hinge = new THREE.Group();
    hinge.position.z = 0.015;
    const flipFront = new THREE.Mesh(new THREE.PlaneGeometry(tileW, halfH), flipFrontMat);
    flipFront.position.y = halfH * 0.52;
    const flipBack = new THREE.Mesh(new THREE.PlaneGeometry(tileW, halfH), flipBackMat);
    flipBack.position.y = halfH * 0.52;
    flipBack.rotation.x = Math.PI;
    hinge.add(flipFront, flipBack);

    cell.add(topPlane, botPlane, hinge);
    boardGroup.add(cell);

    flaps.push({
      r,
      c,
      isStatusCol,
      topMat,
      botMat,
      flipFrontMat,
      flipBackMat,
      hinge,
    });
  }
}

const CAM_KEYS = [
  { t: 0.0, pos: [-2.2, 0.5, 11.4], target: [0, 0.1, 0], fov: 35 },
  { t: 3.7, pos: [2.8, 0.8, 9.6], target: [0.4, 0.15, 0], fov: 34 },
  { t: 7.4, pos: [-2.6, -0.3, 9.4], target: [-0.3, 0.0, 0], fov: 34 },
  { t: 11.1, pos: [0.0, 0.25, 11.2], target: [0, 0.1, 0], fov: 35 },
  { t: 15.0, pos: [0.8, 0.4, 12.2], target: [0, 0.1, 0], fov: 36 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  // Determine current & previous board state
  let sIdx = 0;
  for (let i = 0; i < STATE_TIMES.length; i++) {
    if (t >= STATE_TIMES[i]) sIdx = i;
  }
  const tStart = STATE_TIMES[sIdx];
  const prevIdx = Math.max(0, sIdx - 1);

  for (const fl of flaps) {
    const targetCh = (STATES[sIdx][fl.r][fl.c] || ' ').toUpperCase();
    const prevCh = sIdx === 0 ? ' ' : (STATES[prevIdx][fl.r][fl.c] || ' ').toUpperCase();
    const delay = fl.r * 0.14 + fl.c * 0.032;
    const localT = t - (tStart + delay);

    const flipsCount = targetCh === prevCh ? 0 : 4;
    const flipDur = 0.13;
    const totalDur = flipsCount * flipDur;

    if (localT <= 0 || flipsCount === 0) {
      const ch = localT <= 0 ? prevCh : targetCh;
      const tex = getFlapTextures(ch, fl.isStatusCol);
      fl.topMat.map = tex.top;
      fl.botMat.map = tex.bot;
      fl.hinge.visible = false;
    } else if (localT >= totalDur) {
      const tex = getFlapTextures(targetCh, fl.isStatusCol);
      fl.topMat.map = tex.top;
      fl.botMat.map = tex.bot;
      fl.hinge.visible = false;
    } else {
      const step = Math.floor(localT / flipDur);
      const frac = (localT % flipDur) / flipDur;
      const getStepCh = (k) => {
        if (k <= 0) return prevCh;
        if (k >= flipsCount) return targetCh;
        const idx = (ALPHABET.indexOf(targetCh) + (flipsCount - k) * 7 + fl.c * 3) % ALPHABET.length;
        return ALPHABET[Math.max(0, idx)];
      };
      const chFrom = getStepCh(step);
      const chTo = getStepCh(step + 1);
      const texFrom = getFlapTextures(chFrom, fl.isStatusCol);
      const texTo = getFlapTextures(chTo, fl.isStatusCol);

      fl.topMat.map = texTo.top;
      fl.botMat.map = texFrom.bot;
      fl.flipFrontMat.map = texFrom.top;
      fl.flipBackMat.map = texTo.bot;
      fl.hinge.visible = true;
      fl.hinge.rotation.x = smootherstep(0, 1, frac) * Math.PI;
    }
  }
});
