// Makes the files of the public site: node tools/site.js [folder], the default is _site. The source files do not change, and index.html in the repository still opens with a double click.
// A cache can give a browser new and old files together after a deployment. So each address on the page gets the version of the full site, and each file also says its version.
// If a file has a different version, guard() gets the files from the server again and loads the page again, one time. Refer to docs/ci.md, "One version for all files".
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILES = ['index.html', 'css', 'js', 'vendor', 'LICENSE', 'THIRD_PARTY_NOTICES.md'], ROOT = path.join(__dirname, '..');

function list(dir, at = '') {
  return fs.readdirSync(path.join(dir, at), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).flatMap(e => e.isDirectory() ? list(dir, at + e.name + '/') : [at + e.name]);
}
// The same files always give the same version, on each computer.
function versionOf(dir) {
  const h = crypto.createHash('sha256'); for (const f of list(dir)) h.update(f + '\0').update(fs.readFileSync(path.join(dir, f))).update('\0'); return h.digest('hex').slice(0, 12);
}

/* This function goes into the page, before the first script. It must not use other files.
   BUILD: the end of each address, also for the files that the app loads later. STAMP: each script starts with it. Only the start of the page can load again: later, a new load would stop a rally. */
function guard(version, root) {
  const KEY = 'padel.reload', bad = new Set([root.location.href]); let start = true, stale = false;
  root.BUILD = '?v=' + version;
  // One attempt only. If the storage is closed, we cannot remember the attempt, so there is none.
  const once = () => { try { if (root.sessionStorage.getItem(KEY)) return false; root.sessionStorage.setItem(KEY, version); return true; } catch (e) { return false; } };
  const found = src => { if (src) bad.add(src); if (!stale) { stale = once(); if (!stale) root.console.warn('Files of different versions:', src); } };
  root.STAMP = v => {
    if (!start) return; const s = root.document.currentScript; if (v !== version) found(s && s.src);
    if (stale) throw new Error('Files of different versions: the page loads again');      // this script does not start, so it cannot write old data
  };
  const css = [...root.document.querySelectorAll('link[rel=stylesheet]')].find(l => l.href.includes(root.BUILD));
  if (css && !root.getComputedStyle(root.document.documentElement).getPropertyValue('--build').includes(version)) found(css.href);
  const lost = e => { if (e.target && e.target.tagName === 'SCRIPT' && e.target.src.includes(root.BUILD)) found(e.target.src); }; root.addEventListener('error', lost, true);
  root.document.addEventListener('DOMContentLoaded', () => {
    start = false; root.removeEventListener('error', lost, true);
    if (stale) return void Promise.allSettled([...bad].map(u => root.fetch(u, { cache: 'reload' }).then(r => r.arrayBuffer()))).then(() => root.location.reload());
    if (bad.size === 1) try { root.sessionStorage.removeItem(KEY); } catch (e) { /* the storage is closed */ }
  });
}

function page(html, version) {
  let n = 0; const at = (all, a, file, b) => { n++; return `${a}${file}?v=${version}${b}`; };
  const out = html.replace(/(<script src=")((?:js|vendor)\/[^"?]+)(")/g, at).replace(/(<link rel="stylesheet" href=")(css\/[^"?]+)("[^>]*>)/g, at), i = out.indexOf('<script');
  if (!n || i < 0) throw new Error('index.html has no script'); return `${out.slice(0, i)}<script>(${guard})('${version}', self);</script>\n${out.slice(i)}`;
}

// Is there a 'use strict' before the first statement? Comments can come before it.
function strict(s) {
  for (let t = s.trimStart(); ; t = t.trimStart()) {
    const end = t.startsWith('//') ? '\n' : t.startsWith('/*') ? '*/' : null; if (!end) return /^['"]use strict/.test(t);
    const i = t.indexOf(end); if (i < 0) return false; t = t.slice(i + end.length);
  }
}

function build(from, to) {
  // The old folder goes away, so it must not contain the source files: "node tools/site.js ." would delete the repository.
  const way = path.relative(path.resolve(to), path.resolve(from)); if (way !== '..' && !way.startsWith('..' + path.sep) && !path.isAbsolute(way)) throw new Error(`${to}: this folder contains the source files`);
  if (FILES.some(f => { const w = path.relative(path.join(path.resolve(from), f), path.resolve(to)); return !w || w !== '..' && !w.startsWith('..' + path.sep) && !path.isAbsolute(w); })) throw new Error(`${to}: this folder is a part of the source files`);
  fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(to, { recursive: true });
  for (const f of FILES) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  const version = versionOf(to);
  for (const f of list(to)) {
    const p = path.join(to, f), read = () => fs.readFileSync(p, 'utf8');
    // The mark is on the first line, so the numbers of the lines stay the same in an error message.
    if (f.endsWith('.js')) { const s = read(); if (strict(s)) throw new Error(`${f}: put 'use strict' into a function, because the mark of the version comes first`); fs.writeFileSync(p, `self.STAMP && STAMP('${version}'); ${s}`); }
    else if (f.endsWith('.css')) fs.writeFileSync(p, `${read()}\n:root { --build: "${version}"; }\n`);
    else if (f === 'index.html') fs.writeFileSync(p, page(read(), version));
  }
  return version;
}

module.exports = { FILES, build, page, versionOf, list };
if (require.main === module) { const to = path.resolve(process.argv[2] || '_site'); console.log(`${build(ROOT, to)} is the version of ${path.relative(process.cwd(), to) || to}`); }
