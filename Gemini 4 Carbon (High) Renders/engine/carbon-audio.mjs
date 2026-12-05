// Gemini 4 Carbon (High) — Independent Physical-Modeling & Foley Stereo Audio Synthesizer (48 kHz PCM)
// Uses Karplus-Strong plucked strings, warm electric-piano chords, filtered Foley & stereo FDN diffusion.
import fs from 'node:fs';
import path from 'node:path';

const SR = 48000;
const DURATION = 15.0;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return ((z ^ (z >>> 16)) >>> 0) / 4294967296;
  };
}

function diffuseStereo(L, R, wet = 0.22) {
  const n = L.length;
  const dL = [1327, 1999, 2851, 3761];
  const dR = [1459, 2131, 2999, 3923];
  const oL = new Float32Array(n);
  const oR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let aL = 0, aR = 0;
    for (let k = 0; k < 4; k++) {
      const iL = i - dL[k], iR = i - dR[k];
      const g = 0.44 - k * 0.075;
      if (iL >= 0) aL += (L[iL] + oR[iL] * 0.36) * g;
      if (iR >= 0) aR += (R[iR] + oL[iR] * 0.36) * g;
    }
    oL[i] = L[i] * (1 - wet) + aL * wet;
    oR[i] = R[i] * (1 - wet) + aR * wet;
  }
  return [oL, oR];
}

function saveStereoWav(outFile, inL, inR) {
  const [L, R] = diffuseStereo(inL, inR, 0.2);
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);

  let peak = 0.001;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const norm = peak > 0.82 ? 0.82 / peak : 1.0;

  let p = 44;
  for (let i = 0; i < n; i++) {
    const sl = Math.max(-1, Math.min(1, Math.tanh(L[i] * norm * 1.12) * 0.92));
    const sr = Math.max(-1, Math.min(1, Math.tanh(R[i] * norm * 1.12) * 0.92));
    buf.writeInt16LE(Math.round(sl * 32767), p);
    buf.writeInt16LE(Math.round(sr * 32767), p + 2);
    p += 4;
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, buf);
}

function createSynth() {
  const n = Math.floor(SR * DURATION);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const panLR = (pan) => [Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)];

  /** Warm Rhodes / Felt-Piano Harmonic Bed */
  function chordBed(t0, dur, freqs, gain = 0.14) {
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor(dur * SR);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.min(1, u / 0.85) * Math.min(1, (dur - u) / 1.25);
      let sL = 0, sR = 0;
      for (let j = 0; j < freqs.length; j++) {
        const f = freqs[j];
        const bell = Math.exp(-u * 1.2) * 0.22 * Math.sin(2 * Math.PI * f * 3 * u);
        const body = Math.sin(2 * Math.PI * f * u) * 0.68 + Math.sin(2 * Math.PI * f * 2.001 * u) * 0.16 + bell;
        sL += body * (j % 2 === 0 ? 1.05 : 0.88);
        sR += body * (j % 2 === 0 ? 0.88 : 1.05);
      }
      L[i0 + k] += (sL / freqs.length) * env * gain;
      R[i0 + k] += (sR / freqs.length) * env * gain;
    }
  }

  /** Karplus-Strong Physical Plucked String */
  function karplusPluck(t0, freq, dur = 1.1, gain = 0.24, pan = 0, damping = 0.994) {
    const rng = makeRng(Math.floor(t0 * 1000 + freq));
    const period = Math.max(8, Math.round(SR / freq));
    const ring = new Float32Array(period);
    for (let i = 0; i < period; i++) ring[i] = (rng() * 2 - 1) * Math.sin((Math.PI * i) / period);

    const i0 = Math.floor(t0 * SR);
    const len = Math.floor(dur * SR);
    const [gL, gR] = panLR(pan);
    let idx = 0;
    for (let k = 0; k < len && i0 + k < n; k++) {
      const cur = ring[idx];
      const nxt = ring[(idx + 1) % period];
      ring[idx] = (cur + nxt) * 0.5 * damping;
      idx = (idx + 1) % period;
      const s = cur * gain;
      L[i0 + k] += s * gL;
      R[i0 + k] += s * gR;
    }
  }

  /** Tactile Mechanical / Clay / Paper Transient Foley */
  function foleySnap(t0, toneHz = 1100, dur = 0.045, gain = 0.22, pan = 0, seed = 3) {
    const rng = makeRng(seed + Math.floor(t0 * 2000));
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor(dur * SR);
    const [gL, gR] = panLR(pan);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.exp(-u / (dur * 0.24));
      const s = ((rng() * 2 - 1) * 0.5 + Math.sin(2 * Math.PI * toneHz * Math.exp(-u * 12) * u) * 0.7) * env * gain;
      L[i0 + k] += s * gL;
      R[i0 + k] += s * gR;
    }
  }

  /** Filtered Air / Paper / Servo Sweep */
  function airSweep(t0, dur = 0.75, gain = 0.16, pan = 0, seed = 9) {
    const rng = makeRng(seed + Math.floor(t0 * 700));
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor(dur * SR);
    const [gL, gR] = panLR(pan);
    let state = 0;
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / len;
      const env = Math.pow(Math.sin(Math.PI * u), 1.8);
      state += (0.025 + 0.13 * env) * ((rng() * 2 - 1) - state);
      L[i0 + k] += state * env * gain * gL;
      R[i0 + k] += state * env * gain * gR;
    }
  }

  /** Transformer 60/120Hz Neon Ballast Hum */
  function ballastHum(t0, dur, gain = 0.05) {
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor(dur * SR);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.min(1, u / 0.35) * Math.min(1, (dur - u) / 0.5);
      const s = (Math.sin(2 * Math.PI * 60 * u) * 0.45 + Math.sin(2 * Math.PI * 120 * u) * 0.4 + Math.sin(2 * Math.PI * 240 * u) * 0.15) * env * gain;
      L[i0 + k] += s;
      R[i0 + k] += s;
    }
  }

  return { L, R, chordBed, karplusPluck, foleySnap, airSweep, ballastHum };
}

