// Version and changelog logic of the release pipeline. It works locally without GitHub:
//   node tools/release.js prepare <patch|minor|major|1.2.3> [--dry-run] [--date 2026-12-31]
//   node tools/release.js find <commit>   the version that became a release after this commit, or nothing
//   node tools/release.js check <tag>     the tag, package.json, package-lock.json and the changelog agree
//   node tools/release.js notes <version> the text for the release page
// Only the result goes to stdout. Messages go to stderr.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

const FILES = ['CHANGELOG.md', 'package.json', 'package-lock.json'];
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const HEADING = /^## (?:\[([^\]]+)\]|(\S+))(?: - (\d{4}-\d{2}-\d{2}))?$/;
const PARTS = ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security'];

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
  if (change === 'major') return `${major + 1}.0.0`;
  if (change === 'minor') return `${major}.${minor + 1}.0`;
  return change === 'patch' ? `${major}.${minor}.${patch + 1}` : null;
}

// The changelog: text before the first version, one section for each version, and the link definitions at the end.
function parse(text) {
  const lines = text.trimEnd().split('\n');
  let end = lines.length;
  while (end && /^(\[[^\]]+\]: \S+)?$/.test(lines[end - 1])) end--;
  const links = lines.slice(end).filter(Boolean), head = [], sections = [];
  let code = false;
  for (const line of lines.slice(0, end)) {
    if (line.startsWith('```')) code = !code;
    if (!code && line.startsWith('## ')) {
      const m = HEADING.exec(line.trimEnd());
      if (!m) throw new Error(`CHANGELOG.md has an incorrect heading: "${line}". Use "## [1.2.3] - 2026-12-31".`);
      sections.push({ name: m[1] || m[2], date: m[3] || null, lines: [] });
    } else (sections.length ? sections.at(-1).lines : head).push(line);
  }
  for (const s of sections) s.body = s.lines.join('\n').trim();
  const names = sections.map(s => s.name), twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) throw new Error(`CHANGELOG.md has two sections for "${twice}".`);
  return { head: head.join('\n').trim(), sections, links };
}
const format = log => [log.head, ...log.sections.map(s => `## [${s.name}]${s.date ? ` - ${s.date}` : ''}${s.body ? `\n\n${s.body}` : ''}`), log.links.join('\n')].filter(Boolean).join('\n\n') + '\n';

// Puts two bodies together: the introductions first, then one list for each "###" part.
function merge(a, b) {
  const intro = [], parts = new Map();
  for (const body of [a, b]) body.split(/^(?=### )/m).forEach(block => {
    const m = /^### (.+)\n?/.exec(block), text = (m ? block.slice(m[0].length) : block).trim();
    if (!text) return;
    if (!m) intro.push(text); else parts.set(m[1].trim(), [...(parts.get(m[1].trim()) || []), text]);
  });
  const rank = n => PARTS.includes(n) ? PARTS.indexOf(n) : PARTS.length;
  const sorted = [...parts].sort((x, y) => rank(x[0]) - rank(y[0]));
  return [...intro, ...sorted.map(([name, texts]) => `### ${name}\n${texts.join('\n')}`)].join('\n\n');
}

// A version is released when its section has a date. Thus the first release can use the version that package.json already has.
function nextVersion(current, change, log) {
  const section = log.sections.find(s => s.name === current);
  if (bump(current, change)) {
    if (section && !section.date) throw new Error(`Version ${current} is not released: its section in CHANGELOG.md has no date. Use the exact version ${current}, or give a different exact version.`);
    return bump(current, change);
  }
  numbers(change);
  const same = log.sections.find(s => s.name === change);
  if (same?.date) throw new Error(`Version ${change} is already released (${same.date}).`);
  if (compare(change, current) < 0) throw new Error(`Version ${change} is lower than the current version ${current}.`);
  return change;
}

