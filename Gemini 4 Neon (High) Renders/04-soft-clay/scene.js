// 04 · Soft Clay (HIGH) — "What is Training Data?" (Aardman-Style Stop-Motion Claymation Workshop)
import {
  THREE,
  createStage,
  makeWoodTextures,
  makeClayBump,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutBack,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'Raw Examples Pile In', sub: 'Books, photos, music, and words arrive as raw clay ingredients' },
  { t: 3.8, dur: 3.3, title: 'Filter & Knead', sub: 'The workshop press cleans and shapes messy scraps into balanced batches' },
  { t: 7.4, dur: 3.3, title: 'Absorb the Patterns', sub: 'Every batch teaches the clay model new skills and structure' },
  { t: 11.0, dur: 3.6, title: 'Ready to Create', sub: 'Good training data shapes everything the model knows' },
];

const stage = createStage({
  bg: 0xe6f0e4,
  fov: 35,
  exposure: 1.05,
  fog: { color: 0xe6f0e4, density: 0.012 },
  env: true,
  envOptions: { warm: 0xfff0d4, cool: 0xd1fae5, floor: 0xb08a62, intensity: 0.78 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Cozy miniature stop-motion tabletop lamp lighting
scene.add(new THREE.HemisphereLight(0xfffbeb, 0xf5d0a9, 1.15));
const lamp = new THREE.DirectionalLight(0xfff1d6, 2.25);
lamp.position.set(9, 15, 11);
lamp.castShadow = true;
lamp.shadow.mapSize.set(2048, 2048);
lamp.shadow.camera.left = -12;
lamp.shadow.camera.right = 12;
lamp.shadow.camera.top = 12;
lamp.shadow.camera.bottom = -12;
lamp.shadow.bias = -0.0005;
scene.add(lamp);

const rim = new THREE.DirectionalLight(0xbae6fd, 0.85);
rim.position.set(-11, 8, -9);
scene.add(rim);

const clayBump = makeClayBump(444);
const clayMat = (hex) =>
  new THREE.MeshStandardMaterial({
    color: hex,
    bumpMap: clayBump,
    bumpScale: 0.055,
    roughness: 0.86,
    metalness: 0.0,
  });

// Warm wood workshop table + pastel sage studio backdrop wall with pinned clay-sketch cards
const wood = makeWoodTextures({ base: '#d9b58c', grain: '#a87c4f', planks: 9, seed: 404 });
wood.map.repeat.set(2.5, 2.5);
const table = new THREE.Mesh(
  new THREE.BoxGeometry(28, 0.6, 18),
  new THREE.MeshStandardMaterial({ map: wood.map, bumpMap: wood.bump, bumpScale: 0.05, roughness: 0.75 })
);
table.position.set(0, -0.3, 0);
table.receiveShadow = true;
scene.add(table);

// Cozy studio back wall with pinned pastel sketch notes
const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(32, 16),
  new THREE.MeshStandardMaterial({ color: 0xdbe9d8, roughness: 0.92 })
);
wall.position.set(0, 5.5, -5.6);
wall.receiveShadow = true;
scene.add(wall);

const sketchColors = ['#fef3c7', '#fce7f3', '#e0f2fe'];
[-4.4, -0.2, 4.2].forEach((sx, si) => {
  const tex = makeCanvasTexture(256, 300, (ctx, w, h) => {
    ctx.fillStyle = sketchColors[si];
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.beginPath();
    if (si === 0) ctx.arc(w / 2, h / 2, 62, 0, Math.PI * 2);
    else if (si === 1) ctx.rect(60, 75, 136, 140);
    else { ctx.moveTo(60, 210); ctx.lineTo(128, 80); ctx.lineTo(196, 210); ctx.closePath(); }
    ctx.stroke();
  });
  const note = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.85, 0.04), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  note.position.set(sx, 4.1 + (si % 2) * 0.35, -5.52);
  note.rotation.z = (si - 1) * 0.08;
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), clayMat(0xe11d48));
  pin.position.set(sx, 4.9 + (si % 2) * 0.35, -5.45);
  scene.add(note, pin);
});

