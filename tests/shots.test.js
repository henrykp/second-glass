// The table of shots: each shot is complete, the situation selects the set, and a shot can have its own rules for the contact.
const test = require('node:test'), assert = require('node:assert');
global.self = global; require('../js/icons.js');
const D = require('../js/drills.js'), I = global.Icons, IDS = Object.keys(D.SHOTS);
const rally = (kind, variant, seed = 53) => D.makeRally(kind, { seed, side: 'right', hand: 'left', variant });

test('each shot has a name, a picture, a usual target, targets for the review and a set', () => {
  const used = Object.values(D.SETS).flat();
  for (const id of IDS) { const s = D.SHOTS[id]; assert.ok(s.name && I.shot[id] && D.AIMS[id].length, id); for (const p of [{ x: s.aim[0], z: s.aim[1] }, ...D.AIMS[id]]) assert.ok(Math.abs(p.x) < 5 && p.z < -0.8 && p.z > -10, id); assert.ok(used.includes(id), id); }
  for (const k in D.SETS) { assert.equal(new Set(D.SETS[k]).size, 3, k); for (const id of D.SETS[k]) assert.ok(D.SHOTS[id], id); }
});
test('the situation selects the set, and each contact has one', () => {
  const at = (y, phase) => D.setFor({ ball: { x: 0, y, z: 5 }, phase });
  assert.deepEqual([at(2.3, 'air'), at(2.3, 'glass1'), at(1.1, 'air'), at(0.9, 'floor'), at(0.9, 'glass1'), at(0.9, 'glass2')], ['over', 'over', 'net', 'ground', 'ground', 'ground']);
  assert.deepEqual(D.SITUATIONS.map(s => s[0]).sort(), Object.keys(D.SETS).sort());
  for (const k in D.DRILLS) for (const v in D.DRILLS[k].variants) { const r = rally(k, v); for (const c of Object.values(r.byPhase)) assert.deepEqual(D.shotOptions(r, c, 2).ids, D.shotsFor(c)); }
});
test('the set before the contact: from the drill until the bounce, then the shots after a bounce', () => {
  assert.deepEqual([['serve', 'wall'], ['double', 'sideBack'], ['net', 'body'], ['over', 'mid'], ['pair', 'centre'], ['pair', 'lobPa']].map(([k, v]) => D.setAhead(rally(k, v), false)), ['ground', 'ground', 'net', 'over', 'net', 'over']);
  for (const k in D.DRILLS) assert.equal(D.setAhead(rally(k), true), 'ground');
});
test('own rules of a shot replace only their part of the contact, and only for this shot', () => {
  const r = rally('double', 'sideBack'), c = r.best, L = D.SHOTS.low, value = id => D.expected(r, c, id, D.AIMS.low[0], 40).value, was = [D.qualityFor('low', c), value('low'), value('lob')];
  assert.equal(was[0], c.q);
  try {
    L.fit = { height: () => 0.01 }; assert.ok(Math.abs(D.qualityFor('low', c) - c.q * 0.01 / c.parts.height) < 1e-9); assert.equal(D.qualityFor('lob', c), c.q); assert.ok(value('low') < was[1]); assert.equal(value('lob'), was[2]);
    L.fit = { height: () => 1, front: () => 1 }; assert.ok(D.qualityFor('low', c) >= c.q && D.qualityFor('low', c) <= 1);
  } finally { delete L.fit; }
  assert.equal(value('low'), was[1]);
});
/* The advice of the trainer on fixed balls: the best shot and its score. A new shot must not change the balls that are not its own.
   If you change the scores on purpose, write the new values here and the reason in docs/decisions.md. */
const ADVICE = {
  'back glass': ['lob', 0.63],
  'back close': ['low', 0.95],
  'serve wall': ['lob', 0.59], 'serve body': ['lob', 0.58], 'serve centre': ['lob', 0.6], 'serve weak': ['low', 0.71],
  'double sideBack': ['lob', 0.65], 'double backSide': ['lob', 0.62], 'double sideOnly': ['lob', 0.66], 'net body': ['deep', 0.67],
  'net feet': ['low', 0.75], 'net wide': ['deep', 0.77], 'net first': ['deep', 0.71], 'over short': ['smash', 0.61],
  'over mid': ['bandeja', 0.59], 'over deep': ['low', 0.73], 'pair centre': ['deep', 0.71], 'pair pulled': ['deep', 0.67],
  'pair lobPa': ['low', 0.73], 'pair cross': ['bandeja', 0.59], 'pair mine': ['deep', 0.69],
};
test('the advice on fixed balls stays the same', () => {
  for (const k in ADVICE) { const [d, v] = k.split(' '), r = rally(d, v), b = D.shotOptions(r, r.best || r.paBest, 24).best, [id, value] = ADVICE[k]; assert.ok(b.id === id && Math.abs(b.value - value) < 0.03, `${k}: ${b.id} ${b.value.toFixed(2)}, before ${id} ${value}`); }
  assert.equal(Object.keys(ADVICE).length, Object.values(D.DRILLS).reduce((n, d) => n + Object.keys(d.variants).length, 0), 'each ball of each drill is in the table');
});
