// 10 · Exploded View — Gemini 4 Carbon (High)
// "Inside a robot vacuum" as a multi-axis radial + vertical industrial-design teardown!
import {
  THREE,
  initCarbonStage,
  paintTexture,
  makeTagSprite,
  mix,
  smooth,
  quintic,
  sampleCamera,
} from './carbon-core.js';

const CHAPTERS = [
  { t: 0.4, dur: 2.9, title: 'Seamless Industrial Form', sub: 'Anodized space-grey armor conceals a dense autonomous robot' },
  { t: 3.6, dur: 3.5, title: 'Multi-Axis Teardown', sub: 'Vertical core decks rise as wheels, bumper, and HEPA slide radially' },
  { t: 7.4, dur: 3.4, title: 'SLAM Optics + Neural PCB', sub: 'Dual-lens LiDAR maps rooms at 360° directly into the compute die' },
  { t: 11.1, dur: 3.5, title: 'Precision Reassembly', sub: 'Every radial module and vertical deck locks flush into one unit' },
];

const { scene, camera, start } = initCarbonStage({
  bg: 0x080b10,
  fov: 32,
  exposure: 1.06,
  fog: { color: 0x080b10, density: 0.014 },
  ibl: { top: 0xffffff, key: 0xe2e8f0, fill: 0x38bdf8, ground: 0x080b10, gain: 0.98 },
  bloom: { strength: 0.28, radius: 0.34, threshold: 1.45 },
  chapters: CHAPTERS,
});

scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 0.75));
const key = new THREE.DirectionalLight(0xffffff, 2.5);
key.position.set(9, 15, 11);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
scene.add(key);

const cyanRim = new THREE.DirectionalLight(0x38bdf8, 2.1);
cyanRim.position.set(-11, 7, -9);
scene.add(cyanRim);

const copperRim = new THREE.DirectionalLight(0xf59e0b, 1.15);
copperRim.position.set(10, 4, -10);
scene.add(copperRim);

// Dark metallic studio floor with precision CAD reticle rings
const reticleTex = paintTexture(1024, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#0c1018';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 2;
  [180, 310, 440].forEach((r) => { ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2); ctx.stroke(); });
  ctx.beginPath(); ctx.moveTo(w / 2, 40); ctx.lineTo(w / 2, h - 40); ctx.moveTo(40, h / 2); ctx.lineTo(w - 40, h / 2); ctx.stroke();
}, { clampEdge: true });

const floor = new THREE.Mesh(
  new THREE.CylinderGeometry(7.6, 7.8, 0.2, 72),
  new THREE.MeshStandardMaterial({ map: reticleTex, roughness: 0.24, metalness: 0.72 })
);
floor.position.y = -0.52;
floor.receiveShadow = true;
scene.add(floor);

const robot = new THREE.Group();
robot.position.y = 0.2;
scene.add(robot);

// Industrial PBR Materials
const spaceGrey = new THREE.MeshStandardMaterial({ color: 0x222732, roughness: 0.26, metalness: 0.75 });
const brushedTi = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.94 });
const blackPcb = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.45 });
const copper = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.2, metalness: 0.92 });
const liIonOrange = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.32, metalness: 0.35 });
const polyGlass = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.4 });
const laserGlow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 3.0 });

// Axis guide hairlines (vertical + radial X/Z)
const axisMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 });
const vAxis = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 7.5, 8), axisMat);
vAxis.position.y = 3.2;
const xAxis = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 8.8, 8), axisMat);
xAxis.rotation.z = Math.PI / 2;
xAxis.position.y = 1.45;
robot.add(vAxis, xAxis);

// DECK 5 (Top): Space-Grey Top Cover + Glass Control Ring + Dual-Lens LiDAR Turret
const deckTop = new THREE.Group();
const cover = new THREE.Mesh(new THREE.CylinderGeometry(2.58, 2.68, 0.36, 64), spaceGrey);
cover.castShadow = true;
const trimRing = new THREE.Mesh(new THREE.TorusGeometry(2.59, 0.05, 14, 72), brushedTi);
trimRing.rotation.x = Math.PI / 2;
trimRing.position.y = 0.18;
const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 0.46, 40), spaceGrey);
turret.position.set(0, 0.4, -0.4);
const lidarHalo = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.048, 12, 40), laserGlow);
lidarHalo.rotation.x = Math.PI / 2;
lidarHalo.position.set(0, 0.42, -0.4);
const lidarRotor = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.24, 20), copper);
lidarRotor.position.set(0, 0.36, -0.4);
deckTop.add(cover, trimRing, turret, lidarHalo, lidarRotor);
robot.add(deckTop);

