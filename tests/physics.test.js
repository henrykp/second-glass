const test = require('node:test'), assert = require('node:assert');
const P = require('../js/physics.js');

test('the floor bounce is in the standard: 135–145 cm from a height of 2.54 m', () => {
  const tr = P.simulate({ x: 1, y: 2.54 + P.BALL.r, z: 4 }, { x: 0, y: 0, z: 0 });
  const t0 = tr.events[0].t; let top = 0;
  for (let i = Math.round(t0 / tr.dt) + 1; i < tr.n; i++) top = Math.max(top, tr.pts[i * 6 + 1]);
  top -= P.BALL.r;
  assert.ok(top > 1.35 && top < 1.45, 'height ' + top.toFixed(3));
});
test('the aim hits the point with a precision of 5 cm', () => {
  for (const [f, t, T] of [[{ x: -2, y: 0.8, z: -7.3 }, { x: 3, z: 5.5 }, 0.95], [{ x: 3, y: 0.7, z: 8 }, { x: -2, z: -8.5 }, 2.2]]) {
    const spin = P.spinFor(f, t, -10), a = P.aimTime(f, t, T, spin), tr = P.simulate(f, a.v, spin);
    const e = tr.events.find(e => e.type === 'floor');
    assert.ok(Math.hypot(e.x - t.x, e.z - t.z) < 0.05, `${e.x} ${e.z}`);
    assert.ok(Math.abs(e.t - T) < 0.03);
  }
});
test('a sliced ball stays in the air, topspin dives', () => {
  const f = { x: 0, y: 1, z: 8 }, v = { x: 0, y: 4, z: -14 };
  const land = r => P.simulate(f, v, P.spinFor(f, { x: 0, z: -8 }, r)).events.find(e => e.type === 'floor').z;
  assert.ok(land(-25) < land(0) && land(0) < land(25));
});
test('a sliced ball loses more speed after a floor bounce', () => {
  const f = { x: 0, y: 1, z: -6 }, v = { x: 0, y: 3, z: 13 };
  const after = r => { const tr = P.simulate(f, v, P.spinFor(f, { x: 0, z: 8 }, r)); return P.at(tr, tr.events.find(e => e.type === 'floor').t + 0.02).vz; };
  assert.ok(after(-25) < after(25));
});
test('the glass returns the ball, the speed falls, the ball does not go outside', () => {
  const tr = P.simulate({ x: 0, y: 1, z: -3 }, { x: 7, y: 2, z: 16 });
  assert.ok(tr.events.some(e => e.type === 'back' || e.type === 'side'));
  for (let i = 0; i < tr.n; i++) { assert.ok(Math.abs(tr.pts[i * 6]) <= 5.001); assert.ok(Math.abs(tr.pts[i * 6 + 2]) <= 10.001); }
});
test('a ball below the cable stays in the net', () => {
  const tr = P.simulate({ x: 0, y: 0.6, z: 3 }, { x: 0, y: 0, z: -12 });
  assert.equal(tr.events[0].type, 'net');
  assert.ok(P.at(tr, tr.dur).z > 0);
});
test('the energy does not grow in bounces', () => {
  for (let k = 0; k < 40; k++) {
    const tr = P.simulate({ x: -2, y: 1.3, z: -3 }, { x: 3 + k * 0.12, y: 1.5, z: 11 + k * 0.1 }, { x: k * 5, y: 0, z: k * 2 });
    let prev = Infinity;
    for (let i = 0; i < tr.n; i += 4) {
      const [, y, , a, b, c] = tr.pts.slice(i * 6, i * 6 + 6), E = 9.81 * y + (a * a + b * b + c * c) / 2;
      assert.ok(E < prev + 6); prev = E;
    }
  }
});
