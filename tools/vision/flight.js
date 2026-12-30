/* The flight of the ball in 3D from its pixels in one camera.
   One camera does not show the depth. But a contact is on a known plane (floor or glass), and the gravity and the air drag are known.
   Thus a flight with a contact has one solution. The velocity before and after each contact is free: the result does not use the values of SURF,
   and we can compare it with them. */
'use strict';
const P = require('../../js/physics.js'), C = require('./camera.js'), { levenberg, solve, cost } = require('./fit.js');
const { COURT, BALL } = P, G = 9.81, K = 0.5 * 1.205 * Math.PI * BALL.r * BALL.r / BALL.m, CD = 0.55, ALPHA = 0.55, H = 1 / 25;

/* The flight from the state s = [x, y, z, vx, vy, vz] during the time T, also back in time. w: spin in rad/s. The model is the one of js/physics.js.
   The search calls this function millions of times, thus it has no objects and no closures inside. Each step uses the acceleration in the middle of the step. */
function fly(s, w, T) {
  const n = Math.max(1, Math.ceil(Math.abs(T) / H - 1e-9)), h = T / n, wx = w[0], wy = w[1], wz = w[2], W = Math.sqrt(wx * wx + wy * wy + wz * wz), spin = W > 1; let x = s[0], y = s[1], z = s[2], vx = s[3], vy = s[4], vz = s[5];
  for (let i = 0; i < n; i++) {
    let ux = vx, uy = vy, uz = vz, ax = 0, ay = 0, az = 0;
    for (let k = 0; k < 2; k++) {
      const v = Math.sqrt(ux * ux + uy * uy + uz * uz), c = K * CD * v; ax = -c * ux; ay = -G - c * uy; az = -c * uz;
      if (spin && v > 0.5) { const f = K * v / W / (2 + v / (W * BALL.r)); ax += f * (wy * uz - wz * uy); ay += f * (wz * ux - wx * uz); az += f * (wx * uy - wy * ux); }
      if (!k) { ux = vx + ax * h / 2; uy = vy + ay * h / 2; uz = vz + az * h / 2; }
    }
    x += vx * h + ax * h * h / 2; y += vy * h + ay * h * h / 2; z += vz * h + az * h * h / 2; vx += ax * h; vy += ay * h; vz += az * h;
  }
  return [x, y, z, vx, vy, vz];
}

// The surfaces: axis and value of the plane for the center of the ball, and the direction of the normal.
const X = COURT.halfW - BALL.r, Z = COURT.halfL - BALL.r;
const SURF = {
  floor: { axis: 1, at: BALL.r, n: 1 }, near: { axis: 2, at: Z, n: -1 }, far: { axis: 2, at: -Z, n: 1 }, left: { axis: 0, at: -X, n: 1 }, right: { axis: 0, at: X, n: -1 },
};
const others = axis => [0, 1, 2].filter(i => i !== axis);
const inside = q => Math.abs(q[0]) < COURT.halfW + 0.4 && Math.abs(q[2]) < COURT.halfL + 0.4 && q[1] > -0.3 && q[1] < 4.3;

// The spin after a contact follows from the change of the velocity: the friction that turns the ball also slows it.
function spinAfter(w, v0, v1, surf) {
  const { axis, n } = SURF[surf], j = v1.map((v, i) => i === axis ? 0 : v - v0[i]), rr = [0, 0, 0], k = 1 / (ALPHA * BALL.r * BALL.r); rr[axis] = -BALL.r * n;
  return [w[0] + (rr[1] * j[2] - rr[2] * j[1]) * k, w[1] + (rr[2] * j[0] - rr[0] * j[2]) * k, w[2] + (rr[0] * j[1] - rr[1] * j[0]) * k];
}

/* The model. The parameters are: two coordinates and the time of the first contact, the velocity before it, the top spin and the side spin at the hit (rev/s),
   then the velocity after each contact. Without a contact: the position and the velocity in the middle, and the spin. */
