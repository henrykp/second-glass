// Движения игроков и отскоки, которые раньше выглядели странно.
const test = require('node:test'), assert = require('node:assert');
const P = require('../js/physics.js'), D = require('../js/drills.js'), M = require('../js/motion.js');
const KINDS = ['serve', 'double', 'net', 'over', 'pair'];

test('после стекла мяч на втором отскоке от пола не летит назад и не замирает', () => {
  let n = 0;
  for (const k of KINDS) for (let s = 1; s <= 40; s++) {
    const r = D.makeRally(k, { seed: s * 31, side: 'right', hand: 'left' }), L = P.simulate(r.from, r.v, r.spin, { maxFloor: 3, maxT: 6 }), e = L.events.filter(x => x.type === 'floor')[1]; if (!e) continue;
    if (L.events.some(x => x !== e && Math.abs(x.t - e.t) < 0.03)) continue;            // удар в стык пола и стекла: там разворот настоящий
    const a = P.at(L, e.t - 0.01), b = P.at(L, e.t + 0.01), k0 = (a.vx * b.vx + a.vz * b.vz) / (a.vx ** 2 + a.vz ** 2); n++;
    assert.ok(k0 > 0.15 && k0 < 1.05, `${k} ${s}: доля скорости ${k0.toFixed(2)}`);
  }
  assert.ok(n > 150);
});
test('касание не съедает путь: мяч не притормаживает у поверхности', () => {
  for (const k of KINDS) for (let s = 1; s <= 15; s++) {
    const r = D.makeRally(k, { seed: s * 17, side: 'left', hand: 'right' }), tr = r.tr;
    for (let i = 1; i < tr.n - 1; i++) { const a = i * 6, d = Math.hypot(tr.pts[a] - tr.pts[a - 6], tr.pts[a + 1] - tr.pts[a - 5], tr.pts[a + 2] - tr.pts[a - 4]) / tr.dt, lo = Math.min(Math.hypot(tr.pts[a - 3], tr.pts[a - 2], tr.pts[a - 1]), Math.hypot(tr.pts[a + 3], tr.pts[a + 4], tr.pts[a + 5])), hit = tr.events.some(e => e.t > (i - 1) * tr.dt - 1e-6 && e.t < i * tr.dt + 1e-6); if (!hit) assert.ok(d > lo * 0.98, `${k} ${s} шаг ${i}`); }
    for (const e of tr.events) if (e.type === 'floor') assert.ok(Math.abs(e.y - P.BALL.r) < 1e-9);
  }
});
test('стопа на корте не скользит, ноги чередуются, тело не отрывается от ног', () => {
  for (let q = 0; q < 24; q++) {
    const a = q / 24 * Math.PI * 2, from = { x: 0, z: 5 }, to = { x: Math.cos(a) * 3.4, z: 5 + Math.sin(a) * 3.4 }, path = D.makePath(from, to, 0.36);
    const tr = M.bake({ t0: -1, t1: 3.2, hs: 1, pos: t => path.at(t), look: () => ({ x: 0, z: -7 }), base: { x: 0, z: -1 }, k: 0.5, splits: [0], hits: [{ t: path.end + 0.7, s: q % 2 ? 1 : -1, aim: { x: 0.2, z: -1 } }] });
    let both = 0;
    for (let i = 1; i < tr.n; i++) {
      const o = i * M.CH, run = tr.d[o + 9]; let up = 0;
      for (const k of [10, 15]) { const y = tr.d[o + k + 2], y0 = tr.d[o + k + 2 - M.CH]; if (y < 1e-5 && y0 < 1e-5) assert.ok(Math.hypot(tr.d[o + k] - tr.d[o + k - M.CH], tr.d[o + k + 1] - tr.d[o + k + 1 - M.CH]) < 1e-4, 'скольжение'); if (y > 1e-4) up++; assert.ok(Math.hypot(tr.d[o + k] - tr.d[o], tr.d[o + k + 1] - tr.d[o + 1]) < 0.75, `стопа далеко, направление ${q}`); }
      if (up === 2 && run > 0.9) both++;
      assert.ok(Math.abs(tr.d[o + 6] - tr.d[o + 6 - M.CH]) < 0.15, 'корпус разворачивается рывком');
    }
    assert.ok(both < tr.n * 0.12, 'обе ноги в воздухе слишком долго');
  }
});