// Workshop side props: rolled clay tubs & sculpting spatula on back-left
[0xfb7185, 0xfbbf24, 0x38bdf8].forEach((hex, i) => {
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.42, 0.65, 20), clayMat(hex));
  tub.position.set(-6.4 + i * 1.15, 0.32, -3.2);
  tub.castShadow = true;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.14, 20), clayMat(0xfffbeb));
  lid.position.set(-6.4 + i * 1.15, 0.7, -3.2);
  lid.castShadow = true;
  scene.add(tub, lid);
});

// Sculpted Clay Turntable Plinth on right
const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.55, 0.46, 32), clayMat(0xf8fafc));
plinth.position.set(2.0, 0.23, 0);
plinth.castShadow = true;
plinth.receiveShadow = true;
scene.add(plinth);

// LEFT: Hand-Sculpted Clay Workshop Press / Funnel with Turning Clay Crank Gear & Hand-Pinched Bolts
const mixer = new THREE.Group();
mixer.position.set(-3.2, 0, 0);
scene.add(mixer);

const mBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 1.55, 26), clayMat(0x0ea5e9));
mBase.position.y = 0.78;
mBase.castShadow = true;
mBase.receiveShadow = true;
mixer.add(mBase);

// Hand-pinched yellow clay bolts around machine collar
for (let b = 0; b < 8; b++) {
  const a = (b / 8) * Math.PI * 2;
  const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), clayMat(0xfde047));
  bolt.position.set(Math.cos(a) * 1.5, 1.38, Math.sin(a) * 1.5);
  mixer.add(bolt);
}

const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.0, 1.45, 26, 1, true), clayMat(0xfbbf24));
funnel.material.side = THREE.DoubleSide;
funnel.position.y = 2.15;
funnel.castShadow = true;
mixer.add(funnel);

const funnelLip = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.18, 16, 32), clayMat(0xf59e0b));
funnelLip.rotation.x = Math.PI / 2;
funnelLip.position.y = 2.86;
funnelLip.castShadow = true;
mixer.add(funnelLip);

// Spinning side clay crank gear on the mixer
const crank = new THREE.Group();
crank.position.set(0, 0.9, 1.58);
const gearWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.2, 12), clayMat(0xe11d48));
gearWheel.rotation.x = Math.PI / 2;
const gearKnob = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), clayMat(0xfef08a));
gearKnob.position.set(0.36, 0, 0.16);
crank.add(gearWheel, gearKnob);
mixer.add(crank);

// Curved clay chute connecting press to character pedestal
const chuteCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-1.8, 1.05, 0),
  new THREE.Vector3(-0.6, 0.85, 0.18),
  new THREE.Vector3(0.55, 0.76, 0),
]);
const chute = new THREE.Mesh(new THREE.TubeGeometry(chuteCurve, 28, 0.4, 18, false), clayMat(0xfb7185));
chute.castShadow = true;
chute.receiveShadow = true;
scene.add(chute);

// Multi-part sculpted clay raw ingredients (books, retro camera, star, capsule, blocks)
const rawPalette = [0xf43f5e, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xec4899, 0x06b6d4, 0x84cc16];
const rawItems = rawPalette.map((hex, i) => {
  const g = new THREE.Group();
  if (i % 4 === 0) {
    // Sculpted clay book with cream pages!
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.92), clayMat(hex));
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.84), clayMat(0xfffbeb));
    pages.position.x = 0.06;
    g.add(cover, pages);
  } else if (i % 4 === 1) {
    // Sculpted clay camera!
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.44), clayMat(hex));
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.26, 16), clayMat(0x1e293b));
    lens.rotation.x = Math.PI / 2;
    lens.position.z = 0.28;
    g.add(body, lens);
  } else if (i % 4 === 2) {
    // Sculpted clay speech bubble / badge!
    const pill = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), clayMat(hex));
    pill.scale.set(1.2, 0.9, 0.7);
    g.add(pill);
  } else {
    // Sculpted clay music note / dumbbell!
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), clayMat(hex));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.72, 12), clayMat(hex));
    stem.position.set(0.18, 0.32, 0);
    g.add(ball, stem);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const startPos = new THREE.Vector3(-5.1 - (i % 2) * 0.95, 0.42, (i - 3.5) * 0.76);
  g.userData = { startPos, launchT: 2.1 + i * 0.5 };
  scene.add(g);
  return g;
});