function unpack(x, kinds, t0) {
  if (!kinds.length) return { legs: [{ from: -1e9, to: 1e9, t: t0, s: x.slice(0, 6), w: spinOf(x[6], x[7], [x[3], x[4], x[5]]) }], hits: [] };
  const S = SURF[kinds[0]], q = [0, 0, 0], [a, b] = others(S.axis); q[S.axis] = S.at; q[a] = x[0]; q[b] = x[1];
  let t = x[2], v0 = x.slice(3, 6), w = spinOf(x[6], x[7], v0), p = q; const legs = [{ from: -1e9, to: t, t, s: [...p, ...v0], w }], hits = [];
  for (let i = 0; i < kinds.length; i++) {
    const v1 = x.slice(8 + 3 * i, 11 + 3 * i), w1 = spinAfter(w, v0, v1, kinds[i]); hits.push({ kind: kinds[i], t, p, v0, v1, w0: w, w1 }); w = w1;
    const leg = { from: t, to: 1e9, t, s: [...p, ...v1], w }; legs.push(leg); if (i === kinds.length - 1) break;
    const N = SURF[kinds[i + 1]]; let s = leg.s, u = 0, found = false;
    for (; u < 2.5; u += H) { const e = fly(s, w, H), d0 = s[N.axis] - N.at, d1 = e[N.axis] - N.at; if (d1 * N.n < 0 && d0 * N.n >= 0) { const f = d0 / (d0 - d1); s = fly(s, w, H * f); u += H * f; found = true; break; } s = e; }
    if (!found) return null;
    t += u; leg.to = t; p = s.slice(0, 3); v0 = s.slice(3, 6);
  }
  return { legs, hits };
}
// top: around the horizontal axis across the flight, side: around the vertical axis.
function spinOf(top, side, v) { const l = Math.hypot(v[0], v[2]) || 1, k = 2 * Math.PI; return [v[2] / l * top * k, side * k, -v[0] / l * top * k]; }
const stateAt = (m, t) => { const g = m.legs.find(l => t <= l.to) || m.legs[m.legs.length - 1]; return fly(g.s, g.w, t - g.t); };

// The states at a list of times that increase. Each one continues from its neighbor, so the time of the calculation does not grow with the square of the list.
function statesAt(m, ts) {
  const out = new Array(ts.length);
  for (const l of m.legs) {
    let lo = 0; while (lo < ts.length && ts[lo] <= l.from) lo++; let hi = lo; while (hi < ts.length && ts[hi] <= l.to) hi++; let k = lo; while (k < hi && ts[k] < l.t) k++;
    for (let i = k, s = l.s, t = l.t; i < hi; i++) { s = out[i] = fly(s, l.w, ts[i] - t); t = ts[i]; } for (let i = k - 1, s = l.s, t = l.t; i >= lo; i--) { s = out[i] = fly(s, l.w, ts[i] - t); t = ts[i]; }
  }
  return out;
}

/* The velocity at a known point and time from pixels around it. Without drag this is a linear problem.
   Then each repetition adds the change of the path by the drag of the last answer. A lob is in the air for 2 s, and without this step its start is too far from the solution. */
function velocityAt(cam, q, t0, obs) {
  let v = linear(cam, q, t0, obs, null);
  for (let i = 0; i < 4 && v && Math.hypot(...v) < 70; i++) { const m = statesAt({ legs: [{ from: -1e9, to: 1e9, t: t0, s: [...q, ...v], w: [0, 0, 0] }] }, obs.map(o => o.t)); v = linear(cam, q, t0, obs, m.map((s, k) => { const d = obs[k].t - t0; return [s[0] - q[0] - v[0] * d, s[1] - q[1] - v[1] * d, s[2] - q[2] - v[2] * d]; })) || v; }
  return v;
}
// bend: how far gravity and drag move the ball from a straight line at each time.
function linear(cam, q, t0, obs, bend) {
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  for (let k = 0; k < obs.length; k++) {
    const o = obs[k], d = C.ray(cam, o.u, o.v), dt = o.t - t0, e0 = bend ? bend[k] : [0, -G * dt * dt / 2, 0], base = q.map((p, i) => p + e0[i] - cam.pos[i]);
    const n = Math.hypot(...d), e = d.map(v => v / n), w = 1 / (base[0] ** 2 + base[1] ** 2 + base[2] ** 2);
    // the part of the position across the ray must be zero
    for (let i = 0; i < 3; i++) { const r = [0, 1, 2].map(j => (+(i === j) - e[i] * e[j])), k = -(r[0] * base[0] + r[1] * base[1] + r[2] * base[2]); for (let j = 0; j < 3; j++) { b[j] += w * r[j] * dt * k; for (let l = 0; l < 3; l++) A[j][l] += w * r[j] * dt * r[l] * dt; } }
  }
  return solve(A, b);
}

