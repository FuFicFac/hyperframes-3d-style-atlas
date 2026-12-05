// 04 · Soft Clay — Gemini 4 Carbon (High)
// "A stop-motion claymation tabletop" — "What is training data?" in clay.
// Sculptor's cutting-mat set, Sobel fingerprint normal-mapped polymer clay, clay tabby cat / mug / apple / book miniatures & clay brain-kiln!
import {
  THREE,
  initCarbonStage,
  createPrng,
  paintTexture,
  paintNormalMap,
  clamp,
  mix,
  smooth,
  quintic,
  springOut,
  sampleCamera,
} from './carbon-core.js';

const CHAPTERS = [
  { t: 0.4, dur: 3.1, title: 'Hand-Gathered Examples', sub: 'Cats, cups, apples, and books arrive as raw clay specimens' },
  { t: 3.8, dur: 3.3, title: 'Labeled & Rolled In', sub: 'Clean examples ride the clay conveyor into the training kiln' },
  { t: 7.4, dur: 3.3, title: 'Patterns Braided Together', sub: 'Inside the kiln, features twist into a shared clay memory' },
  { t: 11.0, dur: 3.6, title: 'Shaped by What It Saw', sub: 'Out steps a clay model ready to sculpt brand-new ideas' },
];

const { scene, camera, start } = initCarbonStage({
  bg: 0xf5ebe0,
  fov: 32,
  exposure: 1.03,
  fog: { color: 0xf5ebe0, density: 0.011 },
  ibl: { top: 0xfff8eb, key: 0xffedd5, fill: 0xd8f3dc, ground: 0x8d6e63, gain: 0.8 },
  chapters: CHAPTERS,
});

scene.add(new THREE.HemisphereLight(0xfffbeb, 0xe6ccb2, 1.12));
const keyLamp = new THREE.DirectionalLight(0xfff1d6, 2.25);
keyLamp.position.set(8, 15, 11);
keyLamp.castShadow = true;
keyLamp.shadow.mapSize.set(2048, 2048);
keyLamp.shadow.camera.left = -11;
keyLamp.shadow.camera.right = 11;
keyLamp.shadow.camera.top = 11;
keyLamp.shadow.camera.bottom = -11;
keyLamp.shadow.bias = -0.0004;
scene.add(keyLamp);

const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.8);
rimLight.position.set(-10, 8, -9);
scene.add(rimLight);

// True Sobel fingerprint & tool-scrape normal map for tactile stop-motion polymer clay
const rng = createPrng(40404);
const clayNormal = paintNormalMap(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 110; i++) {
    const cx = rng() * w, cy = rng() * h, ang = rng() * Math.PI;
    for (let r = 6; r < 48; r += 5) {
      ctx.strokeStyle = r % 10 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.65, ang, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}, { strength: 1.85 });

const clay = (hex) =>
  new THREE.MeshStandardMaterial({
    color: hex,
    normalMap: clayNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.8,
    metalness: 0.0,
  });

// Self-healing sage-green artist's cutting mat on a warm wooden worktable!
const woodDesk = new THREE.Mesh(new THREE.BoxGeometry(34, 0.6, 22), new THREE.MeshStandardMaterial({ color: 0xc89b6e, roughness: 0.72 }));
woodDesk.position.y = -0.34;
woodDesk.receiveShadow = true;
scene.add(woodDesk);

const matTex = paintTexture(1024, 768, (ctx, w, h) => {
  ctx.fillStyle = '#386641';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(242, 232, 207, 0.28)';
  ctx.lineWidth = 2;
  const step = 48;
  for (let x = 48; x <= w - 48; x += step) { ctx.beginPath(); ctx.moveTo(x, 48); ctx.lineTo(x, h - 48); ctx.stroke(); }
  for (let y = 48; y <= h - 48; y += step) { ctx.beginPath(); ctx.moveTo(48, y); ctx.lineTo(w - 48, y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(242, 232, 207, 0.65)';
  ctx.lineWidth = 5;
  ctx.strokeRect(48, 48, w - 96, h - 96);
}, { clampEdge: true });

const cuttingMat = new THREE.Mesh(
  new THREE.BoxGeometry(17.5, 0.08, 11.5),
  new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.85 })
);
cuttingMat.receiveShadow = true;
scene.add(cuttingMat);

// Left: Chunky Clay Conveyor Roller Belt
const beltGroup = new THREE.Group();
beltGroup.position.set(-4.1, 0.04, 0);
scene.add(beltGroup);

const beltFrame = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.55, 2.0), clay(0x457b9d));
beltFrame.position.y = 0.35;
beltFrame.castShadow = true;
beltFrame.receiveShadow = true;
beltGroup.add(beltFrame);

const beltTop = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.14, 1.65), clay(0x2b2d42));
beltTop.position.y = 0.66;
beltGroup.add(beltTop);

