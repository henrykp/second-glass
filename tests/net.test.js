const test = require('node:test'), assert = require('node:assert');
const P = require('../js/physics.js'), D = require('../js/drills.js'), C = require('../js/coach.js');
const all = (kind, v, n = 6) => Array.from({ length: n }, (_, i) => D.makeRally(kind, { seed: 11 + i * 37, side: 'right', hand: 'left', variant: v }));
const count = (a, f) => a.filter(f).length;

test('at the net: the player stays at the net, the ball does not go out', () => {
  for (const v of ['body', 'wide', 'feet']) for (const r of all('net', v)) {
    assert.ok(r.best.stand.z < 6, v + ' ' + r.best.stand.z); assert.equal(r.tr.events[0].type, 'floor');
  }
  assert.ok(count(all('net', 'body'), r => r.best.phase === 'air') >= 5);
  assert.ok(count(all('net', 'first'), r => r.best.stand.z < 6.2) >= 4);
});
test('a smash is good against a short lob, but against a lob over the head it is not better than a bandeja', () => {
  for (const r of all('over', 'short')) { const o = D.shotOptions(r, r.best, 30); assert.ok(['smash', 'topspin'].includes(o.best.id)); assert.ok(Math.max(o.smash.value, o.topspin.value) > o.bandeja.value); }
  let sm = 0, ba = 0; for (const r of all('over', 'deep')) { const c = r.byPhase.air, o = D.shotOptions(r, c, 60); sm += o.smash.value; ba += o.bandeja.value; }
  assert.ok(ba > sm, `bandeja ${ba.toFixed(2)} smash ${sm.toFixed(2)}`);
});
test('with a partner: it is clear whose ball it is where the drill intends it', () => {
  for (const v of ['pulled', 'lobPa']) for (const r of all('pair', v, 4)) assert.equal(r.who, 'pa');
  for (const v of ['cross', 'mine']) for (const r of all('pair', v, 4)) assert.equal(r.who, 'me');
});
test('cover: on the line of the partner and on the free half', () => {
  const c = D.cover({}, { x: -3.4, z: 2.8 }, 1); assert.ok(c.x > 0 && c.x < 1 && Math.abs(c.z - 2.8) < 0.01);
  const d = D.cover({}, { x: -2.4, z: 7.4 }, 1); assert.ok(d.z > 7 && d.x > 0.4);
});
test('a rally is built fast', () => {
  for (const k of ['net', 'over', 'pair']) for (const v in D.DRILLS[k].variants) { const t = Date.now(); all(k, v, 3); assert.ok((Date.now() - t) / 3 < 400, k + ' ' + v); }
});
test('three points: one is the best, the others are clearly worse, the order changes', () => {
  const place = new Set();
  for (const k in D.DRILLS) for (const v in D.DRILLS[k].variants) for (const r of all(k, v, 3)) {
    const s = D.spots(r), val = p => { const b = D.fromStand(r, D.makePath(r.home, p, r.read)).best; return b ? D.worth(r, b) : 0; };
    assert.equal(s.length, 3, k + v); place.add(s.findIndex(p => p.good));
    for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z) >= 1.195);
    if (r.pair) continue;
    const g = s.find(p => p.good); for (const p of s) if (p !== g) assert.ok(val(p) < val(g) * 0.8, `${k} ${v} ${val(p).toFixed(2)} against ${val(g).toFixed(2)}`);
  }
  assert.equal(place.size, 3);
});
test('the ball does not fly through the player: the best point is not on its path', () => {
  for (const [k, v] of [['back', 'glass'], ['back', 'close'], ['double', 'sideBack'], ['double', 'backSide'], ['serve', 'wall'], ['serve', 'body']]) for (const hand of ['left', 'right']) for (let i = 0; i < 5; i++) {
    const r = D.makeRally(k, { seed: 3 + i * 53, side: 'right', hand, variant: v }), path = D.makePath(r.home, r.best.stand, r.read), o = {};
    for (let t = 0.05; t < r.best.t; t += 0.01) { P.at(r.tr, t, o); const p = path.at(t); assert.ok(o.y > 1.8 || Math.hypot(o.x - p.x, o.z - p.z) > 0.33, `${v} ${hand} ${i}`); }
  }
});
/* The lesson and the drill must agree in many rallies, not only in one fixed ball. The lessons say: play a bandeja for a medium lob and keep the net,
   stop and volley on the way to the net, and leave a lob that is too deep. */
