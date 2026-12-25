// TAKE IT HOME: the QR code, the link inside it, and the duel that starts from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeQR, qrSVG } from '../src/qr.js';
import { duelCode, duelLink, duelWords, homeBase, parseDuel, topScore } from '../src/duel.js';
import { PLAY_URL, RESULTS_IDLE, TAKEHOME_IDLE, CARD_DONE, PHONE_ENTRY, W, H } from '../src/config.js';
import { fitStage } from '../src/fit.js';
import { BOTS } from '../src/bots.js';
import { aroundMe } from '../src/ui.js';
import { makeApp, playThrough, tickFor } from './helpers.js';

const RUN = { i: 'OMR', s: 8240, level: 'normal', reads: 9, seed: '2026-12-25#12.15' };

test('QR code: known codes, sizes and the limit', () => {
  // made once with this encoder and read back with an independent reader (OpenCV) for all 213 lengths, see BUILD_LOG
  const m = encodeQR('LAST SEEN');
  assert.equal(m.length, 21);
  assert.deepEqual(m[0].slice(0, 7), [1, 1, 1, 1, 1, 1, 1], 'corner mark');
  assert.deepEqual(m[6].slice(6, 15), [1, 0, 1, 0, 1, 0, 1, 0, 1], 'timing line');
  assert.equal(m[13][8], 1, 'the dark module');
  assert.equal(encodeQR('x'.repeat(14)).length, 21);
  assert.equal(encodeQR('x'.repeat(15)).length, 25);
  assert.equal(encodeQR('x'.repeat(213)).length, 57);
  assert.equal(encodeQR('x'.repeat(214)), null, 'too long: no code instead of a wrong one');
  assert.equal(qrSVG('x'.repeat(214)), '');
  assert.match(qrSVG('LAST SEEN'), /^<svg class="qr"[^>]+viewBox="0 0 29 29"/);
});

test('both format numbers of a QR code are the same and valid for level M', () => {
  for (const text of ['a', PLAY_URL, `${PLAY_URL}?vs=${duelCode(RUN)}`, 'é'.repeat(60)]) {
    const m = encodeQR(text), n = m.length;
    let a = 0, b = 0;
    const first = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
    first.forEach(([x, y], i) => { a |= m[y][x] << i; });
    for (let i = 0; i < 15; i++) b |= (i < 8 ? m[8][n - 1 - i] : m[n - 15 + i][8]) << i;
    assert.equal(a, b);
    let rest = a ^ 0x5412;
    assert.equal(rest >> 13, 0, 'level M');
    for (let i = 14; i >= 10; i--) if (rest >> i & 1) rest ^= 0x537 << i - 10;
    assert.equal(rest, 0, 'no error in the format number');
  }
});

test('a run survives the trip through the link', () => {
  for (const run of [RUN, { ...RUN, level: 'easy' }, { ...RUN, level: 'pro', reads: 6, s: 7000 }, { ...RUN, seed: 'my_challenge-1' }]) {
    assert.deepEqual(parseDuel(`?vs=${duelCode(run)}`), run);
    assert.deepEqual(parseDuel(new URL(`${PLAY_URL}#vs=${duelCode(run)}`).hash), run);
  }
  const link = duelLink({ i: 'OMR', s: 8240, l: 'normal', k: RUN.seed }, PLAY_URL);
  assert.equal(link, `${PLAY_URL}#vs=OMR.8240.n9.2026-12-25~12.15`);
  assert.equal(new URL(link).search, '', 'name and score stay behind the #: a server never gets them');
  const long = duelLink({ i: 'OMR', s: 13260, l: 'pro', k: '2026-12-25#120.145abc' }, PLAY_URL);
  assert.ok(encodeQR(long).length <= 37, 'also after a long day');
  assert.ok(encodeQR(link).length <= 37, 'big squares: easy to scan from a metre away');
});

