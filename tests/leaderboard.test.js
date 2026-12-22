import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeInitials, isAllowedInitials, sortEntries, topN, pruneEntries, readBenchmark,
  createLeaderboard, createDayStats, createMemoryStorage,
  SCORES_KEY, STATS_KEY, MAX_SCORES, MAX_RANKS, MAX_SEEDS,
} from '../src/leaderboard.js';

const row = (i, o, p, t, seed = 'd') => ({ i, o, p, t, seed, r: 'aim', g: [o, o, o], id: `${i}${t}` });
const add = (lb, initials, ovr, points, seed, t) => lb.add({ initials, ovr, points, role: 'aim', ratings: { aim: 1, sense: 2, discipline: 3 }, seed, t });

test('initials: uppercase letters only, exactly 3, bad words blocked', () => {
  assert.equal(sanitizeInitials('a1b-c d'), 'ABC');
  assert.equal(sanitizeInitials(''), '');
  assert.equal(isAllowedInitials('ABC'), true);
  assert.equal(isAllowedInitials('abc'), false, 'must already be sanitized');
  assert.equal(isAllowedInitials('AB'), false);
  assert.equal(isAllowedInitials('ABCD'), false);
  for (const bad of ['ASS', 'FUK', 'KKK', 'NAZ']) assert.equal(isAllowedInitials(bad), false, bad);
});

test('sort: OVR first, then raw points, then the earlier run', () => {
  const s = sortEntries([row('AAA', 70, 100, 3), row('BBB', 80, 10, 4), row('CCC', 70, 200, 5), row('DDD', 70, 100, 1)]);
  assert.deepEqual(s.map((e) => e.i), ['BBB', 'CCC', 'DDD', 'AAA']);
});

test('topN: limit 10 and daily filter', () => {
  const entries = Array.from({ length: 30 }, (_, i) => row('AAA', i, 0, i, i % 2 ? 'day1' : 'day2'));
  assert.equal(topN(entries, { n: 10 }).length, 10);
  assert.equal(topN(entries, { n: 10 })[0].o, 29);
  const d2 = topN(entries, { seed: 'day2', n: 10 });
  assert.ok(d2.every((e) => e.seed === 'day2'));
  assert.equal(d2[0].o, 28);
  assert.equal(topN(entries, { seed: 'nope' }).length, 0);
});

test('leaderboard store: add, reject bad initials, latest, bounded size', () => {
  const lb = createLeaderboard(createMemoryStorage());
  assert.equal(add(lb, 'FUK', 99, 1, 'd', 1), null);
  assert.ok(add(lb, 'ABC', 50, 1, 'd', 5));
  assert.ok(add(lb, 'XYZ', 90, 1, 'd', 3));
  assert.ok(add(lb, 'OLD', 95, 1, 'yesterday', 1));
  assert.deepEqual(lb.top({ seed: 'd' }).map((e) => e.i), ['XYZ', 'ABC']);
  assert.deepEqual(lb.top({}).map((e) => e.i), ['OLD', 'XYZ', 'ABC']);
  assert.equal(lb.latest('d').i, 'ABC');
  assert.deepEqual(lb.latest('d').g, [1, 2, 3]);
  assert.equal(lb.latest('nope'), null);
  for (let i = 0; i < 1000; i++) add(lb, 'BOT', i % 95, i, `s${i % 7}`, 10 + i);
  assert.ok(lb.all().length <= MAX_SCORES, `store grew to ${lb.all().length}`);
  assert.equal(lb.top({})[0].i, 'OLD');
});

test("prune keeps each day's top 20 even if they are not all-time best", () => {
  const entries = [];
  for (let i = 0; i < 400; i++) entries.push(row('AAA', 90, i, i, 'big'));
  for (let i = 0; i < 5; i++) entries.push(row('LOW', i, 0, 1000 + i, 'small'));
  assert.equal(pruneEntries(entries).filter((e) => e.seed === 'small').length, 5);
});

