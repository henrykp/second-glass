/* Rally sequence, controls, camera and the court screen. */
(() => {
  const { V, Figure, Hand, swingAt, phaseOf, orient, ease, cl } = Figures;
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'padel.v1', G = 9.81;
  const cfg = { hand: 'left', side: 'right', foeL: 'right', foeR: 'right', spin: 'mix', level: 'easy', place: 'club', night: false, courts: true, hear: 'court', ears: {}, sound: true, mode: 'pause', drill: 'serve', variant: { serve: 'mix', double: 'mix' }, foe: 'medium', stats: {}, slot: 0, days: {}, sets: {}, view: 'home' };
  // tour: 0 the user did not complete the tour, 1 they completed or stopped it. Users from before the tour do not see it.
  cfg.tour = 0; try { const o = JSON.parse(localStorage.getItem(KEY)); if (o) { cfg.tour = 1; Object.assign(cfg, o); if (o.ui !== 2) cfg.view = 'home'; } } catch (e) { /* storage can be blocked */ }
  cfg.gfx = Gfx.read(cfg.gfx); cfg.ui = 2; delete cfg.hint; if (!Long.FOES[cfg.foe]) cfg.foe = 'medium'; const size = () => Drills.DRILLS[cfg.drill].set || 10;      // rallies in one set
  // The level gives the hint about the ball and the tempo, see levels.js. cfg.mode is the tempo of the next rally; the rally in progress keeps its own in S.mode, because its pauses are already planned.
  { const v = Levels.read(cfg); cfg.level = v.level; cfg.own = v.own; cfg.mode = Levels.of(cfg.level, cfg.own).mode; }
  const aid = () => Levels.of(cfg.level, cfg.own).aid, played = () => ({ aid: aid(), mode: S.mode });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* not critical */ } };

  const { MODES, LEVELS, AIDS } = Levels;
  const PHASE_BTN = [['air', 'С лёта'], ['floor', 'После пола'], ['glass1', 'После стекла'], ['glass2', 'После двух']];
  const INTRO = {
    serve: 'Соперник подаёт в твой квадрат. Следи за ракеткой: какое у мяча вращение и дойдёт ли он до бокового стекла?',
    back: 'Мяч дойдёт до заднего стекла. По месту отскока пойми, далеко ли он выйдет, и встань там. Высокий мяч можно атаковать бахадой, а мяч за спиной спасает контрапаред.',
    double: 'Мяч летит в твой угол. Пойми, какое стекло будет первым, и встань там, куда он выйдет.',
    net: 'Соперники бьют от стекла: в корпус, в ноги или мимо. Брать с лёта или дать отскочить?',
    over: 'Над тобой свеча. По её глубине реши: атаковать, удержать сетку бандехой или отойти.',
    pair: 'Сначала пойми, чей это мяч. Если партнёра, закрой пустое место.',
    long: 'Целый розыгрыш: приём подачи, выход к сетке и игра у сетки, до пяти ударов вашей пары. После каждого удара соперники отвечают на то, что сделал ты.',
  };

  let world = null, dirty = 0;             // dirty: until what time the frame must be redrawn even if the rally stands still
  let S = null, time = 0, raf = 0, tab = 'play';
  const head = new Head.Head(), calm = matchMedia('(prefers-reduced-motion: reduce)'), still = () => { head.k = calm.matches ? 0 : 1; }; still(); calm.addEventListener('change', still);
  const cam = { yaw: Math.PI, pitch: 0, ox: 0, oy: 0, orbit: 0, lift: 0, back: 0, rise: 0 };
  const fig = {}; let fp = null;

  function buildPeople() {
    for (const k in fig) fig[k].remove(); if (fp) fp.remove();
    const hs = cfg.hand === 'left' ? -1 : 1;
    fig.o1 = new Figure(world.scene, { shirt: '#e8803f', shorts: '#1f2a36', skin: '#c98f6b', hair: '#2b1d16', cap: '#f4f4ee', racket: '#f0f2f0', trim: '#1f2a36', hs: 1, human: 'm03', far: true });
    fig.o2 = new Figure(world.scene, { shirt: '#e8803f', shorts: '#1f2a36', skin: '#e3b08d', hair: '#7a4a25', racket: '#dfe3e6', trim: '#1f2a36', hs: 1, human: 'a01', far: true });
    fig.pa = new Figure(world.scene, { shirt: '#8fc3f2', shorts: '#2b3a4a', skin: '#d7a17c', hair: '#3a2a20', cap: '#8fc3f2', racket: '#dfe3e6', trim: '#0d2f55', hs: 1, human: 'm04' });
    fig.me = new Figure(world.scene, { shirt: '#ffffff', shorts: '#22303f', skin: '#dba783', hair: '#4a3323', racket: '#ffffff', trim: '#1c62a8', hs, human: 'm02' });
    fp = new Hand(world.scene, '#dba783', '#ffffff', '#1c62a8', { shirt: '#ffffff', shorts: '#22303f', racket: '#ffffff', trim: '#1c62a8', hs, human: 'm02' }); fp.hs = hs;
    if (world.gfx) world.gfx.onPeople();
  }

  /* ---------- The ball before the opponent's hit ---------- */
  function preBall(r) {
    const c = r.from;
    if (r.serve) {                           // the server drops the ball and it bounces to the waist
      const h0 = 1.08, k = 0.57, v0 = Math.sqrt(Math.max(0.2, 2 * G * ((c.y - P0) / k - (h0 - P0)))), vd = Math.sqrt(v0 * v0 + 2 * G * (h0 - P0)), t1 = (vd - v0) / G, vu = vd * Math.sqrt(k), T = t1 + vu / G;
      const hx = c.x - 0.02, hz = c.z - 0.05;
      return { T, lead: 1.25, events: [{ t: -T + t1, type: 'floor', x: c.x, y: P0, z: c.z, w: [0, 0, 0] }], at(t) { const u = t + T; if (u < 0) return { x: hx, y: h0, z: hz }; if (u < t1) return { x: c.x, y: h0 - v0 * u - G * u * u / 2, z: c.z }; const w = u - t1; return { x: c.x, y: P0 + vu * w - G * w * w / 2, z: c.z }; } };
    }
    const T = 0.95, s = { x: r.partner.x + 0.62, y: 0.8, z: r.partner.z - 0.35 }, a = Physics.aimTime(s, c, T, { x: 0, y: 0, z: 0 }), tr = Physics.simulate(s, a.v, null, { maxT: T + 0.1 });
    return { T, lead: 0.4, hit: s, v: a.v, events: [], at(t) { const u = t + T; if (u >= 0) return Physics.at(tr, u); const w = -u; return { x: s.x, y: Math.max(P0, s.y + 0.4 * w - G * w * w / 2), z: s.z - 4.5 * w }; } };
  }
  const P0 = Physics.BALL.r;

  /* ---------- New rally ---------- */
  let set = { d: null, list: [] };       // set: 10 rallies of one drill, or 3 long rallies
  const wish = v => ({ side: cfg.side, hand: cfg.hand, foes: [cfg.foeL, cfg.foeR], spin: cfg.spin, variant: v || cfg.variant[cfg.drill], foe: cfg.foe }), named = o => [cfg.drill, o.side, o.hand, o.foes, o.spin, o.variant, o.foe].join();
  function build(seed, o) { const q = { seed: seed === undefined ? (Math.random() * 2 ** 31) | 0 : seed, ...o }, r = Drills.DRILLS[cfg.drill].long ? Long.start(q) : Drills.makeRally(cfg.drill, q); return { r, spots: Drills.spots(r), long: flight(r), pre: preBall(r) }; }
  const flight = r => Physics.simulate(r.from, r.v, r.spin, { maxFloor: 5, maxT: 6 });
  // The next rally is built while you read the review, so "Next" responds at once.
  let ahead = null; const later = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 1200 }) : f => setTimeout(f, 300);
  function prepare() { later(() => { const o = wish(), k = named(o); if (!S || ahead && ahead.k === k || !over() && S.st !== 'ready') return; ahead = { k, b: build(undefined, o) }; }); }
  function newRally(seed, variant) {
    if (!world) return; if (set.d !== cfg.drill || set.list.length >= size()) set = { d: cfg.drill, list: [] };
    const o = wish(variant), got = seed === undefined && ahead && ahead.k === named(o) ? ahead.b : build(seed, o), r = got.r; if (got === (ahead && ahead.b)) ahead = null;
    S = leg(got); S.run = { legs: [S] };
    fig.o1.hs = r.foes[0]; fig.o2.hs = r.foes[1]; prepare();
    cam.yaw = Math.PI; cam.pitch = -0.27; $('stage').dataset.side = cfg.side; cam.ox = cam.oy = 0; cam.back = 1; cam.back = +stepBack(); head.reset();
    panel();
  }
  /* The state of one exchange: from the hit of the opponent (t = 0) to their next hit. A drill has one exchange in a rally, a long rally has up to five.
     S is the exchange that you see, and S.run.legs has all of them. base: the time of the rally at its t = 0; cut: its own time when the next one starts. */
  function leg({ r, long, pre, spots }) {
    const q = { r, long, pre, mode: cfg.mode, st: 'ready', t: -pre.T - pre.lead, segs: [{ from: r.home, to: r.home, t0: -9, end: -9, at: () => ({ x: r.home.x, z: r.home.z, v: 0, dx: 0, dz: 0 }) }], stand: { ...r.home }, spots, base: 0, i: 0, cut: null, prev: null, tracks: {}, spot: null, target: { x: -2.4 * r.sx, z: -8.3 }, slot: cfg.slot || 0, part: null, aiming: false, by: null, paSegs: [], phase: null, contact: null, our: null, sounded: -9, swings: [], hits: [] };
    q.first = r.tr.events[0].t; q.top = 0; while (q.top < q.first && Physics.at(r.tr, q.top).vy > 0) q.top += 1 / 60; q.miss = r.tr.dur; return q;
  }
  // Do f for a different exchange of the same rally.
  const within = (q, f) => { const was = S; S = q; try { return f(); } finally { S = was; } };
  // The time before this exchange belongs to the previous one.
  const before = (f, t) => { const p = S.prev; return within(p, () => f(t + p.cut)); };
  const meAt = t => { if (t < 0 && S.prev) return before(meAt, t); let s = S.segs[0]; for (const q of S.segs) if (q.t0 <= t) s = q; const p = s.at(t); p.run = Math.hypot(p.x - s.from.x, p.z - s.from.z); return p; };
  const livePath = () => ({ t0: S.r.read, end: S.segs[S.segs.length - 1].end, at: meAt });
  function moveTo(p, t0) {
    const now = meAt(t0); S.segs = S.segs.filter(s => s.t0 < t0); S.segs.push(Drills.makePath({ x: now.x, z: now.z }, p, t0, now.v * 0.4)); S.stand = p; if ((S.r.back || S.r.long && !S.r.serve) && !S.paBusy) sendPartner(Drills.cover(S.r, p, -S.r.sx), t0 + 0.15);
  }

  function sendPartner(to, t0) { const n = partnerAt(t0); S.paSegs = S.paSegs.filter(s => s.t0 < t0); S.paSegs.push(Drills.makePath({ x: n.x, z: n.z }, to, t0, (n.v || 0) * 0.4)); }
  const setNow = () => S.plan && (S.st === 'freezeB' || S.mode === 'pause' || S.committed) ? Drills.setFor(S.plan) : setLive();
  /* Without pauses, the buttons must show the shot that a press gives. First: the best contact that is still ahead from this position,
     so the names do not change while the ball passes the player or rises off the glass. From 0.2 s before it: the contact of a press now. */
  function setLive() {
    const r = S.r; if (S.st !== 'fly' || S.t < (r.lob ? S.top : S.first)) return Drills.setAhead(r, S.t >= S.first, S.t);
    let c = null;
    if (S.dueFor !== S.segs.length) { S.dueFor = S.segs.length; S.due = Drills.fromStand(r, livePath()); }
    // A lob: until its highest point the user reads its depth, so the names do not tell that it is short.
    if (S.t < S.first) { c = S.due.air; if (!c || c.t < S.t + 0.2) c = contactNow() || c; const k = c && Drills.setFor(c); return k === 'near' ? k : Drills.setAhead(r, false, S.t); }
    for (const ph of ['floor', 'glass1', 'glass2']) { const d = S.due[ph]; if (d && d.t > S.t && (!c || Drills.worth(r, d) > Drills.worth(r, c))) c = d; }
    if (!c || c.t < S.t + 0.2) c = contactNow() || c; return c ? Drills.setFor(c) : Drills.setAhead(r, true, S.t);
  }
  // The contact that a press on Space gives now.
  function contactNow() { const c = Drills.bestContact(S.r.tr, S.t + 0.04, Math.min(S.miss, S.t + 0.2), livePath(), S.r.handSide); if (c) c.phase = Drills.phaseAt(S.r, c.t) || 'floor'; return c; }
  // The shot that the user selected: now, and for the contact c.
  const shotNow = () => Drills.SETS[setNow()][S.slot], shotAt = c => Drills.shotsFor(c)[S.slot];
  // Until the user picks a target, it follows the shot.
  // S.part: a part of the court that the user selected; its point follows the shot. S.aimed: an exact point from a click.
  // A hit into the own glass has no aim: no target step, no target on the court, and the target keys do nothing.
  const noAim = () => !!Drills.SHOTS[S.plan ? shotAt(S.plan) : shotNow()].glass;
  function autoAim() {
    if (noAim()) { S.target = { ...Drills.AIMS[S.plan ? shotAt(S.plan) : shotNow()][0] }; return; } if (S.aimed) { S.target = { ...S.aimed }; return; } if (S.part !== null) { const c = S.plan; S.target = Drills.partAim(S.part, c ? shotAt(c) : shotNow(), S.r, c); return; } const a = Drills.SHOTS[S.plan ? shotAt(S.plan) : shotNow()].aim; S.target = { x: a[0] * S.r.sx, z: a[1] };
  }
  const mine = () => S.by === 'me' ? S.contact : null;

  /* ---------- Where everybody is at time t ---------- */
  function ballAt(t) {
    if (!S || t < -S.pre.T - S.pre.lead - 0.3) return null;
    if (t < 0) return S.pre.at(t);
    if (!S.our || t < S.contact.t) return Physics.at(S.long, t);
    const u = t - S.contact.t; if (S.reply && u > S.our.result.hit.t) return Physics.at(S.reply, u - S.our.result.hit.t);
    return Physics.at(S.our.tr, u);
  }
  function oppAt(i, t) {
    if (t < 0 && S.prev) return before(q => oppAt(i, q), t); const r = S.r;
    if (!S.our || t <= S.contact.t) { const o = r.opps[i], p = Drills.oppsAt(r, Math.max(0, t))[i]; p.run = o.to ? Math.hypot(p.x - o.x, p.z - o.z) : 0; return p; }
    if (!S.oppPath[i]) return { ...Drills.oppsAt(r, t)[i], run: 0 };
    const q = S.oppPath[i].at(t); q.run = Math.hypot(q.x - S.oppPath[i].from.x, q.z - S.oppPath[i].from.z); return q;
  }
  /* ---------- Players ---------- */
  const UPF = { x: 0, z: -1 }, DOWNF = { x: 0, z: 1 }, gone = { x: 0, y: 1, z: 0 };
  // The tilt of the racket face; a bajada goes from high to low.
  const face = id => id === 'lob' ? { open: 0.9 } : id === 'bajada' ? { open: 0.04, cut: 0.45 } : id === 'contra' ? { open: 0.75 } : id === 'topspin' ? { open: 0.18, cut: -1 } : id === 'chiquita' ? { open: 0.32, cut: 0.2 } : { open: 0.18 };
  // A hit of our pair for the player model: a hit into the own glass turns the body around.
  const stroke = (c, id, target) => ({ aim: Drills.SHOTS[id].glass ? { x: 0, z: 1 } : dirTo(c.ball, target || S.target), fh: Drills.isForehand(id, c), over: Drills.isOver(c), shot: id, ...face(id) });
  // Swings of a player: the opponent's hit at the start, the partner's hit before it, our hit and the reply.
  function swingsOf(k) {
    const r = S.r, L = [], mk = (t, contact, aim, o) => ({ t, contact, aim, ...o });
    if (S.prev) L.push(...earlier(k)); else if (k === 'o1') L.push(mk(0, r.from, r.v, { cut: r.spinKind ? Drills.clamp(-r.top / 34, -1, 1) : 0, wipe: r.spinKind ? Drills.clamp(Math.abs(r.side) / 32, 0, 1) : 0, open: r.serve ? r.spinKind ? Drills.clamp(0.22 - r.top / 70, 0.05, 0.7) : 0.3 : r.lob ? 0.95 : 0.12, air: !r.back && !r.serve }));
    if (k === 'pa' && !S.prev && S.pre.hit) L.push(mk(-S.pre.T, S.pre.hit, S.pre.v, { air: r.back }));
    if (k === 'pa' && S.by === 'pa') L.push(mk(S.contact.t, S.contact.ball, null, { air: S.phase === 'air', ...stroke(S.contact, S.shot) }));
    if (k === 'pa' && !S.by && S.paPlan) { const o = S.paPlan.opts[14].best; L.push(mk(S.paPlan.t, S.paPlan.ball, null, { air: S.paPlan.phase === 'air', ...stroke(S.paPlan, o.id, o.target) })); }
    if (k === 'me') { const c = S.by === 'me' ? S.contact : S.by ? null : S.plan, shot = c && (S.by ? S.shot : shotAt(c)); if (c) L.push(mk(c.t, c.ball, null, { air: S.phase === 'air', ...stroke(c, shot), ...(over() ? null : S.go) })); else if (!S.by && S.guess && S.guess.glass && S.guess.back === undefined) L.push(S.guess); }
    const h = S.our && S.our.result.hit; if (h && k === (h.i ? 'o2' : 'o1')) L.push(mk(S.contact.t + h.t, h, S.reply ? dirTo(h, S.replyTo) : DOWNF, { air: /olley|smash|bandeja|Over/.test(h.code), fh: h.fh, start: S.contact.t, ...(S.replyLob ? { open: 0.95 } : null) }));
    // adjacent swings do not overlap: the first has time to end, the second starts from the same stance
    for (let i = 1; i < L.length; i++) { const d = L[i].t - L[i - 1].t, m = L[i - 1].t + d * 0.45; if (d < 1.95) L[i - 1].to = m; L[i].start = Math.max(d < 1.95 ? m : L[i].t - 1, L[i].start === undefined ? -99 : L[i].start); }
    return L;
  }
  // Swings of the previous exchange that can still be visible: the last hit of our pair and the hit of the opponent that starts this exchange.
  const earlier = k => { const p = S.prev, c = p.cut, back = v => v === undefined ? v : v - c; return within(p, () => track(k)).swings.filter(w => w.t > c - 1.5).map(w => ({ ...w, t: w.t - c, start: back(w.start), to: back(w.to) })); };
  const dirTo = (a, b) => ({ x: b.x - a.x, z: b.z - a.z });
  // The step track is rebuilt only when the player's plan changes.
  function track(k) {
    const T = S.tracks, c = S.contact, L = k === 'me' ? S.segs : k === 'pa' ? S.paSegs : null, end = L && L.length ? L[L.length - 1] : null, aim = k === 'me' && (S.plan || c), key = [L ? L.length : 0, end ? end.t0 : 0, end && end.to ? end.to.x : 0, c ? c.t : 0, k === 'me' && S.plan ? S.plan.t : 0, aim ? S.target.x : 0, aim ? S.target.z : 0, S.by, S.slot, over(), k === 'me' && !!S.guess && !!S.guess.glass && S.guess.back === undefined, S.replyTo ? S.replyTo.x : 0, !!S.replyLob].join();
    const old = T[k]; if (old && old.key === key) return old;
    const r = S.r, mine = k === 'me' || k === 'pa', i = k === 'o2' ? 1 : 0, sw = swingsOf(k), pos = k === 'me' ? meAt : k === 'pa' ? partnerAt : t => oppAt(i, t), hs = k === 'me' ? r.handSide : k === 'pa' ? 1 : r.foes[i];
    const hits = sw.map(w => { const lat = (w.contact.x - pos(w.t).x) * (mine ? 1 : -1), over = w.over === undefined ? w.contact.y > Drills.OVER : w.over; w.s = over || w.fh || w.fh === undefined && Math.abs(lat) < 0.1 ? hs : w.fh === false ? -hs : Math.sign(lat); return { t: w.t, s: w.s, aim: w.aim, over, air: !!w.air }; });
    const h = S.our && S.our.result.hit, splits = mine ? (S.prev ? [] : [0]).concat(h ? [c.t + h.t] : []) : c ? [c.t] : [];
    const tr = Motion.bake({ t0: S.prev ? 0 : -S.pre.T - S.pre.lead - 0.1, init: S.prev && carry(k), t1: Math.max(S.miss + 1, S.end || 0) + 0.2, hs, pos, look: t => ballAt(t) || r.from, base: mine ? UPF : DOWNF, k: mine ? 0.55 : 0.62, splits, hits }); tr.key = key; tr.swings = sw; if (old && !over() && S.st !== 'ready') { tr.old = old; tr.at = S.t; } return T[k] = tr;
  }
  // The body at the end of the previous exchange.
  const carry = k => { const c = S.prev.cut; return within(S.prev, () => ({ p: pose(k, c).slice(), hop: track(k).hop - c })); };
  // The plan changed on the move (new position, swing on Space): the steps blend from the old track into the new one in 0.2 s.
  function flow(tr, t) {
    const p = Motion.sample(tr, t).slice(), u = tr.old && !over() ? (t - tr.at) / 0.2 : 1; if (u >= 1) { tr.old = null; return p; } const o = flow(tr.old, t), w = 1 - ease(cl(u));
    for (let i = 0; i < Motion.CH; i++) { let d = o[i] - p[i]; if (i === 6 || i === 7 || i === 14 || i === 19) d -= Math.round(d / 2 / Math.PI) * 2 * Math.PI; p[i] += d * w; } return p;
  }
  const pose = (k, t) => { const tr = track(k); return tr.old ? flow(tr, t) : Motion.sample(tr, t); };
  const here = (k, t) => { const p = pose(k, t); return { x: p[0], z: p[1], v: Math.hypot(p[2], p[3]), bob: p[8], ax: p[4], az: p[5], lift: p[12] - p[17] }; };
  function people(t, review) {
    const b = ballAt(t) || S.r.from, serving = S.r.serve && t < -S.pre.T + 0.35;
    for (const k of ['o1', 'o2', 'pa', 'me']) {
      const on = k !== 'me' || review || cfg.eye === 'back', mir = !on && !!world.gfx && world.gfx.set.reflect; fig[k].show(on); if (k === 'me') world.self = mir ? fig.me.bodies : null; if (!on && !mir) continue; if (k === 'me' && on) fig.me.ghost(!review && spotsOn()); const tr = track(k); let sw = null; for (const w of tr.swings) if (!sw || t >= w.start) sw = w; if (k === 'me' && S.guess && !over() && (!sw || sw.t < 0 && t >= S.guess.start)) sw = S.guess;
      let hold = null; if (k === 'o1' && serving) { const q = S.pre.at(Math.min(t, -S.pre.T)); hold = q && { p: V(q.x, q.y - 0.03, q.z), k: 1 - ease(cl((t + S.pre.T) / 0.3)) }; }
      const p = pose(k, t); if (k === 'me' && S.whiffT && !S.committed && !over()) { const hs = S.r.handSide * S.whiff.s; sw = { t: S.whiffT + 0.12, start: S.whiffT, u0: S.whiff.u0, contact: { x: p[0] + hs * 0.6, y: 0.95, z: p[1] - 0.45 }, aim: UPF, s: hs }; }
      fig[k].update(p, t, sw, b, hold);
    }
  }
  function partnerAt(t) { if (t < 0 && S.prev) return before(partnerAt, t); const r = S.r; let s = null; for (const q of S.paSegs) if (q.t0 <= t) s = q; if (!s) return { ...r.partner, v: 0, run: 0 }; const q = s.at(t); q.run = Math.hypot(q.x - s.from.x, q.z - s.from.z); return q; }

  /* ---------- The hit ---------- */
  function strike(c, phase, by) {
    S.by = by || 'me'; S.contact = c; S.phase = c.phase = phase;
    if (S.by === 'pa') { const o = Drills.shotOptions(S.r, c, 14).best; S.shot = o.id; S.target = o.target; } else S.shot = shotAt(c); S.illegal = S.r.serve && c.t < S.first;
    const high = S.shot === 'lob' || Drills.SHOTS[S.shot].glass;
    S.our = struck(c, S.shot, S.target); const h = S.our.result.hit, base = S.our.opps, t = c.t, deep = Drills.foesBack(S.r, c, base);
    S.oppPath = base.map((o, i) => {
      if (h && h.i === i) { const p = Drills.replyFrom(o, h, S.r.foes[i]); h.fh = p.fh; return Drills.makePath(o, p, t + p.wait, 0, { v: p.v, a: 24 }); }
      const back = high && S.our.result.value > 0; return Drills.makePath(o, { x: S.r.long && h ? Long.aside(o, Drills.replyFrom(base[h.i], h, S.r.foes[h.i])) : o.x, z: deep ? o.z : back ? Math.max(-7, o.z - 2.4) : Math.min(o.z + 0.4, -2.8) }, t + 0.35, 0, { v: 3, a: 7 });
    });
    if (S.r.long) onward(h); else {
    if (h) { S.replyTo = { x: S.r.sx * (h.i ? 2.4 : -2.4), z: 7.2 }; const fast = h.y > 1.5 && !deep; S.reply = Physics.simulate(h, Physics.aimClear(h, S.replyTo, fast ? 0.1 : 0.35, fast ? 25 : 14, { x: 0, y: 0, z: 0 }).v, null, { maxFloor: 5 }); }
    // after a lob or a chiquita the pair goes to the net, otherwise it returns to base. After a contrapared it stays back, because a hard overhead can follow
    const go = (Drills.SHOTS[S.shot].go || deep) && !Drills.SHOTS[S.shot].glass && S.our.result.value > 0.4, z = go ? 3.2 : 7.6;
    S.segs = S.segs.filter(s => s.t0 <= t); const p = meAt(t); if (S.by === 'me' || S.r.back && go) S.segs.push(Drills.makePath({ x: p.x, z: p.z }, { x: S.r.back ? Drills.clamp(p.x, -3.2, 3.2) : S.r.sx * 2.4, z }, t + 0.3, 0)); if (go) { const q = partnerAt(t); sendPartner({ x: S.r.back ? q.x : S.r.partner.x, z }, t + 0.3); }
    }
    S.think = S.by === 'me' && !S.illegal ? Drills.shotSteps(S.r, c, 24) : null; const res = S.our.result, land = S.our.tr.events[0], back = h ? null : Drills.comesBack(S.our.tr); S.end = t + (S.illegal ? 0.9 : h ? h.t + 0.55 : back ? Math.min(3.4, back.t + 0.3) : Math.min(2.6, (S.our.tr.events[1] || land || { t: 1 }).t + 0.35)); S.st = 'out';
    S.dist = res; panel();
  }
  /* A long rally: both players of our pair move together, and the opponent answers this hit. The next ball is made in small steps while this ball flies.
     After the fifth hit of our pair the reply only shows the end of the rally. */
  function onward(h) {
    const r = S.r, c = S.contact, t = c.t, to = Long.after(r, c, S.shot, S.our), p = meAt(t), last = S.i + 1 >= Long.MAX || S.illegal; S.net = to.net;
    S.segs = S.segs.filter(s => s.t0 <= t); S.segs.push(Drills.makePath({ x: p.x, z: p.z }, to.me, t + 0.3, 0)); sendPartner(to.pa, t + 0.3); if (!h) return;
    S.replyTo = { x: r.sx * 2.4, z: 7.2 }; if (last) { S.reply = Physics.simulate(h, Physics.aimClear(h, S.replyTo, 0.35, 14, { x: 0, y: 0, z: 0 }).v, null, { maxFloor: 5 }); return; }
    S.cut = t + h.t; const at = f => { const q = f(S.cut); return { x: q.x, z: q.z }; }; S.grow = growth({ ral: r, contact: c, shot: S.shot, our: S.our, me: at(meAt), pa: at(partnerAt), opps: [0, 1].map(i => at(q => oppAt(i, q))) });
  }
  function* growth(o) { const g = Long.next(o); let q = g.next(); while (!q.done) { yield null; q = g.next(); } const v = q.value; if (v.miss) return v; yield null; const spots = Drills.spots(v.ral); yield null; return { r: v.ral, spots, long: flight(v.ral) }; }
  // One step of the next ball. all: finish it now, because the opponent hits.
  function grow(all) {
    if (!S.grow) return; let q; do q = S.grow.next(); while (all && !q.done); if (!q.done) return; const v = q.value; S.grow = null; S.evs = null;
    if (v.miss) { S.fault = true; S.reply = v.miss; S.end = S.cut + Math.min(1.1, (v.miss.events[1] || { t: 1 }).t + 0.2); S.cut = null; } else { S.born = v; S.reply = v.long; S.replyTo = v.r.target; S.replyLob = v.r.lob; }
  }
  // The opponent hits: the next exchange starts from the places where everybody is now.
  function advance() {
    grow(true); if (S.cut === null) return; const p = S, q = leg({ ...p.born, pre: { T: p.cut - p.contact.t, lead: 0.5, events: [], at: t => within(p, () => ballAt(t + p.cut)) } });
    q.mode = p.mode; q.prev = p; p.after = q; q.run = p.run; q.i = p.i + 1; q.base = p.base + p.cut; q.t = p.t - p.cut; q.st = 'fly'; q.run.legs.push(q); p.end = p.cut; tell(); recall(-p.cut); S = q; cam.ox = cam.oy = 0; panel();
  }
  // The figures limit the speed of the hands between two frames, so their memory needs the time of the new exchange.
  function recall(d) { for (const k in fig) { const f = fig[k]; f.mem.t += d; if (f.h) { f.h.t += d; f.h.apT += d; } } if (fp.mem) fp.mem.t += d; if (fp.h) fp.h.t += d; }
  // The exchange at the moment t of the full rally, for the replay.
  function seek(t) { const L = S.run.legs; let q = L[0]; for (const l of L) if (l.base <= t + 1e-9) q = l; q.t = t - q.base; if (q !== S) { q.playing = S.playing; recall(S.base - q.base); S = q; S.pathKey = S.zoneKey = null; } }
  // The result of the hit is known slightly before the contact: the sound is queued in advance and is not late. The hit itself uses the same answer.
  function struck(c, shot, target) { const k = [c.t, shot, target.x, target.z].join(), q = S.early; if (q && q.k === k) return q.our; const our = Drills.hitBall(S.r, c, shot, target, S.r.seed ^ Math.round(c.t * 1000)); S.early = { k, our }; return our; }
  function foresee() {
    const c = S.committed ? S.plan : S.paPlan; if (S.st !== 'fly' || !c || c.t - S.t > 0.35 * rate()) return null;
    if (S.committed) return { contact: c, by: 'me', shot: shotAt(c), our: struck(c, shotAt(c), S.target) };
    const o = Drills.shotOptions(S.r, c, 14).best; return { contact: c, by: 'pa', shot: o.id, our: struck(c, o.id, o.target) };
  }
  function partnerTakes(t0 = S.r.read) { S.paBusy = true; S.paPlan = S.r.paBest; S.guess = null; if (S.paPlan) { Drills.shotOptions(S.r, S.paPlan, 14); sendPartner(S.paPlan.stand, t0); } }
  function planned() {                       // tempo with pauses: the decision is made, compute the meeting with the ball
    const pa = S.phase === 'pa'; if (pa) partnerTakes(); moveTo(S.stand, S.r.read);
    if (pa) { S.plan = null; S.st = 'fly'; S.freezeAt = 1e9; cam.ox = cam.oy = 0; panel(); return; }
    const c = Drills.fromStand(S.r, livePath())[S.phase]; S.plan = c || null; if (c) autoAim(); S.go = { start: S.t }; S.st = 'fly'; S.freezeAt = c ? Math.max(S.r.read + 0.05, c.t - 0.3) : 1e9; cam.ox = cam.oy = 0; panel();
  }
  function swing() {                         // slow motion and real time: swing on Space
    if (S.st !== 'fly' || S.whiffT && S.t < S.whiffT + 0.45) return;
    const c = contactNow();
    const g = S.guess; S.guess = null;
    if (c) { S.go = { start: S.t, u0: g && g.fh === Drills.isForehand(shotAt(c), c) ? phaseOf(S.t, g, -1, 1) : undefined }; S.plan = c; S.phase = c.phase; S.freezeAt = 1e9; S.committed = true; autoAim(); }
    else { S.whiffT = S.t; S.whiff = { s: (g ? g.fh : true) ? 1 : -1, u0: g ? phaseOf(S.t, g, -1, 1) : undefined }; }
  }
  /* Without pauses: until you hit, the player takes the racket back early on the side where the ball will arrive, and waits. Players do the same on a court. */
  const turnFor = c => !!c && !!Drills.SHOTS[shotAt(c)].glass;
  function getReady() {
    const n = S.segs.length, was = S.guess; if (S.committed || S.whiff || S.paPlan) return;
    if (was && was.back !== undefined) { if (S.t < was.back + 0.2) return; S.guess = null; S.readyFor = 0; }      // changed their mind: first the racket returns to the ready position
    if (S.readyC && S.readyC.n === n && S.readyFor === n && S.readyC.glass === turnFor(S.readyC.c)) return;
    const c = S.readyC && S.readyC.n === n ? S.readyC.c : Drills.fromStand(S.r, livePath()).best, glass = turnFor(c), fh = c && (glass ? !c.fh : c.fh); S.readyC = { n, c, glass }; S.readyFor = n; if (!c || c.t < S.t + 0.05) return;
    if (S.guess && (S.guess.fh !== fh || S.guess.glass !== glass)) { S.guess.back = S.t; return; }
    S.guess = { t: c.t, contact: c.ball, ball: c.ball, lob: c.lob, over: Drills.isOver(c), phase: c.phase, player: c.player, glass, aim: glass ? { x: 0, z: 1 } : dirTo(c.ball, S.target), air: c.phase === 'air', open: 0.18, fh, s: fh ? S.r.handSide : -S.r.handSide, held: -0.2, start: S.guess ? S.guess.start : S.t };
  }
  function confirmShot() { if (S.st === 'freezeB') { S.st = 'fly'; S.committed = true; S.freezeAt = 1e9; cam.ox = cam.oy = 0; panel(); } }

  /* ---------- Time step ---------- */
  // The best shot for the review is searched in small pieces in each frame while the ball flies: the answer is ready for the review and no frame stalls.
  function think() { if (!S.think) return; const t = performance.now(); while (performance.now() - t < 2) { const n = S.think.next(); if (n.done || n.value) { S.think = null; return; } } }
  // now: the time of the frame start; S.t belongs to it, and the sound counts from it
  function step(dt, now) {
    if (!S) return; if (S.st === 'out') { think(); grow(); } if (S.i) marks(); const pause = S.mode === 'pause';
    if (S.st === 'fly' || S.st === 'pre' || S.st === 'out') {
      S.t += dt * rate();
      if (S.st === 'pre' && S.t >= 0) { S.st = 'fly'; panel(); }
      if (pause && S.st === 'fly' && !S.asked && S.t >= S.r.read) { S.t = S.r.read; S.asked = true; S.st = 'freezeA'; panel(); }
      if (!pause && S.r.pair && !S.paBusy && (S.r.long ? S.r.who === 'pa' : S.r.who !== 'me') && S.t >= S.r.read) partnerTakes();
      if (!pause && S.r.long && S.r.who === 'any' && S.st === 'fly' && !S.paBusy && !S.committed && !S.whiff && S.spot !== null && S.spots[S.spot].cover && S.t >= S.r.read && S.r.paBest.t > S.t + 0.3) partnerTakes(S.t);      // a shared ball: the user went to cover, so the partner hits
      if (S.st === 'fly' && S.paPlan && !S.committed && S.t >= S.paPlan.t) strike({ ...S.paPlan, player: partnerAt(S.paPlan.t) }, S.paPlan.phase, 'pa');
      if (!pause && S.st === 'fly' && S.t >= S.r.read) getReady();
      if ((S.st === 'fly' || S.st === 'pre') && !pause && S.setShown !== setNow()) panel();
      if (S.st === 'fly' && S.plan && !S.committed && S.t >= S.freezeAt) { S.t = S.freezeAt; S.st = 'freezeB'; panel(); }
      if (S.st === 'fly' && S.plan && S.committed && S.t >= S.plan.t) strike(S.plan, S.phase);
      if (S.st === 'fly' && S.t > S.miss + 0.35) finish();
      if (S.st === 'out' && S.cut !== null && S.t >= S.cut) advance(); else if (S.st === 'out' && S.t >= S.end) finish();
    } else if (S.st === 'review' && S.playing) {
      S.t += dt * rate(); if (S.t >= S.end) { if (S.after) seek(S.base + S.t); else { S.t = S.end; S.playing = false; syncPlay(); } } scrub();
    }
    hear(now);
  }
  const rate = () => over() ? 0.7 : MODES[S.mode].rate;
  // Contacts in order: the scene and the sound read them. f: a hit that is about to happen.
  const events = f => { const x = f || S; return SoundEvents.timeline({ seed: S.r.seed, pre: S.pre, from: S.r.from, v: S.r.v, spin: S.r.spin, long: S.long, foeShot: S.r.serve ? 'serve' : S.r.lob ? 'lob' : S.r.back ? 'defence' : 'drive', contact: x.contact, our: x.our, by: x.by, shot: x.shot, reply: S.reply }); };
  function allEvents() { if (!S.evs || S.evs.our !== S.our) { S.evs = events(); S.evs.our = S.our; } return S.evs; }
  /* The listener's head. In a rally it is where your player stands and looks where the camera looks. In a replay the camera is far away, so the ears are nearer to the court: otherwise everything would be equally quiet. */
  const CLOSER = 0.4;
  function listener(t) {
    const c = world.cam; c.updateMatrixWorld(); if (over()) return SoundSpace.head(c.matrixWorld.elements, { x: c.position.x * CLOSER, y: c.position.y * CLOSER, z: c.position.z * CLOSER });
    const m = meAt(t); return SoundSpace.head(c.matrixWorld.elements, cfg.eye === 'back' ? { x: m.x, y: EYE, z: m.z } : { x: m.x, y: c.position.y - cam.rise, z: m.z });
  }
  function ear(e) {
    const head = listener(e.t), mine = e.who === 'me' && !over(); if (e.at === 'mouth') { const q = e.who === 'me' ? meAt(e.t) : here(e.who, e.t); if (mine) return { head, dry: true, pos: { x: head.x + head.fx * 0.1 - head.ux * 0.12, y: head.y + head.fy * 0.1 - head.uy * 0.12, z: head.z + head.fz * 0.1 - head.uz * 0.12 } }; return { head, pos: { x: q.x, y: 1.55, z: q.z } }; }
    const pos = { x: e.x, y: e.y, z: e.z }, who = ['o1', 'o2', 'pa'].filter(k => k !== e.who).map(k => here(k, e.t)); return { pos, head, shade: SoundSpace.shade(pos, head, who) };
  }
  // Until what time the future is decided: sounds are not prepared beyond a pause or beyond the user's own hit.
  const finale = () => { const q = S.run.legs[S.run.legs.length - 1]; return q.base + q.end; };
  function known() {
    if (over()) return S.end; if (S.st === 'out') return S.cut === null ? S.end : S.cut; let u = S.miss + 0.35; if (S.mode === 'pause' && !S.asked) u = Math.min(u, S.r.read);
    if (S.plan && !S.committed) u = Math.min(u, S.freezeAt); const c = S.committed ? S.plan : S.paPlan; return c ? Math.min(u, c.t) : u;
  }
  /* Movement sounds of all four players: steps from the tracks that move the figures, breaths on hits, the ball near the head, breathing. Computed again only when somebody's plan changes. */
  const ALL = ['me', 'pa', 'o1', 'o2'];
  function moves(ball) {
    const T = ALL.map(track), key = T.map(q => q.key).join('|') + [ball.length, over()]; if (S.mv && S.mv.key === key) return S.mv.L; const seed = S.r.seed, L = [], end = S.after ? S.cut : Math.max(S.miss + 1, S.end || 0), t0 = S.prev ? 0 : -S.pre.T - S.pre.lead;
    ALL.forEach((k, i) => L.push(...SoundMove.feet(T[i].steps, k, seed))); L.push(...SoundMove.strokes(ball));
    const hits = ball.filter(e => e.kind === 'hit'), mine = hits.filter(e => e.who === 'me').map(e => e.t); if (!mine.length && S.plan) mine.push(S.plan.t); if (S.tired === undefined) S.tired = Math.min(0.36, 0.12 + 0.03 * set.list.length);
    L.push(...SoundMove.passes(ballAt, t => { const p = meAt(t); return { x: p.x, y: EYE, z: p.z }; }, 0, end, hits.map(e => e.t), seed), ...SoundMove.breath(t => { const p = Motion.sample(T[0], t); return Math.hypot(p[2], p[3]); }, t0, end, mine, S.tired, seed)); S.mv = { key, L }; return L;
  }
  /* The sound gets the time of the full rally, so its schedule does not see a border between two exchanges. The hit of the opponent is the end of an exchange and the start of the next one: it sounds one time.
     own: the sounds of S. get(q): the sounds of the next exchange, which a replay has already. */
  function joined(own, get) {
    const q = S.after, more = q && over() ? within(q, get) : null; if (!S.r.long) return own; const c = S.join = S.join || new Map(), old = c.get(get); if (old && old.own === own && old.more === more && old.cut === S.cut) return old.L;
    const put = (q, L) => L.filter(e => (!q.prev || e.t > 1e-6 && e.id !== 'foe:hit') && (q.cut === null || e.t <= q.cut + 1e-6)).map(e => ({ ...e, id: q.i + '/' + e.id, t: e.t + q.base, leg: q })), L = put(S, own).concat(more ? put(q, more) : []);
    c.set(get, { own, more, cut: S.cut, L }); return L;
  }
  const steps = () => moves(allEvents());
  function hear(now) {
    const run = S.st === 'pre' || S.st === 'fly' || S.st === 'out' || S.st === 'review' && S.playing, f = run && !S.our && foresee(); let L = allEvents();
    if (f) { if (!S.soon || S.soon.our !== f.our) { S.soon = events(f); S.soon.our = f.our; } L = S.soon; } const b = S.base, M = cfg.sound && run ? moves(L) : S.mv && S.mv.L; Sound.sync({ rally: S.run, events: joined(L, allEvents), moves: M && joined(M, steps), t: S.t + b, rate: rate(), run, until: over() ? finale() : known() + b, frame: now, ear: e => e.leg ? within(e.leg, () => ear({ ...e, t: e.t - e.leg.base })) : ear(e), head: listener(S.t) });
  }

  // The review of this exchange. It is calculated later, and again in a different language.
  function tell() {
    const r = S.r, q = S; if (!S.contact) S.end = S.miss + 0.35;
    const path = S.contact ? { t0: r.read, end: endBefore(S.contact.t), at: meAt } : livePath();
    if (S.contact) { const segs = S.segs; path.at = t => { const c = S.contact.t; if (t <= c) return meAt(t); let q = segs[0]; for (const s of segs) if (s.t0 <= c) q = s; return q.at(t); }; }
    S.told = () => within(q, () => Coach.review({ ral: r, stand: S.stand, contact: S.contact, phase: S.contact ? S.phase : S.mode === 'pause' ? S.phase : null, path, by: S.by === 'pa' || S.phase === 'pa' && !S.contact ? 'pa' : 'me', paHit: S.by === 'pa' ? S.contact : null, spots: S.spots, meAt: meAt(S.contact ? S.contact.t : S.miss), shotId: S.shot, target: S.target, our: S.our, illegal: S.illegal, whiff: S.whiff, fault: S.fault }));
  }
  // A long rally shows a short mark after each hit. The review needs some milliseconds, so it waits until the search for the best shot is ready, and in the tempo with pauses until the ball stops.
  function marks() {
    const q = S.run.legs.find(l => l.told && !l.rev); if (!q || over()) return; if (q.think) return within(q, think); if (S.mode === 'pause' && !S.asked) return; q.rev = q.told(); hud(); say(`${$t('Удар {n}', { n: q.i + 1 })}: ${q.rev.head}`);
  }
  function finish() {
    const R = S.run, L = R.legs; tell(); for (const q of L) q.rev = q.rev || q.told(); if (S.r.long) { R.told = () => Coach.long(L); R.rev = R.told(); } const rev = R.rev || S.rev;
    if (!R.again) count(rev);
    if (rev.total >= 80) Sound.play('good');
    for (const q of L) q.st = 'review'; if (L.length > 1) { recall(S.base); S = L[0]; } S.pathKey = null; S.t = A0; S.playing = true; cam.orbit = 0; cam.lift = 0; panel(); prepare();
  }
  function count(v) {
    const k = cfg.stats[cfg.drill] = cfg.stats[cfg.drill] || { n: 0, sum: 0, last: [] }, d = Home.key(new Date()); k.n++; k.sum += v.total; k.last = k.last.concat(v.total).slice(-10);
    cfg.days[d] = (cfg.days[d] || 0) + 1; for (const x of Object.keys(cfg.days).sort().slice(0, -60)) delete cfg.days[x];
    set.list.push({ v: v.total, rows: v.rows.map(r => [r.name, r.v]), when: S.run.legs.flatMap((l, i) => (v.hits ? v.hits[i].rows : v.rows).filter(r => r.name === 'Момент').map(r => ({ v: r.v, best: l.r.best && l.r.best.phase, phase: l.contact ? l.phase : null }))) });
    for (const q of S.run.legs) if (q.had) set.had = set.had ? Levels.easier(set.had, q.had) : q.had;
    if (set.list.length === size()) { const q = cfg.drill + (cfg.drill === 'long' && cfg.foe !== 'medium' ? '-' + cfg.foe : '') + Levels.tag(set.had || played()), a = cfg.sets[q] = cfg.sets[q] || []; set.prev = a[a.length - 1]; set.avg = Math.round(set.list.reduce((s, x) => s + x.v, 0) / size()); a.push(set.avg); cfg.sets[q] = a.slice(-20); }
    save();
  }
  const endBefore = t => { let e = 0; for (const s of S.segs) if (s.t0 <= t) e = s.end; return e; };

  /* ---------- Camera ---------- */
  const EYE = 1.64, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const over = () => S.st === 'review' || S.st === 'summary', LOW = matchMedia('(orientation: landscape) and (max-height: 500px)'), small = () => innerWidth <= 860 && !LOW.matches;      // LOW: a phone in landscape, as in app.css. small: the panels are at the bottom
  // The review sheet covers a part of the frame: move the court to the middle of the free space.
  function offset(c) { const [w, h] = world.box || [1, 1], b = $('sheet').getBoundingClientRect(), x = small() ? 0 : b.width / 2, y = small() ? b.height / 2 : 46; c.fov = small() ? 74 : Math.max(59, 59 * Math.min(1.25, 0.94 * h / Math.max(1, w - b.width))); c.setViewOffset(w, h, x, y, w, h); }
  // The first contact that is possible from the start place, also if it is a bad one: you can swing before the best moment.
  const soonest = () => { if (S.soonest === undefined) { let c = null; for (let t = 0.04; !c && t < S.miss; t += 0.05) c = Drills.bestContact(S.r.tr, t, t + 0.05, livePath(), S.r.handSide); S.soonest = c ? c.t : S.miss; } return S.soonest; };
  // Must the camera stand behind the player?
  const stepBack = () => Lens.wants({ mode: S.mode, st: S.st, chosen: S.spot !== null, swung: !!(S.committed || S.whiffT), left: S.mode !== 'slow' || S.spot !== null ? 0 : Math.min(soonest() - Lens.BACK.soon, (S.r.best ? S.r.best.t : S.miss) - Lens.BACK.swing) - S.t, k: cam.back });
  function camera(dt) {
    const c = world.cam;
    if (over()) {
      const a = cam.orbit, h = 0.84 + cam.lift, d = small() ? 25 : 17.4; c.position.set(Math.sin(a) * Math.cos(h) * d, 0.6 + Math.sin(h) * d, 1.6 + Math.cos(a) * Math.cos(h) * d); c.lookAt(0, 0.3, 1.75); c.fov = 54; offset(c); c.updateProjectionMatrix(); world.wide = false; return;
    }
    const back = cfg.eye === 'back', m = here('me', S.t), b = ballAt(S.t) || S.r.from, live = S.st === 'pre' || S.st === 'fly' || S.st === 'out', p = V(m.x, EYE + m.bob * 0.45, m.z);
    const hit = mine() || (S.committed ? S.plan : null); if (hit) { const u = S.t - hit.t, y = hit.ball.y; p.y -= Math.max(0, 1 - y) * 0.42 * Math.exp(-u * u / 0.06); }
    // the eyes lead the ball slightly and move to the contact point before the hit
    let g = S.st === 'out' ? b : ballAt(S.t + 0.13) || b; const held = S.st === 'freezeA' || S.st === 'freezeB', k0 = S.st === 'out' || held ? null : S.plan; if (held) g = b;   // in a pause it is most important to see the ball
    if (k0) { const w = cl((S.t - k0.t + 0.6) / 0.35); g = { x: g.x + (k0.ball.x - g.x) * w, y: g.y + (k0.ball.y - g.y) * w, z: g.z + (k0.ball.z - g.z) * w }; }
    /* The head looks at the net and turns only when the ball goes to the edge of the frame:
       the court stays in place and you can see where you stand. */
    const dx = g.x - p.x, dz = g.z - p.z, h = Math.hypot(dx, dz), off = h < 0.45 ? 0 : wrap(Math.atan2(dx, dz) - Math.PI), e = Math.atan2(g.y - p.y, Math.max(0.55, h)), see = Lens.reach(c.aspect), free = back ? 0.6 : Math.min(0.42, 0.38 * see.side);
    const ty = Math.PI + Math.sign(off) * Math.max(0, Math.min(Math.abs(off), 2.4) - free) * (back ? 0.35 : 1), base = back ? -0.26 : -0.27, low = back ? 0.5 : Math.min(0.24, 0.39 * see.up), up = back ? 0.5 : Math.min(0.46, 0.75 * see.up), eb = b.z > p.z - 6 ? Math.atan2(b.y - p.y, Math.max(0.55, Math.hypot(b.x - p.x, b.z - p.z))) - (back ? 0.7 : up + 0.02) : -9, tp = Math.max(eb, e > base + up ? e - up : e < base - low ? e + low : base);   // the decision panel takes the space at the bottom
    if (live || S.st === 'ready' || !cam.ox && !cam.oy) {     // in a pause the camera turns by itself until you look around
      const k = 1 - Math.exp(-dt * MODES[S.mode].rate * 8), lim = 7 * dt * MODES[S.mode].rate, d = wrap(ty - cam.yaw) * k; cam.yaw += Math.max(-lim, Math.min(lim, d)); cam.pitch += (Math.max(-0.85, Math.min(back ? 0.35 : 1.2, tp)) - cam.pitch) * k;
      if (live || S.st === 'ready') { cam.ox *= 0.9; cam.oy *= 0.9; if (Math.abs(cam.ox) + Math.abs(cam.oy) < 1e-3) cam.ox = cam.oy = 0; }
    }
    const y = cam.yaw + cam.ox, q = Math.max(-1.3, Math.min(1.3, cam.pitch + cam.oy)); if (back) head.reset(); else { const o = head.move(dt, m, cam.yaw, cam.pitch, S.t); p.x += o.x; p.y += o.y; p.z += o.z; } if (back) { p.x -= Math.sin(y) * 2.9; p.z -= Math.cos(y) * 2.9; p.y = 2.35; }
    cam.back = Lens.glide(cam.back, !back && stepBack(), dt, calm.matches); const far = back ? 0 : Lens.soft(cam.back); cam.rise = far * Lens.BACK.up;
    if (far) { const m = Math.max(4.7, Math.abs(p.x)); p.x = Drills.clamp(p.x - Math.sin(y) * Lens.BACK.d * far, -m, m); p.z -= Math.cos(y) * Lens.BACK.d * far; p.y += cam.rise; }      // not through the side wall
    c.position.copy(p); c.lookAt(p.x + Math.sin(y) * Math.cos(q), p.y + Math.sin(q), p.z + Math.cos(y) * Math.cos(q)); if (head.roll) c.rotateZ(head.roll); c.fov = 78; c.clearViewOffset(); c.updateProjectionMatrix();
    world.wide = true; back ? world.pano.set(c.aspect, Math.max(1, Math.min(1.4, 0.74 * c.aspect)), Lens.PANINI) : world.pano.set(c.aspect, Lens.half(c.aspect), Lens.EYES);
  }
  const FPT = [[-2.8, 1.6], [-1.7, -0.2], [-2, -2.9]];       // the average residual turn of the racket: forehand, backhand, overhead
  // After the hit of the opponent the arm still ends the last stroke, which belongs to the previous exchange.
  function firstPerson() {
    const p = S.prev; if (!p || over() || p.by !== 'me' || S.plan || S.guess || S.whiffT || S.t + p.cut - p.contact.t > 0.8) return arm();
    const t = p.t; p.t = S.t + p.cut; recall(p.cut); within(p, arm); recall(-p.cut); p.t = t;
  }
  function arm() {
    const on = !over() && cfg.eye !== 'back'; fp.show(on); if (!on) return;
    const c = world.cam; c.updateMatrixWorld(); const e = c.matrixWorld.elements, R = V(e[0], e[1], e[2]), U = V(e[4], e[5], e[6]), F = V(-e[8], -e[9], -e[10]), hs = fp.hs, at = (r, u, f) => c.position.clone().addScaledVector(R, r).addScaledVector(U, u).addScaledVector(F, f), d = (r, u, f) => V(0, 0, 0).addScaledVector(R, r).addScaledVector(U, u).addScaledVector(F, f);
    const bob = Math.sin(S.t * 2.4) * 0.006 + Math.abs(head.step) * 0.5 + head.ly, sway = head.lx + head.step, wide = Math.tan(c.fov * Math.PI / 360) / 0.754, ready = { hand: at(hs * 0.72 * Math.min(1.1, c.aspect / 1.25) + sway, -0.64 + bob, 0.84 / wide), dir: d(-hs * 0.5, 0.72, 0.42), normal: d(hs * 0.75, 0.1, -0.7) };
    let ps = ready, fr = null; const k = mine() || (S.committed || S.mode === 'pause' ? S.plan : null) || (S.whiffT ? { t: S.whiffT + 0.12, ghost: true } : S.guess);
    if (k) {
      const SHOT = mine() ? S.shot : k.ghost ? 'low' : shotAt(k), sw = k.ghost ? { t: k.t, start: S.whiffT, u0: S.whiff.u0 } : k === S.guess ? k : { t: k.t, ...S.go }, u = phaseOf(S.t, sw, -0.62, 0.8), m = meAt(Math.min(S.t, k.t)), ball = k.ghost ? at(hs * S.whiff.s * 0.5, -0.45, 0.8) : V(k.ball.x, k.ball.y, k.ball.z), turn = !k.ghost && !!Drills.SHOTS[SHOT].glass, up = !k.ghost && Drills.isOver(k), s = (k.ghost ? S.whiff.s > 0 : k.fh) || up ? hs : -hs, sc = turn ? Math.sign(ball.clone().sub(c.position).dot(R)) || 1 : s, aim = turn ? V(0, 0, 1) : V(S.target.x - ball.x, 0, S.target.z - ball.z).normalize();
      // cut: the hand goes from above the ball to below it, as the theory says about the bajada
      const cut = SHOT === 'bajada', kick = SHOT === 'topspin', high = ball.y - c.position.y, side = V(1, 0, 0), dir = side.clone().multiplyScalar(0.92 * s).add(V(0, up ? 2.6 : ball.y > 1.2 ? 0.5 : -0.12, -0.12)).normalize(), nrm = aim.clone().setY(SHOT === 'lob' ? 0.9 : SHOT === 'chiquita' ? 0.42 : turn ? 0.75 : SHOT === 'smash' ? -0.35 : kick ? 0.05 : SHOT === 'bajada' ? -0.1 : SHOT === 'drive' || SHOT === 'punch' ? 0.05 : 0.3);
      const back = up ? { hand: at(hs * 0.42, 0.02, 0.4), dir: d(hs * 0.25, 0.8, -0.5), normal: nrm } : { hand: at(sc * 0.5, cut ? high + 0.12 : -0.24, 0.42), dir: d(sc * 0.5, 0.75, -0.25), normal: nrm }, hit = { hand: ball.clone().addScaledVector(dir, -0.32), dir, normal: nrm }, fol = { hand: at(-sc * 0.12, SHOT === 'lob' || turn ? 0.12 : up ? kick ? -0.12 : -0.3 : cut ? -0.42 : -0.12, 0.72), dir: d(-sc * 0.45, 0.75, 0.3), normal: nrm };
      // the racket moves in an arc: back, down behind the ball, through the contact point and on towards the target
      const K = (u, p) => ({ u, ...p }), far = aim.clone().multiplyScalar(up ? 0.22 : 0.26), drop = up ? { hand: at(hs * 0.4, kick ? 0 : 0.16, 0.36), dir: d(hs * 0.2, -0.2, -0.9), normal: nrm } : { hand: at(sc * 0.56, cut ? high + 0.04 : Math.min(-0.3, high - 0.12), 0.4), dir: d(sc * 0.75, cut ? 0.45 : 0.05, -0.4), normal: nrm }, ext = { hand: hit.hand.clone().add(far).add(V(0, up ? kick ? 0.1 : -0.12 : cut ? -0.14 : 0.08, 0)), dir: dir.clone().add(d(0, 0, 0.7)), normal: nrm };
      const keys = [K(-0.62, ready), K(-0.34, back), K(-0.15, drop), K(0, hit), K(0.09, ext), K(0.27, fol), K(0.8, ready)]; keys.twist = FPT[up ? 2 : sc === hs ? 0 : 1].map(a => a * hs); ps = swingAt(keys, u);
      const to = ball.clone().sub(c.position); fr = Head.free(u, up ? 'over' : sc === hs ? 'fh' : 'bh', -hs, { r: to.dot(R), u: to.dot(U), f: to.dot(F) });
    }
    // the same limit as for the players: if the plan changes on the move, the hand moves quickly but does not jump. Measured relative to the view.
    if (!ps.q) ps = { hand: ps.hand, q: Figures.turnOf(ps.dir, ps.normal) }; const m = fp.mem, dt = m ? Math.abs(S.t - m.t) : 9, st = Math.max(dt, 1 / 120), inv = c.quaternion.clone().invert(); let h = ps.hand.clone().applyMatrix4(c.matrixWorldInverse), q = inv.multiply(ps.q);
    if (dt < 0.07) { const l = h.distanceTo(m.h); if (l > 22 * st) h.lerpVectors(m.h, h.clone(), 22 * st / l); q = m.q.clone().rotateTowards(q, 45 * st); }
    // The free hand: the same limit, but slower, because it does not hit.
    fr = fr || { ...Head.REST, r: -hs * Head.REST.r }; if (dt < 0.07 && m.fr) { const a = m.fr, l = Math.hypot(fr.r - a.r, fr.u - a.u, fr.f - a.f), j = Math.min(1, 7 * st / (l || 1)), n = fr.near - a.near; fr = { r: a.r + (fr.r - a.r) * j, u: a.u + (fr.u - a.u) * j, f: a.f + (fr.f - a.f) * j, near: a.near + Math.max(-9 * st, Math.min(9 * st, n)) }; }
    fp.mem = { t: S.t, h, q, fr }; ps = { hand: h.clone().applyMatrix4(c.matrixWorld), q: c.quaternion.clone().multiply(q) };
    const up = cl((h.y + 0.5) / 0.45); fp.set(ps, at(hs * 0.62, -0.95, 0.16), S.t, at(hs * (0.62 - 0.3 * up), -0.95 + 0.35 * up, 0.16 - 0.04 * up), d(hs * 0.8, -0.6, -0.1), { at: at(fr.r, fr.u, fr.f), near: fr.near, sh: at(-hs * Head.SHOULDER.r, Head.SHOULDER.u - 0.1, Head.SHOULDER.f), out: d(-hs * 0.75, -0.65, 0), look: c.quaternion });
  }

  /* ---------- Frame ---------- */
  let hover = null;
  function frame(now) {
    raf = requestAnimationFrame(frame); const was = time, dt = Math.min(0.05, (now - time) / 1000 || 0); time = now; if (!S || tab !== 'play' || world.warm.busy) return;
    const t = S.t, st = S.st; step(dt, now); if (S.t !== t || S.st !== st) dirty = now + 250;
    const rest = now > dirty; if (rest && !settle(dt)) { idle = true; return; }        // nothing moves: the graphics card rests
    if (!idle) world.adapt((now - was) / 1000); idle = false; frames++; draw(rest ? 0 : dt);      // settle already moved the camera in this frame
  }
  // Is the camera still turning?
  let idle = false, frames = 0; const last = new THREE.Matrix4();
  function settle(dt) { if (over()) return false; camera(dt); const c = world.cam; c.updateMatrix(); const a = c.matrix.elements, b = last.elements; let d = 0; for (let i = 0; i < 16; i++) d = Math.max(d, Math.abs(a[i] - b[i])); last.copy(c.matrix); return d > 2e-5; }
  const wake = () => { dirty = performance.now() + 250; };
  for (const e of ['pointermove', 'pointerdown', 'pointerup', 'keydown', 'click', 'input', 'change', 'wheel', 'resize', 'focus', 'visibilitychange']) addEventListener(e, wake, { capture: true, passive: true });
  function draw(dt) {
    camera(dt); const rev = over(), t = S.t, ball = ballAt(t); people(t, rev); firstPerson();
    world.drawBall(ballAt, t, allEvents(), { review: rev, comet: !rev && aid() !== 'path' });
    const choose = S.st === 'freezeA' || S.mode !== 'pause' && (S.st === 'fly' || S.st === 'pre'), wild = rev ? !!S.shot && !!Drills.SHOTS[S.shot].glass : noAim(), aim = !wild && (S.st === 'freezeB' || choose && S.mode !== 'pause'), tgt = !wild && (aim && (S.mode !== 'pause' || S.aiming) || rev && S.contact) ? S.target : null, hov = hover && hover.z < 0 && aim ? hover : null, me = here('me', t);
    world.put(world.stand, rev ? S.stand : null); world.showSpots(spotsOn() ? S.spots : rev ? S.spots.map((p, i) => i === S.spot ? null : p) : null, S.spot); world.put(world.ideal, rev ? S.rev.ideal : null);
    const part = aim && (S.mode !== 'pause' || S.aiming) ? Drills.partOf(S.target) : null; world.showPart(part === null ? null : Drills.PARTS[part]); world.put(world.target, tgt); world.put(world.reach, rev || S.st === 'out' ? null : me); world.put(world.hover, hov);
    const fly = !rev && t >= 0 && S.st !== 'out', hint = fly && aid() === 'path'; if (fly || !S.had) S.had = S.had ? Levels.easier(S.had, played()) : played(); reading(fly && aid() !== 'none', t); const pk = `${rev}${hint}${!!S.our}`;
    if (S.pathKey !== pk) { S.pathKey = pk; world.setPath(world.path1, rev || hint ? S.long : null, 0, rev ? (S.contact ? S.contact.t : S.miss) : S.miss); world.setPath(world.path2, rev && S.our ? S.our.tr : null, 0, S.our ? (S.our.result.hit ? S.our.result.hit.t : S.end - S.contact.t) : 0); mapLines(rev, hint); world.setBounces(touches(rev, hint)); } world.passed(world.path1, t); if (S.our) world.passed(world.path2, t - S.contact.t);
    map.draw({ me, partner: here('pa', t), opps: [here('o1', t), here('o2', t)], spots: spotsOn() || rev ? S.spots : null, spot: S.spot, ideal: rev ? S.rev.ideal : null, target: tgt, hover: hov, parts: part === null ? null : { list: Drills.PARTS, on: part, keys: S.mode === 'pause' ? '123456' : PARTS }, lines: S.lines, dots: rev ? [S.contact && S.contact.ball].filter(Boolean) : [], ball: rev || S.read ? ball : null, arrow: S.read && !hint ? S.read : null });
    const pickable = aim || spotsOn(), zk = `${S.st === 'freezeA'}${aim && S.mode === 'pause'}${pickable}`; if (S.zoneKey !== zk) { S.zoneKey = zk; map.zones(S.st === 'freezeA', aim && S.mode === 'pause'); $('map').classList.toggle('idle', !pickable); view.classList.toggle('aim', pickable); } world.render();
  }
  /* Speed and spin near the ball. The numbers change six times a second: a person cannot read them faster. */
  const chip = $('ball'); let chipAt = 0;
  function reading(on, t) {
    const q = S.read = on ? Flight.at(S.long, S.r.spin, t) : null; world.setHint(q, S.t, aid() === 'dir'); const p = q && world.project(world.ball.position); chip.hidden = !p; if (!p) return;
    const now = performance.now(), key = `${q.kind}|${S.st}|${I18n.lang}`; if (now - chipAt > 160 || chip.dataset.k !== key) {
      chipAt = now; chip.dataset.k = key; const h = `<b>${$t('{n} км/ч', { n: Math.round(q.kmh) })}</b><span>${$t(Flight.NAME[q.kind])}${q.kind === 'flat' ? '' : ', ' + $t('{n} об/с', { n: Math.round(q.rps) })}</span>`; if (chip.innerHTML !== h) { chip.innerHTML = h; chip.w = chip.offsetWidth; chip.h = chip.offsetHeight; }
    }
    // The label is on the outer side of the ball, inside the frame and above the decision.
    const [w, h] = world.box, x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h, right = x < w * 0.5 ? x + 34 + chip.w < w : x - 34 - chip.w < 12, low = S.dock || (S.dock = $('dock').childElementCount && !LOW.matches ? h - $('dock').offsetHeight - 36 : h - 12);
    if (LOW.matches) { const q = beside(x, y, w, h); chip.style.transform = `translate(${q[0]}px,${q[1]}px)`; return; }
    chip.style.transform = `translate(${Math.round(Drills.clamp(right ? x + 34 : x - 34 - chip.w, 12, w - chip.w - 12))}px,${Math.round(Drills.clamp(y - chip.h - 14, 12, low - chip.h))}px)`;
  }
  /* On a low screen the panels are at the sides of the court, so the label looks for a free place near the ball: above it, above it after the score, then below it. The last place is below the score, between the map and the decision: it is always free.
     It keeps its place while the place is free, because a label that jumps is difficult to read. */
  function beside(x, y, w, h) {
    const walls = S.walls || (S.walls = ['hud', 'mapbox', 'dock'].map($).filter(e => e.offsetWidth).map(e => [e.offsetLeft, e.offsetTop, e.offsetLeft + e.offsetWidth, e.offsetTop + e.offsetHeight])), fit = (a, b) => [Math.round(Drills.clamp(a, 8, w - chip.w - 8)), Math.round(Drills.clamp(b, 8, h - chip.h - 8))];
    const up = y - chip.h - 14, down = y + 18, right = x + 34, left = x - 34 - chip.w, edge = k => Math.max(...walls.filter(q => q[0] < w / 2).map(q => q[2] + 8), k), end = Math.min(...walls.filter(q => q[0] > w / 2).map(q => q[0] - 8 - chip.w), right);
    const L = [[right, up], [left, up], [edge(right), up], [right, down], [left, down], [end, down], [Math.max(end, $('mapbox').offsetLeft + $('mapbox').offsetWidth + 8), $('hud').offsetTop + $('hud').offsetHeight + 8]].map(q => fit(...q)), free = q => walls.every(b => q[0] >= b[2] + 4 || q[0] + chip.w + 4 <= b[0] || q[1] >= b[3] + 4 || q[1] + chip.h + 4 <= b[1]);
    if (!(S.beside >= 0 && free(L[S.beside]))) { const k = L.findIndex(free); S.beside = k < 0 ? L.length - 1 : k; } return L[S.beside];
  }
  // Contact points on the visible lines: yellow for the opponent's ball, white for our shot.
  function touches(rev, hint) {
    const own = getComputedStyle(document.documentElement), ball = own.getPropertyValue('--ball').trim() || '#e4f03c', at = (list, end, color, from) => list.filter(e => e.t < end && (e.type === 'floor' || e.type === 'side' || e.type === 'back')).map(e => ({ type: e.type, t: from + e.t, x: e.x, y: e.y, z: e.z, color })), L = [];
    if (rev || hint) L.push(...at(S.long.events, rev && S.contact ? S.contact.t : S.miss, ball, 0));
    if (rev && S.contact) L.push({ type: 'hit', t: S.contact.t, ...S.contact.ball, color: '#ffffff' }); if (rev && S.our) L.push(...at(S.our.tr.events, S.our.result.hit ? S.our.result.hit.t : S.end - S.contact.t, '#ffffff', S.contact.t));
    return L;
  }
  function mapLines(rev, hint) {
    S.lines = []; if (rev || hint) S.lines.push({ pts: CourtMap.line(S.long, 0, rev && S.contact ? S.contact.t : S.miss), color: 'var(--ball)' });
    if (rev && S.our) S.lines.push({ pts: CourtMap.line(S.our.tr, 0, S.our.result.hit ? S.our.result.hit.t : S.end - S.contact.t), color: '#fff', dash: '.35 .2' });
  }

  /* ---------- Input ---------- */
  function pick(p) {
    if (!S) return; Sound.boot();
    const live = S.mode !== 'pause' && (S.st === 'fly' || S.st === 'pre');
    if (p.z > 0.4) { let k = -1, m = 1.5; S.spots.forEach((s, i) => { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < m) { m = d; k = i; } }); if (k >= 0) chooseSpot(k); }
    else if (p.z < -0.4 && (S.st === 'freezeB' || live && !S.committed) && !noAim()) { S.part = null; S.target = { x: Drills.clamp(p.x, -4.7, 4.7), z: Drills.clamp(p.z, -9.6, -0.8) }; S.aimed = { ...S.target }; if (S.st === 'freezeB' && !S.aiming) toAim(); else showPart(); }
  }
  const map = new CourtMap($('map'), { k: 1.6, ghost: true, pick, hover: p => { hover = p; } });
  function start() { if (!S) return; Sound.boot(); S.mode = cfg.mode; S.st = 'pre'; panel(); }
  function main() { if (!S) return; Sound.boot(); if (S.st === 'ready') start(); else if (S.st === 'review' && set.list.length >= size() && !set.seen) { set.seen = true; S.st = 'summary'; S.playing = false; panel(); } else if (over()) { newRally(); start(); } else if (S.st === 'freezeB') S.aiming ? confirmShot() : toAim(); else if (S.mode !== 'pause') swing(); }
  function again() { const { seed, variant: v } = S.run.legs[0].r; const full = set; newRally(seed, (cfg.variant[cfg.drill] || 'mix') === 'mix' ? 'mix' : v); set = full; S.run.again = true; start(); }
  // The last decision has two steps: the shot, then the part of the court.
  function toAim() { if (S.st !== 'freezeB') return; if (noAim()) return confirmShot(); S.aiming = true; panel(); }
  function setPart(i) { if (!(S.st === 'freezeB' || S.mode !== 'pause' && !S.committed && (S.st === 'fly' || S.st === 'pre'))) return; if (noAim()) return; S.part = +i; S.aimed = false; autoAim(); showPart(); }
  // The caption offers a click on the court. It keeps its space when a click does nothing, so the map does not move during a rally.
  const showCap = () => { $('mapcap').style.visibility = noAim() ? 'hidden' : ''; };
  function showPart() {
    showCap(); const k = noAim() ? -1 : Drills.partOf(S.target); document.querySelectorAll('[data-part]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.part === k));
  }
  function setShot(n) {
    const wild = noAim(); S.slot = cfg.slot = +n; save(); if (!over() && S.st !== 'out') autoAim(); document.querySelectorAll('[data-shot]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.shot === S.slot)); showPart();
    if (S.st === 'freezeB' && noAim() !== wild) { S.aiming = false; panel(); }      // a shot without a target step changes the main button, and it closes an open target step
  }
  addEventListener('keydown', e => {
    if (tab !== 'play') return;
    if ($('settings').open || !S || e.ctrlKey || e.metaKey || e.altKey) return;
    const own = e.target.closest('button,a,summary,select,input'), act = e.code === 'Space' || e.code === 'Enter';
    if (own && (act || /select|input/i.test(own.tagName) && e.code !== 'Escape')) return;      // a control has the focus, so the key belongs to it
    if (act) { e.preventDefault(); if (!e.repeat) main(); }
    else if (e.code === 'Escape' && S.st !== 'ready') setup();
    else if (/^(Digit|Numpad)[1-6]$/.test(e.code)) { const n = +e.code.slice(-1) - 1; if (S.st === 'freezeA' && S.spot === null || S.st === 'fly' && S.mode !== 'pause') chooseSpot(n); else if (S.st === 'freezeA') { if (n < 4) choosePhase(PHASE_BTN[n][0]); else if (S.r.pair) choosePhase('pa'); } else if (S.st === 'freezeB') { if (S.aiming) setPart(n); else if (n < 3) { setShot(n); toAim(); } } }
    else if (/^Key[QWE]$/.test(e.code) && !over()) setShot('QWE'.indexOf(e.code[3]));
    else if (/^Key[ASDZXC]$/.test(e.code) && !over()) setPart(PARTS.indexOf(e.code[3]));
    else if (e.code === 'Backspace' && S.st === 'freezeB' && S.aiming) { e.preventDefault(); S.aiming = false; panel(); }
    else if (e.code === 'Backspace' && S.st === 'freezeA') { e.preventDefault(); S.spot = null; panel(); }
    else if (e.code === 'KeyV') flipEye(); else if (e.code === 'KeyL') { if (!e.repeat) flipLevel(); } else if (e.code === 'KeyN') { if (!e.repeat) flipNight(); }
    else if (e.code === 'KeyR' && S.st === 'review') again();
  });
  const spotsOn = () => S.st === 'freezeA' || S.mode !== 'pause' && S.st === 'fly' && !S.committed;
  function chooseSpot(i) {
    if (!S.spots[i] || !spotsOn()) return; const q = { x: S.spots[i].x, z: S.spots[i].z };
    if (S.st === 'freezeA') { S.spot = i; S.stand = q; panel(); } else if (S.spot !== i) { S.spot = i; moveTo(q, Math.max(S.t, 0.02)); document.querySelectorAll('[data-spot]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.spot === i)); }
  }
  function choosePhase(p) { if (S.st !== 'freezeA' || S.spot === null) return; S.phase = p; planned(); }

  const view = $('view'); let drag = null;
  const ndc = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; };
  view.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, far: 0 }; view.setPointerCapture(e.pointerId); });
  view.addEventListener('pointermove', e => {
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy); if (drag.far > 6 && S) { if (over()) { cam.orbit -= dx * 0.006; cam.lift = Drills.clamp(cam.lift + dy * 0.004, -0.7, 0.65); } else { cam.ox += dx * 0.0035; cam.oy += dy * 0.003; } } }
    else if (S && world) hover = world.pick(...ndc(e));
  });
  view.addEventListener('pointerup', e => { if (drag && drag.far <= 6) { const p = world.pick(...ndc(e)); if (p) pick(p); } drag = null; });
  view.addEventListener('pointerleave', () => { if (!drag) hover = null; });

  /* ---------- Court screen ---------- */
  const put = (id, h) => Icons.html($(id), h), I = Icons, say = t => { $('live').textContent = t; };
  const tone = v => v > 0.8 ? 'good' : v > 0.5 ? 'fair' : 'weak', mark = v => v > 0.8 ? I.ok : v > 0.5 ? I.mid : I.no, WORD = { good: 'хорошо', fair: 'средне', weak: 'слабо' };
  const pathBar = n => `<ol class="path" aria-label="${$t('Шаги решения')}">${[$t('Место'), $t('Момент'), $t('Удар'), $t('Цель')].map((x, i) => `<li${i === n ? ' aria-current="step"' : i < n ? ' class="done"' : ''}>${i === 0 && n === 1 ? `<button data-back title="Backspace">${$t('Место: {n}', { n: S.spot + 1 })}</button>` : i === 2 && n === 3 ? `<button data-back title="Backspace">${$t('Удар: {x}', { x: $t(Drills.SHOTS[shotNow()].name).toLowerCase() })}</button>` : x}</li>`).join('')}</ol>`;
  const spotBtns = () => '<div class="pick">' + S.spots.map((p, i) => `<button data-spot="${i}" aria-pressed="${S.spot === i}"><span class="disc">${i + 1}</span>${I.arrow(p.x - S.r.home.x, p.z - S.r.home.z)}<span>${Coach.steps(S.r.home, p).replace(', ', ',<br>')}</span></button>`).join('') + '</div>';
  const phaseBtns = () => `<div class="pick tall">${PHASE_BTN.concat(S.r.pair ? [['pa', 'Берёт партнёр']] : []).map(([p, a], i) => `<button data-phase="${p}">${I.phase[p]}<span class="t"><span class="disc">${i + 1}</span>${$t(a)}</span></button>`).join('')}</div>`;
  const shotName = id => $t(Drills.SHOTS[id].name).replace(/(контра(?=паред)|contra(?=pared)|топ(?=спин))/i, '$1&shy;');      // a long name may continue on a second line
  const shotBtns = live => `<div class="pick${live ? '' : ' tall three'}">` + Drills.SETS[S.setShown = setNow()].map((id, i) => `<button data-shot="${i}" aria-pressed="${S.slot === i}">${live ? `<kbd>${'QWE'[i]}</kbd><span>${shotName(id)}</span>` : `${I.shot[id]}<span class="t"><span class="disc">${i + 1}</span><span>${shotName(id)}</span></span>`}</button>`).join('') + '</div>';

  // A small court with the net at the bottom, as the user sees it. live: letters only, because there is no time to read.
  const PARTS = 'ASDZXC', PART = ['Глубоко слева', 'Глубоко в центр', 'Глубоко справа', 'Коротко слева', 'Коротко в центр', 'Коротко справа'];
  const partBtns = live => { const k = noAim() ? -1 : Drills.partOf(S.target); return `<div class="parts${live ? ' live' : ''}" role="group" aria-label="${$t('Часть корта')}">${PART.map((x, i) => `<button data-part="${i}" aria-pressed="${i === k}"${live ? ` aria-label="${$t(x)}" title="${$t(x)}"><kbd>${PARTS[i]}</kbd><i></i>` : `><span class="disc">${i + 1}</span>${$t(x)}`}</button>`).join('')}</div>`; };

  // A long rally: one mark for each hit of our pair, and the result of the last one in a word.
  const hits = () => { const L = S.run.legs, last = L.filter(l => l.rev).pop(); return `<div class="hits"><div aria-hidden="true">${Array.from({ length: Long.MAX }, (_, i) => { const l = L[i]; return `<i class="${l && l.rev ? tone(l.rev.total / 100) : l === S ? 'now' : ''}">${i + 1}</i>`; }).join('')}</div><span>${last ? `${$t('Удар {n}', { n: last.i + 1 })}: ${last.rev.head}` : $t('До пяти ударов вашей пары')}</span></div>`; };
  function hud() {
    if (S.st === 'ready' || S.st === 'summary') return put('hud', '');
    const n = set.list.length, SET = size(), again = S.run.again, now = S.st === 'review' && !again ? -1 : n;
    put('hud', `<b>${$t(Drills.DRILLS[cfg.drill].name)}<span>${again ? $t('повтор, без зачёта') : $t('{n} из {m}', { n: Math.min(SET, now < 0 ? n : n + 1), m: SET })}</span></b><div class="set" aria-hidden="true">${Array.from({ length: SET }, (_, i) => { const x = set.list[i]; return x ? `<i class="${tone(x.v / 100)}" style="background:var(--c);height:${4 + Math.round(x.v * 0.22)}px"></i>` : `<i${i === now && !again ? ' class="now"' : ''}></i>`; }).join('')}</div>${S.r.long && !over() ? hits() : ''}`);
  }
  function startBox() {
    if (S.st !== 'ready') return put('start', '');
    put('start', `<h1>${$t('Что тренируем')}</h1>` + Object.keys(Drills.DRILLS).map(d => {
      const D = Drills.DRILLS[d], on = d === cfg.drill, v = Home.avg(cfg.stats[d]), vs = D.variants, go = set.list.length && on;
      return `<div class="drill"><button data-d="${d}" aria-expanded="${on}">${$t(D.name)}<span>${v === null ? $t('не начато') : $t('{n} из {m}', { n: v, m: 100 })}</span></button>${on ? `<div><p>${$t(INTRO[d])}</p>
        <label class="field" for="lvl">${$t('Уровень')}<select id="lvl">${levelOpts()}</select><span>${cfg.mode === 'pause' ? $t('Мяч замирает, пока ты выбираешь место, момент, удар и цель.') : $t('Мяч не ждёт: место 1, 2, 3, вид удара Q, W, E, цель A, S, D, Z, X, C, удар пробелом.')}</span></label>
        <label class="field" for="variant">${$t('Мячи')}<select id="variant"><option value="mix">${$t('Вперемешку')}</option>${Object.keys(vs).map(x => `<option value="${x}"${cfg.variant[d] === x ? ' selected' : ''}>${$t(vs[x].name)}</option>`).join('')}</select></label>${d === 'serve' ? `
        <label class="field" for="spin">${$t('Вращение подачи')}<select id="spin"><option value="mix">${$t('Вперемешку')}</option>${Object.keys(Drills.SPINS).map(x => `<option value="${x}"${cfg.spin === x ? ' selected' : ''}>${$t(Drills.SPINS[x].name)}</option>`).join('')}</select></label>` : ''}${D.long ? `
        <label class="field" for="foe">${$t('Соперники')}<select id="foe">${Object.keys(Long.FOES).map(x => `<option value="${x}"${cfg.foe === x ? ' selected' : ''}>${$t(Long.FOES[x].name)}</option>`).join('')}</select><span>${$t('Сильные успевают к большему числу мячей, реже ошибаются и чаще бьют туда, где тебе неудобно.')}</span></label>` : ''}
        <button class="main wide" data-go>${go ? $t('Продолжить, {n} из {m}', { n: set.list.length, m: size() }) : D.long ? $t('Начать подход, {x}', { x: size() + ' ' + $n(size(), 'розыгрыш|розыгрыша|розыгрышей') }) : $t('Начать подход, {n} мячей', { n: size() })} <kbd>${$t('Пробел')}</kbd></button></div>` : ''}</div>`;
    }).join(''));
  }
  function dock() {
    S.dock = 0; S.walls = null; const st = S.st, live = S.mode !== 'pause', box = $('dock'), was = box.dataset.k; let h = '', cap = '', k = '';
    if (st === 'freezeA' && S.spot === null) { k = 'a'; h = `<div class="ask"><h2>${S.r.pair ? $t('Чей мяч и куда встанешь?') : $t('Куда встанешь?')}</h2>${pathBar(0)}</div>${aid() !== 'none' && S.r.spinKind ? `<p class="muted spin">${$t('Подача: {x}', { x: Coach.spinName(S.r) })}</p>` : ''}${spotBtns()}`; }
    else if (st === 'freezeA') { k = 'b'; h = `<div class="ask"><h2>${S.r.pair ? $t('Кто бьёт и когда?') : $t('Когда бьёшь?')}</h2>${pathBar(1)}</div>${phaseBtns()}`; }
    else if (st === 'freezeB') { autoAim(); k = S.aiming ? 'd' : 'c'; if (S.aiming) cap = $t('Или кликни в точку на корте'); h = `<div class="ask"><h2>${S.aiming ? $t('Куда бьёшь?') : $t('Каким ударом?')}</h2>${pathBar(S.aiming ? 3 : 2)}</div><div class="row2">${S.aiming ? partBtns() : shotBtns()}<button class="main" data-hit>${S.aiming || noAim() ? $t('Бить') : $t('Дальше')} <kbd>${$t('Пробел')}</kbd></button></div>`; }
    else if (live && (st === 'fly' || st === 'pre')) { k = 'live'; autoAim(); cap = $t('Или кликни в точку на корте'); h = `<div class="row2">${st === 'fly' ? spotBtns() : `<div class="pick"><button disabled class="wait">${$t('Жди удара соперника. Здесь появятся три точки.')}</button></div>`}${partBtns(true)}</div><div class="row2">${shotBtns(true)}<button class="main" data-hit>${$t('Удар##кнопка')} <kbd>${$t('Пробел')}</kbd></button></div>`; }
    box.dataset.k = k; put('dock', h); if (k && k !== was) { box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); say(box.querySelector('h2') ? box.querySelector('h2').textContent : ''); }
    $('mapcap').textContent = cap; showCap(); $('mapbox').classList.toggle('aim', !!cap && !live); $('mapbox').hidden = over() || small() && st === 'ready';
  }

  /* Review: first the conclusion, then the weakest part, the rest on request. */
  function review() {
    if (S.run.rev) return longReview(S.run.rev); const v = S.rev, low = v.rows.reduce((a, b) => b.v < a.v ? b : a), last = set.list.length >= size() && !set.seen;
    put('info', `<div class="score"><b>${v.total}</b><h1 style="font-size:33px">${v.head}</h1></div><p class="muted">${esc($t(S.r.name))}, ${$t('{n} км/ч', { n: Math.round(S.r.speed * 3.6) }).replace(' ', '\u00a0')}${S.r.spinKind ? `, ${Coach.spinName(S.r)}` : ''}</p>
      <div class="rows">${v.rows.map(r => `<details class="${tone(r.v)}"${r === low && r.v <= 0.8 ? ' open' : ''}><summary>${mark(r.v)}<span>${$t(r.name)}<span class="sr">, ${$t(WORD[tone(r.v)])}</span></span><span class="meter" aria-hidden="true"><i style="width:${Math.round(r.v * 100)}%"></i></span><em>${Math.round(r.v * 100)}</em>${I.chev}</summary><p>${esc(r.text)}</p></details>`).join('')}</div>
      ${S.r.spinKind ? `<p class="keep"><b>${$t('Вращение')}</b>${esc(Coach.spinNote(S.r))}</p>` : ''}
      <p class="keep"><b>${$t('Запомни')}</b>${esc(v.tip)}</p>
      <div class="below"><button class="link" data-learn="${learn()}">${$t('Открыть теорию')}</button><button class="link" data-setup>${$t('Сменить упражнение')}</button></div>`);
    put('acts', `<div class="two"><button class="line" data-again>${$t('Повторить')} <kbd>R</kbd></button><button class="main" data-go>${last ? $t('Итог подхода') : $t('Дальше')} <kbd>${$t('Пробел')}</kbd></button></div>`);
    say(`${$t('{n} из {m}', { n: v.total, m: 100 })}. ${v.head}. ${low.v <= 0.8 ? $t(low.name) + ': ' + low.text : ''}`);
  }
  // The full rally: the result, then each hit with its own parts. A click on a hit takes the replay there.
  function longReview(v) {
    const L = S.run.legs, last = set.list.length >= size() && !set.seen, part = r => `<li class="${tone(r.v)}">${mark(r.v)}<span><b>${$t(r.name)}</b> ${esc(r.text)}</span></li>`;
    put('info', `<div class="score"><b>${v.total}</b><h1 style="font-size:33px">${v.head}</h1></div><p class="muted">${esc(v.end)}${v.turn ? ' ' + esc(v.turn) : ''}</p>
      <div class="rows long">${v.hits.map((h, i) => `<details class="${tone(h.v)}" data-leg="${i}"${i === v.low ? ' open' : ''}><summary>${mark(h.v)}<span>${i + 1}. ${esc(h.name)}<span class="sr">, ${$t(WORD[tone(h.v)])}</span></span><span class="meter" aria-hidden="true"><i style="width:${Math.round(h.v * 100)}%"></i></span><em>${Math.round(h.v * 100)}</em>${I.chev}</summary><p class="muted">${esc(h.ball)}${L[i].r.spinKind ? `, ${Coach.spinName(L[i].r)}` : ''}</p>${L[i].r.spinKind ? `<p data-spin><b>${$t('Вращение')}</b> ${esc(Coach.spinNote(L[i].r))}</p>` : ''}<ul>${h.rows.map(part).join('')}</ul><p><button class="link" data-seek="${i}">${$t('Показать на корте')}</button></p></details>`).join('')}
      ${v.net ? `<details class="${tone(v.net.v)}"><summary>${mark(v.net.v)}<span>${$t(v.net.name)}<span class="sr">, ${$t(WORD[tone(v.net.v)])}</span></span><span class="meter" aria-hidden="true"><i style="width:${Math.round(v.net.v * 100)}%"></i></span><em>${Math.round(v.net.v * 100)}</em>${I.chev}</summary><p>${esc(v.net.text)}</p></details>` : ''}</div>
      <p class="keep"><b>${$t('Запомни')}</b>${esc(v.tip)}</p>
      <div class="below"><button class="link" data-learn="${learn(L[v.low].r)}">${$t('Открыть теорию')}</button><button class="link" data-setup>${$t('Сменить упражнение')}</button></div>`);
    put('acts', `<div class="two"><button class="line" data-again>${$t('Повторить')} <kbd>R</kbd></button><button class="main" data-go>${last ? $t('Итог подхода') : $t('Дальше')} <kbd>${$t('Пробел')}</kbd></button></div>`);
    say(`${$t('{n} из {m}', { n: v.total, m: 100 })}. ${v.head}. ${v.end}`);
  }
  const learn = (r = S.r) => ({ centre: r.serve ? 'return' : 'centre', mine: 'centre', lobPa: 'switch', cross: 'switch', sideOnly: 'side', first: 'attack', fast: 'contra' }[r.variant] || Home.TOPIC[r.long ? r.serve ? 'serve' : (Long.BALLS.find(b => b.id === r.variant) || { kind: 'long' }).kind : cfg.drill]);
  function summary() {
    const by = {}; for (const x of set.list) for (const [n, v] of x.rows) (by[n] = by[n] || []).push(v); const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
    const names = Object.keys(by).sort((a, b) => avg(by[a]) - avg(by[b])), low = names[0], lv = Math.round(avg(by[low]) * 100), d = set.prev === undefined ? null : set.avg - set.prev, best = Math.max(...set.list.map(x => x.v)), had = set.had || played(), lvl = Levels.find(had);
    const to = Levels.next(lvl), up = set.avg >= 80 && to, FIX = { 'Позиция': $t('Перед следующим подходом посмотри схему: где выходит мяч и где ждёт игрок.'), 'Момент': Coach.timing(set.list.flatMap(x => x.when)), 'Удар и цель': $t('Когда неудобно, играй свечу или глубокий мяч. Сильный удар оставь для лёгких мячей.'), 'Чей мяч': $t('Смотри, у кого мяч спереди и под форхендом. Он и бьёт.'), 'Страховка': $t('Двигайся вместе с партнёром: на одной глубине и без дыры в центре.'), 'Сетка': $t('Из защиты выходи к сетке за глубокой свечой или чикитой. У сетки играй глубоко и не отдавай её без причины.') };
    put('info', `<div class="score"><b>${set.avg}</b><h1 style="font-size:33px">${set.avg >= 88 ? $t('Отличный подход') : set.avg >= 72 ? $t('Крепкий подход') : set.avg >= 50 ? $t('Подход есть, растём дальше') : $t('Трудный подход, это нормально')}</h1></div>
      <p class="muted">${$t(Drills.DRILLS[cfg.drill].name)}, ${lvl === 'own' ? pairName(had).toLowerCase() : $t('уровень «{x}»', { x: $t(LEVELS[lvl].name).toLowerCase() })}. ${d === null ? $t('Это твой первый результат, от него и считаем.') : d > 0 ? $t('На {n} больше, чем в прошлый раз.', { n: d }) : d < 0 ? $t('Прошлый раз было {n}.', { n: set.prev }) : $t('Ровно как в прошлый раз.')}</p>
      <div class="bars" style="--k:${set.list.length}" role="img" aria-label="${$t('Баллы по розыгрышам: {x}', { x: set.list.map(x => x.v).join(', ') })}">${set.list.map((x, i) => `<i class="${tone(x.v / 100)}" style="--h:${Math.max(2, x.v * 0.84)}%;--n:${i}"><span>${x.v}</span></i>`).join('')}</div>
      <p class="muted">${$t('Лучший розыгрыш: {n}', { n: best })}</p>
      <p class="keep"><b>${lv > 80 ? $t('Слабых мест не видно') : $t('{x}: {n} из 100', { x: $t(low), n: lv })}</b>${lv > 80 ? $t('Все решения выше 80. Пора усложнять.') : FIX[low] || ''}</p>
      <div class="below"><button class="link" data-learn="${Home.TOPIC[cfg.drill]}">${$t('Открыть теорию')}</button><button class="link" data-view="home">${$t('К карте навыков')}</button></div>`);
    put('acts', up ? `<div class="two"><button class="line" data-go>${$t('Ещё раз')}</button><button class="main" data-up="${to}">${$t('Сложнее: {x}', { x: $t(LEVELS[to].name).toLowerCase() })}</button></div>` : `<button class="main wide" data-go>${$t('Ещё подход')} <kbd>${$t('Пробел')}</kbd></button>`);
    say($t('Подход закончен. Средний балл {n}.', { n: set.avg }));
  }

  /* The replay timeline with contact marks. */
  const A0 = -0.35, frac = t => cl((t - A0) / (finale() - A0)), at = t => `calc(10px + ${frac(t).toFixed(4)} * (100% - 20px))`;
  function timeline() {
    if (S.st !== 'review') return put('time', '');
    const c = S.contact ? S.contact.t : null, L = [[0, $t('соперник')]], sw = $('stage').clientWidth, w = sw - (LOW.matches ? Math.min(340, sw * 0.46) + 118 : (small() ? 0 : 440) + 140);      // the width of the line: LOW has a smaller review sheet, as in app.css
    for (const e of S.long.events) if (e.t < (c === null ? S.miss + 0.01 : c)) L.push([e.t, e.type === 'floor' ? $t('пол') : e.surf === 'glass' ? $t('стекло') : e.type === 'side' || e.type === 'back' ? $t('решётка') : '']);
    if (c !== null) { L.push([c, S.by === 'pa' ? $t('партнёр') : $t('твой удар'), 1]); const h = S.our.result.hit; if (h) L.push([c + h.t, $t('ответ')]); }
    // A long rally has too many contacts for the line: only the hits of our pair have a mark, with the numbers of the review.
    if (S.r.long) { L.length = 0; for (const q of S.run.legs) if (q.contact) L.push([q.base + q.contact.t, q.by === 'pa' ? `${q.i + 1} ${$t('партнёр')}` : `${q.i + 1}`, 1]); }
    // Labels must not overlap: your hit is the most important, then the others in order.
    const got = [], ok = l => { const x = frac(l[0]) * w, r = l[1].length * 4 + 8; if (got.some(g => Math.abs(g[0] - x) < g[1] + r)) return false; got.push([x, r]); return true; };
    const seen = L.filter(l => l[1]).sort((a, b) => (b[2] || 0) - (a[2] || 0) || a[0] - b[0]).map(l => ({ l, ok: ok(l) })).sort((a, b) => a.l[0] - b.l[0]);
    put('time', `<button id="play" aria-label="${$t('Пауза')}">${I.pause}</button><div class="track"><input type="range" id="scrub" min="${A0}" max="${finale().toFixed(2)}" step="0.01" value="${S.base + S.t}" aria-label="${$t('Перемотка розыгрыша')}">${seen.map(x => `<span${x.l[2] ? ' class="you"' : ''} style="--x:${at(x.l[0])}">${x.ok ? x.l[1] : '\u00a0'}</span>`).join('')}</div>`); scrub();
  }
  function scrub() { const s = $('scrub'); if (!s) return; s.value = S.base + S.t; s.style.setProperty('--p', frac(S.base + S.t) * 100 + '%'); }
  function syncPlay() { const b = $('play'); if (b) { b.innerHTML = S.playing ? I.pause : I.play; b.setAttribute('aria-label', S.playing ? $t('Пауза') : $t('Смотреть повтор')); } }

  function panel() {
    if (!S) return; dirty = performance.now() + 400; const st = S.st, sh = $('sheet'), open = over(); $('stage').classList.toggle('review', open);
    hud(); startBox(); dock();
    if (open) { const was = sh.hasAttribute('data-off') || sh.dataset.st !== st; sh.removeAttribute('data-off'); sh.dataset.st = st; st === 'review' ? review() : summary(); sh.scrollTop = 0; if (was) { sh.classList.remove('in'); void sh.offsetWidth; sh.classList.add('in'); } } else { sh.setAttribute('data-off', ''); $('info').innerHTML = $('acts').innerHTML = ''; }
    timeline();
  }
  function setup() { newRally(); }

  document.addEventListener('click', e => {
    const b = e.target.closest('button,summary'); if (!b || b.closest('dialog,#langs,#places,#levels') || b.id === 'lang' || b.id === 'place' || b.id === 'level') return; const d = b.dataset, mouse = e.detail > 0;
    if (b.id === 'gear') openSettings(!mouse); else if (b.id === 'eye') flipEye();
    else if (d.view) setView(d.view); else if (d.play) { cfg.drill = d.play; save(); newRally(); setView('play'); }
    else if (d.level) { setLevel(d.level); }
    else if (d.learn) { setView('theory'); theory.open(d.learn); } else if ('fix' in d) { setView('theory'); theory.due(); }
    else if (b.closest('#theory') || !S) return;
    else if (d.seek) { seek(S.run.legs[+d.seek].base); S.playing = true; timeline(); syncPlay(); } else if (d.spot) chooseSpot(+d.spot); else if ('go' in d) main(); else if (d.phase) choosePhase(d.phase); else if ('back' in d) { if (S.st === 'freezeB') S.aiming = false; else S.spot = null; panel(); }
    else if ('hit' in d) { S.mode === 'pause' ? main() : swing(); } else if (d.shot) { setShot(d.shot); if (S.st === 'freezeB') toAim(); } else if (d.part) setPart(d.part); else if ('again' in d) again(); else if ('setup' in d) setup(); else if (d.up) { setLevel(d.up); newRally(); start(); }
    else if (d.d) { cfg.drill = d.d; save(); newRally(); }
    else if (b.id === 'play') { if (!S.playing && !S.after && S.t >= S.end - 0.01) seek(A0); S.playing = !S.playing; syncPlay(); }
    if (mouse) I.blur(b);                       // after the mouse, Space controls the rally again
  });
  document.addEventListener('pointerup', e => { if (e.target.id === 'scrub') setTimeout(() => e.target.blur()); });
  document.addEventListener('input', e => { if (e.target.id === 'scrub') { S.playing = false; seek(+e.target.value); syncPlay(); scrub(); } });
  document.addEventListener('change', e => { if (e.target.id === 'variant') { cfg.variant[cfg.drill] = e.target.value; save(); newRally(); } else if (e.target.id === 'lvl') setLevel(e.target.value); else if (e.target.id === 'foe') { cfg.foe = e.target.value; save(); set = { d: null, list: [] }; newRally(); } else if (e.target.id === 'spin') { cfg.spin = e.target.value; save(); newRally(); } });
  let byKey = false; const closeSettings = () => $('settings').close();
  $('scrim').addEventListener('click', closeSettings);
  addEventListener('keydown', e => { if (e.code === 'Escape' && $('settings').open) { e.preventDefault(); e.stopImmediatePropagation(); closeSettings(); } }, true);
  function openSettings(key) {
    byKey = key;
    const f = $('settings').querySelector('form'); f.hand.value = cfg.hand; f.side.value = cfg.side; f.foeL.value = cfg.foeL; f.foeR.value = cfg.foeR; f.level.value = cfg.level; ownShow(cfg.level, cfg.own); f.place.value = cfg.place; f.time.value = cfg.night ? 'night' : 'day'; soundShow(); f.theme.value = cfg.theme || 'auto'; looks(); gfxShow();
    // A normal window and not showModal: in Safari the modal layer above the court was not always redrawn after a click. inert turns off the rest of the page.
    $('scrim').hidden = false; $('settings').show(); $('rail').inert = $('main').inert = true; $('settings').scrollTop = 0;
  }
  // A level shows its hint and its tempo, and a change of one of them makes the user's own level.
  function ownShow(level, own) { const f = $('settings').querySelector('form'), p = Levels.of(level, own); f.aid.value = p.aid; f.mode.value = p.mode; $('lvl-text').textContent = pairText(p); if (level === 'own') $('lvl-more').open = true; }
  $('settings').addEventListener('change', e => { const n = e.target, f = $('settings').querySelector('form'); if (n.name === 'level') ownShow(n.value, cfg.own); else if (n.name === 'aid' || n.name === 'mode') { const p = { aid: f.aid.value, mode: f.mode.value }; f.level.value = 'own'; ownShow('own', p); } });
  // The theme changes at once under the open window, so you see what you choose.
  function looks() { const l = Look.of(cfg), t = Look.theme(cfg) === 'dark' ? $t('Для тёмной темы') : $t('Для светлой темы'); $('set-more').checked = l.more; $('set-calm').checked = l.calm; document.querySelectorAll('.for').forEach(e => { e.textContent = t; }); }
  $('settings').addEventListener('change', e => { const n = e.target; if (n.name === 'theme') { cfg.theme = n.value; Look.apply(cfg); } else if (n.id === 'set-more') Look.set(cfg, 'more', n.checked); else if (n.id === 'set-calm') Look.set(cfg, 'calm', n.checked); else return; save(); looks(); });
  /* The graphics change at once, under the open window and in the middle of a rally. The window shows both the choice and what happened to it: a pause or a failure of the graphics card. */
  const GFX = { real: 'Настоящий свет', soft: 'Мягкие тени', ao: 'Тени в углах', textures: 'Рельеф поверхностей', reflect: 'Отражения', bloom: 'Свечение', light: 'Лучи света', grade: 'Цветокоррекция', fine: 'Повышенная чёткость' };
  function gfxShow() {
    const f = $('settings').querySelector('form'), g = world && world.gfx, want = Gfx.effects(cfg.gfx), off = { ...(g && g.paused) }, no = { ...(g && g.broken) }, names = o => Gfx.KEYS.filter(k => o[k] && want[k]).map(k => $t(GFX[k])).join(', ').toLowerCase(), wait = names(off), bad = names(no);
    f.gfx.value = cfg.gfx.level; if (cfg.gfx.level === 'own') $('gfx-more').open = true;
    for (const k of Gfx.KEYS) { const c = $('gfx-' + k); c.checked = want[k] && !no[k]; c.disabled = !!no[k] || k === 'soft' && (!want.real || !!no.real); c.parentNode.querySelector('.why').textContent = no[k] ? $t('Не работает на этой видеокарте') : off[k] && want[k] ? $t('На паузе: компьютер не успевает') : ''; }
    $('gfx-note').hidden = !wait && !bad; $('gfx-again').hidden = !wait; $('gfx-note').querySelector('p').textContent = [wait && $t('Компьютер не успевает. На паузе: {x}.', { x: wait }), bad && $t('Эта видеокарта не показывает: {x}.', { x: bad })].filter(Boolean).join(' ');
  }
  const plan = () => ({ ...Gfx.effects(cfg.gfx), place: cfg.place, night: cfg.night });      // what to prepare for a change of the picture, see warm.js
  function gfxUse() { save(); if (world && world.gfx) world.warm.change(() => { world.gfx.use(Gfx.effects(cfg.gfx)); if ($('settings').open) gfxShow(); }, plan()); gfxShow(); }
  $('settings').addEventListener('change', e => { const n = e.target; if (n.name === 'gfx') cfg.gfx = Gfx.choose(cfg.gfx, n.value); else if (/^gfx-/.test(n.id)) cfg.gfx = Gfx.flip(cfg.gfx, n.id.slice(4), n.checked); else return; gfxUse(); });
  $('gfx-again').addEventListener('click', () => { gfxUse(); $('settings').querySelector('[name=gfx]:checked').focus(); });
  /* The sound and the volume change at once. Release a slider to hear an example. */
  const HEAR = { racket: ['hit', { power: 0.7, dist: 0.8, turn: 1, bus: 'racketMe' }], ball: ['glass', { power: 0.7, dist: 3, turn: 2.6 }], room: ['hit', { power: 0.8, dist: 5, bus: 'racketOther', walls: true }], ui: ['good'], steps: ['step', { dist: 1.7, bus: 'stepsMe', how: { up: 1.6, v: 3.5, as: 'step', who: 'me' } }], people: ['pantOut', { dist: 0.3, bus: 'human', how: { calm: true, effort: 1, who: 'me' } }] };
  // the recordings of steps and breath arrive later than the first touch of a slider: try again until they load
  const sample = (a, n = 25) => { const r = Sound.play(...a); if (r && !r.length && n) setTimeout(() => sample(a, n - 1), 120); };
  function soundShow() { $('set-sound').checked = cfg.sound; $('set-courts').checked = cfg.courts; $('vol-more').hidden = $('set-out').hidden = !cfg.sound; $('settings').querySelector('form').out.value = cfg.out; $('settings').querySelector('form').hear.value = cfg.hear; $('set-hear').hidden = !cfg.sound; document.querySelectorAll('.vol input').forEach(n => { const v = cfg.vol[n.id.slice(4)]; n.value = v; n.style.setProperty('--p', v + '%'); n.nextElementSibling.textContent = v; }); }
  $('settings').addEventListener('input', e => { const n = e.target; if (n.type !== 'range') return; cfg.vol[n.id.slice(4)] = +n.value; Sound.volumes(cfg.vol); soundShow(); });
  $('settings').addEventListener('change', e => { const n = e.target; if (n.id === 'set-sound') { cfg.sound = n.checked; Sound.set(cfg.sound); soundShow(); } else if (n.id === 'set-courts') { cfg.courts = n.checked; around(); } else if (n.name === 'hear') { cfg.hear = n.value; Sound.mode(cfg.hear); } else if (n.name === 'out') { cfg.out = n.value; Sound.out(cfg.out); Sound.boot(); Sound.play(...HEAR.ball); } else if (n.type === 'range') { Sound.boot(); if (n.id !== 'vol-around') sample(HEAR[n.id.slice(4)] || HEAR.racket); } else return; save(); });
  // form submission is blocked in the artifact, so a script closes the window and not method=dialog
  $('settings').addEventListener('click', e => { if (e.target.closest('.main')) closeSettings(); });
  $('again-tour').addEventListener('click', () => { closeSettings(); tour.start(); });
  $('settings').addEventListener('submit', e => { e.preventDefault(); closeSettings(); });
  $('settings').addEventListener('close', () => {
    $('scrim').hidden = true; $('rail').inert = $('main').inert = false; if (byKey) $('gear').focus();
    const f = $('settings').querySelector('form'), KS = ['hand', 'side', 'foeL', 'foeR'], re = KS.some(k => f[k].value !== cfg[k]); for (const k of KS) cfg[k] = f[k].value; setLevel(f.level.value, { aid: f.aid.value, mode: f.mode.value }); setPlace(f.place.value, f.time.value === 'night'); save();
    if (re) { if (world) { buildPeople(); newRally(); } theory.refresh(); if (tab === 'home') home(); }
  });

  /* ---------- Sections ---------- */
  function setEye(v) { cfg.eye = v; save(); dirty = performance.now() + 900; const b = $('eye'), back = v === 'back'; b.dataset.now = v; b.querySelector('span').textContent = back ? $t('Со спины') : $t('Из глаз'); b.setAttribute('aria-label', $t('{x}: вид на корт, сменить клавишей V', { x: back ? $t('Со спины') : $t('Из глаз') })); b.title = $t('Сменить вид: V'); }
  function flipEye() { setEye(cfg.eye === 'back' ? 'pano' : 'back'); say(cfg.eye === 'back' ? $t('Вид со спины') : $t('Вид из глаз')); }
  function fit() { if (S) { S.dock = 0; S.walls = null; } const r = $('stage').getBoundingClientRect(), b = world && world.box; if (world && r.width && r.height && !(b && b[0] === r.width && b[1] === r.height)) { world.size(r.width, r.height); dirty = performance.now() + 400; } }
  const titles = () => { document.title = { home: $t('Карта навыков'), theory: $t('Теория'), play: $t('Корт') }[tab] + ', ' + 'Second Glass'; };
  /* The language changes in place: the rally, the quiz and the set continue. */
  function setLang(l) {
    cfg.lang = l; save(); I18n.use(l); words(); if (S) { for (const q of S.run.legs) if (q.told && q.rev) q.rev = q.told(); if (S.run.rev) S.run.rev = S.run.told(); } wake(); panel(); if (tab === 'home') home(); theory.words(); ears.words(); tour.words();
  }
  const pairName = p => `${$t(AIDS[p.aid].name)}, ${$t(MODES[p.mode].name).toLowerCase()}`, pairText = p => `${$t(AIDS[p.aid].text)} ${$t(MODES[p.mode].text)}`, levelName = () => $t(LEVELS[cfg.level].name);
  const levelOpts = () => Levels.ORDER.map(k => `<option value="${k}"${cfg.level === k ? ' selected' : ''}>${$t(LEVELS[k].name)}: ${pairName(Levels.of(k, cfg.own)).toLowerCase()}</option>`).join('');
  function showLevel() {
    const b = $('level'), x = levelName(); b.dataset.aid = aid(); b.querySelector('span').textContent = x; b.setAttribute('aria-label', $t('{x}: уровень, сменить клавишей L', { x })); b.title = $t('Сменить уровень: L'); Home.level($('home'), cfg);
    const late = S && S.st !== 'ready' && !over() && S.mode !== cfg.mode; $('levels').innerHTML = Levels.ORDER.map(k => `<button role="menuitemradio" data-level="${k}" aria-checked="${k === cfg.level}"><span>${$t(LEVELS[k].name)}<small>${pairName(Levels.of(k, cfg.own))}</small></span>${I.ok}</button>`).join('') + (late ? `<p>${$t('Темп сменится со следующего мяча.')}</p>` : '');
  }
  // Before a rally a change of the level starts a new set. During a rally the hint changes at once, and the tempo changes from the next ball.
  function setLevel(v, own) {
    const o = v === 'own' && own ? own : cfg.own, same = v === cfg.level && o.aid === cfg.own.aid && o.mode === cfg.own.mode; if (same) return; cfg.level = v; cfg.own = { aid: o.aid, mode: o.mode }; cfg.mode = Levels.of(v, cfg.own).mode; save(); showLevel(); if (!S) return;
    if (S.st === 'ready') { set = { d: null, list: [] }; newRally(); } else { wake(); if (S.st === 'freezeA' && S.spot === null) dock(); }
  }
  function flipLevel() { const L = Levels.ORDER; setLevel(L[(L.indexOf(cfg.level) + 1) % L.length]); say(`${$t('Уровень')}: ${levelName()}. ${pairName(Levels.of(cfg.level, cfg.own))}`); }
  /* Location and time of day: the menu on the court, the settings and the N key. */
  const PLACE = { club: 'Клуб', sea: 'Море', roof: 'Крыша', peaks: 'Горы' }, placeName = () => $t(PLACE[cfg.place]), timeName = () => cfg.night ? $t('Ночь') : $t('День');
  function showPlace() {
    const b = $('place'), x = placeName() + ', ' + timeName().toLowerCase(); b.dataset.now = cfg.night ? 'night' : 'day'; b.querySelector('span').textContent = placeName(); b.setAttribute('aria-label', $t('Где играем: {x}', { x })); b.title = $t('Место и время суток, день или ночь: N');
    const m = $('places'), item = (k, v, n) => `<button role="menuitemradio" data-${k}="${v}"><span>${n}</span>${I.ok}</button>`;
    if (m.lang !== I18n.lang) { m.lang = I18n.lang; m.innerHTML = `<div role="group" aria-label="${$t('Где играем')}">${Object.keys(PLACE).map(k => item('place', k, $t(PLACE[k]))).join('')}</div><div role="group" aria-label="${$t('Время суток')}">${item('time', 'day', $t('День'))}${item('time', 'night', $t('Ночь'))}</div>`; }
    m.querySelectorAll('button').forEach(o => o.setAttribute('aria-checked', o.dataset.place ? o.dataset.place === cfg.place : (o.dataset.time === 'night') === cfg.night));
  }
  // the surroundings are audible only on the court, not in the theory and not in a hidden tab
  function around() { Sound.around({ on: cfg.view === 'play' && !document.hidden, place: cfg.place, night: cfg.night, courts: cfg.courts }); }
  document.addEventListener('visibilitychange', around);
  function setPlace(p, night) { if (p === cfg.place && night === cfg.night) return; cfg.place = p; cfg.night = night; save(); showPlace(); around(); if (world) world.warm.change(() => world.setPlace(p, night), plan()); }
  function flipNight() { setPlace(cfg.place, !cfg.night); say(placeName() + ', ' + timeName().toLowerCase()); }
  { let mouse = false; const m = $('places'), all = () => [...m.querySelectorAll('button')];
    m.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setPlace(b.dataset.place || cfg.place, b.dataset.time ? b.dataset.time === 'night' : cfg.night); });      // the menu stays open: users pick the place and the time one after the other and see the court at once
    m.addEventListener('toggle', e => { const on = e.newState === 'open'; $('place').setAttribute('aria-expanded', on); if (on) { mouse = false; m.querySelector('[aria-checked=true]').focus(); } else if (mouse) I.blur($('place')); });
    addEventListener('pointerdown', () => { mouse = true; }, true); addEventListener('keydown', () => { mouse = false; }, true);      // after the mouse, Space controls the rally again
    m.addEventListener('keydown', e => { const a = all(), i = a.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.code]; if (d) { e.preventDefault(); a[(i + d + a.length) % a.length].focus(); } e.stopPropagation(); }); }
  { const m = $('levels'); m.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setLevel(b.dataset.level); m.hidePopover(); if (e.detail) I.blur($('level')); });
    m.addEventListener('toggle', e => { const on = e.newState === 'open'; $('level').setAttribute('aria-expanded', on); if (on) m.querySelector('[aria-checked=true]').focus(); });
    m.addEventListener('keydown', e => { const a = [...m.querySelectorAll('button')], i = a.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.code]; if (d) { e.preventDefault(); a[(i + d + a.length) % a.length].focus(); } e.stopPropagation(); }); }
  function words() { I18n.page(); showLevel(); showPlace(); setEye(cfg.eye === 'back' ? 'back' : 'pano'); titles(); if ($('settings').open) { looks(); gfxShow(); const f = $('settings').querySelector('form'); ownShow(f.level.value, { aid: f.aid.value, mode: f.mode.value }); } $('lang').querySelector('span').textContent = I18n.LANGS[I18n.lang]; document.querySelectorAll('#langs button').forEach(b => b.setAttribute('aria-checked', b.lang === I18n.lang)); }
  const langs = $('langs'); langs.innerHTML = Object.entries(I18n.LANGS).map(([k, n]) => `<button role="menuitemradio" lang="${k}">${n}${I.ok}</button>`).join('');
  langs.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setLang(b.lang); langs.hidePopover(); if (e.detail) I.blur($('lang')); });
  langs.addEventListener('toggle', e => { const on = e.newState === 'open'; $('lang').setAttribute('aria-expanded', on); if (on) langs.querySelector('[aria-checked=true]').focus(); });
  langs.addEventListener('keydown', e => { const a = [...langs.children], i = a.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.code]; if (d) { e.preventDefault(); a[(i + d + a.length) % a.length].focus(); } e.stopPropagation(); });
  const home = () => Home.render($('home'), cfg, theory.state.mem, !!tour.step);
  function setView(v) {
    tab = cfg.view = v; save(); around(); $('eye').hidden = $('level').hidden = $('place').hidden = v !== 'play'; $('home').hidden = v !== 'home'; $('theory').hidden = v !== 'theory'; $('ears').hidden = v !== 'ears'; $('app').hidden = v !== 'play';
    document.querySelectorAll('#views [data-view]').forEach(b => b.dataset.view === (v === 'ears' ? 'home' : v) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    if (v === 'play') fit();
    v === 'theory' ? theory.show() : theory.hide(); v === 'ears' ? ears.show() : ears.hide(); if (v === 'home') home(); if (v !== 'play' && S && S.st !== 'ready') newRally();
    if (v !== 'play') $(v).scrollTop = 0; titles();
  }
  const theory = Theory({ cfg, play: (drill, variant) => { cfg.drill = drill; cfg.variant[drill] = variant; save(); newRally(); setView('play'); } });
  const tour = Tour({ view: () => tab, S: () => S, label: () => !chip.hidden, go: setView, lang: setLang, say, done: () => { cfg.tour = 1; save(); if (tab === 'home') home(); } });
  const ears = Ears({ cfg, save, sound: () => { cfg.sound = true; Sound.set(true); save(); Sound.boot(); } });
  function fail(h, p, again) { const l = $('load'); l.className = 'fail'; l.hidden = false; l.innerHTML = `<p>${h}</p><p>${p}</p>${again ? `<button class="main" onclick="location.reload()">${$t('Обновить страницу')}</button>` : ''}`; if (!l.isConnected) $('stage').append(l); }

  /* ---------- Start ---------- */
  if (!PLACE[cfg.place]) cfg.place = 'club'; cfg.night = !!cfg.night; cfg.variant = { ...cfg.variant }; cfg.days = { ...cfg.days }; cfg.sets = { ...cfg.sets }; Sound.set(cfg.sound); cfg.vol = Sound.volumes(cfg.vol); if (cfg.out !== 'speakers') cfg.out = 'phones'; Sound.out(cfg.out); if (cfg.hear !== 'focus') cfg.hear = 'court'; Sound.mode(cfg.hear); cfg.ears = Object.fromEntries(EarsCore.ORDER.filter(k => cfg.ears && Number.isInteger(cfg.ears[k])).map(k => [k, cfg.ears[k]])); if (cfg.view === 'ears') cfg.view = 'home'; I18n.use(cfg.lang = I18n.first()); words();
  setView(['home', 'theory', 'play'].includes(cfg.view) ? cfg.view : 'home');
  // Show the page first, then build the court: the skill map and the theory do not have to wait for it.
  let slow = 0; const open = () => {
    try { world = new World($('view'), cfg.place, cfg.night); } catch (e) { console.warn('No WebGL:', e.message); }
    if (!world) return fail($t('Корт не открылся'), $t('Браузер не дал доступ к трёхмерной графике. Включи аппаратное ускорение в его настройках или открой тренажёр в другом браузере. Теория и карта навыков работают и так.'));
    new ResizeObserver(fit).observe($('stage')); fit();
    buildPeople(); newRally();
    if (world.gfx) { world.gfx.onChange = () => { wake(); if ($('settings').open) { gfxShow(); say($('gfx-note').querySelector('p').textContent); } }; world.onReady = wake; Humans.onReady = () => world.gfx.onPeople(); Humans.onShow = wake; Humans.warm = L => world.warm.programs(L).then(() => world.warm.textures(L)); }
    let ghost = false; world.warm.poses = [[() => { ghost = fig.me.clear; fig.me.ghost(true); }, () => fig.me.ghost(ghost)]];      // both looks of the player are prepared in advance so that the first pause does not stutter
    world.warm.onBusy = on => { clearTimeout(slow); if (on) slow = setTimeout(() => $('stage').setAttribute('aria-busy', 'true'), 350); else $('stage').removeAttribute('aria-busy'); };
    world.warm.change(() => { if (world.gfx) world.gfx.use(Gfx.effects(cfg.gfx)); if ($('settings').open) gfxShow(); }, plan()).then(() => {
      world.render(); raf = requestAnimationFrame(frame); const l = $('load'); l.classList.add('off'); setTimeout(() => { if (l.className === 'off') l.hidden = true; }, 450);
      if (!cfg.tour && !navigator.webdriver) tour.start();      // a script that drives the browser is not a new user; the smoke test turns this off
      world.ready().then(Sound.load);      // the sounds wait until the picture is loaded
    });
    document.fonts.load('800 84px "Sofia Sans Extra Condensed"', '123').then(() => { world.refont(); wake(); }, () => { /* a system font takes its place */ });
    $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); fail($t('Видеокарта отключилась'), $t('Прогресс сохранён. Обнови страницу, и корт вернётся.'), true); });
  };
  requestAnimationFrame(() => setTimeout(open));
  window.__padel = { tour, get moves() { return S.mv ? S.mv.L : []; }, swingsOf, setEye, theory, setView, get S() { return S; }, get set() { return set; }, cfg, newRally, start, main, chooseSpot, setPart, toAim, draw, step, frame, stop: () => cancelAnimationFrame(raf), pick, choosePhase, confirmShot, swing, setShot, get world() { return world; }, get frames() { return frames; }, fig, get fp() { return fp; }, people: buildPeople, ballAt, here, cam, panel, ear, listener, get events() { return allEvents(); } };
})();
