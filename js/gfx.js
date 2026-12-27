/* Graphics: which effects are on and in what order they are drawn.
   When everything is off, the frame is drawn in the same way as without this file: directly to the screen, without intermediate pictures.
   Each effect is in its own file and knows nothing about its neighbours:
     gfx-real.js      — GfxReal: physical light, sky, film curve and soft shadows;
     gfx-ao.js        — GfxAo: shading in corners and under objects;
     gfx-materials.js — GfxMaterials: materials and relief of the surfaces (PBR);
     gfx-reflect.js   — GfxReflect: reflections in planes;
     gfx-light.js     — GfxLight: visible light beams;
     gfx-post.js      — GfxPost: bloom, color grading and output to the screen.
   The choice of the player (want) and what is really drawn (set) are stored separately: an effect can be on pause
   because the computer is too slow (paused), or not work on this graphics card (broken). The saved choice does not change because of this. */
(function (root) {
  'use strict';
  const OFF = { real: false, textures: false, soft: false, ao: false, reflect: false, bloom: false, light: false, grade: false, fine: false }, KEYS = Object.keys(OFF);
  /* All the speed and look settings are here.
     LEVELS: sets of effects, FIRST: the set for a new player, SHED: what to turn off, and in what order, if the computer is too slow. */
  const LEVELS = { simple: { ...OFF }, balanced: { ...OFF, real: true, textures: true, bloom: true, grade: true }, high: { real: true, textures: true, soft: true, ao: true, reflect: true, bloom: true, light: true, grade: true, fine: false }, ultra: null };
  LEVELS.ultra = { ...LEVELS.high, fine: true };
  const FIRST = 'balanced', SHED = ['fine', 'light', 'reflect', 'ao', 'soft', 'bloom', 'grade', 'textures', 'real'];
  // The order in which effects come back one by one after a failure: first those that depend less on the others.
  const RETRY = ['real', 'soft', 'textures', 'grade', 'bloom', 'ao', 'reflect', 'light', 'fine'];
  // More detail: antialiasing, screen pixels and soft shadow samples. The first number is without fine.
  const FINE = { samples: [4, 8], pixels: [3.7e6, 8.3e6], taps: [14, 32], lamp: [2048, 4096], mirror: [0.5, 0.8], mirrorSamples: [2, 4] };

  // The saved choice → { level, own }. We store the name of the set, not its contents: we can adjust a set, and it changes for all users. An unknown value becomes the default set.
  function read(o) {
    const g = o && typeof o === 'object' ? o : {}, w = g.own && typeof g.own === 'object' ? g.own : null, own = w ? Object.fromEntries(KEYS.map(k => [k, w[k] === true])) : null;
    return { level: Object.hasOwn(LEVELS, g.level) || g.level === 'own' && own ? g.level : FIRST, own };
  }
  const effects = g => ({ ...(g.level === 'own' ? g.own : LEVELS[g.level]) });
  // A click on a set. "Custom" restores the previous custom set, and the first time it starts with what is on now.
  const choose = (g, level) => read({ level, own: level === 'own' && !g.own ? effects(g) : g.own });
  // A click on one effect.
  const flip = (g, k, on) => ({ level: 'own', own: { ...effects(g), [k]: on } });

  const NONE = { setOn() {}, onPlace() {}, render() { return null; } };

  class Pipeline {
    constructor(world) {
      this.w = world; this.want = { ...OFF }; this.set = { ...OFF }; this.paused = {}; this.broken = {}; this.place = null; this.onChange = null; this.watch = 0; this.bad = false; this.deaf = false;
      const R = world.r, half = R.capabilities.isWebGL2 && (R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float'));
      if (!half) for (const k of R.capabilities.isWebGL2 ? ['reflect', 'bloom', 'light', 'grade', 'ao', 'real', 'soft', 'fine'] : KEYS) this.broken[k] = true;
      // A program that did not build draws black and says nothing, so we learn about the error from three.js and handle it right after the frame.
      R.debug.onShaderError = (gl, p, vs, fs) => { this.bad = true; console.error('The shader did not compile:', [gl.getProgramInfoLog(p), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join('\n')); };
      const make = (name, keys) => { if (!keys.every(k => this.broken[k])) try { return root[name].create(world); } catch (e) { this.blame(keys, e); } return NONE; };
      this.real = make('GfxReal', ['real']); this.ao = make('GfxAo', ['ao']); this.materials = make('GfxMaterials', ['textures']); this.reflect = make('GfxReflect', ['reflect']); this.light = make('GfxLight', ['light']); this.post = make('GfxPost', ['bloom', 'grade', 'light', 'ao']);
    }
    get on() { const s = this.set; return KEYS.some(k => s[k]); }
    get offscreen() { const s = this.set; return s.bloom || s.light || s.grade || s.ao; }

    // The choice of the player; o is a part of the OFF set. The pauses are removed: the person asks to try again.
    use(o) { for (const k of KEYS) if (k in o) this.want[k] = !!o[k]; this.paused = {}; if (this.w.rest) this.w.rest(true); this.apply(this.want); }
    apply(ask) {
      const s = this.set, was = s.real; for (const k of KEYS) s[k] = !!ask[k] && !this.broken[k] && !this.paused[k]; if (!s.real) s.soft = false;      // soft shadows are a part of physical light
      this.detail(s.fine); const go = this.each((e, n) => e.setOn(n === 'post' ? { bloom: s.bloom, grade: s.grade } : s[n === 'materials' ? 'textures' : n])); if (!go) return this.apply(ask);
      // Physical light replaced the materials, and the color and the beams depend on it: the neighbours must look around again.
      if (s.real !== was && this.place) { const { place, night, P } = this.place, ok = this.each((e, n) => { if (n !== 'real' && n !== 'ao' && n !== 'reflect') { if (e.onPeople) e.onPeople(); e.onPlace(place, night, P); } }); if (!ok) return this.apply(ask); }
      if (s.real && this.real.setSoft) this.real.setSoft(s.soft);
      if (!this.offscreen && this.rt) { this.rt.dispose(); this.rt = null; }
      this.watch = 2;
    }
    // Extra detail: the same effects with more detail.
    detail(v) {
      const f = v ? 1 : 0; if (this.fine === f) return; this.fine = f; if (this.rt) { this.rt.dispose(); this.rt = null; }
      if (this.real.setDetail) this.real.setDetail(FINE.taps[f], FINE.lamp[f]); if (this.reflect.setDetail) this.reflect.setDetail(FINE.mirror[f], FINE.mirrorSamples[f]);
      this.w.pixels = FINE.pixels[f]; if (this.w.box && this.w.size) this.w.size(...this.w.box);
    }
    // How many samples per pixel the graphics card can do for this type of picture.
    samples() { const gl = this.w.r.getContext(), a = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES); return Math.min(FINE.samples[this.fine || 0], a && a.length ? a[0] : 4); }
    // Calls a method of each effect. An effect that fails is off until the page reloads; false means that there was one.
    each(f) {
      let ok = true;
      for (const [n, keys] of [['real', ['real']], ['ao', ['ao']], ['materials', ['textures']], ['reflect', ['reflect']], ['light', ['light']], ['post', ['bloom', 'grade', 'light', 'ao']]]) try { this.bad = false; f(this[n], n); if (this.bad) throw new Error('shader'); } catch (e) {
        ok = false; const x = this[n]; this[n] = NONE; try { x.setOn(n === 'post' ? { bloom: false, grade: false } : false); } catch (e2) { /* already broken */ } this.blame(keys, e);
      }
      return ok;
    }
    blame(keys, e) { for (const k of keys) this.broken[k] = true; console.error('The effect is off:', keys.join(), e || ''); }
    // The computer is too slow: put off the most expensive active effect. false means that there is nothing more to put off.
    shed() { const k = SHED.find(x => this.set[x]); if (!k) return false; this.paused[k] = true; this.apply(this.want); if (this.onChange) this.onChange(k); return true; }

    // The surroundings are built again: place is the location, night tells if it is night, P is the result of Places.build.
    onPlace(place, night, P) { this.place = { place, night, P }; if (!this.each(e => e.onPlace(place, night, P))) this.apply(this.want); this.watch = 2; }
    // The players are built again. Not each effect has the method onPeople.
    onPeople() { if (!this.each(e => { if (e.onPeople) e.onPeople(); })) this.apply(this.want); this.watch = 2; }

    target() {
      const T = root.THREE, q = this.w.r.getDrawingBufferSize(this.wh = this.wh || new T.Vector2()); let rt = this.rt;
      if (!rt) { rt = this.rt = new T.WebGLRenderTarget(q.x, q.y, { type: T.HalfFloatType, samples: this.samples(), depthTexture: new T.DepthTexture(q.x, q.y, T.UnsignedIntType) }); rt.texture.colorSpace = T.SRGBColorSpace; rt.isXRRenderTarget = true; this.watch = 2; }
      else if (rt.width !== q.x || rt.height !== q.y) { rt.setSize(q.x, q.y); this.watch = 2; }
      return rt;
    }
    draw() {
      const w = this.w, R = w.r, s = this.set;
      if (s.reflect) this.reflect.render(R, w.scene, w.cam);
      if (!this.offscreen) { R.setRenderTarget(null); R.render(w.scene, w.cam); return; }
      const rt = this.target(), f = w.scene.fog.color, was = this.fog = (this.fog || f.clone()).copy(f); R.setRenderTarget(rt);
      // The picture is written directly in screen colors: glass, net and fog blend in the same numbers as without effects. three.js does not convert the fog for such a picture, so we convert it ourselves.
      try { f.convertLinearToSRGB(); R.render(w.scene, w.cam); } finally { f.copy(was); }
      const rays = s.light ? this.light.render(R, rt, w.cam) : null;
      this.post.render(R, rt, rays, s.ao ? this.ao.render(R, rt, w.cam) : null); R.setRenderTarget(null);
    }
    render() {
      if (!this.on) { this.draw(); return; }
      // It is expensive to ask the graphics card about errors, so we do it only in the first frames after a change.
      const look = this.watch > 0; if (look) this.watch--; const undo = look ? this.snapshot() : null;
      if (!this.attempt(look)) this.heal(undo);
    }
    attempt(look) {
      const R = this.w.r, gl = R.getContext(); this.bad = false; look = look && !this.deaf; if (look) for (let i = 0; i < 9 && gl.getError(); i++);
      try { this.draw(); } catch (e) { this.bad = true; console.error('The frame with effects was not drawn:', e); }
      if (look && !this.bad) { const e = gl.getError(); if (e) { this.bad = true; console.error('WebGL error in a frame with effects:', e); } }
      return !this.bad || gl.isContextLost();
    }
    // An effect could fail in the middle of a frame and leave the scene and the render settings changed.
    snapshot() {
      const { r: R, scene: S } = this.w, seen = []; S.traverse(o => seen.push([o, o.visible])); const k = ['autoClear', 'autoClearColor', 'autoClearDepth', 'sortObjects', 'clippingPlanes', 'localClippingEnabled', 'toneMapping', 'outputColorSpace'], v = k.map(x => R[x]), a = R.shadowMap.autoUpdate, bg = S.background, om = S.overrideMaterial;
      return () => { for (const [o, x] of seen) o.visible = x; k.forEach((x, i) => { R[x] = v[i]; }); R.shadowMap.autoUpdate = a; S.background = bg; S.overrideMaterial = om; };
    }
    /* The frame failed. We go back to the simple picture and add the effects one by one: an effect that breaks the frame is off until the page reloads.
       During this the player sees the court, not a black screen. */
    heal(back) {
      const list = RETRY.filter(k => this.set[k]), ask = { ...OFF }, R = this.w.r;
      const go = () => { if (back) back(); this.apply(ask); R.setRenderTarget(null); R.resetState(); return this.attempt(true); };
      if (!go()) { if (R.getContext().isContextLost()) return; this.deaf = true; }        // there are errors without effects too: they tell us nothing
      let ok = true; for (const k of list) { ask[k] = true; if (this.broken[k]) continue; ok = go(); if (!ok) { ask[k] = false; this.blame([k]); } }
      if (!ok) go(); this.watch = 0; if (this.onChange) this.onChange(null);
    }
  }
  const api = { Pipeline, OFF, KEYS, LEVELS, FIRST, SHED, read, effects, choose, flip }; root.Gfx = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
