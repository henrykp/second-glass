/* From the tracks of a video to measurements. Refer to docs/vision.md for the format of a match file.
   Every value keeps its uncertainty, and a doubtful flight gives no value. */
'use strict';
const P = require('../../js/physics.js'), C = require('./camera.js'), F = require('./flight.js');
const { COURT, BALL } = P, LOB = 3.6, WALLS = ['near', 'far', 'left', 'right'], OVERHEADS = ['smash', 'topspin', 'bandeja', 'vibora'];

const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };
const quantile = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; };

/* Four players from the points of their feet: [[time, u, v, …]] in pixels, or [[time, id, x, z]] in metres if the source has them.
   In padel each pair stays in its half, so the half and the nearest last place give the player. */
function people(rally, cam) {
  const out = {}; const put = (id, t, x, z) => (out[id] = out[id] || []).push({ t, x, z });
  if (rally.players) { for (const [f, id, x, z] of rally.players) put(id, f, x, z); return out; }
  const frames = new Map(); for (const [f, u, v] of rally.feet || []) { const q = C.onPlane(cam, u, v, 1, 0); if (q && Math.abs(q[0]) < 5.6 && Math.abs(q[2]) < 10.8) { if (!frames.has(f)) frames.set(f, []); frames.get(f).push(q); } }
  const last = {};
  for (const [f, all] of [...frames].sort((a, b) => a[0] - b[0])) for (const [half, s] of [['near', 1], ['far', -1]]) {
    const q = all.filter(p => p[2] * s > 0).slice(0, 2).sort((a, b) => a[0] - b[0]), ids = [`${half}-1`, `${half}-2`]; if (!q.length) continue;
    const far = (id, p) => last[id] ? Math.hypot(last[id][0] - p[0], last[id][2] - p[2]) : 0; let pairs;
    if (q.length === 2) pairs = far(ids[0], q[0]) + far(ids[1], q[1]) <= far(ids[0], q[1]) + far(ids[1], q[0]) ? [[ids[0], q[0]], [ids[1], q[1]]] : [[ids[0], q[1]], [ids[1], q[0]]];
    else if (last[ids[0]] && last[ids[1]]) pairs = [[far(ids[0], q[0]) <= far(ids[1], q[0]) ? ids[0] : ids[1], q[0]]]; else continue;
    for (const [id, p] of pairs) { last[id] = p; put(id, f, p[0], p[2]); }
  }
  return out;
}
// The place of a player at a time: the mean of the points in 0.12 s, because one box is not exact.
const whereAt = (track, t) => { const q = (track || []).filter(p => Math.abs(p.t - t) < 0.12); return q.length ? { x: q.reduce((a, p) => a + p.x, 0) / q.length, z: q.reduce((a, p) => a + p.z, 0) / q.length } : null; };
/* The highest speed of a run, m/s. A line through 0.6 s of points removes the noise of the boxes. A jump shows that two players changed their names or that a box is incorrect. */
function topSpeed(track) {
  let best = 0; for (const p of track) {
    const q = track.filter(o => Math.abs(o.t - p.t) <= 0.3); if (q.length < 4 || q[q.length - 1].t - q[0].t < 0.45 || q.some((o, i) => i && Math.hypot(o.x - q[i - 1].x, o.z - q[i - 1].z) > 0.35 + 8 * (o.t - q[i - 1].t))) continue;
    const m = k => q.reduce((a, o) => a + o[k], 0) / q.length, t = m('t'), x = m('x'), z = m('z'); let tt = 0, tx = 0, tz = 0; for (const o of q) { tt += (o.t - t) ** 2; tx += (o.t - t) * (o.x - x); tz += (o.t - t) * (o.z - z); }
    best = Math.max(best, Math.hypot(tx, tz) / tt);
  } return best;
}

/* Hits, if the source does not have them. A change of direction is a hit, a bounce on the floor or a bounce on the glass, and the picture does not show which one.
   The physics decides: each part between two changes, with a maximum of three changes inside, is a possible flight from hit to hit.
   A correct flight agrees with the pixels, starts near a player, goes to the other half and starts where the flight before it ends.
   The answer is the sequence of flights that explains the most points. Parts without a correct flight stay empty. */
