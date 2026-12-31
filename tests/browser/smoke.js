// A quick test of the full app for the pipeline: an error in any step ends it with code 1.
// node tests/browser/smoke.js [chromium|webkit]; the site folder is in SITE, the WebKit program is in WK; ONLY=words does only the steps with these words in their name (a regular expression)
// The steps are divided between JOBS browsers that operate at the same time. PART=2/4 does the second of four parts, for a pipeline with four computers.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict'), pw = require('playwright'), os = require('os'), { spawn } = require('child_process');
const br = process.argv[2] || 'chromium', root = path.resolve(process.env.SITE || path.join(__dirname, '../..'));
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, a) => {
  const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html'));
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(a);
});

// The slow steps and their time in seconds on a computer of GitHub. The other steps take approximately 1 second. The numbers only divide the work, so they do not have to be exact.
const COST = [[/^shows the tour/, 45], [/^changes the surroundings/, 35], [/^turns the physical light/, 25], [/^shows the detailed court/, 25], [/^keeps the ground/, 25], [/^shows the felt/, 16], [/^prepares another time/, 16], [/^(draws every location|plays every drill)/, 14], [/^(shapes|puts) the/, 9], [/^without pauses/, 6], [/^steps back for the balls/, 6], [/^plays long rallies/, 6], [/^shows the court beside/, 14], [/^shows all choices in the panel/, 13], [/^keeps the edge of the picture/, 7], [/^keeps the card of the tour/, 3], [/^gives a shared ball/, 3], [/^(shows real players|keeps the last of two)/, 5], [/^adds the echo/, 4], [/^(holds the racket|shows all theory)/, 3]];
const cost = name => (COST.find(([r]) => r.test(name)) || [0, 1])[1];
// A step that never ends must show its name, not use the full time of the job (10 minutes). The slowest computers need three times the time in COST, so the limit has a margin.
const limit = name => 120 + 4 * cost(name);
// The longest step goes first, always to the part with the least work. Each process calculates the same result, so each step is in exactly one part.
const divide = (names, n) => { const parts = Array.from({ length: n }, () => ({ sum: 0, names: [] })); for (const name of [...names].sort((a, b) => cost(b) - cost(a))) { const q = parts.reduce((a, b) => b.sum < a.sum ? b : a); q.sum += cost(name); q.names.push(name); } return parts.map(q => q.names); };

