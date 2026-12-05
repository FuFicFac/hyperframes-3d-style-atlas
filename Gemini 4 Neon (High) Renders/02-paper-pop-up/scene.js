// 02 · Paper Pop-Up (HIGH) — "A Short History of AI" (Illustrated Mid-Century Cardstock Pop-Up Book)
import {
  THREE,
  createStage,
  makeWoodTextures,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutBack,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.2, title: 'Chapter I · 1956 Logic', sub: 'Hand-written symbolic rules and punch-card mainframes' },
  { t: 3.9, dur: 3.3, title: 'Chapter II · 1986 Neural Nets', sub: 'Multi-layer webs learn patterns directly from examples' },
  { t: 7.5, dur: 3.3, title: 'Chapter III · 2017 Attention', sub: 'Transformers link every word across the entire page' },
  { t: 11.1, dur: 3.5, title: 'Chapter IV · Generative Worlds', sub: 'Models sculpt living scenes, code, and music from imagination' },
];

const stage = createStage({
  bg: 0xf3ece0,
  fov: 34,
  exposure: 1.04,
  fog: { color: 0xf3ece0, density: 0.011 },
  env: true,
  envOptions: { warm: 0xfff0d4, cool: 0xdbeafe, floor: 0x7c5836, intensity: 0.85 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Warm afternoon sunlit study lighting
scene.add(new THREE.HemisphereLight(0xfffaf0, 0xc9a882, 1.15));
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
sun.position.set(-10, 16, 11);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -10;
sun.shadow.camera.right = 10;
sun.shadow.camera.top = 10;
sun.shadow.camera.bottom = -10;
sun.shadow.bias = -0.0005;
scene.add(sun);

const fill = new THREE.DirectionalLight(0xdbeafe, 0.72);
fill.position.set(12, 9, -8);
scene.add(fill);

// Warm oak plank study table with bump grain
const wood = makeWoodTextures({ base: '#bc8a5a', grain: '#7f5027', planks: 8, seed: 202 });
wood.map.repeat.set(2.5, 2.5);
wood.bump.repeat.set(2.5, 2.5);
const table = new THREE.Mesh(
  new THREE.PlaneGeometry(46, 46),
  new THREE.MeshStandardMaterial({ map: wood.map, bumpMap: wood.bump, bumpScale: 0.08, roughness: 0.68, metalness: 0.04 })
);
table.rotation.x = -Math.PI / 2;
table.receiveShadow = true;
scene.add(table);

// Desk storytelling props: Brass magnifying glass & fountain pen beside the book!
const brassMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.24, metalness: 0.88 });
const ebonyMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.35, metalness: 0.15 });

const mag = new THREE.Group();
mag.position.set(-7.1, 0.14, 1.9);
mag.rotation.y = 0.55;
const magRim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.08, 16, 36), brassMat);
magRim.rotation.x = Math.PI / 2;
const magLens = new THREE.Mesh(
  new THREE.CylinderGeometry(0.88, 0.88, 0.05, 28),
  new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.35 })
);
const magHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.75, 14), ebonyMat);
magHandle.rotation.z = Math.PI / 2;
magHandle.position.set(-1.75, 0, 0);
mag.add(magRim, magLens, magHandle);
scene.add(mag);

