/* Звук в пространстве: где касание относительно головы, как расстояние меняет громкость и тон, кто заслоняет.
   Метр сцены равен метру звука. Оси те же, что у сцены и у Web Audio: x вправо, y вверх, взгляд вдоль −z. Описание: docs/audio.md */
(function (root) {
  'use strict';
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), SPEED = 343, NEAR = 1.2;
  /* В чистом поле звук теряет 6 дБ на каждое удвоение пути. На корте часть возвращают стёкла, поэтому здесь 3 дБ: соперник заметно тише, но слышен.
     Ближе NEAR метров, на длине руки с ракеткой, громкость не растёт. */
  const loud = d => Math.sqrt(NEAR / Math.max(NEAR, d));
  // Воздух съедает верх слабо: на 14 м это доли децибела на 4 кГц. Чуть больше настоящего, чтобы даль читалась на слух.
  const air = d => 18000 / (1 + d * 0.045);
  // Рассеянный отзвук почти одинаков во всём корте, поэтому вдали его доля больше
  const wet = d => Math.min(1, 0.3 / loud(d) ** 1.1);

  // Голова: место и повёрнутые оси. m — матрица камеры из three.js, p — где голова.
  const head = (m, p) => ({ x: p.x, y: p.y, z: p.z, fx: -m[8], fy: -m[9], fz: -m[10], ux: m[4], uy: m[5], uz: m[6] });
  const FRONT = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, ux: 0, uy: 1, uz: 0 };
  // Направление на точку: turn — вправо, up — вверх, радианы; back — насколько сзади, 0…1
  function aim(h, p) {
    const x = p.x - h.x, y = p.y - h.y, z = p.z - h.z, d = Math.hypot(x, y, z) || 1e-6, f = (x * h.fx + y * h.fy + z * h.fz) / d, u = (x * h.ux + y * h.uy + z * h.uz) / d, r = (x * (h.fy * h.uz - h.fz * h.uy) + y * (h.fz * h.ux - h.fx * h.uz) + z * (h.fx * h.uy - h.fy * h.ux)) / d;
    return { d, turn: Math.atan2(r, f), up: Math.asin(cl(u, -1, 1)), back: cl(-f) };
  }
  /* Подсказки для наушников. Таблица HRTF снята со средней головы, а уши у всех свои: владелец путал перед и зад и соседние направления (docs/audio.md).
     Поэтому то, что слышно и в жизни, чуть усилено: дальнее ухо тише, звук сзади глуше, спереди яснее. → {left, right — громкость ушей, high — верх, дБ} */
  function cues(to) {
    const side = Math.sin(to.turn) * Math.cos(to.up), rear = (1 - Math.cos(to.turn) * Math.cos(to.up)) / 2, far = 10 ** (-5 * Math.abs(side) / 20), near = 10 ** (1.2 * Math.abs(side) / 20);
    return { left: side > 0 ? far : near, right: side > 0 ? near : far, high: 7 - 14 * rear };
  }
  // Точка в стороне от головы: turn — вправо, радианы. Для примеров в настройках.
  const beside = (h, d, turn) => { const c = Math.cos(turn), s = Math.sin(turn), rx = h.fy * h.uz - h.fz * h.uy, ry = h.fz * h.ux - h.fx * h.uz, rz = h.fx * h.uy - h.fy * h.ux; return { x: h.x + d * (h.fx * c + rx * s), y: h.y + d * (h.fy * c + ry * s), z: h.z + d * (h.fz * c + rz * s) }; };

  /* Тень от людей: 0 — путь свободен, 1 — тело ровно на пути. Тело — столб высотой 1,8 м; звук легко огибает его, поэтому тень мягкая.
     Тот, кто бьёт, не заслоняет: он за ударом, а не перед ним. */
  function shade(p, h, bodies) {
    const dx = h.x - p.x, dz = h.z - p.z, l = dx * dx + dz * dz; let s = 0; if (l < 1) return 0;
    for (const b of bodies) { const k = ((b.x - p.x) * dx + (b.z - p.z) * dz) / l, way = Math.sqrt(l); if (k * way < 0.9 || (1 - k) * way < 0.5 || p.y + (h.y - p.y) * k > 1.8) continue; s = Math.max(s, 1 - cl((Math.hypot(p.x + dx * k - b.x, p.z + dz * k - b.z) - 0.15) / 0.25)); }
    return s;
  }

  const api = { SPEED, NEAR, FRONT, loud, air, wet, head, aim, cues, beside, shade };
  root.SoundSpace = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
