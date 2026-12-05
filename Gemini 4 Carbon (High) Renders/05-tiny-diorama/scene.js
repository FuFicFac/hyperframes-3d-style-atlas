// 05 · Tiny Diorama — Gemini 4 Carbon (High)
// "Where does your prompt go?" on one floating 16:10 architectural cutaway desk-model tile.
// Features brownstone cafe/studio, translucent resin canal cross-section showing subsea fiber, steel truss bridge & sawtooth AI hall!
import {
  THREE,
  initCarbonStage,
  paintTexture,
  makeTagSprite,
  clamp,
  mix,
  smooth,
  quintic,
  springOut,
  sampleCamera,
} from './carbon-core.js';

const CHAPTERS = [
  { t: 0.4, dur: 3.1, title: 'Prompt Sent From Your Desk', sub: 'An encrypted light-packet dives from the upstairs studio' },
  { t: 3.8, dur: 3.2, title: 'Subsea Fiber & Switching', sub: 'Streaking through armored cable beneath the canal riverbed' },
  { t: 7.3, dur: 3.4, title: 'Hyperscale Compute Hall', sub: 'Liquid-cooled GPU blades fire in parallel under sawtooth skylights' },
  { t: 11.0, dur: 3.6, title: 'Streamed Back Overhead', sub: 'Tokens arc home across the skyway in milliseconds' },
];

const { scene, camera, start } = initCarbonStage({
  bg: 0xdcebf7,
  fov: 31,
  exposure: 1.02,
  fog: { color: 0xdcebf7, density: 0.01 },
  ibl: { top: 0xfff8eb, key: 0xffe9c7, fill: 0x93c5fd, ground: 0x475569, gain: 0.74 },
  bloom: { strength: 0.22, radius: 0.28, threshold: 1.85 },
  chapters: CHAPTERS,
});

scene.add(new THREE.HemisphereLight(0xf8fafc, 0x64748b, 1.05));
const sun = new THREE.DirectionalLight(0xfff4db, 2.35);
sun.position.set(13, 20, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -12;
sun.shadow.camera.right = 12;
sun.shadow.camera.top = 12;
sun.shadow.camera.bottom = -12;
sun.shadow.bias = -0.0004;
scene.add(sun);

const fill = new THREE.DirectionalLight(0x93c5fd, 0.78);
fill.position.set(-12, 8, -10);
scene.add(fill);

const tile = new THREE.Group();
scene.add(tile);

// 16:10 Floating Architectural Balsa-and-Slate Cutaway Slab (12.8 x 8.0) with Canal Notch!
const turfMat = new THREE.MeshStandardMaterial({ color: 0x74c69d, roughness: 0.85 });
const balsaMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.72 });
const slateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.25, metalness: 0.88 });

// Left bank & Right bank separated by a deep cutaway canal channel!
const bankL = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.55, 8.0), turfMat);
bankL.position.set(-4.1, -0.08, 0);
bankL.receiveShadow = true;
bankL.castShadow = true;

const bankR = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 8.0), turfMat);
bankR.position.set(3.6, -0.08, 0);
bankR.receiveShadow = true;
bankR.castShadow = true;

const canalBed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 8.0), new THREE.MeshStandardMaterial({ color: 0xe9c46a, roughness: 0.9 }));
canalBed.position.set(-0.5, -0.52, 0);
tile.add(bankL, bankR, canalBed);

// Translucent Emerald-Teal Resin Water Block flush with the cutaway edge!
const resinWater = new THREE.Mesh(
  new THREE.BoxGeometry(2.6, 0.52, 7.98),
  new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.56 })
);
resinWater.position.set(-0.5, -0.14, 0);
tile.add(resinWater);

// Geological slate + architectural balsa display plinth with front brass museum plaque
const strataSlate = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.65, 8.0), slateMat);
strataSlate.position.y = -0.96;
const balsaFrame = new THREE.Mesh(new THREE.BoxGeometry(13.1, 0.3, 8.3), balsaMat);
balsaFrame.position.y = -1.44;
balsaFrame.castShadow = true;
tile.add(strataSlate, balsaFrame);

const plaqueTex = paintTexture(512, 96, (ctx, w, h) => {
  ctx.fillStyle = '#d99b26';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.fillStyle = '#141416';
  ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FIG. 05 · PROMPT TRANSIT TILE', w / 2, h / 2);
}, { clampEdge: true });
const plaque = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.26, 0.06), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.35, metalness: 0.6 }));
plaque.position.set(0, -1.44, 4.16);
tile.add(plaque);

