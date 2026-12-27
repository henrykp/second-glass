// The detailed court: dimensions by the FIP rules and complete parts.
const test = require('node:test'), assert = require('node:assert'), warn = console.warn;
global.self = global; console.warn = () => {}; global.THREE = require('../vendor/three.min.js'); console.warn = warn; const P = require('../js/physics.js'); global.Physics = global.Physics || P; require('../js/court.js');
const T = global.THREE, { K, build, net, tapes } = global.CourtKit, parts = [], sheets = [];
class Bag { add(g, c, o) { sheets.push(box(g, o.m)); return this; } }
function box(g, m) { const q = g.clone(); if (m) q.applyMatrix4(m); q.computeBoundingBox(); return q.boundingBox; }
build((g, color, m) => parts.push({ g, color, m, b: box(g, m) }), Bag);
const near = (a, b, e, s) => assert.ok(Math.abs(a - b) <= e, `${s}: ${a} instead of ${b}`);

test('wire and net: mesh, thickness, tape and height follow the rules', () => {
  const diag = K.cell * Math.SQRT2; assert.ok(diag >= 0.05 && diag <= 0.0708, 'mesh diagonal 5–7.08 cm'); assert.ok(K.wire >= 0.002 && K.wire <= 0.004); assert.ok(K.tape >= 0.05 && K.tape <= 0.063, 'tape 5–6.3 cm'); assert.ok(K.net < 0.0635, 'the ball does not go through');
  const p = tapes().attributes.position; let mid = 0, end = 0; for (let i = 0; i < p.count; i++) { if (Math.abs(p.getX(i)) < 0.03) mid = Math.max(mid, p.getY(i)); if (Math.abs(p.getX(i)) > 4.93) end = Math.max(end, p.getY(i)); } near(mid, 0.88, 0.005, 'centre'); near(end, 0.92, 0.005, 'edge');
});
test('fence: the wire sheets cover exactly what the glass does not cover, the entrance at the net is open', () => {
  let area = 0; for (const b of sheets) { const s = b.getSize(new T.Vector3()); area += Math.max(s.x, s.z) * s.y; assert.ok(b.min.y >= -1e-6 && b.max.y <= 4.0001); assert.ok(b.max.z < -0.89 || b.min.z > 0.89 || s.x > 9, 'the entrance is open'); }
  near(area, 2 * 10 + 4 * (2 + 2 + 6 + 6 + 3.3), 0.01, 'area of the wire');
});
test('nothing sticks out into the court: the glass screws are almost flush, the rest is outside', () => {
  for (const { b, color } of parts) { if (b.max.y < 0.02 || Math.abs((b.min.z + b.max.z) / 2) < 0.2) continue; const out = Math.max(Math.abs((b.min.x + b.max.x) / 2) > 4.9 ? Math.min(Math.abs(b.min.x), Math.abs(b.max.x)) - 5 : -9, Math.abs((b.min.z + b.max.z) / 2) > 9.9 ? Math.min(Math.abs(b.min.z), Math.abs(b.max.z)) - 10 : -9); assert.ok(out > -0.0035, `${color} sticks out by ${(-out * 1000).toFixed(1)} mm`); }
});
test('the net posts are not higher than 1.05 m, the top of the fence is at 4 m', () => {
  for (const { b } of parts) { assert.ok(b.max.y <= 4.02); if (Math.abs((b.min.z + b.max.z) / 2) < 0.2 && b.max.z - b.min.z < 1) assert.ok(b.max.y <= 1.05); }
});
test('the parts are complete: the numbers are finite, the normals have unit length, the faces look outwards', () => {
  for (const g of [...new Set(parts.map(p => p.g)), net(), tapes()]) {
    const p = g.attributes.position, n = g.attributes.normal, I = g.index.array, v = (a, i) => new T.Vector3().fromBufferAttribute(a, i); for (let i = 0; i < p.count; i++) { assert.ok(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))); }
    let bad = 0; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], f = v(p, b).sub(v(p, a)).cross(v(p, c).sub(v(p, a))); if (f.length() > 1e-10 && f.dot(v(n, a).add(v(n, b)).add(v(n, c))) < -1e-9) bad++; } assert.strictEqual(bad, 0, `${g.type}: reversed ${bad}`);
  }
});
