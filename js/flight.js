/* What the ball does at this moment: direction, speed and spin. The hints on the court and on the map read it. No DOM here. */
(function (root) {
  'use strict';
  const P = root.Physics || require('./physics.js'), TURN = 2 * Math.PI, FLAT = 5;      // below FLAT rev/s a person does not see the spin
  const NAME = { flat: 'почти без вращения', top: 'кручёный', back: 'резаный', side: 'боковое вращение' };

  // tr: a flight from Physics.simulate; spin: the spin at its start. The spin changes only at a contact.
  function at(tr, spin, t) {
    const b = P.at(tr, t); let w = spin ? [spin.x, spin.y, spin.z] : [0, 0, 0]; for (const e of tr.events) { if (e.t > t) break; if (e.w) w = e.w; }
    return { x: b.x, y: b.y, z: b.z, v: { x: b.vx, y: b.vy, z: b.vz }, w: { x: w[0], y: w[1], z: w[2] }, ...read(b, w) };
  }
  // top: rev/s around the axis across the flight, more than zero for topspin. side: around the vertical, more than zero moves the ball to the left of its flight.
  function read(b, w) {
    const h = Math.hypot(b.vx, b.vz) || 1e-9, top = (w[0] * b.vz - w[2] * b.vx) / h / TURN, side = w[1] / TURN, rps = Math.hypot(w[0], w[1], w[2]) / TURN;
    return { kmh: Math.hypot(b.vx, b.vy, b.vz) * 3.6, top, side, rps, kind: rps < FLAT ? 'flat' : Math.abs(side) > Math.abs(top) ? 'side' : top > 0 ? 'top' : 'back' };
  }
  const api = { at, NAME, FLAT };
  root.Flight = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
