/* Ear training: the picture is hidden, and the user must find the answer from the sound. The questions use the same contacts and the same physics as a rally: there are no hints here that the court does not have.
   EarsCore has the questions without an interface, Ears is the screen. Description: docs/audio.md */
(function (root) {
  'use strict';
  const node = typeof require !== 'undefined' && typeof document === 'undefined', D = root.Drills || (node ? require('./drills.js') : null), P = root.Physics || (node ? require('./physics.js') : null), E = root.SoundEvents || (node ? require('./sound-events.js') : null);
  const rng = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const EYE = 1.64, SIZE = 8, me = side => ({ x: side === 'left' ? -1.9 : 1.9, y: EYE, z: 6.8 });

  /* Each exercise: make(r, k, my) → {ev: contacts, rest: what sounds after the answer, tr: flight for the diagram, src: where the sound was}, k is the number of the correct answer.
     The correct answers are shuffled evenly in advance, so nobody can guess from their frequency. */
  const hit = (r, x, z, vn, q, who) => ({ kind: 'hit', x, y: 0.9 + 0.4 * r(), z, vn: vn * (0.95 + 0.1 * r()), vt: 0, slip: 0.6, q, who });
  const LIST = {
    surface: { name: 'Пол, стекло или решётка', ask: 'Чего коснулся мяч?', opts: ['Пол', 'Стекло', 'Решётка'], why: ['Пол глухой и короткий: трава гасит звук.', 'Стекло звучит ниже и дольше: дрожит большая панель.', 'Решётка дребезжит, в ней больше верхних звуков.'],
      make(r, k, my) { const s = r() < 0.5 ? -1 : 1, v = 7 + 4 * r(); return { ev: [k === 0 ? { kind: 'floor', x: my.x * r(), y: 0.03, z: 4.5 + 4 * r(), vn: v * 0.8, vt: 8, slip: 1 } : k === 1 ? r() < 0.6 ? { kind: 'glass', x: -4 + 8 * r(), y: 0.6 + 1.3 * r(), z: 9.97, vn: v, vt: 3, slip: 1 } : { kind: 'glass', x: s * 4.97, y: 0.6 + 1.3 * r(), z: 6.8 + 2.4 * r(), vn: v, vt: 4, slip: 1 } : { kind: 'mesh', x: s * 4.97, y: 0.7 + 1.2 * r(), z: 3 + 2.6 * r(), vn: v, vt: 4, slip: 1 }] }; } },
    force: { name: 'Сила удара', ask: 'Как сильно ударил соперник?', opts: ['Слабо', 'Средне', 'Сильно'], why: ['Слабый удар тихий и глухой, без щелчка.', 'Средний удар ровный: щелчок уже слышен, но не резкий.', 'Сильный удар громче и звонче: слышен резкий щелчок.'],
      make(r, k) { return { ev: [hit(r, -3.4 + 6.8 * r(), -7.5 + 1.5 * r(), [7.5, 13.5, 23][k], 1, 'o1')] }; } },
    dir: { name: 'Откуда звук', ask: 'Где отскочил мяч?', opts: ['Спереди слева', 'Спереди справа', 'Сзади слева', 'Сзади справа'], phones: true, why: ['Ближнее ухо слышит громче, а звук спереди яснее.', 'Ближнее ухо слышит громче, а звук спереди яснее.', 'Звук сзади глуше: его заслоняет голова и ушная раковина.', 'Звук сзади глуше: его заслоняет голова и ушная раковина.'],
      make(r, k, my) { const d = 2.1 + 0.6 * r(), s = k % 2 ? 1 : -1; return { ev: [{ kind: 'floor', x: my.x + s * d, y: 0.03, z: my.z + (k < 2 ? -1 : 1) * (d - 0.1), vn: 6 + 2 * r(), vt: 7, slip: 1 }] }; } },
    foe: { name: 'Где соперник', ask: 'Откуда ударил соперник?', opts: ['Слева', 'По центру', 'Справа'], why: ['Левое ухо слышит удар раньше и громче.', 'Оба уха слышат удар одинаково.', 'Правое ухо слышит удар раньше и громче.'],
      // you are in the middle of the court, the opponent is near the net: 20° between the answers. Nobody can honestly tell from one hit whether they are near or far: the difference is only 2.5 dB.
      make(r, k) { const x = (k - 1) * (3.6 + 0.6 * r()) + (k === 1 ? 0.6 * (r() - 0.5) : 0), z = -2 - 1.6 * r(); return { home: { x: 0, y: EYE, z: 6.8 }, ev: [0, 1].map(i => ({ ...hit(r, x, z, 13.5, 1, 'o1'), t: i * 1.1 })) }; } },
    clean: { name: 'Чистый удар', ask: 'Ты попал центром ракетки?', opts: ['Да, центром', 'Нет, мимо центра'], why: ['Чистый удар звонкий и собранный.', 'Удар мимо центра глухой: ракетка проворачивается и гасит звук.'],
      make(r, k, my) { return { ev: [hit(r, my.x + (r() < 0.5 ? -0.7 : 0.7), my.z - 0.5, 14, k ? 0.06 + 0.1 * r() : 0.96, 'me')] }; } },
    next: { name: 'Что будет дальше', ask: 'Дойдёт ли мяч до стекла?', opts: ['Да, коснётся стекла', 'Нет, сначала упадёт ещё раз'], why: ['Сильный удар и отскок рядом с тобой: мяч летит дальше, до стекла.', 'Мягкий удар и отскок далеко впереди: мяч не долетит.'],
      make(r, k, my) {
        for (let i = 0; i < 400; i++) {
          let q; try { q = D.makeRally('serve', { seed: Math.floor(r() * 2 ** 31), side: my.x < 0 ? 'left' : 'right', hand: 'right', variant: 'mix' }); } catch (e) { continue; } const L = q.tr.events, b = L[1]; if (!b || L[0].surf !== 'floor' || (b.surf === 'glass' ? 0 : b.surf === 'floor' ? 1 : 2) !== k) continue;
          return { ev: [{ kind: 'hit', ...q.from, t: 0, vn: Math.hypot(q.v.x, q.v.y, q.v.z) / (1 + E.RACKET_E), vt: 0, slip: 1, q: 1, who: 'o1' }, E.touch(L[0])], rest: [E.touch(b)], tr: q.tr, end: b.t, home: { x: q.home.x, y: EYE, z: q.home.z } };
        } return null;
      } },
  };
  const ORDER = ['surface', 'force', 'dir', 'foe', 'clean', 'next'];

  // A series: SIZE questions, an equal share of each correct answer, and no more than two equal answers in a row
  function series(id, seed, side) {
    const T = LIST[id], n = T.opts.length, r = rng(seed); let A; do { A = Array.from({ length: SIZE }, (_, i) => [r(), i % n]).sort((a, b) => a[0] - b[0]).map(q => q[1]); } while (A.some((v, i) => i > 1 && v === A[i - 1] && v === A[i - 2]));
    return A.map((a, i) => { const my = me(side), q = T.make(r, a, my), at = q.home || my; const put = L => (L || []).map((e, j) => ({ t: 0, ...e, seed: seed + i * 101, nth: i * 3 + j, id: `ear:${i}:${e.kind}${j}` })); return { a, me: at, ev: put(q.ev), rest: put(q.rest).map(e => ({ ...e, id: e.id + 'r' })), tr: q.tr, end: q.end }; });
  }
  root.EarsCore = { LIST, ORDER, SIZE, series, me };
  if (typeof module !== 'undefined' && module.exports) { module.exports = root.EarsCore; return; }

  /* ---------- Screen ---------- */
  root.Ears = function (app) {
    const $ = id => document.getElementById(id), I = root.Icons, put = (id, h) => I.html($(id), h), best = () => app.cfg.ears = app.cfg.ears || {}; let id = null, Q = [], i = 0, picked = null, marks = [], raf = 0, on = false, waiting = 0;
    const y = z => (z + 10.6) * 40, x = v => (v + 5.6) * 40, C = (p, c, r, more) => `<circle cx="${x(p.x).toFixed(1)}" cy="${y(p.z).toFixed(1)}" r="${r}" class="${c}"${more || ''}/>`;
    function court(show) {
      const q = Q[i], m = q ? q.me : me(app.cfg.side), L = (a, b, c, d, k) => `<path class="${k || 'ln'}" d="M${x(a)} ${y(b)}L${x(c)} ${y(d)}"/>`; let h = `<rect x="${x(-5)}" y="${y(-10)}" width="400" height="800" class="fl"/>` + L(-5, -6.95, 5, -6.95) + L(-5, 6.95, 5, 6.95) + L(0, -6.95, 0, 6.95) + L(-5, 0, 5, 0, 'nt') + [-1, 1].map(s => L(-5, s * 10, 5, s * 10, 'gl') + [-1, 1].map(e => L(e * 5, s * 10, e * 5, s * 6, 'gl') + L(e * 5, s * 6, e * 5, 0, 'ms')).join('')).join('');
      h += `<path class="look" d="M${x(m.x)} ${y(m.z)}l-62 -92a112 112 0 0 1 124 0z"/>` + C(m, 'you', 15); if (show && q) { if (q.tr) { let d = ''; for (let t = 0; t <= q.end + 1e-6; t += q.end / 40) { const p = P.at(q.tr, t); d += (d ? 'L' : 'M') + x(p.x).toFixed(1) + ' ' + y(p.z).toFixed(1); } h += `<path class="fly" d="${d}"/>`; } const seen = {}; h += q.ev.concat(q.rest).filter(e => { const k = Math.round(e.x * 2) + ',' + Math.round(e.z * 2); return seen[k] ? false : seen[k] = 1; }).map(e => `<g class="src">${C(e, 'wave', 15)}${C(e, e.kind === 'hit' ? e.who === 'me' ? 'you' : 'opp' : 'bl', 11)}</g>`).join(''); }
      $('e-court').innerHTML = h; $('e-court').setAttribute('aria-label', $t(show ? 'Схема корта: показано, где был звук' : 'Схема корта: видно только тебя, остальное скрыто'));
    }
    function note() { const c = app.cfg, T = id && LIST[id]; return !c.sound ? `<p class="hint">${$t('Звук выключен.')} <button class="link" data-on>${$t('Включить звук')}</button></p>` : T && T.phones && c.out === 'speakers' ? `<p class="hint">${$t('В колонках не слышно, спереди звук или сзади. Надень наушники и выбери их в настройках.')}</p>` : ''; }
    function menu() {
      stop(); id = null; Q = []; i = 0; court(); put('e-info', `<h1>${$t('Тренировка слуха')}</h1><p class="lead">${$t('Корт скрыт. Узнай по звуку, что случилось: в игре мяч часто за спиной, и помогает только слух.')}</p>${note()}<div class="opts ears">${ORDER.map((k, n) => { const b = best()[k]; return `<button data-ear="${k}"><b>${n + 1}</b><span>${$t(LIST[k].name)}<em>${b === undefined ? $t('ещё не пробовал') : $t('лучший результат: {n} из {m}', { n: b, m: SIZE })}</em></span>${b === SIZE ? I.ok : I.right}</button>`; }).join('')}</div><p class="muted">${$t('Лучше всего в наушниках: левый на левом ухе.')}</p>`); put('e-acts', `<button class="line wide" data-view="home">${$t('К карте навыков')}</button>`); $('e-info').parentNode.scrollTop = $('ears').scrollTop = 0;
    }
    function begin(k) { id = k; Q = root.EarsCore.series(k, (Math.random() * 2 ** 31) | 0, app.cfg.side); i = 0; marks = []; ask(); }
    function ask() {
      picked = null; const T = LIST[id]; court(); put('e-info', `<div class="qbar" role="img" aria-label="${$t('Вопрос {n} из {m}', { n: i + 1, m: SIZE })}">${Q.map((_, n) => `<i class="${n < marks.length ? marks[n] ? 'y' : 'n' : n === i ? 'c' : ''}"></i>`).join('')}</div><p class="muted">${$t(T.name)}</p><h2>${$t(T.ask)}</h2>${note()}<button class="line wide hear" data-hear>${I.play}<span>${$t('Послушать ещё раз')}</span> <kbd>${$t('Пробел')}</kbd></button><div class="opts">${T.opts.map((o, n) => `<button data-e="${n}"><b>${n + 1}</b><span>${$t(o)}<em></em></span><i class="ic"></i></button>`).join('')}</div><div id="e-why" role="status"></div>`);
      put('e-acts', `<button class="line wide" data-list>${$t('К упражнениям')}</button>`); $('e-info').parentNode.scrollTop = $('ears').scrollTop = 0; hear();
    }
    // The listener stands in their place and looks at the net. The recordings can still be loading: then we wait.
    function hear(all) {
      stop(); const q = Q[i]; if (!q || !app.cfg.sound) return; Sound.boot(); if (Sound.ready().length < 5 || !Sound.tuned() || Sound.ctx && Sound.ctx.state !== 'running') { if (++waiting < 60) raf = setTimeout(() => hear(all), 60); return; } waiting = 0; const head = { ...SoundSpace.FRONT, x: q.me.x, y: q.me.y, z: q.me.z }, t0 = Sound.ctx.currentTime + 0.12; Sound.listen(head);
      for (const e of all ? q.ev.concat(q.rest) : q.ev) voices.push(...(Sound.play(e.kind, { event: e, pos: { x: e.x, y: e.y, z: e.z }, head, at: t0 + e.t, bus: e.kind === 'hit' ? e.who === 'me' ? 'racketMe' : 'racketOther' : 'ball' }) || []));
    }
    let voices = []; function stop() { clearTimeout(raf); if (root.Sound.hush) Sound.hush(voices); voices = []; }
    function answer(n) {
      if (picked !== null || !id || !Q[i] || n >= LIST[id].opts.length) return; picked = n; const q = Q[i], ok = n === q.a; marks.push(ok); document.querySelectorAll('[data-e]').forEach((b, k) => { b.disabled = true; if (k === q.a) b.classList.add('ok'); else if (k === n) b.classList.add('bad'); b.querySelector('.ic').innerHTML = k === q.a ? I.ok : k === n ? I.no : ''; b.querySelector('em').textContent = k === n ? $t(ok ? 'Твой ответ, верно' : 'Твой ответ') : k === q.a ? $t('Верно') : ''; });
      $('e-why').innerHTML = `<p class="verdict in" style="color:var(--${ok ? 'ok' : 'weak'})">${$t(ok ? 'Верно' : 'Не совсем')}</p><p>${$t(LIST[id].why[q.a])}</p>`; document.querySelectorAll('.qbar i').forEach((b, k) => { if (k === i) b.className = ok ? 'y' : 'n'; }); court(true); put('e-acts', `<button class="main wide" data-next>${$t(i === SIZE - 1 ? 'Результат' : 'Дальше')} <kbd>${$t('Пробел')}</kbd></button>`); hear(true); $('e-why').scrollIntoView({ block: 'nearest' });
    }
    function next() { if (picked === null) return; if (++i < SIZE) return ask(); stop(); const s = marks.filter(Boolean).length, was = best()[id]; if (was === undefined || s > was) { best()[id] = s; app.save(); } const k = id, n = ORDER[(ORDER.indexOf(k) + 1) % ORDER.length]; Q = []; i = 0; court(); put('e-info', `<p class="muted">${$t(LIST[k].name)}</p><b class="final">${s}<small> ${$t('из {n}', { n: SIZE })}</small></b><h2>${$t(s === SIZE ? 'Всё верно с первого раза' : s / SIZE >= 0.6 ? 'Основа есть' : 'Послушай ещё: ухо привыкает быстро')}</h2>${was !== undefined ? `<p class="lead">${$t('лучший результат: {n} из {m}', { n: Math.max(was, s), m: SIZE })}</p>` : ''}`); put('e-acts', `<div class="two"><button class="line" data-ear="${k}">${$t('Ещё раз')}</button><button class="main" data-ear="${n}">${$t(LIST[n].name)}</button></div>`); picked = null; }
    $('ears').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.ear) begin(d.ear); else if (d.e) answer(+d.e); else if ('hear' in d) hear(picked !== null); else if ('next' in d) next(); else if ('list' in d) menu(); else if ('on' in d) { app.sound(); id ? ask() : menu(); } });
    addEventListener('keydown', e => { if (!on || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return; const own = e.target.closest && e.target.closest('button,a,input,select'); if (/^(Digit|Numpad)[1-6]$/.test(e.code)) { const n = +e.code.slice(-1) - 1; if (id && Q.length) answer(n); else if (!id && ORDER[n]) begin(ORDER[n]); } else if (e.code === 'Space' && !own && id && Q.length) { e.preventDefault(); if (!e.repeat) picked === null ? hear() : next(); } else if (e.code === 'Escape' && id) menu(); });
    return { show() { on = true; menu(); }, hide() { on = false; stop(); }, words() { if (on) menu(); }, get q() { return Q[i]; }, get id() { return id; } };
  };
})(typeof self !== 'undefined' ? self : globalThis);
