/* Sound events: what touched the ball, where, when and how hard, and the schedule that plays them.
   There is no browser and no Web Audio here, only calculation, so tests/sound-events.test.js checks everything. Description: docs/audio.md */
(function (root) {
  'use strict';
  const P = root.Physics || (typeof require !== 'undefined' ? require('./physics.js') : null);
  const len = v => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], arr = p => [p.x, p.y, p.z];
  // The racket restitution, to estimate the approach speed. We did not find measurements for padel: this is an estimate.
  const RACKET_E = 0.45;
  const SURFACE = { floor: 'turf', glass: 'glass', mesh: 'fence', net: 'net' };
  const rnd = n => { n = n + 0x6d2b79f5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* All contacts of the rally in order. The scene also reads the fields t, type, x, y, z, w (spin and squeeze of the ball), the sound needs the rest.
     o: {seed, pre, from, v, spin, long, contact, our, reply, by, shot}; time 0 is the hit of the opponent. */
  function timeline(o) {
    const L = [], cut = o.our ? o.contact.t : 1e9, nth = {};
    const add = (id, t, x) => {
      const kind = x.type === 'hit' ? 'hit' : x.type === 'out' ? null : x.type === 'netcord' ? 'cord' : x.type === 'floor' ? 'floor' : x.surf || x.type;
      nth[kind] = (nth[kind] || 0) + 1; L.push({ ...x, id, t, kind, nth: nth[kind] - 1 });
    };
    const hit = (id, t, p, v0, v1, w0, w, who, more) => add(id, t, { type: 'hit', ...pick3(p), v0, v1, w0, w, who, ...more });
    const slope = (at, a, b) => { const p = at(a), q = at(b); return [(q.x - p.x) / (b - a), (q.y - p.y) / (b - a), (q.z - p.z) / (b - a)]; }, pre = o.pre, h = 0.002, zero = [0, 0, 0];
    if (pre.hit) hit('pre:hit', -pre.T, pre.hit, slope(pre.at, -pre.T - 2 * h, -pre.T - h), arr(pre.v), zero, zero, 'pa', { shot: 'feed' });
    pre.events.forEach((e, i) => add('pre:' + i, e.t, { ...e, surf: 'floor', n: [0, 1, 0], v0: slope(pre.at, e.t - 2 * h, e.t - h), v1: slope(pre.at, e.t + h, e.t + 2 * h), w0: zero }));
    hit('foe:hit', 0, o.from, slope(pre.at, -2 * h, -h), arr(o.v), zero, arr(o.spin), 'o1', { shot: o.foeShot });
    o.long.events.forEach((e, i) => { if (e.t < cut) add('foe:' + i, e.t, e); });
    if (o.our) {
      const tr = o.our.tr, b = o.our.result.hit, end = b ? b.t : 1e9, was = o.long.events.filter(e => e.t < cut).pop(), v = (r, t) => { const q = P.at(r, t); return [q.vx, q.vy, q.vz]; };
      hit('our:hit', cut, o.contact.ball, v(o.long, cut), [tr.pts[3], tr.pts[4], tr.pts[5]], was ? was.w : arr(o.spin), tr.w, o.by, { shot: o.shot, q: o.contact.q });
      tr.events.forEach((e, i) => { if (e.t < end) add('our:' + i, cut + e.t, e); });
      if (b && o.reply) {
        const p = tr.events.filter(e => e.t < end).pop();
        hit('reply:hit', cut + end, b, v(tr, end), [o.reply.pts[3], o.reply.pts[4], o.reply.pts[5]], p ? p.w : tr.w, zero, b.i ? 'o2' : 'o1', { shot: b.code });
        o.reply.events.forEach((e, i) => add('reply:' + i, cut + end + e.t, e));
      }
    }
    const prev = {};
    for (const e of L) {
      e.seed = o.seed; e.force = e.v0 ? len(sub(e.v1, e.v0)) : 0; if (!e.kind || !e.v0) continue;
      // approach speed along the normal and along the surface, change of the spin on the ball surface: SoundImpact calculates the sound from them
      e.vn = e.kind === 'hit' ? e.force / (1 + RACKET_E) : Math.abs(e.v0[0] * e.n[0] + e.v0[1] * e.n[1] + e.v0[2] * e.n[2]); e.vt = e.kind === 'hit' ? 0 : Math.sqrt(Math.max(0, len(e.v0) ** 2 - e.vn * e.vn)); e.slip = len(sub(e.w, e.w0)) * P.BALL.r;
      e.prev = prev[e.kind]; prev[e.kind] = e;
    }
    return L;
  }
  const pick3 = p => ({ x: p.x, y: p.y, z: p.z }), xyz = a => ({ x: a[0], y: a[1], z: a[2] });

  /* A full description of one contact for the hit synthesis (stage 2) and for debugging.
     For the racket, the normal and the approach speed come from the change of the ball velocity: the hit is mostly along the normal, and the racket is much heavier than the ball. */
  function impact(e) {
    const d = sub(e.v1, e.v0), l = len(d) || 1, racket = e.type === 'hit', n = racket ? [d[0] / l, d[1] / l, d[2] / l] : e.n, k = -l / (1 + RACKET_E), rel = racket ? [n[0] * k, n[1] * k, n[2] * k] : e.v0, vn = Math.abs(rel[0] * n[0] + rel[1] * n[1] + rel[2] * n[2]);
    return {
      id: e.seed + '/' + e.id, simulationTime: e.t, surface: racket ? 'racket' : SURFACE[e.surf], part: e.type === 'netcord' ? 'tape' : e.type === 'net' ? 'mesh' : e.type === 'back' || e.type === 'side' ? e.type : undefined,
      position: pick3(e), surfaceNormal: xyz(n), incomingVelocity: xyz(e.v0), outgoingVelocity: xyz(e.v1), relativeVelocity: xyz(rel), spin: xyz(e.w0), spinAfter: xyz(e.w),
      impactEnergy: 0.5 * P.BALL.m * vn * vn, playerId: e.who, shotType: e.shot, contactQuality: e.q,
    };
  }

  /* Which recording to take and how to change it slightly. It depends only on the rally and the contact number, so the replay sounds exactly the same.
     The recordings go around in a shuffled order, two in a row are not the same. hard(e) is the force 0…1: if the recordings go from dull to bright, a weak hit takes one of the first, a hard hit one of the last. */
  function variant(e, n, hard) {
    if (hard && n > 7) { const w = 7, q = variant(e, w), from = Math.round(hard(e) * (n - w)), last = e.prev ? variant(e.prev, n, hard).take : -1; q.take = from + q.take; if (q.take === last) q.take = from + (q.take - from + 1) % w; return q; }
    let s = e.seed | 0; for (const c of e.kind) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
    const o = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd(s + i) * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    return { take: o[e.nth % n], rate: 1 + (rnd(s + 1000 + e.nth) - 0.5) * 0.06, gain: 10 ** ((rnd(s + 2000 + e.nth) - 0.5) * 2.4 / 20) };
  }

  /* The schedule. The contacts are known in advance, so a sound is queued on the audio clock look seconds before the event and does not depend on the frame rate.
     In each frame the plan is compared with the rally: a pause, a seek or a new hit cancels what did not sound yet. What sounded already does not play again. */
  class Timeline {
    constructor(o) { this.stale = o.stale; this.play = o.play; this.cancel = o.cancel; this.look = o.look || 0.06; this.fired = new Map(); this.rally = null; this.t = this.from = 0; this.run = false; this.stats = { played: 0, cancelled: 0, late: 0, moved: 0 }; }
    drop(id, f) { this.cancel(f.h); this.fired.delete(id); }
    // forget everything and start from the moment t: what was before will not sound
    seek(t, now) { for (const [id, f] of this.fired) if (f.at > now) { this.drop(id, f); this.stats.cancelled++; } this.fired.clear(); this.from = this.t = t; }
    /* o: {rally: any object of the rally, events, t: rally time, rate: its speed, run: is it running, until: the future after this time is not decided yet,
           now: the audio clock, an event can have lead: how many seconds before it the recording starts, base: the same clock at the start of the frame that t belongs to, ahead: output delay, s} */
    sync(o) {
      const { t, now, rate, events } = o, ahead = o.ahead || 0, base = o.base === undefined ? now : o.base;
      if (o.rally !== this.rally || t < this.t - 1e-9 || t > this.t + 0.2) { this.seek(t, now); this.rally = o.rally; }
      if (!o.run && !this.run) { this.t = t; if (t > this.from) this.from = t; return; }
      const lead = e => e.lead || 0, raw = e => base + (e.t - t) / rate - ahead - lead(e), at = e => Math.max(now, raw(e)), end = o.run ? Math.min(o.until === undefined ? 1e9 : o.until, t + (this.look + ahead) * rate) : t;
      for (const [id, f] of this.fired) {
        if (f.t <= t || f.at <= now) continue; const e = o.run && events.find(x => x.id === id);
        if (!e || Math.abs(e.t - f.t) > 1e-4 || e.t > end + 0.05 + lead(e) * rate) { this.drop(id, f); this.stats.cancelled++; } else if (Math.abs(at(e) - f.at) > 0.02) { this.drop(id, f); this.stats.moved++; }
      }
      for (const e of events) {
        if (!e.kind || e.t <= this.from || e.t > end + lead(e) * rate || this.fired.has(e.id)) continue; if (lead(e) && e.t > (o.until === undefined ? 1e9 : o.until) || this.stale !== undefined && !lead(e) && (e.t < t - this.stale || now - raw(e) > 0.09)) continue;      // a late step is worse than a missed one
        const a = at(e); if (e.t < t) this.stats.late = Math.max(this.stats.late, (t - e.t) / rate); this.stats.played++; this.fired.set(e.id, { t: e.t, at: a, h: this.play(e, a, a - raw(e)) });
      }
      this.t = t; this.run = o.run; if (!o.run) this.from = t;
    }
  }

  /* An even audio clock. The browser moves currentTime in jumps of up to 12 ms, and the reading is always late but never early:
     so the largest difference from the usual clock is correct. A slow leak follows the different speeds of the two clocks, a large jump means that the sound stopped. */
  class Clock {
    constructor() { this.off = null; }
    now(audio, real) { const d = audio - real; if (this.off === null || Math.abs(d - this.off) > 0.1) this.off = d; else this.off = Math.max(d, this.off - 2e-6); return Math.max(audio, real + this.off); }
  }
  // The output delay that the browser reports jumps: we take a smooth average.
  class Delay { constructor() { this.v = 0; } read(x) { this.v = this.v ? this.v + (x - this.v) * 0.03 : x; return this.v; } }

  // A contact directly from the flight of the ball (Physics.simulate), without a rally: for ear training and the test scenarios.
  const touch = (e, more) => { const vn = Math.abs(e.v0[0] * e.n[0] + e.v0[1] * e.n[1] + e.v0[2] * e.n[2]); return { kind: e.type === 'netcord' ? 'cord' : e.surf || e.type, x: e.x, y: e.y, z: e.z, t: e.t, vn, vt: Math.sqrt(Math.max(0, len(e.v0) ** 2 - vn * vn)), slip: len(sub(e.w, e.w0)) * P.BALL.r, ...more }; };

  const api = { touch, Clock, Delay, timeline, impact, variant, Timeline, RACKET_E };
  root.SoundEvents = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
