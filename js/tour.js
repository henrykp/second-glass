/* The tour for a new user. It is not a film: the user plays one real rally, and a step ends when they do the action.
   It blocks nothing, and the user can stop it in each step with a button or Esc.
   app: { view(), S(), label(): the speed label shows, go(view), say(text), done() } comes from main.js. */
(function (root) {
  'use strict';
  const over = S => S.st === 'review' || S.st === 'summary';
  /* on: the element with the ring. at: when the step can show. rally: only for a rally with pauses or without them. skip: when it is not applicable. end: when the step is complete; without it, there is a "Next" button.
     corner: the card stays at the edge of the court, so it covers neither the ball nor the decision. */
  const STEPS = [
    { id: 'hello', head: 'Добро пожаловать!', text: 'Сыграем вместе один мяч и посмотрим, как тут всё устроено. Это займёт около минуты.', next: 'Поехали' },
    { id: 'level', on: '#home .level', view: 'home', head: 'Уровень', text: 'На лёгком видно, куда летит мяч, и он ждёт твоего решения. Дальше подсказок меньше, а мяч быстрее. Начни с лёгкого.' },
    { id: 'court', on: '#home .next .main', view: 'home', head: 'Упражнение', text: 'Каждый круг на корте это упражнение. Начнём с того, что предложено здесь: нажми «На корт».', end: a => a.view() === 'play' },
    { id: 'start', on: '#start [data-go]', view: 'play', head: 'Подход', text: 'В подходе десять мячей, их можно настроить. Нажми синюю кнопку, и соперник введёт мяч в игру.', end: (a, S) => S.st !== 'ready' },
    { id: 'watch', view: 'play', corner: true, head: 'Смотри на соперника', text: 'Ракетка и мяч подсказывают, каким будет удар.', end: (a, S) => S.st === 'freezeA' || S.mode !== 'pause' && S.st === 'fly' || over(S) },
    { id: 'ball', on: '#ball', view: 'play', corner: true, head: 'Читай мяч', text: 'Рядом с мячом его скорость и вращение. На лёгком уровне линия показывает весь полёт, на среднем стрелка даёт только направление.', rally: 'pause', skip: (S, a) => S.st !== 'freezeA' || !a.label() },
    { id: 'spot', on: '#dock', view: 'play', corner: true, head: 'Где встать', text: 'Выбери одну из трёх точек: кнопкой, цифрой или кликом по корту.', at: S => S.st === 'freezeA', end: (a, S) => S.spot !== null || over(S), rally: 'pause' },
    { id: 'time', on: '#dock', view: 'play', corner: true, head: 'Когда бить', text: 'С лёта, после пола или после стекла. В защите мяч чаще выгодно пропустить до стекла.', at: S => S.st === 'freezeA', end: (a, S) => S.st !== 'freezeA', rally: 'pause' },
    { id: 'shot', on: '#dock', view: 'play', corner: true, head: 'Каким ударом', text: 'Слева самый надёжный удар, справа самый рискованный.', at: S => S.st === 'freezeB', end: (a, S) => S.aiming || S.committed || over(S), rally: 'pause' },
    { id: 'part', on: '#dock', view: 'play', corner: true, head: 'Куда бить', text: 'Выбери часть корта соперников, она подсветится на схеме. Потом нажми «Бить».', at: S => S.st === 'freezeB', end: (a, S) => S.committed || over(S), rally: 'pause' },
    { id: 'live', on: '#dock', view: 'play', corner: true, head: 'Мяч не ждёт', text: 'Выбери точку, удар и часть корта на ходу и нажми «Удар», когда мяч рядом.', end: (a, S) => over(S) || S.st === 'out', rally: 'live' },
    { id: 'review', on: '#sheet', view: 'play', head: 'Разбор', text: 'Балл за каждое решение и объяснение. Открой любую строку, а повтор можно перемотать и повернуть мышью.', at: over },
    { id: 'tools', on: '#tools', head: 'Под рукой', text: 'Язык, место, уровень, вид и настройки. Уровень можно менять прямо во время мяча.' },
    { id: 'end', on: '#views [data-view=theory]', head: 'Готово!', text: 'В теории короткие схемы и вопросы. Вернуться к туру можно из настроек. Хорошей игры!', next: 'Закончить' },
  ];
  const START = STEPS.findIndex(s => s.id === 'start');

  const fits = (s, S) => !s.rally || (s.rally === 'pause') === (S.mode === 'pause');
  /* The step for this state. It starts at i and passes the steps that are complete or not applicable.
     A rally that the user stopped returns to the start step. */
  function where(i, app) {
    const S = app.S(); if (i > START && STEPS[i].view === 'play' && S && S.st === 'ready') return START;
    while (i < STEPS.length - 1) { const s = STEPS[i], on = S && (i < START || !s.view || app.view() === 'play'); if (on && (!fits(s, S) || s.skip && s.skip(S, app) || s.end && s.end(app, S))) i++; else break; }
    return i;
  }

  function Tour(app) {
    const doc = root.document, card = doc.getElementById('tour'), ring = doc.getElementById('tour-ring'); let i = -1, shown = '', timer = 0;
    const lost = s => s.view && app.view() !== s.view;
    function draw(force) {
      if (i < 0) return; const busy = doc.getElementById('settings').open; i = where(i, app); const s = STEPS[i], S = app.S(), away = lost(s), late = !away && s.at && !s.at(S), key = [i, away, root.I18n.lang].join();
      card.hidden = busy || late; if (card.hidden) { ring.hidden = true; return; }
      if (force || key !== shown) {
        shown = key; const list = STEPS.filter(q => fits(q, S)), text = away ? $t(s.view === 'play' ? 'Тур продолжится на корте.' : 'Тур продолжится на карте навыков.') : $t(s.text), n = away ? `<button class="main" data-tour="back">${$t('Вернуться')}</button>` : s.end ? '' : `<button class="main" data-tour="next">${$t(s.next || 'Дальше')}</button>`;
        card.innerHTML = `<p class="n">${$t('{n} из {m}', { n: list.indexOf(s) + 1, m: list.length })}</p><h2 id="tour-h">${$t(s.head)}</h2><p>${text}</p><div>${i === STEPS.length - 1 ? '' : `<button class="link" data-tour="skip">${$t('Пропустить тур')}</button>`}${n}</div>`; card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
        app.say(`${$t(s.head)}. ${text}`); const b = card.querySelector('.main'); if (b) b.focus({ preventScroll: true });      // in a step with an action the focus stays, because Space controls the rally
      }
      place(s, away);
    }
    function place(s, away) {
      const on = away ? doc.querySelector(`#views [data-view=${s.view}]`) : s.on && doc.querySelector(s.on), r = on && on.getBoundingClientRect(), W = root.innerWidth, H = root.innerHeight, w = card.offsetWidth, h = card.offsetHeight, m = 16, small = W <= 860; let x = (W - w) / 2, y = (H - h) / 2;
      ring.hidden = !r || !r.width; if (!ring.hidden) Object.assign(ring.style, { left: r.left - 5 + 'px', top: r.top - 5 + 'px', width: r.width + 10 + 'px', height: r.height + 10 + 'px' });
      if (s.corner && !away) { x = W - w - m; y = small ? 12 : 22; } else if (r && r.width) {
        const free = [W - r.right, r.left, r.top, H - r.bottom], fit = [free[0] > w + 2 * m, free[1] > w + 2 * m, free[2] > h + 2 * m, free[3] > h + 2 * m], k = fit.indexOf(true); const cy = r.height > H * 0.6 ? r.top + 22 : r.top + r.height / 2 - h / 2, cx = r.left + r.width / 2 - w / 2;
        if (k === 0) { x = r.right + m; y = cy; } else if (k === 1) { x = r.left - m - w; y = cy; } else if (k === 2) { x = cx; y = r.top - m - h; } else if (k === 3) { x = cx; y = r.bottom + m; } else y = 12;
      }
      card.style.left = Math.max(12, Math.min(W - w - 12, x)) + 'px'; card.style.top = Math.max(12, Math.min(H - h - 12, y)) + 'px';
    }
    const tick = () => draw();
    function start() { if (i >= 0) stop(true); i = 0; shown = ''; app.go('home'); timer = setInterval(tick, 120); root.addEventListener('resize', tick); draw(); }
    function stop(quiet) { if (i < 0) return; i = -1; clearInterval(timer); root.removeEventListener('resize', tick); card.hidden = ring.hidden = true; card.innerHTML = ''; if (!quiet) app.done(); }
    function next() { if (i < 0) return; if (i >= STEPS.length - 1) return stop(); i++; draw(); }
    card.addEventListener('click', e => { const b = e.target.closest('[data-tour]'); if (!b) return; e.stopPropagation(); b.blur(); const s = STEPS[i]; if (b.dataset.tour === 'next') next(); else if (b.dataset.tour === 'back') { app.go(s.view); draw(); } else stop(); });
    root.addEventListener('keydown', e => { if (i >= 0 && !card.hidden && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stop(); } }, true);
    return { start, stop, next, words: () => draw(true), get step() { return i < 0 ? null : STEPS[i].id; } };
  }
  const api = { STEPS, where, Tour }; root.TourCore = api; root.Tour = Tour; if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
