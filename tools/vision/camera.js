// The camera of a match video: position, direction, focal length and lens distortion from known points of the court.
// Coordinates are the ones of js/physics.js: x across the court, z along it, y up, the net at z = 0. The near half of the picture is z > 0.
'use strict';
const { COURT } = require('../../js/physics.js'), { levenberg } = require('./fit.js');

/* Points that a person or a model can find in the picture. A single plane does not give the focal length well,
   thus use at least two points above the floor: the top of the glass (3 m) or of the mesh (4 m) in the corners. */
const POINTS = {};
for (const [s, z] of [['near', 1], ['far', -1]]) for (const [h, x] of [['left', -1], ['right', 1]]) {
  POINTS[`${s}-${h}-floor`] = [x * COURT.halfW, 0, z * COURT.halfL];
  POINTS[`${s}-${h}-service`] = [x * COURT.halfW, 0, z * COURT.service];
  POINTS[`${s}-${h}-glass-top`] = [x * COURT.halfW, COURT.backGlass, z * COURT.halfL];
  POINTS[`${s}-${h}-mesh-top`] = [x * COURT.halfW, COURT.backTop, z * COURT.halfL];
}
for (const s of ['near', 'far']) POINTS[`${s}-service-middle`] = [0, 0, (s === 'near' ? 1 : -1) * COURT.service];
for (const [h, x] of [['left', -1], ['right', 1]]) { POINTS[`net-${h}-floor`] = [x * COURT.halfW, 0, 0]; POINTS[`net-${h}-top`] = [x * COURT.halfW, COURT.netP, 0]; }
POINTS['net-middle-top'] = [0, COURT.netC, 0];

// p: [x, y, z, yaw, pitch, roll, log of the focal length in picture widths, k1, shift]. yaw 0 looks along −z. shift: the optical centre below the middle of the picture, in picture heights. A cut picture has one.
function make(p, size) {
  const [x, y, z, yaw, pitch, roll, lf, k1, shift = 0] = p, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const fwd = [sy * cp, sp, -cy * cp], r0 = [cy, 0, sy], u0 = [-sy * sp, cp, cy * sp];
  const right = r0.map((v, i) => v * cr + u0[i] * sr), up = r0.map((v, i) => -v * sr + u0[i] * cr);
  return { p, size, pos: [x, y, z], fwd, right, up, f: Math.exp(lf) * size[0], k1, cu: size[0] / 2, cv: size[1] * (0.5 + shift) };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The pixel of a point, or null if the point is behind the camera.
function project(cam, q) {
  const d = [q[0] - cam.pos[0], q[1] - cam.pos[1], q[2] - cam.pos[2]], w = dot(d, cam.fwd); if (w < 0.05) return null;
  const a = dot(d, cam.right) / w, b = dot(d, cam.up) / w, k = 1 + cam.k1 * (a * a + b * b);
  return [cam.cu + cam.f * a * k, cam.cv - cam.f * b * k];
}
// The direction of the ray through a pixel. Its part along the axis of the camera is 1.
function ray(cam, u, v) {
  const a0 = (u - cam.cu) / cam.f, b0 = (cam.cv - v) / cam.f; let a = a0, b = b0;
  for (let i = 0; i < 12; i++) { const k = 1 + cam.k1 * (a * a + b * b); a = a0 / k; b = b0 / k; }
  return cam.fwd.map((f, i) => f + a * cam.right[i] + b * cam.up[i]);
}
// The point of the ray through a pixel on the plane axis = value. axis: 0 is x, 1 is y, 2 is z.
function onPlane(cam, u, v, axis, value) {
  const d = ray(cam, u, v), s = (value - cam.pos[axis]) / d[axis]; return s > 0 && Number.isFinite(s) ? cam.pos.map((p, i) => p + s * d[i]) : null;
}

// The glass panels are 2 m wide, so the posts between them are good points: they are high and easy to see.
for (const [s, z] of [['near', 1], ['far', -1]]) for (const x of [-3, -1, 1, 3]) for (const [h, y] of [['glass-top', COURT.backGlass], ['mesh-top', COURT.backTop], ['floor', 0]]) POINTS[`${s}-post${x > 0 ? '+' : ''}${x}-${h}`] = [x, y, z * COURT.halfL];

/* marks: { name of a point: [u, v] }. Returns the camera with rms, the typical error in pixels.
   The search starts behind each back glass and at each side, because a wrong start can stop in a mirror solution. */
function calibrate(marks, size, opt = {}) {
  const list = Object.entries(marks).map(([k, uv]) => { if (!POINTS[k]) throw new Error(`Unknown court point: ${k}`); return [POINTS[k], uv]; });
  if (list.length < 6) throw new Error(`The camera needs at least 6 points, there are ${list.length}`);
  const high = list.filter(([q]) => q[1] > 0.5).length, sigma = opt.sigma || 2, starts = [];
  for (const [x, z, yaw] of [[0, 18, 0], [14, 0, -Math.PI / 2], [-14, 0, Math.PI / 2], [0, -18, Math.PI]]) for (const y of [3, 8]) for (const f of [0.7, 1.4]) starts.push([x, y, z, yaw, -Math.atan2(y, 16), 0, Math.log(f), 0]);
  // a weak expectation keeps the roll and the distortion near zero if the points do not determine them
  const res = p => { const c = make(p, size), o = []; for (const [q, [u, v]] of list) { const a = project(c, q); o.push(a ? (a[0] - u) / sigma : 1e4, a ? (a[1] - v) / sigma : 1e4); } o.push(p[5] / 0.1, p[7] / 0.15); return o; };
  let best = null; for (const s of starts) { const r = levenberg(res, s, [1e-4, 1e-4, 1e-4, 1e-6, 1e-6, 1e-6, 1e-6, 1e-5], { max: 80 }); if (r && (!best || r.cost < best.cost)) best = r; }
  if (!best) throw new Error('The camera has no solution');
  const cam = make(best.x, size), miss = list.map(([q, [u, v]]) => { const a = project(cam, q); return a ? Math.hypot(a[0] - u, a[1] - v) : 1e4; });
  return Object.assign(cam, { rms: Math.sqrt(miss.reduce((a, v) => a + v * v, 0) / miss.length), worst: Object.keys(marks)[miss.indexOf(Math.max(...miss))], flat: high < 2 });
}

// The part of the picture where the ball can be: the court and 7 m of air above it. The crowd beside the court moves also, and the detector must not look at it.
function region(cam) {
  const p = []; for (const x of [-5.3, 5.3]) for (const z of [-10.3, 0, 10.3]) for (const y of [0, 7]) { const a = project(cam, [x, y, z]); if (a) p.push(a); }
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => { const h = []; for (const q of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
}

// node camera.js court.json width height: the error of the camera, its list p and the region, for detect.py and padeltracker.js
if (require.main === module) { const [f, w, h] = process.argv.slice(2), cam = calibrate(JSON.parse(require('fs').readFileSync(f, 'utf8')), [+w, +h]); console.log(JSON.stringify({ rms: cam.rms, worst: cam.worst, flat: cam.flat, p: cam.p, region: region(cam) })); }

module.exports = { region, POINTS, make, project, ray, onPlane, calibrate };
