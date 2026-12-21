// All sound is synthesised with WebAudio: no audio files. Every voice disconnects itself when done,
// and the number of live voices is capped so a long booth day cannot pile up nodes.
const MAX_VOICES = 32;

export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let muted = false;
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
    master.gain.value = muted ? 0 : 0.55;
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
    return ctx && ctx.state !== 'closed' && !muted && voices.size < MAX_VOICES;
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

  const NOTES = { C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5, E6: 1318.5, G6: 1568, C7: 2093 };

  const SFX = {
    start() {
      tone(330, { type: 'triangle', dur: 0.25, gain: 0.14, slide: 990 });
      tone(660, { type: 'sine', dur: 0.3, gain: 0.08, delay: 0.12, slide: 1320 });
    },
    round() { tone(880, { type: 'triangle', dur: 0.08, gain: 0.07 }); },
    appear() { tone(620, { type: 'triangle', dur: 0.12, gain: 0.12, slide: 930 }); },
    blip() { tone(1320, { type: 'sine', dur: 0.045, gain: 0.045 }); },
    fog() {
      noise({ dur: 0.45, gain: 0.16, freq: 2400, sweepTo: 180, type: 'lowpass', q: 0.7 });
      tone(240, { type: 'sine', dur: 0.4, gain: 0.1, slide: 110 });
    },
    tick({ left = 3 } = {}) {
      const f = left <= 0 ? 1760 : left <= 2 ? 1175 : 880;
      tone(f, { type: 'square', dur: 0.035, gain: left <= 2 ? 0.05 : 0.03 });
    },
    ringClosed() { tone(1760, { type: 'triangle', dur: 0.12, gain: 0.08 }); },
    ping({ pan = 0 } = {}) {
      // two footsteps on the side the enemy went
      noise({ dur: 0.07, gain: 0.5, freq: 700, q: 1.6, pan });
      noise({ dur: 0.07, gain: 0.45, freq: 900, q: 1.6, pan, delay: 0.16 });
      tone(420, { type: 'triangle', dur: 0.12, gain: 0.08, pan });
    },
    lock() {
      tone(1046, { type: 'square', dur: 0.05, gain: 0.06 });
      tone(1568, { type: 'square', dur: 0.06, gain: 0.05, delay: 0.04 });
    },
    grade({ grade = 'MISS', streak = 0, delay = 0 } = {}) {
      const d = delay;
      if (grade === 'PERFECT') {
        [NOTES.C6, NOTES.E6, NOTES.G6, NOTES.C7].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.22, gain: 0.12, delay: d + i * 0.06 }));
        noise({ dur: 0.5, gain: 0.08, freq: 7000, type: 'highpass', delay: d + 0.1 });
      } else if (grade === 'GREAT') {
        [NOTES.C6, NOTES.E6, NOTES.G6].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.18, gain: 0.11, delay: d + i * 0.06 }));
      } else if (grade === 'GOOD') {
        [NOTES.C6, NOTES.E6].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.16, gain: 0.1, delay: d + i * 0.07 }));
      } else if (grade === 'CLOSE') {
        tone(NOTES.E5, { type: 'triangle', dur: 0.18, gain: 0.1, delay: d });
      } else {
        tone(180, { type: 'sawtooth', dur: 0.3, gain: 0.07, slide: 90, delay: d });
      }
      if (streak >= 3 && grade !== 'MISS' && grade !== 'CLOSE') tone(NOTES.G6 * (1 + Math.min(streak, 8) * 0.03), { type: 'sine', dur: 0.12, gain: 0.06, delay: d + 0.25 });
    },
    late() { tone(150, { type: 'square', dur: 0.25, gain: 0.06, slide: 100 }); },
    over({ rank = 'ROOKIE' } = {}) {
      const seq = rank === 'ORACLE' || rank === 'HUNTER' ? [NOTES.C5, NOTES.E5, NOTES.G5, NOTES.C6, NOTES.E6] : [NOTES.C5, NOTES.E5, NOTES.G5];
      seq.forEach((f, i) => tone(f, { type: 'triangle', dur: 0.28, gain: 0.11, delay: i * 0.1 }));
    },
    key() { tone(990, { type: 'triangle', dur: 0.04, gain: 0.05 }); },
    submit() { [NOTES.G5, NOTES.C6].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.15, gain: 0.1, delay: i * 0.08 })); },
    error() { tone(220, { type: 'square', dur: 0.15, gain: 0.05 }); },
    ui() { tone(760, { type: 'triangle', dur: 0.04, gain: 0.05 }); },
  };

  return {
    ensure,
    sfx(name, opts) {
      const fn = SFX[name];
      if (!fn || !ready()) return;
      try { fn(opts); } catch { /* never let sound break the game */ }
    },
    setMuted(m) {
      muted = !!m;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
    },
    isMuted: () => muted,
    voiceCount: () => voices.size,
    dispose() {
      for (const v of [...voices]) finish(v);
      if (ctx) ctx.close().catch(() => {});
      ctx = null;
    },
  };
}
