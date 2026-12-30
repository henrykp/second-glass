/* Makes match files from the labels of PadelTracker100 (CC BY 4.0, DOI 10.5281/zenodo.17020011): ball, players and shots of two finals of 2022.
   node tools/vision/padeltracker.js folder out   → out-F.json and out-M.json. The folder has the files of labels.zip. */
'use strict';
const fs = require('fs'), C = require('./camera.js'), F = require('./flight.js'), M = require('./match.js');
// A fast ball is a line in the picture, and the labels are at different places of this line: seconds along the path.
const BLUR = 0.005, FPS = 25, SIZE = [1920, 1080], TYPES = { Serve: 'serve', Forehand: 'forehand', Backhand: 'backhand', Smash: 'overhead', Dropshot: 'drop', Other: 'other' };

/* The dataset gives a map from pixels to the floor, x 0…10 and y 0…20 m, and no points above the floor. */
function floorMarks(H) {
  const [[a, b, c], [d, e, f], [g, h, i]] = H, K = [[e * i - f * h, c * h - b * i, b * f - c * e], [f * g - d * i, a * i - c * g, c * d - a * f], [d * h - e * g, b * g - a * h, a * e - b * d]], marks = {};
  for (const k in C.POINTS) { const [x, y, z] = C.POINTS[k]; if (y) continue; const q = K.map(r => r[0] * (x + 5) + r[1] * (z + 10) + r[2]); marks[k] = [q[0] / q[2], q[1] / q[2]]; }
  return marks;
}

/* The video has 30 frames each second, but the match has 25: each sixth frame repeats the frame before it. The position of the repeated frame changes where the video has a cut.
   ball: Map from frame to pixel. Returns the parts [{ from, to, time(frame), repeated(frame) }] with one position each. */
function clocks(ball, first, last) {
  const rep = []; for (let f = first + 1; f <= last; f++) { const a = ball.get(f - 1), b = ball.get(f); if (a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 0.5) rep.push(f); }
  const runs = []; for (const f of rep) { const r = runs[runs.length - 1]; if (r && (f - r.f) % 6 === 0) { r.f = f; r.n++; } else runs.push({ from: f, f, n: 1 }); }
  // a ball that does not move also repeats, thus one repeat alone shows nothing
  const good = runs.filter(r => r.n >= 3), out = []; for (const r of good) { const p = out[out.length - 1]; if (p && (r.from - p.f) % 6 === 0) p.f = r.f; else out.push({ ...r }); }
  const until = i => out[i + 1] ? Math.max(out[i].f, out[i + 1].from - 6) : Math.min(last, out[i].f + 30);
  return out.map((r, i) => ({ from: i ? Math.max(r.from - 5, until(i - 1) + 1) : Math.max(first, r.from - 30), to: until(i), phase: r.from % 6 })).filter(r => r.to - r.from > 20)
    .map(r => ({ ...r, repeated: f => f % 6 === r.phase, time: f => (f - Math.floor((f - r.phase) / 6)) / FPS }));
}

function read(folder, name, camera) {
  const get = k => JSON.parse(fs.readFileSync(`${folder}/${name}_${k}.json`, 'utf8')), frames = j => new Map(j.images.map(i => [i.id, +i.file_name.slice(6, 12)]));
  const b = get('ball'), at = frames(b), ball = new Map(); for (const a of b.annotations) if (a.category_id === 1) ball.set(at.get(a.image_id), [a.bbox[0] + a.bbox[2] / 2, a.bbox[1] + a.bbox[3] / 2]);
  const p = get('pose'), pt = frames(p), poses = new Map(); for (const a of p.annotations) { const f = pt.get(a.image_id); if (!poses.has(f)) poses.set(f, []); poses.get(f).push(a.keypoints); }
  const shots = []; let last = null, end = 0;
  for (const line of fs.readFileSync(`${folder}/${name}_shots.csv`, 'utf8').trim().split(/\r?\n/).slice(1)) { const [file, has, type] = line.split(';'), f = +file.slice(6, 12); end = f; if (has !== '1') { last = null; continue; } if (last && last.type === TYPES[type] && f === last.to + 1) last.to = f; else shots.push(last = { from: f, to: f, type: TYPES[type] }); }
  const marks = floorMarks(get('homography').homography[0].H), cam = camera ? C.make(camera, SIZE) : C.calibrate(marks, SIZE, { sigma: 1 });
  return { ball, poses, shots, end, marks, cam };
}

// The width of a racket and an arm: the ball is not farther than this from the wrist at a hit, m in the picture.
const ARM = 1.1, HEIGHT = 1.75;
/* A label covers the full stroke, and the hit is in its middle part. The ball changes its direction there, near a wrist. */
function contact(shot, d, clock, turns) {
  const near = f => { const b = d.ball.get(f); let best = null; for (const k of (b && d.poses.get(f)) || []) { const scale = Math.max(20, Math.abs(k[1] - (k[46] + k[49]) / 2) / HEIGHT); for (const w of [9, 10]) { const m = Math.hypot(k[3 * w] - b[0], k[3 * w + 1] - b[1]) / scale; if (!best || m < best.m) best = { m, k, f }; } } return best; };
  let best = null; for (let f = shot.from - 3; f <= shot.to + 3; f++) {
    const q = near(f); if (!q || q.m > ARM) continue; const t = clock.time(f), turn = turns.reduce((a, k) => Math.abs(k.t - t) < Math.abs(a - t) ? k.t : a, Infinity), off = Math.abs(turn - t);
    const mid = Math.abs((f - shot.from) / (shot.to - shot.from + 1) - 0.45), score = q.m + 0.4 * mid + (off < 0.05 ? 0 : 0.6); if (!best || score < best.score) best = { ...q, score, t: off < 0.05 ? turn : t, turn: off < 0.05 };
  } return best;
}