// Clean glossy clay training marbles popping out of the chute
const pellets = rawPalette.map((hex, i) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 16), clayMat(hex));
  m.castShadow = true;
  m.userData = { emergeT: 4.2 + i * 0.55 };
  scene.add(m);
  return m;
});

// HERO ARTICULATED CLAY CHARACTER (Sculpted torso, expressive face, waving arms, learning bands, glowing lightbulb crown)
const hero = new THREE.Group();
hero.position.set(2.0, 0.46, 0);
scene.add(hero);

const body = new THREE.Mesh(new THREE.SphereGeometry(1.18, 32, 24), clayMat(0xfb7185));
body.scale.set(1.0, 1.08, 0.96);
body.position.y = 1.15;
body.castShadow = true;
body.receiveShadow = true;
hero.add(body);

// Cute clay feet
[-0.48, 0.48].forEach((fx) => {
  const foot = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), clayMat(0xe11d48));
  foot.scale.set(1.0, 0.65, 1.35);
  foot.position.set(fx, 0.18, 0.25);
  foot.castShadow = true;
  hero.add(foot);
});

// Articulated clay arms that wave happily!
const armL = new THREE.Group();
armL.position.set(-1.05, 1.25, 0.1);
const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.68, 10, 16), clayMat(0xfb7185));
armLMesh.position.set(-0.22, -0.15, 0);
armLMesh.rotation.z = 0.65;
armLMesh.castShadow = true;
armL.add(armLMesh);

const armR = new THREE.Group();
armR.position.set(1.05, 1.25, 0.1);
const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.68, 10, 16), clayMat(0xfb7185));
armRMesh.position.set(0.22, -0.15, 0);
armRMesh.rotation.z = -0.65;
armRMesh.castShadow = true;
armR.add(armRMesh);
hero.add(armL, armR);

// Expressive clay eyes, eyebrows, rosy cheeks & cheerful clay smile
const darkClay = clayMat(0x1e293b);
const whiteClay = clayMat(0xffffff);
const cheekClay = clayMat(0xfda4af);
[-0.38, 0.38].forEach((ex) => {
  const ew = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14), whiteClay);
  ew.position.set(ex, 1.38, 0.96);
  const ep = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), darkClay);
  ep.position.set(ex, 1.39, 1.13);
  const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 6, 10), darkClay);
  brow.rotation.z = Math.PI / 2 + (ex < 0 ? 0.15 : -0.15);
  brow.position.set(ex, 1.66, 0.98);
  const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), cheekClay);
  cheek.scale.set(1.2, 0.75, 0.5);
  cheek.position.set(ex * 1.48, 1.12, 0.96);
  hero.add(ew, ep, brow, cheek);
});
const smile = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 10, 20, Math.PI), darkClay);
smile.rotation.z = Math.PI;
smile.position.set(0, 1.14, 1.08);
hero.add(smile);

// Sculpted clay learning bands that wrap onto the hero as training progresses
const bands = [0xfbbf24, 0x38bdf8, 0x34d399].map((hex, i) => {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12 - i * 0.12, 0.13, 14, 36), clayMat(hex));
  ring.rotation.x = Math.PI / 2 + (i - 1) * 0.18;
  ring.position.y = 0.62 + i * 0.26;
  ring.castShadow = true;
  hero.add(ring);
  return ring;
});

// Idea crown bulb
const crownStem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.52, 12), clayMat(0xf59e0b));
crownStem.position.y = 2.55;
const crownBulb = new THREE.Mesh(
  new THREE.SphereGeometry(0.28, 20, 16),
  new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.9, bumpMap: clayBump, bumpScale: 0.03, roughness: 0.5 })
);
crownBulb.position.y = 2.95;
crownBulb.castShadow = true;
hero.add(crownStem, crownBulb);

// Finished clay trophy stack on far right
const stacks = new THREE.Group();
stacks.position.set(5.2, 0, -0.6);
scene.add(stacks);
for (let k = 0; k < 6; k++) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.44, 0.8), clayMat(rawPalette[k]));
  b.position.set((k % 2) * 1.0, 0.22 + Math.floor(k / 2) * 0.46, ((k % 3) - 1) * 0.25);
  b.rotation.y = (k - 2) * 0.16;
  b.castShadow = true;
  b.receiveShadow = true;
  stacks.add(b);
}

