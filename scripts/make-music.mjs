import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const OUT = path.join(process.cwd(), "public", "music");
const DATA = path.join(process.cwd(), "src", "data");
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(DATA, { recursive: true });

const SR = 44100;
const TRACKS = [
  {
    id: "neon-rain",
    title: "Neon Rain",
    bpm: 72,
    bars: 8,
    progression: [
      [57, 60, 64, 67],
      [53, 57, 60, 64],
      [48, 52, 55, 59],
      [55, 59, 62, 64],
    ],
    mood: "Rainy lo-fi",
    cutoff: 1800,
  },
  {
    id: "2am-skyline",
    title: "2AM Skyline",
    bpm: 84,
    bars: 8,
    progression: [
      [50, 53, 57, 60],
      [46, 50, 53, 57],
      [43, 46, 50, 53],
      [45, 49, 52, 55],
    ],
    mood: "Night drive",
    cutoff: 2400,
  },
  {
    id: "velvet-static",
    title: "Velvet Static",
    bpm: 66,
    bars: 8,
    progression: [
      [53, 57, 60, 64],
      [52, 55, 59, 62],
      [50, 53, 57, 60],
      [48, 52, 55, 59],
    ],
    mood: "Slow burn",
    cutoff: 1400,
  },
  {
    id: "last-train-home",
    title: "Last Train Home",
    bpm: 78,
    bars: 8,
    progression: [
      [48, 52, 55, 59],
      [45, 48, 52, 55],
      [41, 45, 48, 52],
      [43, 47, 50, 55],
    ],
    mood: "Warm keys",
    cutoff: 2100,
  },
  {
    id: "arcade-ghosts",
    title: "Arcade Ghosts",
    bpm: 92,
    bars: 8,
    progression: [
      [52, 55, 59, 62],
      [48, 52, 55, 59],
      [43, 47, 50, 55],
      [45, 50, 54, 57],
    ],
    mood: "Arcade dusk",
    cutoff: 3000,
  },
];

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const seedRand = (seed) => {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};

function synth(track, index) {
  const beat = 60 / track.bpm;
  const bar = beat * 4;
  const total = track.bars * bar;
  const length = Math.ceil(total * SR);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const rand = seedRand(1234 + index * 77);

  const add = (t, freq, amp, pan = 0, type = "sine", decay = 0.3, attack = 0.01) => {
    const start = Math.floor(t * SR);
    const dur = Math.floor(decay * SR);
    for (let i = 0; i < dur; i++) {
      const idx = start + i;
      if (idx < 0 || idx >= length) break;
      const env = Math.min(1, i / (attack * SR)) * Math.exp(-i / (dur * 0.45));
      const phase = (2 * Math.PI * freq * i) / SR;
      let wave = Math.sin(phase);
      if (type === "triangle") wave = (2 / Math.PI) * Math.asin(Math.sin(phase));
      if (type === "saw") wave = 2 * ((freq * i) / SR - Math.floor(0.5 + (freq * i) / SR));
      const sample = wave * amp * env;
      left[idx] += sample * (1 - Math.max(0, pan));
      right[idx] += sample * (1 + Math.min(0, pan));
    }
  };

  const addNoise = (t, amp, decay, pan = 0, tone = 0.5) => {
    const start = Math.floor(t * SR);
    const dur = Math.floor(decay * SR);
    let last = 0;
    for (let i = 0; i < dur; i++) {
      const idx = start + i;
      if (idx < 0 || idx >= length) break;
      const white = rand() * 2 - 1;
      last = last * tone + white * (1 - tone);
      const env = Math.exp(-i / (dur * 0.35));
      const s = last * amp * env;
      left[idx] += s * (1 - Math.max(0, pan));
      right[idx] += s * (1 + Math.min(0, pan));
    }
  };

  const addKick = (t) => {
    const start = Math.floor(t * SR);
    const dur = Math.floor(0.22 * SR);
    for (let i = 0; i < dur; i++) {
      const idx = start + i;
      if (idx >= length) break;
      const env = Math.exp(-i / (dur * 0.25));
      const f = 110 * Math.exp(-i / (SR * 0.05)) + 42;
      const s = Math.sin((2 * Math.PI * f * i) / SR) * 0.28 * env;
      left[idx] += s;
      right[idx] += s;
    }
  };

  for (let b = 0; b < track.bars; b++) {
    const chord = track.progression[b % track.progression.length];
    const t0 = b * bar;

    // pad
    chord.forEach((note, n) => {
      add(t0, midi(note), 0.052, (n - 1.5) * 0.25, "sine", bar * 0.98, 0.6);
      add(t0, midi(note + 12), 0.018, (n - 1.5) * 0.2, "triangle", bar * 0.9, 0.8);
    });

    // bass
    add(t0, midi(chord[0] - 24), 0.14, 0, "sine", beat * 1.8, 0.02);
    add(t0 + beat * 2, midi(chord[0] - 24), 0.1, 0, "sine", beat * 1.4, 0.02);

    // arpeggio
    for (let step = 0; step < 8; step++) {
      const note = chord[(step + b) % chord.length] + (step % 3 === 0 ? 12 : 0);
      const pan = step % 2 === 0 ? -0.35 : 0.35;
      add(t0 + step * beat * 0.5, midi(note + 12), 0.035, pan, "triangle", beat * 0.9, 0.005);
    }

    // drums
    for (let k = 0; k < 4; k++) addKick(t0 + k * beat);
    addNoise(t0 + beat * 1, 0.05, 0.16, -0.1, 0.2);
    addNoise(t0 + beat * 3, 0.055, 0.18, 0.1, 0.2);
    for (let h = 0; h < 8; h++) addNoise(t0 + h * beat * 0.5 + beat * 0.25, 0.012, 0.05, 0.3, 0.7);
  }

  // vinyl air
  for (let i = 0; i < length; i += 1) {
    if (i % 3 === 0) {
      const n = (rand() * 2 - 1) * 0.0035;
      left[i] += n;
      right[i] += n;
    }
  }

  // gentle limiter
  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const gain = peak > 0.9 ? 0.9 / peak : 1;

  const buffer = Buffer.alloc(44 + length * 4);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + length * 4, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(SR, 24);
  buffer.writeUInt32LE(SR * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(length * 4, 40);
  for (let i = 0; i < length; i++) {
    const l = Math.max(-1, Math.min(1, left[i] * gain));
    const r = Math.max(-1, Math.min(1, right[i] * gain));
    buffer.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    buffer.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
  }
  return { buffer, duration: total };
}

const manifest = [];

TRACKS.forEach((track, index) => {
  const { buffer, duration } = synth(track, index);
  const wav = path.join(OUT, `${track.id}.wav`);
  const mp3 = path.join(OUT, `${track.id}.mp3`);
  fs.writeFileSync(wav, buffer);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "160k", mp3]);
  fs.unlinkSync(wav);
  manifest.push({
    id: track.id,
    title: track.title,
    artist: "Miraveil Studio",
    src: `/music/${track.id}.mp3`,
    duration: Math.round(duration),
    bpm: track.bpm,
    mood: track.mood,
    license: "Original composition generated for Miraveil",
  });
  console.log(`Rendered ${track.title} (${Math.round(duration)}s)`);
});

fs.writeFileSync(path.join(DATA, "music.json"), JSON.stringify(manifest, null, 2));
console.log("Wrote src/data/music.json");