const beltRollers = [];
for (let r = -2; r <= 2; r++) {
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.18, 16), clay(0xe9c46a));
  cyl.rotation.x = Math.PI / 2;
  cyl.position.set(r * 1.02, 0.35, 0);
  beltGroup.add(cyl);
  beltRollers.push(cyl);
}

// Sculpted Miniature Clay Training Specimens (Tabby Cat, Red Apple, Teacup, Book, Sneaker, Star)
function buildClaySpecimen(kind) {
  const g = new THREE.Group();
  if (kind === 0) {
    // Clay Cat!
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 16), clay(0xf4a261));
    head.position.y = 0.42;
    [-0.22, 0.22].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 8), clay(0xe76f51));
      ear.position.set(ex, 0.78, 0);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), clay(0x1d3557));
      eye.position.set(ex * 0.75, 0.46, 0.38);
      g.add(ear, eye);
    });
    g.add(head);
  } else if (kind === 1) {
    // Clay Red Apple with Leaf!
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 16), clay(0xe63946));
    body.scale.set(1.08, 0.96, 1.08);
    body.position.y = 0.38;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.22, 8), clay(0x6f4e37));
    stem.position.y = 0.8;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), clay(0x52b788));
    leaf.scale.set(1.6, 0.4, 0.8);
    leaf.position.set(0.16, 0.82, 0);
    g.add(body, stem, leaf);
  } else if (kind === 2) {
    // Clay Cobalt Mug!
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.65, 18), clay(0x3a86ff));
    cup.position.y = 0.34;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.065, 10, 18, Math.PI), clay(0x3a86ff));
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.34, 0.35, 0);
    g.add(cup, handle);
  } else {
    // Clay Book with Bookmark!
    const cov = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.88), clay(0x9b5de5));
    cov.position.y = 0.14;
    const pgs = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.8), clay(0xfffbeb));
    pgs.position.set(0.05, 0.14, 0);
    g.add(cov, pgs);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

const specimens = [0, 1, 2, 3, 0, 1].map((k, idx) => {
  const item = buildClaySpecimen(k);
  item.userData = { idx, tEnter: 0.6 + idx * 1.15 };
  scene.add(item);
  return item;
});

// Center: Whimsical Dome-Shaped Terracotta Clay Brain-Kiln with Arched Cutaway Window & Puffing Chimney!
const kiln = new THREE.Group();
kiln.position.set(0.25, 0.04, 0);
scene.add(kiln);

const kilnDome = new THREE.Mesh(new THREE.SphereGeometry(1.75, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.58), clay(0xe07a5f));
kilnDome.position.y = 0.2;
kilnDome.scale.set(1.05, 1.25, 1.0);
kilnDome.castShadow = true;
kilnDome.receiveShadow = true;
kiln.add(kilnDome);

const kilnSkirt = new THREE.Mesh(new THREE.CylinderGeometry(1.82, 1.95, 0.55, 28), clay(0xf2cc8f));
kilnSkirt.position.y = 0.27;
kilnSkirt.castShadow = true;
kiln.add(kilnSkirt);

// Glowing arched inspection window on front of kiln showing swirling marbled clay core!
const windowFrame = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.12, 12, 24), clay(0xf4f1de));
windowFrame.position.set(0, 1.25, 1.52);
kiln.add(windowFrame);

const swirlCore = new THREE.Group();
swirlCore.position.set(0, 1.25, 1.38);
[0xf43f5e, 0x38bdf8, 0xfbbf24].forEach((hex, si) => {
  const strand = new THREE.Mesh(new THREE.TorusKnotGeometry(0.32, 0.09, 48, 12, 2, 3), clay(hex));
  strand.rotation.z = (si * Math.PI * 2) / 3;
  swirlCore.add(strand);
});
kiln.add(swirlCore);

// Clay chimney + puffing white clay smoke balls
const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.95, 16), clay(0xd66853));
chimney.position.set(0.55, 2.55, -0.2);
chimney.castShadow = true;
kiln.add(chimney);

const puffs = [0, 1, 2, 3].map((i) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), clay(0xffffff));
  m.userData = { phase: i / 4 };
  kiln.add(m);
  return m;
});

// Right: Sculpted Clay Output Plinth + Cheerful Chubby Clay Sculptor-Golem holding a Golden Clay Star!
const outPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.05, 0.42, 28), clay(0xf4f1de));
outPlinth.position.set(4.35, 0.25, 0);
outPlinth.castShadow = true;
outPlinth.receiveShadow = true;
scene.add(outPlinth);

const golem = new THREE.Group();
golem.position.set(4.35, 0.46, 0);
scene.add(golem);

const gTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.82, 0.65, 14, 24), clay(0x4cc9f0));
gTorso.position.y = 1.08;
gTorso.castShadow = true;
const gApron = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 0.72, 24, 1, true, -1.1, 2.2), clay(0xfefae0));
gApron.position.y = 0.85;
const gBeret = new THREE.Mesh(new THREE.SphereGeometry(0.68, 20, 14), clay(0xe63946));
gBeret.scale.set(1.15, 0.42, 1.15);
gBeret.position.set(-0.12, 2.02, 0);
gBeret.rotation.z = 0.18;
golem.add(gTorso, gApron, gBeret);

