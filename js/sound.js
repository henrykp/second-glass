/* Ракетка, пол, стекло, решётка и сетка звучат настоящими записями из js/samples.js (источники: docs/sounds.md).
   Синтез ниже остался для верхней ленты, шороха подрезки и скольжения, а ещё заменяет записи, пока они не загрузились. Каждый удар считается как в жизни: короткий толчок раскачивает собственные колебания предмета, они быстро затухают.
   Опора: у падла больше всего энергии около 800–1000 Гц, удар ракетки сухой и длится около 30 мс (в записи тренировки на корте от пользователя: ровно до 1300 Гц, −11 дБ на 2 кГц, −17 на 4), искусственная трава глушит отскок, закалённое стекло звучит громче и резче (Piana и др., Rivista Italiana di Acustica). */
(function (root) {
  'use strict';
  const SR = 44100, PI = Math.PI, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* ---------- Из чего складывается звук ---------- */
  // толчок длиной ms миллисекунд: чем он короче, тем звонче удар
  function push(x, at, ms, a) { const n = Math.max(2, Math.round(ms * SR / 1000)), k = Math.round(at * SR); for (let i = 0; i < n && k + i < x.length; i++) x[k + i] += a * Math.sin(PI * i / n) * 2 / n; }
  // колебание частоты f, затухающее за tau секунд
  function mode(out, x, f, tau, a) { const r = Math.exp(-1 / (tau * SR)), w = 2 * PI * f / SR, c = 2 * r * Math.cos(w), d = r * r, g = a; let y1 = 0, y2 = 0; for (let i = 0; i < out.length; i++) { const y = c * y1 - d * y2 + g * Math.sin(w) * x[i]; y2 = y1; y1 = y; out[i] += y; } }
  // шорох в полосе lo…hi: нарастает за rise, затухает за tau
  function hiss(out, r, lo, hi, rise, tau, a) { const kl = 1 - Math.exp(-2 * PI * lo / SR), kh = 1 - Math.exp(-2 * PI * hi / SR); let l = 0, h1 = 0, h2 = 0; for (let i = 0; i < out.length; i++) { const t = i / SR, n = r() * 2 - 1; h1 += (n - h1) * kh; h2 += (h1 - h2) * kh; l += (h2 - l) * kl; out[i] += (h2 - l) * a * (1 - Math.exp(-t / rise)) * Math.exp(-t / tau); } }

  // p — сила удара 0…1
  const MAKE = {
    // карбон или стекловолокно на мягкой пене с отверстиями: глухое «пок», рукоять добавляет низ
    hit(p, r) {
      const o = new Float32Array(SR * 0.13), x = new Float32Array(o.length), k = 0.965 + 0.07 * r(); push(x, 0, 0.62 - 0.34 * p, 1);
      for (const [f, t, a] of [[215, 11, 0.42], [325, 12, 0.6], [660, 10, 0.72], [850, 11, 1], [1040, 9, 0.75], [1290, 8, 0.95], [1620, 6.5, 0.66], [2050, 5.5, 0.66], [2650, 4.5, 0.66], [3350, 4, 0.6], [4200, 3.2, 0.52]]) mode(o, x, f * k * (0.985 + 0.03 * r()), t / 1000, a * (0.75 + 0.5 * r()));
      hiss(o, r, 900, 6500, 0.0003, 0.0045, 0.7 + 1.1 * p); return o;
    },
    // войлочный мяч о траву с песком на бетоне: мягкий низкий «туп», чуть слышен песок
    floor(p, r) {
      const o = new Float32Array(SR * 0.16), x = new Float32Array(o.length), k = 0.95 + 0.1 * r(); push(x, 0, 0.95 - 0.4 * p, 1);
      for (const [f, t, a] of [[105, 15, 0.4], [168, 16, 0.6], [255, 14, 0.85], [430, 10, 0.95], [690, 6.5, 0.9], [1040, 5.5, 0.95], [1300, 5, 0.7], [1900, 3.8, 0.62], [2700, 3, 0.42]]) mode(o, x, f * k * (0.98 + 0.04 * r()), t / 1000, a * (0.8 + 0.4 * r()));
      hiss(o, r, 1500, 6500, 0.0008, 0.009, 0.4 + 0.45 * p); return o;
    },
    // лист 2 × 3 м толщиной 12 мм: частоты считаются по размерам, сила каждой зависит от места удара
    glass(p, r) {
      const o = new Float32Array(SR * 0.42), x = new Float32Array(o.length), u = 0.15 + 0.7 * r(), v = 0.12 + 0.45 * r(); push(x, 0, 0.6 - 0.34 * p, 1);
      const L = []; for (let m = 1; m < 13; m++) for (let n = 1; n < 19; n++) { const f = 30.5 * (m * m / 4 + n * n / 9); if (f < 55 || f > 1150) continue; L.push([f * (0.985 + 0.03 * r()), Math.sin(PI * m * u) * Math.sin(PI * n * v) * Math.min(1, f / 330) ** 0.7]); }
      L.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); for (const [f, a] of L.slice(0, 36)) mode(o, x, f, 1 / (PI * f * 0.022 + 5), a * 0.26);
      for (const [f, t, a] of [[240, 13, 0.7], [470, 10, 0.7], [930, 7, 0.8], [1280, 7, 0.7], [1750, 6, 0.85], [2600, 5, 0.8], [3700, 4, 0.7]]) mode(o, x, f * (0.96 + 0.08 * r()), t / 1000, a);
      hiss(o, r, 1500, 8000, 0.0002, 0.003, 0.5 + 0.9 * p); return o;
    },
    // сварная решётка: прутья звенят вразнобой и дребезжат ещё пару десятых секунды
    mesh(p, r) {
      const o = new Float32Array(SR * 0.55), x = new Float32Array(o.length); push(x, 0, 0.3 - 0.12 * p, 1); let t = 0; for (let i = 0; i < 9; i++) { t += 0.008 + 0.03 * r(); push(x, t, 0.16, (0.5 + 0.3 * r()) * Math.exp(-t / 0.07) * (r() < 0.5 ? -1 : 1)); }
      for (let i = 0; i < 26; i++) { const f = 620 * 9.5 ** ((i + r()) / 26); mode(o, x, f, (0.03 + 0.075 * r()) * Math.sqrt(1200 / Math.max(700, f)), (0.12 + 0.24 * r()) * Math.min(1, f / 1500)); }
      for (const [f, q, a] of [[150, 28, 0.5], [265, 24, 0.6], [410, 18, 0.5]]) mode(o, x, f * (0.95 + 0.1 * r()), q / 1000, a); hiss(o, r, 1800, 7000, 0.0005, 0.02, 0.5); return o;
    },
    // мяч вязнет в сетке
    net(p, r) { const o = new Float32Array(SR * 0.3), x = new Float32Array(o.length); push(x, 0, 4, 1); mode(o, x, 118, 0.022, 0.7); mode(o, x, 210, 0.016, 0.45); hiss(o, r, 250, 1900, 0.006, 0.042, 2.2); hiss(o, r, 1500, 5000, 0.012, 0.03, 0.8); return o; },
    // мяч задел верхнюю ленту с тросом
    cord(p, r) { const o = new Float32Array(SR * 0.3), x = new Float32Array(o.length); push(x, 0, 0.6, 1); for (const [f, t, a] of [[175, 34, 0.5], [350, 26, 0.6], [540, 14, 0.7], [1120, 7, 0.5]]) mode(o, x, f * (0.96 + 0.08 * r()), t / 1000, a); hiss(o, r, 500, 4200, 0.001, 0.012, 1.3); return o; },
    // струны нет, но шершавая ракетка слышно чиркает по войлоку при подрезке; skid — мяч скользит по песку
    brush(p, r) { const o = new Float32Array(SR * 0.09); hiss(o, r, 1700, 6500, 0.002, 0.012, 1); return o; },
    skid(p, r) { const o = new Float32Array(SR * 0.16); hiss(o, r, 1300, 5500, 0.003, 0.024, 1); return o; },
  };
  /* Готовый звук: начало и конец без щелчка, наибольшее отклонение равно 1. */
  function render(kind, p, seed) {
    const o = MAKE[kind](p, rnd(seed)), e = Math.round(SR * 0.012); let m = 0; for (let i = 0; i < e; i++) o[o.length - 1 - i] *= i / e; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < o.length; i++) o[i] /= m || 1; return o;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { render, SR, KINDS: Object.keys(MAKE) }; return; }

  /* ---------- Воспроизведение ---------- */
  const POW = [0.25, 0.6, 1], VARS = 4, LEVEL = { hit: 0.9, floor: 0.6, glass: 0.68, mesh: 0.42, net: 0.5, cord: 0.4, brush: 0.07, skid: 0.05 }, bank = {}, prev = {};
  let ctx = null, on = true, bus = null, room = null;
  const key = (k, l, i) => k + l + i, wave = (k, l, i) => bank[key(k, l, i)] = bank[key(k, l, i)] || render(k, POW[l], 1 + l * 97 + i * 1013 + k.charCodeAt(0) * 7);
  // запас вариантов готовится понемногу в свободное время, чтобы удар не задержал кадр
  const queue = []; for (const k in MAKE) for (let l = 0; l < 3; l++) for (let i = 0; i < VARS; i++) queue.push([k, l, i]);
  const idle = root.requestIdleCallback ? f => root.requestIdleCallback(f, { timeout: 3000 }) : f => setTimeout(f, 60);
  function fill() { const q = queue.shift(); if (!q) return; wave(...q); idle(fill); } setTimeout(() => idle(fill), 600);

  // Отзвук корта: плавно затухающий рассеянный хвост, верх гаснет раньше низа. Отдельных отражений нет: они звучали как металлические щелчки.
  function court() {
    const R = ctx.sampleRate, n = Math.floor(R * 0.7), b = ctx.createBuffer(2, n, R), r = rnd(5);
    for (let c = 0; c < 2; c++) { const a = b.getChannelData(c); let l = 0, h = 0, e = 0; for (let i = 0; i < n; i++) { const t = i / R, k = 0.1 + 0.42 * Math.exp(-t / 0.09); l += ((r() * 2 - 1) - l) * k; h += (l - h) * 0.02; a[i] = (l - h) * (1 - Math.exp(-Math.max(0, t - 0.006) / 0.012)) * Math.exp(-t / 0.12) * Math.min(1, (n - i) / 2000); e += a[i] * a[i]; } const g = 0.5 / Math.sqrt(e); for (let i = 0; i < n; i++) a[i] *= g; }
    return b;
  }
  // Записи подключаются отдельно, чтобы не задерживать первый показ страницы. Обычный <script>: работает и без сервера.
  const real = {};
  function decode() { const S = root.SAMPLES; if (!ctx || !S) return; const L = []; for (const k in S) if (!real[k]) S[k].forEach((s, i) => L.push([k, i, s])); const part = {}; const step = () => { const q = L.shift(); if (!q) return; const s = atob(q[2]), n = s.length >> 1, b = ctx.createBuffer(1, n, SR), a = b.getChannelData(0); for (let i = 0; i < n; i++) { const v = s.charCodeAt(2 * i) | s.charCodeAt(2 * i + 1) << 8; a[i] = (v > 32767 ? v - 65536 : v) / 32000; } (part[q[0]] = part[q[0]] || []).push(b); if (part[q[0]].length === S[q[0]].length) real[q[0]] = part[q[0]]; if (L.length) (L.length % 3 ? step : () => setTimeout(step, 0))(); }; step(); }
  function load() { if (root.SAMPLES || load.on) return; load.on = true; const s = document.createElement('script'); s.src = (root.SAMPLES_AT || '') + 'js/samples.js'; s.onload = decode; document.head.append(s); } setTimeout(() => idle(load), 300);
  function boot() {
    try {
      if (!ctx) {
        ctx = new (root.AudioContext || root.webkitAudioContext)({ latencyHint: 'interactive' }); bus = ctx.createGain(); bus.gain.value = 0.9;
        const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.001; lim.release.value = 0.08; bus.connect(lim).connect(ctx.destination);
        room = ctx.createConvolver(); room.normalize = false; room.buffer = court(); room.connect(bus); load(); decode();
      }
      if (ctx.state !== 'running') { const q = ctx.resume(); if (q && q.catch) q.catch(() => {}); }   // в Safari бывает ещё «interrupted»
    } catch (e) { ctx = null; }
  }
  const bufs = {};
  function one(kind, p, g, dist, pan, take) {
    const l = p < 0.42 ? 0 : p < 0.8 ? 1 : 2, R = real[kind], N = R ? R.length : VARS; let i = Math.floor(Math.random() * N); if (i === prev[kind]) i = (i + 1) % N; if (take >= 0) i = take % N; prev[kind] = i;
    const id = key(kind, l, i); let b = R ? R[i] : bufs[id]; if (!b) { const w = wave(kind, l, i); b = bufs[id] = ctx.createBuffer(1, w.length, SR); b.getChannelData(0).set(w); }
    const s = ctx.createBufferSource(), air = ctx.createBiquadFilter(), v = ctx.createGain(), wet = ctx.createGain(), side = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    s.buffer = b; s.playbackRate.value = 0.965 + 0.07 * Math.random(); air.type = 'lowpass'; air.Q.value = 0.5; air.frequency.value = (R ? 4500 + 12500 * Math.min(1, p) : 17000) / (1 + dist * 0.07);      // вдали и при слабом ударе верх глуше
    v.gain.value = g * LEVEL[kind] / (1 + dist * 0.11); wet.gain.value = 0.3 + Math.min(0.5, dist * 0.035); s.connect(air).connect(v); if (side) { side.pan.value = cl(pan, -0.8, 0.8); v.connect(side).connect(bus); } else v.connect(bus); v.connect(wet).connect(room);
    s.start(ctx.currentTime + dist / 343);
  }
  function good() { for (const [f, t, d] of [[620, 0, 0.12], [930, 0.09, 0.2]]) { const o = ctx.createOscillator(), v = ctx.createGain(), a = ctx.currentTime + t; o.frequency.value = f; v.gain.setValueAtTime(0, a); v.gain.linearRampToValueAtTime(0.045, a + 0.015); v.gain.exponentialRampToValueAtTime(0.0005, a + d); o.connect(v).connect(bus); o.start(a); o.stop(a + d); } }
  /* о: {dist — метры до слушателя, pan −1…1, force — перемена скорости мяча, м/с, rub — трение 0…1, take — номер записи, только для tools/listen.html} */
  const FULL = { hit: 34, floor: 15, glass: 22, mesh: 20, net: 18, cord: 12 };
  function play(n, o) {
    if (!on || !ctx) return; try { if (n === 'good') return good(); if (!MAKE[n]) return; const { dist = 0, pan = 0, force = FULL[n] * 0.6, rub = 0, take } = o || {}, p = cl(force / FULL[n], 0.1, 1.1); one(n, p, 0.25 + 0.75 * p, dist, pan, take); if (rub > 0.12 && (n === 'hit' || n === 'floor')) one(n === 'hit' ? 'brush' : 'skid', 0.6, Math.min(1, rub), dist, pan); } catch (e) { /* звук необязателен */ }
  }
  root.Sound = { boot, set(v) { on = v; }, play, ready: () => Object.keys(real) };
})(typeof self !== 'undefined' ? self : globalThis);
