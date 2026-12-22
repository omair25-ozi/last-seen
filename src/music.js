// An original synthwave loop, written as data and played by the synth in audio.js. 110 BPM, 4 bars.
export const BPM = 110;
export const STEP = 60 / BPM / 4;         // one sixteenth note, in seconds
export const STEPS = 64;

const A = 55;                             // A1
const hz = (semi) => A * Math.pow(2, semi / 12);
// Am - F - C - G, as semitones above A1: [bass, pad notes]
const BARS = [
  { bass: 0, pad: [24, 27, 31] },
  { bass: -4, pad: [20, 24, 27] },
  { bass: 3, pad: [22, 27, 31] },
  { bass: -2, pad: [22, 26, 29] },
];
const BASS = [0, null, 0, 0, null, 0, 12, null, 0, null, 0, 0, null, 12, 7, null];
const LEAD = [ // sparse hook over bars 3 and 4
  39, null, null, 36, null, null, 34, null, 36, null, null, null, 31, null, null, null,
  34, null, null, 31, null, null, 29, null, 31, null, 34, null, null, null, null, null,
];

// Plays one sixteenth at time t. full: title screen (everything); otherwise bass, drums and pad only.
export function playStep(synth, step, t, full) {
  const bar = BARS[Math.floor(step / 16) % 4];
  const s = step % 16;
  if (s === 0) for (const n of bar.pad) synth.pad(hz(n), t, STEP * 16);
  if (BASS[s] !== null) synth.bass(hz(bar.bass + BASS[s]), t, STEP * 1.6);
  if (s % 4 === 0) synth.kick(t);
  if (s % 8 === 4) synth.snare(t);
  synth.hat(t, s % 4 === 2 ? 1 : 0.4, s % 4 === 2 ? 0.09 : 0.03);
  if (full && step >= 32 && LEAD[step - 32] !== null) synth.lead(hz(LEAD[step - 32]), t, STEP * 2.4);
}