/* Changes of direction in the picture: the best division into smooth parts. A part is a cubic for each coordinate,
   or a polynomial of degree 5 if it is longer than 0.8 s, because the perspective bends the path of a lob more. price: the cost of one more part.
   Returns the times. The time is between two frames: the point where the two parts meet. */
function kinks(obs, sigma, price = 45) {
  const n = obs.length, least = 4; if (n < 2 * least) return [];
  // The sums for a part grow with its last point, so each division costs the same. The time is relative to the first point of the part.
  const part = i => {
    const S = new Array(11).fill(0), U = new Array(6).fill(0), V = new Array(6).fill(0), t0 = obs[i].t, u0 = obs[i].u, v0 = obs[i].v; let q = 0, k = i;
    return j => {
      for (; k <= j; k++) { const h = (obs[k].t - t0) * 2, u = obs[k].u - u0, v = obs[k].v - v0; let p = 1; for (let a = 0; a < 11; a++) { S[a] += p; if (a < 6) { U[a] += p * u; V[a] += p * v; } p *= h; } q += u * u + v * v; }
      const m = Math.min(obs[j].t - t0 > 0.8 ? 5 : 3, j - i - 2) + 1, A = Array.from({ length: m }, (_, a) => S.slice(a, a + m)), cu = solve(A, U.slice(0, m)), cv = solve(A, V.slice(0, m)); if (!cu || !cv) return null;
      let e = q; for (let a = 0; a < m; a++) e -= cu[a] * U[a] + cv[a] * V[a];
      return { e: Math.max(0, e) / (sigma * sigma), at: t => { const h = (t - t0) * 2; let u = 0, v = 0; for (let a = m - 1; a >= 0; a--) { u = u * h + cu[a]; v = v * h + cv[a]; } return [u + u0, v + v0]; } };
    };
  }, poly = (i, j) => part(i)(j);
  const best = new Array(n + 1).fill(Infinity), from = new Array(n + 1).fill(-1); best[0] = 0;
  for (let i = 0; i <= n - least; i++) { if (best[i] === Infinity) continue; const to = part(i); for (let j = i + least; j <= Math.min(n, i + 90); j++) { const p = to(j - 1); if (p && best[i] + p.e + price < best[j]) { best[j] = best[i] + p.e + price; from[j] = i; } } }
  if (best[n] === Infinity) return [];
  const cuts = []; for (let j = n; j > 0; j = from[j]) cuts.unshift(from[j]);
  return cuts.slice(1).map((c, k) => {
    const a = poly(cuts[k], c - 1), b = poly(c, (cuts[k + 2] || n) - 1), t0 = obs[c - 1].t, t1 = obs[c].t; let t = (t0 + t1) / 2, d = Infinity;
    for (let i = 0; i <= 40; i++) { const s = t0 + (t1 - t0) * i / 40, p = a.at(s), q = b.at(s), e = Math.hypot(p[0] - q[0], p[1] - q[1]); if (e < d) { d = e; t = s; } }
    return { t, uv: a.at(t).map((v, i) => (v + b.at(t)[i]) / 2) };
  });
}

/* The error of a point: sigma across the path, and more along the path if the time of the frame is not exact (jitter, in seconds).
   A recording of a screen shows a frame up to 20 ms too early or too late. A ball at 1000 pixels each second is then 20 pixels away, but still on its path. */
function errors(obs, sigma, jitter) {
  return obs.map((o, i) => {
    const a = obs[Math.max(0, i - 1)], b = obs[Math.min(obs.length - 1, i + 1)], du = b.u - a.u, dv = b.v - a.v, d = Math.hypot(du, dv) || 1, along = Math.hypot(sigma, jitter * d / Math.max(0.01, b.t - a.t)), c = du / d, s = dv / d;
    return (eu, ev) => [(eu * c + ev * s) / along, (ev * c - eu * s) / sigma];
  });
}
// The error for the search of the contacts, where the direction of the path is not important.
const wide = (obs, sigma, jitter) => { const v = obs.slice(1).map((o, i) => Math.hypot(o.u - obs[i].u, o.v - obs[i].v) / Math.max(0.01, o.t - obs[i].t)).sort((a, b) => a - b); return Math.hypot(sigma, 0.7 * jitter * (v[v.length >> 1] || 0)); };

