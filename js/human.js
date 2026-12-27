/* Живой игрок: сетка человека с настоящим скелетом (js/people/). Позу по-прежнему считает манекен из figures.js: где суставы, куда смотрит голова, как повёрнута ракетка.
   Здесь эти точки переносятся на кости человека. Длины рук и ног у него свои, поэтому локти и колени решаются заново, а кисть охватывает ручку.
   У каждой кости матрица «из позы покоя в мир»: точка покоя переходит в сустав, оси — в новые оси. Обратных матриц покоя поэтому нет.
   Человек виден только при физическом свете. В простой графике остаётся манекен. */
(function (root) {
  'use strict';
  const T = root.THREE, PI = Math.PI, RAD = PI / 180, UP = new T.Vector3(0, 1, 0);
  const pool = Array.from({ length: 512 }, () => new T.Vector3()); let pi = 0;
  const v = (x, y, z) => pool[pi = (pi + 1) & 511].set(x || 0, y || 0, z || 0), cp = a => v(a.x, a.y, a.z), sub = (a, b) => cp(a).sub(b), add = (a, b) => cp(a).add(b), mad = (a, b, k) => cp(a).addScaledVector(b, k), cross = (a, b) => cp(a).cross(b), flat = (a, n) => mad(a, n, -a.dot(n)), cl = u => Math.max(0, Math.min(1, u));
  const M1 = new T.Matrix4(), M2 = new T.Matrix4(), Qc = new T.Quaternion(), Qa = new T.Quaternion(), Qb = new T.Quaternion();
  // Оси: y вдоль кости, x — в сторону hint.
  const basis = (y, hint, q) => { const Y = cp(y).normalize(), X = flat(hint, Y); if (X.lengthSq() < 1e-8) X.copy(flat(Math.abs(Y.y) < 0.9 ? UP : v(0, 0, 1), Y)); X.normalize(); return (q || new T.Quaternion()).setFromRotationMatrix(M1.makeBasis(X, Y, cross(X, Y))); };

  // Свободная кисть: углы сгиба фаланг в градусах от основания к кончику, указательный — мизинец; большой палец отдельно.
  const REST = [[6, 10, 8], [14, 24, 14], [18, 28, 16], [22, 30, 18], [26, 32, 20]];
  const HEAD = { r: 0.14, at: 0.302, half: 0.0185 };      // запретный круг для свободной руки: голова ракетки с запасом у горла; центр на оси, половина толщины
  /* Хват. Каждый палец сгибается, пока не ляжет на ручку: сначала основание, потом середина, потом кончик. Большой ложится навстречу, рядом с указательным.
     Считается один раз для каждой модели: у людей разные кисти. C — середина ручки в ладони, h — её направление. Ответ — повороты фаланг относительно предыдущей. */
  function gripOf(at, L, R) {
    const wr = at(L + 'hand'), C = add(wr, R.palm).clone(), h = mad(cp(R.A).multiplyScalar(Math.cos(0.5)), R.F, Math.sin(0.5)).normalize().clone(), far = p => { const d = sub(p, C); return d.addScaledVector(h, -d.dot(h)).length(); }, ax = (a, w) => new T.Quaternion().setFromAxisAngle(a, w), out = [];
    const bones = f => { const j = [0, 1, 2].map(i => at(L + 'f' + f + i)); return { a: j[0], s: [sub(j[1], j[0]).clone(), sub(j[2], j[1]).clone(), sub(j[2], j[1]).multiplyScalar(f ? 0.85 : 0.95).clone()] }; };
    for (let f = 1; f <= 4; f++) {
      const b = bones(f), Q = new T.Quaternion(), qs = [], touch = 0.019 + (f === 4 ? 0.0075 : 0.0085); let p = cp(b.a).clone();
      for (let i = 0; i < 3; i++) { const end = w => { const q = Q.clone().multiply(ax(R.curl, w)); return [q, add(p, cp(b.s[i]).applyQuaternion(q))]; }; let w = 0; for (const top = [100, 110, 75][i] * RAD; w < top; w += RAD) { const e = end(w)[1]; if (Math.min(far(e), far(cp(p).lerp(e, 0.6))) < touch) break; } const [q, e] = end(w); qs.push(ax(R.curl, w)); Q.copy(q); p = e.clone(); }
      out[f] = qs; if (f === 1) R.first = sub(b.a, C).dot(h);
    }
    // Большой палец: перебор четырёх углов от грубого шага к мелкому.
    const b = bones(0), touch = 0.019 + 0.0095, side = cp(R.curl).clone(), roll = a => [ax(h, a[0]).multiply(ax(side, a[1])), ax(h, a[2]), ax(h, a[3])], cost = a => {
      let p = cp(b.a), Q = new T.Quaternion(), c = 0; const q = roll(a); for (let i = 0; i < 3; i++) { Q = Q.clone().multiply(q[i]); const e = add(p, cp(b.s[i]).applyQuaternion(Q)), m = cp(p).lerp(e, 0.5); for (const x of i ? [m, e] : [e]) c += Math.max(0, touch - far(x)) ** 2 * 9 + Math.max(0, far(x) - touch) ** 2 * (i ? 2 : 0.3); p = e; }
      const d = sub(p, C); return c + Math.max(0, 0.02 - d.dot(R.N)) ** 2 * 3 + (d.dot(h) - R.first - 0.006) ** 2 + (a[0] ** 2 + a[1] ** 2 + a[2] ** 2 + a[3] ** 2) * 2e-5;
    };
    let best = [0, 0, 0, 0], c = cost(best); for (let k = 0.5; k > 0.01; k *= 0.7) for (let n = 0; n < 6; n++) for (let i = 0; i < 4; i++) for (const s of [-k, k]) { const a = best.slice(); a[i] = Math.max(i > 1 ? -1 : -1.4, Math.min(i > 1 ? 1 : 1.4, a[i] + s)); const v = cost(a); if (v < c) { c = v; best = a; } }
    out[0] = roll(best); return out;
  }
  const TOP = 0.09;             // свободная рука держит ручку выше, под самой головой ракетки
  const HANDLE = 0.008;          // ладонь у самого конца ручки: метры от точки, за которую ракетку держит манекен

  const store = {}, all = new Set(), api = { on: false, onReady: null };
  // Файл человека грузится, только когда он нужен. Тег script работает и при открытии двойным щелчком.
  function fetchOne(name) {
    if (store[name]) return store[name].wait; const it = store[name] = { data: null, wait: null }, script = () => new Promise((ok, no) => { const s = document.createElement('script'); s.src = `js/people/${name}.js`; s.onload = ok; s.onerror = () => no(new Error(name + '.js не загрузился')); document.head.append(s); });
    const tex = (src, srgb) => new Promise((ok, no) => { const i = new Image(); i.onload = async () => { try { await i.decode(); } catch (e) { /* раскроется при отправке на видеокарту */ } const t = new T.Texture(i); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; ok(t); }; i.onerror = () => no(new Error('рисунок не открылся')); i.src = src; });
    return it.wait = script().then(async () => { const D = root.PEOPLE[name], [map, normal, mask] = await Promise.all([tex(D.maps.color, true), tex(D.maps.normal), tex(D.maps.mask)]); it.data = D.geo ? { ...unpack(D), map, normal, mask, hair: D.hair } : { map, normal, mask }; delete root.PEOPLE[name]; for (const h of all) if (name === 'racket' || h.look.human === name) h.build(); if (api.onReady) api.onReady(); await ripe(); }).catch(e => { console.error('Живой игрок не загрузился, остаётся манекен:', e.message); });
  }
  const load = () => Promise.all([...all].map(h => fetchOne(h.look.human)).concat(all.size ? fetchOne('racket') : []));
  // Люди появляются, когда их программы готовы: до этого на корте манекены. warm — подготовка из warm.js, её передаёт main.js.
  async function ripe() { const L = [...all].filter(h => h.m && !h.hot); if (!L.length) return; try { if (api.warm) await api.warm(L.flatMap(h => [...h.bodies, h.veil])); } finally { for (const h of L) { h.hot = true; if (h.swap) h.swap(); else h.show(h.shown); } if (api.onShow) api.onShow(); } }
  function unpack(D) {
    const s = atob(D.geo), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); let at = 0; const take = (C, n) => { const a = new C(u.buffer, at, n); at += n * C.BYTES_PER_ELEMENT; return a; }, n = D.n, p = take(Uint16Array, n * 3), uv = take(Uint16Array, n * 2), ix = take(Uint16Array, D.tri * 3), no = take(Int8Array, n * 4), si = take(Uint8Array, n * 4), sw = take(Uint8Array, n * 4);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = D.lo[i % 3] + p[i] / 65535 * (D.hi[i % 3] - D.lo[i % 3]); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nor[i * 3 + k] = no[i * 4 + k] / 127;
    const g = new T.BufferGeometry(), set = (k, a, w, z) => g.setAttribute(k, new T.BufferAttribute(a, w, z)); set('position', pos, 3); set('normal', nor, 3); set('uv', uv.slice(), 2, true); set('skinIndex', si.slice(), 4); set('skinWeight', sw.slice(), 4, true); g.setIndex(new T.BufferAttribute(ix.slice(), 1));
    const id = Object.fromEntries(D.bones.map((b, i) => [b, i])), P = D.at.map(a => new T.Vector3(...a)), rest = {}, at0 = b => P[id[b]];
    // Меры позы покоя: длины, оси костей и направления сгиба.
    for (const L of ['L', 'R']) {
      const sh = at0(L + 'arm'), el = at0(L + 'fore'), wr = at0(L + 'hand'), hip = at0(L + 'thigh'), kn = at0(L + 'calf'), an = at0(L + 'foot'), toe = at0(L + 'toe'), line = sub(wr, sh).normalize(), out = flat(sub(el, sh), line).normalize(), fore = v(0, 0, 1);
      const kn4 = [1, 2, 3, 4].map(f => at0(L + 'f' + f + '0')), mid = v(0, 0, 0); for (const k of kn4) mid.addScaledVector(k, 0.25); const F = sub(mid, wr), len = F.length(); F.normalize(); const A = flat(sub(kn4[0], kn4[3]), F).normalize(), N = cross(F, A), tip = at0(L + 'f22'), mk = at0(L + 'f20'); if (N.dot(flat(sub(tip, mk), F)) < 0) N.multiplyScalar(-1);
      const keep = a => new T.Vector3().copy(a), inv = q => q.invert();
      rest[L] = { l1: el.distanceTo(sh), l2: wr.distanceTo(el), k1: kn.distanceTo(hip), k2: an.distanceTo(kn), arm: inv(basis(sub(el, sh), out)), fore: inv(basis(sub(wr, el), out)), thigh: inv(basis(sub(kn, hip), fore)), calf: inv(basis(sub(an, kn), fore)), F: keep(F), A: keep(A), N: keep(N), curl: keep(cross(F, N)), palm: keep(mad(mad(wr, F, len * 0.86), N, 0.03).sub(wr)), toe: Math.atan2(toe.x - an.x, toe.z - an.z), ankle: an.y, ball: toe.y, ahead: Math.hypot(toe.x - an.x, toe.z - an.z) };
    }
    for (const L of ['L', 'R']) { const R = rest[L]; R.grip = gripOf(at0, L, R); R.thumb = new T.Vector3().copy(mad(cp(R.curl).multiplyScalar(0.35), R.F, L === 'L' ? 0.8 : -0.8).normalize()); R.rest = REST.map((a, f) => a.map(w => new T.Quaternion().setFromAxisAngle(f ? R.curl : R.thumb, w * RAD)));
      // Точки пальцев относительно запястья: у свободной кисти и в хвате.
      const wr = at0(L + 'hand'), pts = G => { const out = [new T.Vector3(), R.palm.clone().multiplyScalar(0.7)]; for (let f = 0; f < 5; f++) { const j = [0, 1, 2].map(i => at0(L + 'f' + f + i)), Q = new T.Quaternion(); let p = sub(j[0], wr); out.push(p.clone()); for (let i = 0; i < 3; i++) { Q.multiply(G[f][i]); p = add(p, (i ? sub(j[2], j[1]).multiplyScalar(i > 1 ? 0.9 : 1) : sub(j[1], j[0])).applyQuaternion(Q)); out.push(p.clone()); } } return out; }; R.probe = pts(R.rest); R.held = pts(R.grip); }
    // Петля шнурка: обхват руки чуть выше запястья, по точкам кожи.
    for (const L of ['L', 'R']) {
      const wr = at0(L + 'hand'), ax = sub(at0(L + 'fore'), wr).normalize().clone(), C = mad(wr, ax, 0.026).clone(), x = flat(rest[L].N, ax).normalize().clone(), y = cross(ax, x).clone(), own = new Set([id[L + 'fore'], id[L + 'hand']]), M = new Float32Array(20), q = v(); for (let i = 0; i < n; i++) if (own.has(si[i * 4])) { q.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(C); if (Math.abs(q.dot(ax)) > 0.022) continue; const a = Math.atan2(q.dot(y), q.dot(x)), r = Math.hypot(q.dot(x), q.dot(y)), k = Math.round(a / 2 / PI * 20 + 20) % 20; M[k] = Math.max(M[k], r); }
      const top = Math.max(...M); for (let i = 0; i < 20; i++) if (!M[i]) M[i] = Math.max(M[(i + 1) % 20], M[(i + 19) % 20]) || top; const R = Array.from(M, (_, i) => Math.max(M[i], (M[(i + 19) % 20] + M[i] + M[(i + 1) % 20]) / 3) + 0.0012);
      rest[L].ring = { axis: ax, pts: R.map((r, i) => { const a = i / 20 * 2 * PI, nn = new T.Vector3().addScaledVector(x, Math.cos(a)).addScaledVector(y, Math.sin(a)); return { p: C.clone().addScaledVector(nn, r), n: nn }; }) };
    }
    return { geo: g, bones: D.bones, id, P, rest };
  }

  // Краска команды. Рисунок ткани, складки и две панели майки остаются, меняется только цвет.
  const PAINT = `#include <map_fragment>
    { vec3 k = texture2D( roughnessMap, vRoughnessMapUv ).rgb;
      if ( vMapUv.x > .6667 ) {      // лист головы: волосы почти не блестят, пряди вырезаны по маске
        strand = k.r;
        #ifdef HAIR
          if ( vMapUv.y < .5 ) { if ( k.r < .5 ) discard; strand = 1.; }
        #endif
        k.r = 0.; }
      float l = dot( diffuseColor.rgb, vec3( .2126, .7152, .0722 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, uShirt * l / .6, smoothstep( .35, .75, k.r ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, uShorts * l / .6, smoothstep( .35, .75, k.b ) ); }`;

  class Human {
    // look — цвета команды и имя модели
    constructor(scene, look) { this.scene = scene; this.look = look; this.racket = null; this.m = null; this.shown = false; this.clear = false; this.t = -99; all.add(this); if (this.d && store.racket && store.racket.data) { this.hot = true; this.build(); } else if (api.on) { fetchOne(look.human); fetchOne('racket'); } }
    body() { return this.d.geo; }
    build() {
      if (this.m || !this.d || !store.racket || !store.racket.data) return; this.side = this.look.hs < 0 ? 'L' : 'R'; this.racket = this.makeRacket();
      const c = { uShirt: { value: new T.Color(this.look.shirt) }, uShorts: { value: new T.Color(this.look.shorts) } }, m = new T.MeshStandardMaterial({ map: this.d.map, normalMap: this.d.normal, roughnessMap: this.d.mask, roughness: 1, metalness: 0 }); if (this.d.hair) m.defines.HAIR = 1;
      m.onBeforeCompile = s => { Object.assign(s.uniforms, c); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uShirt, uShorts;').replace('#include <map_fragment>', PAINT).replace('void main() {', 'float strand = 0.;\nvoid main() {').replace('vec3 totalSpecular = ', 'reflectedLight.directSpecular *= 1. - .75 * strand; reflectedLight.indirectSpecular *= 1. - .75 * strand;\n\tvec3 totalSpecular = '); }; m.customProgramCacheKey = () => 'human' + (this.d && this.d.hair ? 'H' : '');
      this.bones = this.d.bones.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); this.m = new T.SkinnedMesh(this.body(), m); this.m.bind(new T.Skeleton(this.bones, this.bones.map(() => new T.Matrix4())), new T.Matrix4()); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = true; this.m.visible = false; this.m.userData.human = true; this.q = this.d.bones.map(() => new T.Quaternion()); this.scene.add(this.m);
      // Прозрачная фигура сначала пишет только глубину: иначе сквозь майку видны внутренние стороны рукавов и гольфов.
      this.veil = new T.SkinnedMesh(this.m.geometry, new T.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })); this.veil.bind(this.m.skeleton, new T.Matrix4()); this.veil.frustumCulled = this.veil.visible = false; this.veil.renderOrder = 3.9; this.veil.userData.noMirror = true; this.scene.add(this.veil); this.ghost(this.clear); this.show(this.shown);
    }
    get d() { const s = store[this.look.human]; return s ? s.data : null; }
    // Ракетка строится под руку: петля шнурка сидит на своём запястье.
    makeRacket() { return new root.Rackets.Racket(this.scene, store.racket.data, this.look, { near: !this.look.far, shadow: true, ring: this.d.rest[this.side].ring }); }
    // Игрок сменил руку: петля переезжает на другое запястье.
    hand(L) { if (L === this.side) return; this.side = L; const on = this.racket.m.visible; this.racket.remove(); this.racket = this.makeRacket(); this.racket.ghost(this.clear); this.racket.m.visible = on; }
    // Сетки, которые видно вместо манекена.
    get bodies() { return [this.m, this.racket.m]; }
    get live() { return api.on && !!this.m && this.hot; }
    show(on) { this.shown = on; const s = on && this.live; if (this.m) { this.m.visible = s; this.veil.visible = s && this.clear; this.racket.m.visible = s; } return s; }
    ghost(on) { this.clear = !!on; if (!this.m) return; this.racket.ghost(on); const m = this.m.material; m.transparent = !!on; m.opacity = on ? 0.45 : 1; this.m.renderOrder = on ? 4 : 0; this.veil.visible = this.clear && this.m.visible; }
    remove() { all.delete(this); if (this.m) { this.veil.removeFromParent(); this.veil.material.dispose(); this.m.removeFromParent(); this.m.material.dispose(); this.m.skeleton.dispose(); this.racket.remove(); } }

    // Кость b: поворот q, точка покоя from переходит в to; long — растяжение вдоль оси покоя axis.
    set(b, q, to, long, axis) {
      const i = this.d.id[b], from = this.d.P[i], m = this.bones[i].matrixWorld; this.q[i].copy(q); m.makeRotationFromQuaternion(q);
      if (long && long !== 1) { const k = long - 1, a = axis; M2.set(1 + k * a.x * a.x, k * a.x * a.y, k * a.x * a.z, 0, k * a.x * a.y, 1 + k * a.y * a.y, k * a.y * a.z, 0, k * a.x * a.z, k * a.y * a.z, 1 + k * a.z * a.z, 0, 0, 0, 0, 1); m.multiply(M2); }
      const p = cp(from).applyMatrix4(m), e = m.elements; e[12] = to.x - p.x; e[13] = to.y - p.y; e[14] = to.z - p.z;
    }
    // Где сейчас точка покоя кости b, если её несёт кость by.
    at(b, by) { return cp(this.d.P[this.d.id[b]]).applyMatrix4(this.bones[this.d.id[by]].matrixWorld); }
    hang(b, by, q) { this.set(b, q, this.at(b, by)); }
    follow(b, by) { this.bones[this.d.id[b]].matrixWorld.copy(this.bones[this.d.id[by]].matrixWorld); this.q[this.d.id[b]].copy(this.q[this.d.id[by]]); }
    // Две кости от a до b: сустав сгибается в сторону bend. Если не хватает длины, обе чуть вытягиваются.
    two(a, b, l1, l2, bend) {
      const d = sub(b, a), L = Math.max(1e-3, d.length()), k = Math.max(1, L / (l1 + l2 - 0.004)); d.multiplyScalar(1 / L); l1 *= k; l2 *= k; const s = Math.max(-l1, Math.min(l1, (l1 * l1 - l2 * l2 + L * L) / (2 * L))), h = Math.sqrt(Math.max(0, l1 * l1 - s * s)), n = flat(bend, d); if (n.lengthSq() < 1e-6) n.copy(flat(UP, d)); n.normalize();
      return { p: mad(mad(a, d, s), n, h), n, k };
    }
    // Рука, у которой плечо не входит в грудь: чем сильнее локоть заведён внутрь, тем дальше он впереди.
    free(sh, wrist, R, bend, side, front, e) {
      const bad = z => { const d = sub(z, sh).multiplyScalar(1 / R.l1), inn = d.dot(side) * -e; return inn > 0 && d.dot(front) < 0.25 + 0.75 * inn; }; let a = this.two(sh, wrist, R.l1, R.l2, bend); if (!bad(a.p)) return a;
      const d = sub(wrist, sh).normalize(), n0 = cp(a.n), n1 = flat(mad(front, side, e * 0.5), d).normalize(); let lo = 0, hi = 1; for (let i = 0; i < 7; i++) { const k = (lo + hi) / 2; a = this.two(sh, wrist, R.l1, R.l2, cp(n0).lerp(n1, k)); if (bad(a.p)) lo = k; else hi = k; } return this.two(sh, wrist, R.l1, R.l2, cp(n0).lerp(n1, hi));
    }
    // Ручка лежит в ладони наискосок: чем прямее рука продолжает ракетку, тем сильнее. key — своя память поворота для каждой руки, Y — ось ракетки, d — направление предплечья.
    clasp(key, out, R, Y, d, rq, near0, step) {
      const lean = Math.max(12 * RAD, Math.min(52 * RAD, PI / 2 - Math.acos(Math.max(-1, Math.min(1, Y.dot(d)))))), h = mad(cp(R.A).multiplyScalar(Math.cos(lean)), R.F, Math.sin(lean)), to = flat(d, Y), z = v(0, 0, 1).applyQuaternion(rq); if (to.length() < 0.35) to.addScaledVector(flat(z, Y), 0.35 - to.length());
      // Кисть не прокручивается вокруг ручки: в осях ракетки она поворачивается медленно.
      const X = v(1, 0, 0).applyQuaternion(rq); let g = Math.atan2(to.dot(X), to.dot(z)); if (near0 && this[key] !== undefined) { let dg = g - this[key]; dg -= Math.round(dg / 2 / PI) * 2 * PI; g = this[key] + Math.max(-14 * step, Math.min(14 * step, dg)); } this[key] = g; to.copy(X).multiplyScalar(Math.sin(g)).addScaledVector(z, Math.cos(g));
      return basis(Y, to, out).multiply(basis(h, R.F, Qa).invert());
    }
    // Кости руки по готовым плечу sh, локтю a (см. two) и запястью.
    limb(L, R, sh, a, wrist, qh, near0, step) {
      const q = new T.Quaternion();
      const ax1 = sub(a.p, sh), ax2 = sub(wrist, a.p); basis(ax1, a.n, q).multiply(R.arm); this.set(L + 'arm', q, sh, a.k1 || a.k, R.ax1 || (R.ax1 = new T.Vector3().copy(sub(this.d.P[this.d.id[L + 'fore']], this.d.P[this.d.id[L + 'arm']]).normalize())));
      basis(ax2, a.n, q).multiply(R.fore); { const y = cp(ax2).normalize(), t0 = flat(cp(R.N).applyQuaternion(q), y), t1 = flat(cp(R.N).applyQuaternion(qh), y); if (t0.length() > 0.1 && t1.length() > 0.1) { const w = Math.atan2(cross(t0, t1).dot(y), t0.dot(t1)), u = cl((PI - Math.abs(w)) / 1.1); let k = 0.55 * w * u * u * (3 - 2 * u); const m = this['w' + L]; if (near0 && m !== undefined) k = m + Math.max(-20 * step, Math.min(20 * step, k - m)); this['w' + L] = k; q.premultiply(Qa.setFromAxisAngle(y, k)); } }      // половину поворота кисти берёт на себя предплечье; у полуоборота доля сходит к нулю, иначе знак менялся бы рывком
      this.set(L + 'fore', q, a.p, a.k, R.ax2 || (R.ax2 = new T.Vector3().copy(sub(this.d.P[this.d.id[L + 'hand']], this.d.P[this.d.id[L + 'fore']]).normalize()))); this.set(L + 'hand', qh, wrist);
    }
    // Палец: каждая фаланга сгибается вокруг своего сустава вслед за предыдущей. k — от свободной кисти до хвата.
    finger(L, f, R, k) { let by = L + 'hand'; for (let i = 0; i < 3; i++) { const b = L + 'f' + f + i, q = Qa.copy(this.q[this.d.id[by]]).multiply(Qb.copy(R.rest[f][i]).slerp(R.grip[f][i], k)); this.hang(b, by, q); by = b; } }
    /* Кисть не заходит в голову ракетки. Точки кисти смотрим в осях ракетки: если они над кругом и ближе её плоскости, вся кисть отходит вбок, на ту сторону, где ладонь. */
    apart(L, G, wrist, qh, R, near) {
      const inv = Qa.copy(G.racket.quaternion).invert(), loc = p => sub(p, G.racket.position).applyQuaternion(inv), side = Math.sign(loc(wrist).z) || 1; let over = 0, push = 0; const S = R.probe.map((p, i) => { const q = loc(add(wrist, cp(p).lerp(R.held[i], near).applyQuaternion(qh))), k = cl((0.05 - Math.hypot(q.x, q.y - HEAD.at) + HEAD.r) / 0.05); over = Math.max(over, k); return [k * k * (3 - 2 * k), q.z]; });
      // Сторону кисть меняет, только когда она не над головой ракетки: насквозь пройти нельзя.
      if (!(this.t - this.apT < 0.1 && this.t >= this.apT) || over === 0) this.apS = side; this.apT = this.t; const s = this.apS; for (const [k, z] of S) push = Math.max(push, k * (HEAD.half + 0.018 - s * z));
      return push > 0 ? v(0, 0, s * push).applyQuaternion(G.racket.quaternion) : null;
    }

    /* Насколько кожа кисти заходит в голову ракетки, м. Нужна проверкам, в игре не вызывается. */
    depth(L) {
      const g = this.m.geometry.attributes, D = this.d; if (!D.skin) D.skin = {}; if (!D.skin[L]) { const own = new Set(D.bones.map((b, i) => b === L + 'hand' || b.startsWith(L + 'f') && b !== L + 'fore' && b !== L + 'foot' ? i : -1)), a = D.skin[L] = []; for (let i = 0; i < g.position.count; i++) if (own.has(g.skinIndex.getX(i)) && g.skinWeight.getX(i) > 0.5) a.push(i); }
      const r = this.racket.racket, inv = r.quaternion.clone().invert(), p = new T.Vector3(); let deep = 0; for (const i of D.skin[L]) { p.fromBufferAttribute(g.position, i); this.m.applyBoneTransform(i, p); p.sub(r.position).applyQuaternion(inv); deep = Math.max(deep, root.Rackets.depth(p)); } return deep;
    }
    // G — детали манекена, hs — рука с ракеткой, p — образец дорожки motion.js, t — время
    pose(G, hs, p, t) {
      if (!this.live) return; const dt = Math.abs(t - this.t), near0 = dt < 0.07, step = Math.max(dt, 1 / 120); this.t = t; this.hand(hs < 0 ? 'L' : 'R'); const chest = new T.Quaternion().copy(G.trim.quaternion).multiply(QX), hips = G.hips.quaternion, torso = new T.Quaternion().copy(G.torso.quaternion), pel = new T.Quaternion().copy(hips).slerp(torso, 0.3), q = new T.Quaternion();
      /* Ракетка уходит через корпус (бэкхенд) или далеко в сторону: грудь доворачивается за рукой, иначе плечо проваливается в рёбра. */
      const Y = v(0, 1, 0).applyQuaternion(G.racket.quaternion), grip = mad(G.racket.position, Y, HANDLE), hold0 = hs < 0 ? 'L' : 'R', e0 = -hs; {
        const up = v(0, 1, 0).applyQuaternion(chest), sd = v(1, 0, 0).applyQuaternion(chest), a = sub(grip, G[hold0 + 'sh'].position), inn = a.dot(sd) * -e0, over = cl((a.dot(up) - 0.1) / 0.3), k = cl((inn - 0.02) / 0.4) * (1 - over); chest.premultiply(Qa.setFromAxisAngle(up, -e0 * 0.5 * k * k * (3 - 2 * k)));
        // До высокого и до низкого мяча дотягивается весь корпус, а не только рука.
        const sh = G[hold0 + 'sh'].position, far = Math.min(0.2, Math.max(0, a.length() - 0.5) * 1.2), to = cp(a).normalize(), arm = sub(sh, G.hips.position), ax = cross(arm, to); if (ax.length() > 0.05 && far > 0) { const w = Math.min(0.42, far / ax.length()); Qa.setFromAxisAngle(ax.normalize(), w); chest.premultiply(Qa); torso.premultiply(Qb.identity().slerp(Qa, 0.6)); }
      }
      /* Таз, позвоночник, голова */
      this.set('pelvis', pel, v(G.hips.position.x, G.hips.position.y - 0.03, G.hips.position.z)); this.hang('spine', 'pelvis', q.copy(pel).slerp(torso, 0.5)); this.hang('spine1', 'spine', q.copy(torso).slerp(chest, 0.2)); this.hang('spine2', 'spine1', chest);
      const look = this.look0 || (this.look0 = new T.Quaternion()); if (near0) look.rotateTowards(G.head.quaternion, 9 * step); else look.copy(G.head.quaternion);      // голова поворачивается не быстрее живой
      this.hang('neck', 'spine2', q.copy(chest).slerp(look, 0.45)); this.hang('head', 'neck', look); this.follow('Leye', 'head'); this.follow('Reye', 'head');
      const side = v(1, 0, 0).applyQuaternion(chest), front = v(0, 0, 1).applyQuaternion(chest), throat = mad(G.racket.position, Y, 0.17), upper = mad(G.racket.position, Y, TOP);
      for (const [L, e] of [['L', 1], ['R', -1]]) {        // e: влево от игрока — плюс
        const R = this.d.rest[L], hold = (L === 'L') === (hs < 0), hand = G[L + 'hand'].position, elb = G[L + 'elbow'].position, d = sub(hand, elb).normalize(), qh = new T.Quaternion(); let goal, near = 1;
        const clasp = (key, out) => this.clasp(key, out, R, Y, d, G.racket.quaternion, near0, step);
        if (hold) { clasp('g', qh); goal = grip; }
        else {
          near = 1 - cl((hand.distanceTo(throat) - 0.03) / 0.12); if (near0 && this.near !== undefined) near = this.near + Math.max(-8 * step, Math.min(8 * step, near - this.near)); this.near = near; near *= near * (3 - 2 * near);        // отпускает и берёт не мгновенно; держит ручку под головой ракетки или свободна
          const palm = mad(mad(cp(side).multiplyScalar(-e), UP, -0.25), front, 0.1); basis(mad(d, UP, -0.12), palm, qh).multiply(basis(R.F, R.N, Qa).invert()); goal = cp(hand); const free = this.free0 || (this.free0 = new T.Quaternion()); if (near0) free.rotateTowards(qh, 20 * step); else free.copy(qh); qh.copy(free);      // у вытянутой руки сторона ладони не определена: без предела кисть могла бы провернуться рывком
          if (near > 0) { qh.slerp(clasp('g2', Qc), near); goal.lerp(upper, near); } else this.g2 = undefined;
        }
        const wrist = sub(goal, cp(R.palm).applyQuaternion(qh)); if (!hold) { const o = this.apart(L, G, wrist, qh, R, near); if (o) wrist.add(o); }
        /* Ключица чуть тянется за рукой, остальное — плечо и локоть */
        const c0 = this.at(L + 'clav', 'spine2'), s0 = this.at(L + 'arm', 'spine2'), reach = sub(wrist, s0), far = cl((reach.length() - 0.36) / 0.2), high = cl(reach.y / Math.max(0.1, reach.length())), lift = mad(s0, reach.normalize(), 0.012 + (0.05 + 0.05 * high) * far); Qa.setFromUnitVectors(sub(s0, c0).normalize(), sub(lift, c0).normalize()); this.set(L + 'clav', q.copy(Qa).multiply(chest), c0);
        const sh = this.at(L + 'arm', L + 'clav'), mid = mad(cp(G[L + 'sh'].position).multiplyScalar(0.5), hand, 0.5), bend = sub(elb, mid); let a = this.free(sh, wrist, R, bend, side, front, e);
        // У почти прямой руки сторона локтя не определена: вокруг линии «плечо — кисть» он поворачивается не быстрее 14 рад/с. Память в осях груди.
        { const d = sub(wrist, sh).normalize(), was = this['n' + L]; if (near0 && was) { const n = flat(cp(was).applyQuaternion(chest), d); if (n.length() > 0.05) { n.normalize(); const w = Math.atan2(cross(n, a.n).dot(d), n.dot(a.n)), lim = 14 * step; if (Math.abs(w) > lim) a = this.two(sh, wrist, R.l1, R.l2, n.applyAxisAngle(d, Math.sign(w) * lim)); } } this['n' + L] = new T.Vector3().copy(a.n).applyQuaternion(Qa.copy(chest).invert()); }
        this.limb(L, R, sh, a, wrist, qh, near0, step); for (let f = 0; f < 5; f++) this.finger(L, f, R, hold ? 1 : near);

        /* Нога: подошва стоит там же, где у манекена, носок при подъёме пятки остаётся на полу */
        const shoe = G[L + 'shoe'], turn = Qb.setFromAxisAngle(UP, -R.toe), qf = new T.Quaternion().copy(shoe.quaternion).multiply(turn), an = mad(shoe.position, v(0, 1, 0).applyQuaternion(shoe.quaternion), R.ankle - 0.053); this.set(L + 'foot', qf, an);
        { const i = L === 'L' ? 10 : 15, on = 1 - cl(p[i + 2] / 0.05), s = Math.sin(p[i + 4]), c = Math.cos(p[i + 4]), toe = this.at(L + 'toe', L + 'foot'); an.x += (p[i] + s * R.ahead - toe.x) * on; an.z += (p[i + 1] + c * R.ahead - toe.z) * on; this.set(L + 'foot', qf, an); }      // носок опорной ноги стоит на месте
        const under = 0.004 + R.ball - this.at(L + 'toe', L + 'foot').y; if (under > 0) { an.y += under; this.set(L + 'foot', qf, an); }
        const F = v(0, 0, 1).applyQuaternion(shoe.quaternion), yaw = Math.atan2(F.x, F.z), low = cl(1 - (this.at(L + 'toe', L + 'foot').y - R.ball) / 0.05), qt = new T.Quaternion().copy(qf).slerp(Qa.setFromAxisAngle(UP, yaw - R.toe), low * 0.9); this.hang(L + 'toe', L + 'foot', qt);
        // Нога коротка для шага: пятка поднимается выше, носок остаётся на полу. Чего и тогда не хватает, добирает стопа.
        const hp = this.at(L + 'thigh', 'pelvis'), full = (R.k1 + R.k2) * 0.985, toe = this.at(L + 'toe', L + 'foot'), axis = v(1, 0, 0).applyQuaternion(shoe.quaternion), arm = sub(an, toe); const lean = Math.min(0.8, Math.max(0, an.distanceTo(hp) - full) / 0.11);
        if (lean) { qf.premultiply(Qa.setFromAxisAngle(axis, lean)); an.copy(add(toe, arm.applyAxisAngle(axis, lean))); const d = sub(an, hp), l = d.length(); if (l > full) an.copy(mad(hp, d, full / l)); this.set(L + 'foot', qf, an); this.hang(L + 'toe', L + 'foot', qt); }
        const km = mad(cp(hp).multiplyScalar(0.5), shoe.position, 0.5), l = this.two(hp, an, R.k1, R.k2, sub(G[L + 'knee'].position, km)); basis(sub(l.p, hp), l.n, q).multiply(R.thigh); this.set(L + 'thigh', q, hp, l.k, DOWN); basis(sub(an, l.p), l.n, q).multiply(R.calf); this.set(L + 'calf', q, l.p, l.k, DOWN);
      }
      const r = this.racket.racket; r.position.copy(G.racket.position); r.quaternion.copy(G.racket.quaternion); this.racket.done(this.bones[this.d.id[this.side + 'fore']].matrixWorld);
    }
  }
  /* Рука от первого лица: из той же модели взяты только рука с рукавом. Ракетку в игре видно дальше, чем достаёт живая рука, поэтому плечо стоит
     в точке за краем кадра, а недостающую длину добирает плечевая часть под рукавом: предплечье и кисть всегда настоящего размера. */
  class Arm extends Human {
    body() {
      const D = this.d, own = new Set(D.bones.map((b, i) => /^[LR](arm|fore|hand|f\d\d)$/.test(b) ? i : -1)), s = D.geo.attributes.skinIndex, w = D.geo.attributes.skinWeight, ok = Array.from({ length: s.count }, (_, i) => { let k = 0; for (let j = 0; j < 4; j++) if (own.has(s.getComponent(i, j))) k += w.getComponent(i, j); return k > 0.5; }), I = D.geo.index.array, out = [];
      for (let i = 0; i < I.length; i += 3) if (ok[I[i]] && ok[I[i + 1]] && ok[I[i + 2]]) out.push(I[i], I[i + 1], I[i + 2]); const g = new T.BufferGeometry(); for (const k in D.geo.attributes) g.setAttribute(k, D.geo.attributes[k]); g.setIndex(out);
      // Край рукава держится и за грудь, которой здесь нет: эти доли веса уходят плечевой кости своей руки.
      const q = s.clone(), arm = ['L', 'R'].map(e => D.id[e + 'arm']); for (let i = 0; i < s.count; i++) { if (!ok[i]) continue; let e = 0; for (let j = 0; j < 4; j++) if (own.has(s.getComponent(i, j))) e += w.getComponent(i, j) * (D.bones[s.getComponent(i, j)][0] === 'L' ? 1 : -1); for (let j = 0; j < 4; j++) if (!own.has(s.getComponent(i, j))) q.setComponent(i, j, arm[e > 0 ? 0 : 1]); } g.setAttribute('skinIndex', q); return g;
    }
    build() { super.build(); if (!this.m) return; for (const o of [this.m, this.racket.m]) { o.castShadow = false; o.userData.noMirror = true; } }
    remove() { const g = this.m && this.m.geometry; super.remove(); if (g) g.dispose(); }
    // Свободная рука: ладонь раскрыта вниз и внутрь, а когда near = 1, держит ручку под головой ракетки.
    loose(fr, ps, Y, near0, step) {
      const L = this.side === 'L' ? 'R' : 'L', e = L === 'L' ? 1 : -1, R = this.d.rest[L], d = sub(fr.at, mad(fr.sh, fr.out, 0.26)).normalize(), qh = new T.Quaternion(), side = v(1, 0, 0).applyQuaternion(fr.look), front = v(0, 0, -1).applyQuaternion(fr.look), near = fr.near * fr.near * (3 - 2 * fr.near), goal = cp(fr.at);
      basis(mad(d, UP, 0.1), mad(mad(cp(side).multiplyScalar(e), UP, -0.7), front, 0.25), qh).multiply(basis(R.F, R.N, Qa).invert()); const free = this.free0 || (this.free0 = new T.Quaternion()); if (near0) free.rotateTowards(qh, 20 * step); else free.copy(qh); qh.copy(free);
      if (near > 0) { qh.slerp(this.clasp('g2', Qc, R, Y, d, ps.q, near0, step), near); goal.lerp(mad(ps.hand, Y, TOP), near); } else this.g2 = undefined;
      const wrist = sub(goal, cp(R.palm).applyQuaternion(qh)), o = this.apart(L, { racket: this.racket.racket }, wrist, qh, R, near); if (o) wrist.add(o);
      // До далёкой ракетки тянется не рука, а весь корпус: плечо поворачивается вслед.
      const sh = cp(fr.sh), full = (R.l1 + R.l2) * 0.985, far = wrist.distanceTo(sh); if (far > full) sh.lerp(wrist, 1 - full / far); this.limb(L, R, sh, this.two(sh, wrist, R.l1, R.l2, fr.out), wrist, qh, near0, step); for (let f = 0; f < 5; f++) this.finger(L, f, R, near);
    }
    // ps — ракетка { hand, q }, el — плечо за краем кадра, out — куда смотрит локоть, t — время
    // fr — свободная рука { at, sh, out, near }: ладонь, плечо, сторона локтя, доля хвата за ракетку
    hold(ps, el, t, out, fr) {
      if (!this.live) return; const dt = Math.abs(t - this.t), near0 = dt < 0.07, step = Math.max(dt, 1 / 120), L = this.side, R = this.d.rest[L]; this.t = t;
      const Y = v(0, 1, 0).applyQuaternion(ps.q), grip = mad(ps.hand, Y, HANDLE), d = sub(grip, el).normalize(), qh = new T.Quaternion(); this.clasp('g', qh, R, Y, d, ps.q, near0, step); const wrist = sub(grip, cp(R.palm).applyQuaternion(qh)), sh = cp(el), l1 = Math.max(R.l1, wrist.distanceTo(sh) / 0.99 - R.l2), a = this.two(sh, wrist, l1, R.l2, out); a.k1 = a.k * l1 / R.l1;
      this.limb(L, R, sh, a, wrist, qh, near0, step); for (let f = 0; f < 5; f++) this.finger(L, f, R, 1);
      const r = this.racket.racket; r.position.copy(ps.hand); r.quaternion.copy(ps.q); if (fr) this.loose(fr, ps, Y, near0, step); this.racket.done(this.bones[this.d.id[L + 'fore']].matrixWorld);
    }
  }
  const QX = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -PI / 2), DOWN = new T.Vector3(0, -1, 0);
  // Физический свет включился или выключился: манекен и человек меняются местами.
  api.use = on => { api.on = !!on; if (on) load(); for (const h of all) if (h.swap) h.swap(); };
  root.Humans = Object.assign(api, { Human, Arm, load, all, HEAD });
})(self);