// RADIAL FRONT: Spring-Loaded IR Bumper Shell (slides forward along +Z!)
const modBumper = new THREE.Group();
const bumperArc = new THREE.Mesh(
  new THREE.CylinderGeometry(2.74, 2.74, 0.56, 48, 1, true, -Math.PI * 0.44, Math.PI * 0.88),
  spaceGrey
);
const irWindow = new THREE.Mesh(
  new THREE.CylinderGeometry(2.76, 2.76, 0.14, 48, 1, true, -Math.PI * 0.35, Math.PI * 0.7),
  laserGlow
);
modBumper.add(bumperArc, irWindow);
robot.add(modBumper);

// DECK 4: Matte-Black Neural SLAM Motherboard + Gold Trace Rings + Orange 8-Cell Battery Brick
const deckPcb = new THREE.Group();
const boardPlate = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.11, 48), blackPcb);
const socHeatspreader = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.17, 1.05), brushedTi);
socHeatspreader.position.y = 0.11;
const socDie = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.21, 0.58), laserGlow);
socDie.position.y = 0.11;
const batteryBrick = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.38, 0.78), liIonOrange);
batteryBrick.position.set(0, 0.22, 0.95);
deckPcb.add(boardPlate, socHeatspreader, socDie, batteryBrick);
for (let i = 0; i < 14; i++) {
  const a = (i / 14) * Math.PI * 2;
  if (Math.sin(a) > 0.45) continue;
  const smd = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.16), i % 2 ? copper : brushedTi);
  smd.position.set(Math.cos(a) * 1.55, 0.1, Math.sin(a) * 1.55);
  smd.rotation.y = -a;
  deckPcb.add(smd);
}
robot.add(deckPcb);

// DECK 3 + RADIAL REAR: Dual-Cyclone Polycarbonate Bin + Rear-Sliding HEPA Cartridge!
const deckCyclone = new THREE.Group();
const binShell = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.58, 1.38), polyGlass);
binShell.position.set(0, 0, -0.68);
[-0.55, 0.55].forEach((cx) => {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.48, 20), copper);
  cone.rotation.x = Math.PI;
  cone.position.set(cx, 0.02, -0.68);
  deckCyclone.add(cone);
});
deckCyclone.add(binShell);

const modHepa = new THREE.Group();
const hepaFrame = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.42, 0.36), brushedTi);
for (let f = -5; f <= 5; f++) {
  const pleat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.38), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
  pleat.position.x = f * 0.13;
  modHepa.add(pleat);
}
modHepa.add(hepaFrame);
deckCyclone.add(modHepa);
robot.add(deckCyclone);

// DECK 2 + RADIAL LEFT/RIGHT WHEELS: Brushless Impeller + Dual Silicone Rollers + Exploding Drive Wheels!
const deckDrive = new THREE.Group();
const impeller = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.44, 28), copper);
impeller.position.set(0, 0, -0.35);
const rollerA = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.25, 20), liIonOrange);
rollerA.rotation.z = Math.PI / 2;
rollerA.position.set(0, -0.08, 0.72);
const rollerB = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.25, 20), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45 }));
rollerB.rotation.z = Math.PI / 2;
rollerB.position.set(0, -0.08, 1.16);
deckDrive.add(impeller, rollerA, rollerB);

function makeWheelPod(side) {
  const pod = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.32, 28), spaceGrey);
  tire.rotation.z = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.35, 18), brushedTi);
  rim.rotation.z = Math.PI / 2;
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.65), copper);
  strut.position.set(-side * 0.25, 0.12, -0.2);
  pod.add(tire, rim, strut);
  pod.position.set(side * 2.02, -0.04, 0.12);
  return pod;
}
const wheelL = makeWheelPod(-1);
const wheelR = makeWheelPod(1);
deckDrive.add(wheelL, wheelR);
robot.add(deckDrive);

