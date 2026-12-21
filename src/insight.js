// Turns raw clicks into facts (signed lead error, wrong branch, ignored tag...) and picks
// ONE personal tip for the end screen.
import { BODY, CORRIDOR } from './config.js';
import { dist, pointAt, closestOnPolyline, makePolyline, angleDiff } from './geom.js';
import { distToCorridor } from './map.js';

export const FAST = 260; // hidden speed (units/s) at or above this counts as a fast enemy
export const SLOW = 210;

function branchPoly(map, at, next, len = 700) {
  const pts = [map.nodeById[at], map.nodeById[next]];
  let total = map.edgeLen(at, next);
  let prev = at, cur = next;
  for (let guard = 0; total < len && guard < 16; guard++) {
    const options = map.adj[cur].filter((m) => m !== prev);
    if (!options.length) break;
    let pick = options[0];
    if (options.length > 1) {
      const C = map.nodeById[cur], P = map.nodeById[prev];
      const aIn = Math.atan2(C.y - P.y, C.x - P.x);
      let bestTurn = Infinity;
      for (const m of options) {
        const M = map.nodeById[m];
        const t = Math.abs(angleDiff(Math.atan2(M.y - C.y, M.x - C.x), aIn));
        if (t < bestTurn) { bestTurn = t; pick = m; }
      }
    }
    total += map.edgeLen(cur, pick);
    pts.push(map.nodeById[pick]);
    prev = cur;
    cur = pick;
  }
  return makePolyline(pts.map((n) => ({ x: n.x, y: n.y })));
}

// Did the click go down a different branch than the enemy at junction J?
export function isWrongBranch(map, e, J, click) {
  const node = map.nodeById[J.id];
  if (dist(click, node) < BODY) return false;
  const dApproach = closestOnPolyline(e.poly, click, e.sFog - 2 * BODY, J.s).d;
  const dTrue = closestOnPolyline(e.poly, click, J.s, J.s + 700).d;
  let dAlt = Infinity;
  for (const m of J.options) {
    if (m === J.nextId) continue;
    dAlt = Math.min(dAlt, closestOnPolyline(branchPoly(map, J.id, m), click).d);
  }
  if (dApproach <= Math.min(dTrue, dAlt)) return false;
  return dAlt + 8 < dTrue;
}

export function analyzeClick(round, click) {
  const e = round.enemies[round.ask];
  const r = {
    index: round.index, type: round.type, title: round.title,
    target: { x: e.targetPos.x, y: e.targetPos.y },
    fogPos: { x: e.fogPos.x, y: e.fogPos.y },
    click: click ? { x: click.x, y: click.y, t: click.t ?? null } : null,
    v0: e.v0, mult: e.mult, vh: e.vh, tHid: round.tHid,
    late: !click,
    dist: Infinity, bodies: Infinity, along: null, perp: null, onPath: false,
    wrongBranch: null, duoWrong: null, ignoredSpeed: null, cutCorner: null, beforePing: null,
  };
  if (!click) return r;
  const d = dist(click, e.targetPos);
  r.dist = d;
  r.bodies = d / BODY;
  const c = closestOnPolyline(e.poly, click, e.sFog - 2 * BODY, e.sTarget + 900);
  r.along = c.s - e.sTarget; // + means ahead of the enemy, - means behind it
  r.perp = c.d;
  r.onPath = c.d <= 1.5 * BODY;

  if (round.type === 'objective' || round.type === 'ping') {
    const J = e.info.find((n) => n.junction && n.s > e.sFog && n.s < e.sTarget);
    if (J) r.wrongBranch = isWrongBranch(round.map, e, J, click);
  }
  if (e.mult !== 1) {
    const pNo = pointAt(e.poly, e.sFog + e.v0 * round.tHid);
    r.ignoredSpeed = dist(click, pNo) < d;
  }
  if (round.type === 'duo') {
    const other = round.enemies[1 - round.ask];
    const dOther = dist(click, other.targetPos);
    r.duoWrong = dOther < d && dOther < 6 * BODY;
  }
  if (round.ping) r.beforePing = click.t != null && click.t < round.ping.t;

  const hasCorner = e.info.some((n) => n.corner && n.s > e.sFog && n.s < e.sTarget);
  if (hasCorner) {
    if (r.onPath) r.cutCorner = false;
    else {
      const dx = Math.cos(e.fogAngle), dy = Math.sin(e.fogAngle);
      const rx = click.x - e.fogPos.x, ry = click.y - e.fogPos.y;
      const fwd = rx * dx + ry * dy;
      const side = Math.abs(rx * dy - ry * dx);
      r.cutCorner = fwd > BODY && side < 1.5 * BODY && distToCorridor(round.map, click) > CORRIDOR / 2;
    }
  }
  return r;
}

export function fmtBodies(x) {
  const n = Math.max(0.5, Math.round(x * 2) / 2);
  return n === 1 ? '1 body-length' : `${n} body-lengths`;
}

