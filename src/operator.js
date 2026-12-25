import { STORAGE_PREFIX } from './config.js';
import { BENCHMARK_KEY, SAMPLE_BENCHMARK_LABEL, readBenchmark, readJSON } from './leaderboard.js';
import { toggleRecording, isRecording, openBoardWindow } from './operator-hooks.js';
import { titleName } from './skin.js';

export const OPERATOR_SETTINGS_KEY = `${STORAGE_PREFIX}operator`;
export const OPERATOR_STATS_KEY = `${STORAGE_PREFIX}operator-stats`;
const DEFAULT_SETTINGS = { soundOn: true, readsPerRun: 9, takeHome: true }; // takeHome: the QR code on the card and on the second screen
const CSV_HEADER = 'initials,score,timing ms,read px,baited,title,level,reads,date-time UTC,local date-time';

const cleanSettings = (value) => ({
  soundOn: typeof value?.soundOn === 'boolean' ? value.soundOn : DEFAULT_SETTINGS.soundOn,
  readsPerRun: value?.readsPerRun === 6 ? 6 : 9,
  takeHome: value?.takeHome !== false,
});

export const takeHomeOn = (storage) => cleanSettings(readJSON(storage, OPERATOR_SETTINGS_KEY, DEFAULT_SETTINGS)).takeHome;

export function createOperatorSettings(storage, onStorageError = null) {
  let settings = cleanSettings(readJSON(storage, OPERATOR_SETTINGS_KEY, DEFAULT_SETTINGS, onStorageError));
  const notifyError = (key, error) => onStorageError?.({ key, error });
  function write(key, value) {
    try {
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      notifyError(key, error);
      return false;
    }
  }
  return {
    get: () => ({ ...settings }),
    update(patch) {
      settings = cleanSettings({ ...settings, ...patch });
      write(OPERATOR_SETTINGS_KEY, settings);
      return this.get();
    },
    getBenchmark: () => readBenchmark(storage, onStorageError),
    setBenchmark({ source = 'sample', name = 'PRO', timingMs = 0, readPx = 0, score = 0, readsPerRun = settings.readsPerRun }) {
      const mode = source === 'real' ? 'real' : 'sample';
      const initials = String(name).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
      const benchmark = {
        source: mode, name: mode === 'real' ? initials : 'PRO', timingMs: Number(timingMs), readPx: Number(readPx),
        score: Number(score), readsPerRun: readsPerRun === 6 ? 6 : 9,
      };
      if ((mode === 'real' && initials.length !== 3)
        || !Number.isInteger(benchmark.timingMs) || !Number.isInteger(benchmark.readPx)
        || !Number.isInteger(benchmark.score) || benchmark.score < 0) return null;
      return write(BENCHMARK_KEY, benchmark) ? readBenchmark(storage) : null;
    },
  };
}

const emptyDay = () => ({ sessions: 0, ended: 0, duration: 0, abandoned: 0, updated: 0 });
function safeDay(day) {
  return {
    ...emptyDay(),
    ...(day && typeof day === 'object' ? day : {}),
  };
}

export function createOperatorStats(storage, onStorageError = null) {
  function load() {
    const data = readJSON(storage, OPERATOR_STATS_KEY, null, onStorageError);
    return data && typeof data === 'object' && data.days && typeof data.days === 'object' ? data : { days: {} };
  }
  function change(day, fn) {
    const data = load();
    const entry = safeDay(data.days[day]);
    fn(entry);
    entry.updated = Date.now();
    data.days[day] = entry;
    for (const key of Object.keys(data.days).sort().slice(0, -7)) delete data.days[key];
    try { storage.setItem(OPERATOR_STATS_KEY, JSON.stringify(data)); } catch (error) { onStorageError?.({ key: OPERATOR_STATS_KEY, error }); }
    return entry;
  }
  return {
    start(day) { change(day, (entry) => { entry.sessions++; }); },
    finish(day, seconds, abandoned = false) {
      change(day, (entry) => {
        entry.ended++;
        entry.duration += Math.max(0, Number(seconds) || 0);
        if (abandoned) entry.abandoned++;
      });
    },
    get(day) {
      const entry = safeDay(load().days[day]);
      return {
        sessions: entry.sessions,
        averageSeconds: entry.ended ? Math.round(entry.duration / entry.ended) : 0,
        abandoned: entry.abandoned,
      };
    },
  };
}

