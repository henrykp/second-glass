/* Compares the measurements with the values of the app, for the items of issue #48.
   node tools/vision/report.js match.json […] [--json] */
'use strict';
const fs = require('fs'), D = require('../../js/drills.js'), L = require('../../js/long.js'), { SURF } = require('../../js/physics.js'), { measure, median, quantile } = require('./match.js');

/* kind: 'physics' is the same for all players, so a professional match can answer the item.
   'play' depends on the player. A professional match then shows only a limit or a direction, and it does not complete an item about club players.
   'mixed' puts shots together that have different values in the app, such as a flat serve and a serve with slice. It shows the size of the value, and it never completes the item.
   'coach' asks which choice is best. The video shows only what the players do, thus it never completes the item.
   app: the value of the app. It comes from the code where the code has it. A fixed number comes from the text of the item in #48 and has "text: true": if the item changes, change it here also. near: the difference that a user of the app does not see. pick: selects the values. of: 'median' or 'top' (95%). */
const kmh = id => D.SHOTS[id].max * 3.6, glass = v => SURF.glass.e - SURF.glass.fade * Math.max(0, v - 6), floor = v => SURF.floor.e - SURF.floor.fade * Math.max(0, v - 6);
const ITEMS = [
  { id: 1, name: 'Glass: restitution, difference from the app at the same speed', kind: 'physics', from: 'glass-e', map: q => q.v - glass(q.into), app: 0, near: 0.03 },
  { id: 2, name: 'Second bounce after the back glass, m farther than the app for the same ball', kind: 'physics', from: 'out-back', pick: q => Number.isFinite(q.off), map: q => q.off, app: 0, near: 0.3 },
  { id: 2, name: 'Second bounce after a normal ball, m from the back glass', kind: 'play', from: 'out-back', pick: q => q.first > 2 && q.first < 3.2, app: 3.5, text: true, near: 0.6 },
  { id: 2, name: 'Second bounce after a ball near the glass, m', kind: 'play', from: 'out-back', pick: q => q.first < 1.4, app: 5.15, text: true, near: 0.6 },
  { id: 3, name: 'Second bounce after two walls, m farther than the app for the same ball', kind: 'physics', from: 'out-two', app: 0, near: 0.3 },
  { id: 3, name: 'Second bounce after "side, then back", m', kind: 'play', from: 'out-side,back', app: 3, text: true, near: 0.6 },
  { id: 3, name: 'Second bounce after "back, then side", m', kind: 'play', from: 'out-back,side', app: 5, text: true, near: 0.6 },
  { id: 4, name: 'Height of a serve after the bounce, m (app: heavy slice)', kind: 'mixed', from: 'serve-rise', app: 0.53, text: true, near: 0.08 },
  { id: 6, name: 'Floor: restitution, difference from the app at the same speed', kind: 'physics', from: 'floor-e', map: q => q.v - floor(q.into), app: 0, near: 0.03 },
  { id: 6, name: 'Floor: friction of a ball that comes in at a low angle', kind: 'physics', from: 'floor-mu', app: SURF.floor.mu, near: 0.05 },
  { id: 7, name: 'Highest point after the back glass, after an overhead, m', kind: 'mixed', from: 'high-after-glass', app: 1.55, text: true, near: 0.15 },
  { id: 10, name: 'Speed of a fast run (95%), m/s', kind: 'play', from: 'run', of: 'top', app: D.RUN.v, near: 0.4 },
  { id: 10, name: 'Time of a lob in the air, s', kind: 'play', from: 'lob-time', app: 2.15, text: true, near: 0.2 },
  { id: 11, name: 'Part of lobs in the hits after the glass', kind: 'coach', from: 'lob-after-glass', of: 'mean', app: 58 / 60, text: true, near: 0.1 },
  { id: 18, name: 'Height of all overheads, m (app: bandeja 1.8, smash 2.3)', kind: 'mixed', from: 'height-overhead', app: 2.05, text: true, near: 0.25 },
  { id: 24, name: 'Speed of all overheads (95%), km/h (app: smash)', kind: 'mixed', from: 'speed-overhead', of: 'top', app: kmh('smash'), near: 10 },
  { id: 24, name: 'Speed of a smash (95%), km/h', kind: 'play', from: 'speed-smash', of: 'top', app: kmh('smash'), near: 10 },
  { id: 24, name: 'Speed of a bandeja (95%), km/h', kind: 'play', from: 'speed-bandeja', of: 'top', app: kmh('bandeja'), near: 8 },
  { id: 24, name: 'Speed of a víbora (95%), km/h', kind: 'play', from: 'speed-vibora', of: 'top', app: kmh('vibora'), near: 8 },
  { id: 28, name: 'Distance of a smash from the net, m', kind: 'coach', from: 'distance-smash', app: D.NEAR, near: 0.7 },
  { id: 30, name: 'Distance from the net of the pair that hit a lob, when the opponents hit after the glass, m', kind: 'play', from: 'net-after-lob', app: 3, text: true, near: 0.5 },
  { id: 33, name: 'Place of a pair that received one lob, m from the net', kind: 'play', from: 'waiters-net', pick: q => q.lobs === 1 && q.v < L.HALF, app: -L.waitZ(1), near: 0.5 },
  { id: 35, name: 'Place of a pair at the net, m', kind: 'play', from: 'waiters-net', pick: q => q.v < L.NEAR, app: L.NET, near: 0.5 },
  { id: 35, name: 'Place of a pair at the back, m', kind: 'play', from: 'waiters-net', pick: q => q.v >= L.HALF, app: L.BASE, near: 0.5 },
  { id: 37, name: 'Hits in a rally', kind: 'play', from: 'hits', app: 2 * L.MAX, near: 2 },
];
// A video of a match does not answer these items. The reason tells what can.
const NOT = [
  ['5, 27', 'One camera does not see the spin. Use slow motion of the ball near the camera.'], ['8, 9, 16, 25, 26', 'The tracks do not have the names of these shots. A person must label them.'],
  ['13, 14, 15, 17, 29, 31, 34', 'The question is about the best choice for a beginner. Ask a coach.'], ['12, 20, 21, 22, 36', 'The measurement is possible, but it is not made yet.'], ['19', 'It needs the pose of the arm in 3D.'], ['23', 'Read the current rules of the FIP.'], ['32', 'It needs matches of club players of three levels.'],
];