// Subterranean & Subsea Armored Fiber-Optic Conduit visible along the cutaway & underwater bed!
const cablePts = [
  new THREE.Vector3(-4.4, 0.35, -0.6),
  new THREE.Vector3(-4.4, -0.58, 2.2),
  new THREE.Vector3(-2.0, -0.58, 2.2),
  new THREE.Vector3(-0.5, -0.35, 2.2), // across sandy canal bed under resin water!
  new THREE.Vector3(1.1, -0.58, 2.2),
  new THREE.Vector3(3.6, -0.58, 2.2),
  new THREE.Vector3(3.6, 0.45, -0.3),
];
const cableCurve = new THREE.CatmullRomCurve3(cablePts, false, 'centripetal', 0.25);
const cableSheath = new THREE.Mesh(
  new THREE.TubeGeometry(cableCurve, 72, 0.075, 10, false),
  new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x38bdf8, emissiveIntensity: 0.85, roughness: 0.25 })
);
tile.add(cableSheath);

// Red Steel Truss Bridge spanning the canal + Paved Avenue
const avenueL = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.06, 1.15), new THREE.MeshStandardMaterial({ color: 0x475569 }));
avenueL.position.set(-4.1, 0.22, -2.1);
const avenueR = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.06, 1.15), new THREE.MeshStandardMaterial({ color: 0x475569 }));
avenueR.position.set(3.6, 0.22, -2.1);
tile.add(avenueL, avenueR);

const bridge = new THREE.Group();
bridge.position.set(-0.5, 0.24, -2.1);
const brDeck = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.14, 1.25), new THREE.MeshStandardMaterial({ color: 0x64748b }));
const trussMat = new THREE.MeshStandardMaterial({ color: 0xd64045, roughness: 0.45, metalness: 0.4 });
[-0.58, 0.58].forEach((tz) => {
  const topChord = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.09, 0.09), trussMat);
  topChord.position.set(0, 0.65, tz);
  [-1.2, 0, 1.2].forEach((tx) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.68, 0.09), trussMat);
    strut.position.set(tx, 0.34, tz);
    bridge.add(strut);
  });
  bridge.add(topChord);
});
bridge.add(brDeck);
tile.add(bridge);

// LEFT BANK: Two-Story Brick Brownstone Cafe & Upstairs Writer's Studio
const brownstone = new THREE.Group();
brownstone.position.set(-4.3, 0.2, -0.55);
tile.add(brownstone);

const bsWalls = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.35, 2.05), new THREE.MeshStandardMaterial({ color: 0xb5654d, roughness: 0.78 }));
bsWalls.position.y = 1.18;
bsWalls.castShadow = true;
bsWalls.receiveShadow = true;
const bsCornice = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.22, 2.22), new THREE.MeshStandardMaterial({ color: 0xfefae0, roughness: 0.7 }));
bsCornice.position.y = 2.42;
bsCornice.castShadow = true;

// Striped cafe awning downstairs + warm glowing upstairs studio window
const awning = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 0.65), new THREE.MeshStandardMaterial({ color: 0x2a9d8f, roughness: 0.7 }));
awning.position.set(0, 1.02, 1.25);
awning.rotation.x = 0.32;
const studioWinMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.6 });
const studioWin = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.68, 0.12), studioWinMat);
studioWin.position.set(0, 1.76, 1.02);
brownstone.add(bsWalls, bsCornice, awning, studioWin);

// RIGHT BANK: Sawtooth-Skylight Hyperscale AI Compute Hall + Copper Liquid Cooling + Glass GPU Gallery!
const computeHall = new THREE.Group();
computeHall.position.set(3.65, 0.2, -0.35);
tile.add(computeHall);

const hallShell = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.95, 3.3), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 }));
hallShell.position.y = 0.98;
hallShell.castShadow = true;
hallShell.receiveShadow = true;
computeHall.add(hallShell);

// Architectural sawtooth north-light roof ridges!
for (let s = 0; s < 3; s++) {
  const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.75, 4), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4 }));
  tooth.rotation.y = Math.PI / 4;
  tooth.scale.set(1.0, 0.85, 2.35);
  tooth.position.set(-1.2 + s * 1.2, 2.22, 0);
  tooth.castShadow = true;
  computeHall.add(tooth);
}

// Recessed front glass bay revealing 6 glowing GPU blade columns
const recess = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 0.25), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
recess.position.set(0, 0.95, 1.56);
computeHall.add(recess);

const bladeMats = [];
for (let b = 0; b < 6; b++) {
  const bm = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.05, 0.12), bm);
  bar.position.set(-1.25 + b * 0.5, 0.95, 1.66);
  computeHall.add(bar);
  bladeMats.push(bm);
}

// Exterior copper cooling pipes & spinning chiller fans on right flank
const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 });
[0.6, 1.15].forEach((py) => {
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.8, 12), copperMat);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(2.1, py, 0);
  computeHall.add(pipe);
});

