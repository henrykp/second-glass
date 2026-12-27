/* Живое тело для вида от первого лица: голова подаётся за разгоном, чуть наклоняется на повороте и дышит, ракетка отстаёт от взгляда.
   Всё мало и сглажено: больше семи сантиметров и одного градуса голова не уходит. Если в системе выбрано «меньше движения», ничего этого нет. */
(function (root) {
  'use strict';
  const MAX = { lean: 0.07, roll: 0.018, lag: 0.06, step: 0.03 }, K = { lean: 0.009, roll: 0.0024, lag: 0.035, step: 0.16 };
  const cap = (v, m) => Math.max(-m, Math.min(m, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  class Head {
    constructor() { this.k = 1; this.reset(); }
    reset() { this.x = this.y = this.z = this.roll = this.lx = this.ly = this.step = 0; this.yaw = null; this.pitch = 0; }
    /* dt — время кадра, m — движение игрока { ax, az, v, lift } (lift — разница высоты стоп), yaw и pitch — взгляд, t — время розыгрыша.
       Возвращает себя: x, y, z — сдвиг головы в мире, roll — наклон, lx, ly — отставание ракетки, step — покачивание от шага. */
    move(dt, m, yaw, pitch, t) {
      if (!this.k) { this.reset(); return this; } if (this.yaw === null) { this.yaw = yaw; this.pitch = pitch; }
      const s = Math.max(dt, 1e-3), slow = 1 - Math.exp(-dt * 6), fast = 1 - Math.exp(-dt * 11), a = Math.hypot(m.ax, m.az), l = a > 0 ? Math.min(MAX.lean, a * K.lean) / a : 0, side = -m.ax * Math.cos(yaw) + m.az * Math.sin(yaw);
      this.x += (m.ax * l - this.x) * slow; this.z += (m.az * l - this.z) * slow; this.roll += (cap(-side * K.roll, MAX.roll) - this.roll) * slow;
      this.y = 0.004 * Math.sin(t * 1.7) * Math.max(0, 1 - m.v);      // дыхание слышно телу, только пока стоишь
      this.lx += (cap(wrap(yaw - this.yaw) / s * K.lag, MAX.lag) - this.lx) * fast; this.ly += (cap(-(pitch - this.pitch) / s * K.lag, MAX.lag) - this.ly) * fast; this.step += (cap(m.lift * K.step, MAX.step) - this.step) * fast; this.yaw = yaw; this.pitch = pitch; return this;
    }
  }

  /* Свободная рука в ударе. Показывает на мяч перед форхендом и ударом над головой, держит ракетку под головой в бэкхенде и отпускает её перед ударом.
     u — время от удара, kind — 'fh' | 'bh' | 'over', s — сторона свободной руки (−1 слева), to — направление на мяч в осях взгляда (вправо, вверх, вперёд).
     Возвращает { r, u, f } — место ладони в осях взгляда и near — насколько она держит ракетку. */
  const REST = { r: 0.44, u: -1.1, f: 0.3, near: 0 }, KEYS = {
    fh: [[-0.62, REST], [-0.38, { r: 0.1, u: -0.33, f: 0.6, near: 0 }], [-0.12, { r: 0.16, u: -0.36, f: 0.56, near: 0 }], [0.06, { r: 0.36, u: -0.56, f: 0.36, near: 0 }], [0.32, { r: 0.4, u: -0.85, f: 0.3, near: 0 }], [0.8, REST]],
    bh: [[-0.62, REST], [-0.4, { r: 0.42, u: -0.42, f: 0.44, near: 1 }], [-0.2, { r: 0.46, u: -0.44, f: 0.42, near: 1 }], [-0.05, { r: 0.6, u: -0.5, f: 0.34, near: 0 }], [0.16, { r: 0.78, u: -0.5, f: 0.12, near: 0 }], [0.8, REST]],
    over: [[-0.62, REST], [-0.38, { point: 1, near: 0 }], [-0.14, { point: 1, near: 0 }], [0.04, { r: 0.32, u: -0.5, f: 0.36, near: 0 }], [0.8, REST]],
  };
  const SHOULDER = { r: 0.24, u: -0.42, f: 0.04 }, soft = k => k * k * (3 - 2 * k);
  function free(u, kind, s, to) {
    const L = KEYS[kind], at = k => { if (!k.point) return { r: k.r * s, u: k.u, f: k.f, near: k.near }; const l = 0.56 / Math.max(1e-3, Math.hypot(to.r, to.u, to.f)); return { r: SHOULDER.r * s + to.r * l + 0.1 * s, u: SHOULDER.u + 0.12 + to.u * l - 0.05, f: Math.max(0.2, SHOULDER.f + to.f * l), near: 0 }; };      // чуть в стороне: мяч за ладонью не прячется
    if (u <= L[0][0] || u >= L[L.length - 1][0]) return at(REST); let i = 0; while (L[i + 1][0] < u) i++; const a = at(L[i][1]), b = at(L[i + 1][1]), k = soft((u - L[i][0]) / (L[i + 1][0] - L[i][0])), o = {}; for (const c in a) o[c] = a[c] + (b[c] - a[c]) * k; return o;
  }
  root.Head = { Head, free, MAX, SHOULDER, REST }; if (typeof module !== 'undefined') module.exports = root.Head;
})(typeof self !== 'undefined' ? self : globalThis);
