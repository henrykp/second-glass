/* The sound panel for a developer. It has no sound of its own: only Sound, the mixer and the schedule from the game. It is not published: npm run site does not take it. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), B = SoundMixer.BUSES, KINDS = { hit: 'Racket', floor: 'Turf', glass: 'Glass', mesh: 'Fence', net: 'Net', cord: 'Net tape', step: 'Footstep', exhale: 'Breath' };
  $('kind').innerHTML = Object.entries(KINDS).map(q => `<option value="${q[0]}">${q[1]}</option>`).join(''); $('around').innerHTML += Object.keys(SoundAround.SCENES).flatMap(p => ['day', 'night'].map(n => `<option value="${p},${n}">${p}, ${n}</option>`)).join('');
  const ball = { x: -2, z: -6 }, me = { x: 1.9, z: 6.8 }, val = id => +$(id).value, head = () => { const a = val('yaw') * Math.PI / 180; return { x: me.x, y: 1.64, z: me.z, fx: Math.sin(a), fy: 0, fz: -Math.cos(a), ux: 0, uy: 1, uz: 0 }; };
  let rate = 1, run = null, waves = [], n = 0, peak = 0, clip = 0, meters = null, drag = null;

  /* ---------- One sound ---------- */
  const event = (x = {}) => ({ kind: $('kind').value, x: ball.x, y: val('y'), z: ball.z, vn: val('vn'), vt: val('vt'), slip: val('slip'), q: val('q'), up: val('vn') / 5, v: val('vt') / 5, effort: 0.6, calm: true, who: $('who').value, seed: 7, nth: n, id: 'panel:' + n++, ...x });
  const bus = e => e.kind === 'hit' ? e.who === 'me' ? 'racketMe' : 'racketOther' : e.kind === 'step' ? e.who === 'me' ? 'stepsMe' : 'stepsOther' : e.kind === 'exhale' ? 'human' : 'ball';
  function one(x, wait = 0) { ready(() => { const e = event(x), h = head(); Sound.listen(h); Sound.play(e.kind, { event: e, pos: { x: e.x, y: e.y, z: e.z }, head: h, bus: bus(e), at: Sound.ctx.currentTime + 0.05 + wait, take: x && x.take !== undefined ? x.take : $('take').value === '' ? undefined : +$('take').value }); setTimeout(() => wave(e), wait * 1000); }); }
  function ready(f, k = 100) { Sound.boot(); meter(); if (Sound.ctx && Sound.ctx.state === 'running' && Sound.ready().length > 4 && Sound.tuned()) f(); else if (k) setTimeout(() => ready(f, k - 1), 50); }
  function takes() { const b = (window.SAMPLES || {})[$('kind').value] || (window.SAMPLES_MOVE || {})[$('kind').value], c = $('take').value; $('take').innerHTML = '<option value="">As in the game</option>' + (Array.isArray(b) ? b.map((_, i) => `<option value="${i}">${i + 1}</option>`).join('') : ''); $('take').value = c; if ($('take').selectedIndex < 0) $('take').value = ''; return Array.isArray(b) ? b.length : 0; }
  $('one').onclick = () => one(); $('soft').onclick = () => [4, 8, 12, 17, 24].forEach((v, i) => one({ vn: v, up: v / 5 }, i * 0.7)); $('all').onclick = () => { for (let i = 0; i < takes(); i++) one({ take: i }, i * 0.6); };

  /* ---------- Scenarios: through Sound.sync, as a rally ---------- */
  $('sc').innerHTML = Scenarios.ORDER.map((id, i) => { const s = Scenarios.build(id); return `<button data-sc="${id}">${i + 1}. ${s.name}<small>${s.listen}</small></button>`; }).join('');
  function start(id) { ready(() => { const s = Scenarios.build(id); Object.assign(me, { x: s.head.x, z: s.head.z }); $('yaw').value = 0; run = { s, t: -0.15, on: true, was: performance.now(), key: {}, seen: new Set() }; $('seek').max = s.end; mark(); }); }
  function halt() { if (run) { run.on = false; push(performance.now()); } mark(); }
  const mark = () => document.querySelectorAll('[data-sc]').forEach(b => b.setAttribute('aria-pressed', !!run && run.on && run.s.id === b.dataset.sc));
  const push = now => { const h = head(); Sound.sync({ rally: run.key, events: run.s.events, moves: run.s.moves, t: run.t, rate, run: run.on, until: run.s.end, frame: now, head: h, ear: e => ({ pos: { x: e.x, y: e.y, z: e.z }, head: h, shade: 0 }) }); };
  $('sc').onclick = e => { const b = e.target.closest('[data-sc]'); if (b) run && run.on && run.s.id === b.dataset.sc ? halt() : start(b.dataset.sc); }; $('stop').onclick = halt; $('seek').oninput = () => { if (run) { run.t = val('seek'); run.seen.clear(); run.s.events.concat(run.s.moves).forEach(e => e.t < run.t && run.seen.add(e.id)); } };
  document.querySelectorAll('[data-rate]').forEach(b => b.onclick = () => { rate = +b.dataset.rate; document.querySelectorAll('[data-rate]').forEach(x => x.setAttribute('aria-pressed', x === b)); });

  /* ---------- Diagram ---------- */
  const line = (a, b, c, d, w, k) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${k}" stroke-width="${w}"/>`, base = '<clipPath id="in"><rect x="-5" y="-10" width="10" height="20"/></clipPath><rect x="-5" y="-10" width="10" height="20" fill="#3f72a2"/>' + line(-5, 0, 5, 0, 0.12, '#fff') + line(-5, 6.95, 5, 6.95, 0.06, '#fff') + line(-5, -6.95, 5, -6.95, 0.06, '#fff') + line(0, -6.95, 0, 6.95, 0.06, '#fff') + [-1, 1].map(s => line(-5, s * 10, 5, s * 10, 0.24, '#5e93a5') + [-1, 1].map(q => line(q * 5, s * 10, q * 5, s * 6, 0.24, '#5e93a5') + line(q * 5, s * 6, q * 5, 0, 0.1, '#8b9299')).join('')).join('');
  $('map').innerHTML = base + '<g id="dyn"></g>';
  const wave = e => { waves.push({ t: performance.now(), src: [{ x: e.x, z: e.z, g: 1 }, ...(SoundMove.KINDS[e.kind] ? [] : SoundCourt.mirrors(e, head())).map(m => ({ x: m.pos.x, z: m.pos.z, g: m.gain }))] }); if (waves.length > 6) waves.shift(); };
  function draw(now) {
    waves = waves.filter(w => now - w.t < 1600); const h = head(), src = run && run.on ? null : { ...ball, y: val('y') }; let s = '';
    if (src && !SoundMove.KINDS[$('kind').value]) for (const m of SoundCourt.mirrors(src, h)) s += `<polyline points="${src.x},${src.z} ${m.hit.x},${m.hit.z} ${h.x},${h.z}" fill="none" stroke="#fff" stroke-opacity="${0.25 + 0.6 * m.gain}" stroke-width=".05" stroke-dasharray=".25 .2"/>`;
    s += '<g clip-path="url(#in)" fill="none" stroke="#dbe534">' + waves.map(w => w.src.map(q => { const r = (now - w.t) / 1000 * 343 / 20; return `<circle cx="${q.x}" cy="${q.z}" r="${r}" stroke-opacity="${Math.max(0, q.g * (1 - (now - w.t) / 1600))}" stroke-width=".12"/>`; }).join('')).join('') + '</g>';
    s += `<path d="M${h.x} ${h.z}l${h.fx * 1.6 - h.fz * 0.9} ${h.fz * 1.6 + h.fx * 0.9}l${h.fz * 1.8} ${-h.fx * 1.8}z" fill="#fff" fill-opacity=".3"/><circle data-drag="me" cx="${h.x}" cy="${h.z}" r=".42" fill="#fff" stroke="#17202a" stroke-width=".08" style="cursor:grab"/>`;
    const E = run && run.on ? run.s.events.concat(run.s.moves).filter(e => run.t >= e.t && run.t < e.t + 0.5) : []; s += src ? `<circle data-drag="ball" cx="${ball.x}" cy="${ball.z}" r=".34" fill="#dbe534" stroke="#17202a" stroke-width=".08" style="cursor:grab"/>` : E.map(e => `<circle cx="${e.x}" cy="${e.z}" r=".26" fill="${e.kind === 'hit' ? '#f2935a' : '#dbe534'}" stroke="#17202a" stroke-width=".06"/>`).join(''); $('dyn').innerHTML = s;
  }
  const map = $('map'), spot = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(map.getScreenCTM().inverse()); return { x: Math.max(-4.97, Math.min(4.97, p.x)), z: Math.max(-9.97, Math.min(9.97, p.y)) }; };
  map.onpointerdown = e => { const d = e.target.dataset.drag; if (d) { drag = d; map.setPointerCapture(e.pointerId); } }; map.onpointermove = e => { if (drag) Object.assign(drag === 'me' ? me : ball, spot(e)); }; map.onpointerup = () => { if (drag === 'ball' && !(run && run.on)) one(); drag = null; };

  /* ---------- Meters ---------- */
  const db = v => v > 1e-5 ? (20 * Math.log10(v)).toFixed(1) : '−∞', buf = new Float32Array(2048);
  $('buses').innerHTML = Object.keys(B).filter(k => k !== 'voice').map(k => `<tr><td>${k}</td><td><meter min="-60" max="0" value="-60" data-m="${k}"></meter></td><td><button data-f="solo" data-k="${k}" aria-pressed="false" aria-label="Solo ${k}">S</button></td><td><button data-f="muted" data-k="${k}" aria-pressed="false" aria-label="Mute ${k}">M</button></td></tr>`).join('');
  $('buses').onclick = e => { const b = e.target.closest('button'); if (!b) return; Sound.boot(); meter(); const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); Sound.mixer.flag(b.dataset.f, b.dataset.k, v); };
  function meter() { if (meters || !Sound.mixer) return; meters = {}; const tap = x => { const a = Sound.ctx.createAnalyser(); a.fftSize = 2048; x.connect(a); return a; }; for (const k in B) meters[k] = tap(Sound.mixer.to(k)); meters.out = tap(Sound.mixer.out); }
  const top = a => { a.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); return m; };
  function show() {
    if (!meters) return; const p = top(meters.out); let c = 0; for (const v of buf) if (Math.abs(v) >= 0.999) c++; clip += c; peak = Math.max(peak, p); const st = Sound.stats(); $('peak').textContent = db(peak) + ' dB'; $('lim').textContent = Sound.mixer.lim.reduction.toFixed(1) + ' dB'; $('clip').textContent = clip; $('clip-box').className = clip ? 'warn' : ''; $('voices').textContent = st.voices; $('delay').textContent = (st.delay * 1000).toFixed(0) + ' ms';
    document.querySelectorAll('[data-m]').forEach(m => { m.value = Math.max(-60, 20 * Math.log10(top(meters[m.dataset.m]) + 1e-6)); }); const now = Sound.ctx.currentTime;
    $('log').innerHTML = Sound.log.slice(-14).reverse().map(e => `<tr><td>${e.dead ? 'cancelled' : e.at > now ? 'scheduled' : now - e.at < 0.3 ? 'plays' : 'done'}</td><td>${KINDS[e.kind] || e.kind}</td><td>${e.echo ? 'reflections' : e.bus}</td><td>${e.take + 1}</td><td>${db(e.loud)} dB</td><td>${e.dist.toFixed(1)} m</td><td>${(e.way * 1000).toFixed(0)} ms</td><td>${e.echo || ''}</td></tr>`).join('');
  }
  $('reset').onclick = () => { peak = clip = 0; };
  const words = () => document.querySelectorAll('label').forEach(l => { const i = l.querySelector('input[type=range]'), o = l.querySelector('output'); if (i && o && i.id !== 'seek') o.textContent = i.value + ({ vn: ' m/s', vt: ' m/s', slip: ' m/s', y: ' m', yaw: '°' }[i.id] || ''); });
  addEventListener('input', words); words(); $('kind').onchange = takes; $('out').onchange = () => Sound.out($('out').value); $('mode').onchange = () => Sound.mode($('mode').value); $('room').oninput = () => Sound.volumes({ room: val('room') }); $('around').onchange = () => { Sound.boot(); meter(); const [p, q] = $('around').value.split(','); Sound.around({ on: !!p, place: p || 'club', night: q === 'night', courts: true }); };

  let was = 0; (function frame(now) {
    if (run && run.on) { run.t += Math.min(0.05, (now - run.was) / 1000) * rate; run.was = now; push(now); $('seek').value = run.t; $('seek-o').textContent = Math.max(0, run.t).toFixed(2) + ' s'; for (const e of run.s.events) if (e.t <= run.t && !run.seen.has(e.id)) { run.seen.add(e.id); wave(e); } if (run.t > run.s.end) halt(); }
    draw(now); if (now - was > 90) { was = now; show(); } requestAnimationFrame(frame);
  })(0); setTimeout(takes, 1500); window.__panel = { start, halt, one, get run() { return run; }, get clip() { return clip; }, get peak() { return peak; } };
})();
