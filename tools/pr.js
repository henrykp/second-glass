// The state of one pull request: checks, conversations, comments and the next step. It only reads. node tools/pr.js [number]
// Without a number, it uses the pull request of the current branch. Refer to .claude/skills/pull-request/SKILL.md.
'use strict';
const { execFileSync } = require('child_process');
const OWNER = 'henrykp', NAME = 'second-glass', REPO = `${OWNER}/${NAME}`, GATE = 'Checks passed', PREVIEW = '<!-- preview -->';
const QUERY = `query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){
  number title url state isDraft mergeable mergeStateStatus baseRefName headRefName headRefOid isCrossRepository
  closingIssuesReferences(first:20){nodes{number title state}}
  comments(last:100){totalCount nodes{author{login} authorAssociation createdAt body}}
  reviews(last:100){totalCount nodes{author{login} authorAssociation state submittedAt body}}
  reviewThreads(first:100){totalCount nodes{id isResolved isOutdated path line comments(first:50){totalCount nodes{databaseId author{login} authorAssociation createdAt body}}}}
  commits(last:1){nodes{commit{committedDate statusCheckRollup{contexts(first:100){totalCount nodes{__typename
    ... on CheckRun{name status conclusion detailsUrl startedAt} ... on StatusContext{context state targetUrl createdAt}}}}}}}
}}}`;

