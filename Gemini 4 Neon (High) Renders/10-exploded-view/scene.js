// 10 · Exploded View (HIGH) — "Inside a Robot Vacuum" (Flagship Hardware Commercial Teardown + 3D Callouts + Bloom)
import {
  THREE,
  createStage,
  makeCalloutSprite,
  lerp,
  smoothstep,
  smootherstep,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 2.9, title: 'Autonomous Hardware', sub: 'Beneath one matte-graphite disc sits a complete mobile robot' },
  { t: 3.6, dur: 3.5, title: 'Precision Teardown', sub: 'Six engineered assemblies separate cleanly along the central axis' },
  { t: 7.4, dur: 3.4, title: '360° LiDAR Meets Compute', sub: 'Laser mapping feeds the onboard neural board every millisecond' },
  { t: 11.1, dur: 3.5, title: 'Engineered as One', sub: 'Every sensor, motor, and filter locks back into a seamless form' },
];

const stage = createStage({
  bg: 0x090c12,
  fov: 34,
  exposure: 1.12,
  fog: { color: 0x090c12, density: 0.014 },
  env: true,
  envOptions: { warm: 0xffffff, cool: 0x7dd3fc, floor: 0x0a0e18, intensity: 0.95 },
  bloom: { strength: 0.34, radius: 0.38, threshold: 1.25 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Luxury hardware commercial studio lighting
scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 0.78));
const key = new THREE.DirectionalLight(0xffffff, 2.6);
key.position.set(10, 15, 11);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
scene.add(key);

const cyanRim = new THREE.DirectionalLight(0x38bdf8, 2.2);
cyanRim.position.set(-11, 7, -9);
scene.add(cyanRim);

const warmRim = new THREE.DirectionalLight(0xfbbf24, 1.15);
warmRim.position.set(9, 4, -10);
scene.add(warmRim);

// Dark reflective studio turntable plinth with subtle cyan perimeter glow ring
const plinth = new THREE.Mesh(
  new THREE.CylinderGeometry(7.2, 7.6, 0.22, 72),
  new THREE.MeshStandardMaterial({ color: 0x0f141e, roughness: 0.16, metalness: 0.78 })
);
plinth.position.y = -0.5;
plinth.receiveShadow = true;
scene.add(plinth);

const plinthRing = new THREE.Mesh(
  new THREE.TorusGeometry(4.1, 0.025, 10, 80),
  new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.8 })
);
plinthRing.rotation.x = Math.PI / 2;
plinthRing.position.y = -0.38;
scene.add(plinthRing);

const vacRoot = new THREE.Group();
vacRoot.position.y = 0.2;
scene.add(vacRoot);

// High-precision PBR materials leveraging our Studio HDR IBL!
const matteGraphite = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.28, metalness: 0.68 });
const titanium = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.94 });
const pcbMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.34, metalness: 0.42 });
const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.2, metalness: 0.92 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.92 });
const cyanGlow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 3.2, roughness: 0.1 });
const smokedGlass = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.38 });

// Glowing cyan vertical alignment guide rods
const guideMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0 });
[[0, 0], [2.2, 0], [-2.2, 0]].forEach(([gx, gz]) => {
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 7.6, 8), guideMat);
  rod.position.set(gx, 3.3, gz);
  vacRoot.add(rod);
});

// LAYER 1 (Top): Matte Graphite Shell + Titanium Chamfer Ring + 360° LiDAR Turret + Sweeping Laser Fan!
const layerTop = new THREE.Group();
const topShell = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.7, 0.38, 64), matteGraphite);
topShell.castShadow = true;
const topRim = new THREE.Mesh(new THREE.TorusGeometry(2.61, 0.055, 14, 72), titanium);
topRim.rotation.x = Math.PI / 2;
topRim.position.y = 0.19;
const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.48, 40), matteGraphite);
turretBase.position.set(0, 0.42, -0.45);
const lidarRing = new THREE.Mesh(new THREE.TorusGeometry(0.81, 0.055, 14, 40), cyanGlow);
lidarRing.rotation.x = Math.PI / 2;
lidarRing.position.set(0, 0.44, -0.45);

// Sweeping translucent 360° laser scanner fan inside LiDAR turret
const laserFanMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.28,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const laserFan = new THREE.Mesh(new THREE.RingGeometry(0.82, 4.4, 24, 1, 0, Math.PI * 0.42), laserFanMat);
laserFan.rotation.x = -Math.PI / 2;
laserFan.position.set(0, 0.44, -0.45);
layerTop.add(topShell, topRim, turretBase, lidarRing, laserFan);
vacRoot.add(layerTop);

// LAYER 2: Emerald AI Compute PCB Motherboard + Titanium EMI Shield + Glowing Neural SoC + SMD Array
const layerPcb = new THREE.Group();
const pcbDisk = new THREE.Mesh(new THREE.CylinderGeometry(2.18, 2.18, 0.12, 48), pcbMat);
const cpuShield = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.18, 1.05), titanium);
cpuShield.position.y = 0.12;
const cpuCore = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.62), cyanGlow);
cpuCore.position.y = 0.12;
layerPcb.add(pcbDisk, cpuShield, cpuCore);

for (let i = 0; i < 16; i++) {
  const a = (i / 16) * Math.PI * 2;
  const smd = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.16), i % 3 === 0 ? goldMat : i % 3 === 1 ? copperMat : matteGraphite);
  smd.position.set(Math.cos(a) * 1.52, 0.11, Math.sin(a) * 1.52);
  smd.rotation.y = -a;
  layerPcb.add(smd);
}
vacRoot.add(layerPcb);

