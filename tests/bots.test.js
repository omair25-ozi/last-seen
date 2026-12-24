// Calibration: simulated players must land where a human of that level should.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from '../src/session.js';
import { LEVELS, LEVEL_IDS } from '../src/levels.js';
import { BOTS, botAt, playSession, proBotRun } from '../src/bots.js';
import { mean, DT } from './helpers.js';

const reports = (skill, n, level = 'normal') => Array.from({ length: n }, (_, i) => playSession(new Session({ seed: `bots-${i}`, level }), skill, `bots-${i}`).report);
const TARGET = { random: [0, 9.99], realFirstTimer: [28, 45], good: [55, 75], pro: [85, 95] }; // NORMAL, % of the best possible score; a MISS pays nothing since v3.5

test('bots separate: mean score over 200 seeded runs each, on every level', (t) => {
  const failed = [];
  const means = {};
  for (const level of LEVEL_IDS) {
    t.diagnostic(`${level.toUpperCase().padEnd(14)} | % of max, mean (min-max) | score | px off | ms off | baited | target`);
    for (const [name, [lo, hi]] of Object.entries(TARGET)) {
      const rs = reports(BOTS[name], 200, level);
      const p = rs.map((r) => r.percent);
      const m = mean(p);
      means[`${level} ${name}`] = m;
      const f = (k) => mean(rs.map((r) => r[k]).filter((v) => v !== null)).toFixed(k === 'baited' ? 2 : 0);
      t.diagnostic(`${name.padEnd(14)} | ${m.toFixed(1)} (${Math.round(Math.min(...p))}-${Math.round(Math.max(...p))}) | ${f('score')} | ${f('readPx')} | ${f('offBeat')} | ${f('baited')} | ${level !== 'normal' ? '-' : `${Math.round(lo)}-${Math.round(hi)}`}`);
      if (level === 'normal' && (m < lo || m > hi)) failed.push(`${name}: ${m}`);
    }
  }
  // The same player gets about the same score whatever level they pick.
  for (const level of ['easy', 'pro']) for (const name of Object.keys(TARGET)) {
    const gap = means[`${level} ${name}`] - means[`normal ${name}`];
    if (Math.abs(gap) > 3) failed.push(`${name} on ${level}: ${gap.toFixed(1)} from NORMAL`);
  }
  assert.deepEqual(failed, []);
});

test('before the multiplier the same bot scores EASY >= NORMAL >= PRO', () => {
  for (const name of ['realFirstTimer', 'good', 'pro']) {
    const m = LEVEL_IDS.map((level) => mean(reports(BOTS[name], 200, level).map((r) => r.score / LEVELS[level].mult)));
    assert.ok(m[0] >= m[1] && m[1] >= m[2], `${name}: ${m.map((v) => v.toFixed(0))}`);
  }
});

test('the score never drops as bot skill improves', (t) => {
  let last = -1;
  for (const skill of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
    const now = mean(reports(botAt(skill), 100).map((r) => r.score));
    t.diagnostic(`skill ${skill.toFixed(1)}: ${now.toFixed(0)}`);
    assert.ok(now >= last, `dropped at skill ${skill}`);
    last = now;
  }
});

test('a first-timer bites about 40% of the decoys', () => {
  const share = mean(reports(BOTS.realFirstTimer, 200).map((r) => r.baited)) / 2;
  assert.ok(share > 0.33 && share < 0.47, `${share}`);
});

test('PRO BOT really plays the same reads: repeatable, and it depends on the seed', () => {
  const a = proBotRun('x', 'normal');
  assert.deepEqual(a, proBotRun('x', 'normal'));
  assert.notDeepEqual(a, proBotRun('y', 'normal'));
  assert.deepEqual(a, { label: 'PRO BOT', score: a.score, timingMs: a.timingMs, readPx: a.readPx });
});

test('run length: first run with the demo at most 100 s, repeat run at most 90 s, even for someone who is always late', (t) => {
  const seconds = (level, demos, skill) => {
    let steps = 0;
    playSession(new Session({ seed: 'length', level, demos }), skill, 'length', { onStep: () => steps++ });
    return steps * DT;
  };
  for (const level of LEVEL_IDS) {
    const first = seconds(level, true, BOTS.realFirstTimer), again = seconds(level, false, BOTS.realFirstTimer);
    const never = new Session({ seed: 'length', level, demos: true });
    never.start();
    let slowest = 0;
    for (; never.active; slowest += DT) never.update(DT); // no shot at all: the longest it can take
    t.diagnostic(`${level}: first run ${first.toFixed(1)} s, again ${again.toFixed(1)} s, first run without a single shot ${slowest.toFixed(1)} s`);
    assert.ok(first <= 100 && again <= 90 && slowest <= 100 && slowest - (first - again) <= 90);
    if (level === 'normal') assert.ok(again >= 65, 'long enough to be worth the queue');
  }
});
