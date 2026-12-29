// Document check: the ASD-STE100 rules that do not need a dictionary, and the links to files. node tools/docs.js [files]
'use strict';
const fs = require('fs'), path = require('path');
const SKIP = new Set(['node_modules', 'drafts', '_site', '.git', 'vendor', 'CODE_OF_CONDUCT.md']);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => SKIP.has(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.md') ? [path.join(d, e.name)] : []);

const WORDS = {
  should: 'must', shall: 'must', may: 'can', might: 'can', would: 'simple tense', ensure: 'make sure', utilize: 'use', perform: 'do', however: 'but', therefore: 'thus',
  via: 'through', please: 'delete it', etc: 'give the full list', allow: 'let', allows: 'lets', ought: 'must', whilst: 'while', upon: 'on', obtain: 'get', require: 'must have', requires: 'must have',
};
// words in -ing that are not a verb form or are part of a technical name
const ING = new Set('during string setting settings meaning ring swing thing nothing bring spring loading naming recording timing operating'.split(' '));

// Lines that each pull request changes. They cause a conflict in all other open pull requests. Refer to docs/decisions.md.
const LAST = 55;                                   // the last row of docs/requirements.md; newer requests are in the issues
const SHARED = [
  [/\bdate of (the )?last change:/i, () => 'a date of the last change causes conflicts, delete it: git shows the date'],
  [/^\s*\|.*\|\s*\d+ tests?\b/, () => 'a number of tests causes conflicts, delete it: npm test shows the number'],
  [/^\| (\d+) \|/, (m, file) => path.basename(file) === 'requirements.md' && +m[1] > LAST && 'a new row causes conflicts, write the request in its issue'],
];

function check(file, text) {
  const out = [], say = (n, m) => out.push({ file, line: n + 1, m }), dir = path.dirname(file);
  let code = false, note = false, own = false, para = [], from = 0;
  const flush = () => { if (para.length) { const n = split(para.join(' ')).length; if (n > 6) say(from, `paragraph has ${n} sentences, the maximum is 6`); } para = []; };
  // The settings at the start of an agent file are not text. Empty lines keep the line numbers correct.
  text = text.replace(/^---\n[\s\S]*?\n---\n/, m => m.replace(/[^\n]/g, ''));
  text.split('\n').forEach((raw, n) => {
    if (/<!-- owner text: (start|end) -->/.test(raw)) { own = raw.includes('start'); flush(); return; } if (own) return;      // the words of the owner stay as they are
    if (/^\s*```/.test(raw)) { code = !code; flush(); return; } if (code) return;
    for (const [re, why] of SHARED) { const m = raw.match(re), w = m && why(m, file); if (w) say(n, w); }
    for (const m of raw.matchAll(/\]\(([^)\s]+)\)/g)) if (!/^(https?:|mailto:|#)/.test(m[1]) && !fs.existsSync(path.join(dir, m[1].split('#')[0]))) say(n, `link to a missing file: ${m[1]}`);
    if (raw.includes('<!--')) note = true; const s = raw.split('<!--').join(' ').split('-->').join(' '); if (raw.includes('-->')) note = false;
    if (!note && /^\s*(#|\||[-*] |\d+\. |$)/.test(raw)) flush(); else { if (!para.length) from = n; para.push(plain(s)); }
    const steps = /^\s*\d+\. /.test(raw), cells = /^\s*\|/.test(s) ? s.replace(/\\\|/g, '/').split('|') : [s];
    for (const c of cells) for (const q of split(plain(c))) {
      const w = q.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,/×°%–-]*/gu) || [], max = steps ? 20 : 25;
      if (w.length > max) say(n, `sentence has ${w.length} words, the maximum is ${max}: ${q.slice(0, 60)}…`);
      if (/;/.test(q)) say(n, `semicolon: ${q.slice(0, 60)}`);
      for (const m of q.matchAll(/\b\w+['’](t|re|ve|ll|d|m)\b|\b(it|that|there|here|what|let)['’]s\b/gi)) say(n, `contraction: ${m[0]}`);
      if (/\b(has|have|had) (been|\w+ed)\b/.test(q)) say(n, `use a simple tense: ${q.match(/\b(has|have|had) (been|\w+ed)\b/)[0]}`);
      for (const x of w) { const k = x.replace(/[.,]+$/, ''); if (Object.hasOwn(WORDS, k.toLowerCase()) && k !== 'May') say(n, `"${k}" is not permitted, use: ${WORDS[k.toLowerCase()]}`); if (/^[a-z]+ing$/.test(k) && !ING.has(k)) say(n, `-ing form: ${k}`); }
    }
  }); flush(); return out;
}
// code, addresses and quoted words are not checked: these are names
const plain = s => s.replace(/`[^`]*`/g, 'X').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\S+/g, 'X').replace(/"[^"]*"|«[^»]*»/g, 'X').replace(/[*_]{1,2}(?=\S)|(?<=\S)[*_]{1,2}/g, '').replace(/^\s*([-*]|\d+\.|#+) (\[[ x]\] )?/, '');
const split = s => s.split(/(?<=[.!?:])\s+/).filter(x => /\p{L}/u.test(x));

if (require.main === module) {
  const files = process.argv.length > 2 ? process.argv.slice(2) : walk('.'), bad = files.flatMap(f => check(f, fs.readFileSync(f, 'utf8')));
  for (const b of bad) console.log(process.env.GITHUB_ACTIONS ? `::error file=${b.file},line=${b.line}::${b.m}` : `${b.file}:${b.line} ${b.m}`);
  console.log(`${files.length} documents, ${bad.length} problems`); process.exitCode = bad.length ? 1 : 0;
}
module.exports = { check };