// LAYER 3: Smoked-Glass Cyclone Dustbin + Pleated HEPA Filter + Cobalt Lithium Battery Pack
const layerMid = new THREE.Group();
const dustbin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.56, 1.4), smokedGlass);
dustbin.position.set(0, 0, -0.66);
layerMid.add(dustbin);
for (let f = -5; f <= 5; f++) {
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.44, 1.2), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
  fin.position.set(f * 0.19, 0, -0.66);
  layerMid.add(fin);
}
const battMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25, metalness: 0.65 });
for (let c = -2; c <= 2; c++) {
  const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.25, 18), battMat);
  cell.rotation.z = Math.PI / 2;
  cell.position.set(0, 0, 0.46 + c * 0.22);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 16), titanium);
  cap.rotation.z = Math.PI / 2;
  cap.position.set(0.62, 0, 0.46 + c * 0.22);
  layerMid.add(cell, cap);
}
vacRoot.add(layerMid);

// LAYER 4: Copper Brushless Suction Turbine + Dual Ribbed Drive Wheels + Helical Brush Roller
const layerDrive = new THREE.Group();
const turbine = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.46, 28), copperMat);
turbine.position.set(0, 0, -0.35);
const turbineImpeller = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.52, 8), titanium);
turbineImpeller.position.set(0, 0, -0.35);
layerDrive.add(turbine, turbineImpeller);

const wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.3, 28);
wheelGeo.rotateZ(Math.PI / 2);
[-2.02, 2.02].forEach((wx) => {
  const w = new THREE.Mesh(wheelGeo, matteGraphite);
  w.position.set(wx, -0.05, 0.15);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.34, 18), titanium);
  hub.rotation.z = Math.PI / 2;
  hub.position.set(wx, -0.05, 0.15);
  layerDrive.add(w, hub);
});

const brush = new THREE.Mesh(
  new THREE.CylinderGeometry(0.24, 0.24, 2.45, 20),
  new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.48, metalness: 0.15 })
);
brush.rotation.z = Math.PI / 2;
brush.position.set(0, -0.1, 0.88);
layerDrive.add(brush);
vacRoot.add(layerDrive);

// LAYER 5 (Bottom): Lower Chassis Plate + Triple-Arm Side Sweeper
const layerBase = new THREE.Group();
const chassis = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.5, 0.24, 64), matteGraphite);
chassis.castShadow = true;
layerBase.add(chassis);
const sweeper = new THREE.Group();
sweeper.position.set(1.72, -0.18, 1.38);
for (let a = 0; a < 3; a++) {
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.045, 0.065), cyanGlow);
  arm.rotation.y = (a / 3) * Math.PI * 2;
  sweeper.add(arm);
}
layerBase.add(sweeper);
vacRoot.add(layerBase);

const LAYERS = [
  { group: layerBase, y0: 0.12, yExp: 0.12 },
  { group: layerDrive, y0: 0.36, yExp: 1.5 },
  { group: layerMid, y0: 0.52, yExp: 2.95 },
  { group: layerPcb, y0: 0.66, yExp: 4.3 },
  { group: layerTop, y0: 0.82, yExp: 5.75 },
];

// Floating 3D Engineering Leader Callouts (appear during exploded orbit!)
const callouts = [
  { sprite: makeCalloutSprite('360° LIDAR', 'OPTICAL SLAM TURRET', { accent: '#38bdf8' }), pos: [3.65, 5.95, 0] },
  { sprite: makeCalloutSprite('NEURAL SOC', 'ONBOARD AI COMPUTE', { accent: '#34d399' }), pos: [-3.75, 4.35, 0] },
  { sprite: makeCalloutSprite('CYCLONE HEPA', 'MICRO-FILTRATION', { accent: '#94a3b8' }), pos: [3.75, 2.95, 0] },
  { sprite: makeCalloutSprite('TURBINE DRIVE', 'BRUSHLESS SUCTION', { accent: '#f59e0b' }), pos: [-3.75, 2.2, 0] },
];
callouts.forEach(({ sprite, pos }) => {
  sprite.position.set(...pos);
  sprite.scale.set(2.55, 0.74, 1);
  sprite.material.opacity = 0;
  scene.add(sprite);
});

const CAM_KEYS = [
  { t: 0.0, pos: [6.8, 4.0, 8.2], target: [0, 0.85, 0], fov: 35 },
  { t: 3.4, pos: [8.4, 5.4, 10.8], target: [0, 2.8, 0], fov: 35 },
  { t: 7.4, pos: [-7.2, 5.8, 9.4], target: [0, 3.8, 0], fov: 34 },
  { t: 11.0, pos: [7.6, 5.0, 10.6], target: [0, 2.5, 0], fov: 35 },
  { t: 15.0, pos: [6.2, 3.8, 8.2], target: [0, 0.9, 0], fov: 35 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  const explodeOut = smootherstep(2.3, 5.1, t);
  const reassemble = smootherstep(10.8, 13.5, t);
  const exp = explodeOut * (1 - reassemble);

  LAYERS.forEach((L, idx) => {
    const float = Math.sin(t * 1.8 + idx * 0.9) * 0.065 * exp;
    L.group.position.y = lerp(L.y0, L.yExp, exp) + float;
  });

  vacRoot.rotation.y = t * 0.34;
  brush.rotation.x = t * 5.2;
  sweeper.rotation.y = -t * 6.8;
  turbineImpeller.rotation.y = t * 11.0;
  laserFan.rotation.z = -t * 4.5;
  laserFanMat.opacity = 0.16 + exp * 0.24;
  guideMat.opacity = exp * 0.4;

  // Fade in 3D engineering callouts smoothly while exploded
  const callAlpha = smoothstep(4.4, 5.3, t) * (1 - smoothstep(10.2, 11.1, t));
  callouts.forEach(({ sprite }) => {
    sprite.material.opacity = callAlpha;
  });
});
