// Касания для звука и расписание: сила из физики, пауза, перемотка, новый удар, одинаковый повтор.
const test = require('node:test'), assert = require('node:assert'), P = require('../js/physics.js'), D = require('../js/drills.js'), E = require('../js/sound-events.js');
const none = { T: 1, lead: 0.4, events: [], at: t => ({ x: 0, y: 1, z: -7 + t }) };
function rally(drill, seed) {
  const r = D.makeRally(drill, { seed, side: 'right', hand: 'left', foes: ['right', 'right'], spin: 'mix', variant: 'mix' }), long = P.simulate(r.from, r.v, r.spin, { maxFloor: 5, maxT: 6 }), o = { seed, pre: none, from: r.from, v: r.v, spin: r.spin, long, foeShot: 'drive' }; if (!r.best) return o;
  const c = r.best, s = D.shotOptions(r, c, 14).best, our = D.hitBall(r, c, s.id, s.target, seed), h = our.result.hit; return { ...o, contact: c, our, by: 'me', shot: s.id, reply: h ? P.simulate(h, { x: 0, y: 5, z: 10 }, null, { maxFloor: 3 }) : null };
}
const all = Object.keys(D.DRILLS).flatMap(d => [3, 7, 11, 19].map(s => rally(d, s)));

test('физика сообщает скорость до и после касания', () => {
  const tr = P.simulate({ x: 0, y: 1, z: 5 }, { x: 1, y: 0, z: 14 }, null, { maxFloor: 3 }); assert.ok(tr.events.length > 2);
  for (const e of tr.events.filter(e => e.type === 'floor')) { assert.ok(e.v0[1] < 0 && e.v1[1] > 0); assert.deepEqual(e.n, [0, 1, 0]); } const b = tr.events.find(e => e.type === 'back'); assert.ok(b.v0[2] > 0 && b.v1[2] < 0 && b.n[2] === -1);
  const f = tr.events.filter(e => e.type === 'floor').map(e => Math.abs(e.v0[1])); for (let i = 1; i < f.length; i++) assert.ok(f[i] <= f[0] + 1e-9, 'следующие отскоки не сильнее первого');
});
test('касания идут по порядку, у каждого своё имя, сила и конечные числа', () => {
  const seen = new Set(); for (const o of all) { const L = E.timeline(o), ids = L.map(e => e.id); assert.equal(new Set(ids).size, ids.length); for (let i = 1; i < L.length; i++) assert.ok(L[i].t >= L[i - 1].t - 1e-9, ids.join());
    for (const e of L) { if (!e.kind) continue; seen.add(e.kind); assert.ok(Number.isFinite(e.force) && e.force > 0, e.id); assert.ok([e.vn, e.vt, e.slip].every(v => Number.isFinite(v) && v >= 0), e.id); } }
  for (const k of ['hit', 'floor', 'glass']) assert.ok(seen.has(k), k);
});
test('описание касания: поверхность, игрок, вид удара, энергия', () => {
  for (const o of all) for (const e of E.timeline(o)) { if (!e.kind) continue; const m = E.impact(e), n = m.surfaceNormal; assert.ok(['racket', 'turf', 'glass', 'fence', 'net'].includes(m.surface), String(m.surface)); assert.ok(Math.abs(Math.hypot(n.x, n.y, n.z) - 1) < 1e-6); assert.ok(m.impactEnergy >= 0 && m.impactEnergy < 60, e.id + ' ' + m.impactEnergy); if (m.surface === 'racket') assert.ok(m.playerId && m.shotType, e.id); }
});
test('повтор звучит так же, а соседние касания по-разному', () => {
  for (const o of all) { const a = E.timeline(o).filter(e => e.kind), b = E.timeline(o).filter(e => e.kind), v = L => L.map(e => E.variant(e, 8)); assert.deepEqual(v(a), v(b)); const last = {}; a.forEach(e => { const q = E.variant(e, 8); assert.notEqual(q.take, last[e.kind]); last[e.kind] = q.take; assert.ok(q.rate > 0.965 && q.rate < 1.035 && q.gain > 0.86 && q.gain < 1.16); }); }
  const chain = []; for (let i = 0; i < 40; i++) chain.push({ seed: 9, kind: 'hit', nth: i, h: (i * 7 % 11) / 10, prev: chain[i - 1] }); const soft = [], loud = []; chain.forEach((e, i) => { const q = E.variant(e, 10, e => e.h); if (i) assert.notEqual(q.take, E.variant(chain[i - 1], 10, e => e.h).take); assert.ok(q.take >= 0 && q.take < 10); if (e.h < 0.2) soft.push(q.take); if (e.h > 0.8) loud.push(q.take); }); assert.ok(Math.max(...soft) < 8 && Math.min(...loud) > 1, 'слабый удар из глухих записей, сильный из звонких');
  const e = { seed: 5, kind: 'hit' }; assert.equal(new Set(Array.from({ length: 8 }, (_, i) => E.variant({ ...e, nth: i }, 8).take)).size, 8);
});

