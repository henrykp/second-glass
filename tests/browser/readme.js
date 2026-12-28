// The pictures of README.md in docs/images. They need a graphics card, because the level is High. node readme.js [folder] [picture, …]
// Software WebGL without a graphics card: SOFT=1. The progress on the skill map is an example.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const root = path.join(__dirname, '../..'), [dir = path.join(root, 'docs/images'), only = ''] = process.argv.slice(2), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, a) => { const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html')); if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { a.writeHead(404); return a.end(); } a.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(a); });
// where: location and time. to: how far the rally goes. A picture without a drill shows a screen.
const PICTURES = {
  court: { drill: 'double', variant: 'backSide', seed: 48, where: 'club-day', eye: 'back', to: 'spot' },
  shot: { drill: 'net', seed: 40, where: 'roof-night', eye: 'pano', to: 'shot' },
  review: { drill: 'serve', variant: 'wall', seed: 7, where: 'sea-day', eye: 'back', to: 'review' },
  map: { view: 'home' }, theory: { view: 'theory' },
};
const progress = () => {
  const days = {}, now = new Date(); [12, 0, 20, 8, 0, 16, 6].forEach((n, i) => { const d = new Date(now); d.setDate(now.getDate() - 6 + i); days[[d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-')] = n; });
  localStorage.setItem('padel.v1', JSON.stringify({ ui: 2, tour: 1, gfx: { level: 'high' }, days, stats: { serve: { n: 22, sum: 1500, last: [70, 80, 74] }, back: { n: 12, sum: 780, last: [58, 70, 67] }, double: { n: 20, sum: 900, last: [40, 60, 52] }, net: { n: 10, sum: 700, last: [88, 91] } } }));
  localStorage.setItem('padel.theory', JSON.stringify({ q: {}, best: { serve: 3, return: 4, double: 2 }, topic: 'double' }));
};
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); let bad = 0;
  const b = await chromium.launch({ env: { ...process.env, GALLIUM_DRIVER: 'd3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA', LD_LIBRARY_PATH: '/usr/lib/wsl/lib' }, args: process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
  await Promise.all(Object.entries(PICTURES).filter(([name]) => !only || only.split(',').includes(name)).map(async ([name, o]) => {      // together, because in sequence they need more than 90 seconds
    const c = await b.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce', colorScheme: 'light', locale: 'en-US' }); await c.addInitScript(progress);
    const p = await c.newPage(), ready = () => p.waitForFunction(() => window.__padel && __padel.S && __padel.world && !(__padel.world.warm && __padel.world.warm.busy), null, { timeout: 60000 }); p.setDefaultTimeout(20000); p.on('pageerror', e => { bad++; console.log('ERR', name, e.message); });
    await p.goto(`http://127.0.0.1:${server.address().port}/`); await ready(); await p.evaluate(() => { __padel.stop(); return document.fonts.ready; });
    if (o.drill) {
      const [place, time] = o.where.split('-');
      await p.click('#views [data-view=play]'); await p.click('#place'); await p.click(`#places [data-place=${place}]`); await p.click(`#places [data-time=${time}]`); await p.keyboard.press('Escape'); await p.waitForTimeout(300); await ready();
      await p.evaluate(async ([o]) => {
        const A = __padel, W = A.world, run = end => { W.render = () => {}; for (let i = 0; i < 1500 && !end(A.S); i++) { A.step(1 / 60); A.draw(1 / 60); } delete W.render; };
        A.stop(); A.cfg.drill = o.drill; A.setEye(o.eye); A.newRally(o.seed, o.variant); A.start(); A.stop(); run(S => S.st === 'freezeA');
        if (o.to !== 'spot') { A.chooseSpot(A.S.spots.findIndex(s => s.good)); A.choosePhase(A.S.r.who === 'pa' ? 'pa' : A.S.r.best.phase); run(S => S.st === 'freezeB' || S.st === 'review'); }
        if (o.to === 'review') { if (A.S.st === 'freezeB') A.confirmShot(); run(S => S.st === 'review'); run(S => S.t > 1.2); }
        if (W.ready) await W.ready(); if (o.to === 'shot') A.main(); A.panel(); A.draw(1 / 60);      // main() is the primary button: here it goes from the shot to the target
      }, [o]);
    } else {
      await p.evaluate(v => __padel.setView(v), o.view); if (o.view === 'theory') await p.evaluate(() => { for (let i = 0; i < 130; i++) __padel.theory.advance(1 / 60); });
    }
    await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(500); if (o.drill) await p.evaluate(() => __padel.draw(1 / 60));
    fs.mkdirSync(dir, { recursive: true }); const file = path.join(dir, `${name}.jpg`); await p.screenshot({ path: file, type: 'jpeg', quality: 84 });
    console.log(name, `${Math.round(fs.statSync(file).size / 1024)} KB`, await p.evaluate(() => [__padel.S.st, __padel.cfg.gfx && __padel.cfg.gfx.level, (g => { const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })(__padel.world.r.getContext())].join(', '))); await c.close();
  }));
  await b.close(); server.close(); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e.message); process.exit(1); });
