// 09 · Spotlight Stage — Gemini 4 Carbon (High)
// "A Victorian toy theatre seen from the stalls" — "The Turing Test" on a toy-theatre stage.
// Pollock's gilt-paper proscenium, layered parlor wing flats, Judge's telegraph pulpit, hinged Booths A & B, and descending '?' crest!
import {
  THREE,
  initCarbonStage,
  paintTexture,
  clamp,
  mix,
  smooth,
  quintic,
  sampleCamera,
} from './carbon-core.js';

const CHAPTERS = [
  { t: 0.4, dur: 3.1, title: 'Act I · Two Sealed Booths', sub: 'From the stalls, the Judge faces Contestant A and Contestant B' },
  { t: 3.8, dur: 3.2, title: 'Act II · Telegraph Slips Only', sub: 'Questions and answers cross by paper tape — no voice or face' },
  { t: 7.4, dur: 3.3, title: 'Act III · Doors Swing Open', sub: 'Booth A holds a poet with a quill; Booth B a brass automaton' },
  { t: 11.0, dur: 3.6, title: 'Act IV · The Imitation Question', sub: 'When replies match, where does machinery end and mind begin?' },
];

const { scene, camera, start } = initCarbonStage({
  bg: 0x0a070d,
  fov: 33,
  exposure: 1.08,
  fog: { color: 0x0a070d, density: 0.017 },
  ibl: { top: 0xffe4a3, key: 0xffd180, fill: 0x7dd3fc, ground: 0x1a1014, gain: 0.75 },
  bloom: { strength: 0.34, radius: 0.38, threshold: 1.4 },
  chapters: CHAPTERS,
});

scene.add(new THREE.HemisphereLight(0xffedd5, 0x241623, 0.55));

const spotL = new THREE.SpotLight(0xffe6b3, 82, 26, Math.PI * 0.22, 0.5, 1.1);
spotL.position.set(-3.5, 9.4, 5.6);
spotL.target.position.set(-2.8, 1.4, -1.2);
spotL.castShadow = true;
scene.add(spotL, spotL.target);

const spotR = new THREE.SpotLight(0xbae6fd, 82, 26, Math.PI * 0.22, 0.5, 1.1);
spotR.position.set(3.5, 9.4, 5.6);
spotR.target.position.set(2.8, 1.4, -1.2);
spotR.castShadow = true;
scene.add(spotR, spotR.target);

const spotJudge = new THREE.SpotLight(0xfde68a, 60, 22, Math.PI * 0.24, 0.55, 1.1);
spotJudge.position.set(0, 8.8, 6.6);
spotJudge.target.position.set(0, 1.1, 1.4);
scene.add(spotJudge, spotJudge.target);

function makeConeBeam(hex, x, z) {
  const mat = new THREE.MeshBasicMaterial({
    color: hex,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(new THREE.ConeGeometry(2.2, 9.2, 28, 1, true), mat);
  m.position.set(x, 4.6, z);
  scene.add(m);
  return mat;
}
const beamL = makeConeBeam(0xfde68a, -2.8, -1.1);
const beamR = makeConeBeam(0x7dd3fc, 2.8, -1.1);

// Polished raked mahogany stage boards
const floorTex = paintTexture(1024, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#4a2918';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    const x = (i / 14) * w;
    ctx.fillStyle = i % 2 ? 'rgba(255,220,180,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, 0, w / 14, h);
    ctx.fillStyle = 'rgba(20,8,2,0.55)';
    ctx.fillRect(x, 0, 3, h);
  }
}, { repeat: [2, 2] });
const stageDeck = new THREE.Mesh(
  new THREE.BoxGeometry(17.5, 0.65, 11.5),
  new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.45, metalness: 0.08 })
);
stageDeck.position.y = -0.32;
stageDeck.receiveShadow = true;
scene.add(stageDeck);

// Painted Victorian Toy-Theatre Backdrop & Side Wing Flats!
const backPainting = paintTexture(1024, 640, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0f172a');
  g.addColorStop(0.6, '#1e1b4b');
  g.addColorStop(1, '#3b1d36');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Painted Victorian conservatory arches
  ctx.strokeStyle = 'rgba(234, 179, 8, 0.32)';
  ctx.lineWidth = 6;
  for (let k = 0; k < 5; k++) {
    const cx = 128 + k * 192;
    ctx.beginPath(); ctx.arc(cx, h * 0.52, 82, Math.PI, 0); ctx.lineTo(cx + 82, h); ctx.moveTo(cx - 82, h * 0.52); ctx.lineTo(cx - 82, h); ctx.stroke();
  }
}, { clampEdge: true });
const cyc = new THREE.Mesh(new THREE.PlaneGeometry(16.5, 10), new THREE.MeshStandardMaterial({ map: backPainting, roughness: 0.85 }));
cyc.position.set(0, 4.4, -4.6);
scene.add(cyc);

