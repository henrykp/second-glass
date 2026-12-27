// Builds js/skies.js from Poly Haven sky photos (CC0). node tools/skies.js hdr_folder
// It needs the files <name>_4k.hdr from the pages https://polyhaven.com/a/<name>. Browser program: CHROME (it compresses the pictures).
// We take the sky and a strip below the horizon from the photo. The brightness x (in fractions of unit) is stored as x / (1 + x) in sRGB: the dark zenith and the glow both fit into eight bits. places.js converts it back.
'use strict';
/* global OffscreenCanvas, ImageData */
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const DOWN = 4;        // degrees below the horizon
// unit: the photo brightness that counts as one; top: the limit: the sun is a separate light source, so the picture must not have its strength
const SKIES = { evening: { id: 'aarfontein_dawn', unit: 2.5, top: 60, q: 0.98 }, day: { id: 'kloofendal_48d_partly_cloudy_puresky', unit: 1, top: 4, q: 0.88 } };

// Radiance RGBE with row compression → Float32Array rgb
function hdr(file) {
  const b = fs.readFileSync(file), head = b.indexOf('\n\n') + 2, eol = b.indexOf(10, head), [, h, w] = b.toString('latin1', head, eol).match(/^-Y (\d+) \+X (\d+)$/).map(Number), out = new Float32Array(w * h * 3), row = new Uint8Array(w * 4); let at = eol + 1;
  for (let y = 0; y < h; y++) {
    if (b[at] !== 2 || b[at + 1] !== 2 || (b[at + 2] << 8 | b[at + 3]) !== w) throw new Error('unknown compression'); at += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[at++]; if (n > 128) { n -= 128; const v = b[at++]; if (x + n > w) throw new Error('a row is longer than the picture'); while (n--) row[x++ * 4 + c] = v; } else { if (!n || x + n > w) throw new Error('a row is longer than the picture'); while (n--) row[x++ * 4 + c] = b[at++]; } }
    for (let x = 0; x < w; x++) { const k = 2 ** (row[x * 4 + 3] - 136); for (let c = 0; c < 3; c++) out[(y * w + x) * 3 + c] = row[x * 4 + c] * k; }
  }
  return { w, h, d: out };
}
const srgb = v => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055, r3 = v => +v.toPrecision(4);

(async () => {
  const dir = process.argv[2], b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), p = await b.newPage(), out = {};
  for (const [name, s] of Object.entries(SKIES)) {
    const { w, h, d } = hdr(path.join(dir, s.id + '_4k.hdr')), H = Math.round(h * (90 + DOWN) / 180), L = new Float32Array(w * H), half = h / 2; let top = 0, spot = 0;
    for (let i = 0; i < L.length; i++) { L[i] = 0.2126 * d[i * 3] + 0.7152 * d[i * 3 + 1] + 0.0722 * d[i * 3 + 2]; if (L[i] > top && i < w * half) { top = L[i]; spot = i; } }
    const val = v => Math.min(s.top, v / s.unit), px = Buffer.alloc(w * H * 4);
    // the average over the visible half sphere, weighted by area and cosine: the illuminance of a horizontal surface divided by π
    const E = [0, 0, 0]; let area = 0; for (let y = 0; y < half; y++) { const t = (y + 0.5) / h * Math.PI, k = Math.sin(t) * Math.cos(t); for (let x = 0; x < w; x++) { area += k; for (let c = 0; c < 3; c++) E[c] += val(d[(y * w + x) * 3 + c]) * k; } }
    let sd = 3; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < w * H; i++) { for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.max(0, Math.min(255, Math.round(srgb(val(d[i * 3 + c]) / (1 + val(d[i * 3 + c]))) * 255 + rnd() - 0.5))); px[i * 4 + 3] = 255; }
    const src = await p.evaluate(async ([a, w, H, q]) => { const c = new OffscreenCanvas(w, H), s = atob(a), u = new Uint8ClampedArray(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); c.getContext('2d').putImageData(new ImageData(u, w, H), 0, 0); const f = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer()); let t = ''; for (let i = 0; i < f.length; i += 32768) t += String.fromCharCode(...f.subarray(i, i + 32768)); return btoa(t); }, [px.toString('base64'), w, H, s.q]);
    if (process.env.PEEK) fs.writeFileSync(path.join(process.env.PEEK, name + '.webp'), Buffer.from(src, 'base64'));
    // az: where the brightest place looks, by picture columns (0…1), el: height in degrees
    out[name] = { id: s.id, down: DOWN, bright: [r3(((spot % w) + 0.5) / w), r3(90 - (Math.floor(spot / w) + 0.5) / h * 180)], mean: E.map(v => r3(v / area)) };
    fs.mkdirSync(path.join(__dirname, '../js/sky'), { recursive: true }); fs.writeFileSync(path.join(__dirname, `../js/sky/${name}.js`), `/* Sky photo. Generated file: node tools/skies.js. Sources and license (CC0): refer to THIRD_PARTY_NOTICES.md. */\nself.SKY = self.SKY || {}; self.SKY.${name} = 'data:image/webp;base64,${src}';\n`);
    console.log(name, `${w}×${H}`, `${Math.round(src.length / 1024)} KB`, 'the brightest', r3(top / s.unit), JSON.stringify(out[name]));
  }
  await b.close();
  fs.writeFileSync(path.join(__dirname, '../js/skies.js'), `/* Data of the sky photos. Generated file: node tools/skies.js. The photos are in js/sky/. Sources and license (CC0): refer to THIRD_PARTY_NOTICES.md. */\n(function (root) {\n  'use strict';\n  root.SKIES = {\n${Object.entries(out).map(([k, v]) => `    ${k}: ${JSON.stringify(v)},`).join('\n')}\n  };\n})(self);\n`);
})();
