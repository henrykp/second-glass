// Markers: the numbers are exactly on their places and do not touch each other and the partner, the "me" letter is visible under a number. node labels.js [pano|back] [picture]
const { chromium } = require('playwright'); const [eye = 'back', shot] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' }); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(process.env.U || 'http://127.0.0.1:8123/'); await p.waitForFunction(() => window.__padel && __padel.S && __padel.world && !(__padel.world.warm && __padel.world.warm.busy));
  const list = await p.evaluate(eye => {
    const A = __padel, W = A.world, rend = W.render; A.stop(); A.setView('play'); A.stop(); A.setEye(eye); W.render = () => {}; const bad = {}, note = (k, s) => (bad[k] = bad[k] || []).push(s); let n = 0;
    const shown = s => [...document.querySelectorAll(s)].filter(e => e.style.display !== 'none'), at = (e, a) => +e.getAttribute(a);
    const map = tag => { const P = A.S.spots, T = shown('#map text'), num = T.filter(e => /^\d$/.test(e.textContent)), C = shown('#map circle');
      if (num.length !== P.length) note('diagram: numbers ' + tag, id + ' ' + num.length); num.forEach((e, i) => { if (Math.abs(at(e, 'x') - P[i].x) > 0.02 || Math.abs(at(e, 'y') - 0.28 - P[i].z) > 0.02) note('diagram: number not in its place ' + tag, id + ' ' + (i + 1)); for (let j = 0; j < i; j++) if (Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z) < 1.19) note('diagram: numbers ' + tag, id); });
      const pa = T.find(e => 'ПP'.includes(e.textContent)), me = T.find(e => 'ЯY'.includes(e.textContent)), g = C.filter(e => e.getAttribute('fill-opacity')); if (pa) P.forEach((p, i) => { if (Math.hypot(at(pa, 'x') - p.x, at(pa, 'y') - 0.29 - p.z) < 1.05) note('diagram: number and partner ' + tag, id + ' ' + (i + 1)); });
      if (!me || g.length !== 1) note('diagram: no "me" letter ' + tag, id); else { const x = at(me, 'x'), z = at(me, 'y') - 0.288, d = Math.min(...P.map(p => Math.hypot(p.x - x, p.z - z))); if (d < 0.78) note('diagram: letter under a number ' + tag, id + ' ' + d.toFixed(2)); if (Math.hypot(x - at(g[0], 'cx'), z - at(g[0], 'cy')) > 1.1) note('diagram: letter far from the circle ' + tag, id); } };
    const court = tag => W.spots.forEach((g, i) => { if (!g.visible) return; const q = g.userData.s.getWorldPosition(g.position.clone()), p = A.S.spots[i]; if (Math.hypot(q.x - p.x, q.z - p.z) > 0.01) note('court: number not in its place ' + tag, id + ' ' + (i + 1)); if (eye === 'back' && tag === 'choice' && !A.fig.me.g.m.material.transparent) note('court: the player is not translucent', id); });
    let id; for (const d of Object.keys(Drills.DRILLS)) for (let s = 1; s <= 14; s++) { id = d + ' ' + s; A.cfg.mode = 'pause'; A.cfg.drill = d; A.newRally(s * 71); A.start(); n++; let seen = '';
      for (let i = 0; i < 4000 && A.S.st !== 'review'; i++) { const X = A.S; if (X.st === 'freezeA') { for (let j = 0; j < 20; j++) A.draw(1 / 30); map('choice'); court('choice'); A.chooseSpot(X.spots.findIndex(q => q.good)); A.draw(1 / 30); map('after the choice'); A.choosePhase(X.r.pair && X.r.who === 'pa' ? 'pa' : X.r.best.phase); } if (A.S.st === 'freezeB') A.confirmShot(); A.step(1 / 60); }
      A.S.t = A.S.contact ? A.S.contact.t : 1; A.draw(1 / 60); map('review'); A.S.t = A.S.end; A.draw(1 / 60); map('end'); }
    W.render = rend; return { n, bad };
  }, eye);
  console.log(eye, 'rallies', list.n); for (const k in list.bad) console.log(' ', k + ':', list.bad[k].length, list.bad[k].slice(0, 5).join(', '));
  if (shot) for (const [i, [d, s]] of [['serve', 4], ['net', 3], ['double', 2], ['pair', 5]].entries()) { await p.evaluate(([d, s]) => { const A = __padel; A.cfg.drill = d; A.newRally(s * 71); A.start(); for (let i = 0; i < 900 && A.S.st !== 'freezeA'; i++) A.step(1 / 60); for (let i = 0; i < 40; i++) A.draw(1 / 30); }, [d, s]); await p.waitForTimeout(500); await p.screenshot({ path: `${shot}${i}.jpg`, type: 'jpeg', quality: 85 }); }
  await b.close();
})();
