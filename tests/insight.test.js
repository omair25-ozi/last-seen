import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickInsight, analyzeClick, fmtBodies, FAST, SLOW } from '../src/insight.js';
import { generateRounds } from '../src/rounds.js';
import { pointAt, dist } from '../src/geom.js';
import { BODY } from '../src/config.js';

// ---- synthetic results (unit level) ----
function res(over = {}) {
  return {
    index: 0, type: 'corner', late: false, dist: 10, bodies: 10 / BODY, along: 0, perp: 0, onPath: true, vh: 240,
    wrongBranch: null, duoWrong: null, ignoredSpeed: null, cutCorner: null, beforePing: null, ...over,
  };
}
const rounds10 = (f) => Array.from({ length: 10 }, (_, i) => res({ index: i, ...f(i) }));

test('fmtBodies rounds to half body-lengths', () => {
  assert.equal(fmtBodies(1.1), '1 body-length');
  assert.equal(fmtBodies(1.3), '1.5 body-lengths');
  assert.equal(fmtBodies(0.1), '0.5 body-lengths');
});

test('perfect clicks -> praise', () => {
  assert.equal(pickInsight(rounds10(() => ({}))).key, 'sharp');
});

test('behind on fast enemies only -> "aim further ahead" with the right size', () => {
  const r = rounds10((i) => (i % 2 ? { vh: FAST + 40, along: -1.6 * BODY, dist: 1.6 * BODY, bodies: 1.6 } : { vh: SLOW - 30, along: 0 }));
  const ins = pickInsight(r);
  assert.equal(ins.key, 'behind-fast');
  assert.match(ins.text, /behind fast enemies: aim ~1\.5 body-lengths further ahead/);
});

test('behind everywhere -> general lead tip', () => {
  const r = rounds10(() => ({ along: -2 * BODY, dist: 2 * BODY, bodies: 2 }));
  assert.equal(pickInsight(r).key, 'behind');
});

test('overshooting -> aim shorter', () => {
  const r = rounds10(() => ({ along: 1.5 * BODY, dist: 1.5 * BODY, bodies: 1.5 }));
  assert.equal(pickInsight(r).key, 'ahead');
});

test('wrong path at junctions', () => {
  const r = rounds10((i) => (i === 4 || i === 5 ? { type: i === 4 ? 'objective' : 'ping', wrongBranch: true, onPath: false, dist: 300, bodies: 9 } : {}));
  const ins = pickInsight(r);
  assert.equal(ins.key, 'wrong-junction');
  assert.match(ins.text, /wrong path at 2 of 2 junctions/);
});

test('clicked before the footstep ping on the ping round', () => {
  const r = rounds10((i) => (i === 5 ? { type: 'ping', wrongBranch: true, beforePing: true, onPath: false } : i === 4 ? { type: 'objective', wrongBranch: false } : {}));
  assert.equal(pickInsight(r).key, 'early-ping');
});

test('missed speed tags, lost the called contact, too late, cut corners', () => {
  assert.equal(pickInsight(rounds10((i) => (i === 6 || i === 7 ? { type: 'speed', ignoredSpeed: true } : {}))).key, 'speed-tag');
  assert.equal(pickInsight(rounds10((i) => (i >= 8 ? { type: 'duo', duoWrong: true, onPath: false } : {}))).key, 'duo');
  assert.equal(pickInsight(rounds10((i) => (i < 3 ? { late: true, dist: Infinity } : {}))).key, 'late');
  assert.equal(pickInsight(rounds10((i) => (i === 2 || i === 3 ? { cutCorner: true, onPath: false } : {}))).key, 'cut-corner');
});

test('mediocre but unbiased -> steady tip naming the best round', () => {
  const r = rounds10((i) => ({ along: (i % 2 ? 1 : -1) * 2 * BODY, dist: (2 + i) * BODY, bodies: 2 + i }));
  const ins = pickInsight(r);
  assert.equal(ins.key, 'steady');
  assert.match(ins.text, /round 1/);
});

// ---- integration: constructed click patterns on real generated rounds ----
function findSeed(pred) {
  for (let i = 0; i < 500; i++) {
    const rs = generateRounds(`ins-${i}`);
    if (pred(rs)) return rs;
  }
  throw new Error('no seed found');
}

const along = (r, delta) => {
  const e = r.enemies[r.ask];
  const p = pointAt(e.poly, e.sTarget + delta);
  return { x: p.x, y: p.y, t: r.tTarget };
};

