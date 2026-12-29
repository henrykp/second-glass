// Release pipeline: the version and the notes come from the commits after the last tag.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const R = require('../tools/release.js'), URL = 'https://github.com/henrykp/second-glass';
const plan = (titles, last = '1.0.2', exact) => R.plan(titles.map(t => typeof t === 'string' ? { title: t } : t), last, exact, URL);

test('the largest change gives the version', () => {
  assert.equal(plan(['fix: Net.']).version, '1.0.3'); assert.equal(plan(['perf: Faster start.']).version, '1.0.3'); assert.equal(plan(['revert: Old net.']).version, '1.0.3');
  assert.equal(plan(['fix: Net.', 'feat(drills): New drill.', 'fix: Glass.']).version, '1.1.0');
  assert.equal(plan(['feat: New drill.', 'refactor!: New format of the saved progress.']).version, '2.0.0');
  assert.equal(plan([{ title: 'feat: New drill.', body: 'Text.\n\nBREAKING CHANGE: the old progress is lost.' }]).version, '2.0.0');
  assert.equal(plan(['feat: x'], '1.9.9').version, '1.10.0'); assert.ok(R.compare('1.10.0', '1.9.0') > 0);
});
test('changes that a user cannot see do not make a release', () => {
  for (const t of ['docs', 'test', 'ci', 'build', 'chore', 'style', 'refactor']) assert.throws(() => plan([`${t}: Something.`]), /nothing to release/, t);
  assert.throws(() => plan([]), /nothing to release/);
  assert.equal(plan(['ci: New pipeline.', 'fix: Net.']).notes.includes('pipeline'), false);
});
test('the notes have a part for each kind of change, in a fixed sequence', () => {
  assert.equal(plan(['fix: Correct the net (#30)', 'feat: Add a drill (#31)', { title: 'fix: Glass', notes: '- The glass is clear.\n- The door closes.\n' }, 'perf: Start faster', 'feat!: Change the levels']).notes,
    `### Breaking changes\n- Change the levels\n\n### Added\n- Add a drill (#31)\n\n### Changed\n- Start faster\n\n### Fixed\n- Correct the net (#30)\n- The glass is clear.\n- The door closes.\n\n[All changes](${URL}/compare/v1.0.2...v2.0.0)\n`);
});
test('a title without a type does not stop a release, but the tool reports it', () => {
  const p = plan(['Update the README (#23)', 'fix: Net.']); assert.deepEqual([p.version, p.unknown], ['1.0.3', ['Update the README (#23)']]);
});
test('an exact version replaces the calculated one, but it must be higher than the last release', () => {
  assert.equal(plan(['fix: Net.'], '1.0.2', '1.5.0').version, '1.5.0'); assert.match(plan(['fix: Net.'], '1.0.2', '1.5.0').notes, /v1\.0\.2\.\.\.v1\.5\.0/);
  for (const v of ['1.0.2', '1.0.1']) assert.throws(() => plan(['fix: Net.'], '1.0.2', v), /not higher/);
  for (const v of ['v1.2.3', '1.2', '1.2.3-beta', '01.2.3', '$(id)']) assert.throws(() => plan(['fix: Net.'], '1.0.2', v), /not a version/, v);
});
test('the title of a pull request must have a known type', () => {
  assert.deepEqual(['feat: A', 'fix(tour): A', 'docs: A', 'chore!: A', 'build(deps): bump x from 1 to 2'].map(R.title), ['minor', 'patch', null, 'major', null]);
  for (const t of ['Add a drill', 'feature: A', 'Fix: A', 'fix:A', 'fix: ', 'fix : A', 'fix(): A', 'Release 1.0.2', '']) assert.throws(() => R.title(t), /incorrect format/, t);
});

test('the tool reads a real repository', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'release-')), git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const write = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); }, commit = (t, body) => { git('add', '.'); git('commit', '-q', '--allow-empty', '-m', t, ...body ? ['-m', body] : []); };
  try {
    git('init', '-q', '-b', 'main'); write('package.json', JSON.stringify({ repository: { url: `git+${URL}.git` } })); write('changes/README.md', 'About.'); write('changes/old.md', '- Old.'); commit('feat: Old');
    assert.throws(() => R.main(['next'], dir), /no version tag/);
    git('tag', 'v1.0.2'); assert.throws(() => R.main(['next'], dir), /nothing to release/);
    write('changes/net.md', '- The net is hgih.\n'); commit('fix: Correct the net (#30)'); write('changes/net.md', '- The net is high.\n'); write('changes/README.md', 'About this folder.'); commit('docs: Correct a word'); commit('fix: Correct "quotes" $(id) `x`', 'A body\nwith lines.');
    write('changes/gone.md', '- Gone.'); commit('feat: Add a drill'); fs.rmSync(path.join(dir, 'changes/gone.md')); fs.rmSync(path.join(dir, 'changes/old.md')); commit('chore: Clean up');
    assert.equal(R.main(['next'], dir), '1.1.0\n'); assert.equal(R.main(['next', '3.0.0'], dir), '3.0.0\n');
    assert.equal(R.main(['notes'], dir), `### Added\n- Add a drill\n\n### Fixed\n- The net is high.\n- Correct "quotes" $(id) \`x\`\n\n[All changes](${URL}/compare/v1.0.2...v1.1.0)\n`);
    git('tag', 'playground'); assert.equal(R.main(['next'], dir), '1.1.0\n', 'a tag that is not a version');
    // A pull request with a merge commit is one change: its title counts, and the commits of its branch do not count.
    const merge = (n, title, body) => { git('checkout', '-q', '-b', 'b' + n); write('work' + n, 'x'); commit('feat!: Work in the branch'); commit('no type'); if (n === 1) { write('changes/merge.md', '- The glass is correct.'); commit('docs: Notes'); } git('checkout', '-q', 'main'); git('merge', '-q', '--no-ff', '-m', title, '-m', body, 'b' + n); };
    git('tag', 'v1.1.0'); merge(1, 'fix: Correct the glass (#31)', '## Purpose'); merge(2, 'fix: Correct the fence (#32)', '## Purpose');
    assert.equal(R.main(['next'], dir), '1.1.1\n'); assert.equal(R.main(['notes'], dir), `### Fixed\n- The glass is correct.\n- Correct the fence (#32)\n\n[All changes](${URL}/compare/v1.1.0...v1.1.1)\n`);
    merge(3, 'fix: Change the progress (#33)', 'BREAKING CHANGE: the old progress is lost.'); assert.equal(R.main(['next'], dir), '2.0.0\n', 'the text of the pull request');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('the command line refuses incorrect input', () => { for (const a of [[], ['prepare', 'minor'], ['title'], ['next', '1.2.3', 'x']]) assert.throws(() => R.main(a), /^Error: Use:/, a.join(' ')); });
