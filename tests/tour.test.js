// The tour: each step waits for the correct moment of a rally, and no rally can hold it.
const test = require('node:test'), assert = require('node:assert'), T = require('../js/tour.js'), ix = id => T.STEPS.findIndex(s => s.id === id), app = (S, o) => ({ S: () => S, view: () => 'play', label: () => true, ...o });
const id = (from, S, o) => T.STEPS[T.where(ix(from), app(S, o))].id, R = (st, o) => ({ st, mode: 'pause', spot: null, ...o });
test('a rally with pauses shows each decision in its sequence', () => {
  assert.equal(id('court', R('ready'), { view: () => 'home' }), 'court'); assert.equal(id('court', R('ready')), 'start'); assert.equal(id('start', R('pre')), 'watch'); assert.equal(id('watch', R('fly')), 'watch'); assert.equal(id('watch', R('freezeA')), 'ball');
  assert.equal(id('spot', R('freezeA')), 'spot'); assert.equal(id('spot', R('freezeA', { spot: 1 })), 'time'); assert.equal(id('time', R('fly', { spot: 1 })), 'shot'); assert.equal(id('shot', R('freezeB', { spot: 1, aiming: true })), 'part'); assert.equal(id('part', R('fly', { spot: 1, aiming: true, committed: true })), 'review');
});
test('without a hint the step about the label does not show', () => assert.equal(id('watch', R('freezeA'), { label: () => false }), 'spot'));
test('without pauses there is one step for all decisions', () => { assert.equal(id('watch', R('fly', { mode: 'real' })), 'live'); assert.equal(id('live', R('review', { mode: 'real' })), 'review'); });
test('a missed ball goes to the review, and a stopped rally goes back to the start', () => { for (const k of ['spot', 'time', 'shot', 'part']) { assert.equal(id(k, R('review', { spot: 1 })), 'review'); assert.equal(id(k, R('ready')), 'start'); } });
test('the tour waits if the user goes to a different section', () => assert.equal(id('spot', R('freezeA', { spot: 1 }), { view: () => 'theory' }), 'spot'));
