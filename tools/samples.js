// Собирает js/samples.js из записей Freesound (все CC0). node tools/samples.js <папка с номер.f32: моно, 44,1 кГц, float32> [папка для wav]
// Откуда что взято и почему: docs/sounds.md
const fs = require('fs'), path = require('path'), [dir, out] = process.argv.slice(2), SR = 44100, PI = Math.PI, db = v => 10 ** (v / 20), cache = {};
const load = id => cache[id] || (cache[id] = (b => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)))(fs.readFileSync(path.join(dir, id + '.f32'))));
function fft(re, im, inv) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let l = 2; l <= n; l <<= 1) { const a = (inv ? 2 : -2) * PI / l; for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += l) { const v = i + l / 2, tr = re[v] * c - im[v] * s, ti = re[v] * s + im[v] * c; re[v] = re[i] - tr; im[v] = im[i] - ti; re[i] += tr; im[i] += ti; } } } if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; } }
// фон (ветер, улица) измеряется прямо перед ударом и вычитается
function clean(x, from, len, noiseAt, noiseLen) {
  const n = 512, h = 128, w = Array.from({ length: n }, (_, i) => Math.sin(PI * (i + 0.5) / n)), prof = new Float64Array(n); let c = 0;
  for (let p = noiseAt; p + n < noiseAt + noiseLen; p += h) { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = (x[p + i] || 0) * w[i]; fft(re, im); for (let i = 0; i < n; i++) prof[i] += re[i] ** 2 + im[i] ** 2; c++; }
  const o = new Float32Array(len + 2 * n); for (let p = -n; p < len + n; p += h) { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = (x[from + p + i] || 0) * w[i]; fft(re, im); for (let i = 0; i < n; i++) { const e = re[i] ** 2 + im[i] ** 2, g = Math.max(0.05, 1 - 1.8 * (c ? prof[i] / c : 0) / (e + 1e-12)); re[i] *= g; im[i] *= g; } fft(re, im, true); for (let i = 0; i < n; i++) { const k = p + i; if (k >= 0 && k < o.length) o[k] += re[i] * w[i] / 2; } }
  return o.slice(0, len);
}
function biquad(x, type, f, q, g = 0) { const w = 2 * PI * f / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = db(g / 2); let b0, b1, b2, a0, a1, a2; if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; } let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x.map(v => { const y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; return y; }); }
const norm = x => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); return x.map(v => v / (m || 1)); };
// s: {id, t — примерное начало, len, eq, tau — дополнительное затухание, noise — секунды тишины перед ударом}
function cut(s) {
  const x = load(s.id), a = Math.round((s.t - 0.03) * SR), z = Math.round(0.075 * SR); let m = 0, k = a; for (let i = a; i < a + z; i++) m = Math.max(m, Math.abs(x[i + 1] - x[i])); while (k < a + z && Math.abs(x[k + 1] - x[k]) < m * 0.22) k++;
  const from = k - 90, len = Math.round(s.len * SR), nz = Math.round((s.noise || 0.1) * SR); let o = clean(x, from, len, from - nz - 200, nz);
  for (const e of s.eq || []) o = biquad(o, ...e); const fade = Math.round(SR * Math.min(0.06, s.len * 0.35)); for (let i = 0; i < len; i++) o[i] *= Math.min(1, i / 60) * Math.exp(-i / SR / (s.tau || 9)) * (i > len - fade ? 0.5 + 0.5 * Math.cos(PI * (i - len + fade) / fade) : 1); return norm(o);
}
const mix = (...L) => { const o = new Float32Array(Math.max(...L.map(l => l[0].length))); for (const [x, g] of L) for (let i = 0; i < x.length; i++) o[i] += x[i] * g; return norm(o); };

