// 09 · Spotlight Stage (HIGH) — "The Turing Test" (Ornate Collector's Victorian Toy Theatre)
import {
  THREE,
  createStage,
  makeWoodTextures,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'Act I · The Imitation Game', sub: 'Velvet curtains rise on two hidden contestants behind Screens A and B' },
  { t: 3.8, dur: 3.2, title: 'Act II · Text Across the Stage', sub: 'Only typed questions and replies pass to the interrogator' },
  { t: 7.4, dur: 3.3, title: 'Act III · Behind the Flats', sub: 'One responder is human — the other is a clockwork machine' },
  { t: 11.0, dur: 3.6, title: 'Act IV · Can You Tell?', sub: 'If the answers are indistinguishable, has the machine passed?' },
];

const stage = createStage({
  bg: 0x0b0811,
  fov: 35,
  exposure: 1.12,
  fog: { color: 0x0b0811, density: 0.018 },
  env: true,
  envOptions: { warm: 0xffd78c, cool: 0x7dd3fc, floor: 0x1e1310, intensity: 0.85 },
  bloom: { strength: 0.55, radius: 0.55, threshold: 0.85 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Rich theatrical lighting + twin dramatic volumetric spotlights
scene.add(new THREE.HemisphereLight(0xffedd5, 0x2a1a28, 0.58));

const spotA = new THREE.SpotLight(0xffe7ba, 85, 26, Math.PI * 0.23, 0.48, 1.1);
spotA.position.set(-3.4, 9.2, 5.4);
spotA.target.position.set(-2.7, 1.5, -1.3);
spotA.castShadow = true;
scene.add(spotA, spotA.target);

const spotB = new THREE.SpotLight(0xbae6fd, 85, 26, Math.PI * 0.23, 0.48, 1.1);
spotB.position.set(3.4, 9.2, 5.4);
spotB.target.position.set(2.7, 1.5, -1.3);
spotB.castShadow = true;
scene.add(spotB, spotB.target);

const spotCenter = new THREE.SpotLight(0xfde68a, 65, 24, Math.PI * 0.26, 0.52, 1.1);
spotCenter.position.set(0, 8.8, 6.5);
spotCenter.target.position.set(0, 1.2, 1.2);
scene.add(spotCenter, spotCenter.target);

function makeVolBeam(hex, x, z) {
  const mat = new THREE.MeshBasicMaterial({
    color: hex,
    transparent: true,
    opacity: 0.1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.25, 9.0, 28, 1, true), mat);
  cone.position.set(x, 4.5, z);
  scene.add(cone);
  return { cone, mat };
}
const beamA = makeVolBeam(0xfde68a, -2.7, -1.1);
const beamB = makeVolBeam(0x7dd3fc, 2.7, -1.1);

// Polished dark walnut stage apron floor
const wood = makeWoodTextures({ base: '#5a3622', grain: '#2e180c', planks: 12, seed: 909 });
wood.map.repeat.set(2.4, 2.4);
const stageFloor = new THREE.Mesh(
  new THREE.BoxGeometry(17, 0.65, 11),
  new THREE.MeshStandardMaterial({ map: wood.map, bumpMap: wood.bump, bumpScale: 0.06, roughness: 0.48, metalness: 0.08 })
);
stageFloor.position.set(0, -0.32, 0);
stageFloor.receiveShadow = true;
scene.add(stageFloor);

// Illustrated Painted Moonlit Night Sky Scenic Backdrop!
const skyTex = makeCanvasTexture(1024, 640, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0f172a');
  g.addColorStop(0.65, '#1e1b4b');
  g.addColorStop(1, '#312e81');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Painted crescent moon
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath(); ctx.arc(w * 0.5, h * 0.25, 58, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#141736';
  ctx.beginPath(); ctx.arc(w * 0.5 + 22, h * 0.23, 52, 0, Math.PI * 2); ctx.fill();
  // Golden theatrical stars
  for (let i = 0; i < 65; i++) {
    const sx = ((i * 157) % (w - 80)) + 40;
    const sy = ((i * 97) % (h * 0.65)) + 30;
    ctx.fillStyle = i % 3 === 0 ? '#fde68a' : '#e2e8f0';
    ctx.beginPath(); ctx.arc(sx, sy, i % 4 === 0 ? 3.5 : 2, 0, Math.PI * 2); ctx.fill();
  }
});
const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), new THREE.MeshStandardMaterial({ map: skyTex, roughness: 0.85 }));
backdrop.position.set(0, 4.4, -4.5);
scene.add(backdrop);

// Ornate Gilded Victorian Proscenium Arch with Fluted Columns & Scalloped Valance
const goldMat = new THREE.MeshStandardMaterial({ color: 0xe2a832, roughness: 0.26, metalness: 0.82 });
const crimsonVelvet = new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.88 });

