// 06 · Blueprint Build — Gemini 4 Carbon (High)
// "A cyanotype drafting sheet come to life" — "Anatomy of an AI agent" plotted on a cyanotype sheet.
import {
  THREE,
  initCarbonStage,
  paintTexture,
  makeTagSprite,
  clamp,
  smooth,
  springOut,
  sampleCamera,
} from './carbon-core.js';

const CHAPTERS = [
  { t: 0.4, dur: 3.1, title: '01 · Perception &LLM Core', sub: 'Inputs enter the sensor dish and route to the reasoning rotunda' },
  { t: 3.8, dur: 3.2, title: '02 · Episodic & Vector Memory', sub: 'Indexed knowledge stacks rise along the rear datum line' },
  { t: 7.3, dur: 3.3, title: '03 · Tool Execution Gantry', sub: 'Precision actuators, code runners, and APIs extend reach' },
  { t: 10.9, dur: 3.7, title: '04 · Closed-Loop Agency', sub: 'Observe, plan, execute, and verify in a continuous schematic cycle' },
];

const { scene, camera, start } = initCarbonStage({
  bg: 0x06213f,
  fov: 32,
  exposure: 1.04,
  fog: { color: 0x06213f, density: 0.014 },
  ibl: { top: 0xbae6fd, key: 0xe0f2fe, fill: 0x38bdf8, ground: 0x06213f, gain: 0.78 },
  bloom: { strength: 0.3, radius: 0.35, threshold: 1.45 },
  chapters: CHAPTERS,
});

scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x082f49, 1.15));
const key = new THREE.DirectionalLight(0xf0f9ff, 1.95);
key.position.set(9, 18, 10);
scene.add(key);

// Rich Prussian-blue cyanotype drafting sheet with construction circles, crosshairs & title block
const sheetTex = paintTexture(2048, 2048, (ctx, w, h) => {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 80, w * 0.5, h * 0.5, w * 0.72);
  g.addColorStop(0, '#0f5296');
  g.addColorStop(0.65, '#0a396b');
  g.addColorStop(1, '#06213f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Fine millimeter & major blueprint grid
  ctx.strokeStyle = 'rgba(186,230,253,0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= w; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(224,242,254,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= w; i += 128) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
  }

  // Drawn architectural construction circles around center rotunda
  ctx.strokeStyle = 'rgba(240,249,255,0.52)';
  ctx.lineWidth = 3;
  [210, 290, 460].forEach((r, idx) => {
    ctx.setLineDash(idx === 2 ? [16, 12] : []);
    ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2); ctx.stroke();
  });
  ctx.setLineDash([]);

  // Architectural Title Block in bottom-right quadrant
  const bx = w * 0.58, by = h * 0.68, bw = 540, bh = 170;
  ctx.fillStyle = 'rgba(6, 33, 63, 0.75)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = '#f0f9ff';
  ctx.lineWidth = 4;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.beginPath(); ctx.moveTo(bx, by + 92); ctx.lineTo(bx + bw, by + 92); ctx.stroke();
  ctx.fillStyle = '#f0f9ff';
  ctx.font = '800 34px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('ANATOMY OF AN AI AGENT', bx + 22, by + 56);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('SHEET 06 · CARBON REV A · 1:10', bx + 22, by + 138);
});

const sheet = new THREE.Mesh(
  new THREE.PlaneGeometry(34, 34),
  new THREE.MeshStandardMaterial({ map: sheetTex, roughness: 0.88, metalness: 0.04 })
);
sheet.rotation.x = -Math.PI / 2;
scene.add(sheet);

// Physical Architect's T-Square & Brass Compass resting on the outer margin
const brassMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.88 });
const tSquareBlade = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.06, 0.42), brassMat);
tSquareBlade.position.set(-3.2, 0.03, 5.15);
scene.add(tSquareBlade);

// Cyanotype translucent solid + glowing white ink edges
const cyanFill = new THREE.MeshStandardMaterial({
  color: 0x0ea5e9,
  emissive: 0x0369a1,
  emissiveIntensity: 0.6,
  transparent: true,
  opacity: 0.26,
  roughness: 0.25,
});
const inkWhite = new THREE.LineBasicMaterial({ color: 0xf8fafc });
const inkCyan = new THREE.LineBasicMaterial({ color: 0x7dd3fc });
const hotGlow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 2.4 });

function draftSolid(geo, sub = false) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, cyanFill));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), sub ? inkCyan : inkWhite));
  return g;
}

// STATION 1 (Front-Left): Perception Parabolic Dish & Input Parser
const stInput = new THREE.Group();
stInput.position.set(-4.3, 0, 1.65);
scene.add(stInput);
const inPed = draftSolid(new THREE.CylinderGeometry(0.95, 1.15, 0.45, 16));
inPed.position.y = 0.22;
const dish = draftSolid(new THREE.CylinderGeometry(1.05, 0.22, 0.55, 20, 1, true), true);
dish.position.y = 1.25;
dish.rotation.z = -0.38;
stInput.add(inPed, dish);

// STATION 2 (Center): Central Reasoning Rotunda (Geodesic LLM Dome + Astrolabe Rings)
const stCore = new THREE.Group();
scene.add(stCore);
const rotundaPlinth = draftSolid(new THREE.CylinderGeometry(2.0, 2.2, 0.42, 32));
rotundaPlinth.position.y = 0.21;
const geodesic = draftSolid(new THREE.IcosahedronGeometry(1.22, 1));
geodesic.position.y = 2.25;
const innerSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), hotGlow);
innerSpark.position.y = 2.25;
const astroA = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.032, 10, 64), hotGlow);
astroA.position.y = 2.25;
const astroB = astroA.clone();
astroB.rotation.x = Math.PI / 2;
stCore.add(rotundaPlinth, geodesic, innerSpark, astroA, astroB);

