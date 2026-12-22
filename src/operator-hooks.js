// What booth staff can trigger. The operator panel and the keyboard shortcuts call these functions;
// main.js plugs the real ones in with installHooks(). Until then, and in Node, every call does nothing.
//   startRecording() / stopRecording() / toggleRecording() / isRecording()   the clip recorder
//   openBoardWindow()        the leaderboard window (brings it to the front if this window already opened it)
//   setSkin('default' | 'debug') / getSkin()                                 the look; names in SKIN_NAMES
// Actions return true when the thing asked for is now the case, otherwise false. Calling one twice is safe.
import { SKIN_NAMES } from './skin.js';
export { SKIN_NAMES };

let hooks = {};
const call = (name, ...args) => (hooks[name] ? hooks[name](...args) : false);

// Returns a function that unplugs them again.
export function installHooks(fns) {
  hooks = { ...fns };
  return () => { hooks = {}; };
}

export const startRecording = () => call('startRecording');
export const stopRecording = () => call('stopRecording');
export const isRecording = () => call('isRecording');
export const toggleRecording = () => (isRecording() ? stopRecording() : startRecording());
export const openBoardWindow = () => call('openBoardWindow');
export const setSkin = (name) => call('setSkin', name);
export const getSkin = () => call('getSkin') || 'default';

// Ctrl+Shift+R record, Ctrl+Shift+B leaderboard window, Ctrl+Shift+K skin. Returns a detach function.
export function attachShortcuts(win) {
  const keys = {
    KeyR: toggleRecording,
    KeyB: openBoardWindow,
    KeyK: () => setSkin(getSkin() === 'debug' ? 'default' : 'debug'),
  };
  const onKey = (ev) => {
    if (!ev.ctrlKey || !ev.shiftKey || ev.altKey || !Object.hasOwn(keys, ev.code)) return;
    ev.preventDefault();                 // Ctrl+Shift+R would reload the page
    if (!ev.repeat) keys[ev.code]();
  };
  win.addEventListener('keydown', onKey);
  return () => win.removeEventListener('keydown', onKey);
}
