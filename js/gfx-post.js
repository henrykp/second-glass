/* The last step of the frame: bloom, color grading and output to the screen.
   Only things that give light have bloom. Brightness alone cannot tell a lamp from a white line, so the sources are drawn separately into a small mask:
   red, green and blue are lamps, windows, the moon and the sun, alpha is the ball. Hidden parts are cut by the depth of the main frame.
   A chain of downscales and upscales blurs the mask. Bloom, beams and color are combined in one pass. */
(function (root) {
  'use strict';
  const T = root.THREE, FS = 'varying vec2 u; void main() { u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

  /* Strength of the sources in the mask. */
  const EMIT = { flood: 6.5, lamp: 5, pane: 0.45, glitter: 0.12, city: 0.65, moon: 1.1, sun: 0.8, ball: [0.35, 0.22] };   // ball: by day, at night
  /* Blur: the share of a level depends on its width s in fractions of the frame height. near is right at the source, wide is the distant halo, size is where it ends. */
  const BLUR = { day: { near: 0.1, wide: 0.05, size: 0.05 }, night: { near: 0.2, wide: 0.13, size: 0.14 }, ball: { near: 0.5, wide: 0.12, size: 0.008 } };
  const BALL = new T.Color('#d3e022');

  /* Color of the location. lift: shadows, gamma: midtones, gain: highlights, con: contrast around mid, sat: saturation of pale colors, vig: darker corners. All in screen values. */
  const LOOKS = {
    club: { day: { lift: [0.002, 0, -0.006], gamma: [1.03, 1.01, 0.985], gain: [1, 0.995, 0.982], con: 0.14, sat: 0.12, vig: 0.05 }, night: { lift: [-0.012, 0.001, 0.006], gamma: [0.99, 0.985, 0.98], gain: [1, 0.993, 0.975], con: 0.15, sat: 0.12, vig: 0.08 } },
    sea: { day: { lift: [0, 0.005, 0.01], gamma: [1.02, 1.035, 1.045], gain: [1, 0.995, 0.985], con: 0.1, sat: 0.12, vig: 0.03 }, night: { lift: [-0.014, 0.003, 0.008], gamma: [0.98, 0.99, 0.99], gain: [1, 0.993, 0.98], con: 0.15, sat: 0.12, vig: 0.08 } },
    roof: { day: { lift: [-0.008, 0, 0.012], gamma: [0.985, 1, 1.025], gain: [1, 0.994, 0.98], con: 0.14, sat: 0.1, vig: 0.05 }, night: { lift: [-0.014, 0.001, 0.01], gamma: [0.97, 0.985, 1], gain: [1, 0.99, 0.97], con: 0.15, sat: 0.16, vig: 0.08 } },
    peaks: { day: { lift: [-0.01, -0.006, 0], gamma: [1, 1.005, 1.01], gain: [1, 0.998, 0.99], con: 0.17, sat: 0.12, vig: 0.05 }, night: { lift: [-0.016, 0, 0.006], gamma: [0.98, 0.985, 0.985], gain: [1, 0.993, 0.98], con: 0.13, sat: 0.12, vig: 0.08 } },
  };

  // In physical light the curve and the real light already gave the color: only a light correction is left.
  const REAL = { day: { lift: [0, 0, 0.002], gamma: [1, 1, 1], gain: [1, 1, 0.995], con: 0.06, sat: 0.05, vig: 0.02 }, night: { lift: [-0.004, 0, 0.004], gamma: [1, 1, 1], gain: [1, 0.998, 0.99], con: 0.07, sat: 0.05, vig: 0.04 } };

  // The vertices of the sources go through the same shader pieces as the scene: in the panorama the mask lies exactly on the picture.
  const EV = 'varying vec3 vC; varying vec2 vU; varying float vF, vW, vB; uniform float mode; uniform vec4 K; uniform vec3 fog; void main() {\n#include <begin_vertex>\n#include <project_vertex>\n' +
    `vU = uv; vW = gl_Position.w; vF = 1.; vC = vec3(0.); vB = 0.;
    if (mode < 1.5) vF = 1. - smoothstep(fog.x, fog.y, -mvPosition.z);
    #ifdef USE_COLOR
      vec3 p = position, a = abs(p); bool pane = distance(color, vec3(1., .623, .235)) < .02 || distance(color, vec3(1., .791, .479)) < .02;
      vB = p.y > 5. && a.x < 6. && a.x > 4.6 && abs(a.z - 6.) < 1.2 ? 1. : 0.;      // a floodlight panel shines only down
      vC = color * (p.y < -3. && p.y > -3.4 ? K.w : vB > .5 ? K.x : pane ? K.z : K.y);
    #endif
    }`;
  const EF = `varying vec3 vC; varying vec2 vU; varying float vF, vW, vB; uniform float mode, power; uniform vec2 px, lens; uniform highp sampler2D depth; uniform sampler2D map;
    float seen(vec2 q) { float w = lens.y / (texture2D(depth, q).r * 2. - 1. - lens.x); return step(vW, w * 1.004 + .03); }
    void main() {
      if (vB > .5 && !gl_FrontFacing) discard;
      vec2 q = gl_FragCoord.xy * 2. * px, h = px * .5; float s = (seen(q - h) + seen(q + h) + seen(q + vec2(h.x, -h.y)) + seen(q + vec2(-h.x, h.y))) * .25 * vF;
      if (mode < .5) gl_FragColor = vec4(vC * s, 0.);
      else if (mode < 1.5) gl_FragColor = vec4(texture2D(map, vU).rgb * power * s, 0.);
      else if (mode < 2.5) { vec4 t = texture2D(map, vU); gl_FragColor = vec4(t.rgb * smoothstep(.6, .95, t.a) * power * s, 0.); }
      else gl_FragColor = vec4(0., 0., 0., power * s);
    }`;
  // Downscale: thirteen points in five groups. In the first step a bright group weighs less, so that a small lamp does not flicker.
  const DOWN = `varying vec2 u; uniform highp sampler2D map; uniform vec2 px;
    vec4 t(float x, float y) { return texture2D(map, u + px * vec2(x, y)); }
    void main() {
      vec4 a = t(-2., 2.), b = t(0., 2.), c = t(2., 2.), d = t(-2., 0.), e = t(0., 0.), f = t(2., 0.), g = t(-2., -2.), h = t(0., -2.), i = t(2., -2.), j = t(-1., 1.), k = t(1., 1.), l = t(-1., -1.), m = t(1., -1.);
      vec4 A = (j + k + l + m) * .25, B = (a + b + d + e) * .25, C = (b + c + e + f) * .25, D = (d + e + g + h) * .25, E = (e + f + h + i) * .25;
      #ifdef FIRST
        vec3 o = vec3(.33); float v = .5 / (1. + .25 * dot(A.rgb, o)), x = .125 / (1. + .25 * dot(B.rgb, o)), y = .125 / (1. + .25 * dot(C.rgb, o)), z = .125 / (1. + .25 * dot(D.rgb, o)), w = .125 / (1. + .25 * dot(E.rgb, o));
        gl_FragColor = (A * v + B * x + C * y + D * z + E * w) / (v + x + y + z + w);
      #else
        gl_FragColor = A * .5 + (B + C + D + E) * .125;
      #endif
    }`;
  const UP = `varying vec2 u; uniform highp sampler2D map; uniform vec2 px; uniform vec4 k;
    vec4 t(float x, float y) { return texture2D(map, u + px * vec2(x, y)); }
    void main() { gl_FragColor = k * (t(0., 0.) * 4. + (t(1., 0.) + t(-1., 0.) + t(0., 1.) + t(0., -1.)) * 2. + t(1., 1.) + t(-1., 1.) + t(1., -1.) + t(-1., -1.)) / 16.; }`;
  const MIX = `varying vec2 u; uniform highp sampler2D map, rays, glow, shade; uniform vec4 gk; uniform vec3 ball, lift, gam, gain; uniform vec4 look; uniform float aspect;
    vec3 enc(vec3 c) { return mix(pow(max(c, vec3(0.)), vec3(.41666)) * 1.055 - .055, c * 12.92, vec3(lessThanEqual(c, vec3(.0031308)))); }
    vec3 dec(vec3 c) { return mix(pow(max(c, vec3(0.)) * .9478672986 + .0521327014, vec3(2.4)), c * .0773993808, vec3(lessThanEqual(c, vec3(.04045)))); }
    void main() {
      vec3 c = texture2D(map, u).rgb;
      #if defined(BLOOM) || defined(RAYS) || defined(AO)
        #ifdef ENCODED
          c = dec(c);
        #endif
        #ifdef AO
          { float k = texture2D(shade, u).r, y = dot(c, vec3(.2126, .7152, .0722)); c *= mix(k, 1., smoothstep(.25, .9, y) * .7); }      // an area in bright direct light becomes dark less
        #endif
        vec3 a = vec3(0.);
        #ifdef BLOOM
          vec4 g = texture2D(glow, u); a += g.rgb * gk.rgb * (1. - .9 * min(1., g.a * 1.7)) + ball * g.a * gk.a;      // the bloom of others goes out at the ball: against a lamp it is as easy to see as without the effect
        #endif
        #ifdef RAYS
          a += texture2D(rays, u).rgb;
        #endif
        c = min(c, 1.); c += (1. - exp(-a)) * (1. - c);      // white stays white and does not burn out, no matter how much light is added
        c = enc(c);
      #elif !defined(ENCODED)
        c = enc(c);
      #endif
      #ifdef GRADE
        c = clamp(c, 0., 1.); c = pow(clamp((c + lift * (1. - c)) * gain, 0., 1.), gam);
        c += look.x * 4. * c * (1. - c) * (c - look.y);
        float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1. + look.z * (1. - smoothstep(.2, .5, hi - lo)));
        vec2 v = (u - .5) * vec2(min(aspect, 1.6) / 1.6, 1.); c *= 1. - look.w * smoothstep(.12, .5, dot(v, v));
      #endif
      #if defined(BLOOM) || defined(RAYS) || defined(GRADE)
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;      // a half step of the screen against bands on the night sky
      #endif
      gl_FragColor = vec4(c, 1.);
    }`;

  class Post {
    constructor(world) {
      this.w = world; this.on = { bloom: false, grade: false }; this.where = null; this.mix = {}; this.sources = []; this.levels = [];
      this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new T.Scene(); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      this.tri = new T.Mesh(g, null); this.tri.frustumCulled = false; this.scene.add(this.tri); this.scene.matrixWorldAutoUpdate = false;
      const v = () => ({ value: null }); this.u = { map: v(), rays: v(), glow: v(), shade: v(), gk: { value: new T.Vector4() }, ball: { value: BALL }, lift: { value: new T.Vector3() }, gam: { value: new T.Vector3() }, gain: { value: new T.Vector3() }, look: { value: new T.Vector4() }, aspect: { value: 1 } };
    }
    pass(fragmentShader, uniforms, more) { return new T.ShaderMaterial({ vertexShader: FS, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more }); }
    setOn(o) {
      const n = this.on; if (!!o.bloom === n.bloom && !!o.grade === n.grade) return; const was = n.bloom; n.bloom = !!o.bloom; n.grade = !!o.grade;
      for (const k in this.mix) this.mix[k].dispose(); this.mix = {};
      if (n.bloom && !was) this.start(); else if (!n.bloom && was) this.stop();
    }
    onPlace(place, night) {
      this.where = { place, night }; const real = this.w.gfx && this.w.gfx.set.real, L = (real ? REAL : LOOKS[place] || LOOKS.club)[night ? 'night' : 'day'], u = this.u;
      u.lift.value.fromArray(L.lift); u.gam.value.set(1 / L.gamma[0], 1 / L.gamma[1], 1 / L.gamma[2]); u.gain.value.fromArray(L.gain); u.look.value.set(L.con, 0.46, L.sat, L.vig);
      if (this.on.bloom) { this.gather(); this.W = 0; }
    }

    /* ---------- Bloom ---------- */
    start() {
      const px = this.px = { value: new T.Vector2() }, lens = this.lens = { value: new T.Vector2() }, depth = this.depth = { value: null }; this.fog = { value: new T.Vector3() }; this.shared = { px, lens, depth, fog: this.fog };
      this.em = new T.Scene(); this.em.matrixWorldAutoUpdate = false; this.mask = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4, depthBuffer: false });
      const d = () => ({ map: { value: null }, px: { value: new T.Vector2() } }); this.first = this.pass(DOWN, d(), { defines: { FIRST: 1 } }); this.down = this.pass(DOWN, d());
      this.up = this.pass(UP, { ...d(), k: { value: new T.Vector4() } }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true });
      // The sources change with the surroundings, which can load after the picture is ready. These two are never drawn: they keep the programs, so that new sources do not build them inside a frame.
      this.held = [0, 1].map(mode => new T.Mesh(this.tri.geometry, this.source(mode, 1))); this.W = 0; this.gather();
    }
    stop() { this.drop(); for (const o of this.held) o.material.dispose(); this.held = []; this.mask.dispose(); for (const m of [this.first, this.down, this.up]) m.dispose(); for (const l of this.levels) l.dispose(); this.levels = []; this.em = this.mask = this.first = this.down = this.up = this.shared = null; this.u.glow.value = null; }
    drop() { for (const s of this.sources) { s.o.material.dispose(); this.em.remove(s.o); } this.sources = []; }
    source(mode, power) { return new T.ShaderMaterial({ vertexShader: EV, fragmentShader: EF, uniforms: { ...this.shared, mode: { value: mode }, power: { value: power }, K: { value: new T.Vector4(EMIT.flood, EMIT.lamp, EMIT.pane, EMIT.glitter) }, map: { value: null } }, side: T.DoubleSide, depthTest: false, depthWrite: false, vertexColors: mode === 0 }); }
    // The sources take the scene geometry as it is, only their shader and strength are their own.
    gather() {
      this.drop(); if (!this.where) return; const w = this.w, night = this.where.night, add = (src, mode, power) => {
        const o = new T.Mesh(src.geometry, this.source(mode, power));
        o.frustumCulled = false; o.matrixAutoUpdate = false; o.matrixWorld = src.matrixWorld; this.em.add(o); this.sources.push({ o, src, mode });
      };
      for (const g of [w.around, w.land]) if (g) g.traverse(o => { if (!o.isMesh || o.userData.gone) return; const m = o.material; if (m.emissiveMap) add(o, 1, EMIT.city); else if (m.isMeshBasicMaterial && m.map && !m.fog) add(o, 2, night ? EMIT.moon : EMIT.sun); else if (m.isMeshBasicMaterial && m.vertexColors && m.fog) add(o, 0, 1); });
      add(w.ball, 3, 1);
    }
    share(b, s) { return b.near * Math.exp(-s / (b.size * 0.15)) + b.wide * Math.exp(-s / b.size); }
    // The widest level is always about ten pixels high: the halo is the same at any resolution.
    fit(x, y) {
      if (this.W === x && this.H === y) return; this.W = x; this.H = y; const hx = Math.max(1, Math.ceil(x / 2)), hy = Math.max(1, Math.ceil(y / 2)), n = Math.max(2, Math.min(8, Math.round(Math.log2(y / 40)) + 1)); this.mask.setSize(hx, hy);
      while (this.levels.length > n) this.levels.pop().dispose();
      for (let i = 0, a = hx, b = hy; i < n; i++) { a = Math.max(1, Math.ceil(a / 2)); b = Math.max(1, Math.ceil(b / 2)); if (this.levels[i]) this.levels[i].setSize(a, b); else this.levels.push(new T.WebGLRenderTarget(a, b, { type: T.HalfFloatType, depthBuffer: false })); }
      const c = BLUR[this.where && this.where.night ? 'night' : 'day'], k = i => { const s = 4 * 2 ** i / y; return [this.share(c, s), this.share(BLUR.ball, s)]; };
      this.k = this.levels.map((l, i) => { const a = k(i), b = k(i + 1); return new T.Vector4(b[0] / a[0], b[0] / a[0], b[0] / a[0], b[1] / a[1]); }); const a = k(0); this.u.gk.value.set(a[0], a[0], a[0], a[1] * EMIT.ball[this.where && this.where.night ? 1 : 0]);
    }
    draw(R, m, to) { this.tri.material = m; R.setRenderTarget(to); R.render(this.scene, this.cam); }
    bloom(R, rt) {
      const w = this.w, P = w.cam.projectionMatrix.elements, L = this.levels, n = L.length, alpha = R.getClearAlpha(), f = w.scene.fog;
      this.px.value.set(1 / rt.width, 1 / rt.height); this.depth.value = rt.depthTexture; this.lens.value.set(Math.abs(P[10]), P[14]); this.fog.value.set(f.near, f.far, 0);
      for (const s of this.sources) { const m = s.src.material; s.o.visible = s.src.visible; s.o.geometry = s.src.geometry; if (s.mode === 1) s.o.material.uniforms.map.value = m.emissiveMap; else if (s.mode === 2) s.o.material.uniforms.map.value = m.map; }
      R.setClearAlpha(0); R.setRenderTarget(this.mask); R.render(this.em, w.cam); R.setClearAlpha(alpha);
      R.autoClear = false; let src = this.mask;
      for (let i = 0; i < n; i++) { const m = i ? this.down : this.first; m.uniforms.map.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); this.draw(R, m, L[i]); src = L[i]; }
      for (let i = n - 2; i >= 0; i--) { const u = this.up.uniforms; src = L[i + 1]; u.map.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.k.value.copy(this.k[i]); this.draw(R, this.up, L[i]); }
      R.autoClear = true; this.u.glow.value = L[0].texture;
    }

    // The output program: the bits of key are bloom, color, beams, screen colors, darker corners.
    blend(key) { const defines = {}; ['BLOOM', 'GRADE', 'RAYS', 'ENCODED', 'AO'].forEach((k, i) => { if (key & 1 << i) defines[k] = 1; }); return this.mix[key] = this.mix[key] || this.pass(MIX, this.u, { defines }); }
    // What draws the passes: to prepare the programs in advance. A frame can have no beams, so the output is needed in two variants.
    passes(s) { const L = [], put = (m, screen) => L.push({ screen, mesh: new T.Mesh(this.tri.geometry, m) }); if (this.on.bloom) { for (const m of [this.first, this.down, this.up]) put(m); for (const x of this.sources) L.push({ mesh: x.o }); for (const o of this.held) L.push({ mesh: o }); } const k = (this.on.bloom ? 1 : 0) + (this.on.grade ? 2 : 0) + 8 + (s.ao ? 16 : 0); put(this.blend(k), true); if (s.light) put(this.blend(k + 4), true); return L; }
    // rays: additional light in linear values, or null
    render(R, rt, rays, shade) {
      const { bloom, grade } = this.on, enc = rt.texture.colorSpace === T.SRGBColorSpace, key = (bloom ? 1 : 0) + (grade ? 2 : 0) + (rays ? 4 : 0) + (enc ? 8 : 0) + (shade ? 16 : 0), u = this.u; let m = this.mix[key];
      if (!m) m = this.blend(key);
      if (bloom) { this.fit(rt.width, rt.height); this.bloom(R, rt); }
      u.map.value = rt.texture; u.rays.value = rays || null; u.shade.value = shade || null; u.aspect.value = rt.width / rt.height; this.draw(R, m, null);
    }
  }
  root.GfxPost = { create: w => new Post(w), EMIT, BLUR, LOOKS };
})(self);
