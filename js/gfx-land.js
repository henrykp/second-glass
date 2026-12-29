/* Surroundings in physical light: ground, houses, trees, distant view, water and the neighbour courts. The shapes are in land.js, the photos in js/land/*.js. They load one by one, only those that this location needs.
   A tree is a picture of a model with millions of triangles: the plane turns to the camera, but the light on it is real and follows the tilt of each leaf. The palms are cut out of a photo.
   The distant view is a strip of a panoramic photo without its sky: we have our own sky. The neighbour courts have the same shape as the main one, but their light is calculated separately and without shadow maps.
   The simple surroundings from places.js stay ready: they show on the basic level, before the photos load and if the photos do not load. */
(function (root) {
  'use strict';
  const T = root.THREE, PI = Math.PI, V = (x, y, z) => new T.Vector3(x, y, z), HALF = 48, MASK = 1024;
  const LOOK = {
    // far: brightness and tint of the distant photo, haze: share of haze on it, town: lights in the distant houses; fog: where the haze begins and ends for the rest, in metres
    evening: { far: [0.032, 0.042, 0.072], haze: 0.2, town: 1, fog: [40, 420], lamp: '#ffe2ae', glim: 1.15, leaf: 1.6, deep: [0.05, 0.066, 0.105] },
    day: { far: [0.92, 0.9, 0.86], haze: 0.16, town: 0, fog: [60, 520], lamp: '#efe9dc', glim: 0, leaf: 1.75, deep: [0.1, 0.27, 0.36] },
  };
  const { LIGHT, GRID, SHADE } = root.GfxCourt;
  const OUT = `
    uniform vec4 uHaze; uniform vec2 uFog;
    vec3 screen(vec3 c) {
      #ifdef TONE_MAPPING
        c = toneMapping(c);
      #endif
      return linearToOutputTexel(vec4(c, 1.)).rgb; }
    vec3 misty(vec3 c, float d) { return mix(c, uHaze.rgb, clamp((d - uFog.x) / (uFog.y - uFog.x), 0., 1.)); }`;
  const HEAVEN = `uniform sampler2D uSkyMap; uniform vec3 uGround, uDome;
    vec3 heaven(vec3 d, float lod) { float v = 1. - acos(clamp(d.y, -1., 1.)) / uDome.z; vec3 y = textureLod(uSkyMap, vec2(uDome.x - atan(d.z, -d.x) / 6.2831853, max(v, .02)), lod).rgb; return mix(uGround, y / max(vec3(.012), 1. - y) * uDome.y, smoothstep(-.03, .02, d.y)); }`;
  const HASH = 'float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }';
  const PLACE = `
    #include <clipping_planes_pars_vertex>
    varying vec3 vP;`, PUT = `
      #include <project_vertex>
      #include <clipping_planes_vertex>
`, CUT = '\n#include <clipping_planes_pars_fragment>\n', CUTS = '\n#include <clipping_planes_fragment>\n';

  /* ---------- Plants ---------- */
  const TREE_V = `attribute vec2 off; attribute vec3 glim; attribute vec4 tint; varying vec2 vU; varying vec3 vR, vS, vF, vG; varying vec4 vT; ${PLACE}
    void main() { vU = uv; vT = tint; vG = glim; vec3 d = cameraPosition - position; float h = max(length(d.xz), .01), e = max(atan(d.y - off.y * .5, h), 0.) * .5; vec3 f = vec3(d.x, 0., d.z) / h;
      vR = vec3(f.z, 0., -f.x); vS = vec3(0., cos(e), 0.) - f * sin(e); vF = cross(vR, vS); vec3 transformed = position + vR * off.x + vS * off.y; vP = transformed; ${PUT} }`;
  const TREE_F = `uniform sampler2D tC, tN; uniform vec2 uSize; uniform float uLeaf; varying vec2 vU; varying vec3 vP, vR, vS, vF, vG; varying vec4 vT; ${CUT} ${LIGHT} ${OUT}
    void main() { ${CUTS}
      vec4 c = texture2D(tC, vU); vec2 q = vU * uSize, qx = dFdx(q), qy = dFdy(q); float lod = max(0., .5 * log2(max(dot(qx, qx), dot(qy, qy)))), a = c.a * (1. + lod * .22); a = clamp((a - .5) / max(fwidth(a), .05) + .5, 0., 1.); if (a < .02) discard;
      vec3 d = texture2D(tN, vU).rgb; vec2 s = (d.xy * 2. - 1.) * vec2(vT.w, 1.); vec3 n = normalize(vR * s.x + vS * s.y + vF * sqrt(max(.04, 1. - dot(s, s))));
      float leaf = smoothstep(-.005, .05, c.g - max(c.r * .92, c.b)), open = d.z; vec3 k = c.rgb * vT.rgb * uLeaf, sum = k * air(n.y) * mix(.22, 1.15, open), l; float r;
      for (int i = 0; i < 4; i++) { float e = beam(i, vP, l, r); if (e <= 0.) continue; float x = dot(n, l), seen = smoothstep(.12, .7, open); sum += uBeam * e * (k * mix(max(x, 0.), clamp(x * .62 + .3, 0., 1.), leaf) * mix(.18, 1., seen) + k * vec3(1.15, 1.25, .45) * leaf * .42 * max(dot(l, -vF), 0.) * mix(.3, 1., open)); }
      sum += k * vG * mix(.4, 1., open); gl_FragColor = vec4(screen(misty(sum, length(cameraPosition - vP))), a); }`;

  /* ---------- Windows: behind the glass there is a room calculated along the ray ---------- */
  const PANE_V = `attribute vec3 color; varying vec2 vU; varying vec3 vN, vD; ${PLACE} void main() { vU = uv; vN = normal; vD = color; vec3 transformed = position; vP = position; ${PUT} }`;
  const PANE_F = `uniform float uNight; varying vec2 vU; varying vec3 vP, vN, vD; ${CUT} ${LIGHT} ${OUT} ${HEAVEN} ${HASH}
    void main() { ${CUTS}
      vec3 n = normalize(vN), v = vP - cameraPosition; float far = length(v); v /= far; vec3 t = normalize(cross(vec3(0., 1., 0.), n)); vec3 d = vec3(dot(v, t), v.y, max(dot(v, -n), .02)); float w = vD.x * 8., h = vD.y * 8., id = vD.z;
      vec2 half2 = vec2(w * .5 + .5 + id, 0.); float lo = -.95, hi = h + .45; vec3 p = vec3(vU, 0.); float tx = ((d.x > 0. ? half2.x : -half2.x) - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), ty = ((d.y > 0. ? hi : lo) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y), tz = 3.2 / d.z, s = min(tx, min(ty, tz)); vec3 q = p + d * s;
      vec3 wall = mix(vec3(.78, .7, .58), vec3(.6, .66, .66), step(.6, fract(id * 7.3))), c = wall; if (s == ty) c = d.y > 0. ? vec3(.86) : vec3(.3, .2, .13); else if (s == tz) { float x = q.x + id * 3.; c = mix(c, vec3(.24, .17, .12) * (1. + .5 * hash(vec2(floor(x / .31), id))), step(q.y, .25 + .8 * hash(vec2(floor(x / 1.1), id + 2.))) * step(.35, hash(vec2(floor(x / 1.1), id)))); float f = step(abs(fract(x / 1.7) - .5), .17) * step(abs(q.y - 1.15), .24); c = mix(c, vec3(.35, .3, .24) + .3 * hash(floor(q.xy * 9.)), f); }
      bool on = uNight > .5 && fract(id * 13.7) > .34; float lamp = 1. / (1. + dot(q - vec3(0., hi - .3, 1.6), q - vec3(0., hi - .3, 1.6)) * .55); c *= on ? vec3(1.3, .82, .42) * (.16 + 1.15 * lamp) : air(.4) * .16 * exp(-q.z * .55);
      float cx = abs(vU.x) / (w * .5), edge = .62 + .24 * fract(id * 5.1), cur = smoothstep(edge, edge + .02, cx + .012 * sin(vU.y * 3.)), fold = .75 + .25 * sin(vU.x * 58. + sin(vU.y * 2.) * .8); c = mix(c, (on ? vec3(1.02, .66, .36) * .55 : air(.5) * .4) * fold, cur * .85);
      float nv = max(dot(n, -v), 0.), F = .04 + .96 * pow(1. - nv, 5.); F = 2. * F / (1. + F); vec3 r = reflect(v, normalize(n + vec3(hash(vec2(id, 1.)) - .5, hash(vec2(id, 2.)) - .5, hash(vec2(id, 3.)) - .5) * .02)); c = c * (1. - F) + heaven(r, 2.) * F;
      gl_FragColor = vec4(screen(misty(c, far)), 1.); }`;

  /* ---------- Distant view ---------- */
  const FAR_V = `varying vec2 vU; varying vec2 vA; attribute vec2 ang; ${PLACE} void main() { vU = uv; vA = ang; vec3 transformed = position; vP = position; ${PUT} }`;
  const FAR_F = `uniform sampler2D tC, tA; uniform vec3 uFar; uniform vec4 uTown; uniform vec3 uDeep; uniform vec2 uEdge; varying vec2 vU, vA; varying vec3 vP; ${CUT} ${OUT} ${HASH}
    void main() { ${CUTS}
      float a = texture2D(tA, vU).r; a = clamp((a - .5) / max(fwidth(a), .08) + .5, 0., 1.); if (a < .02) discard; vec3 k = texture2D(tC, vU).rgb, c = k * uFar; float l = dot(k, vec3(.2126, .7152, .0722)), sea = smoothstep(.02, .1, k.b - k.r * 1.6) * smoothstep(.12, .0, vA.y) * step(.5, uDeep.g * 1e3); c = mix(c, uHaze.rgb, uHaze.a * uEdge.y * smoothstep(9., -1., vA.y)); c = mix(c, uDeep, sea); c = mix(c, uHaze.rgb * .55, smoothstep(uEdge.x + .3, uEdge.x - 2.5, vA.y));
      // Evening lights: at the foot of the hills and in the dark windows of the town houses.
      if (uTown.z > 0.) { float az = mod(vA.x + uTown.w, 360.); vec2 g = vA * vec2(3.4, 2.7), id = floor(g), f = abs(fract(g) - .5), px = fwidth(g); float block = hash(floor(vA * vec2(.3, .55)) + 2.), on = step(1. - .34 * step(.35, block), hash(id)) * (step(180., az) * step(az, 318.) + step(az, 32.)) * smoothstep(1.6, 2.2, vA.y) * smoothstep(11.5, 9., vA.y) * smoothstep(.09, .02, l); vec2 e = smoothstep(vec2(.2, .17) + px, vec2(.2, .17) - px, f); c += mix(vec3(1., .66, .3), vec3(.85, .92, 1.), step(.75, hash(id + 11.))) * on * e.x * e.y * (.12 + .5 * hash(id + 5.)); }
      if (uTown.x > 0. && sea < .01) { vec2 g = vA * vec2(5.5, 7.), id = floor(g), f = fract(g) - .5 - (vec2(hash(id + 3.), hash(id + 7.)) - .5) * .5; float px = max(fwidth(g.x), .09), on = step(1. - .3 * smoothstep(uTown.y, -.6, vA.y) * smoothstep(.45, .8, hash(floor(vA.xx * .16) + 5.)), hash(id)) * step(-1.6, vA.y) * smoothstep(.32, .04, l) * uTown.x; vec3 w = mix(vec3(1., .62, .25), vec3(1., .86, .66), hash(id + 11.)); c += w * on * (.25 + .9 * hash(id + 5.)) * smoothstep(px * 1.6, 0., length(f)); }
      gl_FragColor = vec4(screen(c), a); }`;

  /* ---------- Sea ---------- */
  const SEA_V = `attribute float deep; varying float vD; ${PLACE} void main() { vD = deep; vec3 transformed = position; vP = position; ${PUT} }`;
  const SEA_F = `uniform sampler2D tW; uniform float uTime, uNight; uniform vec3 uDeep; varying vec3 vP; varying float vD; ${CUT} ${LIGHT} ${OUT} ${HEAVEN} ${HASH}
    vec2 wave(vec2 p) { vec2 s = vec2(0.); s += texture2D(tW, p * .19 + vec2(.011, .021) * uTime).xy * 2. - 1.; s += (texture2D(tW, p.yx * .083 + vec2(-.009, .012) * uTime).yx * 2. - 1.) * 1.1; s += (texture2D(tW, p * vec2(.021, .033) + vec2(.003, .006) * uTime).xy * 2. - 1.) * 1.2; return s; }
    void main() { ${CUTS}
      vec3 v = cameraPosition - vP; float far = length(v); v /= far; vec2 s = wave(vP.xz) * mix(.17, .035, clamp(far / 130., 0., 1.)); vec3 n = normalize(vec3(s.x, 1., s.y)), r = reflect(-v, n); r.y = abs(r.y) + .01; float F = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.); F = min(F, .72);
      vec3 body = mix(vec3(.2, .5, .47), vec3(.035, .2, .29), smoothstep(0., 13., vD)); body = mix(body, vec3(.012, .085, .17), smoothstep(10., 75., vD)); body *= mix(1., .3, uNight); vec3 lit = air(1.), l; float q; vec3 sun = vec3(0.); for (int i = 0; i < 4; i++) { float e = beam(i, vP, l, q); if (e <= 0.) continue; lit += uBeam * e * max(l.y, 0.) * .7; sun += uBeam * e * pow(max(dot(r, l), 0.), 420.) * 26. * F; }
      vec3 c = body * lit * (1. - F) + heaven(r, 1.5) * F + min(sun, vec3(9.));
      // Surf: strips of foam run onto the shore and melt.
      float t = uTime * .35, foam = 0.; vec2 fp = vP.xz * .55; float ragged = texture2D(tW, fp * .22).x * 1.7 + texture2D(tW, fp * .06).y * 2.6; for (int i = 0; i < 3; i++) { float k = float(i), at = 3.6 * (k + .5 - .5 * sin(t + k * 1.7)) + ragged - 2.1; foam += smoothstep(.55, 0., abs(vD - at)) * (1. - k * .3); } foam += smoothstep(.9, 0., vD + ragged * .3 - .7); foam = clamp(foam, 0., 1.) * smoothstep(.34, .62, texture2D(tW, fp + .02 * uTime).z + foam * .22);
      c = mix(c, vec3(.85) * lit, foam * .85 * smoothstep(16., 6., vD)); gl_FragColor = vec4(screen(mix(c, uDeep, smoothstep(40., 300., far))), smoothstep(-.05, .5, vD)); }`;

  /* ---------- Neighbour court ---------- */
  const NEAR_V = `attribute vec3 color; varying vec3 vN, vC; ${PLACE} void main() { vC = color; vN = normal; vec3 transformed = position; vP = position; ${PUT} }`;
  const NEAR_F = `uniform vec3 uMove; uniform float uTurfy; varying vec3 vP, vN, vC; ${CUT} ${GRID} ${LIGHT} ${SHADE} ${OUT} ${HASH}
    void main() { ${CUTS}
      vec3 v = cameraPosition - uMove - vP, n = normalize(vN), c = vC, l; float far = length(v), r; v /= far; if (dot(n, v) < 0.) n = -n; vec2 px = fwidth(vP.xz) + .002;
      if (uTurfy > .5) { float w = max(px.x, px.y); c = vec3(.026, .155, .4) * (.92 + .16 * hash(floor(vP.xz * 40.)) * smoothstep(.05, .01, w)); vec2 a = abs(vP.xz); float s = smoothstep(.025 + w, .025 - w, abs(a.y - 6.95)) + smoothstep(.025 + w, .025 - w, a.x) * step(a.y, 7.1); c = mix(c, vec3(.62), min(s, 1.)); }
      vec3 sum = c * air(n.y); for (int i = 0; i < 4; i++) { float e = beam(i, vP, l, r); if (e <= 0.) continue; float q = max(dot(n, l), 0.); if (uTurfy > .5) q *= fence(vP, l, r, uLamp[i].w > .5, px); sum += uBeam * e * (c * q + .02 * pow(max(dot(n, normalize(l + v)), 0.), 24.)); }
      gl_FragColor = vec4(screen(misty(sum, far)), 1.); }`;

  // The glass of a neighbour court: only a reflection of the sky and a thin edge, you cannot see hand prints from here.
  const PANEL_F = `uniform vec3 uMove; varying vec3 vP, vN, vC; ${CUT} ${LIGHT} ${OUT} ${HEAVEN}
    void main() { ${CUTS}
      vec3 v = vP + uMove - cameraPosition; float far = length(v); v /= far; vec3 n = normalize(vN); float F = .04 + .96 * pow(1. - abs(dot(n, v)), 5.); F = min(2. * F / (1. + F), .2); float along = abs(n.z) > .5 ? vP.x + 5. : vP.z + 10., b = abs(fract(along * .5 + .5) - .5) * 2., e = smoothstep(.02 + fwidth(along), 0., b) * .25;
      vec3 c = min(heaven(reflect(v, n), 3.), vec3(.4)) * F + vec3(.12, .2, .18) * air(0.) * (e + .03); gl_FragColor = vec4(screen(c), F * .75 + e + .03); }`;

  /* ---------- Ground and walls: the standard three.js material with photos added ---------- */
  const swap = (s, a, b) => { if (!s.includes(a)) console.warn('gfx-land: no insertion point for', a); return s.replace(a, () => b); };
  const BEND = 'vec3 lBend(vec3 n, vec3 p, vec2 uv, vec2 s) { vec3 dx = dFdx(p), dy = dFdy(p); vec2 a = dFdx(uv), b = dFdy(uv); vec3 px = cross(dy, n), py = cross(n, dx), t = px * a.x + py * b.x, q = px * a.y + py * b.y; float k = inversesqrt(max(max(dot(t, t), dot(q, q)), 1e-12)); return normalize(n + (t * s.x + q * s.y) * k * sign(dot(cross(dx, dy), n))); }';
  function wallShader(s, U, glow, prop) {
    Object.assign(s.uniforms, U); s.vertexShader = swap(swap(s.vertexShader, '#include <common>', `#include <common>\nattribute vec3 glim; varying vec3 vGlim; ${prop ? 'attribute float flag; varying float vFlag;' : ''}`), '#include <begin_vertex>', `#include <begin_vertex>\nvGlim = glim; ${prop ? 'vFlag = flag;' : ''}`);
    let f = swap(s.fragmentShader, '#include <common>', `#include <common>\nvarying vec3 vGlim; ${prop ? 'varying float vFlag;' : ''} uniform sampler2D uData; ${glow ? 'uniform sampler2D uGlow; uniform float uNight;' : ''} ${BEND}`);
    if (prop) f = swap(f, '#include <map_fragment>', 'vec3 pic = texture2D(map, vMapUv).rgb; diffuseColor.rgb *= mix(vec3(1.), pic, vFlag);');
    f = swap(f, '#include <roughnessmap_fragment>', `vec3 lD = texture2D(uData, vMapUv).rgb; float roughnessFactor = ${prop ? 'mix(.42, .68, vFlag)' : 'clamp(lD.b, .25, 1.)'};`);
    f = swap(f, '#include <normal_fragment_maps>', `normal = lBend(normal, -vViewPosition, vMapUv, vec2(1., -1.) * (lD.xy * 2. - 1.) ${prop ? '* vFlag' : ''});`);
    s.fragmentShader = swap(f, '#include <emissivemap_fragment>', `totalEmissiveRadiance += vGlim * diffuseColor.rgb; ${glow ? 'totalEmissiveRadiance += texture2D(uGlow, vMapUv).rgb * vec3(1.25, .92, .6) * uNight * .8;' : ''}`);
  }
  function groundShader(s, U, has) {
    Object.assign(s.uniforms, U); s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nattribute vec3 glim; varying vec3 vGlim; varying vec3 vG; varying vec3 vUp;'), '#include <begin_vertex>', '#include <begin_vertex>\nvGlim = glim; vG = position; vUp = normal;');
    let f = swap(s.fragmentShader, '#include <common>', `#include <common>\nvarying vec3 vGlim, vG, vUp; uniform sampler2D tA, dA, tB, dB, uMask; ${has ? 'uniform sampler2D tC, dC;' : ''} uniform vec3 uTiles; uniform vec4 uWet; float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }`);
    f = swap(f, '#include <map_fragment>', `
      vec2 g = vG.xz, uA = g / uTiles.x, uB = g / uTiles.y; vec4 mk = texture2D(uMask, g / ${(HALF * 2).toFixed(1)} + .5); vec2 out2 = smoothstep(${(HALF - 6).toFixed(1)}, ${(HALF - 1).toFixed(1)}, abs(g)); mk = mix(mk, vec4(0., ${has === 2 ? '1.' : '0.'}, 1., 1.), max(out2.x, out2.y));
      // Large patches come from the same photo at another scale: the pattern does not repeat visibly.
      vec3 a = texture2D(tA, uA).rgb, a2 = texture2D(tA, mat2(.8, .6, -.6, .8) * uA * .13).rgb, far3 = texture2D(tA, uA, 9.).rgb; a *= mix(1., lum(a2) / max(lum(far3), .01), .7); vec4 nr = texture2D(dA, uA); float rough = nr.b; vec2 ns = nr.xy * 2. - 1.;
      ${has ? 'vec2 uC = g / uTiles.z; vec3 c3 = texture2D(tC, uC).rgb, c2 = texture2D(tC, mat2(.6, .8, -.8, .6) * uC * .11).rgb, cm = texture2D(tC, uC, 9.).rgb; float gk = smoothstep(.36, .64, mk.g + (lum(c3) / max(lum(cm), .01) - 1.) * .16 + (lum(a2) / max(lum(far3), .01) - 1.) * .35 * step(.02, mk.g)); c3 *= mix(1., lum(c2) / max(lum(cm), .01), .8); vec4 nc = texture2D(dC, uC); a = mix(a, c3, gk); ns = mix(ns, nc.xy * 2. - 1., gk); rough = mix(rough, nc.b, gk);' : ''}
      float pe = max(fwidth(mk.r), .02), pk = smoothstep(.5 - pe, .5 + pe, mk.r); vec3 b = texture2D(tB, uB).rgb, b2 = texture2D(tB, mat2(.8, .6, -.6, .8) * uB * .09).rgb, bm = texture2D(tB, uB, 9.).rgb; b *= mix(1., lum(b2) / max(lum(bm), .01), .35) * (1. - .25 * smoothstep(.95, .5, mk.r)); b = mix(b, far3, .1); vec4 nb = texture2D(dB, uB); a = mix(a, b, pk); ns = mix(ns, nb.xy * 2. - 1., pk); rough = mix(rough, nb.b, pk);
      float wet = uWet.w > .5 ? smoothstep(-2.5, -3.3, vG.y) : 0.; a *= mix(vec3(1.), vec3(.5, .47, .43), wet); rough = mix(rough, .22, wet); ns *= 1. - .7 * wet; diffuseColor.rgb *= a;`);
    f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .2, 1.);');
    f = swap(f, '#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vUp + vec3(ns.x, 0., -ns.y)), 0.)).xyz);');
    f = swap(f, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(.025); material.specularF90 = mix(.07, .3, max(pk * .8, wet));');      // grass and sand do not shine at a low angle: the blades and grains cover each other
    f = swap(f, '#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= mk.b; reflectedLight.directSpecular *= mk.b * .5; reflectedLight.indirectDiffuse *= mk.a; reflectedLight.indirectSpecular *= mk.a * .6;');
    s.fragmentShader = swap(f, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlim * diffuseColor.rgb * mk.a;');
  }

  const wait = {}, DATA = root.LAND = root.LAND || {}, pics = {}, jobs = {};
  // A photo loads once per page. This also works from disk: the file is included as a script.
  const file = k => wait[k] = wait[k] || new Promise((ok, no) => { const s = document.createElement('script'); s.src = `js/land/${k}.js${root.BUILD || ''}`; s.onload = () => ok(DATA[k]); s.onerror = () => { delete wait[k]; no(new Error(k + '.js did not load')); }; document.head.append(s); });
  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => { const go = () => ok(i); i.decode().then(go, go); }; i.onerror = () => no(new Error('a photo did not open')); i.src = src; });
  const pixels = i => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
  const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };

  class Land {
    constructor(w, real) {
      this.w = w; this.real = real; this.on = false; this.where = null; this.group = null; this.mats = {}; this.maskU = { value: null }; this.turn = 0; this.wait = Promise.resolve(); this.aniso = Math.min(8, w.r.capabilities.getMaxAnisotropy()); const c = w.court0.U;
      this.U = { ...c, uHaze: { value: new T.Vector4() }, uFog: { value: new T.Vector2(60, 400) }, uNight: { value: 0 }, uLeaf: { value: 1 }, uTime: { value: 0 }, uFar: { value: new T.Vector3() }, uTown: { value: new T.Vector4() }, uDeep: { value: new T.Vector3() }, uEdge: { value: new T.Vector2(-90, 1) } };
    }
    /* ---------- Photos ---------- */
    set(t, srgb, wrap) { t.flipY = false; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.wrapS = t.wrapT = wrap ? T.RepeatWrapping : T.ClampToEdgeWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = this.aniso; t.needsUpdate = true; return t; }
    pack(w, h, f, srgb, wrap) { const o = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) f(o, i * 4, i); return this.set(new T.DataTexture(o, w, h), srgb, wrap); }
    early(place) { for (const k of this.names(root.LandKit.plan(place).set)) this.pic(k).catch(() => {}); }        // the files are loaded in advance; start reports an error
    names(S) { return [...new Set([S.base, S.pave, S.green, ...S.plants, ...S.props, ...S.skins, S.pano[0], ...(S.sea ? ['sand'] : [])].filter(Boolean))]; }
    pic(k) { return pics[k] ? Promise.resolve(pics[k]) : jobs[k] = jobs[k] || this.open(k).finally(() => { delete jobs[k]; }); }
    async open(k) {
      const D = await file(k), [col, dat, glow] = await Promise.all([image(D.color), image(D.data), D.glow ? image(D.glow) : null]), o = { D }, p = pixels(dat), W = dat.width;
      if (D.meta) { const w = D.w, h = D.h, c = pixels(col); o.map = this.pack(w, h, (a, q, i) => { const x = i % w, y = (i - x) / w * W; a[q] = c[q]; a[q + 1] = c[q + 1]; a[q + 2] = c[q + 2]; a[q + 3] = p[(y + x) * 4]; }, true); o.data = this.pack(w, h, (a, q, i) => { const x = i % w, y = (i - x) / w * W; a[q] = p[(y + x + w) * 4]; a[q + 1] = p[(y + x + 2 * w) * 4]; a[q + 2] = p[(y + x + 3 * w) * 4]; a[q + 3] = 255; });
        // silhouettes for the shadow on the ground
        const s = document.createElement('canvas'), m = Math.max(1, Math.round(h / 256)); s.width = Math.floor(w / m); s.height = Math.floor(h / m); const x = s.getContext('2d'), d = x.createImageData(s.width, s.height); for (let j = 0; j < s.height; j++) for (let i = 0; i < s.width; i++) d.data[(j * s.width + i) * 4 + 3] = p[(j * m * W + i * m) * 4]; x.putImageData(d, 0, 0); o.shape = s;
      } else if (D.top !== undefined) { o.map = this.set(new T.Texture(col), true); o.data = this.pack(dat.width, dat.height, (a, q) => { a[q] = a[q + 1] = a[q + 2] = p[q]; a[q + 3] = 255; }); }
      else { const n = Math.round(W / 3); o.map = this.set(new T.Texture(col), true, true); o.data = this.pack(n, dat.height, (a, q, i) => { const x = i % n, y = (i - x) / n * W; a[q] = p[(y + x) * 4]; a[q + 1] = p[(y + x + n) * 4]; a[q + 2] = p[(y + x + 2 * n) * 4]; a[q + 3] = 255; }, false, true); if (glow) o.glow = this.set(new T.Texture(glow), true, true); }
      D.color = D.data = D.glow = null; return pics[k] = o;
    }

    /* ---------- Change of the surroundings ---------- */
    // The old surroundings stay in the scene but are not visible while the new ones are on. flood is the court floodlights, both use them.
    old(P, on) { for (const o of P.group.children) { if (P.flood.includes(o)) continue; o.userData.gone = !on; if (!on) o.visible = false; else o.visible = true; } }
    setOn(v) { if (v === this.on) return; this.on = v; if (v) { if (this.where) this.start(); } else this.drop(true); }
    onPlace(place, night, P) { this.drop(); this.where = { place, night, P }; if (this.on) this.start(); }
    drop(back) {
      this.turn++; const g = this.group; if (!g) return; this.w.scene.remove(g); this.w.land = this.group = null; g.traverse(o => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); }); if (this.mask) this.mask.dispose(); for (const k of this.used) { const p = pics[k]; for (const t of [p.map, p.data, p.glow]) if (t) t.dispose(); }
      if (back) { for (const k in this.mats) this.mats[k].dispose(); this.mats = {}; const { P } = this.where, f = this.w.scene.fog; this.old(P, true); f.near = P.fog[1]; f.far = P.fog[2]; }
    }
    start() {
      const me = ++this.turn, { place, night, P } = this.where, plan = root.LandKit.plan(place), S = plan.set, names = this.names(S);
      this.wait = Promise.all(names.map(k => this.pic(k))).then(async () => {
        if (me !== this.turn || !this.on) return; const mask = await this.paint(plan, night); if (me !== this.turn || !this.on) return; this.mask = mask; this.used = names; const G = this.group = new T.Group(); this.w.land = null; this.build(G, plan, place, night, P); G.traverse(o => { o.frustumCulled = false; o.userData.land = true; }); G.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) this.real.dress(o); });
        await this.warm(G); if (me !== this.turn || !this.on) return; this.w.land = G; this.old(P, false); this.w.scene.add(G); this.light();
        const g = this.w.gfx; if (g) { g.watch = 2; if (g.post.onPlace) g.post.onPlace(place, night, P); } if (this.w.rest) this.w.rest(); if (this.w.onReady) this.w.onReady();
      }).catch(e => { console.error('The surroundings did not load, the simple ones stay:', e.message); });
    }

    // Programs and photos are prepared in the background, refer to warm.js.
    async warm(G) {
      const W = this.w.warm; if (!W) return; const L = []; G.traverse(o => { if (o.material) L.push(o); }); await W.programs(L); await W.programs(W.shades(L), { to: W.plain, clear: true }); { const g = this.w.gfx; if (g.set.reflect) await g.reflect.twins((L, to) => W.programs(L, { to }), G); } await W.textures(L);
    }

    /* The lamp light at a point: lanterns and the floodlights of the neighbour courts. It is calculated once, at the vertices. */
    glim(p, n) {
      const o = new Float32Array(p.length); if (!this.where.night) { if (n) for (let i = 0; i < p.length; i += 3) { const k = 0.13 * (1 - Math.max(0, n[i + 1])) * Math.max(0, 1 - Math.max(0, p[i + 1]) / 14); o[i] = k * 1.15; o[i + 1] = k * 0.95; o[i + 2] = k * 0.7; } return o; } const k = this.real.constructor.K || root.GfxReal.K, B = k.evening.lamp / PI, L = this.lamps, F = this.floods;
      for (let i = 0; i < p.length; i += 3) {
        for (const l of L) { const x = l[0] - p[i], y = l[1] - p[i + 1], z = l[2] - p[i + 2], q = x * x + y * y + z * z; if (q > 160) continue; const d = Math.sqrt(q) + 1e-3, w = (n ? Math.max(0.1, (x * n[i] + y * n[i + 1] + z * n[i + 2]) / d) : 0.7) / Math.max(0.3, q) * (1 - q / 160) ** 2 * LOOK.evening.glim; o[i] += w; o[i + 1] += w * 0.66; o[i + 2] += w * 0.34; }
        for (const l of F) { const x = l[0] - p[i], y = l[1] - p[i + 1], z = l[2] - p[i + 2], q = x * x + y * y + z * z, d = Math.sqrt(q) + 1e-3, c = -(x * l[3] + y * l[4] + z * l[5]) / d, e = Math.min(1, Math.max(0, (c - 0.4) / 0.5)); if (!e) continue; const w = (n ? Math.max(0, (x * n[i] + y * n[i + 1] + z * n[i + 2]) / d) : 0.5) / Math.max(4, q) * B * e * 0.8; o[i] += w; o[i + 1] += w * 0.97; o[i + 2] += w * 0.93; }
      } return o;
    }
    /* The materials live while physical light is on: the graphics card needs seconds to build their programs, and we cannot build them again at each change of location.
       key is the name, make creates the material the first time. */
    keep(key, make) { return this.mats[key] = this.mats[key] || make(); }
    build(G, P, place, night, old) {
      const S = P.set, U = this.U, mesh = (g, m, order, o) => { const q = new T.Mesh(g, m); q.renderOrder = order; q.castShadow = !!(o && o.cast); q.receiveShadow = !(o && o.plain); G.add(q); return q; }, attr = (a, n) => new T.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n), shader = (key, vertexShader, fragmentShader, uniforms, o) => this.keep(key, () => { const m = new T.ShaderMaterial({ vertexShader, fragmentShader, side: T.DoubleSide, clipping: true, ...o }); m.uniforms = { ...U, ...uniforms }; return m; }), leafy = { alphaToCoverage: true };
      this.lamps = P.lamps; const POLES = root.Places.POLES, aim = root.GfxReal.K.evening.aim; this.floods = (S.courts || []).flatMap(cx => POLES.map(p => { const a = V(p.x - p.s * 0.52 + cx, p.y - 0.06, p.z), b = V(p.x - p.s * 0.52 - p.s * 10 * aim[0] + cx, 0, p.z * aim[1]).sub(a).normalize(); return [a.x, a.y, a.z, b.x, b.y, b.z]; }));

      /* Ground */
      this.maskU.value = this.mask; const old3 = old.land.geometry, gg = new T.BufferGeometry(); gg.setAttribute('position', old3.attributes.position.clone()); gg.setIndex(old3.index.clone()); gg.computeVertexNormals(); { const n = gg.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); if (!S.sea) for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); } gg.setAttribute('glim', attr(this.glim(gg.attributes.position.array, gg.attributes.normal.array), 3));
      { const A = pics[S.base], B = pics[S.pave], C = S.green && pics[S.green], z = root.LandKit.SIZE, has = C ? S.lawn.length && S.lawn[0][2] >= HALF ? 2 : 1 : 0, gu = { tA: { value: A.map }, dA: { value: A.data }, tB: { value: B.map }, dB: { value: B.data }, uMask: this.maskU, uTiles: { value: V(z[S.base][0], z[S.pave][0], C ? z[S.green][0] : 1) }, uWet: { value: new T.Vector4(0, 0, 0, S.sea ? 1 : 0) }, ...(C && { tC: { value: C.map }, dC: { value: C.data } }) }; mesh(gg, this.keep('ground-' + place, () => { const m = new T.MeshStandardMaterial({ side: T.DoubleSide, envMapIntensity: 0.85 }); m.onBeforeCompile = s => groundShader(s, gu, has); m.customProgramCacheKey = () => 'land-ground' + has; return m; }), -1); }

      /* Walls, roofs, boards */
      for (const [k, g] of Object.entries(P.m)) {
        const q = new T.BufferGeometry(); q.setAttribute('position', attr(g.p, 3)); q.setAttribute('normal', attr(g.n, 3)); q.setAttribute('uv', attr(g.u, 2)); q.setAttribute('color', attr(g.c, 3)); q.setIndex(g.p.length > 196000 ? new T.BufferAttribute(new Uint32Array(g.i), 1) : g.i); if (k === 'pane') { mesh(q, shader('pane', PANE_V, PANE_F, {}), -2, { plain: true }); continue; }
        { const gain = { planks: 0.42, siding: 0.4, thatch: 0.42, slate: 0.2 }[k]; if (gain) { const c = new T.Color().setRGB(...pics[k].D.mean.map(v => v / 255), T.SRGBColorSpace), f = Math.min(6, gain / (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b)), a = q.attributes.color.array; for (let i = 0; i < a.length; i++) a[i] *= f; } }
        q.setAttribute('glim', attr(this.glim(q.attributes.position.array, q.attributes.normal.array), 3)); const m = this.keep('wall-' + k, () => { let m; if (k === 'paint') { m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: T.DoubleSide }); m.onBeforeCompile = s => { s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nattribute vec3 glim; varying vec3 vGlim;'), '#include <begin_vertex>', '#include <begin_vertex>\nvGlim = glim;'); s.fragmentShader = swap(swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vGlim;'), '#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlim * diffuseColor.rgb;'); }; m.customProgramCacheKey = () => 'land-paint'; }
        else { const t = pics[k]; m = new T.MeshStandardMaterial({ map: t.map, vertexColors: true, side: T.DoubleSide }); m.onBeforeCompile = s => wallShader(s, { uData: { value: t.data }, uNight: U.uNight, ...(t.glow && { uGlow: { value: t.glow } }) }, !!t.glow); m.customProgramCacheKey = () => 'land-wall' + !!t.glow; } return m; });
        mesh(q, m, -2, { cast: k === 'paint' || k === 'planks' || k === 'siding' });
      }
      /* Furniture and stones */
      const kinds = {}; for (const o of P.props) (kinds[o.kind] = kinds[o.kind] || []).push(o);
      for (const [k, list] of Object.entries(kinds)) {
        const { D, map, data } = pics[k], b = this.shape(D), n = b.p.length / 3, g = { p: [], n: [], u: [], f: [], c: [], i: [] }, q = V(); for (const o of list) { const M = new T.Matrix4().compose(V(o.x, o.y, o.z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), o.ry), V(o.s, o.s, o.s)), base = g.p.length / 3; for (let i = 0; i < n; i++) { q.fromArray(b.p, i * 3).applyMatrix4(M); g.p.push(q.x, q.y, q.z); q.fromArray(b.n, i * 3).transformDirection(M); g.n.push(q.x, q.y, q.z); g.u.push(b.u[i * 2], b.u[i * 2 + 1]); g.f.push(b.f[i]); const c = b.f[i] ? 1 : 0.035; g.c.push(c, c, c); } for (const i of b.i) g.i.push(i + base); }
        const m = new T.BufferGeometry(); m.setAttribute('position', attr(g.p, 3)); m.setAttribute('normal', attr(g.n, 3)); m.setAttribute('uv', attr(g.u, 2)); m.setAttribute('color', attr(g.c, 3)); m.setAttribute('flag', attr(g.f, 1)); m.setIndex(g.p.length > 196000 ? new T.BufferAttribute(new Uint32Array(g.i), 1) : g.i); m.setAttribute('glim', attr(this.glim(m.attributes.position.array, m.attributes.normal.array), 3));
        mesh(m, this.keep('prop-' + k, () => { const s = new T.MeshStandardMaterial({ map, vertexColors: true, side: T.DoubleSide }); s.onBeforeCompile = x => wallShader(x, { uData: { value: data } }, false, true); s.customProgramCacheKey = () => 'land-prop'; return s; }), -2, { cast: true }).userData.noMirror = true;
      }
      /* Plants */
      const trees = {}; for (const o of P.plants) (trees[o.kind] = trees[o.kind] || []).push(o);
      for (const [k, list] of Object.entries(trees)) {
        const { D, map, data } = pics[k], g = { p: [], o: [], u: [], t: [], i: [], w: [] }, ny = k === 'palm' ? 8 : 4, nx = 2, tone = k === 'fir' ? [0.5, 0.58, 0.55] : [1, 1, 1];
        for (const o of list) { const [u0, u1, vh, W, H, cx] = D.meta[o.i], s = o.h / H, f = o.flip ? -1 : 1, base = g.p.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = i / nx, b = j / ny; g.p.push(o.x, o.y, o.z); g.w.push(o.x, o.y + b * o.h, o.z); g.o.push((a - cx) * W * s * f, b * o.h - 0.02); g.u.push(u0 + (u1 - u0) * a, 1 - vh * b); g.t.push(o.tint * (1 + o.warm) * tone[0], o.tint * tone[1], o.tint * (1 - o.warm) * tone[2], f); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = base + j * (nx + 1) + i; g.i.push(q, q + 1, q + nx + 2, q, q + nx + 2, q + nx + 1); } }
        const m = new T.BufferGeometry(); m.setAttribute('position', attr(g.p, 3)); m.setAttribute('off', attr(g.o, 2)); m.setAttribute('uv', attr(g.u, 2)); m.setAttribute('tint', attr(g.t, 4)); m.setAttribute('glim', attr(this.glim(new Float32Array(g.w)), 3)); m.setIndex(g.i); mesh(m, shader('tree-' + k, TREE_V, TREE_F, { tC: { value: map }, tN: { value: data }, uSize: { value: new T.Vector2(D.w, D.h) } }, leafy), -1.5, { plain: true });
      }
      /* Distant view: a cylinder of two halves, on the sheet they lie one below the other */
      { const { D, map, data } = pics[S.pano[0]], g = { p: [], u: [], a: [], i: [] }, R = 185, nx = 96, ny = 10, yaw = S.pano[1], e = 0.5 / D.w, ev = 0.5 / D.h; for (const h of [0, 1]) { const base = g.p.length / 3; for (let j = -1; j <= ny; j++) for (let i = 0; i <= nx; i++) { const el = j < 0 ? D.bot - 14 : D.bot + (D.top - D.bot) * j / ny, az = (h + i / nx) * 180 - yaw, a = az * PI / 180; g.p.push(Math.sin(a) * R, 1.6 + Math.tan(el * PI / 180) * R, -Math.cos(a) * R); g.u.push(e + (1 - 2 * e) * i / nx, h * 0.5 + ev + (0.5 - 2 * ev) * (1 - Math.max(0, j) / ny)); g.a.push(az + 400, el); } for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) { const q = base + j * (nx + 1) + i; g.i.push(q, q + 1, q + nx + 2, q, q + nx + 2, q + nx + 1); } } U.uEdge.value.x = D.bot;
        const m = new T.BufferGeometry(); m.setAttribute('position', attr(g.p, 3)); m.setAttribute('uv', attr(g.u, 2)); m.setAttribute('ang', attr(g.a, 2)); m.setIndex(g.i); this.farMesh = mesh(m, shader('far-' + place, FAR_V, FAR_F, { tC: { value: map }, tA: { value: data } }, leafy), -0.4, { plain: true }); }
      if (S.sea) this.sea(mesh, attr, shader);
      for (const x of S.courts || []) this.court(G, x, night, shader);

      /* Lamps and their halos */
      { const b = new root.Figures.Bake(), c = LOOK[night ? 'evening' : 'day'].lamp; for (const [x, y, z, r] of P.glow) b.add(new T.SphereGeometry(r, 10, 7), c, { m: new T.Matrix4().makeTranslation(x, y, z) }); if (night) for (const cx of S.courts || []) for (const p of POLES) b.add(new T.PlaneGeometry(0.5, 1.5), '#fffaf0', { m: new T.Matrix4().makeTranslation(cx, 0, 0).multiply(root.Places.head(p, 0.045)) }); this.bulbs = mesh(b.geo(), this.keep('bulb' + night, () => new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: night })), -2, { plain: true }); }
      const halo = night && old.flood.find(o => o.isPoints); if (halo) { const add = (list, size, color, k) => { const g = new T.BufferGeometry(); g.setAttribute('position', attr(list.flat(), 3)); const m = this.keep('halo' + size, () => { const m = new T.PointsMaterial({ size, color, transparent: true, opacity: k, depthWrite: false, blending: T.AdditiveBlending, fog: false, map: halo.material.map }); m.toneMapped = false; m.onBeforeCompile = halo.material.onBeforeCompile; return m; }); m.map = halo.material.map; const o = new T.Points(g, m); o.renderOrder = 1; G.add(o); }; add(P.glow.map(q => q.slice(0, 3)), 1.1, '#ffc878', 0.3); if (S.courts) add(S.courts.flatMap(x => POLES.map(p => [p.x - p.s * 0.55 + x, p.y, p.z])), 3.2, '#fff3dc', 0.3); }
    }
    shape(D) {
      if (D.shape) return D.shape; const a = new Int16Array(bytes(D.verts)), n = a.length / 9, p = new Float32Array(n * 3), m = new Float32Array(n * 3), u = new Float32Array(n * 2), f = new Float32Array(n), un = v => (v + 32768) / 65535; for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = D.lo[k] + (D.hi[k] - D.lo[k]) * un(a[i * 9 + k]); m[i * 3 + k] = a[i * 9 + 3 + k] / 32767; } for (let k = 0; k < 2; k++) u[i * 2 + k] = D.uv[k] + (D.uv[k + 2] - D.uv[k]) * un(a[i * 9 + 6 + k]); f[i] = a[i * 9 + 8]; }
      const cx = (D.lo[0] + D.hi[0]) / 2; for (let i = 0; i < n; i++) p[i * 3] -= cx; D.verts = null; return D.shape = { p, n: m, u, f, i: new Uint16Array(bytes(D.index)) };
    }
    /* A plan of the ground from above: r is paving, g is grass, b is direct sun (shadows of houses and trees), a is openness to the sky. */
    async paint(P, night) {
      const N = MASK, k = N / (2 * HALF), px = v => (v + HALF) * k, S = P.set, sheet = c => { const e = document.createElement('canvas'); e.width = e.height = N; const x = e.getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, N, N); return x; }, [r, g, b, a] = [sheet('#000'), sheet('#000'), sheet('#fff'), sheet('#fff')], rect = (x, [x0, z0, x1, z1]) => { x.fillStyle = '#fff'; x.fillRect(px(x0), px(z0), (x1 - x0) * k, (z1 - z0) * k); };
      for (const q of S.paved) rect(r, q); for (const q of S.lawn) rect(g, q);
      const sun = this.real.sunDir(this.where.place), v = V(), foot = (s, grow, y) => { if (s.round) return Array.from({ length: 16 }, (_, i) => [s.x + Math.cos(i / 8 * PI) * (s.round + grow), y || 0, s.z + Math.sin(i / 8 * PI) * (s.round + grow)]); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { v.set(i * (s.w / 2 + grow), y || 0, j * (s.d / 2 + grow)).applyMatrix4(s.M); return [v.x, y || 0, v.z]; }); };
      const hull = pts => { pts = pts.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]); const c = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), half = l => { const h = []; for (const p of l) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(pts), ...half(pts.reverse())]; }, fill = (x, pts, c) => { x.fillStyle = c; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](px(p[0]), px(p[1]))); x.fill(); }, drop = p => [p[0] - sun.x / sun.y * p[1], p[2] - sun.z / sun.y * p[1]];
      for (const s of P.shade) {
        for (let i = 5; i >= 0; i--) fill(a, hull(foot(s, i * 0.16).map(p => [p[0], p[2]])), `rgba(0,0,0,${0.14 * (s.soft ? 1 - s.soft * 0.6 : 1)})`); if (night) continue; const c = `rgba(0,0,0,${s.soft && s.soft < 0.8 ? 1 - s.soft : 1})`;
        if (s.round) fill(b, foot(s, 0, s.y).map(drop), c); else { const top = [-1, 1].map(i => { v.set(i * Math.max(0, (s.w - s.d) / 2), s.top, 0).applyMatrix4(s.M); return [v.x, s.top, v.z]; }); fill(b, hull([...foot(s, 0).map(drop), ...foot(s, 0, s.h).map(drop), ...top.map(drop)]), c); }
      }
      for (const o of P.props) if (o.kind !== 'bench') { const q = a.createRadialGradient(px(o.x), px(o.z), 0, px(o.x), px(o.z), 0.9 * o.s * k); q.addColorStop(0, 'rgba(0,0,0,.55)'); q.addColorStop(1, 'rgba(0,0,0,0)'); a.fillStyle = q; a.fillRect(px(o.x - 2), px(o.z - 2), 4 * k, 4 * k); }
      const sl = Math.hypot(sun.x, sun.z) || 1, sx = -sun.x / sl, sz = -sun.z / sl, len = sl / sun.y;
      for (const o of P.plants) {
        if (o.y > 0.3) continue; const { D, shape } = pics[o.kind], [u0, u1, vh, W, H, cx] = D.meta[o.i], w = W * o.h / H, rad = Math.min(3.5, w * 0.42), q = a.createRadialGradient(px(o.x), px(o.z), 0, px(o.x), px(o.z), rad * k); q.addColorStop(0, `rgba(0,0,0,${o.kind === 'bush' ? 0.6 : 0.5})`); q.addColorStop(1, 'rgba(0,0,0,0)'); a.fillStyle = q; a.fillRect(px(o.x) - rad * k, px(o.z) - rad * k, 2 * rad * k, 2 * rad * k);
        if (night) continue; const f = o.flip ? -1 : 1, iw = (u1 - u0) * shape.width, ih = vh * shape.height; b.save(); b.setTransform(-sz * f * w * k / iw, sx * f * w * k / iw, -sx * o.h * len * k / ih, -sz * o.h * len * k / ih, px(o.x), px(o.z)); b.drawImage(shape, u0 * shape.width, shape.height - ih, iw, ih, -cx * iw, -ih, iw, ih); b.restore();
      }
      const [R, C, B, A] = [r, g, b, a].map(x => x.getImageData(0, 0, N, N).data), soft = D => { let s = new Float32Array(N * N); for (let i = 0; i < s.length; i++) s[i] = D[i * 4]; for (let n = 0; n < 2; n++) { const q = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let t = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) t += s[Math.min(N - 1, Math.max(0, y + j)) * N + Math.min(N - 1, Math.max(0, x + i))]; q[y * N + x] = t / 9; } s = q; } return s; }, rest = this.w.warm ? this.w.warm.pause : () => 0; await rest(); const bs = soft(B); await rest(); const as = soft(A); await rest(); const gs = soft(C); await rest();
      return this.pack(N, N, (o, q, i) => { o[q] = R[q]; o[q + 1] = gs[i]; o[q + 2] = bs[i]; o[q + 3] = 60 + as[i] * 195 / 255; });
    }
    sea(mesh, attr, shader) {
      const Y = -3.4, shore = x => -26.5 + 1.5 * Math.sin(x * 0.21) + 1.1 * Math.sin(x * 0.083 + 1), nx = 110, nz = 40, p = [], d = [], ix = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, v = j / nz, x = 330 * Math.sign(u) * Math.abs(u) ** 1.9, e = 9 * v + 330 * v ** 3.4 - 1.2; p.push(x, Y + 0.03, shore(x) - e); d.push(e + 0.8); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i; ix.push(q, q + 1, q + nx + 2, q, q + nx + 2, q + nx + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', attr(p, 3)); g.setAttribute('deep', attr(d, 1)); g.setIndex(ix); const o = mesh(g, shader('sea', SEA_V, SEA_F, { tW: { value: pics.sand.data } }, { transparent: true, depthWrite: true }), -0.3, { plain: true }), still = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; if (!still) o.onBeforeRender = () => { this.U.uTime.value = performance.now() / 1000 % 3600; };
    }
    court(G, x, night, shader) {
      const c = this.w.court0, w = this.w, kit = root.CourtKit, { Bake } = root.Figures, A = new T.Group(); A.position.x = x; const uMove = { value: V(x, 0, 0) }, big = new Bake(), wires = kit.build((g, color, m) => { if (color !== '#b9bec2' && color !== '#14181c') big.add(g, color, { m }); g.dispose(); }, Bake), put = (g, m, order, shared) => { const o = new T.Mesh(g, m); o.renderOrder = order; o.userData.shared = !!shared; o.userData.noMirror = true; A.add(o); return o; };
      for (const p of root.Places.POLES) { big.add(new T.CylinderGeometry(0.05, 0.07, p.y, 10), '#26313b', { m: new T.Matrix4().makeTranslation(p.x, p.y / 2 - 0.03, p.z) }); big.add(new T.BoxGeometry(0.62, 1.66, 0.08), '#26313b', { m: root.Places.head(p) }); }
      put(big.geo(), shader('near' + x, NEAR_V, NEAR_F, { uMove, uTurfy: { value: 0 } }), -2); const t = new T.PlaneGeometry(10, 20).rotateX(-PI / 2); t.setAttribute('color', new T.BufferAttribute(new Float32Array(12).fill(1), 3)); put(t, shader('turf' + x, NEAR_V, NEAR_F, { uMove, uTurfy: { value: 1 } }), -1.2).userData.noMirror = false;
      const like = (key, m) => this.keep(key + x, () => { const q = new T.ShaderMaterial({ vertexShader: m.vertexShader, fragmentShader: 'uniform vec3 uMove;\n' + m.fragmentShader.replace(/cameraPosition/g, '(cameraPosition - uMove)'), side: m.side, transparent: m.transparent, depthWrite: m.depthWrite, clipping: m.clipping, premultipliedAlpha: m.premultipliedAlpha }); q.uniforms = { ...m.uniforms, uMove, uShare: { value: new T.Vector4() } }; return q; });
      put(wires.wire.geo(), like('wire', c.wireM), 0.2); put(wires.front.geo(), like('wire', c.wireM), 0.2); put(kit.net(), like('net', c.netM), 0.1); put(kit.tapes(), like('tape', c.tapeM), -2); for (const g of [w.paneSides.geometry, w.paneFront.geometry]) put(g, shader('panel' + x, NEAR_V, PANEL_F, { uMove }, { transparent: true, depthWrite: false, premultipliedAlpha: true }), 0.2, true); G.add(A);
    }

    light() {
      if (!this.group || !this.on) return; const { night } = this.where, key = night ? 'evening' : 'day', k = root.GfxReal.K[key], L = LOOK[key], U = this.U, f = this.w.scene.fog, c = new T.Color(k.fog); f.near = L.fog[0]; f.far = L.fog[1]; U.uFog.value.set(...L.fog); U.uHaze.value.set(c.r, c.g, c.b, L.haze); U.uNight.value = night ? 1 : 0; U.uLeaf.value = L.leaf; U.uFar.value.fromArray(L.far); { const p = this.where.place, city = p === 'roof'; U.uTown.value.set(city ? 0 : L.town, 2.2, city ? L.town : 0, 5 * 360 - 400 + root.LandKit.PLACES[p].pano[1]); U.uEdge.value.y = city ? 0.35 : 1; if (p === 'sea') U.uDeep.value.fromArray(L.deep); else U.uDeep.value.set(0, 0, 0); } this.bulbs.material.color.setScalar(night ? k.window * 3 : 1);
      this.old(this.where.P, false);
    }
  }
  root.GfxLand = { create: (w, real) => new Land(w, real), LOOK };
})(self);
