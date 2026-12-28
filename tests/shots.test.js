// The table of shots: each shot is complete, the situation selects the set, and a shot can have its own rules for the contact.
const test = require('node:test'), assert = require('node:assert');
global.self = global; require('../js/icons.js');
const D = require('../js/drills.js'), P = require('../js/physics.js'), I = global.Icons, IDS = Object.keys(D.SHOTS);
const rally = (kind, variant, seed = 53) => D.makeRally(kind, { seed, side: 'right', hand: 'left', variant });

test('each shot has a name, a picture, a usual target, targets for the review and a set', () => {
  const used = Object.values(D.SETS).flat();
  for (const id of IDS) { const s = D.SHOTS[id]; assert.ok(s.name && I.shot[id] && D.AIMS[id].length, id); for (const p of [{ x: s.aim[0], z: s.aim[1] }, ...D.AIMS[id]]) assert.ok(Math.abs(p.x) < 5 && p.z < -0.8 && p.z > -10, id); assert.ok(used.includes(id), id); }
  for (const k in D.SETS) { assert.equal(new Set(D.SETS[k]).size, 3, k); for (const id of D.SETS[k]) assert.ok(D.SHOTS[id], id); }
});
test('the situation selects the set, and each contact has one', () => {
  const at = (y, phase) => D.setFor({ ball: { x: 0, y, z: 5 }, phase });
  assert.deepEqual([at(1.55, 'glass1'), at(1.8, 'glass2'), at(1.55, 'floor'), at(2.3, 'air'), at(2.3, 'glass1'), at(1.1, 'air'), at(0.9, 'floor'), at(0.9, 'glass1'), at(0.9, 'glass2')], ['high', 'high', 'ground', 'over', 'over', 'net', 'ground', 'ground', 'ground']);
  assert.deepEqual(D.SITUATIONS.map(s => s[0]).sort(), Object.keys(D.SETS).sort());
  for (const k in D.DRILLS) for (const v in D.DRILLS[k].variants) { const r = rally(k, v); for (const c of Object.values(r.byPhase)) assert.deepEqual(D.shotOptions(r, c, 2).ids, D.shotsFor(c)); }
});
test('the set before the contact: from the drill until the bounce, then the shots after a bounce', () => {
  assert.deepEqual([['serve', 'wall'], ['double', 'sideBack'], ['net', 'body'], ['over', 'mid'], ['pair', 'centre'], ['pair', 'lobPa']].map(([k, v]) => D.setAhead(rally(k, v), false)), ['ground', 'ground', 'net', 'over', 'net', 'over']);
  for (const k in D.DRILLS) for (const v in D.DRILLS[k].variants) if (v !== 'high' && v !== 'fast' && k !== 'over' && !/lobPa|cross/.test(v)) { const r = rally(k, v); assert.equal(D.setAhead(r, true), !r.pair && D.setFor(r.best) === 'step' ? 'step' : 'ground', k + v); }
});
test('a ball that rises high off the glass shows the bajada until it drops to the waist', () => {
  const r = rally('back', 'high'), end = r.phases.glass1[1]; assert.equal(D.setAhead(r, false, 0), 'ground'); assert.equal(D.setAhead(r, true, r.best.t), 'high'); assert.equal(D.setAhead(r, true, end), 'ground');
  const f = rally('back', 'fast'); assert.equal(D.setAhead(f, false, 0), 'ground'); assert.equal(D.setAhead(f, true, f.best.t), 'late');
  const d = rally('over', 'deep'); assert.equal(D.setAhead(d, false, 0), 'over'); assert.equal(D.setAhead(d, true, d.phases.floor[0]), 'high');
});
test('the bajada is the best answer to its own ball, and does not help a low ball', () => {
  let n = 0, win = 0; for (const side of ['right', 'left']) for (const hand of ['left', 'right']) for (let s = 1; s <= 8; s++) {
    const r = D.makeRally('back', { seed: s * 131, side, hand, variant: 'high' }), b = r.best, o = D.shotOptions(r, b, 24); n++; if (o.best.id === 'bajada') win++;
    assert.ok(b.phase === 'glass1' && b.ball.y > 1.35 && b.ball.y < 1.85 && b.ball.z < 8.6, 'high and away from the glass'); assert.ok(o.bajada.inPlay > 0.75);
  }
  assert.ok(win / n > 0.9, `${win} of ${n}`);
  const r = rally('back', 'close'), low = { ...r.best, ball: { ...r.best.ball, y: 0.9 } }; assert.ok(D.qualityFor('bajada', low) < 0.2 * D.qualityFor('low', low)); assert.ok(!D.shotsFor(r.best).includes('bajada'));
});
test('the theory and the drill give the same target for the bajada: low, between the opponents', () => {
  let n = 0, ok = 0; for (const side of ['right', 'left']) for (const hand of ['left', 'right']) for (let s = 1; s <= 6; s++) { const r = D.makeRally('back', { seed: s * 97, side, hand, variant: 'high' }), o = D.shotOptions(r, r.best, 24); if (o.best.id !== 'bajada') continue; n++; if (D.expected(r, r.best, 'bajada', { x: 0, z: -4.6 }, 24).value >= o.best.value - 0.07) ok++; }
  assert.ok(n > 20 && ok / n > 0.85, `${ok} of ${n}`);
});
test('before the bounce, the names of the shots do not tell which ball it is', () => {
  for (const k of ['serve', 'back', 'double']) for (const v in D.DRILLS[k].variants) for (const t of [-3, -1.2, -0.5, 0, 0.3]) assert.equal(D.setAhead(rally(k, v), false, t), 'ground', k + v + t);
});
test('the contrapared goes into the own glass and over the net, has no aim, and its result is different each time', () => {
  const codes = new Set(); let n = 0, win = 0, over = 0;
  for (const side of ['right', 'left']) for (const hand of ['left', 'right']) for (let s = 1; s <= 5; s++) {
    const r = D.makeRally('back', { seed: s * 131, side, hand, variant: 'fast' }), c = r.best, o = D.shotOptions(r, c, 24), aim = D.AIMS.contra[0];
    assert.equal(D.setFor(c), 'late'); assert.ok(c.player.z < c.ball.z - 0.2, 'the ball is behind the player'); for (let i = 0; i < 6; i++) assert.deepEqual(D.partAim(i, 'contra', r, c), aim);
    const plain = D.plainShot('contra', c.ball, aim), e = P.simulate(c.ball, plain.v, plain.spin, { maxFloor: 1 }).events; assert.ok(e[0].type === 'back' && e[0].surf === 'glass' && e[0].z > 0 && e[1].type === 'floor' && Math.abs(e[1].z - aim.z) < 0.3, 'own glass, then the other half');
    n++; if (o.best.id === 'contra') win++; for (let q = 1; q <= 6; q++) { const h = D.hitBall(r, c, 'contra', aim, q * 7919 + s); codes.add(h.result.code); if (h.result.value > 0) over++; } assert.deepEqual(D.hitBall(r, c, 'contra', aim, 3).tr.pts, D.hitBall(r, c, 'contra', aim, 3).tr.pts, 'the replay is the same');
  }
  // Without the random error, each permitted contact hits the glass, not the fence above it, also far from the glass.
  for (const z of [6.5, 6.8, 7.2, 8, 9]) for (const x of [-4.4, 0, 3.87]) for (const y of [0.25, 0.75, 1.02, 1.3]) { const from = { x, y, z }, h = D.plainShot('contra', from, D.AIMS.contra[0]), e = P.simulate(from, h.v, h.spin, { maxFloor: 1 }).events; assert.ok(e[0].surf === 'glass' && e[1].type === 'floor' && e[1].z < -7, JSON.stringify(from)); }
  assert.ok(win / n > 0.8, `${win} of ${n}`); assert.ok(codes.size >= 4, [...codes].join()); assert.ok(over < n * 6 && over > n * 4.5, `${over} of ${n * 6} went over the net`);
});
test('the contrapared is never better than a normal hit that is possible', () => {
  for (const [k, v] of [['back', 'glass'], ['back', 'close'], ['double', 'sideBack'], ['serve', 'wall']]) for (let s = 1; s <= 4; s++) { const r = rally(k, v, s * 97); for (const c of Object.values(r.byPhase)) if (D.setFor(c) === 'late') assert.ok(c.score < 0.6 * r.best.score, k + v); assert.ok(!D.shotsFor(r.best).includes('contra')); }
});
test('the own glass is allowed, but not the own fence and not the own floor', () => {
  const ev = (...a) => ({ events: a.map(([type, surf, z], i) => ({ type, surf, z, x: 0, y: 1, t: 0.2 * (i + 1) })), dur: 3, n: 2, dt: 1, pts: new Float64Array(12).fill(5) }), code = (...a) => D.judge(ev(...a), [], false).code;
  assert.equal(code(['back', 'glass', 10], ['floor', 'floor', -7]), 'winner'); assert.equal(code(['back', 'mesh', 10], ['floor', 'floor', -7]), 'fence'); assert.equal(code(['back', 'glass', 10], ['floor', 'floor', 4]), 'own');
  assert.equal(code(['back', 'glass', -10], ['floor', 'floor', -7]), 'long'); assert.equal(code(['net', 'net', 0], ['floor', 'floor', 1]), 'net');
});
test('the topspin smash is a good answer to a short lob, straight ahead, and without an opponent it comes back over the net', () => {
  let n = 0, straight = 0, cross = 0, home = 0; for (const side of ['right', 'left']) for (const hand of ['left', 'right']) for (let s = 1; s <= 5; s++) {
    const r = D.makeRally('over', { seed: s * 173, side, hand, variant: 'short' }), c = r.best; if (D.setFor(c) !== 'near') continue; const o = D.shotOptions(r, c, 24), at = x => D.expected(r, c, 'topspin', { x: x * r.sx, z: -5 }, 24).value; n++;
    if (at(2) + 0.05 > 0.87 * o.best.value) straight++; if (at(-3.8) >= o.topspin.value - 0.07) cross++;
    assert.ok(o.topspin.target.x * r.sx >= 0, 'the review does not recommend the diagonal, because the theory calls it an error');
    const aim = { x: 2 * r.sx, z: -5 }, h = D.plainShot('topspin', c.ball, aim); if (D.comesBack(P.simulate(c.ball, h.v, h.spin, { maxFloor: 3 }))) home++; assert.ok(h.speed < D.plainShot('smash', c.ball, aim).speed, 'slower than a flat smash');
  }
  assert.ok(n >= 18); assert.ok(straight / n > 0.85, `straight ahead ${straight} of ${n}, the limit of the review`); assert.ok(cross / n < 0.2, `crosscourt ${cross}`); assert.ok(home / n > 0.7, `back over the net ${home} of ${n}`);
});
test('the smash and the bandeja keep their position when a lob is short, so an early selection stays correct', () => {
  for (const id of ['bandeja', 'smash']) assert.equal(D.SETS.near.indexOf(id), D.SETS.over.indexOf(id), id);
});
test('an overhead far from the net does not offer the topspin smash', () => {
  for (const v of ['mid', 'deep']) for (let s = 1; s <= 4; s++) { const r = rally('over', v, s * 97), c = r.byPhase.air; if (c && c.ball.z >= D.NEAR) assert.ok(!D.shotsFor(c).includes('topspin') && D.shotsFor(c).includes('vibora')); }
});
test('the chiquita is the best answer to a comfortable ball away from the glass, at the feet across the court or in the middle', () => {
  let n = 0, win = 0, aim = 0; for (const [k, v] of [['back', 'close'], ['serve', 'weak'], ['serve', 'centre'], ['serve', 'wall']]) for (const side of ['right', 'left']) for (const hand of ['left', 'right']) for (let s = 1; s <= 4; s++) {
    const r = D.makeRally(k, { seed: s * 131, side, hand, variant: v }), c = r.best; if (D.setFor(c) !== 'step') continue; const o = D.shotOptions(r, c, 24); n++; if (o.best.id === 'chiquita') win++;
    if ([-2 * r.sx, 0].some(x => D.expected(r, c, 'chiquita', { x, z: -3 }, 24).value + 0.05 >= 0.87 * o.best.value)) aim++;
    assert.ok(o.chiquita.target.x * r.sx <= 0, 'the review does not recommend the line, because the theory does not');
    const t = { x: -2 * r.sx, z: -3 }; assert.ok(D.plainShot('chiquita', c.ball, t).speed < 14.01 && D.plainShot('chiquita', c.ball, t).speed < D.plainShot('drive', c.ball, { x: t.x, z: -7 }).speed, 'slow');
  }
  assert.ok(n >= 40 && win / n > 0.85, `best in ${win} of ${n}`); assert.ok(aim / n > 0.9, `target ${aim} of ${n}`);
});
test('a high ball that dropped to the waist: a lob or a ball at the feet, as the review tip says', () => {
  let n = 0, ok = 0; for (const side of ['right', 'left']) for (let s = 1; s <= 6; s++) {
    const r = D.makeRally('back', { seed: s * 97, side, hand: 'left', variant: 'high' }), [a, b] = r.phases.glass1, p = {}; let t = a; while (t < b && (P.at(r.tr, t, p).y > 1.1 || p.vy > 0)) t += 0.01; if (t >= b) continue;
    const c = D.bestContact(r.tr, t, Math.min(b, t + 0.05), D.makePath(r.home, { x: p.x - 0.6 * r.handSide, z: p.z + 0.3 }, r.read), r.handSide); if (!c) continue; c.phase = 'glass1'; assert.equal(D.setFor(c), 'step'); n++; const o = D.shotOptions(r, c, 24); if (o.best.id !== 'drive') ok++;
  }
  assert.ok(n >= 6 && ok / n > 0.75, `${ok} of ${n}`);
});
test('a review tip names the chiquita only if the drill offers it', () => {
  const C = require('../js/coach.js'), seen = {}; for (const [k, v] of [['serve', 'weak'], ['back', 'close']]) for (const side of ['right', 'left']) for (const hand of ['left', 'right']) for (let s = 1; s <= 12; s++) {
    const r = D.makeRally(k, { seed: s * 97, side, hand, variant: v }), on = D.shotsFor(r.best).includes('chiquita'); assert.equal(/чикит/i.test(C.tip(r)), on, `${k} ${v} ${s}`); seen[v + on] = true;
  }
  assert.ok(seen.weaktrue && seen.weakfalse && seen.closetrue, Object.keys(seen).join());
});
test('the review says that the ball was at the feet only if the opponent hit it low after the bounce', () => {
  const C = require('../js/coach.js'), r = rally('back', 'close'), c = r.best, aim = { x: -2 * r.sx, z: -3 };
  const said = (code, y) => C.review({ ral: r, stand: c.stand, contact: c, phase: c.phase, path: D.makePath(r.home, c.stand, r.read), by: 'me', spots: D.spots(r), meAt: c.player, shotId: 'chiquita', target: aim, our: { ...D.hitBall(r, c, 'chiquita', aim, 1), result: { code, value: 0.7, hit: { y } } } }).rows[2].text;
  assert.match(said('floorBall', 0.5), /упал сопернику в ноги/); assert.match(said('floorBall', 0.9), /отбил после отскока/); assert.doesNotMatch(said('pushed', 0.5), /упал сопернику в ноги/);
});
test('there is no chiquita from deep, after two walls, after a lob over the head, or if the opponents are at their glass', () => {
  for (const k in D.DRILLS) for (const v in D.DRILLS[k].variants) for (let s = 1; s <= 3; s++) { const r = rally(k, v, s * 97); for (const c of Object.values(r.byPhase)) if (r.back || c.ball.z >= D.STEP || c.phase === 'air' || c.phase === 'glass2') assert.ok(!D.shotsFor(c).includes('chiquita'), k + v); assert.equal(!!r.best && r.best.foesUp, !!r.best && !r.back, k + v); }
});
test('a low ball at the feet is worth more only if the pair can walk to the net in time', () => {
  // The ball falls to 0.5 m in front of an opponent at 3 m from the net, after t seconds.
  const at = (t, z, y = 0.5) => { const n = 60, dt = t / (n - 1), pts = new Float64Array(n * 6); for (let i = 0; i < n; i++) pts.set([0, i === n - 1 ? y : 3, -2.6, 0, 0, 0], i * 6); return D.judge({ events: [{ type: 'floor', surf: 'floor', z: -3, x: 0, y: 0, t: t + 0.2 }], dur: t + 0.02, n, dt, pts }, [{ x: 0, z: -3 }], false, z); };
  const near = at(1, 6), deep = at(1, 9), fast = at(0.5, 6); assert.deepEqual([near.code, deep.code, fast.code], ['lowVolley', 'lowVolley', 'lowVolley']);
  assert.ok(near.value > deep.value + 0.1, `${near.value} ${deep.value}`); assert.ok(near.value > fast.value + 0.1); assert.equal(at(1, 2.7).value, near.value, 'a pair that is at the net already does not lose the value'); assert.equal(at(1, 9).value, at(1, undefined).value, 'a deep hit has the usual score');
});
test('only the shots after which the pair goes forward get the score for the move to the net', () => {
  assert.deepEqual(IDS.filter(id => D.SHOTS[id].go), ['lob', 'chiquita']); let more = 0;
  for (const [k, v] of [['back', 'high'], ['back', 'close'], ['serve', 'weak']]) for (let s = 1; s <= 4; s++) { const r = rally(k, v, s * 97), c = r.best; for (const id of ['low', 'drive', 'bajada', 'chiquita']) for (let q = 1; q <= 5; q++) { const h = D.hitBall(r, c, id, D.AIMS[id][0], q * 31), plain = D.judge(h.tr, h.opps, r.back).value; if (id !== 'chiquita') assert.equal(h.result.value, plain, id); else if (h.result.value > plain) more++; } }
  assert.ok(more > 5, `${more} chiquitas`);
});
test('own rules of a shot replace only their part of the contact, and only for this shot', () => {
  const r = rally('double', 'sideBack'), c = r.best, L = D.SHOTS.low, own = L.fit, value = id => D.expected(r, c, id, D.AIMS.low[0], 40).value, was = [D.qualityFor('low', c), value('low'), value('lob')];
  assert.equal(was[0], c.q);
  try {
    L.fit = { height: () => 0.01 }; assert.ok(Math.abs(D.qualityFor('low', c) - c.q * 0.01 / c.parts.height) < 1e-9); assert.equal(D.qualityFor('lob', c), c.q); assert.ok(value('low') < was[1]); assert.equal(value('lob'), was[2]);
    L.fit = { height: () => 1, front: () => 1 }; assert.ok(D.qualityFor('low', c) >= c.q && D.qualityFor('low', c) <= 1);
  } finally { L.fit = own; }
  assert.equal(value('low'), was[1]);
});
/* The advice of the trainer on fixed balls: the best shot and its score. A new shot must not change the balls that are not its own.
   If you change the scores on purpose, write the new values here and the reason in docs/decisions.md. */
