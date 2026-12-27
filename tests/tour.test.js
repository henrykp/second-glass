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

// What operates in a step. el: an element that is inside each of these selectors.
const step = id => T.STEPS[ix(id)], el = (...inside) => ({ closest: q => q.split(',').some(x => inside.includes(x)) || null });
test('only the controls that the step names operate', () => {
  assert.ok(T.allows(step('spot'), el('#dock'))); assert.ok(T.allows(step('spot'), el('#mapbox'))); assert.ok(T.allows(step('start'), el('#start .field')), 'the settings of the set'); assert.ok(!T.allows(step('start'), el('#start')), 'a different drill'); for (const k of ['#gear', '#view', '#views', '#home .level']) assert.ok(!T.allows(step('spot'), el(k)), k);
  assert.ok(!T.allows(step('hello'), el('#home .level')), 'the first card has no control'); assert.ok(!T.allows(step('ball'), el('#view')), 'the user only looks at a bright court'); assert.ok(!T.allows(step('part'), el('#dock', '[data-back]')), 'a button that goes back'); assert.ok(!T.allows(step('review'), el('#sheet', '#acts')), 'the next rally'); assert.ok(!T.allows(step('spot'), {}), 'a target that is not an element');
});
test('only the keys of the step operate, and a permitted button keeps its own keys', () => {
  assert.ok(T.passes(step('spot'), 'Digit2')); assert.ok(!T.passes(step('spot'), 'Digit4')); assert.ok(T.passes(step('part'), 'KeyA')); assert.ok(T.passes(step('start'), 'Space')); for (const k of ['Space', 'KeyL', 'KeyN', 'KeyV', 'KeyR', 'Backspace']) assert.ok(!T.passes(step('review'), k), k);
  assert.ok(T.passes(step('review'), 'Space', 'button')); assert.ok(!T.passes(step('review'), 'KeyR', 'button')); assert.ok(T.passes(step('review'), 'Digit5', 'field')); for (const k of ['ArrowLeft', 'F5', 'PageDown']) assert.ok(T.passes(step('hello'), k), k);
});
test('between two steps nothing operates, and away from the step only the way back', () => { const s = step('shot'); assert.ok(!T.allows(T.scene(s, false, true), el('#dock'))); assert.ok(T.allows(T.scene(s, true, false), el('#views [data-view=play]'))); assert.ok(!T.allows(T.scene(s, true, false), el('#dock'))); });
