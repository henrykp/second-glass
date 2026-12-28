/* The rally review in words. It uses computed values, not prepared answers. */
(function (root) {
  'use strict';
  const D = root.Drills || require('./drills.js'), P = root.Physics || require('./physics.js'), I18n = root.I18n || require('./i18n.js'), { $t, num } = I18n;
  const PH = { air: 'с лёта', floor: 'после отскока, до стекла', glass1: 'после первого стекла', glass2: 'после второго стекла' };
  const m = v => $t('{n} м', { n: num(Math.round(Math.abs(v) * 10) / 10, 1) }), ph = k => $t(PH[k]), cap = s => s[0].toUpperCase() + s.slice(1);
  // A sentence about the chiquita, only if the drill offers this shot for the best contact.
  const step = (r, text) => r.best && D.setFor(r.best) === 'step' ? ' ' + $t(text) : '';
  const TIPS = {
    body: r => r.serve ? $t('Подача в корпус отнимает место для руки. Реши сразу, с какой стороны бьёшь, и сделай шаг в другую сторону.') : $t('Мяч в корпус у сетки: шаг в сторону, ракетка впереди, короткое движение без замаха.'),
    feet: 'Мяч в ноги трудно взять с лёта. Отойди на два шага назад: мяч отскочит и поднимется. Если берёшь с лёта, играй мягко и глубоко.',
    wide: 'Обводка: шаг в сторону решётки и ракетка вперёд. Сопернику открыт коридор, поэтому держись на полшага ближе к той линии, где мяч.',
    first: 'На выходе к сетке остановись до удара соперника. Первый воллей играй вглубь: он нужен, чтобы дойти до сетки, а не выиграть очко.',
    short: 'Короткая свеча опускается близко к сетке. Подойди под мяч боком и атакуй. Плоский смэш проще: бей его между соперниками. Топспин-смэш труднее: бей его прямо перед собой, тогда мяч высоко отскочит и после стекла полетит обратно к сетке.',
    mid: 'Средняя свеча: отходи боком, а не спиной вперёд. Бандеха или вибора оставят тебя у сетки, смэш отсюда рискованнее.',
    deep: 'Свеча за спину: разворачивайся сразу. Если успеваешь под мяч, играй бандеху, если нет, пропусти его и отвечай свечой после стекла: соперники уже идут к сетке. Смэш от задней линии чаще портит розыгрыш.',
    centre2: r => $t('Мяч по центру чаще берёт тот, у кого там форхенд.') + ' ' + (r.handSide * r.sx < 0 ? $t('У тебя форхенд в центре, поэтому договорись с партнёром заранее, чьи такие мячи.') : $t('Договоритесь заранее и называйте мяч голосом.')),
    pulled: 'Партнёра вытянули к решётке, в центре открылась дыра. Сдвинься к нему: вы двигаетесь как связанные верёвкой.',
    lobPa: 'Свечу берёт партнёр. Отходи вместе с ним на ту же глубину, чтобы не остаться одному у сетки.',
    cross: 'Партнёр у самой сетки и не успевает назад. Ты видишь мяч лучше: крикни «моё», беги по диагонали и отвечай свечой после стекла, а партнёр переходит на твою сторону.',
    mine: 'Это твой мяч. Партнёр держит линию и страхует центр.',
    wall: 'Подача у бокового стекла сначала уходит от тебя, а после стекла возвращается к центру. Не прижимайся к стеклу: дай мячу отскочить и встречай его перед собой.',
    centre: r => $t('Подача к центральной линии вытягивает тебя в середину.') + ' ' + (r.handSide * r.sx < 0 ? $t('С твоей рукой это форхенд: шаг к центру и ранний замах.') : $t('С твоей рукой это бэкхенд: развернись боком заранее.')),
    weak: r => $t('Мягкая подача ложится коротко. Сделай шаг вперёд и бей на высоте пояса, пока мяч не опустился.') + step(r, 'Хороший ответ: чикита, медленный мяч в ноги. Пока соперник поднимает его, вы оба идёте вперёд.'),
    glass: 'Повернись боком, пропусти мяч мимо себя и иди вместе с ним. После стекла он быстро опускается, поэтому держись ближе к стеклу, но не вплотную.',
    close: r => $t('Отскок у самого стекла: мяч ударяется в стекло на подъёме и выходит дальше вперёд. Не прижимайся к стеклу, встречай его ближе к линии подачи.') + step(r, 'Отсюда удобно сыграть чикиту в ноги соперникам и вдвоём пойти к сетке.'),
    high: 'Соперник пробил сверху, и мяч выходит от стекла высоко и далеко вперёд. Сразу иди вперёд, встречай его перед собой на высоте плеча и играй бахаду сверху вниз. Если мяч уже опустился к поясу, играй свечу или низкий мяч в ноги.',
    fast: 'Ты вышел вперёд, и быстрый мяч прошёл мимо. Догони его и отбей в своё заднее стекло открытой ракеткой, снизу вверх: мяч перелетит через сетку. Точно прицелиться здесь нельзя, это спасение, а не атака.',
    sideBack: 'Боковое, затем заднее: мяч закручивает из угла к центру корта. Отойди от угла, пропусти мяч и бей, когда он уже летит от заднего стекла вперёд.',
    backSide: 'Заднее, затем боковое: мяч выходит из угла вперёд, к сетке, и смещается к центру. Не гонись за ним в угол, займи место там, куда он выйдет.',
    paGlass: 'Мяч уходит в стекло на стороне партнёра, поэтому бьёт партнёр. Встань на ту же глубину и закрой центр: следующий мяч может прийти туда.',
    any: 'Соперник сыграл без затей. Займи место заранее, пусти мяч перед собой и играй глубоко.',
    sideOnly: 'Мяч короткий, до заднего стекла он не долетит. Признак такого мяча: отскок ближе к линии подачи. Второго стекла не жди.',
  };
  const tip = r => { const t = TIPS[r.pair && r.variant === 'centre' ? 'centre2' : r.variant]; return typeof t === 'function' ? t(r) : $t(t); };

  /* Serve spin: what the racket did, how much the ball moved compared with the same serve without spin, and what to do about it. */
  const spinName = r => { const n = Math.round(Math.hypot(r.top, r.side)); return $t(D.SPINS[r.spinKind].name).toLowerCase() + (r.spinKind === 'flat' ? '' : ', ' + $t('{n} об/с', { n }).replace(' ', '\u00a0')); };
  function spinShift(r) {
    const t = r.best.t, base = P.simulate(r.from, P.aimTime(r.from, r.target, r.tr.events[0].t, null).v, null), a = P.at(r.tr, t), b = P.at(base, t); return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  }
  function spinNote(r) {
    const k = r.spinKind; if (k === 'flat') return $t('Вращения почти нет, мяч отскакивает предсказуемо.');
    const d = spinShift(r), cm = v => Math.round(Math.abs(v) * 20) * 5, a = [], out = r.side * r.sx > 0;
    if (cm(d.y) >= 10) a.push($t(d.y < 0 ? 'на {n} см ниже' : 'на {n} см выше', { n: cm(d.y) })); if (cm(d.x) >= 10) a.push($t(d.x < 0 ? 'на {n} см левее' : 'на {n} см правее', { n: cm(d.x) })); if (cm(d.z) >= 20) a.push($t(d.z < 0 ? 'на {n} см ближе к сетке' : 'на {n} см дальше от сетки', { n: cm(d.z) }));
    const how = { slice: 'Ракетка шла сверху вниз.', cut: 'Ракетка резко шла сверху вниз.', side: !out ? 'Ракетка шла вбок, мяч уходит в обратную сторону: от бокового стекла к центру.' : d.x * r.sx < -0.05 ? 'Ракетка шла вбок, мяч уходит в обратную сторону: к боковому стеклу, и от него отходит к центру.' : 'Ракетка шла вбок, мяч уходит в обратную сторону: к боковому стеклу.', top: 'Ракетка шла снизу вверх.' }[k];
    const todo = { slice: 'Отскок низкий: согни ноги и подставь ракетку ниже.', cut: 'Отскок низкий и медленный, а от стекла мяч падает. Согни ноги и не жди, что он сам поднимется.', side: 'Оставь запас по ширине и не спеши с замахом.', top: 'Отскок высокий и быстрый.' }[k], more = k !== 'top' ? '' : ' ' + (/glass/.test(r.best.phase) ? $t('Пропусти мяч до стекла: после него он удобнее.') : $t('Отойди назад и встречай мяч перед собой, до стекла.'));
    return `${$t(how)} ${a.length ? $t('К удобному моменту мяч был {x}, чем без вращения.', { x: a.length > 1 ? a.slice(0, -1).join(', ') + ` ${$t('и')} ` + a[a.length - 1] : a[0] }) + ' ' : ''}${$t(todo)}${more}`;
  }

  function shift(from, to) {                 // "1.2 m nearer to the net and 0.6 m more to the left"
    const dz = to.z - from.z, dx = to.x - from.x, a = [];
    if (Math.abs(dz) > 0.3) a.push($t(dz < 0 ? 'на {n} ближе к сетке' : 'на {n} дальше от сетки', { n: m(dz) }));
    if (Math.abs(dx) > 0.3) a.push($t(dx < 0 ? 'на {n} левее' : 'на {n} правее', { n: m(dx) }));
    return a.join(` ${$t('и')} `);
  }
  // Where to go from the initial position, short: for the choice buttons.
  function steps(from, to) {
    const dz = to.z - from.z, dx = to.x - from.x, a = [];
    if (Math.abs(dz) > 0.35) a.push($t(dz < 0 ? 'вперёд {n}' : 'назад {n}', { n: m(dz) })); if (Math.abs(dx) > 0.35) a.push($t(dx < 0 ? 'влево {n}' : 'вправо {n}', { n: m(dx) }));
    return a.join(', ') || $t('остаться на месте');
  }
  const goodSpot = a => { const i = (a.spots || []).findIndex(s => s.good); return i < 0 ? '' : $t('точка {n}', { n: i + 1 }); };
  function why(c, ph, body) {                      // what disturbed the hit the most
    if (!c) return $t(body ? 'Ты стоишь на пути мяча: он попал бы в тебя.' : 'Отсюда до мяча не дотянуться.');
    const p = c.parts, k = Object.keys(p).filter(x => x !== 'hand').sort((a, b) => p[a] - p[b])[0];
    if (p[k] > 0.82) return '';
    const lat = Math.abs(c.ball.x - c.player.x);
    return $t({ side: lat < 0.72 ? 'Мяч пришёл слишком близко к корпусу.' : 'До мяча пришлось тянуться.', front: c.player.z - c.ball.z < 0.3 ? 'Мяч оказался за спиной, а не перед тобой.' : 'Мяч остался слишком далеко впереди.',
      height: c.ball.y < 1 ? 'Мяч успел опуститься низко.' : 'Мяч был слишком высоко.', speed: 'Мяч здесь ещё слишком быстрый.', still: 'Ты не успел остановиться перед ударом.', room: 'Стекло мешало замаху.', body: 'Мяч прошёл вплотную к корпусу и помешал замаху.', net: 'Слишком близко к сетке: нет времени на удар.', drop: 'Мяч падал слишком круто, такой лучше бить сверху или после отскока.' }[k]);
  }
  const RES = {
    net: 'Мяч остался в сетке.', fence: 'Мяч попал в решётку на твоей половине.', own: 'Мяч отскочил от твоего стекла, но до сетки не долетел.', long: 'Мяч попал в стекло или решётку соперников без отскока.', winner: 'Соперники не дотянулись.', home: 'Мяч отскочил и сам вернулся через сетку: соперникам его не достать.',
    smash: 'Мяч завис над сеткой, соперник пробил смэш.', bandeja: 'Соперник сыграл бандеху и удержал сетку.', deepOver: 'Соперник отошёл от сетки и ударил издалека.',
    highVolley: 'Соперник сыграл с лёта выше сетки, это удобный мяч для атаки.', volley: 'Соперник сыграл с лёта на уровне сетки.', lowVolley: 'Мяч ушёл в ноги, сопернику пришлось поднимать его снизу.',
    pushed: 'Соперников отбросило назад, сетка свободна.', easy: 'Мяч отскочил высоко, соперник атакует.', floorBall: 'Соперник отбил после отскока.', feet: 'Мяч упал сопернику в ноги, ему пришлось поднимать его снизу.',
    fault: 'Соперник ошибся под давлением: мяч остался в сетке.',
    comfort: 'Соперник отбил без труда, розыгрыш продолжается.', defend: 'Соперник отбивается, преимущество у вас.', trouble: 'Соперник еле достал мяч.', counter: 'Мяч завис коротко, соперник вышел вперёд и атакует.',
  };
  const ten = v => Math.round(v * 10);
  function aimText(id, t, r) {
    const right = t.x > 0.9, left = t.x < -0.9, across = t.x * r.sx < -0.9, dir = !right && !left ? 'по центру' : across ? 'по диагонали' : 'по линии';
    return $t({ lob: t.z < -7.2 ? 'свеча {x} вглубь' : 'свеча {x}', low: 'низкий мяч {x}', chiquita: 'чикита {x}', drive: 'драйв {x}', bajada: 'бахада {x}', contra: 'контрапаред', deep: 'воллей вглубь {x}', short: 'короткий воллей {x}', punch: 'резкий воллей {x}', bandeja: 'бандеха {x}', vibora: 'вибора {x}', smash: 'смэш {x}', topspin: 'топспин-смэш {x}' }[id], { x: $t(dir) });
  }

  /* a: {ral, stand, contact|null, phase, path, shotId, target, our|null, reason} */
  function whoRow(r, by) {
    const ok = r.who === 'any' || r.who === by, me = r.best ? r.best.score : 0, pa = r.paBest ? r.paBest.score : 0, v = ok ? 1 : by === 'none' ? 0 : D.clamp((by === 'me' ? me / (pa || 1) : pa / (me || 1)) * 0.7, 0, 0.6);
    return { name: 'Чей мяч', v, text: $t(r.who === 'any' ? 'Мяч общий, удобно обоим. Главное, чтобы бил кто-то один: назовите мяч голосом.' : r.who === 'me' ? ok ? 'Верно, мяч твой.' : 'Мяч твой: тебе до него ближе и удобнее.' : ok ? 'Верно, мяч партнёра.' : 'Мяч партнёра: партнёр берёт его удобнее.') };
  }
  // The partner hit (or nobody did, although the ball was theirs): score how well you covered them.
  function reviewPartner(a) {
    const r = a.ral, hit = a.paHit, ideal = hit ? D.cover(r, hit.player, r.sx) : a.stand, me = a.meAt, d = hit ? Math.hypot(me.x - ideal.x, me.z - ideal.z) : 9, rows = [whoRow(r, 'pa')];
    const pos = hit ? D.clamp(1 - (d - 0.7) / 3.2, 0, 1) : 0, off = shift(me, ideal);
    rows.push({ name: 'Страховка', v: pos, text: !hit ? $t('Партнёр до мяча не дотянулся.') : pos > 0.85 ? $t('Ты на одной линии с партнёром и закрываешь свободную зону.') : `${$t('К удару партнёра стоило быть {x}.', { x: off || $t('ближе к белому кругу') })} ${$t(Math.abs(me.z - ideal.z) > 1.6 ? 'Вы оказались на разной глубине, между вами дыра.' : 'Открылась зона между вами или сбоку.')}` });
    const total = Math.round(100 * (hit ? 0.4 * rows[0].v + 0.6 * pos : 0.15 * rows[0].v));
    return { total, head: hit ? grade(total) : $t('Мяч не взят'), rows, tip: tip(r), best: null, ideal };
  }
  const grade = t => $t(t >= 88 ? 'Отлично' : t >= 72 ? 'Хорошо' : t >= 50 ? 'Можно лучше' : 'Есть что поправить');

  function review(a) {
    if (a.by === 'pa') return reviewPartner(a);
    // The hit to recommend from this place. The lesson plays a hold ball in the air, so a volley comes first, also if a later hit is easier.
    const r = a.ral, b = r.best, all = D.fromStand(r, a.path), top = r.hold && all.air || all.best, rows = [];
    const pos = top && b ? D.clamp(D.worth(r, top) / b.score, 0, 1) ** 0.7 : 0;
    const off = b ? shift(a.stand, b.stand) : '';
    rows.push({ name: 'Позиция', v: pos, text: pos > 0.85 ? $t(top.phase !== 'air' && D.setFor(top) === 'late' ? 'Лучшей точки нет: мяч уже за спиной.' : 'Из этой точки мяч берётся удобно.') : `${why(top, 0, all.body)} ${off ? $t('Удобнее {x}: {y}.', { x: goodSpot(a) || $t('встать'), y: off }) : ''}`.trim() });

    let tv = 0, tt;
    // No volley is possible from this place. Do not recommend the later hit.
    const deep = r.hold && top && top.phase !== 'air', keepNet = () => $t('Так ты отдаёшь сетку. Встань так, чтобы достать мяч с лёта.');
    if (a.contact) {
      // A later hit is never the correct moment for this ball, also if the volley from this place is weak.
      const late = r.hold && a.contact.phase !== 'air' && top;
      tv = top ? D.clamp(D.worth(r, a.contact) / D.worth(r, top), 0, 1) ** 0.7 * (late ? 0.4 : 1) : 0;
      const same = top && a.phase === top.phase, hit = $t('Удар {x}, {y}.', { x: ph(a.phase), y: $t((a.shotId ? D.isForehand(a.shotId, a.contact) : a.contact.fh) ? 'форхенд' : 'бэкхенд') });
      tt = a.illegal ? $t('Подачу нельзя бить с лёта: мяч обязан отскочить на твоей половине. Очко соперникам.')
        : late && deep ? `${hit} ${keepNet()}`
        : tv > 0.85 ? `${hit} ${$t('Момент выбран верно.')}`
        : same ? `${hit} ${$t(a.contact.t < top.t ? 'Поторопился на {n} с.' : 'Запоздал на {n} с.', { n: num(Math.abs(a.contact.t - top.t), 2) })}`
        : `${hit} ${why(a.contact)} ${$t('С этого места лучше бить {x}.', { x: ph(top.phase) })}`;
      if (a.illegal) tv = 0;
    } else {
      const walls = r.walls.length;
      tt = a.phase && !r.phases[a.phase] ? (a.phase === 'glass2' ? $t(walls ? 'Второго стекла не было: мяч отскочил от пола раньше.' : 'Стекла в этом розыгрыше не было.') : $t('До стекла мяч не долетел.'))
        : !top && all.body ? $t('Мяч летел прямо в тебя, ударить было нечем.')
        : a.phase && !all[a.phase] ? `${$t('{x} мяч прошёл вне досягаемости.', { x: cap(ph(a.phase)) })}${deep ? ' ' + keepNet() : top ? ' ' + $t('Отсюда получилось бы {x}.', { x: ph(top.phase) }) : ''}`
        : $t(a.whiff ? 'Взмах был, но мяча рядом не оказалось.' : 'Удара не было, мяч отскочил второй раз.');
    }
    rows.push({ name: 'Момент', v: tv, text: tt });

    let sv = null, st = '', head, best = null;
    if (a.contact && !a.illegal) {
      const mine = D.expected(r, a.contact, a.shotId, a.target, 40), opt = D.shotOptions(r, a.contact, 24); best = opt.best;
      sv = D.clamp((mine.value + 0.05) / best.value, 0, 1);
      const chance = $t('Из такого положения в корт попадают {n} из 10.', { n: ten(mine.inPlay) });
      // Options with a similar value are equal.
      const equal = opt.ids.filter(k => opt[k].value > best.value - 0.07).map(k => aimText(k, opt[k].target, r));
      const luck = sv > 0.87 && a.our.result.value < 0.32 ? $t('Решение верное, подвело исполнение.') : '';
      st = `${$t(RES[a.fault ? 'fault' : a.our.result.code === 'winner' && D.comesBack(a.our.tr) ? 'home' : a.our.result.code === 'floorBall' && a.our.result.hit.y < 0.75 ? 'feet' : a.our.result.code])} ${luck} ${chance} ` + (sv > 0.87 ? (equal.length > 1 ? $t('Здесь годились: {x}.', { x: equal.join(', ') }) : '') : $t('Надёжнее: {x}.', { x: equal.join(` ${$t('или')} `) }));
      rows.push({ name: 'Удар и цель', v: sv, text: st.replace(/ +/g, ' ').trim() });
    }
    let total = a.contact && !a.illegal ? Math.round(100 * (0.4 * pos + 0.25 * tv + 0.35 * sv)) : Math.round(40 * pos * (a.illegal ? 0.5 : 1));
    if (a.illegal) head = $t('С лёта нельзя'); else if (!a.contact) head = $t('Мяч не взят');
    else head = null;
    if (r.pair) { const w = whoRow(r, a.contact || a.whiff || a.phase ? 'me' : 'none'); rows.unshift(w); total = Math.round(total * 0.75 + 25 * w.v * (a.contact ? 1 : 0.4)); }
    head = head || grade(total);
    return { total, head, rows, tip: tip(r), best, ideal: r.pair && r.who === 'pa' && r.paBest ? D.cover(r, r.paBest.stand, r.sx) : b ? b.stand : a.stand };
  }
  /* The review of a long rally from its exchanges: { rev, r, by, shot, target, contact, our, net, fault }. rev has the review of each hit.
     The score is about the decisions: the mean of the hits, and a small part for the net. Who won the point does not change it. */
  const NET_SHARE = 0.1;
  function long(legs) {
    const n = legs.length, last = legs[n - 1], mean = legs.reduce((s, l) => s + l.rev.total, 0) / n, res = last.our && !last.illegal ? last.our.result : null;
    const hits = legs.map(l => ({ v: l.rev.total / 100, name: l.contact ? l.by === 'pa' ? $t('Партнёр: {x}', { x: aimText(l.shot, l.target, l.r) }) : cap(aimText(l.shot, l.target, l.r)) : $t('Мяч не взят'), ball: $t(l.r.name), rows: l.rev.rows }));
    let low = 0; hits.forEach((h, i) => { if (h.v < hits[low].v) low = i; });
    const won = res && res.value > 0 && (!res.hit || last.fault), end = $t(!res || res.value === 0 ? 'Очко соперников.' : won ? 'Очко ваше!' : 'Пять ударов сделано, розыгрыш остановлен.') + (res && (won || res.value === 0) ? ' ' + $t(RES[last.fault ? 'fault' : res.code]) : '');
    // The hit that changed the rally, if it was not the last one: an easy ball for the opponents before a lost point, or a very good hit before a won one.
    const value = i => legs[i] && legs[i].our ? legs[i].our.result.value : 0.5, lost = !res || res.value === 0, turn = n > 1 && (lost && value(n - 2) <= 0.3 || won && value(n - 2) >= 0.75) ? n - 1 : 0, k = legs.filter(l => l.net).length, struck = legs.filter(l => l.contact).length;
    const net = n < 2 ? null : { name: 'Сетка', v: D.clamp(k / Math.max(1, n - 1), 0, 1), text: `${$t('Сетка была вашей после {n} из {m} ударов.', { n: k, m: struck })} ${$t(k >= n - 1 ? 'Так и выигрывают очки в падле.' : 'Глубокая свеча или чикита открывает путь вперёд, а глубокий воллей помогает там остаться.')}` };
    const total = Math.round(net ? mean * (1 - NET_SHARE) + 100 * NET_SHARE * net.v : mean), by = {}; for (const l of legs) for (const r of l.rev.rows) (by[r.name] = by[r.name] || []).push(r.v); if (net) by[net.name] = [net.v];
    return { total, head: grade(total), end, turn: turn ? $t(won ? 'Удар {n} дал вам преимущество.' : 'После удара {n} преимущество ушло к соперникам.', { n: turn }) : '', hits, low, net, tip: legs[low].rev.tip, rows: Object.keys(by).map(name => ({ name, v: by[name].reduce((a, b) => a + b, 0) / by[name].length })) };
  }
  /* The advice about the timing for a full set. list: [{ v: score of the moment, best: the best phase of the ball, phase: when the user hit, null without a hit }].
     The most frequent best phase among the balls with a weak moment selects the text. */
  const TIMING = {
    air: 'Чаще бей с лёта, пока мяч перед тобой. Так ты сохраняешь сетку.', floor: 'Чаще бей сразу после отскока. Стекла этот мяч ждать не стоит.',
    glass1: 'Чаще пропускай мяч до стекла: после него он медленнее и ближе к сетке.', glass2: 'Чаще жди второго стекла: мяч сам выйдет из угла.',
    same: 'Момент ты выбираешь верно, но бьёшь рано или поздно. Встречай мяч перед собой.',
  };
  function timing(list) {
    const weak = list.filter(x => TIMING[x.best] && x.v <= 0.85), by = {}; if (!weak.length) return $t(TIMING.same);
    for (const x of weak) (by[x.best] = by[x.best] || []).push(x); const k = Object.keys(by).sort((a, b) => by[b].length - by[a].length)[0];
    return $t(by[k].filter(x => x.phase === k).length * 2 > by[k].length ? TIMING.same : TIMING[k]);
  }
  const api = { long, timing, spinName, spinNote, spinShift, steps, review, tip, PH, shift, aimText };
  root.Coach = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
