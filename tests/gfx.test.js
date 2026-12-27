// Графика: наборы эффектов, чтение сохранённого, паузы на медленном компьютере и откат после сбоя.
const test = require('node:test'), assert = require('node:assert'), G = require('../js/gfx.js');
const on = s => G.KEYS.filter(k => s[k]).join();
// Подставные эффекты и видеокарта. bad — какие эффекты портят кадр: 'throw' падают, 'gl' оставляют ошибку WebGL, 'create' не создаются.
function rig(bad = {}, caps = {}) {
  const calls = []; let err = 0;
  const fx = (name, keys) => ({ create() {
    if (keys.some(k => bad[k] === 'create')) throw new Error('create ' + name); let s = {};
    const hit = () => { for (const k of keys) if (s[k]) { if (bad[k] === 'throw') throw new Error(k); if (bad[k] === 'gl') err = 1282; } };
    const e = { setOn(v) { s = typeof v === 'object' ? v : { fine: s.fine, [keys[0]]: v }; if (keys.some(k => s[k] && bad[k] === 'on')) throw new Error('on ' + name); }, onPlace() { calls.push('place ' + name); }, render() { hit(); calls.push(name); return null; }, hit, setSoft(v) { s = { ...s, soft: v }; }, setDetail(taps) { s = { ...s, fine: taps > 14 }; } }; if (name === 'materials' || name === 'real') made.push(e); return e; } });      // материалы и свет работают внутри кадра сцены
  const made = []; Object.assign(globalThis, { GfxReal: fx('real', ['real', 'soft', 'fine']), GfxAo: fx('ao', ['ao']), GfxMaterials: fx('materials', ['textures']), GfxReflect: fx('reflect', ['reflect']), GfxLight: fx('light', ['light']), GfxPost: fx('post', ['bloom', 'grade']) });
  const gl = { getError() { const e = err; err = 0; return e; }, isContextLost: () => !!caps.lost };
  const r = { capabilities: { isWebGL2: caps.gl2 !== false }, extensions: { has: () => caps.half !== false }, debug: {}, shadowMap: {}, getContext: () => gl, setRenderTarget() {}, resetState() {}, render() { for (const e of made) e.hit(); calls.push('scene'); } };
  const p = new G.Pipeline({ r, scene: { traverse() {}, fog: { color: { clone() { return this; }, copy() { return this; }, convertLinearToSRGB() { return this; } } } }, cam: {} }); p.target = () => ({}); return { p, calls };
}
const quiet = f => { const e = console.error; console.error = () => {}; try { return f(); } finally { console.error = e; } };

