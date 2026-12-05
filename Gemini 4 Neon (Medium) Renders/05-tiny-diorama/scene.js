// 05 · Tiny Diorama — "Where Does Your Prompt Go?" (Floating 16:10 Architectural Tile)
import {
  THREE,
  createStage,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutBack,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'You Hit Send', sub: 'Your prompt leaves your desk as a tiny packet of light' },
  { t: 3.8, dur: 3.2, title: 'Across the Network', sub: 'Routing through towers and underground fiber cables' },
  { t: 7.3, dur: 3.4, title: 'Inside the Data Center', sub: 'GPU racks light up in parallel to compute the reply' },
  { t: 11.0, dur: 3.6, title: 'Back in Milliseconds', sub: 'The finished answer streams straight back to your screen' },
];

const stage = createStage({
  bg: 0xe0f2fe,
  fov: 34,
  exposure: 1.08,
  fog: { color: 0xe0f2fe, density: 0.012 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Crisp architectural desk-model sunlight
scene.add(new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 1.25));
const sun = new THREE.DirectionalLight(0xfffaf0, 2.2);
sun.position.set(12, 19, 13);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -12;
sun.shadow.camera.right = 12;
sun.shadow.camera.top = 12;
sun.shadow.camera.bottom = -12;
sun.shadow.bias = -0.0005;
scene.add(sun);

const fill = new THREE.DirectionalLight(0x93c5fd, 0.7);
fill.position.set(-12, 7, -10);
scene.add(fill);

const diorama = new THREE.Group();
scene.add(diorama);

// Floating 16:10 layered tile slab (grass top, cream trim, terracotta strata, slate base)
const grassTop = new THREE.Mesh(
  new THREE.BoxGeometry(11.6, 0.34, 7.25),
  new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.85 })
);
grassTop.position.y = 0.0;
grassTop.receiveShadow = true;
grassTop.castShadow = true;
diorama.add(grassTop);

const soilLayer = new THREE.Mesh(
  new THREE.BoxGeometry(11.4, 0.55, 7.05),
  new THREE.MeshStandardMaterial({ color: 0xd6b48e, roughness: 0.9 })
);
soilLayer.position.y = -0.44;
soilLayer.castShadow = true;
diorama.add(soilLayer);

const stoneLayer = new THREE.Mesh(
  new THREE.BoxGeometry(11.0, 0.62, 6.65),
  new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 })
);
stoneLayer.position.y = -1.0;
stoneLayer.castShadow = true;
diorama.add(stoneLayer);

// Subtle road & sidewalk across the tile
const road = new THREE.Mesh(
  new THREE.BoxGeometry(9.6, 0.06, 1.15),
  new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 })
);
road.position.set(0, 0.19, 1.45);
road.receiveShadow = true;
diorama.add(road);

// Glowing underground fiber trench visible along front cutaway
const fiberLineMat = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  emissive: 0x0ea5e9,
  emissiveIntensity: 1.5,
  roughness: 0.2,
});
const fiberPipe = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.14, 0.18), fiberLineMat);
fiberPipe.position.set(0.2, -0.44, 3.52);
diorama.add(fiberPipe);

// LEFT: Cozy Home Studio House
const house = new THREE.Group();
house.position.set(-3.9, 0.17, -0.4);
diorama.add(house);

const hBody = new THREE.Mesh(
  new THREE.BoxGeometry(2.1, 1.5, 1.9),
  new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.8 })
);
hBody.position.y = 0.75;
hBody.castShadow = true;
hBody.receiveShadow = true;
house.add(hBody);

const roof = new THREE.Mesh(
  new THREE.ConeGeometry(1.72, 1.05, 4),
  new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.72 })
);
roof.rotation.y = Math.PI / 4;
roof.position.y = 2.02;
roof.castShadow = true;
house.add(roof);

const winMat = new THREE.MeshStandardMaterial({
  color: 0xfef08a,
  emissive: 0xf59e0b,
  emissiveIntensity: 1.1,
});
const hWin = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.08), winMat);
hWin.position.set(0, 0.85, 0.95);
house.add(hWin);

// Roof antenna
const ant = new THREE.Mesh(
  new THREE.CylinderGeometry(0.035, 0.05, 0.95, 10),
  new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.3 })
);
ant.position.set(0.65, 2.35, -0.3);
house.add(ant);

// CENTER: Miniature Relay Cell Tower
const tower = new THREE.Group();
tower.position.set(-0.6, 0.17, -1.25);
diorama.add(tower);

const tMast = new THREE.Mesh(
  new THREE.CylinderGeometry(0.11, 0.28, 3.2, 6),
  new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.35 })
);
tMast.position.y = 1.6;
tMast.castShadow = true;
tower.add(tMast);

const tBeaconMat = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  emissive: 0x0ea5e9,
  emissiveIntensity: 1.8,
});
const tBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), tBeaconMat);
tBeacon.position.y = 3.3;
tower.add(tBeacon);

// RIGHT: Modern Glass-and-Concrete AI Data Center
const dc = new THREE.Group();
dc.position.set(3.25, 0.17, -0.3);
diorama.add(dc);

const dcBody = new THREE.Mesh(
  new THREE.BoxGeometry(3.4, 2.1, 2.8),
  new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.15 })
);
dcBody.position.y = 1.05;
dcBody.castShadow = true;
dcBody.receiveShadow = true;
dc.add(dcBody);

