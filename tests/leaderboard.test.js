import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeInitials, isAllowedInitials, sortEntries, topN, pruneEntries,
  createLeaderboard, createCrowd, createMemoryStorage,
  SCORES_KEY, CROWD_KEY, MAX_SCORES, MAX_CLICKS_PER_ROUND, MAX_SEEDS,
} from '../src/leaderboard.js';

test('initials: uppercase letters only, exactly 3, bad words blocked', () => {
  assert.equal(sanitizeInitials('a1b-c d'), 'ABC');
  assert.equal(sanitizeInitials(''), '');
  assert.equal(isAllowedInitials('ABC'), true);
  assert.equal(isAllowedInitials('abc'), false, 'must already be sanitized');
  assert.equal(isAllowedInitials('AB'), false);
  assert.equal(isAllowedInitials('ABCD'), false);
  for (const bad of ['ASS', 'FUK', 'KKK', 'NAZ']) assert.equal(isAllowedInitials(bad), false, bad);
});

test('sort: highest first, ties go to the earlier run', () => {
  const s = sortEntries([{ i: 'AAA', s: 10, t: 3 }, { i: 'BBB', s: 30, t: 2 }, { i: 'CCC', s: 10, t: 1 }]);
  assert.deepEqual(s.map((e) => e.i), ['BBB', 'CCC', 'AAA']);
});

test('topN: limit 10 and daily filter', () => {
  const entries = [];
  for (let i = 0; i < 30; i++) entries.push({ i: 'AAA', s: i * 10, t: i, seed: i % 2 ? 'day1' : 'day2' });
  const all = topN(entries, { n: 10 });
  assert.equal(all.length, 10);
  assert.equal(all[0].s, 290);
  const d1 = topN(entries, { seed: 'day1', n: 10 });
  assert.ok(d1.every((e) => e.seed === 'day1'));
  assert.equal(d1[0].s, 290);
  assert.equal(topN(entries, { seed: 'nope' }).length, 0);
});

test('leaderboard store: add, reject bad initials, position, bounded size', () => {
  const st = createMemoryStorage();
  const lb = createLeaderboard(st);
  assert.equal(lb.add({ initials: 'FUK', score: 999, seed: 'd', t: 1 }), null);
  assert.ok(lb.add({ initials: 'ABC', score: 500, seed: 'd', t: 2 }));
  assert.ok(lb.add({ initials: 'XYZ', score: 900, seed: 'd', t: 3 }));
  assert.ok(lb.add({ initials: 'OLD', score: 950, seed: 'yesterday', t: 1 }));
  assert.deepEqual(lb.top({ seed: 'd' }).map((e) => e.i), ['XYZ', 'ABC']);
  assert.deepEqual(lb.top({}).map((e) => e.i), ['OLD', 'XYZ', 'ABC']);
  assert.equal(lb.positionFor(700, 'd'), 2);
  assert.equal(lb.positionFor(1000, null), 1);
  for (let i = 0; i < 1000; i++) lb.add({ initials: 'BOT', score: i, seed: `s${i % 7}`, t: 10 + i });
  assert.ok(lb.all().length <= MAX_SCORES + 60, `store grew to ${lb.all().length}`);
  assert.equal(lb.top({})[0].s, 999);
});

test('prune keeps each day\'s top 20 even if they are not all-time best', () => {
  const entries = [];
  for (let i = 0; i < 400; i++) entries.push({ i: 'AAA', s: 1000 + i, t: i, seed: 'big' });
  for (let i = 0; i < 5; i++) entries.push({ i: 'LOW', s: i, t: 1000 + i, seed: 'small' });
  const kept = pruneEntries(entries);
  assert.equal(kept.filter((e) => e.seed === 'small').length, 5);
});

test('corrupted storage never crashes', () => {
  const st = createMemoryStorage();
  st.setItem(SCORES_KEY, '{not json');
  st.setItem(CROWD_KEY, '42');
  const lb = createLeaderboard(st);
  assert.deepEqual(lb.top({}), []);
  const crowd = createCrowd(st);
  assert.deepEqual(crowd.get('x').rounds, []);
  crowd.addClick('x', 0, 1, 2, 3);
  assert.equal(crowd.get('x').rounds[0].length, 1);
});

test('crowd store: capped clicks per round, capped seeds, percentile', () => {
  const st = createMemoryStorage();
  const crowd = createCrowd(st);
  for (let i = 0; i < MAX_CLICKS_PER_ROUND + 50; i++) crowd.addClick('today', 3, i, i, 100, 1000 + i);
  assert.equal(crowd.get('today').rounds[3].length, MAX_CLICKS_PER_ROUND);
  assert.equal(crowd.get('today').rounds[3][0][0], 50, 'oldest clicks dropped first');
  for (let s = 0; s < MAX_SEEDS + 3; s++) crowd.addTotal(`seed-${s}`, 100, 5000 + s);
  const raw = JSON.parse(st.getItem(CROWD_KEY));
  assert.ok(Object.keys(raw.seeds).length <= MAX_SEEDS);
  const c2 = createCrowd(createMemoryStorage());
  for (const v of [100, 200, 300, 400]) c2.addTotal('d', v);
  assert.equal(c2.percentile('d', 400), 100);
  assert.equal(c2.percentile('d', 100), 0);
  assert.equal(createCrowd(createMemoryStorage()).percentile('none', 5), null);
});
