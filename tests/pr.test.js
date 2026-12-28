// The next step for a pull request: a problem must not look ready, and corrections come before the wait.
const test = require('node:test'), assert = require('node:assert'), { next, checks, report } = require('../tools/pr.js');
const run = (name, conclusion, startedAt = '1') => ({ __typename: 'CheckRun', name, status: conclusion ? 'COMPLETED' : 'IN_PROGRESS', conclusion, startedAt }), list = nodes => ({ totalCount: nodes.length, nodes });
const thread = (isResolved, body = 'text') => ({ id: 'T1', isResolved, path: 'a.js', line: 3, comments: list([{ databaseId: 7, author: { login: 'x' }, authorAssociation: 'NONE', createdAt: '2', body }]) });
const pr = (o = {}, runs = [run('Checks passed', 'SUCCESS')]) => ({ number: 1, title: 't', url: 'u', state: 'OPEN', isDraft: false, mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', headRefName: 'b', baseRefName: 'main', headRefOid: 'abcdefgh', closingIssuesReferences: list([]), comments: list([]), reviews: list([]), reviewThreads: list([]), commits: { nodes: [{ commit: { committedDate: '1', statusCheckRollup: { contexts: list(runs) } } }] }, ...o });

test('a pull request is ready only with the gate, without open conversations and without a block', () => {
  assert.match(next(pr()), /^ready/); assert.match(next(pr({ reviewThreads: list([thread(true)]) })), /^ready/);
  assert.match(next(pr({ reviewThreads: list([thread(false)]) })), /^open conversations \(1\)/);
  assert.match(next(pr({}, [])), /^wait/); assert.match(next(pr({}, [run('Other', 'SUCCESS')])), /^wait/);
  assert.match(next(pr({ commits: { nodes: [{ commit: { statusCheckRollup: null } }] } })), /^wait/);
  assert.match(next(pr({ baseRefName: 'previous' })), /^chained: do not merge/);
  assert.match(next(pr({ mergeStateStatus: 'BLOCKED' })), /^blocked/); assert.match(next(pr({ mergeStateStatus: 'BEHIND' })), /^blocked/); assert.match(next(pr({ isDraft: true })), /^draft/); assert.match(next(pr({ mergeable: 'UNKNOWN' })), /^wait/);
});
test('problems come before the wait, and a complete pull request has no other step', () => {
  const busy = run('Slow', null);
  assert.match(next(pr({ mergeable: 'CONFLICTING' }, [busy])), /^conflict/); assert.match(next(pr({}, [busy, run('Bad', 'FAILURE')])), /^failed checks \(Bad\)/); assert.match(next(pr({ reviewThreads: list([thread(false)]) }, [busy])), /^open conversations/);
  assert.match(next(pr({ state: 'MERGED', mergeable: 'UNKNOWN' })), /^merged/); assert.match(next(pr({ state: 'CLOSED' })), /^closed/);
});
test('the newest run of a check counts, and a commit status is a check also', () => {
  assert.deepEqual(checks(pr({}, [run('A', 'SUCCESS', '2'), run('A', 'FAILURE', '1')])).map(c => c.result), ['pass']);
  assert.deepEqual(checks(pr({}, [run('A', 'SKIPPED'), run('B', 'TIMED_OUT'), { __typename: 'StatusContext', context: 'C', state: 'SUCCESS' }, { __typename: 'StatusContext', context: 'D', state: 'PENDING' }])).map(c => c.result), ['pass', 'fail', 'pass', 'wait']);
});
test('the report shows open conversations with their numbers, and says when a list is not complete', () => {
  const r = report(pr({ reviewThreads: list([thread(false, 'open text'), thread(true, 'old text')]) })); assert.match(r, /thread T1, a\.js:3, reply to comment 7/); assert.match(r, /open text/); assert.doesNotMatch(r, /old text|WARNING/);
  assert.match(report(pr({ comments: { totalCount: 101, nodes: [] } })), /WARNING: this list is not complete: comments/);
});
