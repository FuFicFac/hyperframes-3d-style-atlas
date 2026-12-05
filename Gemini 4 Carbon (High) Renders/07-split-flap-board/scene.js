// 07 · Split-Flap Board — Gemini 4 Carbon (High)
// "A mechanical railway/airport departure board hanging in a dim hall" — "What can AI do today?"
// Matte-satin Solari PVC flaps (zero reflection washout!) inside a brushed-steel & brass concourse frame.
import {
  THREE,
  initCarbonStage,
  paintTexture,
  quintic,
  sampleCamera,
} from './carbon-core.js';

const CHAPTERS = [
  { t: 0.4, dur: 4.0, title: 'Wave I · Core Text & Code', sub: 'Drafting, coding, translating, and structured analysis' },
  { t: 4.6, dur: 4.1, title: 'Wave II · Multimodal Agents', sub: 'Vision, live speech, tool execution, and grounded search' },
  { t: 9.0, dur: 5.6, title: 'Wave III · Human + AI Pair', sub: 'Verification, ethics, taste, and shipping 10x faster together' },
];

const { scene, camera, start } = initCarbonStage({
  bg: 0x0b0e14,
  fov: 32,
  exposure: 1.04,
  fog: { color: 0x0b0e14, density: 0.015 },
  ibl: { top: 0xffe8c2, key: 0xfff0d4, fill: 0x93c5fd, ground: 0x0d1017, gain: 0.48 },
  chapters: CHAPTERS,
});

scene.add(new THREE.HemisphereLight(0xfff3db, 0x1e293b, 0.78));
[-3.8, 3.8].forEach((lx) => {
  const sp = new THREE.SpotLight(0xfff5e0, 52, 28, Math.PI * 0.4, 0.6, 1.15);
  sp.position.set(lx, 7.6, 7.2);
  sp.target.position.set(lx * 0.5, 0.2, 0);
  sp.castShadow = true;
  scene.add(sp, sp.target);
});

// Vaulted dark-stone terminal hall wall
const hallWall = new THREE.Mesh(
  new THREE.PlaneGeometry(42, 24),
  new THREE.MeshStandardMaterial({ color: 0x141821, roughness: 0.92 })
);
hallWall.position.z = -1.75;
scene.add(hallWall);

for (let k = -7; k <= 7; k++) {
  const pilaster = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 20, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x1c2230, roughness: 0.78 })
  );
  pilaster.position.set(k * 1.65, 0, -1.6);
  scene.add(pilaster);
}

const board = new THREE.Group();
board.position.y = 0.3;
scene.add(board);

const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.86 });
const darkChassis = new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.45, metalness: 0.62 });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.28, metalness: 0.85 });

// Twin ceiling suspension struts
[-5.2, 5.2].forEach((sx) => {
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 5.4, 16), steelMat);
  rod.position.set(sx, 5.2, -0.35);
  board.add(rod);
});

// Outer Solari cabinet + brushed aluminum inner bezel
const cabinet = new THREE.Mesh(new THREE.BoxGeometry(13.4, 5.65, 0.82), darkChassis);
cabinet.position.z = -0.38;
cabinet.castShadow = true;
board.add(cabinet);

const bezel = new THREE.Mesh(new THREE.BoxGeometry(13.05, 5.3, 0.1), steelMat);
bezel.position.z = -0.02;
board.add(bezel);

const innerPlate = new THREE.Mesh(
  new THREE.BoxGeometry(12.8, 5.05, 0.12),
  new THREE.MeshStandardMaterial({ color: 0x0d1016, roughness: 0.88 })
);
innerPlate.position.z = 0.0;
board.add(innerPlate);

// Top Printed Solari Column Legend Bar
const legendTex = paintTexture(1400, 108, (ctx, w, h) => {
  ctx.fillStyle = '#11151d';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#facc15';
  ctx.font = '800 40px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText('NO.', 34, h / 2);
  ctx.fillText('CAPABILITY · DEPARTURES', 175, h / 2);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('STATUS', w - 42, h / 2);
}, { clampEdge: true });
const legendBar = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 0.52), new THREE.MeshBasicMaterial({ map: legendTex }));
legendBar.position.set(0, 2.15, 0.08);
board.add(legendBar);

// Matte-Satin PVC Flap Texture Cache (roughness 0.84, metalness 0.02 -> crisp zero-glare legibility!)
const CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&+!.-';
const texMap = new Map();

function flapTex(ch, bg, fg) {
  const k = `${ch}|${bg}|${fg}`;
  if (texMap.has(k)) return texMap.get(k);
  const mk = (topHalf) =>
    paintTexture(128, 96, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.fillStyle = fg;
      ctx.font = '800 118px "Helvetica Neue", Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, w / 2, topHalf ? h : 0);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, topHalf ? h - 4 : 0, w, 4);
    }, { clampEdge: true });
  const res = { top: mk(true), bot: mk(false) };
  texMap.set(k, res);
  return res;
}

