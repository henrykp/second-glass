/* The lens of the panorama and the place of the camera in the first-person view. It does not use three.js or the page.

   A family of projections with two numbers, bend = [a, b]. For a point in camera axes (x right, y up, z backwards):
   w = (√(z² + a·x² + b·y²) − z) / 2, and on the screen X = x / w, Y = y / w.
   [1, 0] is the Panini projection: it corrects only the sides, and vertical lines stay straight. [1, 1] is the stereographic one: it keeps every small shape, but vertical lines bend.
   A phone in portrait has a high frame, so the top and the bottom need a correction too. [1, 0.5] is between the two. */
(function (root) {
  'use strict';
  const PANINI = [1, 0], EYES = [1, 0.5], RAD = Math.PI / 180;
  const depth = (x, y, z, [a, b]) => (Math.sqrt(z * z + a * x * x + b * y * y) - z) / 2;
  // The direction of a screen point. It is the exact inverse of the division above.
  const ray = (X, Y, [a, b]) => [X, Y, (a * X * X + b * Y * Y) / 4 - 1];

  /* The width of the first-person view in degrees: 80° for a phone in portrait, 105° for a wide screen. A wider frame makes the court small and stretches the edges. */
  const TALL = { aspect: 0.75, deg: 80 }, BROAD = { aspect: 1.5, deg: 105 };
  const degrees = aspect => TALL.deg + (BROAD.deg - TALL.deg) * Math.max(0, Math.min(1, (aspect - TALL.aspect) / (BROAD.aspect - TALL.aspect)));
  const half = aspect => 2 * Math.tan(degrees(aspect) * RAD / 4);
  // Half of the view up and to the side, in radians: the camera turns before the ball gets to these edges.
  const reach = aspect => { const x = half(aspect), [, , z] = ray(0, x / aspect, EYES); return { side: degrees(aspect) * RAD / 2, up: Math.atan2(x / aspect, -z) }; };

  /* The step back. Most places to stand are beside the player or behind, and no lens shows them. So the camera goes back while you select a place, and returns to the eyes before the swing:
     from there the arm would be too short for the ball. In real time there is no step back, because the ball arrives too soon. */
  const BACK = { d: 1.8, up: 0.4, glide: 0.6, swing: 0.65, soon: 0.3, worth: 0.44 };      // in seconds of the rally. swing and soon: before the best contact and before the first possible one; worth: a shorter step back is only a disturbance
  // mode: tempo, st: state of the rally, chosen: you selected a place, swung: you started a swing, left: seconds of the rally before the camera must start to return, k: the state of the glide.
  const wants = ({ mode, st, chosen, swung, left, k }) => mode === 'pause' ? st === 'freezeA' : mode === 'slow' && (st === 'ready' || st === 'pre' || st === 'fly') && !chosen && !swung && left > (k ? 0 : BACK.worth);
  // k: the state of the glide from 0 (eyes) to 1 (back). With reduced motion the camera changes its place without a glide.
  const glide = (k, on, dt, calm) => calm ? +on : Math.max(0, Math.min(1, k + (on ? dt : -dt) / BACK.glide));
  const soft = k => k * k * (3 - 2 * k);

  root.Lens = { PANINI, EYES, BACK, depth, ray, degrees, half, reach, wants, glide, soft }; if (typeof module !== 'undefined') module.exports = root.Lens;
})(typeof self !== 'undefined' ? self : globalThis);