const csvField = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function toCSV(entries) {
  const rows = entries.map((entry) => {
    const date = Number.isFinite(entry.t) ? new Date(entry.t) : null;
    const validDate = date && Number.isFinite(date.getTime()) ? date : null;
    const offset = validDate ? -validDate.getTimezoneOffset() : 0;
    const sign = offset >= 0 ? '+' : '-';
    const pad = (value) => String(value).padStart(2, '0');
    const local = validDate
      ? `${validDate.getFullYear()}-${pad(validDate.getMonth() + 1)}-${pad(validDate.getDate())}T${pad(validDate.getHours())}:${pad(validDate.getMinutes())}:${pad(validDate.getSeconds())}.${String(validDate.getMilliseconds()).padStart(3, '0')}${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`
      : '';
    const shownTitle = entry.titleText || titleName(entry.r) || String(entry.r || 'UNKNOWN');
    return [
      entry.i || '---', entry.s, entry.m, entry.d, entry.b, shownTitle, entry.l, entry.n === 6 ? 6 : 9,
      validDate ? validDate.toISOString() : '', local,
    ].map(csvField).join(',');
  });
  return [CSV_HEADER, ...rows].join('\r\n');
}

export function benchmarkLabel(benchmark) {
  if (!benchmark) return 'PRO BOT';
  return benchmark.source === 'sample' ? SAMPLE_BENCHMARK_LABEL : String(benchmark.name || benchmark.label || '').toUpperCase().slice(0, 3);
}

export function cornerGesture(onOpen, now = () => Date.now()) {
  let first = 0;
  let count = 0;
  return () => {
    const t = now();
    if (!count || t - first > 3000) { first = t; count = 1; }
    else count++;
    if (count < 5) return false;
    first = 0;
    count = 0;
    onOpen();
    return true;
  };
}

export function storageBytes(storage) {
  try {
    if (typeof storage.bytes === 'function') return storage.bytes();
    let bytes = 0;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      const value = storage.getItem(key) || '';
      bytes += String(key).length + value.length;
    }
    return bytes;
  } catch { return 0; }
}