const ROWS = 4;
const COLS = 20;
const WAVES = [
  {
    t: 0.45,
    numBg: '#27272a',
    statBg: '#065f46',
    statFg: '#ecfdf5',
    rows: [
      '01 DRAFT & EDIT FAST',
      '02 WRITE CODE  READY',
      '03 TRANSLATE    LIVE',
      '04 PARSE DATA  READY',
    ],
  },
  {
    t: 4.5,
    numBg: '#1e3a8a',
    statBg: '#0369a1',
    statFg: '#f0f9ff',
    rows: [
      '05 SEE IMAGES  MULTI',
      '06 HEAR VOICE   REAL',
      '07 RUN TOOLS   AGENT',
      '08 WEB SEARCH   LIVE',
    ],
  },
  {
    t: 8.9,
    numBg: '#78350f',
    statBg: '#b45309',
    statFg: '#fefce8',
    rows: [
      '09 FACT CHECK  HUMAN',
      '10 TASTE+CRAFT HUMAN',
      '11 DEEP PLAN    PAIR',
      '12 SHIP WORK    10X!',
    ],
  },
];

const cells = [];
const cw = 0.54, ch = 0.84, hh = ch * 0.48;
const x0 = -((COLS - 1) * 0.605) / 2;
const y0 = 1.2;

const pvcProps = { roughness: 0.85, metalness: 0.02, envMapIntensity: 0.18 };

for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const g = new THREE.Group();
    g.position.set(x0 + c * 0.605, y0 - r * 1.02, 0.09);

    const topMat = new THREE.MeshStandardMaterial(pvcProps);
    const botMat = new THREE.MeshStandardMaterial(pvcProps);
    const fFrontMat = new THREE.MeshStandardMaterial(pvcProps);
    const fBackMat = new THREE.MeshStandardMaterial(pvcProps);

    const topP = new THREE.Mesh(new THREE.PlaneGeometry(cw, hh), topMat);
    topP.position.y = hh * 0.52;
    const botP = new THREE.Mesh(new THREE.PlaneGeometry(cw, hh), botMat);
    botP.position.y = -hh * 0.52;

    const leaf = new THREE.Group();
    leaf.position.z = 0.015;
    const lf = new THREE.Mesh(new THREE.PlaneGeometry(cw, hh), fFrontMat);
    lf.position.y = hh * 0.52;
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(cw, hh), fBackMat);
    lb.position.y = hh * 0.52;
    lb.rotation.x = Math.PI;
    leaf.add(lf, lb);

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, cw, 6), brassMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.z = 0.016;

    g.add(topP, botP, leaf, axle);
    board.add(g);
    cells.push({ r, c, topMat, botMat, fFrontMat, fBackMat, leaf });
  }
}

const SHOTS = [
  { t: 0.0, eye: [-1.8, 0.5, 15.2], look: [0, 0.15, 0], fov: 33 },
  { t: 4.4, eye: [2.1, 0.65, 14.4], look: [0.1, 0.18, 0], fov: 32 },
  { t: 8.8, eye: [-1.6, 0.15, 14.4], look: [-0.1, 0.12, 0], fov: 32 },
  { t: 15.0, eye: [0.6, 0.35, 15.0], look: [0, 0.15, 0], fov: 33 },
];

function styleForCol(w, col) {
  if (col < 2) return [w.numBg, '#fde68a'];
  if (col >= 15) return [w.statBg, w.statFg];
  return ['#151922', '#f8fafc'];
}

start((t) => {
  const shot = sampleCamera(SHOTS, t);
  camera.position.set(...shot.eye);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);

  let wi = 0;
  for (let i = 0; i < WAVES.length; i++) if (t >= WAVES[i].t) wi = i;
  const cur = WAVES[wi];
  const prv = WAVES[Math.max(0, wi - 1)];

  for (const cl of cells) {
    const chNow = (cur.rows[cl.r][cl.c] || ' ').toUpperCase();
    const chOld = wi === 0 ? ' ' : (prv.rows[cl.r][cl.c] || ' ').toUpperCase();
    const [bgNow, fgNow] = styleForCol(cur, cl.c);
    const [bgOld, fgOld] = wi === 0 ? ['#151922', '#f8fafc'] : styleForCol(prv, cl.c);

    const local = t - (cur.t + cl.r * 0.14 + cl.c * 0.03);
    const nFlips = chNow === chOld && bgNow === bgOld ? 0 : 4;
    const dt = 0.12;

    if (local <= 0 || nFlips === 0) {
      const tx = local <= 0 ? flapTex(chOld, bgOld, fgOld) : flapTex(chNow, bgNow, fgNow);
      cl.topMat.map = tx.top; cl.botMat.map = tx.bot; cl.leaf.visible = false;
    } else if (local >= nFlips * dt) {
      const tx = flapTex(chNow, bgNow, fgNow);
      cl.topMat.map = tx.top; cl.botMat.map = tx.bot; cl.leaf.visible = false;
    } else {
      const s = Math.floor(local / dt);
      const f = (local % dt) / dt;
      const stepTex = (k) => {
        if (k <= 0) return flapTex(chOld, bgOld, fgOld);
        if (k >= nFlips) return flapTex(chNow, bgNow, fgNow);
        const idx = (CHARS.indexOf(chNow) + (nFlips - k) * 6 + cl.c * 3) % CHARS.length;
        return flapTex(CHARS[Math.max(0, idx)], bgNow, fgNow);
      };
      const a = stepTex(s), b = stepTex(s + 1);
      cl.topMat.map = b.top;
      cl.botMat.map = a.bot;
      cl.fFrontMat.map = a.top;
      cl.fBackMat.map = b.bot;
      cl.leaf.visible = true;
      cl.leaf.rotation.x = quintic(0, 1, f) * Math.PI;
    }
  }
});
