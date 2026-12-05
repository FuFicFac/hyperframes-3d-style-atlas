// 05 · Tiny Diorama (HIGH) — "Where Does Your Prompt Go?" (Museum-Grade Floating Architectural Desk Tile)
import {
  THREE,
  createStage,
  makeWoodTextures,
  makeCalloutSprite,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutBack,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'You Hit Send', sub: 'Your prompt leaves your desk as encrypted pulses of light' },
  { t: 3.8, dur: 3.2, title: 'Across Towers & Fiber', sub: 'Relaying over radio masts and buried optical trenches' },
  { t: 7.3, dur: 3.4, title: 'Inside the GPU Campus', sub: 'Glass-walled server aisles light up in parallel to compute' },
  { t: 11.0, dur: 3.6, title: 'Back in Milliseconds', sub: 'A golden stream of tokens arcs straight home to your screen' },
];

const stage = createStage({
  bg: 0xdbeafe,
  fov: 34,
  exposure: 1.06,
  fog: { color: 0xdbeafe, density: 0.011 },
  env: true,
  envOptions: { warm: 0xfff3d8, cool: 0x93c5fd, floor: 0x475569, intensity: 0.68 },
  bloom: { strength: 0.18, radius: 0.28, threshold: 1.9 },
  beats: BEATS,
});
const { scene, camera } = stage;

scene.add(new THREE.HemisphereLight(0xf8fafc, 0x64748b, 1.15));
const sun = new THREE.DirectionalLight(0xfff5e0, 2.35);
sun.position.set(13, 21, 13);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -12;
sun.shadow.camera.right = 12;
sun.shadow.camera.top = 12;
sun.shadow.camera.bottom = -12;
sun.shadow.bias = -0.0005;
scene.add(sun);

const fill = new THREE.DirectionalLight(0x93c5fd, 0.8);
fill.position.set(-13, 8, -11);
scene.add(fill);

const diorama = new THREE.Group();
scene.add(diorama);

// Museum-grade beveled floating 16:10 display plinth (walnut frame + brass corners + geological strata)
const walnut = makeWoodTextures({ base: '#5c3b22', grain: '#3a2210', planks: 5, seed: 505 });
const walnutMat = new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.55, metalness: 0.08 });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.28, metalness: 0.85 });

const grassTop = new THREE.Mesh(
  new THREE.BoxGeometry(12.2, 0.34, 7.6),
  new THREE.MeshStandardMaterial({ color: 0x6ee7b7, roughness: 0.85 })
);
grassTop.receiveShadow = true;
grassTop.castShadow = true;
diorama.add(grassTop);

const soilLayer = new THREE.Mesh(
  new THREE.BoxGeometry(12.0, 0.58, 7.4),
  new THREE.MeshStandardMaterial({ color: 0xc89d74, roughness: 0.9 })
);
soilLayer.position.y = -0.46;
diorama.add(soilLayer);

const stoneLayer = new THREE.Mesh(
  new THREE.BoxGeometry(11.75, 0.65, 7.15),
  new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.86 })
);
stoneLayer.position.y = -1.06;
diorama.add(stoneLayer);

const woodTray = new THREE.Mesh(new THREE.BoxGeometry(12.45, 0.28, 7.85), walnutMat);
woodTray.position.y = -1.5;
woodTray.castShadow = true;
diorama.add(woodTray);

[[-6.15, -3.85], [6.15, -3.85], [-6.15, 3.85], [6.15, 3.85]].forEach(([bx, bz]) => {
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), brassMat);
  plate.position.set(bx, -1.5, bz);
  diorama.add(plate);
});

// Glossy crystalline river cutting diagonally through the center + stone arched bridge
const river = new THREE.Mesh(
  new THREE.BoxGeometry(1.55, 0.14, 7.62),
  new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.12, metalness: 0.28 })
);
river.position.set(-0.55, 0.13, 0);
diorama.add(river);

const road = new THREE.Mesh(
  new THREE.BoxGeometry(10.6, 0.08, 1.15),
  new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 })
);
road.position.set(0.1, 0.2, 1.65);
road.receiveShadow = true;
diorama.add(road);

// Stone bridge deck & side parapets over the river
const bridgeDeck = new THREE.Mesh(
  new THREE.BoxGeometry(2.15, 0.24, 1.38),
  new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 })
);
bridgeDeck.position.set(-0.55, 0.3, 1.65);
bridgeDeck.castShadow = true;
diorama.add(bridgeDeck);
[1.02, 2.28].forEach((rz) => {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.28, 0.1), new THREE.MeshStandardMaterial({ color: 0xcbd5e1 }));
  rail.position.set(-0.55, 0.5, rz);
  diorama.add(rail);
});

// Cutaway glowing subterranean fiber-optic conduit visible along the front soil edge!
const fiberConduit = new THREE.Mesh(
  new THREE.BoxGeometry(8.8, 0.2, 0.12),
  new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x38bdf8, emissiveIntensity: 1.4, roughness: 0.2 })
);
fiberConduit.position.set(0.1, -0.46, 3.72);
diorama.add(fiberConduit);

