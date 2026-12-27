/* Звуки движения: шаги, скольжение, мяч у головы и дыхание. Здесь только расчёт: что, когда, где и с какой силой. Описание: docs/audio.md
   Шаги не по таймеру: Motion записывает каждую постановку стопы, с местом, высотой и скоростью. Выдох на ударе берёт скорость ракетки из перемены скорости мяча, дыхание — из пройденного игроком пути. */
(function (root) {
  'use strict';
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), db = v => 10 ** (v / 20), len = v => Math.hypot(v[0], v[1], v[2]);
  const E = root.SoundEvents || (typeof require !== 'undefined' ? require('./sound-events.js') : null);
  const rnd = n => { n = n + 0x6d2b79f5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // У каждого игрока свой вес и голос: чуть ниже или выше
  const BODY = { me: { n: 1, foot: 1, voice: 1 }, pa: { n: 2, foot: 1.05, voice: 1.07 }, o1: { n: 3, foot: 0.95, voice: 0.93 }, o2: { n: 4, foot: 1.02, voice: 1.12 } };
  // Запись свиста самая громкая на 0,13 с от начала, а игра её замедляет: значит, начинать надо раньше на столько
  const PASS = 0.55, PEAK = 0.13;

  // Стопы одного игрока. steps — из Motion.bake: {t, j — нога, x, z, up — с какой скоростью опускалась, v — скорость тела, brake — торможение, turn — поворот стопы, as — какой это шаг}
  function feet(steps, who, seed) { return steps.map((s, i) => ({ ...s, kind: 'step', id: `${who}:s${s.j}:${Math.round(s.t * 60)}`, foot: who + s.j, who, y: 0.03, nth: i, seed: seed ^ BODY[who].n * 7919 })); }

  /* Выдохи на сильных ударах. Самих взмахов не слышно: так на корте, по словам владельца. Скорость ракетки вдоль удара: она разогнала мяч от v0 до v1, а мягкость ракетки уже известна (RACKET_E). */
  const racket = e => { const d = [e.v1[0] - e.v0[0], e.v1[1] - e.v0[1], e.v1[2] - e.v0[2]], l = len(d) || 1, k = E.RACKET_E, dot = v => (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l; return Math.max(0, (dot(e.v1) + k * dot(e.v0)) / (1 + k)); }, swingSpeed = e => Math.hypot(racket(e), e.slip || 0);      // вращение даёт движение ракетки вбок: оно не меньше скорости поверхности мяча
  function strokes(ball) {
    const L = []; for (const e of ball) {
      if (e.kind !== 'hit' || !e.v0) continue; const speed = swingSpeed(e), b = BODY[e.who], one = { t: e.t, x: e.x, y: e.y, z: e.z, who: e.who, speed, nth: e.nth, seed: e.seed ^ b.n * 104729 };
      // выдыхают на сильных ударах, и то не каждый раз
      if (speed > 10 && rnd(one.seed + e.nth * 31) < 0.35 + (speed - 10) * 0.05) L.push({ ...one, id: e.id + ':breath', kind: 'pantOut', y: 1.6, at: 'mouth', effort: cl((speed - 9) / 7), lead: 0.05 });
    } return L;
  }

  /* Мяч пролетел у самой головы: ближе NEAR метров и быстрее 12 м/с. В других случаях полёт не слышен, как и в жизни.
     ball(t), head(t) → {x, y, z}; hits — моменты ударов: рядом с ними мяч близко, потому что его бьют. */
  const NEAR = 1.6;
  function passes(ball, head, t0, t1, hits, seed) {
    const L = [], h = 1 / 90; let a = null, b = null; for (let t = t0; t <= t1; t += h) {
      const p = ball(t), q = head(t); if (!p || !q) { a = b = null; continue; } const c = { t, p, d: Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) };
      if (a && b && b.d < NEAR && b.d <= a.d && b.d < c.d && !hits.some(x => Math.abs(x - b.t) < 0.16)) { const speed = Math.hypot(c.p.x - a.p.x, c.p.y - a.p.y, c.p.z - a.p.z) / (c.t - a.t); if (speed > 12) L.push({ id: 'pass:' + Math.round(b.t * 30), kind: 'pass', t: b.t, x: b.p.x, y: b.p.y, z: b.p.z, speed, miss: b.d, nth: L.length, seed, lead: PEAK / PASS }); }
      a = b; b = c;
    } return L;
  }

  /* Дыхание твоего игрока. Усилие x растёт за 4 с бега и уходит за 14 с отдыха; от него зависят частота и громкость. К удару дыхание задерживается.
     speed(t) — скорость, м/с; base — усталость к началу розыгрыша, 0…1 */
  function breath(speed, t0, t1, hits, base, seed) {
    const L = [], h = 0.05; let x = base, next = t0 + 0.4, out = true, n = 0; for (let t = t0; t < t1; t += h) {
      const p = cl(speed(t) / 4.5) ** 1.5; x += (p - x) * h / (p > x ? 4 : 14); if (t < next) continue; const b = hits.find(q => t > q - 0.4 && t < q + 0.2); if (b !== undefined) { next = b + 0.22; out = true; continue; }
      const fast = x > 0.42; L.push({ id: 'me:b' + n, kind: fast ? out ? 'pantOut' : 'pantIn' : out ? 'exhale' : 'inhale', t, x: 0, y: 0, z: 0, at: 'mouth', who: 'me', calm: true, effort: x, nth: n >> 1, seed: seed + (out ? 1 : 2) }); n++; next = t + (fast ? 0.62 - 0.22 * x : 1.75 - 1.2 * x) * (0.92 + 0.16 * rnd(seed + n)); out = !out;
    } return L;
  }

  /* Как звучит. Поля те же, что у SoundImpact.shape: gain, low, body, at, high, rate, tau, more */
  function shape(e) {
    const m = { gain: 1, hard: 0.5, low: 0, body: 0, at: 900, high: 0, tau: 0, rate: 1, more: [] }, B = BODY[e.who] || BODY.me;
    if (e.kind === 'step') {               // сила: стопа опускается вместе с телом; разножка — сразу весь вес
      const f = cl((e.up || 0) * 0.22 + (e.v || 0) * 0.09 + (e.as === 'split' ? 0.3 : e.as === 'plant' ? 0.22 : 0)), drag = cl(((e.brake || 0) - 5) / 9) * cl((e.v || 0) / 2) + cl((e.turn || 0) / 1.6) * 0.35 + (e.as === 'pivot' ? 0.5 : 0);
      m.gain = e.as === 'pivot' ? 0.12 : db(-15 + 15 * f); m.hard = f; m.low = -4 + 8 * f; m.high = -4 + 5 * f; m.rate = B.foot * (1.06 - 0.1 * f); if (drag > 0.12) m.more = [['scuff', Math.min(1, drag)]];
    } else if (e.kind === 'pass') { m.gain = cl(e.speed / 32) ** 2 * cl((NEAR + 0.4 - e.miss) / NEAR); m.high = -5; m.rate = PASS; }
    else if (e.calm) { m.gain = 0.22 + 0.6 * e.effort; m.high = -6 + 4 * e.effort; m.rate = B.voice; } else { m.gain = 0.5 + 0.9 * (e.effort || 0); m.low = 2; m.rate = B.voice * 0.95; }
    return m;
  }
  // Стопы одной ноги чаще, чем раз в 0,12 с, не бывает: так после смены плана шаг не прозвучит дважды.
  class Gate { constructor() { this.last = {}; } pass(e) { if (!e.foot) return true; const d = e.t - (this.last[e.foot] === undefined ? -99 : this.last[e.foot]); if (d > 1e-6 && d < 0.12) return false; this.last[e.foot] = e.t; return true; } }

  const KINDS = { step: 1, scuff: 1, pass: 1, inhale: 1, exhale: 1, pantIn: 1, pantOut: 1 };
  const api = { feet, strokes, passes, breath, shape, racket, Gate, KINDS, BODY };
  root.SoundMove = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
