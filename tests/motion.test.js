// Movements of the players and bounces that looked strange before.
const test = require('node:test'), assert = require('node:assert');
const P = require('../js/physics.js'), D = require('../js/drills.js'), M = require('../js/motion.js');
const KINDS = ['serve', 'back', 'double', 'net', 'over', 'pair'];

test('after the glass, at the second floor bounce the ball does not fly back and does not freeze', () => {
  let n = 0;
  for (const k of KINDS) for (let s = 1; s <= 40; s++) {
    const r = D.makeRally(k, { seed: s * 31, side: 'right', hand: 'left' }), L = P.simulate(r.from, r.v, r.spin, { maxFloor: 3, maxT: 6 }), e = L.events.filter(x => x.type === 'floor')[1]; if (!e) continue;
    if (L.events.some(x => x !== e && Math.abs(x.t - e.t) < 0.03)) continue;            // a hit on the joint of the floor and the glass: the turn there is real
    const a = P.at(L, e.t - 0.01), b = P.at(L, e.t + 0.01), k0 = (a.vx * b.vx + a.vz * b.vz) / (a.vx ** 2 + a.vz ** 2); n++;
    assert.ok(k0 > 0.15 && k0 < 1.05, `${k} ${s}: share of the speed ${k0.toFixed(2)}`);
  }
  assert.ok(n > 150);
});
test('a contact does not lose distance: the ball does not slow down near a surface', () => {
  for (const k of KINDS) for (let s = 1; s <= 15; s++) {
    const r = D.makeRally(k, { seed: s * 17, side: 'left', hand: 'right' }), tr = r.tr;
    for (let i = 1; i < tr.n - 1; i++) { const a = i * 6, d = Math.hypot(tr.pts[a] - tr.pts[a - 6], tr.pts[a + 1] - tr.pts[a - 5], tr.pts[a + 2] - tr.pts[a - 4]) / tr.dt, lo = Math.min(Math.hypot(tr.pts[a - 3], tr.pts[a - 2], tr.pts[a - 1]), Math.hypot(tr.pts[a + 3], tr.pts[a + 4], tr.pts[a + 5])), hit = tr.events.some(e => e.t > (i - 1) * tr.dt - 1e-6 && e.t < i * tr.dt + 1e-6); if (!hit) assert.ok(d > lo * 0.98, `${k} ${s} step ${i}`); }
    for (const e of tr.events) if (e.type === 'floor') assert.ok(Math.abs(e.y - P.BALL.r) < 1e-9);
  }
});
test('a foot on the court does not slide, the feet alternate, the body does not leave the feet behind', () => {
  for (let q = 0; q < 24; q++) {
    const a = q / 24 * Math.PI * 2, from = { x: 0, z: 5 }, to = { x: Math.cos(a) * 3.4, z: 5 + Math.sin(a) * 3.4 }, path = D.makePath(from, to, 0.36);
    const tr = M.bake({ t0: -1, t1: 3.2, hs: 1, pos: t => path.at(t), look: () => ({ x: 0, z: -7 }), base: { x: 0, z: -1 }, k: 0.5, splits: [0], hits: [{ t: path.end + 0.7, s: q % 2 ? 1 : -1, aim: { x: 0.2, z: -1 } }] });
    let both = 0;
    for (let i = 1; i < tr.n; i++) {
      const o = i * M.CH, run = tr.d[o + 9]; let up = 0;
      for (const k of [10, 15]) { const y = tr.d[o + k + 2], y0 = tr.d[o + k + 2 - M.CH]; if (y < 1e-5 && y0 < 1e-5) assert.ok(Math.hypot(tr.d[o + k] - tr.d[o + k - M.CH], tr.d[o + k + 1] - tr.d[o + k + 1 - M.CH]) < 1e-4, 'slide'); if (y > 1e-4) up++; assert.ok(Math.hypot(tr.d[o + k] - tr.d[o], tr.d[o + k + 1] - tr.d[o + 1]) < 0.75, `the foot is far away, direction ${q}`); }
      if (up === 2 && run > 0.9) both++;
      assert.ok(Math.abs(tr.d[o + 6] - tr.d[o + 6 - M.CH]) < 0.15, 'the torso turns with a jerk');
    }
    assert.ok(both < tr.n * 0.12, 'both feet are in the air too long');
  }
});
test('a track that continues another one keeps the body and the feet in their places', () => {
  const go = D.makePath({ x: 2.4, z: 7.6 }, { x: 1.2, z: 3.2 }, 0.3), pos = t => { const p = go.at(t); return { x: p.x, z: p.z }; }, look = () => ({ x: 0, z: -5 }), base = { x: 0, z: -1 }, o = { hs: 1, look, base, k: 0.55, hits: [] };
  for (const cut of [0.2, 0.55, 0.8, 1.1, 1.6]) {
    const a = M.bake({ ...o, t0: -0.5, t1: 3, pos, splits: [cut] }), p = M.sample(a, cut).slice(), stop = pos(cut), b = M.bake({ ...o, t0: 0, t1: 2, pos: t => t < 0 ? pos(t + cut) : stop, splits: [], init: { p, hop: a.hop - cut } }), q = M.sample(b, 0).slice();
    for (const i of [0, 1]) assert.ok(Math.abs(q[i] - p[i]) < 0.02, `body ${cut}: ${q[i] - p[i]}`); for (const i of [10, 11, 15, 16]) assert.ok(Math.abs(q[i] - p[i]) < 0.04, `foot ${cut}: ${q[i] - p[i]}`);
    let far = 0; for (let t = 1 / 60; t < 1.5; t += 1 / 60) { const u = M.sample(b, t - 1 / 60).slice(), w = M.sample(b, t); far = Math.max(far, Math.hypot(w[0] - u[0], w[1] - u[1])); } assert.ok(far < 0.085, 'largest step of the body ' + far); assert.ok(Math.hypot(M.sample(b, 1)[0] - stop.x, M.sample(b, 1)[1] - stop.z) < 0.01);
  }
});
