/* The players and the racket. The body is one skinned mesh with bones: the graphics card draws a player with one call.
   The pose is a pure function of time: the legs come from the track of motion.js, the swing from key poses around the hit.
   All points are in world coordinates: f is where the player looks, r is to their right. */
(function (root) {
  'use strict';
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0), PI = Math.PI;
  const ease = u => u * u * (3 - 2 * u), cl = u => Math.max(0, Math.min(1, u));
  // Temporary vectors come from a ring and are not created again: otherwise the garbage collector makes frames jerk.
  const ring = Array.from({ length: 1024 }, () => V(0, 0, 0)); let ri = 0;
  const v = (x, y, z) => ring[ri = (ri + 1) & 1023].set(x, y, z), cp = a => v(a.x, a.y, a.z), add = (a, b, k) => cp(a).addScaledVector(b, k), lerp = (a, b, k) => cp(a).lerp(b, k);

  function mat(c, o) { return new T.MeshLambertMaterial({ color: c, ...o }); }
  function seg(m, a, b) {
    const d = v(b.x - a.x, b.y - a.y, b.z - a.z), l = d.length() || 1e-4;
    m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l));
  }
  // A joint between a and b: lengths l1, l2, the bend goes towards bend. If b is out of reach, it is pulled closer.
  function joint(a, b, l1, l2, bend) {
    const d = v(b.x - a.x, b.y - a.y, b.z - a.z); let L = d.length();
    if (L > l1 + l2 - 0.004) { d.multiplyScalar((l1 + l2 - 0.004) / L); L = l1 + l2 - 0.004; b.copy(a).add(d); }
    d.multiplyScalar(1 / L);
    const k = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), n = add(bend, d, -bend.dot(d)).normalize();
    return cp(a).addScaledVector(d, k).addScaledVector(n, h);
  }

  /* Joins parts into one geometry. bone is the bone number, uv keeps the own mapping of the part, otherwise it uses the white corner of the texture. */
  class Bake {
    constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.b = []; this.i = []; }
    add(g, color, o) {
      o = o || {}; const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, m = o.m || new T.Matrix4(), nm = new T.Matrix3().getNormalMatrix(m), base = this.p.length / 3, c = new T.Color(color), q = V(0, 0, 0);
      for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).applyMatrix4(m); this.p.push(q.x, q.y, q.z); q.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.n.push(q.x, q.y, q.z); if (o.uv) this.u.push(u.getX(i), u.getY(i)); else this.u.push(0.004, 0.004); this.c.push(c.r, c.g, c.b); this.b.push(o.bone || 0, 0, 0, 0); }
      const a = g.index ? g.index.array : null, s = o.range ? o.range[0] : 0, e = o.range ? s + o.range[1] : a ? a.length : p.count; for (let i = s; i < e; i++) this.i.push(base + (a ? a[i] : i)); return this;
    }
    geo(skin) {
      const g = new T.BufferGeometry(), f = (k, a, s) => g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), s)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3);
      if (skin) { g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(this.b), 4)); f('skinWeight', this.b.map((_, i) => i % 4 ? 0 : 1), 4); } g.setIndex(this.p.length > 196000 ? new T.BufferAttribute(new Uint32Array(this.i), 1) : this.i); return g;
    }
  }
  // Bones: each part has its own position, quaternion and scale.
  class Rig {
    constructor(scene, bake, names, map, shadow) {
      this.bones = names.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); const id = names.map(() => new T.Matrix4());
      this.m = new T.SkinnedMesh(bake.geo(true), new T.MeshLambertMaterial({ vertexColors: true, map })); this.m.bind(new T.Skeleton(this.bones, id), new T.Matrix4()); this.m.frustumCulled = false; this.m.castShadow = !!shadow; scene.add(this.m);
      names.forEach((n, i) => { this[n] = this.bones[i]; });
    }
    // a translucent figure: the numbers of the places show through it
    ghost(on) { const m = this.m.material; if (m.transparent === !!on) return; m.transparent = !!on; m.opacity = on ? 0.45 : 1; this.m.renderOrder = on ? 4 : 0; }
    done() { for (const b of this.bones) b.matrixWorld.compose(b.position, b.quaternion, b.scale); }
  }

  const headShape = () => { const s = new T.Shape(); s.moveTo(-0.025, 0.15); s.bezierCurveTo(-0.06, 0.2, -0.13, 0.22, -0.13, 0.32); s.bezierCurveTo(-0.13, 0.41, -0.07, 0.455, 0, 0.455); s.bezierCurveTo(0.07, 0.455, 0.13, 0.41, 0.13, 0.32); s.bezierCurveTo(0.13, 0.22, 0.06, 0.2, 0.025, 0.15); s.closePath(); return s; };
  function racketTex(color, dark) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 300; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 256, 300);
    x.fillStyle = dark; x.beginPath(); x.moveTo(0, 300); x.lineTo(256, 120); x.lineTo(256, 300); x.fill(); x.fillStyle = 'rgba(12,18,28,.86)';
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (i * i + j * j < 17) { x.beginPath(); x.arc(128 + i * 23 + (j % 2 ? 11 : 0), 135 + j * 23, 6, 0, 7); x.fill(); }
    x.fillStyle = '#fff'; x.fillRect(0, 288, 12, 12);          // the white corner: it colors all parts without a picture
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function addRacket(k, bone, dark) {
    const g = new T.ExtrudeGeometry(headShape(), { depth: 0.032, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 14 }), uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + 0.13) / 0.26, (p.getY(i) - 0.15) / 0.305); g.translate(0, 0, -0.016);
    const G = g.groups; k.add(g, '#ffffff', { bone, uv: true, range: [G[0].start, G[0].count] }).add(g, dark, { bone, range: [G[1].start, G[1].count] }).add(new T.CylinderGeometry(0.017, 0.019, 0.2, 10).translate(0, 0.06, 0), '#20262e', { bone });
  }
  const M4 = new T.Matrix4(), Q1 = new T.Quaternion();
  // Racket rotation: dir is where the top points, normal is where the face points.
  function turnOf(dir, normal) {
    const y = cp(dir).normalize(), z = add(normal, y, -normal.dot(y));
    if (z.lengthSq() < 1e-4) { const q = v(0.3, 0.2, 1); z.copy(q).addScaledVector(y, -q.dot(y)); } z.normalize();
    return new T.Quaternion().setFromRotationMatrix(M4.makeBasis(cp(y).cross(z), y, z));
  }
  const setRacket = (g, pose) => { g.position.copy(pose.hand); g.quaternion.copy(pose.q || turnOf(pose.dir, pose.normal)); };

  /* A smooth curve through the key poses: each key has one speed for both sides, so the arm does not freeze at the hit. */
  function curve(keys, u, field) {
    const n = keys.length; if (u <= keys[0].u) return cp(keys[0][field]); if (u >= keys[n - 1].u) return cp(keys[n - 1][field]);
    let i = 0; while (keys[i + 1].u < u) i++; const a = keys[i], b = keys[i + 1], h = b.u - a.u, k = (u - a.u) / h;
    const tan = j => { if (j <= 0 || j >= n - 1) return v(0, 0, 0); const p = keys[j - 1], q = keys[j], r = keys[j + 1], h0 = q.u - p.u, h1 = r.u - q.u; return cp(q[field]).sub(p[field]).multiplyScalar(h1 / h0 / (h0 + h1)).add(cp(r[field]).sub(q[field]).multiplyScalar(h0 / h1 / (h0 + h1))); };
    const k2 = k * k, k3 = k2 * k; return cp(a[field]).multiplyScalar(2 * k3 - 3 * k2 + 1).addScaledVector(tan(i), (k3 - 2 * k2 + k) * h).addScaledVector(b[field], 3 * k2 - 2 * k3).addScaledVector(tan(i + 1), (k3 - k2) * h);
  }
  const line = (ks, u) => { if (u <= ks[0][0]) return ks[0][1]; for (let i = 1; i < ks.length; i++) if (u <= ks[i][0]) { const a = ks[i - 1], b = ks[i]; return a[1] + (b[1] - a[1]) * ease((u - a[0]) / (b[0] - a[0])); } return ks[ks.length - 1][1]; };
  /* The racket rotation at the keys. At the hit the face looks at the target. From there, in both directions, the wrist turns exactly as much
     as the swing needs. The rest of the turn to the ready position is spread along the whole path, so the racket never flips with a jerk.
     twist is the remainder near which to look for the solution (before the hit, after the hit): without it the solution could jump by a full turn. */
  function orient(keys, twist) {
    const n = keys.length, c = keys.findIndex(k => k.u === 0), Y = keys.map(k => cp(k.dir).normalize()), Q = []; Q[c] = turnOf(keys[c].dir, keys[c].normal);
    for (const [d, end, mid] of [[-1, 0, twist ? twist[0] : 0], [1, n - 1, twist ? twist[1] : 0]]) {
      for (let i = c; i !== end; i += d) Q[i + d] = new T.Quaternion().setFromUnitVectors(Y[i], Y[i + d]).multiply(Q[i]);
      const a = v(0, 0, 1).applyQuaternion(Q[end]), b = v(0, 0, 1).applyQuaternion(turnOf(keys[end].dir, keys[end].normal)); let th = Math.atan2(cp(a).cross(b).dot(Y[end]), a.dot(b)); th += Math.round((mid - th) / (2 * PI)) * 2 * PI; if (d < 0) orient.a = th; else orient.b = th;
      for (let i = c + d; ; i += d) { const w = keys[i].u / keys[end].u; Q[i] = new T.Quaternion().setFromAxisAngle(Y[i], th * w).multiply(Q[i]); if (i === end) break; }
    }
    for (let i = 0; i < n; i++) { const q = Q[i]; if (i && Q[i - 1].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); keys[i].qa = v(q.x, q.y, q.z).clone(); keys[i].qw = V(q.w, 0, 0); }
    return keys;
  }
  function swingAt(keys, u) {
    if (!keys[0].qa) orient(keys, keys.twist); const a = curve(keys, u, 'qa'), w = curve(keys, u, 'qw'); return { hand: curve(keys, u, 'hand'), q: new T.Quaternion(a.x, a.y, a.z, w.x).normalize(), el: keys[0].el ? curve(keys, u, 'el') : null };
  }
  const blend = (a, b, k) => { const q = (a.q || turnOf(a.dir, a.normal)).clone(); return { hand: lerp(a.hand, b.hand, k), q: q.slerp(b.q, k), el: a.el && b.el ? lerp(a.el, b.el, k) : null }; };

  // How far the shoulders turn to the ball during the swing, in radians; the pelvis follows by half and slightly earlier.
  const TURN = { ground: [[-0.95, 0], [-0.46, 1.1], [-0.2, 1.02], [0, 0.18], [0.16, -0.32], [0.4, -0.3], [0.9, 0]], air: [[-0.7, 0], [-0.3, 0.62], [-0.14, 0.55], [0, 0.14], [0.14, -0.12], [0.7, 0]], over: [[-1, 0], [-0.5, 1.15], [-0.24, 1], [0, 0.05], [0.18, -0.5], [0.45, -0.4], [0.95, 0]] };
  /* The place inside the swing at the moment t. Usually it is just the seconds to the hit. If there is less time than a full swing needs
     (a late decision, or the previous hit has just ended), the swing goes faster but without jumps.
     start: when the swing can begin, u0: where the arm starts from, to: when to be back in the ready position, held: wait with the racket back. */
  function phaseOf(t, sw, a, b) {
    const u = t - sw.t, u0 = sw.u0 === undefined ? a : Math.max(a, sw.u0), lead = sw.start === undefined ? 9 : sw.t - sw.start, tail = sw.to === undefined ? 9 : sw.to - sw.t; let k = u;
    if (u < 0) { if (lead < -u0) k = lead <= 0 ? 0 : t <= sw.start ? u0 : u0 * (-u / lead); else if (sw.u0 !== undefined) k = Math.max(u0, u); }
    else if (tail < b) k = b * u / tail;
    if (sw.held !== undefined) k = Math.min(k, sw.held); return sw.back === undefined ? k : k + (a - k) * cl((t - sw.back) / 0.2);
  }
  const TWIST = { ground: [[-1, -3], [-1.9, 0]], air: [[-2, -2.9], [-1, -0.2]], over: [[-0.75, -2.3], [-0.75, -2.3]] };       // the average remainder of the racket turn: forehand, backhand
  const SPAN = { ground: [-0.95, 0.9], air: [-0.7, 0.7], over: [-1, 0.95] };

  /* Swing keys. sw: { contact, aim: where the ball goes, t, air: a volley, open: tilt of the face,
     cut: from −1 (low to high, topspin; an overhead uses only this side) to 1 (high to low, slice), wipe: how far the racket goes sideways, 0…1 }.
     The racket face looks at the target from the start of the swing: this is the hint that the user must learn to read. */
  function swingKeys(o, f, r, sw, hs, ready) {
    const p = v(o.x, 0, o.z), at = (a, b, y) => add(add(p, f, a), r, b).setY(y), D = (a, b, y) => v(0, y, 0).addScaledVector(f, a).addScaledVector(r, b);
    const c = v(sw.contact.x, sw.contact.y, sw.contact.z), over = sw.over === undefined ? c.y > 1.65 : sw.over, s = over ? hs : sw.s || hs, aim = v(sw.aim.x, 0, sw.aim.z).normalize(), kind = over ? 'over' : sw.air ? 'air' : 'ground', bh = s !== hs ? 0.72 : 1;
    const dir = (over ? D(0.1, 0.25 * s, 1) : D(0.12, 0.9 * s, c.y > 1.1 ? 0.45 : -0.22)).normalize(), n = cp(aim).setY(over ? -0.2 + 0.3 * Math.max(0, -(sw.cut || 0)) : sw.open || 0.18), hit = add(c, dir, -0.32), K = (u, hand, dir, el, normal) => ({ u, hand, dir, el, normal: normal || n }), rd = u => K(u, ready.hand, ready.dir, ready.el, ready.normal), O = (a, b, y) => D(a, b * hs, y), end = add(aim, r, -0.5 * s);
    const lob = sw.open > 0.7, soft = sw.shot === 'low' || sw.shot === 'chiquita', cut = sw.cut || 0, wipe = sw.wipe || 0, kick = Math.max(0, -cut), mix = (a, b) => a + (b - a) * wipe; let keys;
    if (over) keys = [rd(-1), K(-0.5, at(-0.08, 0.38 * s, 1.58), D(-0.3, -0.05 * s, 0.9), O(-0.2, 0.9, -0.3)), K(-0.2, at(-0.08 - 0.06 * kick, 0.36 * s, 1.72 - 0.14 * kick), D(-0.7, 0.2 * s, -0.2), O(-0.4, 0.9, -0.2)), K(0, hit, dir, O(0.5, 0.8, -0.3)), K(0.1, add(hit, aim, 0.3 - 0.1 * kick).setY(hit.y - 0.16 + 0.22 * kick), D(0.85 - 0.3 * kick, 0.05 * s, 0.35 + 0.35 * kick), O(0, 0.8, -0.6)), K(0.32, at(0.42, -0.22 * s, 1 + 0.25 * kick), D(0.45, -0.55 * s, -0.45), O(0, 0.6, -0.7), end), rd(0.95)];
    else if (sw.air) keys = [rd(-0.7), K(-0.3, at(0.12, 0.46 * s * bh, Math.max(0.95, bh < 1 ? Math.min(1.36, c.y + 0.08) : Math.min(1.5, c.y + 0.2))), D(-0.25, 0.45 * s, 0.8), O(bh < 1 ? 0.5 : -0.1, 0.2, -1)), K(0, hit, dir, O(-0.2, 0.3, -1)), K(0.1, add(hit, aim, 0.2).setY(hit.y - 0.03), D(0.4, 0.72 * s, 0.25), O(-0.1, 0.4, -1)), K(0.28, at(0.5, 0.12 * s, 1.08), D(0.6, 0.25 * s, 0.6), O(0, 0.5, -1), end), rd(0.7)];
    else keys = [rd(-0.95), K(-0.46, at(bh < 1 ? 0.1 : -0.2, (bh < 1 ? 0.45 : 0.52) * s, Math.max(0.95, Math.min(bh < 1 ? 1.12 : 1.25, c.y + 0.35)) + 0.22 * cut), D(-0.55, 0.35 * s, 0.75), O(bh < 1 ? 0.6 : 0.1, 0.1, -1)), K(-0.17, at(bh < 1 ? 0.04 : -0.28, (bh < 1 ? 0.52 : mix(0.56, 0.3)) * s, Math.max(0.42, c.y - 0.1 + (cut > 0 ? 0.45 : 0.3) * cut)), D(-0.78, 0.6 * s, -0.12), bh < 1 ? O(0.8, 0.1, -0.5) : O(-0.4, 0.3, -0.9)), K(0, hit, dir, O(0, 0.2, -1)), K(0.1, add(add(hit, aim, 0.3 - 0.12 * wipe), r, 0.3 * s * wipe).setY(Math.max(0.3, hit.y + 0.12 - 0.3 * cut)), D(0.55, 0.72 * s, 0.2), O(-0.1, 0.4, -1)), ...(bh < 1 ? [K(0.2, at(0.58, 0.06 * s, lob ? 1.24 : soft ? 1.02 : 1.14), D(soft ? 0.75 : 0.5, 0.3 * s, soft ? 0.35 : 0.7), O(0.2, 0.7, -0.8), end)] : []), K(bh < 1 ? 0.38 : 0.32, bh < 1 ? at(lob ? 0.52 : soft ? 0.5 : 0.46, (lob ? -0.2 : soft ? -0.08 : -0.36) * s, lob ? 1.4 : soft ? 1.08 : 1.28) : at(lob ? 0.54 : soft ? 0.52 : 0.5, mix(lob ? 0.16 : soft ? 0.06 : -0.12, 0.42) * s, (lob ? 1.26 : soft ? 1.1 : 1.28) - (cut > 0 ? 0.4 : 0.15) * cut), bh < 1 ? soft ? D(0.65, -0.05 * s, 0.5) : D(0.15, -0.3 * s, 0.9) : soft ? D(0.7, -0.1 * s, 0.5) : D(0.3, -0.45 * s, 0.8), bh < 1 ? O(0.2, 0.7, -0.7) : O(0, 0.4, -1), end), rd(0.9)];
    keys.twist = TWIST[kind][s === hs ? 0 : 1].map(a => a * hs); return { keys, s, kind, over, aim, c };
  }

  // The hand does not go into the torso: inside the oval it is gently pushed forwards and to its own side.
  function clear(h, chest, tr, tf, e) {
    const x = (h.x - chest.x) * tr.x + (h.z - chest.z) * tr.z, z = (h.x - chest.x) * tf.x + (h.z - chest.z) * tf.z, out = Math.sqrt((x / 0.27) ** 2 + (z / 0.22) ** 2), low = cl((chest.y + 0.2 - h.y) / 0.12), k = ease(cl((1 - out) / 0.7)) * low;
    return k > 0 ? cp(h).addScaledVector(tf, 0.2 * k).addScaledVector(tr, e * 0.08 * k) : h;
  }

  /* The elbow. When the arm is straight along the given elbow direction, the side of the bend is undefined and the elbow can flip.
     The closer it is to this position, the harder we pull it out and back, as in a living arm. We move away a hand that is too close to the shoulder.
     drop: how low the elbow is, 0…1. On the run and in a backhand it hangs below the shoulder and does not stick out.
     Only the racket arm in a forehand, and both arms above the head, can lift it.
     ahead: the arm goes across the torso (the racket is back in a backhand). The elbow is in front of the stomach, not inside it. */
  const LEAD = 0.03;       // how far the hand must be in front of the elbow, m
  function elbow(sh, hand, el, tr, tf, e, drop, ahead) {
    let d = cp(hand).sub(sh), L = d.length(); const out = lerp(v(0, -0.35, 0).addScaledVector(tr, e * 0.9).addScaledVector(tf, -0.1), v(0, -0.8, 0).addScaledVector(tr, e * 0.4 * (1 - ahead)).addScaledVector(tf, -0.45 + 1.1 * ahead), drop).normalize();
    if (L < 0.24) { const k = (0.24 - L) / 0.24; hand.addScaledVector(tf, 0.2 * k).addScaledVector(tr, e * 0.06 * k); d = cp(hand).sub(sh); L = d.length(); } d.multiplyScalar(1 / L);
    const p = cp(el).normalize(), c = p.dot(d), q = joint(sh, hand, 0.29, 0.27, p.addScaledVector(out, 0.3 + 1.6 * c * c));
    // The elbow is never in front of the hand, as seen in the direction of the chest: we turn it back around the "shoulder to hand" line exactly as much as necessary.
    const lead = z => (hand.x - z.x) * tf.x + (hand.z - z.z) * tf.z; if (lead(q) >= LEAD) return q;
    const o = cp(q).sub(sh), along = o.dot(d), n = add(o, d, -along), R0 = n.length(), back = cp(tf).multiplyScalar(-1); back.addScaledVector(d, -back.dot(d)); if (R0 < 1e-3 || back.length() < 1e-3) return q;
    n.normalize(); back.normalize(); const at = k => add(add(sh, d, along), lerp(n, back, k).normalize(), R0); let a = 0, b = 1; for (let i = 0; i < 10; i++) { const k = (a + b) / 2; if (lead(at(k)) < LEAD) a = k; else b = k; } return at(b);
  }

  const PARTS = ['torso', 'hips', 'trim', 'neck', 'head', 'racket'], LIMB = ['sleeve', 'upper', 'fore', 'elbow', 'hand', 'sh', 'short', 'thigh', 'shin', 'knee', 'sock', 'shoe'];
  class Figure {
    constructor(scene, look) {
      this.hs = look.hs || 1; const names = [...PARTS, ...LIMB.map(k => 'L' + k), ...LIMB.map(k => 'R' + k)], id = k => names.indexOf(k), B = new Bake(), M = (x, y, z, sx, sy, sz) => new T.Matrix4().compose(V(x || 0, y || 0, z || 0), new T.Quaternion(), V(sx || 1, sy || 1, sz || 1));
      const cyl = (n, a, b, c) => B.add(new T.CylinderGeometry(a, b, 1, 12, 1), c, { bone: id(n) }), ball = (n, r, c) => B.add(new T.SphereGeometry(r, 12, 9), c, { bone: id(n) });
      B.add(new T.CapsuleGeometry(0.155, 0.32, 5, 16), look.shirt, { bone: id('torso') }); ball('hips', 0.155, look.shorts); B.add(new T.TorusGeometry(0.066, 0.016, 6, 16), look.trim, { bone: id('trim') }); cyl('neck', 0.05, 0.056, look.skin);
      const h = id('head'), head = (g, c, m) => B.add(g, c, { bone: h, m });
      head(new T.SphereGeometry(0.108, 18, 14), look.skin, M(0, 0, 0, 0.92, 1.16, 1)); head(new T.SphereGeometry(0.018, 6, 6), look.skin, M(0, -0.008, 0.108)); head(new T.SphereGeometry(0.115, 18, 10, 0, 7, 0, 1.75), look.hair, M(0, 0.012, -0.012, 0.95, 1.12, 1.03));
      for (const e of [-1, 1]) head(new T.SphereGeometry(0.012, 6, 6), '#1a1d22', M(0.038 * e, 0.022, 0.1));
      if (look.cap) { head(new T.SphereGeometry(0.12, 18, 9, 0, 7, 0, 1.45), look.cap, M(0, 0.024, 0, 0.97, 1.05, 1.03)); head(new T.CylinderGeometry(0.085, 0.085, 0.01, 16, 1, false, -1.35, 2.7), look.cap, M(0, 0.045, 0.075, 1, 1, 1.25)); }
      for (const k of ['L', 'R']) {
        cyl(k + 'sleeve', 0.062, 0.058, look.shirt); cyl(k + 'upper', 0.041, 0.045, look.skin); cyl(k + 'fore', 0.034, 0.04, look.skin); ball(k + 'elbow', 0.042, look.skin); ball(k + 'hand', 0.045, look.skin); ball(k + 'sh', 0.07, look.shirt);
        cyl(k + 'short', 0.094, 0.09, look.shorts); cyl(k + 'thigh', 0.062, 0.076, look.skin); cyl(k + 'shin', 0.042, 0.058, look.skin); ball(k + 'knee', 0.062, look.skin); cyl(k + 'sock', 0.045, 0.046, '#f4f4ee');
        B.add(new T.CapsuleGeometry(0.05, 0.15, 4, 10).rotateX(PI / 2).translate(0, 0, 0.055), '#f4f4ee', { bone: id(k + 'shoe') });
      }
      addRacket(B, id('racket'), look.trim); this.g = new Rig(scene, B, names, racketTex(look.racket, look.trim), true); this.look = null; this.mem = [{}, {}]; this.mem.t = -99; this.on = true;
      // A living player over the mannequin: human.js. The mannequin then only calculates the pose.
      if (look.human && root.Humans) { const h = this.h = new root.Humans.Human(scene, look); h.swap = () => this.show(this.on); }
    }
    /* p: a sample of the motion.js track, t: time, swing: the swing, look: where the player looks, hold: the ball is in the free hand (serve).
       For the progress of the swing refer to phaseOf. */
    update(p, t, swing, look, hold) {
      const G = this.g, hs = this.hs, yaw = p[6], hipYaw = p[7], run = p[9], F = a => v(Math.sin(a), 0, Math.cos(a)), R = a => v(-Math.cos(a), 0, Math.sin(a)), f = F(yaw), r = R(yaw), at = (a, b, y) => add(add(v(p[0], 0, p[1]), f, a), r, b).setY(y);
      let drop = 1, dropF = 1; const breath = Math.sin(t * 3.4 + p[0]) * 0.006, feet = [0, 1].map(k => { const i = 10 + k * 5, on = p[i + 3] > 0 ? 1 - cl(p[i + 2] / 0.05) : 0, up = Math.sin(Math.max(0, p[i + 3])) * 0.15 * on; return { e: k ? 1 : -1, p: v(p[i], 0.075 + p[i + 2] + up, p[i + 1]).addScaledVector(F(p[i + 4]), up * 0.35), pitch: p[i + 3], yaw: p[i + 4] }; });      // the heel rises around the toe
      const stride = ((feet[1].p.x - feet[0].p.x) * f.x + (feet[1].p.z - feet[0].p.z) * f.z) / 0.8;       // the arms swing against the legs
      const sway = run * Math.max(-1, Math.min(1, stride));
      const ready = { hand: at(0.37 - 0.08 * sway * hs, 0.14 * hs, 0.97 + breath), dir: v(0, 0.8, 0).addScaledVector(f, 0.5).addScaledVector(r, -0.2 * hs), normal: cp(r).multiplyScalar(hs), el: v(0, -1, 0).addScaledVector(r, 0.5 * hs).addScaledVector(f, -0.4) };
      let u = 9, k = null, w = 0, busy = 0, pose = ready; if (swing) { k = swingKeys({ x: p[0], z: p[1] }, f, r, swing, hs, ready); const [a, b] = SPAN[k.kind]; u = phaseOf(t, swing, a, b); if (u > a && u < b) { w = 1; busy = ease(cl(Math.min((u - a) / 0.24, (b - u) / 0.24))); pose = swingAt(k.keys, u); if (k.over) { drop = 1 - busy; dropF = 1 - busy * line([[-0.3, 1], [0.35, 0]], u); } else if (k.s === hs) drop = 1 - busy * line([[0, 0.5], [0.2, 0]], u); } else k = null; }
      if (!pose.q) pose = blend(ready, { hand: ready.hand, q: turnOf(ready.dir, ready.normal), el: ready.el }, 0); const top = v(0, 1, 0).applyQuaternion(pose.q);
      const near = k ? Math.exp(-((u + 0.04) ** 2) / 0.045) * w : 0, turn = k ? k.s * w * line(TURN[k.kind], u) : 0, turnHip = k ? k.s * w * 0.45 * line(TURN[k.kind], u + 0.05) : 0, low = k && !k.over ? Math.max(0, 1.02 - k.c.y) * 0.34 * near : 0, coil = k ? w * line([[-0.8, 0], [-0.35, 1], [-0.05, 0.3], [0.2, 0], [0.9, 0]], u) : 0, shift = k ? w * line([[-0.8, 0], [-0.35, -0.07], [0, 0.07], [0.25, 0.1], [0.85, 0]], u) : 0;

      const hy = 0.845 + 0.03 * run + p[8] + breath - low - 0.05 * coil + (k && k.over ? (0.045 + 0.6 * cl(k.c.y - 2.4)) * near : 0), hip = v(p[0], hy, p[1]); if (k) hip.addScaledVector(k.aim, shift);
      // lean: forwards in the ready position, towards the acceleration, back when braking
      const tilt = v(p[4], 0, p[5]).multiplyScalar(0.012).addScaledVector(v(p[2], 0, p[3]), 0.022); const tl = tilt.length(); if (tl > 0.2) tilt.multiplyScalar(0.2 / tl);
      const chest = cp(hip).addScaledVector(f, 0.11 + 0.04 * run + low * 0.55 - (k && k.over ? 0.12 * coil : 0)).add(tilt).setY(hip.y + 0.5 - low * 0.22);
      const tf = add(cp(f).multiplyScalar(Math.cos(turn)), r, Math.sin(turn)), tr = v(-tf.z, 0, tf.x);
      const hy2 = hipYaw - turnHip, pf = F(hy2), pr = R(hy2);
      const reachS = k ? add(chest, tr, hs * 0.185) : null; if (k) { const need = reachS.distanceTo(pose.hand) - 0.53; if (need > 0) { const to = cp(pose.hand).sub(reachS).normalize(), far = Math.min(0.42, need) * Math.min(1, near * 1.15); chest.addScaledVector(to, far * 0.72); hip.addScaledVector(v(to.x, 0, to.z), far * 0.34); chest.addScaledVector(v(to.x, 0, to.z), far * 0.3); } }
      const axis = cp(chest).sub(hip).normalize(), side = add(tr, axis, -tr.dot(axis)).normalize(), nx = cp(side).multiplyScalar(-1), q = Q1.setFromRotationMatrix(M4.makeBasis(nx, axis, cp(nx).cross(axis)));
      const mid = add(cp(tr), pr, 1).normalize(), ms = add(mid, axis, -mid.dot(axis)).normalize().multiplyScalar(-1); G.torso.position.copy(hip).lerp(chest, 0.56); G.torso.quaternion.setFromRotationMatrix(M4.makeBasis(ms, axis, cp(ms).cross(axis))).slerp(q, 0.6); G.torso.scale.set(1.12, 1, 0.76);
      const px = cp(pr).multiplyScalar(-1); G.hips.position.copy(hip); G.hips.quaternion.setFromRotationMatrix(M4.makeBasis(px, UP, pf)); G.hips.scale.set(1.06, 0.9, 0.8);
      q.setFromRotationMatrix(M4.makeBasis(nx, axis, cp(nx).cross(axis)));
      const neck = add(chest, axis, 0.03), headP = add(neck, axis, 0.17).addScaledVector(f, 0.02); headP.y += 0.008; seg(G.neck, chest, headP);
      G.trim.position.copy(neck).addScaledVector(axis, 0.015); G.trim.quaternion.copy(q).multiply(QX);
      G.head.position.copy(headP); const lk = look ? v(look.x, look.y, look.z).sub(headP).normalize() : cp(f), fw = lk.dot(f); if (fw < 0.25) lk.addScaledVector(f, 0.5 - fw).normalize();
      G.head.quaternion.setFromAxisAngle(UP, Math.atan2(lk.x, lk.z)).multiply(QH.setFromAxisAngle(AX, -Math.asin(Math.max(-0.65, Math.min(0.75, lk.y)))));

      /* Legs: if the body went further than the leg length, first the heel lifts, then the pelvis goes down. */
      const LEG = 0.845; for (const o of feet) { const hj = add(hip, pr, o.e * 0.09), d = hj.distanceTo(o.p); if (d > LEG) { const up = Math.min(0.1, (d - LEG) * 1.5); o.p.y += up; o.pitch += up * 6; o.p.addScaledVector(F(o.yaw), up * 0.55); } }
      for (const o of feet) {
        const L = o.e < 0 ? 'L' : 'R', ff = F(o.yaw), hj = add(hip, pr, o.e * 0.09); hj.y -= 0.03; const ank = cp(o.p), kn = joint(hj, ank, 0.425, 0.42, add(lerp(pf, ff, 0.5), pr, o.e * 0.12));
        seg(G[L + 'thigh'], kn, hj); seg(G[L + 'shin'], ank, kn); G[L + 'knee'].position.copy(kn); seg(G[L + 'short'], lerp(hj, kn, 0.62), hj); seg(G[L + 'sock'], lerp(ank, kn, 0.03), lerp(ank, kn, 0.27)); G[L + 'sock'].scale.x = G[L + 'sock'].scale.z = 1.12;
        const sh = G[L + 'shoe']; sh.position.copy(ank); sh.position.y -= 0.022; sh.quaternion.setFromAxisAngle(UP, o.yaw).multiply(QH.setFromAxisAngle(AX, o.pitch));
      }
      for (const o of feet) {
        const e = o.e, L = e < 0 ? 'L' : 'R', sh = add(add(chest, side, e * 0.185), axis, -0.035), chestF = cp(ms).cross(axis); let hand, el;
        if (e === hs) { hand = pose.hand; el = pose.el; }
        else {
          /* The free hand: it holds the racket throat in the ready position, swings on the run, and in the swing points at the ball or goes back for balance.
             Between these places it moves in an arc beside the body, not through it. */
          const arm = (a, b, y) => add(add(sh, f, a), r, e * b).addScaledVector(UP, y);      // the place of the hand from the shoulder: the arm does not fold when the torso leans
          const throat = add(pose.hand, top, 0.17), pump = arm(0.17 + 0.2 * sway * -e, 0.07, -0.36 + 0.07 * Math.abs(sway)), rn = ease(run) * (1 - busy); hand = lerp(throat, pump, rn); el = lerp(v(0, -0.6, 0).addScaledVector(r, e * 0.7).addScaledVector(f, -0.5), v(0, -0.35, 0).addScaledVector(r, e * 0.5).addScaledVector(f, -0.9), rn);
          if (k) {
            const fore = k.s === hs, a = w * (fore ? line(k.kind === 'air' ? [[-0.7, 0], [-0.3, 1], [0.24, 1], [0.68, 0]] : [[-0.88, 0], [-0.44, 1], [0.38, 1], [0.86, 0]], u) : line(k.kind === 'air' ? [[-0.24, 0], [0.06, 1], [0.24, 1], [0.68, 0]] : [[-0.34, 0], [-0.1, 1], [0.4, 1], [0.86, 0]], u));
            // In a backhand the free arm is a counterweight: the racket goes forwards, and the arm opens to the side from the chest. The torso is turned at this moment, so from the side the arm seems to go back.
            const bal = (a, b, y) => add(add(sh, chestF, a), side, e * b).addScaledVector(axis, y);      // in the axes of the torso: the arm leans together with it
            const point = k.over ? add(sh, cp(k.c).sub(sh).normalize(), 0.5) : arm(0.44, 0.12, -0.14), goal = fore ? lerp(point, k.over ? at(0.3, e * 0.22, 1.12) : arm(0.28, 0.2, -0.3), line([[-0.24, 0], [0.08, 1], [1, 1]], u)) : bal(0.07, 0.45, -0.2), via = fore ? k.over ? at(0.34, e * 0.48, 1.12) : arm(0.32, 0.26, -0.26) : bal(0.26, 0.42, -0.28), b = 1 - a;
            hand = cp(hand).multiplyScalar(b * b).addScaledVector(via, 2 * a * b).addScaledVector(goal, a * a); el = lerp(el, k.over ? v(0, -0.15, 0).addScaledVector(r, e).addScaledVector(f, -0.1) : v(0, -1, 0).addScaledVector(r, e * 0.35).addScaledVector(f, fore ? -0.1 : 0.3), a);
          }
          if (hold) hand = lerp(hand, hold.p, hold.k);
        }
        hand = clear(hand, chest, tr, tf, e); 
        if (e !== hs && !hold) { const L = hand.distanceTo(sh), k = cl((0.32 - L) / 0.32); if (k > 0) hand.addScaledVector(side, e * 0.17 * k).addScaledVector(UP, -0.2 * k); }      // the free hand goes around its shoulder, not through it
        /* The last protection from jerks. If little time passed since the last frame, the free hand does not fly faster than 9 m/s,
           and the elbow does not turn around the arm faster than 16 rad/s. When the user moves the replay, the pose is set at once. */
        const m = this.mem[e < 0 ? 0 : 1], dt = Math.abs(t - this.mem.t), soft = m.n && dt < 0.07, step = Math.max(dt, 1 / 120), loc = q => v(q.dot(tr), q.y, q.dot(tf)), glob = q => v(0, q.y, 0).addScaledVector(tr, q.x).addScaledVector(tf, q.z);
        if (e !== hs && !hold) { let h = loc(cp(hand).sub(chest)); if (soft && m.h) { const d = cp(h).sub(m.h), l = d.length(); if (l > 9 * step) { h = add(m.h, d, 9 * step / l); hand = glob(h).add(chest); } } m.h = V(h.x, h.y, h.z); } else m.h = null;
        const lean = e !== hs && k && !k.over && k.s !== hs ? w * line(k.kind === 'air' ? [[0, 0], [0.1, 1], [0.2, 1], [0.4, 0]] : [[-0.4, 0], [-0.22, 1], [0.15, 1], [0.4, 0]], u) : 0, down = lerp(v(0, -1, 0), cp(axis).multiplyScalar(-1).addScaledVector(chestF, -0.8), lean);      // the elbow of the free arm drops along the leaning torso, not straight down in front of it
        let dr = e === hs ? drop : dropF, ahead = e === hs && k && !k.over && k.s !== hs ? w * line([[-0.8, 0], [-0.45, 1], [-0.12, 1], [0.12, 0]], u) : 0,
          elb = elbow(sh, hand, lerp(el, cp(down).addScaledVector(r, e * 0.15 * (1 - ahead)).addScaledVector(f, -0.35 * (1 - ahead)).addScaledVector(tf, 0.7 * ahead), dr * 0.85), tr, tf, e, dr, ahead); { const ax = cp(hand).sub(sh).normalize(), o = cp(elb).sub(sh), along = o.dot(ax), n = add(o, ax, -along), R0 = n.length(); n.normalize();
          if (soft && R0 > 0.01) { const w = glob(m.n), q = add(w, ax, -w.dot(ax)); if (q.length() > 0.05) { q.normalize(); const th = Math.atan2(cp(q).cross(n).dot(ax), q.dot(n)), lim = 16 * step; if (Math.abs(th) > lim) { n.copy(q).applyAxisAngle(ax, Math.sign(th) * lim); elb = add(add(sh, ax, along), n, R0); } } }
          const l = loc(n); m.n = V(l.x, l.y, l.z); }
        seg(G[L + 'upper'], elb, sh); seg(G[L + 'fore'], hand, elb); G[L + 'elbow'].position.copy(elb); G[L + 'hand'].position.copy(hand); G[L + 'sh'].position.copy(sh); seg(G[L + 'sleeve'], lerp(sh, elb, 0.62), sh);
        if (e === hs) { const q = pose.q.clone(); if (soft && this.mem.q) q.copy(this.mem.q).rotateTowards(pose.q, 45 * step); this.mem.q = q; setRacket(G.racket, { hand, q }); }
      }
      this.mem.t = t; G.done(); if (this.h) this.h.pose(G, hs, p, t);
    }
    show(on) { this.on = on; const live = this.h && this.h.show(on); this.g.m.visible = on && !live; }
    get bodies() { return this.h && this.h.live ? this.h.bodies : [this.g.m]; }
    ghost(on) { this.g.ghost(on); if (this.h) this.h.ghost(on); }
    remove() { if (this.h) this.h.remove(); const m = this.g.m; m.removeFromParent(); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); m.skeleton.dispose(); }
  }
  const AX = V(1, 0, 0), QX = new T.Quaternion().setFromAxisAngle(AX, PI / 2), QH = new T.Quaternion();

  // The arm and the racket in first person.
  class Hand {
    constructor(scene, skin, color, dark, look) { const B = new Bake(); B.add(new T.CylinderGeometry(0.033, 0.045, 1, 16), skin, { bone: 0 }).add(new T.SphereGeometry(0.043, 16, 12), skin, { bone: 1 }).add(new T.CylinderGeometry(0.041, 0.042, 1, 16), '#f4f4ee', { bone: 2 }); addRacket(B, 3, dark); this.g = new Rig(scene, B, ['arm', 'hand', 'band', 'racket'], racketTex(color, dark), false); this.on = true; if (look && root.Humans) { const h = this.h = new root.Humans.Arm(scene, look); h.swap = () => this.show(this.on); } }
    // free is the free hand, only the living model has it. el is the elbow of the simple arm. The living arm (human.js) also needs the time t, the shoulder far and the elbow side out.
    set(ps, el, t, far, out, free) { const G = this.g; setRacket(G.racket, ps); seg(G.arm, ps.hand, el); G.hand.position.copy(ps.hand); seg(G.band, lerp(ps.hand, el, 0.12), lerp(ps.hand, el, 0.24)); G.done(); if (this.h) this.h.hold({ hand: ps.hand, q: ps.q || turnOf(ps.dir, ps.normal) }, far || el, t || 0, out || V(0, -1, 0), free); }
    show(on) { this.on = on; const live = this.h && this.h.show(on); this.g.m.visible = on && !live; }
    remove() { Figure.prototype.remove.call(this); }
  }
  root.Figures = { Figure, Hand, Bake, swingKeys, phaseOf, turnOf, orient, swingAt, blend, mat, V, ease, cl };
})(self);