test('today you are #N of M: right order, and right after the leaderboard was pruned', () => {
  const s = createDayStats(createMemoryStorage());
  assert.deepEqual(s.addSaved('d', 'normal', 70, 500, 1), { position: 1, total: 1 });
  assert.deepEqual(s.addSaved('d', 'normal', 80, 100, 2), { position: 1, total: 2 });
  assert.deepEqual(s.addSaved('d', 'normal', 70, 600, 3), { position: 2, total: 3 });
  assert.deepEqual(s.addSaved('d', 'normal', 70, 500, 4), { position: 4, total: 4 }, 'a tie goes behind the earlier run');
  assert.deepEqual(s.addSaved('other', 'normal', 1, 1, 5), { position: 1, total: 1 });
  for (let i = 0; i < 500; i++) s.addSaved('d', 'normal', 90, i, 10 + i);
  assert.deepEqual(s.addSaved('d', 'normal', 0, 0, 999), { position: 505, total: 505 });
});

test('day stats: players, average reaction, capped size and days', () => {
  const st = createMemoryStorage();
  const s = createDayStats(st);
  s.addPlayer('d', 300, 1);
  s.addPlayer('d', 401, 2);
  s.addPlayer('d', null, 3);
  assert.deepEqual(s.get('d'), { players: 3, saved: 0, reactionMs: 351 });
  assert.deepEqual(s.get('none'), { players: 0, saved: 0, reactionMs: null });
  for (let i = 0; i < MAX_RANKS + 50; i++) s.addSaved('d', 'normal', 50, i, i);
  for (let i = 0; i < MAX_SEEDS + 3; i++) s.addPlayer(`day-${i}`, 300, 5000 + i);
  const raw = JSON.parse(st.getItem(STATS_KEY));
  assert.equal(Object.keys(raw.days).length, MAX_SEEDS);
  s.addSaved('day-5', 'normal', 1, 1, 9000);
  const big = createDayStats(st);
  for (let i = 0; i < MAX_RANKS + 50; i++) big.addSaved('day-5', 'normal', 50, i, 9001 + i);
  assert.equal(JSON.parse(st.getItem(STATS_KEY)).days['day-5'].ranks.normal.length, MAX_RANKS);
});

test('corrupted storage never crashes', () => {
  const st = createMemoryStorage();
  st.setItem(SCORES_KEY, '{not json');
  assert.deepEqual(createLeaderboard(st).top({}), []);
  st.setItem(SCORES_KEY, '[1,null,{"i":"ABC"},{"i":"ABC","o":5,"p":1,"t":1}]');
  assert.equal(createLeaderboard(st).top({}).length, 1);
  for (const bad of ['42', '{"days":[]}', '{"days":{"x":{"ranks":7}}}', 'nope']) {
    st.setItem(STATS_KEY, bad);
    assert.deepEqual(createDayStats(st).addSaved('x', 'normal', 50, 5, 1), { position: 1, total: 1 }, bad);
  }
  assert.equal(readBenchmark(st).ovr, 88);
});

test('old scores and old day totals without a level count as NORMAL', () => {
  const st = createMemoryStorage();
  st.setItem(SCORES_KEY, JSON.stringify([row('OLD', 60, 5, 1)]));
  st.setItem(STATS_KEY, JSON.stringify({ days: { d: { players: 4, msSum: 900, msN: 3, saved: 1, ranks: [60 * 1e5 + 5], updated: 1 } } }));
  const lb = createLeaderboard(st);
  assert.deepEqual(lb.top({ level: 'normal' }).map((e) => e.i), ['OLD']);
  assert.deepEqual([lb.top({ level: 'easy' }).length, lb.top({ level: 'pro' }).length], [0, 0]);
  const s = createDayStats(st);
  assert.deepEqual(s.get('d'), { players: 4, saved: 1, reactionMs: 300 });
  assert.deepEqual(s.addSaved('d', 'normal', 50, 5, 2), { position: 2, total: 2 });
  assert.deepEqual(s.addSaved('d', 'pro', 50, 5, 3), { position: 1, total: 1 });
});

test('a busy NORMAL board never pushes out the EASY and PRO boards', () => {
  const entries = [];
  for (let i = 0; i < 600; i++) entries.push({ ...row('NRM', 90, i, i, `day-${i % 9}`), l: 'normal' });
  for (let i = 0; i < 10; i++) for (const l of ['easy', 'pro']) entries.push({ ...row('LOW', 5, i, 5000 + i, 'day-8'), l });
  const kept = pruneEntries(entries);
  assert.equal(kept.length, MAX_SCORES);
  for (const level of ['easy', 'pro']) assert.equal(topN(kept, { level, seed: 'day-8' }).length, 10, level);
});
