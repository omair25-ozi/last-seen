// Round generation and the difficulty ramp. Pure logic: runs in Node and in the browser.
import { createRng } from './rng.js';
import { mapForSeed } from './map.js';
import { pointAt, dist } from './geom.js';
import { makeEnemy, enemyPos } from './enemy.js';
import { TICK, ROUND_COUNT, PING_OFFSET, MAP_W } from './config.js';

// v = base speed range (map units / s); vis/hid = visible / hidden time in ticks (1 tick = 0.25 s).
export const PLAN = [
  { type: 'line', title: 'OPEN LANE', hint: 'It keeps moving in the dark. One ring segment = one dot gap.', v: [190, 230], vis: [8, 10], hid: [3, 4] },
  { type: 'line', title: 'OPEN LANE', hint: 'Faster now. Same rule.', v: [250, 300], vis: [7, 9], hid: [4, 6] },
  { type: 'corner', title: 'CORNERS', hint: 'It follows the corridors.', v: [220, 270], vis: [7, 9], hid: [4, 6], minCorners: 1 },
  { type: 'corner', title: 'CORNERS', hint: 'It follows the corridors.', v: [260, 320], vis: [6, 8], hid: [5, 7], minCorners: 1 },
  { type: 'objective', title: 'READ THE TARGET', hint: 'It takes the shortest way to the marked relay.', v: [240, 300], vis: [6, 8], hid: [5, 7] },
  { type: 'ping', title: 'LISTEN', hint: 'A footstep ping shows which way it turned.', v: [240, 300], vis: [6, 8], hid: [6, 8] },
  { type: 'speed', title: 'SPEED TELL', hint: 'Read the tag before it vanishes.', v: [180, 230], vis: [6, 8], hid: [4, 6], mult: 1.5 },
  { type: 'speed', title: 'SPEED TELL', hint: 'Read the tag before it vanishes.', v: [280, 340], vis: [6, 8], hid: [5, 8], mult: 0.5 },
  { type: 'duo', title: 'TWO CONTACTS', hint: 'Track both. You will be asked for one.', v: [200, 270], vis: [7, 9], hid: [4, 6] },
  { type: 'duo', title: 'TWO CONTACTS', hint: 'Track both. You will be asked for one.', v: [230, 300], vis: [6, 8], hid: [5, 7] },
];

const GUARD = 40;      // no ambiguous junction this close to the fog point or the target
const DECISIVE = 150;  // objective rounds: the right turn must be at least this much shorter

// The daily seed also shuffles the order inside the junction pair and the speed pair.
export function planFor(seed) {
  const rng = createRng(`${seed}|plan`);
  const plan = PLAN.slice();
  if (rng.chance(0.5)) [plan[4], plan[5]] = [plan[5], plan[4]];
  if (rng.chance(0.5)) [plan[6], plan[7]] = [plan[7], plan[6]];
  return plan;
}

function validate(kind, en, spec, map, objective) {
  const { sFog, sTarget, info, poly, v0, vh } = en;
  if (poly.length < sTarget + 60) return false;
  if (sFog < 280) return false;
  const juncs = info.filter((n) => n.junction && n.s > sFog - GUARD && n.s < sTarget + GUARD);
  switch (kind) {
    case 'line':
      if (info.some((n) => n.s < sTarget + GUARD && n.corner)) return false;
      return juncs.length === 0;
    case 'corner':
    case 'speed':
    case 'duo': {
      if (juncs.length) return false;
      const corners = info.filter((n) => n.corner && n.s > sFog && n.s < sTarget).length;
      return corners >= (spec.minCorners || 0);
    }
    case 'objective': {
      if (!juncs.length || juncs.length > 2) return false;
      for (const J of juncs) {
        if (J.s < sFog + Math.max(GUARD, 0.25 * vh) || J.s > sTarget - 60) return false;
        const cost = (m) => map.edgeLen(J.id, m) + map.D[m][objective.node];
        const chosen = cost(J.nextId);
        for (const m of J.options) if (m !== J.nextId && cost(m) - chosen < DECISIVE) return false;
      }
      return v0 > 0;
    }
    case 'ping': {
      if (juncs.length !== 1) return false;
      const J = juncs[0];
      if (J.s < sFog + Math.max(GUARD, 0.25 * vh)) return false;
      const sPing = J.s + PING_OFFSET;
      return (sTarget - sPing) / vh >= 0.45;
    }
    default:
      return false;
  }
}

