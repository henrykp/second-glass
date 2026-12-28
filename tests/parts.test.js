// The parts of the opponents' half: they cover it one time, and the point in a part agrees with the targets of the review.
const test = require('node:test'), assert = require('node:assert'), D = require('../js/drills.js');
test('the six parts cover the half without a gap, and each point has one part', () => {
  assert.ok(Math.abs(D.PARTS.reduce((s, p) => s + (p.x1 - p.x0) * (p.z1 - p.z0), 0) - 100) < 1e-6);
  for (let x = -4.95; x < 5; x += 0.3) for (let z = -9.95; z < 0; z += 0.3) { const p = D.PARTS[D.partOf({ x, z })]; assert.ok(x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1, x + ' ' + z); }
});
test('the point of a part is in that part for each shot', () => { for (const id in D.SHOTS) for (let i = 0; i < 6; i++) if (!D.SHOTS[id].glass) assert.equal(D.partOf(D.partAim(i, id)), i, id + i); const r = D.makeRally('double', { seed: 7, side: 'right', hand: 'left' }); for (const id of D.SETS.ground) for (let i = 0; i < 6; i++) assert.equal(D.partOf(D.partAim(i, id, r, r.best)), i); });
test('a correct shot and part get the full score', () => {
  let n = 0, low = 1; for (const k of ['serve', 'back', 'double', 'net', 'over']) for (let s = 1; s < 7; s++) { const r = D.makeRally(k, { seed: s * 53, side: 'right', hand: 'left' }), o = D.shotOptions(r, r.best, 24), a = D.partAim(D.partOf(o.best.target), o.best.id, r, r.best), v = D.expected(r, r.best, o.best.id, a, 40); n++; low = Math.min(low, (v.value + 0.05) / o.best.value); }
  assert.ok(n === 30 && low > 0.87, 'lowest ' + low);
});
