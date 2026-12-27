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
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-GB', reducedMotion: 'reduce' })).newPage();
  p.setDefaultTimeout(30000); p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text())); p.on('response', r => r.status() >= 400 && err.push(`${r.status()} ${r.url()}`));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ contentType: 'text/css', body: '' }));
  const step = async (name, f) => { const t = Date.now(), r = await f(); assert.deepEqual(err, [], name); console.log(`✔ ${br}: ${name}${r ? ', ' + r : ''} (${Date.now() - t} ms)`); };

  await step('opens in the browser language', async () => { await p.goto(url); await p.waitForFunction(() => window.__padel && __padel.S && __padel.world); assert.equal(await p.evaluate(() => I18n.lang), 'en'); });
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
  await step('draws every location by day and night', async () => {
    const r = await p.evaluate(() => { const W = __padel.world; return Places.LIST.flatMap(l => [false, true].map(n => { W.setPlace(l, n); W.render(); return W.suns.filter(s => s.visible).length; })); });
    assert.deepEqual(r, [1, 2, 1, 2, 1, 2, 1, 2]);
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
