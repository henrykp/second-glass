// Measures the recordings from js/samples.js and js/samples-move.js for the passport in js/sound-assets.js: length, loudest band and time to fall by 20 dB. node tools/sound-takes.js
'use strict';
const B = { ...require('../js/samples.js'), ...require('../js/samples-move.js') }, A = require('../js/sound-assets.js'), BANDS = [125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000];
function measure(s, SR = 44100) {
  const b = Buffer.from(s, 'base64'), o = Float32Array.from(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), v => v / 32000), h = SR / 1000, E = [];
  for (let i = 0; i + h <= o.length; i += h) { let q = 0; for (let j = 0; j < h; j++) q += o[Math.floor(i) + j] ** 2; E.push(10 * Math.log10(q / h + 1e-12)); }
  const m = E.indexOf(Math.max(...E)); let e = E.length; for (let i = m; i < E.length; i++) if (Math.max(...E.slice(i, i + 5)) < E[m] - 20) { e = i; break; }
  const P = BANDS.map(c => { let r = 0; for (let j = -4; j <= 4; j++) { const w = 2 * Math.PI * c * 2 ** (j / 27) / SR; let a = 0, d = 0; for (let i = 0; i < o.length; i++) { a += o[i] * Math.cos(w * i); d += o[i] * Math.sin(w * i); } r += a * a + d * d; } return r; });
  return { ms: Math.round(o.length / h), peak: BANDS[P.indexOf(Math.max(...P))], ms20: e - m };
}
module.exports = { measure };
if (require.main === module) for (const k in B) B[k].forEach((s, i) => { const r = measure(s, A.ASSETS[k] && A.ASSETS[k].rate); console.log(k, i + 1, `${r.ms} ms, peak ${r.peak} Hz, -20 dB in ${r.ms20} ms`); });
