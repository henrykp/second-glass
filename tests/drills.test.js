const test = require('node:test'), assert = require('node:assert');
const P = require('../js/physics.js'), D = require('../js/drills.js');
const each = (kind, f, opt) => { for (const v in D.DRILLS[kind].variants) for (let s = 1; s <= 6; s++) f(D.makeRally(kind, { seed: s * 53, side: 'right', hand: 'left', variant: v, ...opt }), v); };

test('a serve always follows the rules: hit not above the waist, ball in the diagonal box, no contact with the mesh', () => {
  for (const side of ['right', 'left']) each('serve', r => {
    const e = r.tr.events[0];
    assert.ok(r.from.y <= 0.95 && r.from.z <= -P.COURT.service);
    assert.ok(e.type === 'floor' && e.z > 0 && e.z <= P.COURT.service);
    assert.ok(Math.sign(e.x) === r.sx && Math.abs(e.x) <= 5 && Math.sign(r.from.x) === -r.sx);
    assert.ok(!r.tr.events.some(x => x.surf === 'mesh'));
  }, { side });
});
test('the glass drills really touch their walls in the correct order', () => {
  each('back', (r, v) => assert.ok(r.walls.join() === 'back' && r.best.phase === (v === 'fast' ? 'floor' : 'glass1') && (v === 'glass' ? r.best.stand.z >= 7.6 : r.best.stand.z <= 7.6)));
  each('double', (r, v) => assert.equal(r.walls.join(), { sideBack: 'side,back', backSide: 'back,side', sideOnly: 'side' }[v]));
});
test('the recommended point is on your half and you can run to it', () => {
  for (const k of ['serve', 'back', 'double']) each(k, r => {
    const b = r.best; assert.ok(b.stand.z > 0 && b.stand.z < 10 && Math.abs(b.stand.x) < 5);
    assert.ok(D.makePath(r.home, b.stand, D.READ_T).end < b.t + 0.35);
    assert.ok(!(r.serve && b.phase === 'air'), 'you cannot volley a serve');
  });
});
test('a left-hander and a right-hander get a forehand from different sides', () => {
  const b = { x: -0.7, y: 0.9, z: 6.7, vx: 0, vz: -5 }, p = { x: 0, z: 7 };
  assert.ok(D.contactQuality(b, p, -1, 0).fh); assert.ok(!D.contactQuality(b, p, 1, 0).fh);
});
test('back glass: the depth of the bounce decides where to stand', () => {
  const z = v => { const a = []; for (let s = 1; s <= 20; s++) for (const hand of ['left', 'right']) a.push(D.makeRally('back', { seed: s * 131, side: 'right', hand, variant: v }).best.stand.z); return a.sort((p, q) => p - q)[20]; };
  const near = z('glass'), far = z('close'); assert.ok(near > 7.8 && near < 9, 'near the glass, but with space for the swing: ' + near); assert.ok(near - far > 0.8, `a bounce at the glass comes out further: ${near} and ${far}`);
});
test('the left side of the court mirrors the right side', () => {
  const a = D.makeRally('double', { seed: 5, side: 'right', hand: 'left', variant: 'sideBack' }), b = D.makeRally('double', { seed: 5, side: 'left', hand: 'right', variant: 'sideBack' });
  assert.ok(Math.abs(a.target.x + b.target.x) < 1e-9 && Math.abs(a.best.q - b.best.q) < 0.05);
});
test('from a bad contact a lob is safer than a drive, from a good one everything is in play', () => {
  for (const k of ['serve', 'back', 'double']) for (let s = 1; s <= 5; s++) {
    const r = D.makeRally(k, { seed: s * 71, side: 'right', hand: 'left', variant: k === 'back' ? 'close' : 'mix' }), bad = D.shotOptions(r, { ...r.best, q: 0.45 }, 24), good = D.shotOptions(r, { ...r.best, q: 0.95 }, 24);
    assert.ok(bad.lob.value > bad.drive.value); assert.ok(good.lob.inPlay > 0.9 && (good.low || good.chiquita).inPlay > 0.85);
  }
});
test('the path of the player starts and ends in the correct places', () => {
  const p = D.makePath({ x: 0, z: 8 }, { x: 3, z: 6 }, 0.3);
  assert.deepEqual([p.at(0).x, p.at(0).z], [0, 8]);
  assert.ok(Math.abs(p.at(p.end).x - 3) < 1e-6 && Math.abs(p.at(p.end).z - 6) < 1e-6);
});
