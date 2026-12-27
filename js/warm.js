/* Перемены без замирания. Программы видеокарты собираются в фоне, снимки уходят на неё по одному, а на экране пока прежняя картинка.
   Без этого смена дня на ночь останавливала страницу на секунды: другое число ламп — другие программы у всех материалов корта.
   Когда всё готово и компьютер свободен, так же заранее готовится другое время суток. */
(function (root) {
  'use strict';
  const T = root.THREE;
  const LONG = 20000, SLICE = 6, PATIENCE = 1800;      // мс: сколько ждать программы, сколько занимать страницу подряд и сколько ждать настоящие снимки, прежде чем показать простые окрестности
  const sleep = t => new Promise(ok => { setTimeout(ok, t); });
  // Уступить страницу и продолжить. Таймер в скрытой вкладке срабатывает раз в секунду, а сообщение — сразу.
  const pause = () => new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
  const calm = () => new Promise(ok => { if (root.requestIdleCallback) root.requestIdleCallback(ok, { timeout: 1500 }); else setTimeout(ok, 60); });

  class Warm {
    constructor(w) { this.w = w; this.busy = false; this.turn = 0; this.async = w.r.extensions.has('KHR_parallel_shader_compile'); this.done = new Set(); this.poses = []; this.pause = pause; }

    // Что нарисуется: видимое сейчас, метки корта и люди. early — без окрестностей: их вот-вот заменят настоящие.
    list(early) {
      const w = this.w, L = new Set(), add = o => { if (o.material) L.add(o); }, look = o => { if (!o.visible || early && o === w.around) return; add(o); for (const c of o.children) look(c); };
      look(w.scene); for (const o of w.overlays) o.traverse(add); if (w.gfx && w.gfx.set.reflect && w.gfx.reflect.sides) for (const o of [w.gfx.reflect.sides, w.gfx.reflect.back]) L.add(o); if (root.Humans && root.Humans.on) for (const h of root.Humans.all) if (h.m) for (const o of [...h.bodies, h.veil]) L.add(o); return [...L];
    }
    /* Собрать программы для этих предметов. o: scene — откуда взять свет и туман, step — как уступать страницу, to — куда пойдёт картинка (от этого зависит программа).
       clear — без тумана: так three.js рисует тени.
       alien — свет чужой: такие материалы помечаются, и three.js сверит их заново в ближайшем кадре. */
    async programs(list, o) {
      const { r: R, cam, scene, gfx } = this.w, { step = pause, alien = false, clear = false } = o || {}, from = o && o.scene || scene, P = R.properties, me = this.turn, wait = new Set(); if (!this.async) return true;
      for (let i = 0; i < list.length;) {
        const to = o && o.to !== undefined ? o.to : gfx && gfx.offscreen ? gfx.target() : null, end = performance.now() + SLICE, fog = from.fog; R.setRenderTarget(to); if (clear) from.fog = null;
        // Один материал бывает у разных сеток, и программы у них разные, поэтому каждая запоминается сразу.
        try { while (i < list.length && performance.now() < end) { const x = list[i++]; for (const m of R.compile({ traverse: f => f(x), traverseVisible() {} }, cam, from)) { const q = P.get(m); if (q.currentProgram) wait.add(q.currentProgram); if (alien) q.lightsStateVersion = -1; } } } finally { R.setRenderTarget(null); from.fog = fog; }
        await step(); if (me !== this.turn) return false;
      }
      const end = performance.now() + LONG; while (wait.size && performance.now() < end) { for (const p of wait) if (!p.program || p.isReady()) wait.delete(p); if (wait.size) await sleep(12); if (me !== this.turn) return false; } return true;
    }
    // Простая картинка в линейных числах: туда рисуются тени, лучи и свечение.
    get plain() { return this.rt || (this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType })); }
    /* Тени three.js рисует своим материалом, наружу его не отдаёт. Готовим такие же: программа у одинаковых материалов общая. */
    shades(list) {
      const S = this.casts || (this.casts = new Map()), L = [], flip = { [T.FrontSide]: T.BackSide, [T.BackSide]: T.FrontSide, [T.DoubleSide]: T.DoubleSide }, seen = new Set();
      for (const o of list) { if (!o.castShadow || !o.material || o.customDepthMaterial) continue; const m = o.material, side = m.shadowSide === null || m.shadowSide === undefined ? flip[m.side] : m.shadowSide, k = side + '|' + !!m.map, id = k + !!o.isSkinnedMesh + !!o.isInstancedMesh; if (seen.has(id)) continue; seen.add(id); if (!S.has(k)) S.set(k, new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side, map: m.map })); L.push(Object.create(o, { material: { value: S.get(k) } })); }
      return L;
    }
    // Проходы на весь экран: углы, лучи, свечение, вывод.
    async passes(step) {
      const g = this.w.gfx, none = { isScene: true, fog: null, environment: null, traverseVisible() {} }; if (!g || !g.offscreen) return true; const all = [g.ao, g.light, g.post].flatMap(e => e.passes ? e.passes(g.set) : []), out = p => all.filter(x => !!x.screen === p).map(x => x.mesh);
      return await this.programs(out(false), { scene: none, to: this.plain, step }) && this.programs(out(true), { scene: none, to: null, step });
    }
    // Всё для одного набора ламп. scene — чужая сцена, если свет не тот, что сейчас.
    async set(list, o) {
      const g = this.w.gfx, sh = this.shades(list); if (!await this.programs(list, o)) return; if (sh.length && !await this.programs(sh, { ...o, to: this.plain, clear: true })) return;
      if (g && g.set.reflect && g.reflect.twins) await g.reflect.twins((L, to) => this.programs(L, { ...o, to }));
    }
    // Проба неба рисуется в своей сцене; её программы нужны ещё до первого кадра.
    async probe() { const g = this.w.gfx; if (this.primed || !this.async || !g.real.models) return; this.primed = true; await this.programs(g.real.models(), { scene: { isScene: true, fog: null, environment: null, traverseVisible() {} }, to: this.plain }); }
    // До перемены, пока на экране прежняя картинка: небо, рисунки рельефа, программы пробы.
    async prime(o) { const g = this.w.gfx; if (!g) return; await Promise.all([o.real && g.real.early && Promise.race([g.real.early(o.place, o.night), sleep(PATIENCE)]), o.real && this.probe(), o.textures && root.GfxMaterials.early(pause)]); }
    // Снимки — по одному. Иначе первый кадр отправлял бы на видеокарту все сразу.
    async textures(list) {
      const R = this.w.r, P = R.properties, me = this.turn, seen = new Set(), see = v => { const t = v && v.isTexture ? v : v && v.value && v.value.isTexture ? v.value : null; if (t && !t.isRenderTargetTexture && t.image && t.version > 0 && P.get(t).__version !== t.version) seen.add(t); };
      for (const o of list) { const m = o.material; for (const k in m) see(m[k]); if (m.uniforms) for (const k in m.uniforms) see(m.uniforms[k]); } const g = this.w.gfx; if (g && g.set.real) for (const U of [g.real.court.U, g.real.land.U]) for (const k in U) see(U[k]);
      for (const t of seen) { R.initTexture(t); await pause(); if (me !== this.turn) return; }
    }
    /* Последняя подготовка: драйвер доделывает программу, когда рисует ею впервые, и на это уходит больше всего времени первого кадра.
       Поэтому сначала всё рисуется по одному предмету в точку промежуточной картинки. Лишнее прячут слои: свет и тени остаются как в игре. */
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
    /* Перемена: f меняет место, время или качество, o — что будет: place, night и наборы эффектов real, textures.
       Пока busy, главный цикл ничего не рисует и розыгрыш стоит. */
    async change(f, o) {
      const w = this.w, me = ++this.turn; this.busy = true; if (this.onBusy) this.onBusy(true);
      try { if (o) { await this.prime(o); if (me !== this.turn) return; } f(); const ready = w.ready(); if (this.async) { await Promise.all([Promise.race([ready, sleep(PATIENCE)]), this.all(true)]); if (me === this.turn) await this.all(); } else await Promise.race([ready, sleep(PATIENCE)]); }
      catch (e) { console.error('Подготовка картинки прервана:', e); }
      if (me !== this.turn) return; this.busy = false; w.rest(); if (this.onBusy) this.onBusy(false); if (w.onReady) w.onReady(); this.ahead(me);
    }
    // Другое время суток — заранее и только в свободное время. Своей сцены для этого не нужно: хватает набора ламп.
    async ahead(me) {
      await this.w.ready(); await sleep(2500); const w = this.w, g = w.gfx, key = () => w.gfx.real.key() + JSON.stringify(g.set); if (me !== this.turn || !this.async || !g || !g.set.real || this.done.has(key())) return; this.done.add(key());
      const night = g.real.key() === 'evening', L = night ? [g.real.sun] : g.real.lamps, S = w.scene, other = { isScene: true, fog: S.fog, environment: S.environment, background: null, overrideMaterial: null, traverseVisible: f => L.forEach(f) }, list = this.list();
      try { await this.set(list, { scene: other, step: calm, alien: true }); if (me === this.turn) g.real.fetch(night ? 'day' : 'evening'); } catch (e) { console.warn('Другое время суток не подготовлено заранее:', e.message); }
    }
  }
  root.Warm = Warm;
})(self);
