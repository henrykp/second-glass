// Собирает js/court-maps.js: снимки поверхностей корта из материалов ambientCG (CC0). node tools/court.mjs папка_с_рисунками
// В папке: Grass005 (Displacement, Color) — ворс, Fingerprints001, SurfaceImperfections003, SurfaceImperfections013 (Opacity) — грязь на стекле, Fabric061 (Color, Displacement) — лента сетки, Fabric034 (Displacement, Color) — войлок мяча. Программа браузера: CHROME.
/* global Image, document */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), [dir] = process.argv.slice(2), here = f => fileURLToPath(new URL('../' + f, import.meta.url));
// Лист — ряд квадратов в оттенках серого. flat — убрать пятна крупнее этой доли стороны: повтор рисунка тогда не виден.
// Ростки сорняков на снимке травы (доли 1/1536 стороны): каждый закрывается соседним куском того же снимка, иначе звёздочки повторялись бы по корту.
const WEEDS = [[648, 209], [1310, 202], [656, 433], [922, 411], [1425, 433], [40, 641], [808, 640], [1300, 647], [931, 855], [653, 977], [1420, 977], [998, 1009], [825, 1062], [656, 1200], [1425, 1200], [1407, 1272], [664, 1325], [40, 1409], [808, 1409], [45, 1530], [50, 3]];
const SHEETS = {
  turf: { n: 1024, q: 0.5, tiles: [['Grass005', 'Displacement', 0.05], ['Grass005', 'Color', 0.05]] },
  dirt: { n: 768, q: 0.6, tiles: [['Fingerprints001', 'Opacity'], ['SurfaceImperfections003', 'Opacity'], ['SurfaceImperfections013', 'Opacity']] },
  felt: { n: 256, q: 0.6, tiles: [['Fabric034', 'Displacement', 0.06], ['Fabric034', 'Color', 0.06]] },
  tape: { n: 512, q: 0.55, tiles: [['Fabric061', 'Color', 0.1], ['Fabric061', 'Displacement', 0.1]] },
};
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), page = await b.newPage(), out = {};
for (const [name, { n, q, tiles }] of Object.entries(SHEETS)) {
  const src = tiles.map(([a, k, flat]) => ({ flat, u: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, `${a}_1K-JPG_${k}.jpg`)).toString('base64') }));
  out[name] = await page.evaluate(async ({ src, n, q, weeds }) => {
    const c = document.createElement('canvas'); c.width = n * src.length; c.height = n; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    for (let k = 0; k < src.length; k++) {
      const i = new Image(); i.src = src[k].u; await i.decode(); x.drawImage(i, k * n, 0, n, n); const d = x.getImageData(k * n, 0, n, n), a = new Float32Array(n * n); for (let j = 0; j < a.length; j++) a[j] = 0.2126 * d.data[j * 4] + 0.7152 * d.data[j * 4 + 1] + 0.0722 * d.data[j * 4 + 2];
      if (weeds) { const s = a.slice(), u = n / 1536, w = v => (Math.round(v) % n + n) % n; for (const [X, Y] of weeds) for (let j = -34; j <= 34; j++) for (let i = -34; i <= 34; i++) { const e = Math.min(1, Math.max(0, (34 - Math.hypot(i, j)) / 8)), to = w(Y * u + j) * n + w(X * u + i); a[to] += (s[w((Y - 95) * u + j) * n + w((X + 110) * u + i)] - a[to]) * e; } }
      if (src[k].flat) {      // размытие по кругу листа (рисунок бесшовный), разница с ним и растяжка
        const r = Math.round(n * src[k].flat), blur = (s, dx, dy) => { const o = new Float32Array(n * n); for (let l = 0; l < n; l++) { const at = p => { p = (p % n + n) % n; return dx ? l * n + p : p * n + l; }; let m = 0; for (let p = -r; p <= r; p++) m += s[at(p)]; for (let p = 0; p < n; p++) { o[at(p)] = m / (2 * r + 1); m += s[at(p + r + 1)] - s[at(p - r)]; } } return o; };
        const f = blur(blur(blur(blur(a, 1, 0), 0, 1), 1, 0), 0, 1); let e = 0; for (let j = 0; j < a.length; j++) { a[j] -= f[j]; e += a[j] * a[j]; } const g = 46 / Math.sqrt(e / a.length); for (let j = 0; j < a.length; j++) a[j] = 127.5 + a[j] * g;
      } else { const s = Float32Array.from(a).sort(), hi = Math.max(1, s[Math.floor(s.length * 0.998)]); for (let j = 0; j < a.length; j++) a[j] *= 255 / hi; }
      for (let j = 0; j < a.length; j++) { const v = Math.max(0, Math.min(255, Math.round(a[j]))); d.data[j * 4] = d.data[j * 4 + 1] = d.data[j * 4 + 2] = v; } x.putImageData(d, k * n, 0);
    }
    return c.toDataURL('image/webp', q);
  }, { src, n, q, weeds: name === 'turf' ? WEEDS : null });
  console.log(name, Math.round(out[name].length / 1024), 'КБ');
}
await b.close();
fs.writeFileSync(here('js/court-maps.js'), `/* Снимки поверхностей корта. Файл собран: node tools/court.mjs. Материалы ambientCG Grass005, Fingerprints001, SurfaceImperfections003, SurfaceImperfections013, Fabric061 и Fabric034, CC0 — THIRD_PARTY_NOTICES.md */\nself.COURT_MAPS = ${JSON.stringify(out)};\n`);