const many = (kind, variant, f) => { for (let s = 1; s <= 15; s++) for (const side of ['right', 'left']) for (const hand of ['left', 'right']) f(D.makeRally(kind, { seed: s * 101, side, hand, variant })); };
test('the best place for a medium lob and for the first volley keeps the net', () => {
  for (const [k, v, far] of [['over', 'mid', 7], ['net', 'first', 6.2]]) many(k, v, r => { assert.equal(r.best.phase, 'air', `${k} ${v} ${r.seed}`); assert.ok(r.best.stand.z < far, `${k} ${v} ${r.seed}: ${r.best.stand.z} m from the net`); });
});
test('no answer of these two quiz questions is a good place behind the lesson', () => {
  for (const [k, v] of [['over', 'mid'], ['net', 'first']]) many(k, v, r => { for (const p of D.spots(r)) { const c = D.fromStand(r, D.makePath(r.home, p, r.read)).best, w = c ? D.worth(r, c) / r.best.score : 0; if (p.good) assert.equal(c.phase, 'air'); else assert.ok(w <= 0.75, `${k} ${v} ${r.seed}: ${w.toFixed(2)}`); } });
});
/* The lessons say: hit a flat smash between the opponents, near the net at the highest point, and a bandeja at the height of the eyes.
   The review accepts a target if its value is more than 0.87 of the best one. */
