/* A long rally: exchanges in a row, up to five hits for each side. An exchange is a rally of drills.js: it starts at the hit of an opponent and has one hit of our side.
   This file connects them: where the two pairs go after a hit, which ball the opponents send back from their position, and when the rally ends.
   It has no DOM, so the tests can play full rallies. */
(function (root) {
  'use strict';
  const D = root.Drills || require('./drills.js'), P = root.Physics || require('./physics.js'), { clamp, DRILLS } = D;
  const MAX = 5;                             // hits of our side
  const NET = 3.2, BASE = 7.6, SIDE = 2.4;   // our places: at the net, at the back, and how far from the middle
  const NEAR = 5.2, HALF = 6.7;              // nearer than NEAR we have the net; between NEAR and HALF the opponents find us on the way

  /* The strength of the opponents. medium has the limits of the other drills.
     miss: how often they fail when the ball is very difficult. They never fail on the return of the serve, because then there is no rally. like: how much more often they select a ball than a medium opponent. */
  const FOES = {
    easy:   { name: 'Слабые', ...D.FOE, react: 0.36, v: 3.5, back: 2.8, reach: 0.92, miss: 0.16, run: 2.7, like: { glass: 1.6, body: 1.5, mine: 1.5, short: 1.8, feet: 0.5, wide: 0.5, close: 0.6, deep: 0.5, sideBack: 0.5, backSide: 0.5 } },
    medium: { name: 'Средние', ...D.FOE, miss: 0.12, run: 3, like: {} },
    strong: { name: 'Сильные', ...D.FOE, react: 0.27, v: 4.2, back: 3.5, reach: 1.05, miss: 0.05, run: 3.5, like: { glass: 0.7, body: 0.7, mine: 0.7, short: 0.3, feet: 1.6, wide: 1.5, close: 1.5, deep: 1.6, sideBack: 1.5, backSide: 1.5 } },
  };

  /* The balls of the opponents come from the tables of the other drills, so the review can use their tips.
     w: how often. at: our place when they hit. pa: a ball for the partner. above: they must be at the net and hit from above. far: they must be away from the net. hz: the usual place of their hit, for the flight time. */
  const V = (kind, id, more) => ({ id, kind, ...DRILLS[kind].variants[id], ...more });
  const PA = { glass: { name: 'Мяч в стекло на стороне партнёра', x: [-3.2, -0.9], z: [6.8, 7.8], T: [0.8, 1.0], walls: ['back'], who: 'pa' } };
  const ANY = { net: { name: 'Обычный ответ соперника', x: [0.6, 3.4], z: [3.6, 7], T: [0.95, 1.25] }, back: { name: 'Обычный ответ соперника', x: [0.6, 3.4], z: [5.6, 8], T: [0.95, 1.3] } };
  // Not here: the fast ball behind the back. In a long rally almost no place of our pair permits a good hit of it.
  const BALLS = [
    V('net', 'body', { at: 'net', w: 13, hz: -7.8 }), V('net', 'feet', { at: 'net', w: 14, hz: -7.8 }), V('net', 'wide', { at: 'net', w: 9, hz: -7.8 }), V('net', 'first', { at: 'way', w: 40, hz: -7.8 }),
    V('over', 'short', { at: 'net', w: 13, far: true, hz: -7.8 }), V('over', 'mid', { at: 'net', w: 18, far: true, hz: -7.8 }), V('over', 'deep', { at: 'net', w: 20, far: true, hz: -7.8 }),
    V('pair', 'mine', { at: 'net', w: 11, hz: -7.8 }), V('pair', 'centre', { at: 'net', w: 9, hz: -7.8 }), V('pair', 'pulled', { at: 'net', w: 60, pa: true, hz: -7.8 }), V('pair', 'lobPa', { at: 'net', w: 110, pa: true, far: true, hz: -7.8 }),
    V('back', 'glass', { at: 'back', w: 26, hz: -3.4 }), V('back', 'close', { at: 'back', w: 20, hz: -3.4 }), V('back', 'high', { at: 'back', w: 40, above: true, hz: -4.4 }),
    V('double', 'sideBack', { at: 'back', w: 10, hz: -3.4 }), V('double', 'backSide', { at: 'back', w: 10, hz: -3.4 }), V('double', 'sideOnly', { at: 'back', w: 6, hz: -3.4 }),
    { id: 'paGlass', kind: 'back', ...PA.glass, at: 'back', w: 130, pa: true, hz: -3.4 },
  ];
  const SOON = 0.55;                         // no ball needs a hit earlier than this: the player must read it and prepare the racket
  const mid = a => (a[0] + a[1]) / 2;
  const placeOf = z => z < NEAR ? 'net' : z < HALF ? 'way' : 'back';

  // The first exchange: a serve with a random spin. The user selects the spin only in the drill for the return. foe: the strength of the opponents.
  function start(opt) {
    const r = D.makeRally('long', { ...opt, spin: 'mix' }); r.long = true; r.foe = FOES[opt.foe] || FOES.medium; r.by = 0; r.n = 1; r.lobs = 0; r.tr.foesUp = true; return r;
  }

  /* Where our pair goes after its hit. A pair at the net keeps it. From the back it goes forward behind a lob, a chiquita, or any ball that sends the opponents to their glass. */
  function after(ral, c, id, our) {
    const res = our.result, h = res.hit, s = D.SHOTS[id], held = c.player.z < NEAR, push = res.value > 0.4 && (s.go || !h || h.z < D.DEEP);
    const net = !s.glass && (held || push), z = net ? NET : BASE;
    return { net, held, z, me: { x: ral.sx * SIDE, z }, pa: { x: -ral.sx * SIDE, z } };
  }

  // The place of the opponent who does not hit: if the other one comes near, they move to the free side.
  const aside = (o, hitter) => Math.abs(o.x - hitter.x) < 2.6 ? clamp(hitter.x + (hitter.x > 0 ? -3.6 : 3.6), -3.4, 3.4) : o.x;

  // The opponents remember the lobs of the rally: at the net they wait deeper after each one, and they expect the next one. Each other shot of our side makes them forget half a lob.
  const waitZ = lobs => -(2.9 + 0.7 * lobs);
  /* Where the opponents go after their own hit from the point h. A lob, or a ball to a pair at the back, takes them to the net. */
  function theirs(ral, h, opps, us, lob, lobs, foe) {
    const near = h.z > D.DEEP, up = near || lob || us !== 'net', z = up ? waitZ(lobs) : -BASE;
    const left = opps[0].x < opps[1].x ? 0 : 1;      // they do not change sides
    foe.ready = lobs; return opps.map((o, i) => ({ x: o.x, z: o.z, to: { x: i === left ? -2.3 : 2.3, z }, v: foe.run, delay: 0.3 }));
  }

  /* The next exchange. o: { ral, contact, shot, our: the result of our hit, me, pa, opps: the places of all players at the hit of the opponent }.
     It is a generator: each step takes some milliseconds, and the game does one step in each frame while the ball flies to the opponents.
     The answer is { ral }, or { miss: trajectory } if the opponent fails. */
  function* next(o) {
    const { ral, our, me, pa, opps } = o, h = our.result.hit, foe = { ...ral.foe, ready: 0 }, n = ral.n + 1, seed = (ral.seed ^ Math.imul(n, 0x9e3779b1) ^ Math.round(h.t * 1000)) >>> 0, r = D.rng(seed), sx = ral.sx;
    const lobs = o.shot === 'lob' ? Math.min(2, ral.lobs + 1) : Math.max(0, ral.lobs - 0.5), from = { x: h.x, y: Math.max(h.y, P.BALL.r), z: Math.min(h.z, -0.35) }, us = placeOf((me.z + pa.z) / 2), near = h.z > D.DEEP;
    if (ral.n > 1 && r() < foe.miss * clamp((our.result.value - 0.55) / 0.4, 0, 1)) { const tr = miss(from, sx); if (tr) return { miss: tr, seed }; }
    const L = BALLS.filter(b => (b.at === us || us === 'way' && b.at === 'back' && !b.pa) && !(b.far && near) && !(b.above && !(near && h.y > 1.9))).map(b => ({ ...b, k: b.w * (foe.like[b.id] || 1) * (us === 'way' && b.at === 'back' ? 0.5 : 1), bad: 0 }));
    const pick = () => { const M = L.filter(b => b.bad < 4); if (!M.length) return null; let v = r() * M.reduce((a, b) => a + b.k, 0); for (const b of M) if ((v -= b.k) <= 0) return b; return M[0]; };
    for (let i = 0; i < 60; i++) {
      const b = i < 30 ? pick() : null, ball = b || ANY[us === 'net' ? 'net' : 'back'], A = ball.pass || ball, target = { x: sx * r.in(...A.x), z: r.in(...A.z) }; if (ball.pass) target.y = r.in(...A.y);
      // The tables give the flight time from the usual place of the opponent. A longer way takes more time, and each new attempt is slightly slower.
      const usual = b ? Math.abs(b.hz - mid(A.z)) : 11, far = Math.hypot(target.x - from.x, target.z - from.z), T = r.in(...ball.T) * (ball.lob ? 1 : clamp(far / usual, 0.95, 1.5)) * (1 + 0.02 * i);
      const lob = !!ball.lob, spinR = lob ? r.in(-6, 0) : r.in(-9, 3), spin = P.spinFor(from, target, spinR), a = P.aimTime(from, target, T, spin); if (a.netY < P.netHeight(0) + 0.1) { if (b) b.bad += 0.25; continue; }
      const tr = P.simulate(from, a.v, spin), ev = tr.events; if (ev[0].type !== 'floor' || ev[0].z < 0 || ev[0].z > 9.6 || ev.some(e => e.surf === 'mesh' || e.type === 'out')) { if (b) b.bad += 0.25; continue; }
      const walls = ev.slice(1).filter(e => e.type !== 'floor').map(e => e.type); if (ball.walls && walls.join() !== ball.walls.join()) { b.bad += 0.25; continue; }
      const go = theirs(ral, h, opps, us, lob, lobs, foe); tr.foesUp = go[0].to.z > D.DEEP;
      const x = { long: true, foe, by: h.i, n, lobs, spinKind: null, top: spinR, side: 0, foes: ral.foes, kind: 'long', seed, variant: b ? b.id : 'any', name: ball.name, sx, handSide: ral.handSide, from, spin, v: a.v, speed: a.speed, target, tr, walls, phases: D.phasesOf(tr), opps: go, home: { x: me.x, z: me.z }, partner: { x: pa.x, z: pa.z },
        serve: false, back: us === 'net' || !!ball.hold, pair: true, hold: !!ball.hold, lob, read: lob ? 0.7 : D.READ_T };
      const g = D.settling(x, b ? { best: ball.best, late: ball.late, who: b.pa ? 'pa' : ball.who, stand: ball.stand, ball: ball.ball } : {}); let s = g.next(); while (!s.done) { yield null; s = g.next(); }
      if (s.value && !(x.best && x.best.t < SOON)) return { ral: x }; if (b) b.bad++;
    }
    return { miss: miss(from, sx) || P.simulate(from, { x: 0, y: 1, z: 4 }, null, { maxFloor: 2 }), seed };
  }
  // The opponent hits the ball into the net.
  function miss(from, sx) {
    for (let k = 0.9; k > 0.3; k -= 0.06) { const a = P.aimTime(from, { x: sx * 1.5, z: 5 }, 1, null), tr = P.simulate(from, { x: a.v.x * k, y: a.v.y * k * 0.8, z: a.v.z * k }, null, { maxFloor: 2 }); if (tr.events[0] && tr.events[0].type === 'net') return tr; }
    return null;
  }
  const solve = o => { const g = next(o); let s = g.next(); while (!s.done) s = g.next(); return s.value; };

  const api = { MAX, NET, BASE, SIDE, NEAR, HALF, FOES, BALLS, ANY, start, after, aside, next, solve, placeOf, waitZ };
  root.Long = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
