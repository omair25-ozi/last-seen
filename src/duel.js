// TAKE IT HOME: a finished run fits in a link. Whoever opens it plays the same clouds and tries to beat that score.
// The link is made here, without a network, and shown as a QR code. It holds three initials, the score, the level, the
// number of reads and the seed of the run. Nothing is sent anywhere, and nothing is known about who scans it.
import { PLAY_URL } from './config.js';
import { LEVELS, LEVEL_IDS } from './levels.js';
import { maxScore } from './smoke.js';
import { isAllowedInitials } from './leaderboard.js';

const SEED = /^[\w.#-]{1,40}$/;

// The address the link leads to: this page if it is online, else the public one (a booth runs from a local file).
export function homeBase({ protocol, hostname = '', origin, pathname } = {}) {
  const online = protocol === 'https:' && hostname.includes('.') && !/^[\d.]+$/.test(hostname);
  return online ? origin + pathname : PLAY_URL;
}

// The best score anybody can reach with these settings.
export const topScore = (level, reads) => Math.ceil(maxScore(reads) * LEVELS[level].mult);

// run: { i initials, s score, level, reads, seed }. '#' would end the address, so it travels as '~'.
export const duelCode = ({ i, s, level, reads, seed }) => `${i}.${s}.${level[0]}${reads}.${seed.replaceAll('#', '~')}`;

export function parseDuel(search = '') {
  const [i, points, kind = '', ...rest] = (new URLSearchParams(search).get('vs') || '').split('.');
  const level = LEVEL_IDS.find((l) => l[0] === kind[0]);
  const reads = Number(kind.slice(1));
  const seed = rest.join('.').replaceAll('~', '#');
  const s = /^\d{1,6}$/.test(points || '') ? Number(points) : NaN;
  if (!isAllowedInitials(i) || !level || (reads !== 6 && reads !== 9) || !SEED.test(seed)) return null;
  return s > 0 && s <= topScore(level, reads) ? { i, s, level, reads, seed } : null; // a link anybody can edit: impossible scores are not shown
}

// The link of a saved run (a row of the leaderboard), or '' when there is nothing to beat.
export function duelLink(entry, base) {
  if (!entry || entry.anonymous || !entry.k || !(entry.s > 0)) return '';
  const run = { i: entry.i, s: entry.s, level: entry.l, reads: entry.n === 6 ? 6 : 9, seed: entry.k };
  return parseDuel(`vs=${duelCode(run)}`) ? `${base}?vs=${duelCode(run)}` : '';
}

// The words on the card after a duel. by: own points minus the rival's.
export function duelWords({ i, by }, reads) {
  const same = `on the same ${reads} clouds`;
  const n = Math.abs(by).toLocaleString('en-US');
  if (!by) return { title: 'DEAD EVEN', reason: `You and ${i}, ${same}` };
  return by > 0 ? { title: `YOU BEAT ${i}`, reason: `By ${n} points, ${same}` } : { title: `${i} WINS`, reason: `By ${n} points, ${same}` };
}
