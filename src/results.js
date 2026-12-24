// Turns a finished run into the result card: SCORE, TIMING, READ and one title with its reason.
import { LEVELS } from './levels.js';
import { maxScore, DECOYS, PER_WAVE } from './smoke.js';

export const TITLES = {
  trigger: 'TRIGGER HAPPY', cold: 'COLD FEET', reader: 'SMOKE READER', metronome: 'METRONOME',
  bloomer: 'LATE BLOOMER', patient: 'PATIENT', chaser: 'GHOST CHASER',
};

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const round = (v) => (v === null ? null : Math.round(v) || 0); // never -0
export const num = (n) => Math.round(n).toLocaleString('en-US');

const WORDS = [[35, 'DEADEYE'], [60, 'SHARP'], [100, 'CLOSE'], [160, 'FOGGY'], [Infinity, 'LOST']];
export const readWord = (px) => (px === null ? 'NO READS' : WORDS.find(([max]) => px < max)[1]);
export const beatWord = (ms) => (ms === null ? '' : ms < 0 ? 'early' : ms > 0 ? 'late' : 'on the beat');
export const timingText = (ms) => (ms === null ? '-' : `${Math.abs(ms)} ms${ms ? ` ${beatWord(ms)}` : ''}`);
export const readText = (px) => (px === null ? '-' : `${readWord(px)} ${px} px`);

// First rule that fits wins. s: the numbers from runReport().
const RULES = [
  ['trigger', (s) => s.early + s.baited >= Math.ceil(s.reads.length / 3), (s) => `${s.early + s.baited} of ${s.reads.length} shots came before NOW`],
  ['cold', (s) => s.late >= Math.ceil(s.reads.length / 3), (s) => `${s.late} of ${s.reads.length} reads ended without a shot`],
  ['reader', (s) => s.onTime >= Math.ceil(s.reads.length * 7 / 9) && s.readPx <= 45, (s) => `Only ${s.readPx} px off on average`],
  ['metronome', (s) => s.onTime >= Math.ceil(s.reads.length * 7 / 9) && s.offBeat <= 65, (s) => `Shots only ${s.offBeat} ms away from the beat`],
  ['bloomer', (s) => s.waves[0] <= 2000 && s.waves[2] >= 1500 && s.waves[2] >= s.waves[0] + 200 && s.wavePoints[2] > s.wavePoints[0],
    (s) => `Wave 1: ${num(s.wavePoints[0])} points. Wave 3: ${num(s.wavePoints[2])}`],
  ['patient', (s) => s.waveOnTime[2] === s.readsPerWave, (s) => `${s.decoys} decoy${s.decoys === 1 ? '' : 's'}, 0 bites`],
  ['chaser', () => true, (s) => (s.bestPx === null ? '0 shots on time. They got away' : `Closest read: ${s.bestPx} px`)],
];

export function titleFor(stats) {
  const [id, , why] = RULES.find(([, fits]) => fits(stats));
  return { title: id, reason: why(stats) };
}

export function runReport(records, points, level = 'normal') {
  const count = (band) => records.filter((r) => r.band === band).length;
  const hit = records.filter((r) => r.error !== null);
  const shots = records.filter((r) => r.offMs !== null);
  const wave = (n) => records.filter((r) => r.wave === n);
  const readsPerWave = records.length / 3;
  const hasReadDetails = records.some((r) => r.read);
  const stats = {
    level,
    score: points,
    percent: (100 * points) / maxScore(records.length),
    timingMs: round(mean(shots.map((r) => r.offMs))),          // signed: minus = early; every shot counts
    offBeat: round(mean(shots.map((r) => Math.abs(r.offMs)))), // the same without the sign
    readPx: round(mean(hit.map((r) => r.error))),              // shots on time only: the others have no place to compare
    bestPx: hit.length ? Math.round(Math.min(...hit.map((r) => r.error))) : null,
    onTime: hit.length,
    early: count('early'),
    baited: count('bait'),
    late: count('late'),
    headshots: count('head'),
    bestStreak: Math.max(0, ...records.map((r) => r.streak)),
    waves: [1, 2, 3].map((n) => wave(n).reduce((a, r) => a + r.base, 0)),
    wavePoints: [1, 2, 3].map((n) => wave(n).reduce((a, r) => a + r.points, 0)), // as the player saw them, with streaks and the double cloud
    waveOnTime: [1, 2, 3].map((n) => wave(n).filter((r) => r.error !== null).length),
    readsPerWave,
    decoys: hasReadDetails
      ? records.filter((r) => r.read && r.read.decoy).length
      : Math.round(readsPerWave * DECOYS / PER_WAVE),
    levelName: LEVELS[level].name,
    reads: records,
  };
  return { ...stats, ...titleFor(stats) };
}
