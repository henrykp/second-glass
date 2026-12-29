// The document check finds the lines that cause conflicts between pull requests.
const test = require('node:test'), assert = require('node:assert');
const { check } = require('../tools/docs.js');
const found = (file, text) => check(file, text).map(x => x.m);

test('a date of the last change and a number of tests are errors', () => {
  assert.match(found('docs/state.md', 'Date of last change: 29 December 2026.')[0], /git shows the date/);
  assert.match(found('docs/state.md', '| `npm test` | 287 tests. All subjects |')[0], /npm test shows the number/);
});
test('a new row in the requirements is an error, but the old rows are correct', () => {
  assert.deepEqual(found('docs/requirements.md', '| 55 | A natural view | complete |'), []);
  assert.match(found('docs/requirements.md', '| 56 | A new request | complete |')[0], /in its issue/);
  assert.deepEqual(found('docs/ci.md', '| 56 | A different table | complete |'), []);
});
test('the rule itself and a code example are not errors', () => {
  assert.deepEqual(found('CLAUDE.md', 'Do not write a number of tests or a date of the last change.'), []);
  assert.deepEqual(found('docs/ci.md', '```\nDate of last change: today\n```'), []);
});
