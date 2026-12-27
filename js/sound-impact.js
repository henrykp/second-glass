/* Как звучит касание: из скорости, вращения, места и чистоты удара получаются громкость, тон и затухание.
   Название удара здесь не участвует: сильный смэш и мягкий воллей различаются потому, что у них разная физика. Описание: docs/audio.md */
(function (root) {
  'use strict';
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, u) => a + (b - a) * u;
  // Скорость встречи по нормали, м/с: при full звук самый громкий. pow — насколько круто растёт громкость.
  const FULL = { hit: 24, floor: 11, glass: 13, mesh: 13, net: 17, cord: 4 }, POW = { hit: 1.15, floor: 1, glass: 1, mesh: 0.9, net: 0.9, cord: 0.8 };
  const PANEL = 2, HALF = 5, LONG = 10;      // стёкла и секции решётки по 2 м; корт 10 × 20 м

  // Расстояние до ближайшей стойки и до ближайшего края по высоте, м
  function place(e) {
    const side = Math.abs(Math.abs(e.x) - HALF) < 0.2, u = side ? LONG - Math.abs(e.z) : e.x + HALF, d = Math.abs(u - Math.round(u / PANEL) * PANEL), tops = side && u > PANEL ? [2, 3] : [3, 4];
    return { post: d, frame: Math.min(...tops.map(h => Math.abs(e.y - h))), corner: side ? u : Math.min(u, 2 * HALF - u) };
  }

  /* o: {kind, vn — скорость по нормали, vt — вдоль поверхности, slip — перемена вращения на поверхности мяча, м/с, q — чистота удара 0…1, x, y, z}
     → {gain, hard — сила 0…1 для выбора записи, low, body, high — поправки тона, дБ, at — частота тела, Гц, tau — затухание, с, rate, more — добавочные слои [[вид, громкость]]} */
  function shape(o) {
    const k = o.kind, u = cl(o.vn / FULL[k], 0, 1.15), hard = cl((u - 0.25) / 0.75), r = { gain: Math.max(0.012, u ** POW[k]), hard, low: 0, body: 0, at: 900, high: mix(-9, 2.5, hard), tau: 0, rate: 1, more: [] };
    if (k === 'hit') {
      // короткое сильное касание звонче и плотнее; мимо центра глуше, ниже и грязнее: играет край, а не центр
      const miss = o.q === undefined ? 0 : cl((0.7 - o.q) / 0.6); r.miss = miss; r.low = mix(-1.5, 2, hard) + miss; r.at = mix(950, 560, miss); r.body = mix(1, 5, miss); r.high -= 5 * miss; r.rate = 1 - 0.035 * miss; r.gain *= 1 - 0.2 * miss; r.tau = mix(0.03, 0.075, hard) * (1 - 0.35 * miss);
      if (o.slip > 1.5) r.more.push(['brush', cl(o.slip / 9) ** 1.2 * mix(0.6, 1, hard)]);      // подрезка и топспин слышно чиркают
    } else if (k === 'floor') {
      const graze = cl(o.vt / Math.max(1, o.vn) / 5); r.low = mix(0, 2, hard) - 3 * graze; r.at = 320; r.body = 1.5; r.high = mix(-10, 0, hard) + 2 * graze; r.tau = mix(0.025, 0.05, hard);
      const skid = cl(o.vt / 24) * mix(0.35, 1, graze); if (skid > 0.08) r.more.push(['skid', skid]);
    } else if (k === 'glass') {
      // в середине лист гудит дольше и ниже, у стойки он зажат: звук короче и суше, чуть отзывается крепление
      const p = place(o), hold = 1 - cl(Math.min(p.post, 3 - o.y) / 0.45); r.low = mix(2.5, -4, hold) + hard; r.at = 420; r.body = mix(2, -1, hold); r.tau = mix(0.05, 0.12, hard) * mix(1, 0.5, hold); r.rate = 1 + 0.03 * hold; if (hold > 0.3 && hard > 0.25) r.more.push(['mesh', 0.12 * hold * hard]);
    } else if (k === 'mesh') {
      // стойка и рама глуше и тяжелее самой сетки
      const p = place(o), solid = 1 - cl((Math.min(p.post, p.frame) - 0.03) / 0.12); r.low = 5 * solid; r.at = mix(1400, 420, solid); r.body = mix(1, 5, solid); r.high -= 4 * solid; r.tau = mix(0.05, 0.16, hard) * mix(1, 0.6, solid); r.rate = 1 - 0.06 * solid;
    } else if (k === 'net') { r.high = mix(-8, -1, hard); r.at = 250; r.body = 1.5; }
    return r;
  }

  const api = { shape, place, FULL };
  root.SoundImpact = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
