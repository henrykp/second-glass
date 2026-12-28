/* Skill map: the court in perspective; the drills stand where the game needs them. */
(function (root) {
  'use strict';
  const W = 1000, H = 760, ZONE = { serve: [-2.95, 8.2], back: [0.5, 8.2], double: [3.7, 8.2], net: [2.6, 1.3], over: [2.6, 4.75], pair: [-2.6, 1.3], long: [-2.6, 4.75] }, R = 0.95, ORDER = ['serve', 'back', 'double', 'net', 'over', 'pair', 'long'];
  // A camera behind the back glass, slightly above its edge.
  const EYE = { y: 19, z: 20, c: Math.cos(0.92), s: Math.sin(0.92) };
  function raw(x, y, z) { const dy = y - EYE.y, dz = EYE.z - z, d = dz * EYE.c - dy * EYE.s; return [x / d, -(dy * EYE.c + dz * EYE.s) / d]; }
  // Fit the court with its glass into the frame.
  const box = [[-5, 3, 10], [5, 3, 10], [5, 0, 10], [-5, 0.92, 0], [5, 3, 6]].map(p => raw(...p)), min = i => Math.min(...box.map(p => p[i])), max = i => Math.max(...box.map(p => p[i])), K = Math.min((W - 20) / (max(0) - min(0)), (H - 20) / (max(1) - min(1)));
  function proj(x, y, z) { const p = raw(x, y, z); return [W / 2 + p[0] * K, H / 2 + (p[1] - (min(1) + max(1)) / 2) * K]; }
  const path = (a, close) => 'M' + a.map(p => proj(...p).map(v => v.toFixed(1)).join(' ')).join('L') + (close ? 'Z' : '');
  const circle = (x, z, r) => path(Array.from({ length: 61 }, (_, i) => { const a = i / 60 * 2 * Math.PI; return [x + Math.sin(a) * r, 0, z - Math.cos(a) * r]; }));
  function avg(k) { return k && k.last && k.last.length ? Math.round(k.last.reduce((a, b) => a + b, 0) / k.last.length) : null; }
  const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // What to do next: first what the user has not tried, then the weakest.
  function advise(cfg) {
    const fresh = ORDER.find(d => !cfg.stats[d]); if (fresh) return { d: fresh, first: !Object.keys(cfg.stats).length, fresh: true };
    const d = ORDER.slice().sort((a, b) => avg(cfg.stats[a]) - avg(cfg.stats[b]))[0]; return { d, v: avg(cfg.stats[d]) };
  }
  const WHY = { serve: 'С приёма начинается каждый второй розыгрыш. Научись видеть, дойдёт ли подача до стекла.', back: 'Стекло даёт тебе время. Научись пропускать мяч и встречать его впереди себя.', double: 'Мяч из угла пугает, пока не знаешь, куда он выйдет. Здесь это видно заранее.', net: 'У сетки выигрывают терпением: глубокий мяч, ещё один, и только потом атака.', over: 'На свечу есть три ответа. Выбирай по глубине, а не по настроению.', pair: 'Чей мяч, кто страхует, когда меняться сторонами: решения на двоих.', long: 'Всё вместе: приём, выход к сетке и терпеливая игра у сетки. Каждый твой удар меняет следующий мяч.' };
  const TOPIC = { serve: 'return', back: 'back', double: 'double', net: 'volley', over: 'over', pair: 'line', long: 'attack' };

  function render(box, cfg, mem) {
    const sx = cfg.side === 'left' ? -1 : 1, a = advise(cfg), N = root.Drills.DRILLS, all = root.Topics.TOPICS.flatMap(t => t.quiz), due = root.QuizCore.due(all, mem.q).length, heard = root.EarsCore.ORDER.filter(k => (cfg.ears || {})[k] !== undefined).length, begun = root.Topics.TOPICS.filter(t => mem.best[t.id] !== undefined).length;
    const wall = [[[-5, 0, 10], [5, 0, 10], [5, 3, 10], [-5, 3, 10]], [[-5, 0, 10], [-5, 0, 6], [-5, 3, 6], [-5, 3, 10]], [[5, 0, 10], [5, 0, 6], [5, 3, 6], [5, 3, 10]]], line = p => `<path d="${path(p)}"/>`;
    const ring = d => { const [x, z] = ZONE[d], v = avg(cfg.stats[d]), c = circle(x * sx, z, R); return `<g class="ring"><path d="${c}" fill="${d === a.d && v === null ? '#fff' : 'var(--ink)'}" fill-opacity="${d === a.d && v === null ? 1 : v === null ? 0.12 : 0.45}" stroke="#fff" stroke-opacity="${v === null ? 0.75 : 0.4}" stroke-width="3"${v === null ? ' stroke-dasharray="7 9"' : ''}/>${v ? `<path class="arc" pathLength="1" style="--v:${v / 100}" d="${c}" stroke="#fff" stroke-width="9" stroke-linecap="butt"/>` : ''}${d === a.d ? `<path class="pulse" d="${c}" stroke="#fff" stroke-width="4"/>` : ''}</g>`; };
    const mesh = Array.from({ length: 21 }, (_, i) => [[-5 + i / 2, 0, 0], [-5 + i / 2, 0.900, 0]]).concat([0.300, 0.600].map(y => [[-5, y, 0], [5, y, 0]])).map(p => path(p)).join('');
    const best = a.d;
    const zone = d => { const [x, z] = ZONE[d], a = proj(x * sx - R, 0, z), b = proj(x * sx + R, 0, z), t = proj(x * sx, 0, z - R)[1], u = proj(x * sx, 0, z + R)[1], v = avg(cfg.stats[d]), pc = (n, of) => (n / of * 100).toFixed(2) + '%'; return `<button class="zone${d === best && v === null ? ' now' : ''}" data-play="${d}" style="left:${pc(a[0], W)};width:${pc(b[0] - a[0], W)};top:${pc(t, H)};height:${pc(u - t, H)}">${v === null ? d === best ? root.Icons.play : '' : `<b>${v}</b>`}<span>${$t(N[d].name)}${v === null ? `<small>${$t('не начато')}</small>` : ''}</span></button>`; };
    const now = new Date(), week = Array.from({ length: 7 }, (_, i) => { const d = new Date(now); d.setDate(now.getDate() - 6 + i); return { n: Number((cfg.days || {})[key(d)]) || 0, t: [$t('вс'), $t('пн'), $t('вт'), $t('ср'), $t('чт'), $t('пт'), $t('сб')][d.getDay()] }; }), top = Math.max(20, ...week.map(w => w.n)), sum = week.reduce((s, w) => s + w.n, 0);
    box.innerHTML = `<div class="next in"><h1><small>${a.first ? $t('Начни отсюда') : a.fresh ? $t('Ещё не пробовал') : $t('Сейчас полезнее всего')}</small>${$t(N[a.d].name)}</h1><p>${a.v === undefined ? $t(WHY[a.d]) : a.v >= 85 ? $t('Средний балл {n}, и это твоё самое слабое место. Пора поднять уровень.', { n: a.v }) : `${$t('Средний балл {n}, ниже остальных.', { n: a.v })} ${$t(WHY[a.d])}`}</p><div class="acts"><button class="main" data-play="${a.d}">${$t('На корт')}</button><button class="link" data-learn="${TOPIC[a.d]}">${$t('Сначала теория')}</button></div>
      <div class="field level"><span id="l-level">${$t('Уровень')}</span><div class="seg" role="group" aria-labelledby="l-level">${root.Levels.ORDER.map(k => `<button data-level="${k}">${$t(root.Levels.LEVELS[k].name)}</button>`).join('')}</div><span class="what" role="status"></span></div></div>
      <div class="field3d"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${path([[-5, 0, 10], [5, 0, 10], [5, 0, -1.600], [-5, 0, -1.600]], 1)}" fill="var(--court)" stroke="none"/><g stroke="#fff" stroke-width="5" stroke-linecap="butt">${line([[-5, 0, 6.950], [5, 0, 6.950]])}${line([[0, 0, 0], [0, 0, 7.150]])}</g><path d="${mesh}" stroke="#fff" stroke-opacity=".38" stroke-width="1.500"/><path d="${path([[-5, 0.920, 0], [5, 0.920, 0]])}" stroke="#fff" stroke-width="7"/>${ORDER.map(ring).join('')}<g fill="var(--glass)" fill-opacity=".08" stroke="var(--glass)" stroke-width="3" stroke-linejoin="miter">${wall.map(w => `<path d="${path(w, 1)}"/>`).join('')}</g><path d="${[-3, -1, 1, 3].map(x => path([[x, 0, 10], [x, 3, 10]])).join('')}" stroke="var(--glass)" stroke-opacity=".6" stroke-width="2"/></svg>${ORDER.map(zone).join('')}</div>
      <div class="log"><div><h2>${sum ? $t('За неделю {x}', { x: sum + ' ' + $n(sum, 'розыгрыш|розыгрыша|розыгрышей') }) : $t('Здесь появится твоя неделя')}</h2><div class="week">${week.map((w, i) => `<div class="${i === 6 ? 'today' : ''}"><i style="--h:${Math.round(w.n / top * 100)}%" title="${w.n}"></i>${w.t}</div>`).join('')}</div></div>
      <div><h2>${$t('Теория')}</h2><p class="big">${begun ? $t('{n} из {m}', { n: begun, m: root.Topics.TOPICS.length }) : `${root.Topics.TOPICS.length} ${$n(root.Topics.TOPICS.length, 'тема|темы|тем')}`}</p><button class="link" data-view="theory">${begun ? `${$n(begun, 'тема начата|темы начаты|тем начато')}, ${$t('продолжить')}` : $t('открыть первую')}</button></div>
      <div><h2>${$t('Ошибки в квизах')}</h2><p class="big">${due || (begun ? $t('Чисто') : $t('Пока нет'))}</p>${due ? `<button class="link" data-fix>${$t('повторить {x}', { x: $n(due, 'вопрос|вопроса|вопросов') })}</button>` : ''}</div>
      <div><h2>${$t('На слух')}</h2><p class="big">${heard ? $t('{n} из {m}', { n: heard, m: root.EarsCore.ORDER.length }) : `${root.EarsCore.ORDER.length} ${$n(root.EarsCore.ORDER.length, 'упражнение|упражнения|упражнений')}`}</p><button class="link" data-view="ears">${heard ? $t('продолжить') : $t('закрыть глаза и слушать')}</button></div></div>`;
    level(box, cfg);
  }
  // The switch changes in place: the screen does not blink and the focus stays.
  function level(box, cfg) { const L = root.Levels, w = box.querySelector('.level .what'), p = L.of(cfg.level, cfg.own); if (!w) return; box.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', b.dataset.level === cfg.level)); w.textContent = `${$t(L.AIDS[p.aid].text)} ${$t(L.MODES[p.mode].text)}`; }
  root.Home = { render, level, avg, advise, key, TOPIC };
})(self);
