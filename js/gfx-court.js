/* The court in physical light: glass, wire, net, tape and their shadows on the grass. The shapes are in court.js, the surface photos in court-maps.js (loaded only when necessary).
   The wire and the threads are not a picture: the share of the pixel that they cover is calculated exactly. So you see round wire near the camera, and there is no moiré or flicker at a distance.
   The glass reflects the sky by the Fresnel law; where there is a mirror (gfx-reflect.js), the sky gives way to it. The dirt on the glass glows in the lamp beams, as in real life. */
(function (root) {
  'use strict';
  const T = root.THREE, PI = Math.PI, C = root.CourtKit.K, f = x => x.toFixed(5);
  const LOOK = { evening: { air: [0.17, 0.12, 0.1], power: 1.1 }, day: { air: [0.55, 0.45, 0.32], power: 0.85 } };       // diffuse light: from above, from the side, from below; strength of the sky reflection

  // Stripes of width w with a step of 1, averaged over the segment s: the exact share of the covered area.
  const GRID = `
    float barSum(float t, float w) { return floor(t) * w + min(fract(t), w); }
    float bars(float x, float w, float s) { s = max(s, 1e-4); x += w * .5 - s * .5; return (barSum(x + s, w) - barSum(x, w)) / s; }`;
  const LIGHT = `
    uniform vec4 uLamp[4]; uniform vec3 uAxis[4]; uniform vec2 uCone; uniform vec3 uBeam, uAir[3];
    // The ray to source i. a is the direction and distance, b is the strength. The sun is in slot zero with w = 0.
    float beam(int i, vec3 p, out vec3 l, out float r) { vec4 q = uLamp[i]; l = q.xyz - p * q.w; r = length(l); l /= max(r, 1e-4); if (q.w < .5) { r = 1e3; return i == 0 ? 1. : 0.; } return smoothstep(uCone.x, uCone.y, dot(-l, uAxis[i])) / (r * r); }
    vec3 air(float y) { return y > 0. ? mix(uAir[1], uAir[0], y) : mix(uAir[1], uAir[2], -y); }`;
  // How much the fence wire and the net mesh weaken the light of source i at point p. face is the visible size of the source: it blurs the pattern.
  const SHADE = `
    uniform float uFace;
    float weave(vec2 uv, float cell, float wire, float blur, vec2 px) { vec2 s = (px + blur) / cell, w = vec2(wire / cell); return 1. - (1. - bars(uv.x / cell, w.x, s.x)) * (1. - bars(uv.y / cell, w.y, s.y)); }
    float fence(vec3 p, vec3 l, float r, bool lamp, vec2 px) {
      float t = 1.;
      if (abs(l.x) > 1e-3) { float d = (sign(l.x) * 5. - p.x) / l.x; vec3 h = p + l * d; float z = abs(h.z), blur = d * uFace / (lamp ? max(.3, r - d) : 1.), wire = min(.02, ${f(C.wire)} / max(.12, abs(l.x)));
        if (d < r && z < 10. && z > .9) { float glass = z > 8. ? 3. : z > 6. ? 2. : 0., top = z > 8. ? 4. : 3.; if (h.y < top) t *= h.y < glass ? .9 : 1. - weave(h.zy, ${f(C.cell)}, wire, blur, px / max(.2, abs(l.y))); } }
      if (abs(l.z) > 1e-3) { float d = (sign(l.z) * 10. - p.z) / l.z; vec3 h = p + l * d; float blur = d * uFace / (lamp ? max(.3, r - d) : 1.), wire = min(.02, ${f(C.wire)} / max(.12, abs(l.z)));
        if (d < r && abs(h.x) < 5. && h.y < 4.) t *= h.y < 3. ? .9 : 1. - weave(h.xy, ${f(C.cell)}, wire, blur, px / max(.2, abs(l.y)));
        d = -p.z / l.z; h = p + l * d; blur = d * uFace / (lamp ? max(.3, r - d) : 1.); wire = min(.018, ${f(C.cord)} / max(.12, abs(l.z)));
        if (d > 0. && d < r) { float e = .01 + blur * .5; t *= 1. - weave(h.xy, ${f(C.net)}, wire, blur, px / max(.2, abs(l.y))) * smoothstep(.86 + e, .86 - e, h.y) * smoothstep(5. + e, 5. - e, abs(h.x)); } }
      return t; }`;
  const VERT = `varying vec3 vP; varying vec3 vN; varying vec2 vUv;
    #include <clipping_planes_pars_vertex>
    void main() { vP = position; vN = normal; vUv = uv;
      #include <begin_vertex>
      #include <project_vertex>
      #include <clipping_planes_vertex>
    }`;
  const OUT = `
    vec3 screen(vec3 c) {
      #ifdef TONE_MAPPING
        c = toneMapping(c);
      #endif
      return linearToOutputTexel(vec4(c, 1.)).rgb; }`;

  /* Wire and threads. uGrid: step, thickness, knot (0 is none), strength of the highlight. */
  const WIRE = `uniform vec4 uGrid; uniform vec3 uPaint; varying vec3 vP; varying vec3 vN; varying vec2 vUv;
    #include <clipping_planes_pars_fragment>
    ${GRID} ${LIGHT} ${OUT}
    void main() {
      #include <clipping_planes_fragment>
      vec2 q = vUv / uGrid.x, s = fwidth(q) * 1.6; float w = uGrid.y / uGrid.x, a = bars(q.x, w, s.x), b = bars(q.y, w, s.y), k = 1. - (1. - a) * (1. - b); vec2 c = fract(q + .5) - .5;
      if (uGrid.z > 0.) { float d = length(c) * uGrid.x, e = length(s) * uGrid.x * .7; k = max(k, smoothstep(uGrid.z + e, uGrid.z - e, d) * min(1., uGrid.z * 2. / max(e, 1e-5))); }
      if (k < .004) discard;
      vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (dot(n, v) < 0.) n = -n;
      // You see the round side only while the wire is wider than a pixel; further away only the average highlight stays.
      float near = clamp(w / max(s.x, s.y) - .6, 0., 1.), up = step(a, b); vec2 h = clamp(c / (w * .5), -1., 1.) * .92 * near; float o = mix(h.x, h.y, up); vec3 t = up > .5 ? vec3(0., 1., 0.) : abs(vN.z) > .5 ? vec3(1., 0., 0.) : vec3(0., 0., 1.); vec3 m = normalize(n * sqrt(1. - o * o) + t * o);
      vec3 sum = uPaint * air(m.y), l; float r; for (int i = 0; i < 4; i++) { float e = beam(i, vP, l, r); if (e <= 0.) continue; float d = abs(dot(m, l)); vec3 g = normalize(l + v); sum += uBeam * e * (uPaint * mix(d * .5 + .2, max(dot(m, l), 0.), near) + uGrid.w * pow(max(dot(m, g), 0.), mix(6., 26., near)) * mix(.35, 1., near)); }
      gl_FragColor = vec4(screen(sum), k);
    }`;

  const GLASS = `uniform sampler2D uDirt, uSkyMap; uniform vec4 uShare; uniform vec3 uGround; uniform vec3 uDome; uniform float uPower; varying vec3 vP; varying vec3 vN; varying vec2 vUv;
    ${LIGHT} ${OUT}
    vec3 heaven(vec3 d) { float v = 1. - acos(clamp(d.y, -1., 1.)) / uDome.z; vec3 y = textureLod(uSkyMap, vec2(uDome.x - atan(d.z, -d.x) / 6.2831853, max(v, .02)), 1.).rgb; return mix(uGround, y / max(vec3(.012), 1. - y) * uDome.y, smoothstep(-.03, .02, d.y)); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      bool end = abs(vN.z) > .5; float along = end ? vP.x : vP.z, top = !end && abs(vP.z) < 8. ? 2. : 3., from = end ? 5. : 10., cell = floor((along + from) * .5), id = cell + (end ? 40. : 80.) + (vP.x + vP.z * .5 > 0. ? 17. : 0.); vec2 q = vec2(along + from - cell * 2., vP.y);
      vec3 n = normalize(vN), v = cameraPosition - vP; float far = length(v); v /= far; float inside = end ? step(abs(cameraPosition.z), 10.) : step(abs(cameraPosition.x), 5.); if (dot(n, v) < 0.) n = -n;
      float nv = abs(dot(n, v)), F = .04 + .96 * pow(1. - nv, 5.); F = min(2. * F / (1. + F) * uPower, .45);
      // Tempered glass is slightly wavy: the reflection of the sky swims a little.
      vec3 r = reflect(-v, normalize(n + (vec3(sin(q.y * 5. + id), sin(q.x * 4.3 + id * 2.), 0.).yxz) * .0035));
      float w = inside * (end ? (vP.z < 0. ? uShare.x : uShare.y) : (vP.x < 0. ? uShare.z : uShare.w));
      vec3 sky = heaven(r) * F * (1. - w);
      /* Dirt: hand prints at hand height, dust and sand splashes at the bottom, ball marks. */
      vec2 g = q * vec2(.55, .5) + vec2(hash(vec2(id, 1.)), hash(vec2(id, 2.))); vec3 d = texture2D(uDirt, g).rgb; float low = exp(-q.y * 2.6), hand = smoothstep(.7, 1.05, q.y) * smoothstep(1.95, 1.5, q.y) * smoothstep(.35, .75, texture2D(uDirt, g * .23 + .4).r + .25);
      float dirt = d.r * hand * .17 + d.g * (.02 + .24 * low) + d.b * d.b * .09 + low * low * .05;
      for (int i = 0; i < 5; i++) { float k = float(i); vec2 c = vec2(hash(vec2(id, k + 3.)) * 1.7 + .15, .25 + 2. * hash(vec2(id, k + 9.)) * hash(vec2(id, k + 21.))), e = (q - c) * vec2(1., .92); float l = length(e), fuzz = texture2D(uDirt, e * 4. + k * .37).b; if (l < .05) dirt += smoothstep(.034, .026, l + (fuzz - .4) * .008) * (.35 + .65 * smoothstep(.004, .027, l)) * (.1 + .14 * hash(vec2(id, k + 5.))) * (.5 + .9 * fuzz); }
      // The edge: the green thickness of the glass and the dark gap between the panels.
      float b = min(min(q.x, 2. - q.x), top - q.y), px = max(fwidth(along), fwidth(vP.y)) * 1.4, edge = clamp((.0065 - b) / max(px, .001) + .5, 0., 1.) * min(1., .0065 / px + .25), gap = clamp((.0014 - b) / max(px, .0006) + .5, 0., 1.) * min(1., .0014 / px);
      vec3 lit = air(0.) * 1.1, glare = vec3(0.), l; float rr; for (int i = 0; i < 4; i++) { float e = beam(i, vP, l, rr); if (e <= 0.) continue; lit += uBeam * e * (.35 + .65 * abs(dot(n, l))) * .8; glare += uBeam * e * (pow(max(dot(r, l), 0.), 60.) + .5 * pow(max(dot(-v, l), 0.), 24.)); }
      dirt = min(dirt, .3); vec3 dust = vec3(.62, .6, .55) * lit + glare * 1.2, rim = vec3(.2, .42, .36) * (lit * .8 + .05) + glare * .1;
      // The reflection is added to what is behind the glass; the dirt and the edge cover it. The glass itself makes it slightly darker and greener.
      vec3 base = vec3(.12), add = screen(base + sky) - screen(base); float a = .035 + .05 * (1. - nv); vec3 c = screen(vec3(.03, .05, .046)) * a;
      c = mix(c, screen(dust), dirt); a = mix(a, 1., dirt); c = mix(c, screen(rim), edge * .75); a = mix(a, 1., edge * .75); c *= 1. - gap * .6; a = mix(a, 1., gap * .6);
      gl_FragColor = vec4(c + add * (1. - edge), a);
    }`;
  const TAPE = `uniform sampler2D uTape; varying vec3 vP; varying vec3 vN; varying vec2 vUv;
    #include <clipping_planes_pars_fragment>
    ${GRID} ${LIGHT} ${OUT}
    void main() {
      #include <clipping_planes_fragment>
      vec2 q = vUv * 9.; vec4 t = texture2D(uTape, q); vec3 n = normalize(gl_FrontFacing ? vN : -vN), v = normalize(cameraPosition - vP), x = normalize(vec3(n.z, 0., -n.x) + vec3(1e-4, 0., 0.)); n = normalize(n - (x * (t.r * 2. - 1.) + vec3(0., 1., 0.) * (t.g * 2. - 1.)) * .3);
      // Two seams along the tape: a 4 mm stitch, a 2 mm gap. The fabric next to them is slightly pulled in.
      vec2 px = fwidth(vUv); float y = vUv.y, s = max(1. - abs(y - .046) / .0012, 1. - abs(y - .0395) / .0012), row = clamp(s, 0., 1.) * min(1., .0024 / px.y), dash = bars(vUv.x / .006, .66, px.x / .006), dip = exp(-pow(min(abs(y - .046), abs(y - .0395)) / .0022, 2.)) * min(1., .004 / px.y);
      vec3 paint = vec3(.8, .8, .77) * (.86 + .28 * (t.b - .5)) * (1. - .16 * dip) * (1. - .1 * smoothstep(.02, .055, y) * texture2D(uTape, vUv * .7).b); paint = mix(paint, vec3(.9, .9, .88), row * dash);
      vec3 sum = paint * air(n.y), l; float r; for (int i = 0; i < 4; i++) { float e = beam(i, vP, l, r); if (e > 0.) sum += uBeam * e * paint * (max(dot(n, l), 0.) + .12 * max(-dot(n, l), 0.)); }
      gl_FragColor = vec4(screen(sum), 1.);
    }`;

  class Court {
    constructor(w) {
      this.w = w; this.on = false; const v4 = () => new T.Vector4(), flat = (r, g, b, a) => { const t = new T.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
      this.U = { uLamp: { value: [v4(), v4(), v4(), v4()] }, uAxis: { value: [0, 1, 2, 3].map(() => new T.Vector3(0, -1, 0)) }, uCone: { value: new T.Vector2(0, 1) }, uBeam: { value: new T.Color() }, uAir: { value: [0, 1, 2].map(() => new T.Color()) }, uFace: { value: 0.01 }, uShare: { value: v4() },
        uSkyMap: { value: null }, uGround: { value: new T.Color() }, uDome: { value: new T.Vector3(0, 1, 1.6) }, uPower: { value: 1 }, uTurf: { value: flat(128, 128, 128, 150) }, uDirt: { value: flat(0, 0, 0, 255) }, uTape: { value: flat(128, 128, 128, 255) }, uFelt: { value: flat(128, 128, 128, 128) } };
    }
    build() {
      const w = this.w, { Bake } = root.Figures, kit = root.CourtKit, M = w.solids[0].material, big = [new Bake(), new Bake()], small = [new Bake(), new Bake()], FINE = new Set(['#b9bec2', '#14181c']);
      const wires = kit.build((g, color, m, front) => { (FINE.has(color) ? small : big)[front ? 1 : 0].add(g, color, { m }); g.dispose(); }, Bake), S = w.scene, put = (g, m, order) => { const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.visible = false; S.add(o); return o; };
      const solid = (b, shade) => { const o = put(b.geo(), M, -2); o.castShadow = shade; o.receiveShadow = true; if (!shade) o.userData.noMirror = true; w.solids.push(o); return o; }, [side, front] = big.map(b => solid(b, true)), [s2, f2] = small.map(b => solid(b, false));
      const mat = (fragmentShader, extra, o) => { const m = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader, side: T.DoubleSide, transparent: true, depthWrite: false, clipping: true, ...o }); m.uniforms = { ...this.U, ...extra }; return m; }, grid = (a, b, c, d, paint) => ({ uGrid: { value: new T.Vector4(a, b, c, d) }, uPaint: { value: new T.Color(paint) } });
      this.wireM = mat(WIRE, grid(C.cell, C.wire, 0, 0.05, '#27323c')); this.netM = mat(WIRE, grid(C.net, C.cord, 0.0027, 0.012, '#1b2026')); this.tapeM = mat(TAPE, {}, { transparent: false, depthWrite: true }); this.glassM = mat(GLASS, {}, { clipping: false, premultipliedAlpha: true });
      const wire = put(wires.wire.geo(), this.wireM, 2), wireF = put(wires.front.geo(), this.wireM, 2), net = put(kit.net(), this.netM, 1), tape = put(kit.tapes(), this.tapeM, -2); tape.castShadow = true;
      const glass = put(w.paneSides.geometry, this.glassM, 2), glassF = put(w.paneFront.geometry, this.glassM, 2); glass.userData.noMirror = glassF.userData.noMirror = true;
      this.mine = [side, s2, wire, net, tape, glass]; this.front = [front, f2, wireF, glassF];
    }
    // The simple court and the detailed court swap places. We do not delete the glass, wire and net of the simple court: the mirrors and the checks use their shape.
    setOn(v) {
      if (v === this.on) return; this.on = v; if (v && !this.mine) this.build(); const w = this.w, old = [w.solids[0], w.wireSides, w.net, w.paneSides], oldF = [w.solids[1], w.wireFront, w.paneFront];
      for (const o of old) o.visible = !v; for (const o of this.mine) o.visible = v; for (const o of v ? oldF : this.front) o.visible = false; w.near = v ? this.front : oldF; w.pane = v ? this.front[3] : w.paneFront; for (const o of w.near) o.visible = true; if (v) this.load();
    }
    // Light: the same lamps, sun and sky that the physical materials have. real is GfxReal.
    light(real, key, k, P) {
      const U = this.U, L = LOOK[key], night = key === 'evening', S = U.uLamp.value; U.uBeam.value.set(k.tint); if (night) U.uBeam.value.multiplyScalar(k.lamp / PI); else U.uBeam.value.multiplyScalar(k.sun);
      real.lamps.forEach((l, i) => { if (night) { S[i].set(l.position.x, l.position.y, l.position.z, 1); U.uAxis.value[i].copy(l.target.position).sub(l.position).normalize(); } else S[i].set(0, 0, 0, 0); }); if (!night) { const q = real.sun.position.clone().normalize(); S[0].set(q.x, q.y, q.z, 0); } else U.uCone.value.set(Math.cos(k.angle * PI / 180), Math.cos(k.angle * (1 - k.edge) * PI / 180));
      const m = root.SKIES[key].mean, t = new T.Color(m[0], m[1], m[2]), g = 0.2126 * t.r + 0.7152 * t.g + 0.0722 * t.b; t.multiplyScalar(1 / g).lerp(new T.Color(1, 1, 1), 0.45); L.air.forEach((a, i) => U.uAir.value[i].copy(i < 2 ? t : new T.Color(0.5, 0.85, 1.3)).multiplyScalar(a));
      U.uFace.value = k.face; U.uSkyMap.value = real.skyM.uniforms.map.value; U.uDome.value.set(real.skyM.uniforms.turn.value, k.sky, (90 + root.SKIES.evening.down) * PI / 180); U.uGround.value.set(P.base).multiplyScalar(k.floor * (night ? 0.2 : 0.8)); U.uPower.value = L.power;
    }
    load() {
      if (this.wait) return this.wait; const pic = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => { const go = () => ok(i); i.decode().then(go, go); }; i.onerror = () => no(new Error('a court photo did not open')); i.src = src; });
      return this.wait = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/court-maps.js' + (root.BUILD || ''); s.onload = ok; s.onerror = () => no(new Error('court-maps.js did not load')); document.head.append(s); }).then(async () => {
        const D = root.COURT_MAPS; root.COURT_MAPS = null; const [turf, dirt, tape, felt] = await Promise.all([D.turf, D.dirt, D.tape, D.felt].map(pic));
        // A sheet of gray squares → planes of numbers.
        const planes = i => { const n = i.height, c = document.createElement('canvas'); c.width = i.width; c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); return Array.from({ length: Math.round(i.width / n) }, (_, k) => { const d = x.getImageData(k * n, 0, n, n).data, a = new Uint8Array(n * n); for (let j = 0; j < a.length; j++) a[j] = d[j * 4]; return a; }); };
        const make = (n, f) => { const o = new Uint8Array(n * n * 4); for (let j = 0; j < n * n; j++) f(o, j * 4, j); const t = new T.DataTexture(o, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, this.w.r.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
        // r, g: slope from the height, b: tone, a: height
        const relief = (n, [h, t], k) => make(n, (o, q, j) => { const x = j % n, y = j - x, M = n - 1, b = v => Math.max(0, Math.min(255, Math.round(127.5 + v))); o[q] = b((h[y + (x + 1 & M)] - h[y + (x - 1 & M)]) * k); o[q + 1] = b((h[(y + n) % (n * n) + x] - h[(y - n + n * n) % (n * n) + x]) * k); o[q + 2] = t[j]; o[q + 3] = h[j]; });
        const set = (k, t) => { this.U[k].value.dispose(); this.U[k].value = t; }, d = planes(dirt); set('uTurf', relief(turf.height, planes(turf), 0.9)); set('uTape', relief(tape.height, planes(tape).reverse(), 0.8)); set('uFelt', relief(felt.height, planes(felt), 0.8)); set('uDirt', make(dirt.height, (o, q, j) => { o[q] = d[0][j]; o[q + 1] = d[1][j]; o[q + 2] = d[2][j]; o[q + 3] = 255; }));
        if (this.w.onReady) this.w.onReady();
      }).catch(e => { console.error('The court photos did not load, the surface stays flat:', e.message); });
    }
  }
  root.GfxCourt = { create: w => new Court(w), GRID, LIGHT, SHADE, LOOK };
})(self);