function duoOk(a, b, tVis, tHid) {
  if (dist(a.targetPos, b.targetPos) < 320) return false;
  for (let t = 0; t <= tVis + tHid + 1e-9; t += TICK) {
    const pa = enemyPos(a, t, tVis), pb = enemyPos(b, t, tVis);
    if (dist(pa, pb) < (t <= tVis ? 150 : 100)) return false;
  }
  return true;
}

function buildRound(seed, index, map, spec) {
  const rng = createRng(`${seed}#${index}`);
  for (let attempt = 0; attempt < 4000; attempt++) {
    const fallback = attempt >= 3000; // never expected; keeps a booth running if a layout ever fails
    const kind = fallback ? (spec.type === 'duo' ? 'duo' : 'corner') : spec.type;
    const visTicks = rng.int(spec.vis[0], spec.vis[1]);
    const hidTicks = rng.int(spec.hid[0], spec.hid[1]);
    const tVis = visTicks * TICK, tHid = hidTicks * TICK;
    const objective = kind === 'objective' ? rng.pick(map.relays) : null;
    const mult = spec.mult || 1;
    const vSpec = { kind, tVis, tHid, v: spec.v, mult, objective };
    const e0 = makeEnemy(map, rng, { ...vSpec, contact: 0 });
    if (!validate(kind, e0, fallback ? { minCorners: 0 } : spec, map, objective)) continue;
    const enemies = [e0];
    if (kind === 'duo') {
      const e1 = makeEnemy(map, rng, { ...vSpec, contact: 1 });
      if (!validate('duo', e1, spec, map, null) || !duoOk(e0, e1, tVis, tHid)) continue;
      enemies.push(e1);
    }
    const ask = kind === 'duo' ? rng.int(0, 1) : 0;
    const asked = enemies[ask];
    let ping = null;
    if (kind === 'ping') {
      const J = e0.info.find((n) => n.junction && n.s > e0.sFog && n.s < e0.sTarget);
      const sPing = J.s + PING_OFFSET;
      const p = pointAt(e0.poly, sPing);
      ping = {
        t: tVis + (sPing - e0.sFog) / e0.vh,
        s: sPing, x: p.x, y: p.y,
        pan: Math.max(-1, Math.min(1, (p.x / MAP_W) * 2 - 1)) * 0.85,
        junction: J.id, branch: J.nextId,
      };
    }
    return {
      seed: String(seed), index, type: kind, title: spec.title, hint: spec.hint, fallback,
      visTicks, hidTicks, tVis, tHid, tTarget: tVis + tHid,
      enemies, ask,
      objective,
      ping,
      tag: mult > 1 ? 'SPRINT' : mult < 1 ? 'WALK' : null,
      mult,
      target: asked.targetPos,
      fogPos: asked.fogPos,
      map,
    };
  }
  throw new Error(`Last Seen: could not build round ${index} for seed ${seed}`);
}

const roundCache = new Map();

// Same seed -> same rounds, same order, same positions. Cached (rounds are never mutated).
export function generateRounds(seed, { count = ROUND_COUNT } = {}) {
  const key = `${seed}|${count}`;
  if (roundCache.has(key)) return roundCache.get(key);
  const map = mapForSeed(seed);
  const plan = planFor(seed);
  const rounds = [];
  for (let i = 0; i < count; i++) rounds.push(buildRound(seed, i, map, plan[i % plan.length]));
  roundCache.set(key, rounds);
  if (roundCache.size > 8) roundCache.delete(roundCache.keys().next().value);
  return rounds;
}

export function roundCacheSize() {
  return roundCache.size;
}