[-0.28, 0.28].forEach((ex) => {
  const ew = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), clay(0xffffff));
  ew.position.set(ex, 1.48, 0.75);
  const ep = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), clay(0x1d3557));
  ep.position.set(ex, 1.49, 0.88);
  golem.add(ew, ep);
});
const gSmile = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 16, Math.PI), clay(0x1d3557));
gSmile.rotation.z = Math.PI;
gSmile.position.set(0, 1.26, 0.82);
golem.add(gSmile);

// Raised clay hands holding a freshly sculpted 5-point clay star!
const starGroup = new THREE.Group();
starGroup.position.set(0, 1.25, 1.05);
for (let p = 0; p < 5; p++) {
  const ray = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.52, 8), clay(0xffbe0b));
  ray.rotation.z = (p * Math.PI * 2) / 5;
  ray.position.set(-Math.sin(ray.rotation.z) * 0.18, Math.cos(ray.rotation.z) * 0.18, 0);
  starGroup.add(ray);
}
golem.add(starGroup);

const SHOTS = [
  { t: 0.0, eye: [-3.4, 4.8, 11.6], look: [-1.2, 1.2, 0], fov: 33 },
  { t: 3.8, eye: [-2.2, 4.2, 9.8], look: [-0.8, 1.3, 0], fov: 32 },
  { t: 7.5, eye: [0.4, 3.6, 8.8], look: [0.3, 1.35, 0], fov: 32 },
  { t: 11.2, eye: [4.2, 3.5, 8.8], look: [3.2, 1.4, 0], fov: 32 },
  { t: 15.0, eye: [0.6, 4.8, 12.6], look: [0.4, 1.3, 0], fov: 34 },
];

// Authentic 12 fps claymation frame-quantized clock!
const stopClock = (t) => Math.floor(t * 12) / 12;

start((t) => {
  const shot = sampleCamera(SHOTS, t);
  camera.position.set(...shot.eye);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);

  const ct = stopClock(t);
  beltRollers.forEach((r) => { r.rotation.y = -ct * 3.5; });

  // Specimens ride along conveyor (-6.2 -> -1.4) and hop inside kiln door
  specimens.forEach((sp) => {
    const u = (ct - sp.userData.tEnter) / 3.4;
    if (u < -0.2 || u >= 1.0) {
      sp.visible = false;
    } else {
      sp.visible = true;
      const cu = clamp(u, 0, 1);
      if (cu < 0.78) {
        const k = cu / 0.78;
        sp.position.set(mix(-6.3, -1.75, k), 0.74 + Math.abs(Math.sin(ct * 8 + sp.userData.idx)) * 0.05, 0);
        sp.scale.setScalar(springOut(clamp((u + 0.2) / 0.35)));
      } else {
        const hop = (cu - 0.78) / 0.22;
        sp.position.set(mix(-1.75, -0.35, hop), 0.74 + Math.sin(hop * Math.PI) * 1.1, 0);
        sp.scale.setScalar(Math.max(0.01, 1 - hop));
      }
      sp.rotation.y = Math.sin(ct * 2 + sp.userData.idx) * 0.35;
    }
  });

  // Kiln chugs with squash-and-stretch while braiding patterns
  const activeKiln = smooth(2.0, 2.8, ct) * (1 - smooth(10.8, 11.6, ct));
  const sq = Math.sin(ct * 10) * 0.055 * activeKiln;
  kiln.scale.set(1 + sq, 1 - sq, 1 + sq);
  swirlCore.rotation.z = ct * 2.8;
  swirlCore.rotation.y = Math.sin(ct * 1.8) * 0.5;

  puffs.forEach((pf) => {
    const pu = (pf.userData.phase + ct * 0.55) % 1;
    pf.visible = activeKiln > 0.1;
    pf.position.set(0.55 + Math.sin(pu * 5) * 0.16, 3.05 + pu * 1.65, -0.2);
    pf.scale.setScalar(Math.sin(pu * Math.PI) * 1.1 * activeKiln);
  });

  // Clay Sculptor-Golem pops onto the output plinth in Beat 4!
  const born = springOut(clamp((ct - 10.2) / 0.85));
  golem.visible = born > 0.01;
  const gBounce = smooth(11.0, 11.5, ct) * Math.abs(Math.sin((ct - 11.0) * 5.0)) * 0.22;
  golem.position.y = 0.46 + gBounce;
  golem.scale.setScalar(Math.max(0.001, born));
  golem.rotation.y = -0.25 + Math.sin(ct * 1.6) * 0.22;
  starGroup.rotation.z = ct * 1.4;
});
