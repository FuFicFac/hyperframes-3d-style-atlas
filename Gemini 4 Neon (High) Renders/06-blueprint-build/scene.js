// 06 · Blueprint Build (HIGH) — "Anatomy of an AI Agent" (Architectural Cyanotype CAD Extrusion + Bloom)
import {
  THREE,
  createStage,
  makeBlueprintTexture,
  makeCanvasTexture,
  makeCalloutSprite,
  clamp,
  smoothstep,
  easeOutBack,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: '01 · The Reasoning Core', sub: 'A multi-layer neural engine extrudes at the blueprint center' },
  { t: 3.8, dur: 3.2, title: '02 · Memory Vaults', sub: 'Short-term context and vector knowledge banks lock into the bus' },
  { t: 7.3, dur: 3.3, title: '03 · Tools & Actuators', sub: 'Search, code execution, and APIs let the agent touch the world' },
  { t: 10.9, dur: 3.7, title: '04 · The Autonomous Loop', sub: 'Plan, invoke tools, verify results, and iterate to completion' },
];

const stage = createStage({
  bg: 0x062040,
  fov: 35,
  exposure: 1.08,
  fog: { color: 0x062040, density: 0.015 },
  env: true,
  envOptions: { warm: 0x7dd3fc, cool: 0xe0f2fe, floor: 0x062040, intensity: 0.9 },
  bloom: { strength: 0.55, radius: 0.5, threshold: 0.85 },
  beats: BEATS,
});
const { scene, camera } = stage;

scene.add(new THREE.HemisphereLight(0xbae6fd, 0x082f49, 1.2));
const key = new THREE.DirectionalLight(0xe0f2fe, 2.0);
key.position.set(10, 18, 10);
scene.add(key);

// Rich cyanotype architectural drafting table floor
const bpTex = makeBlueprintTexture();
bpTex.repeat.set(3, 3);
const sheet = new THREE.Mesh(
  new THREE.PlaneGeometry(42, 42),
  new THREE.MeshStandardMaterial({ map: bpTex, roughness: 0.88, metalness: 0.06 })
);
sheet.rotation.x = -Math.PI / 2;
scene.add(sheet);

// Printed crisp white CAD Title Block & Compass Rose directly on the drafting sheet!
const titleBlockTex = makeCanvasTexture(1024, 280, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(224,242,254,0.85)';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.beginPath();
  ctx.moveTo(w * 0.62, 8); ctx.lineTo(w * 0.62, h - 8);
  ctx.moveTo(8, h * 0.55); ctx.lineTo(w - 8, h * 0.55);
  ctx.stroke();
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '800 54px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('ANATOMY OF AN AI AGENT', 32, 92);
  ctx.font = '600 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('DWG NO. 06-BP · GEMINI 4 NEON HIGH', 32, 212);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillText('SCALE 1:10', w * 0.65, 92);
  ctx.fillText('REV 2.0 · VERIFIED', w * 0.65, 212);
});
const titleBlock = new THREE.Mesh(
  new THREE.PlaneGeometry(6.8, 1.85),
  new THREE.MeshBasicMaterial({ map: titleBlockTex, transparent: true, opacity: 0.92 })
);
titleBlock.rotation.x = -Math.PI / 2;
titleBlock.position.set(4.5, 0.025, 4.4);
scene.add(titleBlock);

// Physical Brass Architect's Scale Ruler resting on the lower-left drafting edge
const brassMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.25, metalness: 0.88 });
const ruler = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.08, 0.45), brassMat);
ruler.position.set(-4.8, 0.04, 4.6);
ruler.rotation.y = 0.08;
scene.add(ruler);

// Translucent CAD solid + crisp glowing white architectural edges
const solidMat = new THREE.MeshStandardMaterial({
  color: 0x0ea5e9,
  emissive: 0x0284c7,
  emissiveIntensity: 0.65,
  transparent: true,
  opacity: 0.28,
  roughness: 0.22,
});
const edgeWhite = new THREE.LineBasicMaterial({ color: 0xf0f9ff });
const edgeCyan = new THREE.LineBasicMaterial({ color: 0x7dd3fc });

