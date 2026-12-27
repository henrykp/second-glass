// Builds js/samples.js from Freesound recordings (all CC0). node tools/samples.js <folder with number.f32: mono, 44.1 kHz, float32> [folder for wav]
// What comes from where, and why: docs/sounds.md. If there is no source for the glass, mesh, net or floor, the tool takes a ready recording from bank.js in the same folder: this is the previous js/samples.js.
const fs = require('fs'), path = require('path'), [dir, out] = process.argv.slice(2), SR = 44100, PI = Math.PI, db = v => 10 ** (v / 20), cache = {};
const load = id => cache[id] || (cache[id] = (b => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)))(fs.readFileSync(path.join(dir, id + '.f32'))));
function fft(re, im, inv) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let l = 2; l <= n; l <<= 1) { const a = (inv ? 2 : -2) * PI / l; for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += l) { const v = i + l / 2, tr = re[v] * c - im[v] * s, ti = re[v] * s + im[v] * c; re[v] = re[i] - tr; im[v] = im[i] - ti; re[i] += tr; im[i] += ti; } } } if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; } }
// the background (wind, street) is measured right before the hit and subtracted
function clean(x, from, len, noiseAt, noiseLen) {
  const n = 512, h = 128, w = Array.from({ length: n }, (_, i) => Math.sin(PI * (i + 0.5) / n)), prof = new Float64Array(n); let c = 0;
  for (let p = noiseAt; p + n < noiseAt + noiseLen; p += h) { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = (x[p + i] || 0) * w[i]; fft(re, im); for (let i = 0; i < n; i++) prof[i] += re[i] ** 2 + im[i] ** 2; c++; }
  const o = new Float32Array(len + 2 * n); for (let p = -n; p < len + n; p += h) { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = (x[from + p + i] || 0) * w[i]; fft(re, im); for (let i = 0; i < n; i++) { const e = re[i] ** 2 + im[i] ** 2, g = Math.max(0.05, 1 - 1.8 * (c ? prof[i] / c : 0) / (e + 1e-12)); re[i] *= g; im[i] *= g; } fft(re, im, true); for (let i = 0; i < n; i++) { const k = p + i; if (k >= 0 && k < o.length) o[k] += re[i] * w[i] / 2; } }
  return o.slice(0, len);
}
function biquad(x, type, f, q, g = 0) { const w = 2 * PI * f / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = db(g / 2); let b0, b1, b2, a0, a1, a2; if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; } let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x.map(v => { const y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; return y; }); }
const norm = x => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); return x.map(v => v / (m || 1)); };
// s: {id, t: approximate start, len, eq, tau: additional decay, noise: seconds of silence before the hit}
function cut(s) {
  const x = load(s.id), a = Math.round((s.t - (s.lead === undefined ? 0.03 : s.lead)) * SR), z = Math.round(0.075 * SR); let m = 0, k = a; for (let i = a; i < a + z; i++) m = Math.max(m, Math.abs(x[i + 1] - x[i])); while (k < a + z && Math.abs(x[k + 1] - x[k]) < m * 0.22) k++;
  const from = k - 90, len = Math.round(s.len * SR), nz = Math.round((s.noise || 0.1) * SR); let o = clean(x, from, len, from - nz - 200, nz);
  for (const e of s.eq || []) o = biquad(o, ...e); const fade = Math.round(SR * Math.min(0.06, s.len * 0.35)); for (let i = 0; i < len; i++) o[i] *= Math.min(1, i / 60) * Math.exp(-i / SR / (s.tau || 9)) * (i > len - fade ? 0.5 + 0.5 * Math.cos(PI * (i - len + fade) / fade) : 1); return norm(o);
}

