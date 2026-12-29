/* Visible light beams: at night the floodlight cones in a light haze, by day a hardly visible haze towards the sun.
   The light along the view ray comes from a formula, not from steps: no noise, no bands, no flicker.
   At night there are two passes: a picture four times smaller, then an upscale. Where the depth or the light changes sharply
   (edges of players, posts, the ball), the point is calculated again exactly, so there are no halos. By day one pass is enough.
   The cones have no shadows on purpose: the shadow maps belong to two notional directional sources, not to these four lamps. */
(function (root) {
  'use strict';
  const T = root.THREE, STEP = 4;
  const NIGHT = {
    gain: 0.3,       // strength of the haze
    real: 0.3,       // its share in physical light: the air above the court is clear
    knee: 0.035,     // weak light is removed: black stays black
    top: 0.26,       // brightness limit right at the lamp
    half: 37,        // half of the cone angle, degrees
    back: 0.55,      // the tip of the cone is behind the panel: the panel has a size
    clear: 0.35, room: 0.7, // the haze is thinner around the ball and its trail: by what share and in what radius, metres
    ball: 3.2,       // in a beam the ball itself is lit more: on the light haze it is as easy to see as on the dark sky
    trail: 1.4,      // the trail is translucent and becomes pale on light haze: at night it is this many times denser
    aim: [0.62, 0.12]  // tilt of the axis from the vertical: to the middle of the court and to the net
  };
  // By day: color, strength, the distance at which the haze gets two thirds of its strength, the width of the spot around the sun in degrees, where you can see the sun (as disc in places.js).
  const DAY = { club: ['#ffe9c0', 0.05, 90, 38, [-25, 18]], sea: ['#fff0cf', 0.1, 80, 46, [25, 15]], roof: ['#ffe2b8', 0.08, 90, 42, [-24, 19]], peaks: ['#fff3dc', 0.06, 130, 34, [30, 21]] };

  const HEAD = `
    uniform highp sampler2D depth; uniform mat4 P, W; uniform vec3 eye; uniform ivec2 full;
    // A screen point → the view direction in the world and the distance to the surface. Panorama and usual camera, refer to lens.js.
    float look(ivec2 c, out vec3 d) {
      vec2 n = (vec2(c) + .5) / vec2(full) * 2. - 1.; float z = texelFetch(depth, c, 0).r * 2. - 1., w; vec3 v;
      if (P[0][3] > .5) { float x = n.x / P[0][0], y = n.y / P[1][1]; v = vec3(x, y, (P[0][1] * x * x + P[1][0] * y * y) * .25 - 1.); w = P[3][2] / (z - P[2][2]); }
      else { v = vec3((n.x + P[2][0]) / P[0][0], (n.y + P[2][1]) / P[1][1], -1.); w = P[3][2] / (z + P[2][2]); }
      float l = length(v); d = mat3(W) * v / l; return w * l;
    }`;
  /* One floodlight: tip A, axis a, cone edge c = cos of half the angle.
     The light at a point is ~ (cos θ − c) / r², the haze density grows from zero at the floor to one at the lamp. This product has an antiderivative. */
  const CONES = `
    uniform vec3 apex[4], axis[4], tint[4]; uniform vec4 q; uniform vec3 edge; // q: strength, threshold, limit, height; edge: cos, offset of the tip, blur
    float prim(float s, float h2, float h, float m, float k, float b0, float b1) {
      float R = sqrt(h2 + s * s), x = s / h;
      return m * b0 * s / (h2 * R) - (m * b1 + k * b0) / R + k * b1 * (asinh(x) - s / R) - edge.x * (b0 / h * atan(x) + b1 * .5 * log(h2 + s * s));
    }
    float cone(vec3 A, vec3 a, vec3 d, float dist) {
      vec3 o = eye - A; float b = dot(o, d), hh = max(0., dot(o, o) - b * b), k = dot(d, a), m = dot(o, a) - b * k, c2 = edge.x * edge.x, s0 = b, s1 = b + dist;
      float al = k * k - c2, be = m * k, ga = m * m - c2 * hh; if (abs(al) < 1e-4) al = al < 0. ? -1e-4 : 1e-4;
      float D = be * be - al * ga; if (D <= 0.) return 0.;
      float g = -(be + (be < 0. ? -1. : 1.) * sqrt(D)), r0 = g / al, r1 = abs(g) < 1e-9 ? r0 : ga / g, lo = min(r0, r1), hi = max(r0, r1);
      if (al < 0.) { s0 = max(s0, lo); s1 = min(s1, hi); } else if (k > 0.) s0 = max(s0, hi); else s1 = min(s1, lo);
      if (abs(k) > 1e-5) { float f = (edge.y - m) / k; if (k > 0.) s0 = max(s0, f); else s1 = min(s1, f); } else if (m < edge.y) return 0.;
      float b1 = d.y / q.w, b0 = (eye.y - d.y * b) / q.w; if (abs(d.y) > 1e-5) { float f = -b0 / b1; if (d.y > 0.) s0 = max(s0, f); else s1 = min(s1, f); }
      if (s1 <= s0 || m + k * (s0 + s1) * .5 < 0.) return 0.;
      float h2 = hh + edge.z, h = sqrt(h2), f = .5 - .5 * k;
      return max(0., prim(s1, h2, h, m, k, b0, b1) - prim(s0, h2, h, m, k, b0, b1)) / (1. - edge.x) * (.75 + f * f);   // the haze glows more towards the lamp
    }
    uniform vec4 ball, tail, keep; // ball: centre and radius; tail: end of the trail; keep: share, radius, brightness of the ball
    // How close the view ray is to the segment "ball to end of the trail".
    float room(vec3 d) {
      vec3 u = tail.xyz - ball.xyz, o = ball.xyz - eye; float a = dot(u, u), b = dot(u, d), g = a - b * b, t = g > 1e-4 ? clamp((b * dot(o, d) - dot(o, u)) / g, 0., 1.) : 0.; vec3 p = o + u * t, x = p - d * max(0., dot(p, d));
      return 1. - keep.x * exp(-dot(x, x) / (keep.y * keep.y));
    }
    vec3 light(vec3 d, float dist) {
      vec3 s = vec3(0.); for (int i = 0; i < 4; i++) s += tint[i] * cone(apex[i], axis[i], d, dist);
      s *= q.x * room(d); float v = max(s.r, max(s.g, s.b)); if (v < 1e-5) return vec3(0.);
      float u = v * v / (v + q.y); return s / v * q.z * (1. - exp(-u / q.z));
    }
    float inv(float dist) { return 1. / min(dist, 60.); }`;
  const SUN = `
    uniform vec3 sun, col; uniform vec3 q; // q: strength, distance, cos of the edge
    vec3 light(vec3 d, float dist) { float a = clamp((dot(d, sun) - q.z) / (1. - q.z), 0., 1.); return col * q.x * a * a * a * (1. - exp(-max(0., dist - 14.) / q.y)); }`;
  // Static grain smaller than one brightness step: without it you see rings on the dark sky.
  const GRAIN = 'vec3 grain(vec3 c) { float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; return max(vec3(0.), c + n * min(.0016, max(c.r, c.b) * .5)); }';
  const LOW = `void main() { vec3 d; float l = look(min(ivec2(gl_FragCoord.xy) * ${STEP} + ${STEP / 2}, full - 1), d); gl_FragColor = vec4(light(d, l), inv(l)); }`;
  const UP = `uniform highp sampler2D low; ${GRAIN}
    void main() {
      ivec2 c = ivec2(gl_FragCoord.xy), e = textureSize(low, 0) - 1; vec3 d; float l = look(c, d);
      vec2 p = max(vec2(0.), (vec2(c) - ${STEP / 2}.) / ${STEP}.), f = fract(p); ivec2 i = ivec2(p);
      vec4 a = texelFetch(low, min(i, e), 0), b = texelFetch(low, min(i + ivec2(1, 0), e), 0), g = texelFetch(low, min(i + ivec2(0, 1), e), 0), h = texelFetch(low, min(i + 1, e), 0), m = mix(mix(a, b, f.x), mix(g, h, f.x), f.y);
      vec4 lo = min(min(a, b), min(g, h)), hi = max(max(a, b), max(g, h)); float k = inv(l), w = hi.g - lo.g;
      vec3 r = abs(m.a - k) > .04 * k || w > .004 + .12 * hi.g ? light(d, l) : m.rgb;
      if (keep.z > 0. && distance(eye + d * l, ball.xyz) < ball.w) r += vec3(1., .95, .12) * keep.z * light(d, 60.).g;
      gl_FragColor = vec4(grain(r), 1.);
    }`;
  const ONE = `${GRAIN} void main() { vec3 d; float l = look(ivec2(gl_FragCoord.xy), d); gl_FragColor = vec4(grain(light(d, l)), 1.); }`;

  root.GfxLight = {
    NIGHT, DAY,
    create(world) {
      const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new T.Scene(), tri = new T.BufferGeometry(), size = new T.Vector2();
      tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const V3 = () => new T.Vector3(), four = () => [V3(), V3(), V3(), V3()];
      const share = { depth: { value: null }, P: { value: null }, W: { value: null }, eye: { value: V3() }, full: { value: size } };
      const cones = { apex: { value: four() }, axis: { value: four() }, tint: { value: four() }, q: { value: new T.Vector4() }, edge: { value: V3() }, low: { value: null }, ball: { value: new T.Vector4() }, tail: { value: new T.Vector4() }, keep: { value: new T.Vector4() } }, day = { sun: { value: V3() }, col: { value: new T.Color() }, q: { value: V3() } };
      const pass = (u, body) => new T.ShaderMaterial({ uniforms: { ...share, ...u }, depthTest: false, depthWrite: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: HEAD + body });
      const low = pass(cones, CONES + LOW), up = pass(cones, CONES + UP), one = pass(day, SUN + ONE), mesh = new T.Mesh(tri, one), fwd = V3(); mesh.frustumCulled = false; scene.add(mesh);
      let on = false, night = false, small = null, big = null, was = null;
      const free = () => { for (const t of [small, big]) if (t) t.dispose(); small = big = null; share.depth.value = cones.low.value = null; };
      const fit = (t, w, h) => { if (!t) return new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false }); if (t.width !== w || t.height !== h) t.setSize(w, h); return t; };
      const draw = (R, m, t) => { mesh.material = m; R.setRenderTarget(t); R.render(scene, cam); };
      const veil = world.trail.material.opacity, dense = () => { world.trail.material.opacity = on && night ? veil * NIGHT.trail : veil; };
      const follow = () => {
        const b = world.ball, t = world.trail, k = cones.keep.value; if (!b.visible) { k.set(0, 1, 0, 0); return; }
        const p = b.position; k.set(NIGHT.clear, NIGHT.room, NIGHT.ball, 0); cones.ball.value.set(p.x, p.y, p.z, b.geometry.parameters.radius * b.scale.x * 1.25); cones.tail.value.copy(cones.ball.value);
        if (t.visible || world.comet.visible) cones.tail.value.set(world.tail.x, world.tail.y, world.tail.z, 0);
      };
      const aim = place => {
        if (night) {
          const n = NIGHT, L = root.Places.POLES; cones.q.value.set(n.gain * (world.gfx && world.gfx.set.real ? n.real : 1), n.knee, n.top, L[0].y); cones.edge.value.set(Math.cos(n.half * Math.PI / 180), n.back, 0.02);
          L.forEach((p, i) => { const a = cones.axis.value[i].set(-p.s * Math.sin(n.aim[0]), -Math.cos(n.aim[0]), -Math.sign(p.z) * n.aim[1]).normalize(), c = new T.Color(p.s < 0 ? '#ffedcf' : '#e6eeff'); cones.apex.value[i].set(p.x - p.s * 0.52, p.y, p.z).addScaledVector(a, -n.back); cones.tint.value[i].set(c.r, c.g, c.b); });
        } else {
          const s = DAY[place.place] || DAY.club, d = place.disc || s[4], a = d[0] * Math.PI / 180, e = d[1] * Math.PI / 180;
          day.sun.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); day.col.value.set(s[0]); day.q.value.set(s[1], s[2], Math.cos(s[3] * Math.PI / 180));
        }
      };
      return {
        passes: () => on ? [low, up, one].map(m => ({ mesh: new T.Mesh(tri, m) })) : [],
        setOn(v) { on = !!v; if (was) aim(was); dense(); if (!on) free(); },
        onPlace(place, dark, P) { night = dark; const T0 = root.GfxReal && root.GfxReal.TURN[place]; aim(was = { place, disc: world.gfx && world.gfx.set.real && T0 ? [T0.day, root.SKIES.day.bright[1]] : P.disc }); dense(); if (night !== !!small) free(); },
        render(R, rt, c) {
          if (!on || !R.capabilities.isWebGL2 || !rt.depthTexture || night && world.above) return null;      // from above the beams would shine against the view and cover the court
          if (!night && fwd.set(0, 0, -1).transformDirection(c.matrixWorld).dot(day.sun.value) < -0.6) return null;   // the sun is far behind
          const old = R.getRenderTarget(); share.depth.value = rt.depthTexture; share.P.value = c.projectionMatrix; share.W.value = c.matrixWorld; share.eye.value.setFromMatrixPosition(c.matrixWorld); size.set(rt.width, rt.height); big = fit(big, rt.width, rt.height);
          if (night) { follow(); small = fit(small, Math.ceil(rt.width / STEP), Math.ceil(rt.height / STEP)); cones.low.value = small.texture; draw(R, low, small); draw(R, up, big); } else draw(R, one, big);
          R.setRenderTarget(old); return big.texture;
        }
      };
    }
  };
})(self);
