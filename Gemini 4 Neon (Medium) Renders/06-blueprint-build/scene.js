// 06 · Blueprint Build — "Anatomy of an AI Agent" (Cyanotype Drafting Sheet Come to Life)
import {
  THREE,
  createStage,
  makeBlueprintTexture,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutBack,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'The Reasoning Core', sub: 'A language model sits at the center of the blueprint' },
  { t: 3.8, dur: 3.2, title: 'Memory & Context', sub: 'Short-term working memory and long-term vector vaults attach' },
  { t: 7.3, dur: 3.3, title: 'Tools & Actions', sub: 'Search, code execution, and APIs extend what it can touch' },
  { t: 10.9, dur: 3.7, title: 'The Autonomous Loop', sub: 'Plan, act, observe, and refine until the goal is complete' },
];

const stage = createStage({
  bg: 0x072448,
  fov: 35,
  exposure: 1.12,
  fog: { color: 0x072448, density: 0.016 },
  beats: BEATS,
});
const { scene, camera } = stage;

scene.add(new THREE.HemisphereLight(0xbae6fd, 0x0c4a6e, 1.1));
const key = new THREE.DirectionalLight(0xe0f2fe, 1.8);
key.position.set(10, 16, 10);
scene.add(key);

// Cyanotype drafting sheet floor
const bpTex = makeBlueprintTexture();
bpTex.repeat.set(3, 3);
const sheet = new THREE.Mesh(
  new THREE.PlaneGeometry(36, 36),
  new THREE.MeshStandardMaterial({ map: bpTex, roughness: 0.9, metalness: 0.05 })
);
sheet.rotation.x = -Math.PI / 2;
scene.add(sheet);

// Helper: blueprint architectural solid + crisp glowing white wireframe edges
const solidMat = new THREE.MeshStandardMaterial({
  color: 0x0ea5e9,
  emissive: 0x0369a1,
  emissiveIntensity: 0.55,
  transparent: true,
  opacity: 0.32,
  roughness: 0.3,
});
const wireMat = new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.92 });
const accentWireMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 });

function makeBlueprintPart(geo, { accent = false } = {}) {
  const g = new THREE.Group();
  const fill = new THREE.Mesh(geo, solidMat);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), accent ? accentWireMat : wireMat);
  g.add(fill, edges);
  return g;
}

// Technical stencil label on the drafting sheet
function makeSheetLabel(text, x, z, w = 2.6, h = 0.65) {
  const tex = makeCanvasTexture(512, 128, (ctx, cw, ch) => {
    ctx.clearRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(186,230,253,0.7)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, cw - 8, ch - 8);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 44px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cw / 2, ch / 2);
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92 })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.03, z);
  scene.add(m);
  return m;
}

// 1. CENTER: LLM Reasoning Core
const coreGroup = new THREE.Group();
scene.add(coreGroup);

const corePedestal = makeBlueprintPart(new THREE.CylinderGeometry(1.65, 1.85, 0.4, 24));
corePedestal.position.y = 0.2;
coreGroup.add(corePedestal);

const coreIco = makeBlueprintPart(new THREE.IcosahedronGeometry(1.15, 1));
coreIco.position.y = 2.05;
coreGroup.add(coreIco);

const ring1 = new THREE.Mesh(
  new THREE.TorusGeometry(1.75, 0.03, 8, 64),
  new THREE.MeshBasicMaterial({ color: 0xbae6fd })
);
ring1.position.y = 2.05;
const ring2 = ring1.clone();
ring2.rotation.x = Math.PI / 2;
coreGroup.add(ring1, ring2);
const lblCore = makeSheetLabel('01 · LLM CORE', 0, 2.35);

// 2. LEFT: Memory Bank (3 stacked vector vaults)
const memGroup = new THREE.Group();
memGroup.position.set(-4.3, 0, -0.3);
scene.add(memGroup);
for (let i = 0; i < 3; i++) {
  const slab = makeBlueprintPart(new THREE.BoxGeometry(2.1, 0.65, 1.8), { accent: i === 1 });
  slab.position.y = 0.35 + i * 0.82;
  memGroup.add(slab);
}
const lblMem = makeSheetLabel('02 · MEMORY', -4.3, 1.65);

// 3. RIGHT: Tool Modules (gear, terminal block, API prism)
const toolGroup = new THREE.Group();
toolGroup.position.set(4.3, 0, -0.3);
scene.add(toolGroup);

