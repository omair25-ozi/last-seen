// Cuts the contest video from video/raw/ (record.mjs), video/stills/ and video/captions.json. Needs only Node and ffmpeg.
//   node video/make-video.mjs            the whole video
//   node video/make-video.mjs end seed   renders only these scenes again, then joins everything
// A new still or caption: put it in place and run this again. A still that is missing becomes a dark placeholder card.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeQR, QUIET } from '../src/qr.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const BUILD = join(HERE, 'build');
const RAW = join(HERE, 'raw');
const FPS = 60, FADE = 0.2, LUFS = -16, PEAK = -2.5;
const NAVY = '0x050B1E';
// Recorder clips, screencasts and stills come with different colour settings. All parts leave with the same one, or players
// show some scenes too dark or too bright.
const SAME = 'scale=in_range=auto:in_color_matrix=auto:out_range=tv:out_color_matrix=bt709';
const PIC = { w: 1600, h: 900, x: 160 };   // the picture; the caption band under it never covers the game
const FONTS = { bold: 'C:/Windows/Fonts/segoeuib.ttf', heavy: 'C:/Windows/Fonts/seguibli.ttf' };
const run = promisify(execFile);
const ff = async (args) => (await run('ffmpeg', ['-hide_banner', '-y', ...args], { cwd: BUILD, maxBuffer: 1 << 28 })).stderr;
const probe = async (file) => Number((await run('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', file], { maxBuffer: 1 << 28 })).stdout.trim().split(/\s+/).at(-1).replace(',', ''));

mkdirSync(BUILD, { recursive: true });
const plan = JSON.parse(readFileSync(join(HERE, 'captions.json'), 'utf8'));
const only = new Set(process.argv.slice(2));

