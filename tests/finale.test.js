// v3.5: CLOUD 9 pays double, quick runs have their own boards, and there is always a name to beat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SmokeDrill, generateReads, maxScore, FINAL_MULT, READS } from '../src/smoke.js';
import { Session } from '../src/session.js';
import { BOTS, playSession } from '../src/bots.js';
import { App } from '../src/app.js';
import { createLeaderboard, createDayStats, createMemoryStorage, pruneEntries, topN, MAX_SCORES } from '../src/leaderboard.js';
import { withLive } from '../src/board.js';
import { cardCall, chaseText, miniRows, listRows } from '../src/ui.js';
import { REPLAY_TIME } from '../src/config.js';

test('CLOUD 9: exactly the last read of a run pays double, in full and in quick runs', () => {
  for (const n of [9, 6]) for (let i = 0; i < 40; i++) {
    assert.deepEqual(generateReads(`f${i}`, undefined, n).map((r) => r.final), Array.from({ length: n }, (_, k) => k === n - 1));
  }
  for (const n of [9, 6]) {
    const { report } = playSession(new Session({ seed: 'nine', readCount: n }), BOTS.good, 'nine');
    const last = report.reads.at(-1), first = report.reads[0];
    assert.equal(first.points, Math.round(first.base * first.mult));
    assert.equal(last.points, Math.round(last.base * last.mult * FINAL_MULT));
  }
  assert.deepEqual([maxScore(9), maxScore(6)], [13000, 8400]);
});

test('attract footage never shows a card and still shows a decoy', () => {
  for (let i = 0; i < 6; i++) {
    const s = new Session({ seed: `demo-${i}`, short: true });
    assert.equal(s.drill.reads.length, 3);
    assert.ok(s.drill.reads[2].decoy);
    playSession(s, BOTS.good, 'x', { onStep: (x) => assert.notEqual(x.drill.phase, 'wave') });
  }
  assert.equal(new SmokeDrill({ seed: 'a' }).reads.length, READS);
});

test('quick runs and full runs have separate boards, ranks and best lists', () => {
  const st = createMemoryStorage();
  const lb = createLeaderboard(st), days = createDayStats(st);
  const add = (initials, score, reads, t) => lb.add({ initials, score, title: 'reader', reads, seed: 'd', t });
  add('FUL', 9000, 9, 1);
  add('QCK', 5000, 6, 2);
  assert.deepEqual(lb.top({ seed: 'd' }).map((e) => e.i), ['FUL']);
  assert.deepEqual(lb.top({ seed: 'd', reads: 6 }).map((e) => e.i), ['QCK']);
  assert.equal(days.addSaved('d', 'normal', 9000, 1, 9).position, 1);
  assert.deepEqual(days.addSaved('d', 'normal', 5000, 2, 6), { position: 1, total: 1 });
  assert.equal(days.get('d').saved, 2);
  const many = [];
  for (let i = 0; i < 900; i++) many.push({ i: 'AAA', s: i, t: i, seed: `day-${i % 5}`, l: ['easy', 'normal', 'pro'][i % 3], ...(i % 2 ? { n: 6 } : {}) });
  const kept = pruneEntries(many);
  assert.equal(kept.length, MAX_SCORES);
  for (const reads of [9, 6]) for (const level of ['easy', 'normal', 'pro']) assert.equal(topN(kept, { seed: 'day-4', level, reads }).length, 10, `${level} ${reads}`);
});

test('the name to beat climbs with the score; a tie is not enough; unnamed runs do not count', () => {
  const storage = createMemoryStorage();
  const app = new App({ seed: 'ladder', storage });
  const add = (initials, score, t, more = {}) => app.leaderboard.add({ initials, score, title: 'reader', seed: 'ladder', t, ...more });
  add('TOP', 9000, 1); add('MID', 6000, 2); add('LOW', 3000, 3); add('', 7000, 4, { anonymous: true }); add('QCK', 100, 5, { reads: 6 });
  app.boot();
  app.startGame({ again: true });
  assert.deepEqual([0, 3000, 3001, 6500, 9000].map((p) => app.rival(p)?.i), ['LOW', 'LOW', 'MID', 'TOP', 'TOP']);
  assert.equal(app.rival(9001), null);
});

test('second screen: the run being played climbs the list as one more row', () => {
  const rows = [{ id: 'a', i: 'AAA', s: 900 }, { id: 'b', i: 'BBB', s: 500 }];
  const live = { mode: 'play', level: 'normal', reads: 9, seed: 'd', points: 500, t: 1000 };
  const at = (patch, now = 2000) => withLive(rows, { ...live, ...patch }, now, { day: 'd' }).map((e) => e.i);
  assert.deepEqual(at({}), ['AAA', 'BBB', 'NOW'], 'a tie stays behind');
  assert.deepEqual(at({ points: 501 }), ['AAA', 'NOW', 'BBB']);
  for (const patch of [{ points: 0 }, { mode: 'card', done: true }, { mode: 'attract' }, { level: 'pro' }, { reads: 6 }, { seed: 'other' }]) assert.deepEqual(at(patch), ['AAA', 'BBB'], JSON.stringify(patch));
  assert.deepEqual(at({ mode: 'card' }), ['AAA', 'BBB', 'NOW'], 'it keeps its place until the name is saved');
  assert.match(listRows(withLive(rows, { ...live, mode: 'card', shown: true }, 2000, { day: 'd' }), 10), /TYPING NAME/);
  assert.deepEqual(at({}, 90000), ['AAA', 'BBB'], 'old news');
  const full = Array.from({ length: 10 }, (_, i) => ({ id: `${i}`, i: 'AAA', s: 1000 - i }));
  assert.equal(withLive(full, { ...live, points: 2000 }, 2000, { day: 'd' }).length, 10);
  assert.match(listRows(withLive(rows, live, 2000, { day: 'd' }), 10), /live-row.*NOW.*PLAYING/);
});

test('card: the replay calls out every read and its running total ends at the score', () => {
  const { report } = playSession(new Session({ seed: 'call' }), BOTS.good, 'call');
  const step = REPLAY_TIME / report.reads.length;
  let sum = 0, last = -1;
  report.reads.forEach((r, i) => {
    sum += r.points;
    const c = cardCall(report.reads, (i + 0.99) * step);
    assert.deepEqual([c.i, c.score, c.band], [i, sum, r.band]);
    assert.ok(c.text.startsWith(r.label));
    assert.equal(c.text.includes('+'), r.points > 0);
  });
  for (let t = 0; t < REPLAY_TIME + 1; t += 0.02) { const { score } = cardCall(report.reads, t); assert.ok(score >= last); last = score; }
  assert.equal(last, report.score);
});

test('leaderboard: how much was missing to the next name', () => {
  const rows = [{ i: 'AAA', s: 900 }, { i: 'BBB', s: 500 }, { i: '---', s: 510, anonymous: true }];
  assert.equal(chaseText(rows, 499), '2 MORE BEATS BBB');
  assert.equal(chaseText(rows, 500), '1 MORE BEATS BBB');
  assert.equal(chaseText(rows, 501), '400 MORE BEATS AAA');
  assert.equal(chaseText(rows, 901), 'NOBODY IS AHEAD OF YOU TODAY');
  assert.match(miniRows([]), /NOBODY YET/);
});
