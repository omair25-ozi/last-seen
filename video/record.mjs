// Records the raw clips for the contest video from the built game, dist/last-seen.html (nothing in the game is changed).
//   node video/record.mjs [title|pro|first|booth|panel|seed|home ...]      no name = all of them
// Starts its own headless Chrome with a new empty profile in the temp folder and with the network switched off.
// - Game pictures and sound: the game's own clip recorder (1920 x 1080 webm).
// - The operator panel and the level buttons: the browser's screencast, because the clip recorder does not paint the
//   panel or a mouse pointer. The sound of those two clips still comes from the clip recorder.
// - home: the take-home duel. The link of the run in the booth clip is opened on a phone-sized page, first upright, then wide.
// - The player is one of the game's own simulated players (src/bots.js), aiming and clicking through mouse events in
//   real time. ?autobot=N is not used: it runs many times faster than real time, without sound, with a chart on top.
// Every clip gets a .json next to it with the time of each game event, so make-video.mjs can cut on events.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, renameSync, readdirSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const RAW = join(HERE, 'raw');
const GAME = pathToFileURL(join(HERE, '..', 'dist', 'last-seen.html')).href;
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
// Same numbers as BOTS in src/bots.js.
const FIRST = { read: 70, beat: 0.12, bait: 0.4, react: 420 };
const GOOD = { read: 42, beat: 0.07, bait: 0.15, react: 330 };
const PRO = { read: 20, beat: 0.035, bait: 0.03, react: 260 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(RAW, { recursive: true });
const temp = mkdtempSync(join(tmpdir(), 'last-seen-video-'));
const downloads = join(temp, 'downloads');
mkdirSync(downloads);
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(temp, 'profile')}`, '--window-size=1920,1080',
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking',
  '--disable-component-update', '--host-resolver-rules=MAP * ~NOTFOUND', '--mute-audio', '--hide-scrollbars',
  '--autoplay-policy=no-user-gesture-required',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, no) => {
  let s = '';
  chrome.stderr.on('data', (d) => { s += d; const m = s.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]); });
  chrome.on('exit', () => no(new Error(`Chrome ended: ${s}`)));
});

const ws = new WebSocket(wsUrl);
await new Promise((ok) => { ws.onopen = ok; });
let nextId = 1;
const open = new Map();
const listeners = new Set();
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    const p = open.get(m.id);
    open.delete(m.id);
    if (m.error) p.no(new Error(`${p.method}: ${m.error.message}`)); else p.ok(m.result);
  } else for (const fn of listeners) fn(m);
};
const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
  const id = nextId++;
  open.set(id, { ok, no, method });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});
await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });

// Runs in the page. __lastSeen is the game's own debug handle (?debug=1).
function helpers() {
  const L = window.__lastSeen;
  const canvas = document.getElementById('view');
  const v = window.__video = { ev: [], t0: 0, epoch: 0, Bot: L && L.app.demoBot.constructor, skill: null, botSeed: '', bot: null };
  if (!L) return;
  const { app } = L;
  const log = (type, x = {}) => v.ev.push({ t: +((performance.now() - v.t0) / 1000).toFixed(3), type, ...x });
  const phone = matchMedia('(pointer: coarse)').matches;
  const fire = (type, x, y) => {
    const { scale, ox, oy } = L.renderer;    // the bot thinks in 1920 x 1080; on a phone the stage is smaller
    canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x * scale + ox, clientY: y * scale + oy, button: 0, isPrimary: true, pointerType: phone ? 'touch' : 'mouse' }));
  };
  v.start = () => { v.ev.length = 0; L.recorder.start(); v.t0 = performance.now(); v.epoch = Date.now(); };
  v.stop = () => { L.recorder.stop(); return { epoch: v.epoch, events: v.ev, report: app.report && { ...app.report, reads: undefined } }; };
  // Finished sample runs before the cameras roll, so the board is not empty. Same game code, no drawing.
  v.sample = (rows) => rows.map(([name, skill, level]) => {
    app.startGame({ level });
    const s = app.session, bot = new v.Bot(s, skill, name, (x, y) => app.pointer(x, y));
    while (app.mode === 'play') { app.tick(1 / 60); if (app.mode === 'play') bot.act(); }
    while (!app.cardReady) app.tick(1 / 60);
    for (const c of name) app.typeLetter(c);
    const ok = app.submitInitials();
    const { score } = app.report;
    app.toAttract();
    return { name, ok, score, level };
  });
  app.events.on('mode', ({ mode }) => log('mode', { mode }));
  app.events.on('entry', (e) => log('entry', { letters: e.letters, closed: e.closed }));
  app.events.on('session', ({ session }) => {
    v.bot = null;
    if (session.short || !v.skill) return;
    v.bot = new v.Bot(session, v.skill, v.botSeed, (x, y) => fire('pointerdown', x, y));
    session.events.on('phase', ({ phase }) => log('phase', { phase }));
    session.events.on('wave', ({ wave }) => log('wave', { wave }));
    session.events.on('read', ({ read }) => log('read', { i: read.index, kind: read.type, decoy: !!read.decoy }));
    session.events.on('now', () => log('now'));
    session.events.on('decoy', () => log('decoy'));
    session.events.on('shot', (s) => log('shot', { band: s.band, x: Math.round(s.x), y: Math.round(s.y) }));
    session.events.on('reveal', (o) => log('reveal', { i: o.index, band: o.band, px: o.error === null ? null : Math.round(o.error), points: o.points }));
  });
  let x = 0, y = 0, frames = 0;
  (function frame() {
    requestAnimationFrame(frame);
    frames++;
    if (!v.bot || app.mode !== 'play' || app.paused) return;
    v.bot.act();
    const c = v.bot ? v.bot.cursor : null;
    if (!phone && c && (c.x !== x || c.y !== y)) { ({ x, y } = c); fire('pointermove', x, y); }
  })();
  v.frames = () => frames;
}

// A pointer and a click ring over the page, only for the screencast clips (headless Chrome shows no pointer).
function pointer() {
  document.getElementById('rec-dot').style.display = 'none'; // the recorder's red dot; its own clips never show it
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;pointer-events:none;width:0;height:0';
  d.innerHTML = '<svg width="44" height="60" viewBox="0 0 22 30" style="position:absolute;left:-2px;top:-2px"><path d="M2 2v21l5-5 4 9 4-2-4-8h7z" fill="#fff" stroke="#000" stroke-width="1.6"/></svg>';
  document.body.append(d);
  document.addEventListener('pointermove', (e) => { d.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, true);
  document.addEventListener('pointerdown', (e) => {
    const r = document.createElement('i');
    r.style.cssText = `position:fixed;z-index:99998;pointer-events:none;left:${e.clientX - 34}px;top:${e.clientY - 34}px;width:60px;height:60px;border:5px solid #fff;border-radius:50%`;
    document.body.append(r);
    r.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(1.3)', opacity: 0 }], 450).onfinish = () => r.remove();
  }, true);
  window.__pointer = d;
}

