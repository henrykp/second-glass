const test = require('node:test'), assert = require('node:assert');
const P = require('../js/physics.js'), D = require('../js/drills.js'), C = require('../tools/vision/camera.js'), F = require('../tools/vision/flight.js'), M = require('../tools/vision/match.js'), T = require('../tools/vision/padeltracker.js'), S = require('../tools/vision/synthetic.js'), R = require('../tools/vision/report.js');
const cam = C.make(S.CAMERA, S.SIZE), near = (a, b, e, m) => assert.ok(Math.abs(a - b) < e, `${m || ''} ${a} is not near ${b}`);

// The pixels of a flight of the app, with errors. Returns the points and the true trajectory.
function shoot(r, from, to, T, top, { fps = 25, sigma = 1.5 } = {}) {
  const spin = P.spinFor(from, to, top), a = P.aimTime(from, to, T, spin), tr = P.simulate(from, a.v, spin), obs = [];
  for (let t = r() / fps; t < tr.dur; t += 1 / fps) { const q = P.at(tr, t), p = C.project(cam, [q.x, q.y, q.z]); obs.push({ t, u: p[0] + sigma * r.gauss(), v: p[1] + sigma * r.gauss() }); }
  return { obs, tr, speed: a.speed };
}

test('the camera comes back from the points of the court, also with errors in the points', () => {
  const r = D.rng(3), marks = {}; for (const k in C.POINTS) { const p = C.project(cam, C.POINTS[k]); if (p && p[0] > 0 && p[0] < S.SIZE[0] && p[1] > 0 && p[1] < S.SIZE[1]) marks[k] = [p[0] + r.gauss(), p[1] + r.gauss()]; }
  const c = C.calibrate(marks, S.SIZE); assert.ok(c.rms < 2.5, `error ${c.rms}`); c.pos.forEach((v, i) => near(v, S.CAMERA[i], 0.15, 'position'));
  assert.throws(() => C.calibrate({ 'net-middle-top': [1, 2] }, S.SIZE), /at least 6/); assert.throws(() => C.calibrate({ nothing: [1, 2] }, S.SIZE), /Unknown court point/);
});
test('a pixel of the floor gives the same point of the court', () => {
  for (const q of [[0, 0, 0], [-4, 0, 6], [3, 0, -8]]) { const p = C.project(cam, q), b = C.onPlane(cam, ...p, 1, 0); near(b[0], q[0], 1e-3); near(b[2], q[2], 1e-3); }
});
test('the flight model of the video is the one of the app', () => {
  const from = { x: -1, y: 1, z: -7 }, w = P.spinFor(from, { x: 2, z: 7 }, 20), tr = P.simulate(from, { x: 3, y: 9, z: 9 }, w), a = P.at(tr, 1.5), f = F.fly([-1, 1, -7, 3, 9, 9], [w.x, w.y, w.z], 1.5);
  near(f[0], a.x, 0.01); near(f[1], a.y, 0.01); near(f[2], a.z, 0.01);
});
test('one camera gives the contacts, the speed and the bounce of a ball off the glass', () => {
  const r = D.rng(11), glass = [], floor = [], speed = []; let ok = 0, wrong = 0; const n = 24;
  for (let i = 0; i < n; i++) {
    const { obs, tr, speed: v } = shoot(r, { x: r.in(-3, 3), y: r.in(0.6, 2.2), z: -r.in(3, 8) }, { x: r.in(-3.5, 3.5), z: r.in(6.2, 8) }, r.in(0.85, 1.2), r.in(-10, 5));
    const g = F.reconstruct(cam, obs, { sigma: 1.5 }); if (!g.ok) continue; ok++;
    const kinds = tr.events.slice(0, -1).map(e => e.type).join(), got = g.hits.map(h => ({ floor: 'floor', near: 'back', far: 'back', left: 'side', right: 'side' })[h.kind]).join(); if (kinds !== got) { wrong++; continue; }
    const s = g.at(0); speed.push(Math.hypot(s[3], s[4], s[5]) / v - 1);
    g.hits.forEach((h, k) => { const e = tr.events[k], a = F.SURF[h.kind].axis; (h.kind === 'floor' ? floor : glass).push(F.bounceOf(h).e + e.v1[a] / e.v0[a]); });
  }
  assert.ok(ok >= n * 0.8, `${ok} of ${n} flights accepted`); assert.ok(wrong <= ok * 0.15, `${wrong} flights have incorrect contacts`);
  near(M.median(glass), 0, 0.03, 'glass'); near(M.median(floor), 0, 0.015, 'floor'); near(M.median(speed), 0, 0.03, 'speed');
});
test('pixels that are not a flight give no result', () => {
  const r = D.rng(5); for (let i = 0; i < 5; i++) { const obs = Array.from({ length: 24 }, (_, k) => ({ t: k / 25, u: r.in(400, 1500), v: r.in(200, 900) })); assert.equal(F.reconstruct(cam, obs).ok, false); }
});
test('the hits of a rally come from the ball and the players only', () => {
  const x = S.match({ rallies: 1, seed: 1, hits: false }), rally = x.match.rallies[0], obs = M.clean(rally.ball.map(([t, u, v]) => ({ t, u, v }))), hits = M.findHits(obs, M.people(rally, cam), cam, 1.5), truth = x.truth[0];
  const found = truth.filter(h => hits.some(q => Math.abs(q.t - h.t) < 0.1 && q.player.startsWith(h.by))).length;
  assert.ok(found >= truth.length - 1, `${found} of ${truth.length}`); assert.ok(hits.length <= truth.length, `${hits.length} hits, there are ${truth.length}`);
});
test('the times of a screen recording come back from the ball', () => {
  // the recorder shows 30 of 50 frames each second, and each one up to 35 ms late
  const g = P => 300 + 500 * P - 40 * P * P, rnd = D.rng(3), seen = []; for (let i = 0; i < 60; i++) { const t = Math.floor(i * 5 / 3) / 50; seen.push({ t: t + 0.035 * rnd(), real: t, u: g(t) + (rnd() - 0.5), v: 600 - 700 * t + 490 * t * t + (rnd() - 0.5) }); }
  const { obs, rough } = F.retime(seen.map(({ t, u, v }) => ({ t, u, v })), 1 / 50, 1), typical = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
  const before = typical(seen.map(q => q.t - q.real)), after = typical(obs.map((q, i) => q.t - seen[i].real));
  assert.ok(after < before / 2, `error of the times ${(before * 1000).toFixed(1)} ms before, ${(after * 1000).toFixed(1)} ms after`); assert.ok(rough[1] < rough[0]);
});
test('a dataset with repeated frames gives the true times, also after a cut', () => {
  const ball = new Map(), real = new Map(); let n = 0; for (let f = 0; f < 200; f++) { const phase = f < 100 ? 2 : 5; if (f % 6 !== phase) n++; ball.set(f, [300 + 7 * n, 500 - 3 * n]); real.set(f, n / 25); }
  const parts = T.clocks(ball, 0, 199); assert.equal(parts.length, 2);
  for (const p of parts) { const f0 = p.from + (p.repeated(p.from) ? 1 : 0); for (let f = f0; f <= p.to; f++) if (!p.repeated(f)) near(p.time(f) - p.time(f0), real.get(f) - real.get(f0), 1e-9, `frame ${f}`); }
});
test('the places of the two players give the speed of a flight without a contact', () => {
  const r = D.rng(5), from = { x: 1.5, y: 0.8, z: 8 }, to = { x: -2, y: 1.6, z: -3 }, { obs, tr, speed } = shoot(r, from, to, 0.75, 0), end = P.at(tr, 0.7);
  const flight = obs.filter(o => o.t < 0.7), g = F.reconstruct(cam, flight, { sigma: 1.5, anchors: [{ t: 0, x: from.x + 0.4, z: from.z + 0.3 }, { t: 0.7, x: end.x - 0.3, z: end.z - 0.4 }] });
  assert.ok(g.ok, g.why); near(Math.hypot(...g.at(0).slice(3)), speed, 0.06 * speed); near(g.at(0)[2], from.z, 0.8);
});
test('a flight without a contact gives no speed if the places of the players are not known', () => {
  const r = D.rng(5), { obs } = shoot(r, { x: 1.5, y: 0.8, z: 8 }, { x: -2, y: 1.6, z: -3 }, 0.75, 0), feet = [[0, 'near-1', 1.9, 8.3], [0.7, 'far-1', -2, -3.4]];
  const get = players => M.measure({ size: S.SIZE, camera: S.CAMERA, sigma: 1.5, rallies: [{ ball: obs.filter(o => o.t < 0.7).map(o => [o.t, o.u, o.v]), players, hits: [{ t: 0, player: 'near-1' }, { t: 0.7, player: 'far-1' }] }] });
  const known = get(feet), unknown = get([]); assert.equal(known.flights.length, 1); assert.ok(known.values['speed-low']); assert.equal(unknown.values['speed-low'], undefined);
});
test('the app makes the same ball: a flight of the app has no difference', () => {
  const r = D.rng(4), { obs, tr } = shoot(r, { x: 0.5, y: 1.6, z: -3 }, { x: 1, y: 0.03, z: 7.6 }, 0.9, 0, { fps: 50, sigma: 0.7 }), floor = tr.events.filter(e => e.type === 'floor'), g = F.reconstruct(cam, obs.filter(o => o.t < floor[1].t - 0.05), { sigma: 0.7 });
  assert.ok(g.ok, g.why); assert.deepEqual(g.hits.map(h => h.kind), ['floor', 'near']); near(M.sameBall(g), floor[1].z, 0.35);
});
test('one professional match in the list removes the level club, in each sequence', () => {
  const club = { level: 'club' }, pro = { level: 'pro' }; assert.deepEqual([[club, pro], [pro, club], [club, club], []].map(R.levelOf), ['pro', 'pro', 'club', 'unknown']);
});
test('a video never completes an item for a coach', () => {
  const many = v => Array.from({ length: 30 }, () => ({ v })), rows = R.compare({ 'lob-after-glass': many(1), 'distance-smash': many(4.5) }, 'club').filter(r => [11, 28].includes(r.id));
  assert.equal(rows.length, 2); assert.ok(rows.every(r => r.n === 30 && !r.closes)); assert.match(R.text(rows, 'club'), /ask a coach/);
});
test('a row with different shots together never completes an item', () => {
  const many = v => Array.from({ length: 30 }, () => ({ v })), rows = R.compare({ 'serve-rise': many(0.7), 'high-after-glass': many(1), 'height-overhead': many(2.05), 'speed-overhead': many(112) }, 'club').filter(r => r.n);
  assert.deepEqual(rows.map(r => r.id), [4, 7, 18, 24]); assert.ok(rows.every(r => !r.closes)); assert.match(R.text(rows, 'club'), /different shots together/);
});
test('the warning about the camera stays in a match file with a camera', () => {
  const m = M.measure({ size: S.SIZE, camera: S.CAMERA, cameraError: { rms: 1.3, flat: true }, rallies: [] }); assert.deepEqual([m.camera.rms, m.camera.flat], [1.3, true]);
});
test('the lobs count for the pair that receives them, and an unknown flight makes the count unknown', () => {
  const count = shots => shots.reduce(M.lobCount, [0, 0]);
  assert.deepEqual([[true], [true, true, true], [true, false], [false], [true, null], [null, true, true]].map(count), [[1, 1], [2, 2], [0.5, 0.5], [0, 0], [0.5, 2], [2, 2]]);
  // The far pair waits while the near pair hits. Its count must be the lobs that the near pair hit before, and not the lobs of the two pairs.
  const x = S.match({ rallies: 25, seed: 5 }); let same = 0, all = 0, lobbed = 0;
  x.match.rallies.forEach((r, i) => {
    const v = M.measure({ ...x.match, rallies: [r] }).values['waiters-net'] || []; let shots = [];
    for (const h of x.truth[i]) { if (h.by !== 'near') continue; const q = v.find(q => q.lobs !== undefined && Math.abs(q.t - h.t) < 0.1); if (q) { all++; const [n] = count(shots); if (n === q.lobs) same++; if (q.lobs >= 1) lobbed++; } shots = [...shots, h.shot === 'lob']; }
  });
  const first = fromServe => M.measure({ ...x.match, rallies: [{ ...x.match.rallies[0], fromServe }] }).values['waiters-net'][0].lobs; assert.equal(first(true), 0); assert.equal(first(false), undefined, 'the lobs before the start of the file are unknown');
  assert.ok(lobbed >= 5, `${lobbed} places after a lob`); assert.ok(same >= 0.9 * all, `${same} of ${all}`);
});
test('an overhead with an exact name also counts for all overheads', () => {
  const x = S.match({ rallies: 1, seed: 1 }), r = x.match.rallies[0], get = type => M.measure({ ...x.match, rallies: [{ ...r, hits: r.hits.map(h => ({ ...h, type })) }] }).values;
  for (const type of ['smash', 'topspin', 'bandeja', 'vibora']) { const v = get(type); assert.ok(v[`height-${type}`].length); assert.equal(v['height-overhead'].length, v[`height-${type}`].length); }
  assert.equal(get('deep')['height-overhead'], undefined);
});
test('a report compares with the values in the code and closes an item only with sufficient evidence', () => {
  const many = (v, n, more) => Array.from({ length: n }, (_, i) => ({ v: v + 0.01 * (i % 3 - 1), ...more })), get = (values, level, id) => R.compare(values, level).find(r => r.id === id);
  const glass = v => ({ 'glass-e': many(v, 30, { into: 5 }) });
  assert.deepEqual([get(glass(P.SURF.glass.e), 'pro', 1).result, get(glass(P.SURF.glass.e), 'pro', 1).closes], ['agrees', true]);
  assert.equal(get(glass(P.SURF.glass.e - 0.1), 'pro', 1).result, 'differs');
  assert.equal(get({ 'glass-e': many(0.78, 8, { into: 5 }) }, 'pro', 1).closes, false);
  assert.equal(get({ run: many(D.RUN.v, 30) }, 'pro', 10).closes, false, 'professional players do not answer an item about club players');
  assert.equal(get({ run: many(D.RUN.v, 30) }, 'club', 10).closes, true);
  const x = S.match({ rallies: 1, seed: 2, hits: false }); x.match.rallies[0].ball = x.match.rallies[0].ball.slice(0, 60);
  assert.equal(M.measure(x.match).values.hits, undefined, 'the hits that the tools find are not all hits');
});
