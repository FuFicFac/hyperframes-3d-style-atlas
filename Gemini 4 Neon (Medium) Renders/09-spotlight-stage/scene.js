// 09 · Spotlight Stage — "The Turing Test" (Victorian Toy Theatre)
import {
  THREE,
  createStage,
  makeWoodTexture,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'Act I · The Imitation Game', sub: 'An interrogator sends questions to two hidden contestants' },
  { t: 3.8, dur: 3.2, title: 'Act II · Text Alone', sub: 'Only the answers cross the stage — never a face or voice' },
  { t: 7.4, dur: 3.3, title: 'Act III · Behind the Screens', sub: 'One responder is human; the other is a thinking machine' },
  { t: 11.0, dur: 3.6, title: 'Act IV · Can You Tell?', sub: 'If you cannot tell them apart, does the machine think?' },
];

const stage = createStage({
  bg: 0x09070c,
  fov: 35,
  exposure: 1.1,
  fog: { color: 0x09070c, density: 0.022 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Theatrical ambient + dramatic spotlights
scene.add(new THREE.HemisphereLight(0xfef3c7, 0x1e1b2e, 0.38));

const spotA = new THREE.SpotLight(0xffedd5, 65, 24, Math.PI * 0.22, 0.5, 1.2);
spotA.position.set(-3.2, 8.8, 5.2);
spotA.target.position.set(-2.6, 1.4, -1.2);
spotA.castShadow = true;
scene.add(spotA, spotA.target);

const spotB = new THREE.SpotLight(0xbae6fd, 65, 24, Math.PI * 0.22, 0.5, 1.2);
spotB.position.set(3.2, 8.8, 5.2);
spotB.target.position.set(2.6, 1.4, -1.2);
spotB.castShadow = true;
scene.add(spotB, spotB.target);

const spotCenter = new THREE.SpotLight(0xfde68a, 50, 22, Math.PI * 0.25, 0.55, 1.2);
spotCenter.position.set(0, 8.5, 6.2);
spotCenter.target.position.set(0, 1.1, 1.2);
scene.add(spotCenter, spotCenter.target);

// Volumetric spotlight cones (additive soft beams)
function makeBeam(colorHex, x, z) {
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1, 8.5, 24, 1, true), mat);
  cone.position.set(x, 4.3, z);
  scene.add(cone);
  return { cone, mat };
}
const beamA = makeBeam(0xfde68a, -2.6, -1.0);
const beamB = makeBeam(0x7dd3fc, 2.6, -1.0);

// Dark walnut planked stage floor
const woodTex = makeWoodTexture({ base: '#4a2e1d', grain: '#2b180e', planks: 10, seed: 909 });
woodTex.repeat.set(2, 2);
const stageFloor = new THREE.Mesh(
  new THREE.BoxGeometry(16, 0.6, 10),
  new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.65, metalness: 0.05 })
);
stageFloor.position.set(0, -0.3, 0);
stageFloor.receiveShadow = true;
scene.add(stageFloor);

// Deep starry velvet backdrop
const backdrop = new THREE.Mesh(
  new THREE.PlaneGeometry(16, 10),
  new THREE.MeshStandardMaterial({ color: 0x161124, roughness: 0.95 })
);
backdrop.position.set(0, 4.2, -4.4);
scene.add(backdrop);

// Gilded Victorian Proscenium Arch
const goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.32, metalness: 0.72 });
const crimsonMat = new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.85 });

[-5.9, 5.9].forEach((x) => {
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.0, 0.9), goldMat);
  pillar.position.set(x, 3.8, 3.6);
  scene.add(pillar);
});
const topArch = new THREE.Mesh(new THREE.BoxGeometry(13.2, 1.25, 1.0), goldMat);
topArch.position.set(0, 7.3, 3.6);
scene.add(topArch);

// Footlights along front lip of the stage
for (let i = -4; i <= 4; i++) {
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lamp.position.set(i * 1.15, 0.12, 3.3);
  scene.add(lamp);
}

// Animated Crimson Velvet Curtains (left & right)
const curtainLeft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 7.2, 0.35), crimsonMat);
curtainLeft.position.set(-2.8, 3.6, 3.15);
const curtainRight = new THREE.Mesh(new THREE.BoxGeometry(5.6, 7.2, 0.35), crimsonMat);
curtainRight.position.set(2.8, 3.6, 3.15);
scene.add(curtainLeft, curtainRight);

// Two tall Stage Screens (A & B) that swing open in Act III
function makeScreen(label, accentHex) {
  const tex = makeCanvasTexture(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1e1b2e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 18;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = accentHex;
    ctx.font = '800 180px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2);
  });
  const pivot = new THREE.Group();
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 3.5, 0.12),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65 })
  );
  panel.position.set(1.2, 1.75, 0);
  panel.castShadow = true;
  panel.receiveShadow = true;
  pivot.add(panel);
  return pivot;
}

const screenA = makeScreen('A', '#fde68a');
screenA.position.set(-3.8, 0, -0.3);
scene.add(screenA);