// Fibrous cardstock paper material generator
const paperGrain = makeCanvasTexture(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#fdf9f0';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 6500; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(160,140,110,0.06)' : 'rgba(255,255,255,0.09)';
    ctx.fillRect((i * 73) % w, (i * 137) % h, 2, 2);
  }
});
const cardMat = (hex) =>
  new THREE.MeshStandardMaterial({
    color: hex,
    map: paperGrain,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

// Illustrated printed book page texture generator (looks like an authentic collector's edition pop-up book!)
function makePageTex(chapterRoman, year, headline, side) {
  return makeCanvasTexture(1024, 1280, (ctx, w, h) => {
    ctx.fillStyle = '#fbf6ea';
    ctx.fillRect(0, 0, w, h);
    // Paper aging vignette
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, 180, w * 0.5, h * 0.5, w * 0.82);
    vg.addColorStop(0, 'rgba(255,255,255,0)');
    vg.addColorStop(1, 'rgba(160,128,84,0.16)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    // Double vintage editorial frame border
    ctx.strokeStyle = '#8c6d46';
    ctx.lineWidth = 6;
    ctx.strokeRect(48, 52, w - 96, h - 104);
    ctx.lineWidth = 2;
    ctx.strokeRect(64, 68, w - 128, h - 136);
    // Decorative compass/rule graphic
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 36px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(side === 'left' ? `CHAPTER ${chapterRoman}  ·  ${year}` : headline.toUpperCase(), w / 2, 138);
    ctx.strokeStyle = '#c84b31';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.25, 166);
    ctx.lineTo(w * 0.75, 166);
    ctx.stroke();

    // Subtle mid-century diagram lines & printed footers
    ctx.strokeStyle = 'rgba(30, 58, 95, 0.16)';
    ctx.lineWidth = 2;
    for (let r = 1; r <= 5; r++) {
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.52, r * 68, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#645440';
    ctx.font = 'italic 28px Georgia, serif';
    ctx.fillText(side === 'left' ? 'A Short History of Artificial Intelligence' : 'Gemini 4 Neon · Archival Folio', w / 2, h - 98);
  });
}

// Hardcover cloth-bound book base with brass corner protectors & crimson bookmark ribbon
const book = new THREE.Group();
scene.add(book);

const clothCoverMat = new THREE.MeshStandardMaterial({ color: 0x1b365d, roughness: 0.78 });
[-2.95, 2.95].forEach((x) => {
  const cov = new THREE.Mesh(new THREE.BoxGeometry(5.75, 0.18, 7.5), clothCoverMat);
  cov.position.set(x, 0.09, 0);
  cov.castShadow = true;
  cov.receiveShadow = true;
  book.add(cov);
});
// Gilded brass corner caps
[[-5.8, -3.7], [-5.8, 3.7], [5.8, -3.7], [5.8, 3.7]].forEach(([cx, cz]) => {
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.45), brassMat);
  cap.position.set(cx, 0.1, cz);
  book.add(cap);
});

const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 7.5, 18, 1, false, 0, Math.PI), clothCoverMat);
spine.rotation.x = Math.PI / 2;
spine.rotation.z = Math.PI;
spine.position.set(0, 0.18, 0);
book.add(spine);

// Layered thick cardstock page stacks
const leftStack = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.38, 7.0), cardMat(0xf5eee0));
leftStack.position.set(-2.7, 0.36, 0);
leftStack.castShadow = true;
leftStack.receiveShadow = true;
book.add(leftStack);

const rightStack = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.38, 7.0), cardMat(0xf5eee0));
rightStack.position.set(2.7, 0.36, 0);
rightStack.castShadow = true;
rightStack.receiveShadow = true;
book.add(rightStack);

// Silk crimson bookmark ribbon draping off the bottom spine
const ribbonCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0.56, 3.2),
  new THREE.Vector3(0.25, 0.48, 3.85),
  new THREE.Vector3(0.55, 0.04, 4.55),
  new THREE.Vector3(0.8, 0.02, 5.2),
]);
const ribbon = new THREE.Mesh(
  new THREE.TubeGeometry(ribbonCurve, 24, 0.075, 8, false),
  new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.55 })
);
ribbon.scale.set(1.6, 0.22, 1);
book.add(ribbon);

// Dynamic printed page surfaces on left & right open spread
const pageTexSets = [
  { L: makePageTex('I', '1956', 'Logic & Rules', 'left'), R: makePageTex('I', '1956', 'Logic & Rules', 'right') },
  { L: makePageTex('II', '1986', 'Neural Nets', 'left'), R: makePageTex('II', '1986', 'Neural Nets', 'right') },
  { L: makePageTex('III', '2017', 'Attention', 'left'), R: makePageTex('III', '2017', 'Attention', 'right') },
  { L: makePageTex('IV', 'TODAY', 'Generative Worlds', 'left'), R: makePageTex('IV', 'TODAY', 'Generative Worlds', 'right') },
];
const leftPageMat = new THREE.MeshStandardMaterial({ map: pageTexSets[0].L, roughness: 0.85 });
const rightPageMat = new THREE.MeshStandardMaterial({ map: pageTexSets[0].R, roughness: 0.85 });
const leftPage = new THREE.Mesh(new THREE.PlaneGeometry(5.32, 6.96), leftPageMat);
leftPage.rotation.x = -Math.PI / 2;
leftPage.position.set(-2.7, 0.556, 0);
leftPage.receiveShadow = true;
const rightPage = new THREE.Mesh(new THREE.PlaneGeometry(5.32, 6.96), rightPageMat);
rightPage.rotation.x = -Math.PI / 2;
rightPage.position.set(2.7, 0.556, 0);
rightPage.receiveShadow = true;
book.add(leftPage, rightPage);

