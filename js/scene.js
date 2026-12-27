/* 3D-сцена: корт, окрестности, мяч, метки. Ничего не знает о правилах — рисует то, что скажет main.js.
   Неподвижное склеено в несколько больших сеток, поэтому кадр стоит около тридцати вызовов отрисовки, а не пятисот. */
(function (root) {
  'use strict';
  const T = THREE, { COURT, BALL, netHeight } = root.Physics, { mat, V, Bake } = root.Figures;

  function canvasTex(w, h, draw, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  }
  let sd = 7; const rnd = (a, b) => { sd = (sd * 16807) % 2147483647; return a + (b - a) * (sd / 2147483647); };

  /* Панорама: проекция Панини. Обычная камера растягивает края уже после 100°, эта держит до 160° без искажения вертикалей.
     На экране x = 2·tg(θ/2), y = tg φ · 2 / (1 + cos θ), где θ — угол в сторону, φ — вверх.
     Считается прямо в вершинах, одним проходом: для точки в осях камеры это деление на w = (√(x² + z²) − z) / 2.
     Прямые при этом гнутся, поэтому крупные плоскости разбиты на мелкие клетки.
     Признак панорамы лежит в пустой ячейке матрицы проекции, отдельных настроек материалам не нужно. */
  const PROJECT = `if (projectionMatrix[0][3] > .5) { float pd = length(mvPosition.xz), pw = (pd - mvPosition.z) * .5;
      gl_Position = vec4(mvPosition.x * projectionMatrix[0][0], mvPosition.y * projectionMatrix[1][1], pw * projectionMatrix[2][2] + projectionMatrix[3][2], pw);
      if (mvPosition.z > pd * .3) gl_Position.z = -2. * pw - 1.;
    } else gl_Position = projectionMatrix * mvPosition;`, PLAIN = 'gl_Position = projectionMatrix * mvPosition;';
  T.ShaderChunk.project_vertex = T.ShaderChunk.project_vertex.replace(PLAIN, PROJECT); // цифры на метках остаются круглыми и у края кадра: сначала проекция центра, потом сдвиг на экране
  T.ShaderLib.sprite.vertexShader = T.ShaderLib.sprite.vertexShader.replace('mvPosition.xy += rotatedPosition;', 'if (projectionMatrix[0][3] < .5) mvPosition.xy += rotatedPosition;').replace(PLAIN, PROJECT + ' if (projectionMatrix[0][3] > .5) gl_Position.xy += rotatedPosition * vec2(projectionMatrix[0][0], projectionMatrix[1][1]);');
  // Мягкий край тени за 4 обращения к карте вместо 17–25.
  T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment.replace('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );', `vec2 sp = shadowCoord.xy * shadowMapSize - .5, sf = fract(sp), sb = (floor(sp) + .5) / shadowMapSize, sq = 1. / shadowMapSize;
    shadow = mix(mix(texture2DCompare(shadowMap, sb, shadowCoord.z), texture2DCompare(shadowMap, sb + vec2(sq.x, 0.), shadowCoord.z), sf.x), mix(texture2DCompare(shadowMap, sb + vec2(0., sq.y), shadowCoord.z), texture2DCompare(shadowMap, sb + sq, shadowCoord.z), sf.x), sf.y);`);
  class Panorama {
    constructor() { this.m = { x: 1, y: 1 }; this.p = new T.Matrix4(); }
    // tall — желаемая высота кадра (тангенс половины угла), lo и hi — пределы ширины.
    set(aspect, tall, lo, hi) { const x = Math.max(lo, Math.min(hi, tall * aspect)); this.m = { x, y: x / aspect }; }
    lens(c) { const n = c.near, f = c.far; c.projectionMatrix.set(1 / this.m.x, 0, 0, 0, 0, 1 / this.m.y, 0, 0, 0, 0, (f + n) / (f - n), -2 * f * n / (f - n), 1, 0, -1, 0); }
    // Точка мира → экран (−1…1); null, если она за спиной.
    project(p, cam) { const q = V(p.x, p.y, p.z).applyMatrix4(cam.matrixWorldInverse), th = Math.atan2(q.x, -q.z), d = Math.hypot(q.x, q.z); return Math.abs(th) > 2.6 ? null : { x: 2 * Math.tan(th / 2) / this.m.x, y: q.y / d * 2 / (1 + Math.cos(th)) / this.m.y }; }
    ray(nx, ny) { const th = 2 * Math.atan(nx * this.m.x / 2); return V(Math.sin(th), ny * this.m.y * (1 + Math.cos(th)) / 2, -Math.cos(th)).normalize(); }
  }
  const cells = l => Math.max(1, Math.ceil(l / 0.4)), box = (w, h, d) => new T.BoxGeometry(w, h, d, cells(w), cells(h), cells(d)), plane = (w, h) => new T.PlaneGeometry(w, h, cells(w), cells(h));

  class World {
    constructor(canvas, place, night) {
      const R = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      R.shadowMap.enabled = true; R.shadowMap.type = T.BasicShadowMap;
      this.scene = new T.Scene(); this.scene.fog = new T.Fog('#d5e4e2', 45, 150);
      this.cam = new T.PerspectiveCamera(74, 1, 0.05, 400);
      this.hemi = new T.HemisphereLight('#fff', '#fff', 1); this.scene.add(this.hemi);
      // Днём тени даёт солнце, ночью прожекторы с двух сторон.
      this.suns = [0, 1].map(i => { const s = new T.DirectionalLight('#fff', 1); s.castShadow = true; s.shadow.mapSize.setScalar(i ? 1024 : 2048); Object.assign(s.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 2, far: 60 }); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.02; this.scene.add(s); return s; });
      // lit — всё неподвижное с освещением, front — то же у задней стенки за спиной игрока: её прячем, когда камера снаружи.
      const lit = this.lit = new Bake(), front = this.frontB = new Bake(), mast = this.mast = new Bake(); this.court();
      const M = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), put = (b, m) => { const o = new T.Mesh(b.geo(), m); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.renderOrder = -2; this.scene.add(o); return o; };   // сначала ближнее, потом земля и небо: закрытое не закрашивается дважды
      this.solids = [put(lit, M), put(front, M), put(mast, M)]; this.mast = this.solids[2]; this.mast.castShadow = false; this.near = [this.solids[1], this.wireFront, this.paneFront]; this.lit = this.frontB = null; this.markers(); this.setPlace(place, night);
      this.pano = new Panorama(); this.wide = false; this.q = 1; this.slow = this.seen = 0; this.scene.matrixWorldAutoUpdate = true; this.scene.traverse(o => { o.frustumCulled = false; });
      this.gfx = root.Gfx ? new root.Gfx.Pipeline(this) : null; if (this.gfx) this.gfx.onPlace(place, night, this.placed);
      this.ray = new T.Raycaster(); this.floor = new T.Plane(V(0, 1, 0), 0);
    }

    // Место и время суток: окрестности строятся заново, корт остаётся, меняется только свет.
    setPlace(place, night) {
      if (this.around) { this.scene.remove(this.around); this.around.traverse(o => { if (!o.geometry) return; o.geometry.dispose(); for (const k of ['map', 'emissiveMap']) if (o.material[k]) o.material[k].dispose(); o.material.dispose(); }); }
      const P = root.Places.build(place, night), f = this.scene.fog; this.around = P.group; this.scene.add(P.group); f.color.set(P.fog[0]); f.near = P.fog[1]; f.far = P.fog[2];
      this.hemi.color.set(P.hemi[0]); this.hemi.groundColor.set(P.hemi[1]); this.hemi.intensity = P.hemi[2];
      this.suns.forEach((s, i) => { const l = P.lights[i]; s.visible = !!l; if (l) { s.position.set(l[0], l[1], l[2]).multiplyScalar(28 / Math.hypot(l[0], l[1], l[2])); s.color.set(l[3]); s.intensity = l[4]; } });
      const c = this.turf.geometry.attributes.color, p = this.turf.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = night ? root.Places.pool(p.getX(i), -p.getY(i)) : 1; c.setXYZ(i, k, k, k); } c.needsUpdate = true;
      this.glass.color.set(night ? '#8fa3bd' : '#ffffff'); this.wire.color.set(night ? '#8894a6' : '#ffffff');
      this.placed = P; this.rest(); if (this.gfx) this.gfx.onPlace(place, night, P);
    }

    court() {
      const S = this.scene, W = 10, L = 20, px = 100;
      const turf = canvasTex(W * px, L * px, (x, w, h) => {
        x.fillStyle = '#3a76ad'; x.fillRect(0, 0, w, h);
        // ворс рисуется один раз на квадрате и повторяется по корту
        const c = document.createElement('canvas'), k = 250; c.width = c.height = k; const y = c.getContext('2d'); for (let i = 0; i < 9000; i++) { y.fillStyle = rnd(0, 1) > 0.52 ? `rgba(190,222,246,${rnd(0.04, 0.16)})` : `rgba(8,40,84,${rnd(0.05, 0.2)})`; y.fillRect(rnd(0, k), rnd(0, k), 0.8, rnd(1, 2.2)); } x.fillStyle = x.createPattern(c, 'repeat'); x.fillRect(0, 0, w, h);
        for (let i = 0; i < 26; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(232,214,178,.12)'); g.addColorStop(1, 'rgba(232,214,178,0)'); x.save(); x.translate(rnd(0, w), rnd(0, h)); x.scale(rnd(70, 240), rnd(70, 190)); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); }
        x.fillStyle = '#f7f9f6'; const lw = 5;
        for (const s of [-1, 1]) { x.fillRect(0, h / 2 + s * COURT.service * px - lw / 2, w, lw); }
        x.fillRect(w / 2 - lw / 2, h / 2 - (COURT.service + 0.2) * px, lw, (COURT.service + 0.2) * 2 * px);
      });
      const f = new T.Mesh(new T.PlaneGeometry(W, L, 40, 80), new T.MeshLambertMaterial({ map: turf, vertexColors: true })); f.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(f.geometry.attributes.position.count * 3).fill(1), 3)); this.turf = f; f.rotation.x = -Math.PI / 2; f.receiveShadow = true; f.renderOrder = -3; S.add(f);
      const solid = (g, c, x, y, z, front) => (front ? this.frontB : this.lit).add(g, c, { m: new T.Matrix4().makeTranslation(x, y, z) });
      for (const e of [-1, 1]) { solid(box(W + 0.7, 0.1, 0.35), '#dcd6c9', 0, -0.052, e * (L / 2 + 0.165)); solid(box(0.35, 0.1, L), '#dcd6c9', e * (W / 2 + 0.165), -0.052, 0); }

      const glassTex = canvasTex(256, 384, (x, w, h) => {
        x.fillStyle = 'rgba(196,228,236,.13)'; x.fillRect(0, 0, w, h); x.lineCap = 'round';
        for (const [o, lw, a] of [[40, 34, 0.12], [95, 12, 0.1], [230, 60, 0.07]]) { x.strokeStyle = `rgba(255,255,255,${a})`; x.lineWidth = lw; x.beginPath(); x.moveTo(o - 90, h + 40); x.lineTo(o + 130, -40); x.stroke(); }
        x.strokeStyle = 'rgba(150,205,205,.75)'; x.lineWidth = 5; x.strokeRect(1, 1, w - 2, h - 2);
      });
      const glass = this.glass = new T.MeshBasicMaterial({ map: glassTex, transparent: true, side: T.DoubleSide, depthWrite: false });
      const meshTex = canvasTex(64, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = '#2b3742'; x.lineWidth = 5; x.strokeRect(0, 0, w, h); });
      const steel = '#26313b', bags = { glass: new Bake(), wire: new Bake(), front: new Bake(), pane: new Bake() };
      // Панель на стене: wall 'x' (боковая) или 'z' (задняя), a…b вдоль стены, y0…y1.
      const panel = (wall, s, a, b, y0, y1, kind) => {
        const w = b - a, h = y1 - y0, g = plane(w, h), c = (a + b) / 2, y = (y0 + y1) / 2, m = new T.Matrix4();
        if (kind === 'mesh') { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 0.07, uv.getY(i) * h / 0.07); }
        if (wall === 'z') m.makeTranslation(c, y, s * 10); else m.makeRotationY(Math.PI / 2).setPosition(s * 5, y, c);
        bags[wall === 'z' && s > 0 ? kind === 'glass' ? 'pane' : 'front' : kind === 'glass' ? 'glass' : 'wire'].add(g, '#fff', { m, uv: true });
      };
      const post = (x, z, h, t) => solid(box(t || 0.07, h, t || 0.07), steel, x, h / 2, z, z > 9.9);
      const rail = (x1, z1, x2, z2, y) => { const l = Math.hypot(x2 - x1, z2 - z1); solid(box(x1 === x2 ? 0.05 : l, 0.05, x1 === x2 ? l : 0.05), steel, (x1 + x2) / 2, y, (z1 + z2) / 2, z1 > 9.9 && z2 > 9.9); };
      const o = 0.055;
      for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++) panel('z', s, -5 + i * 2, -3 + i * 2, 0, 3, 'glass');
        panel('z', s, -5, 5, 3, 4, 'mesh'); for (let i = 0; i <= 5; i++) post(-5 + i * 2 + (i === 0 ? -o : i === 5 ? o : 0), s * (10 + o), 4); rail(-5, s * (10 + o), 5, s * (10 + o), 4); rail(-5, s * (10 + o), 5, s * (10 + o), 3.02);
        for (const e of [-1, 1]) {
          const z = (a, b) => e > 0 ? [10 - b, 10 - a] : [-10 + a, -10 + b];
          panel('x', s, ...z(0, 2), 0, 3, 'glass'); panel('x', s, ...z(0, 2), 3, 4, 'mesh'); panel('x', s, ...z(2, 4), 0, 2, 'glass'); panel('x', s, ...z(2, 4), 2, 3, 'mesh');
          for (const [a, b] of [[4, 6], [6, 8]]) panel('x', s, ...z(a, b), 0, 3, 'mesh');
          panel('x', s, ...z(8, 9.1), 0, 3, 'mesh'); // проём у сетки остаётся открытым
          for (const [d, h] of [[0, 4], [2, 4], [4, 3], [6, 3], [8, 3], [9.1, 3]]) post(s * (5 + o), e * (10 - d), h);
          rail(s * (5 + o), e * 10, s * (5 + o), e * 8, 4); rail(s * (5 + o), e * 10, s * (5 + o), e * 8, 3.02); rail(s * (5 + o), e * 8, s * (5 + o), e * 6, 2.02);
        }
        rail(s * (5 + o), -8, s * (5 + o), 8, 3.02);
        solid(new T.CylinderGeometry(0.045, 0.045, 1, 12), steel, s * 4.98, 0.5, 0);
      }
      meshTex.wrapS = meshTex.wrapT = T.RepeatWrapping; const wire = this.wire = new T.MeshBasicMaterial({ map: meshTex, transparent: true, side: T.DoubleSide, depthWrite: false, opacity: 0.8 });
      const show = (b, m) => { const o = new T.Mesh(b.geo(), m); o.renderOrder = 2; S.add(o); return o; }; show(bags.wire, wire); this.wireFront = show(bags.front, wire); show(bags.glass, glass); this.paneFront = show(bags.pane, glass);
      // Столбы с прожекторами. Тени не отбрасывают: светят они сами, и тёмные прямоугольники на корте только мешали бы.
      for (const p of root.Places.POLES) { this.mast.add(new T.CylinderGeometry(0.05, 0.07, p.y, 10), steel, { m: new T.Matrix4().makeTranslation(p.x, p.y / 2 - 0.03, p.z) }); this.mast.add(new T.BoxGeometry(0.62, 1.66, 0.08), steel, { m: root.Places.head(p) }); this.mast.add(new T.PlaneGeometry(0.5, 1.5), '#dfe5e6', { m: root.Places.head(p, 0.043) }); }
      // сетка с прогибом к центру
      const nt = canvasTex(64, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(20,28,36,.95)'; x.lineWidth = 7; x.strokeRect(0, 0, w, h); }, [230, 20]);
      const bend = (g, base) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0 || base) p.setY(i, p.getY(i) + netHeight(p.getX(i)) - (base || 0)); return g; };
      const ng = new T.PlaneGeometry(9.96, 0.86, 40, 1); { const p = ng.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? netHeight(p.getX(i)) - 0.02 : 0.01); }
      const net = new T.Mesh(ng, new T.MeshBasicMaterial({ map: nt, transparent: true, side: T.DoubleSide, depthWrite: false })); net.renderOrder = 1; S.add(net); this.net = net;
      solid(bend(new T.BoxGeometry(9.96, 0.06, 0.018, 40, 1, 1), 0.03), '#fbfbf8', 0, 0, 0);
      solid(new T.BoxGeometry(0.05, 0.86, 0.02), '#fbfbf8', 0, 0.43, 0);
    }

    markers() {
      const S = this.scene, ring = (a, b, c, o) => { const m = new T.Mesh(new T.RingGeometry(a, b, 56), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.visible = false; m.renderOrder = 1; S.add(m); return m; };
      const bg = canvasTex(128, 128, (x, w) => { x.fillStyle = '#d9ea3c'; x.fillRect(0, 0, w, w); x.strokeStyle = '#fbfdf0'; x.lineWidth = 7; for (const s of [-1, 1]) { x.beginPath(); for (let i = 0; i <= w; i += 4) x.lineTo(i, w / 2 + s * (20 + 16 * Math.cos(i / w * 4 * Math.PI))); x.stroke(); } });
      this.ball = new T.Mesh(new T.SphereGeometry(BALL.r * 1.2, 24, 18), new T.MeshLambertMaterial({ map: bg, emissive: '#7d8a12', emissiveIntensity: 0.55 })); this.ball.castShadow = true; S.add(this.ball);
      this.blob = new T.Mesh(new T.CircleGeometry(0.075, 24), new T.MeshBasicMaterial({ color: '#04142c', transparent: true, opacity: 0.5, depthWrite: false })); this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.014; S.add(this.blob);
      const N = this.trailN = 16; this.trail = new T.InstancedMesh(new T.SphereGeometry(BALL.r * 1.05, 10, 8), new T.MeshBasicMaterial({ color: '#eaf56a', transparent: true, opacity: 0.2, depthWrite: false }), N); this.trail.frustumCulled = false; S.add(this.trail);
      this.stand = ring(0.3, 0.38, '#ffffff', 0.95); this.ideal = ring(0.5, 0.6, '#8fe0b3', 1); this.hover = ring(0.3, 0.36, '#ffffff', 0.55); this.reach = ring(Drills.REACH - 0.05, Drills.REACH, '#ffffff', 0.5);
      this.up = V(0, 1, 0);
      this.faces = []; this.spots = [1, 2, 3].map(n => {
        const g = new T.Group(), d = new T.Mesh(new T.RingGeometry(0.34, 0.44, 48), new T.MeshBasicMaterial({ color: '#ffffff', depthWrite: false, transparent: true })); d.rotation.x = -Math.PI / 2; d.position.y = 0.015;
        const face = (bg, line, ink) => { const draw = x => { x.clearRect(0, 0, 128, 128); x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fillStyle = bg; x.fill(); x.lineWidth = 7; x.strokeStyle = line; x.stroke(); x.fillStyle = ink; x.font = '800 92px "Sofia Sans Extra Condensed","Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 64, 70); }, q = canvasTex(128, 128, draw); this.faces.push(() => { draw(q.image.getContext('2d')); q.needsUpdate = true; }); return q; }, t = face('#ffffff', '#17202a', '#17202a'), on = face('#1f5fc4', '#ffffff', '#ffffff');
        const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false })); s.position.y = 0.6; s.scale.setScalar(0.5); s.renderOrder = 5;
        const p = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.4, 6), new T.MeshBasicMaterial({ color: '#10263f' })); p.position.y = 0.2; g.add(d, s, p); g.visible = false; g.userData = { s, d, t, on, p }; S.add(g); return g;
      });
      this.target = ring(0.4, 0.54, '#ffffff', 1); this.targetIn = ring(0.0, 0.2, '#ffffff', 1);
      this.marks = [0, 1, 2, 3, 4, 5].map(() => { const m = new T.Mesh(new T.RingGeometry(0.06, 0.1, 32), new T.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false, side: T.DoubleSide })); m.visible = false; m.renderOrder = 3; S.add(m); return m; });
      // точки траектории круглые и вблизи не разрастаются на пол-экрана
      const dots = sh => { sh.vertexShader = sh.vertexShader.replace('gl_PointSize *= ( scale / - mvPosition.z );', 'gl_PointSize = min(gl_PointSize * scale / length(mvPosition.xyz), scale * .024);'); sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', 'if (length(gl_PointCoord - .5) > .5) discard;\n#include <clipping_planes_fragment>'); };
      const line = c => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(1500 * 3), 3)); const l = new T.Points(g, new T.PointsMaterial({ color: c, size: 0.085, transparent: true, opacity: 0.95, depthWrite: false })); l.material.onBeforeCompile = dots; l.frustumCulled = false; l.visible = false; S.add(l); return l; };
      this.tm = new T.Matrix4(); this.tv = V(0, 0, 0); this.tq = new T.Quaternion(); this.path1 = line('#f3ff5c'); this.path2 = line('#ffffff');
    }
    setPath(l, tr, t0, t1) {
      if (!tr) { l.visible = false; return; }
      const a = l.geometry.attributes.position; let n = 0;
      for (let i = Math.floor((t0 || 0) / tr.dt); i < Math.min(tr.n, (t1 || 99) / tr.dt) && n < 1500; i += 3) a.setXYZ(n++, tr.pts[i * 6], tr.pts[i * 6 + 1], tr.pts[i * 6 + 2]);
      a.needsUpdate = true; l.geometry.setDrawRange(0, n); l.visible = true;
    }
    put(m, p) { m.visible = !!p; if (p) m.position.set(p.x, m.position.y, p.z); }

    // Номер стоит ровно над своим местом.
    showSpots(list, pick) {
      this.spots.forEach((g, i) => { const p = list && list[i]; g.visible = !!p; g.userData.s.visible = true; if (!p) return; g.position.set(p.x, 0, p.z); const on = pick === i, near = Math.hypot(this.cam.position.x - p.x, this.cam.position.z - p.z); g.userData.s.scale.setScalar((on ? 0.62 : 0.5) * Math.min(1, 0.35 + near / 4)); g.userData.s.material.opacity = pick === null || on ? 1 : 0.6; g.userData.s.material.map = on ? g.userData.on : g.userData.t;
        g.userData.s.position.set(0, 0.6, 0);
        const v = this.tv.copy(g.userData.s.position), n = Math.max(0.05, v.length() - g.userData.s.scale.x * 0.42); v.normalize(); g.userData.p.position.copy(v).multiplyScalar(n / 2); g.userData.p.scale.set(1, n / 0.4, 1); g.userData.p.quaternion.setFromUnitVectors(this.up, v); });
    }

    // Шрифт цифр мог загрузиться позже сцены.
    refont() { for (const f of this.faces) f(); }
    // Мяч крутится по настоящему вращению: между касаниями оно постоянно, после отскока меняется. На экране медленнее, иначе шов сливается.
    turn(events, t) {
      const q = this.ball.quaternion.identity(), a = this.tv; let p = null;
      for (const e of events) { if (!e.w) continue; if (p) { const w = p.w, l = Math.hypot(w[0], w[1], w[2]), d = Math.min(t, e.t) - p.t; if (l > 1 && d > 0) q.premultiply(this.tq.setFromAxisAngle(a.set(w[0] / l, w[1] / l, w[2] / l), l * d * 0.3)); } p = e; if (e.t > t) return; }
      if (p) { const w = p.w, l = Math.hypot(w[0], w[1], w[2]); if (l > 1) q.premultiply(this.tq.setFromAxisAngle(a.set(w[0] / l, w[1] / l, w[2] / l), l * (t - p.t) * 0.3)); }
    }
    // ballAt(t) → точка; events — касания {t, type, x, y, z}
    drawBall(ballAt, t, events, trailStep) {
      const b = ballAt(t); this.ball.visible = this.blob.visible = !!b; if (!b) { this.trail.visible = false; return; }
      // вдали мяч чуть увеличен: на экране он иначе меньше трёх точек. Чтобы крупный мяч не тонул в полу и стекле, у поверхностей он сдвинут внутрь корта.
      this.ball.position.set(b.x, b.y, b.z); const far = Math.max(1, Math.min(3, this.cam.position.distanceTo(this.ball.position) / 5)), big = BALL.r * (1.2 * far - 1), off = d => big * Math.exp(-Math.max(0, d) / 0.35);
      const lift = q => { if (Math.abs(q.x) < 5 && Math.abs(q.z) < 10) { q.x -= Math.sign(q.x) * off(5 - BALL.r - Math.abs(q.x)); q.z -= Math.sign(q.z) * off(10 - BALL.r - Math.abs(q.z)); } q.y += off(q.y - BALL.r); return q; };
      lift(this.ball.position); this.ball.scale.setScalar(far); this.turn(events, t);
      this.blob.position.x = b.x; this.blob.position.z = b.z; const k = Math.min(1, b.y / 5); this.blob.scale.setScalar(1 + k * 1.3); this.blob.material.opacity = 0.55 - 0.38 * k;
      const m = this.tm, q3 = this.tv; this.trail.visible = true;
      for (let i = 0; i < this.trailN; i++) { const q = ballAt(t - (i + 1) * trailStep), s = q ? 0.8 * far * (1 - i / this.trailN) : 0; m.makeScale(s, s, s); if (q) { q3.set(q.x, q.y, q.z); lift(q3); m.setPosition(q3.x, q3.y, q3.z); } this.trail.setMatrixAt(i, m); }
      this.trail.instanceMatrix.needsUpdate = true;
      const live = events.filter(e => t >= e.t && t - e.t < 0.7 && e.type !== 'out').slice(-6);
      this.marks.forEach((r, i) => {
        const e = live[i]; r.visible = !!e; if (!e) return; const u = (t - e.t) / 0.7; r.scale.setScalar(1 + u * 3.2); r.material.opacity = 0.9 * (1 - u);
        r.position.set(e.x, e.y, e.z); r.rotation.set(0, 0, 0);
        if (e.type === 'floor') { r.rotation.x = -Math.PI / 2; r.position.y = 0.016; } else if (e.type === 'side') r.rotation.y = Math.PI / 2;
      });
    }
    pick(nx, ny) {
      if (this.wide) { this.ray.ray.origin.copy(this.cam.position); this.ray.ray.direction.copy(this.pano.ray(nx, ny)).applyQuaternion(this.cam.quaternion); } else this.ray.setFromCamera({ x: nx, y: ny }, this.cam);
      const p = V(0, 0, 0); return this.ray.ray.intersectPlane(this.floor, p) && Math.abs(p.x) < 5 && Math.abs(p.z) < 10 ? { x: p.x, z: p.z } : null; }
    size(w, h) {
      this.box = [w, h]; const ratio = Math.min(2, devicePixelRatio || 1, Math.sqrt(3.7e6 / (w * h))) * this.q; this.r.setPixelRatio(ratio); this.r.setSize(w, h, false);
      this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    }
    // Если видеокарта не успевает, особенно на весь экран, снижаем не плавность, а красоту: сначала дорогие эффекты по одному, потом чёткость.
    // Очень медленный кадр идёт за два: иначе на слабом компьютере ждать пришлось бы полминуты.
    adapt(dt) {
      if (++this.seen <= 0) return; if (dt > 0.027) this.slow += dt > 0.06 ? 2 : 1; const bad = this.slow > 42; if (this.seen < 60 && !bad) return; this.seen = this.slow = 0;
      if (bad && !(this.gfx && this.gfx.shed()) && this.q > 0.5 && this.box) { this.q *= 0.82; this.size(...this.box); } else if (bad) this.rest();
    }
    // После перемены первые кадры не считаются: видеокарта готовит программы. full — ещё и вернуть полную чёткость.
    rest(full) { this.seen = -20; this.slow = 0; if (full && this.q < 1) { this.q = 1; if (this.box) this.size(...this.box); } }
    // Подготовить программы заранее, чтобы первый кадр не дёрнулся.
    compile() { if (this.gfx) this.gfx.compile(); else this.r.compile(this.scene, this.cam); }
    project(p) { this.cam.updateMatrixWorld(); if (this.wide) return this.pano.project(p, this.cam); const q = V(p.x, p.y, p.z).applyMatrix4(this.cam.matrixWorldInverse); return q.z > -0.05 ? null : q.applyMatrix4(this.cam.projectionMatrix); }
    render() {
      const out = this.wide && this.cam.position.z > 9.6; for (const m of this.near) m.visible = !out;   // камера за задней стенкой: стойки не должны закрывать игрока
      const above = this.above = this.cam.position.y > root.Places.POLES[0].y - 0.6; this.mast.visible = !above; for (const o of this.placed.flood) o.visible = !above;   // при взгляде сверху панели закрывали бы корт, а свет бил бы в камеру
      if (this.wide) this.pano.lens(this.cam); if (this.gfx && this.gfx.on) this.gfx.render(); else this.r.render(this.scene, this.cam);
    }
  }
  root.World = World;
})(self);