// A ring where a finger touches the phone.
function finger() {
  document.getElementById('rec-dot').style.display = 'none';
  document.addEventListener('pointerdown', (e) => {
    const r = document.createElement('i');
    r.style.cssText = `position:fixed;z-index:99998;pointer-events:none;left:${e.clientX - 26}px;top:${e.clientY - 26}px;width:46px;height:46px;border:3px solid #fff;border-radius:50%;background:rgba(255,255,255,.25)`;
    document.body.append(r);
    r.animate([{ transform: 'scale(.5)', opacity: 1 }, { transform: 'scale(1.15)', opacity: 0 }], 420).onfinish = () => r.remove();
  }, true);
}

async function page(query, { w = 1920, h = 1080, scale = 1, phone = false } = {}) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true, width: 1920, height: 1080 });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (m, p) => send(m, p, sessionId);
  const run = async (code) => {
    const r = await call('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`${code.slice(0, 80)}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  };
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: phone });
  if (phone) await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const loaded = new Promise((ok) => { const fn = (m) => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') { listeners.delete(fn); ok(); } }; listeners.add(fn); });
  listeners.add((m) => { if (m.sessionId === sessionId && m.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', m.params.exceptionDetails.exception?.description); });
  await call('Page.navigate', { url: GAME + query });
  await loaded;
  await run(`(${helpers})()`);
  const mouse = (type, x, y) => call('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  const p = {
    sessionId, call, run, at: { x: w / 2, y: h / 2 },
    async key(key, code, keyCode, modifiers = 0) {
      const text = key.length === 1 && !modifiers ? key : undefined;
      await call('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, modifiers, text });
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, modifiers });
    },
    async move(x, y, ms = 700) {           // a hand, not a jump
      const a = { ...p.at }, t0 = Date.now();
      for (let u = 0; u < 1;) {
        u = Math.min(1, (Date.now() - t0) / ms);
        const e = u * u * (3 - 2 * u);
        await mouse('mouseMoved', a.x + (x - a.x) * e, a.y + (y - a.y) * e);
        await wait(12);
      }
      p.at = { x, y };
    },
    async click(x = p.at.x, y = p.at.y) { p.at = { x, y }; await mouse('mousePressed', x, y); await wait(40); await mouse('mouseReleased', x, y); },
    async center(sel) { return run(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); },
    async until(cond, ms = 120000) {
      const t0 = Date.now();
      while (!(await run(`!!(${cond})`))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for: ${cond}`); await wait(50); }
    },
    // One harmless key press lets the browser play sound; then the clip recorder starts.
    async record() {
      await p.key('Shift', 'ShiftLeft', 16);
      const sound = await run('new Promise((ok) => { __lastSeen.audio.whenRunning(() => ok(true)); setTimeout(() => ok(false), 5000); })');
      if (!sound) throw new Error('the browser did not start the sound');
      await wait(300);
      await run('__video.start()');
    },
    async save(name) {
      const meta = await run('__video.stop()');
      const has = (type) => meta.events.some((e) => e.type === type);
      if (has('reveal') && !has('shot')) throw new Error(`${name}: the player never shot, so its clicks did not reach the game`);
      await saveClip(name);
      writeFileSync(join(RAW, `${name}.json`), JSON.stringify(meta, null, 1));
      console.log(`${name}: ${meta.events.filter((e) => e.type === 'reveal').map((e) => `${e.i}:${e.band}`).join(' ')} ${meta.report ? `${meta.report.title} ${meta.report.score}` : ''}`);
      return meta;
    },
    close: () => send('Target.closeTarget', { targetId }),
  };
  return p;
}

async function saveClip(name) {
  for (let i = 0; i < 200; i++) {
    const f = readdirSync(downloads).find((n) => n.endsWith('.webm'));
    if (f) { await wait(300); renameOver(join(downloads, f), join(RAW, `${name}.webm`)); return; }
    await wait(100);
  }
  throw new Error(`no clip arrived for ${name}`);
}
function renameOver(from, to) {
  rmSync(to, { force: true });
  try { renameSync(from, to); } catch { writeFileSync(to, readFileSync(from)); rmSync(from); } // another drive
}

// Browser screencast -> mp4 at 60 fps, using the real time of every frame.
async function screencast(p, name, size = '1920:1080') {
  const dir = join(temp, name);
  mkdirSync(dir);
  const frames = [];
  const fn = (m) => {
    if (m.sessionId !== p.sessionId || m.method !== 'Page.screencastFrame') return;
    p.call('Page.screencastFrameAck', { sessionId: m.params.sessionId });
    const file = `${String(frames.length).padStart(5, '0')}.jpg`;
    writeFileSync(join(dir, file), Buffer.from(m.params.data, 'base64'));
    frames.push({ file, t: m.params.metadata.timestamp });
  };
  listeners.add(fn);
  await p.call('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  return async () => {
    const end = Date.now() / 1000;
    await p.call('Page.stopScreencast');
    listeners.delete(fn);
    const list = frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? end) - f.t).toFixed(4)}`).join('\n');
    writeFileSync(join(dir, 'list.txt'), `${list}\nfile '${frames.at(-1).file}'\n`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', 'list.txt', '-vf', `fps=60,scale=${size}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', join(RAW, `${name}.mp4`)], { cwd: dir });
    console.log(`${name}: screencast ${frames.length} frames in ${(end - frames[0].t).toFixed(1)} s`);
    return frames[0].t * 1000;             // when the picture starts, for the sound
  };
}

const bot = (p, skill, seed) => p.run(`Object.assign(__video, { skill: ${JSON.stringify(skill)}, botSeed: ${JSON.stringify(seed)} })`);
const SAMPLES = [['BOT', GOOD, 'normal'], ['BBB', FIRST, 'normal'], ['CCC', GOOD, 'normal'], ['DDD', FIRST, 'normal'], ['EEE', GOOD, 'normal'], ['FFF', FIRST, 'normal'], ['GGG', GOOD, 'pro'], ['HHH', FIRST, 'pro']];
const sample = async (p) => { if (!(await p.run('__lastSeen.app.topScores({ level: "normal" }).length'))) console.log('sample board', JSON.stringify(await p.run(`__video.sample(${JSON.stringify(SAMPLES)})`))); };

const SHOTS = {
  async title() {
    const p = await page('?debug=1');
    await sample(p);
    await p.record();
    await wait(62000);
    await p.save('title');
    await p.close();
  },
  // One whole run on a fixed seed, up to the end of the card's reveal.
  async run(name, seed, skill, botSeed) {
    const p = await page(`?debug=1&seed=${seed}`);
    await bot(p, skill, botSeed);
    await p.record();
    await wait(800);
    await p.click(960, 540);
    const f0 = await p.run('[__video.frames(), performance.now()]');
    await p.until('__lastSeen.app.cardReady', 150000);
    const f1 = await p.run('[__video.frames(), performance.now()]');
    console.log(`${name}: page ran at ${((f1[0] - f0[0]) / (f1[1] - f0[1]) * 1000).toFixed(0)} frames a second`);
    await wait(5000);
    await p.save(name);
    await p.close();
  },
  pro: () => SHOTS.run('pro', 'v1941', PRO, 'p1941'),
  first: () => SHOTS.run('first', 'v541', FIRST, 'f541'),
  // A normal booth day: game and second screen in two windows, filmed at the same time.
  async booth() {
    const p = await page('?debug=1');
    await sample(p);
    const b = await page('?screen=board&debug=1');
    await bot(p, PRO, 'booth');
    await p.record();
    await wait(500);
    await p.click(960, 540);
    await p.until('__lastSeen.app.session && __lastSeen.app.session.wave === 3 && __lastSeen.app.session.drill.index >= 6', 150000);
    // The board through the screencast: two clip recorders at once were too much for the graphics chip (black pictures).
    const stop = await screencast(b, 'board');
    await p.until('__lastSeen.app.cardReady', 60000);
    await wait(700);
    for (const c of 'AAA') { await p.key(c, `Key${c}`, c.charCodeAt(0)); await wait(450); }
    await wait(300);
    await p.key('Enter', 'Enter', 13);
    await wait(5000);
    const link = await p.run('(() => { const e = __lastSeen.app.entry.saved; return `${e.i}.${e.s}.${e.l[0]}${e.n === 6 ? 6 : 9}.${e.k.replaceAll("#", "~")}`; })()');
    writeFileSync(join(RAW, 'booth-link.txt'), link);
    console.log('take-home code', link);
    await p.until('__lastSeen.app.mode === "attract"', 40000); // the game resets itself
    await wait(5000);
    await p.save('booth');
    writeFileSync(join(RAW, 'board.json'), JSON.stringify({ epoch: await stop() }));
    await b.close();
    await p.close();
  },
  // EASY / PRO on the title, then the staff panel: five corner clicks, 6 READS, close, a quick run starts.
  async panel() {
    const p = await page('?debug=1');
    await sample(p);
    await p.run(`(${pointer})()`);
    await bot(p, PRO, 'quick');
    await p.move(1100, 700, 50);
    await p.record();
    const stop = await screencast(p, 'panel');
    const marks = {};
    const mark = async (k) => { marks[k] = Date.now(); };
    await wait(1200);
    const easy = await p.center('[data-level=easy]'), pro = await p.center('[data-level=pro]');
    await p.move(easy.x, easy.y + 20, 900); await mark('easy'); await wait(1300);
    await p.move(pro.x, pro.y + 20, 700); await mark('pro'); await wait(1500);
    await p.move(40, 1040, 1100); await mark('corner'); await wait(300);
    for (let i = 0; i < 5; i++) { await p.click(40, 1040); await wait(280); }
    await mark('open'); await wait(1300);
    const six = await p.center('[data-reads="6"]');
    await p.move(six.x, six.y, 900); await wait(250); await p.click(); await mark('six'); await wait(1300);
    const close = await p.center('[data-op=close]');
    await p.move(close.x, close.y, 800); await wait(200); await p.click(); await mark('close'); await wait(500);
    const cta = await p.center('.cta');
    await p.move(cta.x, cta.y, 700); await wait(200); await p.click(); await mark('play');
    await p.run('__pointer.remove()');     // the game draws its own crosshair now
    await p.until('__lastSeen.app.session.phase === "demo"');
    await wait(150); await p.click();      // skips the ghost demo
    await p.until('__lastSeen.app.session.drill.records.length === 2');
    await wait(1500);
    const epoch = await stop();
    const meta = await p.save('panel');
    writeFileSync(join(RAW, 'panel.json'), JSON.stringify({ ...meta, picture: epoch, marks }, null, 1));
    await p.close();
  },
  // The code of the booth run on a phone: the upright start screen, then the duel on the same clouds.
  async home() {
    const link = readFileSync(join(RAW, 'booth-link.txt'), 'utf8').trim();
    const [, target, , ...rest] = link.split('.');
    const seed = rest.join('.').replaceAll('~', '#');
    const names = Array.from({ length: 160 }, (_, i) => 'K' + 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(i / 24)] + 'ABCDEFGHJKLMNPQRSTUVWXYZ'[i % 24]);
    const t = await page(`?debug=1&seed=${encodeURIComponent(seed)}`);
    const all = await t.run(`__video.sample(${JSON.stringify(names.map((n) => [n, PRO, 'normal']))})`);
    await t.close();
    const good = all.filter((x) => x.score > +target + 40).sort((a, b) => a.score - b.score);
    console.log(`${all.length} simulated tries on the same clouds, ${good.length} beat ${target}:`, good.slice(0, 8).map((x) => `${x.name} ${x.score}`).join(', '));
    const u = await page(`?debug=1#vs=${link}`, { w: 390, h: 844, scale: 2, phone: true });
    await u.run(`(${finger})()`);
    await u.key('Shift', 'ShiftLeft', 16);
    const stopU = await screencast(u, 'phoneup', '780:1688');
    await wait(4200);
    const b = await u.center('#up-play');
    await u.run(`document.getElementById('up-play').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: ${b.x}, clientY: ${b.y} }))`);
    await wait(900);
    writeFileSync(join(RAW, 'phoneup.json'), JSON.stringify({ epoch: await stopU() }));
    await u.close();
    const p = await page(`?debug=1#vs=${link}`, { w: 844, h: 390, scale: 2, phone: true });
    await p.run(`(${finger})()`);
    await bot(p, PRO, process.env.WINNER || (good[Math.min(2, good.length - 1)] || all[0]).name);
    await p.record();
    await wait(1500);
    const c = await p.center('.cta');
    await p.run(`document.querySelector('.cta').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: ${c.x}, clientY: ${c.y} }))`);
    await p.click(c.x, c.y);
    await p.until('__lastSeen.app.cardReady', 150000);
    await wait(600);
    for (const k of 'YOU') { await p.run(`__lastSeen.app.typeLetter('${k}')`); await wait(350); }
    await p.run('__lastSeen.app.submitInitials()');
    await wait(5000);
    const meta = await p.save('phone');   // the clip recorder's 1920 x 1080 picture: the screencast of a phone page has only 844 x 390 points
    console.log('duel:', target, 'against', meta.report && meta.report.score, JSON.stringify(meta.report && meta.report.duel));
    await p.close();
  },
  // The board of one fixed seed: everybody gets the same nine reads.
  async seed() {
    const p = await page('?debug=1&seed=FINALS');
    await sample(p);
    const b = await page('?screen=board&debug=1&seed=FINALS');
    await wait(500);
    await b.key('R', 'KeyR', 82, 10);
    await wait(9000);
    await b.key('R', 'KeyR', 82, 10);
    await saveClip('seed');
    await b.close();
    await p.close();
  },
};

try {
  const names = process.argv.slice(2);
  for (const n of names.length ? names : ['title', 'pro', 'first', 'booth', 'panel', 'seed', 'home']) await SHOTS[n]();
} finally {
  await send('Browser.close').catch(() => {});
  await wait(1500);
  if (existsSync(temp)) try { rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.log(`left behind: ${temp} (${e.message})`); }
}
process.exit(0);
