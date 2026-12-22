// Cross-window messages without a network: BroadcastChannel when available, plus a
// localStorage "bus" key whose `storage` event reaches other windows (works on file:// too).
import { STORAGE_PREFIX } from './config.js';

export const BUS_KEY = `${STORAGE_PREFIX}bus`;

// Inside another site's page (itch.io) the browser gives the game and the window it opens separate storage
// and separate channels. There, and only there, the game sends the board what it needs with postMessage.
const embedded = (win) => { try { return !!win && win.top !== win; } catch { return true; } };

// shared: storage keys the board window needs a copy of.
export function createSync({ storage = null, win = null, shared = [] } = {}) {
  const listeners = new Set();
  const seen = [];
  let bc = null;
  let boardWin = null;                   // set only when embedded

  function remember(id) {
    seen.push(id);
    if (seen.length > 64) seen.shift();
  }

  function deliver(msg) {
    if (!msg || typeof msg !== 'object' || !msg.id || seen.includes(msg.id)) return;
    remember(msg.id);
    for (const fn of [...listeners]) {
      try { fn(msg); } catch (err) { console.error(err); }
    }
  }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('last-seen');
      bc.onmessage = (ev) => deliver(ev.data);
    }
  } catch {
    bc = null;
  }

  function onStorage(ev) {
    if (ev.key !== BUS_KEY || !ev.newValue) return;
    try { deliver(JSON.parse(ev.newValue)); } catch { /* ignore */ }
  }
  if (win) win.addEventListener('storage', onStorage);

  function toBoard(msg) {
    if (!boardWin || boardWin.closed) return;
    const store = {};
    for (const k of shared) store[k] = storage ? storage.getItem(k) : null;
    try { boardWin.postMessage({ lastSeen: 'news', msg, store }, win.location.origin); } catch { /* window went away */ }
  }
  function onMessage(ev) {
    const d = ev.data;
    if (!d || ev.origin !== win.location.origin) return;
    if (d.lastSeen === 'hello' && ev.source === boardWin) toBoard({ id: `hello-${Date.now()}`, type: 'hello' });
    else if (d.lastSeen === 'news' && win.opener && ev.source === win.opener && d.store) {
      for (const k of shared) if (typeof d.store[k] === 'string' && storage) { try { storage.setItem(k, d.store[k]); } catch { /* full */ } }
      deliver(d.msg);
    }
  }
  if (win) win.addEventListener('message', onMessage);

  return {
    post(type, data) {
      const msg = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`, type, data, ts: Date.now() };
      remember(msg.id);
      if (bc) { try { bc.postMessage(msg); } catch { /* ignore */ } }
      if (storage) { try { storage.setItem(BUS_KEY, JSON.stringify(msg)); } catch { /* ignore */ } }
      toBoard(msg);
      return msg;
    },
    // The game opened this board window / this board window is ready for news.
    linkBoard(w) { if (embedded(win)) boardWin = w; },
    hello() { if (win && win.opener) { try { win.opener.postMessage({ lastSeen: 'hello' }, win.location.origin); } catch { /* not ours */ } } },
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    listenerCount() {
      return listeners.size;
    },
    close() {
      if (bc) { try { bc.close(); } catch { /* ignore */ } }
      bc = null;
      if (win) {
        win.removeEventListener('storage', onStorage);
        win.removeEventListener('message', onMessage);
      }
      boardWin = null;
      listeners.clear();
    },
  };
}
