// The hint next to the ball: the speed and the name of the spin agree with the physics.
const test = require('node:test'), assert = require('node:assert'), F = require('../js/flight.js'), P = require('../js/physics.js'), D = require('../js/drills.js');
const from = { x: 2, y: 1, z: -6 }, to = { x: -2, y: 0, z: 7 }, fly = s => { const spin = P.spinFor(from, to, s); return { spin, tr: P.simulate(from, P.aimTime(from, to, 0.9, spin).v, spin) }; };
test('topspin and slice have the correct name and value', () => {
  for (const [s, kind] of [[25, 'top'], [-25, 'back'], [2, 'flat']]) { const q = fly(s), a = F.at(q.tr, q.spin, 0.2); assert.equal(a.kind, kind); assert.ok(Math.abs(a.top - s) < 1, a.top + ' ' + s); }
});
test('sidespin has the direction of the flight: more than zero moves the ball to its left', () => {
  const spin = { x: 0, y: 2 * Math.PI * 30, z: 0 }, v = P.aimTime(from, to, 0.9, null).v, a = P.at(P.simulate(from, v, spin), 0.7), b = P.at(P.simulate(from, v, null), 0.7), h = Math.hypot(v.x, v.z), left = { x: v.z / h, z: -v.x / h };
  assert.equal(F.at(P.simulate(from, v, spin), spin, 0.2).kind, 'side'); assert.ok((a.x - b.x) * left.x + (a.z - b.z) * left.z > 0.05);
});
test('the speed is the speed of the ball, and a bounce changes the speed and the spin', () => {
  const q = fly(-25), e = q.tr.events[0], a = F.at(q.tr, q.spin, 0), b = F.at(q.tr, q.spin, e.t - 0.02), c = F.at(q.tr, q.spin, e.t + 0.02), v = q.tr.pts;
  assert.ok(Math.abs(a.kmh - Math.hypot(v[3], v[4], v[5]) * 3.6) < 0.01); assert.ok(c.kmh < b.kmh); assert.ok(c.top > b.top + 5);
});
test('a serve in the drill shows the spin that the drill selected', () => {
  for (const [k, kind] of [['cut', 'back'], ['side', 'side'], ['top', 'top']]) for (let s = 1; s < 9; s++) { const r = D.makeRally('serve', { seed: s * 37, side: 'right', hand: 'left', spin: k }); assert.equal(F.at(r.tr, r.spin, 0.1).kind, kind, k + s); }
});
