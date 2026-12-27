const test = require('node:test'), assert = require('node:assert');
const P = require('../js/physics.js'), D = require('../js/drills.js');
const all = (kind, v, n = 6) => Array.from({ length: n }, (_, i) => D.makeRally(kind, { seed: 11 + i * 37, side: 'right', hand: 'left', variant: v }));
const count = (a, f) => a.filter(f).length;

test('у сетки: игрок остаётся у сетки, мяч не уходит в аут', () => {
  for (const v of ['body', 'wide', 'feet']) for (const r of all('net', v)) {
    assert.ok(r.best.stand.z < 6, v + ' ' + r.best.stand.z); assert.equal(r.tr.events[0].type, 'floor');
  }
  assert.ok(count(all('net', 'body'), r => r.best.phase === 'air') >= 5);
  assert.ok(count(all('net', 'first'), r => r.best.stand.z < 6.2) >= 4);
});
test('короткую свечу выгодно бить смэшем, со свечи за спину смэш не лучше бандехи', () => {
  for (const r of all('over', 'short')) { const o = D.shotOptions(r, r.best, 30); assert.equal(o.best.id, 'smash'); }
  let sm = 0, ba = 0; for (const r of all('over', 'deep')) { const c = r.byPhase.air, o = D.shotOptions(r, c, 60); sm += o.smash.value; ba += o.bandeja.value; }
  assert.ok(ba > sm, `бандеха ${ba.toFixed(2)} смэш ${sm.toFixed(2)}`);
});
test('с партнёром: чей мяч определяется однозначно там, где так задумано', () => {
  for (const v of ['pulled', 'lobPa']) for (const r of all('pair', v, 4)) assert.equal(r.who, 'pa');
  for (const v of ['cross', 'mine']) for (const r of all('pair', v, 4)) assert.equal(r.who, 'me');
});
test('страховка: на линии партнёра и на свободной половине', () => {
  const c = D.cover({}, { x: -3.4, z: 2.8 }, 1); assert.ok(c.x > 0 && c.x < 1 && Math.abs(c.z - 2.8) < 0.01);
  const d = D.cover({}, { x: -2.4, z: 7.4 }, 1); assert.ok(d.z > 7 && d.x > 0.4);
});
test('розыгрыш собирается быстро', () => {
  for (const k of ['net', 'over', 'pair']) for (const v in D.DRILLS[k].variants) { const t = Date.now(); all(k, v, 3); assert.ok((Date.now() - t) / 3 < 400, k + ' ' + v); }
});
test('три точки: одна лучшая, остальные заметно хуже, порядок меняется', () => {
  const place = new Set();
  for (const k in D.DRILLS) for (const v in D.DRILLS[k].variants) for (const r of all(k, v, 3)) {
    const s = D.spots(r), val = p => { const b = D.fromStand(r, D.makePath(r.home, p, r.read)).best; return b ? D.worth(r, b) : 0; };
    assert.equal(s.length, 3, k + v); place.add(s.findIndex(p => p.good));
    for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z) >= 1.05);
    if (r.pair) continue;
    const g = s.find(p => p.good); for (const p of s) if (p !== g) assert.ok(val(p) < val(g) * 0.8, `${k} ${v} ${val(p).toFixed(2)} против ${val(g).toFixed(2)}`);
  }
  assert.equal(place.size, 3);
});
test('мяч не пролетает сквозь игрока: лучшая точка не на его пути', () => {
  for (const [k, v] of [['double', 'sideBack'], ['double', 'backSide'], ['serve', 'wall'], ['serve', 'body']]) for (const hand of ['left', 'right']) for (let i = 0; i < 5; i++) {
    const r = D.makeRally(k, { seed: 3 + i * 53, side: 'right', hand, variant: v }), path = D.makePath(r.home, r.best.stand, r.read), o = {};
    for (let t = 0.05; t < r.best.t; t += 0.01) { P.at(r.tr, t, o); const p = path.at(t); assert.ok(o.y > 1.8 || Math.hypot(o.x - p.x, o.z - p.z) > 0.33, `${v} ${hand} ${i}`); }
  }
});
