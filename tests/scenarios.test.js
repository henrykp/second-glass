// Twelve test scenarios: each time the same contacts, and exactly those that the name promises.
const test = require('node:test'), assert = require('node:assert'), S = require('../tools/scenarios.js'), I = require('../js/sound-impact.js'), V = require('../js/sound-move.js');
const kinds = id => S.build(id).events.map(e => e.kind).join(' '), all = S.ORDER.map(S.build);
test('there are twelve scenarios, they do not change between runs', () => { assert.equal(S.ORDER.length, 12); all.forEach((s, i) => assert.deepEqual(S.build(S.ORDER[i]), s)); });
test('the contacts agree with the name', () => {
  assert.equal(kinds('slice'), 'hit floor glass'); assert.match(kinds('turf'), /^floor floor floor/); assert.match(kinds('glass'), /glass/); assert.match(kinds('double'), /^hit floor glass glass/); assert.match(kinds('mesh'), /^mesh/); assert.match(kinds('cord'), /^hit cord/); assert.equal(kinds('serve'), 'hit floor hit floor'); assert.equal(kinds('pass'), 'hit glass');
  assert.ok(S.build('run').moves.length > 5); assert.equal(S.build('pass').moves.length, 1);
});
test('the time goes forwards, all contacts are on the court', () => { for (const s of all) for (const L of [s.events, s.moves]) L.forEach((e, i) => { assert.ok(!i || e.t >= L[i - 1].t, s.id); assert.ok(Math.abs(e.x) < 5.1 && Math.abs(e.z) < 10.1 && e.y > -0.01, s.id); }); });
test('the bounces fade, the ladder of hits rises, a smash is much louder than a soft hit', () => { const g = id => S.build(id).events.map(e => I.shape(e).gain); g('turf').forEach((v, i, a) => assert.ok(!i || v <= a[i - 1])); const l = g('ladder'); for (let i = 1; i < 5; i++) assert.ok(l[i] > l[i - 1]); assert.ok(20 * Math.log10(g('smash')[0] / g('forehand')[0]) > 10); });
test('the steps of the opponent go from left to right, the ball near the head is fast', () => { const m = S.build('run').moves; assert.ok(m[0].x < -2 && m.at(-1).x > 2); const p = S.build('pass').moves[0]; assert.ok(p.speed > 20 && p.miss < 1 && V.shape(p).gain > 0.3); });
