/* Movement of a player: steps, turns, split step. The track is calculated once per rally with a step of 1/60 s,
   then the pose at any moment comes from it, so the replay can go in both directions.
   A foot that stands on the court does not slide: the body passes over it.
   The step rules come from guides, the links are in docs/footwork.md: a split step that lands at the hit of the opponent; side shuffles without crossing
   for a short way to the side, a crossover step and a run with shuffles at the end for a long way; backwards sideways, not back first; short steps before the hit,
   weight on the back foot and a step with the front foot to the ball, in a volley this step lands at the contact; then the heel of the back foot rises. */
(function (root) {
  'use strict';
  const H = 1 / 60, CH = 20, PI = Math.PI;
  const cl = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), soft = u => { u = cl(u, 0, 1); return u * u * (3 - 2 * u); };
  /* o: { t0, t1, hs: the hand, pos(t) → {x, z}, look(t) → the point where the player looks, base: where they face, k: the share of base,
     init: { p: a sample of an earlier track, hop: the last split step }: this track continues it, so the body and the feet stay where they are,
     splits: [t]: split step at the hit of the opponent, hits: [{ t, s: side of the ball, aim: {x, z}, over: overhead, air: a volley }] } */
  function bake(o) {
    const n = Math.max(4, Math.ceil((o.t1 - o.t0) / H) + 1), pad = 30, N = n + pad * 2, X = new Float64Array(N), Z = new Float64Array(N), sx = new Float64Array(N), sz = new Float64Array(N), d = new Float32Array(n * CH);
    for (let i = 0; i < N; i++) { const p = o.pos(o.t0 + (i - pad) * H); X[i] = p.x; Z[i] = p.z; }
    // The acceleration and braking are not instant: the point is averaged over 0.3 s. At the hit the body returns exactly to its calculated place.
    const A0 = 12, A1 = 6, W = []; for (let q = -A0; q <= A1; q++) W.push(Math.min(1, (q + A0 + 1) / 5, (A1 + 1 - q) / 5));
    for (let i = 0; i < N; i++) { let a = 0, b = 0, w = 0; for (let j = 0; j < W.length; j++) { const k = cl(i + j - A0, 0, N - 1); a += X[k] * W[j]; b += Z[k] * W[j]; w += W[j]; } sx[i] = a / w; sz[i] = b / w; }
    for (const h of o.hits) { const c = cl(Math.round((h.t - o.t0) / H) + pad, 0, N - 1), ex = X[c] - sx[c], ez = Z[c] - sz[c]; if (Math.hypot(ex, ez) > 1e-4) for (let i = Math.max(0, c - 24); i < Math.min(N, c + 25); i++) { const w = soft(1 - Math.abs(i - c) / 24); sx[i] += ex * w; sz[i] += ez * w; } }
    if (o.init) { const ex = o.init.p[0] - sx[pad], ez = o.init.p[1] - sz[pad]; for (let i = 0; i < N; i++) { const w = i <= pad ? 1 : 1 - soft((i - pad) / 15); sx[i] += ex * w; sz[i] += ez * w; } }
    const at = i => cl(i + pad, 1, N - 2), vx = i => (sx[at(i) + 1] - sx[at(i) - 1]) / (2 * H), vz = i => (sz[at(i) + 1] - sz[at(i) - 1]) / (2 * H);
    const face = i => {                       // the point of view with the swing included: at the hit the torso turns towards the target
      const t = o.t0 + i * H, p = o.look(t), dx = p.x - sx[at(i)], dz = p.z - sz[at(i)], l = Math.hypot(dx, dz) || 1, k = o.k; let fx = o.base.x * k + dx / l * (1 - k), fz = o.base.z * k + dz / l * (1 - k);
      if (Math.hypot(fx, fz) < 0.15) { fx = o.base.x; fz = o.base.z; }
      for (const h of o.hits) { const w = soft((t - h.t + 0.75) / 0.35) * (1 - soft((t - h.t - 0.3) / 0.4)), a = Math.hypot(h.aim.x, h.aim.z) || 1; fx += (h.aim.x / a - fx) * w * 0.9; fz += (h.aim.z / a - fz) * w * 0.9; }
      return Math.atan2(fx, fz);
    };
    /* Runs: the parts where the body moves. The type of step is selected once per run from its length and direction. */
    const move = new Array(n).fill(null), nextHit = i => o.hits.find(h => h.t > o.t0 + i * H - 0.05);
    for (let i = 0; i < n; i++) {
      if (Math.hypot(vx(i), vz(i)) < 0.3) continue; let e = i, gap = 0; for (let q = i; q < n && gap < 8; q++) if (Math.hypot(vx(q), vz(q)) < 0.3) gap++; else { gap = 0; e = q; }
      const dx = sx[at(e)] - sx[at(i)], dz = sz[at(e)] - sz[at(i)], L = Math.hypot(dx, dz), a = wrap(Math.atan2(dx, dz) - face(i)), b = Math.abs(a), h = nextHit(i);
      const m = { i, e, L, x: sx[at(e)], z: sz[at(e)], kind: b < 0.87 ? 'run' : b < 2.2 ? L < 2.5 ? 'side' : 'cross' : L < 1.2 ? 'side' : 'back', turned: b >= 2.2, sg: b > 2.6 ? h ? -h.s : -o.hs : Math.sign(a) || 1 };
      for (let q = i; q <= e; q++) move[q] = m; i = e;
    }
    const steps = []; let yaw = face(0), wy = 0, hip = yaw, wh = 0, last = 0, lock = -9, hop = -9, bob = 0, pump = 0, crouch = 0;
    const feet = [-1, 1].map(j => ({ j, x: 0, z: 0, yaw, sw: null, p: 0 }));
    const wide = (i, h) => { const v = Math.hypot(vx(i), vz(i)), m = Math.atan2(vx(i), vz(i)); return 0.22 - 0.12 * soft((v - 0.8) / 2.4) * Math.abs(Math.cos(m - h)); };
    const home = (i, j, h, w) => ({ x: sx[at(i)] - Math.cos(h) * j * w, z: sz[at(i)] + Math.sin(h) * j * w });
    for (const f of feet) { const q = home(0, f.j, hip, 0.22); f.x = q.x; f.z = q.z; f.yaw = hip + f.j * -0.18; }
    if (o.init) {
      const p = o.init.p; yaw = p[6]; hip = p[7]; pump = p[9]; hop = o.init.hop;
      // a foot in the air is in the middle of its step, so it still has to land
      feet.forEach((f, k) => { const q = 10 + k * 5; f.x = p[q]; f.z = p[q + 1]; f.p = p[q + 3]; f.yaw = p[q + 4]; if (p[q + 2] > 0.01) { const g = home(8, f.j, hip, 0.22); f.sw = { x0: 2 * f.x - g.x, z0: 2 * f.z - g.z, y0: f.yaw, x1: g.x, z1: g.z, y1: f.yaw, t: o.t0 - 0.12, dur: 0.24, h: p[q + 2], k: 0, as: 'step' }; last = f.j; } });
    }
    const go = (f, x, z, y, t, dur, h, k) => { f.sw = { x0: f.x, z0: f.z, y0: f.yaw, x1: x, z1: z, y1: f.yaw + wrap(y - f.yaw), t, dur, h, k: k || 0, as: 'step' }; last = f.j; };
    // the foot landed: the step sound reads this event
    const down = (f, s, i, t) => { const v = Math.hypot(vx(i), vz(i)), w = Math.hypot(vx(i + 5), vz(i + 5)), u = Math.hypot(vx(i - 5), vz(i - 5)); steps.push({ t, j: f.j, x: s.x1, z: s.z1, up: PI * s.h / s.dur, v, brake: Math.max(0, (u - w) / (10 * H)), turn: Math.abs(s.y1 - s.y0), as: s.as }); };
    const did = new Set(), once = (k, t, at, to) => { if (t < at || t > (to || at + 0.1) || did.has(k)) return false; did.add(k); return true; };

    for (let i = 0; i < n; i++) {
      const t = o.t0 + i * H, ux = vx(i), uz = vz(i), v = Math.hypot(ux, uz), soon = Math.hypot(vx(i + 9), vz(i + 9)), run = soft((v - 0.5) / 2.4);
      const M = move[i], rem = M ? Math.hypot(M.x - sx[at(i)], M.z - sz[at(i)]) : 0, kind = !M ? '' : M.kind !== 'run' && M.kind !== 'side' && rem < 0.8 && i > (M.i + M.e) / 2 ? 'side' : M.kind;
      // the torso follows the ball, the pelvis turns by the type of step: shuffles with the chest to the net, crossovers along the way, backwards sideways
      const back = M && M.turned;
      wy += (wrap(face(i) + (back ? M.sg * 0.6 * run : 0) - yaw) * 110 - wy * 19) * H; wy = cl(wy, -8, 8); yaw += wy * H;
      let rel = 0; if (M && v > 0.4) { const a = wrap(Math.atan2(ux, uz) - yaw); rel = back ? M.sg * (kind === 'side' ? 0.9 : 1.1) : kind === 'side' ? cl(a * 0.12, -0.2, 0.2) : a * 0.7; }
      wh += (wrap(yaw + cl(rel, -1.2, 1.2) * soft((v - 0.3) / 1.6) - hip) * 130 - wh * 21) * H; hip += wh * H;

      for (const f of feet) if (f.sw && t >= f.sw.t + f.sw.dur - 1e-6) { down(f, f.sw, i, f.sw.t + f.sw.dur); f.x = f.sw.x1; f.z = f.sw.z1; f.yaw = f.sw.y1; f.sw = null; }
      const free = feet.every(f => !f.sw);
      for (const s of o.splits) if (once('s' + s, t, s - 0.2) && free && v < 1.4 && soon < 2.4) { hop = t; for (const f of feet) { const q = home(i + 12, f.j, hip, 0.28); go(f, q.x, q.z, hip - f.j * 0.25, t, 0.2, 0.05); f.sw.as = 'split'; } }
      for (const h of o.hits) {               // to the hit: weight on the foot on the ball side, then the other foot steps to the ball
        if (t < h.t - 0.5 || t > h.t) continue; const c = Math.round((h.t - o.t0) / H), a = Math.atan2(h.aim.x, h.aim.z), S = h.s, st = (f0, r0) => ({ x: sx[at(c)] + Math.sin(a) * f0 - Math.cos(a) * r0, z: sz[at(c)] + Math.cos(a) * f0 + Math.sin(a) * r0 });
        const back = feet[S > 0 ? 1 : 0], fore = feet[S > 0 ? 0 : 1], left = Math.hypot(sx[at(c)] - sx[at(i)], sz[at(c)] - sz[at(i)]), near = left < 0.45 && v < 2.4;
        if (near && !back.sw && !fore.sw && once('b' + h.t, t, h.t - 0.5, h.t - 0.24)) { const q = st(h.over ? -0.32 : h.air ? -0.12 : -0.24, S * (h.over ? 0.12 : 0.23)), y = a - S * (h.over ? 1.25 : 0.95); if (Math.hypot(q.x - back.x, q.z - back.z) > 0.07) { go(back, q.x, q.z, y, t, 0.17, 0.05); back.sw.as = 'plant'; } lock = h.t + 0.3; }
        const t1 = h.air && !h.over ? 0 : 0.06;      // in a volley the foot lands at the contact, after a bounce and overhead slightly earlier
        if (near && !fore.sw && !(back.sw && t - back.sw.t < 0.1) && once('f' + h.t, t, h.t - t1 - 0.21, h.t - t1 - 0.1)) { const q = st(h.over ? 0.24 : h.air ? 0.34 : 0.36, S * (h.air && !h.over ? 0.02 : -0.07)); go(fore, q.x, q.z, a - S * (h.over ? 0.6 : 0.35), t, h.t - t1 - t, 0.06); fore.sw.as = 'plant'; lock = h.t + 0.3; }
      }
      if (t > lock || v > 2.4) {
        const [A, B] = feet, leadJ = Math.sign(-ux * Math.cos(hip) + uz * Math.sin(hip)) || 1, busy = f => f.sw ? (t - f.sw.t) / f.sw.dur : 1;
        if (kind === 'side') {                // shuffles: the leading foot moves out, the second one comes closer and does not cross it
          const lead = leadJ < 0 ? A : B, trail = leadJ < 0 ? B : A, T = 0.2 - 0.04 * cl(v / 3, 0, 1), il = i + Math.round(T / H), sp = Math.hypot(vx(il), vz(il)), put = (f, w) => { const q = home(il, f.j, hip, w); go(f, q.x + vx(il) * 0.03, q.z + vz(il) * 0.03, hip - f.j * 0.2, t, T, 0.035 + 0.012 * Math.min(3, v), 0.15); };
          if (last !== lead.j && !lead.sw && busy(trail) > (v > 1.8 ? 0.8 : 0.99)) { if (rem > 0.12 || v > 0.6) put(lead, 0.24 + 0.05 * Math.min(sp, 2.6)); }
          else if (last === lead.j && !trail.sw && busy(lead) > (v > 1.2 ? 0.55 : 0.99)) put(trail, 0.15 + 0.07 * (1 - cl(sp / 1.5, 0, 1)));
        } else {
          const T = kind ? 0.29 - 0.04 * run : 0.24, il = i + Math.round(T / H), wl = wide(il, hip), lvx = vx(il), lvz = vz(il), moving = !!kind || soon > 0.45, ax = (vx(il + 4) - vx(il - 4)) / (8 * H), az = (vz(il + 4) - vz(il - 4)) / (8 * H), al = Math.hypot(ax, az), ak = 0.009 * Math.min(1, 18 / (al || 1));
          let pick = null, worst = 0;
          for (const f of feet) {
            if (f.sw) continue; const other = feet[f.j < 0 ? 1 : 0]; if (other.sw && !(v > 1.8 && busy(other) > 0.76)) continue;
            if (moving && last === f.j && (v > 1 || soon > 1) && t > o.t0 + 0.2) continue;
            const q = home(il, f.j, hip, wl); q.x += lvx * 0.085 - ax * ak; q.z += lvz * 0.085 - az * ak;       // when braking the foot lands in front of the body, when accelerating behind it
            const e = Math.hypot(q.x - f.x, q.z - f.z), turn = Math.abs(wrap(hip - f.j * 0.18 - f.yaw)), s = moving ? e : e / 0.16 + turn / 0.75; if (s > worst) { worst = s; pick = f; pick.to = q; }
          }
          if (pick && worst > (moving ? 0.12 : 1)) go(pick, pick.to.x, pick.to.z, hip - pick.j * (0.18 - 0.12 * run), t, T, 0.045 + 0.12 * run, run);
        }
      }
      let air = 0; const b = i * CH, q = i * CH + 10;
      feet.forEach((f, k) => {
        let x = f.x, z = f.z, y = f.yaw, h = 0, pitch = 0; const s = f.sw;
        if (s) { const u = cl((t - s.t) / s.dur, 0, 1), e = soft(u); x = s.x0 + (s.x1 - s.x0) * e; z = s.z0 + (s.z1 - s.z0) * e; y = s.y0 + (s.y1 - s.y0) * e; h = s.h * Math.sin(PI * u); pitch = (0.25 + 0.75 * s.k) * (u < 0.55 ? 0.85 * Math.sin(PI * u / 0.55) : -0.28 * Math.sin(PI * (u - 0.55) / 0.45)); if (s.k < 0.3) pitch = Math.max(0.06, pitch); air = Math.max(air, Math.sin(PI * u) * s.k); }
        else { pitch = v < 0.5 ? 0.07 : 0; for (const g of o.hits) if (f.j === g.s) pitch = Math.max(pitch, 0.7 * soft((t - g.t + 0.06) / 0.2) * (1 - soft((t - g.t - 0.32) / 0.2))); }      // weight on the toes; after the hit the heel of the back foot rises
        pitch = f.p += (pitch - f.p) * 0.4;
        d[q + k * 5] = x; d[q + k * 5 + 1] = z; d[q + k * 5 + 2] = h; d[q + k * 5 + 3] = pitch; d[q + k * 5 + 4] = y;
      });
      bob += ((air - 0.55 * pump) * 0.045 - bob) * 0.45; const j = t - hop, jump = j < 0 || j > 0.6 ? 0 : j < 0.2 ? 0.045 * Math.sin(PI * j / 0.2) : -0.085 * Math.sin(PI * (j - 0.2) / 0.4);
      pump += ((kind === 'side' ? run * 0.2 : run) - pump) * 0.2; crouch += ((kind === 'side' || !kind ? 0.028 : 0) - crouch) * 0.12;      // in shuffles the racket stays in front, the knees are bent
      const ax = (vx(i + 4) - vx(i - 4)) / (8 * H), az = (vz(i + 4) - vz(i - 4)) / (8 * H);
      d[b] = sx[at(i)]; d[b + 1] = sz[at(i)]; d[b + 2] = ux; d[b + 3] = uz; d[b + 4] = ax; d[b + 5] = az; d[b + 6] = yaw; d[b + 7] = hip; d[b + 8] = bob + jump - crouch; d[b + 9] = pump;
    }
    // the speed, the acceleration and the height of the body also start from the earlier track: the lean depends on them
    if (o.init) for (const c of [2, 3, 4, 5, 8, 9]) { const e = o.init.p[c] - d[c]; for (let i = 0; i < Math.min(n, 15); i++) d[i * CH + c] += e * (1 - soft(i / 15)); }
    // after the hit the heel of the back foot rises, the toe turns in place
    for (const h of o.hits) { const i = Math.round((h.t + 0.05 - o.t0) / H); if (h.over || i < 0 || i >= n) continue; const q = i * CH + 10 + (h.s > 0 ? 5 : 0); steps.push({ t: h.t + 0.05, j: h.s > 0 ? 1 : -1, x: d[q], z: d[q + 1], up: 0, v: 0, brake: 0, turn: 0, as: 'pivot' }); }
    steps.sort((a, b) => a.t - b.t); return { t0: o.t0, n, d, steps, hop, buf: new Float32Array(CH) };
  }
  // Values at the moment t: 0 x, 1 z, 2–3 velocity, 4–5 acceleration, 6 torso, 7 pelvis, 8 up and down, 9 run, then 5 per foot: x, z, height, tilt, turn.
  function sample(tr, t) { const f = cl((t - tr.t0) / H, 0, tr.n - 1.001), i = Math.floor(f), k = f - i, a = i * CH, o = tr.buf; for (let j = 0; j < CH; j++) o[j] = tr.d[a + j] + (tr.d[a + CH + j] - tr.d[a + j]) * k; return o; }
  root.Motion = { bake, sample, H, CH }; if (typeof module !== 'undefined') module.exports = root.Motion;
})(typeof self !== 'undefined' ? self : globalThis);