// ракетка: тренировка на открытом корте, микрофон у площадки; звон в 4 кГц ослаблен до уровня двух записей пользователя
const HIT = [['hp', 210, 0.7], ['pk', 950, 0.9, 3], ['pk', 3900, 0.8, -15], ['pk', 5200, 1.2, -4]];
const over = (o, hz) => { const lev = c => { let s = 0; for (let j = -4; j <= 4; j++) { const w = 2 * PI * c * 2 ** (j / 27) / SR; let a = 0, b = 0; for (let i = 0; i < o.length; i++) { a += o[i] * Math.cos(w * i); b += o[i] * Math.sin(w * i); } s += a * a + b * b; } return 10 * Math.log10(s); }; return lev(hz) - Math.max(...[400, 630, 800, 1000, 1250].map(lev)); };
// у каждого удара 4 кГц доводятся до −16 дБ от пика: столько в видео, на которое указал пользователь; гул на 250 Гц не громче −5 дБ
const hit = (t, len = 0.24) => { let o = cut({ id: 790875, t, len, eq: HIT, tau: 0.13, noise: 0.16 }); for (const [hz, q, top] of [[4000, 1.1, -16], [250, 1.2, -5]]) for (let n = 0; n < 6 && over(o, hz) > top + 0.5; n++) o = norm(biquad(o, 'pk', hz, q, top - over(o, hz))); return o; };
const FLOOR = [['hp', 85, 0.7], ['pk', 1150, 0.7, 5]], floor = (id, t, g = 0) => cut({ id, t, len: 0.15, eq: [...FLOOR, ['pk', 130, 1, g]] });
const ball = (id, t) => cut({ id, t, len: 0.12, eq: [['hp', 160, 0.7], ['pk', 1300, 0.7, 7], ['pk', 3000, 0.8, 6]] }), pane = (id, t, tau) => cut({ id, t, len: 0.34, eq: [['hp', 130, 0.7], ['pk', 480, 0.8, 4]], tau, noise: 0.06 });
const mesh = t => cut({ id: 662261, t, len: 0.36, eq: [['hp', 150, 0.7]], tau: 0.16 }), net = (t, len) => cut({ id: 788265, t, len, eq: [['hp', 110, 0.7], ['lp', 4200, 0.7]] });
const BANK = {
  hit: [8.67, 18.57, 24.57, 12.39, 1.48, 31.76, 22.34, 10.61].map(t => hit(t, t === 8.67 ? 0.085 : 0.24)),
  floor: [floor(788264, 0.13, -3), floor(788264, 0.64, -3), floor(788264, 1.21, -3), floor(533410, 0.73), floor(533410, 2.56), floor(533410, 4.57)],
  glass: [mix([ball(788264, 0.64), 1], [pane(376607, 4.14, 0.075), 0.62]), mix([ball(533410, 5.15), 1], [pane(376607, 0.10, 0.07), 0.55]), mix([ball(788264, 1.21), 1], [pane(396289, 2.22, 0.07), 0.6]), mix([ball(533410, 4.57), 1], [pane(376607, 4.14, 0.05), 0.75])],
  mesh: [0.27, 2.84, 6.5, 10.51, 14.41, 18.5].map(mesh),
  net: [net(0.66, 0.088), net(2.01, 0.095)],
};
const enc = x => { const p = new Int16Array(x.length); for (let i = 0; i < x.length; i++) p[i] = Math.round(x[i] * 32000); return Buffer.from(p.buffer).toString('base64'); };
fs.writeFileSync(path.join(__dirname, '../js/samples.js'), `/* Настоящие записи ударов: моно, 44,1 кГц, 16 бит, base64. Файл собран tools/samples.js, руками не править. Источники (все CC0): docs/sounds.md */\n(function (root) { root.SAMPLES = {\n${Object.entries(BANK).map(([k, a]) => `${k}: [\n${a.map(x => `'${enc(x)}'`).join(',\n')}]`).join(',\n')}\n}; if (typeof module !== 'undefined' && module.exports) module.exports = root.SAMPLES; })(typeof self !== 'undefined' ? self : globalThis);\n`);
if (out) { fs.mkdirSync(out, { recursive: true }); for (const k in BANK) BANK[k].forEach((x, i) => { const q = Buffer.from(Int16Array.from(x, v => v * 32000).buffer), h = Buffer.alloc(44); h.write('RIFF'); h.writeUInt32LE(36 + q.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(q.length, 40); fs.writeFileSync(`${out}/${k}${i}.wav`, Buffer.concat([h, q])); fs.writeFileSync(`${out}/${k}${i}.f32`, Buffer.from(Float32Array.from([...new Float32Array(4410), ...x, ...new Float32Array(17000)]).buffer)); }); }
