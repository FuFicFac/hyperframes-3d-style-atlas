// 02 · Paper Pop-Up — Gemini 4 Carbon (High)
// "A mid-century pop-up book lies open on a warm plank table" — "A short history of AI" in 4 spreads.
import {
  THREE,
  initCarbonStage,
  createPrng,
  paintTexture,
  paintNormalMap,
  clamp,
  mix,
  smooth,
  quintic,
  springOut,
  sampleCamera,
} from './carbon-core.js';

const CHAPTERS = [
  { t: 0.4, dur: 3.2, title: 'Spread I · 1956 Symbolic Logic', sub: 'Spinning tape reels, punch cards, and hand-coded rule trees' },
  { t: 3.9, dur: 3.3, title: 'Spread II · 1986 Connectionism', sub: 'Layered paper neurons link up to learn from examples' },
  { t: 7.5, dur: 3.3, title: 'Spread III · 2017 Attention', sub: 'Golden arches connect related words across the whole sentence' },
  { t: 11.1, dur: 3.5, title: 'Spread IV · Generative Worlds', sub: 'A multi-plane paper cosmos rises out of the open book' },
];

const { scene, camera, start } = initCarbonStage({
  bg: 0xf4ece0,
  fov: 32,
  exposure: 1.02,
  fog: { color: 0xf4ece0, density: 0.01 },
  ibl: { top: 0xfff8eb, key: 0xffebc7, fill: 0xdbeafe, ground: 0x7c5332, gain: 0.78 },
  chapters: CHAPTERS,
});

scene.add(new THREE.HemisphereLight(0xfffaf0, 0xc8a27a, 1.05));
const windowKey = new THREE.DirectionalLight(0xfff0d4, 2.35);
windowKey.position.set(-10, 16, 11);
windowKey.castShadow = true;
windowKey.shadow.mapSize.set(2048, 2048);
windowKey.shadow.camera.left = -10;
windowKey.shadow.camera.right = 10;
windowKey.shadow.camera.top = 10;
windowKey.shadow.camera.bottom = -10;
windowKey.shadow.bias = -0.0004;
scene.add(windowKey);

const bounce = new THREE.DirectionalLight(0xdbeafe, 0.7);
bounce.position.set(11, 8, -8);
scene.add(bounce);

// Warm honey-cherry plank table with true Sobel NormalMap wood grain
const rng = createPrng(20202);
const plankColor = paintTexture(1024, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#bd8552';
  ctx.fillRect(0, 0, w, h);
  const rows = 7;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    ctx.fillStyle = r % 2 ? 'rgba(255,235,205,0.06)' : 'rgba(40,18,5,0.06)';
    ctx.fillRect(0, y0, w, rh);
    for (let g = 0; g < 70; g++) {
      const y = y0 + rng() * rh;
      ctx.strokeStyle = '#7f4c22';
      ctx.globalAlpha = 0.07 + rng() * 0.13;
      ctx.lineWidth = 1 + rng() * 2.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.35, y + (rng() - 0.5) * 16, w * 0.7, y + (rng() - 0.5) * 16, w, y + (rng() - 0.5) * 6);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#3d200c';
    ctx.fillRect(0, y0, w, 3);
  }
  ctx.globalAlpha = 1;
}, { repeat: [2.4, 2.4] });

const plankNormal = paintNormalMap(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#888';
  ctx.fillRect(0, 0, w, h);
  const rows = 7, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = '#181818';
    ctx.fillRect(0, r * rh, w, 3);
  }
}, { strength: 2.0, repeat: [2.4, 2.4] });

const table = new THREE.Mesh(
  new THREE.PlaneGeometry(46, 46),
  new THREE.MeshStandardMaterial({ map: plankColor, normalMap: plankNormal, roughness: 0.62, metalness: 0.03 })
);
table.rotation.x = -Math.PI / 2;
table.receiveShadow = true;
scene.add(table);

// Heavy cotton cardstock surface texture
const cottonPaper = paintTexture(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#fcf8ee';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 7000; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(155,135,105,0.06)' : 'rgba(255,255,255,0.09)';
    ctx.fillRect((i * 83) % w, (i * 149) % h, 2, 2);
  }
});

