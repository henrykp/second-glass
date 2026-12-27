/* Court surroundings: wind, terrace, sea, city, crickets, birds, an owl and rallies on distant courts. Description: docs/audio.md
   Everything is very quiet: on a court you hardly notice it. Each sound has its own place around the court and its own life, it does not depend on the rally and tells nothing about it. */
(function (root) {
  'use strict';
  const db = v => 10 ** (v / 20);
  const rnd = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  /* beds sound all the time: [recording, place, volume, dB]. calls sound rarely: [recording, places, volume, pause from and to, s]. courts: where the neighbour courts are.
     The places come from js/places.js: the terrace is at the house, the sea is at the shore. */
  const TREES = [[-19, 5, -8], [18, 5, 12]], SCENES = {
    club: { beds: [['wind', TREES[0], -35], ['wind', TREES[1], -37], ['terrace', [-6, 2, -27], -36]], day: { calls: [['birds', [[-18, 6, -24], [22, 6, -24], [-21, 6, 17], [20, 6, 15]], -37, 7, 22]] }, night: { beds: [['crickets', [-20, 1, 16], -39], ['crickets', [24, 1, -20], -41]], calls: [['owl', [[30, 7, -10], [-22, 7, 19]], -41, 25, 70]] }, courts: [[-38, 1, -16], [36, 1, 24]] },
    sea: { beds: [['sea', [-8, -3, -29], -32], ['sea', [22, -3, -28], -35], ['wind', [14, 6, 9], -38]], day: { beds: [['terrace', [24, 2, -9], -40]] }, night: { beds: [['terrace', [24, 2, -9], -39], ['crickets', [-14, 1, 20], -41]] } },
    roof: { beds: [['town', [-40, -14, -20], -33], ['town', [38, -14, 26], -34], ['wind', [0, 5, -22], -39]], day: {}, night: { beds: [['terrace', [22, -18, -34], -44]] } },
    peaks: { beds: [['wind', [-18, 7, -14], -35], ['wind', [20, 7, 14], -36]], day: { calls: [['birds', [[-19, 7, -22], [21, 7, 5], [-20, 7, 20], [12, 7, -27]], -36, 5, 16]] }, night: { beds: [['crickets', [-14, 1, 13], -43]], calls: [['owl', [[-24, 9, -26], [28, 9, 18]], -40, 25, 70]] } },
  };
  const scene = (place, night) => { const s = SCENES[place] || SCENES.club, t = s[night ? 'night' : 'day'] || {}; return { beds: [...s.beds, ...(t.beds || [])], calls: t.calls || [], courts: s.courts || [] }; };

  /* A distant rally: hits from the two ends in turn, bounces between them, sometimes the glass. at: seconds from the start, z: from the middle of that court. */
  function rally(r) {
    const L = [], n = 3 + Math.floor(r() * 7); let t = 0, side = r() < 0.5 ? -1 : 1; for (let i = 0; i < n; i++) {
      L.push({ k: 'hit', at: t, z: side * (3 + 5 * r()), x: 6 * r() - 3, lev: -4 * r() }); const gap = 0.95 + 0.75 * r(); if (i === n - 1) break; side = -side;
      if (r() < 0.75) L.push({ k: 'floor', at: t + gap * (0.5 + 0.15 * r()), z: side * (4 + 4 * r()), x: 6 * r() - 3, lev: -9 - 3 * r() }); if (r() < 0.2) L.push({ k: 'glass', at: t + gap * 0.8, z: side * 10, x: 6 * r() - 3, lev: -5 - 3 * r() }); t += gap;
    } return L;
  }

  const FADE = 2, COURT = -38;      // recordings are levelled by the average, hits by the peak: so do not compare the numbers of the courts and of the long recordings
  /* The player. o: {ctx, out: the bus, takes: the recordings, seed}. A long recording plays in pieces of 5–8 s from different places, the pieces cross-fade: you do not hear a repeat. */
  class Around {
    constructor(o) { Object.assign(this, o); this.r = rnd(o.seed === undefined ? Math.floor(Math.random() * 1e9) : o.seed); this.live = new Set(); this.log = []; this.on = null; this.timer = 0; }
    start(sc, courts, now = this.ctx.currentTime) {
      this.stop(); const c = this.ctx, g = c.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + 2.5); g.connect(this.out); const r = this.r;
      this.on = { g, beds: sc.beds.map(([k, p, lev]) => ({ k, p, lev, next: now })), calls: sc.calls.map(([k, at, lev, a, b]) => ({ k, at, lev, a, b, next: now + 3 + r() * b })), courts: courts ? sc.courts.map((p, i) => ({ p, next: now + 2 + i * 6 + r() * 8 })) : [] }; this.tick();
    }
    // one and a half seconds are prepared in advance: in a background tab the timer runs once per second
    tick(until) {
      clearTimeout(this.timer); const o = this.on; if (!o) return; const end = until === undefined ? this.ctx.currentTime + 1.5 : until, r = this.r;
      for (const b of o.beds) while (b.next < end) { const R = this.takes.ready[b.k]; if (!R) break; b.next = Math.max(b.next, this.ctx.currentTime); const long = Math.min(R[0].duration - 0.2, 5 + 3 * r()); this.sound(b.k, 0, b.p, b.lev + 3 * (r() - 0.5), b.next, { from: r() * (R[0].duration - long), long, fade: FADE }); b.next += long - FADE; }
      for (const q of o.calls) while (q.next < end) { const R = this.takes.ready[q.k]; if (!R) break; const i = this.pick(q, R.length); this.sound(q.k, i, q.at[Math.floor(r() * q.at.length)], q.lev - 5 * r(), Math.max(q.next, this.ctx.currentTime), { rate: 0.97 + 0.06 * r() }); q.next += q.a + (q.b - q.a) * r(); }
      for (const q of o.courts) while (q.next < end) { if (!this.takes.ready.glass) break; const t0 = Math.max(q.next, this.ctx.currentTime), L = rally(r), far = -3 * r(); for (const e of L) { const R = this.takes.ready[e.k]; this.sound(e.k, this.pick(q, R.length), [q.p[0] + e.x, q.p[1], q.p[2] + e.z], COURT + far + e.lev, t0 + e.at, { rate: 0.95 + 0.1 * r(), court: true }); } q.next = t0 + L[L.length - 1].at + 5 + 16 * r(); }
      if (until === undefined) this.timer = setTimeout(() => this.tick(), 400);
    }
    pick(q, n) { let i = Math.floor(this.r() * n); if (i === q.last) i = (i + 1) % n; q.last = i; return i; }
    sound(k, i, p, lev, at, o) {
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), pan = c.createPanner(), v = db(lev), b = this.takes.ready[k][i], N = [s, g, pan]; s.buffer = b; s.playbackRate.value = o.rate || 1; pan.rolloffFactor = 0; pan.panningModel = 'equalpower'; if (pan.positionX) { pan.positionX.value = p[0]; pan.positionY.value = p[1]; pan.positionZ.value = p[2]; } else pan.setPosition(...p);
      if (o.court) { const lo = c.createBiquadFilter(), hi = c.createBiquadFilter(); lo.type = 'lowpass'; lo.frequency.value = 1700; lo.Q.value = 0.5; hi.type = 'highpass'; hi.frequency.value = 220; s.connect(lo).connect(hi).connect(g); N.push(lo, hi); } else s.connect(g);      // at a distance and behind walls only the dull middle is left
      if (o.long) { const n = 24, up = new Float32Array(n), down = new Float32Array(n); for (let j = 0; j < n; j++) { up[j] = v * Math.sin(Math.PI / 2 * j / (n - 1)); down[j] = v * Math.cos(Math.PI / 2 * j / (n - 1)); } g.gain.value = 0; g.gain.setValueCurveAtTime(up, at, o.fade); g.gain.setValueCurveAtTime(down, at + o.long - o.fade, o.fade - 0.01); s.start(at, o.from, o.long); } else { g.gain.value = v; s.start(at); }
      g.connect(pan).connect(this.on.g); const q = { s, own: this.on.g }; this.live.add(q); s.onended = () => { this.live.delete(q); for (const x of N) x.disconnect(); }; this.log.push({ k, i, at, lev, long: o.long || b.duration, from: o.from || 0, court: !!o.court }); if (this.log.length > 300) this.log.shift();
    }
    stop() { clearTimeout(this.timer); const o = this.on; if (!o) return; this.on = null; const t = this.ctx.currentTime; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, 0.25); for (const q of this.live) if (q.own === o.g) try { q.s.stop(t + 1.5); } catch (e) { /* already finished */ } setTimeout(() => o.g.disconnect(), 2000); }
  }

  const api = { SCENES, scene, rally, rnd, Around, FADE };
  root.SoundAround = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