const [part, parts] = (process.env.PART || '1/1').split('/').map(Number), jobs = +process.env.JOBS || (process.env.ONLY ? 1 : Math.max(1, Math.min(4, Math.floor(os.cpus().length / 4))));
assert.ok(Number.isInteger(part) && Number.isInteger(parts) && part >= 1 && part <= parts, 'PART must be a number and a quantity, such as 2/4'); assert.ok(Number.isInteger(jobs) && jobs >= 1, 'JOBS must be a quantity');
if (jobs > 1) {
  // The first parts have the slowest steps, so each computer gets one of them and one of the last parts.
  const t = Date.now(), run = k => new Promise(ok => { spawn(process.execPath, [__filename, br], { stdio: 'inherit', env: { ...process.env, JOBS: '1', PART: `${part + k * parts}/${parts * jobs}` } }).on('error', e => { console.error(e.message); ok(1); }).on('exit', c => ok(c === 0 ? 0 : 1)); });
  Promise.all(Array.from({ length: jobs }, (_, k) => run(k))).then(r => { const bad = r.filter(Boolean).length; console.log(`${bad ? '✖' : '✔'} ${br}: ${jobs} browsers${bad ? `, ${bad} failed` : ''} (${Date.now() - t} ms)`); process.exitCode = bad ? 1 : 0; });
} else {
const err = [], steps = [];
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${server.address().port}/`;
  const b = await pw[br].launch(br === 'chromium' ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : process.env.WK ? { executablePath: process.env.WK } : {});
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU', reducedMotion: 'reduce' })).newPage();
  p.setDefaultTimeout(30000); p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text())); p.on('response', r => r.status() >= 400 && err.push(`${r.status()} ${r.url()}`));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ contentType: 'text/css', body: '' }));
  const only = new RegExp(process.env.ONLY || ''), step = (name, f) => { assert.ok(!steps.some(s => s.name === name), 'two steps have the name: ' + name); steps.push({ name, f }); };
  const go = async ({ name, f }) => { const t = Date.now(), max = limit(name); let clock; const late = new Promise((_, no) => { clock = setTimeout(() => no(new Error(`the step did not end in ${max} s`)), max * 1000); }), r = await Promise.race([f(), late]).catch(e => { e.message = `${name}: ${e.message}`; throw e; }).finally(() => clearTimeout(clock)); assert.deepEqual(err, [], name); console.log(`✔ ${br}: ${name}${r ? ', ' + r : ''} (${Date.now() - t} ms)`); };

  // WebKit changes a media query that already exists only when it draws the next frame. The app has such a query, so wait for one that is equally old.
  const motion = async v => { await p.evaluate(() => { window.__calm = window.__calm || matchMedia('(prefers-reduced-motion: reduce)'); }); await p.emulateMedia({ reducedMotion: v }); await p.waitForFunction(on => window.__calm.matches === on, v === 'reduce'); };
  /* A page for the calculation of sound. Chromium sometimes never completes startRendering(), if it starts before the HRTF tables are loaded (docs/audio.md, "Calibration that stops").
     So __sound waits first, as the app does, and calculates again if there is no result. make: builds the sound in a new context and returns the context. */
  const quiet = async () => {
    const q = await p.context().newPage(); q.on('pageerror', e => err.push(e.message)); await q.goto(url); await q.waitForFunction(() => window.__padel && __padel.world && __padel.S);
    await q.evaluate(() => { const wait = ms => new Promise(f => setTimeout(f, ms)); window.__sound = async make => { for (let i = 0; i < 3; i++) { const c = await make(); await wait(120); const a = await Promise.race([c.startRendering(), wait(10000)]); if (a) return a; } throw new Error('the browser did not complete the calculation of the sound three times'); }; }); return q;
  };

  await step('opens in English in a Russian browser', async () => { await p.goto(url); await p.waitForFunction(() => window.__padel && __padel.S && __padel.world && !(__padel.world.warm && __padel.world.warm.busy)); assert.equal(await p.evaluate(() => I18n.lang), 'en'); });
  await step('one click changes a setting', async () => {
    // the choice applies when the window closes, but the switch must respond to the first click
    const pick = async (n, v) => { await p.click(`#settings input[name=${n}][value=${v}]`); assert.ok(await p.isChecked(`#settings input[name=${n}][value=${v}]`), `${n} ${v}`); };
    for (const level of ['hard', 'easy']) {
      await p.click('#gear'); assert.ok(await p.isVisible('#settings')); await pick('level', level); await pick('hand', 'right'); await p.click('#settings button.main');
      assert.ok(!await p.isVisible('#settings'));
      await p.waitForFunction(l => __padel.cfg.level === l && __padel.cfg.hand === 'right', level, { timeout: 3000 });      // the browser reports the closed window slightly later than the click
    }
  });
  await step('changes the volume and loads every recording', async () => {
    await p.click('#gear'); await p.click('#vol-more summary'); await p.focus('#vol-ball'); for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowLeft'); assert.equal(await p.inputValue('#vol-ball'), '80');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('padel.v1')).vol.ball), 80); await p.evaluate(() => Sound.boot()); await p.waitForFunction(() => Sound.ready().length >= 12);
    await p.click('#set-sound'); assert.ok(!await p.isVisible('#vol-more')); assert.equal(await p.evaluate(() => __padel.cfg.sound), false); await p.click('#set-sound'); await p.click('#settings button.main'); await p.waitForFunction(() => !document.querySelector('#settings').open);
    return p.evaluate(() => 'audio ' + Sound.stats().state);
  });
  await step('puts the files of one version on the page after a deployment, also if the cache has old ones', async () => {
    // A small site with two versions. The server permits a cache of ten minutes, as GitHub Pages does. The page tells which versions met in its last script.
    const Site = require('../../tools/site.js'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-')), make = v => {
      const d = path.join(dir, v), put = (f, s) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s); };
      put('index.html', `<!DOCTYPE html><link rel="icon" href="data:,"><link rel="stylesheet" href="css/app.css"><script src="js/a.js"></script><script src="js/main.js"></script>`); put('css/app.css', `:root { --own: ${v}; }`); put('js/a.js', `self.A = '${v}';`);
      put('js/main.js', `self.ran = [getComputedStyle(document.documentElement).getPropertyValue('--own').trim(), self.A, '${v}'].join(); sessionStorage.runs = (sessionStorage.runs || '') + self.ran + ' ';`); Site.build(d, d + '-site'); return new Map(Site.list(d + '-site').map(f => ['/' + f, fs.readFileSync(path.join(d + '-site', f))]));
    }, old = make('old'), now = make('new'); let from = () => old, loads = 0;
    const s = http.createServer((q, a) => { const f = q.url.split('?')[0].replace(/^\/$/, '/index.html'), text = from(f).get(f); if (f === '/index.html') loads++; a.writeHead(text ? 200 : 404, text ? { 'content-type': TYPE[path.extname(f)], 'cache-control': 'max-age=600' } : {}); a.end(text); });
    await new Promise(r => s.listen(0, '127.0.0.1', r)); const at = `http://127.0.0.1:${s.address().port}/`, out = [];
    // The context has no route, because a route stops the cache of the browser.
    const visit = async (files, first) => {
      const c = await b.newContext(), q = await c.newPage(); if (first) { from = () => old; await q.goto(at); assert.equal(await q.evaluate(() => self.ran), 'old,old,old'); await q.evaluate(() => sessionStorage.clear()); }
      from = files; loads = 0; const t = await c.newPage(); await t.goto(at).catch(() => {}); await t.waitForTimeout(700); await t.waitForFunction(() => self.ran && document.readyState === 'complete'); const r = { ran: await t.evaluate(() => sessionStorage.runs.trim()), loads }; await c.close(); return r;
    };
    try {
      assert.equal((await visit(() => now)).ran, 'new,new,new'); out.push('a new visitor');
      // The page is still in the cache, but the server has only the new files.
      const kept = await visit(() => now, true); assert.match(kept.ran, /^(old,old,old|new,new,new)$/, 'an old page in the cache: ' + kept.ran); out.push('a page in the cache');
      for (const file of ['/js/a.js', '/js/main.js', '/css/app.css']) { let n = 0; const r = await visit(f => f === file && !n++ ? old : now); assert.ok(r.ran === 'new,new,new' && r.loads > 1 && r.loads <= 3, `one old ${file}: ${JSON.stringify(r)}`); out.push(file); }
      { let n = 0; const r = await visit(f => f === '/index.html' && !n++ ? old : now); assert.ok(r.ran === 'new,new,new' && r.loads > 1 && r.loads <= 3, `an old page with new files: ${JSON.stringify(r)}`); out.push('an old page with new files'); }
      // The file is absent during the whole first load, because WebKit asks again for a script that its early loader did not get.
      { const r = await visit(f => f === '/js/a.js' && loads < 2 ? new Map() : now); assert.ok(r.ran === 'new,new,new' && r.loads > 1 && r.loads <= 3, `a script that does not load: ${JSON.stringify(r)}`); out.push('a lost script'); }
      // The mix does not go away: the page loads again one time only, and then it starts.
      const r = await visit(f => f === '/js/a.js' ? old : now); assert.equal(r.ran, 'new,old,new'); assert.ok(r.loads <= 3, `${r.loads} loads`);
    } finally { s.close(); s.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); }
    return out.join(', ');
  });
  await step('shapes the rendered sound from the physics', async () => {
    const q = await quiet();
    const r = await q.evaluate(async () => {
      // the same recording under different contact conditions: level, dB, below 700 Hz and above 2.5 kHz
      const render = async e => {
        const a = (await window.__sound(async () => {
          const c = new OfflineAudioContext(2, 22050, 44100); Sound.boot(c); Sound.volumes({ room: 0 }); while (Sound.ready().length < 5 || !Sound.tuned()) await new Promise(f => setTimeout(f, 10));
          Sound.play(e.kind, { event: { seed: 5, nth: 1, id: 'x', slip: 0, ...e }, take: 0, dist: 1, turn: 0, at: 0.02 }); return c;
        })).getChannelData(0);
        const band = F => 10 * Math.log10(F.reduce((s, f) => { let A = 0, B = 0; const w = 2 * Math.PI * f / 44100; for (let i = 800; i < 6000; i++) { A += a[i] * Math.cos(w * i); B += a[i] * Math.sin(w * i); } return s + A * A + B * B; }, 1e-9)); return { low: band([160, 220, 300, 400, 520, 640]), high: band([2600, 3000, 3500, 4000, 4600, 5200]) };
      };
      const hit = (vn, q) => render({ kind: 'hit', vn, q }), mesh = z => render({ kind: 'mesh', vn: 12, vt: 0, x: 5, y: 1.5, z }), glass = x => render({ kind: 'glass', vn: 6, vt: 0, x, y: 1.3, z: 10 });
      return { soft: await hit(7, 1), hard: await hit(24, 1), clean: await hit(15, 1), off: await hit(15, 0.1), wire: await mesh(1), post: await mesh(2), middle: await glass(0), edge: await glass(0.97) };
    }); await q.close(); const tilt = k => r[k].high - r[k].low;
    assert.ok(r.hard.low - r.soft.low > 9 && tilt('hard') - tilt('soft') > 5, 'a hard hit is louder and brighter'); assert.ok(tilt('clean') - tilt('off') > 4, 'an off-center hit is duller'); assert.ok(tilt('wire') - tilt('post') > 4, 'a post is heavier than the wire'); assert.ok(r.middle.low - r.edge.low > 2.5, 'the middle of the glass has more low sound');
    return `hard/soft ${(r.hard.low - r.soft.low).toFixed(0)} dB`;
  });
  await step('puts the sound where the ball is', async () => {
    const q = await quiet();
    const r = await q.evaluate(async () => {
      const A = __padel, go = async (out, pos, head) => {
        const a = await window.__sound(async () => {
          const c = new OfflineAudioContext(2, 22050, 44100); Sound.out(out); Sound.boot(c); Sound.volumes({ room: 0 }); while (Sound.ready().length < 5 || !Sound.tuned()) await new Promise(f => setTimeout(f, 10)); if (head) Sound.listen(head);
          Sound.play('hit', { pos, take: 3, power: 0.7, at: 0.05 }); return c;
        }), e = k => 10 * Math.log10(a.getChannelData(k).reduce((s, v) => s + v * v, 1e-12)), x = a.getChannelData(0); let hi = 0, lo = 0; for (let i = 1; i < x.length; i++) { hi += (x[i] - x[i - 1]) ** 2; lo += x[i] ** 2; }
        const m = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0); return { l: e(0), r: e(1), tilt: 10 * Math.log10(hi / lo), at: x.findIndex(v => Math.abs(v) > m * 0.2) / 44.1 };
      }, o = {};
      for (const m of ['phones', 'speakers']) o[m] = { left: await go(m, { x: -3, y: 0, z: 0 }), right: await go(m, { x: 3, y: 0, z: 0 }), front: await go(m, { x: 0, y: 0, z: -3 }), back: await go(m, { x: 0, y: 0, z: 3 }), far: await go(m, { x: 0, y: 0, z: -14 }) };
      // the real camera of the game: an opponent on the left of the screen is heard on the left
      A.stop(); A.setView('play'); A.stop(); A.newRally(7); A.draw(1 / 60); const h = A.listener(0), v = new THREE.Vector3(-4, 1, -7).applyMatrix4(A.world.cam.matrixWorldInverse); o.game = await go('phones', { x: -4, y: 1, z: -7 }, h); o.screen = v.x; return o;
    }); await q.close();
    for (const m of ['phones', 'speakers']) { const x = r[m]; assert.ok(x.left.l - x.left.r > 4 && x.right.r - x.right.l > 4, m + ': left and right'); assert.ok(Math.abs(x.front.l - x.front.r) < 1, m + ': front is in the center'); assert.ok(Math.abs(x.front.tilt - x.back.tilt) > 0.8, `${m}: front and rear are different, ${x.front.tilt} ${x.back.tilt}`); assert.ok(x.front.l - x.far.l > 5, m + ': distance'); assert.ok(Math.abs(x.far.at - x.front.at - 11 / 0.343) < 3, m + ': time of travel ' + (x.far.at - x.front.at)); }
    assert.ok(Math.abs(r.phones.front.l - r.speakers.front.l) < 2.5, 'the two modes have the same volume'); assert.ok(r.screen < 0 && r.game.l - r.game.r > 2, 'the picture and the sound agree');
    return `left/right ${(r.phones.left.l - r.phones.left.r).toFixed(0)} dB, far ${(r.phones.far.l - r.phones.front.l).toFixed(0)} dB`;
  });
  await step('adds the echo of the glass walls', async () => {
    const q = await quiet();
    const r = await q.evaluate(async () => {
      const head = SoundSpace.head([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], { x: -2, y: 1.64, z: 7 }), go = async (pos, room) => {
        const a = await window.__sound(async () => {
          const c = new OfflineAudioContext(2, 44100, 44100); Sound.out('phones'); Sound.boot(c); Sound.volumes({ room }); while (Sound.ready().length < 5 || !Sound.tuned()) await new Promise(f => setTimeout(f, 10)); Sound.listen(head); Sound.log.length = 0; Sound.play('hit', { pos, walls: true, take: 3, power: 0.7, at: 0.05 }); return c;
        });
        return { x: [a.getChannelData(0), a.getChannelData(1)], n: Sound.log.filter(e => e.echo).length };
      }, sum = x => x.reduce((s, c) => s + c.reduce((t, v) => t + v * v, 0), 0), o = {};
      for (const [k, pos] of [['own', { x: -1.5, y: 1, z: 6.4 }], ['foe', { x: 2, y: 1, z: -7 }], ['high', { x: 2, y: 6, z: -7 }]]) { const dry = await go(pos, 0), wet = await go(pos, 100); let end = 0; wet.x[0].forEach((v, i) => { if (Math.abs(v) > 1e-4) end = i; }); o[k] = { more: 10 * Math.log10(sum(wet.x) / sum(dry.x)), n: wet.n, end: end / 44100 }; } return o;
    }); await q.close();
    assert.ok(r.foe.n >= 2 && r.foe.more > 2 && r.foe.more < 6.5, `the court returns sound of a far hit: ${r.foe.n}, ${r.foe.more}`); assert.ok(r.own.more < 1.5, 'your own hit stays clear: ' + r.own.more); assert.ok(r.high.n < r.foe.n, 'no echo from the air above the glass'); assert.ok(r.foe.end < 0.7, 'the echo is short: ' + r.foe.end);
    return `far hit +${r.foe.more.toFixed(1)} dB, own hit +${r.own.more.toFixed(1)} dB`;
  });
  await step('shows the court beside the decision on a phone in landscape', async () => {
    const old = p.viewportSize(), sum = { n: 0, spots: 0, seen: 0, labels: 0 }, tracks = [], bad = [];
    await p.evaluate(() => { __padel.setView('play'); __padel.stop(); }); const fits = h => p.waitForFunction(h => __padel.world.box && __padel.world.box[1] === h, h);
    for (const [width, height] of [[667, 331], [844, 390], [932, 430]]) {
      await p.setViewportSize({ width, height }); await fits(height);
      const r = await p.evaluate(() => {
        const A = __padel, W = A.world, render = W.render, lang = I18n.lang, was = { mode: A.cfg.mode, drill: A.cfg.drill }, o = { n: 0, spots: 0, seen: 0, labels: 0, tracks: [], bad: [] }, $ = q => document.querySelector(q), box = e => e.getBoundingClientRect(); $('#dock').style.animation = 'none'; A.stop(); A.setView('play'); A.stop(); W.render = () => {};
        const hit = (a, b) => a.width && b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const look = name => {
          for (let i = 0; i < 40; i++) A.draw(1 / 60); const dock = $('#dock'), d = box(dock), chip = $('#ball'), say = t => o.bad.push(`${innerWidth} ${I18n.lang} ${name}: ${t}`); o.n++;
          if (!d.width) return say('no panel'); if (d.top < 0 || d.bottom > innerHeight || dock.scrollHeight > dock.clientHeight + 1) say(`the panel is too high, ${dock.scrollHeight}`); if (d.width > innerWidth * 0.37) say('the panel is too wide');
          for (const q of ['#mapbox', '#hud', '#rail']) if (hit(d, box($(q)))) say('the panel covers ' + q); if (box($('#mapbox')).bottom > innerHeight) say('the map is cut'); if (!chip.hidden) for (const q of ['#dock', '#mapbox', '#hud']) if (hit(box(chip), box($(q)))) say('the speed covers ' + q);
          for (const e of dock.querySelectorAll('button')) if (box(e).height < 40 || e.scrollWidth > e.clientWidth + 1) say(`button "${e.textContent.trim()}" ${Math.round(box(e).height)} px`);
        };
        const run = end => { for (let i = 0; i < 4000 && !end.test(A.S.st); i++) { A.step(1 / 60); A.draw(1 / 60); } };
        for (const l of ['ru', 'en', 'es']) { document.querySelector(`#langs [lang=${l}]`).click();
          for (const d of Object.keys(Drills.DRILLS)) {
            A.cfg.drill = d; A.cfg.mode = 'pause'; A.newRally(7919); A.start(); run(/freeze|review/); if (A.S.st !== 'freezeA') { o.bad.push(d + ': no pause'); continue; } look(d + ' place');
            if (l === 'en') for (const q of A.S.spots) { const v = W.project(new THREE.Vector3(q.x, 0.05, q.z)), x = v && box($('#stage')).left + (v.x + 1) / 2 * W.box[0], y = v && (1 - v.y) / 2 * W.box[1], e = v && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && document.elementFromPoint(x, y); o.spots++; if (e && e.id === 'view') o.seen++; }
            A.chooseSpot(0); look(d + ' moment'); A.choosePhase(A.S.r.best ? A.S.r.best.phase : 'pa'); run(/freezeB|review/); if (A.S.st === 'freezeB') { look(d + ' shot'); A.toAim(); if (A.S.aiming) look(d + ' target'); }
            A.cfg.mode = 'slow'; A.newRally(7919); A.start(); run(/fly|review/); look(d + ' live');
            // The label must find a free place for each position of the ball, also with a wide font. The long rally has the largest score.
            if (d === 'back' || d === 'long') { const project = W.project, chip = $('#ball'), wide = [chip, $('#hud')]; for (const e of wide) e.style.letterSpacing = '.09em'; chip.dataset.k = ''; chip.innerHTML = ''; A.S.walls = null; let taken = '';
            for (let x = -0.98; x < 1; x += 0.196) for (let y = -0.98; y < 1; y += 0.196) { W.project = () => ({ x, y }); A.draw(0); if (!chip.hidden) { o.labels++; for (const q of ['#dock', '#mapbox', '#hud']) if (hit(box(chip), box($(q)))) taken = `the speed covers ${q} with the ball at ${x.toFixed(2)}, ${y.toFixed(2)}`; } }
            W.project = project; for (const e of wide) e.style.letterSpacing = ''; chip.dataset.k = ''; chip.innerHTML = ''; A.S.walls = null; if (taken) o.bad.push(`${innerWidth} ${l} ${d}: ${taken}`); }
            // The line of the review: the contacts have names where there is space, and the names do not touch. One language is sufficient, because the names have almost the same length.
            if (l !== 'ru') continue; for (let i = 0; i < 9000 && A.S.st !== 'review'; i++) A.step(1 / 60); if (A.S.st !== 'review') { o.bad.push(d + ': no review'); continue; }
            const track = box($('#time .track')), names = [...document.querySelectorAll('#time .track span')], full = names.filter(e => e.textContent.trim()).map(box); if (box($('#time')).right > box($('#sheet')).left) o.bad.push(`${innerWidth} ${l} ${d}: the review covers the line`);
            o.tracks.push([innerWidth, l, d, Math.round(track.width), names.length, full.length]); if (names.length > 3 && full.length < 2) o.bad.push(`${innerWidth} ${l} ${d}: the line has only ${full.length} name`); for (let i = 1; i < full.length; i++) if (full[i].left < full[i - 1].right) o.bad.push(`${innerWidth} ${l} ${d}: two names of the line touch`);
          } }
        document.querySelector(`#langs [lang=${lang}]`).click(); $('#dock').style.animation = ''; Object.assign(A.cfg, was); W.render = render; A.newRally(7); return o;
      });
      sum.n += r.n; sum.spots += r.spots; sum.seen += r.seen; sum.labels += r.labels; tracks.push(...r.tracks); bad.push(...r.bad);
    }
    await p.setViewportSize(old); await fits(old.height); if (process.env.SHOW) console.log(JSON.stringify(tracks)); assert.deepEqual(bad, []); assert.ok(sum.labels > 1000, 'the label was visible: ' + sum.labels);
    assert.ok(sum.seen > sum.spots * 0.25, `${sum.seen} of ${sum.spots} places are in the free part of the picture`);      // the other places are beside the player or behind, and the map shows them
    return `${sum.n} panels, ${sum.seen} of ${sum.spots} places`;
  });
  await step('shows all choices in the panel and their text in the buttons in a narrow window', async () => {
    const old = p.viewportSize(), bad = []; let n = 0; await p.evaluate(() => { __padel.setView('play'); __padel.stop(); }); const fits = h => p.waitForFunction(h => innerHeight === h && __padel.world.box && Math.abs(__padel.world.box[1] - document.querySelector('#stage').getBoundingClientRect().height) < 1, h);
    // The first two sizes are the limits of the layout for narrow windows. In the other two, only the question and the five moments of the drill for pairs are too wide.
    for (const [width, height] of [[861, 501], [1180, 760], [1200, 700], [1280, 720]]) {
      await p.setViewportSize({ width, height }); await fits(height);
      const r = await p.evaluate(() => {
        const A = __padel, W = A.world, render = W.render, lang = I18n.lang, was = { mode: A.cfg.mode, drill: A.cfg.drill, side: A.cfg.side }, o = { n: 0, bad: [] }, $ = q => document.querySelector(q), box = e => e.getBoundingClientRect(); $('#dock').style.animation = 'none'; A.stop(); W.render = () => {};
        const hit = (a, b) => a.width && b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const look = name => {
          A.draw(1 / 60); const dock = $('#dock'), d = box(dock), say = t => o.bad.push(`${innerWidth} ${I18n.lang} ${A.cfg.side} ${name}: ${t}`), all = [...dock.querySelectorAll('button')], at = all.map(box); o.n++;
          if (!d.width) return say('no panel'); if (d.top < 0 || d.bottom > innerHeight) say('the panel is not fully in the window'); for (const q of ['#mapbox', '#hud', '#rail']) if (hit(d, box($(q)))) say('the panel covers ' + q);
          at.forEach((r, i) => { if (r.left < d.left || r.right > d.right) say(`button "${all[i].textContent.trim()}" is outside the panel`); if (at.some((q, j) => j < i && hit(r, q))) say(`button "${all[i].textContent.trim()}" covers a different one`); });
          for (const e of [...all, ...dock.querySelectorAll('.ask')]) { const R = box(e), g = document.createRange(); g.selectNodeContents(e); if ([...g.getClientRects()].some(q => q.width > 1.5 && (q.right > R.right + 1 || q.left < R.left - 1 || (e.tagName === 'BUTTON' && (q.bottom > R.bottom + 1 || q.top < R.top - 1))))) say(`the text "${e.textContent.trim()}" is over the edge`); }
        };
        const run = end => { for (let i = 0; i < 4000 && !end.test(A.S.st); i++) A.step(1 / 60); };
        for (const l of ['ru', 'en', 'es']) { document.querySelector(`#langs [lang=${l}]`).click();
          for (const d of Object.keys(Drills.DRILLS)) {
            A.cfg.side = l === 'ru' ? 'left' : 'right'; A.cfg.drill = d; A.cfg.mode = 'pause'; A.newRally(7919); A.start(); run(/freeze|review/); if (A.S.st !== 'freezeA') { o.bad.push(d + ': no pause'); continue; } look(d + ' place');
            A.chooseSpot(0); look(d + ' moment'); A.choosePhase(A.S.r.best ? A.S.r.best.phase : 'pa'); run(/freezeB|review/); if (A.S.st === 'freezeB') { look(d + ' shot'); A.toAim(); if (A.S.aiming) look(d + ' target'); }
            A.cfg.mode = 'slow'; A.newRally(7919); A.start(); run(/fly|review/); look(d + ' live');
          } }
        A.stop(); document.querySelector(`#langs [lang=${lang}]`).click(); $('#dock').style.animation = ''; Object.assign(A.cfg, was); A.newRally(7); A.stop(); W.render = render; return o;
      });
      n += r.n; bad.push(...r.bad);
    }
    await p.setViewportSize(old); await fits(old.height); assert.deepEqual(bad, []); return `${n} panels`;
  });
  await step('keeps the card of the tour off the decision on a phone in landscape', async () => {
    const old = p.viewportSize(), bad = [], fits = h => p.waitForFunction(h => __padel.world.box && __padel.world.box[1] === h, h); let n = 0; await p.evaluate(() => { __padel.setView('play'); __padel.stop(); });
    for (const [width, height] of [[568, 270], [568, 320], [667, 331], [844, 390], [932, 430]]) {
      await p.setViewportSize({ width, height }); await fits(height);
      const r = await p.evaluate(() => {
        const A = __padel, W = A.world, render = W.render, lang = I18n.lang, was = { mode: A.cfg.mode, drill: A.cfg.drill }, o = { n: 0, bad: [] }, $ = q => document.querySelector(q), card = $('#tour'), seen = new Set(); W.render = () => {}; for (const q of ['#tour', '#dock']) $(q).style.animation = 'none';
        const see = id => {
          for (let i = 0; i < 20; i++) A.draw(1 / 60); A.tour.words(); const at = `${innerWidth} ${I18n.lang} ${id}`, c = card.getBoundingClientRect(); if (A.tour.step !== id || card.hidden) return o.bad.push(`${at}: the tour shows ${A.tour.step}`); seen.add(id); o.n++;
          if (c.left < 0 || c.top < 0 || c.right > innerWidth || c.bottom > innerHeight) o.bad.push(at + ': the card is not fully on the screen');
          // Adjacent to the decision, the smallest phone has only 140 px, so a long text scrolls there. The button must always be visible.
          const m = card.querySelector('.main'), k = m && m.getBoundingClientRect(); if (k && (k.top < c.top || k.bottom > c.bottom || k.left < c.left || k.right > c.right || m.scrollWidth > m.clientWidth + 1)) o.bad.push(at + ': the button is not fully visible');
          if (card.scrollWidth > card.clientWidth + 1 || card.scrollHeight > card.clientHeight + 1 && !(innerWidth < 640 && card.classList.contains('corner'))) o.bad.push(`${at}: the text does not fit in the card, ${card.scrollWidth} × ${card.scrollHeight}`);
          for (const q of ['#dock', '#mapbox', '#rail']) { const b = $(q).getBoundingClientRect(); if (b.width && c.left < b.right && c.right > b.left && c.top < b.bottom && c.bottom > b.top) o.bad.push(`${at}: the card covers ${q}`); }
        };
        const run = end => { for (let i = 0; i < 4000 && !end.test(A.S.st); i++) { A.step(1 / 60); A.draw(1 / 60); } }, best = () => A.S.spots.findIndex(s => s.good);
        const begin = mode => { A.stop(); A.cfg.mode = mode; A.cfg.drill = 'back'; A.tour.start(); A.tour.next(); A.tour.next(); A.setView('play'); A.stop(); A.newRally(7); A.tour.words(); A.start(); };
        for (const l of ['ru', 'en', 'es']) { $(`#langs [lang=${l}]`).click();
          A.stop(); A.setView('home'); A.tour.start(); see('hello'); A.tour.next(); see('level'); A.tour.next(); see('court'); A.tour.stop(true);      // the first cards are not adjacent to the decision, so they are wider
          begin('pause'); see('watch'); run(/freeze|review/); see('ball'); A.tour.next(); see('spot'); A.chooseSpot(best()); see('time'); A.choosePhase(A.S.r.best.phase); run(/freezeB|review/); see('shot'); A.toAim(); see('part'); A.tour.stop(true);
          begin('slow'); see('watch'); run(/fly|review/); see('live'); A.tour.stop(true);
        }
        for (const s of TourCore.STEPS) if (s.corner && !seen.has(s.id)) o.bad.push(`${innerWidth}: no test of the step ${s.id}`);
        $(`#langs [lang=${lang}]`).click(); for (const q of ['#tour', '#dock']) $(q).style.animation = ''; Object.assign(A.cfg, was); W.render = render; A.newRally(7); return o;
      });
      n += r.n; bad.push(...r.bad);
    }
    await p.setViewportSize(old); await fits(old.height); assert.deepEqual(bad, []); return `${n} cards`;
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
    assert.equal(r.length, 14); for (const [d, m, st, total] of r) assert.ok(st === 'review' && total >= 0 && total <= 100, `${d} ${m}: ${st}, ${total}`); return `${r.length} rallies`;
  });
  await step('plays long rallies without a jump between two exchanges, live and in the replay, and each hit sounds one time', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, sync = Sound.sync, was = [A.cfg.drill, A.cfg.mode, A.cfg.foe], o = { legs: 0, jump: 0, usual: 0, sound: [], hits: 0, sets: 0, seek: [] }; A.stop(); A.setView('play'); A.stop(); W.render = () => {}; A.cfg.drill = 'serve'; A.newRally(); A.cfg.drill = 'long';      // a different drill first: this step needs a new set
      let log = [], clock = 0, T = null, from = null, leg = null; Sound.sync = q => T.sync({ ...q, now: clock, base: clock });
      const here = () => ['me', 'pa', 'o1', 'o2'].map(k => A.here(k, A.S.t)).concat(A.ballAt(A.S.t)).map(q => [q.x, q.y || 0, q.z]), tick = () => {
        clock += 1 / 60; A.step(1 / 60, performance.now()); A.draw(1 / 60); const q = here(); if (from && !(A.S.st === 'review' && leg.st0 !== 'review')) { const d = Math.max(...q.map((v, i) => Math.hypot(...v.map((c, j) => c - from[i][j])) / (i === 4 ? 5 : 1))); if (A.S !== leg) o.jump = Math.max(o.jump, d); else o.usual = Math.max(o.usual, d); } from = q; leg = A.S; leg.st0 = A.S.st;
      };
      for (const mode of ['pause', 'real']) { A.cfg.mode = mode; for (let seed = 1; seed <= 3; seed++) {
        A.newRally(seed * 7919); log = []; T = new SoundEvents.Timeline({ play: e => { if (e.kind === 'hit' && e.t >= 0) log.push(e); return e; }, cancel: e => { log = log.filter(x => x !== e); } }); from = null; A.start();
        for (let n = 0; n < 9000 && A.S.st !== 'review'; n++) {
          tick(); const S = A.S, b = S.r.best, pa = S.r.who === 'pa', at = () => S.spots.reduce((m, q, i) => Math.hypot(q.x - b.stand.x, q.z - b.stand.z) < Math.hypot(S.spots[m].x - b.stand.x, S.spots[m].z - b.stand.z) ? i : m, 0);
          if (S.st === 'freezeA') { A.chooseSpot(pa ? S.spots.findIndex(q => q.good) : at()); A.choosePhase(pa ? 'pa' : b.phase); } else if (S.st === 'freezeB') { const x = Drills.shotOptions(S.r, S.plan, 14).best; A.setShot(Drills.shotsFor(S.plan).indexOf(x.id)); A.pick(x.target); A.confirmShot(); }
          else if (mode === 'real' && S.st === 'fly' && !pa && S.t >= S.r.read) { if (S.spot === null) A.chooseSpot(at()); if (!S.committed && !S.whiffT && S.t >= b.t - 0.1) A.swing(); }
        }
        const R = A.S.run, want = 1 + R.legs.reduce((s, l) => s + (l.contact ? 1 : 0) + (l.contact && l.our.result.hit ? 1 : 0), 0); o.legs = Math.max(o.legs, R.legs.length); o.hits += want; o.sound.push(log.length - want);
        if (R.legs.length > Long.MAX || !R.rev || R.rev.hits.length !== R.legs.length) throw new Error('the review does not have each hit'); if (document.querySelectorAll('[data-leg="0"] [data-spin]').length !== 1 || document.querySelectorAll('[data-spin]').length !== 1) throw new Error('the review does not explain the spin of the serve'); log = []; from = null; for (let n = 0; n < 4000 && A.S.playing; n++) tick(); o.sound.push(log.length - want); if (A.S !== R.legs[R.legs.length - 1]) throw new Error('the replay did not play to the end');
        if (R.legs.length > 1) { document.querySelector('[data-seek="1"]').click(); o.seek.push(A.S === R.legs[1]); }
      } if (A.set.list.length === 3) o.sets++; }
      Sound.sync = sync; [A.cfg.drill, A.cfg.mode, A.cfg.foe] = was; A.newRally(); W.render = render; return o;
    });
    assert.ok(r.legs >= 4, 'longest rally ' + r.legs); assert.ok(r.jump <= r.usual * 1.05, `${r.jump} at a border, ${r.usual} in a rally`); assert.deepEqual(r.sound.filter(Boolean), []); assert.equal(r.sets, 2); assert.ok(r.seek.length && r.seek.every(Boolean)); return `${r.hits} hits, at most ${r.legs} for our side, border ${(r.jump * 100).toFixed(1)} cm, usual ${(r.usual * 100).toFixed(1)} cm`;
  });
  await step('keeps the tempo of a long rally if the level changes in it', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, was = [A.cfg.drill, A.cfg.level, A.cfg.mode], set = k => document.querySelector(`#levels [data-level=${k}]`).click(), o = {}; A.stop(); A.setView('play'); A.stop(); W.render = () => {}; set('easy'); A.cfg.mode = 'pause'; A.cfg.drill = 'long'; A.newRally(7919 * 3); A.start();
      for (let n = 0; n < 9000 && A.S.st !== 'review' && A.S.i < 2; n++) {
        const S = A.S; if (S.i === 0 && S.st === 'fly' && !o.set) { set('real'); o.set = A.cfg.mode; }
        if (S.st === 'freezeA') { A.chooseSpot(S.spots.findIndex(q => q.good)); A.choosePhase(S.r.who === 'pa' ? 'pa' : S.r.best.phase); } else if (S.st === 'freezeB') { const b = Drills.shotOptions(S.r, S.plan, 14).best; A.setShot(Drills.shotsFor(S.plan).indexOf(b.id)); if (!Drills.SHOTS[b.id].glass) A.pick(b.target); A.confirmShot(); }
        A.step(1 / 60, performance.now());
      }
      o.modes = A.S.run.legs.map(l => l.mode).join(); A.newRally(); A.start(); o.next = A.S.mode; A.stop(); set(was[1]); A.cfg.mode = was[2]; A.cfg.drill = was[0]; A.newRally(); W.render = render; return o;
    });
    assert.deepEqual(r, { set: 'real', modes: 'pause,pause,pause', next: 'real' }); return r.modes;
  });
  await step('gives a shared ball of a long rally to the partner if the user covers, and keeps the sets of each strength', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, was = [A.cfg.drill, A.cfg.mode, A.cfg.foe], sets = A.cfg.sets, o = { shared: 0, pa: 0, jump: 0 }; A.stop(); A.setView('play'); A.stop(); W.render = () => {}; A.cfg.drill = 'serve'; A.newRally(); A.cfg.drill = 'long'; A.cfg.foe = 'strong'; A.cfg.mode = 'real'; A.cfg.sets = {};
      for (let seed = 1; seed <= 12; seed++) {
        A.newRally(seed * 7919); A.start(); let covers = null, last = null;
        for (let n = 0; n < 9000 && A.S.st !== 'review'; n++) {
          A.step(1 / 60, performance.now()); const S = A.S, b = S.r.best, c = S.spots.findIndex(q => q.cover), any = S.r.who === 'any' && c >= 0;
          if (S.st === 'fly' && S.t >= S.r.read && S.r.who !== 'pa') { if (S.spot === null) { A.chooseSpot(any ? c : S.spots.findIndex(q => q.good)); if (any) { covers = S; o.shared++; } } if (!any && !S.committed && !S.whiffT && S.t >= b.t - 0.1) A.swing(); }
          if (covers && covers.by) { if (covers.by === 'pa') o.pa++; covers = null; }
          const q = A.here('pa', S.t); if (last && last.S === S) o.jump = Math.max(o.jump, Math.hypot(q.x - last.x, q.z - last.z)); last = { S, x: q.x, z: q.z };
        }
        if (seed === 3) o.keys = Object.keys(A.cfg.sets).join();
      }
      [A.cfg.drill, A.cfg.mode, A.cfg.foe] = was; A.cfg.sets = sets; A.newRally(); W.render = render; return o;
    });
    assert.ok(r.shared >= 2, 'shared balls ' + r.shared); assert.equal(r.pa, r.shared, 'the partner hits a shared ball'); assert.ok(r.jump < 0.12, 'the partner jumps ' + r.jump); assert.match(r.keys, /^long-strong/); return `${r.shared} shared balls`;
  });
  await step('repeats the same ball in every drill, also before the user selects a ball in the list', async () => {
    const bad = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, out = [], was = JSON.stringify(A.cfg.variant), ball = r => [r.seed, r.variant, r.from.x, r.v.x, r.v.y, r.v.z, r.home.x].join(); A.stop(); A.setView('play'); A.stop(); W.render = () => {}; A.cfg.mode = 'pause';
      for (const d in Drills.DRILLS) for (const pick of [undefined, Object.keys(Drills.DRILLS[d].variants)[1]]) for (const seed of [11, 12, 13]) { A.cfg.drill = d; if (pick) A.cfg.variant[d] = pick; else delete A.cfg.variant[d]; A.newRally(seed); const a = ball(A.S.r); A.S.st = 'review'; document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', bubbles: true })); A.stop(); if (!A.S.run.again || ball(A.S.r) !== a) out.push(d + ' ' + (pick || 'no selection') + ' ' + seed); }
      W.render = render; A.cfg.variant = JSON.parse(was); return out;
    });
    assert.deepEqual(bad, []);
  });
  await step('offers the bajada for a high ball off the glass, in both tempos', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, o = [], third = () => document.querySelector('[data-shot="2"]').textContent; A.stop(); A.setView('play'); A.stop(); A.cfg.drill = 'back'; W.render = () => {};
      A.cfg.mode = 'pause'; A.newRally(7, 'high'); A.start(); A.setShot(2);
      for (let i = 0; i < 4000 && A.S.st !== 'review'; i++) { if (A.S.st === 'freezeA') { A.chooseSpot(A.S.spots.findIndex(s => s.good)); A.choosePhase('glass1'); } else if (A.S.st === 'freezeB') { o.push(third()); A.confirmShot(); } A.step(1 / 60); }
      o.push(A.S.shot, A.S.rev.rows.every(x => x.v > 0.8)); A.cfg.mode = 'slow'; A.newRally(7, 'high'); A.start(); const live = [];
      for (let i = 0; i < 4000 && A.S.st !== 'review'; i++) { if (A.S.st === 'fly') { if (A.S.spot === null && A.S.t >= A.S.r.read) A.chooseSpot(A.S.spots.findIndex(s => s.good)); const x = third(); if (live[live.length - 1] !== x) live.push(x); } A.step(1 / 60); }
      W.render = render; A.setShot(0); return { o, live };
    });
    assert.ok(/Bajada/.test(r.o[0]) && r.o[1] === 'bajada' && r.o[2] === true, JSON.stringify(r)); assert.ok(r.live.length === 3 && /Drive/.test(r.live[0]) && /Bajada/.test(r.live[1]) && /Drive/.test(r.live[2]), JSON.stringify(r)); return r.live.join(', then ');
  });
  await step('offers the chiquita for a ball away from the glass, strikes the shot of the button, and both players go forward', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, out = [], names = () => [...document.querySelectorAll('[data-shot] span')].map(e => e.textContent).join(', '), run = f => { for (let i = 0; i < 4000 && !f(); i++) A.step(1 / 60); }; A.stop(); A.setView('play'); A.stop(); W.render = () => {};
      for (const [drill, variant] of [['back', 'close'], ['serve', 'weak']]) for (const seed of [97, 194, 291]) {
        const o = { v: variant }; A.cfg.drill = drill; A.cfg.mode = 'slow'; A.setShot(1); A.newRally(seed, variant); A.start(); run(() => A.S.st === 'fly' && A.S.t >= A.S.r.read); A.chooseSpot(A.S.spots.findIndex(s => s.good)); A.step(1 / 60); const best = A.S.r.best, step = Drills.setFor(best) === 'step'; o.first = names();
        run(() => A.S.t >= best.t - 0.1); o.last = names(); const label = Drills.SETS[Drills.setFor(best)][1]; A.swing(); run(() => A.S.our); o.shot = A.S.shot; o.plan = Drills.shotsFor(A.S.contact)[1]; o.step = step; const z = [A.S.contact.player.z];
        if (o.shot === 'chiquita' && A.S.our.result.value > 0.4) { o.go = A.S.segs[A.S.segs.length - 1].to.z; o.pa = A.S.paSegs[A.S.paSegs.length - 1].to.z; o.from = z[0]; } run(() => A.S.st === 'review'); o.label = label; out.push(o);
      }
      A.cfg.mode = 'pause'; A.cfg.drill = 'back'; A.setShot(1); A.newRally(97, 'close'); A.start(); run(() => A.S.st === 'freezeA'); A.chooseSpot(A.S.spots.findIndex(s => s.good)); A.choosePhase('glass1'); run(() => A.S.st === 'freezeB'); const pause = [...document.querySelectorAll('[data-shot] .t')].map(e => e.textContent).join(', '); A.confirmShot(); run(() => A.S.st === 'review'); const row = [A.S.shot, A.S.rev.rows.every(x => x.v > 0.8)];
      W.render = render; A.setShot(0); return { out, pause, row };
    });
    for (const o of r.out) { assert.equal(o.first, 'Lob, Low ball, Drive', JSON.stringify(o)); assert.equal(o.shot, o.plan); if (o.step) { assert.equal(o.last, 'Lob, Chiquita, Drive', JSON.stringify(o)); assert.equal(o.shot, 'chiquita'); } if (o.go) assert.ok(o.go < 4 && o.pa < 4 && o.from > 5, JSON.stringify(o)); }
    const n = r.out.filter(o => o.go).length; assert.ok(n >= 3, JSON.stringify(r.out)); assert.match(r.pause, /Chiquita/); assert.deepEqual(r.row, ['chiquita', true]); return `${r.out.filter(o => o.step).length} of ${r.out.length} balls, the pair goes forward in ${n}`;
  });
  await step('steps back while you select a place, and hits from the eyes', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, old = { eye: A.cfg.eye, mode: A.cfg.mode, drill: A.cfg.drill }, out = {}; A.stop(); A.setView('play'); A.stop(); A.setEye('pano'); W.render = () => {}; A.cfg.drill = 'double';
      // the distance between the camera and the player on the floor
      const far = () => { const m = A.here('me', A.S.t), c = W.cam.position; return +Math.hypot(c.x - m.x, c.z - m.z).toFixed(2); };
      for (const mode of ['pause', 'slow', 'real']) {
        A.cfg.mode = mode; const o = out[mode] = { choose: 0, hit: null, ear: 0, pick: 0, lost: 0, n: 0 };
        for (const seed of [917, 531, 562]) {
          A.newRally(seed); A.start(); let said = 0;
          for (let i = 0; i < 4000 && A.S.st !== 'review'; i++) {
            const S = A.S; if (S.st === 'freezeA') { for (let j = 0; j < 60; j++) A.draw(1 / 60); o.choose = Math.max(o.choose, far()); }
            else if (mode !== 'pause' && S.st === 'fly' && S.spot === null) o.choose = Math.max(o.choose, far());
            if (S.st === 'freezeA' || S.st === 'fly' && S.spot === null && mode !== 'pause') {
              o.ear = Math.max(o.ear, Math.abs(A.listener(S.t).y - 1.64)); const q = W.project({ x: 1, y: 0, z: -4 }), g = q && W.pick(q.x, q.y); o.pick = Math.max(o.pick, g ? Math.hypot(g.x - 1, g.z + 4) : 9);
              if (S.st === 'freezeA' || ++said > 40) { A.chooseSpot(S.spots.findIndex(s => s.good)); if (S.st === 'freezeA') A.choosePhase(S.r.best.phase); }
            } else if (S.st === 'freezeB') { for (let j = 0; j < 40; j++) A.draw(1 / 60); A.confirmShot(); } else if (mode !== 'pause' && !S.committed && S.readyC && S.readyC.c && S.t >= S.readyC.c.t - 0.03) A.swing();
            A.step(1 / 60); A.draw(1 / 60); if (A.S.st === 'fly') { const b = W.project(W.ball.position); o.n++; if (!b || Math.abs(b.x) > 1 || Math.abs(b.y) > 1) o.lost++; } if (S.st === 'out' && o.hit === null || S.st === 'fly' && S.committed) o.hit = Math.max(o.hit, far());
          }
        }
      }
      Object.assign(A.cfg, old); A.setEye(old.eye); W.render = render; return out;
    });
    for (const [mode, o] of Object.entries(r)) { const t = mode + JSON.stringify(o); assert.ok(mode === 'real' ? o.choose < 0.1 : o.choose > 1.6 && o.choose < 1.9, t); assert.ok(o.hit !== null && o.hit < 0.1, t); assert.ok(o.ear < 0.35 && o.pick < 0.01, t); assert.ok(o.lost < o.n * 0.05, t); }
    return Object.entries(r).map(([k, o]) => `${k} ${o.choose} m`).join(', ');
  });
  await step('has the camera at the eyes also when you hit very early in slow motion', async () => {
    await motion('no-preference');
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, old = { mode: A.cfg.mode, drill: A.cfg.drill }, eye = A.cfg.eye, out = { hits: 0, early: 0, far: 0, back: 0, cost: 0 }; A.stop(); A.setView('play'); A.stop(); A.setEye('pano'); W.render = () => {}; A.cfg.mode = 'slow';
      const far = () => { const m = A.here('me', A.S.t), c = W.cam.position; return Math.hypot(c.x - m.x, c.z - m.z); };
      for (const [drill, variant, seeds] of [['back', 'glass', [131, 262, 393, 524]], ['serve', undefined, [131, 262, 393]], ['double', undefined, [131, 262, 393]], ['net', undefined, [131, 262, 393]], ['over', undefined, [131, 262, 393]]]) for (const seed of seeds) {
        A.cfg.drill = drill; const t = performance.now(); A.newRally(seed, variant); out.cost = Math.max(out.cost, performance.now() - t); A.start();
        // no place is selected, and the swing starts immediately before the first contact that is possible
        let c = null; for (let i = 0; i < 1500 && A.S.st !== 'out' && A.S.st !== 'review'; i++) { A.step(1 / 60); A.draw(1 / 60); const S = A.S; if (S.st !== 'fly') continue; out.back = Math.max(out.back, far()); if (!c) c = Drills.bestContact(S.r.tr, S.t + 0.04, Math.min(S.miss, S.t + 0.2), { t0: S.r.read, end: 0, at: () => ({ ...S.r.home, v: 0 }) }, S.r.handSide); if (c && !S.committed && S.t > c.t - 0.05) { A.swing(); if (S.committed && S.r.best && S.plan.t < S.r.best.t - 0.3) out.early++; } }
        if (A.S.st === 'out' && A.S.by === 'me') { out.hits++; const d = far(); if (d > out.far) { out.far = d; out.at = drill + seed; } }
      }
      W.render = render; Object.assign(A.cfg, old); A.setEye(eye); return out;
    });
    await motion('reduce'); const t = JSON.stringify(r); assert.ok(r.hits > 8 && r.early > 0 && r.back > 1.6, t); assert.ok(r.far < 0.15, t); return `${r.hits} hits, ${r.early} of them early, the camera is ${(r.far * 100).toFixed(0)} cm from the player`;
  });
  await step('steps back for the balls of a long rally in slow motion, and hits each of them from the eyes', async () => {
    await motion('no-preference');
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, old = { mode: A.cfg.mode, drill: A.cfg.drill }, eye = A.cfg.eye, out = { hits: 0, far: 0, legs: 0, again: 0, short: 0 }; A.stop(); A.setView('play'); A.stop(); A.setEye('pano'); W.render = () => {}; A.cfg.mode = 'slow'; A.cfg.drill = 'long';
      for (let seed = 1; seed <= 5; seed++) {
        A.newRally(seed * 7919); A.start(); let was = null, wait = 0, top = 0, up = false;
        for (let i = 0; i < 9000 && A.S.st !== 'review'; i++) {
          A.step(1 / 60); A.draw(1 / 60); const S = A.S, b = S.r.best, k = A.cam.back;
          if (S !== was) { was = S; wait = 0; out.legs++; up = false; top = 0; } if (S.st === 'out' && S.by === 'me' && !S.seenHit) { S.seenHit = true; const m = A.here('me', S.t), c = W.cam.position; out.hits++; out.far = Math.max(out.far, Math.hypot(c.x - m.x, c.z - m.z)); }
          if (S.prev && S.st === 'fly') { if (k > top) { top = k; if (!up) { up = true; out.again++; } } else if (up && k < top && top < 1 && S.spot === null) { out.short++; up = false; } }
          // the place is selected 1.2 s after the hit of the opponent
          if (S.st === 'fly' && S.r.who !== 'pa' && b) { if (S.spot === null && ++wait > 72) A.chooseSpot(S.spots.reduce((m, q, i) => Math.hypot(q.x - b.stand.x, q.z - b.stand.z) < Math.hypot(S.spots[m].x - b.stand.x, S.spots[m].z - b.stand.z) ? i : m, 0)); if (!S.committed && !S.whiffT && S.t >= b.t - 0.1) A.swing(); }
        }
      }
      W.render = render; Object.assign(A.cfg, old); A.setEye(eye); A.newRally(); return out;
    });
    await motion('reduce'); const t = JSON.stringify(r); assert.ok(r.legs > 8 && r.hits > 5 && r.again > 2, t); assert.ok(r.far < 0.15, t); assert.equal(r.short, 0, t); return `${r.hits} hits, the camera steps back again for ${r.again} of ${r.legs - 5} balls`;
  });
  await step('moves the camera one time in each frame of a pause', async () => {
    await motion('no-preference');
    // The test gives the time to the frames of the app itself, so a slow computer gets the same result.
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, next = window.requestAnimationFrame, old = { mode: A.cfg.mode, drill: A.cfg.drill }, eye = A.cfg.eye; A.stop(); W.render = () => {}; window.requestAnimationFrame = () => 0;
      A.setEye('pano'); A.cfg.mode = 'pause'; A.cfg.drill = 'double'; A.setView('play'); A.newRally(917); A.start(); let now = performance.now() + 2000; const go = (on, max) => { let n = 0; while (on() && n++ < max) A.frame(now += 1000 / 60); return n / 60; };
      go(() => A.S.st !== 'freezeA', 2000); const out = go(() => A.cam.back < 1, 200); go(() => true, 60); const still = A.frames; go(() => true, 60); const r = { out, idle: A.frames - still, st: A.S.st };
      window.requestAnimationFrame = next; W.render = render; Object.assign(A.cfg, old); A.setEye(eye); return r;
    });
    await motion('reduce'); assert.equal(r.st, 'freezeA'); assert.ok(r.out > 0.55 && r.out < 0.65, `the step back takes ${r.out} s`); assert.equal(r.idle, 0, 'the graphics card does not rest'); return `${r.out.toFixed(2)} s`;
  });
  await step('finds the glass on the screen with the same lens as the picture', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, R = W.gfx.reflect, render = W.render, old = { mode: A.cfg.mode, drill: A.cfg.drill }, eye = A.cfg.eye, out = { n: 0, far: 0, cut: 0 }; A.stop(); A.setView('play'); A.stop(); W.render = () => {}; A.cfg.mode = 'real'; A.cfg.drill = 'double';
      for (const e of ['pano', 'back']) for (const seed of [917, 531]) {
        A.setEye(e); A.newRally(seed); A.start();
        for (let i = 0; i < 160 && !/review/.test(A.S.st); i++) {
          A.step(1 / 60); A.draw(1 / 60); if (i % 20) continue; W.cam.updateMatrixWorld(); W.pano.lens(W.cam);
          for (const P of GfxReflect.PLANES) {
            R.measure(P, W.cam); const b = P.box.slice(), live = P.score > 0;
            for (const [u0, u1, v0, v1] of P.cells) for (const [u, v] of [[u0, v0], [u1, v1], [(u0 + u1) / 2, v0], [(u0 + u1) / 2, (v0 + v1) / 2]]) {
              const g = W.project(P.axis === 0 ? { x: P.at, y: v, z: u } : { x: u, y: v, z: P.at }); if (!g || Math.abs(g.x) > 1 || Math.abs(g.y) > 1) continue;
              out.n++; out.far = Math.max(out.far, R.toScreen(P, u, v, W.cam) ? Math.hypot(R.ndc[0] - g.x, R.ndc[1] - g.y) : 9); if (live) out.cut = Math.max(out.cut, b[0] - g.x, g.x - b[2], b[1] - g.y, g.y - b[3]);
            }
          }
        }
      }
      W.render = render; Object.assign(A.cfg, old); A.setEye(eye); return out;
    });
    assert.ok(r.n > 200, JSON.stringify(r)); assert.ok(r.far < 1e-6, `a point of the glass is ${r.far} from its place in the picture`); assert.ok(r.cut < 0.01, `${r.cut} of a reflection is cut`); return `${r.n} points`;
  });
  await step('swings the bajada from high to low in first person', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, set = A.fp.set, eye = A.cfg.eye, out = []; let y = 0; A.stop(); A.setView('play'); A.stop(); W.render = () => {}; A.cfg.drill = 'back'; A.cfg.mode = 'pause'; A.cfg.eye = 'eyes'; A.fp.set = function (q, ...a) { y = q.hand.y; return set.call(this, q, ...a); };
      for (const seed of [7, 97, 194]) {
        A.newRally(seed, 'high'); A.start(); A.setShot(2); const at = {}; let was = -9;
        for (let i = 0; i < 6000 && A.S.st !== 'review'; i++) {
          if (A.S.st === 'freezeA') { A.chooseSpot(A.S.spots.findIndex(s => s.good)); A.choosePhase('glass1'); } else if (A.S.st === 'freezeB') A.confirmShot(); A.step(1 / 240); A.draw(1 / 240);
          const c = A.S.contact || A.S.plan; if (c) { const u = A.S.t - c.t; for (const k of [-0.12, 0, 0.1, 0.25]) if (was < k && u >= k) at[k] = +y.toFixed(3); was = u; }
        }
        out.push([A.S.shot, at[-0.12], at[0], at[0.1], at[0.25]]);
      }
      A.fp.set = set; A.cfg.eye = eye; W.render = render; A.setShot(0); return out;
    });
    for (const [shot, a, b, c, d] of r) assert.ok(shot === 'bajada' && a > b + 0.05 && b > c + 0.05 && c > d, JSON.stringify(r)); return JSON.stringify(r[0]);
  });
  await step('plays the contrapared without a target step, and the target controls do nothing', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, key = c => document.body.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })), o = {}, aim = Drills.AIMS.contra[0], same = () => A.S.target.x === aim.x && A.S.target.z === aim.z; A.stop(); A.setView('play'); A.stop(); A.cfg.drill = 'back'; W.render = () => {};
      A.cfg.mode = 'pause'; A.setShot(0); A.newRally(7, 'fast'); A.start(); for (let i = 0; i < 2000 && A.S.st !== 'freezeA'; i++) A.step(1 / 60);
      A.chooseSpot(A.S.spots.findIndex(s => s.good)); A.choosePhase('floor'); for (let i = 0; i < 2000 && A.S.st !== 'freezeB'; i++) A.step(1 / 60);
      o.third = document.querySelector('[data-shot="2"]').textContent.replace('\u00ad', ''); const main = () => /Next/.test(document.querySelector('[data-hit]').textContent) ? 'Next' : 'Hit';
      o.labels = []; for (const c of ['KeyE', 'KeyQ', 'KeyE', 'KeyW']) { key(c); o.labels.push(main()); } key('Space'); o.open = A.S.aiming; key('KeyE'); o.closed = [A.S.aiming, A.S.st, main()]; key('Digit3'); o.after = [A.S.st, A.S.aiming, A.S.committed, same()]; A.draw(1 / 60); o.marker = W.target.visible;
      for (let i = 0; i < 2000 && A.S.st !== 'review'; i++) A.step(1 / 60); o.end = [A.S.st, A.S.shot, A.S.our.tr.events[0].type, A.S.our.tr.events[0].z > 9, A.S.rev.rows.every(x => x.v > 0.8)]; A.draw(1 / 60); o.theory = document.querySelector('#info [data-learn]').dataset.learn; o.stays = A.S.segs[A.S.segs.length - 1].to.z > 7;
      A.cfg.mode = 'slow'; A.newRally(7, 'fast'); A.start(); for (let i = 0; i < 2000 && (A.S.st !== 'fly' || A.S.t < A.S.r.read); i++) A.step(1 / 60); A.chooseSpot(A.S.spots.findIndex(s => s.good)); const best = A.S.r.best; A.step(1 / 60);
      o.early = document.querySelector('[data-shot="2"] span').textContent; for (let i = 0; i < 2000 && A.S.t < A.S.first + 0.02; i++) A.step(1 / 60);
      o.live = document.querySelector('[data-shot="2"]').textContent.replace('\u00ad', ''); const cap = () => { const e = document.querySelector('#mapcap'); return !!e.textContent && getComputedStyle(e).visibility === 'visible'; }; o.cap = [cap()]; for (const c of ['KeyQ', 'KeyE']) { key(c); o.cap.push(cap()); } key('KeyA'); A.pick({ x: 3, z: -5 }); o.fixed = same(); for (let i = 0; i < 2000 && A.S.t < best.t - 0.12; i++) A.step(1 / 60); A.swing(); o.hit = [A.S.committed, same()];
      for (let i = 0; i < 2000 && A.S.st !== 'review'; i++) A.step(1 / 60); o.shot = A.S.shot; W.render = render; A.setShot(0); return o;
    });
    assert.ok(/Contrapared/.test(r.third) && /Contrapared/.test(r.live), JSON.stringify(r)); delete r.third; delete r.live; assert.deepEqual(r, { labels: ['Hit', 'Next', 'Hit', 'Next'], open: true, closed: [false, 'freezeB', 'Hit'], theory: 'contra', stays: true, early: 'Drive', cap: [false, true, false], after: ['fly', false, true, true], marker: false, end: ['review', 'contra', 'back', true, true], fixed: true, hit: [true, true], shot: 'contra' }, JSON.stringify(r));
  });
  await step('turns the partner to the glass before a contrapared, not at the contact', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, out = [], one = () => { const s = A.swingsOf('pa').pop(); return s && [s.shot, s.aim.z, s.fh].join(); }; A.stop(); A.setView('play'); A.stop(); W.render = () => {}; A.cfg.drill = 'pair'; A.cfg.mode = 'pause'; const was = [A.cfg.side, A.cfg.hand]; A.cfg.side = 'right'; A.cfg.hand = 'left';
      for (const [v, seed] of [['centre', 12928], ['cross', 4444], ['mine', 1212]]) {
        A.newRally(seed, v); A.start(); let plan = null, hit = null;
        for (let i = 0; i < 4000 && A.S.st !== 'review'; i++) { if (A.S.st === 'freezeA') { A.chooseSpot(0); A.choosePhase('pa'); } A.step(1 / 60); if (!A.S.by && A.S.paPlan) plan = one(); else if (A.S.by === 'pa' && !hit) hit = one(); }
        out.push([v, plan, hit]);
      }
      [A.cfg.side, A.cfg.hand] = was; W.render = render; return out;
    });
    assert.ok(r.some(x => /^contra,1/.test(x[2])), JSON.stringify(r)); for (const [v, plan, hit] of r) assert.equal(plan, hit, v); return r.map(x => x[2]).join('; ');
  });
  await step('offers the topspin smash after the highest point of a short lob, strikes the shot of the button, and shows its return', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, out = [], names = () => [...document.querySelectorAll('[data-shot] span')].map(e => e.textContent).join(', '), run = f => { for (let i = 0; i < 4000 && !f(); i++) A.step(1 / 60); }; A.stop(); A.setView('play'); A.stop(); W.render = () => {}; A.cfg.drill = 'over';
      for (const seed of [97, 194, 291, 388]) {
        const o = {}; A.cfg.mode = 'slow'; A.setShot(1); A.newRally(seed, 'short'); A.start(); run(() => A.S.st === 'fly' && A.S.t >= A.S.r.read); A.chooseSpot(A.S.spots.findIndex(s => s.good)); A.step(1 / 60); o.first = names(); const best = A.S.r.best;
        run(() => A.S.t >= best.t - 0.12); o.last = names(); A.swing(); o.shot = Drills.shotsFor(A.S.plan)[1]; run(() => A.S.st === 'review'); o.done = A.S.shot; out.push(o);
      }
      // an untouched flat smash that comes back over the net: we look for such a hit, because the opponents reach most balls
      const hit = Drills.hitBall, home = { n: 0 }, was = [A.cfg.side, A.cfg.hand]; A.cfg.mode = 'slow'; A.cfg.side = 'left'; A.cfg.hand = 'left'; A.setShot(2); A.newRally(485, 'short'); A.start(); run(() => A.S.st === 'fly' && A.S.t >= A.S.r.read); A.chooseSpot(A.S.spots.findIndex(s => s.good)); const at = A.S.r.best.t;
      run(() => A.S.t >= at - 0.12); Drills.hitBall = (r, c, id) => { for (const t of Drills.AIMS[id]) for (let k = 0; k < 60; k++) { const x = hit(r, c, id, t, k); if (x.result.code === 'winner' && Drills.comesBack(x.tr)) { home.n++; home.t = Drills.comesBack(x.tr).t; return x; } } return hit(r, c, id, Drills.AIMS[id][0], 1); };
      A.S.early = null; A.swing(); run(() => A.S.our); Drills.hitBall = hit; home.shot = A.S.shot; home.wait = A.S.end - A.S.contact.t; run(() => A.S.st === 'review'); home.text = JSON.stringify(A.S.rev); [A.cfg.side, A.cfg.hand] = was;
      A.cfg.mode = 'pause'; A.setShot(1); A.newRally(97, 'short'); A.start(); run(() => A.S.st === 'freezeA'); A.chooseSpot(A.S.spots.findIndex(s => s.good)); A.choosePhase('air'); run(() => A.S.st === 'freezeB'); const pause = [...document.querySelectorAll('[data-shot] .t')].map(e => e.textContent).join(', '); A.confirmShot(); run(() => A.S.st === 'review'); const row = [A.S.shot, A.S.rev.rows.every(x => x.v > 0.8)];
      W.render = render; A.setShot(0); return { out, pause, row, home };
    });
    for (const o of r.out) { assert.equal(o.first, 'Bandeja, Vibora, Smash'); assert.equal(o.last, 'Bandeja, Topspin smash, Smash'); assert.equal(o.shot, 'topspin'); assert.equal(o.done, 'topspin'); }
    assert.ok(r.home.n && r.home.shot === 'smash' && r.home.wait > r.home.t, JSON.stringify(r.home)); assert.match(r.home.text, /flew back over the net/);
    assert.match(r.pause, /Topspin smash/); assert.deepEqual(r.row, ['topspin', true]); return `the return lands after ${r.home.t.toFixed(1)} s`;
  });
  await step('without pauses strikes the shot that the button shows off the glass', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, bad = [], seen = {}; let n = 0; A.stop(); A.setView('play'); A.stop(); W.render = () => {}; A.cfg.mode = 'slow'; A.setShot(2);
      for (const [d, v] of [['over', 'mid'], ['over', 'deep'], ['pair', 'cross'], ['back', 'high'], ['back', 'fast'], ['double', 'sideBack']]) for (const seed of [97, 194, 291]) for (const lead of [0.01, 0.06, 0.12, 0.18]) {
        A.cfg.drill = d; A.newRally(seed, v); const S = A.S, g = v === 'fast' ? S.r.best : S.r.byPhase.glass2 || S.r.byPhase.glass1; if (!g) continue; A.start(); let at = null, live = [];
        for (let i = 0; i < 4000 && S.st !== 'review'; i++) {
          if (S.st === 'fly' && S.spot === null && S.t >= S.r.read) { S.spots[0] = { ...g.stand, good: true }; A.chooseSpot(0); }
          if (S.st === 'fly' && S.t > S.first && !S.committed) { const x = document.querySelector('[data-shot="2"] span').textContent.replace('\u00ad', ''); if (live[live.length - 1] !== x) live.push(x); }
          if (at === null && S.st === 'fly' && S.t >= g.t - lead && (v === 'fast' ? S.t > S.first : /glass/.test(Drills.phaseAt(S.r, S.t)))) { at = document.querySelector('[data-shot="2"] span').textContent.replace('\u00ad', ''); A.swing(); if (!S.committed) at = ''; }
          A.step(1 / 60);
        }
        if (live.length > 3) bad.push([d, v, seed, lead, ...live].join(' '));
        if (at && S.by === 'me') { const name = $t(Drills.SHOTS[S.shot].name), aim = Drills.SHOTS[S.shot].aim; n++; seen[name] = (seen[name] || 0) + 1; if (at !== name || Math.abs(S.target.z - aim[1]) > 1e-9) bad.push([d, v, seed, lead, at, name, S.target.z].join(' ')); }
      }
      W.render = render; A.setShot(0); return { n, bad, seen };
    });
    assert.deepEqual(r.bad, []); assert.ok(r.n > 25 && r.seen.Bajada > 5 && r.seen.Drive > 5, JSON.stringify(r)); return JSON.stringify(r.seen);
  });
  await step('has a level for each hint and tempo, and changes the hint in the middle of a rally', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, was = [A.cfg.level, A.cfg.drill], o = {}; W.render = () => {}; A.cfg.drill = 'serve'; const set = k => document.querySelector(`#levels [data-level=${k}]`).click(), see = () => { A.draw(1 / 60); return [W.path1.visible, W.arrow.visible, W.curl.visible, !document.querySelector('#ball').hidden, W.comet.visible, W.trail.visible].map(Number).join(''); };
      A.setView('play'); A.stop(); A.newRally(); set('hard'); for (const k of Levels.ORDER) { A.newRally(); set(k); A.newRally(77, 'wall'); A.start(); for (let i = 0; i < 900 && A.S.st !== 'freezeA' && A.S.t < 0.5; i++) A.step(1 / 60); o[k] = [A.S.st, A.S.mode, see()].join(' '); }
      A.newRally(); set('easy'); A.newRally(77, 'wall'); A.start(); for (let i = 0; i < 900 && A.S.st !== 'freezeA'; i++) A.step(1 / 60); const s = A.S; set('real'); o.middle = [A.S === s, A.S.mode, A.cfg.mode, see()].join(' ');
      A.newRally(); set(was[0]); A.cfg.drill = was[1]; A.newRally(); W.render = render; return o;
    });
    assert.deepEqual(r, { easy: 'freezeA pause 101101', medium: 'freezeA pause 011110', hard: 'freezeA pause 000010', extra: 'fly slow 000010', real: 'fly real 000010', own: 'fly slow 011110', middle: 'true pause real 000010' }); return Object.keys(r).length - 1 + ' levels';
  });
  await step('lets the user select the part of the court with keys, and goes one step back', async () => {
    const r = await p.evaluate(() => {
      const A = __padel, W = A.world, render = W.render, key = code => document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })), head = () => document.querySelector('#dock h2').textContent, o = []; W.render = () => {}; A.setView('play'); A.stop(); A.cfg.drill = 'double'; A.cfg.mode = 'pause'; A.newRally(194, 'sideBack'); document.activeElement.blur(); A.start();
      for (let i = 0; i < 2000 && A.S.st !== 'freezeB'; i++) { if (A.S.st === 'freezeA') { A.chooseSpot(A.S.spots.findIndex(q => q.good)); A.choosePhase(A.S.r.best.phase); } A.step(1 / 60); }
      const a = head(); key('Digit2'); const b = head(); for (let i = 1; i <= 6; i++) { key('Digit' + i); A.draw(1 / 60); o.push(Drills.partOf(A.S.target) === i - 1 && W.part.visible && document.querySelector(`[data-part="${i - 1}"]`).getAttribute('aria-pressed') === 'true'); }
      key('Backspace'); const c = head(); key('Space'); key('KeyA'); const t = { ...A.S.target }; key('Space'); for (let i = 0; i < 2000 && A.S.st !== 'review'; i++) A.step(1 / 60); const end = [A.S.st, A.S.shot, A.S.target.x === t.x, Drills.partOf(A.S.target)];
      A.cfg.mode = 'real'; A.newRally(194, 'sideBack'); A.start(); for (let i = 0; i < 400 && A.S.t < 0.4; i++) A.step(1 / 60); key('KeyC'); A.draw(1 / 60); const live = [Drills.partOf(A.S.target), W.part.visible]; A.cfg.mode = 'pause'; A.newRally(); W.render = render; return { steps: a !== b && a === c, o, end, live };
    });
    assert.deepEqual(r, { steps: true, o: Array(6).fill(true), end: ['review', 'low', true, 0], live: [5, true] });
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
      // the depth of a point in the torso and the pelvis, m: the same dimensions as the figure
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
          // forward is where the chest looks: while the racket goes to the ball, the free elbow must not go in front of it, even if the body leans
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
        // the free hand until the hit, the racket hand until the start of the swing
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
          f.update(Motion.sample(tr, q), q, sw, contact); const g = f.g, d = new THREE.Vector3(0, 0, 1).applyQuaternion(g.torso.quaternion).setY(0).normalize();      // forward is where the chest looks
          for (const k of ['L', 'R']) { const lead = g[k + 'hand'].position.clone().sub(g[k + 'elbow'].position).dot(d); if (lead < worst) { worst = lead; when = q - th; arm = (k === 'L') === (hs < 0) ? 'racket' : 'free'; } }
        }
        f.remove(); n++; least = Math.min(least, worst); if (worst < -0.01) bad.push(`${hs < 0 ? 'left' : 'right'} ${name} from ${x0} ${z0}: ${arm} elbow ${Math.round(-worst * 100)} cm in front of the hand at ${when.toFixed(2)}`);
      }
      return { bad, n, least };
    });
    assert.deepEqual(r.bad, [], 'an elbow is in front of its hand'); return `${r.n} strokes, smallest lead ${Math.round(r.least * 1000)} mm`;
  });
  // The steps with many locations are in two halves, because they are the slowest ones. The second half also gets each new location.
  for (const [half, from, to] of [['first', 0, 2], ['second', 2, 99]]) await step(`draws every location by day and night, ${half} half`, async () => {
    const r = await p.evaluate(([from, to]) => { const W = __padel.world; return Places.LIST.slice(from, to).flatMap(l => [false, true].map(n => { W.setPlace(l, n); W.render(); const c = []; W.scene.traverse(o => { if (o.isLight && o.castShadow && o.visible) c.push(o); }); return c.length; })); }, [from, to]);
    assert.deepEqual(r, [1, 4, 1, 4]);      // the sun by day, four floodlights in the evening
  });
  for (const night of [true, false]) await step(`turns the physical light off and on without a trace by ${night ? 'night' : 'day'}`, async () => {
    const r = await p.evaluate(async night => {
      const W = __padel.world, G = W.gfx, look = () => { const o = []; W.scene.traverse(x => { if (x.isMesh) o.push(x.material.type + (x.geometry.attributes.glim ? '+' : '')); else if (x.isLight) o.push(x.type + x.visible); }); return o.join(); }, turf = () => W.turf.geometry.attributes.color.array.slice(0, 300).join(), out = [];
      { W.setPlace('club', night); G.use(Gfx.LEVELS.simple); W.render(); const a = look() + turf(); G.use(Gfx.LEVELS.high); W.render(); await W.ready(); W.render(); const b = look(); G.use(Gfx.LEVELS.simple); W.render(); out.push(a === look() + turf(), a !== b, !/Lambert/.test(b), !W.scene.environment); }
      G.use(Gfx.LEVELS[Gfx.FIRST]); W.render(); return { out, broken: Object.keys(G.broken) };
    }, night);
    assert.deepEqual(r, { out: Array(4).fill(true), broken: [] });
  });
  await step('shows real players only in physical light, with both hands outside the racket head and the feet on the floor', async () => {
    const r = await p.evaluate(async () => {
      const W = __padel.world, G = W.gfx, F = __padel.fig, seen = [], bad = []; let n = 0, deep = 0, grip = 0, arm = 0, low = 9, cost = 0; const see = () => { for (const k in F) { const f = F[k]; f.show(true); seen.push(f.g.m.visible, f.h.m.visible); } };
      G.use(Gfx.LEVELS.high); await W.ready(); see(); for (const who in F) { const f = F[who], D = f.h.d, at = b => new THREE.Vector3().copy(D.P[D.id[b]]).applyMatrix4(f.h.bones[D.id[b]].matrixWorld), hs0 = f.hs;
      for (const hs of [-1, 1]) for (const side of [-1, 1]) for (const [y, air] of [[0.3, false], [0.9, false], [1.2, true], [2.5, true]]) for (const x0 of [0.4, 2]) {
        f.hs = hs; const s = side * hs, path = Drills.makePath({ x: -x0 * s, z: 6.4 }, { x: 0, z: 7.2 }, 0.36), th = path.end + 0.6, contact = { x: (y > 1.65 ? 0.2 : 0.62) * s, y, z: 6.78 }, aim = { x: 0.1, z: -1 }, L = hs < 0 ? 'L' : 'R', sw = { t: th, contact, aim, s, air, open: 0.18, shot: 'drive', start: -9 };
        const tr = Motion.bake({ t0: -0.5, t1: th + 1.2, hs, pos: q => path.at(q), look: () => contact, base: { x: 0, z: -1 }, k: 0.55, splits: [0], hits: [{ t: th, s, aim, over: y > 1.65, air }] });
        for (let q = -0.3; q < th + 0.9; q += 1 / 60) {
          const a = performance.now(); f.update(Motion.sample(tr, q), q, sw, contact); cost += performance.now() - a; n++; const R = f.g.racket, h = new THREE.Vector3(0, 0.05, 0).applyQuaternion(R.quaternion).add(R.position), k = D.rest[L];
          grip = Math.max(grip, h.distanceTo(new THREE.Vector3().copy(k.palm).applyQuaternion(f.h.q[D.id[L + 'hand']]).add(at(L + 'hand')))); arm = Math.max(arm, at(L + 'hand').distanceTo(at(L + 'arm')) / (k.l1 + k.l2)); for (const e of ['L', 'R']) low = Math.min(low, at(e + 'toe').y - D.rest[e].ball); if (n % 4 === 0) deep = Math.max(deep, f.h.depth('L'), f.h.depth('R')); if (f.h.bones.some(b => !b.matrixWorld.elements.every(Number.isFinite))) bad.push(`${hs} ${side} ${y}`);
        }
      }
      f.hs = hs0; }
      G.use(Gfx.LEVELS.simple); see(); G.use(Gfx.LEVELS[Gfx.FIRST]); W.render(); return { seen, bad, deep, grip, arm, low, n, ms: cost / n };
    });
    assert.deepEqual(r.seen, [0, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0].map(Boolean)); assert.ok(r.deep < 0.002, `a hand is ${r.deep} m inside the racket head`); assert.deepEqual(r.bad, []); assert.ok(r.grip < 0.06, `the hand is ${r.grip} m from the handle`); assert.ok(r.arm < 1.08, `the arm is ${r.arm} of its length`); assert.ok(r.low > -0.005, `a shoe is ${r.low} m under the floor`);
    return `${r.n} poses, ${r.ms.toFixed(2)} ms each, arm up to ${r.arm.toFixed(2)}`;
  });
  await step('changes the quality after the players load later than the surroundings', async () => {
    const r = await p.evaluate(async () => {
      const W = __padel.world, G = W.gfx, soft = []; G.use(Gfx.LEVELS.balanced); await W.ready(); const land = !!W.land; Humans.onReady();      // the app calls this when a player arrives
      for (const level of ['high', 'balanced']) { G.use(Gfx.LEVELS[level]); soft.push(G.real.soft); } G.use(Gfx.LEVELS[Gfx.FIRST]); await W.ready(); return { land, soft, broken: Object.keys(G.broken) };
    });
    assert.deepEqual(r, { land: true, soft: [true, false], broken: [] });
  });
  await step('shows the detailed court only in physical light, with its three texture sheets', async () => {
    const r = await p.evaluate(async () => {
      const W = __padel.world, G = W.gfx, C = G.real.court, look = () => [W.solids[0].visible, W.wireSides.visible, W.net.visible, W.paneSides.visible, C.mine.every(o => o.visible)], seen = []; G.use(Gfx.LEVELS.high); await W.ready(); W.render(); seen.push(...look()); const size = ['uTurf', 'uDirt', 'uTape'].map(k => C.U[k].value.image.width);
      const back = []; const cam = W.cam.position.clone(), wide = W.wide; W.wide = true; W.cam.position.set(0, 2.3, 10.5); W.render(); back.push(C.front.some(o => o.visible), W.solids[1].visible); W.cam.position.set(0, 1.6, 8); W.render(); back.push(C.front.every(o => o.visible), W.solids[1].visible); W.wide = wide; W.cam.position.copy(cam);
      G.use(Gfx.LEVELS.simple); W.render(); seen.push(...look(), C.front.some(o => o.visible)); G.use(Gfx.LEVELS[Gfx.FIRST]); W.render(); return { seen, size, back, broken: Object.keys(G.broken) };
    });
    assert.deepEqual(r.seen, [0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0].map(Boolean)); assert.deepEqual(r.size, [1024, 768, 512]); assert.deepEqual(r.back, [false, false, true, false]); assert.deepEqual(r.broken, []);
  });
  // The camera looks down at the court, so all four edges are near: far from the camera, the effect does nothing.
  await step('keeps the edge of the picture as bright as the rest with corner shadows', async () => {
    const r = await p.evaluate(async () => {
      const A = __padel, W = A.world, G = W.gfx, q0 = W.q, was = { mode: A.cfg.mode, drill: A.cfg.drill }, w = 401, h = 225; A.stop(); A.cfg.mode = 'pause'; A.cfg.drill = 'double'; A.setView('play'); A.stop(); const box = W.box.slice(); A.newRally(917); A.start(); for (let i = 0; i < 4000 && A.S.st !== 'freezeA'; i++) A.step(1 / 60);
      const shot = async ao => { G.use({ ...Gfx.LEVELS.simple, ao }); await W.ready(); W.q = 1; W.size(w, h); A.draw(1 / 60); W.cam.position.set(4, 3, 9); W.cam.lookAt(4.9, 0, 9.9); W.cam.updateMatrixWorld(); const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W.r.domElement.width; c.height = W.r.domElement.height; W.render(); x.drawImage(W.r.domElement, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
      await shot(true); const off = await shot(false), on = await shot(true), n = off.width, m = off.height, sum = (d, x0, y0, x1, y1) => { let s = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s += d.data[4 * (y * n + x)] + d.data[4 * (y * n + x) + 1] + d.data[4 * (y * n + x) + 2]; return s; }, part = (...a) => sum(on, ...a) / sum(off, ...a);
      const o = { size: [n, m], top: part(0, 0, n, 2), bottom: part(0, m - 2, n, m), left: part(0, 0, 2, m), right: part(n - 2, 0, n, m), all: part(0, 0, n, m), changed: on.data.some((v, i) => Math.abs(v - off.data[i]) > 8), broken: Object.keys(G.broken) };
      W.q = q0; W.size(...box); G.use(Gfx.LEVELS[Gfx.FIRST]); Object.assign(A.cfg, was); await W.ready(); W.render(); return o;
    });
    const t = JSON.stringify(r); assert.deepEqual(r.broken, []); assert.ok(r.changed, 'the corner shadows change nothing: ' + t); assert.ok(r.size.every(v => v % 2), 'an odd size: only then the last line has no neighbour: ' + t); for (const k of ['top', 'bottom', 'left', 'right']) assert.ok(r[k] > r.all - 0.08, `the ${k} edge is dark: ${t}`); return `top ${r.top.toFixed(2)}, bottom ${r.bottom.toFixed(2)}, left ${r.left.toFixed(2)}, right ${r.right.toFixed(2)}`;
  });
  await step('shows the felt ball and the free hand only with physical light, and the bounces on the flight line always', async () => {
    const r = await p.evaluate(async () => {
      const A = __padel, W = A.world, G = W.gfx, eye0 = A.cfg.eye, mode0 = A.cfg.mode, drill0 = A.cfg.drill, out = {}; A.stop(); A.cfg.mode = 'pause'; A.cfg.drill = 'double'; A.setView('play'); A.stop(); A.setEye('pano'); const render = W.render; W.render = () => {};      // frames are drawn only at the end: on a processor each one costs a second
      for (const level of ['high', 'simple']) {
        G.use(Gfx.LEVELS[level]); await W.ready(); A.newRally(917); A.start(); const H = A.fp.h, D = H.d, o = H.side === 'L' ? 'R' : 'L', q = out[level] = { deep: 0, reach: 0, up: -9, n: 0 }; let spots = false;
        for (let i = 0; i < 3000 && A.S.st !== 'review'; i++) {
          if (A.S.st === 'freezeA') { if (!spots) { A.draw(1 / 60); spots = true; q.fine = !!W.fine; q.felt = W.ball.geometry.attributes.lay !== undefined; q.line = W.path1.visible && W.path1.n > 20; q.bounces = W.bounces.filter(m => m.visible).length; q.events = A.S.long.events.filter(e => e.t < A.S.miss && /floor|side|back/.test(e.type)).length; } A.chooseSpot(A.S.spots.findIndex(z => z.good)); A.choosePhase(A.S.r.best.phase); } if (A.S.st === 'freezeB') A.confirmShot();
          A.step(1 / 60); A.draw(1 / 60); if (!H.live || A.S.st === 'review' || i % 4) continue; const at = b => new THREE.Vector3().copy(D.P[D.id[o + b]]).applyMatrix4(H.bones[D.id[o + b]].matrixWorld), hand = at('hand'); q.n++; q.deep = Math.max(q.deep, H.depth('L'), H.depth('R')); q.reach = Math.max(q.reach, at('arm').distanceTo(hand) / (D.rest[o].l1 + D.rest[o].l2)); q.up = Math.max(q.up, hand.applyMatrix4(W.cam.matrixWorldInverse).y);
        }
        A.draw(1 / 60); render.call(W); q.contact = W.bounces.some(m => m.visible && m.userData.e.type === 'hit');
      }
      W.render = render; G.use(Gfx.LEVELS[Gfx.FIRST]); A.cfg.mode = mode0; A.cfg.drill = drill0; A.setEye(eye0); await W.ready(); W.render(); return { ...out, broken: Object.keys(G.broken) };
    });
    assert.deepEqual([r.high.fine, r.high.felt, r.simple.fine, r.simple.felt], [true, true, false, false]); for (const q of [r.high, r.simple]) { assert.ok(q.line, 'no flight line'); assert.ok(q.events > 1); assert.equal(q.bounces, q.events); assert.ok(q.contact, 'no contact mark in the review'); }
    assert.ok(r.high.n > 20 && r.simple.n === 0); assert.ok(r.high.deep < 0.002, `a hand is ${r.high.deep} m inside the racket head`); assert.ok(r.high.reach < 1.03, `the free arm is ${r.high.reach} of its length`); assert.ok(r.high.up > -0.6, 'the free hand never comes into view'); assert.deepEqual(r.broken, []); return `free hand up to ${r.high.up.toFixed(2)} m`;
  });
  for (const [half, from, to] of [['first', 0, 2], ['second', 2, 99]]) await step(`changes the surroundings with the location, ${half} half`, async () => {
    const r = await p.evaluate(async ([from, to]) => {
      const W = __padel.world, G = W.gfx, was = [__padel.cfg.place, !!__padel.cfg.night], out = {}, mem = [], list = Places.LIST.slice(from, to), old = () => W.placed.group.children.filter(o => !W.placed.flood.includes(o)).map(o => o.visible); G.use(Gfx.LEVELS.high);
      for (let k = 0; k < 2; k++) { for (const pl of list) for (const n of k ? [true] : [true, false]) { W.setPlace(pl, n); await W.ready(); W.render(); out[pl + n] = [!!W.land, !!W.land && W.land.children.length > 9, old().some(Boolean), W.scene.children.filter(o => o === W.land).length, W.scene.fog.far > 300]; } mem.push(W.r.info.memory.geometries, W.r.info.memory.textures); }
      W.setPlace(...was); G.use(Gfx.LEVELS[Gfx.FIRST]); await W.ready(); return { out, mem, list, broken: Object.keys(G.broken) };
    }, [from, to]);
    // the limits are 3 geometries and 2 textures for each location of the second round
    const n = r.list.length; assert.ok(n >= 2); assert.equal(Object.keys(r.out).length, n * 2); for (const [k, v] of Object.entries(r.out)) assert.deepEqual(v, [true, true, false, 1, true], k); assert.ok(r.mem[2] <= r.mem[0] + 3 * n && r.mem[3] <= r.mem[1] + 2 * n, `memory grows: ${r.mem}`); assert.deepEqual(r.broken, []); return `${r.list.join(' ')}, memory ${r.mem.join(' ')}`;
  });
  await step('keeps the last of two quick choices of a location, and returns the simple surroundings in Basic graphics', async () => {
    const r = await p.evaluate(async () => {
      const W = __padel.world, G = W.gfx, was = [__padel.cfg.place, !!__padel.cfg.night], old = () => W.placed.group.children.filter(o => !W.placed.flood.includes(o)).map(o => o.visible); G.use(Gfx.LEVELS.high);
      W.setPlace('sea', true); W.setPlace('club', false); await W.ready(); const last = W.land && G.real.land.where.place;      // the second choice came while the first one was loading
      G.use(Gfx.LEVELS.simple); W.render(); const simple = [!!W.land, old().every(Boolean), W.scene.fog.far < 300]; W.setPlace(...was); G.use(Gfx.LEVELS[Gfx.FIRST]); await W.ready(); W.render(); return { last, simple, broken: Object.keys(G.broken) };
    });
    assert.equal(r.last, 'club'); assert.deepEqual(r.simple, [false, true, true]); assert.deepEqual(r.broken, []);
  });
  await step('prepares another time of day before it shows it, and holds the rally meanwhile', async () => {
    const r = await p.evaluate(async () => {
      const A = __padel, W = A.world, G = W.gfx, R = W.r, night = !!A.cfg.night, place = A.cfg.place, nap = t => new Promise(ok => { setTimeout(ok, t); }), out = { async: W.warm.async, built: [], seen: 0 }, draw = W.render; A.stop(); G.use(Gfx.LEVELS.balanced); await W.ready();
      const go = n => W.warm.change(() => W.setPlace(place, n), { ...Gfx.LEVELS.balanced, place, night: n }); A.setView('play'); A.newRally(3); A.start(); await nap(60); const t0 = A.S.t; let shown = 0; W.render = function () { if (W.warm.busy) shown++; return draw.call(W); };
      const job = go(!night), held = []; while (W.warm.busy) { held.push(A.S.t); await nap(15); } await job; A.stop(); W.render = draw; out.held = held.length > 1 && held.every(t => t === held[0]) && held[0] - t0 < 0.5; out.shown = shown;
      for (let i = 0; i < 2; i++) { const n = R.info.programs.length; W.render(); out.built.push(R.info.programs.length - n); } out.night = G.real.lamps[0].visible === !night && G.real.sun.visible === night;
      // surroundings that load late: the bloom gets new sources after the preparation
      { const n = new Set(R.info.programs); G.post.onPlace(place, !night); W.render(); out.late = R.info.programs.filter(q => !n.has(q)).length; }
      // three clicks in sequence: the last one stays, the first two stop halfway
      go(night); go(!night); await go(night); out.last = G.real.lamps[0].visible === night && !W.warm.busy; W.render(); out.broken = Object.keys(G.broken); G.use(Gfx.LEVELS[Gfx.FIRST]); await W.ready(); return out;
    });
    assert.equal(r.shown, 0, 'a half-ready picture was drawn'); assert.ok(r.held, 'the rally went on behind a still picture'); assert.ok(r.night && r.last); if (r.async) assert.deepEqual(r.built, [0, 0], 'a program was built inside a frame'); if (r.async) assert.equal(r.late, 0, 'late surroundings built a program inside a frame'); assert.deepEqual(r.broken, []); return r.async ? 'background programs' : 'no background programs here';
  });
  await step('holds the racket with a real arm in first person, and with the simple arm in Basic graphics', async () => {
    const r = await p.evaluate(async () => {
      const A = __padel, W = A.world, G = W.gfx, C = W.cam, hs0 = A.fp.hs, eye0 = A.cfg.eye, seen = []; let deep = 0, grip = 0, bad = 0, n = 0; A.stop(); G.use(Gfx.LEVELS.high); await W.ready(); const F = A.fp, H = F.h, V = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(C.matrixWorld); C.updateMatrixWorld();
      F.show(true); seen.push(F.g.m.visible, H.m.visible, H.racket.m.visible);
      for (let i = 0; i < 240; i++) { const a = i / 38, hand = V(0.6 * Math.sin(a), -0.3 + 0.6 * Math.sin(a * 1.7), -0.6 + 0.2 * Math.cos(a)), dir = V(0.4 * Math.sin(a), 1, -0.3).sub(C.position).normalize(), normal = V(0.3, 0, 1).sub(C.position); F.set({ hand, q: Figures.turnOf(dir, normal) }, V(0.62 * hs0, -0.95, -0.16), 50 + i / 60, V(0.4 * hs0, -0.7, -0.12), V(0.8 * hs0, -0.6, 0.1).sub(C.position));
        const D = H.d, L = H.side, k = D.rest[L], h = new THREE.Vector3(0, 0.05, 0).applyQuaternion(H.racket.racket.quaternion).add(hand), wrist = new THREE.Vector3().copy(D.P[D.id[L + 'hand']]).applyMatrix4(H.bones[D.id[L + 'hand']].matrixWorld); n++; grip = Math.max(grip, h.distanceTo(new THREE.Vector3().copy(k.palm).applyQuaternion(H.q[D.id[L + 'hand']]).add(wrist))); if (i % 6 === 0) deep = Math.max(deep, H.depth(L)); if (H.bones.concat(H.racket.bones).some(b => !b.matrixWorld.elements.every(Number.isFinite))) bad++; }
      F.show(false); seen.push(F.g.m.visible, H.m.visible, H.racket.m.visible); G.use(Gfx.LEVELS.simple); F.show(true); seen.push(F.g.m.visible, H.m.visible, H.racket.m.visible); G.use(Gfx.LEVELS[Gfx.FIRST]); A.cfg.eye = eye0; W.render(); return { seen, deep, grip, bad, n, side: H.side === (hs0 < 0 ? 'L' : 'R') };
    });
    assert.deepEqual(r.seen, [0, 1, 1, 0, 0, 0, 1, 0, 0].map(Boolean)); assert.ok(r.side, 'the arm is on the wrong side'); assert.equal(r.bad, 0); assert.ok(r.deep < 0.002, `the hand is ${r.deep} m inside the racket head`); assert.ok(r.grip < 0.06, `the hand is ${r.grip} m from the handle`);
    return `${r.n} poses, hand up to ${(r.grip * 1000).toFixed(0)} mm from the handle centre`;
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
  await step('plays every listening exercise and keeps the result', async () => {
    const r = await p.evaluate(async () => {
      const A = __padel, wait = ms => new Promise(f => setTimeout(f, ms)), out = {}, was = A.cfg.sound; A.cfg.sound = true; Sound.set(true); Sound.mode('focus'); const mix = Sound.mixer && Sound.mixer.level('ambience'); Sound.mode('court'); A.setView('home'); document.querySelector('#home [data-view=ears]').click(); const quiet = !Sound.stats().around || !Sound.stats().around.on;
      for (const k of EarsCore.ORDER) {
        document.querySelector(`[data-ear=${k}]`).click(); let hidden = true; await wait(150);
        for (let i = 0; i < EarsCore.SIZE; i++) { hidden = hidden && !document.querySelector('#e-court .src'); document.querySelector(`[data-e="${i % 2}"]`).click(); if (!document.querySelector('#e-court .src') || !document.querySelector('#ears .ok')) hidden = false; document.querySelector('[data-next]').click(); }
        out[k] = [hidden, A.cfg.ears[k], +document.querySelector('#ears .final').firstChild.data]; dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      }
      const menu = document.querySelectorAll('[data-ear]').length, saved = JSON.parse(localStorage.getItem('padel.v1')).ears; A.setView('home'); A.cfg.sound = was; Sound.set(was); return { out, menu, saved, quiet, mix };
    });
    assert.equal(r.menu, 6); assert.ok(r.quiet, 'surroundings play in the exercises'); assert.ok(!(r.mix > 0.25), 'focus: ' + r.mix); for (const k in r.out) { assert.ok(r.out[k][0], k + ': the answer is visible too early'); assert.equal(r.out[k][1], r.out[k][2]); assert.equal(r.saved[k], r.out[k][1]); } return Object.values(r.out).map(q => q[2]).join(' ');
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
    assert.equal(r.lang, lang); assert.deepEqual(r.missing, []); assert.ok(r.topics === 15 && r.n >= 72, JSON.stringify(r)); return `${r.n} answers`;
  });
  // This step is always the last one in its part, and it closes the first page. Two courts in one browser share the software renderer, and a slow computer then does not start the second court in time.
  // It does not wait for the load event: the app can start to build the court before that event, and the event then comes late.
  await step('shows the tour to a new user one time, through a real rally, and stops it with one key', async () => {
    await p.close(); const c = await b.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' }), q = await c.newPage(); q.setDefaultTimeout(60000); q.on('pageerror', e => err.push(e.message)); await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ contentType: 'text/css', body: '' })); await q.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    const open = async () => { await q.goto(url, { waitUntil: 'commit' }); await q.waitForFunction(() => window.__padel && __padel.S && __padel.world && !__padel.world.warm.busy); }, at = s => q.waitForFunction(s => __padel.tour.step === s && !document.querySelector('#tour').hidden, s), seen = [], see = async (s, click) => { await at(s); seen.push(s); if (click) await q.click(click); };
    await open(); await at('hello'); await q.evaluate(() => { const A = __padel, W = A.world; A.stop(); W.render = () => {}; window.__run = () => { for (let i = 0; i < 2000 && /pre|fly|out/.test(A.S.st); i++) A.step(1 / 60); A.draw(1 / 60); }; });
    const nx = '#tour .main', press = async s => { const r = await q.locator(s).boundingBox(); await q.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
    // The dark layer has a hole for the control of the step. All other controls ignore the mouse, a script and the keys.
    const cut = async why => { const now = () => q.evaluate(() => JSON.stringify([__padel.cfg, __padel.S.st, __padel.S.spot, document.querySelector('#settings').open, document.querySelector('#home').hidden, __padel.tour.step])), a = await now(); for (const s of ['#gear', '#views [data-view=theory]']) await press(s); await q.evaluate(() => document.querySelector('#gear').click()); for (const k of ['l', 'n', 'v', 'r', 'Backspace']) await q.keyboard.press(k); assert.equal(await now(), a, why + ': a control outside the step operates'); assert.ok(await q.evaluate(() => !document.querySelector('#tour-dark').hasAttribute('hidden') && document.querySelector('#tour-dark .veil').getBoundingClientRect().width === innerWidth), why + ': the screen is not dark'); };
    const bright = s => q.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, h = [...document.querySelectorAll('#tour-dark mask rect[rx]')].filter(e => { const b = [e.x, e.y, e.width, e.height].map(v => v.baseVal.value); return x > b[0] && x < b[0] + b[2] && y > b[1] && y < b[1] + b[3]; }).pop(); return !!h && h.getAttribute('fill') === '#000'; }, s);
    await cut('hello');
    // A new user selects the language on the first card, with the mouse and with the keyboard. The tour does not move.
    const talk = () => q.evaluate(() => [I18n.lang, JSON.parse(localStorage.getItem('padel.v1')).lang, document.querySelector('#tour-h').textContent, document.activeElement.dataset.lang, __padel.tour.step].join()), hi = l => q.evaluate(l => I18n.DICT[l].ui['Добро пожаловать!'], l);
    await q.click('#tour [data-lang=es]'); assert.equal(await talk(), `es,es,${await hi('es')},es,hello`); await q.focus('#tour [data-lang=en]'); await q.keyboard.press('Enter'); assert.equal(await talk(), `en,en,${await hi('en')},en,hello`);
    await see('hello', nx); await at('level'); await q.waitForTimeout(700); assert.deepEqual([await bright('#home .level'), await bright('#home .next .main')], [true, false]); await cut('level'); await press('#home .next .main'); assert.equal(await q.evaluate(() => __padel.tour.step), 'level');
    const tabs = []; for (let k = 0; k < 9; k++) { await q.keyboard.press('Tab'); tabs.push(await q.evaluate(() => document.activeElement.closest('#tour') ? 'card' : document.activeElement.closest('#home .level') ? 'level' : 'other')); } assert.deepEqual([...new Set(tabs)].sort(), ['card', 'level'], 'Tab leaves the step'); await see('level', nx); await see('court', '#home .next .main'); await at('start'); await q.waitForTimeout(700); assert.deepEqual([await bright('#variant'), await bright('#spin'), await bright('#start [data-d]:not([data-d=serve])')], [true, true, false]); await q.selectOption('#variant', 'wall'); await q.selectOption('#spin', 'flat'); await press('#start [data-d]:not([data-d=serve]) >> nth=0'); assert.deepEqual(await q.evaluate(() => [__padel.cfg.variant.serve, __padel.cfg.spin, __padel.cfg.drill, __padel.tour.step]), ['wall', 'flat', 'serve', 'start'], 'the settings of the set'); await q.selectOption('#spin', 'mix'); await q.evaluate(() => document.activeElement.blur()); const stops = []; for (let k = 0; k < 6; k++) { await q.keyboard.press('Tab'); stops.push(await q.evaluate(() => { const e = document.activeElement; return e.id || (e.matches('[data-go]') ? 'go' : e.dataset.tour || e.tagName); })); } assert.deepEqual(stops, ['lvl', 'variant', 'spin', 'go', 'skip', 'lvl'], 'Tab in the settings of the set: ' + stops); await see('start'); await q.evaluate(() => { __padel.newRally(7, 'wall'); }); await q.click('#start [data-go]'); await see('watch'); await q.evaluate(() => __run()); await see('ball', nx); await at('spot'); await q.waitForTimeout(700); assert.deepEqual([await bright('#dock'), await bright('#mapbox'), await bright('#hud')], [true, true, false]); await cut('spot'); await see('spot'); await q.click(`[data-spot="${await q.evaluate(() => __padel.S.spots.findIndex(s => s.good))}"]`); await see('time'); await q.click(`[data-phase=${await q.evaluate(() => __padel.S.r.best.phase)}]`); await q.evaluate(() => __run()); await see('shot', '[data-shot="0"]'); await see('part', '[data-part="1"]'); await q.click('#dock [data-hit]'); await q.evaluate(() => __run()); await at('review'); await q.waitForTimeout(700); assert.deepEqual([await bright('#sheet'), await bright('#acts')], [true, false]); await cut('review'); await press('#acts [data-go]'); await q.keyboard.press('Space'); assert.equal(await q.evaluate(() => __padel.S.st), 'review', 'the next rally starts in the tour'); await see('review', nx); await at('tools'); await q.click('#lang'); await q.click('#langs [lang=es]'); await q.click('#lang'); await q.keyboard.press('Escape'); assert.equal(await q.evaluate(() => __padel.tour.step), 'tools', 'Escape closes the menu first'); await q.click('#lang'); await q.click('#langs [lang=en]'); await q.click('#gear'); await q.click('#settings .main'); await see('tools', nx); await see('end', nx); assert.ok(await q.evaluate(() => document.querySelector('#tour-dark').hasAttribute('hidden') && !document.querySelector('[data-touring],[data-lit],[data-unlit]')), 'the tour leaves the page dark');
    assert.deepEqual(await q.evaluate(() => [__padel.tour.step, document.querySelector('#tour').hidden, JSON.parse(localStorage.getItem('padel.v1')).tour]), [null, true, 1]); await open(); await q.waitForTimeout(300); assert.equal(await q.evaluate(() => __padel.tour.step), null, 'the tour comes back');
    await q.evaluate(() => __padel.stop()); await q.click('#gear'); await q.click('#again-tour'); await at('hello'); await q.keyboard.press('Escape'); assert.equal(await q.evaluate(() => __padel.tour.step), null); await q.evaluate(() => localStorage.setItem('padel.v1', '{"ui":2,"level":"easy"}')); await open(); await q.waitForTimeout(300); assert.equal(await q.evaluate(() => __padel.tour.step), null, 'a user from before the tour sees it'); await c.close(); return `${seen.length} steps`;
  });
  const [first, ...rest] = steps, mine = new Set(divide(rest.map(s => s.name), parts)[part - 1]); await go(first); for (const s of rest) if (mine.has(s.name) && only.test(s.name)) await go(s);
  await b.close();
})().catch(e => { console.error(`✖ ${br}:`, e.message, ...err); process.exitCode = 1; }).finally(() => { server.close(); setTimeout(() => process.exit(), 500).unref(); });
}
