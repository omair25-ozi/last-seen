// All sound is synthesised with WebAudio: no audio files. Every voice disconnects itself when done,
// and the number of live voices is capped so a long booth day cannot pile up nodes.
const MAX_VOICES = 32;

export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  const voices = new Set();

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
    } catch {
      ctx = null;
      return false;
    }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(comp);
    comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < ch.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      ch[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    return true;
  }

  function ready() {
    return ctx && ctx.state !== 'closed' && voices.size < MAX_VOICES;
  }

  function finish(v) {
    voices.delete(v);
    for (const n of v.nodes) {
      try { n.disconnect(); } catch { /* already gone */ }
    }
  }

  function out(gainNode, pan) {
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      gainNode.connect(p);
      p.connect(master);
      return p;
    }
    gainNode.connect(master);
    return null;
  }

  function tone(freq, { type = 'sine', dur = 0.12, gain = 0.15, attack = 0.005, slide = null, pan = 0, delay = 0 } = {}) {
    if (!ready()) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    const p = out(g, pan);
    const v = { nodes: [osc, g, p].filter(Boolean) };
    voices.add(v);
    osc.onended = () => finish(v);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function noise({ dur = 0.2, gain = 0.15, freq = 1200, q = 1, type = 'bandpass', sweepTo = null, pan = 0, delay = 0 } = {}) {
    if (!ready()) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    const p = out(g, pan);
    const v = { nodes: [src, f, g, p].filter(Boolean) };
    voices.add(v);
    src.onended = () => finish(v);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  const run = (freqs, step, opts) => freqs.forEach((f, i) => tone(f, { type: 'triangle', dur: 0.2, gain: 0.12, ...opts, delay: ((opts && opts.delay) || 0) + i * step }));

  const SFX = {
    start() {
      tone(220, { type: 'sawtooth', dur: 0.35, gain: 0.08, slide: 880 });
      tone(660, { dur: 0.3, gain: 0.08, delay: 0.12, slide: 1320 });
    },
    intro() {
      noise({ dur: 0.35, gain: 0.2, freq: 300, sweepTo: 2600, q: 0.8 });
      tone(110, { type: 'sawtooth', dur: 0.3, gain: 0.12, delay: 0.12, slide: 55 });
    },
    beep({ high = false } = {}) {
      tone(high ? 1320 : 660, { type: 'square', dur: high ? 0.28 : 0.09, gain: high ? 0.1 : 0.07 });
      if (high) tone(1980, { type: 'triangle', dur: 0.28, gain: 0.07 });
    },
    shot() {
      noise({ dur: 0.05, gain: 0.55, freq: 5200, q: 0.5 });
      noise({ dur: 0.18, gain: 0.45, freq: 1800, sweepTo: 220, type: 'lowpass', q: 0.8 });
      tone(170, { type: 'triangle', dur: 0.12, gain: 0.35, attack: 0.002, slide: 45 });
    },
    hit({ big = false } = {}) {
      tone(big ? 1760 : 1175, { type: 'triangle', dur: big ? 0.28 : 0.13, gain: 0.2, delay: 0.02 });
      tone(big ? 2637 : 1760, { dur: big ? 0.4 : 0.12, gain: big ? 0.14 : 0.08, delay: 0.03 });
      if (big) noise({ dur: 0.25, gain: 0.1, freq: 7000, type: 'highpass', delay: 0.02 });
    },
    miss() { tone(190, { type: 'sawtooth', dur: 0.16, gain: 0.07, slide: 110, delay: 0.03 }); },
    expired() { tone(330, { dur: 0.1, gain: 0.05, slide: 220 }); },
    early() {
      tone(160, { type: 'square', dur: 0.14, gain: 0.09 });
      tone(120, { type: 'square', dur: 0.24, gain: 0.09, delay: 0.13 });
    },
    swallow() { noise({ dur: 0.5, gain: 0.18, freq: 1600, sweepTo: 200, type: 'lowpass', q: 0.7 }); },
    burst() {
      noise({ dur: 0.55, gain: 0.4, freq: 240, sweepTo: 3200, type: 'lowpass', q: 0.7 });
      tone(90, { dur: 0.3, gain: 0.25, slide: 40 });
    },
    footstep({ pan = 0 } = {}) {
      noise({ dur: 0.08, gain: 0.6, freq: 420, q: 1.4, pan });
      tone(95, { dur: 0.08, gain: 0.25, slide: 55, pan });
      noise({ dur: 0.08, gain: 0.5, freq: 520, q: 1.4, pan, delay: 0.17 });
      tone(105, { dur: 0.08, gain: 0.22, slide: 60, pan, delay: 0.17 });
    },
    peek() { noise({ dur: 0.1, gain: 0.22, freq: 1500, sweepTo: 3000, q: 1.2, pan: 0.2 }); },
    drillEnd() { run([523, 784], 0.09, { dur: 0.22 }); },
    bar({ n = 0 } = {}) {
      tone(300 + n * 90, { type: 'sawtooth', dur: 0.6, gain: 0.07, slide: 620 + n * 200 });
      tone(880 + n * 220, { type: 'triangle', dur: 0.2, gain: 0.12, delay: 0.6 });
    },
    fanfare({ ovr = 0 } = {}) {
      noise({ dur: 0.4, gain: 0.35, freq: 900, sweepTo: 120, type: 'lowpass', q: 0.7 });
      tone(65, { dur: 0.5, gain: 0.4, slide: 40 });
      run(ovr >= 70 ? [523, 659, 784, 1047, 1319] : ovr >= 50 ? [523, 659, 784, 1047] : [523, 659, 784], 0.1, { dur: 0.34, gain: 0.15, delay: 0.05 });
    },
    key() { tone(990, { type: 'triangle', dur: 0.04, gain: 0.07 }); },
    submit() { run([784, 1047, 1568], 0.08, { dur: 0.18 }); },
    error() { tone(220, { type: 'square', dur: 0.15, gain: 0.06 }); },
  };

  return {
    ensure,
    sfx(name, opts) {
      const fn = SFX[name];
      if (!fn || !ready()) return;
      try { fn(opts); } catch { /* never let sound break the game */ }
    },
    voiceCount: () => voices.size,
    dispose() {
      for (const v of [...voices]) finish(v);
      if (ctx) ctx.close().catch(() => {});
      ctx = null;
    },
  };
}
