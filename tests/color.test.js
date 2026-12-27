// The palette: WCAG 2.2 AA contrast in all themes, and distinct meaning colors with color vision deficiencies.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const css = fs.readFileSync(process.env.CSS || path.join(__dirname, '../css/app.css'), 'utf8');
const block = sel => { const i = css.indexOf(sel + '{'); assert.ok(i >= 0, sel); const o = {}; for (const m of css.slice(i, css.indexOf('}', i)).matchAll(/--([\w-]+):(#[0-9a-f]{6})\b/g)) o[m[1]] = m[2]; return o; };
const base = block('\n:root'), light = block(':root,[data-tone=light]'), dark = block('[data-tone=dark]');
const THEMES = { light, dark, 'light+': { ...light, ...block('[data-tone=light][data-contrast=more]') }, 'dark+': { ...dark, ...block('[data-tone=dark][data-contrast=more]') } };
for (const k in THEMES) THEMES[k] = { ...base, ...THEMES[k] };
const lin = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const L = h => { const c = lin(h); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }, ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const TEXT = [['text', 'bg'], ['text', 'surface'], ['text', 'sunken'], ['text', 'hover'], ['text', 'tint'], ['soft', 'bg'], ['soft', 'surface'], ['soft', 'sunken'], ['soft', 'tint'], ['accent', 'surface'], ['accent', 'bg'], ['accent', 'tint'], ['on-accent', 'accent'], ['on-accent', 'accent-h'], ['ok', 'surface'], ['ok', 'ok-bg'], ['fair', 'surface'], ['weak', 'surface'], ['weak', 'weak-bg'], ['text', 'ok-bg'], ['text', 'weak-bg'], ['soft', 'ok-bg'], ['soft', 'weak-bg'], ['me', 'court'], ['ink', 'me'], ['ink', 'pa'], ['ink', 'opp'], ['ink', 'good'], ['ink', 'bad']];
const PART = [['edge', 'surface'], ['edge', 'bg'], ['accent', 'sunken'], ['ball', 'court'], ['pa', 'court'], ['good', 'court']];
for (const [name, t] of Object.entries(THEMES)) test('contrast: ' + name, () => {
  const min = name.endsWith('+') ? 7 : 4.5, bad = [];
  for (const [a, b] of TEXT) { const r = ratio(t[a], t[b]), need = /court|me|pa|opp|good|bad$/.test(a + b) ? 4.5 : a === 'on-accent' || a !== 'text' && name.endsWith('+') ? Math.min(min, 5.5) : min; if (r < need) bad.push(`${a} on ${b}: ${r.toFixed(2)} < ${need}`); }
  for (const [a, b] of PART) { const r = ratio(t[a], t[b]); if (r < 3) bad.push(`${a} near ${b}: ${r.toFixed(2)} < 3`); }
  assert.deepStrictEqual(bad, []);
});
// The ring of the tour is on the dark layer, so its outer line must be clear on each surface below that layer.
for (const [name, t] of Object.entries(THEMES)) test('the ring of the tour on the dark layer: ' + name, () => {
  const veil = css.slice(css.indexOf(name.startsWith('light') ? ':root,[data-tone=light]{' : '[data-tone=dark]{')).match(/--veil:#([0-9a-f]{6})([0-9a-f]{2})/), k = parseInt(veil[2], 16) / 255, at = (h, i) => parseInt(h.slice(i, i + 2), 16);
  for (const b of ['bg', 'surface', 'court']) { const under = '#' + [0, 2, 4].map(i => Math.round(at(veil[1], i) * k + at(t[b], i + 1) * (1 - k)).toString(16).padStart(2, '0')).join(''), r = ratio(t.halo, under); assert.ok(r >= 3, `halo on dark ${b}: ${r.toFixed(2)} < 3`); }
});
// Matrices of Machado, Oliveira and Fernandes (2009) for a complete loss of a cone type.
const CVD = { normal: [1, 0, 0, 0, 1, 0, 0, 0, 1], protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998], deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881], tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039] };
const lab = c => { const [r, g, b] = c.map(v => Math.max(0, v)), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
for (const [eye, M] of Object.entries(CVD)) test('the meaning colors are distinct: ' + eye, () => {
  const see = h => { const c = lin(h); return lab([0, 1, 2].map(i => M[i * 3] * c[0] + M[i * 3 + 1] * c[1] + M[i * 3 + 2] * c[2])); }, bad = [];
  for (const [n, t] of Object.entries(THEMES)) { const K = ['ball', 'me', 'pa', 'opp', 'court']; K.forEach((a, i) => K.slice(i + 1).forEach(b => { const x = see(t[a]), y = see(t[b]), d = Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); if (d < 0.1) bad.push(`${n} ${a}/${b}: ${d.toFixed(3)}`); })); }
  assert.deepStrictEqual(bad, []);
});
