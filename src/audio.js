// All sound is synthesised with WebAudio: no audio files.
//   effects -> sfx bus --------------> master -> limiter -> speakers
//        \-> room (convolver) --/        |
//   music -> music bus -> duck ----------/
// Every voice disconnects itself when done and the number of live voices is capped, so a long booth day
// cannot pile up nodes. Music is scheduled from update(), once per frame: no timers.
import { playStep, STEP, STEPS } from './music.js';

const MAX_VOICES = 64;
const MAX_MUSIC_VOICES = 64;
const VOLUME = 0.7;
const MUSIC = { attract: 0.42, play: 0.24, card: 0.24 }; // music level per screen
const LOOKAHEAD = 0.25;                  // seconds of music scheduled ahead of the clock

// context: only for tests that render offline.
export function createAudio({ context = null } = {}) {
  let ctx = null;
  let bus = null;                        // { sfx, room, music, duck, master, limiter }
  let tap = null;                        // a copy of the sound for the clip recorder
  let noiseBuf = null;
  let muted = false;
  let soundMuted = false;
  let sceneName = 'attract';
  let step = 0;
  let nextStep = 0;
  const voices = new Set();
  const musicVoices = new Set();

  function noiseBuffer(seconds, channels, shape) {
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(channels, n, ctx.sampleRate);
    let seed = 12345;
    for (let c = 0; c < channels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < n; i++) {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        d[i] = ((seed / 0x7fffffff) * 2 - 1) * shape(i / n);
      }
    }
    return buf;
  }

  function gain(value, to) {
    const g = ctx.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  }

  function build() {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    limiter.connect(ctx.destination);
    const master = gain(VOLUME, limiter);
    const room = ctx.createConvolver();
    room.buffer = noiseBuffer(0.55, 2, (u) => Math.pow(1 - u, 3.2) * (u < 0.012 ? 0 : 1)); // a small arena
    room.connect(gain(0.5, master));
    const duck = gain(1, master);
    bus = { limiter, master, room, duck, sfx: gain(1, master), music: gain(muted ? 0 : MUSIC[sceneName], duck) };
    noiseBuf = noiseBuffer(1, 1, () => 1);
  }

  // Builds everything without making a sound. This is the slow part (0.2 s), so it runs on the first mouse move over
  // the title screen, where nobody notices, and not on a shot.
  function warm() {
    if (ctx) return true;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!context && !AC) return false;
    try {
      ctx = context || new AC();
      build();
    } catch {
      ctx = null;
      return false;
    }
    return true;
  }

  // Must be called from a click or key press: browsers keep audio off until then.
  function ensure() {
    if (!warm()) return false;
    if (ctx.state === 'suspended' && !context) ctx.resume().catch(() => {});
    return true;
  }

  function voice(set, src, nodes, t, dur) {
    const v = { nodes: [src, ...nodes] };
    set.add(v);
    src.onended = () => finish(set, v);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  function finish(set, v) {
    set.delete(v);
    for (const n of v.nodes) {
      try { n.disconnect(); } catch { /* already gone */ }
    }
  }

  function envelope(t, dur, peak, attack) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
    return g;
  }

  // Connects an effect to the sfx bus, optionally panned, and sends `wet` of it to the room.
  function out(node, pan, wet, nodes) {
    let last = node;
    if (pan && ctx.createStereoPanner) {
      last = ctx.createStereoPanner();
      last.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(last);
      nodes.push(last);
    }
    last.connect(bus.sfx);
    if (wet) {
      const send = gain(wet, bus.room);
      last.connect(send);
      nodes.push(send);
    }
  }

  function tone(freq, { type = 'sine', dur = 0.12, gain: g0 = 0.15, attack = 0.005, slide = null, pan = 0, delay = 0, wet = 0 } = {}) {
    if (voices.size >= MAX_VOICES) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const g = envelope(t, dur, g0, attack);
    osc.connect(g);
    const nodes = [g];
    out(g, pan, wet, nodes);
    voice(voices, osc, nodes, t, dur);
  }

  function noise({ dur = 0.2, gain: g0 = 0.15, attack = 0.004, freq = 1200, q = 1, type = 'bandpass', slide = null, pan = 0, delay = 0, wet = 0 } = {}) {
    if (voices.size >= MAX_VOICES) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + dur);
    f.Q.value = q;
    const g = envelope(t, dur, g0, attack);
    src.connect(f);
    f.connect(g);
    const nodes = [f, g];
    out(g, pan, wet, nodes);
    voice(voices, src, nodes, t, dur);
  }

  const run = (freqs, gap, opts = {}) => freqs.forEach((f, i) => tone(f, { type: 'triangle', dur: 0.2, gain: 0.12, wet: 0.2, ...opts, delay: (opts.delay || 0) + i * gap }));
  const vary = (amount) => 1 + (Math.random() * 2 - 1) * amount; // so no two shots sound the same

  function ting() {                      // metal, and a thud under it
    const p = vary(0.03);
    for (const [f, g, d] of [[2093, 0.13, 0.22], [3150, 0.08, 0.16], [4710, 0.045, 0.1]]) tone(f * p, { dur: d, gain: g, attack: 0.001, delay: 0.03, wet: 0.35 });
    tone(120, { dur: 0.1, gain: 0.4, slide: 60, delay: 0.02 });
  }

  // ---------- music instruments (music.js decides what they play) ----------
  function note(type, freq, t, dur, level, cutoff, { detune = 0, attack = 0.005, cutTo = null, wet = 0 } = {}) {
    if (musicVoices.size >= MAX_MUSIC_VOICES) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    if (cutTo) f.frequency.exponentialRampToValueAtTime(cutTo, t + dur);
    const g = envelope(t, dur, level, attack);
    osc.connect(f);
    f.connect(g);
    g.connect(bus.music);
    const nodes = [f, g];
    if (wet) {
      const send = gain(wet, bus.music);
      const echo = ctx.createDelay(1);
      echo.delayTime.value = STEP * 3;
      g.connect(echo);
      echo.connect(send);
      nodes.push(send, echo);
    }
    voice(musicVoices, osc, nodes, t, dur + (wet ? STEP * 3 : 0));
  }
  function hiss(t, dur, level, freq) {
    if (musicVoices.size >= MAX_MUSIC_VOICES) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = freq;
    const g = envelope(t, dur, level, 0.002);
    src.connect(f);
    f.connect(g);
    g.connect(bus.music);
    voice(musicVoices, src, [f, g], t, dur);
  }
  const synth = {
    pad(freq, t, dur) { for (const d of [-9, 9]) note('sawtooth', freq, t, dur, 0.055, 700, { detune: d, attack: 0.25, cutTo: 1100 }); },
    bass(freq, t, dur) { note('sawtooth', freq, t, dur, 0.34, 900, { cutTo: 180 }); note('sine', freq, t, dur, 0.28, 400); },
    lead(freq, t, dur) { note('square', freq, t, dur, 0.075, 2600, { cutTo: 900, wet: 0.45 }); },
    kick(t) {
      if (musicVoices.size >= MAX_MUSIC_VOICES) return;
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      const g = envelope(t, 0.2, 0.6, 0.002);
      osc.connect(g);
      g.connect(bus.music);
      voice(musicVoices, osc, [g], t, 0.2);
    },
    snare(t) { hiss(t, 0.16, 0.16, 1800); },
    hat(t, level, dur) { hiss(t, dur, 0.07 * level, 7500); },
  };

  const SFX = {
    intro() {
      noise({ dur: 0.32, gain: 0.3, freq: 300, slide: 3200, q: 0.8, wet: 0.3 });
      tone(110, { type: 'sawtooth', dur: 0.3, gain: 0.16, delay: 0.1, slide: 50, wet: 0.4 });
    },
    turn() { run([659, 988], 0.09, { type: 'square', dur: 0.12, gain: 0.07 }); },
    // The last cloud: everything rises, then the floor drops.
    finale() {
      noise({ dur: 0.75, gain: 0.3, attack: 0.5, freq: 260, slide: 5200, q: 0.7, wet: 0.3 });
      tone(55, { type: 'sawtooth', dur: 0.75, gain: 0.16, attack: 0.4, slide: 165, wet: 0.3 });
      tone(70, { dur: 0.8, gain: 0.7, slide: 30, delay: 0.72 });
      run([523, 659, 784, 1047, 1319], 0.07, { type: 'sawtooth', dur: 0.5, gain: 0.06, delay: 0.72, wet: 0.6 });
    },
    // One more name on the board is behind you.
    pass() { run([880, 1175, 1760], 0.07, { type: 'square', dur: 0.12, gain: 0.05, delay: 0.62, wet: 0.4 }); },
    // step 0, 1, 2 rise in pitch; now is the strong one. heart: a heartbeat under the count of the last cloud.
    beep({ step: n = 0, now = false, heart = false } = {}) {
      if (heart) for (const [t, g] of [[0, 0.75], [0.2, 0.45]]) tone(74, { dur: 0.16, gain: g, attack: 0.004, slide: 38, delay: t });
      if (now) {
        tone(1047, { type: 'square', dur: 0.34, gain: 0.13, wet: 0.35 });
        tone(1568, { type: 'triangle', dur: 0.34, gain: 0.16, wet: 0.35 });
        tone(131, { dur: 0.22, gain: 0.35, slide: 60 });
        return;
      }
      const f = [440, 554, 659][Math.min(2, n)];
      tone(f, { type: 'square', dur: 0.1, gain: 0.09, wet: 0.15 });
      tone(f / 4, { dur: 0.12, gain: 0.25, slide: f / 8 });
    },
    shot() {
      const p = vary(0.07);
      noise({ dur: 0.045, gain: 1.1, attack: 0.001, freq: 3800 * p, q: 0.4, type: 'highpass', wet: 0.5 });     // crack
      noise({ dur: 0.16, gain: 0.8, attack: 0.001, freq: 2400 * p, slide: 260, q: 0.7, type: 'lowpass', wet: 0.7 }); // body and room tail
      tone(165 * p, { dur: 0.17, gain: 0.85, attack: 0.002, slide: 42 });                                        // thump
      for (const [t, f] of [[0.3, 4300], [0.39, 3700], [0.45, 4900]]) tone(f * p, { dur: 0.06, gain: 0.05, attack: 0.001, delay: t, wet: 0.3, pan: 0.25 }); // the shell on the floor
    },
    // One sound per result. The first four play when the smoke clears.
    head() {
      ting();
      run([1047, 1319, 1568, 2093], 0.055, { dur: 0.26, gain: 0.13, delay: 0.07, wet: 0.5 });
    },
    hit() { ting(); },
    close() { noise({ dur: 0.2, gain: 0.45, attack: 0.02, freq: 2600, slide: 900, q: 2.5, delay: 0.03 }); tone(520, { type: 'triangle', dur: 0.14, gain: 0.16, slide: 440, delay: 0.05 }); },
    miss() { tone(190, { type: 'sawtooth', dur: 0.18, gain: 0.16, slide: 105, delay: 0.05 }); },
    late() { for (const [t, f] of [[0, 330], [0.14, 262], [0.28, 196]]) tone(f, { type: 'triangle', dur: 0.2, gain: 0.2, delay: t }); },
    early() {
      tone(160, { type: 'square', dur: 0.14, gain: 0.11 });
      tone(120, { type: 'square', dur: 0.24, gain: 0.11, delay: 0.13 });
    },
    bait() {
      for (const f of [116, 123]) tone(f, { type: 'sawtooth', dur: 0.42, gain: 0.17, attack: 0.01, delay: 0.05, wet: 0.2 }); // buzzer
      tone(58, { type: 'square', dur: 0.42, gain: 0.1, delay: 0.05 });
    },
    streak({ n = 3 } = {}) { run([784, 988, 1175].map((f) => f * Math.pow(2, Math.min(6, n - 3) / 12)), 0.06, { type: 'square', dur: 0.14, gain: 0.055, delay: 0.32, wet: 0.4 }); },
    hiss() { noise({ dur: 0.9, gain: 0.09, attack: 0.25, freq: 3600, slide: 1900, q: 0.6 }); },
    swallow() { noise({ dur: 0.6, gain: 0.22, attack: 0.05, freq: 1600, slide: 200, type: 'lowpass', q: 0.7, wet: 0.2 }); },
    burst() {
      noise({ dur: 0.6, gain: 0.5, attack: 0.03, freq: 220, slide: 3600, type: 'lowpass', q: 0.8, wet: 0.4 });
      tone(85, { dur: 0.35, gain: 0.45, slide: 36 });
    },
    footstep({ pan = 0 } = {}) {
      for (const [delay, f] of [[0, 420], [0.17, 500]]) {
        noise({ dur: 0.08, gain: 0.6, freq: f, q: 1.4, pan, delay, wet: 0.25 });
        tone(f / 4.4, { dur: 0.08, gain: 0.3, slide: f / 8, pan, delay });
      }
    },
    // One foot. The decoy's are louder: that is the bait.
    step({ pan = 0, loud = false } = {}) {
      const f = 430 * vary(0.12);
      noise({ dur: 0.08, gain: loud ? 1 : 0.4, freq: f, q: 1.4, pan, wet: 0.25 });
      tone(f / 4.4, { dur: 0.08, gain: loud ? 0.5 : 0.2, slide: f / 8, pan });
    },
    breakout({ pan = 0 } = {}) { noise({ dur: 0.3, gain: 0.8, attack: 0.03, freq: 600, slide: 2400, q: 1.2, pan, wet: 0.2 }); }, // the decoy leaves the smoke
    runEnd() { run([523, 784, 1047], 0.08, { dur: 0.24, gain: 0.13 }); },
    // One read lands in the truth replay.
    mark({ band = 'miss' } = {}) { tone({ head: 1319, hit: 1047, close: 784 }[band] || 330, { type: 'triangle', dur: 0.14, gain: 0.2, attack: 0.002, wet: 0.3 }); },
    sting({ percent = 0 } = {}) {          // the numbers land
      noise({ dur: 0.5, gain: 0.5, freq: 1200, slide: 110, type: 'lowpass', q: 0.7, wet: 0.7 });
      tone(65, { dur: 0.6, gain: 0.6, slide: 36 });
      const tune = percent >= 60 ? [440, 523, 659, 880, 1047, 1319] : percent >= 35 ? [440, 523, 659, 880] : [440, 523, 659];
      run(tune, 0.09, { type: 'sawtooth', dur: 0.3, gain: 0.07, delay: 0.04, wet: 0.5 });
      run(tune.slice(-3).map((f) => f / 2), 0, { dur: 1.1, gain: 0.1, delay: 0.04 + tune.length * 0.09, wet: 0.6 });
    },
    key() { tone(990, { type: 'triangle', dur: 0.06, gain: 0.25 }); },
    submit() { run([784, 1047, 1568], 0.08, { dur: 0.2, gain: 0.14, wet: 0.4 }); },
    error() { tone(220, { type: 'square', dur: 0.18, gain: 0.2 }); },
  };
  const QUIET = new Set(['key', 'hiss', 'step', 'mark']); // these do not push the music down

  function setMusicLevel() {
    if (bus) bus.music.gain.setTargetAtTime(muted || soundMuted ? 0 : MUSIC[sceneName], ctx.currentTime, 0.15);
  }

  return {
    warm,
    ensure,
    sfx(name, opts) {
      if (soundMuted || !SFX[name] || !ctx || (ctx.state !== 'running' && !context)) return;
      try {
        SFX[name](opts);
        if (!QUIET.has(name)) {
          const t = ctx.currentTime;
          bus.duck.gain.cancelScheduledValues(t);
          bus.duck.gain.setTargetAtTime(0.35, t, 0.015);
          bus.duck.gain.setTargetAtTime(1, t + 0.18, 0.22);
        }
      } catch { /* never let sound break the game */ }
    },
    // Which screen the music plays for: attract, play or card.
    scene(name) {
      sceneName = name in MUSIC ? name : 'attract';
      setMusicLevel();
    },
    // Call once per frame: schedules the next notes a little ahead of the audio clock.
    update() {
      if (!ctx || muted || soundMuted || (ctx.state !== 'running' && !context)) return;
      const now = ctx.currentTime;
      if (nextStep < now) nextStep = now + 0.05; // first note, or the tab was asleep
      while (nextStep < now + LOOKAHEAD) {
        playStep(synth, step, nextStep, sceneName === 'attract');
        step = (step + 1) % STEPS;
        nextStep += STEP;
      }
    },
    setMusicMuted(m) {
      muted = !!m;
      setMusicLevel();
    },
    get musicMuted() { return muted; },
    setSoundMuted(m) {
      soundMuted = !!m;
      setMusicLevel();
    },
    get soundMuted() { return soundMuted; },
    // Calls fn once sound is really playing: now, or after the first click or key press.
    whenRunning(fn) {
      if (!ensure() || ctx.state === 'running') { fn(); return; }
      const c = ctx;
      c.addEventListener('statechange', function check() {
        if (c.state !== 'running') return;
        c.removeEventListener('statechange', check);
        fn();
      });
    },
    // Everything the speakers get, as a MediaStreamTrack for the clip recorder.
    recordTrack() {
      if (!ensure() || !ctx.createMediaStreamDestination) return null;
      if (!tap) {
        tap = ctx.createMediaStreamDestination();
        bus.limiter.connect(tap);
      }
      return tap.stream.getAudioTracks()[0] || null;
    },
    voiceCount: () => voices.size + musicVoices.size,
    names: () => Object.keys(SFX),
    dispose() {
      for (const set of [voices, musicVoices]) for (const v of [...set]) finish(set, v);
      if (ctx && !context) ctx.close().catch(() => {});
      ctx = null;
      bus = null;
      tap = null;
    },
  };
}
