// Окрестности для физического света: ничего не стоит на корте, все нужные снимки на месте, сетки целые.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
globalThis.self = globalThis; const warn = console.warn; console.warn = () => {}; globalThis.THREE = require('../vendor/three.min.js'); console.warn = warn; require('../js/land.js');
const K = globalThis.LandKit, dir = path.join(__dirname, '../js/land'), plans = Object.fromEntries(Object.keys(K.PLACES).map(k => [k, K.plan(k)])), file = k => { const t = fs.readFileSync(path.join(dir, k + '.js'), 'utf8'), a = `.${k} = `; return JSON.parse(t.slice(t.indexOf(a) + a.length, t.lastIndexOf(';'))); };

test('сетки целые: числа конечны, нормали единичные, номера вершин существуют, у каждого материала есть размер', () => {
  for (const [id, P] of Object.entries(plans)) for (const [k, g] of Object.entries(P.m)) {
    assert.ok(K.SIZE[k], `${id}: нет размера у ${k}`); const n = g.p.length / 3; assert.equal(g.n.length, n * 3); assert.equal(g.u.length, n * 2); assert.equal(g.c.length, n * 3); assert.ok(g.i.every(i => i < n), id + ' ' + k);
    for (const a of [g.p, g.n, g.u, g.c]) assert.ok(a.every(Number.isFinite), `${id} ${k}: не число`); for (let i = 0; i < n; i++) assert.ok(Math.abs(Math.hypot(g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]) - 1) < 1e-3, `${id} ${k}: нормаль ${i}`);
  }
});
test('корт и проход вокруг него свободны: игроки выбегают за боковую стенку', () => {
  for (const [id, P] of Object.entries(plans)) {
    for (const [k, g] of Object.entries(P.m)) for (let i = 0; i < g.p.length; i += 3) assert.ok(Math.abs(g.p[i]) > 6.4 || Math.abs(g.p[i + 2]) > 11.3 || g.p[i + 1] < -3, `${id} ${k}: ${g.p.slice(i, i + 3)}`);
    for (const o of [...P.plants, ...P.props]) assert.ok(Math.abs(o.x) > 6.6 || Math.abs(o.z) > 12.6, `${id} ${o.kind}: ${o.x}, ${o.z}`);
  }
});
test('деревья не растут из домов и соседних кортов', () => {
  for (const [id, P] of Object.entries(plans)) for (const o of P.plants) {
    for (const s of P.shade) { if (!s.M || s.w < 5 || o.y > 0.3) continue; const q = new THREE.Vector3(o.x, 0, o.z).applyMatrix4(s.M.clone().invert()), over = 0.5; assert.ok(Math.abs(q.x) > s.w / 2 - over || Math.abs(q.z) > s.d / 2 - over, `${id} ${o.kind} в доме: ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`); }
    for (const x of P.set.courts || []) assert.ok(Math.abs(o.x - x) > 5.2 || Math.abs(o.z) > 10.2, `${id} ${o.kind} на соседнем корте`);
  }
});
test('все снимки на месте, номера растений существуют, на место уходит не больше 4,5 МБ', () => {
  for (const [id, P] of Object.entries(plans)) {
    const S = P.set, names = new Set([S.base, S.pave, S.green, ...S.plants, ...S.props, ...S.skins, S.pano[0], ...(S.sea ? ['sand'] : [])].filter(Boolean)); let size = 0; for (const k of names) size += fs.statSync(path.join(dir, k + '.js')).size; assert.ok(size < 4.5 * 1024 * 1024, `${id}: ${(size / 1048576).toFixed(2)} МБ`);
    for (const k of Object.keys(P.m)) if (k !== 'paint' && k !== 'pane') assert.ok(names.has(k), `${id}: ${k} не загружается`); for (const o of [...P.plants, ...P.props]) assert.ok(names.has(o.kind), `${id}: ${o.kind} не загружается`);
    for (const k of S.plants) { const n = file(k).meta.length; assert.ok(P.plants.filter(o => o.kind === k).every(o => o.i < n), `${id}: ${k}`); }
  }
});
test('дома стоят на земле, крыша выше стен, проёмы внутри стены', () => {
  const P = new K.Parts(); K.house(P, 0, 0, 10, 6, 3.4, 0, {}); const y = k => { const a = P.m[k].p.filter((_, i) => i % 3 === 1); return [Math.min(...a), Math.max(...a)]; };
  assert.ok(Math.abs(y('plaster')[0]) < 0.01 && Math.abs(y('plaster')[1] - 3.4) < 0.01); assert.ok(y('clay')[0] > 3.2 && y('clay')[1] > 4.5 && y('clay')[1] < 5.6); const p = y('pane'); assert.ok(p[0] > 0 && p[1] < 3.4);
});
