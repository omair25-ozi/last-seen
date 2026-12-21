// Pointer (mouse, touch, pen) and keyboard. Attached once at boot; returns a detach function.
export function attachInput({ win, canvas, renderer, app, audio, ui }) {
  const onPointerDown = (ev) => {
    if (ev.button !== undefined && ev.button > 0) return;
    audio.ensure();
    const rect = canvas.getBoundingClientRect();
    const p = renderer.toMap(ev.clientX - rect.left, ev.clientY - rect.top);
    if (app.mode === 'play') {
      ev.preventDefault();
      app.pointer(p.x, p.y);
    }
    renderer.pointer = ev.pointerType === 'mouse' ? p : null;
  };
  const onPointerMove = (ev) => {
    if (ev.pointerType !== 'mouse') return;
    const rect = canvas.getBoundingClientRect();
    renderer.pointer = renderer.toMap(ev.clientX - rect.left, ev.clientY - rect.top);
  };
  const onPointerLeave = () => { renderer.pointer = null; };

  const onKey = (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key;
    app.activity();
    if (app.mode === 'results' && !app.entry.submitted) {
      if (/^[a-zA-Z]$/.test(k)) { app.typeLetter(k); ev.preventDefault(); return; }
      if (k === 'Backspace') { app.backspace(); ev.preventDefault(); return; }
      if (k === 'Enter') { app.submitInitials(); ev.preventDefault(); return; }
      if (k === 'Escape') { app.skipInitials(); ev.preventDefault(); return; }
      return;
    }
    if (k === 'm' || k === 'M') { ui.toggleMute(); return; }
    if (k === 'r' || k === 'R') { ui.toggleMotion(); return; }
    if (k === 'f' || k === 'F') { ui.toggleFullscreen(); return; }
    if (k === 'b' || k === 'B') { ui.openBoard(); return; }
    if (k === ' ' || k === 'Enter') {
      ev.preventDefault();
      audio.ensure();
      if (app.mode === 'attract' || app.mode === 'results') ui.play();
      else if (app.mode === 'play' && app.game && app.game.phase === 'reveal') app.pointer(-9999, -9999);
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  win.addEventListener('keydown', onKey);

  return function detach() {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    win.removeEventListener('keydown', onKey);
  };
}
