// Languages: each Russian text has a translation, the topics have the same structure, and no Russian words stay in the review.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const I = require('../js/i18n.js'); require('../js/lang/en.js'); require('../js/lang/es.js');
const D = require('../js/drills.js'), P = require('../js/physics.js'), C = require('../js/coach.js'), N = require('../js/long.js'), T = require('../js/topics.js'), RU = /[А-Яа-яЁё]/, L = ['en', 'es'], src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const vars = s => (s.match(/\{\w+\}/g) || []).sort().join();
test('the dictionaries have the same keys and placeholders and no Cyrillic', () => {
  const K = Object.keys(I.DICT.en.ui); assert.deepEqual(K.slice().sort(), Object.keys(I.DICT.es.ui).sort());
  for (const l of L) for (const k of K) { const v = I.DICT[l].ui[k]; assert.ok(v && !RU.test(v), l + ': ' + k); assert.equal(vars(v), vars(k), l + ': ' + k); if (k.split('|').length === 3) assert.equal(v.split('|').length, 2, k); }
});
test('each text of the code and the page is in the dictionary', () => {
  const need = new Set(), ui = I.DICT.en.ui; for (const f of ['main', 'home', 'theory', 'map', 'coach']) { const s = src(`js/${f}.js`); for (const m of s.matchAll(/\$[tn]\((?:[^'()]*,\s*)?'([^']+)'/g)) if (RU.test(m[1])) need.add(m[1]); }
  for (const f of ['main', 'home', 'coach', 'levels', 'flight', 'tour']) for (const m of src(`js/${f}.js`).replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(x => x.replace(/\s\/\/.*$/, '')).join('\n').matchAll(/'([^'\n]*)'/g)) if (RU.test(m[1]) && !/[`$<]/.test(m[1])) need.add(m[1]);
  for (const g of Object.values(D.DRILLS)) { need.add(g.name); for (const v of Object.values(g.variants)) need.add(v.name); } for (const s of [...Object.values(D.SPINS), ...Object.values(D.SHOTS)]) need.add(s.name);
  for (const b of [...Object.values(N.FOES), ...N.BALLS, ...Object.values(N.ANY)]) need.add(b.name);
  for (const t of T.TOPICS) for (const s of t.src) need.add(s[0]); for (const g of Object.values(T.GROUPS)) need.add(g);
  const body = src('index.html').split('<body>')[1]; for (const m of body.matchAll(/>([^<>]+)</g)) if (RU.test(m[1]) && m[1].trim() !== 'Русский') need.add(m[1].trim()); for (const m of body.matchAll(/(?:aria-label|title)="([^"]+)"/g)) if (RU.test(m[1])) need.add(m[1]);
  assert.ok(need.size > 330, 'texts found: ' + need.size); assert.deepEqual([...need].filter(k => !(k in ui)), []);
});
test('topics: the same number of steps, points and answers as in Russian', () => {
  T.use('ru'); const shape = () => T.TOPICS.map(t => [t.id, t.scene.steps.map(s => typeof s.text !== 'undefined').length, t.scene.steps.every(s => s.text), t.key.length, t.bad.length, t.quiz.map(q => [!!q.q, q.opts ? q.opts.length : 0, !!q.why])]), ru = JSON.stringify(shape()), first = T.TOPICS[0].name;
  for (const l of L) { for (const t of T.TOPICS) { const x = I.DICT[l].topics[t.id]; assert.equal(x.steps.length, t.scene.steps.length, l + t.id); assert.equal(x.quiz.length, t.quiz.length, l + t.id); } T.use(l); assert.equal(JSON.stringify(shape()), ru); for (const h of ['left', 'right']) for (const s of ['left', 'right']) { const c = T.context(h, s); for (const t of T.TOPICS) for (const x of [t.name, t.lead, ...t.scene.steps.map(q => q.text), ...t.key, ...t.bad, ...t.quiz.flatMap(q => [q.q, q.why, ...(q.opts || [])])]) assert.ok(!RU.test(T.say(x, c)), l + ' ' + t.id); } }
  T.use('ru'); assert.equal(T.TOPICS[0].name, first);
});
test('the review is complete in each language: no Russian words and no empty placeholders', () => {
  for (const l of L) { I.use(l); I.missing.clear(); for (const k of Object.keys(D.DRILLS)) for (let s = 1; s <= 14; s++) for (const hand of ['left', 'right']) {
    const r = D.makeRally(k, { seed: s * 61, side: 'right', hand, spin: 'mix' }), out = [C.tip(r)]; if (r.spinKind) out.push(C.spinNote(r), C.spinName(r));
    for (const p of D.spots(r)) { out.push(C.steps(r.home, p), C.shift(r.home, p)); const path = { t0: r.read, end: 9, at: () => ({ x: p.x, z: p.z, v: 0 }) }, base = { ral: r, stand: p, path, spots: D.spots(r), meAt: p, contact: null }; for (const ph of ['air', 'floor', 'glass1', 'glass2']) { const v = C.review({ ...base, phase: ph, by: 'me' }); out.push(v.head, v.tip, ...v.rows.map(x => x.text)); } if (r.pair) { const v = C.review({ ...base, by: 'pa', paHit: r.paBest ? { player: r.paBest.stand } : null }); out.push(v.head, ...v.rows.map(x => x.text)); } }
    for (const id of Object.keys(D.SHOTS)) for (const t of [{ x: 2, z: -8 }, { x: 0, z: -5 }, { x: -2, z: -3 }]) out.push(C.aimText(id, t, r)); for (const x of out) assert.ok(!RU.test(x) && !/undefined|NaN|\{\w+\}/.test(x), l + ': ' + x);
  } assert.deepEqual([...I.missing], []); } I.use('ru');
});
test('the review of a long rally is complete in each language', () => {
  const play = require('./long-play.js'), games = [1, 2, 3, 4, 5, 6].map(s => play({ seed: s * 997, side: 'right', hand: 'right', foe: 'medium' }, s > 4 ? (r, c, o) => o[o.ids[2]] : null));
  for (const l of L) { I.use(l); I.missing.clear(); for (const g of games) {
    const legs = g.legs.map((q, i) => { const { ral: r, contact: c } = q, path = { t0: r.read, end: 9, at: () => ({ ...c.player, v: 0 }) }, fault = !!g.miss && i === g.legs.length - 1; c.phase = c.phase || 'floor'; return { r, by: q.by, contact: c, shot: q.shot, target: q.target, our: q.our, net: N.after(r, c, q.shot, q.our).net, fault, rev: C.review({ ral: r, stand: c.player, path, spots: D.spots(r), meAt: c.player, contact: c, phase: c.phase, by: q.by, paHit: q.by === 'pa' ? c : null, shotId: q.shot, target: q.target, our: q.our, fault }) }; });
    const v = C.long(legs), out = [v.head, v.end, v.turn, v.tip, v.net ? v.net.text : '', ...v.hits.flatMap(h => [h.name, h.ball, ...h.rows.map(x => x.text)])]; assert.equal(v.hits.length, legs.length); assert.ok(v.total >= 0 && v.total <= 100); for (const x of out) assert.ok(typeof x === 'string' && !RU.test(x) && !/undefined|NaN|\{\w+\}/.test(x), l + ': ' + x);
  } assert.deepEqual([...I.missing], []); } I.use('ru');
});
test('numbers and the words after them', () => {
  I.use('ru'); assert.equal(I.$n(21, 'тема|темы|тем'), 'тема'); assert.equal(I.$n(12, 'тема|темы|тем'), 'тем'); assert.equal(I.$t('Удар##кнопка'), 'Удар'); assert.equal(I.num(1.25, 1), (1.25).toFixed(1).replace('.', ','));
  I.use('en'); assert.equal(I.$n(1, 'тема|темы|тем'), 'topic'); assert.equal(I.num(1.5, 1), '1.5'); I.use('es'); assert.equal(I.$n(3, 'тема|темы|тем'), 'temas'); assert.equal(I.num(1.5, 1), '1,5'); I.use('ru');
});

test('the first language is English, and an earlier choice stays', () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), first = v => { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => v } }); return I.first(); };
  try { assert.deepEqual([null, '{"lang":"ru"}', '{"lang":"es"}', '{"lang":"xx"}', '{}', 'garbage'].map(first), ['en', 'ru', 'es', 'en', 'en', 'en']); } finally { if (was) Object.defineProperty(globalThis, 'localStorage', was); else delete globalThis.localStorage; }
});
