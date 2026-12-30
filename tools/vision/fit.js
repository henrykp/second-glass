// Least squares for the video measurements: Levenberg–Marquardt with a numerical derivative, and the uncertainty of the result.
'use strict';

// Solves the symmetric system A·x = b. Returns null if the data do not determine x.
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    if (!(Math.abs(M[p][i]) > 1e-14)) return null;
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; if (f) for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
  return x;
}

const cost = r => r.reduce((a, v) => a + v * v, 0);

/* residuals(x) gives a list of numbers of a fixed length, each divided by its expected error. step: the step of the derivative for each parameter.
   Returns { x, r, cost, cov }: cov is the covariance of x for errors of size 1. */
function levenberg(residuals, x0, step, opt = {}) {
  const n = x0.length, max = opt.max || 40; let x = [...x0], r = residuals(x), c = cost(r), mu = opt.mu || 1e-3;
  if (!Number.isFinite(c)) return null;
  const normal = () => {
    const J = x.map((v, i) => { const y = [...x]; y[i] = v + step[i]; const a = residuals(y); y[i] = v - step[i]; const b = residuals(y); return a.map((q, k) => (q - b[k]) / (2 * step[i])); });
    return { H: J.map(a => J.map(b => a.reduce((s, q, k) => s + q * b[k], 0))), g: J.map(a => a.reduce((s, q, k) => s + q * r[k], 0)) };
  };
  for (let it = 0; it < max; it++) {
    const N = normal(), H = N.H; let better = false, small = false;
    if (H.some(row => row.some(v => !Number.isFinite(v)))) return null;
    for (let k = 0; k < 10; k++) {
      const d = solve(H.map((row, i) => row.map((v, j) => i === j ? v * (1 + mu) + 1e-12 : v)), N.g.map(v => -v)); if (!d) { mu *= 10; continue; }
      const y = x.map((v, i) => v + d[i]), q = residuals(y), e = cost(q);
      if (e < c) { small = c - e < 1e-7 * (1 + c); x = y; r = q; c = e; mu = Math.max(1e-9, mu / 5); better = true; break; }
      mu *= 6;
    }
    if (!better || small) break;
  }
  const last = normal().H, cov = Array.from({ length: n }, (_, i) => solve(last, Array.from({ length: n }, (_, j) => +(i === j))));
  return { x, r, cost: c, cov: cov.some(v => !v) ? null : cov };
}

module.exports = { solve, levenberg, cost };