[-6.1, 6.1].forEach((x) => {
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 8.2, 16), goldMat);
  col.position.set(x, 3.8, 3.6);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.75, 1.25), goldMat);
  plinth.position.set(x, 0.38, 3.6);
  const cap = plinth.clone();
  cap.position.y = 7.4;
  scene.add(col, plinth, cap);
});
const topBeam = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.15, 1.1), goldMat);
topBeam.position.set(0, 7.65, 3.6);
scene.add(topBeam);

// Scalloped crimson velvet valance swags across the top proscenium
for (let i = -3; i <= 3; i++) {
  const swag = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 12), crimsonVelvet);
  swag.scale.set(1.0, 0.55, 0.4);
  swag.position.set(i * 1.75, 6.95, 3.35);
  scene.add(swag);
}

// Brass Clamshell Footlights glowing warmly along the front lip
for (let i = -5; i <= 5; i++) {
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.14, 12, 1, false, 0, Math.PI), goldMat);
  shell.rotation.y = Math.PI;
  shell.position.set(i * 1.02, 0.1, 3.42);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 3.0 })
  );
  bulb.position.set(i * 1.02, 0.12, 3.35);
  scene.add(shell, bulb);
}

// Pleated Crimson Velvet Curtains (built from 6 vertical pleated tubes each!)
function makePleatedCurtain(side) {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 7.4, 14), crimsonVelvet);
    fold.position.set((i - 2.5) * 0.92, 3.7, 0);
    g.add(fold);
  }
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 7.4, 0.6), goldMat);
  trim.position.set(side < 0 ? 2.75 : -2.75, 3.7, 0.15);
  g.add(trim);
  g.position.set(side * 2.85, 0, 3.05);
  return g;
}
const curtainL = makePleatedCurtain(-1);
const curtainR = makePleatedCurtain(1);
scene.add(curtainL, curtainR);

// Ornate Filigree Stage Screens A & B
function makeFiligreeScreen(letter, accentCss) {
  const tex = makeCanvasTexture(384, 540, (ctx, w, h) => {
    ctx.fillStyle = '#1b1829';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e2a832';
    ctx.lineWidth = 18;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, w - 72, h - 72);
    ctx.fillStyle = accentCss;
    ctx.font = '800 185px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, w / 2, h / 2);
    ctx.font = '700 28px Georgia, serif';
    ctx.fillStyle = '#e2a832';
    ctx.fillText('CONTESTANT', w / 2, h - 72);
  });
  const pivot = new THREE.Group();
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 3.65, 0.14),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.15 })
  );
  panel.position.set(1.275, 1.825, 0);
  panel.castShadow = true;
  panel.receiveShadow = true;
  pivot.add(panel);
  return pivot;
}

const screenA = makeFiligreeScreen('A', '#fde68a');
screenA.position.set(-4.0, 0, -0.35);
const screenB = makeFiligreeScreen('B', '#7dd3fc');
screenB.position.set(1.45, 0, -0.35);
scene.add(screenA, screenB);

// Contestant A: Warm Carved Mahogany Articulated Human Marionette Figure
const human = new THREE.Group();
human.position.set(-2.7, 0, -1.75);
const hWood = new THREE.MeshStandardMaterial({ color: 0xe69f38, roughness: 0.42, metalness: 0.1 });
const hCoat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.68 });
const hTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.64, 1.55, 22), hCoat);
hTorso.position.y = 1.05;
hTorso.castShadow = true;
const hHead = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 18), hWood);
hHead.position.y = 2.25;
hHead.castShadow = true;
const hHatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 22), new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.7 }));
hHatBrim.position.y = 2.62;
const hHatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.52, 22), new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.7 }));
hHatTop.position.y = 2.9;
human.add(hTorso, hHead, hHatBrim, hHatTop);
scene.add(human);

