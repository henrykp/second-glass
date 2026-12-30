/* A match file with a known answer: long rallies of the app through an artificial camera, with errors of the ball, the boxes and the frame rate of a real video.
   It shows how exact the measurements are before a person trusts them. node tools/vision/synthetic.js [rallies] [fps] [error in pixels] > match.json */
'use strict';
const P = require('../../js/physics.js'), D = require('../../js/drills.js'), L = require('../../js/long.js'), C = require('./camera.js'), { people: tracks, whereAt } = require('./match.js');
// Behind the back glass and above it, as on television.
const CAMERA = [0.3, 7.5, 17, 0.01, -0.42, 0.004, Math.log(0.85), -0.03], SIZE = [1920, 1080];

function match({ rallies = 10, fps = 25, sigma = 1.5, seed = 1, hits = true, marks = 1.5, lost = 0.08, recorded = false, blur = 0 } = {}) {
  const cam = C.make(CAMERA, SIZE), r = D.rng(seed), seen = a => a && a[0] > 0 && a[0] < SIZE[0] && a[1] > 0 && a[1] < SIZE[1], court = {}, out = [], truth = [];
  for (const k in C.POINTS) { const a = C.project(cam, C.POINTS[k]); if (seen(a)) court[k] = [a[0] + marks * r.gauss(), a[1] + marks * r.gauss()]; }
  for (let i = 0; i < rallies; i++) {
    const ral = { ball: [], feet: [], hits: [] }, legs = []; let t0 = 0.2 + r() / fps, o = L.start({ seed: seed * 1000 + i * 77, side: 1, handSide: 1 }); const people = [];
    for (let n = 0; n < 3 && o; n++) {
      const c = o.pair && o.who === 'pa' ? o.paBest : o.best; if (!c) break;
      const s = D.shotOptions(o, c, 8).best, our = D.hitBall(o, c, s.id, s.target, seed + n), h = our.result.hit;
      legs.push({ t: t0, tr: o.tr, end: t0 + c.t, by: 'far' }); const t1 = t0 + c.t, t2 = h ? t1 + h.t : t1 + our.tr.dur; legs.push({ t: t1, tr: our.tr, end: t2, by: 'near', shot: s.id });
      const mate = { x: -c.player.x || 2, z: c.player.z }, foes = our.opps.map(p => ({ x: p.x, z: p.z })), hitter = o.from;
      people.push({ t: t0, near: [o.home || c.player, o.partner || mate], far: [{ x: hitter.x, z: hitter.z - 0.4 }, { x: hitter.x > 0 ? -2.4 : 2.4, z: Math.min(-2.9, hitter.z) }] }, { t: t1, near: [c.player, mate], far: foes });
      if (!h) break; const go = L.after(o, c, s.id, our), spot = D.replyFrom(our.opps[h.i], h, o.foes[h.i]), opps = our.opps.map((p, k) => k === h.i ? { x: spot.x, z: spot.z } : { x: p.x, z: p.z });
      const q = L.solve({ ral: o, contact: c, shot: s.id, our, me: go.me, pa: go.pa, opps }); t0 = t2; o = q.ral;
    }
    const end = legs[legs.length - 1].end; for (const l of legs) ral.hits.push({ t: l.t, player: l.by === 'near' ? 'near-1' : 'far-1', ...(l.shot ? { type: l.shot } : {}) });
    for (let f = Math.ceil(legs[0].t * fps); f / fps < end; f++) {
      // A recording of a screen: the player shows three of five frames, and each one comes up to 35 ms too late.
      const t = f / fps, before = ral.ball[ral.ball.length - 1]; if (recorded && [1, 3].includes(f % 5)) continue; const shown = recorded ? Math.max(before ? before[0] + 0.016 : 0, Math.ceil((t + 0.02 * r()) * 60) / 60) : t; const l = legs.find(q => t >= q.t && t < q.end); if (!l || r() < lost) continue;
      // a fast ball is a line in the picture, and the detector finds different places of it
      const q = P.at(l.tr, Math.max(0, Math.min(l.tr.dur, t - l.t + (blur ? blur * r.gauss() : 0)))), a = C.project(cam, [q.x, q.y, q.z]); if (seen(a)) ral.ball.push([shown, a[0] + sigma * r.gauss(), a[1] + sigma * r.gauss()]);
      const k = Math.max(0, people.findLastIndex(p => p.t <= t)), A = people[k], B = people[k + 1] || A, u = B === A ? 0 : (t - A.t) / (B.t - A.t);
      for (const half of ['near', 'far']) A[half].forEach((p, j) => { const e = B[half][j], b = C.project(cam, [p.x + (e.x - p.x) * u, 0, p.z + (e.z - p.z) * u]); if (seen(b)) ral.feet.push([t, b[0] + 4 * r.gauss(), b[1] + 4 * r.gauss()]); });
    }
    // the name of the player comes from the tracks, as in a real match
    const who = tracks(ral, cam); ral.hits.forEach((h, k) => { const q = legs[k].tr.pts, d = id => { const p = whereAt(who[id], h.t); return p ? Math.hypot(p.x - q[0], p.z - q[2]) : 99; }, half = legs[k].by; h.player = d(`${half}-1`) <= d(`${half}-2`) ? `${half}-1` : `${half}-2`; });
    truth.push(legs.map(l => ({ t: l.t, by: l.by, shot: l.shot, kmh: Math.hypot(l.tr.pts[3], l.tr.pts[4], l.tr.pts[5]) * 3.6 }))); if (!hits) delete ral.hits; out.push(ral);
  }
  return { match: { source: 'synthetic', level: 'synthetic', size: SIZE, sigma, ...(blur ? { jitter: blur } : {}), fps, recorded, court, rallies: out }, truth };
}

if (require.main === module) { const [n = 10, fps = 25, sigma = 1.5] = process.argv.slice(2).map(Number); process.stdout.write(JSON.stringify(match({ rallies: n, fps, sigma }).match)); }
module.exports = { match, CAMERA, SIZE };
