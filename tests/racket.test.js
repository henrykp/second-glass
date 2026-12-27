// Ракетка живых игроков: размеры по правилам FIP (раздел The Padel Racket) и цельная сетка.
const test = require('node:test'), assert = require('node:assert'), warn = console.warn;
global.self = global; console.warn = () => {}; global.THREE = require('../vendor/three.min.js'); console.warn = warn; require('../js/racket.js');
const { S, holes, outline, heart, away, inside, depth, shape } = global.Rackets;

test('размеры ракетки не выходят за правила FIP', () => {
  for (const near of [true, false]) {
    const { P } = shape(near), lo = [9, 9, 9], hi = [-9, -9, -9]; let head = 0; for (let i = 0; i < P.length; i += 3) { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); } if (P[i + 1] > S.neck) head = Math.max(head, Math.abs(P[i + 2])); }
    assert.ok(hi[1] - lo[1] <= 0.4551, `длина ${hi[1] - lo[1]}`); assert.ok(hi[0] - lo[0] <= 0.2601, `ширина ${hi[0] - lo[0]}`); assert.ok(head * 2 <= 0.038, `толщина головы ${head * 2}`); assert.ok(hi[2] - lo[2] <= 0.05, `толщина ручки ${hi[2] - lo[2]}`);
  }
  assert.ok(S.grip - S.butt <= 0.2, 'ручка длиннее 20 см'); assert.ok(S.hole * 2 >= 0.009 && S.hole * 2 <= 0.013, 'отверстие 9–13 мм');
});
test('отверстия лежат внутри головы, не касаются края, сердечка и друг друга', () => {
  const L = outline(80), H = heart(6), G = holes(); assert.ok(G.length > 40);
  G.forEach((p, i) => { assert.ok(inside(p, L) && away(p, L) > S.hole + S.rim && away(p, H) > S.hole + 0.005 && !inside(p, H)); for (const q of G.slice(i + 1)) assert.ok(p.distanceTo(q) > S.hole * 2 + 0.004); });
});
test('у сетки нет пустых значений, нормали единичные, а стороны смотрят наружу', () => {
  for (const near of [true, false]) {
    const { P, N, U, I } = shape(near); assert.ok([...P, ...N, ...U].every(Number.isFinite)); assert.ok(U.every(u => u >= 0 && u <= 1)); for (let i = 0; i < N.length; i += 3) assert.ok(Math.abs(Math.hypot(N[i], N[i + 1], N[i + 2]) - 1) < 1e-6);
    const v = i => new global.THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), n = i => new global.THREE.Vector3(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); let bad = 0;
    for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], f = v(b).sub(v(a)).cross(v(c).sub(v(a))); if (f.length() > 1e-10 && f.dot(n(a).add(n(b)).add(n(c))) < 0) bad++; } assert.strictEqual(bad, 0, `вывернуто треугольников: ${bad}`);
  }
});
test('глубина точки: ноль снаружи и на ручке, больше нуля в голове', () => {
  assert.strictEqual(depth({ x: 0, y: 0.1, z: 0 }), 0); assert.strictEqual(depth({ x: 0.2, y: 0.3, z: 0 }), 0); assert.strictEqual(depth({ x: 0, y: 0.3, z: 0.03 }), 0); assert.ok(depth({ x: 0, y: 0.3, z: 0 }) > 0.017);
});
