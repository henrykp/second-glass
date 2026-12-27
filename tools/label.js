// Makes a page on which a person labels the hits of the recordings by ear. The sound is inside the page, no server is necessary.
// node tools/label.js <folder with number.f32: mono, 44.1 kHz> <page.html> [number number …]
'use strict';
const fs = require('fs'), path = require('path'), SR = 44100;
/* A hit: the volume over 5 ms went up by 9 dB from what was before it, and by 12 dB from the usual background. Returns seconds. */
function hits(x) {
  let l = 0; const y = Float32Array.from(x, v => { l += (v - l) * 0.011; return v - l; }), h = 44, E = new Float32Array(Math.floor(y.length / h));      // wind rumble below 80 Hz does not count
  for (let i = 0; i < E.length; i++) { let s = 0; for (let j = 0; j < h; j++) s += y[i * h + j] ** 2; E[i] = 10 * Math.log10(s / h + 1e-9); }
  const bg = Float32Array.from(E).sort()[Math.floor(E.length * 0.3)], top = (a, b) => { let m = -99; for (let i = Math.max(0, a); i < Math.min(E.length, b); i++) m = Math.max(m, E[i]); return m; }, out = [];
  for (let i = 0; i < E.length - 20; i++) { const pk = top(i, i + 5); if (pk > bg + 12 && pk > top(i - 25, i - 2) + 9) { let k = i; while (E[k] < pk - 9) k++; out.push(+(k * h / SR).toFixed(3)); i += 80; } }
  return out;
}
function page(files) {
  const data = files.map(({ id, x }) => ({ id, hits: hits(x), pcm: Buffer.from(Int16Array.from(x, v => Math.max(-1, Math.min(1, v)) * 32767).buffer).toString('base64') }));
  return { n: data.map(d => `${d.id}: ${d.hits.length}`), html: `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>What did the ball hit?</title>
<style>
:root{color-scheme:light dark;--bg:light-dark(#f4f5f6,#14181c);--card:light-dark(#fff,#1e242a);--ink:light-dark(#1b2126,#edf0f2);--soft:light-dark(#59636b,#a5afb7);--line:light-dark(#c9d0d5,#3b454d);--blue:light-dark(#1f5fc4,#7fb0ff);--on:light-dark(#fff,#10151a)}
*{box-sizing:border-box}body{font:17px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--ink);margin:0}main{max-width:760px;margin:0 auto;padding:32px 20px 60px}h1{font-size:30px;line-height:1.15;margin:0 0 8px}p{margin:0 0 14px}.soft{color:var(--soft)}
section{background:var(--card);border-radius:8px;padding:22px;margin:20px 0}canvas{width:100%;height:110px;display:block;margin:12px 0 16px}.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button{font:inherit;min-height:48px;padding:8px 14px;border:1px solid var(--line);border-radius:6px;background:transparent;color:inherit;cursor:pointer}button:focus-visible{outline:3px solid var(--blue);outline-offset:2px}button[aria-pressed=true],.main{background:var(--blue);border-color:var(--blue);color:var(--on);font-weight:600}
#labels{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:16px}#labels button{text-align:left}kbd{font:600 13px ui-monospace,monospace;opacity:.7;margin-right:8px}
#dots{display:flex;flex-wrap:wrap;gap:4px;margin-top:18px}#dots button{min-height:32px;min-width:36px;padding:2px 6px;font-size:14px}#dots .done{border-color:var(--blue);color:var(--blue)}#dots [aria-current]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
textarea{width:100%;height:96px;font:14px/1.4 ui-monospace,monospace;background:var(--bg);color:inherit;border:1px solid var(--line);border-radius:6px;padding:10px}
</style></head><body><main>
<h1>What did the ball hit?</h1><p>Listen to each sound and choose what made it. Headphones help. If you can't tell, choose "Not sure". Your answers are saved in this browser.</p>
<section><div class="row" style="justify-content:space-between"><b id="where"></b><span class="soft" id="left" role="status"></span></div><canvas id="wave" aria-hidden="true"></canvas>
<div class="row"><button class="main" id="one"><kbd>Space</kbd>Play the sound</button><button id="wide"><kbd>C</kbd>Play with what's around it</button></div>
<div id="labels" role="group" aria-label="What made the sound"></div>
<div class="row" style="margin-top:16px"><button id="bad" aria-pressed="false"><kbd>X</kbd>Spoiled by noise or a voice</button><button id="back"><kbd>←</kbd>Back</button><button id="next"><kbd>→</kbd>Next</button></div><div id="dots"></div></section>
<section><h2 style="font-size:20px;margin:0 0 6px">Your answers</h2><p>When you finish, copy this text and paste it into the chat. You can stop at any point.</p><textarea id="out" readonly aria-label="Your answers"></textarea><div class="row" style="margin-top:10px"><button class="main" id="copy">Copy answers</button></div></section>
<script>
const D = ${JSON.stringify(data)}, L = [['R', 'Racket'], ['G', 'Glass wall'], ['T', 'Turf (floor)'], ['F', 'Metal fence'], ['N', 'Net'], ['S', 'Footstep'], ['V', 'Voice or other'], ['?', 'Not sure']], SR = ${SR}, KEY = 'padel.label.' + D.map(d => d.id + '-' + d.hits.length).join('.');
const $ = i => document.getElementById(i), all = D.flatMap((d, f) => d.hits.map((t, i) => ({ f, i, t, k: d.id + '/' + (i + 1) }))); let A = {}, at = 0, ctx = null, src = null; try { A = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* private window */ }
for (const d of D) { const s = atob(d.pcm), n = s.length >> 1; d.x = new Float32Array(n); for (let i = 0; i < n; i++) { const v = s.charCodeAt(2 * i) | s.charCodeAt(2 * i + 1) << 8; d.x[i] = (v > 32767 ? v - 65536 : v) / 32768; } d.pcm = null; }
const cut = (h, a, b) => D[h.f].x.subarray(Math.max(0, Math.round((h.t + a) * SR)), Math.max(0, Math.round((h.t + b) * SR))), peak = x => x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-5);
function play(wide) { ctx = ctx || new AudioContext(); ctx.resume(); if (src) try { src.stop(); } catch (e) { /* ended */ } const h = all[at], x = wide ? cut(h, -0.8, 1.2) : cut(h, -0.02, 0.35), g = Math.min(60, 0.7 / peak(cut(h, -0.01, 0.12)), 0.95 / peak(x)), b = ctx.createBuffer(1, x.length, SR), o = b.getChannelData(0); for (let i = 0; i < x.length; i++) o[i] = Math.max(-1, Math.min(1, x[i] * g)) * Math.min(1, i / 60, (x.length - i) / 900); src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination); src.start(); }
function draw() { const c = $('wave'), w = c.width = c.clientWidth * devicePixelRatio, H = c.height = c.clientHeight * devicePixelRatio, g = c.getContext('2d'), x = cut(all[at], -0.05, 0.35), m = peak(x), st = getComputedStyle(document.documentElement); g.fillStyle = getComputedStyle($('one')).backgroundColor; for (let p = 0; p < w; p += 2) { let q = 0; for (let i = Math.floor(p * x.length / w); i < (p + 2) * x.length / w; i++) q = Math.max(q, Math.abs(x[i] || 0)); g.fillRect(p, H / 2 - q / m * H / 2, 1.4, Math.max(1, q / m * H)); } }
function show() {
  const h = all[at], a = A[h.k] || {}; $('where').textContent = 'Recording ' + (h.f + 1) + ' of ' + D.length + ', sound ' + (h.i + 1) + ' of ' + D[h.f].hits.length; $('left').textContent = all.filter(x => A[x.k] && A[x.k].l).length + ' of ' + all.length + ' done';
  document.querySelectorAll('#labels button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === a.l)); $('bad').setAttribute('aria-pressed', !!a.bad); $('back').disabled = !at; $('next').disabled = at === all.length - 1;
  $('dots').innerHTML = all.filter(x => x.f === h.f).map(x => '<button data-at="' + all.indexOf(x) + '"' + (x === h ? ' aria-current="true"' : '') + (A[x.k] && A[x.k].l ? ' class="done"' : '') + ' aria-label="Sound ' + (x.i + 1) + '">' + (A[x.k] && A[x.k].l || x.i + 1) + '</button>').join('');
  $('out').value = D.map(d => d.id + ': ' + d.hits.map((t, i) => { const q = A[d.id + '/' + (i + 1)]; return q && q.l ? (i + 1) + q.l + (q.bad ? 'x' : '') : ''; }).filter(Boolean).join(' ')).join('\\n'); draw();
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(A)); } catch (e) { /* private window */ } }, go = (n, p) => { if (n < 0 || n >= all.length) return; at = n; show(); if (p) play(); };
const label = l => { const k = all[at].k; A[k] = { ...A[k], l }; save(); show(); if (at < all.length - 1) setTimeout(go, 180, at + 1, true); }, bad = () => { const k = all[at].k; A[k] = { ...A[k], bad: !(A[k] && A[k].bad) }; save(); show(); };
$('labels').innerHTML = L.map(([l, n], i) => '<button data-l="' + l + '"><kbd>' + (i + 1) + '</kbd>' + n + '</button>').join(''); $('labels').onclick = e => { const b = e.target.closest('button'); if (b) label(b.dataset.l); }; $('dots').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.at, true); };
$('one').onclick = () => play(); $('wide').onclick = () => play(true); $('bad').onclick = bad; $('back').onclick = () => go(at - 1, true); $('next').onclick = () => go(at + 1, true);
$('copy').onclick = () => { $('out').select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* select is enough */ } $('copy').textContent = ok ? 'Copied' : 'Selected. Press Ctrl+C'; setTimeout(() => { $('copy').textContent = 'Copy answers'; }, 2500); };
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.target.id === 'out') return; const n = +e.key; if (n >= 1 && n <= L.length) label(L[n - 1][0]); else if (e.code === 'Space') play(); else if (e.code === 'KeyC') play(true); else if (e.code === 'KeyX') bad(); else if (e.code === 'ArrowLeft') go(at - 1, true); else if (e.code === 'ArrowRight') go(at + 1, true); else return; e.preventDefault(); });
addEventListener('resize', draw); go(Math.max(0, all.findIndex(x => !(A[x.k] && A[x.k].l))));
</script></main></body></html>` };
}
module.exports = { hits };
if (require.main === module) {
  const [dir, out, ...ids] = process.argv.slice(2); if (!out) { console.error('node tools/label.js <folder with f32> <page.html> [numbers]'); process.exit(1); }
  const list = ids.length ? ids : fs.readdirSync(dir).filter(f => f.endsWith('.f32')).map(f => f.slice(0, -4)), r = page(list.map(id => { const b = fs.readFileSync(path.join(dir, id + '.f32')); return { id, x: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }; }));
  fs.writeFileSync(out, r.html); console.log(r.n.join('\n'));
}
