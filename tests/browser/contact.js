// The hit point of each player: where the ball is relative to the body and does the racket reach it. node contact.js [left|right] [hand of the opponents] [how many]
const { chromium } = require('playwright'); const [hand = 'left', foe = 'right', show = 6] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 600, height: 400 } }); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(process.env.U || 'http://127.0.0.1:8123/'); await p.waitForFunction(() => window.__padel && __padel.S && __padel.world && !(__padel.world.warm && __padel.world.warm.busy));
  console.log(hand, foe, await p.evaluate(([hand, foe, show]) => {
    const A = __padel, W = A.world, R = {}, med = a => a.sort((x, y) => x - y)[a.length >> 1]; A.stop(); A.setView('play'); A.stop(); W.render = () => {}; A.cfg.mode = 'pause'; A.cfg.hand = hand; A.cfg.foeL = A.cfg.foeR = foe; A.people();
    const look = (who, k, t, ball, id) => {
      A.S.t = t - 0.5; A.draw(0); A.S.t = t; A.draw(0); const G = A.fig[k].g, hs = A.fig[k].hs, q = G.racket.quaternion, V3 = ball.constructor === Object ? G.racket.position.constructor : null, c = new V3(ball.x, ball.y, ball.z), head = new V3(0, 0.3, 0).applyQuaternion(q).add(G.racket.position), hip = A.here(k, t), f = k[0] === 'o' ? 1 : -1, front = (ball.z - hip.z) * f, side = -(ball.x - hip.x) * f * hs, arm = G.racket.position.distanceTo(G[(hs < 0 ? 'L' : 'R') + 'hand'].position), n = Math.abs(new V3(0, 0, 1).applyQuaternion(q).z);
      (R[who] = R[who] || []).push({ miss: head.distanceTo(c), arm, front, side, y: ball.y, n, id });
    };
    for (const d of Object.keys(Drills.DRILLS)) for (let s = 1; s <= 30; s++) {
      A.cfg.drill = d; A.setEye('back'); A.newRally(s * 53); A.start(); const slot = s % 3; A.S.slot = slot;
      for (let i = 0; i < 4000 && A.S.st !== 'review'; i++) { if (A.S.st === 'freezeA') { if (A.S.spot === null) A.chooseSpot(A.S.spots.findIndex(q => q.good)); A.choosePhase(A.S.r.pair && A.S.r.who === 'pa' ? 'pa' : A.S.r.best.phase); } if (A.S.st === 'freezeB') A.confirmShot(); A.step(1 / 60); }
      const X = A.S, id = d + ' ' + s + ' ' + slot; look('first hit of the opponent', 'o1', 0, X.r.from, id); if (X.contact) look(X.by === 'pa' ? 'partner' : 'me', X.by, X.contact.t, X.contact.ball, id); const h = X.our && X.our.result.hit; if (h) look('reply of the opponent', h.i ? 'o2' : 'o1', X.contact.t + h.t, h, id + ' ' + h.code);
    }
    return Object.entries(R).map(([k, L]) => { const bad = L.filter(x => x.miss > 0.15 || x.front < -0.1); return `\n${k}: ${L.length}, racket misses by >15 cm ${L.filter(x => x.miss > 0.15).length}, ball behind the back ${L.filter(x => x.front < -0.1).length}, inside the torso ${L.filter(x => Math.abs(x.side) < 0.2 && Math.abs(x.front) < 0.25 && x.y < 1.8).length}, median miss ${med(L.map(x => x.miss)).toFixed(2)}\n   ` + bad.sort((a, b) => b.miss - a.miss).slice(0, +show).map(x => `${x.id}: miss ${x.miss.toFixed(2)} forwards ${x.front.toFixed(2)} sideways ${x.side.toFixed(2)} height ${x.y.toFixed(2)}`).join('\n   '); }).join('');
  }, [hand, foe, show])); await b.close();
})();
