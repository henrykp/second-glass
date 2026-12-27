/* Changes without a freeze. The programs of the graphics card are built in the background, the photos go to it one by one, and the screen shows the previous picture for now.
   Without this, a change from day to night stopped the page for seconds: another number of lamps means other programs for all court materials.
   When everything is ready and the computer is free, the other time of day is prepared in advance in the same way. */
(function (root) {
  'use strict';
  const T = root.THREE;
  const LONG = 20000, SLICE = 6, PATIENCE = 1800;      // ms: how long to wait for a program, how long to occupy the page at a time, and how long to wait for the real photos before the simple surroundings show
  const sleep = t => new Promise(ok => { setTimeout(ok, t); });
  // Yield to the page and continue. In a hidden tab a timer fires once per second, but a message comes at once.
  const pause = () => new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
  const calm = () => new Promise(ok => { if (root.requestIdleCallback) root.requestIdleCallback(ok, { timeout: 1500 }); else setTimeout(ok, 60); });

  class Warm {
    constructor(w) { this.w = w; this.busy = false; this.turn = 0; this.async = w.r.extensions.has('KHR_parallel_shader_compile'); this.done = new Set(); this.poses = []; this.pause = pause; }

    // What will be drawn: what is visible now, the court markers and the people. early: without the surroundings, the real ones will replace them soon.
    list(early) {
      const w = this.w, L = new Set(), add = o => { if (o.material) L.add(o); }, look = o => { if (!o.visible || early && o === w.around) return; add(o); for (const c of o.children) look(c); };
      look(w.scene); for (const o of w.overlays) o.traverse(add); if (w.gfx && w.gfx.set.reflect && w.gfx.reflect.sides) for (const o of [w.gfx.reflect.sides, w.gfx.reflect.back]) L.add(o); if (root.Humans && root.Humans.on) for (const h of root.Humans.all) if (h.m) for (const o of [...h.bodies, h.veil]) L.add(o); return [...L];
    }
    /* Build the programs for these objects. o: scene: where to take the light and the fog from, step: how to yield to the page, to: where the picture goes (the program depends on it).
       clear: without fog: this is how three.js draws shadows.
       alien: the light is from another scene: such materials get a mark, and three.js checks them again in the next frame. */
    async programs(list, o) {
      const { r: R, cam, scene, gfx } = this.w, { step = pause, alien = false, clear = false } = o || {}, from = o && o.scene || scene, P = R.properties, me = this.turn, wait = new Set(); if (!this.async) return true;
      for (let i = 0; i < list.length;) {
        const to = o && o.to !== undefined ? o.to : gfx && gfx.offscreen ? gfx.target() : null, end = performance.now() + SLICE, fog = from.fog; R.setRenderTarget(to); if (clear) from.fog = null;
        // Different meshes can have the same material but different programs, so each program is remembered at once.
        try { while (i < list.length && performance.now() < end) { const x = list[i++]; for (const m of R.compile({ traverse: f => f(x), traverseVisible() {} }, cam, from)) { const q = P.get(m); if (q.currentProgram) wait.add(q.currentProgram); if (alien) q.lightsStateVersion = -1; } } } finally { R.setRenderTarget(null); from.fog = fog; }
        await step(); if (me !== this.turn) return false;
      }
      const end = performance.now() + LONG; while (wait.size && performance.now() < end) { for (const p of wait) if (!p.program || p.isReady()) wait.delete(p); if (wait.size) await sleep(12); if (me !== this.turn) return false; } return true;
    }
    // A simple picture in linear numbers: shadows, beams and bloom are drawn into it.
    get plain() { return this.rt || (this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType })); }
    /* three.js draws shadows with its own material and does not give it out. We prepare equal ones: equal materials share a program. */
    shades(list) {
      const S = this.casts || (this.casts = new Map()), L = [], flip = { [T.FrontSide]: T.BackSide, [T.BackSide]: T.FrontSide, [T.DoubleSide]: T.DoubleSide }, seen = new Set();
      for (const o of list) { if (!o.castShadow || !o.material || o.customDepthMaterial) continue; const m = o.material, side = m.shadowSide === null || m.shadowSide === undefined ? flip[m.side] : m.shadowSide, k = side + '|' + !!m.map, id = k + !!o.isSkinnedMesh + !!o.isInstancedMesh; if (seen.has(id)) continue; seen.add(id); if (!S.has(k)) S.set(k, new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side, map: m.map })); L.push(Object.create(o, { material: { value: S.get(k) } })); }
      return L;
    }
    // Full-screen passes: corners, beams, bloom, output.
    async passes(step) {
      const g = this.w.gfx, none = { isScene: true, fog: null, environment: null, traverseVisible() {} }; if (!g || !g.offscreen) return true; const all = [g.ao, g.light, g.post].flatMap(e => e.passes ? e.passes(g.set) : []), out = p => all.filter(x => !!x.screen === p).map(x => x.mesh);
      return await this.programs(out(false), { scene: none, to: this.plain, step }) && this.programs(out(true), { scene: none, to: null, step });
    }
    // Everything for one set of lamps. scene: another scene, if the light is not the current one.
    async set(list, o) {
      const g = this.w.gfx, sh = this.shades(list); if (!await this.programs(list, o)) return; if (sh.length && !await this.programs(sh, { ...o, to: this.plain, clear: true })) return;
      if (g && g.set.reflect && g.reflect.twins) await g.reflect.twins((L, to) => this.programs(L, { ...o, to }));
    }
    // The sky probe is drawn in its own scene; its programs are necessary before the first frame.
    async probe() { const g = this.w.gfx; if (this.primed || !this.async || !g.real.models) return; this.primed = true; await this.programs(g.real.models(), { scene: { isScene: true, fog: null, environment: null, traverseVisible() {} }, to: this.plain }); }
    // Before the change, while the screen shows the previous picture: the sky, the relief patterns, the probe programs.
    async prime(o) { const g = this.w.gfx; if (!g) return; await Promise.all([o.real && g.real.early && Promise.race([g.real.early(o.place, o.night), sleep(PATIENCE)]), o.real && this.probe(), o.textures && root.GfxMaterials.early(pause)]); }
    // The photos go one by one. Otherwise the first frame would send all of them to the graphics card at once.
    async textures(list) {
      const R = this.w.r, P = R.properties, me = this.turn, seen = new Set(), see = v => { const t = v && v.isTexture ? v : v && v.value && v.value.isTexture ? v.value : null; if (t && !t.isRenderTargetTexture && t.image && t.version > 0 && P.get(t).__version !== t.version) seen.add(t); };
      for (const o of list) { const m = o.material; for (const k in m) see(m[k]); if (m.uniforms) for (const k in m.uniforms) see(m.uniforms[k]); } const g = this.w.gfx; if (g && g.set.real) for (const U of [g.real.court.U, g.real.land.U]) for (const k in U) see(U[k]);
      for (const t of seen) { R.initTexture(t); await pause(); if (me !== this.turn) return; }
    }
    /* The last preparation: the driver finishes a program when it draws with it for the first time, and this takes most of the time of the first frame.
       So first everything is drawn, one object at a time, into one pixel of an intermediate picture. Layers hide the rest: light and shadows stay as in the game. */
    async first() {
      const w = this.w, { r: R, scene: S, cam, gfx: g } = w, me = this.turn; if (!g || !g.offscreen || !g.on) return; const all = [], one = new Map(), rt = g.target();
      const look = o => { if (!o.visible) return; if (o.material) { all.push(o); const k = o.material.uuid + !!o.isSkinnedMesh + !!o.isInstancedMesh + !!o.castShadow; if (!one.has(k)) one.set(k, o); } for (const c of o.children) look(c); }; look(S);
      const L = [...one.values()]; for (let i = 0; i < L.length;) {
        const end = performance.now() + SLICE, was = all.map(o => o.layers.mask), test = rt.scissorTest, box = rt.scissor.clone(); rt.scissorTest = true; rt.scissor.set(0, 0, 1, 1); for (const o of all) o.layers.mask = 0;
        try { while (i < L.length && performance.now() < end) { const o = L[i++], at = all.indexOf(o); o.layers.mask = was[at]; if (g.set.reflect) g.reflect.render(R, S, cam); R.setRenderTarget(rt); R.render(S, cam); o.layers.mask = 0; } }
        finally { all.forEach((o, j) => { o.layers.mask = was[j]; }); rt.scissorTest = test; rt.scissor.copy(box); R.setRenderTarget(null); }
        await pause(); if (me !== this.turn) return;
      }
    }
    async all(early) {
      const me = this.turn, ok = () => me === this.turn, L = this.list(early); await this.set(L); if (!ok()) return; await this.passes(); if (!ok() || early) return;
      for (const [on, off] of this.poses) { on(); try { await this.programs(this.list()); } finally { off(); } if (!ok()) return; } await this.textures(L); if (ok()) await this.first();
    }
    /* The change: f changes the location, time or quality, o: what will be: place, night and the effect sets real, textures.
       While busy, the main loop draws nothing and the rally waits. */
    async change(f, o) {
      const w = this.w, me = ++this.turn; this.busy = true; if (this.onBusy) this.onBusy(true);
      try { if (o) { await this.prime(o); if (me !== this.turn) return; } f(); const ready = w.ready(); if (this.async) { await Promise.all([Promise.race([ready, sleep(PATIENCE)]), this.all(true)]); if (me === this.turn) await this.all(); } else await Promise.race([ready, sleep(PATIENCE)]); }
      catch (e) { console.error('Picture preparation stopped:', e); }
      if (me !== this.turn) return; this.busy = false; w.rest(); if (this.onBusy) this.onBusy(false); if (w.onReady) w.onReady(); this.ahead(me);
    }
    // The other time of day, in advance and only in free time. It does not need its own scene: a set of lamps is enough.
    async ahead(me) {
      await this.w.ready(); await sleep(2500); const w = this.w, g = w.gfx, key = () => w.gfx.real.key() + JSON.stringify(g.set); if (me !== this.turn || !this.async || !g || !g.set.real || this.done.has(key())) return; this.done.add(key());
      const night = g.real.key() === 'evening', L = night ? [g.real.sun] : g.real.lamps, S = w.scene, other = { isScene: true, fog: S.fog, environment: S.environment, background: null, overrideMaterial: null, traverseVisible: f => L.forEach(f) }, list = this.list();
      try { await this.set(list, { scene: other, step: calm, alien: true }); if (me === this.turn) g.real.fetch(night ? 'day' : 'evening'); } catch (e) { console.warn('The other time of day is not prepared in advance:', e.message); }
    }
  }
  root.Warm = Warm;
})(self);
