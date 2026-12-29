// The files of the public site: each address and each file has the same version, and the source files do not change.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { build, page, versionOf, list, FILES } = require('../tools/site.js'), ROOT = path.join(__dirname, '..');
const temp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'site-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }, read = (...p) => fs.readFileSync(path.join(...p), 'utf8');

test('each script and style of the published page has the version in its address and in its text', t => {
  const to = path.join(temp(t), 'site'), v = build(ROOT, to), html = read(to, 'index.html'), src = read(ROOT, 'index.html'), own = s => [...s.matchAll(/(?:src|href)="((?:js|css|vendor)\/[^"]+)"/g)].map(m => m[1]);
  assert.match(v, /^[0-9a-f]{12}$/); assert.ok(own(src).length > 50); assert.deepEqual(own(html), own(src).map(f => `${f}?v=${v}`));
  for (const f of list(to)) if (f.endsWith('.js')) assert.ok(read(to, f).startsWith(`self.STAMP && STAMP('${v}'); `), f); else if (f.endsWith('.css')) assert.ok(read(to, f).includes(`--build: "${v}"`), f);
  assert.ok(html.indexOf('self.BUILD') < 0 && html.indexOf('STAMP') < html.indexOf('js/look.js') && html.indexOf('css/app.css') < html.indexOf('STAMP'), 'the check is after the style and before the first script');
  for (const f of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) assert.equal(read(to, f), read(ROOT, f));
});
test('the page in the repository has no version, so a double click opens it', () => { const s = read(ROOT, 'index.html'); assert.ok(!s.includes('?v=') && !s.includes('STAMP')); });
test('the same files give the same version, and a change of any file gives a different one', t => {
  const d = temp(t); for (const f of ['css', 'js']) fs.mkdirSync(path.join(d, f)); fs.writeFileSync(path.join(d, 'index.html'), '<link rel="stylesheet" href="css/app.css">\n<script src="js/a.js"></script>'); fs.writeFileSync(path.join(d, 'css/app.css'), 'a{}'); fs.writeFileSync(path.join(d, 'js/a.js'), '1');
  const make = () => build(d, path.join(d, 'out')), a = make(); assert.equal(make(), a); fs.writeFileSync(path.join(d, 'js/a.js'), '2'); const b = make(); assert.notEqual(b, a); fs.writeFileSync(path.join(d, 'js/a.js'), '1'); assert.equal(make(), a); assert.match(versionOf(path.join(d, 'js')), /^\w{12}$/);
});
test('a file that starts with "use strict" is an error, because the version comes first', t => {
  const d = temp(t); fs.mkdirSync(path.join(d, 'js')); fs.writeFileSync(path.join(d, 'index.html'), '<script src="js/a.js"></script>'); for (const s of ["'use strict'; 1", "// header\n'use strict';", '/* a\n b */ // c\n\n"use strict"']) { fs.writeFileSync(path.join(d, 'js/a.js'), s); assert.throws(() => build(d, path.join(d, 'out')), /use strict/, s); }
  for (const s of ["/* 'use strict' */ 1", "(() => { 'use strict'; })()"]) { fs.writeFileSync(path.join(d, 'js/a.js'), s); build(d, path.join(d, 'out')); }
});
test('the tool never deletes the source files', t => {
  const d = temp(t), src = path.join(d, 'src'); fs.mkdirSync(path.join(src, 'js'), { recursive: true }); fs.writeFileSync(path.join(src, 'index.html'), '<script src="js/a.js"></script>'); fs.writeFileSync(path.join(src, 'js/a.js'), '1');
  for (const to of [src, d, path.join(src, 'js'), path.join(src, 'js/x'), path.join(src, 'index.html')]) assert.throws(() => build(src, to), /source files/, to); assert.equal(read(src, 'js/a.js'), '1');
  for (const to of [path.join(src, '_site'), path.join(d, 'other'), path.join(d, '..site' + path.basename(d))]) build(src, to);
});
test('the files that the app loads later also get the version', () => {
  const late = FILES.includes('js') && list(path.join(ROOT, 'js')).filter(f => !f.includes('/')).flatMap(f => [...read(ROOT, 'js', f).matchAll(/\.src = [^;]*js\/[^;]*;/g)].map(m => [f, m[0]]));
  assert.ok(late.length >= 5); for (const [f, s] of late) assert.ok(s.includes('BUILD'), `${f}: ${s}`); assert.throws(() => page('<p>', 'x'), /no script/);
});