const REACH = 2, JOIN = 1.2, INSIDE = 4, HIDDEN = 0.45;
// All possible flights: each part between two changes of direction that agrees with the physics.
function parts(obs, cam, sigma, jitter = 0) {
  if (obs.length < 6) return [];
  const cuts = [{ t: obs[0].t - 0.02 }, ...F.kinks(obs, Math.max(0.5, Math.min(sigma, 1.2 * F.noise(obs))), 30), { t: obs[obs.length - 1].t + 0.02 }], list = [];
  for (let i = 0; i < cuts.length - 1; i++) for (let j = i + 1; j <= Math.min(cuts.length - 1, i + 1 + INSIDE); j++) {
    const from = cuts[i].t, to = cuts[j].t, part = obs.filter(o => o.t > from + 0.005 && o.t < to - 0.005); if (to - from > 4 || to - from < 0.2 || part.length < 6) continue;
    const g = F.reconstruct(cam, part, { sigma, jitter, contacts: cuts.slice(i + 1, j), fewer: true }); if (g.ok) list.push({ i, j, from, to, g, points: part.length });
  }
  return list;
}
function findHits(obs, who, cam, sigma, jitter = 0, all = parts(obs, cam, sigma, jitter)) {
  const list = []; for (const p of all) {
    // A player often hides the ball at the hit. Then the flight goes back in time to the player.
    let best = null; for (let t = p.from; t > p.from - HIDDEN; t -= 0.02) { const a = p.g.at(t); if (a[1] < 0 || a[1] > 3.3) break; for (const id in who) { const q = whereAt(who[id], t), d = q && Math.hypot(q.x - a[0], q.z - a[2]); if (q && a[5] * Math.sign(q.z) < -2 && (!best || d + p.from - t < best.d + best.back)) best = { d, back: p.from - t, t, a, id, side: Math.sign(q.z) }; } }
    if (!best || best.d > REACH) continue;
    // a flight that agrees with very different speeds shows nothing
    if (p.g.sd(m => Math.hypot(...F.stateAt(m, best.t).slice(3))) > 0.3 * Math.hypot(...best.a.slice(3))) continue;
    list.push({ ...p, ...best, b: p.g.at(p.to), player: best.id, gain: p.points - 4 * p.g.hits.length - 3 * best.d });
  }
  list.sort((p, q) => p.i - q.i || p.j - q.j); let top = null;
  for (const f of list) {
    f.sum = f.gain; f.last = null;
    for (const e of list) { if (e.j > f.i) continue; if (e.sum === undefined) break; const join = e.j === f.i, near = Math.hypot(e.b[0] - f.a[0], e.b[1] - f.a[1], e.b[2] - f.a[2]); if (join && e.side === f.side) continue; const v = e.sum + f.gain + (join ? near < JOIN ? 6 : -4 * Math.min(4, near) : -2); if (v > f.sum) { f.sum = v; f.last = e; } }
    if (!top || f.sum > top.sum) top = f;
  }
  const out = []; for (let f = top; f; f = f.last) out.unshift(f);
  // end: the time of the next contact with a racket, also if that flight has no solution
  return out.map(f => ({ t: f.t, end: f.to, player: f.player, g: f.g }));
}

// Points far from the path of their neighbors are other objects.
function clean(obs) {
  return obs.filter((o, i) => { const q = obs.slice(Math.max(0, i - 2), i + 3).filter(p => p !== o && Math.abs(p.t - o.t) < 0.2); if (q.length < 2) return false; const d = Math.hypot(o.u - median(q.map(p => p.u)), o.v - median(q.map(p => p.v))); const step = median(q.map((p, k) => k ? Math.hypot(p.u - q[k - 1].u, p.v - q[k - 1].v) : 0)); return d < 25 + 4 * step; });
}

// Where the ball after its last contact touches the floor again. In a match a player hits it earlier, thus this is a calculation from the measured velocity.
function nextFloor(leg) { let s = leg.s; for (let t = 0; t < 3; t += 1 / 240) { const e = F.fly(s, leg.w, 1 / 240); if (e[1] <= BALL.r && e[4] < 0) return e; s = e; } return null; }