export function createOperatorPanel({ doc, win, app, storage, audio, setSkin, getSkin, openBoard, now = () => Date.now() }) {
  const panel = doc.getElementById('operator');
  if (!panel) return { open() {}, close() {}, toggle() {}, cornerClick() {}, frame() {}, detach() {} };
  const $ = (id) => doc.getElementById(id);
  const status = $('op-status');
  const statsNode = $('op-stats');
  const mode = $('op-benchmark-source');
  const name = $('op-benchmark-name');
  const timing = $('op-benchmark-timing');
  const read = $('op-benchmark-read');
  const score = $('op-benchmark-score');
  const settings = app.operatorSettings;
  let confirmClearUntil = 0;
  let lastStats = -Infinity;
  let closed = true;

  function renderSettings() {
    const current = settings.get();
    const benchmark = settings.getBenchmark();
    for (const button of panel.querySelectorAll('[data-reads]')) button.classList.toggle('on', Number(button.dataset.reads) === current.readsPerRun);
    $('op-sound').textContent = `SOUND: ${current.soundOn ? 'ON' : 'OFF'}`;
    $('op-qr').textContent = `QR CODE: ${app.fixedSeed ? 'OFF (FIXED SEED)' : current.takeHome ? 'ON' : 'OFF'}`;
    $('op-skin').textContent = `SKIN: ${getSkin() === 'debug' ? 'DEBUG MODE' : 'CLASSIC'}`;
    mode.value = benchmark?.source || 'sample';
    name.value = benchmark?.name || 'PRO';
    name.disabled = mode.value === 'sample';
    timing.value = benchmark?.timingMs ?? 0;
    read.value = benchmark?.readPx ?? 0;
    score.value = benchmark?.score ?? 0;
    $('op-record').textContent = isRecording() ? 'STOP RECORDING' : 'RECORD CLIP';
    status.textContent = app.storageError || '';
  }

  function renderStats() {
    const stats = app.operatorStats.get(app.day);
    statsNode.textContent = `SESSIONS TODAY  ${stats.sessions}     AVERAGE LENGTH  ${stats.averageSeconds} s     ABANDONED  ${stats.abandoned}     STORAGE  ${(storageBytes(storage) / 1024).toFixed(1)} KB`;
  }

  function open() {
    if (!closed) return;
    closed = false;
    panel.hidden = false;
    app.setPaused(true);
    renderSettings();
    renderStats();
    panel.focus?.();
  }

  function close() {
    if (closed) return;
    closed = true;
    confirmClearUntil = 0;
    panel.hidden = true;
    $('op-clear-today').textContent = "CLEAR TODAY'S BOARD";
    app.setPaused(false);
  }

  function toggle() { if (closed) open(); else close(); }

  function onClick(event) {
    const button = event.target.closest?.('[data-op]');
    if (!button) return;
    button.blur?.();
    const action = button.dataset.op;
    if (action === 'close') close();
    else if (action === 'title') { app.toAttract(); close(); } // the run of somebody who walked away
    else if (action === 'record') { toggleRecording(); renderSettings(); }
    else if (action === 'board') (openBoard || openBoardWindow)();
    else if (action === 'sound') {
      const current = settings.get();
      const next = settings.update({ soundOn: !current.soundOn });
      audio.setSoundMuted(!next.soundOn);
      renderSettings();
    } else if (action === 'qr') {
      settings.update({ takeHome: !settings.get().takeHome });
      app.events.emit('leaderboard', { seed: app.day });
      renderSettings();
    } else if (action === 'reads') {
      settings.update({ readsPerRun: Number(button.dataset.reads) });
      app.readsChanged?.();
      renderSettings();
    } else if (action === 'skin') {
      setSkin(getSkin() === 'debug' ? 'default' : 'debug');
      renderSettings();
    } else if (action === 'save-benchmark') {
      const benchmark = settings.setBenchmark({
        source: mode.value, name: name.value, timingMs: Number(timing.value), readPx: Number(read.value),
        score: Number(score.value), readsPerRun: settings.get().readsPerRun,
      });
      status.textContent = benchmark ? `SAVED: ${benchmarkLabel(benchmark)}` : 'CHECK THE BENCHMARK VALUES';
    } else if (action === 'clear-today') {
      const t = now();
      if (t >= confirmClearUntil) {
        confirmClearUntil = t + 5000;
        button.textContent = 'CLICK AGAIN TO CLEAR TODAY';
        return;
      }
      confirmClearUntil = 0;
      button.textContent = "CLEAR TODAY'S BOARD";
      const cleared = app.clearTodayBoard();
      status.textContent = cleared ? "TODAY'S SCORES CLEARED; ALL-TIME IS KEPT" : app.storageError || 'COULD NOT CLEAR TODAY\'S SCORES';
    } else if (action === 'export') {
      const csv = toCSV(app.leaderboard.all());
      if (!win.Blob || !win.URL?.createObjectURL) { status.textContent = 'CSV DOWNLOAD IS NOT AVAILABLE'; return; }
      const url = win.URL.createObjectURL(new win.Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = doc.createElement('a');
      link.href = url;
      link.download = `last-seen-scores-${app.day}.csv`;
      link.click();
      win.setTimeout(() => win.URL.revokeObjectURL(url), 1000);
      status.textContent = 'CSV EXPORTED';
    }
  }

  function onChange(event) {
    if (event.target === mode) {
      name.disabled = mode.value === 'sample';
      if (mode.value === 'sample') name.value = 'PRO';
    }
  }

  function onStorageError() { status.textContent = app.storageError || 'STORAGE WRITE FAILED'; }
  panel.addEventListener('click', onClick);
  panel.addEventListener('change', onChange);
  const offStorage = app.events.on('storage-error', onStorageError);
  const offPause = app.events.on('paused', ({ paused }) => { if (!paused && !closed) close(); });
  return {
    open, close, toggle,
    cornerClick: cornerGesture(open),
    frame() {
      const t = now();
      if (confirmClearUntil && t >= confirmClearUntil) {
        confirmClearUntil = 0;
        $('op-clear-today').textContent = "CLEAR TODAY'S BOARD";
      }
      if (!closed && t - lastStats > 1000) { lastStats = t; renderStats(); }
    },
    detach() {
      close();
      panel.removeEventListener('click', onClick);
      panel.removeEventListener('change', onChange);
      offStorage();
      offPause();
    },
  };
}