test('an edited link never shows nonsense: the normal game starts instead', () => {
  const bad = ['', 'x', 'OMR', 'OMR.8240', 'OMR.8240.n9', 'OMR.8240.n9.', 'OMR.8240.x9.a', 'OMR.8240.n7.a', 'OMR.0.n9.a', 'OMR.-5.n9.a', 'OMR.1e3.n9.a',
    'OMR.99999.n9.a', 'OMR.8500.n6.a', 'omr.8240.n9.a', 'OM.8240.n9.a', 'ASS.8240.n9.a', '<b>.8240.n9.a', 'OMR.8240.n9.<script>', `OMR.8240.n9.${'a'.repeat(41)}`];
  for (const vs of bad) assert.equal(parseDuel(`?vs=${encodeURIComponent(vs)}`), null, vs);
  assert.ok(parseDuel(`?vs=OMR.${topScore('normal', 9)}.n9.a`), 'a perfect run is possible');
  assert.equal(parseDuel(`?vs=OMR.${topScore('normal', 9) + 1}.n9.a`), null);
});

test('no link without a name, a score or a seed', () => {
  const entry = { i: 'OMR', s: 8240, l: 'normal', k: 'a' };
  assert.ok(duelLink(entry, PLAY_URL));
  for (const e of [null, { ...entry, anonymous: true, i: '---' }, { ...entry, s: 0 }, { ...entry, k: undefined }]) assert.equal(duelLink(e, PLAY_URL), '');
});

test('the code leads to the page the game runs on, or to the public one from a booth file', () => {
  const at = (href) => { const u = new URL(href); return homeBase({ protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname }); };
  assert.equal(at('https://play.example.com/ls/?seed=x&debug=1'), 'https://play.example.com/ls/');
  for (const href of ['file:///C:/booth/last-seen.html', 'http://localhost:5173/', 'https://localhost/', 'http://127.0.0.1:5173/', 'https://192.168.0.5/']) assert.equal(at(href), PLAY_URL, href);
});

test('a duel: the same clouds and level, one name to beat, the result on the card, then fresh clouds', () => {
  const { app: booth } = makeApp();
  booth.startGame({ level: 'pro' });
  playThrough(booth, BOTS.good, 'a');
  tickFor(booth, 5);
  for (const c of 'OMR') booth.typeLetter(c);
  assert.ok(booth.submitInitials());
  const link = duelLink(booth.entry.saved, PLAY_URL);
  const duel = parseDuel(new URL(link).hash);
  assert.equal(duel.s, booth.report.score);

  const { app: phone } = makeApp({ duel, now: () => Date.UTC(2027, 1, 3, 9) });
  assert.ok(phone.duelOpen);
  phone.startGame();                     // a tap starts NORMAL, but the duel has its own level
  assert.equal(phone.level, 'pro');
  assert.deepEqual(phone.rival(0), { id: 'duel', i: 'OMR', s: duel.s });
  playThrough(phone, BOTS.pro, 'b');
  assert.deepEqual(phone.report.reads.map((r) => [r.read.x, r.read.y, r.read.type]), booth.report.reads.map((r) => [r.read.x, r.read.y, r.read.type]));
  assert.equal(phone.report.duel.by, phone.report.score - duel.s);
  assert.equal(phone.aheadText, 'AHEAD OF OMR');
  tickFor(phone, RESULTS_IDLE + 10);
  assert.equal(phone.mode, 'card', 'at home the card waits');
  for (const c of 'ANA') phone.typeLetter(c);
  phone.submitInitials();
  assert.equal(parseDuel(new URL(duelLink(phone.entry.saved, PLAY_URL)).hash).seed, duel.seed, 'the friend can send the same clouds on');
  tickFor(phone, 1);
  phone.playAgain();
  assert.ok(!phone.duelOpen && phone.duelRun === null);
  assert.notEqual(phone.session.seed, duel.seed);
});

test('a lost duel: PLAY AGAIN is a rematch on the same clouds, and the card counts the tries', () => {
  const duel = { ...RUN, s: topScore('normal', 9) };
  const { app } = makeApp({ duel });
  app.startGame();
  playThrough(app, BOTS.realFirstTimer, 'a');
  assert.ok(app.canRematch);
  assert.equal(duelWords(app.report.duel, 9).reason.startsWith('By '), true);
  tickFor(app, CARD_DONE + 0.1);
  app.skipInitials();
  tickFor(app, 1);
  assert.equal(app.playAgain(), true);
  assert.equal(app.session.seed, duel.seed);
  assert.equal(app.duelRun, duel);
  playThrough(app, BOTS.good, 'b');
  assert.match(duelWords(app.report.duel, 9).reason, /^Try 2: by [\d,]+ points, on the same 9 clouds$/);
  tickFor(app, CARD_DONE + 0.1);
  app.skipInitials();
  tickFor(app, 1);
  assert.equal(app.nextPlayer(), true);  // NEW GAME: the title with the levels
  assert.ok(!app.duelOpen && !app.canRematch);
  app.startGame({ level: 'easy' });
  assert.deepEqual([app.level, app.duelRun], ['easy', null]);
  assert.notEqual(app.session.seed, duel.seed);
});

