// Mouse first: one left button does everything. The keyboard is only an extra way to type initials,
// plus F (full screen), B (second screen) and M (music on/off) for booth staff. Attached once; returns a detach function.
export function attachInput({ win, doc, canvas, renderer, app, audio, ui }) {
  const toStage = (ev) => {
    const r = canvas.getBoundingClientRect();
    return renderer.toStage(ev.clientX - r.left, ev.clientY - r.top);
  };
  const onDown = (ev) => {
    if (ev.button !== 0) return;
    if (ev.target.closest && ev.target.closest('button')) return;
    audio.ensure();
    const p = toStage(ev);
    app.pointer(p.x, p.y);
    renderer.pointer = p;
  };
  const onMove = (ev) => {
    if (app.mode === 'attract') { audio.warm(); return; }
    renderer.pointer = toStage(ev);
    app.moved();
  };
  const onMenu = (ev) => ev.preventDefault();
  const onKey = (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key;
    if (app.mode === 'card' && !app.entry.closed) {
      if (/^[a-zA-Z]$/.test(k)) app.typeLetter(k);
      else if (k === 'Backspace') app.backspace();
      else if (k === 'Enter') app.submitInitials();
      else return;
      ev.preventDefault();
    } else if (k === 'f' || k === 'F') ui.toggleFullscreen();
    else if (k === 'b' || k === 'B') ui.openBoard();
    else if (k === 'm' || k === 'M') audio.setMusicMuted(!audio.musicMuted); // while initials are open M is a letter
  };

  doc.addEventListener('pointerdown', onDown);
  doc.addEventListener('pointermove', onMove);
  doc.addEventListener('contextmenu', onMenu);
  win.addEventListener('keydown', onKey);
  return function detach() {
    doc.removeEventListener('pointerdown', onDown);
    doc.removeEventListener('pointermove', onMove);
    doc.removeEventListener('contextmenu', onMenu);
    win.removeEventListener('keydown', onKey);
  };
}
