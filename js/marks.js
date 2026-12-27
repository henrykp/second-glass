/* Hints above the court, as in a sports broadcast: the flight line, rings on the floor and the glass, number plates.
   They are the same at each graphics level, have no light and are not in reflections. This file does not know the rules of the game. */
(function (root) {
  'use strict';
  const T = root.THREE, INK = '#0b1a2c';

  /* A ribbon that faces the eyes. An angle sets its thickness, so it looks the same near and far; wide is the limit in metres below which the ribbon does not become narrower.
     A point has at = side (−1, 1), time, thickness (fraction), opacity. */
  const LINE_V = `attribute vec3 dir; attribute vec4 at; uniform float thin, wide; varying vec4 vAt;
    void main() {
      vec3 e = position - cameraPosition, s = cross(dir, e); s /= max(length(s), 1e-6); vAt = at; vec3 transformed = position + s * at.x * max(wide, thin * length(e)) * at.z;
      #include <project_vertex>
    }`;
  const LINE_F = `uniform vec3 color, ink; uniform float opacity, now, edge, past; varying vec4 vAt;
    void main() {
      float x = abs(vAt.x), s = fwidth(vAt.x), core = 1. - smoothstep(edge - s, edge + s * .5, x), rim = (1. - smoothstep(edge, 1., x)) * .42;
      // The part of the path behind the ball is paler: you see where the ball is and what comes next.
      float k = opacity * vAt.w * mix(past, 1., smoothstep(now - .03, now + .03, vAt.y)), a = max(core, rim); if (a * k < .004) discard;
      gl_FragColor = vec4(mix(ink, color, core / a), a * k);
      #include <colorspace_fragment>
    }`;
  class Ribbon extends T.Mesh {
    // o: thin is half of the thickness in radians, wide is in metres, edge is the fraction of the core, and the rest is a dark rim
    constructor(max, color, o) {
      const g = new T.BufferGeometry(), buf = (n, k) => { const a = new T.BufferAttribute(new Float32Array(max * 2 * n), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; }, ix = []; for (let i = 0; i < max - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(ix);
      super(g, new T.ShaderMaterial({ vertexShader: LINE_V, fragmentShader: LINE_F, transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { color: { value: new T.Color(color) }, ink: { value: new T.Color(o.ink || INK) }, opacity: { value: 1 }, now: { value: -99 }, past: { value: 0.32 }, thin: { value: o.thin || 0 }, wide: { value: o.wide || 0 }, edge: { value: o.edge || 0.5 } } }));
      this.max = max; this.p = buf(3, 'position'); this.d = buf(3, 'dir'); this.a = buf(4, 'at'); this.frustumCulled = false; this.visible = false; this.n = 0; const m = this.material; m.opacity = o.opacity || 1; this.onBeforeRender = () => { m.uniforms.opacity.value = m.opacity; m.uniformsNeedUpdate = true; };
    }
    begin() { this.n = 0; }
    add(x, y, z, t, w, k) { const n = this.n; if (n >= this.max) return; for (const s of [0, 1]) { this.p.setXYZ(n * 2 + s, x, y, z); this.a.setXYZW(n * 2 + s, s * 2 - 1, t || 0, w === undefined ? 1 : w, k === undefined ? 1 : k); } this.n++; }
    end() {
      const p = this.p.array, n = this.n; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 6, b = Math.min(n - 1, i + 1) * 6; for (const s of [0, 1]) this.d.setXYZ(i * 2 + s, p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]); }
      this.p.needsUpdate = this.d.needsUpdate = this.a.needsUpdate = true; this.geometry.setDrawRange(0, Math.max(0, n - 1) * 6); this.visible = n > 1;
    }
  }

  /* A ring. A formula draws it, so the edge is smooth at each distance. r: radius, line: thickness, fill: fill, dot: a dot in the centre, ticks: tick marks. */
  const DISC_V = 'varying vec2 vQ; uniform float size; void main() { vQ = uv * 2. - 1.; vQ *= size; vec3 transformed = position;\n#include <project_vertex>\n}';
  const DISC_F = `uniform vec3 color, ink; uniform float opacity, r, line, fill, dot0, ticks; varying vec2 vQ;
    void main() {
      float d = length(vQ), s = max(fwidth(d), 1e-5), w = max(line * .5, s * .8), ring = 1. - smoothstep(w - s * .5, w + s, abs(d - r)), rim = (1. - smoothstep(w, w * 2.2 + s, abs(d - r))) * .3, in0 = 1. - smoothstep(r - s, r, d);
      float a = max(ring, fill * in0 * (.45 + .55 * d * d / (r * r)));
      if (dot0 > 0.) a = max(a, 1. - smoothstep(dot0 - s, dot0 + s, d));
      if (ticks > 0.) { vec2 q = abs(vQ); float t = min(q.x, q.y), l = max(q.x, q.y); a = max(a, (1. - smoothstep(w - s * .5, w + s, t)) * step(r, l) * (1. - smoothstep(r + ticks - s, r + ticks + s, l))); }
      float k = max(a, rim); if (k * opacity < .004) discard; gl_FragColor = vec4(mix(ink, color, a / k), k * opacity);
      #include <colorspace_fragment>
    }`;
  class Disc extends T.Mesh {
    constructor(color, o) {
      const size = (o.r + (o.ticks || 0) + (o.line || 0.03) * 1.6) * 1.04, n = Math.max(2, Math.ceil(size / 0.12)); super(new T.PlaneGeometry(size * 2, size * 2, n, n), new T.ShaderMaterial({ vertexShader: DISC_V, fragmentShader: DISC_F, transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { color: { value: new T.Color(color) }, ink: { value: new T.Color(INK) }, opacity: { value: 1 }, size: { value: size }, r: { value: o.r }, line: { value: o.line || 0.03 }, fill: { value: o.fill || 0 }, dot0: { value: o.dot || 0 }, ticks: { value: o.ticks || 0 } } }));
      this.frustumCulled = false; const m = this.material; m.opacity = o.opacity || 1; this.onBeforeRender = () => { m.uniforms.opacity.value = m.opacity; m.uniformsNeedUpdate = true; };
    }
    flat(y) { this.rotation.x = -Math.PI / 2; this.position.y = y; return this; }
    // Lies on the surface that the ball touched. eye: for a racket hit the ring faces the camera.
    lay(e, eye) { this.position.set(e.x, e.y, e.z); this.rotation.set(0, 0, 0); if (e.type === 'floor') { this.rotation.x = -Math.PI / 2; this.position.y = 0.018; } else if (e.type === 'side') this.rotation.y = Math.PI / 2; else if (e.type === 'hit' && eye) this.lookAt(eye); }
  }

  // A number plate. The font can load later than the scene, so the drawing can repeat.
  function plate(n, face, line, ink) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    t.redraw = () => { const x = c.getContext('2d'); x.clearRect(0, 0, 256, 256); x.save(); x.shadowColor = 'rgba(6,16,30,.55)'; x.shadowBlur = 14; x.shadowOffsetY = 3; x.beginPath(); x.arc(128, 128, 104, 0, 7); x.fillStyle = face; x.fill(); x.restore(); x.beginPath(); x.arc(128, 128, 98, 0, 7); x.lineWidth = 9; x.strokeStyle = line; x.stroke(); x.fillStyle = ink; x.font = '800 168px "Sofia Sans Extra Condensed","Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 128, 139); t.needsUpdate = true; }; t.redraw(); return t;
  }
  root.Marks = { Ribbon, Disc, plate };
})(self);