const CAM_KEYS = [
  { t: 0.0, pos: [-2.4, 5.0, 12.2], target: [-0.6, 1.5, 0], fov: 35 },
  { t: 3.8, pos: [-4.6, 4.4, 9.6], target: [-2.6, 1.65, 0], fov: 34 },
  { t: 7.5, pos: [0.6, 3.8, 9.8], target: [0.6, 1.45, 0], fov: 34 },
  { t: 11.2, pos: [3.6, 3.5, 8.8], target: [2.1, 1.55, 0], fov: 34 },
  { t: 15.0, pos: [0.4, 4.7, 12.2], target: [0.2, 1.5, 0], fov: 36 },
];

// Authentic 12fps stop-motion clay clock!
const clayClock = (t) => Math.floor(t * 12) / 12;

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  const ct = clayClock(t);
  const mixing = smoothstep(2.3, 3.2, t) * (1 - smoothstep(9.2, 10.2, t));
  const sq = Math.sin(ct * 11) * 0.08 * mixing;
  mixer.scale.set(1 + sq, 1 - sq, 1 + sq);
  crank.rotation.z = -ct * (1.2 + mixing * 5.2);

  rawItems.forEach((m, i) => {
    const appear = easeOutBack(clamp((ct - i * 0.14) / 0.55));
    const u = clamp((ct - m.userData.launchT) / 1.12);
    if (u <= 0) {
      m.visible = appear > 0.01;
      m.position.copy(m.userData.startPos);
      m.position.y += Math.abs(Math.sin(ct * 3.5 + i)) * 0.09;
      m.scale.setScalar(Math.max(0.01, appear));
      m.rotation.set(i * 0.35, ct * 0.7 + i, 0);
    } else if (u < 1) {
      m.visible = true;
      const tgt = new THREE.Vector3(-3.2, 2.55, 0);
      m.position.lerpVectors(m.userData.startPos, tgt, smootherstep(0, 1, u));
      m.position.y += Math.sin(u * Math.PI) * 2.55;
      m.scale.setScalar(Math.max(0.01, 1 - smoothstep(0.75, 1.0, u)));
      m.rotation.set(u * 7, u * 5, 0);
    } else {
      m.visible = false;
    }
  });

  pellets.forEach((p) => {
    const u = clamp((ct - p.userData.emergeT) / 1.02);
    if (u <= 0 || u >= 1) p.visible = false;
    else {
      p.visible = true;
      if (u > 0.72) {
        const hop = (u - 0.72) / 0.28;
        p.position.set(lerp(0.55, 2.0, hop), lerp(0.76, 1.55, hop) + Math.sin(hop * Math.PI) * 0.7, 0);
      } else {
        p.position.copy(chuteCurve.getPoint(Math.min(1, u * 1.18)));
      }
      p.scale.setScalar(Math.sin(u * Math.PI) * 1.18);
    }
  });

  const growth = lerp(0.62, 1.12, smootherstep(4.2, 10.6, ct));
  const celebrate = smoothstep(10.8, 11.4, ct);
  const hopY = celebrate * Math.abs(Math.sin((ct - 10.8) * 5.2)) * 0.34;
  const hSq = Math.sin(ct * 9) * 0.05 * (mixing + celebrate * 0.8);
  hero.position.y = 0.46 + hopY;
  hero.scale.set(growth * (1 + hSq), growth * (1 - hSq), growth * (1 + hSq));
  hero.rotation.y = Math.sin(ct * 1.2) * 0.2;

  armL.rotation.z = -0.2 - celebrate * (0.9 + 0.35 * Math.sin(ct * 10));
  armR.rotation.z = 0.2 + celebrate * (0.9 + 0.35 * Math.sin(ct * 10 + 1));

  bands.forEach((b, i) => {
    b.scale.setScalar(Math.max(0.001, easeOutBack(clamp((ct - (5.1 + i * 1.45)) / 0.65))));
  });
  const crownSc = easeOutBack(clamp((ct - 10.5) / 0.6));
  crownStem.scale.setScalar(Math.max(0.001, crownSc));
  crownBulb.scale.setScalar(Math.max(0.001, crownSc));

  stacks.children.forEach((b, i) => {
    b.scale.setScalar(Math.max(0.001, easeOutBack(clamp((ct - (10.4 + i * 0.18)) / 0.55))));
  });
});