/* The true times of the frames. A recording of a screen loses frames and shows the others up to 35 ms too early or too late.
   But the ball is a clock. The match has a constant rate, so between two points the ball flies a whole number of steps, and its velocity changes only a little from step to step.
   The search finds the sequence of steps with the smoothest velocity for the full track. A contact changes the velocity suddenly, thus the cost of one change has a limit.
   period: seconds between two frames of the match. Returns the points with new times, and rough: the typical change of the velocity before and after, in units of its expected error. */
function retime(obs, period, sigma) {
  const R = 2, W = 2 * R + 1, n = obs.length, k0 = obs.map(o => Math.round(o.t / period)); if (n < 8) return { obs, rough: [0, 0] };
  const change = (i, d1, d2) => { const a = obs[i - 2], b = obs[i - 1], c = obs[i], e = Math.hypot((c.u - b.u) / d2 - (b.u - a.u) / d1, (c.v - b.v) / d2 - (b.v - a.v) / d1); return e / (0.4 + sigma * Math.sqrt(2 / (d1 * d1) + 2 / (d2 * d2))); };
  const away = s => ((s - R) / 1.5) ** 2 * 0.3, back = []; let cost = new Array(W * W).fill(Infinity);
  for (let a = 0; a < W; a++) for (let b = 0; b < W; b++) if (k0[1] + b > k0[0] + a) cost[a * W + b] = away(a) + away(b);
  for (let i = 2; i < n; i++) {
    const next = new Array(W * W).fill(Infinity), from = new Int8Array(W * W), gap = k0[i] - k0[i - 1] > 12 || k0[i - 1] - k0[i - 2] > 12;
    for (let b = 0; b < W; b++) for (let c = 0; c < W; c++) { const d2 = k0[i] + c - k0[i - 1] - b; if (d2 < 1) continue; for (let a = 0; a < W; a++) { const d1 = k0[i - 1] + b - k0[i - 2] - a, q = cost[a * W + b]; if (d1 < 1 || q === Infinity) continue; const v = q + away(c) + (gap ? 0 : Math.min(12, change(i, d1, d2) ** 2)); if (v < next[b * W + c]) { next[b * W + c] = v; from[b * W + c] = a; } } }
    back.push(from); cost = next;
  }
  let s = cost.indexOf(Math.min(...cost)); if (cost[s] === Infinity) return { obs, rough: [0, 0] };
  const k = new Array(n); k[n - 1] = k0[n - 1] + s % W; for (let i = n - 1; i >= 2; i--) { const b = Math.floor(s / W); k[i - 1] = k0[i - 1] + b; s = back[i - 2][s] * W + b; } k[0] = k0[0] + Math.floor(s / W);
  const rough = q => { const r = []; for (let i = 2; i < n; i++) { const d1 = q[i - 1] - q[i - 2], d2 = q[i] - q[i - 1]; if (d1 > 0 && d2 > 0 && d1 < 12 && d2 < 12) r.push(change(i, d1, d2)); } return r.sort((a, b) => a - b)[r.length >> 1]; };
  return { obs: obs.map((o, i) => ({ ...o, t: k[i] * period })), rough: [rough(k0), rough(k)] };
}

// The error of the ball in pixels, from the track: how far the middle one of five points is from a parabola through them. Contacts are rare, so the median does not see them.
function noise(obs) {
  const e = []; for (let i = 2; i < obs.length - 2; i++) {
    const q = obs.slice(i - 2, i + 3), t = q.map(o => o.t - obs[i].t); if (t[4] - t[0] > 0.3) continue; const A = [0, 1, 2].map(a => [0, 1, 2].map(b => t.reduce((s, x) => s + x ** (a + b), 0)));
    const off = k => { const c = solve(A, [0, 1, 2].map(a => q.reduce((s, o, j) => s + (o[k] - obs[i][k]) * t[j] ** a, 0))); return c ? c[0] : 0; }; e.push(Math.hypot(off('u'), off('v')));
  }
  // for equal errors in u and v, the median of this distance is 0.84 of the error
  e.sort((a, b) => a - b); return e.length ? e[e.length >> 1] / 0.84 : 1;
}