function makeFoldGroup(x, z) {
  const hinge = new THREE.Group();
  hinge.position.set(x, 0.56, z);
  return hinge;
}

function addCardPart(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const spreads = [];

// SPREAD 1: 1956 Logic & Rules — Layered Vintage Mainframe Cabinets, Perforated Punch-Card Arch & Brass Logic Gears
{
  const g = new THREE.Group();
  const teal = cardMat(0x0f766e);
  const cream = cardMat(0xfef3c7);
  const vermilion = cardMat(0xdc2626);
  const navy = cardMat(0x1e293b);
  const sage = cardMat(0x5eead4);

  // Back scalloped architectural arch
  const backH = makeFoldGroup(0, -1.8);
  addCardPart(backH, new THREE.BoxGeometry(8.2, 2.7, 0.08), teal, 0, 1.35, 0);
  addCardPart(backH, new THREE.CylinderGeometry(2.1, 2.1, 0.09, 28, 1, false, 0, Math.PI), cream, 0, 2.55, 0.06, Math.PI / 2, 0, Math.PI / 2);
  g.add(backH);

  // 4 layered punch-card mainframe towers with recessed tape reels & punched perforations
  [-2.5, -0.85, 0.85, 2.5].forEach((x, i) => {
    const h = makeFoldGroup(x, -0.35 + (i % 2) * 0.65);
    const towerH = 2.0 + (i === 1 || i === 2 ? 0.55 : 0);
    addCardPart(h, new THREE.BoxGeometry(1.18, towerH, 0.1), i % 2 ? cream : vermilion, 0, towerH / 2, 0);
    // Tape reels on top
    [-0.28, 0.28].forEach((rx) => {
      addCardPart(h, new THREE.CylinderGeometry(0.22, 0.22, 0.14, 18), navy, rx, towerH - 0.36, 0.04, Math.PI / 2);
      addCardPart(h, new THREE.CylinderGeometry(0.08, 0.08, 0.16, 12), sage, rx, towerH - 0.36, 0.04, Math.PI / 2);
    });
    // Punch holes
    for (let r = 0; r < 4; r++) {
      addCardPart(h, new THREE.BoxGeometry(0.18, 0.12, 0.12), navy, -0.26 + (r % 2) * 0.52, 0.35 + r * 0.28, 0.01);
    }
    g.add(h);
  });

  // Foreground folded twin brass logic gears
  const fg = makeFoldGroup(0, 1.45);
  [-0.7, 0.7].forEach((gx, gi) => {
    addCardPart(fg, new THREE.CylinderGeometry(0.68, 0.68, 0.1, 14), gi ? brassMat : cardMat(0xf59e0b), gx, 0.72, 0, Math.PI / 2);
    addCardPart(fg, new THREE.CylinderGeometry(0.24, 0.24, 0.14, 14), navy, gx, 0.72, 0, Math.PI / 2);
  });
  g.add(fg);

  book.add(g);
  spreads.push(g);
}

// SPREAD 2: 1986 Neural Nets — Multi-Tier Paper Cathedral Arches & Interwoven Cardstock Ribbon Bridges
{
  const g = new THREE.Group();
  const cols = [-2.9, 0, 2.9];
  const nodeCounts = [3, 4, 3];
  const mats = [cardMat(0x2563eb), cardMat(0x7c3aed), cardMat(0xea580c)];
  const ribMat = cardMat(0xfde68a);

  // Back fluted paper backdrop
  const back = makeFoldGroup(0, -1.85);
  addCardPart(back, new THREE.BoxGeometry(8.4, 2.9, 0.08), cardMat(0x1e3a8a), 0, 1.45, 0);
  g.add(back);

  cols.forEach((x, ci) => {
    const h = makeFoldGroup(x, -0.35);
    addCardPart(h, new THREE.BoxGeometry(0.95, 2.8, 0.1), cardMat(0xf1f5f9), 0, 1.4, 0);
    for (let n = 0; n < nodeCounts[ci]; n++) {
      const y = 0.55 + n * (1.85 / Math.max(1, nodeCounts[ci] - 1));
      addCardPart(h, new THREE.CylinderGeometry(0.36, 0.36, 0.14, 22), mats[ci], 0, y, 0.07, Math.PI / 2);
      addCardPart(h, new THREE.CylinderGeometry(0.16, 0.16, 0.18, 16), cardMat(0xffffff), 0, y, 0.08, Math.PI / 2);
    }
    g.add(h);
  });

  // Sweeping criss-cross paper synapse ribbons
  [-1.45, 1.45].forEach((bx) => {
    const br = makeFoldGroup(bx, 0.35);
    for (let k = 0; k < 5; k++) {
      addCardPart(br, new THREE.BoxGeometry(2.7, 0.11, 0.06), k % 2 ? ribMat : cardMat(0x38bdf8), 0, 0.55 + k * 0.45, 0, 0, 0, (k - 2) * 0.18);
    }
    g.add(br);
  });

  book.add(g);
  spreads.push(g);
}

// SPREAD 3: 2017 Attention — Pleated Golden Sunburst Prism + 7 Sculpted Paper Word-Towers
{
  const g = new THREE.Group();
  const sunH = makeFoldGroup(0, -1.45);
  // Radial fan of 13 crisp pleated paper rays
  for (let i = 0; i < 13; i++) {
    const a = ((i / 12) - 0.5) * Math.PI * 0.92;
    const m = i % 2 === 0 ? cardMat(0xf59e0b) : cardMat(0x0ea5e9);
    addCardPart(sunH, new THREE.BoxGeometry(0.2, 3.1, 0.06), m, Math.sin(a) * 1.45, 1.45 + Math.cos(a) * 0.85, -0.05, 0, 0, -a);
  }
  addCardPart(sunH, new THREE.OctahedronGeometry(0.9, 0), cardMat(0xfbbf24), 0, 1.75, 0.12);
  g.add(sunH);

  // Semicircular amphitheater of 7 colorful folded paper word-monoliths
  const tCols = [0x0284c7, 0x0d9488, 0xe11d48, 0xf59e0b, 0x7c3aed, 0x0d9488, 0x0284c7];
  tCols.forEach((hex, idx) => {
    const frac = (idx - 3) / 3;
    const x = frac * 3.55;
    const z = 0.75 + Math.abs(frac) * 0.85;
    const h = makeFoldGroup(x, z);
    const th = 1.15 + (idx % 2) * 0.55;
    addCardPart(h, new THREE.BoxGeometry(0.76, th, 0.12), cardMat(hex), 0, th / 2, 0);
    addCardPart(h, new THREE.BoxGeometry(0.46, 0.12, 0.15), cardMat(0xffffff), 0, th - 0.25, 0.01);
    g.add(h);
  });

  book.add(g);
  spreads.push(g);
}

// SPREAD 4: Today Generative Worlds — 5-Layer Panoramic Paper Cityscape + Starburst Sun + Floating Balloons
{
  const g = new THREE.Group();
  // Layer 1: Sky arch & pleated golden starburst sun
  const sky = makeFoldGroup(0, -2.0);
  addCardPart(sky, new THREE.CylinderGeometry(3.8, 3.8, 0.08, 32, 1, false, 0, Math.PI), cardMat(0x38bdf8), 0, 0.05, 0, Math.PI / 2, 0, Math.PI / 2);
  addCardPart(sky, new THREE.CylinderGeometry(0.95, 0.95, 0.11, 24), cardMat(0xfbbf24), 0, 2.85, 0.12, Math.PI / 2);
  g.add(sky);

  // Layer 2: Back skyline towers with bright cutout windows
  const backTowers = [
    [-3.1, -1.0, 0.95, 2.3, 0xe11d48],
    [-1.7, -1.15, 1.1, 3.0, 0x1e3a8a],
    [0.0, -1.05, 1.3, 3.4, 0x0d9488],
    [1.7, -1.15, 1.1, 2.9, 0xf97316],
    [3.1, -1.0, 0.95, 2.2, 0x7c3aed],
  ];
  backTowers.forEach(([x, z, w, th, hex]) => {
    const h = makeFoldGroup(x, z);
    addCardPart(h, new THREE.BoxGeometry(w, th, 0.14), cardMat(hex), 0, th / 2, 0);
    for (let wy = 0.5; wy < th - 0.35; wy += 0.42) {
      addCardPart(h, new THREE.BoxGeometry(w * 0.58, 0.16, 0.17), cardMat(0xfef3c7), 0, wy, 0.01);
    }
    g.add(h);
  });

  // Layer 3: Foreground green park hills, miniature bridges & floating paper hot-air balloons
  const fg = makeFoldGroup(0, 0.95);
  addCardPart(fg, new THREE.BoxGeometry(7.2, 0.72, 0.12), cardMat(0x22c55e), 0, 0.36, 0);
  [-2.3, 2.2].forEach((bx, bi) => {
    addCardPart(fg, new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), cardMat(0xe2e8f0), bx, 1.25, 0.15);
    addCardPart(fg, new THREE.SphereGeometry(0.45, 16, 12), cardMat(bi ? 0xf43f5e : 0xfbbf24), bx, 2.2, 0.15);
    addCardPart(fg, new THREE.BoxGeometry(0.22, 0.18, 0.22), cardMat(0x78350f), bx, 1.62, 0.15);
  });
  g.add(fg);

  book.add(g);
  spreads.push(g);
}