// DECK 1 (Bottom): Lower Cliff-Sensor Chassis + Spinning Tri-Arm Edge Sweeper
const deckBase = new THREE.Group();
const basePan = new THREE.Mesh(new THREE.CylinderGeometry(2.58, 2.48, 0.22, 64), spaceGrey);
basePan.castShadow = true;
const sweeper = new THREE.Group();
sweeper.position.set(1.72, -0.16, 1.38);
for (let a = 0; a < 3; a++) {
  const bristle = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 0.06), laserGlow);
  bristle.rotation.y = (a * Math.PI * 2) / 3;
  sweeper.add(bristle);
}
deckBase.add(basePan, sweeper);
robot.add(deckBase);

const STACK = [
  { g: deckBase, y0: 0.12, y1: 0.12 },
  { g: deckDrive, y0: 0.36, y1: 1.52 },
  { g: deckCyclone, y0: 0.52, y1: 2.98 },
  { g: deckPcb, y0: 0.66, y1: 4.35 },
  { g: deckTop, y0: 0.82, y1: 5.75 },
];

// Crisp Floating 3D Industrial Callouts
const tags = [
  { sp: makeTagSprite('LIDAR SLAM', 'DUAL-LENS 360°', { color: '#38bdf8' }), pos: [3.75, 5.95, 0] },
  { sp: makeTagSprite('NEURAL PCB', 'SLAM + 8S LI-ION', { color: '#f97316' }), pos: [-3.85, 4.4, 0] },
  { sp: makeTagSprite('DUAL CYCLONE', 'RADIAL HEPA', { color: '#cbd5e1' }), pos: [3.85, 3.05, 0] },
  { sp: makeTagSprite('DRIVE MODULES', 'RADIAL SUSPENSION', { color: '#eab308' }), pos: [-3.95, 2.15, 0] },
];
tags.forEach(({ sp, pos }) => {
  sp.position.set(...pos);
  sp.material.opacity = 0;
  scene.add(sp);
});

const SHOTS = [
  { t: 0.0, eye: [6.8, 4.0, 8.4], look: [0, 0.85, 0], fov: 33 },
  { t: 3.4, eye: [8.8, 5.5, 11.2], look: [0, 2.8, 0], fov: 33 },
  { t: 7.4, eye: [-7.6, 5.9, 9.8], look: [0, 3.7, 0], fov: 32 },
  { t: 11.0, eye: [8.0, 5.0, 10.8], look: [0, 2.5, 0], fov: 33 },
  { t: 15.0, eye: [6.4, 3.8, 8.4], look: [0, 0.85, 0], fov: 33 },
];

start((t) => {
  const shot = sampleCamera(SHOTS, t);
  camera.position.set(...shot.eye);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);

  const openU = quintic(2.2, 5.1, t);
  const closeU = quintic(10.8, 13.5, t);
  const exp = openU * (1 - closeU);

  // Vertical separation
  STACK.forEach((s, i) => {
    const hover = Math.sin(t * 1.8 + i * 0.85) * 0.055 * exp;
    s.g.position.y = mix(s.y0, s.y1, exp) + hover;
  });

  // Radial multi-axis separation!
  const radU = quintic(0.25, 1.0, exp);
  modBumper.position.set(0, mix(0.46, 5.75, exp), mix(0, 1.45, radU));
  modHepa.position.set(0, 0, mix(-1.42, -2.55, radU));
  wheelL.position.x = mix(-2.02, -3.35, radU);
  wheelR.position.x = mix(2.02, 3.35, radU);

  robot.rotation.y = t * 0.34;
  lidarRotor.rotation.y = -t * 7.5;
  rollerA.rotation.x = t * 6.0;
  rollerB.rotation.x = -t * 6.0;
  sweeper.rotation.y = -t * 7.2;
  axisMat.opacity = exp * 0.36;

  const tagVis = smooth(4.4, 5.3, t) * (1 - smooth(10.2, 11.0, t));
  tags.forEach(({ sp }) => { sp.material.opacity = tagVis; });
});
