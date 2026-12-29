/* Physical light. It replaces the notional light: the materials become standard PBR, light is calculated in linear values, and the AgX film curve moves it to the screen.
   In the evening four real floodlights shine: they stand where you see them and weaken with the square of the distance. By day the sun shines, from the same place as in the sky photo.
   Diffuse light and reflections come from an environment probe: the sky photo above, the lit ground and the blue court below.
   The unit of brightness is a white sheet in the full light of the court. Markers, the path and the numbers do not go through the curve, their colors stay the interface colors.
   Soft shadows (soft) are a separate switch: the edge of a shadow is wider when the object is further from the floor and the source is larger. */
(function (root) {
  'use strict';
  const T = root.THREE, PI = Math.PI;
  const K = {
    /* Evening. sky: brightness of the sky in fractions of the white sheet, lamp: floodlight strength (cd in our units), angle: half of the beam angle, edge: softness of its edge,
       fill: how many times brighter the sky itself lights the court: this counts the glow of the neighbour courts, buildings and haze that the photo does not have;
       face: side of the bright panel, metres; aim: where it points: the share of the way to the other wall and to the net. */
    evening: { sky: 0.135, sun: 0, lamp: 128, tint: '#fff6ea', angle: 66, edge: 0.9, face: 0.75, aim: [0.56, 0.72], fill: 2.6, exposure: 1.62, floor: 0.75, panel: 26, window: 1.5, hills: 0.036, fog: '#2f394c', halo: 0.35 },
    // Day. sun: illuminance from the sun divided by π; face: angular size of the sun, slightly larger than the real one: the air always has some haze.
    day: { sky: 0.6, sun: 1.02, tint: '#fff1dc', face: 0.014, exposure: 1.62, floor: 0.8, panel: 1, window: 1, hills: 0.62, fog: '#c3d0dd', halo: 1 },
  };
  // Turn of the sky: the azimuth of the bright place (the glow in the evening, the sun by day) to the right of the view at the net, degrees. The glow is always at the side: the ball is harder to see against it.
  const TURN = { club: { evening: -66, day: -56 }, sea: { evening: 62, day: 58 }, roof: { evening: -72, day: -58 }, peaks: { evening: 70, day: 56 } };
  const GLOW = 0.605;     // the column of the photo where the glow is brightest
  const NEAR = 1, FAR = 34;

  /* ---------- Film curve ---------- */
  // Our addition to AgX: slightly more saturation and denser midtones. AgX alone is a little pale for a sports broadcast.
  const C = T.ShaderChunk, swap = (k, a, b) => { if (!C[k].includes(a)) console.warn('gfx-real: no insertion point for', a.slice(0, 60)); C[k] = C[k].replace(a, () => b); };
  swap('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = AgXToneMapping( color ); float l = dot( c, vec3( .2126, .7152, .0722 ) ); c = max( vec3( 0. ), mix( vec3( l ), c, 1.22 ) );
    return pow( c, vec3( 1.1 ) ) * 1.045;
  }`);

  /* ---------- Soft shadows ---------- */
  /* First we look for what blocks the light and how far it is from the floor, then we blur the edge by the width of the penumbra.
     shadowRadius: for a floodlight, the panel side divided by the beam width at one metre; for the sun, minus the angular size converted to a share of the map. */
  const HEAD = 'float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {';
  swap('shadowmap_pars_fragment', HEAD, `
  #ifdef SOFT
    float shadowMetres( float z ) { return ${(NEAR * FAR).toFixed(1)} / ( ${FAR.toFixed(1)} - z * ${(FAR - NEAR).toFixed(1)} ); }
    vec2 shadowDisk( int i, float n, float turn ) { float r = sqrt( ( float( i ) + .5 ) / n ), a = float( i ) * 2.399963 + turn; return r * vec2( cos( a ), sin( a ) ); }
    float softShadow( sampler2D map, vec2 size, float bias, float radius, vec4 q ) {
      q.xyz /= q.w; if ( q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || q.z > 1. ) return 1.;
      bool lamp = radius > 0.; float turn = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), at = lamp ? shadowMetres( q.z ) : q.z, z = q.z + bias, sum = 0., n = 0.;
      float reach = lamp ? min( .03, radius * .32 / at ) : -radius * .06;
      // the first sample is exactly at the point: otherwise some points right at the soles do not find the obstacle and glow
      for ( int i = 0; i < 7; i ++ ) { float d = unpackRGBAToDepth( texture2D( map, q.xy + ( i == 0 ? vec2( 0. ) : shadowDisk( i, 7., turn ) * reach ) ) ); if ( d < z ) { sum += lamp ? shadowMetres( d ) : d; n += 1.; } }
      if ( n < .5 ) return 1.;
      sum /= n; float wide = lamp ? radius * ( at - sum ) / ( sum * at ) : -radius * ( at - sum ); wide = clamp( wide * .5, .9 / size.x, .03 );
      float lit = 0.; for ( int i = 0; i < SOFT; i ++ ) lit += step( z - 1e-5, unpackRGBAToDepth( texture2D( map, q.xy + shadowDisk( i, float( SOFT ), turn ) * wide ) ) );
      return lit / float( SOFT );
    }
  #endif
  ${HEAD}
  #ifdef SOFT
    return softShadow( shadowMap, shadowMapSize, shadowBias, shadowRadius, shadowCoord );
  #endif`);

  /* ---------- Sky ---------- */
  const SKY_V = `varying vec2 vU; uniform float turn; void main() { vU = vec2( turn - uv.x, uv.y );
    #include <begin_vertex>
    #include <project_vertex>
  }`;
  const SKY_F = `uniform sampler2D map; uniform float power; varying vec2 vU;
    void main() { vec3 y = texture2D( map, vU ).rgb; gl_FragColor = vec4( y / max( vec3( .012 ), 1. - y ) * power, 1. );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) - .5 ) / 255.;
    }`;

  class Real {
    constructor(world) {
      this.w = world; this.on = false; this.soft = false; this.taps = 14; this.twins = new WeakMap(); this.swapped = new Set(); this.where = null; this.maps = {}; this.probes = {}; this.ready = Promise.resolve();
      if (!root.SKIES) throw new Error('no sky photos'); this.court = world.court0 = root.GfxCourt.create(world); this.land = root.GfxLand.create(world, this); this.ball = world.felt = root.FeltBall.create(world, this.court);
      this.skyM = new T.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, uniforms: { map: { value: null }, power: { value: 1 }, turn: { value: 0 } }, side: T.BackSide, depthWrite: false });
      const down = root.SKIES.evening.down; this.dome = new T.Mesh(new T.SphereGeometry(230, 96, 40, 0, PI * 2, 0, (90 + down) * PI / 180), this.skyM); this.dome.renderOrder = -0.2; this.dome.frustumCulled = false; this.dome.userData.noMirror = false;
      // Floodlights. Each has its own shadow.
      this.lamps = root.Places.POLES.map(p => { const l = new T.SpotLight('#fff', 1, 0, 1, 0.9, 2); l.position.set(p.x - p.s * 0.52, p.y - 0.06, p.z); l.castShadow = true; l.shadow.camera.near = NEAR; l.shadow.camera.far = FAR; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.025; l.shadow.mapSize.setScalar(2048); return l; });
      const s = this.sun = new T.DirectionalLight('#fff', 1); s.castShadow = true; s.shadow.mapSize.setScalar(4096); Object.assign(s.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 2, far: 60 }); s.shadow.bias = -0.0005; s.shadow.normalBias = 0.02;
      this.bits = [this.dome, ...this.lamps, ...this.lamps.map(l => l.target), s];
      for (const m of [world.glass, world.wire, world.net.material]) m.toneMapped = false; for (const o of world.overlays) o.traverse(q => { if (q.material) q.material.toneMapped = false; });
    }

    /* A twin of the material. The original stays untouched and comes back when the light is off. */
    twin(m, o) {
      let t = this.twins.get(m); if (t) return t; const glim = !!o.geometry.userData.real; if (o === this.w.ball) { t = this.ball.material(); if (this.soft) t.defines.SOFT = this.taps; this.twins.set(m, t); return t; }
      t = new T.MeshStandardMaterial({ map: m.map, vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity, roughness: 0.86, metalness: 0 }); t.color.copy(m.color);
      if (m.emissiveMap) t.emissiveIntensity = 0.8;
      if (glim) t.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 glim; varying vec3 vGlim;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlim = glim;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlim;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlim * diffuseColor.rgb * .9;');
      };
      if (glim) t.customProgramCacheKey = () => 'glim';
      if (this.soft) t.defines.SOFT = this.taps; this.twins.set(m, t); return t;
    }
    dress(o) {
      const m = o.material, g = o.geometry, k = g && g.userData.real; if (o.userData.human || o.userData.land) { if (m && m.defines && (this.soft ? this.taps : undefined) !== m.defines.SOFT) { if (this.soft) m.defines.SOFT = this.taps; else delete m.defines.SOFT; m.needsUpdate = true; } if (m) this.swapped.add(o); return; }      // a living player has a physical material from the start
      if (k && !g.userData.fake) { g.userData.fake = g.attributes.color; g.setAttribute('color', k.bare); g.setAttribute('glim', k.glim); }
      if (o.isMesh && m && m.isMeshLambertMaterial) { const t = this.twin(m, o); t.transparent = m.transparent; t.opacity = m.opacity; o.userData.plain = m; o.material = t; this.swapped.add(o); }
    }
    bare(o) {
      const g = o.geometry, m = o.userData.plain; if (g && g.userData.fake) { g.setAttribute('color', g.userData.fake); g.deleteAttribute('glim'); g.userData.fake = null; }
      if (m) { m.transparent = o.material.transparent; m.opacity = o.material.opacity; o.material = m; o.userData.plain = null; }
    }
    all(f) { this.w.scene.traverse(f); }

    setOn(v) {
      v = !!v; if (v === this.on) return; this.on = v; const w = this.w, S = w.scene, R = w.r;
      this.ball.setOn(v); if (v) { this.court.setOn(true); for (const o of this.bits) S.add(o); R.toneMapping = T.CustomToneMapping; this.all(o => this.dress(o)); if (this.where) this.light(); if (root.Humans) root.Humans.use(true); this.land.setOn(true); }
      else { this.land.setOn(false); this.court.setOn(false); if (root.Humans) root.Humans.use(false);
        for (const o of this.bits) S.remove(o); for (const l of [...this.lamps, this.sun]) if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } R.toneMapping = T.NoToneMapping; R.toneMappingExposure = 1; S.environment = null; for (const k in this.probes) this.probes[k].dispose(); this.probes = {};
        this.all(o => this.bare(o)); this.swapped.clear(); if (this.where) { const { P, night } = this.where; this.old(P, true); w.sunlight(); w.tint(night, false); S.fog.color.set(P.fog[0]); }
      }
    }
    setSoft(v) {
      v = !!v; if (v === this.soft && !this.stale) return; this.soft = v; this.stale = false; const seen = new Set();
      for (const o of this.swapped) { const m = o.material; if (seen.has(m) || !m.isMeshStandardMaterial) continue; seen.add(m); if (v) m.defines.SOFT = this.taps; else delete m.defines.SOFT; m.needsUpdate = true; }
    }
    // taps: samples per shadow edge, lamp: side of the shadow map of a floodlight.
    setDetail(taps, lamp) { if (taps !== this.taps) { this.taps = taps; this.stale = true; } for (const l of this.lamps) if (l.shadow.mapSize.x !== lamp) { l.shadow.mapSize.setScalar(lamp); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } } }
    onPlace(place, night, P) { this.where = { place, night, P }; this.land.onPlace(place, night, P); if (this.on) { for (const o of this.swapped) if (!o.parent) this.swapped.delete(o); this.all(o => this.dress(o)); this.light(); } }
    onPeople() { if (this.on) this.all(o => this.dress(o)); }

    // The drawn sky, clouds, moon and halos: in physical light the photo replaces them.
    old(P, on) {
      P.sky.visible = on; P.orb.visible = on; if (P.hills) P.hills.material.color.set('#fff'); if (P.lit) P.lit.material.color.set('#fff'); if (P.flood[0]) P.flood[0].material.color.set('#fff');
      P.group.traverse(o => { if (o.isPoints) { if (o.userData.full === undefined) o.userData.full = o.material.opacity; o.material.opacity = o.userData.full * (on ? 1 : K[this.key()].halo); o.material.toneMapped = false; } });
    }
    key() { return this.where.night ? 'evening' : 'day'; }
    // The photo file. Only the necessary time of day loads, the other one loads later, in free time.
    fetch(key) { const F = this.files || (this.files = {}); return F[key] = F[key] || new Promise((ok, no) => { const s = document.createElement('script'); s.src = `js/sky/${key}.js${root.BUILD || ''}`; s.onload = () => { ok(root.SKY[key]); root.SKY[key] = null; }; s.onerror = () => { delete F[key]; no(new Error(key + '.js did not load')); }; document.head.append(s); }); }
    // The sky photo is unpacked once and then stays in memory.
    map(key) {
      if (this.maps[key]) return this.maps[key]; const t = new T.Texture(); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 4;
      const c = document.createElement('canvas'); c.width = 2; c.height = 2; const x = c.getContext('2d'); x.fillStyle = key === 'day' ? '#8295b4' : '#4a5673'; x.fillRect(0, 0, 2, 2); t.image = c; t.needsUpdate = true;      // while the photo is not ready, the sky has one color
      this.ready = new Promise(done => { const i = new Image(); i.onload = async () => { try { await i.decode(); } catch (e) { /* decoded when it goes to the graphics card */ } t.dispose(); t.image = i; t.needsUpdate = true; for (const k in this.probes) if (k.endsWith(key)) { this.probes[k].dispose(); delete this.probes[k]; } if (this.on && key === this.key()) this.light(); if (this.w.onReady) this.w.onReady(); done(); }; i.onerror = () => { console.error('The sky did not open'); done(); }; this.fetch(key).then(src => { i.src = src; }, e => { console.error('The sky did not open:', e.message); done(); }); });
      return this.maps[key] = t;
    }

    // Everything that the location and time will need: the files start to load at once and together. The promise is about the sky: all the light depends on it.
    early(place, night) { const t = this.map(night ? 'evening' : 'day'), sky = this.ready; this.land.early(place); this.court.load().catch(() => {}); if (root.Humans && root.Humans.load) root.Humans.load(); return sky.then(() => { this.w.r.initTexture(t); }); }

    light() {
      const w = this.w, S = w.scene, { place, night, P } = this.where, key = this.key(), k = K[key], sky = root.SKIES[key], u = this.skyM.uniforms, az = (TURN[place] || TURN.club)[key];
      w.suns.forEach(s => { s.visible = false; }); w.hemi.visible = false; w.tint(night, true); this.old(P, false); w.r.toneMappingExposure = k.exposure; S.fog.color.set(k.fog);
      u.map.value = this.map(key); u.power.value = k.sky; u.turn.value = (night ? GLOW : sky.bright[0]) - az / 360 + 0.75;
      this.lamps.forEach((l, i) => { const p = root.Places.POLES[i]; l.visible = night; l.color.set(k.tint); l.intensity = k.lamp || 0; if (!night) return; l.angle = k.angle * PI / 180; l.penumbra = k.edge; l.target.position.set(l.position.x - p.s * 10 * k.aim[0], 0, p.z * k.aim[1]); l.shadow.radius = k.face / (2 * Math.tan(l.angle)); });
      this.sun.visible = !night; if (!night) { const a = az * PI / 180, e = sky.bright[1] * PI / 180; this.sun.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(28); this.sun.color.set(k.tint); this.sun.intensity = k.sun * PI; this.sun.shadow.radius = -k.face * 58 / 28; }
      if (P.hills) { const c = P.hills.material.color.setScalar(k.hills); if (night) { c.r *= 1 / root.Places.DUSK.r; c.g *= 0.9 / root.Places.DUSK.g; c.b *= 1.5 / root.Places.DUSK.b; } }
      if (P.lit) P.lit.material.color.setScalar(k.window); if (P.flood[0]) P.flood[0].material.color.setScalar(k.panel);
      S.environment = this.probe(place, key, k); this.court.light(this, key, k, P); this.land.light();
    }
    // Where the sun shines from in this location.
    sunDir(place) { const a = (TURN[place] || TURN.club).day * PI / 180, e = root.SKIES.day.bright[1] * PI / 180; return new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }
    // What the probe is made of: sky, ground and background. warm.js prepares programs from these objects; the materials stay alive, and the programs with them.
    models() { const g = new T.PlaneGeometry(1, 1); return this.kit || (this.kit = [new T.Mesh(this.dome.geometry, this.skyM), new T.Mesh(g, new T.MeshBasicMaterial()), new T.Mesh(g, new T.MeshBasicMaterial({ side: T.BackSide }))]); }
    /* An environment probe from eye height in the middle of the court. Below are the ground and the blue surface, lit in the same way as in the game: they give a colored glow to people and walls.
       The probe has no floodlights: their light and highlights are already calculated separately. */
    probe(place, key, k) {
      const id = place + key; if (this.probes[id]) return this.probes[id].texture; const S = new T.Scene(), H = 1.5, flat = (g, c, y, p) => { const m = new T.Mesh(g.rotateX(-PI / 2), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(p) })); m.position.y = y; S.add(m); };
      const dome = new T.Mesh(this.dome.geometry, this.skyM); dome.scale.setScalar(0.3); S.add(dome); flat(new T.CircleGeometry(68, 40), this.where.P.base, -H - 0.05, k.floor * (key === 'evening' ? 0.28 : 1)); flat(new T.PlaneGeometry(10, 20), '#2f6397', -H, k.floor);
      this.skyM.uniforms.power.value = k.sky * (k.fill || 1); const gen = this.pmrem || (this.pmrem = new T.PMREMGenerator(this.w.r)), rt = gen.fromScene(S, 0.02, 0.1, 100);      // one generator per page: it builds its programs only once
      this.skyM.uniforms.power.value = k.sky; S.traverse(o => { if (o.isMesh && o !== dome) { o.geometry.dispose(); o.material.dispose(); } }); this.probes[id] = rt; return rt.texture;
    }
    render() { return null; }
  }
  root.GfxReal = { create: w => new Real(w), K, TURN };
})(self);