test('analyzeClick: signed error along the motion direction', () => {
  const r = generateRounds('ins-sign')[2];
  const behind = analyzeClick(r, along(r, -2 * BODY));
  const ahead = analyzeClick(r, along(r, 2 * BODY));
  assert.ok(Math.abs(behind.along + 2 * BODY) < 1e-6 && behind.onPath);
  assert.ok(Math.abs(ahead.along - 2 * BODY) < 1e-6 && ahead.onPath);
  assert.equal(analyzeClick(r, null).late, true);
});

test('real rounds: clicking behind on fast enemies only -> behind-fast', () => {
  const rs = findSeed((rs) => rs.filter((r) => r.enemies[r.ask].vh >= FAST && !['objective', 'ping', 'speed'].includes(r.type)).length >= 2);
  const results = rs.map((r) => {
    const fast = r.enemies[r.ask].vh >= FAST && !['objective', 'ping', 'speed'].includes(r.type);
    return analyzeClick(r, along(r, fast ? -1.5 * BODY : 0));
  });
  const ins = pickInsight(results);
  assert.equal(ins.key, 'behind-fast', ins.text);
});

test('real rounds: going down the other branch at both junctions -> wrong-junction', () => {
  const rs = generateRounds('ins-junction');
  const results = rs.map((r) => {
    if (r.type !== 'objective' && r.type !== 'ping') return analyzeClick(r, along(r, 0));
    const e = r.enemies[0];
    const J = e.info.find((n) => n.junction && n.s > e.sFog && n.s < e.sTarget);
    const alt = J.options.find((m) => m !== J.nextId);
    const A = r.map.nodeById[J.id], B = r.map.nodeById[alt];
    const k = Math.min(1, (e.sTarget - J.s) / r.map.edgeLen(J.id, alt));
    return analyzeClick(r, { x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k, t: r.tTarget });
  });
  assert.equal(results.filter((x) => x.wrongBranch).length, 2);
  const ins = pickInsight(results);
  assert.equal(ins.key, 'wrong-junction');
  assert.match(ins.text, /2 of 2 junctions/);
});

test('real rounds: ignoring the speed tag is detected', () => {
  const rs = generateRounds('ins-speed');
  const results = rs.map((r) => {
    if (r.type !== 'speed') return analyzeClick(r, along(r, 0));
    const e = r.enemies[0];
    const p = pointAt(e.poly, e.sFog + e.v0 * r.tHid);
    return analyzeClick(r, { x: p.x, y: p.y, t: r.tTarget });
  });
  assert.equal(results.filter((x) => x.ignoredSpeed).length, 2);
  assert.equal(pickInsight(results).key, 'speed-tag');
});

test('real rounds: clicking the other contact in two-contact rounds -> duo', () => {
  const rs = generateRounds('ins-duo');
  const results = rs.map((r) => {
    if (r.type !== 'duo') return analyzeClick(r, along(r, 0));
    const o = r.enemies[1 - r.ask].targetPos;
    return analyzeClick(r, { x: o.x, y: o.y, t: r.tTarget });
  });
  assert.equal(pickInsight(results).key, 'duo');
});

test('real rounds: aiming straight through walls on corner rounds -> cut-corner', () => {
  const rs = findSeed((rs) => rs.filter((r) => r.type === 'corner').every((r) => {
    const e = r.enemies[0];
    const D = e.sTarget - e.sFog;
    const p = { x: e.fogPos.x + Math.cos(e.fogAngle) * D, y: e.fogPos.y + Math.sin(e.fogAngle) * D };
    return analyzeClick(r, { ...p, t: r.tTarget }).cutCorner;
  }));
  const results = rs.map((r) => {
    if (r.type !== 'corner') return analyzeClick(r, along(r, 0));
    const e = r.enemies[0];
    const D = e.sTarget - e.sFog;
    return analyzeClick(r, { x: e.fogPos.x + Math.cos(e.fogAngle) * D, y: e.fogPos.y + Math.sin(e.fogAngle) * D, t: r.tTarget });
  });
  assert.equal(pickInsight(results).key, 'cut-corner');
});

test('real rounds: perfect play -> sharp; nothing clicked -> late', () => {
  const rs = generateRounds('ins-perfect');
  assert.equal(pickInsight(rs.map((r) => analyzeClick(r, along(r, 0)))).key, 'sharp');
  assert.equal(pickInsight(rs.map((r) => analyzeClick(r, null))).key, 'late');
  assert.ok(dist(along(rs[0], 0), rs[0].target) < 1e-6);
});
