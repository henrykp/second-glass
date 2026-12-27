/* Графика: какие эффекты включены и в каком порядке они рисуются.
   Когда всё выключено, кадр рисуется ровно так же, как без этого файла: прямо на экран, без промежуточных картинок.
   Каждый эффект лежит в своём файле и ничего не знает о соседях:
     gfx-real.js      — GfxReal: физический свет, небо, плёночная кривая и мягкие тени;
     gfx-ao.js        — GfxAo: затенение в углах и под предметами;
     gfx-materials.js — GfxMaterials: материалы и рельеф поверхностей (PBR);
     gfx-reflect.js   — GfxReflect: отражения в плоскостях;
     gfx-light.js     — GfxLight: видимые лучи света;
     gfx-post.js      — GfxPost: свечение ярких мест, цветокоррекция и вывод на экран.
   Выбор игрока (want) и то, что рисуется на самом деле (set), хранятся отдельно: эффект может стоять на паузе,
   потому что компьютер не успевает (paused), или не работать на этой видеокарте (broken). Сохранённый выбор от этого не меняется. */
(function (root) {
  'use strict';
  const OFF = { real: false, textures: false, soft: false, ao: false, reflect: false, bloom: false, light: false, grade: false, fine: false }, KEYS = Object.keys(OFF);
  /* Настройка скорости и вида — вся здесь.
     LEVELS — наборы эффектов, FIRST — набор для нового игрока, SHED — что и в каком порядке отключать, если компьютер не успевает. */
  const LEVELS = { simple: { ...OFF }, balanced: { ...OFF, real: true, textures: true, bloom: true, grade: true }, high: { real: true, textures: true, soft: true, ao: true, reflect: true, bloom: true, light: true, grade: true, fine: false }, ultra: null };
  LEVELS.ultra = { ...LEVELS.high, fine: true };
  const FIRST = 'balanced', SHED = ['fine', 'light', 'reflect', 'ao', 'soft', 'bloom', 'grade', 'textures', 'real'];
  // Порядок, в котором после сбоя эффекты возвращаются по одному: сначала те, что меньше зависят от остальных.
  const RETRY = ['real', 'soft', 'textures', 'grade', 'bloom', 'ao', 'reflect', 'light', 'fine'];
  // Подробнее: сглаживание краёв, точек на экране и проб мягкой тени. Без fine — первое число.
  const FINE = { samples: [4, 8], pixels: [3.7e6, 8.3e6], taps: [14, 32], lamp: [2048, 4096], mirror: [0.5, 0.8], mirrorSamples: [2, 4] };

  // Сохранённый выбор → { level, own }. Хранится имя набора, а не его состав: набор можно подправить, и он изменится у всех. Непонятное заменяется набором по умолчанию.
  function read(o) {
    const g = o && typeof o === 'object' ? o : {}, w = g.own && typeof g.own === 'object' ? g.own : null, own = w ? Object.fromEntries(KEYS.map(k => [k, w[k] === true])) : null;
    return { level: Object.hasOwn(LEVELS, g.level) || g.level === 'own' && own ? g.level : FIRST, own };
  }
  const effects = g => ({ ...(g.level === 'own' ? g.own : LEVELS[g.level]) });
  // Щелчок по набору. «Своя» возвращает прежний свой набор, а в первый раз начинает с того, что включено сейчас.
  const choose = (g, level) => read({ level, own: level === 'own' && !g.own ? effects(g) : g.own });
  // Щелчок по одному эффекту.
  const flip = (g, k, on) => ({ level: 'own', own: { ...effects(g), [k]: on } });

  const NONE = { setOn() {}, onPlace() {}, render() { return null; } };

  class Pipeline {
    constructor(world) {
      this.w = world; this.want = { ...OFF }; this.set = { ...OFF }; this.paused = {}; this.broken = {}; this.place = null; this.onChange = null; this.watch = 0; this.bad = false; this.deaf = false;
      const R = world.r, half = R.capabilities.isWebGL2 && (R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float'));
      if (!half) for (const k of R.capabilities.isWebGL2 ? ['reflect', 'bloom', 'light', 'grade', 'ao', 'real', 'soft', 'fine'] : KEYS) this.broken[k] = true;
      // Несобранная программа рисует чёрное и молчит, поэтому об ошибке узнаём от three.js и разбираемся сразу после кадра.
      R.debug.onShaderError = (gl, p, vs, fs) => { this.bad = true; console.error('Шейдер не собрался:', [gl.getProgramInfoLog(p), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join('\n')); };
      const make = (name, keys) => { if (!keys.every(k => this.broken[k])) try { return root[name].create(world); } catch (e) { this.blame(keys, e); } return NONE; };
      this.real = make('GfxReal', ['real']); this.ao = make('GfxAo', ['ao']); this.materials = make('GfxMaterials', ['textures']); this.reflect = make('GfxReflect', ['reflect']); this.light = make('GfxLight', ['light']); this.post = make('GfxPost', ['bloom', 'grade', 'light', 'ao']);
    }
    get on() { const s = this.set; return KEYS.some(k => s[k]); }
    get offscreen() { const s = this.set; return s.bloom || s.light || s.grade || s.ao; }

    // Выбор игрока; o — часть набора OFF. Паузы снимаются: человек просит попробовать снова.
    use(o) { for (const k of KEYS) if (k in o) this.want[k] = !!o[k]; this.paused = {}; if (this.w.rest) this.w.rest(true); this.apply(this.want); }
    apply(ask) {
      const s = this.set, was = s.real; for (const k of KEYS) s[k] = !!ask[k] && !this.broken[k] && !this.paused[k]; if (!s.real) s.soft = false;      // мягкие тени — часть физического света
      this.detail(s.fine); const go = this.each((e, n) => e.setOn(n === 'post' ? { bloom: s.bloom, grade: s.grade } : s[n === 'materials' ? 'textures' : n])); if (!go) return this.apply(ask);
      // Физический свет подменил материалы, а цвет и лучи зависят от него: соседям нужно оглядеться заново.
      if (s.real !== was && this.place) { const { place, night, P } = this.place, ok = this.each((e, n) => { if (n !== 'real' && n !== 'ao' && n !== 'reflect') { if (e.onPeople) e.onPeople(); e.onPlace(place, night, P); } }); if (!ok) return this.apply(ask); }
      if (s.real && this.real.setSoft) this.real.setSoft(s.soft);
      if (!this.offscreen && this.rt) { this.rt.dispose(); this.rt = null; }
      this.watch = 2;
    }
    // Повышенная чёткость: те же эффекты, но подробнее.
    detail(v) {
      const f = v ? 1 : 0; if (this.fine === f) return; this.fine = f; if (this.rt) { this.rt.dispose(); this.rt = null; }
      if (this.real.setDetail) this.real.setDetail(FINE.taps[f], FINE.lamp[f]); if (this.reflect.setDetail) this.reflect.setDetail(FINE.mirror[f], FINE.mirrorSamples[f]);
      this.w.pixels = FINE.pixels[f]; if (this.w.box && this.w.size) this.w.size(...this.w.box);
    }
    // Сколько проб на точку потянет видеокарта для картинки этого вида.
    samples() { const gl = this.w.r.getContext(), a = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES); return Math.min(FINE.samples[this.fine || 0], a && a.length ? a[0] : 4); }
    // Вызвать что-то у каждого эффекта. Кто упал, тот выключен до перезагрузки страницы; false — такой нашёлся.
    each(f) {
      let ok = true;
      for (const [n, keys] of [['real', ['real']], ['ao', ['ao']], ['materials', ['textures']], ['reflect', ['reflect']], ['light', ['light']], ['post', ['bloom', 'grade', 'light', 'ao']]]) try { this.bad = false; f(this[n], n); if (this.bad) throw new Error('шейдер'); } catch (e) {
        ok = false; const x = this[n]; this[n] = NONE; try { x.setOn(n === 'post' ? { bloom: false, grade: false } : false); } catch (e2) { /* уже сломан */ } this.blame(keys, e);
      }
      return ok;
    }
    blame(keys, e) { for (const k of keys) this.broken[k] = true; console.error('Эффект выключен:', keys.join(), e || ''); }
    // Компьютер не успевает: отложить самый дорогой из включённых эффектов. false — откладывать больше нечего.
    shed() { const k = SHED.find(x => this.set[x]); if (!k) return false; this.paused[k] = true; this.apply(this.want); if (this.onChange) this.onChange(k); return true; }

    // Окрестности построены заново: place — место, night — ночь ли, P — то, что вернул Places.build.
    onPlace(place, night, P) { this.place = { place, night, P }; if (!this.each(e => e.onPlace(place, night, P))) this.apply(this.want); this.watch = 2; }
    // Игроков собрали заново. Метод onPeople есть не у каждого эффекта.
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
      // Картинка пишется сразу в цветах экрана: стекло, сетка и туман смешиваются в тех же числах, что и без эффектов. Туман three.js для такой картинки не переводит, переводим сами.
      try { f.convertLinearToSRGB(); R.render(w.scene, w.cam); } finally { f.copy(was); }
      const rays = s.light ? this.light.render(R, rt, w.cam) : null;
      this.post.render(R, rt, rays, s.ao ? this.ao.render(R, rt, w.cam) : null); R.setRenderTarget(null);
    }
    render() {
      if (!this.on) { this.draw(); return; }
      // Спрашивать видеокарту об ошибках дорого, поэтому только в первых кадрах после перемены.
      const look = this.watch > 0; if (look) this.watch--; const undo = look ? this.snapshot() : null;
      if (!this.attempt(look)) this.heal(undo);
    }
    attempt(look) {
      const R = this.w.r, gl = R.getContext(); this.bad = false; look = look && !this.deaf; if (look) for (let i = 0; i < 9 && gl.getError(); i++);
      try { this.draw(); } catch (e) { this.bad = true; console.error('Кадр с эффектами не нарисован:', e); }
      if (look && !this.bad) { const e = gl.getError(); if (e) { this.bad = true; console.error('Ошибка WebGL в кадре с эффектами:', e); } }
      return !this.bad || gl.isContextLost();
    }
    // Эффект мог упасть посреди кадра и не вернуть за собой сцену и настройки рисования.
    snapshot() {
      const { r: R, scene: S } = this.w, seen = []; S.traverse(o => seen.push([o, o.visible])); const k = ['autoClear', 'autoClearColor', 'autoClearDepth', 'sortObjects', 'clippingPlanes', 'localClippingEnabled', 'toneMapping', 'outputColorSpace'], v = k.map(x => R[x]), a = R.shadowMap.autoUpdate, bg = S.background, om = S.overrideMaterial;
      return () => { for (const [o, x] of seen) o.visible = x; k.forEach((x, i) => { R[x] = v[i]; }); R.shadowMap.autoUpdate = a; S.background = bg; S.overrideMaterial = om; };
    }
    /* Кадр не получился. Возвращаемся к простой картинке и добавляем эффекты по одному: кто портит кадр, тот выключен до перезагрузки страницы.
       Игрок при этом видит корт, а не чёрный экран. */
    heal(back) {
      const list = RETRY.filter(k => this.set[k]), ask = { ...OFF }, R = this.w.r;
      const go = () => { if (back) back(); this.apply(ask); R.setRenderTarget(null); R.resetState(); return this.attempt(true); };
      if (!go()) { if (R.getContext().isContextLost()) return; this.deaf = true; }        // ошибки есть и без эффектов: по ним судить нельзя
      let ok = true; for (const k of list) { ask[k] = true; if (this.broken[k]) continue; ok = go(); if (!ok) { ask[k] = false; this.blame([k]); } }
      if (!ok) go(); this.watch = 0; if (this.onChange) this.onChange(null);
    }
  }
  const api = { Pipeline, OFF, KEYS, LEVELS, FIRST, SHED, read, effects, choose, flip }; root.Gfx = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
