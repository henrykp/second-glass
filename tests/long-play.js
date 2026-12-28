// Plays a full long rally without a browser. shot(ral, contact, options, n) → { id, target }: the decision of the user; without it, the best shot.
'use strict';
const D = require('../js/drills.js'), L = require('../js/long.js');
module.exports = function play(opt, shot) {
  let ral = L.start(opt); const legs = [];
  for (;;) {
    const by = ral.pair && ral.who === 'pa' ? 'pa' : 'me', c = by === 'pa' ? ral.paBest : ral.best, o = D.shotOptions(ral, c, 14), s = by === 'me' && shot ? shot(ral, c, o, legs.length) : o.best, our = D.hitBall(ral, c, s.id, s.target, ral.seed ^ Math.round(c.t * 1000)), h = our.result.hit, leg = { ral, by, contact: c, options: o, shot: s.id, target: s.target, our };
    legs.push(leg); if (!h) return { legs, end: our.result.value > 0 ? 'won' : 'lost', code: our.result.code };
    if (legs.length === L.MAX) return { legs, end: 'full' };
    const go = L.after(ral, c, s.id, our), run = (from, to) => { const p = D.makePath(from, to, 0.3).at(h.t); return { x: p.x, z: p.z }; };
    const other = by === 'pa' ? D.cover(ral, c.player, ral.sx) : ral.kind === 'serve' ? ral.partner : D.cover(ral, c.player, -ral.sx), me = run(by === 'pa' ? other : c.player, go.me), pa = run(by === 'pa' ? c.player : other, go.pa);
    const spot = D.replyFrom(our.opps[h.i], h, ral.foes[h.i]), opps = our.opps.map((p, i) => { if (i === h.i) return { x: spot.x, z: spot.z }; const q = D.makePath(p, { x: L.aside(p, spot), z: p.z }, 0.35, 0, { v: 3, a: 7 }).at(h.t); return { x: q.x, z: q.z }; });
    const t0 = performance.now(), g = L.next({ ral, contact: c, shot: s.id, our, me, pa, opps }); let q, n = 0, max = 0, t = t0; do { q = g.next(); n++; const u = performance.now(); max = Math.max(max, u - t); t = u; } while (!q.done);
    Object.assign(leg, { ms: t - t0, steps: n, step: max, gap: h.t, go, me, pa }); if (q.value.miss) return { legs, end: 'won', code: 'miss', miss: q.value.miss }; ral = q.value.ral;
  }
};