const stockMat = (hex) =>
  new THREE.MeshStandardMaterial({
    color: hex,
    map: cottonPaper,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

// Mid-century screenprint spread art texture
function paintSpreadArt(era, title, accent, side) {
  return paintTexture(1024, 1280, (ctx, w, h) => {
    ctx.fillStyle = '#faf4e6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(46, 50, w - 92, h - 100);
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 2;
    ctx.strokeRect(64, 68, w - 128, h - 136);

    // Mid-century halftone corner geometric motif
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.arc(side === 'L' ? 160 : w - 160, h - 180, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#1c1917';
    ctx.textAlign = 'center';
    ctx.font = '800 38px "Helvetica Neue", Helvetica, sans-serif';
    ctx.fillText(side === 'L' ? era : title.toUpperCase(), w / 2, 134);

    ctx.fillStyle = '#57534e';
    ctx.font = 'italic 26px Georgia, serif';
    ctx.fillText(side === 'L' ? 'Mid-Century Illustrated Edition' : 'Pop-Up Mechanical Plate', w / 2, h - 92);
  }, { clampEdge: true });
}

// Extruded die-cut cardstock helper!
function extrudeCard(shapeFn, hex, depth = 0.07) {
  const sh = new THREE.Shape();
  shapeFn(sh);
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 });
  geo.center();
  const m = new THREE.Mesh(geo, stockMat(hex));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Book assembly
const book = new THREE.Group();
scene.add(book);

const linenMat = new THREE.MeshStandardMaterial({ color: 0x264653, roughness: 0.82 });
const mustardMat = stockMat(0xe9c46a);
const terraMat = stockMat(0xe76f51);
const tealMat = stockMat(0x2a9d8f);
const creamMat = stockMat(0xfefae0);
const charcoalMat = stockMat(0x1d2d44);

[-2.95, 2.95].forEach((x) => {
  const board = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.18, 7.6), linenMat);
  board.position.set(x, 0.09, 0);
  board.castShadow = true;
  board.receiveShadow = true;
  book.add(board);
});
const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 7.6, 18, 1, false, 0, Math.PI), terraMat);
spine.rotation.x = Math.PI / 2;
spine.rotation.z = Math.PI;
spine.position.set(0, 0.18, 0);
book.add(spine);

// Page blocks
[-2.72, 2.72].forEach((x) => {
  const blk = new THREE.Mesh(new THREE.BoxGeometry(5.38, 0.36, 7.05), stockMat(0xf4ede0));
  blk.position.set(x, 0.35, 0);
  blk.castShadow = true;
  blk.receiveShadow = true;
  book.add(blk);
});

const spreadTextures = [
  { L: paintSpreadArt('1956 · ERA I', 'Symbolic Logic', '#e76f51', 'L'), R: paintSpreadArt('1956 · ERA I', 'Symbolic Logic', '#e76f51', 'R') },
  { L: paintSpreadArt('1986 · ERA II', 'Neural Lattice', '#2a9d8f', 'L'), R: paintSpreadArt('1986 · ERA II', 'Neural Lattice', '#2a9d8f', 'R') },
  { L: paintSpreadArt('2017 · ERA III', 'Attention Arches', '#e9c46a', 'L'), R: paintSpreadArt('2017 · ERA III', 'Attention Arches', '#e9c46a', 'R') },
  { L: paintSpreadArt('TODAY · ERA IV', 'Generative Cosmos', '#264653', 'L'), R: paintSpreadArt('TODAY · ERA IV', 'Generative Cosmos', '#264653', 'R') },
];
const matPageL = new THREE.MeshStandardMaterial({ map: spreadTextures[0].L, roughness: 0.85 });
const matPageR = new THREE.MeshStandardMaterial({ map: spreadTextures[0].R, roughness: 0.85 });
const planeL = new THREE.Mesh(new THREE.PlaneGeometry(5.34, 7.0), matPageL);
planeL.rotation.x = -Math.PI / 2;
planeL.position.set(-2.72, 0.54, 0);
planeL.receiveShadow = true;
const planeR = new THREE.Mesh(new THREE.PlaneGeometry(5.34, 7.0), matPageR);
planeR.rotation.x = -Math.PI / 2;
planeR.position.set(2.72, 0.54, 0);
planeR.receiveShadow = true;
book.add(planeL, planeR);

function foldAnchor(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0.54, z);
  return g;
}

const popSpreads = [];

