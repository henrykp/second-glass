// The version and the notes of the next release. Both come from the commits on main after the last tag, thus no file contains the version.
//   node tools/release.js title "<title>"   examines the title of a pull request. It becomes the commit on main
//   node tools/release.js next [1.2.3]      the version of the next release, or this exact version if it is possible
//   node tools/release.js notes [1.2.3]     the text for the release page
// Only the result goes to stdout. Messages go to stderr. The format of a title: https://www.conventionalcommits.org/en/v1.0.0/
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
// What a type does to the version, and its part of the notes. The other types change nothing for a user of the app.
const TYPES = { feat: ['minor', 'Added'], fix: ['patch', 'Fixed'], perf: ['patch', 'Changed'], refactor: [], style: [], docs: [], test: [], build: [], ci: [], chore: [], revert: ['patch', 'Changed'] };
const RANK = [null, 'patch', 'minor', 'major'], PARTS = ['Breaking changes', 'Added', 'Changed', 'Fixed'];
const TITLE = new RegExp(`^(${Object.keys(TYPES).join('|')})(\\([a-z0-9-]+\\))?(!)?: (\\S.*)$`);

const numbers = v => {
  const m = VERSION.exec(v);
  if (!m) throw new Error(`"${v}" is not a version such as 1.2.3.`);
  return m.slice(1).map(Number);
};
function compare(a, b) {
  const x = numbers(a), y = numbers(b), i = x.findIndex((n, k) => n !== y[k]);
  return i < 0 ? 0 : x[i] - y[i];
}
function bump(version, change) {
  const [major, minor, patch] = numbers(version);
  return change === 'major' ? `${major + 1}.0.0` : change === 'minor' ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
}

// One commit: { title, body, notes: the text of its new files in changes/ }. The result is null if the title has a different format.
function read(c) {
  const m = TITLE.exec(c.title);
  if (!m) return null;
  const breaking = !!m[3] || /^BREAKING[ -]CHANGE: \S/m.test(c.body || ''), [change, part] = TYPES[m[1]];
  return { change: breaking ? 'major' : change || null, part: breaking ? PARTS[0] : part, text: (c.notes || '').trim() || `- ${m[4]}` };
}
function title(text) {
  if (!TITLE.test(text)) throw new Error(`The title "${text}" has an incorrect format. Write a type and a text, such as "fix: Correct the glass bounce". The types are ${Object.keys(TYPES).join(', ')}.`);
  return read({ title: text }).change;
}

/* The next release. last: the version of the last tag. exact: a version that replaces the calculated one.
   unknown: titles that have no type. They do not stop a release, because nobody can correct a commit on main. */
function plan(commits, last, exact, url) {
  const all = commits.map(read), unknown = commits.filter((c, i) => !all[i]).map(c => c.title), list = all.filter(c => c && c.change);
  if (!list.length) throw new Error(`There is nothing to release: no commit after v${last} has the type feat, fix, perf or revert, or a breaking change.`);
  const change = RANK[Math.max(...list.map(c => RANK.indexOf(c.change)))], version = exact || bump(last, change);
  if (compare(version, last) <= 0) throw new Error(`Version ${version} is not higher than the last release ${last}.`);
  const parts = PARTS.map(p => [p, list.filter(c => c.part === p).map(c => c.text)]).filter(([, texts]) => texts.length);
  const notes = [...parts.map(([p, texts]) => `### ${p}\n${texts.join('\n')}`), `[All changes](${url}/compare/v${last}...v${version})`].join('\n\n') + '\n';
  return { version, change, notes, unknown };
}

// The commits after the last tag, the oldest first. A merge commit counts as one change.
function history(git) {
  let tag;
  try { tag = git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*').trim(); } catch { throw new Error('There is no version tag before this commit. Get the tags with "git fetch --tags".'); }
  const commits = git('log', '--first-parent', '--reverse', '--format=%H%x1f%s%x1f%b%x1e', `${tag}..HEAD`).split('\x1e').map(r => r.trim()).filter(Boolean).map(r => {
    const [sha, subject, body] = r.split('\x1f'), files = git('diff', '--name-only', '--diff-filter=A', `${sha}^1`, sha, '--', 'changes/').split('\n').filter(f => f.endsWith('.md') && f !== 'changes/README.md');
    // A later commit can correct the text, or delete the file. Thus the text comes from the commit of the release.
    const text = f => { try { return git('show', `HEAD:${f}`).trim(); } catch { return ''; } };
    return { title: subject, body, notes: files.map(text).filter(Boolean).join('\n') };
  });
  return { last: tag.slice(1), commits };
}

function main(argv, root = path.join(__dirname, '..')) {
  const [command, value, ...more] = argv, git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  if (more.length || !['title', 'next', 'notes'].includes(command) || command === 'title' && value === undefined) throw new Error('Use: node tools/release.js title "<title>" | next [1.2.3] | notes [1.2.3]');
  if (command === 'title') return `Change of the version: ${title(value) || 'none'}\n`;
  const { last, commits } = history(git), url = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).repository.url.replace(/^git\+/, '').replace(/\.git$/, '');
  const next = plan(commits, last, value, url);
  if (command === 'notes') return next.notes;
  for (const t of next.unknown) console.error(`${process.env.GITHUB_ACTIONS ? '::warning title=A commit without a type::' : 'Warning: '}"${t}" does not change the version and is not in the notes.`);
  return next.version + '\n';
}

if (require.main === module) {
  try { process.stdout.write(main(process.argv.slice(2))); } catch (e) {
    console.error((process.env.GITHUB_ACTIONS ? '::error title=Release::' : 'Error: ') + e.message.trim().replaceAll('\n', ' '));
    process.exitCode = 1;
  }
}
module.exports = { title, compare, bump, plan, main };