// Ornate Pollock's Toy-Theatre Proscenium + Royal Crest Cartouche ("THE IMITATION GAME")
const giltMat = new THREE.MeshStandardMaterial({ color: 0xe2a832, roughness: 0.26, metalness: 0.84 });
const velvetMat = new THREE.MeshStandardMaterial({ color: 0x9b1130, roughness: 0.86 });

[-6.15, 6.15].forEach((px) => {
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 8.2, 18), giltMat);
  col.position.set(px, 3.9, 3.65);
  scene.add(col);
});
const crestTex = paintTexture(1024, 180, (ctx, w, h) => {
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#e2a832';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = '#fef08a';
  ctx.font = '800 56px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('THE IMITATION GAME', w / 2, h / 2);
}, { clampEdge: true });
const headerCartouche = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.3, 0.9), new THREE.MeshStandardMaterial({ map: crestTex, roughness: 0.45 }));
headerCartouche.position.set(0, 7.55, 3.65);
scene.add(headerCartouche);

// Brass footlight shells along curved apron
for (let i = -5; i <= 5; i++) {
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI), giltMat);
  hood.position.set(i * 1.0, 0.08, 3.45);
  const filament = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 3.2 })
  );
  filament.position.set(i * 1.0, 0.1, 3.38);
  scene.add(hood, filament);
}

// Pleated Velvet Curtains
function makeCurtainWing(dir) {
  const g = new THREE.Group();
  for (let f = 0; f < 6; f++) {
    const pleat = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 7.2, 14), velvetMat);
    pleat.position.set((f - 2.5) * 0.9, 3.6, 0);
    g.add(pleat);
  }
  g.position.set(dir * 2.85, 0, 3.1);
  return g;
}
const cLeft = makeCurtainWing(-1);
const cRight = makeCurtainWing(1);
scene.add(cLeft, cRight);

// Two Tall Ornate Victorian Booths ("BOOTH A" & "BOOTH B") with Hinged Double Doors!
function buildBooth(letter, xPos, accentHex) {
  const booth = new THREE.Group();
  booth.position.set(xPos, 0, -1.35);

  const woodDark = new THREE.MeshStandardMaterial({ color: 0x2b1b28, roughness: 0.62 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.9, 0.14), woodDark);
  back.position.set(0, 1.95, -0.75);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.9, 1.5), woodDark);
  sideL.position.set(-1.18, 1.95, 0);
  const sideR = sideL.clone();
  sideR.position.x = 1.18;
  const pediment = new THREE.Mesh(new THREE.ConeGeometry(1.85, 0.75, 4), giltMat);
  pediment.rotation.y = Math.PI / 4;
  pediment.position.set(0, 4.25, 0);
  booth.add(back, sideL, sideR, pediment);

  // Hinged Left & Right Front Doors with Painted Gold Lettering
  const makeDoor = (isLeft) => {
    const piv = new THREE.Group();
    piv.position.set(isLeft ? -1.15 : 1.15, 0, 0.72);
    const dTex = paintTexture(256, 512, (ctx, w, h) => {
      ctx.fillStyle = '#1f192f';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e2a832';
      ctx.lineWidth = 12;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.fillStyle = accentHex;
      ctx.font = '800 180px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, isLeft ? w : 0, h * 0.46);
    }, { clampEdge: true });
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.14, 3.8, 0.1), new THREE.MeshStandardMaterial({ map: dTex, roughness: 0.5 }));
    leaf.position.set(isLeft ? 0.57 : -0.57, 1.9, 0);
    leaf.castShadow = true;
    piv.add(leaf);
    return piv;
  };
  const doorL = makeDoor(true);
  const doorR = makeDoor(false);
  booth.add(doorL, doorR);
  scene.add(booth);
  return { booth, doorL, doorR };
}

const boothA = buildBooth('A', -2.85, '#fde68a');
const boothB = buildBooth('B', 2.85, '#7dd3fc');

// Inside Booth A: Top-Hatted Human Writer with White Feather Quill!
const poet = new THREE.Group();
poet.position.set(-2.85, 0, -1.35);
const coatMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.65 });
const skinMat = new THREE.MeshStandardMaterial({ color: 0xf6bd60, roughness: 0.5 });
const pBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 1.55, 20), coatMat);
pBody.position.y = 0.95;
const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), skinMat);
pHead.position.y = 2.1;
const pHat = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.58, 20), new THREE.MeshStandardMaterial({ color: 0x18181b }));
pHat.position.y = 2.65;
const pBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.07, 20), new THREE.MeshStandardMaterial({ color: 0x18181b }));
pBrim.position.y = 2.38;
const quill = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.85, 8), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
quill.position.set(0.48, 1.35, 0.35);
quill.rotation.z = -0.5;
poet.add(pBody, pHead, pHat, pBrim, quill);
scene.add(poet);