const undergroundPulses = [];
for (let i = 0; i < 4; i++) {
  const p = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 3.0 })
  );
  p.position.set(-4 + i * 2, -0.46, 3.78);
  diorama.add(p);
  undergroundPulses.push(p);
}

// LEFT: Multi-Story Cozy Mid-Century Studio Loft with Recessed Glowing Bay Window, Porch & Chimney
const house = new THREE.Group();
house.position.set(-4.1, 0.17, -0.55);
diorama.add(house);

const hBody = new THREE.Mesh(
  new THREE.BoxGeometry(2.35, 1.7, 2.1),
  new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.8 })
);
hBody.position.y = 0.85;
hBody.castShadow = true;
hBody.receiveShadow = true;
house.add(hBody);

// Pitched gabled roof
const roofL = new THREE.Mesh(
  new THREE.BoxGeometry(1.65, 0.14, 2.38),
  new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.68 })
);
roofL.position.set(-0.62, 2.08, 0);
roofL.rotation.z = 0.55;
roofL.castShadow = true;
const roofR = roofL.clone();
roofR.position.x = 0.62;
roofR.rotation.z = -0.55;
house.add(roofL, roofR);

// Brick chimney
const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.95, 0.36), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 }));
chimney.position.set(-0.65, 2.45, -0.45);
chimney.castShadow = true;
house.add(chimney);

// Warm glowing studio bay window
const winMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.5 });
const hWin = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.72, 0.14), winMat);
hWin.position.set(0.15, 0.95, 1.05);
house.add(hWin);

// Roof antenna dish
const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 1.05, 10), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.25 }));
ant.position.set(0.75, 2.5, -0.35);
house.add(ant);

// CENTER: Detailed Lattice Relay Tower with Twin Parabolic Dishes & Pulsing Strobe
const tower = new THREE.Group();
tower.position.set(-0.55, 0.17, -1.65);
diorama.add(tower);

const tSteel = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.65 });
const tMast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.32, 3.55, 4), tSteel);
tMast.position.y = 1.78;
tMast.castShadow = true;
tower.add(tMast);

[-0.36, 0.36].forEach((dx) => {
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12, 0, Math.PI), tSteel);
  dish.rotation.y = dx < 0 ? -Math.PI / 2 : Math.PI / 2;
  dish.position.set(dx, 2.75, 0);
  tower.add(dish);
});

const tBeaconMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 2.8 });
const tBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), tBeaconMat);
tBeacon.position.y = 3.65;
tower.add(tBeacon);

// RIGHT: Sleek Glass-Curtain AI Data Center Campus with Visible Internal GPU Server Aisles + Solar Array + Spin Chillers
const dc = new THREE.Group();
dc.position.set(3.4, 0.17, -0.45);
diorama.add(dc);

// Concrete roof & floor frame
const dcSlabBot = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.24, 3.15), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }));
dcSlabBot.position.y = 0.12;
const dcSlabTop = dcSlabBot.clone();
dcSlabTop.position.y = 2.3;
dcSlabTop.castShadow = true;
const dcBack = new THREE.Mesh(new THREE.BoxGeometry(3.7, 2.15, 0.22), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 }));
dcBack.position.set(0, 1.18, -1.42);
dc.add(dcSlabBot, dcSlabTop, dcBack);

// Interior glowing GPU server racks visible right through the glass curtain wall!
const rackMats = [];
for (let r = 0; r < 6; r++) {
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.75, 1.9), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 }));
  cabinet.position.set(-1.35 + r * 0.54, 1.12, -0.1);
  dc.add(cabinet);
  const rm = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.0, roughness: 0.15 });
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 0.08), rm);
  ledStrip.position.set(-1.35 + r * 0.54, 1.12, 0.88);
  dc.add(ledStrip);
  rackMats.push(rm);
}

// Translucent tinted glass curtain front & side walls
const glassWallMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.28 });
const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(3.75, 2.0, 0.08), glassWallMat);
frontGlass.position.set(0, 1.2, 1.48);
dc.add(frontGlass);

// Rooftop twin chiller fans + angled blue solar panels
const fans = [];
for (let f = 0; f < 3; f++) {
  const hsg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.28, 20), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.6 }));
  hsg.position.set(-1.05 + f * 1.05, 2.55, 0.45);
  hsg.castShadow = true;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.14), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
  blade.position.set(-1.05 + f * 1.05, 2.71, 0.45);
  dc.add(hsg, blade);
  fans.push(blade);
}
const solarMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.18, metalness: 0.65 });
[-1.0, 0.0, 1.0].forEach((sx) => {
  const sp = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.72), solarMat);
  sp.position.set(sx, 2.55, -0.78);
  sp.rotation.x = 0.26;
  dc.add(sp);
});

