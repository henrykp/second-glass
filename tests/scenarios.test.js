// Двенадцать проверочных сценариев: каждый раз те же касания и именно те, что обещает название.
const test = require('node:test'), assert = require('node:assert'), S = require('../tools/scenarios.js'), I = require('../js/sound-impact.js'), V = require('../js/sound-move.js');
const kinds = id => S.build(id).events.map(e => e.kind).join(' '), all = S.ORDER.map(S.build);
test('сценариев двенадцать, они не меняются от запуска к запуску', () => { assert.equal(S.ORDER.length, 12); all.forEach((s, i) => assert.deepEqual(S.build(S.ORDER[i]), s)); });
test('касания те, что в названии', () => {
  assert.equal(kinds('slice'), 'hit floor glass'); assert.match(kinds('turf'), /^floor floor floor/); assert.match(kinds('glass'), /glass/); assert.match(kinds('double'), /^hit floor glass glass/); assert.match(kinds('mesh'), /^mesh/); assert.match(kinds('cord'), /^hit cord/); assert.equal(kinds('serve'), 'hit floor hit floor'); assert.equal(kinds('pass'), 'hit glass');
  assert.ok(S.build('run').moves.length > 5); assert.equal(S.build('pass').moves.length, 1);
});
test('время идёт вперёд, все касания на корте', () => { for (const s of all) for (const L of [s.events, s.moves]) L.forEach((e, i) => { assert.ok(!i || e.t >= L[i - 1].t, s.id); assert.ok(Math.abs(e.x) < 5.1 && Math.abs(e.z) < 10.1 && e.y > -0.01, s.id); }); });
test('отскоки затухают, лестница ударов растёт, смэш намного громче мягкого', () => { const g = id => S.build(id).events.map(e => I.shape(e).gain); g('turf').forEach((v, i, a) => assert.ok(!i || v <= a[i - 1])); const l = g('ladder'); for (let i = 1; i < 5; i++) assert.ok(l[i] > l[i - 1]); assert.ok(20 * Math.log10(g('smash')[0] / g('forehand')[0]) > 10); });
test('шаги соперника идут слева направо, мяч у головы быстрый', () => { const m = S.build('run').moves; assert.ok(m[0].x < -2 && m.at(-1).x > 2); const p = S.build('pass').moves[0]; assert.ok(p.speed > 20 && p.miss < 1 && V.shape(p).gain > 0.3); });
