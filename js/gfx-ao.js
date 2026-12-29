/* Shading in corners and under objects: almost no diffuse light gets there.
   It is calculated from the depth of the finished frame at half size, then smoothed with a check of the depth, so that the shadow does not leak over the edge of an object.
   It also works in the panorama: a screen point goes into camera space by the inverse of its projection (lens.js). */
(function (root) {
  'use strict';
  const T = root.THREE, K = { radius: 0.55, power: 1.15, bias: 0.018, far: 34, taps: 12 };
  const HEAD = `uniform highp sampler2D depth; uniform mat4 P; uniform ivec2 full;
    vec3 spot(ivec2 c) {
      c = clamp(c, ivec2(0), full - 1); vec2 n = (vec2(c) + .5) / vec2(full) * 2. - 1.; float z = texelFetch(depth, c, 0).r * 2. - 1.;
      if (P[0][3] > .5) { float w = P[3][2] / (z - P[2][2]), x = n.x / P[0][0], y = n.y / P[1][1]; return vec3(x, y, (P[0][1] * x * x + P[1][0] * y * y) * .25 - 1.) * w; }
      return vec3((n.x + P[2][0]) / P[0][0], (n.y + P[2][1]) / P[1][1], -1.) * (P[3][2] / (z + P[2][2]));
    }`;
  const MAIN = `${HEAD} uniform vec4 k; // radius, strength, threshold, distance limit
    void main() {
      ivec2 c = ivec2(gl_FragCoord.xy) * 2; vec3 p = spot(c); float l = length(p); if (l > k.w) { gl_FragColor = vec4(1., l, 0., 1.); return; }
      // normal from the neighbours: on each side we take the one that is closer in depth. At the edge of the picture only one neighbour exists: the other one is the point itself and gives no direction
      vec3 a = spot(c + ivec2(1, 0)) - p, b = p - spot(c - ivec2(1, 0)), d = spot(c + ivec2(0, 1)) - p, e = p - spot(c - ivec2(0, 1));
      vec3 n = normalize(cross(c.x < 1 || c.x + 1 < full.x && dot(a, a) < dot(b, b) ? a : b, c.y < 1 || c.y + 1 < full.y && dot(d, d) < dot(e, e) ? d : e));
      float w = P[0][3] > .5 ? (sqrt(p.z * p.z + P[0][1] * p.x * p.x + P[1][0] * p.y * p.y) - p.z) * .5 : -p.z, r = min(k.x * P[1][1] / w * .5 * float(full.y), float(full.y) * .22), turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0.;
      if (r < 2.) { gl_FragColor = vec4(1., l, 0., 1.); return; }
      for (int i = 0; i < ${K.taps}; i++) {
        float q = (float(i) + .5) / ${K.taps}., g = float(i) * 2.399963 + turn; vec3 v = spot(c + ivec2(q * r * vec2(cos(g), sin(g)))) - p; float vv = dot(v, v), f = max(0., 1. - vv / (k.x * k.x));
        s += f * f * max(0., dot(v, n) - k.z - l * .0012) / (sqrt(vv) + .02);
      }
      gl_FragColor = vec4(clamp(1. - s * k.y * 2. / ${K.taps}. * 1.6, 0., 1.) , l, 0., 1.);
      gl_FragColor.r = mix(gl_FragColor.r, 1., smoothstep(k.w * .6, k.w, l));
    }`;
  const BLUR = `uniform highp sampler2D map; uniform ivec2 way;
    void main() { ivec2 c = ivec2(gl_FragCoord.xy), e = textureSize(map, 0) - 1; vec2 m = texelFetch(map, c, 0).rg; float s = m.r, w = 1.;
      for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 t = texelFetch(map, clamp(c + way * i, ivec2(0), e), 0).rg; float k = exp(-float(i * i) * .16) * max(0., 1. - abs(t.g - m.g) / (.02 * m.g + .03)); s += t.r * k; w += k; }
      gl_FragColor = vec4(s / w, m.g, 0., 1.); }`;
  root.GfxAo = {
    K,
    create() {
      const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new T.Scene(), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const pass = (fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false });
      const main = pass(MAIN, { depth: { value: null }, P: { value: null }, full: { value: new T.Vector2() }, k: { value: new T.Vector4(K.radius, K.power, K.bias, K.far) } }), blur = pass(BLUR, { map: { value: null }, way: { value: new T.Vector2() } }), tri = new T.Mesh(g, main); tri.frustumCulled = false; scene.add(tri);
      let on = false, a = null, b = null; const free = () => { for (const t of [a, b]) if (t) t.dispose(); a = b = null; }, draw = (R, m, to) => { tri.material = m; R.setRenderTarget(to); R.render(scene, cam); };
      const make = (w, h) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false });
      return {
        passes: () => on ? [main, blur].map(m => ({ mesh: new T.Mesh(g, m) })) : [],
        setOn(v) { on = !!v; if (!on) free(); }, onPlace() {},
        render(R, rt, c) {
          if (!on || !rt.depthTexture) return null; const w = Math.ceil(rt.width / 2), h = Math.ceil(rt.height / 2), old = R.getRenderTarget(); if (!a) { a = make(w, h); b = make(w, h); } else if (a.width !== w || a.height !== h) { a.setSize(w, h); b.setSize(w, h); }
          const u = main.uniforms; u.depth.value = rt.depthTexture; u.P.value = c.projectionMatrix; u.full.value.set(rt.width, rt.height); draw(R, main, a);
          blur.uniforms.map.value = a.texture; blur.uniforms.way.value.set(1, 0); draw(R, blur, b); blur.uniforms.map.value = b.texture; blur.uniforms.way.value.set(0, 1); draw(R, blur, a); R.setRenderTarget(old); return a.texture;
        },
      };
    },
  };
})(self);