test('сохранённый выбор: понятное остаётся, испорченное заменяется набором по умолчанию', () => {
  for (const x of [undefined, null, 5, 'high', [], { level: 'mega' }, { level: 'own' }, { level: 'own', own: 7 }, { level: 'toString' }, { level: {} }]) assert.equal(G.read(x).level, G.FIRST, JSON.stringify(x));
  for (const l of Object.keys(G.LEVELS)) assert.equal(G.read({ level: l }).level, l);
  assert.equal(on(G.effects(G.read({ level: 'own', own: { bloom: true, light: 'yes', junk: true } }))), 'bloom');
  assert.equal(on(G.LEVELS.simple), ''); assert.equal(on(G.LEVELS.ultra), G.KEYS.join()); assert.equal(on(G.LEVELS.high), G.KEYS.filter(k => k !== 'fine').join()); for (const k of G.SHED) assert.ok(G.KEYS.includes(k));
});
test('щелчок по эффекту делает набор своим, а свой набор запоминается', () => {
  let g = G.flip(G.read({ level: 'high' }), 'light', false); assert.equal(g.level, 'own'); assert.equal(on(G.effects(g)), 'real,textures,soft,ao,reflect,bloom,grade');
  g = G.choose(g, 'simple'); assert.equal(on(G.effects(g)), ''); g = G.choose(g, 'own'); assert.equal(on(G.effects(g)), 'real,textures,soft,ao,reflect,bloom,grade');
  assert.equal(on(G.effects(G.choose(G.read({ level: 'simple' }), 'own'))), ''); assert.deepEqual(G.read(JSON.parse(JSON.stringify(g))), g);
});
test('медленный компьютер: эффекты уходят по одному, выбор цел, ручная смена всё возвращает', () => {
  const { p } = rig(), seen = []; p.onChange = k => seen.push(k); p.use(G.LEVELS.ultra);
  for (const k of G.SHED) { assert.ok(p.shed()); assert.equal(p.set[k], false); } assert.equal(p.shed(), false); assert.deepEqual(seen, G.SHED); assert.equal(on(p.set), ''); assert.equal(on(p.want), G.KEYS.join());
  p.use(G.LEVELS.ultra); assert.equal(on(p.set), G.KEYS.join()); assert.deepEqual(p.paused, {});
});
test('сбой одного эффекта: он выключен, остальные работают', () => quiet(() => {
  for (const how of ['throw', 'gl']) for (const k of G.KEYS) { const { p, calls } = rig({ [k]: how }); p.use(G.LEVELS.ultra); p.render(); assert.deepEqual(Object.keys(p.broken), [k], how + ' ' + k); assert.equal(on(p.set), G.KEYS.filter(x => x !== k && !(k === 'real' && x === 'soft')).join()); assert.equal(calls.at(-1), 'post'); assert.equal(on(p.want), G.KEYS.join()); }
  for (const how of ['create', 'on']) { let { p } = rig({ reflect: how }); p.use(G.LEVELS.ultra); p.render(); assert.equal(on(p.set), 'real,textures,soft,ao,bloom,light,grade,fine', how); ({ p } = rig({ bloom: how })); p.use(G.LEVELS.ultra); p.render(); assert.equal(on(p.set), 'real,textures,soft,reflect,fine', how); }
}));
test('сбой посреди игры, когда ошибки уже не проверяются', () => quiet(() => {
  const bad = {}, { p } = rig(bad); p.use(G.LEVELS.ultra); for (let i = 0; i < 5; i++) p.render(); assert.deepEqual(p.broken, {}); bad.light = 'throw'; p.render(); assert.deepEqual(Object.keys(p.broken), ['light']);
}));
test('старая видеокарта и потерянный контекст', () => quiet(() => {
  let { p } = rig({}, { gl2: false }); p.use(G.LEVELS.ultra); assert.equal(p.on, false);
  ({ p } = rig({}, { half: false })); p.use(G.LEVELS.ultra); assert.equal(on(p.set), 'textures');
  ({ p } = rig({ bloom: 'gl' }, { lost: true })); p.use(G.LEVELS.ultra); p.render(); assert.deepEqual(p.broken, {});
}));
test('мягкие тени — часть настоящего света: без него их нет', () => {
  const { p } = rig(); p.use({ ...G.LEVELS.high, real: false }); assert.equal(p.set.soft, false); assert.equal(p.want.soft, true); p.use(G.LEVELS.high); assert.equal(p.set.soft, true);
});
test('небо: у каждого времени суток есть сведения и свой файл со снимком', () => {
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), self = {}; new Function('self', fs.readFileSync(path.join(root, 'js/skies.js'), 'utf8'))(self); assert.deepEqual(Object.keys(self.SKIES).sort(), ['day', 'evening']);
  for (const [k, s] of Object.entries(self.SKIES)) { assert.ok(!s.src && s.mean.length === 3 && s.bright.length === 2 && s.down > 0, k); new Function('self', fs.readFileSync(path.join(root, `js/sky/${k}.js`), 'utf8'))(self); assert.match(self.SKY[k].slice(0, 40), /^data:image\/webp;base64,UklG/); }
  assert.ok(fs.statSync(path.join(root, 'js/skies.js')).size < 2000, 'снимки снова в файле, который задерживает открытие страницы'); assert.ok(!/js\/sky\//.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')));
});
