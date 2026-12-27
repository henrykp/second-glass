// Levels: each one is a different pair of hint and tempo, old saves keep their meaning, and a set counts at its easiest moment.
const test = require('node:test'), assert = require('node:assert'), L = require('../js/levels.js');
test('the levels have the pairs that the owner gave', () => {
  assert.deepEqual(L.ORDER, ['easy', 'medium', 'hard', 'extra', 'real', 'own']);
  assert.deepEqual(L.ORDER.slice(0, 5).map(k => Object.values(L.of(k))), [['path', 'pause'], ['dir', 'pause'], ['none', 'pause'], ['none', 'slow'], ['none', 'real']]);
  assert.deepEqual(L.of('own', { aid: 'dir', mode: 'real' }), { aid: 'dir', mode: 'real' });
});
test('an old save keeps its hint and its tempo', () => {
  for (const [o, want] of [[{ level: 'easy', mode: 'pause' }, 'easy'], [{ level: 'hard', mode: 'pause' }, 'hard'], [{ level: 'hard', mode: 'slow' }, 'extra'], [{ level: 'hard', mode: 'real' }, 'real'], [{}, 'easy'], [undefined, 'easy'], [{ level: 'garbage', mode: 'garbage' }, 'easy']]) assert.equal(L.read(o).level, want);
  const r = L.read({ level: 'easy', mode: 'real' }); assert.equal(r.level, 'own'); assert.deepEqual(L.of(r.level, r.own), { aid: 'path', mode: 'real' });
});
test('a new save returns as it was, and a broken own level does not stop the app', () => {
  for (const level of L.ORDER) { const s = { level, own: { aid: 'dir', mode: 'real' } }; assert.deepEqual(L.read(s), s); }
  const r = L.read({ level: 'own', own: { aid: 'x', mode: 'pause' } }); assert.ok(L.AIDS[L.of(r.level, r.own).aid]);
});
test('each pair has its own history, and the two old histories stay', () => {
  assert.equal(L.tag(L.of('hard')), ''); assert.equal(L.tag(L.of('easy')), ':easy'); const T = new Set(); for (const aid in L.AIDS) for (const mode in L.MODES) T.add(L.tag({ aid, mode })); assert.equal(T.size, 9);
});
test('a set counts at the easiest hint and tempo that the user had', () => {
  assert.deepEqual(L.easier(L.of('real'), L.of('medium')), { aid: 'dir', mode: 'pause' }); assert.deepEqual(L.easier(L.of('hard'), L.of('hard')), L.of('hard'));
  assert.deepEqual(['easy', 'medium', 'hard', 'extra', 'real', 'own'].map(L.next), ['medium', 'hard', 'extra', 'real', null, null]);
});
