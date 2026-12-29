// Long rallies: connected exchanges, the replies of the opponents, their memory of lobs and the end of the rally.
const test = require('node:test'), assert = require('node:assert');
const D = require('../js/drills.js'), L = require('../js/long.js'), play = require('./long-play.js');
const all = {}, rallies = foe => all[foe] = all[foe] || Array.from({ length: 24 }, (_, i) => play({ seed: (i + 1) * 7919, side: i % 2 ? 'left' : 'right', hand: i % 3 ? 'right' : 'left', foe }));
const more = Array.from({ length: 60 }, (_, i) => play({ seed: (i + 1) * 131, side: i % 2 ? 'left' : 'right', hand: 'right', foe: 'easy' }));
const legs = foe => rallies(foe).flatMap(p => p.legs);

test('a long rally has at most five hits of our side, and each exchange starts where the last one ended', () => {
  for (const p of rallies('medium')) {
    assert.ok(p.legs.length >= 1 && p.legs.length <= L.MAX); assert.ok(p.end !== 'full' || p.legs.length === L.MAX);
    p.legs.forEach((l, i) => {
      assert.equal(l.ral.n, i + 1); assert.equal(l.ral.serve, i === 0); if (!i) return; const a = p.legs[i - 1], h = a.our.result.hit;
      assert.ok(Math.hypot(l.ral.from.x - h.x, l.ral.from.y - h.y, l.ral.from.z - h.z) < 0.02, 'the ball does not jump'); assert.equal(l.ral.by, h.i); assert.deepEqual(l.ral.home, a.me); assert.deepEqual(l.ral.partner, a.pa); assert.deepEqual(l.ral.foes, a.ral.foes);
      assert.ok(Math.hypot(l.ral.opps[h.i].x - h.x, l.ral.opps[h.i].z - h.z) < 1, 'the opponent stands at the ball');
    });
  }
});
test('with good decisions, most rallies against medium opponents have four or more hits, and strong opponents play longer than weak ones', () => {
  const long = foe => rallies(foe).filter(p => p.legs.length >= 4).length / 24, m = long('medium'); assert.ok(m >= 0.5, 'medium ' + m); assert.ok(long('strong') >= long('easy'), `${long('strong')} and ${long('easy')}`);
});
test('the replies are possible: over the net, into our court, and one of our pair can hit them', () => {
  for (const foe in L.FOES) for (const l of legs(foe)) { const r = l.ral, e = r.tr.events[0]; assert.ok(e.type === 'floor' && e.z > 0 && Math.abs(e.x) <= 5); assert.ok(!r.tr.events.some(x => x.surf === 'mesh')); assert.ok(Math.max(r.best ? r.best.score : 0, r.paBest ? r.paBest.score : 0) >= 0.3); assert.equal(D.spots(r).length, 3); }
});
test('the reply agrees with the place of the opponent and with our place', () => {
  for (const foe in L.FOES) for (const { ral: r } of legs(foe)) {
    if (r.serve || r.variant === 'any') continue; const b = L.BALLS.find(x => x.id === r.variant), us = L.placeOf((r.home.z + r.partner.z) / 2); assert.ok(b.at === us || us === 'way' && b.at === 'back', `${b.id} ${us}`);
    if (b.far) assert.ok(r.from.z <= D.DEEP, 'nobody lobs from the net'); if (b.above) assert.ok(r.from.y > 1.9 && r.from.z > D.DEEP, 'a hard overhead starts high and near the net');
  }
});
test('the opponents use many different balls, also the lobs over the head and behind a pair at the net', () => {
  const n = {}; for (const foe in L.FOES) for (const { ral: r } of legs(foe)) n[r.variant] = (n[r.variant] || 0) + 1;
  for (const id of ['body', 'feet', 'mid', 'deep', 'lobPa', 'centre', 'pulled', 'glass', 'close', 'paGlass']) assert.ok(n[id] >= 2, `${id}: ${n[id] || 0}`);
});
test('the user gets approximately three of four balls, and the partner gets only clear balls', () => {
  const a = legs('medium').concat(legs('strong')), me = a.filter(l => l.by === 'me').length / a.length; assert.ok(me > 0.65 && me < 0.9, 'share of the user ' + me);
  for (const l of a) if (l.by === 'pa') assert.ok(l.ral.paBest.score > (l.ral.best ? l.ral.best.score : 0));
});
test('the best answer changes during the rallies: a lob is not always the best', () => {
  const a = legs('medium').filter(l => l.by === 'me'), n = {}; for (const l of a) n[l.options.best.id] = (n[l.options.best.id] || 0) + 1; assert.ok(Object.keys(n).length >= 5, JSON.stringify(n)); assert.ok((n.lob || 0) / a.length < 0.5, JSON.stringify(n));
});
test('the opponents expect a second lob: it is worth less, and a low ball is worth more or the same', () => {
  const value = lobs => { let lob = 0, low = 0; for (let s = 1; s <= 8; s++) { const r = D.makeRally('back', { seed: s * 131, side: 'right', hand: 'right', variant: 'glass' }); r.long = true; r.foe = { ...L.FOES.medium, ready: lobs }; r.opps = r.opps.map(o => ({ ...o, z: L.waitZ(lobs), to: null })); const o = D.shotOptions(r, { ...r.best }, 16); lob += o.lob.value / 8; low += (o.low || o.chiquita).value / 8; } return { lob, low }; };
  const a = value(0), b = value(1), c = value(2); assert.ok(a.lob > b.lob + 0.08 && b.lob > c.lob + 0.08, JSON.stringify([a, b, c])); assert.ok(b.low > a.low - 0.03 && c.low > c.lob, JSON.stringify([a, b, c]));
  const m = rallies('strong').flatMap(p => p.legs.slice(1).map((l, i) => [p.legs[i], l])); for (const [p, l] of m) assert.equal(l.ral.lobs, p.shot === 'lob' ? Math.min(2, p.ral.lobs + 1) : Math.max(0, p.ral.lobs - 0.5));
});
test('a deeper lob is better than a shorter one, also when the opponents expect it', () => {
  // A high ball in the air that reaches the opponent at z after 0.8 s.
  const at = z => { const n = 60, dt = 0.8 / (n - 1), pts = new Float64Array(n * 6); for (let i = 0; i < n; i++) pts.set([0, i === n - 1 ? 2.2 : 4, z, 0, 0, 0], i * 6); return { events: [{ type: 'floor', surf: 'floor', x: 0, y: 0, z: -9, t: 1 }], dur: 0.82, n, dt, pts }; };
  for (const ready of [0, 1, 2]) { const v = [-3.5, -5, -6.5].map(z => D.judge(at(z), [{ x: 0, z }, { x: 4, z }], false, undefined, { ...L.FOES.medium, ready }).value); assert.ok(v[0] < v[1] && v[1] < v[2], `${ready}: ${v}`); }
});
test('a pair at the net stays there, and a good lob takes the pair forward', () => {
  let up = 0; for (const l of legs('medium').concat(legs('strong'))) { const h = l.our.result.hit; if (!h) continue; const g = L.after(l.ral, l.contact, l.shot, l.our); if (l.contact.player.z < L.NEAR && l.shot !== 'contra') assert.ok(g.net && g.z === L.NET); if (!g.held && g.net) up++; }
  assert.ok(up > 20, up + ' times forward');
});
test('the same decisions give the same rally, and a different decision gives a different one', () => {
  const o = { seed: 7919 * 5, side: 'left', hand: 'right', foe: 'medium' }, key = p => p.legs.map(l => [l.ral.variant, l.ral.from.x, l.contact.t, l.shot].join()).join('|'); assert.equal(key(play(o)), key(play(o)));
  assert.notEqual(key(play(o)), key(play(o, (r, c, q) => q[q.ids[2]])));
});
test('the names of the balls and of the strengths have a translation', () => {
  const I = require('../js/i18n.js'); require('../js/lang/en.js'); require('../js/lang/es.js');
  for (const n of [...L.BALLS, ...Object.values(L.FOES), ...Object.keys(L.FOES).flatMap(f => legs(f).map(l => l.ral))].map(b => b.name).concat('Обычный ответ соперника')) for (const l of ['en', 'es']) assert.ok(I.DICT[l].ui[n], `${l}: ${n}`);
});
test('the first volley on the way to the net has the same rules as in the net drill: hit it in the air', () => {
  let n = 0; for (let i = 1; i <= 60 && n < 3; i++) for (const { ral: r } of play({ seed: i * 131, side: 'right', hand: 'right', foe: 'medium' }).legs) if (r.variant === 'first') { n++; assert.equal(r.back, true); assert.equal(r.hold, true); assert.equal(D.setAhead(r, false, 0), 'net'); }
  assert.ok(n >= 1, 'first volleys: ' + n);
});
test('a ball for the user has the same limits for the best position and the height as in its drill, so the tip agrees with it', () => {
  let n = 0; for (const foe in L.FOES) for (const { ral: r } of legs(foe)) {
    const b = L.BALLS.find(x => x.id === r.variant); if (r.serve || !b || r.who === 'pa' || !r.best || !(b.stand || b.ball)) continue; n++;
    if (b.stand) assert.ok(r.best.stand.z >= b.stand[0] && r.best.stand.z <= b.stand[1], `${b.id} ${r.best.stand.z}`); if (b.ball) assert.ok(r.best.ball.y >= b.ball[0] && r.best.ball.y <= b.ball[1], `${b.id} ${r.best.ball.y}`);
  }
  assert.ok(n >= 10, 'balls with limits: ' + n);
});
test('no ball needs a hit too early, so the player has time to read it', () => {
  for (const foe in L.FOES) for (const { ral: r } of legs(foe).concat(more.flatMap(p => p.legs))) if (!r.serve && r.best) assert.ok(r.best.t >= 0.55, `${r.variant} ${r.best.t}`);
});
test('the rally refuses a ball that is too fast to read', () => {
  const quick = { id: 'quick', kind: 'net', name: 'Мяч в корпус', at: 'net', w: 1e6, hz: -7.8, x: [2, 2.8], z: [6.5, 8], T: [0.45, 0.5] }; L.BALLS.push(quick);
  try { for (let i = 1; i <= 12; i++) for (const { ral: r } of play({ seed: i * 131, side: 'right', hand: 'right', foe: 'medium' }).legs) if (!r.serve && r.best) assert.ok(r.best.t >= 0.55, `${r.variant} ${r.best.t}`); } finally { L.BALLS.pop(); }
});
test('the opponents do not make a fault on the return of the serve, because then there is no rally', () => {
  assert.equal(more.filter(p => p.legs.length === 1 && p.code === 'miss').length, 0); assert.ok(more.some(p => p.code === 'miss'), 'later they make faults');
});
test('a fast ball that only the partner can reach is not an error', () => {
  const r = D.makeRally('back', { seed: 131, side: 'right', hand: 'right', variant: 'fast' }), x = { ...r, pair: true, long: true, home: { x: -4, z: 5 }, partner: { ...r.best.stand } }, g = D.settling(x, { late: true });
  let q = g.next(); while (!q.done) q = g.next(); assert.equal(x.best, null); assert.equal(x.who, 'pa'); assert.equal(q.value, false);
});
test('a bad decision ends the rally earlier', () => {
  const mean = f => { let n = 0; for (let i = 1; i <= 12; i++) n += play({ seed: i * 991, side: 'right', hand: 'right', foe: 'strong' }, f).legs.length / 12; return n; }, good = mean(), bad = mean((r, c, o) => o.ids.map(k => o[k]).sort((a, b) => a.value - b.value)[0]); assert.ok(good > bad, `${good} and ${bad}`);
});
test('a fault gets one more attempt in a long rally only, so good decisions seldom end it by bad luck', () => {
  const r = L.start({ seed: 53, side: 'right', hand: 'right', foe: 'medium' }), c = r.best, o = D.shotOptions(r, c, 16), bad = o.ids.map(k => o[k]).sort((a, b) => a.inPlay - b.inPlay)[0], faults = long => { r.long = long; let n = 0; for (let i = 1; i <= 200; i++) if (D.hitBall(r, { ...c, q: 0.6 }, bad.id, bad.target, i * 7919).result.value === 0) n++; r.long = true; return n; };
  const one = faults(false), two = faults(true); assert.ok(one > 20 && two > 0 && two < one * 0.75, `${two} and ${one} of 200`);
});
test('the score of a long rally is about the decisions, not about who won the point', () => {
  const C = require('../js/coach.js'), r = L.start({ seed: 53, side: 'right', hand: 'right', foe: 'medium' }), leg = (total, value, net, hit) => ({ r, by: 'me', shot: 'lob', target: { x: -2, z: -8.4 }, contact: r.best, net, our: { result: { code: value ? hit ? 'comfort' : 'winner' : 'long', value, hit: hit ? { y: 1 } : undefined } }, rev: { total, tip: '', rows: [{ name: 'Позиция', v: total / 100 }] } });
  const won = C.long([leg(90, 0.6, true, true), leg(80, 1, true)]), lost = C.long([leg(90, 0.6, true, true), leg(80, 0, true)]), back = C.long([leg(90, 0.6, false, true), leg(80, 1, false)]);
  assert.equal(won.total, lost.total); assert.ok(won.total > back.total && won.total - back.total <= 10); assert.equal(won.low, 1); assert.notEqual(won.end, lost.end); assert.equal(C.long([leg(77, 1, false)]).total, 77, 'one hit has no part for the net');
  assert.equal(C.long([leg(90, 0.6, false, true), leg(80, 1, true)]).net.v, 0.5, 'the net after 1 of 2 hits');
});
test('the map can recommend the long rally, but the tour explains one ball, so it gets a different drill', () => {
  globalThis.Drills = D; require('../js/home.js'); const H = globalThis.Home, k = { n: 1, sum: 90, last: [90] }, stats = {}; for (const d in D.DRILLS) if (d !== 'long') stats[d] = k;
  assert.equal(H.advise({ stats }).d, 'long'); assert.notEqual(H.advise({ stats }, true).d, 'long'); assert.notEqual(H.advise({ stats: { ...stats, long: { n: 1, sum: 10, last: [10] } } }, true).d, 'long');
});
test('the spin that the user selects for the return drill does not change a long rally', () => {
  const kinds = new Set(); for (let s = 1; s <= 12; s++) { const a = L.start({ seed: s * 7919, side: 'right', hand: 'right', spin: 'cut' }); kinds.add(a.spinKind); assert.equal(a.spinKind, L.start({ seed: s * 7919, side: 'right', hand: 'right' }).spinKind); } assert.ok(kinds.size > 1);
});
