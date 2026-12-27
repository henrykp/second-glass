/* Ball physics. Coordinates: x is across the court (−5…5), z is along it (−10…10), y is up.
   The net is at z = 0, our half is z > 0, "forwards" for the player is −z, "right" is +x.
   The sizes of the court and the ball come from the IPF regulations (2017 edition). */
(function (root) {
  'use strict';
  const COURT = {
    halfW: 5, halfL: 10, service: 6.95, netC: 0.88, netP: 0.92,
    backGlass: 3, backTop: 4,
    side1L: 2, side1H: 3, side2L: 2, side2H: 2, sideTopEnd: 4, sideTopMid: 3,
  };
  const BALL = { r: 0.0328, m: 0.0577 };
  const G = 9.81, DT = 1 / 240;
  const AREA = Math.PI * BALL.r * BALL.r;
  const K = 0.5 * 1.205 * AREA / BALL.m;     // air drag factor
  const CD = 0.55;
  const ALPHA = 0.55;                        // I = α·m·r² for a hollow ball
  // e is the restitution, mu is the friction. The floor is calibrated to the standard of 135–145 cm from a height of 2.54 m.
  // We did not find measurements for glass: the value is an estimate, and it is easy to change here.
  // grip: the share of the slip that a contact removes. At 1 the ball already rolls when it leaves the floor, and after the glass
  // the extra backspin throws it back. Sand and felt slip, so the value is lower on the floor.
  const SURF = {
    floor: { e: 0.765, fade: 0.006, mu: 0.55, grip: 0.75 },
    glass: { e: 0.78, fade: 0.008, mu: 0.22, grip: 1 },
    mesh:  { e: 0.42, fade: 0.0,   mu: 0.6, grip: 1 },
    net:   { e: 0.08, fade: 0.0,   mu: 0.3, grip: 1 },
  };

  const netHeight = x => COURT.netC + (COURT.netP - COURT.netC) * Math.min(1, Math.abs(x) / COURT.halfW);

  function sideSurface(z, y) {
    const d = COURT.halfL - Math.abs(z);     // distance from the back wall
    if (d <= COURT.side1L) return y <= COURT.side1H ? 'glass' : y <= COURT.sideTopEnd ? 'mesh' : null;
    if (d <= COURT.side1L + COURT.side2L) return y <= COURT.side2H ? 'glass' : y <= COURT.sideTopMid ? 'mesh' : null;
    return y <= COURT.sideTopMid ? 'mesh' : null;
  }
  const backSurface = y => y <= COURT.backGlass ? 'glass' : y <= COURT.backTop ? 'mesh' : null;

  // A hit on a plane with the normal n: a normal bounce plus friction, which changes the velocity and the spin.
  function bounce(s, nx, ny, nz, surf) {
    const m = SURF[surf], r = BALL.r;
    const vn = s.vx * nx + s.vy * ny + s.vz * nz;
    const hard = surf === 'floor' || surf === 'glass';
    const e = hard ? Math.max(0.35, m.e - m.fade * Math.max(0, -vn - 6)) : m.e;
    const jn = -(1 + e) * vn;
    // velocity of the contact point: v + ω × (−r·n)
    const rx = -r * nx, ry = -r * ny, rz = -r * nz;
    let sx = s.vx - vn * nx + (s.wy * rz - s.wz * ry);
    let sy = s.vy - vn * ny + (s.wz * rx - s.wx * rz);
    let sz = s.vz - vn * nz + (s.wx * ry - s.wy * rx);
    const sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
    s.vx += jn * nx; s.vy += jn * ny; s.vz += jn * nz;
    if (sl > 1e-6) {
      const jt = Math.min(m.mu * jn, m.grip * sl * ALPHA / (1 + ALPHA));
      const jx = -sx / sl * jt, jy = -sy / sl * jt, jz = -sz / sl * jt;
      s.vx += jx; s.vy += jy; s.vz += jz;
      const k = 1 / (ALPHA * r * r);
      s.wx += (ry * jz - rz * jy) * k;
      s.wy += (rz * jx - rx * jz) * k;
      s.wz += (rx * jy - ry * jx) * k;
    }
  }

  /* The full path from the hit to the second bounce on the floor (or to maxT).
     The contact is found inside the step, so the ball bounces exactly from the surface and loses neither time nor distance.
     events: {t, type: floor|back|side|net|netcord|out, surf, x, y, z, w: spin after the contact,
              n: normal of the surface, v0 and v1: velocity before and after the contact, w0: spin before the contact}
     tmp: the points are in a shared buffer and live until the next call, this is faster for trial hits. */
  let buf = new Float64Array(6 * 1500);
  const s = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };
  function simulate(from, vel, spin, opt) {
    opt = opt || {};
    const maxT = opt.maxT || 5, maxFloor = opt.maxFloor || 2, r = BALL.r, X = COURT.halfW - r, Z = COURT.halfL - r, events = [];
    s.x = from.x; s.y = from.y; s.z = from.z; s.vx = vel.x; s.vy = vel.y; s.vz = vel.z;
    s.wx = spin ? spin.x : 0; s.wy = spin ? spin.y : 0; s.wz = spin ? spin.z : 0;
    let floor = 0, i = 0, n = 0, outside = false, w = Math.sqrt(s.wx * s.wx + s.wy * s.wy + s.wz * s.wz), end = 0;
    const w0 = [s.wx, s.wy, s.wz], push = () => { if (n * 6 + 6 > buf.length) { const b = new Float64Array(buf.length * 2); b.set(buf); buf = b; } const k = n++ * 6; buf[k] = s.x; buf[k + 1] = s.y; buf[k + 2] = s.z; buf[k + 3] = s.vx; buf[k + 4] = s.vy; buf[k + 5] = s.vz; };
    let v0 = null, w0i = null;
    const ev = (t, type, surf, n) => { w = Math.sqrt(s.wx * s.wx + s.wy * s.wy + s.wz * s.wz); events.push({ t, type, surf, x: s.x, y: s.y, z: s.z, w: [s.wx, s.wy, s.wz], n, v0, v1: [s.vx, s.vy, s.vz], w0: w0i }); };
    push();
    while (i * DT < maxT) {
      let h = DT, done = false;
      for (let k = 0; k < 6 && h > 1e-9; k++) {
        const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz), c = K * CD * v;
        let ax = -c * s.vx, ay = -G - c * s.vy, az = -c * s.vz;
        if (w > 1 && v > 0.5) {              // Magnus effect
          const f = K * v / w / (2 + v / (w * r));
          ax += f * (s.wy * s.vz - s.wz * s.vy); ay += f * (s.wz * s.vx - s.wx * s.vz); az += f * (s.wx * s.vy - s.wy * s.vx);
        }
        const hh = h * h / 2, x = s.x + s.vx * h + ax * hh, y = s.y + s.vy * h + ay * hh, z = s.z + s.vz * h + az * hh, vx = s.vx + ax * h, vy = s.vy + ay * h, vz = s.vz + az * h;
        // which surface is first on the way
        let f = 1, hit = 0;
        if (y < r && vy < 0) { f = s.y > y ? Math.max(0, (s.y - r) / (s.y - y)) : 0; hit = 1; }
        if (!outside) {
          if ((x > X && vx > 0) || (x < -X && vx < 0)) { const g = Math.max(0, (X - Math.abs(s.x)) / (Math.abs(x) - Math.abs(s.x) || 1)); if (g < f) { f = g; hit = 2; } }
          if ((z > Z && vz > 0) || (z < -Z && vz < 0)) { const g = Math.max(0, (Z - Math.abs(s.z)) / (Math.abs(z) - Math.abs(s.z) || 1)); if (g < f) { f = g; hit = 3; } }
          if ((s.z > 0) !== (z > 0)) { const g = s.z / (s.z - z), gx = s.x + (x - s.x) * g; if (g < f && Math.abs(gx) <= COURT.halfW && s.y + (y - s.y) * g < netHeight(gx) + r) { f = g; hit = 4; } }
        }
        const side = Math.sign(s.z) || 1;
        s.x += (x - s.x) * f; s.y += (y - s.y) * f; s.z += (z - s.z) * f; s.vx += (vx - s.vx) * f; s.vy += (vy - s.vy) * f; s.vz += (vz - s.vz) * f;
        const t = i * DT + (DT - h) + h * f; h *= 1 - f;
        if (!hit) break;
        v0 = [s.vx, s.vy, s.vz]; w0i = [s.wx, s.wy, s.wz];
        if (hit === 1) { s.y = r; bounce(s, 0, 1, 0, 'floor'); ev(t, 'floor', 'floor', [0, 1, 0]); if (++floor >= maxFloor) { done = true; end = t; break; } }
        else if (hit === 2 || hit === 3) {
          const sf = hit === 2 ? sideSurface(s.z, s.y) : backSurface(s.y), g = Math.sign(hit === 2 ? s.x : s.z);
          if (sf) { if (hit === 2) { s.x = g * X; bounce(s, -g, 0, 0, sf); } else { s.z = g * Z; bounce(s, 0, 0, -g, sf); } } else outside = true;
          ev(t, sf ? hit === 2 ? 'side' : 'back' : 'out', sf, hit === 2 ? [-g, 0, 0] : [0, 0, -g]);
        } else if (s.y < netHeight(s.x) - r * 0.4) { s.z = side * (r + 0.01); bounce(s, 0, 0, side, 'net'); s.vx *= 0.3; s.vy *= 0.3; ev(t, 'net', 'net', [0, 0, side]); }
        else { s.z = -side * 1e-6; s.vz *= 0.55; s.vx *= 0.7; s.vy = Math.abs(s.vy) * 0.25 + 0.9; ev(t, 'netcord', 'net', [0, 1, 0]); }   // touched the cable: loses speed and jumps up
      }
      i++; push(); if (done) break;
    }
    return { pts: opt.tmp ? buf : buf.slice(0, n * 6), events, dt: DT, dur: end || (n - 1) * DT, n, w: w0 };
  }

  function at(tr, t, out) {
    out = out || {};
    const f = Math.max(0, Math.min(tr.n - 1, t / tr.dt)), i = Math.min(tr.n - 2, Math.floor(f)), k = Math.max(0, f - i);
    const a = Math.max(0, i) * 6, b = Math.min(tr.n - 1, i + 1) * 6, p = tr.pts;
    out.x = p[a] + (p[b] - p[a]) * k; out.y = p[a + 1] + (p[b + 1] - p[a + 1]) * k; out.z = p[a + 2] + (p[b + 2] - p[a + 2]) * k;
    out.vx = p[a + 3]; out.vy = p[a + 4]; out.vz = p[a + 5];
    return out;
  }

  // Flight without walls and net: where the ball is after the time T and how high it passed above the net.
  function free(from, v, spin, T) {
    let x = from.x, y = from.y, z = from.z, vx = v.x, vy = v.y, vz = v.z, netY = null;
    const w = spin ? Math.hypot(spin.x, spin.y, spin.z) : 0, n = Math.max(1, Math.round(T / (DT * 2))), h = T / n;
    for (let i = 0; i < n; i++) {
      const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
      let ax = -K * CD * sp * vx, ay = -G - K * CD * sp * vy, az = -K * CD * sp * vz;
      if (w > 1 && sp > 0.5) {
        const f = K / (2 + sp / (w * BALL.r)) * sp / w;
        ax += f * (spin.y * vz - spin.z * vy); ay += f * (spin.z * vx - spin.x * vz); az += f * (spin.x * vy - spin.y * vx);
      }
      const pz = z, py = y;
      x += vx * h + ax * h * h / 2; y += vy * h + ay * h * h / 2; z += vz * h + az * h * h / 2;
      vx += ax * h; vy += ay * h; vz += az * h;
      if ((pz > 0) !== (z > 0)) netY = py + (y - py) * (pz / (pz - z));
    }
    return { x, y, z, netY };
  }

  // The initial velocity at which the ball first touches the floor at the point target after T seconds.
  function aimTime(from, target, T, spin) {
    const ty = target.y === undefined ? BALL.r : target.y;
    const v = { x: (target.x - from.x) / T, y: (ty - from.y) / T + G * T / 2, z: (target.z - from.z) / T };
    let f;
    for (let i = 0; i < 7; i++) {
      f = free(from, v, spin, T);
      const ex = target.x - f.x, ey = ty - f.y, ez = target.z - f.z; v.x += ex / T; v.y += ey / T; v.z += ez / T;
      if (ex * ex + ey * ey + ez * ez < 1e-10) break;       // already more precise than a hundredth of a millimetre
    }
    return { v, T, netY: f.netY, speed: Math.hypot(v.x, v.y, v.z) };
  }

  // The fastest hit to target that passes above the net with the margin clear and is not faster than maxSpeed.
  function aimClear(from, target, clear, maxSpeed, spin) {
    let lo = 0.18, hi = 3.2;
    const ok = T => {
      const a = aimTime(from, target, T, spin);
      const f = from.z / (from.z - target.z), nx = from.x + (target.x - from.x) * f;
      return (a.netY === null || a.netY >= netHeight(nx) + clear) && a.speed <= maxSpeed;
    };
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
    return aimTime(from, target, hi, spin);
  }

  // Spin around the horizontal axis across the flight: >0 is topspin, <0 is slice, rev/s.
  function spinFor(from, target, rps) {
    const dx = target.x - from.x, dz = target.z - from.z, l = Math.hypot(dx, dz) || 1, w = rps * 2 * Math.PI;
    return { x: dz / l * w, y: 0, z: -dx / l * w };
  }

  const api = { COURT, BALL, SURF, DT, netHeight, sideSurface, backSurface, simulate, at, aimTime, aimClear, spinFor };
  root.Physics = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
