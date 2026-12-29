// Compone y sintetiza la salsa de la pista de Cali (música original, sin samples):
//   node tools/salsa-cali.mjs   (necesita ffmpeg) -> public/sonidos/cali_salsa.mp3
// Clave 2-3, campana, cáscara, congas, bajo en tumbao, montuno de piano y metales.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const RATE = 44100, BPM = 190, BEAT = 60 / BPM, BAR = BEAT * 4;
const BARS = 48;                                         // un minuto, en bucle
const total = Math.round(BARS * BAR * RATE);
const L = new Float32Array(total), R = new Float32Array(total);

let seed = 7;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;

// Suma una nota en el tiempo (compás, pulso). Lo que se sale del final vuelve al
// principio, para que el bucle no tenga costura.
function add(bar, beat, seconds, pan, fn) {
  const start = Math.round((bar * BAR + beat * BEAT) * RATE);
  const n = Math.round(seconds * RATE);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const v = fn(t) * Math.min(1, t / 0.003) * Math.min(1, (seconds - t) / 0.01);
    const k = (start + i) % total;
    L[k] += v * (1 - pan); R[k] += v * (1 + pan);
  }
}
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const sin = (f, t) => Math.sin(2 * Math.PI * f * t);

// ---------- Percusión ----------
const clave = (bar, beat) => add(bar, beat, 0.09, 0.25, (t) => 0.22 * sin(2350, t) * Math.exp(-t * 55));
const bell = (bar, beat, open) => add(bar, beat, 0.22, -0.3, (t) =>
  (open ? 0.1 : 0.06) * (sin(540, t) + sin(805, t) + 0.5 * sin(1620, t)) * Math.exp(-t * (open ? 16 : 34)));
const shell = (bar, beat, v) => add(bar, beat, 0.05, 0.45, (t) => v * (noise() * 0.6 + sin(3100, t)) * Math.exp(-t * 90));
const conga = (bar, beat, f, v, decay) => add(bar, beat, 0.3, -0.15, (t) =>
  v * sin(f * (1 + 0.25 * Math.exp(-t * 40)), t) * Math.exp(-t * decay) + v * 0.35 * noise() * Math.exp(-t * 120));
const shaker = (bar, beat, v) => {
  let last = 0;
  add(bar, beat, 0.06, -0.5, (t) => { const n = noise(), h = n - last; last = n; return v * h * Math.exp(-t * 60); });
};
const kick = (bar, beat) => add(bar, beat, 0.16, 0, (t) => 0.3 * sin(55 + 70 * Math.exp(-t * 35), t) * Math.exp(-t * 18));

// ---------- Instrumentos ----------
const bass = (bar, beat, midi, beats) => add(bar, beat, beats * BEAT, 0, (t) => {
  const f = hz(midi);
  return 0.26 * (sin(f, t) + 0.35 * sin(2 * f, t) + 0.1 * sin(3 * f, t)) * Math.exp(-t * 2.6);
});
const piano = (bar, beat, midi) => add(bar, beat, 0.3, 0.2, (t) => {
  const f = hz(midi);
  let v = 0;
  for (let h = 1; h <= 6; h++) v += sin(f * h * (1 + 0.0004 * h), t) / h ** 1.3 * Math.exp(-t * h * 2.2);
  return 0.075 * v * Math.exp(-t * 5);
});
const brass = (bar, beat, midi, beats, pan) => add(bar, beat, beats * BEAT * 0.92, pan, (t) => {
  const f = hz(midi) * (1 + 0.004 * sin(5.5, t) * Math.min(1, t * 4));
  const bright = 1 + 5 * Math.min(1, t * 25) * (0.6 + 0.4 * Math.exp(-t * 6));
  let v = 0;
  for (let h = 1; h <= 8; h++) v += sin(f * h, t) / h * Math.min(1, Math.max(0, bright - h + 1));
  return 0.06 * v * Math.min(1, t / 0.02);
});

// ---------- Armonía: Am - Dm - E7 - Dm ----------
const CHORDS = [
  { root: 45, notes: [69, 72, 76] },   // Am
  { root: 38, notes: [69, 74, 77] },   // Dm
  { root: 40, notes: [68, 71, 74] },   // E7
  { root: 38, notes: [69, 74, 77] },   // Dm
];