// A player hits the ball in front of the body, thus nearer to the net than the feet.
const FRONT = 0.4;
const anchors = (who, hits) => hits.map(([h, t]) => { const p = h && whereAt(who[h.player], t); return p && { t, x: p.x, z: p.z - Math.sign(p.z) * Math.min(FRONT, Math.abs(p.z)) }; }).filter(Boolean);

/* The flight between two hits that a person gives. A label is not exact, so each hit can have a window [from, to].
   The changes of direction in the windows are the possible times. The best flight explains the most points and starts near the player. */
function between(obs, a, b, who, cam, opt) {
  const cuts = F.kinks(obs.filter(o => o.t > a.t - 1 && o.t < (b ? b.t : a.t + 3.2) + 1), Math.max(0.5, 1.2 * F.noise(obs)), 30).map(k => k.t);
  const times = h => !h ? [a.t + 3.2] : !h.window ? [h.t] : [h.t, ...cuts.filter(t => t > h.window[0] - 0.05 && t < h.window[1] + 0.05 && Math.abs(t - h.t) > 0.03).sort((x, y) => Math.abs(x - h.t) - Math.abs(y - h.t)).slice(0, 2)];
  let best = null, first = null; for (const from of times(a)) for (const to of times(b)) {
    const part = obs.filter(o => o.t > from + 0.02 && o.t < to - 0.02); if (to - from < 0.2) continue; const g = F.reconstruct(cam, part, { ...opt, anchors: anchors(who, [[a, from], [b, to]]) }); first = first || g; if (!g.ok) continue;
    const p = whereAt(who[a.player], from), s = g.at(from), far = p ? Math.hypot(p.x - s[0], p.z - s[2]) : 1, score = part.length - 3 * g.rms - 4 * far - (s[1] < 0 || s[1] > 3.6 ? 20 : 0); if (!best || score > best.score) best = { g, from, to, far, score };
  }
  if (best && a.window && best.far > REACH) return { g: { ok: false, why: 'the flight does not start near the player' } }; return best || { g: first || { ok: false, why: 'fewer than 6 points' } };
}

/* The app counts the lobs that a pair receives in a rally: each lob adds 1, to a maximum of 2, and each other shot removes 0.5 (js/long.js).
   If a flight has no solution, we do not know if it was a lob. Thus the count is a range [lowest, highest], and it is known only if the two are equal. */
const lobCount = ([lo, hi], lob) => { const more = n => Math.min(2, n + 1), less = n => Math.max(0, n - 0.5); return lob === null ? [less(lo), more(hi)] : lob ? [more(lo), more(hi)] : [less(lo), less(hi)]; };

/* The app makes the same ball: the measured velocity and spin immediately before the first bounce. Returns z of its second bounce on the floor, or null if it touches different walls.
   Thus the comparison does not change with the player or the shot. */
function sameBall(g) {
  const h = g.hits[0], w = g.model.legs[0].w, wall = k => k === 'floor' ? 'floor' : k === 'left' || k === 'right' ? 'side' : 'back', tr = P.simulate({ x: h.p[0], y: BALL.r + 0.001, z: h.p[2] }, { x: h.v0[0], y: h.v0[1], z: h.v0[2] }, { x: w[0], y: w[1], z: w[2] });
  const n = g.hits.length, seq = tr.events.slice(0, n).map(e => e.type).join(), next = tr.events[n]; return seq === g.hits.map(q => wall(q.kind)).join() && next && next.type === 'floor' ? next.z : null;
}

