// Быстрая проверка всего приложения для сборки: ошибка в любом шаге завершает её с кодом 1.
// node tests/browser/smoke.js [chromium|webkit]; папка сайта в SITE, программа WebKit в WK
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict'), pw = require('playwright');
const br = process.argv[2] || 'chromium', root = path.resolve(process.env.SITE || path.join(__dirname, '../..'));
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, a) => {
  const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html'));
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(a);
});

const err = [];
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${server.address().port}/`;
  const b = await pw[br].launch(br === 'chromium' ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : process.env.WK ? { executablePath: process.env.WK } : {});
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU', reducedMotion: 'reduce' })).newPage();
  p.setDefaultTimeout(30000); p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text())); p.on('response', r => r.status() >= 400 && err.push(`${r.status()} ${r.url()}`));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ contentType: 'text/css', body: '' }));
  const step = async (name, f) => { const t = Date.now(), r = await f(); assert.deepEqual(err, [], name); console.log(`✔ ${br}: ${name}${r ? ', ' + r : ''} (${Date.now() - t} ms)`); };

  await step('opens in English in a Russian browser', async () => { await p.goto(url); await p.waitForFunction(() => window.__padel && __padel.S && __padel.world); assert.equal(await p.evaluate(() => I18n.lang), 'en'); });
  await step('one click changes a setting', async () => {
    // выбор применяется при закрытии окна, но переключатель обязан ответить на первый же щелчок
    const pick = async (n, v) => { await p.click(`#settings input[name=${n}][value=${v}]`); assert.ok(await p.isChecked(`#settings input[name=${n}][value=${v}]`), `${n} ${v}`); };
    for (const level of ['hard', 'easy']) {
      await p.click('#gear'); assert.ok(await p.isVisible('#settings')); await pick('level', level); await pick('hand', 'right'); await p.click('#settings button.main');
      assert.ok(!await p.isVisible('#settings'));
      await p.waitForFunction(l => __padel.cfg.level === l && __padel.cfg.hand === 'right', level, { timeout: 3000 });      // браузер сообщает о закрытии окна чуть позже щелчка
    }
  });
  await step('plays every drill', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, o = []; A.stop(); A.setView('play'); A.stop();
      for (const d of Object.keys(Drills.DRILLS)) for (const mode of ['pause', 'slow']) {
        A.cfg.drill = d; A.cfg.mode = mode; W.render = () => {}; A.newRally(7); A.start();
        for (let i = 0; i < 4000 && A.S.st !== 'review'; i++) {
          const S = A.S, best = S.r.best || S.r.paBest;
          if (S.st === 'freezeA') { A.chooseSpot(0); A.choosePhase(S.r.best ? S.r.best.phase : 'pa'); } else if (S.st === 'freezeB') A.confirmShot();
          else if (mode === 'slow' && S.st === 'fly') { if (S.spot === null) A.chooseSpot(0); if (S.t > best.t - 0.05 && !S.committed) A.swing(); }
          A.step(1 / 60);
        }
        W.render = render; A.draw(1 / 60); o.push([d, mode, A.S.st, A.S.rev && A.S.rev.total]);
      }
      return o;
    });
    assert.equal(r.length, 10); for (const [d, m, st, total] of r) assert.ok(st === 'review' && total >= 0 && total <= 100, `${d} ${m}: ${st}, ${total}`); return `${r.length} rallies`;
  });
  await step('keeps the elbows down in every backhand', async () => {
    const r = await p.evaluate(() => {
      const bad = [], sc = new THREE.Scene(); let n = 0;
      for (const hs of [-1, 1]) for (const [shot, air] of [['lob', false], ['low', false], ['drive', false], ['deep', true]]) for (const y of air ? [0.6, 1.1, 1.5] : [0.35, 0.7, 1.1]) {
        const s = -hs, f = new Figures.Figure(sc, { shirt: '#fff', shorts: '#223', skin: '#dba', hair: '#432', racket: '#fff', trim: '#16a', hs }), path = Drills.makePath({ x: -0.8 * s, z: 7 }, { x: 0, z: 7.2 }, 0.36), th = path.end + 0.6, aim = { x: 0.1 * s, z: -1 };
        const tr = Motion.bake({ t0: -0.5, t1: th + 1.2, hs, pos: q => path.at(q), look: () => ({ x: 0, z: -7 }), base: { x: 0, z: -1 }, k: 0.55, splits: [0], hits: [{ t: th, s, aim, over: false, air }] }), sw = { t: th, contact: { x: 0.6 * s, y, z: 6.78 }, aim, s, air, fh: false, shot, open: shot === 'lob' ? 0.9 : 0.18, start: -9 };
        let top = -1, end = -1; for (let q = -0.3; q < th + 0.7; q += 1 / 120) { f.update(Motion.sample(tr, q), q, sw, sw.contact); if (q > th - 0.7) for (const k of ['L', 'R']) { const h = f.g[k + 'elbow'].position.y - f.g[k + 'sh'].position.y; top = Math.max(top, h); if (q > th + 0.4) end = Math.max(end, h); } }
        f.remove(); n++; if (top > 0.03 || end > -0.08) bad.push(`${hs < 0 ? 'left' : 'right'} ${shot} ${y} m: ${Math.round(top * 100)} cm, at the end ${Math.round(end * 100)} cm`);
      }
      return { bad, n };
    });
    assert.deepEqual(r.bad, [], 'an elbow is too high'); return `${r.n} swings`;
  });
  await step('keeps the arms outside the body in every backhand', async () => {
    const r = await p.evaluate(() => {
      const bad = [], sc = new THREE.Scene(); let n = 0, worst = 0, front = -1;
      // глубина точки в туловище и тазе, м: размеры те же, что у фигуры
      const depth = (q, g) => Math.max(...[['torso', 0.17, 0.155, 0.115, 0.16], ['hips', 0.16, 0.14, 0.12, 0]].map(([part, rx, ry, rz, half]) => {
        const d = q.clone().sub(g[part].position).applyQuaternion(g[part].quaternion.clone().invert()); d.y -= Math.max(-half, Math.min(half, d.y));
        return (1 - Math.hypot(d.x / rx, d.y / ry, d.z / rz)) * rz;
      }));
      for (const hs of [-1, 1]) for (const [shot, open] of [['lob', 0.9], ['low', 0.18], ['drive', 0.18], ['deep', 0.18]]) for (const y of shot === 'deep' ? [0.6, 1.1, 1.5] : [0.2, 0.35, 0.5, 0.75, 1]) {
        const air = shot === 'deep', s = -hs, f = new Figures.Figure(sc, { shirt: '#fff', shorts: '#223', skin: '#dba', hair: '#432', racket: '#fff', trim: '#16a', hs }), path = Drills.makePath({ x: -0.8 * s, z: 7 }, { x: 0, z: 7.2 }, 0.36), th = path.end + 0.6, contact = { x: 0.6 * s, y, z: 6.78 }, aim = { x: 0.1 * s, z: -1 };
        const tr = Motion.bake({ t0: -0.5, t1: th + 1.2, hs, pos: q => path.at(q), look: () => ({ x: 0, z: -7 }), base: { x: 0, z: -1 }, k: 0.55, splits: [0], hits: [{ t: th, s, aim, over: false, air }] }), sw = { t: th, contact, aim, s, air, fh: false, open, shot, start: -9 };
        let deep = 0, ahead = -1;
        for (let q = -0.3; q < th + 0.85; q += 1 / 120) {
          f.update(Motion.sample(tr, q), q, sw, contact); const g = f.g;
          for (const k of ['L', 'R']) for (let i = 0; i <= 8; i++) deep = Math.max(deep, depth(g[k + 'elbow'].position.clone().lerp(g[k + 'hand'].position, i / 8), g));
          // вперёд — это куда смотрит грудь: пока ракетка идёт к мячу, свободный локоть не должен выходить перед ней, даже если корпус наклонён
          const free = hs < 0 ? 'R' : 'L'; if (!air && q > th - 0.2 && q < th - 0.07) ahead = Math.max(ahead, g[free + 'elbow'].position.clone().sub(g[free + 'sh'].position).applyQuaternion(g.torso.quaternion.clone().invert()).z);
        }
        f.remove(); n++; worst = Math.max(worst, deep); front = Math.max(front, ahead);
        if (deep > 0.025 || ahead > 0.03) bad.push(`${hs < 0 ? 'left' : 'right'} ${shot} ${y}: ${Math.round(deep * 100)} cm inside, free elbow ${Math.round(ahead * 100)} cm ahead`);
      }
      return { bad, n, worst, front };
    });
    assert.deepEqual(r.bad, [], 'an arm is inside the body, or the free elbow is too far forward'); return `${r.n} swings, ${Math.round(r.worst * 1000)} mm inside, elbow ${Math.round(r.front * 100)} cm ahead`;
  });
  await step('keeps the elbows down on the run', async () => {
    const r = await p.evaluate(() => {
      const bad = [], sc = new THREE.Scene(); let n = 0;
      for (const hs of [-1, 1]) for (const [name, x0, z0, x1, z1] of [['short right', 0, 7, 2, 7], ['short left', 0, 7, -2, 7], ['long right', -2, 7, 2, 7], ['long left', 2, 7, -2, 7], ['back', 1, 3.5, 1.4, 7], ['forward', 1, 7, 1.4, 4]]) for (const fh of [false, true]) {
        const s = fh ? hs : -hs, f = new Figures.Figure(sc, { shirt: '#fff', shorts: '#223', skin: '#dba', hair: '#432', racket: '#fff', trim: '#16a', hs }), path = Drills.makePath({ x: x0, z: z0 }, { x: x1, z: z1 }, 0.36), th = path.end + 0.55, aim = { x: 0.1 * s, z: -1 };
        const tr = Motion.bake({ t0: -0.5, t1: th + 1.2, hs, pos: q => path.at(q), look: () => ({ x: 0, z: -7 }), base: { x: 0, z: -1 }, k: 0.55, splits: [0], hits: [{ t: th, s, aim, over: false, air: false }] }), sw = { t: th, contact: { x: x1 + 0.6 * s, y: 0.75, z: z1 - 0.42 }, aim, s, air: false, fh, open: 0.18, start: -9 };
        // свободная рука до самого удара, рука с ракеткой до начала замаха
        let free = -1, own = -1; for (let q = -0.3; q < th; q += 1 / 120) { f.update(Motion.sample(tr, q), q, sw, sw.contact); const h = k => f.g[k + 'elbow'].position.y - f.g[k + 'sh'].position.y, [a, b] = hs < 0 ? ['L', 'R'] : ['R', 'L']; free = Math.max(free, h(b)); if (q < th - 0.95) own = Math.max(own, h(a)); }
        f.remove(); n++; if (free > -0.05 || own > -0.08) bad.push(`${hs < 0 ? 'left' : 'right'} ${name} ${fh ? 'forehand' : 'backhand'}: free ${Math.round(free * 100)} cm, racket ${Math.round(own * 100)} cm`);
      }
      return { bad, n };
    });
    assert.deepEqual(r.bad, [], 'an elbow is too high'); return `${r.n} runs`;
  });
  await step('keeps every hand in front of its elbow', async () => {
    const r = await p.evaluate(() => {
      const bad = [], sc = new THREE.Scene(); let n = 0, least = 9;
      const SHOTS = [['backhand lob', 'lob', 0, 0.5], ['backhand low', 'low', 0, 0.3], ['backhand drive', 'drive', 0, 0.8], ['backhand volley', 'deep', 0, 1.1, 1], ['forehand lob', 'lob', 1, 0.5], ['forehand low', 'low', 1, 0.3], ['forehand drive', 'drive', 1, 0.8], ['forehand volley', 'deep', 1, 1.1, 1], ['overhead', 'bandeja', 1, 2.2, 1]];
      for (const hs of [-1, 1]) for (const [name, shot, fh, y, air] of SHOTS) for (const [x0, z0] of [[-0.8, 7], [-3.5, 7], [2.5, 6], [0.3, 4]]) {
        const s = fh ? hs : -hs, over = y > 1.65, f = new Figures.Figure(sc, { shirt: '#fff', shorts: '#223', skin: '#dba', hair: '#432', racket: '#fff', trim: '#16a', hs }), path = Drills.makePath({ x: x0 * s, z: z0 }, { x: 0, z: 7.2 }, 0.36), th = path.end + 0.75, contact = { x: (over ? 0.25 : 0.6) * s, y, z: over ? 6.95 : 6.78 }, aim = { x: 0.1 * s, z: -1 };
        const tr = Motion.bake({ t0: -0.5, t1: th + 1.3, hs, pos: q => path.at(q), look: () => ({ x: 0, z: -7 }), base: { x: 0, z: -1 }, k: 0.55, splits: [0], hits: [{ t: th, s, aim, over, air: !!air }] }), sw = { t: th, contact, aim, s, air: !!air, over, fh: !!fh, open: shot === 'lob' ? 0.9 : 0.18, shot, start: -9 };
        let worst = 9, when = 0, arm = '';
        for (let q = -0.3; q < th + 0.9; q += 1 / 120) {
          f.update(Motion.sample(tr, q), q, sw, contact); const g = f.g, d = new THREE.Vector3(0, 0, 1).applyQuaternion(g.torso.quaternion).setY(0).normalize();      // вперёд — куда смотрит грудь
          for (const k of ['L', 'R']) { const lead = g[k + 'hand'].position.clone().sub(g[k + 'elbow'].position).dot(d); if (lead < worst) { worst = lead; when = q - th; arm = (k === 'L') === (hs < 0) ? 'racket' : 'free'; } }
        }
        f.remove(); n++; least = Math.min(least, worst); if (worst < -0.01) bad.push(`${hs < 0 ? 'left' : 'right'} ${name} from ${x0} ${z0}: ${arm} elbow ${Math.round(-worst * 100)} cm in front of the hand at ${when.toFixed(2)}`);
      }
      return { bad, n, least };
    });
    assert.deepEqual(r.bad, [], 'an elbow is in front of its hand'); return `${r.n} strokes, smallest lead ${Math.round(r.least * 1000)} mm`;
  });
  await step('draws every location by day and night', async () => {
    const r = await p.evaluate(() => { const W = __padel.world; return Places.LIST.flatMap(l => [false, true].map(n => { W.setPlace(l, n); W.render(); return W.suns.filter(s => s.visible).length; })); });
    assert.deepEqual(r, [1, 2, 1, 2, 1, 2, 1, 2]);
  });
  await step('keeps the ground level at the court edge and hides the floodlights from above', async () => {
    const r = await p.evaluate(() => {
      const W = __padel.world, ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), y = W.cam.position.y; let low = 0; const seen = [];
      for (const l of Places.LIST) {
        W.setPlace(l, true); W.around.updateMatrixWorld(true); const g = []; W.around.traverse(o => { if (o.isMesh && o.visible && o.receiveShadow) g.push(o); });
        for (let i = 0; i <= 40; i++) for (const [a, b] of [[5.36, -10.36 + i * 0.518], [-5.36, -10.36 + i * 0.518], [-5.36 + i * 0.268, 10.36], [-5.36 + i * 0.268, -10.36]]) { ray.set(new THREE.Vector3(a, 1, b), down); const h = ray.intersectObjects(g)[0]; low = Math.min(low, h ? h.point.y : -9); }
        for (const h of [13.5, 1.7]) { W.cam.position.y = h; W.render(); seen.push(W.mast.visible && W.placed.flood.every(o => o.visible)); }
      }
      W.cam.position.y = y; return { low, seen };
    });
    assert.ok(r.low > -0.04, `the ground goes down to ${r.low}`); assert.deepEqual(r.seen, [false, true, false, true, false, true, false, true]);
  });
  for (const lang of ['ru', 'es', 'en']) await step(`shows all theory in ${lang}`, async () => {
    await p.click('#lang'); await p.click(`#langs [lang=${lang}]`);
    const r = await p.evaluate(() => {
      const A = __padel, T = A.theory; let n = 0; I18n.missing.clear(); A.setView('home'); A.setView('theory');
      for (const t of Topics.TOPICS) {
        document.querySelector(`#topics [data-topic=${t.id}]`).click(); t.scene.steps.forEach((s, i) => document.querySelector(`[data-step="${i}"]`).click()); document.querySelector('[data-quiz]').click();
        for (let i = 0; i < 40 && T.state.quiz.q; i++) { document.querySelector(`[data-a="${i % 2}"]`).click(); document.querySelector('[data-next]').click(); n++; }
      }
      return { lang: I18n.lang, missing: [...I18n.missing], topics: Topics.TOPICS.length, n };
    });
    assert.equal(r.lang, lang); assert.deepEqual(r.missing, []); assert.ok(r.topics === 11 && r.n >= 51, JSON.stringify(r)); return `${r.n} answers`;
  });
  await b.close();
})().catch(e => { console.error(`✖ ${br}:`, e.message, ...err); process.exitCode = 1; }).finally(() => { server.close(); setTimeout(() => process.exit(), 500).unref(); });