// The ball at a hit is near the feet of the player: the typical distance in x and in z, m.
const REACH = 0.7;
const fail = why => ({ ok: false, why });
/* One flight: from a hit to the next hit. obs: [{ t, u, v }]. opt: { sigma: error of the ball in pixels, jitter: error of the times in seconds, contacts: [{ t, uv }] if they are known, fewer: one of them can be incorrect }.
   Returns { ok, hits, at(t), rms, sd(f) }. sd gives the uncertainty of a value f(model). A doubtful flight has ok: false and a reason: no value is better than an incorrect one. */
function reconstruct(cam, obs, opt = {}) {
  // The time of a hit is not exact, and a ball that is hit immediately after a bounce has 1–3 points after it. Without the points at the ends, such a flight is correct. If most points are far from the flight, the ends are not the cause.
  let first = null; for (const [a, b] of [[0, 0], [0, 3], [2, 0], [2, 3]]) { const part = obs.slice(a, obs.length - b), r = attempt(cam, part, opt.contacts && part.length ? { ...opt, contacts: opt.contacts.filter(c => c.t > part[0].t && c.t < part[part.length - 1].t) } : opt); if (r.ok) return r; first = first || r; if (!(first.off < 5)) return first; } return first;
}
function attempt(cam, obs, opt) {
  const sigma = opt.sigma || 1.5, jitter = opt.jitter || 0, anchors = opt.anchors || [], unit = errors(obs, sigma, jitter); if (obs.length < 6) return fail('fewer than 6 points');
  // Several divisions of the picture path: a contact near a different one is easy to miss. The error then selects one of them.
  const lists = opt.contacts ? [opt.contacts, ...(opt.fewer && opt.contacts.length ? opt.contacts.map((_, i) => opt.contacts.filter((_, k) => k !== i)) : [])] : [80, 40, 20].map(c => kinks(obs, wide(obs, sigma, jitter), c)).filter((l, i, a) => l.length < 4 && a.findIndex(b => b.length === l.length) === i);
  if (!lists.length) return fail('more than 3 contacts');
  const ts = obs.map(o => o.t), mid = (obs[0].t + obs[obs.length - 1].t) / 2; let best = null, second = Infinity, list; const queue = [];
  const tryKinds = (kinds, points) => {
    let starts, step;
    if (kinds.length) {
      const S = SURF[kinds[0]], [a, b] = others(S.axis), vs = []; const slice = (lo, hi) => obs.filter(o => o.t > lo && o.t < hi);
      for (let i = 0; i <= kinds.length; i++) { const k = Math.max(0, i - 1), part = slice(i ? list[i - 1].t : -1e9, i < kinds.length ? list[i].t : 1e9); const v = part.length > 1 && velocityAt(cam, points[k], list[k].t, part); vs.push(v && Math.hypot(...v) < 60 ? v : null); }
      if (!vs[0]) return;
      // Two starts: the velocities from the pixels, and typical bounces. The first one is poor if a part has few points.
      const first = [points[0][a], points[0][b], list[0].t, ...vs[0], 0, 0], typical = []; let v = vs[0]; for (const k of kinds) { const { axis, n } = SURF[k]; v = v.map((c, i) => i === axis ? Math.abs(c) * n * 0.75 : c * 0.8); typical.push(...v); v = fly([0, 0, 0, ...v], [0, 0, 0], 0.3).slice(3); }
      starts = vs.every(Boolean) ? [[...first, ...vs.slice(1).flat()], [...first, ...typical]] : [[...first, ...typical]]; step = [1e-4, 1e-4, 1e-5, 1e-3, 1e-3, 1e-3, 1e-2, 1e-2, ...typical.map(() => 1e-3)];
    } else { const g = start(cam, obs, mid, anchors, sigma); if (!g) return; starts = [[...g, 0, 0]]; step = [1e-4, 1e-4, 1e-4, 1e-3, 1e-3, 1e-3, 1e-2, 1e-2]; }
    // A large error of one point counts less (Huber), because a detector sometimes finds a different object. The spin has a weak expectation: 0 ± 15 rev/s.
    const soft = e => Math.abs(e) <= 2.5 ? e : Math.sign(e) * Math.sqrt(2 * 2.5 * Math.abs(e) - 6.25);
    // A contact near the end has few points after it, thus its bounce has a weak expectation. The last step removes it from the bounces that we measure.
    const typicalBounce = m => m.hits.flatMap(h => { const { axis, n } = SURF[h.kind], a = -h.v0[axis] * n, floor = h.kind === 'floor'; return [(h.v1[axis] * n / Math.max(1, a) - (floor ? 0.74 : 0.75)) / (floor ? 0.08 : 0.15), ...others(axis).map(i => (h.v1[i] - (floor ? 0.72 : 0.9) * h.v0[i]) / (0.5 + 0.25 * Math.abs(h.v0[i])))]; });
    const make = free => y => {
      const m = unpack(y, kinds, mid), o = []; if (!m) return new Array(obs.length * 2 + 2 + 2 * anchors.length + (free ? 0 : 3 * kinds.length)).fill(1e3); const all = statesAt(m, ts);
      for (let i = 0; i < obs.length; i++) { const q = obs[i], a = all[i] && C.project(cam, all[i]); if (!a) { o.push(1e3, 1e3); continue; } const e = unit[i](a[0] - q.u, a[1] - q.v); o.push(soft(e[0]), soft(e[1])); }
      o.push(y[6] / 15, y[7] / 15); for (const p of anchors) { const a = stateAt(m, p.t); o.push(a ? (a[0] - p.x) / REACH : 1e3, a ? (a[2] - p.z) / REACH : 1e3); } if (!free) o.push(...typicalBounce(m)); return o;
    }, res = make(false);
    // Most of the combinations are far from the pixels already at the start. Only the nearest ones go to the full search.
    queue.push({ kinds, res, step, free: make(true), starts, c: Math.min(...starts.map(x => cost(res(x)))) });
  }, search = ({ kinds, res, step, free, starts }) => {
    let r = null, m = null; for (const x of starts) { const q = levenberg(res, x, step, { max: 25 }), g = q && q.cov && (!r || q.cost < r.cost - 1e-3) && unpack(q.x, kinds, mid); if (g && plausible(g, obs)) { r = q; m = g; } } if (!r) return;
    const score = r.cost + 10 * kinds.length, other = !best || best.kinds.join() !== kinds.join();       // each contact must explain a part of the error
    if (!best || score < best.score) { if (best && other) second = best.score; best = { ...r, m, kinds, score, x: r.x, step, free }; } else if (other) second = Math.min(second, score);
  };
  const walk = (i, kinds, points) => {
    if (i === list.length) return tryKinds(kinds, points);
    for (const k in SURF) { if (k === kinds[i - 1]) { if (k !== 'floor') continue; } const S = SURF[k], q = C.onPlane(cam, ...list[i].uv, S.axis, S.at); if (q && inside(q)) walk(i + 1, [...kinds, k], [...points, q]); }
  };
  for (list of lists) walk(0, [], []);
  queue.sort((a, b) => a.c - b.c); for (const q of queue.slice(0, 5)) search(q);
  if (!best) return fail('no plausible flight');
  let measured = false; if (best.kinds.length) { const q = levenberg(best.free, best.x, best.step, { max: 15 }), g = q && q.cov && unpack(q.x, best.kinds, mid); if (g && plausible(g, obs)) { Object.assign(best, q, { m: g }); measured = true; } }
  const n = obs.length, m = best.m, off = statesAt(m, ts).map((s, i) => { const o = obs[i], a = C.project(cam, s); return [a[0] - o.u, a[1] - o.v]; }), miss = off.map((q, i) => Math.hypot(...unit[i](...q))).sort((a, b) => a - b);
  const rms = Math.sqrt(off.reduce((a, q) => a + q[0] * q[0] + q[1] * q[1], 0) / n), typical = miss[n >> 1], scale = Math.max(1, best.cost / Math.max(1, 2 * n - best.x.length));
  if (typical > 1.6 || scale > 2) return { ...fail(`the flight does not agree with the pixels (${rms.toFixed(1)} px)`), off: typical };
  if (second < best.score + 9) return { ...fail('two different flights agree with the pixels'), off: typical };
  const grad = f => best.x.map((v, i) => { const h = i === 2 && best.kinds.length ? 1e-5 : 1e-3, y = [...best.x]; y[i] = v + h; const a = unpack(y, best.kinds, mid); y[i] = v - h; const b = unpack(y, best.kinds, mid); return a && b ? (f(a) - f(b)) / (2 * h) : NaN; });
  // In a recording of a screen, the corrected times have errors that are not independent. Synthetic matches with known answers show that the calculated errors are then too small by this factor.
  const sd = f => { const g = grad(f); let s = 0; for (let i = 0; i < g.length; i++) for (let j = 0; j < g.length; j++) s += g[i] * best.cov[i][j] * g[j]; return Math.sqrt(s * scale) * (jitter ? 1.3 : 1); };
  return { ok: true, measured, hits: m.hits, model: m, at: t => stateAt(m, t), sd, rms, t0: obs[0].t, t1: obs[n - 1].t };
}