// racket: a training on an outdoor court, the microphone is near the court; the ringing at 4 kHz is lowered to the level of the two recordings from the user
const HIT = [['hp', 210, 0.7], ['pk', 950, 0.9, 3], ['pk', 3900, 0.8, -15], ['pk', 5200, 1.2, -4]];
const over = (o, hz) => { const lev = c => { let s = 0; for (let j = -4; j <= 4; j++) { const w = 2 * PI * c * 2 ** (j / 27) / SR; let a = 0, b = 0; for (let i = 0; i < o.length; i++) { a += o[i] * Math.cos(w * i); b += o[i] * Math.sin(w * i); } s += a * a + b * b; } return 10 * Math.log10(s); }; return lev(hz) - Math.max(...[400, 630, 800, 1000, 1250].map(lev)); };
// All contacts in this recording ring at 4 kHz in the same way, the racket and the floor: this is the tint of the microphone. 4 kHz goes to −16 dB from the peak, as in the video from the owner; the rumble below 300 Hz is not louder than −5…−8 dB.
const calm = (o, L) => { for (const [hz, q, top] of L) for (let n = 0; n < 8 && over(o, hz) > top + 0.5; n++) o = norm(biquad(o, 'pk', hz, q, Math.max(-12, top - over(o, hz)))); return o; };
// 0.10 s after a hit the recording has an echo from a wall, so each hit ends earlier: the game itself adds the court reflections.
const DRY = 0.088, hit = ([t, lead]) => calm(cut({ id: 790875, t, lead, len: DRY, eq: HIT, tau: 0.09, noise: 0.12 }), [[4000, 1.1, -16], [250, 1.2, -5], [150, 1, -8]]);
const turf = ([t, lead]) => calm(cut({ id: 790875, t, lead, len: DRY, eq: [['hp', 85, 0.7], ['pk', 3900, 0.8, -18], ['pk', 5200, 1.2, -6]], tau: 0.06, noise: 0.12 }), [[4000, 1.1, -20], [5000, 1.2, -22]]);
// brightness: the share of treble. It sorts the recordings from dull to bright, and a hard hit takes the brighter ones
const lev = (o, c) => { let s = 0; for (let j = -4; j <= 4; j++) { const w = 2 * PI * c * 2 ** (j / 27) / SR; let a = 0, b = 0; for (let i = 0; i < o.length; i++) { a += o[i] * Math.cos(w * i); b += o[i] * Math.sin(w * i); } s += a * a + b * b; } return 10 * Math.log10(s * c + 1e-12); }, sum = (o, F) => 10 * Math.log10(F.reduce((s, f) => s + 10 ** (lev(o, f) / 10), 0)), bright = o => sum(o, [1600, 2000, 2500, 3150]) - sum(o, [315, 400, 500, 630, 800, 1000]);
// brings the tone of a substitute to the real recordings: no more than 8 dB in each band
const BAND = [160, 315, 630, 1250, 2500, 5000], match = (o, R) => { for (let n = 0; n < 3; n++) { const want = BAND.map(f => R.reduce((s, r) => s + lev(r, f), 0) / R.length), have = BAND.map(f => lev(o, f)), m = BAND.reduce((s, f, i) => s + want[i] - have[i], 0) / BAND.length; BAND.forEach((f, i) => { o = biquad(o, 'pk', f, 1.1, Math.max(-8, Math.min(8, want[i] - have[i] - m)) * 0.5); }); } for (let i = 0; i < 60; i++) { o[i] *= i / 60; } const e = Math.round(SR * 0.012); for (let i = 0; i < e; i++) o[o.length - 1 - i] *= i / e; return norm(o); };
const old = k => require(path.resolve(dir, 'bank.js'))[k].map(s => { const b = Buffer.from(s, 'base64'); return Float32Array.from(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), v => v / 32000); });
// The owner labelled these by ear on 27 December 2026, docs/audio.md. We did not take 5, 6 and 28 (noisy) and 33 (a floor contact right after another hit).
// two contacts have a quiet click 25–35 ms before the hit: they start at the hit itself (the second number is the margin before it)
const RACKET = [[1.478], [2.887], [9.946], [11.677, 0.004], [12.393], [14.359], [15.329], [19.645], [22.346], [33.509]], TURF = [[10.607], [21.681, 0.004], [27.242]], real = TURF.map(turf);
const BANK = { hit: RACKET.map(r => { const x = hit(r); return { t: r[0], x, b: bright(x) }; }).sort((a, b) => a.b - b.b).map(o => { console.log('racket', o.t, 'brightness', o.b.toFixed(1)); return o.x; }), floor: [...real, ...old('floor').slice(2).map(x => match(x, real))], glass: old('glass'), mesh: old('mesh'), net: old('net') };
const enc = x => { const p = new Int16Array(x.length); for (let i = 0; i < x.length; i++) p[i] = Math.round(x[i] * 32000); return Buffer.from(p.buffer).toString('base64'); };
fs.writeFileSync(path.join(__dirname, '../js/samples.js'), `/* Real recordings of hits: mono, 44.1 kHz, 16 bits, base64. Built by tools/samples.js, do not edit by hand. Sources (all CC0): docs/sounds.md */\n(function (root) { root.SAMPLES = {\n${Object.entries(BANK).map(([k, a]) => `${k}: [\n${a.map(x => `'${enc(x)}'`).join(',\n')}]`).join(',\n')}\n}; if (typeof module !== 'undefined' && module.exports) module.exports = root.SAMPLES; })(typeof self !== 'undefined' ? self : globalThis);\n`);
if (out) { fs.mkdirSync(out, { recursive: true }); for (const k in BANK) BANK[k].forEach((x, i) => { const q = Buffer.from(Int16Array.from(x, v => v * 32000).buffer), h = Buffer.alloc(44); h.write('RIFF'); h.writeUInt32LE(36 + q.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(q.length, 40); fs.writeFileSync(`${out}/${k}${i}.wav`, Buffer.concat([h, q])); fs.writeFileSync(`${out}/${k}${i}.f32`, Buffer.from(Float32Array.from([...new Float32Array(4410), ...x, ...new Float32Array(17000)]).buffer)); }); }

/* ---------- Movement: steps, slides, the ball near the head, breath → js/samples-move.js ---------- */
// t: start, len: length, eq: filters, tau: decay, quiet: [start, length] of the silence to subtract the background, half: 22 kHz is enough
if (fs.existsSync(path.join(dir, '705748.f32'))) {
  const part = s => {
    const len = Math.round(s.len * SR), from = Math.round(s.t * SR); let o = clean(load(s.id), from, len, Math.round(s.quiet[0] * SR), Math.round(s.quiet[1] * SR)); for (const e of s.eq) o = biquad(o, ...e);
    const a = Math.round((s.rise || 0.002) * SR), z = Math.round((s.fall || s.len * 0.4) * SR); for (let i = 0; i < len; i++) o[i] *= Math.min(1, i / a) * Math.exp(-i / SR / (s.tau || 9)) * (i > len - z ? 0.5 + 0.5 * Math.cos(PI * (i - len + z) / z) : 1);
    return s.half ? Float32Array.from({ length: len >> 1 }, (_, i) => (o[2 * i] + o[2 * i + 1]) / 2) : o;
  };
  // equal loudness for the ear, not for the peak: a step can have a random click of a small stone
  const even = L => { const E = L.map(o => Math.sqrt(o.reduce((a, v) => a + v * v, 0))), Q = L.map((o, i) => { const c = 4 * E[i] / Math.sqrt(o.length); return o.map(v => c * Math.tanh(v / c) / E[i]); }), m = Math.max(...Q.map(o => o.reduce((a, v) => Math.max(a, Math.abs(v)), 0))); return Q.map(o => o.map(v => v / m)); };
  // start of a step: where the energy over 4 ms is first more than 12% of the largest
  const onset = (id, t) => { const x = load(id), n = Math.round(0.004 * SR), E = []; for (let i = Math.round((t - 0.09) * SR); i < (t + 0.12) * SR; i += n >> 1) { let e = 0; for (let j = 0; j < n; j++) e += x[i + j] ** 2; E.push([i, e]); } const m = Math.max(...E.map(q => q[1])); return E.find(q => q[1] > m * 0.12)[0] / SR - 0.003; };
  // Trainers on sand with gravel: the gravel is removed from the treble, the tail is shorter. The hit of the sole and the sand stay: this is closer to grass with sand.
  const STEP = [160.3, 162.62, 163.74, 164.96, 166.13, 167.35, 170.75, 174.28, 176.53, 198.24, 225.24, 227.4, 249.38].map(t => part({ id: 705748, t: onset(705748, t), len: 0.17, tau: 0.055, eq: [['hp', 70, 0.7], ['pk', 150, 0.9, 5], ['pk', 1300, 0.8, -5], ['pk', 4200, 0.7, -9], ['lp', 7000, 0.7]], quiet: [173.9, 0.3] }));
  const SCUFF = [[61.13, 0.4], [82.95, 0.32], [85.98, 0.42], [98.95, 0.4], [101.42, 0.36], [114.0, 0.42], [117.45, 0.42]].map(([t, len]) => part({ id: 479289, t, len, rise: 0.04, eq: [['hp', 650, 0.7], ['hp', 500, 0.7], ['pk', 5200, 0.7, -5], ['lp', 9000, 0.7]], quiet: [t - 0.35, 0.3] }));
  // the whoosh of a badminton racket: the game slows it down and uses it for a ball that flew past the head. The peak of each recording is at 0.13 s.
  const peak = t => { const x = biquad(load(651857).slice(Math.round((t - 0.2) * SR), Math.round((t + 0.2) * SR)), 'hp', 1500, 0.7), n = 660; let b = 0, m = 0; for (let i = 0; i + n < x.length; i += 110) { let e = 0; for (let j = 0; j < n; j++) e += x[i + j] ** 2; if (e > m) { m = e; b = i + n / 2; } } return t - 0.2 + b / SR; };
  const SWING = [1.84, 3.25, 4.83, 6.38, 8.72, 10.0, 12.02, 13.74].map(t => part({ id: 651857, t: peak(t) - 0.13, len: 0.26, rise: 0.06, fall: 0.09, half: true, eq: [['hp', 300, 0.7], ['hp', 300, 0.7], ['pk', 3600, 0.8, -4]], quiet: [7.0, 0.5] }));
  const air = (L, more) => L.map(([t, len]) => part({ id: 512741, t, len, rise: 0.04, half: true, eq: [['hp', 160, 0.7], ['lp', 7500, 0.7]], quiet: [2.38, 0.16], ...more }));
  const MOVE = { step: even(STEP), scuff: even(SCUFF), pass: even(SWING), inhale: even(air([[0.2, 0.86], [2.6, 0.9], [4.94, 0.88]])), exhale: even(air([[1.22, 0.85], [3.64, 0.85], [6.03, 0.85]])), pantIn: even(air([[12.12, 0.25], [12.68, 0.25], [13.78, 0.25], [14.33, 0.25]])), pantOut: even(air([[11.85, 0.26], [12.4, 0.26], [12.95, 0.26], [13.5, 0.26], [14.59, 0.26], [15.14, 0.26]])) };
  fs.writeFileSync(path.join(__dirname, '../js/samples-move.js'), `/* Real recordings of movement: steps, slides, the ball near the head, breath. Mono, 16 bits, base64, the rate is in SoundAssets. Built by tools/samples.js, do not edit by hand. Sources (all CC0): docs/sounds.md */\n(function (root) { root.SAMPLES_MOVE = {\n${Object.entries(MOVE).map(([k, a]) => `${k}: [\n${a.map(x => `'${enc(x)}'`).join(',\n')}]`).join(',\n')}\n}; if (typeof module !== 'undefined' && module.exports) module.exports = root.SAMPLES_MOVE; })(typeof self !== 'undefined' ? self : globalThis);\n`);
}

/* ---------- Surroundings: wind, terrace, sea, city, crickets, birds, owl → js/samples-around.js ---------- */
if (fs.existsSync(path.join(dir, '384550.f32'))) {
  const { Adpcm } = require('../js/sound-assets.js'), rms = o => Math.sqrt(o.reduce((a, v) => a + v * v, 0) / o.length);
  // step: how many times fewer samples: 2 → 22 kHz, 4 → 11 kHz. The treble is cut in advance. level: volume: long recordings are levelled by the average, not by the peak
  const bed = s => { let o = load(s.id).slice(Math.round(s.t * SR), Math.round((s.t + s.len) * SR)); if (s.quiet) o = clean(load(s.id), Math.round(s.t * SR), o.length, Math.round(s.quiet[0] * SR), Math.round(s.quiet[1] * SR)); for (const e of s.eq) o = biquad(o, ...e); const n = Math.floor(o.length / s.step), q = new Float32Array(n), z = Math.round((s.fade || 0.02) * SR / s.step); for (let i = 0; i < n; i++) { let a = 0; for (let j = 0; j < s.step; j++) a += o[i * s.step + j]; q[i] = a / s.step * Math.min(1, i / z, (n - i) / z); } const k = 0.12 / rms(q); return q.map(v => 0.95 * Math.tanh(v * k / 0.95)); };
  const LOW = f => [['lp', f, 0.54], ['lp', f, 1.31]], call = (id, t, len, eq, quiet) => bed({ id, t, len, step: 2, fade: 0.12, eq: [...eq, ...LOW(9000)], quiet });
  const AROUND = {
    wind: [bed({ id: 384550, t: 3, len: 18, step: 2, eq: [['hp', 140, 0.7], ['hp', 140, 0.7], ...LOW(7000)] })],
    terrace: [bed({ id: 529796, t: 3.5, len: 20, step: 2, eq: [['hp', 190, 0.7], ['hp', 190, 0.7], ...LOW(5000)] })],
    sea: [bed({ id: 163696, t: 26, len: 18, step: 2, eq: [['hp', 160, 0.7], ...LOW(8000)] })],
    town: [bed({ id: 371250, t: 62, len: 18, step: 4, eq: [['hp', 60, 0.7], ['pk', 110, 0.7, -6], ...LOW(3500)] })],
    crickets: [bed({ id: 861413, t: 7.2, len: 10, step: 2, eq: [['hp', 1500, 0.7], ...LOW(8000)] })],
    birds: [[2.2, 2.3], [7.4, 1.5], [9.4, 1.9], [11.2, 2.3], [21.0, 2.0], [31.9, 2.6]].map(([t, len]) => call(855953, t, len, [['hp', 1400, 0.7], ['hp', 1400, 0.7]])),
    owl: [2.5, 8.7, 14.95].map(t => call(266898, t, 1.25, [['hp', 700, 0.7]], [1.0, 1.2])),
  };
  const pack = x => { const q = new Adpcm(), b = Buffer.alloc(x.length >> 1), v = i => Math.round(x[i] * 32000); for (let i = 0; i < b.length; i++) { const lo = q.code(v(2 * i)); b[i] = lo | q.code(v(2 * i + 1)) << 4; } return b.toString('base64'); };
  fs.writeFileSync(path.join(__dirname, '../js/samples-around.js'), `/* Court surroundings: mono, IMA ADPCM 4 bits, base64, the rate is in SoundAssets. Built by tools/samples.js, do not edit by hand. Sources (all CC0): docs/sounds.md */\n(function (root) { root.SAMPLES_AROUND = {\n${Object.entries(AROUND).map(([k, a]) => `${k}: [\n${a.map(x => `'${pack(x)}'`).join(',\n')}]`).join(',\n')}\n}; if (typeof module !== 'undefined' && module.exports) module.exports = root.SAMPLES_AROUND; })(typeof self !== 'undefined' ? self : globalThis);\n`);
  // how much the packing distorted the recording, dB below the signal
  const { unpack } = require('../js/sound-assets.js'); for (const k in AROUND) { const x = AROUND[k][0], b = Buffer.from(pack(x), 'base64'), y = new Float32Array(b.length * 2); unpack(i => b[i], b.length, y); let e = 0, s = 0; for (let i = 0; i < y.length; i++) { e += (x[i] - y[i]) ** 2; s += x[i] ** 2; } console.log(k, AROUND[k].length, (y.length * (k === 'town' ? 4 : 2) / SR).toFixed(1) + ' s', 'packing noise', (10 * Math.log10(e / s)).toFixed(0), 'dB'); }
}