const TRACKS = {
  '01-low-poly'(s) {
    s.chordBed(0, 15, [146.83, 220, 277.18, 329.63, 440], 0.15);
    [0.5, 1.9, 3.4, 4.9, 6.4, 8.1, 9.7, 11.3, 12.1, 12.3].forEach((t, i) => {
      const notes = [293.66, 329.63, 369.99, 440, 493.88, 554.37, 587.33, 659.25, 739.99, 880];
      s.karplusPluck(t, notes[i], 1.35, 0.23, (i % 2 ? 0.32 : -0.32), 0.995);
    });
  },
  '02-paper-pop-up'(s) {
    s.chordBed(0, 15, [130.81, 196, 246.94, 329.63, 392], 0.14);
    [0.35, 3.7, 7.3, 10.9].forEach((t, i) => {
      s.airSweep(t, 0.82, 0.25, i % 2 ? 0.3 : -0.3, 20 + i);
      s.foleySnap(t + 0.42, 740, 0.06, 0.2, 0, 40 + i);
      s.karplusPluck(t + 0.48, [392, 440, 523.25, 659.25][i], 1.4, 0.22, -0.15, 0.993);
      s.karplusPluck(t + 0.64, [493.88, 587.33, 659.25, 783.99][i], 1.4, 0.18, 0.2, 0.993);
    });
  },
  '03-neon-sign'(s) {
    s.ballastHum(0.15, 14.7, 0.055);
    s.chordBed(0, 15, [110, 164.81, 207.65, 246.94, 329.63], 0.14);
    [0.45, 0.62, 3.8, 4.1, 7.3, 7.7, 10.9, 11.2].forEach((t, i) => {
      s.foleySnap(t, 3100 + i * 160, 0.05, 0.26, i % 2 ? 0.38 : -0.38, 70 + i);
      s.karplusPluck(t + 0.06, [220, 246.94, 329.63, 369.99, 440, 493.88, 554.37, 659.25][i], 1.15, 0.2, 0, 0.994);
    });
  },
  '04-soft-clay'(s) {
    s.chordBed(0, 15, [174.61, 261.63, 329.63, 392], 0.13);
    for (let i = 0; i < 18; i++) {
      const t = 0.55 + i * 0.76;
      const notes = [349.23, 392, 440, 523.25, 587.33, 659.25];
      s.foleySnap(t, 480 + (i % 3) * 90, 0.055, 0.2, ((i % 5) - 2) * 0.2, 90 + i);
      s.karplusPluck(t + 0.02, notes[i % notes.length], 0.65, 0.2, ((i % 3) - 1) * 0.25, 0.989);
    }
  },
  '05-tiny-diorama'(s) {
    s.chordBed(0, 15, [164.81, 246.94, 311.13, 369.99, 493.88], 0.14);
    [1.0, 3.3, 5.5, 7.4, 9.2, 11.0, 12.8].forEach((t, i) => {
      s.airSweep(t - 0.15, 0.55, 0.14, (i - 3) * 0.2, 120 + i);
      s.karplusPluck(t, [329.63, 415.3, 493.88, 622.25, 739.99, 659.25, 830.61][i], 1.25, 0.22, (i - 3) * 0.2, 0.995);
    });
  },
  '06-blueprint-build'(s) {
    s.chordBed(0, 15, [110, 164.81, 220, 277.18, 329.63], 0.14);
    for (let i = 0; i < 20; i++) {
      const t = 0.4 + i * 0.68;
      s.foleySnap(t, 2400 + (i % 4) * 280, 0.03, 0.19, ((i % 3) - 1) * 0.3, 150 + i);
      if (i % 3 === 0) s.karplusPluck(t, [440, 554.37, 659.25, 880, 987.77, 1108.73, 1318.5][(i / 3) | 0], 1.1, 0.18, 0, 0.995);
    }
  },
  '07-split-flap-board'(s) {
    s.chordBed(0, 15, [98, 146.83, 196, 246.94], 0.11);
    [0.5, 4.4, 8.8].forEach((bt, bIdx) => {
      for (let k = 0; k < 26; k++) {
        s.foleySnap(bt + k * 0.044, 980 + (k % 7) * 120, 0.028, 0.24, ((k % 7) - 3) * 0.22, 220 + bIdx * 40 + k);
      }
      s.karplusPluck(bt + 1.2, [293.66, 369.99, 440][bIdx], 1.3, 0.2, 0, 0.994);
    });
  },
  '08-voxel'(s) {
    s.chordBed(0, 15, [130.81, 196, 261.63, 329.63, 392], 0.14);
    for (let i = 0; i < 24; i++) {
      const t = 0.5 + i * 0.52;
      const pent = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
      s.karplusPluck(t, pent[i % pent.length], 0.55, 0.19, ((i % 5) - 2) * 0.24, 0.992);
    }
    s.karplusPluck(12.2, 523.25, 2.3, 0.25, -0.15, 0.996);
    s.karplusPluck(12.35, 783.99, 2.3, 0.22, 0.15, 0.996);
  },
  '09-spotlight-stage'(s) {
    s.chordBed(0, 15, [123.47, 185, 246.94, 311.13, 369.99], 0.15);
    s.airSweep(0.25, 1.3, 0.22, 0, 310);
    [0.5, 3.8, 7.4, 11.0].forEach((t, i) => {
      s.foleySnap(t, 560, 0.065, 0.24, i % 2 ? 0.35 : -0.35, 330 + i);
      s.karplusPluck(t + 0.1, [246.94, 311.13, 369.99, 493.88][i], 1.6, 0.23, 0, 0.995);
    });
  },
  '10-exploded-view'(s) {
    s.chordBed(0, 15, [110, 164.81, 220, 277.18, 329.63], 0.15);
    [2.2, 5.2, 8.4, 11.2].forEach((t, i) => {
      s.airSweep(t, 0.95, 0.22, i % 2 ? 0.3 : -0.3, 410 + i);
      s.foleySnap(t + 0.3, 1950, 0.038, 0.22, 0, 420 + i);
      s.karplusPluck(t + 0.34, [220, 277.18, 329.63, 440][i], 1.4, 0.23, 0, 0.995);
    });
  },
};

const OUT_ROOT = '/Volumes/Panther/3D Style Atlas/Gemini 4 Carbon (High) Renders';
const arg = process.argv[2];
const keys = arg ? [arg] : Object.keys(TRACKS);

for (const id of keys) {
  const synth = createSynth();
  TRACKS[id](synth);
  const wav = path.join(OUT_ROOT, id, 'sfx.wav');
  saveStereoWav(wav, synth.L, synth.R);
  console.log('Synthesized Carbon WAV:', wav);
}