// Layered stylized cypress & oak trees
const treeSpots = [
  [-5.4, -2.5], [-4.9, 2.7], [-2.2, -2.4], [-2.1, 2.8], [0.9, -2.5], [1.2, 2.8], [5.4, -2.3], [5.3, 2.6],
];
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
const leafCols = [0x15803d, 0x16a34a, 0x059669];
treeSpots.forEach(([tx, tz], i) => {
  const tr = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.6, 8), trunkMat);
  trunk.position.y = 0.3;
  const lm = new THREE.MeshStandardMaterial({ color: leafCols[i % 3], roughness: 0.78 });
  const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), lm);
  c1.position.y = 0.85;
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), lm);
  c2.position.set(0.18, 1.18, 0.08);
  c2.castShadow = true;
  tr.add(trunk, c1, c2);
  tr.position.set(tx, 0.17, tz);
  diorama.add(tr);
});

// Outbound cyan prompt curve & Return golden answer curve + 3D callouts
const outCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-3.35, 3.0, -0.9),
  new THREE.Vector3(-1.95, 4.15, -1.3),
  new THREE.Vector3(-0.55, 3.82, -1.65),
  new THREE.Vector3(1.3, 3.7, -1.0),
  new THREE.Vector3(3.4, 2.6, -0.45),
]);
const backCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(3.4, 2.65, -0.45),
  new THREE.Vector3(0.0, 5.05, 0.55),
  new THREE.Vector3(-3.35, 3.05, -0.9),
]);

const outArc = new THREE.Mesh(
  new THREE.TubeGeometry(outCurve, 64, 0.05, 8, false),
  new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.2, transparent: true, opacity: 0.5 })
);
const backArcMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.6, transparent: true, opacity: 0.0 });
const backArc = new THREE.Mesh(new THREE.TubeGeometry(backCurve, 64, 0.06, 8, false), backArcMat);
diorama.add(outArc, backArc);

// Stream of 3 glowing light packets (lead + two trailing sparks)
const packets = [0, 1, 2].map((i) => {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 3.4, roughness: 0.1 });
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.26 - i * 0.055, 20, 16), mat);
  if (i === 0) m.add(new THREE.PointLight(0x38bdf8, 5, 7));
  diorama.add(m);
  return { m, mat, lag: i * 0.065 };
});

const lblDc = makeCalloutSprite('GPU CLUSTER', 'PARALLEL INFERENCE', { accent: '#38bdf8' });
lblDc.position.set(3.4, 4.15, -0.45);
lblDc.scale.set(2.5, 0.72, 1);
diorama.add(lblDc);

const CAM_KEYS = [
  { t: 0.0, pos: [-9.8, 7.8, 12.2], target: [-0.8, 0.8, 0], fov: 35 },
  { t: 3.6, pos: [-4.6, 6.4, 10.6], target: [-0.6, 1.6, -0.4], fov: 34 },
  { t: 7.4, pos: [7.4, 5.6, 9.6], target: [2.9, 1.5, -0.2], fov: 33 },
  { t: 11.0, pos: [0.4, 7.0, 12.8], target: [0.0, 1.3, 0], fov: 35 },
  { t: 15.0, pos: [-7.2, 7.5, 13.0], target: [0.0, 1.0, 0], fov: 36 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  diorama.position.y = Math.sin(t * 0.9) * 0.13;
  fans.forEach((b, i) => { b.rotation.y = t * (7.2 + i * 1.1); });

  // Subterranean optical fiber pulses
  undergroundPulses.forEach((p, i) => {
    const u = ((t * 0.55 + i * 0.25) % 1);
    p.position.x = lerp(-4.1, 4.3, u);
  });

  // Packet stream journey
  packets.forEach(({ m, mat, lag }) => {
    const tl = t - lag * 3.5;
    if (tl < 1.3) {
      m.position.copy(outCurve.getPoint(0));
      m.scale.setScalar(easeOutBack(clamp(tl / 0.7)) * 0.85);
      mat.emissive.setHex(0x38bdf8);
    } else if (tl < 7.2) {
      const u = smootherstep(1.3, 7.2, tl);
      m.position.copy(outCurve.getPoint(u));
      m.scale.setScalar(1.0 + 0.14 * Math.sin(t * 14));
      mat.emissive.setHex(0x38bdf8);
    } else if (tl < 10.7) {
      m.scale.setScalar(0.001);
    } else {
      const u = smootherstep(10.7, 13.5, tl);
      m.position.copy(backCurve.getPoint(u));
      m.scale.setScalar(1.15);
      mat.emissive.setHex(0xfbbf24);
    }
  });

  backArcMat.opacity = smoothstep(10.5, 11.4, t) * 0.65;

  const computeActive = smoothstep(7.0, 7.6, t) * (1 - 0.45 * smoothstep(10.8, 12.0, t));
  rackMats.forEach((rm, i) => {
    const wave = 0.5 + 0.5 * Math.sin(t * 10 - i * 0.95);
    rm.emissiveIntensity = 0.6 + computeActive * (1.8 + wave * 2.6);
    rm.emissive.setHex(computeActive > 0.3 && wave > 0.62 ? 0xfbbf24 : 0x38bdf8);
  });
  lblDc.material.opacity = smoothstep(7.2, 7.9, t) * (1 - smoothstep(10.6, 11.3, t));

  winMat.emissiveIntensity = 1.3 + smoothstep(13.0, 13.9, t) * 2.4;
});
