// 02 · Paper Pop-Up — "A Short History of AI" (Four Mid-Century Pop-Up Spreads)
import {
  THREE,
  createStage,
  makeWoodTexture,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutBack,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.2, title: '1956 · Logic & Rules', sub: 'Hand-coded symbols and decision trees open the story' },
  { t: 3.9, dur: 3.3, title: '1986 · Neural Networks', sub: 'Layered connections begin learning patterns from examples' },
  { t: 7.5, dur: 3.3, title: '2017 · Attention', sub: 'Transformers link every word across the entire page' },
  { t: 11.1, dur: 3.5, title: 'Today · Generative Worlds', sub: 'Models dream images, code, and living 3D scenes' },
];

const stage = createStage({
  bg: 0xf4ede1,
  fov: 35,
  exposure: 1.06,
  fog: { color: 0xf4ede1, density: 0.012 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Warm sunlit tabletop lighting
scene.add(new THREE.HemisphereLight(0xfffaf0, 0xd6bfa6, 1.2));
const key = new THREE.DirectionalLight(0xfff3dd, 2.1);
key.position.set(-9, 16, 10);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -10;
key.shadow.camera.right = 10;
key.shadow.camera.top = 10;
key.shadow.camera.bottom = -10;
key.shadow.bias = -0.0005;
scene.add(key);

const fill = new THREE.DirectionalLight(0xdbeafe, 0.7);
fill.position.set(11, 8, -7);
scene.add(fill);

// Warm plank tabletop
const woodTex = makeWoodTexture({ base: '#c99b6d', grain: '#9b6b3e', planks: 7, seed: 22 });
woodTex.repeat.set(2, 2);
const table = new THREE.Mesh(
  new THREE.PlaneGeometry(44, 44),
  new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78, metalness: 0.02 })
);
table.rotation.x = -Math.PI / 2;
table.receiveShadow = true;
scene.add(table);

// Paper texture for cardstock
const paperTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#fcf8ef';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(180,160,130,0.06)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect((i * 73) % w, (i * 137) % h, 2, 2);
  }
});

const paperMat = (hex) =>
  new THREE.MeshStandardMaterial({
    color: hex,
    map: paperTex,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

// Hardcover book base
const book = new THREE.Group();
scene.add(book);

const coverMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.72 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.5 });

const leftCover = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 7.2), coverMat);
leftCover.position.set(-2.9, 0.08, 0);
leftCover.castShadow = true;
leftCover.receiveShadow = true;
book.add(leftCover);

const rightCover = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 7.2), coverMat);
rightCover.position.set(2.9, 0.08, 0);
rightCover.castShadow = true;
rightCover.receiveShadow = true;
book.add(rightCover);

const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 7.2, 16, 1, false, 0, Math.PI), coverMat);
spine.rotation.x = Math.PI / 2;
spine.rotation.z = Math.PI;
spine.position.set(0, 0.16, 0);
book.add(spine);

// Page stacks
const pageStackMat = paperMat(0xf5efe2);
const leftStack = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.34, 6.7), pageStackMat);
leftStack.position.set(-2.65, 0.32, 0);
leftStack.receiveShadow = true;
leftStack.castShadow = true;
book.add(leftStack);

const rightStack = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.34, 6.7), pageStackMat);
rightStack.position.set(2.65, 0.32, 0);
rightStack.receiveShadow = true;
rightStack.castShadow = true;
book.add(rightStack);

