/* Rallies and the score of decisions. Everything comes from the physics in physics.js:
   where it is good to stand, when to hit, and what each shot gives. There are no fixed "correct answers" here. */
(function (root) {
  'use strict';
  const P = root.Physics || require('./physics.js');
  const { COURT, BALL } = P;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const bell = (v, mid, w) => Math.exp(-((v - mid) ** 2) / (2 * w * w));

  function rng(seed) {                       // mulberry32: a rally can be repeated by its number
    let a = seed >>> 0;
    const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.in = (lo, hi) => lo + (hi - lo) * f();
    f.gauss = () => Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(2 * Math.PI * f());
    return f;
  }

  /* ---------- Movement ---------- */
  const RUN = { v: 4.4, a: 9 };
  function makePath(from, to, t0, v0, run) {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz);
    const R = run || { v: RUN.v - (d ? 1.0 * Math.max(0, dz / d) : 0), a: RUN.a };   // backwards from the net is slower
    v0 = Math.min(v0 || 0, R.v);
    const ta = (R.v - v0) / R.a, sa = v0 * ta + R.a * ta * ta / 2;
    const dur = d <= sa ? (-v0 + Math.sqrt(v0 * v0 + 2 * R.a * d)) / R.a : ta + (d - sa) / R.v;
    return {
      from, to, t0, end: t0 + dur,
      pos(t, o) { const u = t <= t0 ? 0 : t - t0 >= dur ? dur : t - t0, s = u <= ta ? v0 * u + R.a * u * u / 2 : sa + (u - ta) * R.v, k = d ? (s < d ? s / d : 1) : 1; o.x = from.x + dx * k; o.z = from.z + dz * k; },
      at(t) {
        const u = clamp(t - t0, 0, dur), s = u <= ta ? v0 * u + R.a * u * u / 2 : sa + (u - ta) * R.v, k = d ? Math.min(1, s / d) : 1;
        return { x: from.x + dx * k, z: from.z + dz * k, v: u > 0 && u < dur ? Math.min(R.v, v0 + R.a * u) : 0, dx: d ? dx / d : 0, dz: d ? dz / d : 0 };
      },
    };
  }

  /* ---------- How comfortable it is to hit the ball ---------- */
  const REACH = 1.5, OVER = 1.65;            // above OVER the hit is overhead
  // A lob falls fast. The player waits for it with the racket up, so a late hit is still an overhead down to LOW, but a poor one.
  const LOW = 1.3, overFrom = lob => lob ? LOW : OVER, isOver = c => c.ball.y > overFrom(c.lob);
  const HIGH = { from: 1.35, to: 2.1, y: 1.55, w: 0.3 };   // a ball at this height off the glass is a ball for a bajada; y: the best height
  // How good the height of the ball is: overhead, for a volley and after a bounce.
  const groundFit = y => y < 0.85 ? bell(y, 0.85, 0.36) : bell(y, 0.95, 0.5), highFit = y => bell(y, HIGH.y, HIGH.w);
  // Two overheads: a smash is a hit at the highest point, near the net. A bandeja and a vibora are hits at the height of the eyes, farther back (NEAR).
  const NEAR = 4.5, EYES = 1.8, smashFit = y => bell(y, 2.3, y < 2.3 ? 0.42 : 0.3), eyeFit = y => bell(y, EYES, y < EYES ? 0.3 : 0.4);
  const plainFit = (y, air, z, lob) => y > overFrom(air && lob) ? air && z >= NEAR ? eyeFit(y) : smashFit(y) : air ? bell(y, 1.2, y < 1.2 ? 0.5 : 0.45) : groundFit(y);
  // Off the glass there are two good heights: the waist, and the shoulder for a bajada.
  const heightFit = (y, air, glass, z, lob) => glass ? Math.max(plainFit(y), highFit(y)) : plainFit(y, air, z, lob);
  /* front: how far the ball is in front of the player. Behind the player, near the glass, there is only an emergency: a hit into the glass.
     It is worth less than half of a good contact, so it never wins if a normal hit is possible. LATE: from this side of the player, from this distance to the net. */
  const LATE = { front: -0.2, z: 6.5, best: -0.38, w: 0.32, k: 0.5 }, frontFit = front => bell(front, 0.3, front < 0.3 ? 0.42 : 0.5), lateFit = front => bell(front, LATE.best, LATE.w), frontOf = c => c.player.z - c.ball.z;
  // handSide: −1 racket on the left (left-handed), +1 on the right. late: how many seconds were missing to stop. air: a volley. glass: after a wall.
  function contactQuality(b, p, handSide, late, air, glass, lob) {
    const lat = b.x - p.x, front = p.z - b.z, d = Math.hypot(lat, front), over = b.y > overFrom(air && lob);
    if (d > REACH || b.y > 2.8 || b.y < 0.06 || b.z < 0.08) return null;
    const own = lat * handSide, fh = over || own >= 0;
    const q = over ? {
      side: own > 0.3 ? bell(own, 0.3, 0.45) : bell(own, 0.3, 0.32),
      front: bell(front, 0.35, 0.4),
      height: heightFit(b.y, air, glass, b.z, lob),
    } : {
      side: bell(Math.abs(lat), 0.72, Math.abs(lat) < 0.72 ? 0.36 : 0.42),
      front: air || b.z < LATE.z ? frontFit(front) : Math.max(frontFit(front), LATE.k * lateFit(front)),
      height: heightFit(b.y, air, glass, b.z, lob),
    };
    q.speed = 1 / (1 + (Math.hypot(b.vx, b.vz) / (air ? 24 : 17)) ** 3);
    q.still = late > 0 ? Math.max(0.25, 1 - late * 2.6) : 1;
    q.room = clamp(0.35 + (COURT.halfL - b.z) / 0.75, 0.35, 1) * clamp(0.3 + (COURT.halfL - p.z) / 1.75, 0.35, 1)
      * clamp(0.35 + (COURT.halfW - Math.abs(p.x)) / 2, 0.5, 1) * clamp(0.3 + (COURT.halfW - Math.abs(b.x)) / 1.1, 0.3, 1);
    if (air && !over) q.drop = bell(b.vy / (Math.hypot(b.vx, b.vy, b.vz) || 1), 0, 0.62);   // a steeply falling ball at the side is almost impossible to catch
    q.net = clamp(0.5 + (p.z - 0.6) / 3, 0.5, 1);   // very near the net there is no time, and a lob passes easily
    q.hand = fh ? 1 : 0.95;
    let v = 1; for (const k in q) v *= q[k];
    return { q: v, parts: q, fh, d };
  }

  /* The body is an obstacle too: a ball that flies through the player cannot be hit afterwards, and a ball that passes very near disturbs the swing.
     near[i]: how near the ball came to the body by moment i/90; block: when it hit the player. The racket is up under a lob, so before the bounce a lob has more time. */
  const place = (path, t, o) => { if (path.pos) path.pos(t, o); else { const p = path.at(t); o.x = p.x; o.z = p.z; } return o; }, tmp = { x: 0, z: 0 };
  function clearance(tr, path) {
    if (path.near && path.near.tr === tr) return path.near;
    if (!tr.s90) { const n = Math.ceil(tr.dur * 90) + 1, s = tr.s90 = new Float32Array(n * 3), b = {}; for (let i = 0; i < n; i++) { P.at(tr, i / 90, b); s[i * 3] = b.x; s[i * 3 + 1] = b.y; s[i * 3 + 2] = b.z; } }
    const s = tr.s90, n = s.length / 3, min = new Float32Array(n); let m = 81, block = 1e9;
    for (let i = 0; i < n; i++) {
      if (s[i * 3 + 1] < (tr.lob && i / 90 < tr.events[0].t ? LOW : 1.8) && s[i * 3 + 2] > 0) { place(path, i / 90, tmp); const dx = s[i * 3] - tmp.x, dz = s[i * 3 + 2] - tmp.z, d = dx * dx + dz * dz; if (d < m) m = d; if (d < 0.1156 && block > 1e8) block = i / 90; }
      min[i] = m;
    }
    for (let i = 0; i < n; i++) min[i] = Math.sqrt(min[i]);
    return path.near = { tr, min, block };
  }

  /* Ball positions from t0 with a step of 1/90 s and the quality ceiling top: the most you can get at that moment wherever you stand.
     Moments with a ceiling not above the best found so far are skipped: the answer is the same and the search is tens of times shorter. */
  function samples(tr, t0, t1, tf, tg) {
    const all = tr.grid = tr.grid || new Map(), key = t0; let g = all.get(key); if (g && g.t1 >= t1) return g;
    const n = Math.max(0, Math.floor((t1 - t0) * 90 + 1e-4) + 2), b = [], top = new Float64Array(n), ts = new Float64Array(n);
    for (let i = 0, t = t0; i < n; i++, t += 1 / 90) {
      const q = P.at(tr, t, {}), air = t < tf; ts[i] = t; b.push(q);
      if (q.y > 2.8 || q.y < 0.06 || q.z < 0.08) continue;
      top[i] = 1.000001 * heightFit(q.y, air, t > tg, q.z, tr.lob) / (1 + (Math.hypot(q.vx, q.vz) / (air ? 24 : 17)) ** 3) * clamp(0.35 + (COURT.halfL - q.z) / 0.75, 0.35, 1) * clamp(0.3 + (COURT.halfW - Math.abs(q.x)) / 1.1, 0.3, 1);
    }
    g = { t1, n, b, top, ts }; all.set(key, g); return g;
  }

  // The best moment for a hit in [t0, t1] if the player moves along path. Results worse than min are not needed.
  function bestContact(tr, t0, t1, path, handSide, min) {
    if (tr.tf === undefined) { const f = tr.events.find(e => e.type === 'floor'); tr.tf = f ? f.t : 1e9; const w = f && tr.events[tr.events.indexOf(f) + 1]; tr.tg = w && w.type !== 'floor' ? w.t : 1e9; }
    const g = samples(tr, t0, t1, tr.tf, tr.tg), R2 = REACH * REACH, p = { x: 0, z: 0 }; let best = null, near = null, low = min || 0, at = 0;
    for (let i = 0; i < g.n; i++) {
      const t = g.ts[i]; if (t > t1 + 1e-6 || near && t > near.block) break; if (g.top[i] <= low) continue;
      const b = g.b[i]; place(path, t, p); const dx = b.x - p.x, dz = b.z - p.z; if (dx * dx + dz * dz > R2) continue;
      if (!near) { near = clearance(tr, path); if (t > near.block) break; }
      const c = contactQuality(b, p, handSide, path.end - t + 0.08, t < tr.tf, t > tr.tg, tr.lob); if (!c) continue;
      const k = Math.min(near.min.length - 1, Math.floor((t - 0.12) * 90)); c.parts.body = k > 0 ? clamp(0.5 + (near.min[k] - 0.34) / 0.6, 0.5, 1) : 1; c.q *= c.parts.body;
      if (c.q > low) { low = c.q; best = c; at = i; best.player = { x: p.x, z: p.z }; }
    }
    if (!best) return null; const b = g.b[at];
    return { ...best, foesUp: !!tr.foesUp, lob: !!tr.lob && g.ts[at] < tr.tf, t: g.ts[at], ball: { x: b.x, y: b.y, z: b.z }, speed: Math.hypot(b.vx, b.vy, b.vz) };
  }

  /* ---------- Phases: before the bounce, before the glass, after the first wall, after the second ---------- */
  const PHASES = ['air', 'floor', 'glass1', 'glass2'];
  function phasesOf(tr) {
    const ev = tr.events, f = ev.findIndex(e => e.type === 'floor'), out = {};
    if (f < 0) return out;
    out.air = [Math.max(0.1, ev[f].t * 0.3), ev[f].t - 0.02];
    let t = ev[f].t, name = 'floor', n = 0;
    for (let i = f + 1; i < ev.length; i++) {
      out[name] = [t + 0.02, ev[i].t - 0.01]; t = ev[i].t;
      if (ev[i].type === 'floor') return out;
      n++; name = 'glass' + Math.min(2, n);
    }
    out[name] = [t + 0.02, tr.dur];
    return out;
  }

  /* ---------- Shots of the player ---------- */
  /* aim: the usual target of a player on the right, until the user selects a different one.
     go: after this shot the pair goes to the net, also from the defense. Only these shots get the score for the move.
     dir: the only direction that the review recommends, together with the middle. 1: straight ahead, −1: across the court.
     glass: the hit goes into the own back glass and has no aim; the player turns around.
     fit: own rules of a shot for the contact, { part: contact => 0…1 }. They replace the same parts of contactQuality; without fit the shot uses the general ones. */
  const GROUND = { height: c => groundFit(c.ball.y), front: c => frontFit(frontOf(c)) };    // the best height of a bajada does not help the other shots after a bounce
  const EYE = { height: c => eyeFit(c.ball.y) }, TOP = { height: c => smashFit(c.ball.y) };
  const SHOTS = {
    lob:     { name: 'Свеча', aim: [-2.4, -8.3], T: 2.15, spin: -4, err: 1, go: true, fit: GROUND },
    low:     { name: 'Низкий мяч', aim: [-2.4, -4.6], clear: 0.2, max: 17, spin: -14, err: 0.8, fit: GROUND },
    chiquita: { name: 'Чикита', aim: [-2, -3], clear: 0.2, max: 14, spin: -10, err: 0.6, dir: -1, go: true, fit: GROUND },
    drive:   { name: 'Драйв', aim: [-2, -7], clear: 0.25, max: 24, spin: 6, err: 1.4, fit: GROUND },
    bajada:  { name: 'Бахада', aim: [-2, -4.6], clear: 0.15, max: 20, spin: -8, err: 1, fit: { height: c => highFit(c.ball.y), front: c => frontFit(frontOf(c)), hand: c => c.fh ? 1 : 0.8 } },
    contra:  { name: 'Контрапаред', aim: [0, -8.6], glass: true, T: 1.95, spin: 0, err: 1.4, fit: { height: c => bell(c.ball.y, 0.75, 0.4), front: c => lateFit(frontOf(c)) } },
    deep:    { name: 'Воллей вглубь', aim: [-2.4, -8], clear: 0.2, max: 16, spin: -14, err: 0.8 },
    short:   { name: 'Короткий воллей', aim: [-3.6, -3.2], clear: 0.18, max: 10, spin: -10, err: 1.2, base: 1.5 },
    punch:   { name: 'Резкий воллей', aim: [-2, -7], clear: 0.15, max: 24, spin: 0, err: 1.3 },
    bandeja: { name: 'Бандеха', aim: [-2.4, -7.8], clear: 0.25, max: 17, spin: -16, err: 0.75, fit: EYE },
    vibora:  { name: 'Вибора', aim: [-3.6, -7.4], clear: 0.2, max: 19, spin: -10, side: 28, err: 1.1, base: 1.1, fit: EYE },
    smash:   { name: 'Смэш', aim: [0, -6], clear: 0.12, max: 31, spin: 8, err: 1.7, base: 2.3, fit: TOP },
    topspin: { name: 'Топспин-смэш', aim: [2, -5], clear: 0.15, max: 25, spin: 38, err: 1.8, base: 2.4, dir: 1, fit: TOP },
  };
  // In each set from left to right: safe, medium, risky. A shot that is in two sets of the same rally keeps its position, because the user selects a position.
  const SETS = { ground: ['lob', 'low', 'drive'], net: ['deep', 'short', 'punch'], over: ['bandeja', 'vibora', 'smash'], near: ['bandeja', 'topspin', 'smash'], high: ['lob', 'low', 'bajada'], late: ['lob', 'low', 'contra'], step: ['lob', 'chiquita', 'drive'] };
  const STEP = 7.4;                // from here the pair can reach the net behind a slow ball, if the opponents are there. Not after two walls: the theory recommends the lob from the corner
  // The situation selects the set: the first one that agrees with the contact.
  const SITUATIONS = [['late', c => c.phase !== 'air' && c.ball.y <= HIGH.from && c.ball.z >= LATE.z && !!c.player && frontOf(c) < LATE.front], ['high', c => /glass/.test(c.phase) && c.ball.y > HIGH.from && c.ball.y <= HIGH.to], ['near', c => isOver(c) && c.ball.z < NEAR], ['over', isOver], ['net', c => c.phase === 'air'], ['step', c => !!c.foesUp && c.ball.z < STEP && c.phase !== 'glass2'], ['ground', () => true]];
  const setFor = c => SITUATIONS.find(s => s[1](c))[0], shotsFor = c => SETS[setFor(c)];
  // Until this moment the ball is, or will be, at the height of a bajada off the glass; −1: it does not rise so high.
  function highUntil(ral) {
    if (ral.highEnd !== undefined) return ral.highEnd; let end = -1; const b = {};
    for (const ph of ['glass1', 'glass2']) { const w = ral.phases[ph]; if (w) for (let t = w[0]; t <= w[1]; t += 1 / 60) { P.at(ral.tr, t, b); if (setFor({ ball: b, phase: ph }) === 'high') end = t; } }
    return ral.highEnd = end;
  }
  // The set that the user sees before the contact is known. t: now; without it, the moment of the bounce.
  // Before the bounce, a high ball off the glass and a fast ball have the usual set: the user must read the ball, and the name of the shot must not tell it.
  const setAhead = (ral, bounced, t) => !bounced && ral.lob ? 'over' : !bounced && ral.back ? 'net' : bounced && (t || 0) <= highUntil(ral) ? 'high' : bounced && ral.best && (!ral.pair || ral.long) && /late|step/.test(setFor(ral.best)) ? setFor(ral.best) : 'ground';
  // The quality of the contact for this shot.
  function qualityFor(id, c) {
    const fit = SHOTS[id].fit; if (!fit) return c.q;
    let q = c.q; for (const k in fit) q *= fit[k](c) / Math.max(1e-9, c.parts[k]); return clamp(q, 0, 1);
  }
  /* A hit into the own back glass: we look for the velocity after which the ball flies from the glass to the target in T seconds.
     Far from the glass, a long flight needs a contact above the glass, in the fence. Then the flight must be shorter. */
  function glassShot(from, target, T, spin) {
    let v;
    for (let k = 0; k < 6; k++, T *= 0.94) {
      let done = false; v = { x: (target.x - from.x) / 2 / T, y: 9 - k, z: 14 };
      for (let i = 0; i < 12 && !done; i++) {
        const e = P.simulate(from, v, spin, { maxFloor: 1, maxT: 1, tmp: true }).events[0]; if (!e || e.surf !== 'glass' || e.type !== 'back') break;
        const w = P.aimTime(e, target, T, { x: e.w[0], y: e.w[1], z: e.w[2] }).v, x = w.x - e.v1[0], y = w.y - e.v1[1]; v = { x: v.x + x, y: v.y + y, z: v.z * clamp(w.z / e.v1[2], 0.6, 1.6) }; done = Math.abs(x) + Math.abs(y) + Math.abs(w.z - e.v1[2]) < 0.02;
      }
      const e = P.simulate(from, v, spin, { maxFloor: 1, tmp: true }).events; if (e[0] && e[0].type === 'back' && e[0].surf === 'glass' && e[1] && e[1].type === 'floor' && Math.hypot(e[1].x - target.x, e[1].z - target.z) < 0.4) break;
    }
    return { v, speed: Math.hypot(v.x, v.y, v.z) };
  }
  // Which side of the racket: for a hit into the own glass the player turns around, so the sides change.
  const isForehand = (id, c) => SHOTS[id].glass ? !c.fh : c.fh;
  function plainShot(id, from, target) {
    if (SHOTS[id].glass) { const spin = { x: 0, y: 0, z: 0 }, a = glassShot(from, target, SHOTS[id].T, spin); return { v: a.v, spin, speed: a.speed }; }
    const s = SHOTS[id], spin = P.spinFor(from, target, s.spin);
    if (s.side) spin.y = s.side * 2 * Math.PI * (target.x > from.x ? 1 : -1) * -1;
    const a = s.T ? P.aimTime(from, target, s.T, spin) : P.aimClear(from, target, s.clear, s.max, spin);
    return { v: a.v, spin, speed: a.speed };
  }
  // Scatter: the worse the contact, the more the direction, the launch angle and the speed vary.
  function withError(shot, id, q, r) {
    const k = SHOTS[id].err, base = SHOTS[id].base || 0.8, bad = (1 - q) ** 1.4, deg = Math.PI / 180;
    const el = r.gauss() * (base + 7 * bad) * k * deg, az = r.gauss() * (1.3 + 8 * bad) * k * deg, sp = 1 + r.gauss() * (0.02 + 0.13 * bad) * k - 0.05 * bad;
    const { x, y, z } = shot.v, h = Math.hypot(x, z), e0 = Math.atan2(y, h) + el, a0 = Math.atan2(x, -z) + az, s = shot.speed * sp;
    return { x: Math.sin(a0) * Math.cos(e0) * s, y: Math.sin(e0) * s, z: -Math.cos(a0) * Math.cos(e0) * s };
  }

  /* ---------- What the opponents do ---------- */
  // A ball at the feet of an opponent at the net is worth more if our pair can walk to the net before they touch it.
  // From deep this is not possible, so there the old scores stay the same.
  const FORWARD = 0.2, WALK = 3.2;
  const OPP = { react: 0.32, v: 3.7, back: 3.0, reach: 0.95, top: 2.6 };
  // foe: other limits of the opponents, if the drill has a choice of their strength.
  function judge(tr, opps, back, z, foe) {        // opps: positions at the moment of our hit; back: they defend near the glass; z: how far from the net we hit, if the pair goes forward after this shot
    const O = foe || OPP;
    const f = tr.events.findIndex(e => e.type === 'floor'), first = tr.events[f];
    const own = tr.events.some((e, i) => i < f && e.type === 'back' && e.z > 0 && e.surf === 'glass'), bad = tr.events.find((e, i) => i < (f < 0 ? 99 : f) && e.type !== 'netcord' && !(e.z > 0 && e.surf === 'glass'));       // the own glass is allowed
    if (own && first.z > 0 && !bad) return { code: 'own', value: 0 };
    if (bad && bad.type === 'net' || !first || first.z > 0 && !bad) return { code: 'net', value: 0 };
    if (bad) return { code: bad.z > 0 ? 'fence' : 'long', value: 0, where: bad.type };
    const end = tr.events.slice(f + 1).find(e => e.type === 'floor' || e.type === 'out');
    const wall = tr.events.slice(f + 1).find(e => e.type === 'back');
    const last = end ? end.t : tr.dur, b = {};
    let pick = null;
    for (let t = O.react; t < last; t += 1 / 50) {
      P.at(tr, t, b);
      if (b.z > -0.35 || b.y > O.top || b.y < 0.12) continue;
      for (let i = 0; i < opps.length; i++) {
        const ox = b.x - opps[i].x, oz = b.z - opps[i].z, need = Math.sqrt(ox * ox + oz * oz) - O.reach, slack = (b.z < opps[i].z - 0.4 ? O.back : O.v) * (t - O.react) - need;
        if (slack < 0) continue;
        const r = back ? rateBack(b, t < first.t, slack) : rate(b, t < first.t, slack, wall && t > wall.t, z < STEP ? clamp((WALK * t / Math.max(0.01, z - 3) - 0.6) / 0.3, 0, 1) : 0, O.ready || 0);
        if (!pick || r.value < pick.value) pick = { ...r, i, t, x: b.x, y: b.y, z: b.z };
      }
    }
    if (!pick) return { code: 'winner', value: 1, land: first };
    return { code: pick.code, value: pick.value, hit: pick, land: first };
  }
  // The ball bounced on the other half and flew back over the net without a touch of the opponents: the bounce on our half.
  function comesBack(tr) { const f = tr.events.filter(e => e.type === 'floor'); return f[0] && f[0].z < 0 && f[1] && f[1].z > 0 && !tr.events.some(e => e.type === 'net' && e.t > f[0].t) ? f[1] : null; }
  // ready: the opponents expect the next lob, because this rally already had one. Then they are under it early, and it does not push them from the net so well. A deeper lob stays better than a short one.
  const READY = 0.15;
  function rate(b, air, slack, glass, come, ready) {
    const far = -b.z, tight = slack < 0.25 ? 0.1 : 0, over = ready ? { code: 'bandeja', value: 0.68 - READY * ready + tight } : { code: 'deepOver', value: 0.68 + tight };
    if (air) {
      if (far > 6.2) return over;   // pushed back from the net
      if (b.y > 1.85) return far < 4.3 ? { code: 'smash', value: 0.1 + tight } : far < 5.6 ? { code: 'bandeja', value: 0.46 - READY * ready + tight } : over;
      if (b.y > 1.15) return { code: 'highVolley', value: (far < 5 ? 0.28 : 0.45) + tight };
      if (b.y > 0.75) return { code: 'volley', value: 0.5 + tight };
      return { code: 'lowVolley', value: 0.76 + tight + FORWARD * come };
    }
    if (glass) return far < 4.8 && b.y > 1.3 ? { code: 'easy', value: 0.35 } : { code: 'pushed', value: 0.72 };
    if (far > 6) return { code: 'pushed', value: 0.86 };
    if (b.y > 1.2) return { code: 'easy', value: 0.35 };
    return { code: 'floorBall', value: 0.66 + tight + (b.y < 0.75 ? FORWARD * come : 0) };
  }

  // An opponent at the back glass: the easier the ball is for them, the worse it is for us.
  function rateBack(b, air, slack) {
    const h = b.y < 0.85 ? bell(b.y, 0.85, 0.32) : bell(b.y, 0.95, 0.6), sp = 1 / (1 + (Math.hypot(b.vx, b.vz) / 13) ** 3), q = h * sp * clamp(0.35 + slack * 0.9, 0.35, 1);
    if (-b.z < 4.6 && b.y > 0.95 && slack > 0.15) return { code: 'counter', value: 0.22 };
    // A deep ball keeps the opponent at the glass, a ball in the middle of the court lets them come forward.
    const deep = clamp((-b.z - 5) / 3, 0, 1), v = clamp(0.96 - 0.46 * q + 0.24 * deep - 0.14, 0, 0.98); return { code: v < 0.6 ? 'comfort' : v < 0.78 ? 'defend' : 'trouble', value: v };
  }

  /* ---------- Rally generator ---------- */
  // Everything is described for the player on the right; for the left side x is mirrored.
  const SERVES = {
    wall:   { name: 'Подача в боковое стекло', x: [3.6, 4.5], z: [4.9, 6.4], T: [0.88, 1.05] },
    body:   { name: 'Подача в корпус', x: [2.3, 3.2], z: [5.2, 6.5], T: [0.85, 1.0] },
    centre: { name: 'Подача к центральной линии', x: [0.4, 1.1], z: [5.2, 6.5], T: [0.85, 1.0] },
    weak:   { name: 'Мягкая короткая подача', x: [1.6, 3.4], z: [3.4, 4.8], T: [1.05, 1.25] },
  };
  /* Serve spin, rev/s. top: >0 topspin, <0 slice. side: sidespin; a right-handed server moves the ball to their left, a left-handed one to their right.
     There are no measurements for padel: the values follow tennis, where a professional slice serve has approximately 37 rev/s. */
  const SPINS = {
    flat:  { name: 'Почти без вращения', top: [-5, 3], side: [0, 0], w: 22 },
    slice: { name: 'Резаная', top: [-22, -14], side: [3, 8], w: 26 },
    cut:   { name: 'Сильно резаная', top: [-38, -30], side: [5, 11], w: 22 },
    side:  { name: 'С сильным боковым', top: [-14, -8], side: [28, 38], w: 18 },
    top:   { name: 'Кручёная', top: [18, 28], side: [0, 0], w: 12 },
  };
  /* from: where the opponent hits the ball, if it is not the usual volley. ball: the height of the best contact, because the drill is about a high ball.
     walls: the only walls the ball touches, in this order. best: the phase that must have the best contact, because the drill is about it.
     late: the ball has passed the player, and the best contact is an emergency.
     stand: how far from the net the best point must be. Without it, some balls are better right after the glass, and the review tip would not agree with them.
     The depth of the bounce decides where the ball comes out: a ball near the service line reaches the glass high and drops next to it,
     a ball at the foot of the glass is still rising and comes out more than a metre further forward. */
  const BACKS = {
    glass: { name: 'Обычный мяч в заднее стекло', x: [0.9, 3.2], z: [6.8, 7.8], T: [0.8, 1.0], walls: ['back'], best: 'glass1', stand: [7.6, 9.2] },
    high:  { name: 'Высокий мяч от стекла', from: { y: [2.3, 2.6], z: [-5, -3.8] }, x: [0.9, 3.2], z: [8.6, 9.4], T: [0.66, 0.8], walls: ['back'], best: 'glass1', stand: [5, 7.4], ball: [1.4, 1.8] },
    close: { name: 'Отскок у самого стекла', x: [0.9, 3.2], z: [8.4, 9.3], T: [0.8, 1.05], walls: ['back'], best: 'glass1', stand: [5, 7.6] },
    fast:  { name: 'Быстрый мяч за спину', x: [0.4, 1.6], z: [5.8, 6.6], T: [0.7, 0.95], walls: ['back'], best: 'floor', late: true, home: { x: 2.4, z: 5.4 } },
  };
  const DOUBLES = {
    sideBack: { name: 'Боковое, затем заднее стекло', x: [3.0, 4.1], z: [6.2, 7.6], T: [0.66, 0.95], walls: ['side', 'back'], best: 'glass2' },
    backSide: { name: 'Заднее, затем боковое стекло', x: [2.5, 3.7], z: [7.4, 8.5], T: [0.66, 0.95], walls: ['back', 'side'], best: 'glass2' },
    sideOnly: { name: 'Только боковое стекло', x: [3.6, 4.4], z: [4.0, 5.6], T: [0.85, 1.1], walls: ['side'] },
  };
  // pass: a point the ball flies through (y is the height); otherwise x/z is the place of the first bounce.
  const NET = {
    body:  { name: 'Мяч в корпус', pass: { x: [2.0, 2.8], y: [1.0, 1.45], z: [2.4, 2.8] }, T: [0.72, 0.86] },
    feet:  { name: 'Мяч в ноги', x: [1.4, 3.3], z: [2.2, 3.4], T: [0.85, 1.05] },
    wide:  { name: 'Обводка вдоль решётки', pass: { x: [3.6, 4.4], y: [0.75, 1.25], z: [2.4, 2.8] }, T: [0.74, 0.9] },
    first: { name: 'Первый воллей на выходе', pass: { x: [1.4, 3.3], y: [0.65, 1.05], z: [4.3, 5.0] }, T: [0.8, 0.98], home: { x: 2.4, z: 5.6 }, best: 'air', hold: true },
  };
  /* up: after a lob over the head the opponents walk to the net, as the lesson about the lob says. An overhead still finds them on the way.
     If the player lets the ball bounce, they are at the net. */
  const COME = { v: 3, delay: 1.2, z: -3, x: 2.3 };
  // A medium lob is a lob that the player can hit in the air. If they cannot get under it in time, it is a lob to leave for the glass (deep).
  const OVERHEAD = {
    short: { name: 'Короткая свеча', lob: true, x: [1.2, 3.6], z: [4.6, 6.0], T: [1.75, 2.0], ball: [1.9, 2.8] },
    mid:   { name: 'Средняя свеча', lob: true, x: [1.0, 3.6], z: [6.6, 7.9], T: [1.9, 2.2], best: 'air', hold: true },
    deep:  { name: 'Свеча за спину', lob: true, up: true, x: [1.2, 3.6], z: [8.5, 9.3], T: [2.2, 2.5], ball: [0.3, 2.1] },
  };
  const PAIR = {
    centre: { name: 'Мяч по центру', pass: { x: [-0.7, 0.7], y: [0.85, 1.3], z: [2.5, 2.9] }, T: [0.85, 1.05] },
    pulled: { name: 'Партнёра вытянули к решётке', pass: { x: [-4.4, -3.4], y: [0.8, 1.25], z: [2.5, 2.9] }, T: [0.84, 1.0], who: 'pa' },
    lobPa:  { name: 'Свеча над партнёром', lob: true, up: true, x: [-3.6, -1.8], z: [7.2, 8.8], T: [2.0, 2.35], who: 'pa' },
    cross:  { name: 'Свеча за партнёра у самой сетки', lob: true, up: true, swap: true, best: 'glass1', ball: [0.3, 2.1], x: [-1.7, -0.3], z: [7.4, 8.6], T: [1.6, 1.85], who: 'me', partner: { x: -3.6, z: 1.2 }, home: { x: 1.2, z: 4.8 } },
    mine:   { name: 'Мяч в твою зону', pass: { x: [1.7, 3.2], y: [0.85, 1.35], z: [2.5, 2.9] }, T: [0.66, 0.82], who: 'me' },
  };
  const WEIGHTS = {
    serve: { wall: 36, body: 24, centre: 23, weak: 17 }, back: { glass: 35, close: 27, high: 20, fast: 18 }, double: { sideBack: 42, backSide: 38, sideOnly: 20 },
    net: { body: 28, feet: 27, wide: 20, first: 25 }, over: { short: 30, mid: 42, deep: 28 }, pair: { centre: 26, pulled: 20, lobPa: 22, cross: 18, mine: 14 },
  };
  WEIGHTS.long = WEIGHTS.serve;
  const DRILLS = {
    serve:  { name: 'Приём подачи', variants: SERVES, home: { x: 2.9, z: 8.5 }, partner: { x: -2.5, z: 7.6 }, serve: true },
    back:   { name: 'Заднее стекло', variants: BACKS, home: { x: 2.4, z: 8.2 }, partner: { x: -2.5, z: 8.0 } },
    double: { name: 'Два стекла', variants: DOUBLES, home: { x: 2.4, z: 8.2 }, partner: { x: -2.5, z: 8.0 } },
    net:    { name: 'У сетки', variants: NET, home: { x: 2.4, z: 2.8 }, partner: { x: -2.4, z: 2.8 }, back: true },
    over:   { name: 'Над головой', variants: OVERHEAD, home: { x: 2.4, z: 2.8 }, partner: { x: -2.4, z: 2.8 }, back: true },
    pair:   { name: 'С партнёром', variants: PAIR, home: { x: 2.4, z: 2.8 }, partner: { x: -2.4, z: 2.8 }, back: true, pair: true },
    // It starts with a serve, and long.js makes the next balls. set: how many rallies are in one set, if it is not ten.
    long:   { name: 'Длинный розыгрыш', variants: SERVES, home: { x: 2.9, z: 8.5 }, partner: { x: -2.5, z: 7.6 }, serve: true, long: true, set: 3 },
  };
  const READ_T = 0.36;                       // the time to read the hit before the decision

  function pickVariant(kind, r) {
    const w = WEIGHTS[kind], ks = Object.keys(w); let v = r() * ks.reduce((a, k) => a + w[k], 0);
    for (const k of ks) if ((v -= w[k]) <= 0) return k;
    return ks[0];
  }

  function pickSpin(r) { const ks = Object.keys(SPINS); let v = r() * ks.reduce((a, k) => a + SPINS[k].w, 0); for (const k of ks) if ((v -= SPINS[k].w) <= 0) return k; return ks[0]; }

  /* The best contact of the rally, and whose ball it is. false: the ball does not agree with its description V in the table of the drill.
     It has three parts, and each can take some milliseconds: a long rally does them in different frames. */
  function* settling(ral, V) {
    ral.byPhase = {}; ral.best = findBest(ral, ral.home, ral.handSide, ral.pair ? 0 : ral.sx, ral.byPhase); yield null;
    if (ral.pair) {                          // compute who of the two has the easier hit
      if (V.who === 'me' && (!ral.best || ral.best.score < 0.4)) return false;
      ral.paBest = findBest(ral, ral.partner, 1, 0); yield null;
      const me = ral.best ? ral.best.score : 0, pa = ral.paBest ? ral.paBest.score : 0; if (Math.max(me, pa) < 0.4) return false;
      ral.who = Math.abs(me - pa) < 0.1 ? 'any' : me > pa ? 'me' : 'pa';
      if (V.who && V.who !== ral.who) return false;
    } else if (!ral.best || ral.best.q < (V.late ? 0.3 : V.hold ? HOLDQ : ral.back ? 0.45 : 0.55)) return false;
    if (V.late && (!ral.best || setFor(ral.best) !== 'late')) return false;
    return !(V.best && (!ral.best || ral.best.phase !== V.best) || V.stand && ral.best && ral.who !== 'pa' && (ral.best.stand.z < V.stand[0] || ral.best.stand.z > V.stand[1]) || V.ball && ral.best && ral.who !== 'pa' && (ral.best.ball.y < V.ball[0] || ral.best.ball.y > V.ball[1]));
  }
  function settle(ral, V) { const g = settling(ral, V); let n = g.next(); while (!n.done) n = g.next(); return n.value; }

  function makeRally(kind, opt) {
    const seed = opt.seed >>> 0, sx = opt.side === 'left' ? -1 : 1, handSide = opt.hand === 'left' ? -1 : 1, r = rng(seed), foe = x => (opt.foes && opt.foes[x < 0 ? 0 : 1]) === 'left' ? -1 : 1;     // foes: the hand of the opponent on your left and on your right
    const variant = opt.variant && opt.variant !== 'mix' ? opt.variant : pickVariant(kind, r), D = DRILLS[kind], V = D.variants[variant], rs = rng(seed ^ 0x5bd1e995), spinKind = DRILLS[kind].serve && opt.spin ? opt.spin === 'mix' ? pickSpin(rs) : opt.spin : null, sp = SPINS[spinKind];
    for (let n = 0; n < 400; n++) {
      let from, spinR, opps, sideR = 0;
      if (D.serve) {
        from = { x: sx * r.in(-2.1, -0.7), y: r.in(0.72, 0.92), z: -7.35 }; spinR = r.in(-20, -8);
        if (sp) { spinR = rs.in(...sp.top); sideR = rs.in(...sp.side) * foe(from.x); }
        opps = [{ x: from.x + 0.62 * foe(from.x), z: -7.45, to: { x: sx * -2.3, z: -3.5 }, v: 2.7, delay: 0.3 }, { x: sx * 2.3, z: -2.8 }];
      } else if (D.back) {                    // opponents at the back glass
        const o = r() < 0.5 ? -1 : 1; from = { x: o * r.in(1.2, 3.2), y: r.in(0.6, 0.95), z: r.in(-8.4, -7.2) }; spinR = V.lob ? r.in(-6, 0) : r.in(-6, 5);
        opps = [{ x: from.x + 0.58 * foe(from.x), z: from.z - 0.3 }, { x: -o * 2.3, z: -7.8 }];
        if (V.up) opps = opps.map((p, i) => ({ ...p, to: { x: (i ? -o : o) * COME.x, z: COME.z }, v: COME.v, delay: COME.delay }));
      } else {
        from = { x: sx * r.in(-3.0, -1.2), y: r.in(...(V.from ? V.from.y : [1.1, 1.8])), z: r.in(...(V.from ? V.from.z : [-4, -2.7])) }; spinR = r.in(-10, 2);
        opps = [V.from ? { x: from.x + 0.26 * foe(from.x), z: from.z - 0.2 } : { x: from.x + 0.58 * foe(from.x), z: from.z - 0.35 }, { x: sx * 2.2, z: -3.0 }];
      }
      const A = V.pass || V, target = { x: sx * r.in(...A.x), z: r.in(...A.z) }; if (V.pass) target.y = r.in(...A.y);
      const T = r.in(...V.T), spin = P.spinFor(from, target, spinR); if (sideR) { const l = Math.hypot(target.x - from.x, target.z - from.z), k = sideR * 2 * Math.PI, g = -0.3 * k; spin.y = k; spin.x += (target.x - from.x) / l * g; spin.z += (target.z - from.z) / l * g; }       // the axis leans slightly forward, so the ball moves to the same side after the bounce too
      const a = P.aimTime(from, target, T, spin);
      if (a.netY < P.netHeight(0) + 0.12) continue;
      const tr = P.simulate(from, a.v, spin), ev = tr.events;
      tr.foesUp = !D.back;                 // the opponents are at the net or on their way to it: a ball for a chiquita. Not after a lob over the head (up), because our pair lost its places
      tr.lob = !!V.lob;
      if (ev[0].type !== 'floor' || ev.some(e => e.surf === 'mesh' || e.type === 'out')) continue;
      if (D.back && ev[0].z > 9.6) continue;
      const walls = ev.slice(1).filter(e => e.type !== 'floor').map(e => e.type);
      if (V.walls && walls.join() !== V.walls.join()) continue;
      if (variant === 'wall' && walls[0] !== 'side') continue;
      const H = V.home || D.home, Q = V.partner || D.partner, home = { x: H.x * sx, z: H.z }, partner = { x: Q.x * sx, z: Q.z };
      const ral = { spinKind, top: spinR, side: sideR, foes: [foe(from.x), foe(-from.x)], kind, seed, variant, name: V.name, sx, handSide, from, spin, v: a.v, speed: a.speed, target, tr, walls, phases: phasesOf(tr), opps, home, partner, serve: !!D.serve, back: !!D.back, pair: !!D.pair, hold: !!V.hold, lob: !!V.lob, up: !!V.up, swap: !!V.swap, read: V.lob ? 0.7 : READ_T };
      if (!settle(ral, V)) continue;
      if (opt.phase && (!ral.best || ral.best.phase !== opt.phase)) continue;
      return ral;
    }
    throw new Error('Could not build the rally ' + variant);
  }

  const allowed = (ral, ph) => ral.phases[ph] && !(ral.serve && ph === 'air');

  // The value of a contact: quality plus position. At the net each metre backwards gives the attack to the opponents.
  // hold: a ball that the lesson plays in the air to keep the net. After the bounce or the glass it is worth less (LEAVE), and the rally must give a good contact (HOLDQ).
  const LEAVE = 0.55, HOLDQ = 0.6;
  function worth(ral, c, z) { return c.q * share(ral, c.phase, z === undefined ? c.player.z : z); }
  function share(ral, phase, z) {
    const hold = ral.back ? clamp(1 - 0.1 * Math.max(0, z - 3.2), 0.4, 1) * (ral.hold && phase !== 'air' ? LEAVE : 1) : 1;
    // In defence it is better to leave a ball that will reach the glass: it slows down and gives time.
    const early = !ral.back && ral.walls.length && (phase === 'air' || phase === 'floor') ? 0.82 : 1;
    return hold * early * (phase === 'air' && !ral.back ? 0.9 : 1);
  }

  // Try points of the court and moments of the hit. sx: which half to search across the width, 0 for all of it.
  function findBest(ral, home, handSide, sx, byPhase) {
    let best = null;
    const lo = sx > 0 ? -1.4 : -4.7, hi = sx < 0 ? 1.4 : 4.7, own = {};
    const probe = (x, z) => {
      const path = makePath(home, { x, z }, ral.read), cost = 1 - 0.012 * Math.hypot(x - home.x, z - home.z);
      for (const ph of PHASES) {
        if (!allowed(ral, ph)) continue;
        const [a, b] = ral.phases[ph]; if (b <= a) continue;
        const w = share(ral, ph, z) * cost, c = bestContact(ral.tr, a, b, path, handSide, own[ph] ? own[ph].score / w : 0); if (!c) continue;
        c.phase = ph; const s = c.q * w, cand = { ...c, score: s, stand: { x, z } };
        if (!own[ph] || s > own[ph].score) own[ph] = cand;
        if (!best || s > best.score) best = cand;
      }
    };
    for (let x = lo; x <= hi; x += 0.4) for (let z = 1.2; z <= 9.6; z += 0.4) probe(x, z);     // coarse
    for (const c of Object.values(own).map(o => ({ ...o.stand }))) for (const dx of [-0.2, 0, 0.2]) for (const dz of [-0.2, 0, 0.2]) if ((dx || dz) && c.z + dz <= 9.6) probe(c.x + dx, c.z + dz);   // and finer around the best
    if (byPhase) Object.assign(byPhase, own);
    return best;
  }

  // Where to stand if you do not hit: in line with the hitter, approximately 3.8 m to the side.
  function cover(ral, hitter, nominal) {
    const s = Math.abs(hitter.x) < 1.2 ? nominal : -Math.sign(hitter.x), x = hitter.x + s * 3.8;
    return { x: s * clamp(s * x, 0.4, 3.3), z: clamp(hitter.z, 2.6, 7.6) };
  }

  // The best you can do from the selected point: for each phase and in total.
  function fromStand(ral, path) {
    const out = {}; if (clearance(ral.tr, path).block < 1e8) out.body = true;
    for (const ph of PHASES) {
      if (!ral.phases[ph]) continue;
      const [a, b] = ral.phases[ph]; if (b <= a) continue;
      const c = bestContact(ral.tr, Math.max(a, path.t0), b, path, ral.handSide);
      if (c) { c.phase = ph; out[ph] = c; if (allowed(ral, ph) && (!out.best || worth(ral, c) > worth(ral, out.best))) out.best = c; }
    }
    return out;
  }
  // The value of a position: the same as fromStand().best but without the details. Below floor the exact value does not matter.
  function standWorth(ral, path, floor) {
    let v = 0; const z0 = path.to.z;
    for (const ph of PHASES) {
      if (!allowed(ral, ph)) continue; const [a, b] = ral.phases[ph]; if (b <= a) continue;
      const c = bestContact(ral.tr, Math.max(a, path.t0), b, path, ral.handSide, Math.max(floor, v) / share(ral, ph, ral.back ? Math.min(z0, path.from.z) : z0)); if (c) { c.phase = ph; v = Math.max(v, worth(ral, c)); }
    }
    return v;
  }
  /* Three points to choose from: the best and two that look possible but are clearly worse. Their order is random.
     For a pair the options include both a place to hit and a place to cover. */
  function spots(ral) {
    const r = rng(ral.seed ^ 0x51ed), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), out = [];
    const cov = ral.pair && ral.paBest ? cover(ral, ral.paBest.stand, ral.sx) : null, hit = ral.best && ral.best.stand;
    const add = (p, good) => { if (p && out.every(o => far(o, p) >= 1.2)) { out.push(p === cov ? { x: p.x, z: p.z, good: !!good, cover: true } : { x: p.x, z: p.z, good: !!good }); return true; } return false; };
    if (ral.pair && ral.who === 'pa') { add(cov, true); if (hit && ral.best.score > 0.15) add(hit); } else { add(hit, true); if (cov) add(cov, ral.who === 'any'); }
    const main = out[0], top = ral.pair && ral.who === 'pa' ? null : ral.best.score, ok = [];
    for (let x = -4.4; x <= 4.4; x += 0.4) for (let z = 1.6; z <= 9.3; z += 0.45) {
      if (!ral.pair && x * ral.sx < -1) continue;
      const p = { x, z }, d = far(p, main), h = far(p, ral.home); if (d < 1.2 || d > 3.4 || h > 5) continue;
      if (top) { const q = standWorth(ral, makePath(ral.home, p, ral.read), 0.08 * top) / top; if (q > 0.6) continue; p.w = q > 0.08 ? 1 : 0.35; } else { if (d < 1.7) continue; p.w = 1; }
      ok.push(p);
    }
    if (far(ral.home, main) > 1.3 && (!top || ok.some(p => far(p, ral.home) < 0.6)) && r() < 0.5) add(ral.home);   // "stay where you are" is a frequent temptation too
    for (let n = 0; out.length < 3 && n < 300 && ok.length; n++) {
      const p = ok[Math.floor(r() * ok.length)]; if (r() > p.w) continue;
      const a = Math.atan2(p.x - main.x, p.z - main.z), same = n < 200 && out.slice(1).some(o => Math.cos(Math.atan2(o.x - main.x, o.z - main.z) - a) > 0.5);
      if (!same) add(p);
    }
    for (const [dx, dz] of [[-1.8, 0], [1.8, 0], [0, -1.9], [0, 1.9], [-1.5, -1.5], [1.5, 1.5]]) if (out.length < 3) add({ x: clamp(main.x + dx, -4.4, 4.4), z: clamp(main.z + dz, 1.4, 9.3) });
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  function phaseAt(ral, t) { for (const ph of PHASES) { const w = ral.phases[ph]; if (w && t >= w[0] - 0.03 && t <= w[1] + 0.03) return ph; } return null; }

  // Do the opponents defend at the back at the moment of this contact?
  // In a long rally the opponents move between the hits, so their positions tell it. In a drill with one hit, the drill tells it.
  const DEEP = -5.4;
  const foesBack = (ral, c, opps) => ral.long ? (opps[0].z + opps[1].z) / 2 < DEEP : ral.back && !(ral.up && c.phase !== 'air');
  // The result of a shot in this rally. swap: the two partners change sides after a lob behind the partner. Until they are in their new places, a part of the court is open.
  // Thus a ball that the opponents touch early is worth less: the lesson recommends a lob, because it gives time.
  const SWAP = { t: 1.5, over: 0.7, cost: 0.25 };
  function outcome(ral, c, id, tr, opps) {
    const j = judge(tr, opps, foesBack(ral, c, opps), SHOTS[id].go ? c.ball.z : undefined, ral.foe);
    if (ral.swap && j.hit) j.value *= 1 - SWAP.cost * clamp((SWAP.t - j.hit.t) / SWAP.over, 0, 1);
    return j;
  }
  function oppsAt(ral, t) {
    return ral.opps.map(o => o.to ? makePath(o, o.to, o.delay || 0, 0, { v: o.v, a: 6 }).at(t) : { x: o.x, z: o.z, v: 0, dx: 0, dz: 0 });
  }

  /* Where the opponent stands for the reply. The ball must be in front and to the side, on the racket side, and slightly in front for an overhead.
     Of the suitable places we take the nearest; if it is far, the opponent starts earlier and runs faster, but not faster than 6 m/s. h.t: the time from our hit. */
  function replyFrom(o, h, hs) {
    const over = h.y > OVER, ways = over ? [[0.26, 0.2, true]] : [[0.58, 0.34, true], [-0.56, 0.36, false]]; let best = null;
    for (const [side, front, fh] of ways) { const x = clamp(h.x + side * hs, -4.65, 4.65), z = clamp(h.z - front, -9.6, -0.5), d = Math.hypot(x - o.x, z - o.z) + (fh ? 0 : 0.35); if (!best || d < best.d) best = { x, z, fh, d }; }
    const d = Math.hypot(best.x - o.x, best.z - o.z), wait = Math.min(0.3, Math.max(0.08, h.t - 0.1 - d / 3.6 - 0.15)), T = Math.max(0.1, h.t - 0.04 - wait), a = 24, q = a * a * T * T - 2 * a * d;
    return { x: best.x, z: best.z, fh: best.fh, wait, v: clamp(q > 0 ? a * T - Math.sqrt(q) : 6, 2.4, 6) };      // the acceleration is a part of the travel time
  }


  /* ---------- Expected result of a shot ---------- */
  const TRY = { maxFloor: 2, tmp: true };
  function expected(ral, contact, id, target, n) {
    const shot = plainShot(id, contact.ball, target), opps = oppsAt(ral, contact.t), r = rng(77), q = qualityFor(id, contact);
    let value = 0, inPlay = 0; const codes = {};
    for (let i = 0; i < n; i++) {
      const v = withError(shot, id, q, r), j = outcome(ral, contact, id, P.simulate(contact.ball, v, shot.spin, TRY), opps);
      value += j.value; if (j.value > 0) inPlay++; codes[j.code] = (codes[j.code] || 0) + 1;
    }
    return { value: value / n, inPlay: inPlay / n, codes, id, target };
  }
  const AIMS = {
    lob: [-4, -2, 0, 2, 4].map(x => ({ x, z: -8.4 })),
    low: [-4, -2.4, 0, 2.4, 4].flatMap(x => [{ x, z: -3.6 }, { x, z: -5.2 }]),
    chiquita: [-2, 0, 2].flatMap(x => [{ x, z: -3 }, { x, z: -3.8 }]),
    drive: [-3.8, -2, 0, 2, 3.8].map(x => ({ x, z: -7 })),
    bajada: [-2, 0, 2].flatMap(x => [{ x, z: -4.6 }, { x, z: -7 }]),      // the feet or the middle, as the theory says: near the side fence the score is the same, but with few hits the luck selects it
    deep: [-4, -2, 0, 2, 4].map(x => ({ x, z: -8 })),
    short: [-4.2, -2.4, 2.4, 4.2].flatMap(x => [{ x, z: -2.8 }, { x, z: -4 }]),
    punch: [-3.8, -2, 0, 2, 3.8].map(x => ({ x, z: -7 })),
    bandeja: [-4, -2, 0, 2, 4].map(x => ({ x, z: -7.8 })),
    vibora: [-4, -2, 0, 2, 4].map(x => ({ x, z: -7.4 })),
    contra: [{ x: 0, z: -8.6 }],
    smash: [-3.8, 0, 3.8].flatMap(x => [{ x, z: -5 }, { x, z: -7 }]),
    topspin: [-2, 0, 2].flatMap(x => [{ x, z: -5 }, { x, z: -7.2 }]),
  };
  /* The six parts of the opponents' half that a user can select: deep left, middle, right, then the same near the net.
     The service line divides them. The point in a part comes from the targets that the review compares.
     When the contact is known, it is the best of them, so a correct part gets the full score. Without the contact it is the one nearest to the middle of the part. */
  const PARTS = [0, 1, 2, 3, 4, 5].map(i => { const w = 10 / 3, x = -5 + (i % 3) * w, near = i > 2; return { x0: x, x1: x + w, z0: near ? -6.95 : -10, z1: near ? 0 : -6.95 }; });
  const partOf = t => (t.x < PARTS[1].x0 ? 0 : t.x > PARTS[1].x1 ? 2 : 1) + (t.z > -6.95 ? 3 : 0);
  function partAim(i, id, ral, contact) {
    if (SHOTS[id].glass) return { ...AIMS[id][0] };      // nobody can aim this shot
    const p = PARTS[i], c = { x: (i % 3 - 1) * 3.2, z: i > 2 ? -4.2 : -8.2 }, L = AIMS[id].filter(t => t.x >= p.x0 && t.x <= p.x1 && t.z >= p.z0 && t.z <= p.z1).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)); if (!L.length) return c; if (!contact || L.length < 2) return { ...L[0] };
    const m = contact.aims = contact.aims || {}, k = i + id; if (!m[k]) m[k] = L.map(t => expected(ral, contact, id, t, 24)).sort((a, b) => b.value - a.value)[0].target; return { ...m[k] };
  }
  function shotOptions(ral, contact, n) { let o; for (o of shotSteps(ral, contact, n)); return o; }
  // The same in parts: one target for each step. The game computes the review in advance this way while the ball flies. The answer is remembered.
  function* shotSteps(ral, contact, n) {
    n = n || 24; const m = contact.opts = contact.opts || {}; if (m[n]) { yield m[n]; return; }
    const res = {}, ids = shotsFor(contact);
    for (const id of ids) { const a = []; for (const t of AIMS[id]) { if (t.x * ral.sx * (SHOTS[id].dir || 0) < 0) continue; a.push(expected(ral, contact, id, t, n)); yield null; } res[id] = a.sort((x, y) => y.value - x.value)[0]; }
    res.best = ids.map(k => res[k]).sort((a, b) => b.value - a.value)[0];
    res.ids = ids; yield m[n] = res;
  }
  // In a long rally a fault gets a second attempt with a different scatter: a good decision then rarely ends the rally by bad luck, and a bad one still does it often.
  function hitBall(ral, contact, id, target, seed) { const a = strike(ral, contact, id, target, seed); return ral.long && a.result.value === 0 ? strike(ral, contact, id, target, seed ^ 0x2545f491) : a; }
  function strike(ral, contact, id, target, seed) {
    const shot = plainShot(id, contact.ball, target), v = withError(shot, id, qualityFor(id, contact), rng(seed));
    const tr = P.simulate(contact.ball, v, shot.spin, { maxFloor: 4 }), opps = oppsAt(ral, contact.t);
    return { tr, result: outcome(ral, contact, id, tr, opps), opps, id, target };
  }

  const api = { settling, phasesOf, DEEP, FOE: OPP, SPINS, replyFrom, shotSteps, spots, worth, SETS, SITUATIONS, setFor, shotsFor, setAhead, qualityFor, isForehand, comesBack, foesBack, isOver, OVER, NEAR, STEP, cover, findBest, AIMS, PARTS, partOf, partAim, rng, makePath, RUN, REACH, contactQuality, bestContact, PHASES, SHOTS, DRILLS, READ_T, OPP, makeRally, fromStand, phaseAt, oppsAt, expected, shotOptions, hitBall, judge, plainShot, clamp };
  root.Drills = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
