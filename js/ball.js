/* Мяч для физического света: войлок со снимка, шов по настоящей кривой теннисного мяча, короткий ворс по краю и сжатие при касании.
   Вблизи мяч настоящего размера. Упрощённая графика рисует прежний мяч. */
(function (root) {
  'use strict';
  const T = root.THREE, PI = Math.PI, SEAM = { a: 0.75, b: 0.25, half: 0.062 };      // a + b = 1: шов лежит на сфере; half — половина ширины шва в радиусах
  const LAYERS = 7, FUZZ = 0.055;      // слоёв ворса и его длина в радиусах: чуть меньше двух миллиметров
  const LOOK = { felt: '#cfe02c', deep: '#8fa312', seam: '#e9ecd8', glow: 0.42, far: '#d9ea3c', light: '#8e9d16' };      // far и light — ровный яркий мяч издали: войлок там сливается в тусклое пятно, и мяч терялся бы на фоне

  const curve = t => [SEAM.a * Math.cos(t) + SEAM.b * Math.cos(3 * t), SEAM.a * Math.sin(t) - SEAM.b * Math.sin(3 * t), 2 * Math.sqrt(SEAM.a * SEAM.b) * Math.sin(2 * t)];
  const LINE = Array.from({ length: 180 }, (_, i) => curve(i / 180 * 2 * PI));
  // Расстояние от точки сферы до шва, в радиусах.
  function seam(x, y, z) { let m = 9; for (const p of LINE) { const d = (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2; if (d < m) m = d; } return Math.sqrt(m); }
  const REACH = 0.3;      // дальше этого расстояния карта шва не различает
  function seamMap(w, h) {
    const o = new Uint8Array(w * h * 4); for (let j = 0; j < h; j++) { const f = (j + 0.5) / h * PI, s = Math.sin(f), y = -Math.cos(f); for (let i = 0; i < w; i++) { const a = (i + 0.5) / w * 2 * PI - PI, q = (j * w + i) * 4; o[q] = o[q + 1] = o[q + 2] = Math.round(255 * Math.min(1, seam(s * Math.cos(a), y, s * Math.sin(a)) / REACH)); o[q + 3] = 255; } }
    const t = new T.DataTexture(o, w, h); t.wrapS = T.RepeatWrapping; t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t;
  }
  // Сфера и слои ворса над ней одной сеткой. lay: 0 — сам мяч, до 1 — кончики ворса.
  function geometry(r) {
    const s = new T.SphereGeometry(r, 40, 28), n = s.attributes.position.count, k = LAYERS + 1, I = s.index.array, p = new Float32Array(n * 3 * k), m = new Float32Array(n * 3 * k), lay = new Float32Array(n * k), ix = [];
    for (let l = 0; l < k; l++) { p.set(s.attributes.position.array, l * n * 3); m.set(s.attributes.normal.array, l * n * 3); lay.fill(l / LAYERS, l * n, (l + 1) * n); for (const i of I) ix.push(i + l * n); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(m, 3)); g.setAttribute('lay', new T.BufferAttribute(lay, 1)); g.setIndex(ix); g.parameters = { radius: r }; g.userData.body = I.length; g.userData.full = ix.length; s.dispose(); return g;
  }

  const VERT = `attribute float lay; varying vec3 vBall; varying float vLay; uniform vec4 uHit;`;
  const MOVE = `vBall = normal; vLay = lay; { float r = length(transformed), a = dot(uHit.xyz, transformed); transformed *= 1. + lay * ${FUZZ.toFixed(3)}; transformed += (transformed - uHit.xyz * a) * uHit.w * .45 - uHit.xyz * (a + r) * uHit.w; }`;
  const FRAG = `varying vec3 vBall; varying float vLay; uniform sampler2D uFelt, uSeam; uniform vec3 uCol, uDeep, uLine, uPlain, uLight; uniform float uGlow, uFar;
    // Войлок ложится с трёх сторон: на шаре так нет ни полюсов, ни складок.
    vec4 felt(vec3 p) { vec3 w = pow(abs(p), vec3(4.)); w /= w.x + w.y + w.z; return texture2D(uFelt, p.yz * .62) * w.x + texture2D(uFelt, p.zx * .62 + .37) * w.y + texture2D(uFelt, p.xy * .62 + .71) * w.z; }
    float line(vec3 p) { return textureLod(uSeam, vec2(atan(p.z, p.x) / 6.2831853 + .5, acos(clamp(-p.y, -1., 1.)) / 3.1415927), 0.).r * ${REACH.toFixed(2)}; }
    float grain(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    vec3 dent(vec3 p, vec3 n, float h) { vec3 x = dFdx(p), y = dFdy(p), a = cross(y, n), b = cross(n, x); float d = dot(x, a); vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(d) * n - g); }`;

  class Felt {
    constructor(world, court) {
      this.w = world; this.geo = geometry(root.Physics.BALL.r); this.plain = world.ball.geometry; this.hit = new T.Vector4(0, 1, 0, 0); this.q = new T.Quaternion(); const c = x => ({ value: new T.Color(x) });
      this.U = { uFelt: court.U.uFelt, uSeam: { value: seamMap(256, 128) }, uHit: { value: this.hit }, uCol: c(LOOK.felt), uDeep: c(LOOK.deep), uLine: c(LOOK.seam), uGlow: { value: LOOK.glow }, uFar: { value: 0 }, uPlain: c(LOOK.far), uLight: c(LOOK.light) };
    }
    // Мяч минует плёночную кривую: она бледнит жёлтое, и на фоне зданий он терялся.
    material() {
      const m = new T.MeshStandardMaterial({ roughness: 0.96, metalness: 0 }); m.toneMapped = false; m.customProgramCacheKey = () => 'felt';
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, this.U); const put = (k, a, b) => { s[k] = s[k].replace(a, b); };
        put('vertexShader', '#include <common>', '#include <common>\n' + VERT); put('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n' + MOVE);
        put('fragmentShader', '#include <common>', '#include <common>\n' + FRAG);
        put('fragmentShader', '#include <color_fragment>', `vec3 bp = normalize(vBall); float bd = line(bp), foot = length(fwidth(bp)), groove = 1. - smoothstep(${(SEAM.half * 0.8).toFixed(4)} - foot, ${(SEAM.half * 1.12).toFixed(4)} + foot, bd); vec4 ft = felt(bp);
          if (vLay > 0.) {      // волокна наклонены и редеют к концам; над швом их нет
            if (foot > .045 || bd < ${SEAM.half.toFixed(3)}) discard; vec3 q = floor((bp + vec3(.021, -.013, .017) * vLay * (ft.a * 2. - .6)) * 62.); if (grain(q) * .62 + ft.a * .38 < .34 + vLay * .5) discard;
          }
          diffuseColor.rgb = mix(mix(uDeep, uCol, smoothstep(.08, .58, ft.a + vLay * .35) * .75 + .25) * (.93 + .14 * ft.b), uLine * (.9 + .2 * (ft.b - .5)), groove); diffuseColor.rgb = mix(diffuseColor.rgb, uPlain, uFar * (1. - .35 * groove));`);
        put('fragmentShader', '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float near = 1. - smoothstep(.02, .07, foot); normal = dent(-vViewPosition, normal, ((ft.a - .5) * .0007 * (1. - groove) - groove * .0009) * near); }');
        // Флуоресцентный войлок сам отдаёт часть света, а ворс по краю ловит его против света.
        put('fragmentShader', '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(diffuseColor.rgb * uGlow * mix(1., .55, groove) * (1. + .5 * pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.)), uLight * 1.3, uFar);');
      };
      return this.m = m;
    }
    setOn(v) { const b = this.w.ball; this.w.fine = v; b.geometry = v ? this.geo : this.plain; }
    // Сжатие длится сотые доли секунды: видно в замедлении и в повторе. n — от поверхности к мячу.
    squash(n, k) { if (!n || k <= 0) { this.hit.w = 0; return; } const q = this.q.copy(this.w.ball.quaternion).invert(), v = this.v || (this.v = new T.Vector3()); v.set(n.x, n.y, n.z).normalize().applyQuaternion(q); this.hit.set(v.x, v.y, v.z, k); }
    // Издали ворс не различить: слои не рисуются, а цвет становится ровным и ярким.
    near(d) { const g = this.geo, k = Math.max(0, Math.min(1, (d - 1.6) / 2.6)); this.U.uFar.value = k * k * (3 - 2 * k); g.setDrawRange(0, d < 3.2 ? g.userData.full : g.userData.body); }
  }
  root.FeltBall = { create: (w, court) => new Felt(w, court), geometry, seam, curve, SEAM, LOOK, LAYERS };
  if (typeof module !== 'undefined') module.exports = root.FeltBall;
})(typeof self !== 'undefined' ? self : globalThis);
