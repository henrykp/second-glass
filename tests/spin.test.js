// Serve spin: ball behaviour, side, selection and the words of the review.
const test = require('node:test'), assert = require('node:assert');
const P = require('../js/physics.js'), D = require('../js/drills.js'), C = require('../js/coach.js');
const serve = (seed, spin, foe, side, variant) => D.makeRally('serve', { seed, spin, side: side || 'right', hand: 'left', variant: variant || 'mix', foes: [foe || 'right', foe || 'right'] });
const med = a => a.sort((x, y) => x - y)[a.length >> 1];
// the same serve with different spin: the place, the time and the contact point are shared
const same = (spin, side, bent) => { const from = { x: -1.4, y: 0.82, z: -7.35 }, to = { x: 2.4, z: 5.8 }, w = P.spinFor(from, to, spin); w.y = side * 2 * Math.PI; const L = P.simulate(from, P.aimTime(from, to, 0.95, bent ? null : w).v, w), f = L.events[0], n = L.events[1]; let top = 0; for (let t = f.t; t < n.t; t += 0.01) top = Math.max(top, P.at(L, t).y); const b = P.at(L, f.t + 0.01); return { top, v: Math.hypot(b.vx, b.vz), x: f.x }; };

test('a slice bounces lower and slower, topspin higher and faster', () => {
  const cut = same(-34, 0), flat = same(0, 0), top = same(23, 0); assert.ok(cut.top < flat.top - 0.08 && flat.top < top.top - 0.08); assert.ok(cut.v < flat.v - 0.8 && flat.v < top.v - 0.8);
});
test('sidespin moves the ball to the side: left of a right-handed server, right of a left-handed one', () => {
  assert.ok(same(-10, 33, true).x > same(-10, 0, true).x + 0.1 && same(-10, -33, true).x < same(-10, 0, true).x - 0.1);
  for (let s = 1; s < 15; s++) for (const side of ['left', 'right']) { assert.ok(serve(s, 'side', 'right', side).side > 0); assert.ok(serve(s, 'side', 'left', side).side < 0); }
});
test('each serve can be built, returned and explained', () => {
  for (const k of Object.keys(D.SPINS)) for (const v of Object.keys(D.DRILLS.serve.variants)) for (const foe of ['left', 'right']) for (const side of ['left', 'right']) for (let s = 1; s < 5; s++) { const r = serve(s * 41, k, foe, side, v), [a, b] = D.SPINS[k].top; assert.equal(r.spinKind, k); assert.ok(r.top >= a && r.top <= b); assert.ok(r.best.q >= 0.55); assert.equal(D.spots(r).filter(x => x.good).length > 0, true); assert.ok(!/undefined|NaN/.test(C.spinNote(r) + C.spinName(r))); }
});
test('the words of the review agree with the flight: a slice is lower, topspin is higher', () => {
  for (const [k, sg] of [['cut', -1], ['top', 1]]) assert.ok(med(Array.from({ length: 40 }, (_, i) => C.spinShift(serve(i * 53 + 1, k)).y)) * sg > 0.05, k);
});
test('the mixture has all kinds, and the theory keeps the plain serve', () => {
  const seen = new Set(); for (let s = 0; s < 80; s++) seen.add(serve(s * 997, 'mix').spinKind); assert.equal(seen.size, Object.keys(D.SPINS).length);
  assert.equal(D.makeRally('serve', { seed: 5, side: 'right', hand: 'left' }).spinKind, null); assert.equal(D.makeRally('double', { seed: 5, side: 'right', hand: 'left', spin: 'cut' }).spinKind, null);
});
