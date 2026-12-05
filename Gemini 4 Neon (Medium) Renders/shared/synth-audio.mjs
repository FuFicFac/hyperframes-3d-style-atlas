// Gemini 4 Neon — Clean-Room Procedural Stereo WAV Synthesizer (48 kHz 16-bit PCM)
// Generates bespoke musical beds & beat-synced tactile SFX for each 15-second style.
import fs from 'node:fs';
import path from 'node:path';

const SR = 48000;
const DUR = 15.0;

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function writeWav(filePath, L, R) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(2, 22); // stereo
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);

  // Soft-clip & normalize gently to -2 dBFS peak
  let peak = 0.001;
  for (let i = 0; i < n; i++) {
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const scale = peak > 0.85 ? 0.85 / peak : 1.0;

  let off = 44;
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, Math.tanh(L[i] * scale * 1.15) * 0.92));
    const r = Math.max(-1, Math.min(1, Math.tanh(R[i] * scale * 1.15) * 0.92));
    buf.writeInt16LE(Math.round(l * 32767), off);
    buf.writeInt16LE(Math.round(r * 32767), off + 2);
    off += 4;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
}

function createMixer(dur = DUR) {
  const n = Math.floor(SR * dur);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const panGains = (pan) => [Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)];

  function addPad(t0, durS, freqs, gain = 0.14, pan = 0) {
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const len = Math.floor(durS * SR);
    const [gL, gR] = panGains(pan);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.min(1, u / 0.8) * Math.min(1, (durS - u) / 1.1);
      let s = 0;
      for (let fIdx = 0; fIdx < freqs.length; fIdx++) {
        const f = freqs[fIdx];
        const det = 1 + (fIdx % 2 === 0 ? 0.002 : -0.002);
        s += Math.sin(2 * Math.PI * f * u) * 0.65 + Math.sin(2 * Math.PI * f * det * 2 * u) * 0.18;
      }
      s = (s / freqs.length) * env * gain;
      L[i0 + k] += s * gL;
      R[i0 + k] += s * gR;
    }
  }

  function addPluck(t0, freq, durS = 0.6, gain = 0.22, pan = 0, bright = 0.5) {
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const len = Math.floor(durS * SR);
    const [gL, gR] = panGains(pan);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.exp(-u / (durS * 0.28)) * Math.min(1, u / 0.004);
      const s =
        (Math.sin(2 * Math.PI * freq * u) +
          bright * 0.45 * Math.sin(2 * Math.PI * freq * 2 * u) * Math.exp(-u * 8) +
          bright * 0.2 * Math.sin(2 * Math.PI * freq * 3 * u) * Math.exp(-u * 14)) *
        env *
        gain;
      L[i0 + k] += s * gL;
      R[i0 + k] += s * gR;
    }
  }

  function addClick(t0, freq = 1400, durS = 0.045, gain = 0.25, pan = 0, seed = 1) {
    const rng = makeRng(seed + Math.floor(t0 * 1000));
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const len = Math.floor(durS * SR);
    const [gL, gR] = panGains(pan);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.exp(-u / (durS * 0.22));
      const nse = (rng() * 2 - 1) * 0.55;
      const tone = Math.sin(2 * Math.PI * freq * u) * 0.65;
      const s = (nse + tone) * env * gain;
      L[i0 + k] += s * gL;
      R[i0 + k] += s * gR;
    }
  }

  function addWhoosh(t0, durS = 0.7, gain = 0.16, pan = 0, seed = 7) {
    const rng = makeRng(seed + Math.floor(t0 * 500));
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const len = Math.floor(durS * SR);
    const [gL, gR] = panGains(pan);
    let lp = 0;
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / len;
      const env = Math.sin(Math.PI * u) * Math.sin(Math.PI * u);
      const cut = 0.02 + 0.12 * Math.sin(Math.PI * u);
      lp += cut * ((rng() * 2 - 1) - lp);
      const s = lp * env * gain;
      L[i0 + k] += s * gL;
      R[i0 + k] += s * gR;
    }
  }

  function addHum(t0, durS, freq = 120, gain = 0.07) {
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const len = Math.floor(durS * SR);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.min(1, u / 0.4) * Math.min(1, (durS - u) / 0.6);
      const s = (Math.sin(2 * Math.PI * freq * u) * 0.6 + Math.sin(2 * Math.PI * freq * 2 * u) * 0.25 + Math.sin(2 * Math.PI * freq * 3 * u) * 0.12) * env * gain;
      L[i0 + k] += s;
      R[i0 + k] += s;
    }
  }

  return { L, R, addPad, addPluck, addClick, addWhoosh, addHum };
}

