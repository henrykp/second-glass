// The same views in the same rally: pictures "before" and "after", frame time on the graphics card.
// node look.js folder [graphics level, …] [club-night, …] [view, …]. Site folder: SITE. Software WebGL without a graphics card: SOFT=1. Browser program: CHROME.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const [dir, levels = 'high', places = 'club-night', only = ''] = process.argv.slice(2), root = path.resolve(process.env.SITE || path.join(__dirname, '../..')), W = +(process.env.W || 1920), H = +(process.env.H || 1080);
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, a) => { const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html')); if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { a.writeHead(404); return a.end(); } a.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(a); });
// A view: a view of the game or a separate camera [from, to, angle].
const VIEWS = {
  eyes: 'pano', back: 'back',
  court: [[0, 6.2, 17.5], [0, 0.4, -1], 48], turf: [[0.9, 0.42, 4.2], [-0.4, 0, 2.6], 50], glass: [[-1.6, 1.65, 6.2], [5, 1.5, 9.4], 62], net: [[2.6, 1.35, 2.4], [4.9, 0.6, -0.4], 48],
  partner: 'pa', partner2: 'pa_2', foe: 'o1', foe2: 'o2', me: 'me', me2: 'me_2', ball: 'ball', floor: [[1.3, 1.25, 5.6], [0.35, 0, 4.7], 40], pane: [[2.2, 1.5, 8.6], [3.4, 1.15, 10], 50], tape: [[0.5, 1.15, 1.1], [0.12, 0.78, 0], 40], lamps: [[-3.4, 1.7, 8.6], [4, 4.4, -6], 62], over: [[-9, 15, 15], [0, 0.3, -2], 58], side: [[-3.5, 1.7, 3], [8, 1.5, -3], 62],
};
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); if (dir !== '-') fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, env: { ...process.env, GALLIUM_DRIVER: 'd3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA', LD_LIBRARY_PATH: '/usr/lib/wsl/lib' }, args: process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
  const p = await (await b.newContext({ viewport: { width: W, height: H }, reducedMotion: 'reduce' })).newPage(); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('ERR', e.message); }); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|Failed to load/.test(m.text())) { bad++; console.log(m.type(), m.text().slice(0, 1500)); } });
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ contentType: 'text/css', body: '' }));
  await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction(() => window.__padel && __padel.world && !(__padel.world.warm && __padel.world.warm.busy), null, { timeout: 60000 });
  console.log(await p.evaluate(() => { const g = __padel.world.r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }));
  for (const spot of places.split(',')) for (const level of levels.split(',')) {
    const [place, time] = spot.split('-'), line = [];
    await p.evaluate(async ([place, night, level, W, H]) => {
      const A = __padel, w = A.world; A.stop(); A.cfg.drill = 'double'; A.cfg.mode = 'pause'; A.setEye('back'); A.setView('play'); A.stop(); A.newRally(7 * 131); A.start(); for (let i = 0; i < 400 && A.S.st !== 'freezeA'; i++) A.step(1 / 120);
      A.stop(); w.setPlace(place, night); w.q = 1; w.size(W, H); if (w.gfx) w.gfx.use(Gfx.LEVELS[level] || Gfx.LEVELS.simple); if (w.ready) await w.ready(); w.size(W, H);
    }, [place, time === 'night', level, W, H]);
    for (const [name, v] of Object.entries(VIEWS)) {
      if (only && !only.split(',').includes(name)) continue;
      const r = await p.evaluate(([v, W, H]) => {
        const A = __padel, w = A.world, gl = w.r.getContext(), px = new Uint8Array(4), hide = w.spots.map(g => g.visible); A.setEye(v === 'pano' ? 'pano' : 'back'); A.draw(1 / 60);
        if (v !== 'pano' && v !== 'back') {
          let e = v; if (v === 'ball') { const q = w.ball.position; e = [[q.x + 0.35, q.y + 0.12, q.z + 0.6], [q.x, q.y, q.z], 40]; if (w.fine) { w.felt.near(0.7); w.ball.scale.setScalar(1); e[0] = [q.x + 0.12, q.y + 0.04, q.z + 0.2]; } } else if (typeof v === 'string') { const B = A.fig[v.split('_')[0]].g.m.skeleton.bones, q = new THREE.Vector3(), e1 = new THREE.Vector3(); for (const b of B) q.add(e1.setFromMatrixPosition(b.matrixWorld)); q.divideScalar(B.length); const s = q.z < 0 ? 1 : -1; e = [[q.x + (/2/.test(v) ? -1.9 : 0.9), 1.35, q.z + s * (/2/.test(v) ? 1.2 : 2.2)], [q.x, 0.92, q.z], 44]; for (const o of w.spots) o.visible = false; }
          w.wide = false; w.cam.fov = e[2]; w.cam.position.set(...e[0]); w.cam.up.set(0, 1, 0); w.cam.lookAt(...e[1]); w.cam.updateProjectionMatrix(); w.cam.updateMatrixWorld(true);
        }
        const t = []; for (let i = 0; i < 70; i++) { const a = performance.now(); w.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 9) t.push(performance.now() - a); } t.sort((a, b) => a - b);
        w.render(); const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(w.r.domElement, 0, 0, W, H); w.spots.forEach((g, i) => { g.visible = hide[i]; });
        return { ms: t[30], p95: t[57], calls: w.r.info.render.calls, err: gl.getError(), u: c.toDataURL('image/jpeg', 0.93) };
      }, [v, W, H]);
      line.push(`${name} ${r.ms.toFixed(1)} (${r.p95.toFixed(1)})`); if (r.err) { bad++; console.log('WebGL', name, r.err); }
      if (dir !== '-') fs.writeFileSync(path.join(dir, `${spot}-${level}-${name}.jpg`), Buffer.from(r.u.split(',')[1], 'base64'));
    }
    console.log(`${spot} ${level}, ms, median (95%): ${line.join(' | ')}`);
  }
  await b.close(); server.close(); process.exitCode = bad ? 1 : 0;
})();