/* All values of one match. Returns { values: { name: [{ v, sd, … }] }, flights, lost: { reason: number } }. */
function measure(match) {
  const cam = match.camera ? Object.assign(C.make(match.camera, match.size), match.cameraError) : C.calibrate(match.court, match.size), sigma = match.sigma || 1.5, recorded = !!(match.recorded && match.fps), jitter = match.jitter !== undefined ? match.jitter : recorded ? 0.002 : 0, values = {}, lost = {}, flights = [];
  const add = (name, v, sd, more) => { if (Number.isFinite(v)) (values[name] = values[name] || []).push({ v, sd: sd || 0, ...more }); };
  // The bounces do not need the hits. But a possible flight that lost against a different one is probably incorrect, thus its bounces do not count. The same bounce can be in many possible flights: the most exact one counts. A contact near a player can be a racket.
  const bounces = (list, who) => {
    const seen = []; for (const g of list) if (g.measured) g.hits.forEach((q, k) => {
      const sd = g.sd(m => F.bounceOf(m.hits[k]).e), b = F.bounceOf(q), floor = q.kind === 'floor'; if (!(sd < (floor ? 0.1 : 0.15))) return;
      if (!floor && !(q.p[1] < COURT.backGlass - 0.15 && (q.kind === 'near' || q.kind === 'far' || COURT.halfL - Math.abs(q.p[2]) < COURT.side1L))) return;
      if (Object.values(who).some(w => { const p = whereAt(w, q.t); return p && Math.hypot(p.x - q.p[0], p.z - q.p[2]) < 0.9; })) return;
      seen.push({ t: q.t, name: floor ? 'floor-e' : 'glass-e', v: b.e, sd, more: { into: b.into, speed: b.speed, keep: b.keep, along: b.along, mu: b.mu, sdMu: g.sd(m => F.bounceOf(m.hits[k]).mu), t: q.t } });
    });
    seen.sort((a, b) => a.sd - b.sd).forEach((q, i) => { if (!seen.slice(0, i).some(p => Math.abs(p.t - q.t) < 0.1)) { add(q.name, q.v, q.sd, q.more); if (q.more.along > 2.5 * q.more.into && q.more.sdMu < 0.12) add(q.name.replace('-e', '-mu'), q.more.mu, q.more.sdMu, q.more); } });
  };
  for (const rally of match.rallies) {
    const seen = clean(rally.ball.map(([t, u, v]) => ({ t, u, v })).sort((a, b) => a.t - b.t)), obs = recorded ? F.retime(seen, 1 / match.fps, 1).obs : seen, who = people(rally, cam);
    const all = rally.hits ? null : parts(obs, cam, sigma, jitter), hits = rally.hits ? rally.hits.map(h => ({ ...h })) : findHits(obs, who, cam, sigma, jitter, all); if (all) bounces(all.filter(p => hits.every(h => h.g === p.g || Math.min(h.end, p.to) - Math.max(h.t, p.from) < 0.1)).map(p => p.g), who);
    if (rally.hits && rally.complete !== false && hits.length) add('hits', hits.length); for (const id in who) { const v = topSpeed(who[id]); if (v) add('run', v, 0, { id }); }
    // the lobs that each pair hit, so the other pair received them. If the file does not have the start of the rally, the first count is unknown
    const none = rally.fromServe === false ? [0, 2] : [0, 0], lobs = { near: none, far: none }, half = id => id.split('-')[0]; let before = null;
    hits.forEach((h, i) => {
      const after = hits[i + 1], pair = half(h.player), found = h.g ? { g: h.g, to: h.end } : after && half(after.player) === half(h.player) ? { g: { ok: false, why: 'a hit is missing between two hits of one pair' } } : between(obs, h, after, who, cam, { sigma, jitter }), g = found.g;
      if (found.from !== undefined) h.t = found.from; const end = found.to || (after ? after.t : h.t + 3.2), next = after && Math.abs(after.t - end) < 0.3, part = obs.filter(o => o.t > h.t + 0.02 && o.t < end - 0.02);
      const side = Math.sign((whereAt(who[h.player], h.t) || {}).z || 0);
      for (const id in who) { const p = whereAt(who[id], h.t); if (p && side) add(Math.sign(p.z) === side ? 'hitters-net' : 'waiters-net', Math.abs(p.z), 0.2, { t: h.t, ...(rally.hits && lobs[pair][0] === lobs[pair][1] ? { lobs: lobs[pair][0] } : {}) }); }
      if (!g.ok) { const w = g.why.replace(/ \(.*/, ''); lost[w] = (lost[w] || 0) + 1; before = null; lobs[pair] = lobCount(lobs[pair], null); if (after && half(after.player) === pair) { const other = pair === 'near' ? 'far' : 'near'; lobs[other] = lobCount(lobs[other], null); } return; }
      const tied = !!rally.hits && !!after && !g.hits.length && !!whereAt(who[h.player], h.t) && !!whereAt(who[after.player], end), sure = g.hits.length > 0 || tied, wide = tied ? 2.5 : 1;       // tied: no contact, but the two players give the distance
      const from = g.at(h.t), speed = g.sd(m => Math.hypot(...F.stateAt(m, h.t).slice(3))) * 3.6 * wide, kmh = Math.hypot(from[3], from[4], from[5]) * 3.6, type = h.type || (from[1] > 1.65 ? 'overhead' : 'low'), ts = part.map(o => o.t), high = Math.max(...F.statesAt(g.model, ts).map(s => s[1])), first = g.hits.find(q => q.kind === 'floor');
      const lob = high > LOB && from[4] > 0, back = before && before.wall; flights.push({ t: h.t, player: h.player, type, lob, kmh, sd: speed, hits: g.hits.map(q => q.kind), rms: g.rms });
      // Without a contact, the depth comes only from the gravity. On synthetic matches the real error was then two times the calculated one, thus these flights give no speed. With the places of the two players, the error is small (1.5 km/h), but the calculated one is 2.5 times too small.
      // an exact name of an overhead also counts for all overheads
      for (const name of OVERHEADS.includes(type) ? [type, 'overhead'] : [type]) { if (sure && speed < 0.15 * kmh + 3) add(`speed-${name}`, kmh, speed); if (sure) add(`height-${name}`, from[1], g.sd(m => F.stateAt(m, h.t)[1]) * wide); if (sure) add(`distance-${name}`, Math.abs(from[2]), g.sd(m => F.stateAt(m, h.t)[2])); }
      add('lob', +lob); if (back && rally.hits) add('lob-after-glass', +lob);
      if (lob && first) add('lob-time', first.t - h.t, g.sd(m => m.hits[g.hits.indexOf(first)].t));
      if (lob && next && side) for (const id in who) { const p = whereAt(who[id], end); if (p && Math.sign(p.z) === side) add(g.hits.some(q => WALLS.includes(q.kind)) ? 'net-after-lob' : 'net-before-overhead', Math.abs(p.z), 0.2); }
      if (!all) bounces([g], who);
      // the highest point after the last contact, also if a player hits the ball before it
      const last = g.hits[g.hits.length - 1], top = q => { let a = [...q.p, ...q.v1]; const w = g.model.legs[g.model.legs.length - 1].w; for (let k = 0; k < 200 && a[4] > 0; k++) a = F.fly(a, w, 0.01); return a[1]; };
      if (g.measured && type === 'serve' && g.hits.length === 1 && last.kind === 'floor') add('serve-rise', top(last), g.sd(m => F.stateAt(m, last.t + 0.3)[1]), { kmh });
      const seq = g.hits.map(q => WALLS.includes(q.kind) ? q.kind === 'left' || q.kind === 'right' ? 'side' : 'back' : 'floor').join(), leg = g.model.legs[g.model.legs.length - 1];
      if (g.measured && first && /^floor,(back|side,back|back,side)$/.test(seq)) { if ((type === 'overhead' || OVERHEADS.includes(type)) && WALLS.includes(last.kind)) add('high-after-glass', last.v1[1] > 0 ? top(last) : last.p[1], 0.1); const q = nextFloor(leg), same = sameBall(g), off = q && same !== null ? (Math.abs(same) - Math.abs(q[2])) : NaN; if (q) add(`out-${seq.slice(6)}`, COURT.halfL - Math.abs(q[2]), g.sd(m => { const e = nextFloor(m.legs[m.legs.length - 1]); return e ? e[2] : NaN; }), { first: COURT.halfL - Math.abs(first.p[2]), off }); if (q && seq !== 'floor,back' && Number.isFinite(off)) add('out-two', off); }
      lobs[pair] = lobCount(lobs[pair], lob); before = { wall: g.hits.some(q => q.kind !== 'floor') };
    });
  }
  return { values, flights, lost, camera: cam };
}

module.exports = { lobCount, sameBall, whereAt, measure, clean, parts, findHits, people, topSpeed, nextFloor, median, quantile };
