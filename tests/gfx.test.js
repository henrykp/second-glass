// Графика: наборы эффектов, чтение сохранённого, паузы на медленном компьютере и откат после сбоя.
const test = require('node:test'), assert = require('node:assert'), G = require('../js/gfx.js');
const on = s => G.KEYS.filter(k => s[k]).join();
// Подставные эффекты и видеокарта. bad — какие эффекты портят кадр: 'throw' падают, 'gl' оставляют ошибку WebGL, 'create' не создаются.
function rig(bad = {}, caps = {}) {
  const calls = []; let err = 0;
  const fx = (name, keys) => ({ create() {
    if (keys.some(k => bad[k] === 'create')) throw new Error('create ' + name); let s = {};
    const hit = () => { for (const k of keys) if (s[k]) { if (bad[k] === 'throw') throw new Error(k); if (bad[k] === 'gl') err = 1282; } };
    const e = { setOn(v) { s = typeof v === 'object' ? v : { [keys[0]]: v }; if (keys.some(k => s[k] && bad[k] === 'on')) throw new Error('on ' + name); }, onPlace() { calls.push('place ' + name); }, render() { hit(); calls.push(name); return null; }, hit }; if (name === 'materials') made = e; return e; } });
  let made = null; Object.assign(globalThis, { GfxMaterials: fx('materials', ['textures']), GfxReflect: fx('reflect', ['reflect']), GfxLight: fx('light', ['light']), GfxPost: fx('post', ['bloom', 'grade']) });
  const gl = { getError() { const e = err; err = 0; return e; }, isContextLost: () => !!caps.lost };
  const r = { capabilities: { isWebGL2: caps.gl2 !== false }, extensions: { has: () => caps.half !== false }, debug: {}, shadowMap: {}, getContext: () => gl, setRenderTarget() {}, resetState() {}, render() { if (made) made.hit(); calls.push('scene'); } };
  const p = new G.Pipeline({ r, scene: { traverse() {}, fog: { color: { clone() { return this; }, copy() { return this; }, convertLinearToSRGB() { return this; } } } }, cam: {} }); p.target = () => ({}); return { p, calls };
}
const quiet = f => { const e = console.error; console.error = () => {}; try { return f(); } finally { console.error = e; } };

test('сохранённый выбор: понятное остаётся, испорченное заменяется набором по умолчанию', () => {
  for (const x of [undefined, null, 5, 'high', [], { level: 'ultra' }, { level: 'own' }, { level: 'own', own: 7 }, { level: 'toString' }, { level: {} }]) assert.equal(G.read(x).level, G.FIRST, JSON.stringify(x));
  for (const l of Object.keys(G.LEVELS)) assert.equal(G.read({ level: l }).level, l);
  assert.equal(on(G.effects(G.read({ level: 'own', own: { bloom: true, light: 'yes', junk: true } }))), 'bloom');
  assert.equal(on(G.LEVELS.simple), ''); assert.equal(on(G.LEVELS.high), G.KEYS.join()); for (const k of G.SHED) assert.ok(G.KEYS.includes(k));
});
test('щелчок по эффекту делает набор своим, а свой набор запоминается', () => {
  let g = G.flip(G.read({ level: 'high' }), 'light', false); assert.equal(g.level, 'own'); assert.equal(on(G.effects(g)), 'textures,reflect,bloom,grade');
  g = G.choose(g, 'simple'); assert.equal(on(G.effects(g)), ''); g = G.choose(g, 'own'); assert.equal(on(G.effects(g)), 'textures,reflect,bloom,grade');
  assert.equal(on(G.effects(G.choose(G.read({ level: 'simple' }), 'own'))), ''); assert.deepEqual(G.read(JSON.parse(JSON.stringify(g))), g);
});
test('медленный компьютер: эффекты уходят по одному, выбор цел, ручная смена всё возвращает', () => {
  const { p } = rig(), seen = []; p.onChange = k => seen.push(k); p.use(G.LEVELS.high);
  for (const k of G.SHED) { assert.ok(p.shed()); assert.equal(p.set[k], false); } assert.equal(p.shed(), false); assert.deepEqual(seen, G.SHED); assert.equal(on(p.set), ''); assert.equal(on(p.want), G.KEYS.join());
  p.use(G.LEVELS.high); assert.equal(on(p.set), G.KEYS.join()); assert.deepEqual(p.paused, {});
});
test('сбой одного эффекта: он выключен, остальные работают', () => quiet(() => {
  for (const how of ['throw', 'gl']) for (const k of G.KEYS) { const { p, calls } = rig({ [k]: how }); p.use(G.LEVELS.high); p.render(); assert.deepEqual(Object.keys(p.broken), [k], how + ' ' + k); assert.equal(on(p.set), G.KEYS.filter(x => x !== k).join()); assert.equal(calls.at(-1), 'post'); assert.equal(on(p.want), G.KEYS.join()); }
  for (const how of ['create', 'on']) { let { p } = rig({ reflect: how }); p.use(G.LEVELS.high); p.render(); assert.equal(on(p.set), 'textures,bloom,light,grade', how); ({ p } = rig({ bloom: how })); p.use(G.LEVELS.high); p.render(); assert.equal(on(p.set), 'textures,reflect', how); }
}));
test('сбой посреди игры, когда ошибки уже не проверяются', () => quiet(() => {
  const bad = {}, { p } = rig(bad); p.use(G.LEVELS.high); for (let i = 0; i < 5; i++) p.render(); assert.deepEqual(p.broken, {}); bad.light = 'throw'; p.render(); assert.deepEqual(Object.keys(p.broken), ['light']);
}));
test('старая видеокарта и потерянный контекст', () => quiet(() => {
  let { p } = rig({}, { gl2: false }); p.use(G.LEVELS.high); assert.equal(p.on, false);
  ({ p } = rig({}, { half: false })); p.use(G.LEVELS.high); assert.equal(on(p.set), 'textures');
  ({ p } = rig({ bloom: 'gl' }, { lost: true })); p.use(G.LEVELS.high); p.render(); assert.deepEqual(p.broken, {});
}));
