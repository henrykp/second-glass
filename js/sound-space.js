/* Sound in space: where the contact is relative to the head, how the distance changes the volume and the tone, who blocks it.
   A metre of the scene is a metre of the sound. The axes are the same as in the scene and in Web Audio: x to the right, y up, the view along −z. Description: docs/audio.md */
(function (root) {
  'use strict';
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), SPEED = 343, NEAR = 1.2;
  /* In an open field sound loses 6 dB for each doubling of the distance. On a court the glass returns some of it, so we use 3 dB: the opponent is clearly quieter, but audible.
     Closer than NEAR metres, at the length of an arm with a racket, the volume does not grow. */
  const loud = d => Math.sqrt(NEAR / Math.max(NEAR, d));
  // Air absorbs the treble only a little: at 14 m it is a fraction of a decibel at 4 kHz. We use slightly more than in reality, so that you can hear the distance.
  const air = d => 18000 / (1 + d * 0.045);
  // The diffuse echo is almost the same in the whole court, so its share is larger at a distance
  const wet = d => Math.min(1, 0.3 / loud(d) ** 1.1);

  // The head: its place and turned axes. m is the camera matrix from three.js, p is where the head is.
  const head = (m, p) => ({ x: p.x, y: p.y, z: p.z, fx: -m[8], fy: -m[9], fz: -m[10], ux: m[4], uy: m[5], uz: m[6] });
  const FRONT = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, ux: 0, uy: 1, uz: 0 };
  // Direction to a point: turn is to the right, up is up, in radians; back: how far behind, 0…1
  function aim(h, p) {
    const x = p.x - h.x, y = p.y - h.y, z = p.z - h.z, d = Math.hypot(x, y, z) || 1e-6, f = (x * h.fx + y * h.fy + z * h.fz) / d, u = (x * h.ux + y * h.uy + z * h.uz) / d, r = (x * (h.fy * h.uz - h.fz * h.uy) + y * (h.fz * h.ux - h.fx * h.uz) + z * (h.fx * h.uy - h.fy * h.ux)) / d;
    return { d, turn: Math.atan2(r, f), up: Math.asin(cl(u, -1, 1)), back: cl(-f) };
  }
  /* Cues for headphones. The HRTF table comes from an average head, but all ears are different: the owner confused front and back and the neighbour directions (docs/audio.md).
     So the things that you also hear in real life are slightly stronger: the far ear is quieter, a sound from behind is duller, from the front clearer. → {left, right: volume of the ears, high: treble, dB} */
  function cues(to) {
    const side = Math.sin(to.turn) * Math.cos(to.up), rear = (1 - Math.cos(to.turn) * Math.cos(to.up)) / 2, far = 10 ** (-5 * Math.abs(side) / 20), near = 10 ** (1.2 * Math.abs(side) / 20);
    return { left: side > 0 ? far : near, right: side > 0 ? near : far, high: 7 - 14 * rear };
  }
  // A point to the side of the head: turn is to the right, in radians. For the examples in the settings.
  const beside = (h, d, turn) => { const c = Math.cos(turn), s = Math.sin(turn), rx = h.fy * h.uz - h.fz * h.uy, ry = h.fz * h.ux - h.fx * h.uz, rz = h.fx * h.uy - h.fy * h.ux; return { x: h.x + d * (h.fx * c + rx * s), y: h.y + d * (h.fy * c + ry * s), z: h.z + d * (h.fz * c + rz * s) }; };

  /* The shadow of people: 0: the path is free, 1: a body is right on the path. A body is a column 1.8 m high; sound goes around it easily, so the shadow is soft.
     The person who hits does not block: they are behind the hit, not in front of it. */
  function shade(p, h, bodies) {
    const dx = h.x - p.x, dz = h.z - p.z, l = dx * dx + dz * dz; let s = 0; if (l < 1) return 0;
    for (const b of bodies) { const k = ((b.x - p.x) * dx + (b.z - p.z) * dz) / l, way = Math.sqrt(l); if (k * way < 0.9 || (1 - k) * way < 0.5 || p.y + (h.y - p.y) * k > 1.8) continue; s = Math.max(s, 1 - cl((Math.hypot(p.x + dx * k - b.x, p.z + dz * k - b.z) - 0.15) / 0.25)); }
    return s;
  }

  const api = { SPEED, NEAR, FRONT, loud, air, wet, head, aim, cues, beside, shade };
  root.SoundSpace = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
