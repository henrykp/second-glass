// Release pipeline: the next version, the changelog, and the decision to publish.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const R = require('../tools/release.js'), root = path.join(__dirname, '..'), URL = 'https://github.com/henrykp/second-glass', DAY = '2026-12-31';
const FILES = ['CHANGELOG.md', 'package.json', 'package-lock.json'];

const HEAD = '# Changelog\n\nAbout this file.\n';
const log = (sections, links = '') => `${HEAD}\n${sections}\n${links && `\n${links}\n`}`;
const files = (version, changelog) => ({
  'CHANGELOG.md': changelog,
  'package.json': JSON.stringify({ name: 'x', version, repository: { url: `git+${URL}.git` } }, null, 2) + '\n',
  'package-lock.json': JSON.stringify({ name: 'x', version, packages: { '': { name: 'x', version }, 'node_modules/y': { version: '9.9.9' } } }, null, 2) + '\n',
});
const FIRST = log('## [Unreleased]\n\n### Added\n- New court.\n\n### Fixed\n- Net.\n\n## 1.0.0\n\nThe first version.\n\n### Added\n- Drills.', `[Unreleased]: ${URL}/commits/main`);
const LATER = log('## [Unreleased]\n\n### Fixed\n- Net.\n\n## [1.0.0] - 2026-12-27\n\n### Added\n- Drills.', `[Unreleased]: ${URL}/compare/v1.0.0...HEAD\n[1.0.0]: ${URL}/releases/tag/v1.0.0`);

test('patch, minor and major give the next version', () => {
  assert.deepEqual(['patch', 'minor', 'major'].map(c => R.prepare(files('1.0.0', LATER), c, DAY).version), ['1.0.1', '1.1.0', '2.0.0']);
  assert.equal(R.bump('1.9.9', 'minor'), '1.10.0');
  assert.ok(R.compare('1.10.0', '1.9.0') > 0);
});

test('the changes move to the new version with the date, and the other versions stay the same', () => {
  const out = R.prepare(files('1.0.0', LATER), 'minor', DAY).files['CHANGELOG.md'];
  assert.equal(out, log(`## [Unreleased]\n\n## [1.1.0] - ${DAY}\n\n### Fixed\n- Net.\n\n## [1.0.0] - 2026-12-27\n\n### Added\n- Drills.`,
    `[Unreleased]: ${URL}/compare/v1.1.0...HEAD\n[1.1.0]: ${URL}/releases/tag/v1.1.0\n[1.0.0]: ${URL}/releases/tag/v1.0.0`));
});

test('the version changes in package.json and in both places of package-lock.json only', () => {
  const out = R.prepare(files('1.0.0', LATER), '1.4.0', DAY).files, lock = JSON.parse(out['package-lock.json']);
  assert.equal(JSON.parse(out['package.json']).version, '1.4.0');
  assert.deepEqual([lock.version, lock.packages[''].version, lock.packages['node_modules/y'].version], ['1.4.0', '1.4.0', '9.9.9']);
});

test('the first release can use the version that package.json already has', () => {
  const out = R.prepare(files('1.0.0', FIRST), '1.0.0', DAY);
  assert.equal(out.version, '1.0.0');
  assert.equal(R.notes(out.files['CHANGELOG.md'], '1.0.0'), 'The first version.\n\n### Added\n- Drills.\n- New court.\n\n### Fixed\n- Net.\n');
  assert.deepEqual(R.parse(out.files['CHANGELOG.md']).sections.map(s => [s.name, s.date]), [['Unreleased', null], ['1.0.0', DAY]]);
});

test('a version without a date stops patch, minor and major, because they would skip it', () => {
  for (const c of ['patch', 'minor', 'major']) assert.throws(() => R.prepare(files('1.0.0', FIRST), c, DAY), /1\.0\.0 is not released/);
  assert.equal(R.prepare(files('1.0.0', FIRST), '1.1.0', DAY).version, '1.1.0');
});

test('incorrect versions, incorrect dates and empty changes stop the release', () => {
  const f = files('1.0.0', LATER);
  assert.throws(() => R.prepare(f, '1.0.0', DAY), /already released/);
  assert.throws(() => R.prepare(f, '0.9.0', DAY), /lower than/);
  for (const v of ['v1.1.0', '1.1', '1.1.0-beta.1', '01.1.0', '1.1.0\n', '1.1.0; id', 'constructor']) assert.throws(() => R.prepare(f, v, DAY), /not a version/, v);
  assert.throws(() => R.prepare(f, 'patch', '2026-13-01'), /not a date/);
  assert.throws(() => R.prepare(files('1.0.0', LATER.replace('### Fixed\n- Net.\n\n', '')), 'patch', DAY), /nothing to release/);
  assert.throws(() => R.prepare(files('1.0.0', log('## [1.0.0] - 2026-12-27\n\n- Drills.')), 'patch', DAY), /no section "## \[Unreleased\]"/);
});

