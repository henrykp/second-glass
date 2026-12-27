/* Difficulty levels. A level is a pair: what the user sees about the ball (aid) and how the time runs (mode).
   This file has no DOM, so the tests can read it. */
(function (root) {
  'use strict';
  const AIDS = {
    path: { name: 'Траектория', text: 'Видны весь полёт мяча, скорость и вращение.' },
    dir: { name: 'Направление', text: 'Стрелка показывает направление мяча, рядом скорость и вращение.' },
    none: { name: 'Без подсказок', text: 'Подсказок нет, читай мяч сам.' },
  };
  const MODES = {
    pause: { name: 'С паузой', rate: 0.75, text: 'Мяч ждёт твоего решения.' },
    slow: { name: 'Замедленно', rate: 0.4, text: 'Мяч летит медленно, но не ждёт.' },
    real: { name: 'Вживую', rate: 1, text: 'Мяч летит с настоящей скоростью.' },
  };
  const LEVELS = {
    easy: { name: 'Лёгкий', aid: 'path', mode: 'pause' },
    medium: { name: 'Средний', aid: 'dir', mode: 'pause' },
    hard: { name: 'Тяжёлый', aid: 'none', mode: 'pause' },
    extra: { name: 'Очень тяжёлый', aid: 'none', mode: 'slow' },
    real: { name: 'Реалистичный', aid: 'none', mode: 'real' },
    own: { name: 'Свой' },
  };
  const ORDER = Object.keys(LEVELS), FIRST = 'easy', A = Object.keys(AIDS), M = Object.keys(MODES);

  // What the user selected, as { aid, mode }.
  const of = (level, own) => level === 'own' ? { aid: own.aid, mode: own.mode } : { aid: LEVELS[level].aid, mode: LEVELS[level].mode };
  // The ready level with this pair, or 'own' if there is none.
  const find = p => ORDER.find(k => k !== 'own' && LEVELS[k].aid === p.aid && LEVELS[k].mode === p.mode) || 'own';
  // A change during a set makes the set as easy as its easiest moment.
  const easier = (a, b) => ({ aid: A[Math.min(A.indexOf(a.aid), A.indexOf(b.aid))], mode: M[Math.min(M.indexOf(a.mode), M.indexOf(b.mode))] });
  // The ending of the key of a set in the storage. Sets from before the five levels have '' (hard) and ':easy'.
  const tag = p => { const k = find(p); return k === 'hard' ? '' : ':' + (k === 'own' ? p.aid + '-' + p.mode : k); };
  const next = k => { const i = ORDER.indexOf(k); return k === 'own' || k === 'real' ? null : ORDER[i + 1]; };

  /* Reads the saved settings. Before the five levels there were two of them, and the tempo was separate:
     a pair that is not a level now becomes the user's own level, so nothing changes for this user. */
  function read(o) {
    o = o || {}; const good = o.own && AIDS[o.own.aid] && MODES[o.own.mode]; if (good && LEVELS[o.level]) return { level: o.level, own: { aid: o.own.aid, mode: o.own.mode } };
    const old = { aid: o.level === 'hard' ? 'none' : 'path', mode: MODES[o.mode] ? o.mode : 'pause' }, level = find(old); return { level, own: level === 'own' ? old : { aid: 'dir', mode: 'slow' } };
  }
  const api = { AIDS, MODES, LEVELS, ORDER, FIRST, of, find, easier, tag, next, read };
  root.Levels = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
