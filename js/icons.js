/* Icons and small diagrams of the decisions. Everything is drawn with lines, like the court lines. */
(function (root) {
  'use strict';
  const s = (d, c) => `<svg viewBox="0 0 24 24" aria-hidden="true"${c ? ` class="${c}"` : ''}>${d}</svg>`;
  const I = {
    ok: s('<path d="M4.5 12.5 10 18 20 6.500"/>', 'mark'), mid: s('<path d="M4 9.500c3-3 5 3 8 0s5 3 8 0M4 16c3-3 5 3 8 0s5 3 8 0"/>', 'mark'), no: s('<path d="M6 6l12 12M18 6 6 18"/>', 'mark'),
    chev: s('<path d="m5 9 7 7 7-7"/>', 'chev'), left: s('<path d="M15 5l-7 7 7 7"/>'), right: s('<path d="M9 5l7 7-7 7"/>'), play: s('<path d="M6 4l14 8-14 8z"/>'), pause: s('<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>'), redo: s('<path d="M19 12a7 7 0 1 1-2.200-5.100M19 3v5h-5"/>'),
    // An arrow from you to the point: up is towards the net. A short step is a circle.
    arrow(dx, dz) { return Math.hypot(dx, dz) < 0.4 ? s('<circle cx="12" cy="12" r="5"/>', 'arrow') : s(`<g transform="rotate(${(Math.atan2(dx, -dz) * 180 / Math.PI).toFixed(0)} 12 12)"><path d="M12 21V4M5.500 10.500 12 4l6.500 6.500"/></g>`, 'arrow'); },
  };
  const g = d => `<svg class="gfx" viewBox="0 0 120 52" aria-hidden="true">${d}</svg>`, dot = (x, y) => `<circle class="hit" cx="${x}" cy="${y}" r="5.500"/>`, floor = '<path class="net" d="M6 48h108"/>', wall = '<path class="wall" d="M112 6v40"/>';
  I.phase = {
    air: g(floor + wall + '<path class="fly" d="M8 12Q44 10 66 26"/>' + dot(68, 28)), floor: g(floor + wall + '<path class="fly" d="M8 10Q44 12 66 46Q76 26 86 23"/>' + dot(88, 23)),
    glass1: g(floor + wall + '<path class="fly" d="M8 8Q48 12 78 46Q94 24 110 22Q90 20 74 30"/>' + dot(72, 31)), glass2: g(floor + wall + '<path class="wall" d="M84 6h28"/><path class="fly" d="M8 12Q44 16 66 46Q82 26 110 26L98 8Q74 10 52 28"/>' + dot(50, 30)),
    pa: g(floor + '<circle cx="42" cy="16" r="6"/><path d="M42 23v13M42 36l-6 11M42 36l6 11M42 27l12 3"/><path class="fly" d="M112 8Q88 10 66 26"/>' + dot(64, 28)),
  };
  const fly = (d, x, y) => g(floor + '<path class="net" d="M60 48V31"/><path class="fly" d="' + d + '"/>' + dot(x, y));
  I.shot = {
    lob: fly('M14 38Q58 -34 104 44', 14, 38), low: fly('M14 38Q62 14 88 45', 14, 38), chiquita: fly('M14 38Q56 8 73 45', 14, 38), drive: fly('M14 32Q62 20 108 42', 14, 32), deep: fly('M22 30Q70 12 106 45', 22, 30), short: fly('M22 30Q60 14 78 45', 22, 30), punch: fly('M22 24 102 44', 22, 24),
    bajada: fly('M14 14Q60 20 94 45', 14, 14),
    contra: g(floor + '<path class="net" d="M66 48V31"/><path class="wall" d="M8 6v40"/><path class="fly" d="M30 40 9 22Q64 -22 106 44"/>' + dot(31, 40)),
    bandeja: fly('M20 14Q74 8 104 45', 20, 14), vibora: fly('M20 14Q80 14 100 45L112 38', 20, 14), smash: fly('M20 9 88 46 104 14', 20, 9), topspin: fly('M20 9Q52 8 70 46Q84 14 106 12Q92 3 78 6', 20, 9),
  };
  // Draws a block again without losing the focus: finds the same element by its data attribute or id.
  I.html = (box, h) => {
    const f = document.activeElement, own = f && f !== box && box.contains(f) ? f : null; let q = null;
    if (own) { const a = [...own.attributes].find(x => x.name.startsWith('data-')); q = own.id ? '#' + own.id : a ? `[${a.name}="${a.value}"]` : null; }
    box.innerHTML = h; const n = q && box.querySelector(q); if (n) n.focus({ preventScroll: true });
  };
  // After the mouse, remove the focus from the button and from its copy after a redraw: otherwise Space presses it again.
  I.blur = b => { b.blur(); const a = document.activeElement; if (a && a !== document.body && !a.closest('dialog')) a.blur(); };
  root.Icons = I;
})(self);