const mean = (arr, f) => arr.reduce((a, r) => a + f(r), 0) / arr.length;

// Pick the single most useful tip. Returns { key, text }.
export function pickInsight(results) {
  const cands = [];
  const played = results.filter((r) => !r.late);
  const late = results.length - played.length;
  if (late >= 2) cands.push({ key: 'late', sev: 3 + late, text: `You ran out of time in ${late} rounds: commit before the ring closes.` });

  const jr = played.filter((r) => r.wrongBranch !== null);
  const jw = jr.filter((r) => r.wrongBranch).length;
  if (jw >= 1 && jw * 2 >= jr.length) {
    cands.push({ key: 'wrong-junction', sev: 2 + jw, text: `You guessed the wrong path at ${jw} of ${jr.length} junction${jr.length > 1 ? 's' : ''}: watch the marked relay and the footstep ping.` });
  }
  const early = played.filter((r) => r.type === 'ping' && r.wrongBranch && r.beforePing).length;
  if (early >= 1) cands.push({ key: 'early-ping', sev: 2.5 + jw, text: 'You clicked before the footstep ping: wait for the ring on the map, then aim down that branch.' });

  const dr = played.filter((r) => r.duoWrong !== null);
  const dw = dr.filter((r) => r.duoWrong).length;
  if (dw >= 1) cands.push({ key: 'duo', sev: 2 + dw, text: `You lost the called contact in ${dw} of ${dr.length} two-contact rounds: track both until the fog.` });

  const sr = played.filter((r) => r.ignoredSpeed !== null);
  const sw = sr.filter((r) => r.ignoredSpeed).length;
  if (sw >= 1 && sw * 2 >= sr.length) {
    cands.push({ key: 'speed-tag', sev: 2 + sw, text: 'You missed the speed tag: SPRINT ×1.5 covers 1.5 dot gaps per tick, WALK ×0.5 only half.' });
  }

  const cc = played.filter((r) => r.cutCorner).length;
  if (cc >= 2) cands.push({ key: 'cut-corner', sev: 1.5 + cc, text: `You aimed through walls ${cc} times: enemies follow corridors, so follow the turn.` });

  // Lead bias, only from clicks on the right path.
  const onp = played.filter((r) => r.onPath && r.along !== null && !r.wrongBranch && !r.duoWrong);
  const fast = onp.filter((r) => r.vh >= FAST);
  const slow = onp.filter((r) => r.vh <= SLOW);
  const mFast = fast.length >= 2 ? mean(fast, (r) => r.along) : null;
  const mSlow = slow.length >= 2 ? mean(slow, (r) => r.along) : null;
  const mAll = onp.length >= 3 ? mean(onp, (r) => r.along) : null;
  const B = BODY;
  if (mFast !== null && mFast <= -0.75 * B && (mSlow === null || mSlow > -0.5 * B)) {
    cands.push({ key: 'behind-fast', sev: 1.5 + -mFast / B, text: `You click behind fast enemies: aim ~${fmtBodies(-mFast / B)} further ahead.` });
  } else if (mFast !== null && mFast >= 0.75 * B && (mSlow === null || mSlow < 0.5 * B)) {
    cands.push({ key: 'ahead-fast', sev: 1.5 + mFast / B, text: `You overshoot fast enemies: aim ~${fmtBodies(mFast / B)} shorter.` });
  } else if (mAll !== null && mAll <= -0.75 * B) {
    cands.push({ key: 'behind', sev: 1.5 + -mAll / B, text: `You trail the target: lead ~${fmtBodies(-mAll / B)} further ahead.` });
  } else if (mAll !== null && mAll >= 0.75 * B) {
    cands.push({ key: 'ahead', sev: 1.5 + mAll / B, text: `You overshoot: they cover less ground than you think. Aim ~${fmtBodies(mAll / B)} shorter.` });
  }

  if (cands.length) {
    cands.sort((a, b) => b.sev - a.sev);
    return { key: cands[0].key, text: cands[0].text };
  }

  // Nothing to fix: say what went well.
  if (played.length >= 5) {
    const avg = mean(played, (r) => r.bodies);
    if (avg <= 1) return { key: 'sharp', text: `Elite read: your average miss was ${avg.toFixed(1)} body-lengths. Keep that lead.` };
  }
  if (mSlow !== null && Math.abs(mSlow) <= 0.5 * B && (mFast === null || Math.abs(mFast) > Math.abs(mSlow))) {
    return { key: 'slow-lead', text: 'Great lead on slow enemies. Now match it on the fast ones.' };
  }
  if (played.length) {
    const best = played.reduce((a, r) => (r.dist < a.dist ? r : a), played[0]);
    return { key: 'steady', text: `Solid tracking. Best read: round ${best.index + 1} (${best.bodies.toFixed(1)} body-lengths off). Count the ticks to beat it.` };
  }
  return { key: 'idle', text: 'Click where you think the enemy is when the ring closes.' };
}