// Animated turning page leaf
const turnPivot = new THREE.Group();
turnPivot.position.set(0, 0.58, 0);
const turnLeaf = new THREE.Mesh(new THREE.BoxGeometry(5.32, 0.05, 6.96), cardMat(0xfdf9f0));
turnLeaf.position.set(2.66, 0, 0);
turnLeaf.castShadow = true;
turnPivot.add(turnLeaf);
book.add(turnPivot);

const CAM_KEYS = [
  { t: 0.0, pos: [0.0, 8.2, 11.4], target: [0, 1.3, 0], fov: 35 },
  { t: 3.5, pos: [-3.2, 6.0, 9.6], target: [0, 1.35, -0.1], fov: 34 },
  { t: 7.2, pos: [3.2, 5.8, 9.5], target: [0, 1.45, -0.1], fov: 34 },
  { t: 11.0, pos: [-1.8, 5.4, 9.8], target: [0, 1.65, -0.2], fov: 35 },
  { t: 15.0, pos: [0.0, 6.8, 11.6], target: [0, 1.5, 0], fov: 36 },
];

const SPREAD_WINDOWS = [
  [0.15, 3.62],
  [3.78, 7.22],
  [7.38, 10.82],
  [10.98, 15.2],
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  // Swap printed open spread graphics smoothly at the midpoint of each page turn
  let activeSpread = 0;
  if (t >= 3.85) activeSpread = 1;
  if (t >= 7.45) activeSpread = 2;
  if (t >= 11.05) activeSpread = 3;
  leftPageMat.map = pageTexSets[activeSpread].L;
  rightPageMat.map = pageTexSets[activeSpread].R;

  const turnTimes = [3.52, 7.12, 10.72];
  let turning = false;
  for (const tt of turnTimes) {
    if (t >= tt && t <= tt + 0.66) {
      const u = smootherstep(tt, tt + 0.66, t);
      turnPivot.visible = true;
      turnPivot.rotation.z = u * Math.PI;
      turning = true;
      break;
    }
  }
  if (!turning) turnPivot.visible = false;

  spreads.forEach((sp, idx) => {
    const [t0, t1] = SPREAD_WINDOWS[idx];
    const open = easeOutBack(clamp((t - t0) / 0.88));
    const close = idx < 3 ? 1 - smoothstep(t1 - 0.34, t1, t) : 1;
    const lift = clamp(open * close, 0, 1.1);
    sp.visible = lift > 0.01;
    sp.children.forEach((hinge, hi) => {
      const staggered = clamp(lift - hi * 0.035, 0, 1.05);
      hinge.rotation.x = lerp(-Math.PI * 0.49, 0, clamp(staggered, 0, 1));
      hinge.scale.y = Math.max(0.01, staggered);
    });
  });
});
