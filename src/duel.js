// TAKE IT HOME: a finished run fits in a link. Whoever opens it plays the same clouds and tries to beat that score.
// The link is made here, without a network, and shown as a QR code. It holds three initials, the score, the level, the
// number of reads and the seed of the run. They stand behind the '#' of the address, a part that a browser keeps to itself: the server
// that delivers the page never sees them. The game sends nothing anywhere and does not know who scans the code.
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

// text: the '#vs=...' or '?vs=...' part of an address.
export function parseDuel(text = '') {
  const [i, points, kind = '', ...rest] = (new URLSearchParams(text.replace(/^#/, '')).get('vs') || '').split('.');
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
  return parseDuel(`vs=${duelCode(run)}`) ? `${base}#vs=${duelCode(run)}` : '';
}

// The words on the card after a duel. by: own points minus the rival's. tries: a rematch says so, because then the clouds are known.
export function duelWords({ i, by, tries = 1 }, reads) {
  const same = `on the same ${reads} clouds`;
  const again = tries > 1 ? `Try ${tries}: by` : 'By';
  const n = Math.abs(by).toLocaleString('en-US');
  if (!by) return { title: 'DEAD EVEN', reason: `${tries > 1 ? `Try ${tries}: you` : 'You'} and ${i}, ${same}` };
  return by > 0 ? { title: `YOU BEAT ${i}`, reason: `${again} ${n} points, ${same}` } : { title: `${i} WINS`, reason: `${again} ${n} points, ${same}` };
}
