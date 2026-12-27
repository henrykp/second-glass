/* The surroundings of the court for physical light: what the houses and yards are made of and where things stand.
   Only shapes are here: lists of triangles by material, places of plants and lamps. The photos and shaders are in gfx-land.js.
   Metres, the court is in the middle: the net is along x, the player looks at −z. */
(function (root) {
  'use strict';
  const T = root.THREE, PI = Math.PI, V = (x, y, z) => new T.Vector3(x, y, z), at = (x, y, z, ry, rx, rz) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), V(1, 1, 1));
  // How many metres the photo of a material covers: width and height.
  const SIZE = { grit: [2.2, 2.2], slabs: [1.8, 1.8], stone: [2.4, 2.4], lawn: [1.7, 1.7], meadow: [2.6, 2.6], sand: [2.6, 2.6], plaster: [2.4, 1.2], clay: [2.1, 2.1], slate: [2, 2], planks: [2, 2], siding: [1.7, 1.7], thatch: [1.6, 1.6], brick: [9.6, 9.6], office: [9.6, 9.6], paint: [1, 1], pane: [1, 1] };

  /* Lists of triangles by material. */
  class Parts {
    constructor() { this.m = {}; this.lamps = []; this.glow = []; this.plants = []; this.props = []; this.shade = []; this.set = {}; this.sd = 7; }
    rnd(a, b) { this.sd = this.sd * 16807 % 2147483647; return a + (b - a) * (this.sd / 2147483647); }
    of(k) { return this.m[k] = this.m[k] || { p: [], n: [], u: [], c: [], i: [] }; }
    /* A quad a-b-c-d counterclockwise as seen from outside; ab is the bottom. The pattern lies along ab. The lantern light needs a fine mesh: it is calculated at the vertices. */
    patch(k, a, b, c, d, o) {
      o = o || {}; const g = this.of(k), S = SIZE[k], X = b.clone().sub(a), w = X.length(), up = d.clone().sub(a).add(c).sub(b), n = X.clone().cross(up).normalize(); X.normalize(); const Y = n.clone().cross(X), cell = o.cell || 1.4, nx = Math.max(1, Math.ceil(w / cell)), ny = Math.max(1, Math.ceil(Math.max(a.distanceTo(d), b.distanceTo(c)) / cell)), base = g.p.length / 3, q = V(), e = V(), t = new T.Color(o.tint || '#fff'), off = o.uv || [0, 0];
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { q.lerpVectors(a, b, i / nx); e.lerpVectors(d, c, i / nx); q.lerp(e, j / ny); g.p.push(q.x, q.y, q.z); g.n.push(n.x, n.y, n.z); e.copy(q).sub(a); g.u.push(o.raw ? o.raw[0] + (o.raw[2] - o.raw[0]) * i / nx : (e.dot(X) + off[0]) / S[0], o.raw ? o.raw[1] + (o.raw[3] - o.raw[1]) * j / ny : (e.dot(Y) + off[1]) / S[1]); const s = o.ao ? o.ao(q, j / ny) : 1; if (o.data) g.c.push(...o.data); else g.c.push(t.r * s, t.g * s, t.b * s); }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const s = base + j * (nx + 1) + i; g.i.push(s, s + 1, s + nx + 2, s, s + nx + 2, s + nx + 1); }
    }
    // A box with its centre in M. skip: which faces are not necessary: 'b' bottom, 't' top, 'k' back.
    box(k, M, w, h, d, o) {
      o = o || {}; const s = o.skip || '', p = (x, y, z) => V(x * w / 2, y * h / 2, z * d / 2).applyMatrix4(M), f = (...q) => this.patch(k, ...q.map(v => p(...v)), o);
      f([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]); if (!s.includes('k')) f([1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]); f([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]); f([-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]);
      if (!s.includes('t')) f([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]); if (!s.includes('b')) f([-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]);
    }
    // A ready smooth three.js shape. uv: multipliers of the pattern.
    solid(k, geo, M, tint, uv) {
      const g = this.of(k), base = g.p.length / 3, p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv, q = V(), m = new T.Matrix3().getNormalMatrix(M), c = new T.Color(tint || '#fff'), s = uv || [1, 1];
      for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).applyMatrix4(M); g.p.push(q.x, q.y, q.z); q.fromBufferAttribute(n, i).applyMatrix3(m).normalize(); if (q.lengthSq() < 0.5) q.set(0, 1, 0); g.n.push(q.x, q.y, q.z); g.u.push(u.getX(i) * s[0], u.getY(i) * s[1]); g.c.push(c.r, c.g, c.b); } for (const i of geo.index.array) g.i.push(i + base); geo.dispose();
    }
    tube(k, x, y0, y1, z, r0, r1, tint) { this.solid(k, new T.CylinderGeometry(r1 === undefined ? r0 : r1, r0, y1 - y0, 14, 1), at(x, (y0 + y1) / 2, z), tint); }
    lamp(x, y, z, r) { this.lamps.push([x, y, z]); this.glow.push([x, y, z, r || 0.07]); }
    // A plant: type, picture number, place, height, is it mirrored left to right.
    // Random planting does not go into a house or onto a neighbour court.
    plant(kind, i, x, z, h, y) { if (!y && this.taken(x, z)) return; this.plants.push({ kind, i, x, y: y || 0, z, h, flip: this.rnd(0, 1) > 0.5, tint: this.rnd(0.86, 1.1), warm: this.rnd(-0.05, 0.05) }); }
    taken(x, z) { const q = V(); return this.set.courts && this.set.courts.some(c => Math.abs(x - c) < 5.6 && Math.abs(z) < 10.6) || this.shade.some(s => { if (!s.M || s.w < 5) return false; q.set(x, 0, z).applyMatrix4(s.M.clone().invert()); return Math.abs(q.x) < s.w / 2 && Math.abs(q.z) < s.d / 2; }); }
    prop(kind, x, z, ry, s, y) { this.props.push({ kind, x, y: y || 0, z, ry: ry || 0, s: s || 1 }); }
  }

  /* ---------- House ---------- */
  // A wall with real openings: the windows and doors have reveals, frames, sills and shutters. cols: openings by column: { x, w, holes: [{ y, h, kind }] }.
  function wall(P, M, w, h, cols, o) {
    const p = (x, y, z) => V(x, y, z || 0).applyMatrix4(M), ao = (q, v) => (0.72 + 0.28 * Math.min(1, v * h / 0.7)) * (0.8 + 0.2 * Math.min(1, (1 - v) * h / 0.6)), rect = (k, x0, y0, x1, y1, q) => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) P.patch(k, p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1), { tint: o.wall, uv: [x0, y0], ao: v => ao(v, (v.y - M.elements[13]) / h), ...q }); };
    let x = 0; const R = 0.17, W = o.skin || 'plaster';
    for (const c of cols) {
      rect(W, x, 0, c.x, h); let y = 0; for (const q of c.holes) {
        rect(W, c.x, y, c.x + c.w, q.y); const x0 = c.x, x1 = c.x + c.w, y0 = q.y, y1 = q.y + q.h; y = y1; const side = (a, b, c2, d) => P.patch(W, a, b, c2, d, { tint: o.wall, ao: () => 0.72 });
        side(p(x0, y0), p(x0, y0, -R), p(x0, y1, -R), p(x0, y1)); side(p(x1, y0, -R), p(x1, y0), p(x1, y1), p(x1, y1, -R)); side(p(x0, y1, -R), p(x1, y1, -R), p(x1, y1), p(x0, y1)); side(p(x0, y0), p(x1, y0), p(x1, y0, -R), p(x0, y0, -R));
        const bar = (k, a, b, z, bw, bh, bd, tint) => P.box(k, M.clone().multiply(at(a, b, z)), bw, bh, bd, { tint, skip: 'k', cell: 9 }), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, F = o.frame || '#e9e6df';
        if (q.kind === 'door') { P.patch('planks', p(x0, y0, -R + 0.03), p(x1, y0, -R + 0.03), p(x1, y1, -R + 0.03), p(x0, y1, -R + 0.03), { tint: o.wood, uv: [x0, 0] }); bar('paint', x0 + 0.12, y0 + 1.02, -R + 0.07, 0.03, 0.14, 0.05, '#7d7f80'); bar(o.sill || 'stone', cx, y0 + 0.02, 0.18, c.w + 0.3, 0.1, 0.5, '#cfc8ba'); }
        else {
          P.patch('pane', p(x0, y0, -R + 0.02), p(x1, y0, -R + 0.02), p(x1, y1, -R + 0.02), p(x0, y1, -R + 0.02), { raw: [-c.w / 2, 0, c.w / 2, q.h], data: [c.w / 8, q.h / 8, P.rnd(0, 1)], cell: 99 });
          for (const s of [-1, 1]) bar('paint', cx + s * (c.w / 2 - 0.03), cy, -R + 0.05, 0.06, q.h, 0.06, F); bar('paint', cx, y1 - 0.03, -R + 0.05, c.w, 0.06, 0.06, F); bar('paint', cx, y0 + 0.04, -R + 0.05, c.w, 0.08, 0.06, F); if (c.w > 0.9) bar('paint', cx, cy, -R + 0.05, 0.05, q.h, 0.05, F);
          if (q.kind !== 'glass') bar(o.sill || 'stone', cx, y0 - 0.03, 0.04, c.w + 0.2, 0.06, 0.16, '#d8d1c2');
          if (o.shut && q.kind !== 'glass') for (const s of [-1, 1]) { const a = cx + s * (c.w / 2 + c.w * 0.24 + 0.02); bar('planks', a, cy, 0.03, c.w * 0.46, q.h + 0.06, 0.045, o.shut); for (const v of [0.18, 0.82]) bar('planks', a, y0 + q.h * v, 0.06, c.w * 0.46, 0.09, 0.03, o.shut); }
        }
      } rect(W, c.x, y, c.x + c.w, h); x = c.x + c.w;
    } rect(W, x, 0, w, h);
  }
  // Openings evenly along the wall.
  function holes(w, floors, o) { const n = Math.max(1, Math.floor(w / (o.step || 2.7))), s = w / n, L = []; for (let i = 0; i < n; i++) { const door = o.doors && i % 3 === 1, W = door ? 1.05 : o.win || 1.15, H = []; for (let f = 0; f < floors; f++) H.push(door && !f ? { y: 0.12, h: 2.15, kind: 'door' } : { y: 0.95 + f * 2.85, h: 1.3, kind: 'win' }); L.push({ x: s * (i + 0.5) - W / 2, w: W, holes: H }); } return L; }
  /* A house with a hip (clay) or gable (gable) roof. front looks at +z of its own system. */
  function house(P, x, z, w, d, h, ry, o) {
    o = { wall: '#f4efe6', wood: '#8d6a4c', roof: 'clay', pitch: 0.4, over: 0.5, ...o }; const M = at(x, 0, z, ry), f = h > 5 ? 2 : 1, side = (px, pz, r, len, q) => wall(P, M.clone().multiply(at(px, 0, pz, r)), len, h, q, o), p = (a, b, c) => V(a, b, c).applyMatrix4(M);
    side(-w / 2, d / 2, 0, w, o.front || holes(w, f, { doors: true, ...o })); side(w / 2, d / 2, PI / 2, d, holes(d, f, o)); side(w / 2, -d / 2, PI, w, holes(w, f, o)); side(-w / 2, -d / 2, -PI / 2, d, holes(d, f, o));
    for (const [a, b, r, l] of [[0, d / 2, 0, w], [w / 2, 0, PI / 2, d], [0, -d / 2, PI, w], [-w / 2, 0, -PI / 2, d]]) if (o.base) P.box(o.base, M.clone().multiply(at(a, 0.2, b, r)), l + 0.06, 0.4, 0.06, { skip: 'bk', tint: o.baseTint });
    const O = o.over, W = w / 2 + O, D = d / 2 + O, y = h - 0.02, rise = D * o.pitch, R = o.roof, t = o.tile, up = y + rise, cap = (a, b) => { const A = p(...a), B = p(...b), L = A.distanceTo(B), m = new T.Matrix4().compose(A.clone().lerp(B, 0.5), new T.Quaternion().setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize()), V(1, 1, 1)); P.solid(R, new T.CylinderGeometry(0.1, 0.1, L, 10, 1), m, t, [0.3, L / 2]); };
    P.patch('planks', p(-W, y - 0.02, -D), p(W, y - 0.02, -D), p(W, y - 0.02, D), p(-W, y - 0.02, D), { tint: o.eave || '#b9a58c', ao: () => 0.6 });      // soffit of the eaves
    for (const [a, b, r, l] of [[0, D, 0, 2 * W], [W, 0, PI / 2, 2 * D], [0, -D, PI, 2 * W], [-W, 0, -PI / 2, 2 * D]]) if (!o.gable || !(r === PI / 2 || r === -PI / 2)) { P.box('planks', M.clone().multiply(at(a, y + 0.05, b, r)), l, 0.16, 0.04, { tint: o.eave || '#b9a58c', skip: 'k' }); P.solid('paint', new T.CylinderGeometry(0.06, 0.06, l, 8, 1), M.clone().multiply(at(a, y + 0.1, b, r)).multiply(at(0, 0, 0.07, 0, 0, PI / 2)), '#8a8b89'); }
    const Y = y + 0.12; if (o.gable) {
      P.patch(R, p(-W, Y, D), p(W, Y, D), p(W, up, 0), p(-W, up, 0), { tint: t }); P.patch(R, p(W, Y, -D), p(-W, Y, -D), p(-W, up, 0), p(W, up, 0), { tint: t }); cap([-W, up, 0], [W, up, 0]);
      for (const s of [-1, 1]) { P.patch(o.gable, p(s * w / 2, h - 0.05, s * d / 2), p(s * w / 2, h - 0.05, -s * d / 2), p(s * w / 2, h + rise * 0.86, 0), p(s * w / 2, h + rise * 0.86, 0), { tint: o.gableTint || o.wall }); for (const e of [-1, 1]) { const A = p(s * W, Y, e * D), B = p(s * W, up, 0), L = A.distanceTo(B); P.box('planks', new T.Matrix4().compose(A.clone().lerp(B, 0.5), new T.Quaternion().setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize()), V(1, 1, 1)), 0.06, L, 0.2, { tint: o.eave || '#b9a58c' }); } }
    } else {
      const r = Math.max(0.05, W - D); P.patch(R, p(-W, Y, D), p(W, Y, D), p(r, up, 0), p(-r, up, 0), { tint: t }); P.patch(R, p(W, Y, -D), p(-W, Y, -D), p(-r, up, 0), p(r, up, 0), { tint: t }); P.patch(R, p(W, Y, D), p(W, Y, -D), p(r, up, 0), p(r, up, 0), { tint: t }); P.patch(R, p(-W, Y, -D), p(-W, Y, D), p(-r, up, 0), p(-r, up, 0), { tint: t });
      cap([-r, up, 0], [r, up, 0]); for (const s of [-1, 1]) for (const e of [-1, 1]) cap([s * W, Y, e * D], [s * r, up, 0]);
    }
    if (o.chimney) { P.box(o.skin || 'plaster', M.clone().multiply(at(w * 0.22, up + 0.1, -d * 0.12)), 0.7, 1.5, 0.55, { tint: o.wall }); P.box('stone', M.clone().multiply(at(w * 0.22, up + 0.9, -d * 0.12)), 0.85, 0.1, 0.7, { tint: '#cfc6b6' }); }
    if (!o.dark) for (let i = 0; i < Math.max(1, Math.round(w / 7)); i++) { const q = p(-w / 2 + w * (i + 0.5) / Math.max(1, Math.round(w / 7)), 2.65, d / 2 + 0.16); P.box('paint', M.clone().multiply(at(-w / 2 + w * (i + 0.5) / Math.max(1, Math.round(w / 7)), 2.72, d / 2 + 0.08)), 0.12, 0.2, 0.16, { tint: '#30343a', cell: 9 }); P.lamp(q.x, q.y, q.z, 0.05); }
    P.shade.push({ M, w: w + 2 * O, d: 2 * D, h, top: up });
  }
  // A canopy on posts: the club terrace, the bar at the sea.
  function porch(P, x, z, w, d, h, ry, o) { const M = at(x, 0, z, ry), n = Math.max(2, Math.round(w / 3.2)); for (let i = 0; i <= n; i++) for (const s of o.both ? [-1, 1] : [1]) { const a = -w / 2 + 0.15 + (w - 0.3) * i / n; P.box('planks', M.clone().multiply(at(a, h / 2, s * (d / 2 - 0.15))), 0.16, h, 0.16, { tint: o.wood }); } for (const s of [-1, 1]) P.box('planks', M.clone().multiply(at(0, h + 0.08, s * (d / 2 - 0.15))), w + 0.4, 0.2, 0.12, { tint: o.wood }); for (let i = 0, k = Math.round(w / 0.45); i <= k; i++) P.box('planks', M.clone().multiply(at(-w / 2 + w * i / k, h + 0.25, 0)), 0.07, 0.14, d + 0.5, { tint: o.wood, cell: 3 }); P.shade.push({ M, w, d, h: h * 0.9, top: h + 0.3, soft: 0.45 }); }
  // A parasol: a dome of eight wedges, the fabric sags slightly between the ribs.
  function parasol(P, x, z, y, k, tint, r) {
    const H = 2.35; P.tube(k === 'thatch' ? 'planks' : 'paint', x, y, y + H + 0.3, z, 0.035, 0.03, k === 'thatch' ? '#b99a74' : '#d9d6cf'); const n = 24, m = 5, g = new T.BufferGeometry(), p = [], u = [], ix = [];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, q = j / m, rib = Math.abs(Math.sin(a * 4)), R = r * q * (1 - 0.05 * rib * q); p.push(Math.cos(a) * R, H + 0.62 * (1 - q) ** (k === 'thatch' ? 1 : 1.25) - (k === 'thatch' ? 0 : 0.07 * rib * q), Math.sin(a) * R); u.push(i / n * (k === 'thatch' ? 6 : 8), 1 - q); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const s = j * (n + 1) + i; ix.push(s, s + 1, s + n + 2, s, s + n + 2, s + n + 1); }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(u), 2)); g.setIndex(ix); g.computeVertexNormals(); P.solid(k, g, at(x, y, z), tint); P.shade.push({ round: r, x, z, y: H, soft: 0.9 });
  }
  function lounger(P, x, y, z, ry) { const M = at(x, y, z, ry), b = (a, h, c, w, t, l, rx) => P.box('planks', M.clone().multiply(at(a, h, c, 0, rx || 0)), w, t, l, { tint: '#d3c0a2', cell: 9 }); for (const s of [-1, 1]) { b(s * 0.31, 0.3, 0.1, 0.05, 0.07, 1.95); for (const c of [-0.75, 0.9]) b(s * 0.31, 0.14, c, 0.05, 0.28, 0.05); } for (let i = 0; i < 13; i++) b(0, 0.35, 1 - i * 0.105, 0.58, 0.02, 0.085); for (let i = 0; i < 6; i++) b(0, 0.4 + i * 0.065, -0.42 - i * 0.082, 0.58, 0.02, 0.085, 0.67); P.shade.push({ M, w: 0.7, d: 2, h: 0.3, top: 0.35 }); }
  const post = (P, x, z, h, y) => { y = y || 0; P.tube('paint', x, y, y + h, z, 0.05, 0.035, '#2b3035'); P.tube('paint', x, y, y + 0.06, z, 0.11, 0.1, '#2b3035'); P.solid('paint', new T.CylinderGeometry(0.21, 0.17, 0.05, 20, 1), at(x, y + h + 0.05, z), '#2b3035'); P.lamp(x, y + h - 0.02, z, 0.09); };
  const seat = (P, x, z, ry) => { const M = at(x, 0, z, ry); P.prop('bench', x, z, ry); P.shade.push({ M, w: 2.1, d: 0.6, h: 0.4, top: 0.6, soft: 0.8 }); };
  const cafe = (P, x, z, ry) => { P.prop('table', x, z, ry); P.prop('chair', x, z, ry); P.prop('chair', x, z, ry + PI * 0.98); };

  /* ---------- Locations ---------- */
  /* base, pave, green: ground photos: main, paved, green. paved and lawn: rectangles [x0, z0, x1, z1] on the plan; the edges of lawn are ragged. pano: the distant view and its turn in degrees. */
  const PLACES = {
    club: {
      base: 'grit', pave: 'slabs', green: 'lawn', plants: ['olive', 'jacaranda', 'palm', 'bush'], props: ['bench', 'table', 'chair'], skins: ['plaster', 'clay', 'planks', 'stone'], pano: ['sierra', 150],
      paved: [[-21.6, -12.6, 21.6, 12.6], [-16, -27.4, 4.2, -21.5], [-9.6, -22, -7, -12], [8.4, -30.4, 19.5, -28.4], [7, -29, 9.6, -12], [-1, 28.4, 17, 29.6], [6, 12, 8.6, 29]], lawn: [[-6.4, -21, 6.4, -13.2], [-30, -21, -10.4, -13.2], [10.4, -27.6, 31, -13.2], [-30, 13.2, 5.4, 27], [9.2, 13.2, 31, 27]],
      courts: [-15.8, 15.8],
      lay(P) {
        house(P, -6, -31, 19, 7, 3.4, 0, { shut: '#6f8f8a', base: 'stone', chimney: true, front: [{ x: 1.2, w: 1.15, holes: [{ y: 0.95, h: 1.3, kind: 'win' }] }, { x: 4.6, w: 2.4, holes: [{ y: 0.12, h: 2.3, kind: 'glass' }] }, { x: 8, w: 2.4, holes: [{ y: 0.12, h: 2.3, kind: 'glass' }] }, { x: 11.6, w: 1.05, holes: [{ y: 0.12, h: 2.15, kind: 'door' }] }, { x: 14, w: 2.4, holes: [{ y: 0.12, h: 2.3, kind: 'glass' }] }] });
        porch(P, -6, -25.9, 17, 3.2, 2.75, 0, { wood: '#a58a6c' }); house(P, 14, -34, 11, 7, 6.1, 0, { shut: '#6f8f8a', base: 'stone', wall: '#f1e3cb' }); house(P, 8, 33, 18, 7, 3.4, PI, { shut: '#7b6a55', base: 'stone' }); house(P, -33, 2, 14, 7, 3.4, PI / 2, { base: 'stone', wall: '#ecd9bd' }); house(P, 34, -4, 12, 7, 6.1, -PI / 2, { base: 'stone', shut: '#6a7f8c' });
        for (const x of [-12.5, -8.8, -3.2, 0.6]) cafe(P, x, -23.4, x); for (const x of [-10.7, -1.3]) parasol(P, x, -22.4, 0, 'plaster', '#efe7d8', 1.55);
        for (const [i, x, z, h] of [[0, -11.8, -17.2, 10.5], [2, 11.6, -18.4, 11.5], [1, 24.6, -15.4, 7.5], [3, -24.4, -15, 7.8], [0, 25.4, 15, 10], [3, -12.2, 16.8, 7.6], [2, -25.6, 17.6, 10.8], [1, 12, 20.4, 7.4], [1, -20.6, -24.5, 8.2]]) P.plant('palm', i, x, z, h);
        for (const [i, x, z, h] of [[0, 24.5, -25, 8.6], [1, -27, -24, 8], [0, -28, 15, 8.4], [1, 29, 9, 8.2], [1, 27, 27, 9], [0, -20, 27, 8.8], [0, 40, -22, 11], [1, -42, -16, 11], [0, -44, 14, 12], [1, 45, 8, 12]]) P.plant('jacaranda', i, x, z, h);
        for (const [i, x, z, h] of [[0, -4.6, -17.6, 4.3], [2, 5.2, -18, 3.7], [1, 16.8, -20.6, 4.6], [0, -17.5, -18.8, 4.4], [2, -6, 19.5, 3.9], [1, 18, 19, 4.5], [0, -17, 20.5, 4.6]]) P.plant('olive', i, x, z, h);
        for (const e of [-1, 1]) for (let i = 0; i < 92; i++) { const x = -20.8 + i * 0.455 + P.rnd(-0.08, 0.08); if (Math.abs(x + 8.3) < 1.7 && e < 0 || Math.abs(x - (e < 0 ? 8.3 : 7.3)) < 1.7) continue; P.plant('bush', i % 3, x, e * (13.75 + P.rnd(-0.12, 0.16)), P.rnd(1.05, 1.35)); } for (let i = 0; i < 26; i++) { const a = P.rnd(-PI, PI), r = P.rnd(19, 34), x = Math.sin(a) * r * 1.1, z = Math.cos(a) * r; if (Math.abs(x) < 23 && Math.abs(z) < 14 || z < -21 && x > -17 && x < 21 || z > 27) continue; P.plant('bush', 3 + i % 3, x, z, P.rnd(1.2, 2.3)); }
        // an olive grove goes to the hills in rows
        for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) { const x = i * 7.4 + P.rnd(-1, 1), z = j * 7.4 + P.rnd(-1, 1), r = Math.hypot(x, z); if (r < 47 || r > 104) continue; P.plant('olive', (i + j * 3 + 90) % 3, x, z, P.rnd(3.4, 5)); }
        for (const s of [-1, 1]) { for (const z of [-11.4, 11.4]) post(P, s * 7.9, z, 3.4); seat(P, s * 7.3, s * 3.4, -s * PI / 2); seat(P, s * 7.3, -s * 5, -s * PI / 2); } for (const [x, z] of [[-6.4, -19], [6.4, -21], [5.4, 19]]) post(P, x, z, 3);
      },
    },
    sea: {
      base: 'sand', pave: 'planks', green: null, plants: ['palm', 'bush', 'olive'], props: ['bench', 'boulder', 'table', 'chair'], skins: ['plaster', 'clay', 'planks', 'stone', 'thatch'], pano: ['bay', -26],
      paved: [[-8.6, -12.6, 8.6, 12.6], [-1.6, 12, 1.6, 29], [8, -10.4, 23.4, -7.6], [-24.4, -5.4, -8, -2.6]], lawn: [], sea: true,
      lay(P) {
        const low = z => { const u = Math.max(0, Math.min(1, (-z - 13) / 13)); return -3.4 * u * u * (3 - 2 * u); };
        house(P, -28.5, -4, 11, 6, 3.3, PI / 2, { base: 'stone', shut: '#5f8d9c' }); house(P, -6, 33, 20, 7, 3.4, PI, { base: 'stone', shut: '#5f8d9c' }); house(P, 17, 34, 12, 7, 6.1, PI, { base: 'stone', wall: '#f3e6cf', shut: '#7f9a94' });
        house(P, 27.5, -9, 9, 5, 2.9, -PI / 2, { skin: 'planks', wall: '#d8c3a0', roof: 'thatch', pitch: 0.75, over: 0.9, wood: '#a88a66', front: [{ x: 1, w: 3.2, holes: [{ y: 1, h: 1.35, kind: 'glass' }] }, { x: 5, w: 3.2, holes: [{ y: 1, h: 1.35, kind: 'glass' }] }] }); for (const z of [-11.4, -6.6]) cafe(P, 21.6, z, z);
        for (const [x, z] of [[-9.5, -17.8], [-14, -19.6], [-19, -17.2], [9.8, -18.2], [14.8, -19.8], [20, -17.4], [-17, -9.4], [16.6, -13.6], [18, 3], [-19, 2]]) { const y = low(z); parasol(P, x, z, y, 'thatch', '#d9c39a', 1.6); for (const s of [-1, 1]) lounger(P, x + s * 0.85, low(z + 0.4) + 0.02, z + 0.4, PI + s * 0.06); }
        [[-11.2, -21, 9.6], [12, -21.4, 8.6], [-15.8, -13.4, 7.4], [14.6, -11, 9.8], [-14.4, 8, 7.8], [14.4, 9, 9.2], [25, -20, 7.6], [-25.4, -19, 10], [-12.4, 19, 8], [12.4, 20, 10.4], [-22, 14, 9], [24, 17, 8.2]].forEach(([x, z, h], i) => P.plant('palm', [0, 1, 3, 2][i % 4], x, z, h, low(z) - 0.05));
        for (let i = 0; i < 44; i++) { const a = P.rnd(-2.1, 2.1), r = P.rnd(15, 40), x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.abs(x) < 9.6 && z < 14 || Math.abs(x) < 2.6 || z > 28 && Math.abs(x) < 24 || z < -2 || x < -21 && z < 4 || Math.abs(Math.abs(x) - 18.5) < 3 && z < 5) continue; P.plant('bush', i % 6, x, z, P.rnd(0.8, 2)); } for (const [i, x, z, h] of [[0, 21, 24, 4.6], [2, -19, 22, 4], [1, 30, 6, 4.8]]) P.plant('olive', i, x, z, h);
        for (const [x, z, s, r] of [[-31, -21.5, 1.8, 0.4], [-34, -23.4, 2.6, 2], [-28.6, -24.6, 1.3, 1], [33, -22, 2.1, 3], [36.4, -24, 2.8, 5], [30.6, -25, 1.2, 0]]) P.prop('boulder', x, z, r, s, low(z) - 0.1);
        for (const s of [-1, 1]) { for (const z of [-11.6, 11.6]) post(P, s * 8.1, z, 3); seat(P, s * 7.3, s * 3.4, -s * PI / 2); } for (const z of [17, 24]) post(P, 2.1, z, 2.6);
      },
    },
    roof: {
      base: 'stone', pave: 'planks', green: null, plants: ['bush', 'pot', 'olive'], props: ['bench', 'table', 'chair'], skins: ['plaster', 'planks', 'siding', 'brick', 'office'], pano: ['skyline', 205],
      paved: [[-16.7, -20.7, 16.7, -13.4]], lawn: [], roof: [17, 21],
      lay(P) {
        const X = 17, Z = 21, W = '#e4ddd0', ao = q => 0.74 + 0.26 * Math.min(1, q.y / 0.5);
        for (const s of [-1, 1]) { P.box('plaster', at(0, 0.47, s * Z), 2 * X + 0.3, 0.96, 0.28, { tint: W, ao, skip: 'b' }); P.box('stone', at(0, 0.98, s * Z), 2 * X + 0.5, 0.07, 0.42, { tint: '#ded6c8' }); P.box('plaster', at(s * X, 0.47, 0), 0.28, 0.96, 2 * Z, { tint: W, ao, skip: 'b' }); P.box('stone', at(s * X, 0.98, 0), 0.42, 0.07, 2 * Z, { tint: '#ded6c8' }); }
        { const M = at(-11, 0, -18), h = 2.9, o = { wall: W, wood: '#5f7480' }; wall(P, M.clone().multiply(at(-2.5, 0, 1.7)), 5, h, [{ x: 0.7, w: 1, holes: [{ y: 0.1, h: 2.1, kind: 'door' }] }, { x: 2.7, w: 1.6, holes: [{ y: 1.1, h: 1, kind: 'win' }] }], o); wall(P, M.clone().multiply(at(2.5, 0, 1.7, PI / 2)), 3.4, h, [], o); wall(P, M.clone().multiply(at(-2.5, 0, -1.7, -PI / 2)), 3.4, h, [], o); wall(P, M.clone().multiply(at(2.5, 0, -1.7, PI)), 5, h, [], o); P.box('stone', M.clone().multiply(at(0, h + 0.07, 0)), 5.4, 0.16, 3.8, { tint: '#cbc3b5' }); P.lamp(-12.3, 2.5, -16.1, 0.05); P.shade.push({ M, w: 5, d: 3.4, h, top: h }); }
        for (const [x, z, r] of [[11.4, -19.2, 0], [13.2, -19.2, 0], [15.6, 6, PI / 2], [15.6, 8.2, PI / 2], [-15.6, 10, PI / 2]]) { const M = at(x, 0, z, r); P.box('paint', M.clone().multiply(at(0, 0.62, 0)), 1.25, 1, 0.55, { tint: '#d9dad6', ao: (q, v) => 0.8 + 0.2 * v }); for (const s of [-0.45, 0.45]) P.box('paint', M.clone().multiply(at(s, 0.06, 0)), 0.1, 0.12, 0.6, { tint: '#53585c' }); for (let i = 0; i < 9; i++) P.box('paint', M.clone().multiply(at(-0.18, 0.28 + i * 0.085, 0.29)), 0.72, 0.03, 0.03, { tint: '#8b9092', cell: 9 }); P.solid('paint', new T.CylinderGeometry(0.33, 0.33, 0.03, 24, 1), M.clone().multiply(at(-0.18, 0.62, 0.275, 0, PI / 2)), '#3b4145'); P.shade.push({ M, w: 1.2, d: 0.55, h: 1.1, top: 1.1 }); }
        for (const [x, z, r] of [[-6, -13.2, 0], [-2, -13.2, 0], [2, -13.2, 0], [6, -13.2, 0], [-10, -6, 1], [10, -6, 1], [-10, 6, 1], [10, 8, 1], [-10, 12, 1], [10, 13, 1]]) { P.box('siding', at(x, 0.29, z, r * PI / 2), 1.9, 0.56, 0.62, { tint: '#b79a7c', skip: 'b' }); P.box('paint', at(x, 0.55, z, r * PI / 2), 1.8, 0.03, 0.5, { tint: '#3a2f26' }); for (let i = 0; i < 4; i++) { const k = -0.66 + i * 0.44; P.plant('bush', i % 3, x + (r ? P.rnd(-0.06, 0.06) : k), z + (r ? k : P.rnd(-0.06, 0.06)), P.rnd(0.75, 1.15), 0.5); } P.shade.push({ M: at(x, 0, z, r * PI / 2), w: 1.9, d: 0.62, h: 0.56, top: 1.1 }); }
        for (const [i, x, z, h] of [[0, -8.2, -15.6, 1.5], [1, 8.4, -15.6, 1.6], [0, 15.4, -15, 1.7], [1, -15.6, -13.6, 1.5], [0, 15.6, 17, 1.6], [1, -15.6, 17, 1.7]]) P.plant('pot', i, x, z, h);
        for (const x of [-5, 0.4, 5.4]) { cafe(P, x, -17.8, x); parasol(P, x, -18.7, 0, 'plaster', x ? '#e9dfce' : '#d7c4a8', 1.5); }
        const L = [-9, -3, 3, 9]; for (const x of L) P.tube('paint', x, 0, 3.4, -14.4, 0.04, 0.03, '#2b3035'); for (let i = 0; i < 3; i++) for (let k = 0; k < 9; k++) { const u = (k + 0.5) / 9, x = L[i] + 6 * u, y = 3.38 - 1.6 * u * (1 - u); P.box('paint', at(x, y + 0.06, -14.4), 0.68, 0.012, 0.012, { tint: '#1f2327', cell: 9 }); P.glow.push([x, y, -14.4, 0.035]); if (k % 4 === 1) P.lamps.push([x, y, -14.4]); }
        // the town below: the distant photo covers the horizon, you see these houses only from above
        for (const [r, n, lo, hi] of [[38, 13, -16, -6], [60, 20, -14, -5], [92, 30, -14, -6]]) for (let i = 0; i < n; i++) { const a = (i + P.rnd(-0.2, 0.2)) / n * PI * 2 + r, w = Math.round(P.rnd(1.1, 1.7)) * 9.6, d = 9.6, top = P.rnd(lo, hi), M = at(Math.sin(a) * r, (top - 34) / 2, Math.cos(a) * r * 1.08, a), k = i % 2 ? 'brick' : 'office', t = ['#fff', '#e8ddcf', '#d9dde0', '#f3e4cf'][i % 4]; P.box(k, M, w, top + 34, d, { tint: t, skip: 'bt', cell: 12 }); P.patch('stone', V(-w / 2, (top + 34) / 2, d / 2).applyMatrix4(M), V(w / 2, (top + 34) / 2, d / 2).applyMatrix4(M), V(w / 2, (top + 34) / 2, -d / 2).applyMatrix4(M), V(-w / 2, (top + 34) / 2, -d / 2).applyMatrix4(M), { tint: '#8f8c86', cell: 12 }); }
        P.patch('stone', V(-190, -34, 190), V(190, -34, 190), V(190, -34, -190), V(-190, -34, -190), { tint: '#6f7274', cell: 40 });
        for (const s of [-1, 1]) { seat(P, s * 7.3, s * 3.4, -s * PI / 2); for (const z of [-11, 11]) post(P, s * 7.9, z, 3); }
      },
    },
    peaks: {
      base: 'meadow', pave: 'stone', green: 'lawn', plants: ['fir', 'bush'], props: ['bench', 'boulder'], skins: ['plaster', 'slate', 'planks', 'siding'], pano: ['valley', 265],
      paved: [[-8, -12.2, 8, 12.2], [7, -26.6, 9.2, -12], [9, -28, 16, -26.4]], lawn: [[-60, -60, 60, 60]],
      lay(P) {
        const ch = { skin: 'siding', wall: '#a08a70', gable: 'siding', roof: 'slate', pitch: 0.62, over: 0.8, base: 'stone', baseTint: '#b9b4aa', wood: '#7a5a40', shut: '#6d4f38', eave: '#7d6149', chimney: true, frame: '#e6ded0' };
        house(P, 14, -31, 11, 7, 3.3, -0.2, ch); house(P, -17, -30, 9, 6.4, 3.2, 0.35, ch); house(P, 30, 2, 11, 7, 6, -PI / 2, ch); house(P, -4, 34, 14, 7, 3.4, PI, ch);
        let n = 0; for (let i = 0; i < 420 && n < 92; i++) { const a = P.rnd(-PI, PI), r = P.rnd(17, 70), x = Math.sin(a) * r, z = -Math.cos(a) * r * 1.1; if (Math.abs(x) < 12 && Math.abs(z) < 16 || Math.hypot(x - 14, z + 29) < 10.5 || Math.hypot(x + 17, z + 28) < 9.5 || Math.hypot(x - 29, z - 2) < 10 || Math.hypot(x + 4, z - 33) < 11 || Math.abs(x) < 6 && z < 0 && r > 24) continue; P.plant('fir', n % 4, x, z, P.rnd(5.5, 11.5) * (r > 34 ? 1.25 : 1)); n++; }
        for (let i = 0; i < 46; i++) { const a = P.rnd(-PI, PI), r = P.rnd(13, 30), x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.abs(x) < 9.4 && Math.abs(z) < 13.6 || Math.hypot(x - 14, z + 31) < 8 || Math.hypot(x + 17, z + 30) < 7) continue; P.plant('bush', 3 + i % 3, x, z, P.rnd(0.5, 1.3)); }
        for (let i = 0; i < 15; i++) { const s = i % 2 ? 1 : -1; P.prop('boulder', s * P.rnd(9.4, 17), P.rnd(-21, 19), i * 1.7, P.rnd(0.35, 1.05), -0.04); }
        for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const z = -16 + i * 4; P.box('planks', at(s * 12, 0.55, z), 0.13, 1.1, 0.13, { tint: '#9b8166' }); if (i < 8) for (const y of [0.48, 0.9]) P.box('planks', at(s * 12, y, z + 2, 0, 0, 0), 0.045, 0.12, 4, { tint: '#a58a6c' }); }
        for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - r; i++) P.solid('planks', new T.CylinderGeometry(0.13, 0.13, 1.1, 10, 1), at(-9.9 + i * 0.27 + r * 0.135, 0.14 + r * 0.235, -14.6, 0, PI / 2), ['#a98660', '#967350', '#b3946c'][(i + r) % 3], [0.4, 0.5]);
        for (const [x, z] of [[-7.5, -11.6], [7.5, -11.6], [-7.5, 11.6], [7.5, 11.6], [9.8, -20]]) post(P, x, z, 2.8); for (const s of [-1, 1]) seat(P, s * 7.1, s * 3.4, -s * PI / 2);
      },
    },
  };
  function plan(id) { const S = PLACES[id] || PLACES.club, P = new Parts(); P.set = S; S.lay(P); return P; }
  root.LandKit = { SIZE, PLACES, Parts, plan, house, wall };
})(self);