const toolBase = makeBlueprintPart(new THREE.BoxGeometry(2.3, 0.35, 2.0));
toolBase.position.y = 0.18;
toolGroup.add(toolBase);

const toolGear = makeBlueprintPart(new THREE.CylinderGeometry(0.72, 0.72, 0.26, 12), { accent: true });
toolGear.rotation.x = Math.PI / 2;
toolGear.position.set(-0.55, 1.35, 0.15);
toolGroup.add(toolGear);

const toolPrism = makeBlueprintPart(new THREE.OctahedronGeometry(0.68, 0));
toolPrism.position.set(0.58, 1.45, -0.15);
toolGroup.add(toolPrism);
const lblTool = makeSheetLabel('03 · TOOLS', 4.3, 1.65);

// 4. BACK: Planning & Evaluation Bridge
const planGroup = new THREE.Group();
planGroup.position.set(0, 0, -3.7);
scene.add(planGroup);
const planArch = makeBlueprintPart(new THREE.BoxGeometry(4.4, 1.3, 0.9), { accent: true });
planArch.position.y = 0.65;
planGroup.add(planArch);
const lblPlan = makeSheetLabel('04 · PLANNER', 0, -2.55);

// Leader conduit lines connecting all 4 subsystems in a closed agent loop
const loopCurve = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 1.9, 0),
    new THREE.Vector3(-4.3, 1.3, -0.3),
    new THREE.Vector3(-2.6, 1.3, -3.2),
    new THREE.Vector3(0, 1.2, -3.7),
    new THREE.Vector3(2.6, 1.3, -3.2),
    new THREE.Vector3(4.3, 1.4, -0.3),
  ],
  true
);
const loopTube = new THREE.Mesh(
  new THREE.TubeGeometry(loopCurve, 80, 0.04, 8, true),
  new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.75 })
);
scene.add(loopTube);

// Orbiting glowing blueprint signal pulses
const pulses = [];
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  scene.add(m);
  pulses.push(m);
}

const CAM_KEYS = [
  { t: 0.0, pos: [0.0, 9.5, 11.2], target: [0, 1.0, -0.4], fov: 36 },
  { t: 3.6, pos: [-6.8, 5.2, 6.8], target: [-2.8, 1.2, -0.2], fov: 35 },
  { t: 7.4, pos: [6.8, 5.4, 6.8], target: [2.8, 1.2, -0.2], fov: 35 },
  { t: 11.0, pos: [0.0, 7.8, 10.6], target: [0, 1.1, -0.8], fov: 36 },
  { t: 15.0, pos: [5.4, 8.2, 10.8], target: [0, 1.0, -0.8], fov: 37 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  // Staggered extrusion rise from the drafting paper
  const coreRise = easeOutBack(clamp((t - 0.3) / 1.1));
  coreGroup.scale.set(1, Math.max(0.001, coreRise), 1);
  coreIco.rotation.y = t * 0.7;
  coreIco.rotation.x = Math.sin(t * 0.6) * 0.25;
  ring1.rotation.y = t * 0.9;
  ring1.rotation.x = 0.45 + Math.sin(t * 0.5) * 0.2;
  ring2.rotation.z = -t * 0.7;
  lblCore.material.opacity = smoothstep(0.4, 1.0, t) * 0.92;

  const memRise = easeOutBack(clamp((t - 3.7) / 1.0));
  memGroup.scale.set(1, Math.max(0.001, memRise), 1);
  lblMem.material.opacity = smoothstep(3.8, 4.4, t) * 0.92;

  const toolRise = easeOutBack(clamp((t - 7.2) / 1.0));
  toolGroup.scale.set(1, Math.max(0.001, toolRise), 1);
  toolGear.rotation.z = t * 1.4;
  toolPrism.rotation.y = -t * 1.1;
  lblTool.material.opacity = smoothstep(7.3, 7.9, t) * 0.92;

  const planRise = easeOutBack(clamp((t - 10.2) / 0.9));
  planGroup.scale.set(1, Math.max(0.001, planRise), 1);
  lblPlan.material.opacity = smoothstep(10.3, 10.9, t) * 0.92;

  const loopVis = smoothstep(10.4, 11.2, t);
  loopTube.material.opacity = loopVis * 0.75;
  pulses.forEach((p, i) => {
    p.visible = loopVis > 0.05;
    const u = ((t * 0.18 + i / pulses.length) % 1 + 1) % 1;
    p.position.copy(loopCurve.getPoint(u));
    p.scale.setScalar(loopVis * (0.9 + 0.2 * Math.sin(t * 8 + i)));
  });
});