const LEAST = 20, stat = { median, mean: a => a.reduce((x, y) => x + y, 0) / a.length, top: a => quantile(a, 0.95) };
// The 95% range of a statistic, from repeated samples of the same list. The sequence of random numbers is fixed, so a report can be repeated.
function range(a, f) { const r = D.rng(7), o = []; for (let i = 0; i < 400; i++) o.push(f(a.map(() => a[Math.floor(r() * a.length)]))); return [quantile(o, 0.025), quantile(o, 0.975)]; }

function compare(values, level) {
  return ITEMS.map(it => {
    const all = (values[it.from] || []).filter(it.pick || (() => true)).map(it.map || (q => q.v)), n = all.length, f = stat[it.of || 'median'], row = { id: it.id, name: it.name, kind: it.kind, app: it.app, n };
    if (n < 5) return { ...row, result: 'no data' };
    const v = f(all), [lo, hi] = range(all, f), out = lo > it.app + it.near || hi < it.app - it.near, within = lo >= it.app - it.near && hi <= it.app + it.near;
    const result = n < LEAST ? 'more data necessary' : out ? 'differs' : within ? 'agrees' : 'not clear';
    return { ...row, v, lo, hi, result, closes: result !== 'not clear' && n >= LEAST && (it.kind === 'physics' || (it.kind === 'play' && level === 'club')) };
  });
}

// Many match files: the values of all of them together.
function join(all) { const v = {}; for (const m of all) for (const k in m.values) v[k] = [...(v[k] || []), ...m.values[k]]; return v; }
// Only club matches together are a club result. One professional match changes the level of all of them.
const levelOf = matches => (matches.find(m => m.level !== 'club') || { level: matches.length ? 'club' : 'unknown' }).level || 'unknown';
const num = v => v === undefined ? '' : Math.abs(v) >= 20 ? v.toFixed(0) : v.toFixed(2);
function text(rows, level) {
  const o = [`| Item | Measurement | App | Video (95% range) | Number | Result | Can complete the item |`, `|---|---|---|---|---|---|---|`];
  for (const r of rows) o.push(`| ${r.id} | ${r.name} | ${num(r.app)} | ${r.v === undefined ? '' : `${num(r.v)} (${num(r.lo)} to ${num(r.hi)})`} | ${r.n} | ${r.result} | ${r.closes ? 'yes' : r.kind === 'coach' ? 'no, ask a coach' : r.kind === 'mixed' ? 'no, different shots together' : r.kind === 'play' && level !== 'club' ? 'no, the players are not club players' : 'no'} |`);
  o.push('', 'A video does not answer these items:', '', ...NOT.map(([a, b]) => `- ${a}: ${b}`)); return o.join('\n');
}

if (require.main === module) {
  const files = process.argv.slice(2).filter(a => !a.startsWith('--')); if (!files.length) { console.error('node tools/vision/report.js match.json […] [--json]'); process.exit(2); }
  const matches = files.map(f => JSON.parse(fs.readFileSync(f, 'utf8'))), all = matches.map(measure), level = levelOf(matches), rows = compare(join(all), level);
  if (process.argv.includes('--json')) console.log(JSON.stringify({ level, rows, matches: all.map(({ values, flights, lost }) => ({ values, flights, lost })) }));
  else { all.forEach((m, i) => { const bad = Object.values(m.lost).reduce((a, b) => a + b, 0); console.log(`${files[i]}: camera error ${m.camera.rms === undefined ? '?' : m.camera.rms.toFixed(1)} px${m.camera.flat ? ' (all points are on the floor: the focal length is not reliable)' : ''}, ${m.flights.length} of ${m.flights.length + bad} flights accepted`); }); console.log(); console.log(text(rows, level)); }
}
module.exports = { levelOf, compare, join, text, ITEMS, NOT };