// Contestant B: Intricate Victorian Brass & Cyan Clockwork Automaton with Spinning Chest Gear!
const machine = new THREE.Group();
machine.position.set(2.7, 0, -1.75);
const botBrass = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.22, metalness: 0.85 });
const bTorso = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.52, 0.76), botBrass);
bTorso.position.y = 1.05;
bTorso.castShadow = true;
const bChestGear = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 12), goldMat);
bChestGear.rotation.x = Math.PI / 2;
bChestGear.position.set(0, 1.1, 0.42);
const bHead = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.78, 0.76), botBrass);
bHead.position.y = 2.24;
bHead.castShadow = true;
const bVisor = new THREE.Mesh(
  new THREE.BoxGeometry(0.72, 0.24, 0.1),
  new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x22d3ee, emissiveIntensity: 3.2 })
);
bVisor.position.set(0, 2.26, 0.36);
const bAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.55, 8), goldMat);
bAnt.position.y = 2.88;
machine.add(bTorso, bChestGear, bHead, bVisor, bAnt);
scene.add(machine);

// Front-center Victorian Interrogator's Writing Desk with Glowing Emerald Banker's Lamp!
const deskGroup = new THREE.Group();
deskGroup.position.set(0, 0, 1.55);
const deskBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 1.05), new THREE.MeshStandardMaterial({ color: 0x3f2314, roughness: 0.52 }));
deskBody.position.y = 0.52;
deskBody.castShadow = true;
const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.45, 12), goldMat);
lampStem.position.set(-0.65, 1.26, 0.1);
const lampShade = new THREE.Mesh(
  new THREE.CylinderGeometry(0.18, 0.22, 0.36, 14),
  new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 1.8 })
);
lampShade.rotation.z = Math.PI / 2;
lampShade.position.set(-0.65, 1.48, 0.1);
deskGroup.add(deskBody, lampStem, lampShade);
scene.add(deskGroup);

// Glowing golden question-note envelopes flying from interrogator to both screens
const cardTex = makeCanvasTexture(256, 160, (ctx, w, h) => {
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#1e293b';
  ctx.font = '800 94px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', w / 2, h / 2);
});
const cardMat = new THREE.MeshStandardMaterial({ map: cardTex, emissive: 0xfef3c7, emissiveIntensity: 0.65 });
const cardA = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.5, 0.06), cardMat);
const cardB = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.5, 0.06), cardMat);
scene.add(cardA, cardB);

const CAM_KEYS = [
  { t: 0.0, pos: [0.0, 3.1, 13.4], target: [0, 2.0, 0], fov: 36 },
  { t: 3.6, pos: [0.0, 2.8, 10.4], target: [0, 1.75, 0.1], fov: 35 },
  { t: 7.4, pos: [-2.6, 2.9, 9.6], target: [0, 1.8, -0.8], fov: 35 },
  { t: 11.2, pos: [2.4, 2.9, 9.8], target: [0, 1.8, -0.8], fov: 35 },
  { t: 15.0, pos: [0.0, 3.1, 12.2], target: [0, 1.9, -0.4], fov: 36 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  const openU = smootherstep(0.2, 2.0, t);
  curtainL.position.x = lerp(-2.85, -6.4, openU);
  curtainR.position.x = lerp(2.85, 6.4, openU);

  const msgPhase = smoothstep(3.6, 4.1, t) * (1 - smoothstep(7.0, 7.5, t));
  const trip = Math.sin(clamp((t - 3.8) / 3.2) * Math.PI);
  cardA.visible = msgPhase > 0.02;
  cardB.visible = msgPhase > 0.02;
  cardA.position.set(lerp(-0.3, -2.6, trip), 1.5 + Math.sin(trip * Math.PI) * 0.72, lerp(1.3, -0.1, trip));
  cardB.position.set(lerp(0.3, 2.6, trip), 1.5 + Math.sin(trip * Math.PI) * 0.72, lerp(1.3, -0.1, trip));
  cardA.rotation.y = trip * 0.6;
  cardB.rotation.y = -trip * 0.6;

  const revealU = smootherstep(7.4, 9.2, t);
  screenA.rotation.y = -revealU * Math.PI * 0.7;
  screenB.rotation.y = revealU * Math.PI * 0.7;

  const bow = smoothstep(11.4, 12.4, t) * Math.sin(clamp((t - 11.4) / 2.2) * Math.PI) * 0.25;
  human.rotation.x = bow;
  machine.rotation.x = bow;
  bChestGear.rotation.z = t * 2.6;

  const stageLit = smoothstep(0.4, 1.7, t);
  spotA.intensity = stageLit * (55 + revealU * 50);
  spotB.intensity = stageLit * (55 + revealU * 50);
  beamA.mat.opacity = stageLit * (0.06 + revealU * 0.08);
  beamB.mat.opacity = stageLit * (0.06 + revealU * 0.08);
});