const screenB = makeScreen('B', '#7dd3fc');
screenB.position.set(1.4, 0, -0.3);
scene.add(screenB);

// Contestant A (Human puppet silhouette — warm carved maple figure)
const human = new THREE.Group();
human.position.set(-2.6, 0, -1.65);
const humanMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 });
const hTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 1.55, 20), humanMat);
hTorso.position.y = 1.0;
hTorso.castShadow = true;
const hHead = new THREE.Mesh(new THREE.SphereGeometry(0.44, 22, 18), humanMat);
hHead.position.y = 2.18;
hHead.castShadow = true;
human.add(hTorso, hHead);
scene.add(human);

// Contestant B (Sleek brass & cyan AI Automaton)
const machine = new THREE.Group();
machine.position.set(2.6, 0, -1.65);
const botMetal = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.75 });
const bTorso = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.45, 0.72), botMetal);
bTorso.position.y = 1.0;
bTorso.castShadow = true;
const bHead = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.72, 0.72), botMetal);
bHead.position.y = 2.15;
bHead.castShadow = true;
const bVisor = new THREE.Mesh(
  new THREE.BoxGeometry(0.68, 0.22, 0.1),
  new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x22d3ee, emissiveIntensity: 2.5 })
);
bVisor.position.set(0, 2.18, 0.35);
machine.add(bTorso, bHead, bVisor);
scene.add(machine);

// Front-center Interrogator Desk + glowing floating Question Card
const desk = new THREE.Mesh(
  new THREE.BoxGeometry(1.9, 1.05, 1.0),
  new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.6 })
);
desk.position.set(0, 0.52, 1.55);
desk.castShadow = true;
scene.add(desk);

// Floating glowing message envelopes traveling between desk and screens
const cardTex = makeCanvasTexture(256, 160, (ctx, w, h) => {
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#1e293b';
  ctx.font = '800 92px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', w / 2, h / 2);
});
const cardMat = new THREE.MeshStandardMaterial({ map: cardTex, emissive: 0xfef3c7, emissiveIntensity: 0.45 });
const cardA = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.48, 0.06), cardMat);
const cardB = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.48, 0.06), cardMat);
scene.add(cardA, cardB);

const CAM_KEYS = [
  { t: 0.0, pos: [0.0, 3.0, 12.6], target: [0, 2.0, 0], fov: 36 },
  { t: 3.6, pos: [0.0, 2.7, 9.6], target: [0, 1.7, 0.2], fov: 35 },
  { t: 7.4, pos: [-2.4, 2.8, 8.8], target: [0, 1.7, -0.8], fov: 35 },
  { t: 11.2, pos: [2.2, 2.8, 9.0], target: [0, 1.7, -0.8], fov: 35 },
  { t: 15.0, pos: [0.0, 3.0, 11.4], target: [0, 1.8, -0.4], fov: 36 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  // Curtains part smoothly at opening
  const openU = smootherstep(0.25, 2.1, t);
  curtainLeft.position.x = lerp(-2.8, -6.2, openU);
  curtainRight.position.x = lerp(2.8, 6.2, openU);

  // Message cards glide from interrogator desk to Screen A & Screen B and back during Act II
  const msgPhase = smoothstep(3.6, 4.1, t) * (1 - smoothstep(7.0, 7.5, t));
  const trip = Math.sin(clamp((t - 3.8) / 3.2) * Math.PI);
  cardA.visible = msgPhase > 0.02;
  cardB.visible = msgPhase > 0.02;
  cardA.position.set(lerp(-0.3, -2.5, trip), 1.45 + Math.sin(trip * Math.PI) * 0.65, lerp(1.3, -0.1, trip));
  cardB.position.set(lerp(0.3, 2.5, trip), 1.45 + Math.sin(trip * Math.PI) * 0.65, lerp(1.3, -0.1, trip));
  cardA.rotation.y = trip * 0.6;
  cardB.rotation.y = -trip * 0.6;

  // Screens swing open in Act III to reveal Human & Machine
  const revealU = smootherstep(7.4, 9.2, t);
  screenA.rotation.y = -revealU * Math.PI * 0.68;
  screenB.rotation.y = revealU * Math.PI * 0.68;

  // Contestants gently animate & bow in Act IV
  const bow = smoothstep(11.4, 12.4, t) * Math.sin(clamp((t - 11.4) / 2.2) * Math.PI) * 0.25;
  human.rotation.x = bow;
  machine.rotation.x = bow;
  human.position.y = Math.sin(t * 2.2) * 0.04;
  machine.position.y = Math.sin(t * 2.2 + 1.2) * 0.04;

  // Spotlight intensities build dramatically
  const stageLit = smoothstep(0.5, 1.8, t);
  spotA.intensity = stageLit * (45 + revealU * 45);
  spotB.intensity = stageLit * (45 + revealU * 45);
  beamA.mat.opacity = stageLit * (0.05 + revealU * 0.07);
  beamB.mat.opacity = stageLit * (0.05 + revealU * 0.07);
});
