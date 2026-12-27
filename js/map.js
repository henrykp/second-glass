/* Court diagram from above. Our half is at the bottom, and the coordinates agree with the metres on the court. */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  /* A pen: each frame draws the same shapes in order but touches only the changed properties in the document. */
  class Pen {
    constructor(g) { this.g = g; this.pool = []; this.n = 0; }
    start() { this.n = 0; }
    el(n, a, text) {
      let e = this.pool[this.n]; if (!e || e.n !== n) { const d = document.createElementNS(NS, n); if (e) this.g.replaceChild(d, e.d); else this.g.appendChild(d); e = this.pool[this.n] = { n, d, a: {}, off: false }; } this.n++;
      for (const k in a) { let v = a[k]; if (typeof v === 'number') v = Math.round(v * 200) / 200; if (e.a[k] !== v) { e.d.setAttribute(k, v); e.a[k] = v; } } for (const k in e.a) if (!(k in a)) { e.d.removeAttribute(k); delete e.a[k]; }
      if (text !== undefined && e.t !== text) e.d.textContent = e.t = text; if (e.off) { e.d.style.display = ''; e.off = false; }
    }
    end() { for (let i = this.n; i < this.pool.length; i++) if (!this.pool[i].off) { this.pool[i].d.style.display = 'none'; this.pool[i].off = true; } }
  }
  class CourtMap {
    constructor(svg, cb) {
      this.svg = svg; svg.setAttribute('viewBox', '-5.7 -10.7 11.4 21.4'); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      const g = el('g', {}, svg);
      el('rect', { x: -5, y: -10, width: 10, height: 20, fill: 'var(--court)' }, g);
      this.mine = el('rect', { x: -5, y: 0, width: 10, height: 10, fill: 'var(--ink)', opacity: 0 }, g); this.their = el('rect', { x: -5, y: -10, width: 10, height: 10, fill: 'var(--ink)', opacity: 0 }, g);
      const W = { stroke: '#fff', 'stroke-width': 0.08 };
      for (const s of [-1, 1]) el('line', { x1: -5, x2: 5, y1: s * 6.95, y2: s * 6.95, ...W }, g);
      el('line', { x1: 0, x2: 0, y1: -7.15, y2: 7.15, ...W }, g);
      for (const s of [-1, 1]) {        // glass is a thick line, the mesh is a dashed line
        el('path', { d: `M-5.12 ${s * 6}V${s * 10.12}H5.12V${s * 6}`, fill: 'none', stroke: 'var(--glass)', 'stroke-width': 0.24 }, g);
        for (const x of [-5.12, 5.12]) el('line', { x1: x, x2: x, y1: s * 0.9, y2: s * 6, stroke: 'var(--ink)', 'stroke-width': 0.16, 'stroke-dasharray': '.22 .14' }, g);
      }
      el('line', { x1: -5.2, x2: 5.2, y1: 0, y2: 0, stroke: 'var(--ink)', 'stroke-width': 0.3 }, g); el('line', { x1: -5.2, x2: 5.2, y1: 0, y2: 0, stroke: '#fff', 'stroke-width': 0.1 }, g);
      this.dyn = el('g', { 'pointer-events': 'none' }, svg); this.cb = cb;
      const at = e => { const m = svg.getScreenCTM(); if (!m) return null; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return Math.abs(p.x) <= 5.4 && Math.abs(p.y) <= 10.4 ? { x: Math.max(-4.8, Math.min(4.8, p.x)), z: Math.max(-9.8, Math.min(9.8, p.y)) } : null; };
      svg.addEventListener('pointerdown', e => { const p = at(e); if (p) cb.pick(p); });
      svg.addEventListener('pointermove', e => cb.hover(at(e))); svg.addEventListener('pointerleave', () => cb.hover(null));
    }
    // Dims the half of the court that is not needed now.
    zones(mine, their) { this.mine.setAttribute('opacity', their && !mine ? 0.42 : 0); this.their.setAttribute('opacity', mine && !their ? 0.42 : 0); this.svg.classList.toggle('idle', !mine && !their); }
    // Where to write "me": in the centre of the circle, or, if a number covers it, as near as possible, but not on a number, a flight line or a court line.
    letter(m, nums, lines) {
      const key = [m, ...nums].map(p => p.x.toFixed(2) + ',' + p.z.toFixed(2)).join() + lines.map(l => l.pts.length + l.pts.slice(0, 12)).join(); if (key === this.meKey) return this.meAt; this.meKey = key;
      const far = (q, L) => L.reduce((d, n) => Math.min(d, Math.hypot(n.x - q.x, n.z - q.z)), 9); if (far(m, nums) > 0.9) return this.meAt = m;
      const way = lines.flatMap(l => l.pts.trim().split(' ').map(p => { const [x, z] = p.split(',').map(Number); return { x, z }; })); let best = m, low = Infinity;
      for (const d of [0.35, 0.5, 0.65, 0.8, 0.95, 1.05]) for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8, q = { x: m.x + Math.cos(a) * d, z: m.z + Math.sin(a) * d }, c = d + Math.max(0, 0.95 - far(q, nums)) * 12 + Math.max(0, 0.42 - far(q, way)) * 3 + Math.max(0, 0.42 - Math.min(Math.abs(q.z - 6.95), q.z < 7.2 ? Math.abs(q.x) : 9)) * 3 + (i % 4 ? 0.08 : 0) + (Math.abs(q.x) > 4.6 || q.z > 9.6 || q.z < 0.4 ? 5 : 0); if (c < low) { low = c; best = q; }
      }
      return this.meAt = best;
    }
    /* The numbers are exactly on their places. "Me" is a transparent circle of the partner's size: the court and the ball flight show through it. s: {me, partner, opps, stand, ideal, target, hover, lines:[{pts,color}], dots:[{x,z,label}], ball, reach} */
    draw(s) {
      const P = this.pen = this.pen || new Pen(this.dyn), el = (n, a, t) => P.el(n, a, t); P.start();
      for (const a of s.areas || []) el('rect', { x: Math.min(a[0], a[2]), y: Math.min(a[1], a[3]), width: Math.abs(a[2] - a[0]), height: Math.abs(a[3] - a[1]), fill: '#fff', opacity: 0.26 });
      if (s.parts) s.parts.list.forEach((a, i) => { const on = i === s.parts.on; el('rect', { x: a.x0 + 0.12, y: a.z0 + 0.12, width: a.x1 - a.x0 - 0.24, height: a.z1 - a.z0 - 0.24, fill: '#fff', 'fill-opacity': on ? 0.42 : 0.08, stroke: '#fff', 'stroke-width': on ? 0.14 : 0.05, 'stroke-opacity': on ? 1 : 0.55 }); el('text', { x: a.x0 + 0.62, y: a.z0 + 1.15, style: 'fill:#fff;font-size:.95px' }, s.parts.keys[i]); });
      for (const a of s.trails || []) el('line', { x1: a.from.x, y1: a.from.z, x2: a.to.x, y2: a.to.z, stroke: '#fff', 'stroke-width': 0.1, 'stroke-dasharray': '.12 .22', 'stroke-linecap': 'round', opacity: 0.8 });
      if (s.link) el('line', { x1: s.link[0].x, y1: s.link[0].z, x2: s.link[1].x, y2: s.link[1].z, stroke: '#fff', 'stroke-dasharray': '.4 .25', 'stroke-width': 0.12 });
      for (const l of s.lines || []) el('polyline', { points: l.pts, fill: 'none', stroke: l.color, 'stroke-width': 0.13, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': l.dash || '' });
      if (s.reach) el('circle', { cx: s.reach.x, cy: s.reach.z, r: 1.5, fill: '#fff', opacity: 0.2 });
      const who = (p, fill, ink, t, off) => { const o = off ? { opacity: 0.4 } : {}; el('circle', { ...o, cx: p.x, cy: p.z, r: 0.42 * (this.cb.k || 1.15), fill, stroke: 'var(--ink)', 'stroke-width': 0.07 }); if (t) el('text', { ...o, x: p.x, y: p.z + 0.18 * (this.cb.k || 1.15), style: `fill:${ink};font-size:${0.52 * (this.cb.k || 1.15)}px` }, t); };
      const off = k => s.focus && !s.focus.includes(k); (s.opps || []).forEach((o, i) => who(o, 'var(--opp)', 'var(--ink)', $t('С##схема'), off('o' + (i + 1)))); if (s.partner) who(s.partner, 'var(--pa)', 'var(--ink)', $t('П##схема'), off('pa'));
      if (s.ideal) { el('circle', { cx: s.ideal.x, cy: s.ideal.z, r: 0.62, fill: 'none', stroke: 'var(--good)', 'stroke-width': 0.16, 'stroke-dasharray': '.3 .2' }); }
      if (s.stand) el('circle', { cx: s.stand.x, cy: s.stand.z, r: 0.55, fill: 'none', stroke: '#fff', 'stroke-width': 0.13 });
      const nums = s.spots || [];
      if (s.me && (s.spots || this.cb.ghost)) {
        const m = s.me, k = this.cb.k || 1.15, r = 0.42 * k, l = this.letter(m, nums, s.lines || []);
        el('circle', { cx: m.x, cy: m.z, r, fill: '#fff', 'fill-opacity': 0.22, stroke: '#fff', 'stroke-width': 0.07, 'stroke-opacity': 0.6 }); el('text', { x: l.x, y: l.z + 0.18 * k, style: `fill:#fff;font-size:${0.52 * k}px` }, $t('Я##схема'));
      }
      nums.forEach((p, i) => {
        const on = s.spot === i, col = s.marks && s.marks[i]; el('circle', { cx: p.x, cy: p.z, r: 0.6, fill: col === 'ok' ? 'var(--good)' : col === 'bad' ? 'var(--bad)' : on ? 'var(--accent)' : '#fff', stroke: on && !col ? '#fff' : 'var(--ink)', 'stroke-width': on && !col ? 0.16 : 0.1 }); if (col === 'ok') el('circle', { cx: p.x, cy: p.z, r: 0.84, fill: 'none', stroke: 'var(--good)', 'stroke-width': 0.16 });
        el('text', { x: p.x, y: p.z + 0.28, style: `fill:var(--${on && !col ? 'on-accent' : 'ink'});font-size:.82px` }, i + 1);
      });
      if (s.me && !s.spots && !this.cb.ghost) who(s.me, 'var(--me)', 'var(--ink)', $t('Я##схема'));
      if (s.target) { el('circle', { cx: s.target.x, cy: s.target.z, r: 0.55, fill: 'var(--ink)', stroke: '#fff', 'stroke-width': 0.2 }); el('circle', { cx: s.target.x, cy: s.target.z, r: 0.2, fill: '#fff' }); }
      for (const d of s.dots || []) { el('circle', { cx: d.x, cy: d.z, r: 0.17, fill: '#fff', stroke: 'var(--ink)', 'stroke-width': 0.06 }); }
      if (s.hover) el('circle', { cx: s.hover.x, cy: s.hover.z, r: 0.45, fill: 'none', stroke: '#fff', 'stroke-width': 0.09 });
      if (s.arrow) { const a = s.arrow, h = Math.hypot(a.v.x, a.v.z) || 1, x = a.v.x / h, z = a.v.z / h, l = 0.8 + h * 0.12, p = (k, n) => `${(a.x + x * k - z * n).toFixed(2)},${(a.z + z * k + x * n).toFixed(2)}`; el('polyline', { points: p(0, 0) + ' ' + p(l, 0), fill: 'none', stroke: 'var(--ball)', 'stroke-width': 0.16 }); el('polygon', { points: [p(l + 0.6, 0), p(l - 0.1, 0.36), p(l - 0.1, -0.36)].join(' '), fill: 'var(--ball)' }); }
      if (s.ball) el('circle', { cx: s.ball.x, cy: s.ball.z, r: 0.24, fill: 'var(--ball)', stroke: 'var(--ink)', 'stroke-width': 0.08 });
      P.end();
    }
  }
  CourtMap.line = (tr, t0, t1) => { let o = ''; for (let i = Math.floor((t0 || 0) / tr.dt); i < Math.min(tr.n, (t1 === undefined ? 99 : t1) / tr.dt + 1); i += 4) o += tr.pts[i * 6].toFixed(2) + ',' + tr.pts[i * 6 + 2].toFixed(2) + ' '; return o; };
  CourtMap.Pen = Pen; root.CourtMap = CourtMap;
})(self);
