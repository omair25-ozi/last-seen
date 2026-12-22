// Calibration: simulated players must land where a human of that level should.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from '../src/session.js';
import { LEVEL_IDS } from '../src/levels.js';
import { BOTS, botAt, playSession } from '../src/bots.js';
import { mean, DT } from './helpers.js';

const reports = (skill, n, level = 'normal') => Array.from({ length: n }, (_, i) => playSession(new Session({ seed: `bots-${i}`, level }), skill, `bots-${i}`).report);
const TARGET = { random: [0, 14.99], realFirstTimer: [40, 55], good: [62, 78], pro: [86, 96] }; // NORMAL

test('bots separate: mean OVR over 200 seeded sessions each, on every level', (t) => {
  const failed = [];
  const means = {};
  for (const level of LEVEL_IDS) {
    t.diagnostic(`${level.toUpperCase().padEnd(14)} | OVR mean (min-max) | AIM  | SENSE | DISC | target`);
    for (const [name, [lo, hi]] of Object.entries(TARGET)) {
      const rs = reports(BOTS[name], 200, level);
      const o = rs.map((r) => r.ovr);
      const m = mean(o);
      means[`${level} ${name}`] = m;
      const f = (k) => mean(rs.map((r) => r.ratings[k])).toFixed(1);
      const want = level !== 'normal' ? '-' : name === 'random' ? '< 15' : `${lo}-${hi}`;
      t.diagnostic(`${name.padEnd(14)} | ${m.toFixed(1)} (${Math.min(...o)}-${Math.max(...o)}) | ${f('aim')} | ${f('sense')} | ${f('discipline')} | ${want}`);
      if (level === 'normal' && (m < lo || m > hi)) failed.push(`${name}: ${m}`);
    }
  }
  // The same player gets about the same OVR whatever level they pick.
  for (const level of ['easy', 'pro']) for (const name of Object.keys(TARGET)) {
    const gap = means[`${level} ${name}`] - means[`normal ${name}`];
    if (Math.abs(gap) > 3) failed.push(`${name} on ${level}: ${gap.toFixed(1)} from NORMAL`);
  }
  assert.deepEqual(failed, []);
});

test('the same bot scores EASY >= NORMAL >= PRO before the level curves', () => {
  for (const name of ['realFirstTimer', 'good', 'pro']) {
    const m = LEVEL_IDS.map((level) => mean(reports(BOTS[name], 200, level).map((r) => (r.raw.aim + r.raw.sense + r.raw.discipline) / 3)));
    assert.ok(m[0] >= m[1] && m[1] >= m[2], `${name}: ${m.map((v) => v.toFixed(1))}`);
  }
});

test('ratings are integers 0-99 and never drop as bot skill improves', (t) => {
  let last = { aim: -1, sense: -1, discipline: -1, ovr: -1 };
  for (const skill of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
    const rs = reports(botAt(skill), 100);
    for (const r of rs) for (const v of [...Object.values(r.ratings), r.ovr]) assert.ok(Number.isInteger(v) && v >= 0 && v <= 99);
    const now = { ovr: mean(rs.map((r) => r.ovr)) };
    for (const k of ['aim', 'sense', 'discipline']) now[k] = mean(rs.map((r) => r.ratings[k]));
    for (const k of Object.keys(now)) assert.ok(now[k] >= last[k], `${k} dropped at skill ${skill}: ${last[k]} -> ${now[k]}`);
    t.diagnostic(`skill ${skill.toFixed(1)}: OVR ${now.ovr.toFixed(1)}`);
    last = now;
  }
});

test('a first run with all three demos stays under 2 min 30 s', (t) => {
  for (const level of LEVEL_IDS) {
    let steps = 0;
    playSession(new Session({ seed: 'length', level, demos: true }), BOTS.realFirstTimer, 'length', { onStep: () => steps++ });
    t.diagnostic(`${level}: ${(steps * DT).toFixed(1)} s`);
    assert.ok(steps * DT < 150);
  }
});