// Inside Booth B: Gleaming Brass & Cyan Clockwork Analytical Automaton!
const automaton = new THREE.Group();
automaton.position.set(2.85, 0, -1.35);
const cyanSteel = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.22, metalness: 0.86 });
const aBody = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.5, 0.72), cyanSteel);
aBody.position.y = 1.0;
const aCog = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 12), giltMat);
aCog.rotation.x = Math.PI / 2;
aCog.position.set(0, 1.05, 0.4);
const aHead = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.75, 0.72), cyanSteel);
aHead.position.y = 2.18;
const aEyes = new THREE.Mesh(
  new THREE.BoxGeometry(0.66, 0.22, 0.1),
  new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x22d3ee, emissiveIntensity: 3.0 })
);
aEyes.position.set(0, 2.2, 0.35);
automaton.add(aBody, aCog, aHead, aEyes);
scene.add(automaton);

// Downstage Judge's Pulpit + Brass Telegraph Ticker + Arcing Paper Tape Ribbons!
const pulpit = new THREE.Group();
pulpit.position.set(0, 0, 1.65);
const pDesk = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.08, 1.0), new THREE.MeshStandardMaterial({ color: 0x3b2112, roughness: 0.52 }));
pDesk.position.y = 0.54;
pDesk.castShadow = true;
const tickerBell = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), giltMat);
tickerBell.position.y = 1.25;
pulpit.add(pDesk, tickerBell);
scene.add(pulpit);

// Flying paper telegraph slips
const slipMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef3c7, emissiveIntensity: 0.55 });
const slipA = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42, 0.04), slipMat);
const slipB = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42, 0.04), slipMat);
scene.add(slipA, slipB);

// Descending Gilded '?' Emblem from the Fly-Loft in Act IV!
const qTex = paintTexture(256, 320, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 10;
  ctx.font = '900 240px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText('?', w / 2, h / 2);
  ctx.fillText('?', w / 2, h / 2);
}, { clampEdge: true });
const qSign = new THREE.Mesh(
  new THREE.PlaneGeometry(1.35, 1.7),
  new THREE.MeshStandardMaterial({ map: qTex, transparent: true, emissive: 0xfacc15, emissiveIntensity: 0.85, side: THREE.DoubleSide })
);
scene.add(qSign);

const SHOTS = [
  { t: 0.0, eye: [0.0, 3.1, 13.6], look: [0, 2.0, 0], fov: 34 },
  { t: 3.6, eye: [0.0, 2.85, 10.8], look: [0, 1.8, -0.2], fov: 33 },
  { t: 7.4, eye: [-2.2, 2.9, 10.2], look: [0, 1.85, -0.9], fov: 33 },
  { t: 11.2, eye: [2.0, 2.9, 10.4], look: [0, 1.9, -0.9], fov: 33 },
  { t: 15.0, eye: [0.0, 3.1, 12.4], look: [0, 1.95, -0.5], fov: 34 },
];

start((t) => {
  const shot = sampleCamera(SHOTS, t);
  camera.position.set(...shot.eye);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);

  const open = quintic(0.2, 2.0, t);
  cLeft.position.x = mix(-2.85, -6.45, open);
  cRight.position.x = mix(2.85, 6.45, open);

  const tapeVis = smooth(3.6, 4.1, t) * (1 - smooth(7.0, 7.5, t));
  const arcU = Math.sin(clamp((t - 3.8) / 3.2) * Math.PI);
  slipA.visible = tapeVis > 0.02;
  slipB.visible = tapeVis > 0.02;
  slipA.position.set(mix(-0.25, -2.6, arcU), 1.45 + Math.sin(arcU * Math.PI) * 0.75, mix(1.4, -0.4, arcU));
  slipB.position.set(mix(0.25, 2.6, arcU), 1.45 + Math.sin(arcU * Math.PI) * 0.75, mix(1.4, -0.4, arcU));

  // Swing booth double doors open in Act III!
  const doorsOpen = quintic(7.4, 9.1, t);
  const swing = doorsOpen * Math.PI * 0.68;
  boothA.doorL.rotation.y = -swing;
  boothA.doorR.rotation.y = swing;
  boothB.doorL.rotation.y = -swing;
  boothB.doorR.rotation.y = swing;

  quill.rotation.z = -0.5 + Math.sin(t * 9) * 0.16;
  aCog.rotation.z = t * 3.0;

  // Lower the gilded '?' emblem in Act IV
  const dropQ = quintic(11.0, 12.3, t);
  qSign.position.set(0, mix(8.2, 3.35, dropQ) + Math.sin(t * 2) * 0.06, -0.6);
  qSign.rotation.y = Math.sin(t * 1.4) * 0.18;

  const lit = smooth(0.4, 1.7, t);
  beamL.opacity = lit * (0.06 + doorsOpen * 0.07);
  beamR.opacity = lit * (0.06 + doorsOpen * 0.07);
});