function makeCad(geo, cyan = false) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, solidMat));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), cyan ? edgeCyan : edgeWhite));
  return g;
}

// 1. CENTER: Nested Multi-Ring LLM Reasoning Core
const coreGroup = new THREE.Group();
scene.add(coreGroup);
const coreBase = makeCad(new THREE.CylinderGeometry(1.85, 2.05, 0.42, 32));
coreBase.position.y = 0.21;
coreGroup.add(coreBase);

const coreNucleus = makeCad(new THREE.IcosahedronGeometry(1.12, 1));
coreNucleus.position.y = 2.25;
coreGroup.add(coreNucleus);

const coreGlowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 2.6 });
const coreSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), coreGlowMat);
coreSpark.position.y = 2.25;
coreGroup.add(coreSpark);

const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.035, 10, 64), coreGlowMat);
ringA.position.y = 2.25;
const ringB = ringA.clone();
ringB.rotation.x = Math.PI / 2;
const ringC = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.022, 8, 64), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
ringC.rotation.x = Math.PI / 2;
ringC.position.y = 0.48;
coreGroup.add(ringA, ringB, ringC);

// 2. LEFT: Tiered Vector Memory Vaults with Address Pillars
const memGroup = new THREE.Group();
memGroup.position.set(-4.6, 0, -0.4);
scene.add(memGroup);
for (let i = 0; i < 4; i++) {
  const slab = makeCad(new THREE.BoxGeometry(2.3, 0.52, 1.9), i % 2 === 1);
  slab.position.y = 0.3 + i * 0.68;
  memGroup.add(slab);
}
[-1.0, 1.0].forEach((px) => {
  const col = makeCad(new THREE.CylinderGeometry(0.08, 0.08, 2.95, 8));
  col.position.set(px, 1.48, 0.85);
  memGroup.add(col);
});

// 3. RIGHT: Mechanical Tool Bay (Interlocking CAD Gears + Articulated Arm + Parabolic Radar)
const toolGroup = new THREE.Group();
toolGroup.position.set(4.6, 0, -0.4);
scene.add(toolGroup);
const tDeck = makeCad(new THREE.BoxGeometry(2.6, 0.36, 2.15));
tDeck.position.y = 0.18;
toolGroup.add(tDeck);

const gear1 = makeCad(new THREE.CylinderGeometry(0.76, 0.76, 0.24, 14), true);
gear1.rotation.x = Math.PI / 2;
gear1.position.set(-0.58, 1.38, 0.25);
const gear2 = makeCad(new THREE.CylinderGeometry(0.52, 0.52, 0.24, 10));
gear2.rotation.x = Math.PI / 2;
gear2.position.set(0.62, 1.85, 0.25);
const toolCrystal = makeCad(new THREE.OctahedronGeometry(0.55, 0), true);
toolCrystal.position.set(0.62, 1.0, -0.45);
toolGroup.add(gear1, gear2, toolCrystal);

// 4. BACK: Planning & Verification Bridge
const planGroup = new THREE.Group();
planGroup.position.set(0, 0, -4.0);
scene.add(planGroup);
const pMain = makeCad(new THREE.BoxGeometry(5.0, 1.45, 1.05), true);
pMain.position.y = 0.72;
const pCrown = makeCad(new THREE.BoxGeometry(3.2, 0.55, 0.65));
pCrown.position.y = 1.78;
planGroup.add(pMain, pCrown);

