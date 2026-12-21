// Cross-window messages without a network: BroadcastChannel when available, plus a
// localStorage "bus" key whose `storage` event reaches other windows (works on file:// too).
import { STORAGE_PREFIX } from './config.js';

export const BUS_KEY = `${STORAGE_PREFIX}bus`;

export function createSync({ storage = null, win = null } = {}) {
  const listeners = new Set();
  const seen = [];
  let bc = null;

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
      bc = new BroadcastChannel('last-seen-v1');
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

  return {
    post(type, data) {
      const msg = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`, type, data, ts: Date.now() };
      remember(msg.id);
      if (bc) { try { bc.postMessage(msg); } catch { /* ignore */ } }
      if (storage) { try { storage.setItem(BUS_KEY, JSON.stringify(msg)); } catch { /* ignore */ } }
      return msg;
    },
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
      if (win) win.removeEventListener('storage', onStorage);
      listeners.clear();
    },
  };
}