// SPREAD 1: Die-cut Mid-Century Mainframe + Spinning Paper Tape Reels + Folded Punch-Card Cascade
{
  const s = new THREE.Group();
  const mainH = foldAnchor(0, -1.35);
  const cabinet = extrudeCard((sh) => {
    sh.moveTo(-3.4, 0); sh.lineTo(3.4, 0); sh.lineTo(3.1, 2.7); sh.lineTo(-3.1, 2.7); sh.closePath();
  }, 0x2a9d8f, 0.09);
  cabinet.position.y = 1.35;
  mainH.add(cabinet);

  // Twin spinning paper tape reels on mainframe face
  const reels = [];
  [-1.55, 1.55].forEach((rx) => {
    const rg = new THREE.Group();
    rg.position.set(rx, 1.82, 0.11);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 24), creamMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.11, 16), terraMat);
    hub.rotation.x = Math.PI / 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.12), charcoalMat);
    rg.add(wheel, hub, spoke);
    mainH.add(rg);
    reels.push(rg);
  });
  s.userData.reels = reels;
  s.add(mainH);

  // Stepped mid-plane punch cards
  [-2.2, -0.75, 0.75, 2.2].forEach((x, idx) => {
    const ph = foldAnchor(x, 0.35 + (idx % 2) * 0.55);
    const card = extrudeCard((sh) => {
      sh.moveTo(-0.55, 0); sh.lineTo(0.55, 0); sh.lineTo(0.55, 1.45); sh.lineTo(0.32, 1.68); sh.lineTo(-0.55, 1.68); sh.closePath();
    }, idx % 2 ? 0xe9c46a : 0xe76f51, 0.07);
    card.position.y = 0.84;
    ph.add(card);
    s.add(ph);
  });

  book.add(s);
  popSpreads.push(s);
}

// SPREAD 2: 1986 Connectionism — 3 Die-Cut Scalloped Neural Ranks + Interlaced Paper Struts
{
  const s = new THREE.Group();
  const ranks = [-2.6, 0, 2.6];
  const pal = [0x264653, 0x2a9d8f, 0xe76f51];
  ranks.forEach((x, ri) => {
    const h = foldAnchor(x, -0.2);
    const frame = extrudeCard((sh) => {
      sh.moveTo(-0.5, 0); sh.lineTo(0.5, 0); sh.lineTo(0.5, 2.65); sh.lineTo(-0.5, 2.65); sh.closePath();
    }, 0xfefae0, 0.08);
    frame.position.y = 1.32;
    h.add(frame);
    for (let k = 0; k < 3; k++) {
      const node = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.13, 22), stockMat(pal[ri]));
      node.rotation.x = Math.PI / 2;
      node.position.set(0, 0.62 + k * 0.78, 0.06);
      node.castShadow = true;
      h.add(node);
    }
    s.add(h);
  });
  [-1.3, 1.3].forEach((bx) => {
    const bh = foldAnchor(bx, 0.45);
    for (let k = 0; k < 4; k++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 0.06), k % 2 ? mustardMat : terraMat);
      beam.position.set(0, 0.65 + k * 0.5, 0);
      beam.rotation.z = (k - 1.5) * 0.2;
      beam.castShadow = true;
      bh.add(beam);
    }
    s.add(bh);
  });
  book.add(s);
  popSpreads.push(s);
}

// SPREAD 3: 2017 Transformer Attention — Printed Word Pillars + Overhead Golden Paper Arches
{
  const s = new THREE.Group();
  const words = ['THE', 'BANK', 'OF', 'THE', 'RIVER'];
  const wCols = [0x64748b, 0xe76f51, 0x64748b, 0x64748b, 0x2a9d8f];
  words.forEach((wd, i) => {
    const x = (i - 2) * 1.65;
    const z = 0.65 + Math.abs(i - 2) * 0.25;
    const h = foldAnchor(x, z);
    const tex = paintTexture(256, 360, (ctx, cw, ch) => {
      ctx.fillStyle = i === 1 ? '#e76f51' : i === 4 ? '#2a9d8f' : '#fdf8ee';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, cw - 20, ch - 20);
      ctx.fillStyle = i === 1 || i === 4 ? '#ffffff' : '#1c1917';
      ctx.font = '900 58px "Helvetica Neue", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(wd, cw / 2, ch / 2);
    }, { clampEdge: true });
    const card = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.55, 0.09), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
    card.position.y = 0.78;
    card.castShadow = true;
    h.add(card);
    s.add(h);
  });

  // Dramatic pop-up golden attention arches linking BANK (-1.65) to RIVER (+3.30)
  const archH = foldAnchor(0.82, -0.55);
  [2.5, 1.85, 1.25].forEach((rad, ai) => {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(rad, 0.085 - ai * 0.015, 8, 36, Math.PI),
      ai === 0 ? mustardMat : ai === 1 ? terraMat : tealMat
    );
    arch.position.y = 0.45;
    arch.castShadow = true;
    archH.add(arch);
  });
  s.add(archH);
  book.add(s);
  popSpreads.push(s);
}