// `files` has the text of each of the three files. The function returns the version and the new text.
function prepare(files, change, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new Error(`"${date}" is not a date such as 2026-12-31.`);
  const pack = JSON.parse(files['package.json']), lock = JSON.parse(files['package-lock.json']), log = parse(files['CHANGELOG.md']);
  const version = nextVersion(pack.version, change, log);
  const open = log.sections.find(s => s.name === 'Unreleased'), old = log.sections.find(s => s.name === version);
  if (!open) throw new Error('CHANGELOG.md has no section "## [Unreleased]".');
  const body = old ? merge(old.body, open.body) : open.body;
  if (!/^\s*[-*] /m.test(body)) throw new Error('There is nothing to release: the "Unreleased" part of CHANGELOG.md is empty.');
  const rest = log.sections.filter(s => s !== open && s !== old);
  log.sections = [{ name: 'Unreleased', date: null, body: '' }, { name: version, date, body }, ...rest];
  const url = pack.repository.url.replace(/^git\+/, '').replace(/\.git$/, '');
  log.links = [
    `[Unreleased]: ${url}/compare/v${version}...HEAD`, `[${version}]: ${url}/releases/tag/v${version}`,
    ...log.links.filter(l => !l.startsWith('[Unreleased]:') && !l.startsWith(`[${version}]:`)),
  ];
  pack.version = lock.version = lock.packages[''].version = version;
  const json = x => JSON.stringify(x, null, 2) + '\n';
  return { version, files: { 'CHANGELOG.md': format(log), 'package.json': json(pack), 'package-lock.json': json(lock) } };
}

function notes(changelog, version) {
  const section = parse(changelog).sections.find(s => s.name === version);
  if (!section) throw new Error(`CHANGELOG.md has no section for version ${version}.`);
  if (!section.date) throw new Error(`The section for version ${version} in CHANGELOG.md has no date.`);
  if (!section.body) throw new Error(`The section for version ${version} in CHANGELOG.md is empty.`);
  return section.body + '\n';
}

function check(files, tag) {
  const version = tag.replace(/^v/, ''), lock = JSON.parse(files['package-lock.json']);
  if (!tag.startsWith('v')) throw new Error(`The tag "${tag}" does not start with "v".`);
  numbers(version);
  for (const [file, found] of [['package.json', JSON.parse(files['package.json']).version], ['package-lock.json', lock.version], ['package-lock.json', lock.packages[''].version]]) {
    if (found !== version) throw new Error(`The tag is ${tag}, but ${file} has version ${found}.`);
  }
  notes(files['CHANGELOG.md'], version);
  return version;
}

// A release commit gives a date to a version. All other commits on main change nothing here, and the result is null.
function find(files, oldChangelog) {
  const dated = text => parse(text).sections.filter(s => s.date).map(s => s.name);
  const before = new Set(dated(oldChangelog)), fresh = dated(files['CHANGELOG.md']).filter(v => !before.has(v));
  if (!fresh.length) return null;
  if (fresh.length > 1) throw new Error(`CHANGELOG.md has more than one new version with a date: ${fresh.join(', ')}.`);
  return check(files, `v${fresh[0]}`);
}

function main(argv, root = path.join(__dirname, '..')) {
  const args = argv.slice(), take = name => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1] || ''; };
  const date = take('--date') ?? new Date().toISOString().slice(0, 10), dry = args.includes('--dry-run');
  const [command, value, ...more] = args.filter(a => a !== '--dry-run');
  const files = Object.fromEntries(FILES.map(f => [f, fs.readFileSync(path.join(root, f), 'utf8')]));
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' });
  if (!value || more.length || !['prepare', 'find', 'check', 'notes'].includes(command)) throw new Error('Use: node tools/release.js prepare <patch|minor|major|1.2.3> [--dry-run] [--date 2026-12-31] | find <commit> | check <tag> | notes <version>');
  if (command === 'check') return check(files, value) + '\n';
  if (command === 'notes') return notes(files['CHANGELOG.md'], value);
  if (command === 'find') {
    if (!/^[0-9a-f]{7,40}$/.test(value)) throw new Error(`"${value}" is not a commit.`);
    const version = find(files, git('show', `${value}:CHANGELOG.md`));
    return version ? version + '\n' : '';
  }
  const next = prepare(files, value, date);
  if (git('tag', '--list', `v${next.version}`).trim()) throw new Error(`The tag v${next.version} already exists.`);
  if (dry) console.error(`Dry run: no file changed. The release notes for ${next.version} are:\n\n${notes(next.files['CHANGELOG.md'], next.version)}`);
  else for (const f of FILES) fs.writeFileSync(path.join(root, f), next.files[f]);
  return next.version + '\n';
}

if (require.main === module) {
  try { process.stdout.write(main(process.argv.slice(2))); } catch (e) {
    console.error((process.env.GITHUB_ACTIONS ? '::error title=Release::' : 'Error: ') + e.message.trim().replaceAll('\n', ' '));
    process.exitCode = 1;
  }
}
module.exports = { parse, format, merge, bump, compare, prepare, notes, check, find, main };
