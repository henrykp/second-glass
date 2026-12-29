/* The tour for a new user. It is not a film: the user plays one real rally, and a step ends when they do the action.
   The screen is dark except for what the step is about, and only the controls that the step names operate. The user can stop the tour at any time with a button or Esc.
   app: { view(), S(), label(): the speed label shows, go(view), lang(id): select a language, say(text), done() } comes from main.js. */
(function (root) {
  'use strict';
  const over = S => S.st === 'review' || S.st === 'summary';
  /* on: the control with the ring. also: more controls that the step names. look: a part of the screen that stays bright but does not operate. dim: a part of it that is dark again.
     off: buttons in a bright control that do not operate, because they go back a step or to the next rally. keys: the shortcuts of the app that operate. These are selectors and a pattern for KeyboardEvent.code.
     at: when the step can show. rally: only for a rally with pauses or without them. skip: when it is not applicable. end: when the step is complete; without it, there is a "Next" button.
     langs: the card has the language buttons. corner: the card stays at the edge of the court, so it covers neither the ball nor the decision. */
  const ACT = /^(Space|Enter)$/, STEPS = [
    { id: 'hello', langs: true, head: 'Добро пожаловать!', text: 'Сыграем вместе один мяч и посмотрим, как тут всё устроено. Это займёт около минуты.', next: 'Поехали' },
    { id: 'level', on: '#home .level', view: 'home', head: 'Уровень', text: 'На лёгком видно, куда летит мяч, и он ждёт твоего решения. Дальше подсказок меньше, а мяч быстрее. Начни с лёгкого.' },
    { id: 'court', on: '#home .next .main', view: 'home', head: 'Упражнение', text: 'Каждый круг на корте это упражнение. Начнём с того, что предложено здесь: нажми «На корт».', end: a => a.view() === 'play' },
    { id: 'start', on: '#start [data-go]', also: '#start .field', keys: ACT, view: 'play', head: 'Подход', text: 'В подходе десять мячей, их можно настроить. Нажми синюю кнопку, и соперник введёт мяч в игру.', end: (a, S) => S.st !== 'ready' },
    { id: 'watch', look: '#view', dim: '#hud,#mapbox,#dock', view: 'play', corner: true, head: 'Смотри на соперника', text: 'Ракетка и мяч подсказывают, каким будет удар.', end: (a, S) => S.st === 'freezeA' || S.mode !== 'pause' && S.st === 'fly' || over(S) },
    { id: 'ball', on: '#ball', look: '#view', dim: '#hud,#mapbox,#dock', view: 'play', corner: true, head: 'Читай мяч', text: 'Рядом с мячом его скорость и вращение. На лёгком уровне линия показывает весь полёт, на среднем стрелка даёт только направление.', rally: 'pause', skip: (S, a) => S.st !== 'freezeA' || !a.label() },
    { id: 'spot', on: '#dock', also: '#mapbox', keys: /^(Digit|Numpad)[1-3]$/, view: 'play', corner: true, head: 'Где встать', text: 'Выбери одну из трёх точек: кнопкой, цифрой или на схеме.', at: S => S.st === 'freezeA', end: (a, S) => S.spot !== null || over(S), rally: 'pause' },
    { id: 'time', on: '#dock', off: '[data-back]', keys: /^(Digit|Numpad)[1-5]$/, view: 'play', corner: true, head: 'Когда бить', text: 'С лёта, после пола или после стекла. В защите мяч чаще выгодно пропустить до стекла.', at: S => S.st === 'freezeA', end: (a, S) => S.st !== 'freezeA', rally: 'pause' },
    { id: 'shot', on: '#dock', keys: /^((Digit|Numpad)[1-3]|Key[QWE])$/, view: 'play', corner: true, head: 'Каким ударом', text: 'Слева самый надёжный удар, справа самый рискованный.', at: S => S.st === 'freezeB', end: (a, S) => S.aiming || S.committed || over(S), rally: 'pause' },
    { id: 'part', on: '#dock', also: '#mapbox', off: '[data-back]', keys: /^((Digit|Numpad)[1-6]|Key[ASDZXC]|Space|Enter)$/, view: 'play', corner: true, head: 'Куда бить', text: 'Выбери часть корта соперников, она подсветится на схеме. Потом нажми «Бить».', at: S => S.st === 'freezeB', end: (a, S) => S.committed || over(S), rally: 'pause' },
    { id: 'live', on: '#dock', also: '#mapbox', look: '#view', dim: '#hud', keys: /^((Digit|Numpad)[1-6]|Key[QWEASDZXC]|Space|Enter)$/, view: 'play', corner: true, head: 'Мяч не ждёт', text: 'Выбери точку, удар и часть корта на ходу и нажми «Удар», когда мяч рядом.', end: (a, S) => over(S) || S.st === 'out', rally: 'live' },
    { id: 'review', on: '#sheet', also: '#time,#view', dim: '#hud,#mapbox,#acts', off: '#acts', view: 'play', head: 'Разбор', text: 'Балл за каждое решение и объяснение. Открой любую строку, а повтор можно перемотать и повернуть мышью.', at: over },
    { id: 'tools', on: '#tools', also: '#langs,#levels,#places', keys: /^Key[LNV]$/, head: 'Под рукой', text: 'Язык, место, уровень, вид и настройки. Уровень можно менять прямо во время мяча.' },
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

  /* What operates now. Away from the section of the step, it is the button that goes back there. Between two steps (late) the rally runs, so the user only looks. */
  const scene = (s, away, late) => away ? { on: `#views [data-view=${s.view}]` } : late ? { look: '#stage' } : s;
  const usable = q => [q.on, q.also].filter(Boolean).join() || null;
  // The target of a click is in a control that the step names.
  const allows = (q, el) => { const u = usable(q); return !!(u && el && el.closest && el.closest(u) && !(q.off && el.closest(q.off))); };
  /* A key passes if it is a shortcut of this step, if it presses a permitted button, or if the app does not use it (arrows, F5, Page Down). own: the button or field with the focus, if it is permitted. */
  const APP = /^(Space|Enter|NumpadEnter|Backspace|Key[A-Z]|(Digit|Numpad)[0-9])$/, passes = (q, code, own) => !APP.test(code) || !!(q.keys && q.keys.test(code)) || !!own && (own === 'field' || /^Space$|Enter$/.test(code));

  // The first card has the languages, because the language menu does not operate until the last steps. A new user must be able to read the tour.
  const langs = () => { const I = root.I18n; return `<div class="seg" role="group" aria-label="${$t('Язык')}">${Object.entries(I.LANGS).map(([k, n]) => `<button lang="${k}" data-lang="${k}" aria-pressed="${k === I.lang}">${n}</button>`).join('')}</div>`; };

  function Tour(app) {
    const doc = root.document, card = doc.getElementById('tour'), ring = doc.getElementById('tour-ring'), dark = doc.getElementById('tour-dark'), page = doc.documentElement; let i = -1, shown = '', timer = 0, now = null, lit = [], hole = null, until = 0;
    const lost = s => s.view && app.view() !== s.view;
    function draw(force) {
      if (i < 0) return; if (doc.getElementById('load')?.className === 'fail') return stop(true);      // the court failed, and its message has a button
      const busy = doc.getElementById('settings').open; i = where(i, app); const s = STEPS[i], S = app.S(), away = lost(s), late = !away && s.at && !s.at(S), key = [i, away, root.I18n.lang].join();
      now = busy ? null : scene(s, away, late); card.hidden = busy || late; if (card.hidden) { ring.hidden = true; return light(); }
      if (force || key !== shown) {
        shown = key; const list = STEPS.filter(q => fits(q, S)), text = away ? $t(s.view === 'play' ? 'Тур продолжится на корте.' : 'Тур продолжится на карте навыков.') : $t(s.text), n = away ? `<button class="main" data-tour="back">${$t('Вернуться')}</button>` : s.end ? '' : `<button class="main" data-tour="next">${$t(s.next || 'Дальше')}</button>`;
        card.innerHTML = `<p class="n">${$t('{n} из {m}', { n: list.indexOf(s) + 1, m: list.length })}</p><h2 id="tour-h">${$t(s.head)}</h2><p>${text}</p>${s.langs && !away ? langs() : ''}<div>${i === STEPS.length - 1 ? '' : `<button class="link" data-tour="skip">${$t('Пропустить тур')}</button>`}${n}</div>`; card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
        app.say(`${$t(s.head)}. ${text}`); const b = card.querySelector('.main'), a = doc.activeElement; if (b) b.focus({ preventScroll: true }); else if (a && a !== doc.body && !allows(now, a)) a.blur();      // in a step with an action the focus stays, because Space controls the rally
        const on = now.on && doc.querySelector(now.on)?.closest('#home *,#start *'), r = on && on.getBoundingClientRect(); if (r && r.width && (r.top < 0 || r.bottom > root.innerHeight)) on.scrollIntoView({ block: 'center' });      // the user cannot scroll a page that does not operate
        if (performance.now() > until) { until = performance.now() + 600; root.requestAnimationFrame(follow); }
      }
      light();
      place(s, away);
    }
    function place(s, away) {
      card.classList.toggle('corner', !!s.corner && !away);      // on a low screen only these cards are narrow, because the decision is adjacent to them
      const on = away ? doc.querySelector(`#views [data-view=${s.view}]`) : s.on && doc.querySelector(s.on), r = on && on.getBoundingClientRect(), W = root.innerWidth, H = root.innerHeight, w = card.offsetWidth, h = card.offsetHeight, m = 16, small = W <= 860; let x = (W - w) / 2, y = (H - h) / 2;
      ring.hidden = !r || !r.width; if (!ring.hidden) Object.assign(ring.style, { left: r.left - 5 + 'px', top: r.top - 5 + 'px', width: r.width + 10 + 'px', height: r.height + 10 + 'px' });
      if (s.corner && !away && root.matchMedia('(orientation: landscape) and (max-height: 500px)').matches) { x = doc.getElementById('mapbox').getBoundingClientRect().right + 8; y = H - h - 8; }      // a phone in landscape: the decision is at the right, so the card is between it and the map
      else if (s.corner && !away) { x = W - w - m; y = small ? 12 : 22; if (small && s.also === '#mapbox' && !s.look) { const map = doc.getElementById('mapbox').getBoundingClientRect(), dock = doc.getElementById('dock').getBoundingClientRect(); if (map.bottom + h + 24 < dock.top) y = map.bottom + 12; } } else if (r && r.width) {
        const free = [W - r.right, r.left, r.top, H - r.bottom], fit = [free[0] > w + 2 * m, free[1] > w + 2 * m, free[2] > h + 2 * m, free[3] > h + 2 * m], k = small && s.id === 'start' ? (fit[3] ? 3 : -1) : fit.indexOf(true); const cy = r.height > H * 0.6 ? r.top + 22 : r.top + r.height / 2 - h / 2, cx = r.left + r.width / 2 - w / 2;
        if (k === 0) { x = r.right + m; y = cy; } else if (k === 1) { x = r.left - m - w; y = cy; } else if (k === 2) { x = cx; y = small && s.id === 'review' ? 12 : r.top - m - h; } else if (k === 3) { x = cx; y = r.bottom + m; } else y = 12;
      }
      card.style.left = Math.max(12, Math.min(W - w - 12, x)) + 'px'; card.style.top = Math.max(12, Math.min(H - h - 12, y)) + 'px';
    }
    // Panels move into their place at the start of a step, and the light moves with them.
    function follow() { if (i < 0) return; draw(); if (performance.now() < until) root.requestAnimationFrame(follow); }
    const all = q => q ? [...doc.querySelectorAll(q)] : [];
    /* The dark layer has holes, and CSS takes the pointer from all that has no data-lit. now is null when the settings are open: then the window has its own dark layer. */
    function light() {
      const next = now ? all(usable(now)).filter(e => !(now.off && e.matches(now.off))) : [], off = now ? all(now.off) : []; for (const e of lit) if (!next.includes(e)) e.removeAttribute('data-lit'); for (const e of next) e.setAttribute('data-lit', ''); lit = next;
      doc.querySelectorAll('[data-unlit]').forEach(e => { if (!off.includes(e)) e.removeAttribute('data-unlit'); }); off.forEach(e => e.setAttribute('data-unlit', ''));
      page.toggleAttribute('data-touring', !!now); dark.toggleAttribute('hidden', !now); if (!now) return;
      const box = (list, fill, pad) => list.map(e => e.getBoundingClientRect()).filter(r => r.width && r.height).map(r => `<rect x="${Math.round(r.left - pad)}" y="${Math.round(r.top - pad)}" width="${Math.round(r.width + 2 * pad)}" height="${Math.round(r.height + 2 * pad)}" rx="${pad ? 8 : 6}" fill="${fill}"/>`).join('');
      const h = box([...all(now.look), ...all(now.also)], '#000', 0) + box(all(now.on), '#000', 5) + box(all(now.dim), '#fff', 0); if (h === hole) return; hole = h;
      dark.innerHTML = `<mask id="tour-hole" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><rect width="100%" height="100%" fill="#fff"/>${h}</mask><rect class="veil" width="100%" height="100%" mask="url(#tour-hole)"/>`;
    }
    const tick = () => draw();
    function start() { if (i >= 0) stop(true); i = 0; shown = ''; app.go('home'); timer = setInterval(tick, 120); root.addEventListener('resize', tick); draw(); }
    function stop(quiet) { if (i < 0) return; i = -1; clearInterval(timer); root.removeEventListener('resize', tick); card.hidden = ring.hidden = true; card.innerHTML = ''; now = null; shown = ''; light(); if (!quiet) app.done(); }
    function next() { if (i < 0) return; if (i >= STEPS.length - 1) return stop(); i++; draw(); }
    card.addEventListener('click', e => { const l = e.target.closest('[data-lang]'); if (l) { e.stopPropagation(); app.lang(l.dataset.lang); return card.querySelector('.seg [aria-pressed=true]').focus(); }      // the new card has new buttons, so the focus goes back to the selected one
      const b = e.target.closest('[data-tour]'); if (!b) return; e.stopPropagation(); b.blur(); const s = STEPS[i]; if (b.dataset.tour === 'next') next(); else if (b.dataset.tour === 'back') { app.go(s.view); draw(); } else stop(); });
    const menus = root.CSS && root.CSS.supports('selector(:popover-open)');      // the state itself: aria-expanded changes a moment after the menu opens
    // The CSS stops the mouse. This also stops a click from a screen reader or a script, and a drag on the court.
    const mine = el => card.contains(el) || allows(now, el), cut = e => { e.preventDefault(); e.stopImmediatePropagation(); };
    for (const k of ['pointerdown', 'pointerup', 'click', 'dblclick']) root.addEventListener(k, e => { if (now && !mine(e.target)) cut(e); }, true);
    root.addEventListener('keydown', e => {
      if (!now || e.ctrlKey || e.metaKey || e.altKey) return; const menu = menus && doc.querySelector('[popover]:popover-open'), at = e.target.closest ? e.target : doc.body;
      if (e.code === 'Escape') { if (!menu) { cut(e); stop(); } return; }      // an open menu closes first
      if (e.code === 'Tab') { light();      // a change of a setting makes the panel again, so find its controls now. The focus goes around the permitted controls and the card
        const L = [...(menu ? [menu] : lit), card].flatMap(b => [b, ...b.querySelectorAll('*')]).filter(b => b.matches('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]') && b.getClientRects().length && mine(b)), k = L.indexOf(doc.activeElement), n = L.length; cut(e); if (n) L[e.shiftKey ? (Math.max(k, 0) - 1 + n) % n : (k + 1) % n].focus(); return;
      }
      const own = mine(at) && (at.closest('input,select') ? 'field' : at.closest('button,a,summary') ? 'button' : null); if (!passes(now, e.code, own)) cut(e);
    }, true);
    return { start, stop, next, words: () => draw(true), get step() { return i < 0 ? null : STEPS[i].id; } };
  }
  const api = { STEPS, where, scene, allows, passes, Tour }; root.TourCore = api; root.Tour = Tour; if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
