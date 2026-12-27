/* Twelve test scenarios for the sound. They are the same each time: the same contacts, places, recordings. The game physics calculates the contacts.
   tools/panel.html plays them and tests/browser/scenarios.js checks them. → {id, name, listen, head, events, moves, end} */
(function (root) {
  'use strict';
  const node = typeof require !== 'undefined' && typeof document === 'undefined', P = root.Physics || (node ? require('../js/physics.js') : null), D = root.Drills || (node ? require('../js/drills.js') : null), E = root.SoundEvents || (node ? require('../js/sound-events.js') : null), M = root.Motion || (node ? require('../js/motion.js') : null), V = root.SoundMove || (node ? require('../js/sound-move.js') : null);
  const SEED = 20260, HEAD = { x: 1.9, y: 1.64, z: 6.8, fx: 0, fy: 0, fz: -1, ux: 0, uy: 1, uz: 0 }, v3 = (x, y, z) => ({ x, y, z }), O = v3(0, 0, 0), at = (tr, t) => { const p = P.at(tr, t); return v3(p.x, p.y, p.z); };
  const hit = (t, p, vn, who, more) => ({ kind: 'hit', t, x: p.x, y: p.y, z: p.z, vn, vt: 0, slip: 0.5, q: 1, who, ...more }), fly = (from, v, spin, t0, n) => { const tr = P.simulate(from, v, spin || O); return { tr, L: tr.events.slice(0, n).map(e => ({ ...E.touch(e), t: t0 + e.t })) }; };
  const mine = v3(2.5, 1, 6.2), serve = o => D.makeRally('serve', { seed: 77, side: 'right', hand: 'right', variant: 'body', ...o }), speed = v => Math.hypot(v.x, v.y, v.z), first = q => [hit(0, q.from, speed(q.v) / (1 + E.RACKET_E), 'o1', { slip: speed(q.spin) * P.BALL.r })];
  const MAKE = {
    forehand: ['Gentle forehand', 'Quiet and dull, close to you on the right.', () => [hit(0, mine, 7, 'me')]],
    smash: ['Powerful smash', 'Much louder and brighter than the gentle forehand.', () => [hit(0, v3(2.3, 2.7, 6.2), 24, 'me', { slip: 2 })]],
    slice: ['Slice serve', 'Far hit with light friction, then a low bounce with sand.', () => { const q = serve({ spin: 'slice' }); return [...first(q), ...q.tr.events.slice(0, 2).map(e => E.touch(e))]; }],
    turf: ['Ball drops on turf', 'Each bounce is softer than the one before.', () => { const L = []; let p = v3(1.2, 2.6, 4.6), v = v3(0.3, 0, -0.2), w = O, t = 0; for (let i = 0; i < 7; i++) { const e = P.simulate(p, v, w).events[0]; if (!e || e.surf !== 'floor') break; L.push({ ...E.touch(e), t: t += e.t }); p = v3(e.x, e.y + 1e-3, e.z); v = v3(...e.v1); w = v3(...e.w); } return L; }],
    glass: ['Ball hits the back glass', 'Behind you: deep and short, no ring.', () => fly(v3(1.2, 1.2, 1), v3(0.4, 3.2, 17), O, 0, 2).L],
    double: ['Double glass', 'Bounce, then side glass and back glass close together.', () => { const q = D.makeRally('double', { seed: 991, side: 'right', hand: 'right' }); return [...first(q), ...q.tr.events.slice(0, 4).map(e => E.touch(e))]; }],
    mesh: ['Ball hits the fence', 'Short metal rattle on the right.', () => fly(v3(0, 1.1, 3), v3(15, 2.6, 1), O, 0, 2).L],
    cord: ['Ball clips the net', 'Your hit, a dry tape sound, then a soft bounce.', () => { for (let u = 0; u < 400; u++) { const q = fly(v3(1.5, 0.9, 5), v3(-1, 1 + u * 0.01, -15), O, 0, 3); if (q.tr.events[0].type === 'netcord') return [hit(0, v3(1.5, 0.9, 5), 10, 'me'), ...q.L]; } return []; }],
    run: ['Opponent runs sideways', 'Very quiet steps move from left to right in front of you.', () => [], () => { const tr = M.bake({ t0: -0.2, t1: 2.6, hs: 1, pos: t => ({ x: -3.5 + 7 * Math.min(1, Math.max(0, t / 2)), z: -3 }), look: () => ({ x: 0, y: 1, z: 6 }), base: { x: 0, z: 1 }, k: 0.55, splits: [], hits: [] }); return V.feet(tr.steps.filter(s => s.t > 0), 'o1', SEED); }],
    pass: ['Fast ball passes your head', 'Hit in front, short air sound at your ear, glass behind.', () => { const a = v3(1, 1.9, -5), q = fly(a, v3(0.62, 1.7, 33), O, 0, 1); return [hit(0, a, 23, 'o1'), ...q.L]; }, () => { const q = P.simulate(v3(1, 1.9, -5), v3(0.62, 1.7, 33), O); return V.passes(t => at(q, t), () => HEAD, 0, q.events[0].t, [0], SEED); }],
    serve: ['Serve and return', 'Serve, bounce, your return, bounce on the other side.', () => { const q = serve(), b = q.tr.events[0].t, t = b + 0.3, p = at(q.tr, t); return [...first(q), E.touch(q.tr.events[0]), hit(t, p, 13, 'me', { q: 0.95 }), ...fly(p, v3(-1.2, 5.2, -14), O, t, 1).L]; }],
    ladder: ['Six hits, soft to hard', 'Each hit is louder and brighter, then one soft hit.', () => [6, 9, 13, 18, 24, 6].map((vn, i) => hit(i * 0.8, i % 2 ? v3(-1.5, 1.2, -6) : mine, vn, i % 2 ? 'o1' : 'me'))],
  };
  const ORDER = Object.keys(MAKE);
  // Contact numbers and the seed, as in a rally: they decide which recording plays
  function build(id) {
    const [name, listen, ball, move] = MAKE[id], nth = {}, prev = {}, events = ball().map((e, i) => { const q = { ...e, id: `${id}:${i}`, seed: SEED, nth: nth[e.kind] = (nth[e.kind] === undefined ? -1 : nth[e.kind]) + 1, prev: prev[e.kind] }; prev[e.kind] = q; return q; }), moves = move ? move() : [];
    return { id, name, listen, head: HEAD, events, moves, end: Math.max(...events.concat(moves).map(e => e.t)) + 0.8 };
  }
  root.Scenarios = { ORDER, build, HEAD }; if (typeof module !== 'undefined' && module.exports) module.exports = root.Scenarios;
})(typeof self !== 'undefined' ? self : globalThis);