test('the review accepts the targets of the lesson for a short lob: a flat smash between the opponents and a topspin smash straight ahead', () => {
  let n = 0, flat = 0, top = 0, bad = 0;
  many('over', 'short', r => { const c = r.best, best = D.shotOptions(r, c, 24).best.value, ok = (id, x, z) => (D.expected(r, c, id, { x: x * r.sx, z }, 24).value + 0.05) / best > 0.87; n++; assert.equal(D.setFor(c), 'near'); if (ok('smash', 0, -5)) flat++; if (ok('topspin', 2, -5)) top++; if (ok('bandeja', -2, -7.8) || ok('topspin', -3.8, -5)) bad++; });
  assert.ok(flat / n > 0.75, `flat ${flat} of ${n}`); assert.ok(top / n > 0.9, `topspin ${top} of ${n}`); assert.ok(bad / n < 0.1, `other ${bad} of ${n}`);
});
test('a bandeja is best at the height of the eyes, a smash at the highest point', () => {
  const at = (y, z) => ({ ...D.contactQuality({ x: 0.3, y, z, vx: 0, vy: -4, vz: 4 }, { x: 0, z: z + 0.35 }, 1, 0, true, false), ball: { x: 0.3, y, z }, player: { x: 0, z: z + 0.35 }, phase: 'air' });
  const top = (id, z) => [1.7, 1.8, 1.9, 2, 2.1, 2.2, 2.3, 2.4, 2.5].reduce((a, y) => { const q = D.qualityFor(id, at(y, z)); return q > a.q ? { y, q } : a; }, { q: 0 }).y;
  for (const id of ['bandeja', 'vibora']) assert.ok(top(id, 6) <= 1.8, `${id} ${top(id, 6)}`); for (const [id, z] of [['smash', 6], ['smash', 3.5], ['topspin', 3.5]]) assert.ok(top(id, z) >= 2.2, id);
  assert.ok(D.qualityFor('bandeja', at(1.7, 6)) > 0.9 * D.qualityFor('bandeja', at(1.8, 6))); const h = []; many('over', 'mid', r => h.push(r.best.ball.y)); h.sort((a, b) => a - b); assert.ok(h[0] >= 1.6 && h[h.length >> 1] < 2, `median height ${h[h.length >> 1]}`);
});
// Without pauses, a press at the moment t gives the best contact from t + 0.04 s to t + 0.2 s (contactNow in js/main.js).
test('a press at the best moment of a lob in the air gives an overhead, as the button shows', () => {
  for (const v of ['short', 'mid']) many('over', v, r => { const b = r.best, path = D.makePath(r.home, b.stand, r.read); for (const d of [-0.15, -0.1, -0.05, 0]) { const c = D.bestContact(r.tr, b.t + d + 0.04, b.t + d + 0.2, path, r.handSide); c.phase = 'air'; assert.ok(/near|over/.test(D.setFor(c)), `${v} ${r.seed} ${d}: ${D.setFor(c)} at ${c.ball.y.toFixed(2)} m`); } });
  const low = { ball: { y: 1.4, z: 6 }, phase: 'air' }; assert.equal(D.setFor({ ...low, lob: true }), 'over'); assert.equal(D.setFor(low), 'net');
});
test('after a lob over the head the opponents are at the net, and the review accepts the lob of the lesson', () => {
  for (const [k, v, most] of [['over', 'deep', 0.6], ['pair', 'cross', 0.9]]) { let n = 0, lob = 0, list = 0, ok = 0; many(k, v, r => {
    const c = r.best, o = D.shotOptions(r, c, 24); n++; if (o.best.id === 'lob') lob++; if (o.lob.value > o.best.value - 0.07) list++; assert.match(c.phase, /glass/, `${k} ${v} ${r.seed}`); assert.equal(D.foesBack(r, c), false);
    for (const p of D.oppsAt(r, c.t)) assert.ok(p.z > -5.6, `${k} ${v} ${r.seed}: an opponent is ${(-p.z).toFixed(1)} m from the net`); if (o.lob.value + 0.05 > 0.87 * o.best.value) ok++;
  }); assert.ok(lob / n > most && list / n > 0.8 && ok / n > 0.9, `${k} ${v}: the lob is the best answer in ${lob} of ${n} and in the list of the review in ${list}, accepted in ${ok}`); }
  const r = D.makeRally('over', { seed: 101, side: 'right', hand: 'right', variant: 'deep' }); assert.equal(D.foesBack(r, { phase: 'air' }), true); assert.ok(D.oppsAt(r, 1)[0].z < -6);
});
test('the tips for a ball at the feet and for a wide volley agree with the best places', () => {
  const back = [], side = []; many('net', 'feet', r => back.push(r.best.stand.z - r.home.z)); many('net', 'wide', r => side.push((r.best.stand.x - r.home.x) * r.sx)); for (const a of [back, side]) a.sort((x, y) => x - y);
  assert.ok(back[6] > 1.3 && back[53] < 2.3, `two steps back: ${back[6]} to ${back[53]} m`); assert.ok(side[6] > 0.2 && side[53] < 1.1, `a step to the fence: ${side[6]} to ${side[53]} m`);
});
test('the ball after two walls is approximately as slow as after one', () => {
  const speed = (k, v) => { const a = []; many(k, v, r => a.push(r.best.speed)); return a.sort((x, y) => x - y)[30]; }, one = speed('back', 'glass');
  for (const v of ['sideBack', 'backSide']) assert.ok(Math.abs(speed('double', v) / one - 1) < 0.2, `${v} ${speed('double', v).toFixed(1)}, one wall ${one.toFixed(1)} m/s`);
});
test('the timing advice for a set depends on its balls', () => {
  const x = (best, phase, v = 0.3) => ({ best, phase, v }), t = (...a) => C.timing(a);
  assert.match(t(x('floor', 'glass1'), x('floor', null), x('glass1', 'floor')), /после отскока/); assert.match(t(x('air', 'floor'), x('air', 'glass1')), /с лёта/); assert.match(t(x('glass1', 'floor')), /до стекла/); assert.match(t(x('glass2', 'glass1')), /второго стекла/);
  assert.match(t(x('air', 'air'), x('air', 'air'), x('air', 'floor')), /рано или поздно/); assert.match(t(x('glass1', 'floor', 0.2), x('air', 'air', 1), x('air', 'air', 1)), /до стекла/, 'balls with a good moment do not count'); assert.ok(t().length > 10);
});
test('a deep lob stays a ball for the glass, and a ball at the feet a ball after the bounce', () => {
  let n = 0, floor = 0; many('over', 'deep', r => assert.match(r.best.phase, /glass/)); many('net', 'feet', r => { n++; if (r.best.phase === 'floor') floor++; }); assert.ok(floor / n > 0.9, `${floor} of ${n}`);
});
test('a ball after the glass is worth less only where the lesson keeps the net', () => {
  const at = { q: 1, player: { z: 3 } }, w = (r, phase) => D.worth(r, { ...at, phase }), hold = { back: true, hold: true, walls: ['back'] }, net = { back: true, walls: ['back'] };
  for (const ph of ['floor', 'glass1', 'glass2']) { assert.ok(w(hold, ph) < 0.6 * w(hold, 'air')); assert.equal(w(net, ph), w(net, 'air')); }
});
// The review says "comfortable" and "the correct moment" above 0.85 of (value / best value) ** 0.7.
const praised = (r, f) => Object.keys(r.byPhase).some(ph => f(ph) && (r.byPhase[ph].score / r.best.score) ** 0.7 > 0.85);
test('the review does not praise a hit that the lesson refuses', () => {
  for (const [k, v] of [['over', 'mid'], ['net', 'first']]) many(k, v, r => assert.ok(!praised(r, ph => ph !== 'air'), `${k} ${v} ${r.seed}`));
  many('over', 'deep', r => assert.ok(!praised(r, ph => ph === 'air'), `over deep ${r.seed}`));
});
test('the review of a hit from a place that is too deep says that it gives up the net', () => {
  let n = 0;
  for (const [k, v] of [['over', 'mid'], ['net', 'first']]) many(k, v, r => { const S = D.spots(r); for (const p of S.concat([-3.6, 3.6].flatMap(x => [8, 8.6, 9.2].map(z => ({ x, z }))))) {
    const path = D.makePath(r.home, p, r.read), here = D.fromStand(r, path), c = here.best; if (!c || here.air) continue; n++;
    const best = D.shotOptions(r, c, 12).best, our = { ...D.hitBall(r, c, best.id, best.target, 1), result: { code: 'comfort', value: best.value, hit: { y: 1 } } };
    const o = C.review({ ral: r, stand: p, contact: c, phase: c.phase, path, by: 'me', spots: S, meAt: c.player, shotId: best.id, target: best.target, our }), row = o.rows[1];
    assert.ok(row.v < 0.85 && /отдаёшь сетку/.test(row.text) && !/Момент выбран верно/.test(row.text), `${k} ${v} ${r.seed}: ${row.text}`); assert.ok(o.total < 72, `${k} ${v} ${r.seed}: ${o.total}`);
  } });
  assert.ok(n > 20, `${n} deep hits`);
});
test('the review never calls a later hit of these two balls the correct moment, from all places on the half', () => {
  let weak = 0, n = 0;
  for (const [k, v] of [['over', 'mid'], ['net', 'first']]) many(k, v, r => {
    const S = D.spots(r), places = S.concat([-3.6, -1.2, 1.2, 3.6].flatMap(x => [3.5, 6.5, 8].map(z => ({ x, z }))));
    for (const p of places) {
      const path = D.makePath(r.home, p, r.read), here = D.fromStand(r, path);
      for (const ph of ['floor', 'glass1', 'glass2']) {
        const c = here[ph]; if (!c) continue; n++; if (here.air) weak++;
        const id = D.shotsFor(c)[0], target = { x: 0, z: -8 }, our = { ...D.hitBall(r, c, id, target, 1), result: { code: 'comfort', value: 0.5, hit: { y: 1 } } };
        const row = C.review({ ral: r, stand: p, contact: c, phase: ph, path, by: 'me', spots: S, meAt: c.player, shotId: id, target, our }).rows[1];
        assert.ok(row.v < 0.5 && !/Момент выбран верно/.test(row.text), `${k} ${v} ${r.seed} ${ph}: ${row.v.toFixed(2)} ${row.text}`);
        assert.match(row.text, here.air ? /лучше бить с лёта/ : /отдаёшь сетку/);
      }
    }
  });
  assert.ok(n > 200 && weak > 100, `${n} later hits, ${weak} from a place where a volley is possible`);
});
test('after a missed ball, the review of these two balls does not recommend a later hit', () => {
  let deep = 0, air = 0;
  for (const [k, v] of [['over', 'mid'], ['net', 'first']]) many(k, v, r => {
    const S = D.spots(r);
    for (const p of S.concat([-3.6, 3.6].flatMap(x => [6.5, 8, 9.2].map(z => ({ x, z }))))) {
      const path = D.makePath(r.home, p, r.read), here = D.fromStand(r, path), top = here.air || here.best;
      for (const phase of ['air', 'floor', 'glass1', 'glass2']) {
        if (!top || here[phase] || !r.phases[phase]) continue;
        const text = C.review({ ral: r, stand: p, contact: null, phase, path, by: 'me', spots: S, meAt: p }).rows[1].text;
        if (top.phase === 'air') { air++; assert.match(text, /получилось бы с лёта/); } else { deep++; assert.match(text, /отдаёшь сетку/); assert.doesNotMatch(text, /получилось бы/); }
      }
    }
  });
  assert.ok(deep > 20 && air > 20, `${deep} and ${air} missed balls`);
});
test('the review of a volley of these two balls does not recommend a later hit, also if the volley is weak', () => {
  let weak = 0;
  for (const [k, v] of [['over', 'mid'], ['net', 'first']]) many(k, v, r => {
    const S = D.spots(r);
    for (const p of S.concat([-3.6, 3.6].flatMap(x => [5, 6.5, 7.45, 8.5].map(z => ({ x, z }))))) {
      const path = D.makePath(r.home, p, r.read), here = D.fromStand(r, path), c = here.air; if (!c) continue; if (here.best !== c) weak++;
      const id = D.shotsFor(c)[0], target = { x: 0, z: -8 }, our = { ...D.hitBall(r, c, id, target, 1), result: { code: 'comfort', value: 0.5, hit: { y: 1 } } };
      const text = C.review({ ral: r, stand: p, contact: c, phase: 'air', path, by: 'me', spots: S, meAt: c.player, shotId: id, target, our }).rows[1].text;
      assert.match(text, /Момент выбран верно/); assert.doesNotMatch(text, /после (отскока|первого|второго)/, `${k} ${v} ${r.seed}`);
    }
  });
  assert.ok(weak > 20, `${weak} weak volleys`);
});