// Helper to create a hinged cardstock cutout that folds up from the page
function makeFoldCutout(mesh, x, z, baseH = 0.5) {
  const hinge = new THREE.Group();
  hinge.position.set(x, baseH, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  hinge.add(mesh);
  return hinge;
}

// Four distinct pop-up spreads
const spreads = [];

// SPREAD 1: 1956 Logic & Rules — punch cards, gears, branching tree
{
  const g = new THREE.Group();
  const teal = paperMat(0x0d9488);
  const coral = paperMat(0xe11d48);
  const cream = paperMat(0xfef3c7);
  const navy = paperMat(0x1e293b);

  // Layered paper backdrop arch
  const arch = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.8, 0.08), teal);
  arch.position.set(0, 1.4, 0);
  g.add(makeFoldCutout(arch, 0, -1.7));

  // Punch-card monoliths
  [-2.1, -0.7, 0.7, 2.1].forEach((x, i) => {
    const card = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.9 + (i % 2) * 0.4, 0.08), i % 2 ? cream : coral);
    body.position.y = 0.95;
    body.castShadow = true;
    card.add(body);
    for (let r = 0; r < 4; r++) {
      const hole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.1), navy);
      hole.position.set(-0.2 + (r % 2) * 0.4, 0.5 + r * 0.34, 0);
      card.add(hole);
    }
    g.add(makeFoldCutout(card, x, -0.4 + (i % 2) * 0.7));
  });

  // Foreground folded paper gear & IF/THEN signposts
  const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 12), goldMat);
  gear.rotation.x = Math.PI / 2;
  gear.position.y = 0.9;
  g.add(makeFoldCutout(gear, 0, 1.35));

  book.add(g);
  spreads.push(g);
}

// SPREAD 2: 1986 Neural Nets — 3 layers of paper node columns & paper ribbons
{
  const g = new THREE.Group();
  const cols = [-2.5, 0, 2.5];
  const counts = [3, 4, 3];
  const palette = [paperMat(0x2563eb), paperMat(0x7c3aed), paperMat(0xf59e0b)];
  const ribbonMat = paperMat(0xfde68a);

  cols.forEach((x, ci) => {
    const colGroup = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.4, 0.08), paperMat(0xe2e8f0));
    stand.position.y = 1.2;
    stand.castShadow = true;
    colGroup.add(stand);
    for (let n = 0; n < counts[ci]; n++) {
      const y = 0.55 + n * (1.7 / Math.max(1, counts[ci] - 1));
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 18), palette[ci]);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(0, y, 0.08);
      disc.castShadow = true;
      colGroup.add(disc);
    }
    g.add(makeFoldCutout(colGroup, x, -0.3));
  });

  // Cross-bridges between layers
  [-1.25, 1.25].forEach((bx) => {
    const bridge = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.06), ribbonMat);
      strip.position.set(0, 0.7 + k * 0.65, 0);
      strip.rotation.z = (k - 1) * 0.22;
      bridge.add(strip);
    }
    g.add(makeFoldCutout(bridge, bx, 0.35));
  });

  book.add(g);
  spreads.push(g);
}

// SPREAD 3: 2017 Attention — fan-folded golden sunburst prism connecting paper towers
{
  const g = new THREE.Group();
  const sunGroup = new THREE.Group();
  const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), paperMat(0xf59e0b));
  prism.position.y = 1.6;
  prism.castShadow = true;
  sunGroup.add(prism);

  for (let i = 0; i < 9; i++) {
    const a = ((i / 8) - 0.5) * Math.PI * 0.85;
    const ray = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.06), i % 2 ? paperMat(0xfbbf24) : paperMat(0x0ea5e9));
    ray.position.set(Math.sin(a) * 1.35, 1.45 + Math.cos(a) * 0.75, -0.1);
    ray.rotation.z = -a;
    ray.castShadow = true;
    sunGroup.add(ray);
  }
  g.add(makeFoldCutout(sunGroup, 0, -1.2));

  // Word-token paper towers arranged in a semicircle
  const towerCols = [0x0284c7, 0x0d9488, 0xe11d48, 0x7c3aed, 0x0284c7];
  towerCols.forEach((hex, idx) => {
    const x = (idx - 2) * 1.55;
    const z = 0.7 + Math.abs(idx - 2) * 0.25;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.2 + (idx % 2) * 0.55, 0.12), paperMat(hex));
    tower.position.y = 0.7;
    g.add(makeFoldCutout(tower, x, z));
  });

  book.add(g);
  spreads.push(g);
}

