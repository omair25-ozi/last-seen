// Calibration: simulated players must land where a human of that level should.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from '../src/session.js';
import { BOTS, botAt, playSession } from '../src/bots.js';
import { mean } from './helpers.js';

const reports = (skill, n) => Array.from({ length: n }, (_, i) => playSession(new Session({ seed: `bots-${i}` }), skill, `bots-${i}`).report);

test('bots separate: mean OVR over 200 seeded sessions each', (t) => {
  const want = { random: [0, 14.99], firstTimer: [40, 58], good: [62, 78], pro: [86, 96] };
  t.diagnostic('player      | OVR mean (min-max) | AIM  | SENSE | DISC | target');
  const failed = [];
  for (const [name, [lo, hi]] of Object.entries(want)) {
    const rs = reports(BOTS[name], 200);
    const o = rs.map((r) => r.ovr);
    const m = mean(o);
    const f = (k) => mean(rs.map((r) => r.ratings[k])).toFixed(1);
    t.diagnostic(`${name.padEnd(11)} | ${m.toFixed(1)} (${Math.min(...o)}-${Math.max(...o)}) | ${f('aim')} | ${f('sense')} | ${f('discipline')} | ${name === 'random' ? '< 15' : `${lo}-${hi}`}`);
    if (m < lo || m > hi) failed.push(`${name}: ${m}`);
  }
  assert.deepEqual(failed, []);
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
