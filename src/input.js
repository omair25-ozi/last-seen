// Mouse first: one left button does everything. The keyboard is an extra way: Enter starts a run, Space or Enter shoots,
// letters are the initials, Esc goes back; plus F (full screen), B (second screen) and M (music on/off) for booth staff. Attached once; returns a detach function.
// at: a point on the screen -> a point on the canvas (fit.js).
export function attachInput({ win, doc, renderer, app, audio, ui, at = (x, y) => [x, y] }) {
  let aimed = false;
  const toStage = (ev) => renderer.toStage(...at(ev.clientX, ev.clientY));
  const onDown = (ev) => {
    if (ev.button !== 0 || ev.isPrimary === false) return;
    if (app.paused) return;
    if (ev.target.closest && ev.target.closest('button, .upright')) return;
    const p = toStage(ev);
    if (p.x <= 80 && p.y >= 1000) { ui.cornerClick(); return; }
    if (app.mode !== 'attract') aimed = true;
    audio.ensure();
    app.pointer(p.x, p.y);
    renderer.pointer = p;
  };
  const onMove = (ev) => {
    if (app.paused) return;
    if (app.mode === 'attract') { audio.warm(); return; }
    renderer.pointer = toStage(ev);
    aimed = true;
    app.moved();
  };
  const onMenu = (ev) => ev.preventDefault();
  const onKey = (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && !ev.altKey && (ev.key.toLowerCase() === 'o' || ev.code === 'KeyO')) {
      ev.preventDefault();
      if (!ev.repeat) ui.toggleOperator();
      return;
    }
    if (app.paused) {
      if (ev.key === 'Escape') { ev.preventDefault(); ui.closeOperator(); }
      return;
    }
    if (ev.target?.closest?.('button, input, select, textarea, a, [contenteditable="true"]')) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key;
    if (k === 'Escape') {                // out of here: back to the title, one step at a time
      if (app.mode === 'play') app.toAttract();
      else if (app.mode === 'card') { if (app.entry.closed) app.nextPlayer(); else app.skipInitials(); }
    } else if (app.mode === 'card' && !app.entry.closed) {
      if (/^[a-zA-Z]$/.test(k)) app.typeLetter(k);
      else if (k === 'Backspace') app.backspace();
      else if (k === 'Enter') app.submitInitials();
      else return;
      ev.preventDefault();
    } else if (app.mode === 'play' && (k === ' ' || ev.code === 'Space' || k === 'Enter')) {
      ev.preventDefault();
      if (!ev.repeat && aimed && renderer.pointer) {
        audio.ensure();
        app.pointer(renderer.pointer.x, renderer.pointer.y);
      }
    } else if (k === 'Enter') {          // the whole booth works without a mouse button
      ev.preventDefault();
      if (ev.repeat) return;
      audio.ensure();
      if (app.mode === 'attract') app.startGame();
      else app.playAgain();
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
