/* 3D scene: court, surroundings, ball, markers. It does not know the rules and draws what main.js tells it.
   Static items are joined into a few large meshes, so a frame has approximately thirty draw calls and not five hundred. */
(function (root) {
  'use strict';
  const T = THREE, { COURT, BALL, netHeight } = root.Physics, { mat, V, Bake } = root.Figures, LINE = 0.0052;      // LINE: half of the thickness of the flight line, radians

  function canvasTex(w, h, draw, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  }
  let sd = 7; const rnd = (a, b) => { sd = (sd * 16807) % 2147483647; return a + (b - a) * (sd / 2147483647); };

  /* Panorama: the Panini projection. A usual camera stretches the edges after 100°; this one holds up to 160° without distortion of the verticals.
     On the screen x = 2·tan(θ/2), y = tan φ · 2 / (1 + cos θ), where θ is the angle to the side and φ is the angle up.
     It is computed in the vertices in one pass: for a point in camera axes it is a division by w = (√(x² + z²) − z) / 2.
     Straight lines bend, so large planes are split into small cells.
     The panorama flag is in an empty cell of the projection matrix, and the materials need no separate settings. */
  const PROJECT = `if (projectionMatrix[0][3] > .5) { float pd = length(mvPosition.xz), pw = (pd - mvPosition.z) * .5;
      gl_Position = vec4(mvPosition.x * projectionMatrix[0][0], mvPosition.y * projectionMatrix[1][1], pw * projectionMatrix[2][2] + projectionMatrix[3][2], pw);
      if (mvPosition.z > pd * .3) gl_Position.z = -2. * pw - 1.;
    } else gl_Position = projectionMatrix * mvPosition;`, PLAIN = 'gl_Position = projectionMatrix * mvPosition;';
  T.ShaderChunk.project_vertex = T.ShaderChunk.project_vertex.replace(PLAIN, PROJECT); // the numbers on the markers stay round at the edge of the frame too: first the projection of the centre, then a shift on the screen
  T.ShaderLib.sprite.vertexShader = T.ShaderLib.sprite.vertexShader.replace('mvPosition.xy += rotatedPosition;', 'if (projectionMatrix[0][3] < .5) mvPosition.xy += rotatedPosition;').replace(PLAIN, PROJECT + ' if (projectionMatrix[0][3] > .5) gl_Position.xy += rotatedPosition * vec2(projectionMatrix[0][0], projectionMatrix[1][1]);');
  // A soft shadow edge with 4 map reads and not 17–25.
  T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment.replace('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );', `vec2 sp = shadowCoord.xy * shadowMapSize - .5, sf = fract(sp), sb = (floor(sp) + .5) / shadowMapSize, sq = 1. / shadowMapSize;
    shadow = mix(mix(texture2DCompare(shadowMap, sb, shadowCoord.z), texture2DCompare(shadowMap, sb + vec2(sq.x, 0.), shadowCoord.z), sf.x), mix(texture2DCompare(shadowMap, sb + vec2(0., sq.y), shadowCoord.z), texture2DCompare(shadowMap, sb + sq, shadowCoord.z), sf.x), sf.y);`);
  class Panorama {
    constructor() { this.m = { x: 1, y: 1 }; this.p = new T.Matrix4(); }
    // tall: the wanted frame height (tangent of the half angle); lo and hi: the limits of the width.
    set(aspect, tall, lo, hi) { const x = Math.max(lo, Math.min(hi, tall * aspect)); this.m = { x, y: x / aspect }; }
    lens(c) { const n = c.near, f = c.far; c.projectionMatrix.set(1 / this.m.x, 0, 0, 0, 0, 1 / this.m.y, 0, 0, 0, 0, (f + n) / (f - n), -2 * f * n / (f - n), 1, 0, -1, 0); }
    // World point → screen (−1…1); null if it is behind the camera.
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
      // By day the sun makes the shadows, at night the floodlights from two sides.
      this.suns = [0, 1].map(i => { const s = new T.DirectionalLight('#fff', 1); s.castShadow = true; s.shadow.mapSize.setScalar(i ? 1024 : 2048); Object.assign(s.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 2, far: 60 }); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.02; this.scene.add(s); return s; });
      // lit: everything static that has light; front: the same for the back wall behind the player, which we hide when the camera is outside.
      const lit = this.lit = new Bake(), front = this.frontB = new Bake(), mast = this.mast = new Bake(); this.court();
      const M = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), put = (b, m) => { const o = new T.Mesh(b.geo(), m); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.renderOrder = -2; this.scene.add(o); return o; };   // first the near items, then the ground and the sky: covered pixels are not painted twice
      this.solids = [put(lit, M), put(front, M), put(mast, M)]; this.mast = this.solids[2]; this.mast.castShadow = false; this.near = [this.solids[1], this.wireFront, this.paneFront]; this.lit = this.frontB = null; this.markers(); this.setPlace(place, night);
      this.pano = new Panorama(); this.wide = false; this.q = 1; this.slow = this.seen = 0; this.scene.matrixWorldAutoUpdate = true; this.scene.traverse(o => { o.frustumCulled = false; });
      this.warm = new root.Warm(this); this.gfx = root.Gfx ? new root.Gfx.Pipeline(this) : null; if (this.gfx) this.gfx.onPlace(place, night, this.placed);
      this.ray = new T.Raycaster(); this.floor = new T.Plane(V(0, 1, 0), 0);
    }

    // Location and time of day: the surroundings are built again, the court stays and only its light changes.
    setPlace(place, night) {
      if (this.around) { this.scene.remove(this.around); this.around.traverse(o => { if (!o.geometry) return; o.geometry.dispose(); for (const k of ['map', 'emissiveMap']) if (o.material[k]) o.material[k].dispose(); o.material.dispose(); }); }
      const P = root.Places.build(place, night), f = this.scene.fog; this.around = P.group; this.scene.add(P.group); f.color.set(P.fog[0]); f.near = P.fog[1]; f.far = P.fog[2];
      this.hemi.color.set(P.hemi[0]); this.hemi.groundColor.set(P.hemi[1]); this.hemi.intensity = P.hemi[2];
      this.placed = P; this.sunlight(); const real = this.gfx && this.gfx.set.real;
      this.tint(night, real); this.rest(); if (this.gfx) this.gfx.onPlace(place, night, P);
    }
    // Simple light: the sun or two sides of floodlights. Physical light (gfx-real.js) turns it off.
    sunlight() {
      const P = this.placed; this.hemi.visible = true; this.suns.forEach((s, i) => { const l = P.lights[i]; s.visible = !!l; if (l) { s.position.set(l[0], l[1], l[2]).multiplyScalar(28 / Math.hypot(l[0], l[1], l[2])); s.color.set(l[3]); s.intensity = l[4]; } });
    }
    // The floodlight spots on the court are painted in the vertices; physical light does not need them.
    tint(night, real) {
      const c = this.turf.geometry.attributes.color, p = this.turf.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = night && !real ? root.Places.pool(p.getX(i), -p.getY(i)) : 1; c.setXYZ(i, k, k, k); } c.needsUpdate = true;
      this.glass.color.set(night ? '#8fa3bd' : '#ffffff'); this.wire.color.set(night ? '#8894a6' : '#ffffff');
    }

    court() {
      const S = this.scene, W = 10, L = 20, px = 100;
      const turf = canvasTex(W * px, L * px, (x, w, h) => {
        x.fillStyle = '#3a76ad'; x.fillRect(0, 0, w, h);
        // the pile is drawn one time on a square and repeats over the court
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
      // A panel on a wall: wall 'x' (side) or 'z' (back), a…b along the wall, y0…y1.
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
          panel('x', s, ...z(8, 9.1), 0, 3, 'mesh'); // the opening near the net stays open
          for (const [d, h] of [[0, 4], [2, 4], [4, 3], [6, 3], [8, 3], [9.1, 3]]) post(s * (5 + o), e * (10 - d), h);
          rail(s * (5 + o), e * 10, s * (5 + o), e * 8, 4); rail(s * (5 + o), e * 10, s * (5 + o), e * 8, 3.02); rail(s * (5 + o), e * 8, s * (5 + o), e * 6, 2.02);
        }
        rail(s * (5 + o), -8, s * (5 + o), 8, 3.02);
        solid(new T.CylinderGeometry(0.045, 0.045, 1, 12), steel, s * 4.98, 0.5, 0);
      }
      meshTex.wrapS = meshTex.wrapT = T.RepeatWrapping; const wire = this.wire = new T.MeshBasicMaterial({ map: meshTex, transparent: true, side: T.DoubleSide, depthWrite: false, opacity: 0.8 });
      const show = (b, m) => { const o = new T.Mesh(b.geo(), m); o.renderOrder = 2; S.add(o); return o; }; this.wireSides = show(bags.wire, wire); this.wireFront = show(bags.front, wire); this.paneSides = show(bags.glass, glass); this.pane = this.paneFront = show(bags.pane, glass);
      // Posts with floodlights. They make no shadows: they are the light source, and dark rectangles on the court would only disturb.
      for (const p of root.Places.POLES) { this.mast.add(new T.CylinderGeometry(0.05, 0.07, p.y, 10), steel, { m: new T.Matrix4().makeTranslation(p.x, p.y / 2 - 0.03, p.z) }); this.mast.add(new T.BoxGeometry(0.62, 1.66, 0.08), steel, { m: root.Places.head(p) }); this.mast.add(new T.PlaneGeometry(0.5, 1.5), '#dfe5e6', { m: root.Places.head(p, 0.043) }); }
      // a net with a sag to the centre
      const nt = canvasTex(64, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(20,28,36,.95)'; x.lineWidth = 7; x.strokeRect(0, 0, w, h); }, [230, 20]);
      const bend = (g, base) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0 || base) p.setY(i, p.getY(i) + netHeight(p.getX(i)) - (base || 0)); return g; };
      const ng = new T.PlaneGeometry(9.96, 0.86, 40, 1); { const p = ng.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? netHeight(p.getX(i)) - 0.02 : 0.01); }
      const net = new T.Mesh(ng, new T.MeshBasicMaterial({ map: nt, transparent: true, side: T.DoubleSide, depthWrite: false })); net.renderOrder = 1; S.add(net); this.net = net;
      solid(bend(new T.BoxGeometry(9.96, 0.06, 0.018, 40, 1, 1), 0.03), '#fbfbf8', 0, 0, 0);
      solid(new T.BoxGeometry(0.05, 0.86, 0.02), '#fbfbf8', 0, 0.43, 0);
    }

    markers() {
      const S = this.scene, { Ribbon, Disc, plate } = root.Marks, disc = (c, o) => { const m = new Disc(c, o).flat(0.013); m.visible = false; m.renderOrder = 1; S.add(m); return m; };
      const bg = canvasTex(128, 128, (x, w) => { x.fillStyle = '#d9ea3c'; x.fillRect(0, 0, w, w); x.strokeStyle = '#fbfdf0'; x.lineWidth = 7; for (const s of [-1, 1]) { x.beginPath(); for (let i = 0; i <= w; i += 4) x.lineTo(i, w / 2 + s * (20 + 16 * Math.cos(i / w * 4 * Math.PI))); x.stroke(); } });
      this.ball = new T.Mesh(new T.SphereGeometry(BALL.r * root.FeltBall.PLAIN, 24, 18), new T.MeshLambertMaterial({ map: bg, emissive: '#7d8a12', emissiveIntensity: 0.55 })); this.ball.castShadow = true; S.add(this.ball);
      this.blob = new T.Mesh(new T.CircleGeometry(0.075, 24), new T.MeshBasicMaterial({ color: '#04142c', transparent: true, opacity: 0.5, depthWrite: false })); this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.014; S.add(this.blob);
      // The trail of the ball: a ribbon that becomes narrow at the end. tail: its end, which the floodlight beams need.
      this.trailN = 16; this.trail = new Ribbon(this.trailN + 1, '#eaf56a', { wide: BALL.r, edge: 0.7, ink: '#eaf56a', opacity: 0.42 }); this.tail = V(0, 0, 0); S.add(this.trail);
      // Without the flight line, a longer and brighter tail with a dark edge replaces the trail. It shows only the past, not where the ball goes.
      this.cometN = 26; this.comet = new Ribbon(this.cometN + 1, '#eaf56a', { wide: BALL.r, edge: 0.7, opacity: 0.85 }); S.add(this.comet);
      this.stand = disc('#ffffff', { r: 0.36, line: 0.05, fill: 0.22 }); this.ideal = disc('#8fe0b3', { r: 0.54, line: 0.06, fill: 0.2, ticks: 0.12 }); this.hover = disc('#ffffff', { r: 0.33, line: 0.03, opacity: 0.6 }); this.reach = disc('#ffffff', { r: Drills.REACH, line: 0.024, fill: 0.05, opacity: 0.55 });
      this.target = disc('#ffffff', { r: 0.42, line: 0.05, fill: 0.16, dot: 0.09, ticks: 0.16 });
      this.up = V(0, 1, 0);
      this.faces = []; this.spots = [1, 2, 3].map(n => {
        const g = new T.Group(), d = new Disc('#ffffff', { r: 0.4, line: 0.045, fill: 0.2 }).flat(0.015), t = plate(n, '#ffffff', '#17202a', '#17202a'), on = plate(n, '#1f5fc4', '#ffffff', '#ffffff'); this.faces.push(t.redraw, on.redraw);
        const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false })); s.position.y = 0.6; s.scale.setScalar(0.5); s.renderOrder = 5;
        const p = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.4, 6), new T.MeshBasicMaterial({ color: '#ffffff' })); p.position.y = 0.2; g.add(d, s, p); g.visible = false; g.userData = { s, d, t, on, p }; S.add(g); return g;
      });
      const pool = (n, o) => Array.from({ length: n }, () => { const m = new Disc('#ffffff', o); m.visible = false; m.renderOrder = 3; S.add(m); return m; });
      this.marks = pool(6, { r: 0.09, line: 0.03 }); this.bounces = pool(10, { r: 0.13, line: 0.026, fill: 0.25, dot: 0.035 });      // a flash at the moment of the contact and permanent contact points on the flight line
      this.tv = V(0, 0, 0); this.tq = new T.Quaternion(); const line = c => { const l = new Ribbon(1500, c, { thin: LINE, edge: 0.55, opacity: 0.95 }); l.renderOrder = 2; S.add(l); return l; }; this.path1 = line('#f3ff5c'); this.path2 = line('#ffffff');
      this.arrow = line('#f3ff5c'); this.curl = line('#f3ff5c');
      // the selected part of the opponents' half; it has small cells because the panorama bends large planes
      this.part = new T.Mesh(new T.PlaneGeometry(1, 1, 16, 16), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.24, depthWrite: false })); this.part.rotation.x = -Math.PI / 2; this.part.position.y = 0.012; this.part.visible = false; S.add(this.part);
      this.overlays = [this.part, this.arrow, this.curl, this.stand, this.ideal, this.hover, this.reach, this.target, this.path1, this.path2, this.trail, this.comet, this.blob, ...this.spots, ...this.marks, ...this.bounces];
    }
    setPath(l, tr, t0, t1) {
      if (!tr) { l.visible = false; return; }
      l.begin(); const a = Math.floor((t0 || 0) / tr.dt), b = Math.min(tr.n - 1, Math.floor((t1 || 99) / tr.dt)), P = tr.pts, put = i => l.add(P[i * 6], P[i * 6 + 1], P[i * 6 + 2], i * tr.dt, 1, Math.min(1, 0.25 + Math.min(i - a, b - i) * tr.dt / 0.08));
      // Contacts in the point grid look like a corner: points are denser near them, otherwise the corner is cut.
      for (let i = a; i < b; i++) { const e = tr.events.some(x => Math.abs(x.t - i * tr.dt) < 0.03); if (e || (i - a) % 4 === 0) put(i); } put(b); l.end();
    }
    // Where the ball is on this line: before this time the line is paler.
    passed(l, t) { l.material.uniforms.now.value = t; }
    /* The hint at the ball: an arrow along its flight, longer for a faster ball, and an arc that turns as the ball does.
       q: { v, w, rps, kind } from flight.js or null; the arrow is only for the level without the flight line. */
    setHint(q, t, arrow) {
      this.arrow.visible = this.curl.visible = false; if (!q) return; const o = this.ball.position, eye = this.cam.position.distanceTo(o), r = Math.max(0.13, eye * 0.03), A = this.arrow, C = this.curl;
      if (arrow) { const v = Math.hypot(q.v.x, q.v.y, q.v.z) || 1, d = [q.v.x / v, q.v.y / v, q.v.z / v], l = r * 1.5 + v * 0.075, head = Math.min(l * 0.4, Math.max(0.2, eye * 0.035)), put = (k, w) => A.add(o.x + d[0] * k, o.y + d[1] * k, o.z + d[2] * k, 9, w, 1); A.begin(); for (let i = 0; i <= 6; i++) put(r * 0.6 + (l - r * 0.6) * i / 6, 1); put(l + head * 0.02, 3.6); put(l + head * 0.5, 1.9); put(l + head, 0.05); A.end(); }
      if (q.kind === 'flat') return; const w = this.tv.set(q.w.x, q.w.y, q.w.z).normalize(), a = Math.abs(w.y) < 0.9 ? V(0, 1, 0).cross(w).normalize() : V(1, 0, 0).cross(w).normalize(), b = w.clone().cross(a), turn = t * q.rps * 1.1, N = 30, span = 4.4, at = (i, k) => { const u = turn + span * i / N; C.add(o.x + (a.x * Math.cos(u) + b.x * Math.sin(u)) * r, o.y + (a.y * Math.cos(u) + b.y * Math.sin(u)) * r, o.z + (a.z * Math.cos(u) + b.z * Math.sin(u)) * r, 9, k, 0.9); };
      C.begin(); for (let i = 0; i <= N; i++) at(i, 0.75); at(N + 0.1, 2.8); at(N + 5, 0.05); C.end();
    }
    // Contact points on the flight lines: [{ type, t, x, y, z, color }].
    setBounces(list) { this.bounces.forEach((m, i) => { const e = list[i]; m.visible = !!e; m.userData.e = e; if (e) { m.lay(e, this.cam.position); m.material.uniforms.color.value.set(e.color); } }); }
    showPart(a) { this.part.visible = !!a; if (a) { this.part.scale.set(a.x1 - a.x0, a.z1 - a.z0, 1); this.part.position.x = (a.x0 + a.x1) / 2; this.part.position.z = (a.z0 + a.z1) / 2; } }
    put(m, p) { m.visible = !!p; if (p) m.position.set(p.x, m.position.y, p.z); }

    // The number stands exactly above its place.
    showSpots(list, pick) {
      this.spots.forEach((g, i) => { const p = list && list[i]; g.visible = !!p; g.userData.s.visible = true; if (!p) return; g.position.set(p.x, 0, p.z); const on = pick === i, near = Math.hypot(this.cam.position.x - p.x, this.cam.position.z - p.z); g.userData.s.scale.setScalar((on ? 0.66 : 0.54) * Math.min(1, 0.35 + near / 4)); g.userData.s.material.opacity = pick === null || on ? 1 : 0.6; g.userData.s.material.map = on ? g.userData.on : g.userData.t; g.userData.d.material.uniforms.color.value.set(on ? '#5b9bff' : '#ffffff'); g.userData.d.material.uniforms.fill.value = on ? 0.45 : 0.2;
        g.userData.s.position.set(0, 0.6, 0);
        const v = this.tv.copy(g.userData.s.position), n = Math.max(0.05, v.length() - g.userData.s.scale.x * 0.4); v.normalize(); g.userData.p.position.copy(v).multiplyScalar(n / 2); g.userData.p.scale.set(1, n / 0.4, 1); g.userData.p.quaternion.setFromUnitVectors(this.up, v); });
    }

    // The digit font can load later than the scene.
    refont() { for (const f of this.faces) f(); }
    // The ball turns with its real spin: it is constant between contacts and changes after a bounce. It is slower on the screen, otherwise the seam blurs.
    turn(events, t) {
      const q = this.ball.quaternion.identity(), a = this.tv; let p = null;
      for (const e of events) { if (!e.w) continue; if (p) { const w = p.w, l = Math.hypot(w[0], w[1], w[2]), d = Math.min(t, e.t) - p.t; if (l > 1 && d > 0) q.premultiply(this.tq.setFromAxisAngle(a.set(w[0] / l, w[1] / l, w[2] / l), l * d * 0.3)); } p = e; if (e.t > t) return; }
      if (p) { const w = p.w, l = Math.hypot(w[0], w[1], w[2]); if (l > 1) q.premultiply(this.tq.setFromAxisAngle(a.set(w[0] / l, w[1] / l, w[2] / l), l * (t - p.t) * 0.3)); }
    }
    // The ball flattens against a surface for thousandths of a second before and after the contact.
    press(events, t) {
      const e = events.find(x => Math.abs(x.t - t) < 0.012); let n = null; if (e) { const c = Math.max(0, 1 - Math.abs(e.t - t) / 0.012); n = e.type === 'floor' ? { x: 0, y: 1, z: 0 } : e.type === 'side' ? { x: -Math.sign(e.x), y: 0, z: 0 } : e.type === 'back' ? { x: 0, y: 0, z: -Math.sign(e.z) } : null; this.felt.squash(n, 0.3 * c); } else this.felt.squash(null, 0);
    }
    // The width of a real ball at this distance, in CSS pixels, in the middle of the frame.
    ballPx(eye) { return BALL.r / eye * (this.box ? this.box[1] : 900) / (this.wide ? this.pano.m.y : Math.tan(this.cam.fov * Math.PI / 360)); }
    // The line becomes thinner by the same share as the ball 10 m away. On a phone the ball keeps its old size, and so does the line.
    slim() { const { scale } = root.FeltBall; return scale(10, this.ballPx(10), this.fine) / scale(10, 0, this.fine); }
    // ballAt(t) → point; events: contacts {t, type, x, y, z}; review: the ball and its line stay large, because the camera is far away; comet: the long tail for the levels without the flight line
    drawBall(ballAt, t, events, { review, comet }) {
      const b = ballAt(t); this.ball.visible = this.blob.visible = !!b; this.trail.visible = this.comet.visible = false; if (!b) return;
      // a distant ball is slightly enlarged: otherwise it is smaller than three pixels (see scale in ball.js). So that the large ball does not sink into the floor and the glass, it is moved into the court near surfaces.
      this.ball.position.set(b.x, b.y, b.z); const eye = this.cam.position.distanceTo(this.ball.position), far = root.FeltBall.scale(eye, review ? 0 : this.ballPx(eye), this.fine), big = BALL.r * ((this.fine ? 1 : root.FeltBall.PLAIN) * far - 1), off = d => big * Math.exp(-Math.max(0, d) / 0.35);
      const lift = q => { if (Math.abs(q.x) < 5 && Math.abs(q.z) < 10) { q.x -= Math.sign(q.x) * off(5 - BALL.r - Math.abs(q.x)); q.z -= Math.sign(q.z) * off(10 - BALL.r - Math.abs(q.z)); } q.y += off(q.y - BALL.r); return q; };
      lift(this.ball.position); this.ball.scale.setScalar(far); this.turn(events, t); if (this.fine) { this.felt.near(eye); this.press(events, t); }
      this.blob.position.x = b.x; this.blob.position.z = b.z; const k = Math.min(1, b.y / 5); this.blob.scale.setScalar(1 + k * 1.3); this.blob.material.opacity = 0.55 - 0.38 * k;
      this.path1.material.uniforms.thin.value = review ? LINE : LINE * this.slim();      // the small ball must stay wider than its line
      const q3 = this.tv, R = comet ? this.comet : this.trail, N = comet ? this.cometN : this.trailN, trailStep = comet ? 0.0115 : review ? 0.02 : 0.011; R.begin(); R.add(this.ball.position.x, this.ball.position.y, this.ball.position.z, 0, far * 0.95, 1);
      for (let i = 0; i < N; i++) { const q = ballAt(t - (i + 1) * trailStep); if (!q) break; const u = 1 - (i + 1) / N; lift(q3.set(q.x, q.y, q.z)); R.add(q3.x, q3.y, q3.z, 0, far * (0.25 + 0.7 * u), comet ? u : u * u); this.tail.copy(q3); } R.end();
      // The ring fades before the ball arrives: a yellow ball on a yellow ring is not visible.
      for (const m of this.bounces) if (m.visible) m.material.opacity = 1 - 0.8 * Math.max(0, Math.min(1, (t - m.userData.e.t + 0.22) / 0.16));
      const live = events.filter(e => t >= e.t && t - e.t < 0.7 && e.type !== 'out').slice(-6);
      this.marks.forEach((r, i) => {
        const e = live[i]; r.visible = !!e; if (!e) return; const hit = e.type === 'hit', u = Math.min(1, (t - e.t) / (hit ? 0.3 : 0.7)); r.lay(e, this.cam.position); r.scale.setScalar(hit ? 0.7 + u : 1 + u * 3.2); r.material.opacity = 0.9 * (1 - u) * (1 - u);
      });
    }
    pick(nx, ny) {
      if (this.wide) { this.ray.ray.origin.copy(this.cam.position); this.ray.ray.direction.copy(this.pano.ray(nx, ny)).applyQuaternion(this.cam.quaternion); } else this.ray.setFromCamera({ x: nx, y: ny }, this.cam);
      const p = V(0, 0, 0); return this.ray.ray.intersectPlane(this.floor, p) && Math.abs(p.x) < 5 && Math.abs(p.z) < 10 ? { x: p.x, z: p.z } : null; }
    size(w, h) {
      this.box = [w, h]; const ratio = Math.min(2, devicePixelRatio || 1, Math.sqrt((this.pixels || 3.7e6) / (w * h))) * this.q; this.r.setPixelRatio(ratio); this.r.setSize(w, h, false);
      this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    }
    // If the graphics card is too slow, especially in full screen, we reduce the beauty and not the smoothness: first the expensive effects one at a time, then the sharpness.
    // A very slow frame counts as two: otherwise a slow computer would wait for half a minute.
    adapt(dt) {
      if (++this.seen <= 0) return; if (dt > 0.027) this.slow += dt > 0.06 ? 2 : 1; const bad = this.slow > 42; if (this.seen < 60 && !bad) return; this.seen = this.slow = 0;
      if (bad && !(this.gfx && this.gfx.shed()) && this.q > 0.5 && this.box) { this.q *= 0.82; this.size(...this.box); } else if (bad) this.rest();
    }
    // After a change the first frames do not count: the graphics card prepares its programs. full: also restore the full sharpness.
    rest(full) { this.seen = -20; this.slow = 0; if (full && this.q < 1) { this.q = 1; if (this.box) this.size(...this.box); } }
    // When the sky photograph is unpacked and the environment probe is ready.
    async ready() { await new Promise(r => setTimeout(r)); if (this.gfx && this.gfx.real.ready) await this.gfx.real.ready; if (this.gfx && this.gfx.set.real && root.Humans) await root.Humans.load(); if (this.gfx && this.gfx.set.real && this.gfx.real.court) await this.gfx.real.court.wait; if (this.gfx && this.gfx.set.real && this.gfx.real.land) await this.gfx.real.land.wait; }
    project(p) { this.cam.updateMatrixWorld(); if (this.wide) return this.pano.project(p, this.cam); const q = V(p.x, p.y, p.z).applyMatrix4(this.cam.matrixWorldInverse); return q.z > -0.05 ? null : q.applyMatrix4(this.cam.projectionMatrix); }
    render() {
      const out = this.wide && this.cam.position.z > 9.6; for (const m of this.near) m.visible = !out;   // the camera is behind the back wall: the posts must not hide the player
      const above = this.above = this.cam.position.y > root.Places.POLES[0].y - 0.6; this.mast.visible = !above; for (const o of this.placed.flood) o.visible = !above;   // in a view from above the panels would cover the court and the light would point into the camera
      if (this.wide) this.pano.lens(this.cam); if (this.gfx && this.gfx.on) this.gfx.render(); else this.r.render(this.scene, this.cam);
    }
  }
  root.World = World;
})(self);