// SPREAD 4: Today Generative Worlds — layered paper skyline, folded sun & floating clouds
{
  const g = new THREE.Group();
  const skyArch = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.08, 24, 1, false, 0, Math.PI), paperMat(0x38bdf8));
  skyArch.rotation.x = Math.PI / 2;
  skyArch.rotation.z = Math.PI / 2;
  skyArch.position.y = 0.1;
  g.add(makeFoldCutout(skyArch, 0, -1.9));

  const sunDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.1, 20), paperMat(0xf59e0b));
  sunDisc.rotation.x = Math.PI / 2;
  sunDisc.position.y = 2.55;
  g.add(makeFoldCutout(sunDisc, 0, -1.55));

  // City buildings popping in 2 rows
  const bSpecs = [
    [-2.7, -0.6, 0.9, 1.9, 0xe11d48],
    [-1.4, -0.8, 1.1, 2.6, 0x1e3a8a],
    [0.0, -0.5, 1.2, 3.0, 0x0d9488],
    [1.4, -0.7, 1.0, 2.4, 0xf97316],
    [2.7, -0.5, 0.9, 1.8, 0x7c3aed],
    [-1.9, 0.9, 0.85, 1.2, 0xfbbf24],
    [0.0, 1.1, 1.0, 1.4, 0xf43f5e],
    [1.9, 0.85, 0.85, 1.1, 0x0ea5e9],
  ];
  bSpecs.forEach(([x, z, w, h, hex]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), paperMat(hex));
    b.position.y = h / 2;
    g.add(makeFoldCutout(b, x, z));
  });

  book.add(g);
  spreads.push(g);
}

// Animated turning page leaf that flips right -> left between spreads
const turnPivot = new THREE.Group();
turnPivot.position.set(0, 0.52, 0);
const turnLeaf = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.05, 6.5), paperMat(0xfffdf7));
turnLeaf.position.set(2.55, 0, 0);
turnLeaf.castShadow = true;
turnPivot.add(turnLeaf);
book.add(turnPivot);

const CAM_KEYS = [
  { t: 0.0, pos: [0.0, 8.8, 10.2], target: [0, 1.1, 0], fov: 35 },
  { t: 3.5, pos: [-2.8, 6.2, 8.6], target: [0, 1.2, 0], fov: 34 },
  { t: 7.2, pos: [2.6, 5.8, 8.4], target: [0, 1.3, 0], fov: 34 },
  { t: 11.0, pos: [-1.4, 5.2, 8.8], target: [0, 1.5, -0.2], fov: 35 },
  { t: 15.0, pos: [0.0, 6.6, 10.6], target: [0, 1.35, 0], fov: 36 },
];

const SPREAD_WINDOWS = [
  [0.15, 3.65],
  [3.75, 7.25],
  [7.35, 10.85],
  [10.95, 15.2],
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  // Page turn animation between spreads
  const turnTimes = [3.55, 7.15, 10.75];
  let turning = false;
  for (const tt of turnTimes) {
    if (t >= tt && t <= tt + 0.65) {
      const u = smootherstep(tt, tt + 0.65, t);
      turnPivot.visible = true;
      turnPivot.rotation.z = u * Math.PI;
      turning = true;
      break;
    }
  }
  if (!turning) turnPivot.visible = false;

  // Fold each spread's cutouts up and flat cleanly
  spreads.forEach((sp, idx) => {
    const [t0, t1] = SPREAD_WINDOWS[idx];
    const open = easeOutBack(clamp((t - t0) / 0.85));
    const close = idx < 3 ? 1 - smoothstep(t1 - 0.35, t1, t) : 1;
    const lift = clamp(open * close, 0, 1.12);
    sp.visible = lift > 0.01;
    sp.children.forEach((hinge, hi) => {
      const staggered = clamp(lift - hi * 0.03, 0, 1.06);
      hinge.rotation.x = lerp(-Math.PI * 0.49, 0, clamp(staggered, 0, 1));
      hinge.scale.y = Math.max(0.01, staggered);
    });
  });
});
