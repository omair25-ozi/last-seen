// The mixer against a fake AudioContext: nothing leaks, M mutes only the music, voices are capped.
// (How it sounds and that it never clips was measured in a real browser, see BUILD_LOG.md.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/audio.js';

function fakeContext() {
  const live = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.target = v; }, cancelScheduledValues() {} });
  const node = (extra = {}) => ({ gain: param(), frequency: param(), detune: param(), Q: param(), pan: param(), delayTime: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect() {}, disconnect() {}, ...extra });
  const source = () => { const s = node({ start() {}, stop(t) { s.end = t; live.push(s); } }); return s; };
  const gains = [];
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'running', destination: {}, gains,
    createGain() { const g = node(); gains.push(g); return g; },
    createOscillator: source, createBufferSource: source,
    createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }),
    advance(dt) { ctx.currentTime += dt; for (const s of live.splice(0)) if (s.end <= ctx.currentTime) s.onended(); else live.push(s); },
  };
  for (const k of ['BiquadFilter', 'DynamicsCompressor', 'Convolver', 'StereoPanner', 'Delay']) ctx[`create${k}`] = () => node();
  return ctx;
}

test('ten minutes of music and rapid fire: voices stay capped and all end', () => {
  const ctx = fakeContext();
  const a = createAudio({ context: ctx });
  assert.equal(a.ensure(), true);
  let max = 0;
  for (let i = 0; i < 60 * 600; i++) {
    a.update();
    if (i % 5 === 0) a.sfx(a.names()[(i / 5) % a.names().length]);
    ctx.advance(1 / 60);
    max = Math.max(max, a.voiceCount());
  }
  assert.ok(max > 10 && max <= 128, `max ${max}`);
  a.setMusicMuted(true);
  for (let i = 0; i < 600; i++) { a.update(); ctx.advance(1 / 60); }
  assert.equal(a.voiceCount(), 0, 'everything stopped and was released');
});

test('muting the music leaves the effects on', () => {
  const ctx = fakeContext();
  const a = createAudio({ context: ctx });
  a.ensure();
  a.setMusicMuted(true);
  assert.equal(a.musicMuted, true);
  a.update();
  assert.equal(a.voiceCount(), 0, 'no music');
  a.sfx('shot');
  assert.ok(a.voiceCount() > 0, 'but shots sound');
  a.setMusicMuted(false);
  const before = a.voiceCount();
  a.update();
  assert.ok(a.voiceCount() > before, 'music is back');
});

test('the persistent sound setting mutes both effects and music', () => {
  const ctx = fakeContext();
  const a = createAudio({ context: ctx });
  a.ensure();
  a.setSoundMuted(true);
  assert.equal(a.soundMuted, true);
  a.update();
  a.sfx('shot');
  assert.equal(a.voiceCount(), 0);
  a.setSoundMuted(false);
  a.sfx('shot');
  assert.ok(a.voiceCount() > 0);
});

test('warm() builds everything once and stays silent; ensure() starts it', () => {
  const real = globalThis.AudioContext;
  let made = 0, resumed = 0;
  globalThis.AudioContext = function () { made++; return Object.assign(fakeContext(), { state: 'suspended', resume() { resumed++; this.state = 'running'; return Promise.resolve(); }, close: () => Promise.resolve() }); };
  try {
    const a = createAudio();
    assert.equal(a.warm(), true);
    assert.equal(a.warm(), true);
    a.update(); a.sfx('shot');
    assert.deepEqual([made, resumed, a.voiceCount()], [1, 0, 0]);
    a.ensure();
    a.sfx('shot');
    assert.deepEqual([made, resumed], [1, 1]);
    assert.ok(a.voiceCount() > 0);
    a.dispose();
  } finally {
    if (real) globalThis.AudioContext = real; else delete globalThis.AudioContext;
  }
});

test('without WebAudio the game runs silently', () => {
  const a = createAudio();
  assert.equal(a.ensure(), false);
  a.sfx('shot'); a.update(); a.scene('play'); a.setMusicMuted(true); a.dispose();
});