const SCORES = {
  '01-low-poly'(m) {
    m.addPad(0, 15, [146.83, 220, 293.66, 369.99], 0.15);
    [0.6, 2.2, 3.8, 5.4, 7.0, 8.6, 10.2, 11.8].forEach((t, i) => {
      const scale = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99];
      m.addPluck(t, scale[i % scale.length], 0.85, 0.2, (i % 2 === 0 ? -0.35 : 0.35), 0.7);
    });
    m.addWhoosh(3.5, 0.9, 0.12, -0.2);
    m.addWhoosh(7.5, 0.9, 0.12, 0.2);
    m.addPluck(12.2, 587.33, 1.8, 0.25, 0, 0.8);
    m.addPluck(12.35, 880, 1.8, 0.18, 0.25, 0.9);
  },
  '02-paper-pop-up'(m) {
    m.addPad(0, 15, [130.81, 196, 261.63, 329.63], 0.13);
    [0.8, 4.2, 7.8, 11.2].forEach((t, i) => {
      m.addWhoosh(t, 0.75, 0.22, i % 2 ? 0.3 : -0.3, 20 + i);
      m.addClick(t + 0.35, 620, 0.08, 0.22, 0, 30 + i);
      m.addPluck(t + 0.45, [392, 440, 523.25, 659.25][i], 1.1, 0.2, 0, 0.5);
    });
  },
  '03-neon-sign'(m) {
    m.addHum(0.2, 14.6, 120, 0.065);
    m.addPad(0, 15, [110, 164.81, 220, 261.63], 0.14);
    [0.5, 0.68, 2.8, 5.5, 8.2, 11.0].forEach((t, i) => {
      m.addClick(t, 2800 + i * 200, 0.06, 0.28, (i % 2 ? 0.4 : -0.4), 50 + i);
      m.addPluck(t + 0.05, [220, 261.63, 329.63, 392, 440, 523.25][i], 0.9, 0.18, 0, 0.85);
    });
  },
  '04-soft-clay'(m) {
    m.addPad(0, 15, [174.61, 261.63, 349.23, 440], 0.12);
    for (let i = 0; i < 16; i++) {
      const t = 0.7 + i * 0.82;
      const notes = [349.23, 392, 440, 523.25, 587.33, 698.46];
      m.addPluck(t, notes[i % notes.length], 0.45, 0.2, ((i % 5) - 2) * 0.2, 0.35);
      m.addClick(t, 420, 0.04, 0.16, 0, 80 + i);
    }
  },
  '05-tiny-diorama'(m) {
    m.addPad(0, 15, [164.81, 246.94, 329.63, 415.3], 0.14);
    [1.0, 3.2, 5.5, 7.8, 10.2, 12.5].forEach((t, i) => {
      m.addPluck(t, [329.63, 415.3, 493.88, 659.25, 493.88, 659.25][i], 0.9, 0.22, (i - 2.5) * 0.25, 0.7);
      m.addWhoosh(t - 0.2, 0.5, 0.11, 0, 100 + i);
    });
  },
  '06-blueprint-build'(m) {
    m.addPad(0, 15, [110, 164.81, 220, 329.63], 0.14);
    for (let i = 0; i < 18; i++) {
      const t = 0.5 + i * 0.72;
      m.addClick(t, 2200 + (i % 4) * 300, 0.035, 0.2, ((i % 3) - 1) * 0.35, 140 + i);
      if (i % 3 === 0) m.addPluck(t, [440, 523.25, 659.25, 783.99, 880, 1046.5][(i / 3) | 0], 0.8, 0.16, 0, 0.8);
    }
  },
  '07-split-flap-board'(m) {
    m.addPad(0, 15, [98, 146.83, 196, 246.94], 0.11);
    const bursts = [0.8, 4.0, 7.5, 11.0];
    bursts.forEach((bt, bIdx) => {
      for (let k = 0; k < 18; k++) {
        m.addClick(bt + k * 0.055, 950 + (k % 5) * 140, 0.032, 0.24, ((k % 7) - 3) * 0.2, 200 + bIdx * 30 + k);
      }
      m.addPluck(bt + 1.05, [293.66, 369.99, 440, 587.33][bIdx], 1.0, 0.18, 0, 0.6);
    });
  },
  '08-voxel'(m) {
    m.addPad(0, 15, [130.81, 196, 261.63, 392], 0.13);
    for (let i = 0; i < 24; i++) {
      const t = 0.6 + i * 0.54;
      const scale = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
      m.addPluck(t, scale[i % scale.length], 0.38, 0.18, ((i % 5) - 2) * 0.25, 0.65);
    }
    m.addPluck(12.2, 523.25, 2.0, 0.24, 0, 0.8);
    m.addPluck(12.3, 783.99, 2.0, 0.18, 0.2, 0.8);
  },
  '09-spotlight-stage'(m) {
    m.addPad(0, 15, [123.47, 185, 246.94, 311.13], 0.15);
    [0.5, 3.8, 7.4, 11.0].forEach((t, i) => {
      m.addClick(t, 520, 0.07, 0.26, i % 2 ? 0.35 : -0.35, 300 + i);
      m.addPluck(t + 0.12, [246.94, 311.13, 369.99, 493.88][i], 1.4, 0.22, 0, 0.65);
    });
    m.addWhoosh(0.4, 1.0, 0.18, 0, 310);
  },
  '10-exploded-view'(m) {
    m.addPad(0, 15, [110, 164.81, 220, 277.18], 0.15);
    [2.0, 5.2, 8.6, 11.8].forEach((t, i) => {
      m.addWhoosh(t, 0.95, 0.2, i % 2 ? 0.3 : -0.3, 400 + i);
      m.addPluck(t + 0.35, [220, 277.18, 329.63, 440][i], 1.1, 0.22, 0, 0.75);
      m.addClick(t + 0.32, 1800, 0.04, 0.2, 0, 410 + i);
    });
  },
};

const baseDir = '/Volumes/Panther/3D Style Atlas/Gemini 4 Neon Renders';
const target = process.argv[2];
const ids = target ? [target] : Object.keys(SCORES);

for (const id of ids) {
  const fn = SCORES[id];
  if (!fn) {
    console.error('Unknown style id:', id);
    process.exit(1);
  }
  const m = createMixer(DUR);
  fn(m);
  const outPath = path.join(baseDir, id, 'sfx.wav');
  writeWav(outPath, m.L, m.R);
  console.log('Wrote', outPath);
}