test('incorrect headings and double sections stop the release, and code examples do not', () => {
  assert.throws(() => R.parse(log('## Version one')), /incorrect heading/);
  assert.throws(() => R.parse(log('## [1.0.0]\n\n## 1.0.0')), /two sections/);
  assert.equal(R.parse(log('## [1.0.0]\n\n```\n## Not a heading\n```')).sections.length, 1);
});

test('only a commit that gives a date to a version starts a release', () => {
  const done = R.prepare(files('1.0.0', FIRST), '1.0.0', DAY).files, more = done['CHANGELOG.md'].replace('## [Unreleased]', '## [Unreleased]\n\n### Added\n- Later.');
  assert.equal(R.find(done, FIRST), '1.0.0');
  assert.equal(R.find({ ...done, 'CHANGELOG.md': more }, done['CHANGELOG.md']), null);
  assert.equal(R.find(files('1.0.0', FIRST), HEAD), null);
  assert.throws(() => R.find({ ...files('1.0.0', ''), 'CHANGELOG.md': R.prepare(files('1.0.0', LATER), 'minor', DAY).files['CHANGELOG.md'] }, LATER), /package\.json has version 1\.0\.0/);
  assert.throws(() => R.find(files('1.0.0', LATER.replace('## [1.0.0]', `## [1.1.0] - ${DAY}\n\n- A.\n\n## [1.0.0]`)), HEAD), /more than one/);
});

test('a tag must agree with the three files', () => {
  const done = R.prepare(files('1.0.0', FIRST), '1.0.0', DAY).files, other = R.prepare(files('1.0.0', LATER), 'patch', DAY).files;
  assert.equal(R.check(done, 'v1.0.0'), '1.0.0');
  assert.throws(() => R.check(done, '1.0.0'), /does not start with/);
  assert.throws(() => R.check(done, 'v1.0.1'), /package\.json has version 1\.0\.0/);
  assert.throws(() => R.check({ ...other, 'package-lock.json': done['package-lock.json'] }, 'v1.0.1'), /package-lock\.json has version 1\.0\.0/);
  assert.throws(() => R.check(files('1.0.0', FIRST), 'v1.0.0'), /has no date/);
});

test('the command line changes the files, finds the release after the commit and refuses a second one', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'release-')), git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' }).trim();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  t.mock.method(console, 'error', () => {});
  for (const [name, text] of Object.entries(files('1.0.0', FIRST))) fs.writeFileSync(path.join(dir, name), text);
  git('init', '-q'); git('add', '.'); git('commit', '-qm', 'start'); const before = git('rev-parse', 'HEAD');
  assert.equal(R.main(['find', before], dir), '');
  assert.equal(R.main(['prepare', '1.0.0', '--dry-run', '--date', DAY], dir), '1.0.0\n'); assert.equal(git('status', '--porcelain'), '');
  assert.equal(R.main(['prepare', '1.0.0', '--date', DAY], dir), '1.0.0\n');
  assert.equal(R.main(['find', before], dir), '1.0.0\n'); assert.equal(R.main(['check', 'v1.0.0'], dir), '1.0.0\n'); assert.match(R.main(['notes', '1.0.0'], dir), /- New court\./);
  git('commit', '-qam', 'release'); assert.equal(R.main(['find', git('rev-parse', 'HEAD')], dir), '');
  git('tag', 'v1.0.1'); fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), LATER);
  assert.throws(() => R.main(['prepare', 'patch'], dir), /tag v1\.0\.1 already exists/);
  assert.throws(() => R.main(['find', '--all'], dir), /not a commit/); assert.throws(() => R.main(['publish', 'x'], dir), /^Error: Use:/);
});

test('the real changelog and package files are ready for a release', () => {
  const real = Object.fromEntries(FILES.map(f => [f, fs.readFileSync(path.join(root, f), 'utf8')])), pack = JSON.parse(real['package.json']), log = R.parse(real['CHANGELOG.md']);
  assert.equal(log.sections[0].name, 'Unreleased');
  assert.equal(JSON.parse(real['package-lock.json']).version, pack.version);
  const [major] = pack.version.split('.'), next = R.prepare({ ...real, 'CHANGELOG.md': real['CHANGELOG.md'].replace(/^## \[Unreleased\]$/m, '$&\n\n- A change.') }, `${+major + 1}.0.0`, DAY);
  // The new files are the old files with a different version, and the format does not change.
  for (const name of ['package.json', 'package-lock.json']) {
    const x = JSON.parse(next.files[name]); x.version = pack.version; if (x.packages) x.packages[''].version = pack.version;
    assert.ok(JSON.stringify(x, null, 2) + '\n' === real[name], `${name} changes more than its version`);
  }
  for (const s of log.sections.slice(1)) assert.equal(R.parse(next.files['CHANGELOG.md']).sections.find(x => x.name === s.name).body, s.body);
});
