/* Animated diagram: a top view and a side view. The ball flies by the physics from physics.js.
   Scene = { start: {me, pa, o1, o2}, steps: [{ text, start?, shot?, end?, move?, areas?, link? }] }
   shot: { by, to: [x, z], id (shot type from Drills) | T + spin, from: [x, y, z]? }
   end: where the step ends: { after: 'floor'|'side'|'back'|'glass2', dt } | { z } | { t }
   The player who hits next goes to the ball alone, unless they have a move. */
(function (root) {
  'use strict';
  const P = root.Physics || require('./physics.js'), D = root.Drills || require('./drills.js');
  const WHO = ['me', 'pa', 'o1', 'o2'], ease = u => u * u * (3 - 2 * u), RATE = 0.62, GAP = 1.5;
  const pt = (a, sx) => ({ x: a[0] * sx, z: a[1] });

  function endTime(tr, end, dirZ) {
    const ev = tr.events, f = ev.findIndex(e => e.type === 'floor'); end = end || { after: 'floor', dt: 0.25 };
    if (end.t) return end.t;
    if (end.z !== undefined) { for (let i = 1; i < tr.n; i++) if ((tr.pts[i * 6 + 2] - end.z) * dirZ >= 0) return i * tr.dt; return tr.dur; }
    const walls = ev.slice(f + 1).filter(e => e.type === 'side' || e.type === 'back');
    const e = end.after === 'floor' ? ev[f] : end.after === 'glass2' ? walls[1] : walls.find(w => w.type === end.after);
    if (!e) throw new Error('The ball did not touch: ' + end.after);
    return e.t + (end.dt || 0);
  }

  function compile(scene, sx) {
    let pos = {}, t = 0, ball = null; for (const k of WHO) pos[k] = pt(scene.start[k], sx);
    const steps = scene.steps.map((s, i) => {
      if (s.start) { pos = { ...pos }; for (const k in s.start) pos[k] = pt(s.start[k], sx); ball = null; }
      const st = { i, t0: t, from: { ...pos }, to: { ...pos }, text: s.text, areas: (s.areas || []).map(a => [a[0] * sx, a[1], a[2] * sx, a[3]]), link: s.link, raw: s }; let dur = s.dur || 1.5;
      for (const k in s.move || {}) st.to[k] = pt(s.move[k], sx);
      if (s.shot) {
        const h = s.shot, from = h.from ? { x: h.from[0] * sx, y: h.from[1], z: h.from[2] } : ball, target = { x: h.to[0] * sx, z: h.to[1] }; let v, spin;
        if (!from) throw new Error('No ball to hit in step ' + (i + 1));
        if (h.id) { const q = D.plainShot(h.id, from, target); v = q.v; spin = q.spin; } else { spin = P.spinFor(from, target, h.spin || 0); v = P.aimTime(from, target, h.T, spin).v; }
        st.tr = P.simulate(from, v, spin, { maxFloor: 3, maxT: 6 }); st.by = h.by; st.contact = from; st.target = target; st.ballT = endTime(st.tr, s.end, Math.sign(target.z)); dur = st.ballT / RATE;
        const e = P.at(st.tr, st.ballT); ball = { x: e.x, y: e.y, z: e.z };
        const n = scene.steps[i + 1]; if (n && n.shot && !n.start && !(s.move && s.move[n.shot.by])) { const p = pos[n.shot.by], d = Math.hypot(p.x - ball.x, p.z - ball.z) || 1, k = Math.min(d, 0.75); st.to[n.shot.by] = { x: Math.max(-4.6, Math.min(4.6, ball.x + (p.x - ball.x) / d * k)), z: ball.z + (p.z - ball.z) / d * k }; }
      } else if (!s.keep) st.still = ball;
      st.t1 = t + dur; t = st.t1 + GAP; pos = { ...st.to }; return st;
    });
    return { steps, total: t - GAP + 0.6, start: scene.start };
  }

  function stateAt(c, t) {
    let s = c.steps[0]; for (const q of c.steps) if (q.t0 <= t) s = q;
    const u = Math.max(0, Math.min(1, (t - s.t0) / (s.t1 - s.t0))), out = { step: s.i, u };
    for (const k of WHO) { const a = s.from[k], b = s.to[k], m = ease(Math.min(1, u / 0.94)); out[k] = { x: a.x + (b.x - a.x) * m, z: a.z + (b.z - a.z) * m }; }
    if (s.tr) { out.bt = u * s.ballT; out.ball = P.at(s.tr, out.bt); out.tr = s.tr; } else if (s.still) out.ball = s.still;
    out.areas = s.areas; out.link = s.link; out.trails = WHO.filter(k => Math.hypot(s.from[k].x - s.to[k].x, s.from[k].z - s.to[k].z) > 0.5).map(k => ({ from: s.from[k], to: s.to[k] }));
    return out;
  }

  const api = { compile, stateAt, endTime, RATE, GAP };
  if (typeof module !== 'undefined') module.exports = api;
  root.BoardCore = api;
  if (typeof document === 'undefined') return;

  const NS = 'http://www.w3.org/2000/svg', el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  class SideView {
    constructor(svg) {
      svg.setAttribute('viewBox', '-10.6 -6.3 21.2 6.9'); const g = el('g', {}, svg); el('rect', { x: -10.6, y: -6.3, width: 21.2, height: 6.9, rx: 0.12, fill: 'var(--court)' }, g);
      el('rect', { x: -10, y: 0, width: 20, height: 0.12, fill: '#fff' }, g);
      for (const s of [-1, 1]) { el('rect', { x: s * 10 - 0.1, y: -3, width: 0.2, height: 3, fill: '#d3ebf0' }, g); el('line', { x1: s * 10, x2: s * 10, y1: -4, y2: -3, stroke: 'var(--ink)', 'stroke-width': 0.16, 'stroke-dasharray': '.2 .12' }, g); el('rect', { x: s * 6.95 - 0.06, y: 0, width: 0.12, height: 0.35, fill: '#fff' }, g); }
      el('rect', { x: -0.06, y: -0.9, width: 0.12, height: 0.9, fill: '#fff' }, g); this.dyn = el('g', {}, svg);
    }
    draw(s) {
      const P = this.pen = this.pen || new root.CourtMap.Pen(this.dyn), el = (n, a) => P.el(n, a); P.start();
      for (const l of s.side || []) el('polyline', { points: l.pts, fill: 'none', stroke: l.color, 'stroke-width': 0.12, 'stroke-linecap': 'round', 'stroke-dasharray': l.dash || '' });
      const man = (p, fill) => { el('rect', { x: p.z - 0.2, y: -1.42, width: 0.4, height: 1.42, rx: 0.2, fill, stroke: 'var(--ink)', 'stroke-width': 0.05 }); el('circle', { cx: p.z, cy: -1.6, r: 0.18, fill, stroke: 'var(--ink)', 'stroke-width': 0.05 }); };
      for (const o of s.opps || []) man(o, 'var(--opp)'); if (s.partner) man(s.partner, 'var(--pa)'); if (s.me) man(s.me, 'var(--me)');
      if (s.ball) el('circle', { cx: s.ball.z, cy: -s.ball.y, r: 0.2, fill: 'var(--ball)', stroke: 'var(--ink)', 'stroke-width': 0.07 });
      P.end();
    }
  }
  SideView.line = (tr, t0, t1) => { let o = ''; for (let i = Math.floor((t0 || 0) / tr.dt); i < Math.min(tr.n, t1 / tr.dt + 1); i += 4) o += tr.pts[i * 6 + 2].toFixed(2) + ',' + (-tr.pts[i * 6 + 1]).toFixed(2) + ' '; return o; };

  // Who takes part in the current step: hits, runs or prepares to hit next. The diagram dims the others.
  const focusOf = (c, i) => { const s = c.steps[i], a = new Set(['me']); if (s.by) a.add(s.by); if (s.link) a.add('pa'); for (const k of WHO) if (Math.hypot(s.from[k].x - s.to[k].x, s.from[k].z - s.to[k].z) > 0.3) a.add(k); return a.size > 1 ? [...a] : null; };
  class Board {
    constructor(top, side, cb) { this.top = new root.CourtMap(top, { pick: cb.pick || (() => {}), hover: () => {} }); this.side = new SideView(side); this.cb = cb; this.t = 0; this.playing = false; }
    load(scene, sx) { this.c = compile(scene, sx); this.t = 0; this.last = -1; this.playing = true; this.draw(); }
    go(i) { const s = this.c.steps[Math.max(0, Math.min(this.c.steps.length - 1, i))]; this.t = s.t0; this.playing = true; this.draw(); }
    tick(dt) { if (!this.c || !this.playing) return; this.t += dt; if (this.t >= this.c.total) { this.t = this.c.total; this.playing = false; this.cb.state && this.cb.state(); } this.draw(); }
    draw() {
      const s = stateAt(this.c, this.t), f = { me: s.me, partner: s.pa, opps: [s.o1, s.o2], ball: s.ball, areas: s.areas, trails: s.trails, link: s.link ? [s.me, s.pa] : null, focus: focusOf(this.c, s.step), lines: [], side: [] };
      if (s.tr) { const color = this.c.steps[s.step].by === 'me' ? 'var(--me)' : 'var(--ball)'; f.lines.push({ pts: root.CourtMap.line(s.tr, 0, s.bt), color }); f.side.push({ pts: SideView.line(s.tr, 0, s.bt), color }); }
      this.show(f); if (s.step !== this.last) { this.last = s.step; this.cb.step && this.cb.step(s.step); }
    }
    show(f) { this.top.draw(f); this.side.draw(f); }
  }
  root.Board = Board; root.SideView = SideView;
})(typeof self !== 'undefined' ? self : globalThis);
