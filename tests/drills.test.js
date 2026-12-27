const test = require('node:test'), assert = require('node:assert');
const P = require('../js/physics.js'), D = require('../js/drills.js');
const each = (kind, f, opt) => { for (const v in D.DRILLS[kind].variants) for (let s = 1; s <= 6; s++) f(D.makeRally(kind, { seed: s * 53, side: 'right', hand: 'left', variant: v, ...opt }), v); };

test('подача всегда по правилам: удар не выше пояса, мяч в диагональном квадрате, без касания решётки', () => {
  for (const side of ['right', 'left']) each('serve', r => {
    const e = r.tr.events[0];
    assert.ok(r.from.y <= 0.95 && r.from.z <= -P.COURT.service);
    assert.ok(e.type === 'floor' && e.z > 0 && e.z <= P.COURT.service);
    assert.ok(Math.sign(e.x) === r.sx && Math.abs(e.x) <= 5 && Math.sign(r.from.x) === -r.sx);
    assert.ok(!r.tr.events.some(x => x.surf === 'mesh'));
  }, { side });
});
test('«два стекла» действительно касаются двух стёкол в нужном порядке', () => {
  each('double', (r, v) => assert.equal(r.walls.join(), { sideBack: 'side,back', backSide: 'back,side', sideOnly: 'side' }[v]));
});
test('рекомендованная точка на своей половине и до неё можно добежать', () => {
  for (const k of ['serve', 'double']) each(k, r => {
    const b = r.best; assert.ok(b.stand.z > 0 && b.stand.z < 10 && Math.abs(b.stand.x) < 5);
    assert.ok(D.makePath(r.home, b.stand, D.READ_T).end < b.t + 0.35);
    assert.ok(!(r.serve && b.phase === 'air'), 'подачу нельзя бить с лёта');
  });
});
test('левша и правша получают форхенд с разных сторон', () => {
  const b = { x: -0.7, y: 0.9, z: 6.7, vx: 0, vz: -5 }, p = { x: 0, z: 7 };
  assert.ok(D.contactQuality(b, p, -1, 0).fh); assert.ok(!D.contactQuality(b, p, 1, 0).fh);
});
test('левая сторона корта — зеркало правой', () => {
  const a = D.makeRally('double', { seed: 5, side: 'right', hand: 'left', variant: 'sideBack' }), b = D.makeRally('double', { seed: 5, side: 'left', hand: 'right', variant: 'sideBack' });
  assert.ok(Math.abs(a.target.x + b.target.x) < 1e-9 && Math.abs(a.best.q - b.best.q) < 0.05);
});
test('из плохого контакта свеча надёжнее драйва, из хорошего всё в игре', () => {
  for (const k of ['serve', 'double']) for (let s = 1; s <= 5; s++) {
    const r = D.makeRally(k, { seed: s * 71, side: 'right', hand: 'left' }), bad = D.shotOptions(r, { ...r.best, q: 0.45 }, 24), good = D.shotOptions(r, { ...r.best, q: 0.95 }, 24);
    assert.ok(bad.lob.value > bad.drive.value); assert.ok(good.lob.inPlay > 0.9 && good.low.inPlay > 0.85);
  }
});
test('путь игрока: начинается и заканчивается где надо', () => {
  const p = D.makePath({ x: 0, z: 8 }, { x: 3, z: 6 }, 0.3);
  assert.deepEqual([p.at(0).x, p.at(0).z], [0, 8]);
  assert.ok(Math.abs(p.at(p.end).x - 3) < 1e-6 && Math.abs(p.at(p.end).z - 6) < 1e-6);
});
