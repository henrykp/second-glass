/* Отражения в плоскостях: стекло корта и еле заметный отсвет на покрытии.
   Зеркальной камеры нет: мир отражается в самой плоскости (матрица вида × матрица отражения), проекция остаётся прежней.
   Отражённая точка поэтому попадает на экран ровно туда, где видно её мнимое изображение, и стекло берёт картинку по своему месту на экране.
   Это верно и для обычной проекции, и для панорамы.
   За кадр рисуется не больше двух зеркал, и оба достаются стеклу. Какие из четырёх стенок — решает счёт: сколько отражённого света стенка даёт в этот кадр.
   Покрытие матовое, с песком. Своего прохода оно не стоит: после честного размытия от зеркала остаются пятна прожекторов да светлый горизонт,
   и ради них пришлось бы гасить вторую стенку. Поэтому его отсвет посчитан по тем же прожекторам и солнцу прямо в шейдере. */
(function (root) {
  'use strict';
  const T = root.THREE;
  const K = {
    scale: 0.5,                     // чёткость зеркала относительно кадра; «Повышенная чёткость» меняет её и сглаживание, см. FINE в gfx.js
    samples: 2,                     // сглаживание краёв: отражение слабое, и вчетверо подробнее его не видно, а стоит это трети прохода
    day: 0.8, night: 1.1,           // сила отражения в стекле, 1 — как у настоящего
    linear: 1,                      // надбавка при выводе через промежуточный кадр; он пишется в цветах экрана, поэтому сейчас не нужна
    cap: 0.4,                       // больше этого стекло не отражает даже вскользь: мяч и игрок за ним должны быть видны
    passes: { day: 1, night: 2 },   // днём стекло отражает еле заметно, второе зеркало не видно
    fade: 0.3, least: 4e-4,         // на какой доле счёта зеркало проявляется целиком; ниже least проход не нужен
    floor: { day: [0.05, 0.5], night: [0.16, 9], rough: 34, cap: 0.05 },   // отсвет покрытия: [горизонт, лампы], ширина пятна, предел яркости
  };

  /* Плоскости: ось, координата, куда смотрит внутренняя сторона. Снаружи стекло не отражает: там нечего показать, а корт оно бы забелило.
     Изнутри стенки на экране не перекрываются, поэтому каждому зеркалу хватает своего прямоугольника. */
  const PLANES = [[2, -10, 1], [2, 10, -1], [0, -5, 1], [0, 5, -1]].map(([axis, at, s], id) => {
    const n = new T.Vector3().setComponent(axis, s), m = new T.Matrix4(), e = m.elements; e[axis * 5] = -1; e[12 + axis] = 2 * at;
    // клетки плоскости: по ним считается видимая площадь и прямоугольник на экране
    const cells = [], add = (u0, u1, v0, v1) => cells.push([u0, u1, v0, v1]);
    if (axis === 2) for (let u = -5; u < 5; u++) for (let v = 0; v < 3; v++) add(u, u + 1, v, v + 1);
    else for (const e of [-1, 1]) for (let u = 6; u < 10; u++) for (let v = 0; v < (u < 8 ? 2 : 3); v++) add(Math.min(e * u, e * (u + 1)), Math.max(e * u, e * (u + 1)), v, v + 1);
    // отсекаем всё, что за плоскостью, вместе с самой стенкой: иначе она отразится в себе
    return { id, axis, at, s, n, m, cells, clip: new T.Plane(n.clone(), -s * at - 0.012), score: 0, w: 0, box: [0, 0, 0, 0] };
  });

  const GLASS_V = `uniform vec2 slot[4]; varying vec3 vP; varying vec3 vN; varying vec2 vS;
    void main() { int i = abs(normal.z) > .5 ? (position.z < 0. ? 0 : 1) : (position.x < 0. ? 2 : 3); vS = slot[i]; vP = position; vN = normal;
      if (vS.y <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      #include <begin_vertex>
      #include <project_vertex>
    }`;
  /* Сложение света. В промежуточный кадр картинка смешивается в линейном цвете, а на экран — уже в sRGB, где та же добавка весит по-другому.
     linearToOutputTexel знает, куда идёт вывод. Добавка берётся как разница с типичным фоном base, и оба случая выглядят почти одинаково. */
  // При физическом свете (gfx-real.js) зеркало хранит яркость сцены, и к ней нужна та же плёночная кривая, что и ко всему кадру.
  const OUT = `vec4 b = vec4(base, 1.);
      #ifdef TONE_MAPPING
        gl_FragColor = vec4(linearToOutputTexel(vec4(toneMapping(base * .5 + c), 1.)).rgb - linearToOutputTexel(vec4(toneMapping(base * .5), 1.)).rgb, f);
      #else
        gl_FragColor = vec4(linearToOutputTexel(b + vec4(c, 0.)).rgb - linearToOutputTexel(b).rgb, f);
      #endif`;
  const GLASS_F = `uniform sampler2D tA, tB; uniform vec2 res; uniform vec3 base; uniform float power, cap; varying vec3 vP; varying vec3 vN; varying vec2 vS;
    void main() {
      float q = abs(dot(normalize(cameraPosition - vP), normalize(vN))), r = .04 + .96 * pow(1. - q, 5.), f = min(2. * r / (1. + r) * power, cap) * vS.y;
      // панели стоят не идеально в одной плоскости: на стыке отражение чуть сдвигается
      float p = floor((abs(vN.z) > .5 ? vP.x + 5. : vP.z + 10.) * .5); vec2 uv = gl_FragCoord.xy / res + (fract(vec2(p * .618, p * .382) + .3) - .5) * .0022;
      vec3 c = (vS.x < .5 ? textureLod(tA, uv, 0.) : textureLod(tB, uv, 0.)).rgb; c = min(c, vec3(8.)) * vec3(.94, 1., .985) * f;
      ${OUT}
    }`;
  const FLOOR_V = `varying vec3 vP;
    void main() { vP = (modelMatrix * vec4(position, 1.)).xyz;
      #include <begin_vertex>
      #include <project_vertex>
    }`;
  // Блик по полувектору: вскользь он сам вытягивается к камере, как на любой шершавой поверхности. a.w — 1 у лампы, 0 у солнца.
  const FLOOR_F = `uniform vec4 lamps[4]; uniform vec3 sky, tint, base; uniform vec2 power; uniform float rough, cap; varying vec3 vP;
    void main() {
      vec3 v = normalize(cameraPosition - vP), c = sky * pow(1. - v.y, 5.) * power.x; float f = 0., s = 0.;
      for (int i = 0; i < 4; i++) { vec4 a = lamps[i]; vec3 l = a.xyz - vP * a.w; float r2 = dot(l, l); if (r2 < .01) continue; l /= sqrt(r2); vec3 h = normalize(v + l);
        s += pow(h.y, rough) * (.04 + .96 * pow(1. - dot(v, h), 5.)) * l.y * mix(1., 20. / r2, a.w); }
      c += tint * s * power.y * (1. - v.y) * (1. - v.y); c = c / (1. + dot(c, vec3(.2126, .7152, .0722)) / cap);
      ${OUT}
    }`;

  class Reflect {
    constructor(w) {
      this.w = w; this.scale = K.scale; this.samples = K.samples; this.on = false; this.power = K.day; this.max = 1; this.seen = null; this.mirrors = new Map(); this.objs = []; this.mats = []; this.hid = []; this.rank = PLANES.slice();
      this.cam = new T.PerspectiveCamera(); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.v = new T.Vector3(); this.size = new T.Vector2(); this.ndc = [0, 0]; this.clips = [];
      this.freed = e => { const m = this.mirrors.get(e.target); if (m) { this.mirrors.delete(e.target); m.dispose(); } };
    }
    setDetail(scale, samples) { this.scale = scale; this.samples = samples; if (this.rts) for (const t of this.rts) { t.samples = samples; t.dispose(); } }
    setOn(on) { on = !!on; if (on === this.on) return; this.on = on; on ? this.build() : this.drop(); }
    onPlace(place, night, P) {
      this.power = night ? K.night : K.day; this.max = night ? K.passes.night : K.passes.day; this.seen = [place, night, P]; if (!this.on) return; { const b = this.glassM.uniforms.base.value.set(P.fog[0]); b.setScalar(0.2126 * b.r + 0.7152 * b.g + 0.0722 * b.b); }
      const u = this.floorM.uniforms, a = u.lamps.value, s = P.lights[0], k = root.Places.POLES; for (let i = 0; i < 4; i++) if (night) a[i].set(k[i].x - k[i].s * 0.5, k[i].y, k[i].z, 1); else a[i].set(0, 0, 0, 0);
      if (!night) a[0].set(s[0], s[1], s[2], 0); u.tint.value.set(s[3]); u.sky.value.set(P.fog[0]); u.rough.value = K.floor.rough; u.cap.value = K.floor.cap;
    }

    build() {
      const w = this.w, S = w.scene, mk = (vertexShader, fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, side: T.DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true });
      // Свои накладки поверх стекла и покрытия: чужие материалы не тронуты. Рисуются до следа мяча, меток и сетки, поэтому их не закрывают.
      this.glassM = mk(GLASS_V, GLASS_F, { slot: { value: PLANES.map(() => new T.Vector2()) }, res: { value: new T.Vector2(1, 1) }, power: { value: 1 }, cap: { value: K.cap }, base: { value: new T.Color() }, tA: { value: null }, tB: { value: null } });
      this.floorM = mk(FLOOR_V, FLOOR_F, { lamps: { value: PLANES.map(() => new T.Vector4()) }, sky: { value: new T.Color() }, tint: { value: new T.Color() }, power: { value: new T.Vector2() }, base: { value: new T.Color('#3a76ad') }, rough: { value: 1 }, cap: { value: 1 } }); Object.assign(this.floorM, { side: T.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
      const put = (g, m, o) => { const q = new T.Mesh(g, m); q.renderOrder = o; q.frustumCulled = false; q.visible = false; S.add(q); return q; };
      const glass = w.paneSides;
      this.sides = put(glass.geometry, this.glassM, -0.5); this.back = put(w.paneFront.geometry, this.glassM, -0.5);
      this.floor = put(new T.PlaneGeometry(10, 20, 40, 80).rotateX(-Math.PI / 2), this.floorM, -0.6); this.floor.position.y = 0.002; this.floor.visible = true;
      const rt = () => { const t = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: this.samples }); t.scissorTest = true; return t; }; this.rts = [rt(), rt()];
      // То, чего нет в настоящем корте, в зеркале не видно. Мяч и игроки остаются.
      this.skip = new Set([...w.overlays, this.sides, this.back, this.floor]); if (this.seen) this.onPlace(...this.seen);
    }
    drop() {
      { const c = this.w.gfx && this.w.gfx.real.court; if (c) c.U.uShare.value.set(0, 0, 0, 0); }
      for (const o of [this.sides, this.back, this.floor]) this.w.scene.remove(o); this.floor.geometry.dispose(); this.glassM.dispose(); this.floorM.dispose(); for (const t of this.rts) t.dispose();
      for (const [m, c] of this.mirrors) { m.removeEventListener('dispose', this.freed); c.dispose(); } this.mirrors.clear(); this.skip = this.rts = this.sides = this.back = this.floor = this.glassM = this.floorM = null;
    }

    /* Двойник материала для зеркала. Он наследует живой оригинал, поэтому цвет, текстуры и чужие правки шейдера всегда свежие.
       Отдельный объект нужен из-за отсечения: общий материал three.js пересобирал бы дважды за кадр, а discard в главном кадре замедлил бы видеокарту. */
    mirrorOf(m, skinned) {
      let c = this.mirrors.get(m); if (c) return c; c = Object.create(m); Object.defineProperty(c, 'id', { value: -m.id - 1 }); c.uuid = m.uuid + '-m'; c._listeners = {}; c.clippingPlanes = this.clips; c.forceSinglePass = true;
      if (m.defines) Object.defineProperty(c, 'defines', { get: () => { const d = { ...m.defines }; delete d.SOFT; return d; } });      // мягкий край тени в отражении не разглядеть, а считается он долго
      if (m.transparent && m.side === T.DoubleSide) c.version = m.version;          // такому оригиналу three.js поднимает версию каждый кадр
      if (skinned) { c.transparent = false; c.opacity = 1; }                       // игрок бывает прозрачным ради номеров, но в зеркале номеров нет
      if (m.isPointsMaterial) Object.defineProperty(c, 'size', { get: () => m.size * this.scale });   // размер точки three.js считает по экрану, а не по картинке зеркала
      m.addEventListener('dispose', this.freed); this.mirrors.set(m, c); return c;
    }
    swap(o) {
      if (this.w.self && this.w.self.includes(o)) { if (!o.visible) { o.visible = true; this.hid.push(o); } }   // сам игрок: из глаз его не видно, а в зеркале видно
      else if (!o.visible) return;
      if (this.skip.has(o) || o.userData.noMirror || o.isSkinnedMesh && o.skeleton.bones.length === 4) { o.visible = false; this.hid.push(o); return; }   // четыре кости — рука от первого лица: без тела она висела бы в воздухе
      if (o.material && !Array.isArray(o.material)) { this.objs.push(o); this.mats.push(o.material); o.material = this.mirrorOf(o.material, o.isSkinnedMesh); }
      const c = o.children; for (let i = 0; i < c.length; i++) this.swap(c[i]);
    }
    restore() { const { objs, mats, hid } = this; for (let i = 0; i < objs.length; i++) objs[i].material = mats[i]; for (let i = 0; i < hid.length; i++) hid[i].visible = !hid[i].visible; objs.length = mats.length = hid.length = 0; }

    /* Программы зеркальных двойников — заранее. Отсечение по плоскости three.js включает в программу, но при подготовке его не видит:
       число плоскостей он помнит с последнего нарисованного. Поэтому сначала рисуется крошка с одной плоскостью. */
    async twins(job, G) {
      if (!this.on) return; const { r: R, scene } = this.w, L = []; this.clips[0] = this.clips[0] || PLANES[0].clip; const walk = o => { const mine = this.w.self && this.w.self.includes(o); if (!o.visible && !mine || this.skip.has(o) || o.userData.noMirror || o.isSkinnedMesh && o.skeleton.bones.length === 4) return; if (o.material && !Array.isArray(o.material)) { const q = Object.create(o); Object.defineProperty(q, 'material', { value: this.mirrorOf(o.material, o.isSkinnedMesh) }); L.push(q); } for (const c of o.children) walk(c); }; walk(G || scene);
      const S = this.bait || (this.bait = new T.Scene().add(new T.Mesh(new T.PlaneGeometry(1e-3, 1e-3), new T.MeshBasicMaterial()))), m = S.children[0].material, was = R.localClippingEnabled, rt = this.rts[0];
      const clip = on => { m.clippingPlanes = on ? this.clips : null; S.children[0].frustumCulled = false; R.localClippingEnabled = true; R.setRenderTarget(rt); R.render(S, this.cam); R.setRenderTarget(null); R.localClippingEnabled = was; };
      try { clip(true); await job(L, rt); } finally { if (this.rts) clip(false); }
    }

    // Точка плоскости → экран. 0 — за спиной.
    toScreen(p, u, v, cam) {
      const q = this.v, e = cam.projectionMatrix.elements, o = this.ndc; p.axis === 0 ? q.set(p.at, v, u) : q.set(u, v, p.at); q.applyMatrix4(cam.matrixWorldInverse);
      if (e[12] > 0.5) { const d = Math.hypot(q.x, q.z), k = (d - q.z) / 2; o[0] = q.x * e[0] / k; o[1] = q.y * e[5] / k; return q.z > d * 0.3 ? 0 : 1; }
      const k = -q.z; if (k < 0.05) return 0; o[0] = (q.x * e[0] + q.z * e[8]) / k; o[1] = (q.y * e[5] + q.z * e[9]) / k; return 1;
    }
    // Счёт плоскости: сумма видимых телесных углов её клеток, умноженных на долю отражённого света. Заодно прямоугольник на экране.
    measure(p, cam) {
      const c = cam.matrixWorld.elements, C = [c[12], c[13], c[14]], h = (C[p.axis] - p.at) * p.s, b = p.box, o = this.ndc; p.score = p.w = 0; b[0] = b[1] = 1; b[2] = b[3] = -1; if (h < 0.02 || p.id === 1 && !this.w.pane.visible) return;
      const a0 = p.axis === 0 ? C[2] : C[0], a1 = C[1];
      for (let i = 0; i < p.cells.length; i++) {
        const [u0, u1, v0, v1] = p.cells[i], u = (u0 + u1) / 2, v = (v0 + v1) / 2, r2 = h * h + (u - a0) ** 2 + (v - a1) ** 2, q = h / Math.sqrt(r2);
        if (this.toScreen(p, u, v, cam)) { const e = Math.max(Math.abs(o[0]), Math.abs(o[1])), k = Math.max(0, Math.min(1, (1.1 - e) / 0.2)); if (k) p.score += k * Math.min(0.5, (u1 - u0) * (v1 - v0) * q / r2) * (0.08 + 0.92 * (1 - q) ** 5); }
        // клетка видна хотя бы краем — берём её целиком
        let x0 = 9, x1 = -9, y0 = 9, y1 = -9, n = 0; for (let j = 0; j < 4; j++) if (this.toScreen(p, j & 1 ? u1 : u0, j & 2 ? v1 : v0, cam)) { n++; x0 = Math.min(x0, o[0]); x1 = Math.max(x1, o[0]); y0 = Math.min(y0, o[1]); y1 = Math.max(y1, o[1]); }
        if (!n) continue; if (n < 4) { x0 = Math.min(x0, x0 > 0 ? x0 : -1); x1 = Math.max(x1, x1 < 0 ? x1 : 1); y0 = Math.min(y0, -1); y1 = Math.max(y1, 1); }
        if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) continue; b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1);
      }
    }

    // Сила зеркала растёт от нуля с отрывом от первого, кому прохода не досталось: при смене зеркал нет скачка, и всё зависит только от камеры.
    share(rank, n) { const rest = rank[n].score; for (let i = 0; i < n; i++) { const s = rank[i].score, k = Math.max(0, Math.min(1, (s - rest) / (K.fade * rest + K.least * 2.5), (s / K.least - 1) / 4)); rank[i].w = k * k * (3 - 2 * k); } }

    render(R, scene, camera) {
      if (!this.on) return; const { sides, back, rank, rts } = this, gl = R.getContext(); if (camera.parent === null) camera.updateMatrixWorld();
      for (let i = 0; i < 4; i++) this.measure(PLANES[i], camera); rank.sort((a, b) => b.score - a.score || a.id - b.id);
      const n = this.max; this.share(rank, n);
      const q = R.getDrawingBufferSize(this.size), slot = this.glassM.uniforms.slot.value, G = this.glassM.uniforms; for (let i = 0; i < 4; i++) slot[i].set(0, 0);
      G.power.value = this.power * (this.w.gfx && this.w.gfx.offscreen ? K.linear : 1); G.res.value.copy(q);
      this.floor.visible = !(this.w.gfx && this.w.gfx.set.real);        // у физического покрытия свой блик
      { const f = K.floor[this.seen && this.seen[1] ? 'night' : 'day'], k = this.w.gfx && this.w.gfx.set.textures ? 0.5 : 1; this.floorM.uniforms.power.value.set(f[0], f[1] * k); }   // у рельефного покрытия свой блик, второй такой же не нужен

      const cam = this.cam, was = { rt: R.getRenderTarget(), shadow: R.shadowMap.autoUpdate, need: R.shadowMap.needsUpdate, clip: R.localClippingEnabled, world: scene.matrixWorldAutoUpdate }, face = gl.frontFace;
      try {
        if (rank[0].w > 0) {
          scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; R.shadowMap.autoUpdate = R.shadowMap.needsUpdate = false; R.localClippingEnabled = true; this.swap(scene);
          // В зеркале обход вершин обратный. three.js об этом не знает, поэтому на время прохода меняем смысл самой команды.
          R.state.setFlipSided(false); face.call(gl, gl.CW); gl.frontFace = m => face.call(gl, m === gl.CW ? gl.CCW : gl.CW);
          cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse); cam.near = camera.near; cam.far = camera.far;
          for (let i = 0; i < n; i++) {
            const p = rank[i], rt = rts[i]; if (!(p.w > 0)) continue; const W = Math.max(4, Math.round(q.x * this.scale)), H = Math.max(4, Math.round(q.y * this.scale)), b = p.box, m = 3; if (rt.width !== W || rt.height !== H) { rt.setSize(W, H); rt.scissorTest = true; }
            const x0 = Math.max(0, Math.floor((b[0] + 1) / 2 * W) - m), y0 = Math.max(0, Math.floor((b[1] + 1) / 2 * H) - m), x1 = Math.min(W, Math.ceil((b[2] + 1) / 2 * W) + m), y1 = Math.min(H, Math.ceil((b[3] + 1) / 2 * H) + m); if (x1 <= x0 || y1 <= y0) { p.w = 0; continue; } rt.scissor.set(x0, y0, x1 - x0, y1 - y0);
            cam.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, p.m); cam.matrixWorld.multiplyMatrices(p.m, camera.matrixWorld); this.clips[0] = p.clip;
            R.setRenderTarget(rt); R.render(scene, cam);
            slot[p.id].set(i, p.w); G[i ? 'tB' : 'tA'].value = rt.texture;
          }
        }
      } finally {
        if (gl.frontFace !== face) { delete gl.frontFace; R.state.setFlipSided(false); face.call(gl, gl.CCW); }
        this.restore(); R.shadowMap.autoUpdate = was.shadow; R.shadowMap.needsUpdate = was.need; R.localClippingEnabled = was.clip; scene.matrixWorldAutoUpdate = was.world; R.setRenderTarget(was.rt);
      }
      { const c = this.w.gfx && this.w.gfx.real.court; if (c) c.U.uShare.value.set(slot[0].y, slot[1].y, slot[2].y, slot[3].y); }
      back.visible = slot[1].y > 0; sides.visible = slot[0].y > 0 || slot[2].y > 0 || slot[3].y > 0;
    }
  }
  root.GfxReflect = { create: w => new Reflect(w), K, PLANES };
})(self);
