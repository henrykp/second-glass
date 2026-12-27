/* Materials and relief of the surfaces: turf with sand, painted steel, concrete, plaster, wood, roof tiles, leaves, water, fabric.
   The usual three.js material (Lambert) is not replaced but extended: relief, roughness and a highlight are added to the same diffuse light.
   So the general brightness, shadows, fog and panorama stay the same, and metal does not need an environment map: the sky in a highlight is a smooth transition between four colors.
   The relief patterns are calculated in code once and are layers of one texture, there are no pictures.
   The merge step knows what a part is made of from its color and shape. At night the vertex colors are already darker, so the parts are remembered in advance. */
(function (root) {
  'use strict';
  const T = root.THREE, { Bake } = root.Figures, PI = Math.PI, N = 256;

  /* ---------- What is merged from what ---------- */
  const seen = new WeakMap(), { add, geo } = Bake.prototype;       // coordinates of the merged mesh → list of parts
  Bake.prototype.add = function (g, color, o) { (this.parts = this.parts || []).push({ from: this.p.length / 3, g, color, m: o && o.m, uv: !!(o && o.uv) }); return add.call(this, g, color, o); };
  Bake.prototype.geo = function (skin) { const g = geo.call(this, skin); seen.set(g.attributes.position, { parts: this.parts || [], skin }); return g; };

  /* ---------- Relief patterns ---------- */
  const LAYERS = ['turf', 'stone', 'wood', 'board', 'tile', 'sand', 'leaf', 'cloth', 'water', 'slab', 'rock'], L = Object.fromEntries(LAYERS.map((k, i) => [k, i]));
  // Layer: r, g are the slope, b is the tone (0.5 means no change), a is the roughness. All patterns are seamless.
  // The patterns take a quarter of a second, so they are calculated once per page and, if there is time, in portions. A caller that needs them at once finishes the rest.
  const once = f => { const o = { g: null, v: null, next() { if (o.v) return true; const s = (o.g = o.g || f()).next(); if (s.done) o.v = s.value; return !!o.v; }, get all() { while (!o.next()); return o.v; } }; return o; };
  const saved = once(() => draw()), grass = once(() => blades());
  function* draw() {
    let sd = 11; const rnd = (a, b) => { sd = (sd * 16807) % 2147483647; return a + (b - a) * (sd / 2147483647); }, M = N - 1, out = new Uint8Array(N * N * 4 * LAYERS.length), F = f => { const a = new Float32Array(N * N); for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++) a[i++] = f(x / N, y / N, x, y); return a; };
    // smooth noise with a whole number of cells per side
    const noise = (nx, ny) => { const g = Float32Array.from({ length: nx * ny }, () => rnd(-1, 1)), s = u => u * u * (3 - 2 * u); return F((u, v) => { const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), a = s(x - i), b = s(y - j), i1 = (i + 1) % nx, j1 = (j + 1) % ny * nx, j0 = j * nx, p = g[j0 + i], q = g[j1 + i]; return (p + (g[j0 + i1] - p) * a) * (1 - b) + (q + (g[j1 + i1] - q) * a) * b; }); };
    const sum = (...l) => { const a = new Float32Array(N * N); for (const [n, k] of l) for (let i = 0; i < a.length; i++) a[i] += n[i] * k; return a; }, fbm = (nx, ny, o) => sum(...Array.from({ length: o }, (_, i) => [noise(nx << i, ny << i), 0.5 ** i]));
    // Strokes: n strokes of length len and width w. An upper one covers a lower one. h is the height, t is the tone.
    const strokes = (n, len, w, turn, rise) => { const h = new Float32Array(N * N), t = new Float32Array(N * N); for (let k = 0; k < n; k++) { const x = rnd(0, N), y = rnd(0, N), a = turn(), l = rnd(len[0], len[1]), c = Math.cos(a), s = Math.sin(a), z = rnd(0, 0.6), q = rnd(-1, 1), r = Math.ceil(l / 2 + w); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = (i * c + j * s) / l + 0.5, v = Math.abs(j * c - i * s) / w; if (u < 0 || u > 1 || v > 1) continue; const e = z + (rise * u + (1 - v * v) * 0.45) * Math.sin(PI * Math.min(1, u * 0.9 + 0.1)) ** 0.5, at = ((y + j) & M) * N + ((x + i) & M); if (e > h[at]) { h[at] = e; t[at] = q; } } } return { h, t }; };
    // rms is the average slope of the layer, tone and gloss are fields from −1 to 1
    const put = (name, h, rms, tone, kt, gloss, kg) => { const o = L[name] * N * N * 4, d = (x, y) => h[(y & M) * N + (x & M)]; let e = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) e += (d(x + 1, y) - d(x - 1, y)) ** 2 + (d(x, y + 1) - d(x, y - 1)) ** 2; const k = rms / Math.sqrt(e / N / N / 2 + 1e-9), b = v => Math.max(0, Math.min(255, Math.round(127.5 + 127.5 * v)));
      let mt = 0; for (let i = 0; i < N * N; i++) mt += tone[i]; mt /= N * N; for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const q = o + i * 4; out[q] = b((d(x + 1, y) - d(x - 1, y)) * k); out[q + 1] = b((d(x, y + 1) - d(x, y - 1)) * k); out[q + 2] = b((tone[i] - mt) * kt); out[q + 3] = b((gloss || tone)[i] * (kg || 0)); } };

    yield; { const b = strokes(7000, [8, 16], 1.3, () => rnd(0, PI * 2), 0.5), low = fbm(3, 3, 3); put('turf', b.h, 0.3, sum([b.h, 0.85], [b.t, 0.35]), 0.3, low, 0.6); }
    yield; { const f = fbm(6, 6, 5), fine = noise(128, 128), pit = noise(40, 40), h = sum([f, 0.5], [fine, 0.35]); for (let i = 0; i < h.length; i++) h[i] -= Math.max(0, pit[i] - 0.55) * 2.4; put('stone', h, 0.2, sum([f, 0.7], [fine, 0.3]), 0.16, f, 0.4); }
    yield; { const warp = noise(3, 5), g1 = noise(3, 30), g2 = noise(6, 84), h = F((u, v, x, y) => { const i = y * N + x; return 0.5 * Math.sin((v * 9 + warp[i] * 0.8) * 2 * PI) * 0.5 + g1[i] * 0.6 + g2[i] * 0.6; }); put('wood', h, 0.2, h, 0.26, g1, 0.4);
      const n = 6, off = Array.from({ length: n }, () => rnd(-0.6, 0.6)), gap = F((u, v) => { const q = v * n % 1; return -Math.exp(-((Math.min(q, 1 - q) / 0.05) ** 2)); }), t = F((u, v, x, y) => off[Math.floor(v * n)] + h[y * N + x] * 0.6 + gap[y * N + x] * 1.6); put('board', sum([h, 0.35], [gap, 2.6]), 0.24, t, 0.24, g1, 0.4); }
    yield; { const R = 6, C = 8, id = Float32Array.from({ length: R * C }, () => rnd(-1, 1)), f = noise(24, 24), cell = (u, v) => Math.floor(v * R) * C + Math.floor(u * C), h = F((u, v, x, y) => { const q = v * R % 1, p = u * C % 1; return 1.5 * Math.abs(Math.sin(PI * p)) ** 0.7 + 1.3 * (1 - q) + f[y * N + x] * 0.12; }); put('tile', h, 0.36, F((u, v) => { const q = v * R % 1, p = u * C % 1; return id[cell(u, v)] * 0.45 - 1.5 * Math.exp(-(((1 - q) / 0.1) ** 2)) - 0.7 * Math.exp(-((Math.min(p, 1 - p) / 0.09) ** 2)); }), 0.3, f, 0.3); }
    yield; { const g = noise(110, 110), m = fbm(9, 9, 3), h = sum([g, 0.55], [noise(56, 56), 0.5], [m, 0.8]); put('sand', h, 0.2, sum([g, 0.6], [m, 0.5]), 0.15, m, 0.3); }
    yield; { const b = strokes(1500, [14, 26], 5, () => rnd(0, PI * 2), 0.2); put('leaf', b.h, 0.42, sum([b.h, 1.1], [b.t, 0.4]), 0.42, b.t, 0.4); }
    yield; { const w = noise(4, 4), r = noise(3, 5), h = F((u, v, x, y) => { const i = y * N + x; return Math.sin((u * 2 + v + w[i] * 0.55) * 2 * PI) * (0.5 + 0.5 * r[i]) + 0.7 * r[i]; }), weave = F((u, v, x, y) => (x + y & 2 ? 1 : -1) * 0.02); put('cloth', sum([h, 1], [weave, 1]), 0.2, h, 0.05, weave, 0); }
    yield; { const W = []; for (let i = 0; i < 26; i++) { const k = 2 + Math.floor(rnd(0, 1) ** 1.7 * 15), a = rnd(-0.95, 0.95) + PI / 2, p = Math.round(Math.cos(a) * k), q = Math.round(Math.sin(a) * k); W.push([p, q, rnd(0, 7), 1 / Math.hypot(p, q, 0.6) ** 1.15]); } const h = F((u, v) => { let s = 0; for (const [p, q, f, a] of W) s += a * Math.sin((p * u + q * v) * 2 * PI + f); return s; }); put('water', h, 0.24, h, 0.05, h, 0.2); }
    yield; { const f = fbm(6, 6, 5), id = [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)], gap = F((u, v) => { const p = u * 2 % 1, q = v * 2 % 1, d = Math.min(p, 1 - p, q, 1 - q); return -Math.exp(-((d / 0.012) ** 2)); }); put('slab', sum([f, 0.16], [noise(128, 128), 0.12], [gap, 1.6]), 0.15, F((u, v, x, y) => id[Math.floor(u * 2) + 2 * Math.floor(v * 2)] * 0.4 + f[y * N + x] * 0.6), 0.14, f, 0.4); }
    yield; { const a = fbm(4, 4, 6), h = a.map(v => -Math.abs(v) * 1.6); put('rock', sum([h, 1], [noise(64, 64), 0.12]), 0.4, h, 0.3, h, 0.3); }
    return out;
  }
  /* Turf: one metre of surface, one pixel is a millimetre. The pile is short flat threads: a dark root, a lighter tip, a tilt to one side with some spread, tufts in rows as they are sewn.
     r, g are the slope, b is the tone of the thread, a is the height. */
  const K = 1024;
  function* blades() {
    let sd = 5; const rnd = (a, b) => { sd = (sd * 16807) % 2147483647; return a + (b - a) * (sd / 2147483647); }, M = K - 1, h = new Float32Array(K * K), t = new Float32Array(K * K), out = new Uint8Array(K * K * 4);
    for (let i = 0; i < 90000; i++) {
      if (i % 5000 === 0) yield;
      const row = Math.floor(rnd(0, 128)) * 8, x = row + rnd(-3.2, 3.2), y = rnd(0, K), a = PI / 2 + rnd(-1, 1) * rnd(0.2, 1.7), l = rnd(7, 17), c = Math.cos(a), s = Math.sin(a), bow = rnd(-0.35, 0.35), top = rnd(0.55, 1), q = rnd(-1, 1), w = rnd(0.8, 1.35);
      for (let u = 0; u <= l; u += 0.7) { const k = u / l, b = bow * u * k, r = w * (1 - k * k * 0.6); for (let v = -r; v <= r; v += 0.7) { const at = (Math.round(y + u * s + (v + b) * c) & M) * K + (Math.round(x + u * c - (v + b) * s) & M), z = top * (0.25 + 0.75 * k) - Math.abs(v) / r * 0.06; if (z > h[at]) { h[at] = z; t[at] = q * 0.75 + (k - 0.5) * 0.5; } } }
    }
    const d = (x, y) => h[(y & M) * K + (x & M)], b = v => Math.max(0, Math.min(255, Math.round(127.5 + 127.5 * v))); let mean = 0; for (const v of t) mean += v; mean /= t.length;
    for (let y = 0, i = 0; y < K; y++) for (let x = 0; x < K; x++, i++) { out[i * 4] = b((d(x + 1, y) - d(x - 1, y)) * 0.9); out[i * 4 + 1] = b((d(x, y + 1) - d(x, y - 1)) * 0.9); out[i * 4 + 2] = b(t[i] - mean); out[i * 4 + 3] = Math.round(h[i] * 255); }
    return out;
  }
  function lawn() { const t = new T.DataTexture(grass.all, K, K, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
  function detail() {
    const t = new T.DataArrayTexture(saved.all, N, N, LAYERS.length); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }

  /* ---------- Types of surface ---------- */
  // layer, pattern size in metres, roughness, highlight strength (share reflected straight, 0.2 = 1), relief
  const KIND = {
    steel: ['stone', 0.5, 0.4, 0.17, 0.12], metal: ['stone', 0.6, 0.5, 0.18, 0.15], glass: ['stone', 2, 0.12, 0.3, 0.03], gloss: ['stone', 1, 0.3, 0.24, 0.05],
    concrete: ['stone', 0.7, 0.9, 0.14, 0.9], plaster: ['stone', 1.7, 0.92, 0.12, 0.8], wood: ['wood', 0.55, 0.62, 0.18, 0.8], board: ['board', 1.5, 0.7, 0.16, 0.9], bark: ['tile', 0.9, 0.9, 0.1, 0.8], tile: ['tile', 2, 0.72, 0.18, 0.9],
    rock: ['rock', 1.6, 0.9, 0.14, 0.9], leaf: ['leaf', 1.1, 0.6, 0.18, 0.9], palm: ['wood', 0.42, 0.5, 0.22, 0.7], canvas: ['cloth', 1.2, 0.85, 0.12, 0.5], tape: ['cloth', 0.6, 0.8, 0.12, 0.4], water: ['water', 7, 0.2, 0.1, 0.8],
    skin: ['stone', 0.4, 0.5, 0.17, 0.06], shirt: ['cloth', 0.42, 0.8, 0.14, 0.75], shorts: ['cloth', 0.36, 0.7, 0.16, 0.75], sock: ['cloth', 0.2, 0.9, 0.1, 0.35], hair: ['wood', 0.12, 0.5, 0.2, 0.6], racket: ['stone', 0.3, 0.6, 0.14, 0.04], grip: ['stone', 0.1, 0.8, 0.14, 0.5], inox: ['stone', 0.3, 0.3, 0.7, 0.06], rubber: ['stone', 0.3, 0.85, 0.12, 0.2],
  };
  const LAND = { club: ['sand', 1.15, 0.95, 0.1, 0.8], sea: ['sand', 1.6, 0.95, 0.1, 1], roof: ['slab', 2.4, 0.82, 0.16, 0.9], peaks: ['turf', 1.3, 0.9, 0.12, 0.9] };       // the size of a roof slab is the same as in the picture of places.js
  const C = new T.Color(), H = {};
  function kindOf(p) {
    const t = p.g.type; C.set(p.color); const hex = C.getHexString(); C.getHSL(H, T.SRGBColorSpace); const hue = H.h * 360, { s, l } = H;
    if (t === 'PlaneGeometry' && p.g.parameters.widthSegments > 40) return 'water';
    if (hex === '29495a') return 'glass'; if (t === 'DodecahedronGeometry') return 'rock';
    if (/^C(yl|one)/.test(t) && p.g.parameters.radialSegments === 4) return 'tile'; if (t === 'ConeGeometry' && p.g.parameters.radialSegments === 2) return 'canvas';
    if (hue > 70 && hue < 170 && s > 0.08 && l < 0.6) return t === 'PlaneGeometry' ? 'palm' : p.g.parameters.radius === 1 && l > 0.55 ? 'rock' : 'leaf';
    if (hue > 8 && hue < 45 && s > 0.16 && l < 0.53) return hex === '8b6a4c' ? 'bark' : t === 'BoxGeometry' && size(p)[1] > 3 ? 'board' : 'wood';
    if (l < 0.42) return 'metal'; if (t === 'SphereGeometry') return 'gloss'; if (t === 'PlaneGeometry' || s < 0.06) return 'gloss'; return 'plaster';
  }
  const COURT = { '26313b': 'steel', 'dcd6c9': 'concrete', 'dfe5e6': 'gloss', 'fbfbf8': 'tape', 'b9bec2': 'inox', '14181c': 'rubber' };
  // The first part of a player is the shirt, the second the shorts, the fourth the neck; the first part of a first-person arm is skin.
  function bodyOf(parts) {
    const c = i => parts[i] && parts[i].color, man = parts.length > 10, skin = man ? c(3) : c(0), shirt = man && c(0), shorts = man && c(1), hair = man && c(6);
    return p => p.uv ? 'racket' : p.g.type === 'ExtrudeGeometry' ? 'racket' : p.color === skin ? 'skin' : p.color === shirt ? 'shirt' : p.color === shorts ? 'shorts' : p.color === hair ? 'hair' : p.color === '#1a1d22' ? 'glass' : p.color === '#20262e' ? 'grip' : 'sock';
  }

  const col = [0, 1, 2].map(() => new T.Vector3());
  const scaleOf = m => { if (!m) return [1, 1, 1]; m.extractBasis(...col); return col.map(v => v.length()); };
  function size(p) { const g = p.g; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, s = scaleOf(p.m); return [(b.max.x - b.min.x) * s[0], (b.max.y - b.min.y) * s[1], (b.max.z - b.min.z) * s[2]]; }
  // The mapping of a part in metres: a round part is unrolled, a flat one uses two axes of the face. The wood grain runs along the part.
  function unwrap(p, kind, tile, uv, skin, k) {
    const g = p.g, a = g.attributes, q = g.parameters || {}, s = scaleOf(p.m), n = a.position.count, along = kind === 'wood' || kind === 'hair', put = (i, u, v) => { uv[(p.from + i) * 2] = u / tile + ou; uv[(p.from + i) * 2 + 1] = v / tile + ov; }, ou = kind === 'tile' ? 0 : k * 0.618 % 1, ov = kind === 'tile' || kind === 'board' ? 0 : k * 0.367 % 1; let r = 0, h = 0, side = n;
    if (/^C(yl|one)/.test(g.type)) { const rt = q.radiusTop || 0, rb = q.radiusBottom || q.radius || 0; r = Math.max(rt, rb) * (s[0] + s[2]) / 2 * q.thetaLength; h = Math.hypot(q.height * s[1] * (skin && q.height === 1 ? 0.35 : 1), rb - rt); side = (q.radialSegments + 1) * (q.heightSegments + 1); }
    else if (g.type === 'SphereGeometry') { r = q.radius * (s[0] + s[2]) / 2 * Math.min(2 * PI, q.phiLength); h = q.radius * s[1] * q.thetaLength; } else if (g.type === 'CapsuleGeometry') { r = 2 * PI * q.radius; h = q.length + PI * q.radius; } else if (kind === 'palm') { r = 0.62; h = 3; } else side = 0;
    for (let i = 0; i < side; i++) { const u = a.uv.getX(i) * r, v = a.uv.getY(i) * h; if (along) put(i, v, u); else put(i, u, v); }
    if (side >= n) return; const e = size(p), P = [0, 0, 0];
    for (let i = side; i < n; i++) {
      const x = Math.abs(a.normal.getX(i)), y = Math.abs(a.normal.getY(i)), z = Math.abs(a.normal.getZ(i)), ax = y >= x && y >= z ? 1 : x > z ? 0 : 2; let b = ax === 0 ? 2 : 0, c = ax === 1 ? 2 : 1; P[0] = a.position.getX(i) * s[0]; P[1] = a.position.getY(i) * s[1]; P[2] = a.position.getZ(i) * s[2];
      if (along && e[c] > e[b]) { const w = b; b = c; c = w; } put(i, P[b], P[c]);
    }
  }
  // Two new vertex columns. They stay on the mesh after the effect is off: the usual material does not read them, and the mesh itself releases them.
  function dress(g, court) {
    const rec = seen.get(g.attributes.position); if (!rec) return false; if (g.attributes.surf) return true;
    if (!rec.surf) {
      const n = g.attributes.position.count, uv = new Float32Array(n * 2), sf = new Uint8Array(n * 4), body = rec.skin && bodyOf(rec.parts);
      rec.parts.forEach((p, k) => { const kind = body ? body(p) : court && COURT[C.set(p.color).getHexString()] || kindOf(p), [layer, tile, rough, f0, relief] = KIND[kind]; unwrap(p, kind, tile, uv, rec.skin, k); for (let i = p.from, to = i + p.g.attributes.position.count; i < to; i++) { sf[i * 4] = L[layer]; sf[i * 4 + 1] = rough * 255; sf[i * 4 + 2] = f0 * 255; sf[i * 4 + 3] = relief * 255; } });
      rec.suv = new T.BufferAttribute(uv, 2); rec.surf = new T.BufferAttribute(sf, 4, true); rec.parts = null;
    }
    g.setAttribute('suv', rec.suv); g.setAttribute('surf', rec.surf); return true;
  }

  /* ---------- Shader ---------- */
  const PARS = `
    uniform highp sampler2DArray uDetail; uniform sampler2D uGrass; uniform vec3 uSky[4]; uniform float uEnv; uniform vec4 uLand; uniform float uTile;
    float mRough, mF0;
    #if MK == 2 && defined(STANDARD)
      uniform sampler2D uTurf; vec3 turfAt; vec2 turfPx; ${root.GfxCourt.GRID} ${root.GfxCourt.LIGHT} ${root.GfxCourt.SHADE}
    #endif
    #if MK < 2
      varying vec2 vSuv; varying vec4 vSurf;
    #endif
    // Tilt of the normal from the pattern. The tangents come from the neighbour screen points.
    vec3 mBend(vec3 n, vec3 p, vec2 uv, vec2 s) { vec3 px = dFdx(p), py = dFdy(p), a = cross(py, n), b = cross(n, px); vec2 ux = dFdx(uv), uy = dFdy(uv); vec3 t = a * ux.x + b * uy.x, q = a * ux.y + b * uy.y; float d = max(dot(t, t), dot(q, q)); return d > 0. ? normalize(n - (t * s.x + q * s.y) * inversesqrt(d)) : n; }
    // How much finer the pattern is than a pixel: at a distance the relief is averaged, and the highlight becomes wider.
    float mFar(vec2 uv) { vec2 a = dFdx(uv), b = dFdy(uv); return clamp(.1 * log2(max(max(dot(a, a), dot(b, b)) * ${N * N}., 1.)), 0., 1.); }
    // The sky in a highlight: ground, horizon, middle, zenith.
    vec3 mAir(float t, float r) { float w = .06 + r * .6; return mix(uSky[3], mix(uSky[2], mix(uSky[1], uSky[0], smoothstep(.35, 1., t)), smoothstep(0., .4 + r * .4, t)), smoothstep(-w, w, t)); }
    #ifndef STANDARD
    void RE_Direct_Surface(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in LambertMaterial m, inout ReflectedLight o) {
      float nl = saturate(dot(n, l.direction)); vec3 e = nl * l.color; o.directDiffuse += e * BRDF_Lambert(m.diffuseColor);
      vec3 h = normalize(l.direction + v); float nh = saturate(dot(n, h)), lh = saturate(dot(l.direction, h)), a = mRough * mRough, a2 = a * a, d = nh * nh * (a2 - 1.) + 1.0001;
      o.directSpecular += e * min(mF0 * a2 / (d * d * max(.1, lh * lh) * (mRough + .5) * 12.566), 6.);
    }
    #undef RE_Direct
    #define RE_Direct RE_Direct_Surface
    #endif
`;
  const SURFACE = `
    {
    #if MK < 2
      float ml = floor(vSurf.x * 255. + .5); vec4 md = texture(uDetail, vec3(vSuv, ml)), mb = texture(uDetail, vec3(vSuv * .27 + .37, ml)); float mk = vSurf.w;
      normal = mBend(normal, -vViewPosition, vSuv, ((md.xy * 2. - 1.) * .8 + (mb.xy * 2. - 1.) * .4) * mk);
      diffuseColor.rgb *= 1. + ((md.z * 2. - 1.) + (mb.z * 2. - 1.) * .5) * mk; mRough = clamp(vSurf.y * (1. + (md.w - .5) * .6 * mk) + mFar(vSuv) * mk * .45, .08, 1.); mF0 = vSurf.z * .2;
    #elif MK == 2 && defined(STANDARD)
      /* Grass in physical light: a photo of short curled pile (court-maps.js) painted blue. The photo tile is 67 cm, a thread is about 20 mm.
         Each piece of the court takes its own part of the photo. Sand lies between the threads: there is more at the walls and in the corners, less where people run, and the pile there is flattened. */
      vec2 mu = vMapUv * vec2(10., 20.), gx = dFdx(mu) * 1.5, gy = dFdy(mu) * 1.5, id, ho, off = vec2(0.), at = vec2(mu.x - 5., 10. - mu.y); vec3 e = (vec4(normalize(vViewPosition), 0.) * viewMatrix).xyz; vec4 mc = texture(uDetail, vec3(mu * .21, 1.)), mw = texture(uDetail, vec3(mu * .043 + .3, 1.));
      id = floor((mu + (mc.zw - .5) * .5) / .47); ho = fract(sin(vec2(dot(id, vec2(12.99, 78.23)), dot(id, vec2(39.35, 11.14)))) * 4375.85) + mu * 1.5;
      float px = max(length(gx), length(gy)) / 1.5, close = 1. - smoothstep(.004, .014, px);
      if (close > 0.) { vec2 d = vec2(e.x, -e.z) / max(e.y, .32) * .009 * 1.5 * close; float z0 = 0., z1 = 1.; for (int i = 1; i <= 7; i++) { float z = float(i) / 7.; if (textureGrad(uTurf, ho - d * z, gx, gy).a >= .75 - z * .7) { z1 = z; break; } z0 = z; } for (int i = 0; i < 4; i++) { float z = (z0 + z1) * .5; if (textureGrad(uTurf, ho - d * z, gx, gy).a >= .75 - z * .7) z1 = z; else z0 = z; } off = -d * z1; }       // the steps find the layer, the bisection finds the exact place: without it you see bands
      vec4 md = textureGrad(uTurf, ho + off, gx, gy); float tone = md.z * 2. - 1., far = clamp(px * 90., 0., 1.), tall = md.w * 2. - 1.;
      vec2 t2 = off / 1.5 / vec2(10., 20.); float white = smoothstep(.3, .6, textureGrad(map, vMapUv + t2 + tone * close * .0045 / vec2(10., 20.), dFdx(vMapUv), dFdy(vMapUv)).r + tall * .08 * close);
      // Where people run: at the back line and at the net on both sides of the centre.
      vec2 a = abs(at); float worn = exp(-dot((a - vec2(2.5, 7.7)) / vec2(1.5, 1.), (a - vec2(2.5, 7.7)) / vec2(1.5, 1.))) + .8 * exp(-dot((a - vec2(2.4, 2.9)) / vec2(1.6, 1.), (a - vec2(2.4, 2.9)) / vec2(1.6, 1.))), wall = max(smoothstep(.9, 0., 5. - a.x), smoothstep(1.1, 0., 10. - a.y)), drift = smoothstep(.38, .7, mc.z * .4 + mw.z * .62);
      float sandy = clamp(.3 + .75 * drift + .55 * wall * (.4 + mc.w) - .22 * worn, 0., 1.), deep = clamp((.62 - md.w) * 2.2, 0., 1.), sand = sandy * mix(.09, deep * .42, close);
      normal = mBend(normal, -vViewPosition, mu, (md.xy * 2. - 1.) * mix(1.15, .7, white) * (1. - .3 * worn));
      // The pile is brushed in stripes: along and against the view it has slightly different brightness. The rolls meet at an almost invisible seam.
      float lay = sin(mu.x * 3.14159 / 1.67 + mw.w * .8), sheen = 1. + .055 * smoothstep(-.35, .35, lay * 1.5) * dot(normalize(e.xz + 1e-4), vec2(0., 1.)) * (1. - e.y) - .03 * smoothstep(-.35, .35, -lay * 1.5) * (1. - e.y), seam = 1. - .13 * exp(-pow((fract(mu.y / 4. + .5) - .5) * 4. / .006, 2.)) * min(1., .012 / px);
      vec3 paint = mix(vec3(.0145, .104, .335), vec3(.74, .76, .75), white); paint *= max(.12, 1. + tone * mix(.8, .2, white) + tall * mix(1., .3, white)) * sheen * mix(seam, 1., white) * (1. + (mw.z - .5) * .22 + (mc.z - .5) * .1) * (1. - .06 * white * (drift + worn));
      paint = mix(paint, paint * 1.1 + .012, worn * .5);
      diffuseColor.rgb = vColor * mix(paint, vec3(.27, .36, .36) * (.85 + .3 * mc.w), sand * mix(1., .55, white)); mRough = .82 + .14 * far - .08 * worn; mF0 = .022 * (1. - .4 * white);
      turfAt = vec3(at.x, 0., at.y); turfPx = vec2(px);
    #elif MK == 2
      /* Artificial grass. Near the camera the ray goes 13 mm into the pile and stops at the first thread: you see the sides of the blades and the shadow at the roots.
         Each piece of the court takes its own part of the pattern, so you do not see a repeat, and the joints between pieces get lost among the threads. */
      vec2 mu = vMapUv * vec2(10., 20.), gx = dFdx(mu), gy = dFdy(mu), id, ho, off = vec2(0.); vec3 e = (vec4(normalize(vViewPosition), 0.) * viewMatrix).xyz; vec4 mc = texture(uDetail, vec3(mu * .21, 1.));
      id = floor((mu + (mc.zw - .5) * .9) / .83); ho = fract(sin(vec2(dot(id, vec2(12.99, 78.23)), dot(id, vec2(39.35, 11.14)))) * 4375.85) + mu;
      float px = max(length(gx), length(gy)), close = 1. - smoothstep(.004, .012, px);
      if (close > 0.) { vec2 d = vec2(e.x, -e.z) / max(e.y, .22) * .013 * close; for (int i = 0; i < 8; i++) { float z = (float(i) + .5) / 8.; off = -d * z; if (textureGrad(uGrass, ho + off, gx, gy).a >= 1. - z) break; } }
      vec4 md = textureGrad(uGrass, ho + off, gx, gy); float tone = md.z * 2. - 1., far = clamp(px * 90., 0., 1.);
      vec3 paint = textureGrad(map, vMapUv + (off + tone * close * .004) / vec2(10., 20.), gx / vec2(10., 20.), gy / vec2(10., 20.)).rgb; float white = smoothstep(.3, .6, paint.r);
      normal = mBend(normal, -vViewPosition, mu, (md.xy * 2. - 1.) * mix(1., .6, white));
      paint = mix(mix(vec3(.0423, .1812, .4179), paint, .35), paint, white) * (1. + tone * mix(.75, .22, white)) * mix(1., mix(.42, 1.22, md.w), close * mix(1., .45, white));
      float sand = clamp((.42 - md.w) * 2.2, 0., 1.) * close * smoothstep(.35, .75, mc.z) + .05 * smoothstep(.45, .8, mc.z);
      diffuseColor.rgb = vColor * mix(paint, vec3(.5, .46, .37), (1. - white) * sand * .55); mRough = .84 + .14 * far; mF0 = .02 * (1. - .4 * white);
    #elif MK == 3
      vec2 mu = vMapUv * uTile, mv = uLand.x == 9. ? mu * 3. : mat2(.8, .6, -.6, .8) * mu * .31; vec4 md = texture(uDetail, vec3(mu, uLand.x)), mb = texture(uDetail, vec3(mv, uLand.x == 9. ? 1. : uLand.x)); float mk = uLand.w;
      normal = mBend(normal, -vViewPosition, mu, ((md.xy * 2. - 1.) + (mb.xy * 2. - 1.) * .6) * mk); diffuseColor.rgb *= 1. + ((md.z * 2. - 1.) + (mb.z * 2. - 1.) * .8) * mk; mRough = clamp(uLand.y + (md.w - .5) * .2, .1, 1.); mF0 = uLand.z * .2;
    #elif MK == 4
      // distant houses: the windows are smooth, each is tilted a little in its own way and catches its own piece of sky
      float win = 1. - smoothstep(.45, .85, sampledDiffuseColor.r); vec2 id = floor(vMapUv * 8.), sl = fract(sin(vec2(dot(id, vec2(12.99, 78.23)), dot(id, vec2(39.35, 11.14)))) * 4375.85) - .5;
      normal = normalize(normal + vec3(sl, 0.) * .12 * win); mRough = mix(.92, .14, win); mF0 = mix(.02, .07, win);
    #endif
    }
`;
  const AIR = `
    { vec3 r = reflect(-geometryViewDir, geometryNormal); float nv = saturate(dot(geometryNormal, geometryViewDir)), f = mF0 + (max(1. - mRough, mF0) - mF0) * pow(1. - nv, 5.); reflectedLight.indirectSpecular += mAir(dot(r, viewMatrix[1].xyz), mRough) * f * uEnv * (MK == 2 ? .5 : 1.); }
`;
  // The physical three.js material takes the roughness and the share of direct reflection from the surface, and calculates the rest itself (gfx-real.js).
  // Turf pile hardly shines at a low angle: the threads cover each other.
  const PHYSICAL = `
    { float r = clamp(mRough, .06, 1.); material.roughness = min(1., max(r, .0525) + geometryRoughness); material.specularColor = vec3(mF0); material.specularF90 = MK == 2 ? .12 : MK == 3 ? .35 : clamp(1.15 - r, .15, 1.); }
`;
  // The shadow of the wire and the net mesh. The shadow map does not see them: they are thinner than its pixel. The share comes from the lamps, weighted by their light.
  const WEAVE = `
    { vec3 l; float r, s = 0., w = 0.; for (int i = 0; i < 4; i++) { float e = beam(i, turfAt, l, r); if (e <= 0.) continue; e *= max(l.y, 0.); w += e; s += e * fence(turfAt, l, r, uLamp[i].w > .5, turfPx); } if (w > 0.) { s /= w; reflectedLight.directDiffuse *= s; reflectedLight.directSpecular *= s; } }
`;
  const swap = (s, a, b) => { if (!s.includes(a)) console.warn('gfx-materials: no insertion point for', a); return s.replace(a, () => b); };

  root.GfxMaterials = {
    async early(step) { for (const o of [saved, grass]) while (!o.next()) await step(); },
    KIND, LAND,
    create(world) {
      const kit = world.court0 || null;
      const ok = world.r.capabilities.isWebGL2, sky = [0, 1, 2, 3].map(() => new T.Color('#88a')), U = { uDetail: { value: null }, uGrass: { value: null }, uSky: { value: sky }, uEnv: { value: 0.45 }, uLand: { value: new T.Vector4() }, uTile: { value: 1 }, ...(kit && kit.U) };
      let on = false; const mine = new WeakSet(), kinds = new WeakMap();

      // The extension goes onto a material once and checks itself if the effect is on: then the order in which neighbour effects turn on is not important.
      function fit(m, kind) {
        if (mine.has(m)) return; mine.add(m); kinds.set(m, kind); const was = m.onBeforeCompile, key = m.customProgramCacheKey;
        m.onBeforeCompile = function (s, r) {
          was.call(this, s, r); if (!on) return; Object.assign(s.uniforms, U); const std = m.isMeshStandardMaterial, def = `#define MK ${kind}\n${std ? '#define STANDARD\n' : ''}`, name = std ? 'physical' : 'lambert';
          if (kind < 2) { s.vertexShader = swap(swap(def + s.vertexShader, '#include <common>', '#include <common>\nattribute vec2 suv; attribute vec4 surf; varying vec2 vSuv; varying vec4 vSurf;'), '#include <begin_vertex>', '#include <begin_vertex>\nvSuv = suv; vSurf = surf;'); }
          let f = swap(def + s.fragmentShader, `#include <lights_${name}_pars_fragment>`, `#include <lights_${name}_pars_fragment>` + PARS); f = swap(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + SURFACE); if (std) { s.fragmentShader = swap(f, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + PHYSICAL); if (kind === 2) s.fragmentShader = swap(s.fragmentShader, '#include <lights_fragment_end>', '#include <lights_fragment_end>' + WEAVE); return; } f = swap(f, '#include <lights_fragment_end>', '#include <lights_fragment_end>' + AIR);
          s.fragmentShader = swap(f, 'vec3 outgoingLight = reflectedLight.directDiffuse', 'vec3 outgoingLight = reflectedLight.directSpecular + reflectedLight.indirectSpecular + reflectedLight.directDiffuse');
        };
        m.customProgramCacheKey = function () { return key.call(this) + (on ? 'surface' + kind : ''); };
        m.dispose(); m.needsUpdate = true;
      }
      // Mesh → shader type: 0 merged, 1 players, 2 turf, 3 ground, 4 houses with windows.
      function treat(o) {
        const m = o.material; if (o.userData.land || !m || !m.isMeshLambertMaterial && !m.isMeshStandardMaterial) return; if (o === world.turf) return fit(m, 2); if (o === world.ball) return;
        const rec = seen.get(o.geometry.attributes.position); if (!rec) { if (m.map && m.vertexColors) fit(m, 3); return; }
        if (!o.isSkinnedMesh && m.map) return fit(m, 4); if (dress(o.geometry, world.solids.includes(o))) fit(m, o.isSkinnedMesh ? 1 : 0);
      }
      const all = f => world.scene.traverse(o => { if (o.isMesh) f(o); });
      function place(id, P) {
        const s = P.group.children.find(o => o.isMesh && o.material.isMeshBasicMaterial && o.material.fog === false && o.material.vertexColors), c = s && s.geometry.attributes.color;
        if (c) [0, 18, 24].forEach((row, i) => sky[i].setRGB(c.getX(row * 33), c.getY(row * 33), c.getZ(row * 33))); sky[3].set(P.hemi[1]).multiplyScalar(P.hemi[2] * 0.3);
        const l = LAND[id] || LAND.club; U.uLand.value.set(L[l[0]], l[2], l[3], l[4]); U.uTile.value = (id === 'roof' ? 4.8 : 4.75) / l[1];
      }
      return {
        U,
        setOn(v) {
          v = !!v && ok; if (v === on) return; on = v;
          if (on) { U.uDetail.value = detail(); U.uGrass.value = lawn(); U.uDetail.value.anisotropy = U.uGrass.value.anisotropy = Math.min(8, world.r.capabilities.getMaxAnisotropy()); all(treat); }
          else { for (const k of ['uDetail', 'uGrass']) { U[k].value.dispose(); U[k].value = null; } }
          const done = new Set(); all(o => { const m = o.material; if (mine.has(m) && !done.has(m)) { done.add(m); m.dispose(); m.needsUpdate = true; } });        // the old programs are released, the new ones are built in the next frame
        },
        onPlace(id, night, P) { place(id, P); if (on) P.group.traverse(o => { if (o.isMesh) treat(o); }); },
        onPeople() { if (on) all(treat); },       // the players are built again when the settings change
      };
    },
  };
})(self);