// A check run and a commit status have different fields. The result is pass, fail or wait.
function check(c) {
  if (c.__typename === 'StatusContext') return { name: c.context, url: c.targetUrl, at: c.createdAt, result: c.state === 'SUCCESS' ? 'pass' : ['PENDING', 'EXPECTED'].includes(c.state) ? 'wait' : 'fail' };
  return { name: c.name, url: c.detailsUrl, at: c.startedAt, result: c.status !== 'COMPLETED' ? 'wait' : ['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(c.conclusion) ? 'pass' : 'fail' };
}
// A second run of a check has the same name. Only the newest one counts.
function checks(p) {
  const all = p.commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes || [], by = new Map();
  for (const c of all.map(check)) { const old = by.get(c.name); if (!old || (c.at || '') >= (old.at || '')) by.set(c.name, c); }
  return [...by.values()];
}
const open = p => p.reviewThreads.nodes.filter(t => !t.isResolved);

// The next step. The sequence is important: a push starts the checks again, thus all corrections come before the wait.
function next(p) {
  if (p.state === 'MERGED') return 'merged: do the stage "After the merge"';
  if (p.state === 'CLOSED') return 'closed: stop';
  const list = checks(p), bad = list.filter(c => c.result === 'fail'), wait = list.filter(c => c.result === 'wait'), gate = list.find(c => c.name === GATE);
  if (p.mergeable === 'CONFLICTING') return 'conflict: do the stage "Conflicts"';
  if (bad.length) return `failed checks (${bad.map(c => c.name).join(', ')}): do the stage "Failed checks"`;
  if (open(p).length) return `open conversations (${open(p).length}): do the stage "Review comments"`;
  if (wait.length || !gate) return 'wait: the checks are not complete';
  if (p.isDraft) return 'draft: complete the work, then mark it as ready for review';
  if (p.mergeable === 'UNKNOWN' || p.mergeStateStatus === 'UNKNOWN') return 'wait: GitHub calculates the merge state. Start this command again';
  if (p.baseRefName !== 'main') return `chained: do not merge. The base is ${p.baseRefName}, so a merge does not go into main. Do the stage "Chained branches"`;
  if (['CLEAN', 'UNSTABLE', 'HAS_HOOKS'].includes(p.mergeStateStatus)) return 'ready: read the comments below, then tell the owner';
  return `blocked (${p.mergeStateStatus}): find the cause in the rules of main`;
}

const indent = s => s.trim().split('\n').map(l => '    ' + l).join('\n'), who = c => `${c.author?.login || 'deleted user'} (${c.authorAssociation})`;
function report(p) {
  const out = [`#${p.number} ${p.title}`, p.url, `State: ${p.state}${p.isDraft ? ', draft' : ''}, ${p.mergeStateStatus}, ${p.mergeable}`, `Branch: ${p.headRefName}${p.isCrossRepository ? ' (fork)' : ''}, base ${p.baseRefName}, commit ${p.headRefOid.slice(0, 7)}`];
  const preview = p.comments.nodes.find(c => c.author?.login === 'github-actions' && c.body.startsWith(PREVIEW));
  if (preview) out.push(`Preview: ${(preview.body.match(/https:\S+/) || ['no address'])[0]}`);
  for (const i of p.closingIssuesReferences.nodes) out.push(`Closes: #${i.number} ${i.title} (${i.state})`);
  const list = checks(p), pass = list.filter(c => c.result === 'pass').length; out.push('', `Checks: ${pass} of ${list.length} pass`);
  for (const c of list) if (c.result !== 'pass') out.push(`  ${c.result}: ${c.name} ${c.url || ''}`);
  out.push('', `Open conversations: ${open(p).length} of ${p.reviewThreads.totalCount}`);
  for (const t of open(p)) {
    out.push(`  thread ${t.id}, ${t.path}:${t.line ?? '?'}${t.isOutdated ? ', the line changed after the comment' : ''}, reply to comment ${t.comments.nodes[0]?.databaseId}`);
    for (const c of t.comments.nodes) out.push(`  ${who(c)}, ${c.createdAt}:`, indent(c.body));
  }
  const said = [...p.comments.nodes.filter(c => c !== preview).map(c => ({ ...c, at: c.createdAt })), ...p.reviews.nodes.filter(r => r.body.trim() || r.state === 'CHANGES_REQUESTED').map(r => ({ ...r, at: r.submittedAt }))].sort((a, b) => a.at < b.at ? -1 : 1);
  out.push('', `Comments without a line: ${said.length}`);
  const last = p.commits.nodes[0]?.commit.committedDate || '';
  for (const c of said) out.push(`  ${who(c)}, ${c.at}${c.state ? ', ' + c.state : ''}${c.at < last ? ', before the last commit' : ''}:`, indent(c.body));
  // The query has limits. A list that is not complete must not look complete.
  const lost = [[p.comments, 'comments'], [p.reviews, 'reviews'], [p.reviewThreads, 'conversations'], [p.commits.nodes[0]?.commit.statusCheckRollup?.contexts, 'checks']].filter(([l]) => l && l.totalCount > l.nodes.length).map(([, n]) => n);
  if (p.reviewThreads.nodes.some(t => t.comments.totalCount > t.comments.nodes.length)) lost.push('replies');
  if (lost.length) out.push('', `WARNING: this list is not complete: ${lost.join(', ')}. Read the rest on GitHub.`);
  return [...out, '', `Next: ${next(p)}`].join('\n');
}

if (require.main === module) {
  const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    let n = process.argv[2];
    if (n !== undefined && !/^[1-9]\d*$/.test(n)) throw new Error('Give the number of a pull request, for example: node tools/pr.js 14');
    if (!n) {
      const branch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
      const found = JSON.parse(gh('pr', 'list', '-R', REPO, '--head', branch, '--state', 'all', '--json', 'number,state'));
      n = (found.find(p => p.state === 'OPEN') || found[0])?.number;
      if (!n) { console.log(`The branch ${branch || '(no branch)'} has no pull request.\n\nNext: do the stage "Prepare"`); process.exit(0); }
    }
    const p = JSON.parse(gh('api', 'graphql', '-f', `query=${QUERY}`, '-f', `owner=${OWNER}`, '-f', `name=${NAME}`, '-F', `number=${n}`)).data.repository.pullRequest;
    console.log(report(p));
  } catch (e) { console.error(e.message.split('\n')[0].slice(0, 120)); process.exitCode = 1; }   // the message of gh is above, and the first line here is the command
}
module.exports = { next, checks, report };
