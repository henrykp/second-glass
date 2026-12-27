// Скорость: расчёты по шагам, работа процессора на кадр, вызовы отрисовки. node bench.js [упражнение]
const { chromium } = require('playwright'); const U = process.env.U || 'http://127.0.0.1:8123/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on('pageerror', e => console.log('ERR', e.message));
  const t = Date.now(); await p.goto(U); await p.waitForFunction(() => window.__padel && __padel.S && __padel.world && !(__padel.world.warm && __padel.world.warm.busy)); const load = Date.now() - t;
  const out = await p.evaluate(() => {
    const A = __padel, W = A.world, med = a => { a.sort((x, y) => x - y); return [a[a.length >> 1], a[a.length - 1]].map(v => +v.toFixed(2)).join('/'); }, res = {}; A.stop(); A.setView('play'); A.cfg.mode = 'pause'; A.stop();
    const real = W.render.bind(W); const T = f => { const t = performance.now(); f(); return performance.now() - t; };
    for (const d of Object.keys(Drills.DRILLS)) {
      A.cfg.drill = d; const mk = [], st = [], fr = []; let calls = 0;
      for (let s = 1; s <= 6; s++) {
        W.render = () => {}; mk.push(T(() => A.newRally(s * 77))); A.start(); let worst = 0;
        for (let i = 0; i < 2500 && A.S.st !== 'review'; i++) { if (A.S.st === 'freezeA') { if (A.S.spot === null) A.chooseSpot(A.S.spots.findIndex(q => q.good)); A.choosePhase(A.S.r.pair && A.S.r.who === 'pa' ? 'pa' : A.S.r.best.phase); } if (A.S.st === 'freezeB') A.confirmShot(); worst = Math.max(worst, T(() => A.step(1 / 60))); if (i % 6 === 0) fr.push(T(() => A.draw(1 / 60))); }
        st.push(worst); W.render = real;
      }
      const I = W.r.info; I.autoReset = false; A.newRally(77); A.start(); for (let i = 0; i < 80; i++) A.step(1 / 60); A.draw(1 / 60); I.reset(); A.draw(1 / 60); const g = [I.render.calls, I.render.triangles]; I.autoReset = true;
      res[d] = { 'розыгрыш мс (медиана/макс)': med(mk), 'худший шаг мс': med(st), 'кадр без видеокарты мс': med(fr), 'вызовов': g[0], 'треугольников': g[1] };
    }
    return res;
  });
  console.log('загрузка', load); console.table(out); await b.close();
})();
