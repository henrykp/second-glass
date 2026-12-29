const test = require('node:test'), assert = require('node:assert');
const P = require('../js/physics.js'), D = require('../js/drills.js'), B = require('../js/board.js'), T = require('../js/topics.js'), Q = require('../js/quiz.js');

for (const t of T.TOPICS) for (const sx of [1, -1]) test(`diagram "${t.id}", ${sx > 0 ? 'right' : 'left'}: the balls pass the net, land in the court and are within reach of the racket`, () => {
  const c = B.compile(t.scene, sx), bad = [];
  for (const s of c.steps) {
    const at = `step ${s.i + 1}: `;
    for (const k of ['me', 'pa', 'o1', 'o2']) for (const p of [s.from[k], s.to[k]]) if (Math.abs(p.x) > 4.8 || (k[0] === 'o' ? p.z > -0.8 || p.z < -9.7 : p.z < 0.8 || p.z > 9.7)) bad.push(at + k + ' outside their half');
    for (const k of ['me', 'pa', 'o1', 'o2']) { const v = Math.hypot(s.from[k].x - s.to[k].x, s.from[k].z - s.to[k].z) / (s.tr ? s.ballT : s.t1 - s.t0); if (v > 4.6) bad.push(at + k + ' runs ' + v.toFixed(1) + ' m/s'); }
    if (!s.tr) continue;
    const glass = s.raw.shot.id && D.SHOTS[s.raw.shot.id].glass, f = s.tr.events.find(e => e.type !== 'netcord' && !(glass && e.type === 'back' && e.z > 0));      // this shot goes into the own glass first
    if (f.type !== 'floor') bad.push(at + 'first contact ' + f.type); else if (Math.hypot(f.x - s.target.x, f.z - s.target.z) > 0.5) bad.push(at + `landed at ${f.x.toFixed(1)};${f.z.toFixed(1)}`);
    if (s.contact.y < 0.3 || s.contact.y > 2.75) bad.push(at + 'hit height ' + s.contact.y.toFixed(2));
    const h = Math.hypot(s.from[s.by].x - s.contact.x, s.from[s.by].z - s.contact.z); if (h > 1.3) bad.push(at + `${s.by} is far from the ball: ${h.toFixed(1)}`);
    const floors = s.tr.events.filter(e => e.type === 'floor'); if (floors[1] && s.ballT > floors[1].t) bad.push(at + 'the ball bounced two times');
  }
  assert.deepEqual(bad, []);
});
test('"Double glass" diagram: the order of the walls agrees with the text', () => {
  const s = B.compile(T.TOPICS.find(t => t.id === 'double').scene, 1).steps, w = x => x.tr.events.slice(1).filter(e => e.type === 'side' || e.type === 'back').map(e => e.type).slice(0, 2).join();
  assert.equal(w(s[1]), 'side,back'); assert.equal(w(s[3]), 'back,side');
});
test('the questions are complete, the correct answer exists, the diagram step exists', () => {
  const ids = new Set();
  for (const t of T.TOPICS) { assert.ok(t.quiz.length >= 4); assert.ok(D.DRILLS[t.drill[0]] && (t.drill[1] === 'mix' || D.DRILLS[t.drill[0]].variants[t.drill[1]]), t.id);
    for (const q of t.quiz) { ids.add(q.id); assert.ok(q.why && (q.opts || q.rally || q.aim), q.id); if (q.opts || q.aim) assert.ok(q.a.length && q.a.every(i => i < (q.opts || q.aim.to).length), q.id); if (q.step !== undefined) assert.ok(t.scene.steps[q.step], q.id); if (q.rally) assert.ok(D.DRILLS[q.rally[0]].variants[q.rally[1]], q.id); } }
  assert.equal(ids.size, T.TOPICS.reduce((s, t) => s + t.quiz.length, 0));
});
test('"where to hit": the correct point is also better in the calculation of the trainer', () => {
  for (const t of T.TOPICS) for (const q of t.quiz) if (q.aim) {
    const m = q.aim, from = { x: m.from[0], y: m.from[1], z: m.from[2] }, o = ['o1', 'o2'].map(k => ({ x: m.pos[k][0], z: m.pos[k][1] }));
    const v = m.to.map(p => { const s = D.plainShot(m.id, from, { x: p[0], z: p[1] }), r = D.judge(P.simulate(from, s.v, s.spin), o, m.back); return r; });
    v.forEach((r, i) => { if (!q.a.includes(i)) assert.ok(r.value < v[q.a[0]].value - 0.03, `${q.id}: ${v.map(x => x.code + ' ' + x.value.toFixed(2)).join(' | ')}`); });
  }
});
// Some shots are seldom the best answer. These situations come from the sources in docs/decisions.md. 100 hits for each shot: with the 24 hits of the review, luck can change the result.
test('a medium lob in front of the service line: the bandeja and the vibora are equal answers, as in the quiz, and behind the line the bandeja is better', () => {
  let n = 0, same = 0, deep = 0, gap = 0; for (const variant of ['mid', 'deep']) for (const [side, hand] of [['right', 'right'], ['right', 'left'], ['left', 'right'], ['left', 'left']]) for (let s = 1; s <= 6; s++) {
    const r = D.makeRally('over', { seed: s * 7919 + 77, side, hand, variant }); for (const c of Object.values(r.byPhase)) {
      if (D.setFor(c) !== 'over') continue; const front = c.ball.z < 6.95; if (front && variant === 'deep') continue; const o = D.shotOptions(r, c, 100);
      if (front) { n++; if (o.vibora.value >= o.best.value - 0.07) same++; } else { deep++; gap += o.bandeja.value - o.vibora.value; }
    }
  }
  assert.ok(n > 15 && same / n > 0.85, `${same} of ${n}`); assert.ok(deep > 15 && gap / deep > 0.07, `${deep} balls behind the line, the difference is ${gap / deep}`); assert.ok(D.SHOTS.vibora.max > D.SHOTS.bandeja.max && D.SHOTS.vibora.max < D.SHOTS.punch.max, 'faster than a bandeja, but not a power shot');
});
test('a hard volley is an equal answer only for a slow ball at a comfortable height, and a fast or low ball goes deep', () => {
  const r = D.makeRally('net', { seed: 3, side: 'right', hand: 'right', variant: 'body' }), p = { x: 1.48, z: 2.5 };
  const at = (y, v, back) => { const ball = { x: 2.2, y, z: 2.2 }, q = D.contactQuality({ ...ball, vx: 0, vy: -0.1 * v, vz: v }, p, 1, 0, true, false, false); return D.shotOptions({ ...r, back, opps: back ? r.opps : [{ x: -2.3, z: -3 }, { x: 2.3, z: -3 }] }, { ...q, ball, player: p, t: r.best.t, phase: 'air', speed: v }, 100); };
  for (const back of [true, false]) { const easy = at(1.2, 6, back); assert.ok(easy.punch.value >= easy.best.value - 0.07, `slow ball: ${easy.punch.value} and ${easy.best.value}`); const low = at(0.8, 13, back); assert.equal(low.best.id, 'deep'); assert.ok(low.punch.value < low.deep.value - 0.07, 'fast and low'); }
});
test('a drive never beats a pair at the net, and costs much less while the opponents are still on their way', () => {
  const lost = (kind, variant) => { let n = 0, sum = 0, min = 9; for (const side of ['right', 'left']) for (let s = 1; s <= 8; s++) { const r = D.makeRally(kind, { seed: s * 7919 + 13, side, hand: 'right', variant }), o = D.shotOptions(r, r.best, 100); if (!o.drive) continue; const d = o.best.value - o.drive.value; n++; sum += d; min = Math.min(min, d); } assert.ok(n > 10); return { mean: sum / n, min }; };
  const net = lost('serve'), way = lost('over', 'deep'); assert.ok(net.min > 0.07, `the smallest difference on the return is ${net.min}`); assert.ok(way.mean < 0.6 * net.mean, `${way.mean} on their way, ${net.mean} at the net`);
});
test('quiz: a question with an error comes back and leaves the revision after two correct answers', () => {
  const list = T.TOPICS[0].quiz.filter(q => q.opts), mem = {}, z = new Q.Quiz(list, mem, () => 0.3), miss = z.q;
  const ans = ok => z.answer([0, 1, 2].find(i => z.right(i) === ok));
  assert.equal(ans(false), false); assert.equal(ans(true), null); z.next(); let n = 1, back = false;
  while (z.q) { if (z.q === miss) back = true; ans(true); n++; z.next(); }
  assert.ok(back); assert.equal(n, list.length + 1); assert.equal(z.score, list.length - 1); assert.deepEqual(Q.due(list, mem), [miss]);
  const y = new Q.Quiz([miss], mem); y.answer([0, 1, 2].find(i => y.right(i))); assert.deepEqual(Q.due(list, mem), []);
});
test('the hand and the side change the middle forehand', () => {
  assert.deepEqual(['left', 'right'].map(h => ['right', 'left'].map(s => T.context(h, s).mid)), [['форхенд', 'бэкхенд'], ['бэкхенд', 'форхенд']]); assert.ok(T.context('left', 'right').both);
});
test('the rallies for "where to stand" questions are built fast and give exactly three points with a correct one', () => {
  for (const t of T.TOPICS) for (const q of t.quiz) if (q.rally) for (const side of ['right', 'left']) for (const hand of ['left', 'right']) {
    const s = Date.now(); for (let i = 0; i < 3; i++) { const r = D.makeRally(q.rally[0], { seed: 9 + i * 77, side, hand, variant: q.rally[1], phase: q.rally[2] }), p = D.spots(r); assert.equal(p.length, 3); assert.ok(p.some(x => x.good) && p.some(x => !x.good), q.id); }
    assert.ok((Date.now() - s) / 3 < 900, `${q.id} ${side} ${hand} ${(Date.now() - s) / 3} ms`);
  }
});
test('the map opens an existing topic for each drill, and the long rally opens its own lesson', () => {
  globalThis.Drills = D; require('../js/home.js'); const { TOPIC } = globalThis.Home;
  for (const d in D.DRILLS) assert.ok(T.TOPICS.some(t => t.id === TOPIC[d]), `${d}: ${TOPIC[d]}`);
  assert.equal(TOPIC.long, 'rally');
});