// Stylized desk-model trees
[
  [-5.7, 2.6], [-2.5, 2.9], [1.3, 2.9], [5.7, 2.7], [5.6, -2.8], [-5.6, -2.8],
].forEach(([tx, tz], i) => {
  const tg = new THREE.Group();
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.55, 8), new THREE.MeshStandardMaterial({ color: 0x6f4e37 }));
  st.position.y = 0.27;
  const cr = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.45 + (i % 2) * 0.08, 1),
    new THREE.MeshStandardMaterial({ color: i % 2 ? 0x2d6a4f : 0x40916c, flatShading: true, roughness: 0.8 })
  );
  cr.position.y = 0.82;
  cr.castShadow = true;
  tg.add(st, cr);
  tg.position.set(tx, 0.2, tz);
  tile.add(tg);
});

// Overhead Golden Return Skyway Curve (Compute Hall -> Studio Window)
const returnCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(3.65, 2.6, -0.35),
  new THREE.Vector3(-0.3, 4.85, 0.4),
  new THREE.Vector3(-4.3, 2.0, 0.48),
]);
const returnRibbonMat = new THREE.MeshStandardMaterial({
  color: 0xfbbf24,
  emissive: 0xf59e0b,
  emissiveIntensity: 1.4,
  transparent: true,
  opacity: 0.0,
});
const returnRibbon = new THREE.Mesh(new THREE.TubeGeometry(returnCurve, 64, 0.055, 8, false), returnRibbonMat);
tile.add(returnRibbon);

// Glowing light-packet spheres
const packetLeadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 3.2 });
const packetLead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), packetLeadMat);
packetLead.add(new THREE.PointLight(0x38bdf8, 4.2, 6));
tile.add(packetLead);

const tagCanal = makeTagSprite('SUBSEA FIBER', 'OPTICAL TRENCH', { color: '#38bdf8', dark: true });
tagCanal.position.set(-0.5, 1.35, 2.2);
const tagHall = makeTagSprite('AI COMPUTE HALL', 'PARALLEL GPUS', { color: '#f59e0b', dark: true });
tagHall.position.set(3.65, 3.65, -0.35);
tile.add(tagCanal, tagHall);

const SHOTS = [
  { t: 0.0, eye: [-9.8, 7.6, 12.6], look: [-0.6, 0.6, 0.2], fov: 32 },
  { t: 3.6, eye: [-2.8, 4.8, 10.8], look: [-0.6, 0.1, 1.2], fov: 31 },
  { t: 7.4, eye: [7.6, 5.6, 10.2], look: [2.8, 1.2, 0.0], fov: 31 },
  { t: 11.0, eye: [0.6, 7.2, 13.4], look: [-0.2, 1.2, 0.0], fov: 33 },
  { t: 15.0, eye: [-6.8, 7.6, 13.4], look: [-0.2, 0.8, 0.0], fov: 33 },
];

start((t) => {
  const shot = sampleCamera(SHOTS, t);
  camera.position.set(...shot.eye);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);

  tile.position.y = Math.sin(t * 0.85) * 0.12;

  if (t < 1.2) {
    packetLead.position.copy(cableCurve.getPoint(0));
    packetLead.scale.setScalar(springOut(clamp(t / 0.7)) * 0.9);
    packetLeadMat.emissive.setHex(0x38bdf8);
  } else if (t < 7.2) {
    const u = quintic(1.2, 7.2, t);
    packetLead.position.copy(cableCurve.getPoint(u));
    packetLead.scale.setScalar(1.0 + 0.15 * Math.sin(t * 14));
    packetLeadMat.emissive.setHex(0x38bdf8);
  } else if (t < 10.8) {
    packetLead.scale.setScalar(0.001);
  } else {
    const u = quintic(10.8, 13.5, t);
    packetLead.position.copy(returnCurve.getPoint(u));
    packetLead.scale.setScalar(1.15);
    packetLeadMat.emissive.setHex(0xfbbf24);
  }

  returnRibbonMat.opacity = smooth(10.7, 11.5, t) * 0.72;
  tagCanal.material.opacity = smooth(3.6, 4.3, t) * (1 - smooth(6.8, 7.4, t));
  tagHall.material.opacity = smooth(7.2, 7.9, t) * (1 - smooth(10.6, 11.2, t));

  const busy = smooth(7.1, 7.7, t) * (1 - 0.5 * smooth(10.8, 11.8, t));
  bladeMats.forEach((bm, i) => {
    const pulse = 0.5 + 0.5 * Math.sin(t * 11 - i * 0.9);
    bm.emissiveIntensity = 0.7 + busy * (1.5 + pulse * 2.2);
    bm.emissive.setHex(busy > 0.3 && pulse > 0.65 ? 0xfbbf24 : 0x0284c7);
  });

  studioWinMat.emissiveIntensity = 1.4 + smooth(13.1, 13.9, t) * 2.2;
});
