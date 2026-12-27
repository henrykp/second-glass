/* The court echo: the first reflections from real glass and a short outdoor tail. Description and measurements: docs/audio.md
   A reflection is calculated as a mirror: the source is mirrored in the wall plane, and the sound comes from the mirror point. It exists only if the path hits the glass, not above it and not the mesh. */
(function (root) {
  'use strict';
  const P = root.Physics || (typeof require !== 'undefined' ? require('./physics.js') : null), X = P.COURT.halfW, Z = P.COURT.halfL;
  // Glass returns almost everything (0.96), but the joints and fixings scatter some of the sound; we removed a little more, so that a hit does not sound double
  const GLASS = 0.8, WALLS = [['x', -X], ['x', X], ['z', -Z], ['z', Z]];

  // p: the contact, h: the head. → [{pos: mirror point, path: path length, gain: how many times quieter than the direct sound, hit: where it reflected}], loud ones first
  function mirrors(p, h) {
    if (Math.abs(p.x) > X + 0.1 || Math.abs(p.z) > Z + 0.1 || Math.abs(h.x) >= X || Math.abs(h.z) >= Z) return []; const d = Math.max(0.5, Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z)), out = [];
    for (const [axis, at] of WALLS) {
      if (Math.abs(p[axis] - at) < 0.15) continue;      // the ball hit this very glass: its reflection is already one with the sound
      const pos = { x: p.x, y: p.y, z: p.z }; pos[axis] = 2 * at - p[axis]; const k = (at - h[axis]) / (pos[axis] - h[axis]), hit = { x: h.x + (pos.x - h.x) * k, y: h.y + (pos.y - h.y) * k, z: h.z + (pos.z - h.z) * k };
      if (hit.y < 0 || Math.abs(hit.x) > X + 1e-9 || Math.abs(hit.z) > Z + 1e-9 || (axis === 'x' ? P.sideSurface(hit.z, hit.y) : P.backSurface(hit.y)) !== 'glass') continue;
      const path = Math.hypot(pos.x - h.x, pos.y - h.y, pos.z - h.z); out.push({ pos, path, gain: GLASS * d / path, hit, wall: axis === 'x' ? 'side' : 'back' });
    }
    return out.sort((a, b) => b.gain - a.gain);
  }

  /* The diffuse tail for the convolution: −15 dB in 130 ms, −25 dB in 250 ms, as the rays in the court calculation. There is no ceiling and the grass absorbs the treble, so the tail is short and becomes dull fast.
     It starts after 14 ms: before that you hear the direct sound and the reflections, which are calculated separately. */
  function tail(rate, seed = 5) {
    const n = Math.floor(rate * 0.45), out = []; let s = seed; const rnd = () => { s = (s * 48271) % 2147483647; return s / 1073741823.5 - 1; };
    for (let c = 0; c < 2; c++) {
      const a = new Float32Array(n); let l = 0, h = 0, e = 0;
      for (let i = 0; i < n; i++) { const t = i / rate, k = 0.06 + 0.4 * Math.exp(-t / 0.05); l += (rnd() - l) * k; h += (l - h) * 0.03; const u = Math.max(0, t - 0.014); a[i] = (l - h) / Math.sqrt(k) * (1 - Math.exp(-u / 0.008)) * (0.75 * Math.exp(-u / 0.06) + 0.25 * Math.exp(-u / 0.11)) * Math.min(1, (n - i) / 2000); e += a[i] * a[i]; }
      const g = 0.3 / Math.sqrt(e); for (let i = 0; i < n; i++) a[i] *= g; out.push(a);
    }
    return out;
  }

  const api = { mirrors, tail, GLASS };
  root.SoundCourt = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