// Melodías de metales: [pulso dentro de 2 compases, nota, duración]
const MAMBO = [
  [[0, 76, 1], [1.5, 76, 0.5], [2, 81, 1], [3.5, 79, 1], [4.5, 77, 0.5], [5, 76, 0.5], [5.5, 74, 1.5]],
  [[0.5, 76, 0.5], [1, 80, 0.5], [1.5, 83, 1.5], [3.5, 81, 0.5], [4, 80, 1], [5.5, 77, 0.5], [6, 76, 1.5]],
  [[0, 81, 0.5], [0.5, 84, 0.5], [1.5, 83, 0.5], [2, 81, 1], [3.5, 76, 1], [5, 74, 0.5], [5.5, 77, 0.5], [6.5, 81, 1]],
  [[0.5, 80, 0.5], [1.5, 80, 0.5], [2.5, 83, 1], [4, 86, 1], [5.5, 83, 0.5], [6, 81, 2]],
];

for (let bar = 0; bar < BARS; bar++) {
  const two = bar % 2 === 0;                             // lado "2" de la clave
  const section = Math.floor(bar / 8);                   // 0 montuno, 1-2 mambo...
  const chord = CHORDS[bar % 4], next = CHORDS[(bar + 1) % 4];

  for (const b of two ? [1, 2] : [0, 1.5, 3]) clave(bar, b);
  for (let b = 0; b < 4; b++) bell(bar, b, b % 2 === 0);
  bell(bar, 1.5, false); bell(bar, 3.5, false);
  for (const b of [0, 1, 1.5, 2.5, 3, 3.5]) shell(bar, b, 0.045);
  for (let b = 0; b < 4; b += 0.5) shaker(bar, b, b % 1 ? 0.1 : 0.05);
  conga(bar, 1, 330, 0.14, 40);                          // tapado en el 2
  conga(bar, 3, 196, 0.24, 12); conga(bar, 3.5, 196, 0.22, 12);
  for (const b of [0, 0.5, 2, 2.5]) conga(bar, b, 260, 0.05, 45);
  kick(bar, 3);

  // tumbao: el "y" del 2 y el 4, que ya anuncia el acorde siguiente
  bass(bar, 1.5, chord.root + 7, 1.5);
  bass(bar, 3, next.root, 2);

  // montuno en octavas, sincopado
  const [a, b, c] = chord.notes;
  const line = two
    ? [[0, a], [0.5, c], [1.5, b], [2.5, a + 12], [3.5, c]]
    : [[0.5, b], [1.5, c], [2, a], [2.5, b], [3.5, next.notes[1]]];
  for (const [beat, midi] of line) { piano(bar, beat, midi); piano(bar, beat, midi - 12); }

  // metales: entran en la segunda sección y descansan cada cuarta
  if (section % 4 !== 0 && bar % 2 === 0) {
    const phrase = MAMBO[(bar / 2) % 4];
    for (const [beat, midi, beats] of phrase) {
      const at = bar + Math.floor(beat / 4);
      brass(at, beat % 4, midi, beats, -0.25);
      if (section >= 3) brass(at, beat % 4, midi - (section === 5 ? 12 : 5), beats, 0.3);
    }
  }
  // corte de timbal antes de cada sección
  if (bar % 8 === 7) for (let k = 0; k < 8; k++) conga(bar, 2 + k * 0.25, 360 + k * 18, 0.1 + k * 0.012, 30);
}

// ---------- Exportar ----------
let peak = 0;
for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const gain = 0.89 / peak;                                // pico a -1 dB
const pcm = Buffer.alloc(total * 4);
for (let i = 0; i < total; i++) {
  pcm.writeInt16LE(Math.round(L[i] * gain * 32767), i * 4);
  pcm.writeInt16LE(Math.round(R[i] * gain * 32767), i * 4 + 2);
}
const raw = path.join(os.tmpdir(), `salsa-${process.pid}.pcm`);
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public/sonidos/cali_salsa.mp3");
fs.writeFileSync(raw, pcm);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "s16le", "-ar", String(RATE), "-ac", "2", "-i", raw, "-b:a", "128k", out]);
fs.rmSync(raw);
console.log(`${out} (${(total / RATE).toFixed(1)} s)`);
