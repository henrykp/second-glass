/* A racket by the FIP rules: length 45.5 cm, width 26 cm, thickness 36 mm, round holes of 11 mm, flat matt sides and a wrist cord.
   Axes: y is along the racket, z is out of its plane. Zero is the point where the mannequin holds the racket (figures.js), the head centre is at 0.3 m.
   The pictures of the carbon, grip tape and rubber are in js/people/racket.js (tools/racket.mjs), together with the sheet layout. Only the shape is here. */
(function (root) {
  'use strict';
  const T = root.THREE, PI = Math.PI, V2 = (x, y) => new T.Vector2(x, y);
  const S = { butt: -0.0335, grip: 0.14, neck: 0.158, top: 0.42, half: 0.018, wide: 0.13, rim: 0.0085, hole: 0.0055, step: 0.0238 };

  // The outline of the right half from top to bottom, then mirrored from bottom to top. The points go counterclockwise from the bottom right.
  function outline(n) {
    const c = new T.CurvePath(); c.add(new T.CubicBezierCurve(V2(0.0185, S.grip - 0.004), V2(0.0205, 0.16), V2(0.034, 0.166), V2(0.052, 0.18))); c.add(new T.CubicBezierCurve(V2(0.052, 0.18), V2(0.096, 0.213), V2(S.wide, 0.248), V2(S.wide, 0.303))); c.add(new T.CubicBezierCurve(V2(S.wide, 0.303), V2(S.wide, 0.372), V2(0.074, S.top), V2(0, S.top)));
    const a = c.getSpacedPoints(n), b = a.slice(0, -1).reverse().map(p => V2(-p.x, p.y)); return a.concat(b);
  }
  // The window in the heart: a triangle with rounded corners, clockwise.
  function heart(n) { const P = [V2(0, 0.174), V2(-0.027, 0.207), V2(0.027, 0.207)], o = []; for (let i = 0; i < 3; i++) { const p = P[i], a = P[(i + 2) % 3], b = P[(i + 1) % 3], k = 0.009, s = p.clone().add(a.clone().sub(p).setLength(k)), e = p.clone().add(b.clone().sub(p).setLength(k)); for (let j = 0; j <= n; j++) { const t = j / n; o.push(V2((1 - t) ** 2 * s.x + 2 * t * (1 - t) * p.x + t * t * e.x, (1 - t) ** 2 * s.y + 2 * t * (1 - t) * p.y + t * t * e.y)); } } return o; }
  const away = (p, L) => { let m = 9; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t)); } return m; };
  const inside = (p, L) => { let k = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if (L[i].y > p.y !== L[j].y > p.y && p.x < (L[j].x - L[i].x) * (p.y - L[i].y) / (L[j].y - L[i].y) + L[i].x) k = !k; return k; };
  function holes() { const L = outline(60), H = heart(4), o = []; for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const p = V2((i + (j & 1 ? 0.5 : 0)) * S.step, 0.306 + j * S.step * 0.866); if (inside(p, L) && away(p, L) > 0.0245 && away(p, H) > 0.017 && p.y > 0.212) o.push(p); } return o; }
  // How deep a point is in the racket head and heart, m. The hand checks need it.
  let edge = null; const depth = q => { edge = edge || outline(40); const p = V2(q.x, q.y); return q.y < S.neck || !inside(p, edge) ? 0 : Math.max(0, Math.min(S.half - Math.abs(q.z), away(p, edge))); };

  /* The picture sheet 1024 × 1024, fractions from the top left corner: face, grip tape, rim, cord, hole walls. */
  const UV = { face: [2, 2, 2700], grip: [724, 4, 292, 440], rim: [4, 804, 1016, 212], cord: [730, 470, 120, 120], foam: [880, 470, 120, 120], cap: [730, 620, 120, 120] };
  const at = (x, y) => [x / 1024, 1 - y / 1024];

  // near: close to the camera the holes are real; for the opponents they are painted.
  const made = {};
  function shape(near) {
    if (made[near]) return made[near]; const P = [], N = [], U = [], B = [], I = [], put = (x, y, z, nx, ny, nz, uv, b) => { const l = Math.hypot(nx, ny, nz) || 1; P.push(x, y, z); N.push(nx / l, ny / l, nz / l); U.push(...uv); B.push(b || 0); return P.length / 3 - 1; }, quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
    const L = outline(near ? 40 : 20), H = heart(near ? 5 : 3), off = (A, k, closed) => A.map((p, i) => { const a = A[i ? i - 1 : closed ? A.length - 1 : 0], b = A[i < A.length - 1 ? i + 1 : closed ? 0 : i], n = V2(b.y - a.y, a.x - b.x).normalize(); return { p: V2(p.x - n.x * k, p.y - n.y * k), n }; });
    /* The rim: a rounded profile along the outline. The face is slightly lower, by 0.6 mm. */
    const loft = (A, rim, closed) => {
      const h = S.half, pr = [[rim, h - 0.0006, 0, 1], [rim - 0.0008, h, 0.1, 1], [0.0045, h, 0.1, 1], [0.0018, h - 0.0012, 0.6, 0.8], [0.0003, h - 0.0045, 0.95, 0.3], [0, 0, 1, 0]], sec = pr.concat(pr.slice(0, -1).reverse().map(([o, z, a, b]) => [o, -z, a, -b])), ids = []; let len = 0; const M = closed ? A.concat([A[0]]) : A, F = off(A, 0, closed), all = closed ? F.concat([F[0]]) : F, sum = M.reduce((s, p, i) => s + (i ? p.distanceTo(M[i - 1]) : 0), 0);
      all.forEach(({ p, n }, i) => { if (i) len += p.distanceTo(all[i - 1].p); ids.push(sec.map(([o, z, a, b], j) => put(p.x - n.x * o, p.y - n.y * o, z, n.x * a, n.y * a, b, at(UV.rim[0] + len / sum * UV.rim[2] * (closed ? 0.12 : 1), UV.rim[1] + (closed ? 0.06 + 0.88 * j / 10 : j / 10) * UV.rim[3])))); });
      for (let i = 1; i < ids.length; i++) for (let j = 1; j < sec.length; j++) quad(ids[i - 1][j - 1], ids[i - 1][j], ids[i][j], ids[i][j - 1]);
    };
    loft(L, S.rim, false); loft(H, 0.0055, true);
    /* The faces with holes */
    const G = near ? holes() : [], m = near ? 12 : 0, plate = new T.Shape(off(L, S.rim, false).map(q => q.p)); plate.holes.push(new T.Path(off(H, 0.0055, true).map(q => q.p))); for (const c of G) { const r = []; for (let i = 0; i < m; i++) r.push(V2(c.x + Math.cos(i / m * 2 * PI) * S.hole, c.y - Math.sin(i / m * 2 * PI) * S.hole)); plate.holes.push(new T.Path(r)); }
    const g = new T.ShapeGeometry(plate), gp = g.attributes.position, gi = g.index.array, z0 = S.half - 0.0006; for (const s of [1, -1]) { const base = P.length / 3; for (let i = 0; i < gp.count; i++) put(gp.getX(i), gp.getY(i), z0 * s, 0, 0, s, at(UV.face[0] + (gp.getX(i) * s + S.wide) * UV.face[2], UV.face[1] + (S.top - gp.getY(i)) * UV.face[2])); for (let i = 0; i < gi.length; i += 3) s > 0 ? I.push(base + gi[i], base + gi[i + 1], base + gi[i + 2]) : I.push(base + gi[i], base + gi[i + 2], base + gi[i + 1]); }
    for (const c of G) { const ids = []; for (let i = 0; i <= m; i++) { const a = i / m * 2 * PI, x = Math.cos(a), y = Math.sin(a); ids.push([z0, -z0].map((z, j) => put(c.x + x * S.hole, c.y + y * S.hole, z, -x, -y, 0, at(UV.foam[0] + (0.1 + 0.8 * i / m) * UV.foam[2], UV.foam[1] + (0.08 + 0.84 * j) * UV.foam[3])))); } for (let i = 1; i <= m; i++) quad(ids[i - 1][0], ids[i][0], ids[i][1], ids[i - 1][1]); }
    /* The handle: an octagon with rounded edges, overlapped tape, a thicker end and a cap. */
    const nt = near ? 24 : 12, ny = near ? 56 : 6, pitch = 0.026, ring = [], len = S.grip - S.butt, rad = a => { const k = (a % (PI / 4) + PI / 4) % (PI / 4) - PI / 8; return 0.0168 / Math.cos(k) * (1 - 0.35 * (1 / Math.cos(k) - 1)); };
    for (let j = 0; j <= ny; j++) { const v = j / ny, y = S.butt + v * len, row = []; for (let i = 0; i <= nt; i++) { const a = i / nt * 2 * PI, wrap = near ? ((y / pitch + i / nt) % 1 + 1) % 1 : 0.5, r = rad(a) + 0.0008 * wrap + 0.0022 * Math.max(0, 1 - v * len / 0.012) ** 1.5 - (v > 0.97 ? 0.0006 : 0), x = Math.sin(a), z = Math.cos(a); row.push(put(x * r, y, z * r * 1.03, x, 0, z, at(UV.grip[0] + i / nt * UV.grip[2], UV.grip[1] + (1 - v) * UV.grip[3]))); } ring.push(row); }
    for (let j = 1; j <= ny; j++) for (let i = 1; i <= nt; i++) quad(ring[j - 1][i - 1], ring[j - 1][i], ring[j][i], ring[j][i - 1]);
    for (const [row, y, s] of [[ring[0], S.butt - 0.0015, -1], [ring[ny], S.grip + 0.001, 1]]) { const uv = q => at(UV.cap[0] + (0.5 + q[0] * 22) * UV.cap[2], UV.cap[1] + (0.5 + q[1] * 22) * UV.cap[3]), c = put(0, y, 0, 0, s, 0, uv([0, 0])), e = row.map(k => put(P[k * 3], P[k * 3 + 1], P[k * 3 + 2], 0, s, 0, uv([P[k * 3], P[k * 3 + 2]]))); for (let i = 1; i < e.length; i++) s < 0 ? I.push(c, e[i], e[i - 1]) : I.push(c, e[i - 1], e[i]); }
    return made[near] = { P, N, U, B, I };
  }

  const LINKS = 8;
  /* The racket of a player. ring: the loop around the wrist in the rest pose of the human (human.js): points, their normals and the axis. Bones: racket, wrist, cord links. */
  class Racket {
    constructor(scene, data, look, o) {
      const s = shape(!!o.near), P = s.P.slice(), N = s.N.slice(), U = s.U.slice(), B = s.B.slice(), I = s.I.slice(), put = (p, n, uv, b) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); U.push(...uv); B.push(b); return P.length / 3 - 1; }, cu = (u, v) => at(UV.cord[0] + u * UV.cord[2], UV.cord[1] + v * UV.cord[3]);
      this.ring = o.ring; { const { pts, axis } = o.ring, rows = pts.concat([pts[0]]).map(({ p, n }, i) => [[-0.0065, -0.0004], [-0.0055, 0.0014], [0.0055, 0.0014], [0.0065, -0.0004]].map(([a, r], j) => put(p.clone().addScaledVector(axis, a).addScaledVector(n, r), n.clone().addScaledVector(axis, (j - 1.5) * 0.35).normalize(), cu(i / pts.length * 4 % 1 * 0.9 + 0.05, 0.05 + j * 0.3), 1))); for (let i = 1; i < rows.length; i++) for (let j = 1; j < 4; j++) I.push(rows[i - 1][j - 1], rows[i][j - 1], rows[i][j], rows[i - 1][j - 1], rows[i][j], rows[i - 1][j]); }
      for (let k = 0; k < LINKS; k++) { const rows = [-0.54, 0.54].map(y => Array.from({ length: 7 }, (_, i) => { const a = i / 6 * 2 * PI, n = new T.Vector3(Math.sin(a), 0, Math.cos(a)); return put(new T.Vector3(n.x * 0.0021, y, n.z * 0.0021), n, cu(0.05 + 0.9 * i / 6, y > 0 ? 0.05 : 0.95), 2 + k); })); for (let i = 1; i < 7; i++) I.push(rows[0][i - 1], rows[0][i], rows[1][i], rows[0][i - 1], rows[1][i], rows[1][i - 1]); }
      const g = new T.BufferGeometry(), F = (k, a, n) => g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), n)); F('position', P, 3); F('normal', N, 3); F('uv', U, 2); g.setAttribute('skinIndex', new T.BufferAttribute(new Uint8Array(B.flatMap(b => [b, 0, 0, 0])), 4)); F('skinWeight', B.flatMap(() => [1, 0, 0, 0]), 4); g.setIndex(I);
      const c = { uMain: { value: new T.Color(look.racket) }, uTrim: { value: new T.Color(look.trim) } }, m = new T.MeshStandardMaterial({ map: data.map, normalMap: data.normal, roughnessMap: data.mask, roughness: 1, metalness: 0 });
      m.onBeforeCompile = q => { Object.assign(q.uniforms, c); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uMain, uTrim;').replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 k = texture2D( roughnessMap, vRoughnessMapUv ).rgb; float l = dot( diffuseColor.rgb, vec3( .2126, .7152, .0722 ) ) / .6; diffuseColor.rgb = mix( mix( diffuseColor.rgb, uMain * l, k.r ), uTrim * l, k.b ); }`); }; m.customProgramCacheKey = () => 'racket';
      this.bones = Array.from({ length: 2 + LINKS }, () => { const b = new T.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); this.racket = this.bones[0]; this.m = new T.SkinnedMesh(g, m); this.m.bind(new T.Skeleton(this.bones, this.bones.map(() => new T.Matrix4())), new T.Matrix4()); this.m.frustumCulled = false; this.m.castShadow = o.shadow !== false; this.m.receiveShadow = true; this.m.userData.human = true; this.m.visible = false; scene.add(this.m);
    }
    ghost(on) { const m = this.m.material; m.transparent = !!on; m.opacity = on ? 0.45 : 1; this.m.renderOrder = on ? 4 : 0; }
    // wrist: the forearm matrix "rest pose → world"
    done(wrist) {
      const r = this.racket; r.matrixWorld.compose(r.position, r.quaternion, r.scale); this.bones[1].matrixWorld.copy(wrist);
      // The cord: from the end of the handle to the near edge of the loop, it sags down.
      const a = A.set(0, S.butt - 0.001, 0).applyMatrix4(r.matrixWorld), pts = this.ring.pts; let b = null, best = 9; for (const { p } of pts) { const q = Q.copy(p).applyMatrix4(wrist), d = q.distanceTo(a); if (d < best) { best = d; b = E.copy(q); } }
      const slack = Math.max(0.012, 0.075 - best) * 0.9, out = D.set(0, -1, 0).applyQuaternion(r.quaternion), c = C.copy(a).lerp(b, 0.5).addScaledVector(out, slack * 0.7); c.y -= slack; let p = P0.copy(a);
      for (let i = 0; i < LINKS; i++) { const t = (i + 1) / LINKS, q = P1.copy(a).multiplyScalar((1 - t) * (1 - t)).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(b, t * t), d = D.copy(q).sub(p), l = d.length() || 1e-5; K.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); this.bones[2 + i].matrixWorld.compose(M.copy(p).lerp(q, 0.5), K, Z.set(1, l, 1)); p = P0.copy(q); }
    }
    remove() { this.m.removeFromParent(); this.m.geometry.dispose(); this.m.material.dispose(); this.m.skeleton.dispose(); }
  }
  const v = () => new T.Vector3(), A = v(), Q = v(), E = v(), D = v(), C = v(), P0 = v(), P1 = v(), M = v(), Z = v(), UP = new T.Vector3(0, 1, 0), K = new T.Quaternion();
  root.Rackets = { Racket, S, UV, outline, heart, holes, inside, away, depth, shape };
})(self);
