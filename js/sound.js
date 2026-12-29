/* The racket, floor, glass, mesh and net play real recordings from js/samples.js (sources: docs/sounds.md).
   The synthesis below is left for the net tape and the rustle of slices and slides, and it replaces the recordings until they load. Each hit is calculated as in real life: a short push starts the natural vibrations of an object, and they decay fast.
   Reference: padel has the most energy near 800–1000 Hz, a racket hit is dry and lasts about 30 ms (in the training recording from the user: flat up to 1300 Hz, −11 dB at 2 kHz, −17 at 4), artificial grass damps the bounce, tempered glass is louder and sharper (Piana et al., Rivista Italiana di Acustica). */
(function (root) {
  'use strict';
  const SR = 44100, PI = Math.PI, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* ---------- What a sound is made of ---------- */
  // a push that lasts ms milliseconds: the shorter it is, the brighter the hit
  function push(x, at, ms, a) { const n = Math.max(2, Math.round(ms * SR / 1000)), k = Math.round(at * SR); for (let i = 0; i < n && k + i < x.length; i++) x[k + i] += a * Math.sin(PI * i / n) * 2 / n; }
  // a vibration of the frequency f that decays in tau seconds
  function mode(out, x, f, tau, a) { const r = Math.exp(-1 / (tau * SR)), w = 2 * PI * f / SR, c = 2 * r * Math.cos(w), d = r * r, g = a; let y1 = 0, y2 = 0; for (let i = 0; i < out.length; i++) { const y = c * y1 - d * y2 + g * Math.sin(w) * x[i]; y2 = y1; y1 = y; out[i] += y; } }
  // a rustle in the band lo…hi: it rises in rise and decays in tau
  function hiss(out, r, lo, hi, rise, tau, a) { const kl = 1 - Math.exp(-2 * PI * lo / SR), kh = 1 - Math.exp(-2 * PI * hi / SR); let l = 0, h1 = 0, h2 = 0; for (let i = 0; i < out.length; i++) { const t = i / SR, n = r() * 2 - 1; h1 += (n - h1) * kh; h2 += (h1 - h2) * kh; l += (h2 - l) * kl; out[i] += (h2 - l) * a * (1 - Math.exp(-t / rise)) * Math.exp(-t / tau); } }

  // p: force of the hit 0…1
  const MAKE = {
    // carbon or fibreglass on soft foam with holes: a dull "pock", the handle adds bass
    hit(p, r) {
      const o = new Float32Array(SR * 0.13), x = new Float32Array(o.length), k = 0.965 + 0.07 * r(); push(x, 0, 0.62 - 0.34 * p, 1);
      for (const [f, t, a] of [[215, 11, 0.42], [325, 12, 0.6], [660, 10, 0.72], [850, 11, 1], [1040, 9, 0.75], [1290, 8, 0.95], [1620, 6.5, 0.66], [2050, 5.5, 0.66], [2650, 4.5, 0.66], [3350, 4, 0.6], [4200, 3.2, 0.52]]) mode(o, x, f * k * (0.985 + 0.03 * r()), t / 1000, a * (0.75 + 0.5 * r()));
      hiss(o, r, 900, 6500, 0.0003, 0.0045, 0.7 + 1.1 * p); return o;
    },
    // a felt ball on grass with sand on concrete: a soft low "thud", you hardly hear the sand
    floor(p, r) {
      const o = new Float32Array(SR * 0.16), x = new Float32Array(o.length), k = 0.95 + 0.1 * r(); push(x, 0, 0.95 - 0.4 * p, 1);
      for (const [f, t, a] of [[105, 15, 0.4], [168, 16, 0.6], [255, 14, 0.85], [430, 10, 0.95], [690, 6.5, 0.9], [1040, 5.5, 0.95], [1300, 5, 0.7], [1900, 3.8, 0.62], [2700, 3, 0.42]]) mode(o, x, f * k * (0.98 + 0.04 * r()), t / 1000, a * (0.8 + 0.4 * r()));
      hiss(o, r, 1500, 6500, 0.0008, 0.009, 0.4 + 0.45 * p); return o;
    },
    // a panel of 2 × 3 m, 12 mm thick: the frequencies come from its size, the strength of each depends on the place of the hit
    glass(p, r) {
      const o = new Float32Array(SR * 0.42), x = new Float32Array(o.length), u = 0.15 + 0.7 * r(), v = 0.12 + 0.45 * r(); push(x, 0, 0.6 - 0.34 * p, 1);
      const L = []; for (let m = 1; m < 13; m++) for (let n = 1; n < 19; n++) { const f = 30.5 * (m * m / 4 + n * n / 9); if (f < 55 || f > 1150) continue; L.push([f * (0.985 + 0.03 * r()), Math.sin(PI * m * u) * Math.sin(PI * n * v) * Math.min(1, f / 330) ** 0.7]); }
      L.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); for (const [f, a] of L.slice(0, 36)) mode(o, x, f, 1 / (PI * f * 0.022 + 5), a * 0.26);
      for (const [f, t, a] of [[240, 13, 0.7], [470, 10, 0.7], [930, 7, 0.8], [1280, 7, 0.7], [1750, 6, 0.85], [2600, 5, 0.8], [3700, 4, 0.7]]) mode(o, x, f * (0.96 + 0.08 * r()), t / 1000, a);
      hiss(o, r, 1500, 8000, 0.0002, 0.003, 0.5 + 0.9 * p); return o;
    },
    // welded mesh: the rods ring out of time and rattle for some tenths of a second more
    mesh(p, r) {
      const o = new Float32Array(SR * 0.55), x = new Float32Array(o.length); push(x, 0, 0.3 - 0.12 * p, 1); let t = 0; for (let i = 0; i < 9; i++) { t += 0.008 + 0.03 * r(); push(x, t, 0.16, (0.5 + 0.3 * r()) * Math.exp(-t / 0.07) * (r() < 0.5 ? -1 : 1)); }
      for (let i = 0; i < 26; i++) { const f = 620 * 9.5 ** ((i + r()) / 26); mode(o, x, f, (0.03 + 0.075 * r()) * Math.sqrt(1200 / Math.max(700, f)), (0.12 + 0.24 * r()) * Math.min(1, f / 1500)); }
      for (const [f, q, a] of [[150, 28, 0.5], [265, 24, 0.6], [410, 18, 0.5]]) mode(o, x, f * (0.95 + 0.1 * r()), q / 1000, a); hiss(o, r, 1800, 7000, 0.0005, 0.02, 0.5); return o;
    },
    // the ball gets stuck in the net
    net(p, r) { const o = new Float32Array(SR * 0.3), x = new Float32Array(o.length); push(x, 0, 4, 1); mode(o, x, 118, 0.022, 0.7); mode(o, x, 210, 0.016, 0.45); hiss(o, r, 250, 1900, 0.006, 0.042, 2.2); hiss(o, r, 1500, 5000, 0.012, 0.03, 0.8); return o; },
    // the ball touched the top tape with the cable
    cord(p, r) { const o = new Float32Array(SR * 0.3), x = new Float32Array(o.length); push(x, 0, 0.6, 1); for (const [f, t, a] of [[175, 34, 0.5], [350, 26, 0.6], [540, 14, 0.7], [1120, 7, 0.5]]) mode(o, x, f * (0.96 + 0.08 * r()), t / 1000, a); hiss(o, r, 500, 4200, 0.001, 0.012, 1.3); return o; },
    // there are no strings, but a rough racket brushes the felt audibly in a slice; skid: the ball slides on the sand
    brush(p, r) { const o = new Float32Array(SR * 0.09); hiss(o, r, 1700, 6500, 0.002, 0.012, 1); return o; },
    skid(p, r) { const o = new Float32Array(SR * 0.16); hiss(o, r, 1300, 5500, 0.003, 0.024, 1); return o; },
  };
  /* The ready sound: the start and the end have no click, the largest deviation is 1. */
  function render(kind, p, seed) {
    const o = MAKE[kind](p, rnd(seed)), e = Math.round(SR * 0.012); let m = 0; for (let i = 0; i < e; i++) o[o.length - 1 - i] *= i / e; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < o.length; i++) o[i] /= m || 1; return o;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { render, SR, KINDS: Object.keys(MAKE) }; return; }

  /* ---------- Playback ---------- */
  const POW = [0.25, 0.6, 1], VARS = 4, LEVEL = { hit: 0.9, floor: 0.6, glass: 0.68, mesh: 0.42, net: 0.5, cord: 0.4, brush: 0.07, skid: 0.05, step: 0.025, scuff: 0.0125, pass: 0.09, inhale: 0.035, exhale: 0.04, pantIn: 0.04, pantOut: 0.055 }, bank = {}, prev = {};
  const WEIGHT = { hit: 4, glass: 3, floor: 3, mesh: 3, net: 3, cord: 3, brush: 1, skid: 1, step: 0.8, scuff: 0.4, pass: 0.9, inhale: 0.5, exhale: 0.5, pantIn: 0.5, pantOut: 0.6 }, SMALL = !!root.matchMedia && root.matchMedia('(pointer: coarse)').matches, MAX = SMALL ? 20 : 40, ECHOES = SMALL ? 2 : 4;      // if there are too many sounds, the lightest one goes first
  const E = root.SoundEvents, M = root.SoundMixer, A = root.SoundAssets, I = root.SoundImpact, W = root.SoundSpace, K = root.SoundCourt, V = root.SoundMove, Z = root.SoundAround;
  let tune = 'court', ctx = null, on = true, mix = null, room = null, takes = null, vol = null;
  const key = (k, l, i) => k + l + i, wave = (k, l, i) => bank[key(k, l, i)] = bank[key(k, l, i)] || render(k, POW[l], 1 + l * 97 + i * 1013 + k.charCodeAt(0) * 7);
  // a stock of variants is prepared little by little in free time, so that a hit does not delay a frame
  const queue = []; for (const k in MAKE) for (let l = 0; l < 3; l++) for (let i = 0; i < VARS; i++) queue.push([k, l, i]);
  const idle = root.requestIdleCallback ? f => root.requestIdleCallback(f, { timeout: 3000 }) : f => setTimeout(f, 60);
  function fill() { const q = queue.shift(); if (!q) return; wave(...q); idle(fill); } setTimeout(() => idle(fill), 600);

  function court() { const t = K.tail(ctx.sampleRate), b = ctx.createBuffer(2, t[0].length, ctx.sampleRate); t.forEach((x, c) => b.getChannelData(c).set(x)); return b; }
  // The recordings are included separately, so that they do not delay the first view of the page. A usual <script>: it also works without a server.
  const decode = () => { if (takes) { takes.decode(root.SAMPLES); takes.decode(root.SAMPLES_MOVE); takes.decode(root.SAMPLES_AROUND); } };
  // first the ball contacts, then the movement: you can play without steps, but not without hits
  function load() {
    const next = [['SAMPLES', 'samples'], ['SAMPLES_MOVE', 'samples-move'], ...(want && want.on ? [['SAMPLES_AROUND', 'samples-around']] : [])].find(q => !root[q[0]]); if (!next || load.on) return; load.on = true; const s = document.createElement('script'); s.src = (root.SAMPLES_AT || '') + `js/${next[1]}.js${root.BUILD || ''}`;
    s.onload = () => { load.on = false; decode(); if (root[next[0]]) load(); }; s.onerror = () => { load.on = false; s.remove(); }; document.head.append(s);
  }
  const wakeUp = () => { if (ctx && ctx.resume && ctx.state !== 'running') { const q = ctx.resume(); if (q && q.catch) q.catch(() => {}); } };      // Safari also has "interrupted"
  // given: a ready context for the checks, usually OfflineAudioContext
  function boot(given) {
    try {
      if (!ctx || given) {
        if (!given && ctx === null && boot.bad) return;
        ctx = given || new (root.AudioContext || root.webkitAudioContext)({ latencyHint: 'interactive' }); strips.length = voices.length = 0; clock = new E.Clock(); lag = new E.Delay(); for (const k in bufs) delete bufs[k];
        mix = new M.Mixer(ctx, vol, tune); mix.set(on, true); takes = new A.Bank(ctx); room = ctx.createConvolver(); room.normalize = false; room.buffer = court(); room.connect(mix.to('reflections')); face = null; listen(W.FRONT); measure(); load(); decode(); around = given ? null : new Z.Around({ ctx, out: mix.to('ambience'), takes }); scene();
      }
      if (!given) wakeUp();
    } catch (e) { ctx = mix = null; boot.bad = true; console.warn('Sound is not available:', e.message); }
  }
  /* Surroundings. want: what must sound: {on, place, night, courts}. They start with the first sound and change together with the location and the time of day. */
  let around = null, want = null, now = ''; function scene() { const q = around && on && want && want.on && (!vol || vol.around > 0 && vol.master > 0), k = q ? [want.place, want.night, want.courts].join() : ''; if (!around || k === now && !!around.on === !!q) return; now = k; q ? (load(), around.start(Z.scene(want.place, want.night), want.courts)) : around.stop(); }
  // a phone call or another tab can stop the sound: it comes back with the next action
  if (root.addEventListener) for (const e of ['pointerdown', 'keydown']) root.addEventListener(e, wakeUp, { capture: true, passive: true });

  /* A voice is one sounding sound. Its chain "bass → body → treble → air → volume → place → bus" is then free and serves the next one. */
  const bufs = {}, strips = [], voices = [], stat = { stolen: 0, most: 0 }, log = [];
  function strip() {
    const f = strips.pop(); if (f) return f; const eq = (type, hz, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = hz; if (q) b.Q.value = q; return b; }, low = eq('lowshelf', 260), body = eq('peaking', 900, 1), high = eq('highshelf', 2400), air = ctx.createBiquadFilter(); low.connect(body).connect(high).connect(air); const v = ctx.createGain(), wet = ctx.createGain(), crisp = eq('highshelf', 2200), spot = ctx.createPanner(), split = ctx.createChannelSplitter(2), left = ctx.createGain(), right = ctx.createGain(), end = ctx.createChannelMerger(2); spot.rolloffFactor = 0; spot.connect(split); split.connect(left, 0).connect(end, 0, 0); split.connect(right, 1).connect(end, 0, 1); air.type = 'lowpass'; air.Q.value = 0.5; air.connect(v); v.connect(crisp).connect(spot); v.connect(wet).connect(room); return { low, body, high, air, v, wet, crisp, spot, left, right, end, bus: null };
  }
  function release(o) { const i = voices.indexOf(o); if (i < 0) return; voices.splice(i, 1); o.s.disconnect(); if (strips.length < MAX) strips.push(o.f); }
  function hush(o) { const t = ctx.currentTime, g = o.f.v.gain; if (o.at > t) o.note.dead = true; if (o.at > t + 0.03) { o.s.onended = null; o.s.stop(); return release(o); } g.cancelScheduledValues(0); g.setTargetAtTime(0, t, 0.004); try { o.s.stop(t + 0.03); } catch (e) { /* already finished */ } }
  /* Ears. Headphones: the browser calculates how sound goes around the head (HRTF), you hear front and back, higher and lower. Speakers: only left and right, a sound from behind is slightly duller.
     HRTF delays the sound and makes it quieter and duller, in each browser differently: we measure it once with a click and compensate. This also loads the HRTF tables before the first hit. */
  let face = null, phones = true; const hrtf = { delay: 0, gain: 1, done: false };
  // Rarely (about 1% of Chromium loads) an HRTF calculation gets stuck if it started before the tables loaded. So first we let them load, and we repeat a stuck measurement.
  function measure(left = 3) {
    if (left === 3) { if (measure.on) return; measure.on = true; } if (!root.OfflineAudioContext || !left) { hrtf.done = true; return; } let over = false; const again = setTimeout(() => { over = true; measure(left - 1); }, 1500), wait = ms => new Promise(f => setTimeout(f, ms)); const n = 4096, run = model => { const c = new root.OfflineAudioContext(2, n, 44100), b = c.createBuffer(1, n, 44100), a = b.getChannelData(0), s = c.createBufferSource(), p = c.createPanner(); for (let i = 0; i < 40; i++) a[i + 256] = Math.sin(PI * i / 40) * Math.sin(2 * PI * i / 20); p.panningModel = model; p.rolloffFactor = 0; p.positionZ ? p.positionZ.value = -2 : p.setPosition(0, 0, -2); s.buffer = b; s.connect(p).connect(c.destination); s.start(); return new Promise((ok, no) => { c.oncomplete = e => ok(e.renderedBuffer.getChannelData(0)); wait(model === 'HRTF' ? 120 : 0).then(() => { const q = c.startRendering(); if (q && q.catch) q.catch(no); }); }); };
    const top = x => { let m = 0, e = 0; for (const v of x) { m = Math.max(m, Math.abs(v)); e += v * v; } return { e, at: x.findIndex(v => Math.abs(v) > m * 0.2) }; };
    Promise.all([run('equalpower'), run('HRTF')]).then(([a, b]) => { if (over) return; clearTimeout(again); hrtf.done = true; const p = top(a), q = top(b); if (q.e > 0 && p.e > 0) { hrtf.delay = cl((q.at - p.at) / 44100, 0, 0.03); hrtf.gain = cl(Math.sqrt(p.e / q.e), 0.7, 2.5); } }, () => { if (!over) { clearTimeout(again); hrtf.done = true; } /* the zeros stay: the sound is slightly quieter, but in its place */ });
  }
  const put = (p, v, when) => { if (when === undefined) p.value = v; else p.setValueAtTime(v, when); };
  // h: the head from SoundSpace.head. when is necessary only for a recording without a live clock.
  function listen(h, when) {
    const L = ctx.listener; if (face && when === undefined && Object.keys(h).every(k => Math.abs(h[k] - face[k]) < 1e-4)) return; face = { ...h };
    if (L.positionX) { put(L.positionX, h.x, when); put(L.positionY, h.y, when); put(L.positionZ, h.z, when); put(L.forwardX, h.fx, when); put(L.forwardY, h.fy, when); put(L.forwardZ, h.fz, when); put(L.upX, h.ux, when); put(L.upY, h.uy, when); put(L.upZ, h.uz, when); } else { L.setPosition(h.x, h.y, h.z); L.setOrientation(h.fx, h.fy, h.fz, h.ux, h.uy, h.uz); }
  }
  /* m: the shape of the sound from SoundImpact.shape; o: {pos: a point in scene metres, head: where the head will be at this moment, shade: shadow 0…1, echo: a reflection from SoundCourt.mirrors: the sound comes from the mirror point, like: the voice of the direct sound whose recording it repeats, bus, take, at: when to sound on the audio clock} */
  function one(kind, m, g, o) {
    const echo = o.echo, pos = echo ? echo.pos : o.pos, head = o.head || face, to = W.aim(head, pos), dist = to.d, near = echo ? W.aim(head, o.pos).d : dist, shade = echo ? 0 : o.shade || 0, weight = WEIGHT[kind] - (echo ? 2 : 0) + (o.bus === 'racketMe' ? 1 : 0) - dist * 0.02;
    if (voices.length >= MAX) { let w = null; for (const x of voices) if (!w || x.weight < w.weight) w = x; if (w.weight > weight) return null; stat.stolen++; hush(w); const i = voices.indexOf(w); if (i >= 0) voices.splice(i, 1); }
    const p = m.hard, l = p < 0.3 ? 0 : p < 0.7 ? 1 : 2, R = takes.ready[kind], N = R ? R.length : VARS; if (!R && V.KINDS[kind]) return null; let i, rate, gain = 1;
    if (o.event) { const q = kind === 'hit' ? E.variant(o.event, N, hardOf) : E.variant({ ...o.event, kind }, N); i = q.take; rate = q.rate; gain = q.gain; } else { i = Math.floor(Math.random() * N); if (i === prev[kind]) i = (i + 1) % N; rate = 0.965 + 0.07 * Math.random(); }
    if (o.like) { i = o.like.take; rate = o.like.rate; gain = o.like.vary; } if (o.take >= 0) i = o.take % N; prev[kind] = i; const id = key(kind, l, i); let b = R ? R[i] : bufs[id]; if (!b) { const w = wave(kind, l, i); b = bufs[id] = ctx.createBuffer(1, w.length, SR); b.getChannelData(0).set(w); }
    const f = strip(), s = ctx.createBufferSource(), bus = mix.to(echo ? 'reflections' : o.bus || 'ball'), at = o.at + dist / W.SPEED; if (f.bus !== bus) { f.end.disconnect(); f.end.connect(bus); f.bus = bus; }
    s.buffer = b; s.playbackRate.value = rate * m.rate; f.low.gain.value = m.low - (echo ? 3 : 0); f.body.frequency.value = m.at; f.body.gain.value = m.body; f.high.gain.value = m.high - (echo ? 2 : 0); f.air.frequency.value = W.air(dist) * (1 - 0.6 * shade);
    f.spot.panningModel = phones ? 'HRTF' : 'equalpower'; if (f.spot.positionX) { f.spot.positionX.value = pos.x; f.spot.positionY.value = pos.y; f.spot.positionZ.value = pos.z; } else f.spot.setPosition(pos.x, pos.y, pos.z); const c = phones ? W.cues(to) : { left: 1, right: 1, high: -5 * to.back }; f.crisp.gain.value = c.high; f.left.gain.value = c.left; f.right.gain.value = c.right;
    const loud = g * gain * LEVEL[kind] * W.loud(near) * (echo ? echo.gain : 1) * (1 - 0.25 * shade) * (phones ? hrtf.gain : 1), env = f.v.gain; env.cancelScheduledValues(0); env.value = loud; if (m.tau) { env.setValueAtTime(loud, at + 0.012); env.setTargetAtTime(0, at + 0.012, m.tau); } f.wet.gain.value = echo || o.dry ? 0 : W.wet(dist) / (phones ? hrtf.gain : 1);
    const voice = { s, f, weight, kind, at, take: i, rate, vary: gain }; s.onended = () => release(voice); voices.push(voice); stat.most = Math.max(stat.most, voices.length); s.connect(f.low); s.start(at, o.late ? Math.min(b.duration * 0.9, o.late * rate * m.rate) : 0);
    log.push(voice.note = { id: o.event && o.event.id, kind, bus: o.bus || 'ball', take: i, rate, gain, loud, at, way: dist / W.SPEED, dist, turn: to.turn, up: to.up, shade, echo: echo && echo.wall, ahead: delay(), real: !!R }); if (log.length > 800) log.shift(); return voice;
  }
  function good() { for (const [f, t, d] of [[620, 0, 0.12], [930, 0.09, 0.2]]) { const o = ctx.createOscillator(), v = ctx.createGain(), a = ctx.currentTime + t; o.frequency.value = f; v.gain.setValueAtTime(0, a); v.gain.linearRampToValueAtTime(0.045, a + 0.015); v.gain.exponentialRampToValueAtTime(0.0005, a + d); o.connect(v).connect(mix.to('ui')); o.onended = () => v.disconnect(); o.start(a); o.stop(a + d); } }
  const PLAIN = { hard: 0.7, low: 0, body: 0, at: 900, high: 0, tau: 0, rate: 1 }, hardOf = e => I.shape(e).hard;
  /* o: {event: a contact from the schedule, pos: where it is, or dist and turn: metres and radians to the right of the view, walls: reflect an example too, power: force 0…1 for the examples, at: when, take: recording number, only for tools/listen.html}
     Returns the voices: you can cancel them until they sound. */
  function play(n, o) {
    if (!on || !ctx) return null; try {
      if (n === 'good') return good(); const move = V.KINDS[n]; if (!MAKE[n] && !move) return null; const q = { dist: 1, turn: 0, power: 0.6, at: ctx.currentTime, ...o }; if (!q.pos) q.pos = W.beside(face, q.dist, q.turn); const m = move ? V.shape(q.event || { kind: n, ...q.how }) : I.shape(q.event || { kind: n, vn: q.power * I.FULL[n], vt: 0, slip: 0, x: 1, y: 1.2, z: 10, ...q.how }), r = [one(n, m, m.gain, q)];
      if (r[0] && !move && (q.event || q.walls)) for (const e of K.mirrors(q.pos, q.head || face).slice(0, ECHOES)) if (m.gain * e.gain > 0.012) r.push(one(n, m, m.gain, { ...q, echo: e, like: r[0] }));      // you cannot hear anything quieter than −38 dB
      for (const [k, g] of m.more) r.push(one(k, PLAIN, g, { ...q, take: undefined })); return r.filter(Boolean);
    } catch (e) { return null; /* sound is optional */ }
  }

  /* A rally: in each frame main.js passes the contacts and the time, the schedule decides the rest. ear(e) → {pos, head, shade}: where the contact is, where the head is at this moment and who blocks it. */
  let ear = null; const BUS = { me: 'racketMe', pa: 'racketOther', o1: 'racketOther', o2: 'racketOther' };
  const plan = new E.Timeline({ play: (e, at) => play(e.kind, { bus: BUS[e.who], event: e, at, ...ear(e) }), cancel: h => { if (h) h.forEach(hush); } });
  // The movement has a separate schedule: the plan of the player changes on the way, and it is too late to play a step that is already over.
  let gate = new V.Gate(); const busOf = e => e.kind === 'pass' ? 'flight' : e.kind === 'step' ? e.who === 'me' ? 'stepsMe' : 'stepsOther' : 'human';
  const walk = new E.Timeline({ stale: 0.06, play: (e, at, late) => gate.pass(e) ? play(e.kind, { bus: busOf(e), event: e, at, late: e.lead ? late : 0, ...ear(e) }) : null, cancel: h => { if (h) h.forEach(hush); } });
  // The delay from the audio clock to the speaker: wireless headphones have up to 0.2 s. The limiter of the mixer adds 6 ms.
  let clock = new E.Clock(), lag = new E.Delay(); const delay = () => lag.v + 0.006 + (phones ? hrtf.delay : 0);
  function sync(o) {
    if (!ctx || !on || ctx.state !== 'running') { for (const p of [plan, walk]) { p.seek(o.t, Infinity); p.rally = o.rally; } return; }      // there is no sound: we do not collect anything, so that it does not all sound at once later
    if (walk.rally !== o.rally) gate = new V.Gate(); ear = o.ear; if (o.head) listen(o.head); lag.read(cl(ctx.outputLatency || ctx.baseLatency || 0, 0, 0.25)); const real = performance.now() / 1000, now = clock.now(ctx.currentTime, real), all = { ...o, now, base: now - Math.max(0, Math.min(0.2, real - (o.frame || 1e9) / 1000)), ahead: delay() }; plan.sync(all); if (o.moves) walk.sync({ ...all, events: o.moves });
  }
  root.Sound = {
    boot, load: () => idle(load), set(v) { on = v; if (mix) mix.set(v); scene(); }, play, around(o) { want = o; scene(); if (ctx && want.on) load(); }, sync, ready: () => takes ? Object.keys(takes.ready) : [], tuned: () => hrtf.done,
    listen, hush(L) { for (const o of L) if (voices.includes(o)) hush(o); }, mode(v) { tune = v; if (mix) mix.tune(v); }, out(v) { phones = v !== 'speakers'; },
    volumes(o) { vol = M.read(o); if (mix) { mix.vol = { ...vol }; mix.refresh(); } scene(); return { ...vol }; },
    // for checks and debugging
    stats: () => ({ ...plan.stats, moves: { ...walk.stats }, around: around ? { on: !!around.on, live: around.live.size, log: around.log } : null, ...stat, voices: voices.length, strips: strips.length, state: ctx ? ctx.state : 'off', delay: ctx ? delay() : 0, hrtf: { ...hrtf } }), log, get mixer() { return mix; }, get ctx() { return ctx; },
  };
})(typeof self !== 'undefined' ? self : globalThis);