test('a fixed challenge gives no code away: whoever waits in the queue must not practise its clouds', () => {
  const run = (opts) => {
    const { app } = makeApp(opts);
    app.startGame();
    playThrough(app, BOTS.good, 'a');
    tickFor(app, CARD_DONE + 0.1);
    for (const c of 'OMR') app.typeLetter(c);
    app.submitInitials();
    return app;
  };
  assert.deepEqual([run({ seed: 'finals' }).takeHome, run({ seed: 'finals' }).idleLimit], [false, RESULTS_IDLE]);
  const booth = run({ salt: 'k3f' });
  assert.deepEqual([booth.takeHome, booth.idleLimit], [true, TAKEHOME_IDLE]);
  assert.match(booth.report.seed, /^\d{4}-\d\d-\d\d#0\.1k3f$/, 'the first run of the day is not the same on every machine');
  booth.operatorSettings.update({ takeHome: false });
  assert.equal(booth.takeHome, false);
});

test('on a phone the letters wait until the result was seen, or until a tap', () => {
  const card = () => { const { app } = makeApp({ home: true, entryDelay: PHONE_ENTRY }); app.startGame(); playThrough(app, BOTS.good, 'a'); tickFor(app, CARD_DONE + 0.1); return app; };
  const slow = card();
  assert.equal(slow.cardReady, false);
  tickFor(slow, PHONE_ENTRY);
  assert.equal(slow.cardReady, true);
  const quick = card();
  quick.pointer(900, 500);
  assert.equal(quick.cardReady, true);
});

test('an upright phone gets the stage turned by a quarter, and a tap still lands where the finger is', () => {
  for (const [w, h, turned] of [[844, 390, false], [390, 844, true], [375, 667, true], [1920, 1080, false]]) {
    const f = fitStage(w, h, turned);
    assert.deepEqual([f.w, f.h], turned ? [h, w] : [w, h]);
    const k = Math.min(f.w / W, f.h / H);
    assert.ok(f.stage.endsWith(`scale(${k})`));
    // the middle of the stage is the middle of the screen; the top left corner of the stage is the top right corner of the screen
    assert.deepEqual(f.at(w / 2, h / 2), [f.w / 2, f.h / 2]);
    assert.deepEqual(f.at(turned ? w : 0, 0), [0, 0]);
  }
});

test('walking away from a duel keeps it open', () => {
  const { app } = makeApp({ duel: RUN });
  app.startGame();
  tickFor(app, 12);
  app.toAttract();
  assert.ok(app.duelOpen);
  app.startGame();
  assert.equal(app.session.seed, RUN.seed);
});

test('the words of a duel', () => {
  assert.equal(duelWords({ i: 'OMR', by: 1204 }, 9).title, 'YOU BEAT OMR');
  assert.equal(duelWords({ i: 'OMR', by: 1204 }, 9).reason, 'By 1,204 points, on the same 9 clouds');
  assert.equal(duelWords({ i: 'OMR', by: -1 }, 6).title, 'OMR WINS');
  assert.equal(duelWords({ i: 'OMR', by: 0 }, 9).title, 'DEAD EVEN');
});

test('the short list keeps a run that is further down, with its real place', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}` }));
  assert.deepEqual(aroundMe(rows, 'r3', 6).map((e) => e.id), ['r0', 'r1', 'r2', 'r3', 'r4', 'r5']);
  assert.deepEqual(aroundMe(rows, 'r9', 6).at(-1), { id: 'r9', pos: 10 });
  assert.equal(aroundMe(rows, 'nobody', 6).length, 6);
});