// Floating 3D Architectural Callouts
const lblCore = makeCalloutSprite('01 · LLM CORE', 'REASONING ENGINE', { accent: '#e0f2fe' });
lblCore.position.set(0, 4.35, 0);
const lblMem = makeCalloutSprite('02 · MEMORY', 'VECTOR + CONTEXT', { accent: '#7dd3fc' });
lblMem.position.set(-4.6, 3.65, -0.4);
const lblTool = makeCalloutSprite('03 · TOOL BELT', 'APIS · CODE · SEARCH', { accent: '#7dd3fc' });
lblTool.position.set(4.6, 3.2, -0.4);
const lblPlan = makeCalloutSprite('04 · PLANNER', 'VERIFY & LOOP', { accent: '#e0f2fe' });
lblPlan.position.set(0, 2.95, -4.0);
scene.add(lblCore, lblMem, lblTool, lblPlan);

// Glowing Schematic Loop Bus + 8 Signal Pulses
const loopCurve = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 2.1, 0),
    new THREE.Vector3(-4.6, 1.45, -0.4),
    new THREE.Vector3(-2.8, 1.35, -3.4),
    new THREE.Vector3(0, 1.35, -4.0),
    new THREE.Vector3(2.8, 1.35, -3.4),
    new THREE.Vector3(4.6, 1.5, -0.4),
  ],
  true
);
const loopTubeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 2.0, transparent: true, opacity: 0.75 });
const loopTube = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 96, 0.048, 8, true), loopTubeMat);
scene.add(loopTube);

const pulses = [];
for (let i = 0; i < 8; i++) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x7dd3fc, emissiveIntensity: 3.5 })
  );
  scene.add(m);
  pulses.push(m);
}

const CAM_KEYS = [
  { t: 0.0, pos: [0.0, 9.6, 12.2], target: [0, 1.3, -0.4], fov: 35 },
  { t: 3.6, pos: [-7.4, 5.8, 7.8], target: [-2.8, 1.5, -0.3], fov: 35 },
  { t: 7.4, pos: [7.4, 5.8, 7.8], target: [2.8, 1.5, -0.3], fov: 35 },
  { t: 11.0, pos: [0.0, 8.2, 11.8], target: [0, 1.4, -0.8], fov: 36 },
  { t: 15.0, pos: [5.8, 8.8, 12.2], target: [0, 1.2, -0.6], fov: 37 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  coreGroup.scale.set(1, Math.max(0.001, easeOutBack(clamp((t - 0.25) / 1.05))), 1);
  coreNucleus.rotation.set(Math.sin(t * 0.6) * 0.28, t * 0.75, 0);
  coreSpark.rotation.y = -t * 1.8;
  ringA.rotation.set(0.45 + Math.sin(t * 0.5) * 0.2, t * 0.95, 0);
  ringB.rotation.z = -t * 0.75;
  lblCore.material.opacity = smoothstep(0.5, 1.2, t);

  memGroup.scale.set(1, Math.max(0.001, easeOutBack(clamp((t - 3.65) / 1.0))), 1);
  lblMem.material.opacity = smoothstep(3.8, 4.5, t);

  toolGroup.scale.set(1, Math.max(0.001, easeOutBack(clamp((t - 7.15) / 1.0))), 1);
  gear1.rotation.z = t * 1.5;
  gear2.rotation.z = -t * 2.15;
  toolCrystal.rotation.y = t * 1.4;
  lblTool.material.opacity = smoothstep(7.3, 8.0, t);

  planGroup.scale.set(1, Math.max(0.001, easeOutBack(clamp((t - 10.1) / 0.9))), 1);
  lblPlan.material.opacity = smoothstep(10.3, 11.0, t);

  const loopVis = smoothstep(10.3, 11.2, t);
  loopTubeMat.opacity = loopVis * 0.85;
  pulses.forEach((p, i) => {
    p.visible = loopVis > 0.05;
    const u = ((t * 0.2 + i / pulses.length) % 1 + 1) % 1;
    p.position.copy(loopCurve.getPoint(u));
    p.scale.setScalar(loopVis * (0.9 + 0.22 * Math.sin(t * 8 + i)));
  });
});
