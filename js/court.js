/* The detailed court for physical light: profiles with rounded edges, glass fixings, post bases, a net with its tape and cable.
   Dimensions follow the FIP rules: court 10 × 20 m, glass 3 and 2 m, wire 3 mm with a 5 cm mesh, net 0.88 m in the centre and 0.92 m at the posts, tape 5.5 cm.
   The simple court (scene.js) stays for the "Basic" level. This file has only shapes; the materials of the wire, glass and net are in gfx-court.js. */
(function (root) {
  'use strict';
  const T = root.THREE, { netHeight } = root.Physics, PI = Math.PI;
  const K = { off: 0.055, cell: 0.05, wire: 0.003, net: 0.042, cord: 0.0026, tape: 0.055, end: 4.95 };
  const STEEL = '#26313b', INOX = '#b9bec2', RUBBER = '#14181c', CONCRETE = '#dcd6c9';

  const buffer = (P, N, U, I) => { const g = new T.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), n)); f('position', P, 3); f('normal', N, 3); f('uv', U, 2); g.setIndex(I); return g; };
  // A rectangular tube along y with rounded edges. It has a cross row every 0.4 m: the panorama bends straight lines at the vertices.
  function tube(w, d, h, r) {
    const P = [], N = [], U = [], I = [], ring = []; r = Math.min(r || 0.006, w / 2, d / 2); for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k < 3; k++) { const a = (a0 + k / 2) * PI / 2; ring.push([sx * (w / 2 - r) + Math.cos(a) * r, sz * (d / 2 - r) + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); } ring.push(ring[0]);
    const rows = Math.max(1, Math.ceil(h / 0.4)), m = ring.length; let len = 0; const u = ring.map((q, i) => i ? len += Math.hypot(q[0] - ring[i - 1][0], q[1] - ring[i - 1][1]) : 0);
    for (let j = 0; j <= rows; j++) ring.forEach((q, i) => { P.push(q[0], (j / rows - 0.5) * h, q[1]); N.push(q[2], 0, q[3]); U.push(u[i], j / rows * h); }); for (let j = 0; j < rows; j++) for (let i = 1; i < m; i++) { const a = j * m + i - 1; I.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
    for (const s of [1, -1]) { const b = P.length / 3; ring.forEach(q => { P.push(q[0], s * h / 2, q[1]); N.push(0, s, 0); U.push(q[0], q[1]); }); for (let i = 1; i < m - 2; i++) if (s > 0) I.push(b, b + i + 1, b + i); else I.push(b, b + i, b + i + 1); }
    return buffer(P, N, U, I);
  }
  const cells = l => Math.max(1, Math.ceil(l / 0.4)), plane = (w, h) => new T.PlaneGeometry(w, h, cells(w), cells(h));
  const at = (x, y, z, r) => { const m = new T.Matrix4(); if (r) m.makeRotationFromEuler(new T.Euler(...r)); return m.setPosition(x, y, z); };

  /* add(part, color, matrix, is it in front) puts a part into the static geometry. Returns the wire sheets: side and far ones (wire), and those behind the player (front). */
  function build(add, Bake) {
    const o = K.off, wires = { wire: new Bake(), front: new Bake() };
    /* A wall: its length is along a, out points outwards. p(a, y, out) is a point in the world, turn rotates a part whose x runs along the wall and whose z points out. */
    const walls = []; for (const s of [-1, 1]) { walls.push({ p: (a, y, k) => [a, y, s * (10 + k)], turn: [0, s > 0 ? 0 : PI, 0], front: s > 0, end: s }); walls.push({ p: (a, y, k) => [s * (5 + k), y, a], turn: [0, s * PI / 2, 0], front: false, side: s }); }
    for (const w of walls) {
      const put = (g, c, a, y, k, front) => add(g, c, at(...w.p(a, y, k), w.turn), front === undefined ? w.front : front), back = w.end !== undefined, near = a => back ? w.front : a > 9.9;
      const post = (a, h, shift) => {
        const x = a + (shift || 0); put(tube(0.07, 0.07, h, 0.007), STEEL, x, h / 2, o, near(a)); put(tube(0.15, 0.17, 0.01, 0.004), STEEL, x, 0.004, o + 0.045, near(a));
        for (const [i, j] of [[-1, 0.045], [1, 0.045], [-1, 0.105], [1, 0.105]]) put(new T.CylinderGeometry(0.009, 0.009, 0.012, 6), INOX, x + i * 0.055, 0.014, o + j, near(a));
      };
      const rail = (a, b, y, t, k) => add(tube(t || 0.05, t || 0.05, Math.abs(b - a), 0.006), STEEL, at(...w.p((a + b) / 2, y, k === undefined ? o : k), back ? [0, 0, PI / 2] : [PI / 2, 0, 0]), w.front);
      const mesh = (a, b, y0, y1) => { const g = plane(b - a, y1 - y0), uv = g.attributes.uv, m = at(...w.p((a + b) / 2, (y0 + y1) / 2, 0.004), back ? null : [0, PI / 2, 0]), q = new T.Vector3(); for (let i = 0; i < uv.count; i++) { q.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m); uv.setXY(i, back ? q.x : q.z, q.y); } wires[w.front ? 'front' : 'wire'].add(g, '#fff', { m, uv: true }); };
      // A joint between glass panels: a rubber gasket on the post, a steel bracket behind the glass, and flush screws on both sides of the joint.
      const joint = (a, h, sides) => { put(new T.BoxGeometry(0.05, h, 0.007, 1, cells(h), 1), RUBBER, a, h / 2, 0.0165); for (const y of h > 2.5 ? [0.22, 1.05, 1.95, 2.78] : [0.22, 1, 1.78]) { put(tube(sides.length > 1 ? 0.17 : 0.1, 0.05, 0.005, 0.002).rotateX(PI / 2), STEEL, a + (sides.length > 1 ? 0 : sides[0] * 0.05), y, 0.0155); for (const e of sides) { put(new T.CylinderGeometry(0.0165, 0.0165, 0.003, 20).rotateX(PI / 2), INOX, a + e * 0.064, y, -0.0008); put(new T.CylinderGeometry(0.006, 0.006, 0.0036, 6).rotateX(PI / 2), RUBBER, a + e * 0.064, y, -0.0012); put(new T.CylinderGeometry(0.012, 0.012, 0.012, 6).rotateX(PI / 2), INOX, a + e * 0.064, y, 0.024); } } };
      const clip = (a, y0, y1) => { for (let y = y0 + 0.15; y < y1; y += 0.4) put(new T.BoxGeometry(0.034, 0.014, 0.016), STEEL, a, y, 0.006, near(a)); };
      if (back) {
        for (let i = 0; i <= 5; i++) { const a = -5 + i * 2; post(a, 4, i === 0 ? -o : i === 5 ? o : 0); joint(a, 3, i === 0 ? [1] : i === 5 ? [-1] : [-1, 1]); clip(a, 3, 4); }
        mesh(-5, 5, 3, 4); rail(-5, 5, 3.985); rail(-5, 5, 3.02, 0.045); rail(-5, 5, 0.02, 0.035, 0.034);
      } else for (const e of [-1, 1]) {
        for (const [d, h] of [[2, 4], [4, 3], [6, 3], [8, 3], [9.1, 3]]) { post(e * (10 - d), h); clip(e * (10 - d), d < 3 ? 3 : d < 5 ? 2 : 0, h); if (d === 6 || d === 8) clip(e * (10 - d), 0, h); }
        joint(e * 10, 3, [-e]); joint(e * 8, 3, [e]); joint(e * 8, 2, [-e]); joint(e * 6, 2, [e]);
        const span = (d0, d1, y0, y1) => mesh(Math.min(e * (10 - d0), e * (10 - d1)), Math.max(e * (10 - d0), e * (10 - d1)), y0, y1); span(0, 2, 3, 4); span(2, 4, 2, 3); span(4, 6, 0, 3); span(6, 8, 0, 3); span(8, 9.1, 0, 3);
        rail(e * 10, e * 8, 3.985); rail(e * 10, e * 8, 3.02, 0.045); rail(e * 8, e * 6, 2.02, 0.045); rail(e * 8, e * 0.9, 2.985); rail(e * 10, e * 6, 0.02, 0.035, 0.034); rail(e * 6, e * 0.9, 0.03, 0.04); if (e > 0) rail(-0.9, 0.9, 2.985);
      }
    }
    for (const e of [-1, 1]) { add(new T.BoxGeometry(10.7, 0.1, 0.35, 27, 1, 1), CONCRETE, at(0, -0.052, e * 10.165)); add(new T.BoxGeometry(0.35, 0.1, 20, 1, 1, 50), CONCRETE, at(e * 5.165, -0.052, 0)); }
    /* Net posts: a round tube with a cap, a bolted flange, a tension winch and a cable. */
    for (const s of [-1, 1]) {
      const x = s * (K.end + 0.04); add(new T.CylinderGeometry(0.038, 0.038, 0.97, 24, 3), STEEL, at(x, 0.485, 0)); add(new T.SphereGeometry(0.038, 24, 6, 0, 2 * PI, 0, PI / 2), STEEL, at(x, 0.97, 0)); add(new T.CylinderGeometry(0.075, 0.075, 0.01, 28), STEEL, at(x, 0.005, 0)); for (let i = 0; i < 4; i++) add(new T.CylinderGeometry(0.008, 0.008, 0.012, 6), INOX, at(x + Math.cos((i + 0.5) * PI / 2) * 0.057, 0.015, Math.sin((i + 0.5) * PI / 2) * 0.057));
      if (s > 0) { add(tube(0.05, 0.05, 0.09, 0.006), STEEL, at(x, 0.72, 0.05)); add(new T.CylinderGeometry(0.016, 0.016, 0.03, 16).rotateX(PI / 2), INOX, at(x, 0.735, 0.085)); add(new T.CylinderGeometry(0.0035, 0.0035, 0.2, 8), INOX, at(x, 0.85, 0.047)); }
    }
    return wires;
  }

  /* The net: the mesh is slightly wavy and lies on the grass at the bottom. uv is in metres. Tapes: the top one wraps the cable, the edge and centre ones are vertical. */
  const wave = (x, y) => (Math.sin(x * 2.1 + 0.7) * 0.6 + Math.sin(x * 5.3 + y * 4) * 0.4) * 0.011 * Math.sin(PI * Math.min(1, Math.max(0, y / 0.86))) - 0.004 * Math.cos(x * 9);
  function net() {
    const g = new T.PlaneGeometry(1, 1, 100, 8), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 2 * K.end, y = (p.getY(i) + 0.5) * (netHeight(x) - 0.02) + 0.004; p.setXYZ(i, x, y, wave(x, y)); uv.setXY(i, x, y); } g.computeVertexNormals(); return g;
  }
  function tapes() {
    const P = [], N = [], U = [], I = [];
    // A strip through the points f(t, j): j runs across the profile.
    const strip = (n, prof, f) => { const b = P.length / 3, m = prof.length; for (let i = 0; i <= n; i++) prof.forEach(q => { const { p, n: k, u } = f(i / n, q); P.push(...p); N.push(...k); U.push(...u); }); for (let i = 0; i < n; i++) for (let j = 1; j < m; j++) { const a = b + i * m + j - 1; I.push(a, a + 1, a + m, a + m, a + 1, a + m + 1); } };
    const R = 0.0075, h = K.tape, prof = [[-0.0045, h, -1, 0], [-0.0055, h * 0.62, -1, 0], [-R, 0.012, -1, 0.1]]; for (let k = 0; k <= 6; k++) { const a = PI * (1 - k / 6); prof.push([Math.cos(a) * R, R - Math.sin(a) * R, Math.cos(a), Math.sin(a)]); } prof.push([R, 0.012, 1, 0.1], [0.0055, h * 0.62, 1, 0], [0.0045, h, 1, 0]);
    strip(100, prof, (t, [z, d, nz, ny]) => { const x = (t - 0.5) * 2 * K.end, y = netHeight(x); return { p: [x, y - d, z + wave(x, y - d) * Math.min(1, d / h) * 0.6], n: [0, ny, nz], u: [x, d] }; });
    const flat = [[-0.5, 0], [0.5, 1]], band = (x, w, z, s, top) => strip(6, s > 0 ? flat : flat.slice().reverse(), (t, [k, v]) => ({ p: [x + k * w, 0.006 + t * (top - 0.006), z * s + wave(x + k * w, t * 0.86)], n: [0, 0, s], u: [t * top, v * h] }));
    for (const s of [-1, 1]) { for (const e of [-1, 1]) band(e * (K.end - 0.024), 0.048, 0.004, s, netHeight(K.end) - 0.03); band(0, 0.05, 0.0065, s, netHeight(0) - 0.004); }
    return buffer(P, N, U, I);
  }
  root.CourtKit = { K, build, net, tapes, tube };
})(self);