// SPREAD 4: Today — 4-Tier Mid-Century Paper Metropolis, Rocket Spire & Pleated Starburst Sun
{
  const s = new THREE.Group();
  const sunH = foldAnchor(0, -1.95);
  for (let r = 0; r < 11; r++) {
    const a = ((r / 10) - 0.5) * Math.PI * 0.88;
    const ray = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.15, 0.05), r % 2 ? mustardMat : terraMat);
    ray.position.set(Math.sin(a) * 1.4, 1.35 + Math.cos(a) * 0.85, 0);
    ray.rotation.z = -a;
    ray.castShadow = true;
    sunH.add(ray);
  }
  s.add(sunH);

  // Skyline silhouettes
  [
    [-2.9, -0.9, 1.0, 2.2, 0x264653],
    [-1.55, -1.0, 1.15, 2.85, 0x2a9d8f],
    [0.0, -0.85, 1.25, 3.35, 0xe76f51],
    [1.55, -1.0, 1.15, 2.75, 0x1d3557],
    [2.9, -0.9, 1.0, 2.15, 0xe9c46a],
  ].forEach(([x, z, w, th, hex]) => {
    const h = foldAnchor(x, z);
    const bld = new THREE.Mesh(new THREE.BoxGeometry(w, th, 0.12), stockMat(hex));
    bld.position.y = th / 2;
    bld.castShadow = true;
    h.add(bld);
    for (let wy = 0.55; wy < th - 0.35; wy += 0.45) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.16, 0.15), creamMat);
      win.position.y = wy;
      h.add(win);
    }
    s.add(h);
  });

  // Foreground folded paper hills & mid-century rocket!
  const fg = foldAnchor(0, 1.05);
  const hill = extrudeCard((sh) => {
    sh.moveTo(-3.4, 0);
    sh.quadraticCurveTo(-1.7, 0.95, 0, 0.55);
    sh.quadraticCurveTo(1.7, 1.05, 3.4, 0);
    sh.closePath();
  }, 0x52b788, 0.1);
  hill.position.y = 0.4;
  fg.add(hill);
  s.add(fg);

  book.add(s);
  popSpreads.push(s);
}

// Turning page leaf
const pagePivot = new THREE.Group();
pagePivot.position.set(0, 0.57, 0);
const pageSheet = new THREE.Mesh(new THREE.BoxGeometry(5.34, 0.045, 7.0), stockMat(0xfdf9f0));
pageSheet.position.set(2.67, 0, 0);
pageSheet.castShadow = true;
pagePivot.add(pageSheet);
book.add(pagePivot);

const SHOTS = [
  { t: 0.0, eye: [0.0, 7.9, 11.2], look: [0, 1.3, 0], fov: 33 },
  { t: 3.5, eye: [-3.1, 5.9, 9.6], look: [0, 1.35, -0.1], fov: 32 },
  { t: 7.2, eye: [3.1, 5.7, 9.5], look: [0, 1.4, 0.0], fov: 32 },
  { t: 11.0, eye: [-1.8, 5.3, 9.8], look: [0, 1.6, -0.2], fov: 33 },
  { t: 15.0, eye: [0.0, 6.6, 11.4], look: [0, 1.45, 0], fov: 34 },
];

const WINDOWS = [
  [0.15, 3.62],
  [3.78, 7.22],
  [7.38, 10.82],
  [10.98, 15.2],
];

start((t) => {
  const shot = sampleCamera(SHOTS, t);
  camera.position.set(...shot.eye);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);

  let idx = 0;
  if (t >= 3.85) idx = 1;
  if (t >= 7.45) idx = 2;
  if (t >= 11.05) idx = 3;
  matPageL.map = spreadTextures[idx].L;
  matPageR.map = spreadTextures[idx].R;

  if (popSpreads[0].userData.reels) {
    popSpreads[0].userData.reels.forEach((r, ri) => { r.rotation.z = t * (ri ? -2.4 : 2.4); });
  }

  let flipping = false;
  for (const ft of [3.52, 7.12, 10.72]) {
    if (t >= ft && t <= ft + 0.66) {
      pagePivot.visible = true;
      pagePivot.rotation.z = quintic(ft, ft + 0.66, t) * Math.PI;
      flipping = true;
      break;
    }
  }
  if (!flipping) pagePivot.visible = false;

  popSpreads.forEach((sp, si) => {
    const [t0, t1] = WINDOWS[si];
    const up = springOut(clamp((t - t0) / 0.85));
    const down = si < 3 ? 1 - smooth(t1 - 0.34, t1, t) : 1;
    const amt = clamp(up * down, 0, 1.08);
    sp.visible = amt > 0.01;
    sp.children.forEach((h, hi) => {
      const u = clamp(amt - hi * 0.03, 0, 1.04);
      h.rotation.x = mix(-Math.PI * 0.49, 0, clamp(u, 0, 1));
      h.scale.y = Math.max(0.01, u);
    });
  });
});
