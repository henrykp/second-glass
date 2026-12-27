// Замах левши и правши, соперники с разными руками.
const test = require('node:test'), assert = require('node:assert');
global.self = global; const warn = console.warn; console.warn = () => {}; global.THREE = require('../vendor/three.min.js'); console.warn = warn; require('../js/figures.js');
const D = require('../js/drills.js'), F = global.Figures, v = (x, y, z) => new THREE.Vector3(x, y, z);
// Векторы поз берутся из общего кольца и живут один кадр, поэтому замах строим заново на каждый момент, как в игре.
const swing = (hs, s, kind, open = 0.18) => { const f = v(0, 0, -1), r = v(1, 0, 0), y = { ground: 0.8, air: 1.2, over: 2.4 }[kind]; const ready = { hand: v(0.21 * hs, 1, -0.36), dir: v(-0.2 * hs, 0.8, -0.5), normal: v(hs, 0, 0), el: v(0.5 * hs, -1, 0.4) }; return F.swingKeys({ x: 0, z: 0 }, f, r, { contact: { x: 0.6 * s, y, z: -0.4 }, aim: { x: 0, z: -1 }, s, air: kind === 'air', open }, hs, ready); };

test('замах левши зеркален замаху правши', () => {
  for (const kind of ['ground', 'air', 'over']) for (const own of kind === 'over' ? [1] : [1, -1]) {
    for (let u = -0.9; u < 0.9; u += 0.05) { const get = (h, s) => { const p = F.swingAt(swing(h, s, kind).keys, u); return { hand: p.hand.clone(), q: p.q.clone() }; }, a = get(1, own), b = get(-1, -own), up = q => v(0, 1, 0).applyQuaternion(q), p = up(a.q), q = up(b.q); assert.ok(Math.abs(a.hand.x + b.hand.x) + Math.abs(a.hand.y - b.hand.y) + Math.abs(a.hand.z - b.hand.z) < 1e-4, `${kind} ${own} кисть ${u.toFixed(2)}`); assert.ok(Math.abs(p.x + q.x) + Math.abs(p.y - q.y) + Math.abs(p.z - q.z) < 1e-3, `${kind} ${own} ракетка ${u.toFixed(2)}`); } }
});
test('ракетка не проворачивается рывком', () => {
  for (const hs of [1, -1]) for (const kind of ['ground', 'air', 'over']) for (const own of kind === 'over' ? [1] : [1, -1]) { let p = null; for (let u = -1; u < 1; u += 1 / 120) { const g = F.swingAt(swing(hs, own * hs, kind).keys, u), q = { hand: g.hand.clone(), q: g.q.clone() }; if (p) assert.ok(p.q.angleTo(q.q) * 120 < 45 && p.hand.distanceTo(q.hand) * 120 < 16, `${kind} ${hs} ${own} ${u.toFixed(2)}`); p = q; } }
});
test('поздний замах идёт быстрее, но без скачков, и приходит к мячу вовремя', () => {
  for (const lead of [0.05, 0.15, 0.4, 0.9, 2]) for (const u0 of [undefined, -0.2]) { const sw = { t: 5, start: 5 - lead, u0, to: 5.5 }; let p = null; for (let t = 5 - lead; t <= 5.5; t += 0.001) { const u = F.phaseOf(t, sw, -0.95, 0.9); if (p !== null) assert.ok(u >= p - 1e-9 && u - p < 0.03, `${lead} ${u0} ${t}`); p = u; } assert.ok(Math.abs(F.phaseOf(5, sw, -0.95, 0.9)) < 1e-9 && Math.abs(p - 0.9) < 0.01); }
});
test('рука соперника: мяч с его правильной стороны, стоит он там, где задано', () => {
  for (const k of ['serve', 'double', 'net', 'over', 'pair']) for (const foes of [['left', 'right'], ['right', 'left'], ['left', 'left'], ['right', 'right']]) for (const side of ['left', 'right']) for (let s = 1; s < 6; s++) { const r = D.makeRally(k, { seed: s * 7, side, hand: 'left', foes });
    r.opps.forEach((o, i) => { const x = i ? -r.from.x : r.from.x; assert.equal(r.foes[i], foes[x < 0 ? 0 : 1] === 'left' ? -1 : 1); }); assert.equal(Math.sign(r.opps[0].x - r.from.x), r.foes[0]); assert.ok(Math.abs(r.opps[0].x) < 4.7); }
});
test('для ответа соперник встаёт так, что мяч спереди и сбоку, и успевает к нему', () => {
  for (const hs of [1, -1]) for (const y of [0.5, 1.2, 2.5]) for (let a = 0; a < 12; a++) for (const d of [0.3, 1.2, 2.2]) { const o = { x: 1, z: -5 }, h = { x: 1 + Math.cos(a / 6 * Math.PI) * d, y, z: -5 + Math.sin(a / 6 * Math.PI) * d, t: 0.32 + d / 3 }, p = D.replyFrom(o, h, hs), front = h.z - p.z, side = (p.x - h.x) * hs * (p.fh ? 1 : -1), way = D.makePath(o, p, p.wait, 0, { v: p.v, a: 24 });
    assert.ok(front > 0.15 && side > 0.2 && Math.hypot(front, side) < 0.75, `${hs} ${y} ${a} ${d}`); assert.ok(p.wait >= 0.08 && p.v <= 6); assert.ok(way.end < h.t + 0.12, `опоздал на ${(way.end - h.t).toFixed(2)}: ${hs} ${y} ${a} ${d}`); }
});
test('бэкхенд после отскока заканчивается впереди, а не вытянутой вбок рукой', () => {
  for (const hs of [1, -1]) for (const open of [0.18, 0.9]) for (let u = 0.1; u <= 0.6; u += 0.02) {
    const h = F.swingAt(swing(hs, -hs, 'ground', open).keys, u).hand, ahead = -h.z, side = h.x * hs;
    assert.ok(ahead > 0.35, `${hs} ${open} ${u.toFixed(2)}: кисть впереди на ${ahead.toFixed(2)} м`); assert.ok(side < 0.5, `${hs} ${open} ${u.toFixed(2)}: кисть сбоку на ${side.toFixed(2)} м`);
  }
});