// Glowing server-rack strips along the front glass facade
const rackMats = [];
for (let r = 0; r < 5; r++) {
  const rm = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.5,
    roughness: 0.2,
  });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.45, 0.1), rm);
  strip.position.set(-1.1 + r * 0.55, 1.05, 1.4);
  dc.add(strip);
  rackMats.push(rm);
}

// Rooftop cooling fans
const fans = [];
for (let f = 0; f < 3; f++) {
  const housing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.45, 0.25, 18),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.5 })
  );
  housing.position.set(-0.95 + f * 0.95, 2.22, 0);
  housing.castShadow = true;
  dc.add(housing);

  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.05, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b })
  );
  blade.position.set(-0.95 + f * 0.95, 2.36, 0);
  dc.add(blade);
  fans.push(blade);
}

// Miniature rounded trees around the diorama
const treePositions = [
  [-5.0, -2.2], [-4.5, 2.3], [-1.9, -2.1], [-1.7, 2.4], [0.8, -2.3], [1.1, 2.5], [5.1, -2.1], [4.9, 2.3],
];
const tTrunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
const tLeafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });
treePositions.forEach(([tx, tz], i) => {
  const tr = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.55, 8), tTrunkMat);
  trunk.position.y = 0.27;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.44 + (i % 2) * 0.1, 14, 12), tLeafMat);
  crown.position.y = 0.78;
  crown.castShadow = true;
  tr.add(trunk, crown);
  tr.position.set(tx, 0.17, tz);
  diorama.add(tr);
});

// Outbound prompt path (House -> Tower -> Data Center) & Return answer arc (Data Center -> House)
const outCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-3.25, 2.8, -0.7),
  new THREE.Vector3(-1.9, 3.85, -1.0),
  new THREE.Vector3(-0.6, 3.47, -1.25),
  new THREE.Vector3(1.2, 3.4, -0.8),
  new THREE.Vector3(3.25, 2.35, -0.3),
]);
const backCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(3.25, 2.45, -0.3),
  new THREE.Vector3(0.0, 4.65, 0.45),
  new THREE.Vector3(-3.25, 2.85, -0.7),
]);

// Subtle glowing arc rails
const outArcMesh = new THREE.Mesh(
  new THREE.TubeGeometry(outCurve, 48, 0.045, 8, false),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
);
diorama.add(outArcMesh);

const backArcMesh = new THREE.Mesh(
  new THREE.TubeGeometry(backCurve, 48, 0.055, 8, false),
  new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.0 })
);
diorama.add(backArcMesh);

// Hero light packet sphere
const packetMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0x38bdf8,
  emissiveIntensity: 3.0,
  roughness: 0.1,
});
const packet = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), packetMat);
const packetLight = new THREE.PointLight(0x38bdf8, 5, 7);
packet.add(packetLight);
diorama.add(packet);

const CAM_KEYS = [
  { t: 0.0, pos: [-9.2, 7.6, 11.4], target: [-1.0, 0.8, 0], fov: 35 },
  { t: 3.6, pos: [-4.5, 6.2, 9.6], target: [-0.8, 1.5, -0.5], fov: 34 },
  { t: 7.4, pos: [6.8, 5.4, 8.8], target: [2.8, 1.3, -0.2], fov: 33 },
  { t: 11.0, pos: [0.5, 6.8, 12.2], target: [0.0, 1.2, 0], fov: 35 },
  { t: 15.0, pos: [-6.8, 7.2, 12.4], target: [0.0, 0.9, 0], fov: 36 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  // Gentle floating desk-tile hover
  diorama.position.y = Math.sin(t * 0.9) * 0.14;

  // Spin rooftop data center fans
  fans.forEach((b, i) => {
    b.rotation.y = t * (6.5 + i * 1.1);
  });

  // Packet journey: outbound (1.4..7.2), computing inside DC (7.2..10.8), returning (10.8..13.4)
  if (t < 1.4) {
    const p = outCurve.getPoint(0);
    packet.position.copy(p);
    packet.scale.setScalar(easeOutBack(clamp(t / 0.8)) * 0.85);
    packetMat.emissive.setHex(0x38bdf8);
    packetLight.color.setHex(0x38bdf8);
  } else if (t < 7.2) {
    const u = smootherstep(1.4, 7.2, t);
    packet.position.copy(outCurve.getPoint(u));
    packet.scale.setScalar(1.0 + 0.15 * Math.sin(t * 14));
    packetMat.emissive.setHex(0x38bdf8);
    packetLight.color.setHex(0x38bdf8);
  } else if (t < 10.8) {
    packet.scale.setScalar(0.001);
  } else {
    const u = smootherstep(10.8, 13.4, t);
    packet.position.copy(backCurve.getPoint(u));
    packet.scale.setScalar(1.12);
    packetMat.emissive.setHex(0xfbbf24);
    packetLight.color.setHex(0xfbbf24);
  }

  backArcMesh.material.opacity = smoothstep(10.6, 11.4, t) * 0.55;

  // Data center server racks ripple with computation during Beat 3
  const computeActive = smoothstep(7.0, 7.6, t) * (1 - 0.55 * smoothstep(10.8, 11.8, t));
  rackMats.forEach((rm, i) => {
    const wave = 0.5 + 0.5 * Math.sin(t * 9 - i * 1.1);
    rm.emissiveIntensity = 0.4 + computeActive * (1.2 + wave * 2.2);
    rm.emissive.setHex(computeActive > 0.3 && wave > 0.65 ? 0xfbbf24 : 0x0284c7);
  });

  // House window warms brightly when the answer arrives
  const gotReply = smoothstep(13.0, 13.8, t);
  winMat.emissiveIntensity = 0.9 + gotReply * 2.1;
});
