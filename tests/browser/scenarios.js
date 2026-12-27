// Twelve scenarios in the real audio engine of the browser: there is sound, it is on time, the replay is the same, no clicks and no overload. Start: node tests/browser/scenarios.js
const { chromium } = require('playwright'), U = process.env.U || 'http://localhost:8123/';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), err = [], bad = []; const open = async () => { const p = await b.newPage(); p.on('pageerror', e => err.push(e.message)); await p.goto(U + 'tools/panel.html'); return p; };
  const render = (p, ids) => p.evaluate(async ids => {
    const R = 44100, res = {}, wait = ms => new Promise(f => setTimeout(f, ms));
    async function draw(id, out) {
      const s = Scenarios.build(id), L = s.events.concat(s.moves).sort((x, y) => x.t - y.t), c = new OfflineAudioContext(2, Math.ceil((s.end + 0.7) * R), R); Sound.out(out); Sound.boot(c); for (let i = 0; i < 200 && (Sound.ready().length < 11 || !Sound.tuned()); i++) await wait(25); Sound.log.length = 0; Sound.listen(s.head);
      const go = e => Sound.play(e.kind, { event: e, pos: { x: e.x, y: e.y, z: e.z }, head: s.head, at: 0.2 + e.t - (e.lead || 0), bus: e.kind === 'hit' ? e.who === 'me' ? 'racketMe' : 'racketOther' : e.kind === 'step' ? 'stepsOther' : e.kind === 'pass' ? 'flight' : 'ball' });
      for (let t = 0; t < s.end + 0.2; t += 0.2) { const part = L.filter(e => e.t >= t - 0.2 && e.t < t); if (!part.length) continue; const q = Math.max(0, t - 0.2 - 0.01); if (q < 0.01) part.forEach(go); else c.suspend(q).then(() => { part.forEach(go); c.resume(); }); }
      const a = await c.startRendering(); return { x: [a.getChannelData(0), a.getChannelData(1)], L, log: Sound.log.filter(e => !e.echo).length, echo: Sound.log.filter(e => e.echo).length, s };
    }
    for (const id of ids) {
      const a = await draw(id, 'phones'), again = await draw(id, 'phones'), sp = await draw(id, 'speakers'); let peak = 0, diff = 0; for (let c = 0; c < 2; c++) for (let i = 0; i < a.x[c].length; i++) { const v = a.x[c][i]; peak = Math.max(peak, Math.abs(v)); diff = Math.max(diff, Math.abs(v - again.x[c][i])); }
      const rms = (x, f, t) => { let e = 0; const i0 = Math.max(0, f * R | 0), i1 = Math.min(x.length, t * R | 0); for (let i = i0; i < i1; i++) e += x[i] * x[i]; return Math.sqrt(e / Math.max(1, i1 - i0)); };
      const on = a.L.map(e => { const d = 0.2 + e.t + Math.hypot(e.x - a.s.head.x, e.y - a.s.head.y, e.z - a.s.head.z) / 343 + Sound.stats().hrtf.delay; return { k: e.kind, db: 20 * Math.log10(Math.max(rms(a.x[0], d, d + 0.03), rms(a.x[1], d, d + 0.03)) + 1e-9), lr: 20 * Math.log10((rms(a.x[1], d, d + 0.03) + 1e-9) / (rms(a.x[0], d, d + 0.03) + 1e-9)) }; });
      // silence before the first sound and at the very end: the tail does not break off
      const lead = Math.max(rms(a.x[0], 0, 0.15), rms(a.x[1], 0, 0.15)), tail = Math.max(...a.x.map(x => Math.abs(x.at(-1)))); const loud = Math.max(...sp.x.map(x => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
      res[id] = { peak, diff, speakers: loud, lead, tail, on, log: a.log, echo: a.echo, n: a.L.length };
    } return res;
  }, ids);
  const P = await open(), ORDER = await P.evaluate(() => Scenarios.ORDER), pages = [P, await open(), await open()], parts = await Promise.all(pages.map((p, i) => render(p, ORDER.filter((_, k) => k % 3 === i)))), res = Object.assign({}, ...parts), db = v => (20 * Math.log10(v + 1e-9)).toFixed(1), want = (ok, t) => { if (!ok) bad.push(t); };
  for (const id of ORDER) {
    const r = res[id]; console.log(id.padEnd(9), 'peak', db(r.peak), 'speakers', db(r.speakers), 'replay', r.diff < 1e-6 ? 'same' : db(r.diff), 'reflections', r.echo, '|', r.on.slice(0, 7).map(q => `${q.k} ${q.db.toFixed(0)}`).join(', '));
    want(r.peak < 0.99 && r.speakers < 0.99, id + ': overload'); want(r.diff < 1e-3, id + ': the replay sounds different'); want(r.lead < 1e-4, id + ': a sound before its event'); want(r.tail < 2e-3, id + ': the tail breaks off'); want(r.log >= r.n, id + ': a sound is missing'); want(r.on.every(q => q.db > (q.k === 'step' ? -80 : -62)), id + ': you cannot hear a contact');
  }
  const L = res.ladder.on.map(q => q.db); want(20 * Math.log10(res.smash.peak / res.forehand.peak) > 8 && res.smash.on[0].db - res.forehand.on[0].db > 5, 'the smash is hardly louder than a soft hit'); want(L[2] > L[0] && L[4] > L[2] && L[3] > L[1], 'the ladder does not rise'); const T = res.turf.on.map(q => q.db); want(T.every((v, i) => !i || v < T[i - 1] + 1.5) && T.at(-1) < T[0] - 6, 'the bounces do not fade');
  want(res.mesh.on[0].lr > 2, 'the mesh on the right does not sound on the right'); want(res.run.on[0].lr < -2 && res.run.on.at(-1).lr > 0, 'the steps do not go from left to right');
  // the live panel: a scenario plays through the schedule, solo mutes the rest
  const live = await (async () => { const p = await open(); await p.click('[data-sc=turf]'); await p.waitForFunction(() => __panel.run && !__panel.run.on, null, { timeout: 15000 }); const a = await p.evaluate(() => ({ n: Sound.log.filter(e => !e.echo && e.kind === 'floor').length, want: __panel.run.s.events.length, clip: __panel.clip, peak: __panel.peak })); if (process.env.SHOT) { await p.setViewportSize({ width: 1440, height: 1000 }); await p.click('[data-sc=double]'); await p.waitForTimeout(1500); await p.screenshot({ path: process.env.SHOT }); } return a; })();
  want(live.n === live.want && !live.clip && live.peak > 0.001, 'panel: ' + JSON.stringify(live)); want(!err.length, 'errors: ' + err.join('; ')); console.log('panel', JSON.stringify(live)); console.log(bad.length ? '✖ ' + bad.join('\n✖ ') : '✔ all twelve scenarios'); await b.close(); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
