// The lens of the first-person view: it is reversible, does not stretch the picture, and the camera is at the eyes before each swing.
const test = require('node:test'), assert = require('node:assert');
const L = require('../js/lens.js');
const SCREENS = { portrait: 390 / 780, tall: 360 / 740, tablet: 768 / 960, landscape: 844 / 330, desktop: 1380 / 900, wide: 21 / 9 };
const point = (d, bend) => { const w = L.depth(...d, bend); return [d[0] / w, d[1] / w]; };
// How much a small circle becomes an ellipse at a point of the screen: the ratio of its axes.
function stretch(X, Y, bend) {
  const e = 1e-4, unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, r = unit(L.ray(X, Y, bend)), dif = q => unit(q).map((x, i) => (x - r[i]) / e), a = dif(L.ray(X + e, Y, bend)), b = dif(L.ray(X, Y + e, bend)), dot = (p, q) => p.reduce((s, x, i) => s + x * q[i], 0);
  const E = dot(a, a), F = dot(a, b), G = dot(b, b), t = (E + G) / 2, q = Math.sqrt((E - G) ** 2 / 4 + F * F); return Math.sqrt((t + q) / (t - q));
}

test('a screen point goes to a direction and back to the same point', () => {
  for (const bend of [L.PANINI, L.EYES, [1, 1], [0, 0]]) for (let X = -1; X <= 1; X += 0.25) for (let Y = -1.5; Y <= 1.5; Y += 0.25) { const [x, y] = point(L.ray(X, Y, bend).map(v => v * 7), bend); assert.ok(Math.abs(x - X) < 1e-9 && Math.abs(y - Y) < 1e-9, `${bend} ${X} ${Y}`); }
});
test('Panini has the same formula as before: x = 2·tan(θ/2)', () => {
  for (const th of [-1.1, -0.4, 0.3, 1]) { const [x, y] = point([Math.sin(th), 0.5, -Math.cos(th)], L.PANINI); assert.ok(Math.abs(x - 2 * Math.tan(th / 2)) < 1e-9); assert.ok(Math.abs(y - 0.5 * 2 / (1 + Math.cos(th))) < 1e-9); }
});
test('the view is 80° wide on a phone in portrait and 105° on a wide screen, without steps between them', () => {
  assert.equal(L.degrees(SCREENS.portrait), 80); assert.equal(L.degrees(SCREENS.landscape), 105); assert.equal(L.degrees(SCREENS.desktop), 105);
  for (let a = 0.4; a < 2.5; a += 0.01) assert.ok(L.degrees(a + 0.01) - L.degrees(a) >= 0 && L.degrees(a + 0.01) - L.degrees(a) < 0.5);
  const [x, , z] = L.ray(L.half(1.6), 0, L.EYES); assert.ok(Math.abs(Math.atan2(x, -z) * 360 / Math.PI - 105) < 1e-9);
});
test('no screen stretches a small shape by more than 35%, also in the corners', () => {
  for (const [name, aspect] of Object.entries(SCREENS)) { const X = L.half(aspect), Y = X / aspect; let top = 0; for (const x of [0, 0.5, 1]) for (const y of [0, 0.5, 1]) top = Math.max(top, stretch(X * x, Y * y, L.EYES)); assert.ok(top < 1.35, `${name}: ${top.toFixed(2)}`); }
  assert.ok(stretch(1.1, 2.2, L.PANINI) > 2.3, 'the old view of a phone in portrait');
});
test('the camera goes back only while you select a place', () => {
  const o = { mode: 'pause', st: 'freezeA', chosen: false, swung: false, left: 1, k: 1 }, w = q => L.wants({ ...o, ...q });
  assert.ok(w({})); assert.ok(w({ chosen: true }), 'the moment of the hit is a part of this pause'); for (const st of ['ready', 'pre', 'fly', 'freezeB', 'out']) assert.ok(!w({ st }), st);
  const slow = q => w({ mode: 'slow', st: 'fly', ...q }); assert.ok(slow({})); assert.ok(slow({ st: 'pre' }) && slow({ st: 'ready' })); assert.ok(!slow({ chosen: true })); assert.ok(!slow({ swung: true })); assert.ok(!slow({ left: 0 })); assert.ok(slow({ left: 0.3 }) && !slow({ left: 0.3, k: 0 }), 'in a long rally, the camera does not leave the eyes for a moment'); assert.ok(!slow({ st: 'out' }));
  for (const st of ['ready', 'pre', 'fly', 'out']) assert.ok(!w({ mode: 'real', st }), 'real time has no step back');
});
test('the glide is smooth, ends before the contact and does not exist with reduced motion', () => {
  let k = 1, t = 0, top = 0, old = L.soft(1); while (k > 0) { k = L.glide(k, false, 1 / 60, false); t += 1 / 60; top = Math.max(top, (old - L.soft(k)) * L.BACK.d * 60); old = L.soft(k); }
  const slow = require('../js/levels.js').MODES.slow.rate; assert.ok(t < L.BACK.soon / slow && L.BACK.soon < L.BACK.swing, `${t} s`); assert.ok(top < 5, `${top} m/s`); assert.equal(L.glide(1, false, 1 / 60, true), 0); assert.equal(L.glide(0, true, 1 / 60, true), 1);
});