/* The rallies: from a serve to the last hit before the next serve. A cut of the video also ends a rally. */
function convert(d) {
  const rallies = [], frames = [...d.ball.keys()], parts = clocks(d.ball, Math.min(...frames), Math.max(...frames));
  const foot = k => { const q = C.onPlane(d.cam, (k[45] + k[48]) / 2, (k[46] + k[49]) / 2, 1, 0.1); return q && C.project(d.cam, [q[0], 0, q[2]]); };
  for (const c of parts) {
    const groups = []; for (const s of d.shots.filter(s => s.from >= c.from && s.to <= c.to)) { const g = groups[groups.length - 1]; if (!g || s.type === 'serve' || s.from - g[g.length - 1].to > 120) groups.push([s]); else g.push(s); }
    groups.forEach((g, i) => {
      const first = Math.max(c.from, g[0].from - 10), last = Math.min(c.to, groups[i + 1] ? groups[i + 1][0].from - 10 : Infinity, g[g.length - 1].to + 75), ball = [], feet = [];
      for (let f = first; f <= last; f++) if (!c.repeated(f)) { const t = c.time(f), b = d.ball.get(f); if (b) ball.push([t, ...b]); for (const k of d.poses.get(f) || []) { const q = foot(k); if (q) feet.push([t, ...q]); } }
      if (ball.length < 12) return; const who = M.people({ feet }, d.cam), obs = M.clean(ball.map(([t, u, v]) => ({ t, u, v }))), turns = F.kinks(obs, 1, 30), hits = [];
      for (const s of g) {
        const h = contact(s, d, c, turns); if (!h) continue; const px = foot(h.k), q = px && C.onPlane(d.cam, ...px, 1, 0); if (!q) continue;
        let player = null, best = 1.5; for (const id in who) { const p = who[id].reduce((a, p) => Math.abs(p.t - h.t) < Math.abs(a.t - h.t) ? p : a), m = Math.hypot(p.x - q[0], p.z - q[2]); if (m < best) { best = m; player = id; } }
        if (player && !(hits.length && h.t - hits[hits.length - 1].t < 0.2)) hits.push({ t: h.t, player, type: s.type, window: [c.time(s.from), c.time(s.to)] });
      }
      const complete = g[0].type === 'serve' && !!groups[i + 1] && hits.length === g.length;
      rallies.push({ ball: ball.map(q => q.map(v => +v.toFixed(3))), players: Object.entries(who).flatMap(([id, a]) => a.map(p => [+p.t.toFixed(3), id, +p.x.toFixed(2), +p.z.toFixed(2)])), hits, complete, fromServe: g[0].type === 'serve' });
    });
  }
  // The labels of the shots stop before the labels of the ball. The other rallies have no hits, and match.js finds them.
  for (const c of parts) {
    const first = Math.max(c.from, d.end + 1); let g = null; const flush = () => { if (g && g.ball.length > 40) { const who = M.people({ feet: g.feet }, d.cam); rallies.push({ ball: g.ball.map(q => q.map(v => +v.toFixed(3))), players: Object.entries(who).flatMap(([id, a]) => a.map(p => [+p.t.toFixed(3), id, +p.x.toFixed(2), +p.z.toFixed(2)])) }); } g = null; };
    for (let f = first; f <= c.to; f++) { if (c.repeated(f)) continue; const t = c.time(f), b = d.ball.get(f); if (g && t - g.ball[g.ball.length - 1][0] > 2) flush(); if (b) (g = g || { ball: [], feet: [] }).ball.push([t, ...b]); if (g) for (const k of d.poses.get(f) || []) { const q = foot(k); if (q) g.feet.push([t, ...q]); } if (g && t - g.ball[0][0] > 12 && !b) flush(); }
    flush();
  }
  return { source: 'PadelTracker100', level: 'pro', size: SIZE, sigma: 2, jitter: BLUR, fps: FPS, court: d.marks, camera: d.cam.p, ...(d.cam.rms === undefined ? {} : { cameraError: { rms: d.cam.rms, flat: d.cam.flat } }), rallies };
}

if (require.main === module) {
  const [folder, out, camera] = process.argv.slice(2); if (!out) { console.error('node tools/vision/padeltracker.js folder out [camera.json]'); process.exit(2); }
  for (const g of ['F', 'M']) { const m = convert(read(folder, `2022_BCN_Final${g}_1`, camera && JSON.parse(fs.readFileSync(camera, 'utf8')))); fs.writeFileSync(`${out}-${g}.json`, JSON.stringify(m)); console.log(`${g}: ${m.rallies.length} rallies, ${m.rallies.reduce((a, r) => a + (r.hits || []).length, 0)} hits, ${m.rallies.reduce((a, r) => a + r.ball.length, 0)} points of the ball`); }
}

module.exports = { convert, read, clocks, floorMarks, FPS, SIZE };