/* ---------- Расписание ---------- */
function rig(events) {
  const heard = new Map(), T = new E.Timeline({ play: (e, at) => { const h = { id: e.id, at }; heard.set(h, true); return h; }, cancel: h => heard.delete(h) }); let now = 10, t = 0;
  return { T, heard: () => [...heard.keys()].sort((a, b) => a.at - b.at), get now() { return now; }, set t(v) { t = v; }, get t() { return t; }, step(dt, o = {}) { const rate = o.rate || 1; now += dt; if (o.run !== false && !o.hold) t += dt * rate; T.sync({ rally: o.rally || 'a', events: o.events || events, t, rate, run: o.run !== false, until: o.until, now, ahead: o.ahead || 0 }); } };
}
const ev = (id, t) => ({ id, t, kind: 'floor' });
test('каждое касание звучит один раз и точно вовремя при любой частоте кадров', () => {
  for (const fps of [20, 60, 144]) for (const rate of [0.4, 1]) for (const ahead of [0, 0.04]) { const L = [ev('a', 0.5), ev('b', 0.533), ev('c', 1.2)], r = rig(L), t0 = r.now; while (r.t < 1.5) r.step(1 / fps, { rate, ahead }); const h = r.heard(); assert.deepEqual(h.map(x => x.id), ['a', 'b', 'c']); h.forEach((x, i) => assert.ok(Math.abs(x.at - (t0 + L[i].t / rate - ahead)) < 1e-6, `${fps} ${rate} ${x.at}`)); }
});
test('неровные кадры не сдвигают звук больше чем на 20 мс', () => { const L = [ev('a', 0.7)], r = rig(L), t0 = r.now; for (let i = 0; r.t < 1; i++) r.step(i % 5 ? 0.012 : 0.045); assert.ok(Math.abs(r.heard()[0].at - t0 - 0.7) < 0.02); });
test('пауза: будущее не звучит раньше времени, после паузы ничего не повторяется', () => {
  const L = [ev('a', 0.3), ev('b', 0.52)], r = rig(L); while (r.t < 0.48) r.step(1 / 60); r.t = 0.5; for (let i = 0; i < 100; i++) r.step(1 / 60, { run: false }); assert.deepEqual(r.heard().map(x => x.id), ['a']); const t1 = r.now; while (r.t < 1) r.step(1 / 60); const h = r.heard(); assert.deepEqual(h.map(x => x.id), ['a', 'b']); assert.ok(h[1].at > t1);
  const q = rig(L); while (q.t < 0.5) q.step(1 / 60, { until: 0.5 }); assert.deepEqual(q.heard().map(x => x.id), ['a'], 'до решения игрока дальше паузы не готовим');
});
test('касание ровно в момент паузы звучит один раз', () => { const L = [ev('a', 0.5)], r = rig(L); while (r.t < 0.45) r.step(1 / 60); r.t = 0.5; r.step(1 / 60, { run: false }); r.step(1 / 60, { run: false }); while (r.t < 1) r.step(1 / 60); assert.equal(r.heard().length, 1); });
test('новый удар отменяет отскоки, которых больше не будет', () => { const r = rig(); while (r.t < 0.47) r.step(1 / 60, { events: [ev('foe', 0.52)] }); assert.equal(r.heard().length, 1); r.step(1 / 60, { events: [ev('our', 0.49)] }); while (r.t < 1) r.step(1 / 60, { events: [ev('our', 0.49)] }); assert.deepEqual(r.heard().map(x => x.id), ['our']); });
test('перемотка: назад играет заново, вперёд пропускает, лента на паузе молчит', () => {
  const L = [ev('a', 0.3), ev('b', 0.6), ev('c', 0.9)], r = rig(L); while (r.t < 0.7) r.step(1 / 60); r.t = 0.1; r.step(1 / 60); while (r.t < 0.4) r.step(1 / 60); assert.deepEqual(r.heard().map(x => x.id), ['a', 'b', 'a']);
  for (const t of [0.5, 0.65, 0.2, 0.8]) { r.t = t; r.step(1 / 60, { run: false }); } assert.equal(r.heard().length, 3); while (r.t < 1) r.step(1 / 60); assert.deepEqual(r.heard().slice(3).map(x => x.id), ['c']);
});
test('новый розыгрыш начинает расписание заново', () => { const L = [ev('a', 0.3)], r = rig(L); while (r.t < 0.5) r.step(1 / 60); r.t = 0.05; while (r.t < 0.5) r.step(1 / 60, { rally: 'b' }); assert.equal(r.heard().length, 2); });
test('звуковые часы идут ровно, хотя браузер двигает их рывками', () => { const c = new E.Clock(); let worst = 0; for (let i = 0; i < 2000; i++) { const real = i * 0.0163, audio = 5 + Math.floor(real / 0.0116) * 0.0116, now = c.now(audio, real); assert.ok(now >= audio); if (i > 60) worst = Math.max(worst, Math.abs(now - 5 - real)); } assert.ok(worst < 0.002, worst * 1000 + ' мс'); assert.ok(Math.abs(c.now(9, 40) - 9) < 1e-9, 'после остановки звука часы сверяются заново'); });
test('скачки задержки вывода сглаживаются', () => { const d = new E.Delay(); assert.equal(d.read(0.03), 0.03); for (let i = 0; i < 50; i++) d.read(i % 2 ? 0.02 : 0.045); assert.ok(d.v > 0.027 && d.v < 0.038); });
test('долгий кадр не задерживает звук: время считается от начала кадра', () => { let at = 0; const T = new E.Timeline({ play: (e, a) => { at = a; return {}; }, cancel() {} }); T.sync({ rally: 1, events: [], t: 0, rate: 1, run: true, now: 10 }); T.sync({ rally: 1, events: [ev('a', 0.08)], t: 0.05, rate: 1, run: true, now: 10.08, base: 10.05 }); assert.ok(Math.abs(at - 10.08) < 1e-9, String(at)); });