// A flight without a contact: the depth follows only from the gravity. The search tries some distances from the camera.
function start(cam, obs, t, anchors = [], sigma = 1.5) {
  const o = obs.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a), d = C.ray(cam, o.u, o.v); let best = null;
  for (let s = 2; s < 45; s += 0.5) {
    const q = cam.pos.map((p, i) => p + s * d[i]); if (Math.abs(q[0]) > 7 || Math.abs(q[2]) > 12 || q[1] < 0 || q[1] > 14) continue;
    const v = velocityAt(cam, q, o.t, obs); if (!v) continue; let e = 0;
    for (const p of obs) { const a = C.project(cam, fly([...q, ...v], [0, 0, 0], p.t - o.t)); e += a ? (a[0] - p.u) ** 2 + (a[1] - p.v) ** 2 : 1e6; }
    for (const p of anchors) { const a = fly([...q, ...v], [0, 0, 0], p.t - o.t); e += sigma * sigma * ((a[0] - p.x) ** 2 + (a[2] - p.z) ** 2) / REACH ** 2; }
    if (!best || e < best.e) best = { e, x: [...fly([...q, ...v], [0, 0, 0], t - o.t)] };
  }
  return best && best.x;
}

// The limits are wide, so they remove incorrect contacts and not unusual ones. A contact cannot add energy, and the ball must stay above the floor and near the court.
function plausible(m, obs) {
  for (const h of m.hits) {
    const { axis, n } = SURF[h.kind], a = -h.v0[axis] * n, b = h.v1[axis] * n, e = b / a, [lo, hi] = h.kind === 'floor' ? [0.5, 0.95] : [0.35, 1.1];
    if (!(a > 0 && e > lo && e < hi) || !inside(h.p) || Math.hypot(...h.v1) > 1.1 * Math.hypot(...h.v0) + 0.5) return false;
    const slip = Math.hypot(...others(axis).map(i => h.v1[i] - h.v0[i])); if (slip > 0.8 * (a + b) + 1.5) return false;       // friction has a limit
  }
  for (const s of statesAt(m, obs.map(o => o.t))) { if (!s || s[1] < -0.4 || s[1] > 16 || Math.abs(s[0]) > 7 || Math.abs(s[2]) > 12.5) return false; }
  return true;
}

// The bounce values of a contact: speed into the surface, restitution, and the part of the speed that stays.
// into: the speed into the surface. e: the part of it that comes back. mu: the lost speed along the surface divided by the push of the surface. A ball that slides has the friction of the surface here, and a ball that rolls has less.
function bounceOf(hit) {
  const { axis, n } = SURF[hit.kind], a = -hit.v0[axis] * n, b = hit.v1[axis] * n, s0 = Math.hypot(...hit.v0), s1 = Math.hypot(...hit.v1), [i, j] = others(axis);
  return { into: a, e: b / a, keep: s1 / s0, speed: s0, along: Math.hypot(hit.v0[i], hit.v0[j]), mu: Math.hypot(hit.v1[i] - hit.v0[i], hit.v1[j] - hit.v0[j]) / (a + b) };
}

module.exports = { noise, retime, wide, fly, statesAt, kinks, reconstruct, bounceOf, stateAt, SURF, CD };