// ---------- where a clip starts ----------
const meta = (name) => { const f = join(RAW, `${name}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}; };
const isCast = (name) => existsSync(join(RAW, `${name}.mp4`)); // screencasts are mp4, recorder clips are webm

// 'start', 'read:3' (third trick), 'mode:card', 'entry:A', 'mark:open' -> seconds in the clip, and in the sound that goes with it
function moment({ clip, at, from }) {
  const own = meta(clip);
  const src = clip === 'board' ? meta('booth') : own;       // the board is filmed while the booth clip runs
  const [kind, value] = at.split(':');
  let t = 0;                                                // seconds in the sound
  if (kind === 'mark') t = (own.marks[value] - own.epoch) / 1000;
  else if (kind !== 'start') {
    const e = src.events.find((x) => x.type === kind && String({ read: x.i, reveal: x.i, mode: x.mode, entry: x.letters }[kind]) === value);
    if (!e) throw new Error(`${clip}: no event ${at}`);
    t = e.t;
  }
  const shift = clip === 'board' ? (own.epoch - src.epoch) / 1000 : clip === 'panel' ? (own.picture - own.epoch) / 1000 : 0;
  return { sound: t + from, picture: t + from - shift };
}

// Clips are read from their first frame and trimmed: seeking in recorder clips landed up to 1.5 s late.
const sound = (name) => join(RAW, `${name}.webm`);
const cut = (kind, from, dur) => `${kind}trim=start=${from.toFixed(3)}:duration=${dur + 0.5},${kind}setpts=PTS-STARTPTS`;

// ---------- text ----------
let texts = 0;
function text(s, { x, y, size, color = 'FFFFFF', font = 'bold', from = 0, right = false }) {
  const f = `text-${process.pid}-${texts++}.txt`;
  writeFileSync(join(BUILD, f), s);
  const left = x === undefined ? '(w-text_w)/2' : right ? `${x}-text_w` : x;
  const alpha = from ? `:alpha='clip((t-${from})/0.3,0,1)'` : '';
  return `drawtext=fontfile='${FONTS[font].replace(':', '\\:')}':textfile=${f}:expansion=none:x=${left}:y=${y}:fontsize=${size}:fontcolor=0x${color}:shadowcolor=black@0.6:shadowx=3:shadowy=3${alpha}`;
}
function captionBand(caption) {
  const lines = caption.split('\n');
  const size = lines.length > 1 ? 56 : 62;
  const step = size * 1.25;
  return [
    'drawbox=x=0:y=900:w=1920:h=180:color=black@0.55:t=fill', 'drawbox=x=0:y=900:w=1920:h=4:color=0x00AEEF:t=fill',
    ...lines.map((l, i) => text(l, { y: Math.round(1002 - (lines.length * step) / 2 + i * step), size })),
  ];
}

// A clip from a phone-sized page, shown inside a phone (own drawing in stills/). [screen w, h, picture x, y of the frame file]
const PHONES = { wide: { w: 1312, h: 738, edge: 86 }, up: { w: 370, h: 800, edge: 76 } };
// A QR code made by the game's own encoder, as a grey picture for ffmpeg.
function qrPicture(link, name) {
  const m = encodeQR(link), n = m.length + QUIET * 2, k = 12;
  const px = Buffer.alloc(n * k * n * k, 255);
  for (let y = 0; y < n * k; y++) for (let x = 0; x < n * k; x++) if (m[Math.floor(y / k) - QUIET]?.[Math.floor(x / k) - QUIET]) px[y * n * k + x] = 8;
  writeFileSync(join(BUILD, name), Buffer.concat([Buffer.from(`P5\n${n * k} ${n * k}\n255\n`), px]));
  return name;
}

// ---------- one part ----------
let bed = 8;                                                // cards and stills take the title music, one after another
async function renderPart(scene, part, i, last, musicAt) {
  const { dur } = part;
  const out = `${scene.id}-${i}.mkv`;
  const inputs = [];
  const graph = [];
  let soundFrom = musicAt;
  const caption = captionBand(scene.caption);
  const canvas = `pad=1920:1080:${PIC.x}:0:color=${NAVY}`;
  const slowZoom = `scale=3840:-2:flags=bicubic,zoompan=z='1+0.05*on/${Math.round(dur * FPS)}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/3':d=1:s=${PIC.w}x${PIC.h}:fps=${FPS}`;
  if (part.phone) {
    const f = PHONES[part.phone], when = moment(part), x = part.x ?? (1920 - f.w) / 2, y = (900 - f.h) / 2;
    const heard = part.clip === 'phone' ? 'phone' : plan.music;
    inputs.push('-f', 'lavfi', '-t', dur + 1, '-i', `gradients=s=1920x1080:r=${FPS}:c0=0x050B1E:c1=0x0C2C66:c2=0x061433:n=3:speed=0.012:seed=7`,
      '-i', isCast(part.clip) ? join(RAW, `${part.clip}.mp4`) : sound(part.clip), '-i', join(HERE, 'stills', `phone-${part.phone}.png`), '-i', sound(heard));
    if (part.clip === 'phone') soundFrom = when.sound;
    graph.push(`[1:v]fps=${FPS},${cut('', when.picture, dur)},scale=${f.w}:${f.h}:flags=lanczos,setsar=1[pic]`,
      `[0:v]setsar=1[bg]`, `[bg][pic]overlay=${x}:${y}[a1]`, `[a1][2:v]overlay=${x - f.edge}:${y - f.edge}[base]`,
      `[base]${[...(part.words || []).map((l) => text(l.text, { ...l, from: l.in || 0 })), ...caption].join(',')}[v0]`);
  } else if (part.clip) {
    const when = moment(part);
    const voice = part.clip === 'board' ? 'booth' : part.clip;
    const silent = part.clip === 'seed';                    // the second screen has no sound of its own
    inputs.push('-i', isCast(part.clip) ? join(RAW, `${part.clip}.mp4`) : sound(part.clip), '-i', sound(silent ? plan.music : voice));
    soundFrom = silent ? musicAt : when.sound;
    graph.push(`[0:v]fps=${FPS},${cut('', when.picture, dur)},${part.crop ? `crop=${part.crop.join(':')},` : ''}${part.zoom ? slowZoom : `scale=${PIC.w}:${PIC.h}:flags=lanczos`},setsar=1,${canvas},${caption.join(',')}[v0]`);
  } else {
    const still = part.still && ['.png', '.jpg'].map((e) => join(HERE, 'stills', part.still + e)).find(existsSync);
    inputs.push('-f', 'lavfi', '-t', dur + 1, '-i', `gradients=s=1920x1080:r=${FPS}:c0=0x050B1E:c1=0x0C2C66:c2=0x061433:n=3:speed=0.012:seed=7`);
    if (still) inputs.push('-loop', 1, '-framerate', FPS, '-t', dur + 1, '-i', still);
    if (part.qr) inputs.push('-loop', 1, '-framerate', FPS, '-t', dur + 1, '-i', qrPicture(part.qr.link, `${scene.id}-qr.pgm`));
    inputs.push('-i', sound(plan.music));
    graph.push('[0:v]setsar=1[bg]');     // behind cards and stills: a slowly turning dark blue gradient
    let own = [];
    if (still) graph.push(`[1:v]scale=${PIC.w}:${PIC.h}:force_original_aspect_ratio=decrease,pad=${PIC.w}:${PIC.h}:(ow-iw)/2:(oh-ih)/2:color=${NAVY},${slowZoom},setsar=1[pic]`, `[bg][pic]overlay=${PIC.x}:0:shortest=1[base]`);
    else {
      if (part.still) {
        console.log(`still missing: video/stills/${part.still}.png (placeholder card)`);
        own = [text('WebStorm still to add', { y: 430, size: 36, color: 'A9B8D6' })];
      }
      if (part.card) own = part.card.map((l) => text(l.text, { ...l, from: l.in || 0 }));
      graph.push(part.qr ? `[1:v]scale=${part.qr.size}:${part.qr.size}:flags=neighbor,format=yuv420p,setsar=1[code];[bg][code]overlay=${part.qr.x}:${part.qr.y}:shortest=1[base]` : '[bg]null[base]');
    }
    graph.push(`[base]${[...own, ...caption].join(',')}[v0]`);
  }
  const a = inputs.filter((x) => x === '-i').length - 1;
  const fi = i === 0 ? FADE : 0, fo = last ? FADE : 0;       // fades between scenes, hard cuts inside one
  graph.push(`[v0]${fi ? `fade=t=in:d=${fi},` : ''}${fo ? `fade=t=out:st=${(dur - fo).toFixed(3)}:d=${fo},` : ''}${SAME},format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709[v]`);
  graph.push(`[${a}:a]aresample=48000:async=1:first_pts=0,${cut('a', soundFrom, dur)},aformat=channel_layouts=stereo,apad,atrim=0:${dur},afade=t=in:d=${fi || 0.04},afade=t=out:st=${(dur - (fo || 0.04)).toFixed(3)}:d=${fo || 0.04}[a]`);
  await ff(['-v', 'error', ...inputs.map(String), '-filter_complex', graph.join(';'), '-map', '[v]', '-map', '[a]', '-frames:v', String(Math.round(dur * FPS)),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-g', String(FPS), '-c:a', 'pcm_s16le', out]);
  return out;
}

// ---------- all parts, a few at a time ----------
const jobs = [];
let start = 0;
const times = [];
for (const scene of plan.scenes) {
  times.push({ id: scene.id, start: +start.toFixed(2), caption: scene.caption.replace('\n', ' ') });
  scene.parts.forEach((part, i) => {
    const musicAt = bed;
    if (!part.clip || part.clip === 'seed') bed += part.dur;
    start += part.dur;
    jobs.push({ scene, part, i, last: i === scene.parts.length - 1, musicAt, out: `${scene.id}-${i}.mkv` });
  });
}
if (bed > await probe(sound(plan.music))) throw new Error('the title clip is too short for all cards and stills');
const queue = jobs.filter((j) => !only.size || only.has(j.scene.id) || !existsSync(join(BUILD, j.out)));
await Promise.all([1, 2, 3].map(async () => {
  for (let j; (j = queue.shift());) { await renderPart(j.scene, j.part, j.i, j.last, j.musicAt); console.log(`${j.out} ${j.part.dur} s`); }
}));

// ---------- join, then loudness ----------
writeFileSync(join(BUILD, 'list.txt'), jobs.map((j) => `file '${j.out}'`).join('\n'));
await ff(['-v', 'error', '-f', 'concat', '-i', 'list.txt', '-c', 'copy', 'joined.mkv']);
// The shots are far louder than the music, so the peaks are held down first; then one steady gain to the target.
const shape = 'aresample=192000,acompressor=threshold=-20dB:ratio=2.5:attack=5:release=200';
const measure = async (chain) => { const s = await ff(['-i', 'joined.mkv', '-vn', '-af', `${chain},ebur128=peak=true`, '-f', 'null', '-']); return Number(s.match(/I:\s+(-?[\d.]+) LUFS/g).at(-1).match(/-?[\d.]+/)[0]); };
const limit = `alimiter=limit=${(10 ** (PEAK / 20)).toFixed(4)}:attack=3:release=80:level=disabled,aresample=48000`; // limited at 192 kHz: true peaks
let gain = 0;
for (let i = 0; i < 4; i++) gain += LUFS - await measure(`${shape},volume=${gain.toFixed(2)}dB,${limit}`);
const output = join(HERE, plan.output);
await ff(['-v', 'error', '-i', 'joined.mkv', '-c:v', 'copy', '-af', `${shape},volume=${gain.toFixed(2)}dB,${limit}`, '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', output]);
writeFileSync(join(BUILD, 'timeline.json'), JSON.stringify(times, null, 1));
console.log(times.map((t) => `${String(t.start).padStart(7)}  ${t.caption}`).join('\n'));
console.log(`${output}: ${(await probe(output)).toFixed(2)} s`);
