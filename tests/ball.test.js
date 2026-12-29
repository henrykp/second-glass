// The ball, the head and the free hand in first person: shape of the seam, limits of the movement, smoothness.
const test = require('node:test'), assert = require('node:assert');
globalThis.self = globalThis; const warn = console.warn; console.warn = () => {}; globalThis.THREE = require('../vendor/three.min.js'); console.warn = warn; globalThis.Physics = require('../js/physics.js');
const B = require('../js/ball.js'), H = require('../js/head.js');

test('the seam lies on the sphere and divides it into two equal parts', () => {
  for (let i = 0; i < 60; i++) assert.ok(Math.abs(Math.hypot(...B.curve(i / 60 * 2 * Math.PI)) - 1) < 1e-9);
  assert.ok(B.seam(...B.curve(1.234)) < 0.03); assert.ok(B.seam(0, 0, 1) > 0.3 && B.seam(0, 0, -1) > 0.3);
  // A quarter turn with a flip moves the curve onto itself: the two panels are the same.
  for (let i = 0; i < 40; i++) { const [x, y, z] = B.curve(i / 40 * 2 * Math.PI); assert.ok(B.seam(-y, x, -z) < 0.03, String(i)); }
});
test('near the camera the ball has its real size, the fuzz is not longer than two millimetres', () => {
  const r = Physics.BALL.r, g = B.geometry(r), p = g.attributes.position; for (let i = 0; i < p.count; i += 7) assert.ok(Math.abs(Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) - r) < 1e-6);
  assert.equal(g.parameters.radius, r); assert.equal(g.index.count, g.userData.full); assert.equal(g.userData.full, g.userData.body * (B.LAYERS + 1)); assert.ok(Math.max(...g.attributes.lay.array) === 1);
});
test('a ball that flies away becomes smaller, stays visible and is never larger than before', () => {
  const H = 900 / 0.8, r = Physics.BALL.r, width = (eye, k) => 2 * r / eye * H / 2 * k; let old = Infinity;
  for (let eye = 0.5; eye < 20; eye += 0.1) { const px = width(eye, 1), k = B.scale(eye, px, true), w = width(eye, k); assert.ok(k >= 1 && k <= B.scale(eye, 0, true), String(eye)); assert.ok(w < old, `at ${eye.toFixed(1)} m the ball does not become smaller`); if (eye > 5) assert.ok(w >= B.SMALL, `${eye.toFixed(1)} m: ${w}`); old = w; }
  assert.ok(B.scale(9, width(9, 1), true) < 1.6 && B.scale(9, 0, true) > 2); assert.equal(B.scale(1, width(1, 1), true), 1);
  // Far away, the ball of the basic graphics has the same size on the screen, although its mesh is larger.
  for (const eye of [9, 12, 16]) assert.ok(Math.abs(B.scale(eye, width(eye, 1), false) * B.PLAIN - B.scale(eye, width(eye, 1), true)) < 1e-9, String(eye)); assert.equal(B.scale(1, width(1, 1), false), 1);
  // In a small window the lower limit would make the ball larger than before: there the old size stays.
  assert.equal(B.scale(12, 0.8, true), B.scale(12, 0, true));
});
test('the head does not go past its limit and comes back when the player stops', () => {
  const h = new H.Head(); let worst = 0, roll = 0; for (let i = 0; i < 600; i++) { const a = i / 60, m = { ax: 30 * Math.sin(a * 3), az: 25 * Math.cos(a * 5), v: 4, lift: 0.3 * Math.sin(a * 9) }; h.move(1 / 60, m, Math.sin(a * 2) * 2, Math.cos(a), a); worst = Math.max(worst, Math.hypot(h.x, h.z)); roll = Math.max(roll, Math.abs(h.roll)); for (const k of ['lx', 'ly']) assert.ok(Math.abs(h[k]) <= H.MAX.lag); assert.ok(Math.abs(h.step) <= H.MAX.step); }
  assert.ok(worst > 0.02 && worst <= H.MAX.lean, String(worst)); assert.ok(roll > 0.003 && roll <= H.MAX.roll, String(roll)); for (let i = 0; i < 120; i++) h.move(1 / 60, { ax: 0, az: 0, v: 0, lift: 0 }, 1, 0, 10); assert.ok(Math.hypot(h.x, h.z) < 1e-3 && Math.abs(h.lx) < 1e-3 && Math.abs(h.roll) < 1e-3);
});
test('the system asks for reduced motion: the head and the racket stay still', () => {
  const h = new H.Head(); h.k = 0; h.move(1 / 60, { ax: 20, az: 9, v: 0, lift: 0.2 }, 1, 1, 3); h.move(1 / 60, { ax: 20, az: 9, v: 0, lift: 0.2 }, 2, 0, 3); assert.deepEqual([h.x, h.y, h.z, h.roll, h.lx, h.ly, h.step], [0, 0, 0, 0, 0, 0, 0]);
});
test('the free hand moves smoothly and symmetrically, and leaves the frame at the end', () => {
  const to = { r: 0.3, u: 0.9, f: 0.8 }; for (const kind of ['fh', 'bh', 'over']) {
    let old = null; for (let u = -0.8; u <= 1; u += 0.005) { const a = H.free(u, kind, 1, to), b = H.free(u, kind, -1, { ...to, r: -to.r }); assert.ok(Math.abs(a.r + b.r) < 1e-9 && Math.abs(a.u - b.u) < 1e-9); assert.ok(a.near >= 0 && a.near <= 1); if (old) assert.ok(Math.hypot(a.r - old.r, a.u - old.u, a.f - old.f) < 0.06, `${kind} ${u.toFixed(3)}`); old = a; }
    for (const u of [-0.7, 0.9]) assert.equal(H.free(u, kind, 1, to).u, H.REST.u);
  }
  assert.equal(H.free(-0.3, 'bh', 1, to).near, 1); assert.equal(H.free(0, 'bh', 1, to).near < 0.01, true); assert.ok(H.free(-0.25, 'over', 1, to).u > 0);
});
