// The card: TIMING, READ, SCORE and the title with its reason.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runReport, titleFor, readWord, timingText, readText, TITLES } from '../src/results.js';
import { Session } from '../src/session.js';
import { BOTS, playSession } from '../src/bots.js';

// Nine records from a short text: a number = px off, E early, B baited, L late.
const run = (text, offMs = 20) => text.split(' ').map((v, i) => {
  const error = Number.isNaN(Number(v)) ? null : Number(v);
  const band = { E: 'early', B: 'bait', L: 'late' }[v] || (error < 30 ? 'head' : error < 60 ? 'hit' : error < 120 ? 'close' : 'miss');
  const ms = band === 'late' ? null : error === null ? -900 : offMs;
  return { band, error, offMs: ms, base: error === null ? 0 : Math.max(0, 1000 - 4 * error), points: error === null ? 0 : Math.max(0, 1000 - 4 * error), streak: 0, wave: Math.floor(i / 3) + 1 };
});
const report = (text, offMs) => runReport(run(text, offMs), 1234);

test('TIMING is the signed average over every shot, READ the average over the shots on time', () => {
  const r = runReport([...run('10 20'), { ...run('30')[0], offMs: -100 }, ...run('L E')], 5);
  assert.deepEqual([r.timingMs, r.offBeat, r.readPx, r.bestPx, r.onTime, r.early, r.late, r.baited], [Math.round((20 + 20 - 100 - 900) / 4), 260, 20, 10, 3, 1, 1, 0]);
  const none = report('L L L L L L L L L');
  assert.deepEqual([none.timingMs, none.readPx, none.bestPx, none.title], [null, null, null, 'cold']);
});

test('numbers as words', () => {
  assert.deepEqual([-38, 38, 0, null].map(timingText), ['38 ms early', '38 ms late', '0 ms', '-']);
  assert.deepEqual([41, null].map(readText), ['SHARP 41 px', '-']);
  assert.deepEqual([0, 34, 35, 60, 100, 160, 900].map(readWord), ['DEADEYE', 'DEADEYE', 'SHARP', 'CLOSE', 'FOGGY', 'LOST', 'LOST']);
});

test('each title has its rule, and its reason quotes the numbers of the player', () => {
  const cases = [
    ['trigger', '40 E 40 E 40 40 B 40 40', 20, '3 of 9 shots came before NOW'],
    ['cold', '40 L 40 L 40 40 L 40 40', 20, '3 of 9 reads ended without a shot'],
    ['reader', '41 41 41 41 41 41 41 41 41', 200, 'Only 41 px off on average'],
    ['metronome', '80 80 80 80 80 80 80 80 80', -38, 'Shots only 38 ms away from the beat'],
    ['bloomer', '150 150 150 90 90 90 60 60 60', 200, 'Wave 1: 1,200 points. Wave 3: 2,280'],
    ['patient', '80 80 80 80 80 80 80 80 80', 200, '2 decoys, 0 bites'],
    ['chaser', '80 80 80 80 80 23 B 80 80', 200, 'Closest read: 23 px'],
  ];
  assert.deepEqual(cases.map(([id]) => id), Object.keys(TITLES));
  for (const [id, text, ms, reason] of cases) {
    const r = report(text, ms);
    assert.deepEqual([r.title, r.reason], [id, reason]);
  }
  const six = runReport(run('80 80 80 80 80 80', 200).map((r, i) => ({ ...r, wave: Math.floor(i / 2) + 1 })), 1234);
  assert.equal(six.reason, '1 decoy, 0 bites', 'a quick run has only one decoy');
  const shown = runReport(run('150 150 150 90 90 90 60 60 60', 200).map((r, i) => ({ ...r, points: i === 8 ? r.points * 2 : r.points })), 1234);
  assert.equal(shown.reason, 'Wave 1: 1,200 points. Wave 3: 3,040', 'the points of the player, the double cloud included');
  assert.notEqual(report('80 80 80 80 80 80 B 80 80', 200).title, 'patient', 'one bite and you were not patient');
});

test('every real run gets exactly one title, and all seven turn up', () => {
  const seen = new Set();
  for (const [name, skill] of Object.entries(BOTS)) for (let i = 0; i < 150; i++) {
    const { report: r } = playSession(new Session({ seed: `t${i}` }), skill, `t${i}`, { dt: 1 / 30 });
    assert.ok(TITLES[r.title] && r.reason && !/null|NaN|undefined/.test(r.reason), `${name}: ${r.reason}`);
    assert.deepEqual(titleFor(r), { title: r.title, reason: r.reason });
    seen.add(r.title);
  }
  seen.add('cold');                       // bots always shoot
  assert.deepEqual([...seen].sort(), Object.keys(TITLES).sort());
});