// STATION 3 (Rear): Episodic & Vector Memory Towers
const stMem = new THREE.Group();
stMem.position.set(-1.6, 0, -3.85);
scene.add(stMem);
[-1.15, 1.15].forEach((mx, mi) => {
  for (let tier = 0; tier < 4; tier++) {
    const drawer = draftSolid(new THREE.BoxGeometry(1.85, 0.48, 1.45), tier % 2 === mi);
    drawer.position.set(mx, 0.28 + tier * 0.62, 0);
    stMem.add(drawer);
  }
});

// STATION 4 (Right): Tool Execution Gantry & Twin Drafting Gears
const stTools = new THREE.Group();
stTools.position.set(4.55, 0, 0.35);
scene.add(stTools);
const gantryBase = draftSolid(new THREE.BoxGeometry(2.5, 0.36, 2.1));
gantryBase.position.y = 0.18;
const gearBig = draftSolid(new THREE.CylinderGeometry(0.78, 0.78, 0.22, 14), true);
gearBig.rotation.x = Math.PI / 2;
gearBig.position.set(-0.55, 1.4, 0.35);
const gearSmall = draftSolid(new THREE.CylinderGeometry(0.5, 0.5, 0.22, 10));
gearSmall.rotation.x = Math.PI / 2;
gearSmall.position.set(0.62, 1.86, 0.35);
const craneArm = draftSolid(new THREE.BoxGeometry(0.24, 1.85, 0.24));
craneArm.position.set(0.65, 1.1, -0.45);
stTools.add(gantryBase, gearBig, gearSmall, craneArm);

// Floating 3D Schematic Callouts
const tagCore = makeTagSprite('01 · LLM ROTUNDA', 'REASONING CORE', { color: '#f8fafc', dark: true });
tagCore.position.set(0, 4.45, 0);
const tagMem = makeTagSprite('02 · MEMORY STACKS', 'EPISODIC + VECTOR', { color: '#7dd3fc', dark: true });
tagMem.position.set(-1.6, 3.35, -3.85);
const tagTool = makeTagSprite('03 · TOOL GANTRY', 'CODE · APIS · SEARCH', { color: '#7dd3fc', dark: true });
tagTool.position.set(4.55, 3.15, 0.35);
scene.add(tagCore, tagMem, tagTool);

// Closed-loop schematic conduit + orbiting white ink signal chevrons
const busCurve = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(-4.3, 1.2, 1.65),
    new THREE.Vector3(0, 2.1, 0),
    new THREE.Vector3(-1.6, 1.5, -3.85),
    new THREE.Vector3(2.4, 1.4, -2.5),
    new THREE.Vector3(4.55, 1.4, 0.35),
    new THREE.Vector3(0, 1.1, 2.2),
  ],
  true
);
const busMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 1.8, transparent: true, opacity: 0.78 });
const busTube = new THREE.Mesh(new THREE.TubeGeometry(busCurve, 100, 0.042, 8, true), busMat);
scene.add(busTube);

const signals = Array.from({ length: 8 }, () => {
  const s = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 6), hotGlow);
  scene.add(s);
  return s;
});

const SHOTS = [
  { t: 0.0, eye: [-1.2, 9.8, 12.6], look: [0, 1.2, -0.3], fov: 33 },
  { t: 3.6, eye: [-6.4, 6.2, 8.8], look: [-1.4, 1.4, -1.6], fov: 32 },
  { t: 7.4, eye: [7.4, 5.8, 8.6], look: [2.4, 1.4, 0.0], fov: 32 },
  { t: 11.0, eye: [0.4, 8.6, 12.2], look: [0, 1.3, -0.5], fov: 33 },
  { t: 15.0, eye: [5.4, 9.0, 12.4], look: [0, 1.2, -0.5], fov: 34 },
];

start((t) => {
  const shot = sampleCamera(SHOTS, t);
  camera.position.set(...shot.eye);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);

  const r1 = springOut(clamp((t - 0.25) / 1.0));
  stInput.scale.set(1, Math.max(0.001, r1), 1);
  stCore.scale.set(1, Math.max(0.001, r1), 1);
  dish.rotation.y = Math.sin(t * 1.1) * 0.45;
  geodesic.rotation.set(Math.sin(t * 0.5) * 0.25, t * 0.72, 0);
  innerSpark.rotation.y = -t * 1.9;
  astroA.rotation.set(0.45 + Math.sin(t * 0.5) * 0.2, t * 0.95, 0);
  astroB.rotation.z = -t * 0.8;
  tagCore.material.opacity = smooth(0.5, 1.2, t);

  const r2 = springOut(clamp((t - 3.65) / 1.0));
  stMem.scale.set(1, Math.max(0.001, r2), 1);
  tagMem.material.opacity = smooth(3.8, 4.5, t);

  const r3 = springOut(clamp((t - 7.15) / 1.0));
  stTools.scale.set(1, Math.max(0.001, r3), 1);
  gearBig.rotation.z = t * 1.5;
  gearSmall.rotation.z = -t * 2.34;
  tagTool.material.opacity = smooth(7.3, 8.0, t);

  const loopOn = smooth(10.2, 11.1, t);
  busMat.opacity = loopOn * 0.82;
  signals.forEach((sig, i) => {
    sig.visible = loopOn > 0.04;
    const u = ((t * 0.17 + i / signals.length) % 1 + 1) % 1;
    const p = busCurve.getPoint(u);
    const tg = busCurve.getTangent(u);
    sig.position.copy(p);
    sig.lookAt(p.x + tg.x, p.y + tg.y, p.z + tg.z);
    sig.rotateX(Math.PI / 2);
    sig.scale.setScalar(loopOn);
  });
});