const ADVICE = {
  'back glass': ['lob', 0.63],
  'back close': ['chiquita', 0.86], 'back high': ['bajada', 0.63], 'back fast': ['contra', 0.35],
  'serve wall': ['lob', 0.59], 'serve body': ['lob', 0.58], 'serve centre': ['lob', 0.6], 'serve weak': ['chiquita', 0.86],
  'double sideBack': ['lob', 0.65], 'double backSide': ['lob', 0.62], 'double sideOnly': ['lob', 0.66], 'net body': ['deep', 0.67],
  'net feet': ['low', 0.75], 'net wide': ['deep', 0.77], 'net first': ['deep', 0.71], 'over short': ['smash', 0.92],
  'over mid': ['bandeja', 0.59], 'over deep': ['lob', 0.65], 'pair centre': ['deep', 0.71], 'pair pulled': ['deep', 0.67],
  'pair lobPa': ['lob', 0.67], 'pair cross': ['lob', 0.68], 'pair mine': ['deep', 0.69],
};
test('the advice on fixed balls stays the same', () => {
  for (const k in ADVICE) { const [d, v] = k.split(' '), r = rally(d, v), b = D.shotOptions(r, r.best || r.paBest, 24).best, [id, value] = ADVICE[k]; assert.ok(b.id === id && Math.abs(b.value - value) < 0.03, `${k}: ${b.id} ${b.value.toFixed(2)}, before ${id} ${value}`); }
  assert.equal(Object.keys(ADVICE).length, Object.values(D.DRILLS).reduce((n, d) => n + (d.long ? 0 : Object.keys(d.variants).length), 0), 'each ball of each drill is in the table');
  for (const v in D.DRILLS.long.variants) { const a = rally('serve', v), b = rally('long', v); assert.deepEqual([a.best.t, a.best.score, a.tr.pts.length], [b.best.t, b.best.score, b.tr.pts.length], 'a long rally starts with the same serves'); }
});
