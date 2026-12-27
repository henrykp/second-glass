/* The theory section: topics, a diagram with steps, a quiz. */
function Theory(app) {
  'use strict';
  const $ = id => document.getElementById(id), T = Topics, all = T.TOPICS.flatMap(t => t.quiz), byId = id => T.TOPICS.find(t => t.id === id), KEY = 'padel.theory', MIX = 12;
  const mem = { q: {}, best: {}, topic: 'serve' };
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o) Object.assign(mem, o); } catch (e) { /* the storage can be closed */ }
  if (!byId(mem.topic)) mem.topic = 'serve';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* not a problem */ } };
  const sx = () => app.cfg.side === 'left' ? -1 : 1, ctx = () => T.context(app.cfg.hand, app.cfg.side), say = x => T.say(x, ctx()), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const I = Icons, put = (id, h) => I.html($(id), h), text = t => {              // the first mention of the ball, the partner and the opponent is underlined with their color from the diagram
    const b = $('b-text'); if (b.dataset.t === t) return; b.dataset.t = t; let h = esc(t);
    const W = (I18n.DICT[I18n.lang] || {}).words; for (const [k, s] of [['ball', 'мяч[а-яё]*'], ['opp', 'соперник[а-яё]*'], ['pa', 'партнёр[а-яё]*']]) h = h.replace(new RegExp(`(^|[^\\p{L}])(${W ? W[k] : s})(?!\\p{L})`, 'iu'), `$1<mark class="k-${k}">$2</mark>`);
    b.innerHTML = `<span>${h}</span>`;
  };
  let topic = byId(mem.topic), quiz = null, mode = 'lesson', sit = null, raf = 0, last = 0, on = false;
  const board = new Board($('b-top'), $('b-side'), { step: mark, state: controls, pick: p => { if (!sit || !sit.spots || quiz.picked !== null) return; let k = -1, m = 1.6; sit.spots.forEach((s, i) => { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < m) { m = d; k = i; } }); if (k >= 0) answer(k); } });

  /* ---------- Lesson ---------- */
  function open(id) { topic = byId(id); mem.topic = id; save(); quiz = null; sit = null; mode = 'lesson'; board.load(topic.scene, sx()); draw(); $('b-top').classList.remove('pickable'); }
  function mark(i) { if (mode === 'lesson') { text(say(topic.scene.steps[Math.max(0, i)].text)); controls(); } }
  function controls() {
    if (mode !== 'lesson') { put('b-ctl', quiz && quiz.picked !== null && sit && (sit.replay || run) ? `<button data-replay class="wd">${I.redo}<span>${$t('Ещё раз')}</span></button>` : ''); return; }
    const end = board.t >= board.c.total, n = topic.scene.steps.length, k = Math.max(0, board.last);
    put('b-ctl', `<button data-nav="-1" aria-label="${$t('Предыдущий шаг')}"${k <= 0 ? ' disabled' : ''}>${I.left}</button><div class="dots">${topic.scene.steps.map((_, i) => `<button class="dot${i < k ? ' past' : ''}" data-step="${i}" aria-label="${$t('Шаг {n} из {m}', { n: i + 1, m: n })}" aria-pressed="${i === k}"></button>`).join('')}</div><button data-nav="1" aria-label="${$t('Следующий шаг')}"${k >= n - 1 ? ' disabled' : ''}>${I.right}</button><button data-toggle class="${end ? '' : 'fillsvg'}" aria-label="${board.playing ? $t('Пауза') : end ? $t('Смотреть сначала') : $t('Смотреть')}">${board.playing ? I.pause : end ? I.redo : I.play}</button>`);
  }
  function toggle() { if (board.t >= board.c.total) board.go(0); else board.playing = !board.playing; controls(); }
  function list() {
    $('theory').classList.toggle('quiz', mode !== 'lesson' && !!quiz && !!quiz.q);
    const due = QuizCore.due(all, mem.q).length, item = t => { const b = mem.best[t.id], n = t.quiz.length, full = b === n; return `<button data-topic="${t.id}" aria-pressed="${mode !== 'mix' && t === topic}"><span class="st${full ? ' full' : ''}" style="--v:${Math.round((b || 0) / n * 100)}%">${full ? I.ok : ''}</span><span>${t.name}<span class="sr">, ${b === undefined ? $t('квиз не пройден') : $t('квиз: {n} из {m}', { n: b, m: n })}</span></span></button>`; };
    put('topics', Object.keys(T.GROUPS).map(g => `<h2>${$t(T.GROUPS[g])}</h2>` + T.TOPICS.filter(t => t.group === g).map(item).join('')).join('') + `<hr><button class="plain" data-mix aria-pressed="${mode === 'mix' && !quiz.due}"><span>${$t('Общий квиз')}</span><small>${MIX} ${$n(MIX, 'вопрос|вопроса|вопросов')}</small></button><button class="plain" data-due aria-pressed="${mode === 'mix' && !!quiz.due}"${due ? '' : ' disabled'}><span>${$t('Повторить ошибки')}</span><small>${due || $t('нет')}</small></button>`);
  }
  function draw() {
    list(); const t = topic, b = mem.best[t.id], ul = (a, i, c) => `<ul class="${c}">` + a.map(x => `<li>${i.replace('class="mark"', `class="${c}"`)}<span>${esc(say(x))}</span></li>`).join('') + '</ul>';
    put('t-info', `<h1>${t.name}</h1><p class="lead">${esc(say(t.lead))}</p><h3>${$t('Главное')}</h3>${ul(t.key, I.ok, 'yes')}<h3>${$t('Частые ошибки')}</h3>${ul(t.bad, I.no, 'no')}<p class="src">${$t('Почитать:')} ${t.src.map(s => `<a href="${s[1]}" target="_blank" rel="noopener">${$t(s[0])}</a>`).join(', ')}</p>`);
    put('t-acts', `<div class="two"><button class="line" data-court>${$t('На корт')}</button><button class="main" data-quiz>${b === undefined ? $t('Квиз, {x}', { x: t.quiz.length + ' ' + $n(t.quiz.length, 'вопрос|вопроса|вопросов') }) : b === t.quiz.length ? $t('Квиз ещё раз') : $t('Квиз: {n} из {m}, улучшить', { n: b, m: t.quiz.length })}</button></div>`); $('t-info').parentNode.scrollTop = $('theory').scrollTop = 0; mark(board.last);
  }

  /* ---------- Quiz ---------- */
  function begin(qs, m, due) { quiz = new QuizCore.Quiz(qs, mem.q); quiz.due = due; mode = m; ask(); }
  // The position on the diagram for the current question.
  function situation(q) {
    const t = byId(q.topic), s = sx(), pt = a => ({ x: a[0] * s, z: a[1] });
    if (q.rally) {
      const r = Drills.makeRally(q.rally[0], { seed: (Math.random() * 2 ** 31) | 0, side: app.cfg.side, hand: app.cfg.hand, variant: q.rally[1], phase: q.rally[2] }), spots = Drills.spots(r);
      const f = r.tr.events[0].t, b = r.who === 'pa' ? r.paBest : r.best; quiz.right = i => spots[i].good;
      return { spots, tr: r.tr, t: 0, hold: r.lob ? f * 0.72 : Math.min(f, b.t), end: b.t, me: r.home, partner: r.partner, opps: r.opps, label: i => Coach.steps(r.home, spots[i]), move: { who: r.who === 'pa' ? 'partner' : 'me', to: r.who === 'pa' ? r.paBest.stand : null } };
    }
    if (q.aim) {
      const m = q.aim, from = { x: m.from[0] * s, y: m.from[1], z: m.from[2] }, o = quiz.order = QuizCore.shuffle([0, 1, 2]), spots = o.map(i => pt(m.to[i])); quiz.right = i => q.a.includes(o[i]);
      return { spots, me: pt(m.pos.me), partner: pt(m.pos.pa), opps: [pt(m.pos.o1), pt(m.pos.o2)], ball: from, label: i => place(spots[i]), shot: i => { const h = Drills.plainShot(m.id, from, spots[i]), tr = Physics.simulate(from, h.v, h.spin); return { tr, end: BoardCore.endTime(tr, { after: 'floor', dt: 0.3 }) }; } };
    }
    delete quiz.right; const z = t.scene.start; return { me: pt(z.me), partner: pt(z.pa), opps: [pt(z.o1), pt(z.o2)], replay: q.step !== undefined, scene: t.scene };
  }
  const place = p => `${-p.z > 6 ? $t('глубоко') : -p.z > 4 ? $t('на середину') : $t('коротко')}, ${p.x < -1.2 ? $t('левая сторона') : p.x > 1.2 ? $t('правая сторона') : $t('центр')}`;
  function ask() {
    const q = quiz.q; if (!q) return finish(); list(); sit = situation(q); quiz.again = q.id in quiz.first; quiz.nth = Object.keys(quiz.first).length; question(); $('b-top').classList.toggle('pickable', !!sit.spots); board.playing = false; still(); controls();
  }
  function question() {
    const q = quiz.q, labels = sit.spots ? sit.spots.map((_, i) => sit.label(i)) : quiz.order.map(i => q.opts[i]), again = quiz.again, f = Object.values(quiz.first).slice(0, quiz.nth);
    put('t-info', `<div class="qbar" role="img" aria-label="${again ? $t('Вопрос повторно') : $t('Вопрос {n} из {m}', { n: f.length + 1, m: quiz.total })}">${Array.from({ length: quiz.total }, (_, i) => `<i class="${i < f.length ? (f[i] ? 'y' : 'n') : i === f.length && !again ? 'c' : ''}"></i>`).join('')}</div><p class="muted">${esc(byId(q.topic).name)}${again ? ', ' + $t('ещё раз этот вопрос') : ', ' + $t('{n} из {m}', { n: f.length + 1, m: quiz.total })}</p><h2 tabindex="-1">${esc(q.q)}</h2><div class="opts">${labels.map((l, i) => `<button data-a="${i}"><span class="disc">${i + 1}</span><span>${esc(l)}<em></em></span><span class="ic"></span></button>`).join('')}</div><div id="why" aria-live="polite"></div>`);
    text(sit.spots ? $t('Нажми 1, 2, 3 или выбери точку на схеме.') : $t('Нажми 1, 2, 3 или выбери ответ.')); put('t-acts', `<button class="line wide" data-topic="${topic.id}">${$t('Закончить квиз')}</button>`); $('t-info').parentNode.scrollTop = $('theory').scrollTop = 0;
  }
  function answer(i) {
    if (!quiz || !quiz.q || quiz.picked !== null || !document.querySelector(`[data-a="${i}"]`)) return; const q = quiz.q, ok = quiz.answer(i); if (ok === null) return; save(); quiz.ok = ok; if (ok) Sound.play('good'); verdict();
    if (sit.spots) sit.marks = sit.spots.map((_, k) => quiz.right(k) ? 'ok' : k === i ? 'bad' : ''); sit.pick = i;
    $('b-top').classList.remove('pickable'); reveal(); list(); $('why').scrollIntoView({ block: 'nearest' });
  }
  function verdict() {
    const q = quiz.q, i = quiz.picked, ok = quiz.ok; text(q.aim ? $t('Так полетит твой удар.') : q.rally ? $t('Смотри, где мяч удобно взять.') : sit.replay ? $t('Посмотри этот момент на схеме.') : '');
    document.querySelectorAll('[data-a]').forEach((b, k) => { const g = quiz.right(k); b.disabled = true; if (g) b.classList.add('ok'); else if (k === i) b.classList.add('bad'); b.querySelector('.ic').innerHTML = g ? I.ok : k === i ? I.no : ''; b.querySelector('em').textContent = k === i ? (ok ? $t('Твой ответ, верно') : $t('Твой ответ')) : g ? $t('Верно') : ''; });
    $('why').innerHTML = `<p class="verdict in" style="color:var(--${ok ? 'ok' : 'clay'})">${ok ? $t('Верно') : $t('Не совсем')}</p><p>${esc(say(q.why))}</p>${ok ? '' : `<p class="muted">${$t('Вопрос вернётся в конце.')}</p>`}`;
    $('t-acts').innerHTML = `<button class="main wide" data-next>${$t('Дальше')} <kbd>${$t('Пробел')}</kbd></button>`;
  }
  function next() { quiz.next(); ask(); }
  function finish() {
    const s = quiz.score, n = quiz.total, w = quiz.wrong; if (mode === 'quiz') { mem.best[topic.id] = Math.max(mem.best[topic.id] || 0, s); save(); } const m = mode; sit = null; list(); $('b-top').classList.remove('pickable');
    text(''); put('t-info', `<p class="muted">${m === 'mix' ? (quiz.due ? $t('Повторение ошибок') : $t('Общий квиз')) : esc(topic.name)}</p><b class="final">${s}<small> ${$t('из {n}', { n })}</small></b><h2>${s === n ? $t('Всё верно с первого раза') : s / n >= 0.6 ? $t('Основа есть') : $t('Теперь видно, что повторить')}</h2>${w.length ? `<h3>${$t('Вернутся в «Повторить ошибки»')}</h3><ul class="no">${w.map(q => `<li>${I.redo}<span style="color:var(--text)">${esc(q.q)}</span></li>`).join('')}</ul>` : `<p class="lead" style="margin-top:12px">${$t('Теперь попробуй то же самое на корте, пока мяч летит.')}</p>`}`);
    put('t-acts', m === 'mix' ? `<div class="two"><button class="line" data-topic="${topic.id}">${$t('К темам')}</button><button class="main" data-mix>${$t('Ещё квиз')}</button></div>` : `<div class="two"><button class="line" data-topic="${topic.id}">${$t('К схеме')}</button><button class="main" data-court>${$t('На корт')}</button></div>`); $('t-info').parentNode.scrollTop = $('theory').scrollTop = 0; board.show({ me: { x: 2.4 * sx(), z: 8.2 }, partner: { x: -2.5 * sx(), z: 8 }, opps: [{ x: -2, z: -3.1 }, { x: 2.2, z: -3 }] }); controls();
  }

  /* ---------- Diagram in the quiz ---------- */
  let run = null;
  function still() { run = sit.tr ? { t: 0, end: sit.hold, tr: sit.tr, from: 0 } : null; paint(run ? 0 : undefined); }
  function reveal() {
    if (sit.tr) run = { t: run ? run.t : 0, end: sit.end, tr: sit.tr, go: true }; else if (sit.shot) { const h = sit.shot(sit.pick); run = { t: 0, end: h.end, tr: h.tr }; }
    else if (sit.replay) { board.load(sit.scene, sx()); board.go(quiz.q.step); sit.until = board.c.steps[quiz.q.step].t1; run = null; } controls();
  }
  function paint(t) {
    const f = { me: sit.me, partner: sit.partner, opps: sit.opps, ball: sit.ball, spots: sit.spots, marks: sit.marks, spot: sit.pick, lines: [], side: [] };
    if (run) { const tr = run.tr; f.ball = Physics.at(tr, t); f.lines.push({ pts: CourtMap.line(tr, 0, t), color: sit.shot ? 'var(--me)' : 'var(--ball)' }); f.side.push({ pts: SideView.line(tr, 0, t), color: sit.shot ? 'var(--me)' : 'var(--ball)' });
      if (run.go) { const u = Math.min(1, t / run.end), k = sit.spots.findIndex((_, i) => quiz.right(i)), g = sit.spots[k], mv = (a, b) => ({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u }); f.me = mv(sit.me, g); if (sit.move.to) f.partner = mv(sit.partner, sit.move.to); } }
    board.show(f);
  }
  function tick(now) {
    if (!on) return; raf = requestAnimationFrame(tick); const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; advance(dt);
  }
  function advance(dt) {
    if (mode === 'lesson') return board.tick(dt); if (!sit) return;
    if (run) { if (run.t < run.end) { run.t = Math.min(run.end, run.t + dt * BoardCore.RATE); paint(run.t); } } else if (sit.until && board.playing) { board.tick(dt); if (board.t >= sit.until) board.playing = false; }
  }

  /* ---------- Controls ---------- */
  $('theory').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.topic) open(d.topic); else if (d.nav) { board.go(board.last + +d.nav); controls(); } else if (d.step) { board.go(+d.step); controls(); } else if ('toggle' in d) toggle(); else if ('quiz' in d) begin(topic.quiz, 'quiz'); else if (d.a) answer(+d.a); else if ('next' in d) next(); else if ('replay' in d) reveal();
    else if ('mix' in d) begin(QuizCore.shuffle(all).slice(0, MIX), 'mix'); else if ('due' in d) begin(QuizCore.due(all, mem.q).slice(0, MIX), 'mix', true); else if ('court' in d) app.play(topic.drill[0], topic.drill[1]);
    if (e.detail) I.blur(b);
  });
  addEventListener('keydown', e => {
    if (!on || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return; const n = /^(Digit|Numpad)[1-9]$/.test(e.code) ? +e.code.slice(-1) - 1 : -1, focus = e.target.closest('button,a');
    if (mode === 'lesson') { if (n >= 0 && n < topic.scene.steps.length) { board.go(n); controls(); } else if (e.code === 'ArrowRight' && board.last < topic.scene.steps.length - 1) { board.go(board.last + 1); controls(); } else if (e.code === 'ArrowLeft' && board.last > 0) { board.go(board.last - 1); controls(); } else if (e.code === 'Space' && !focus) { e.preventDefault(); toggle(); } return; }
    if (n >= 0) answer(n); else if ((e.code === 'Space' || e.code === 'Enter') && !focus && quiz && quiz.q && quiz.picked !== null) { e.preventDefault(); next(); }
  });
  return {
    open, due() { begin(QuizCore.due(all, mem.q).slice(0, MIX), 'mix', true); }, show() { if (on) return; on = true; if (mode === 'lesson') open(topic.id); last = performance.now(); raf = requestAnimationFrame(tick); }, hide() { on = false; cancelAnimationFrame(raf); },
    // The language changed: we draw the words again and do not touch the step, the question or the answer.
    words() { if (!on) return; if (mode === 'lesson') { draw(); board.draw(); } else if (!quiz || !quiz.q) finish(); else { list(); question(); if (quiz.picked !== null) verdict(); controls(); run ? paint(run.t) : sit.replay && quiz.picked !== null ? board.draw() : paint(); } },
    refresh() { if (on) open(topic.id); else { mode = 'lesson'; quiz = null; } }, advance, get state() { return { mode, quiz, sit, board, topic, mem, run }; },
  };
}
