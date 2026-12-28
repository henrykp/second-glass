// A living player in motion: a storyboard of the strokes and the numbers that a picture does not show.
// node moves.js folder|- [stroke, …] [pa|me|o1|o2]. Site folder: SITE. Browser program: CHROME. Software WebGL without a graphics card: SOFT=1.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const [dir = '-', only = '', who = 'pa'] = process.argv.slice(2), root = path.resolve(process.env.SITE || path.join(__dirname, '../..')), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, a) => { const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html')); if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { a.writeHead(404); return a.end(); } a.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(a); });
// [side of the stroke (1 is a forehand), ball height, volley, where the player runs from x z, the racket face]
const MOVES = { forehand: [1, 0.85, false, 0.6, 0.2], backhand: [-1, 0.85, false, -0.6, 0.2], low: [1, 0.3, false, 0.5, 0.3], chiquita: [1, 0.85, false, 0.5, 0.2, { open: 0.32, cut: 0.2, shot: 'chiquita' }], lowback: [-1, 0.3, false, -0.5, 0.3], volley: [1, 1.2, true, 0.3, 0.2], backvolley: [-1, 1.2, true, -0.3, 0.2], smash: [1, 2.5, true, 0.2, -1], topspin: [1, 2.35, true, 0.2, -1, { cut: -1, shot: 'topspin' }], run: [1, 0.8, false, 3.5, 1.5], bajada: [1, 1.55, false, 0.4, 1.6, { open: 0.04, cut: 0.45 }], contra: [1, 0.7, false, 0.3, 1.8, { open: 0.75, shot: 'contra', turn: true }], backcontra: [-1, 0.7, false, -0.3, 1.8, { open: 0.75, shot: 'contra', turn: true }], backbajada: [-1, 1.55, false, -0.4, 1.6, { open: 0.04, cut: 0.45 }] };
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); if (dir !== '-') fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, env: { ...process.env, GALLIUM_DRIVER: 'd3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA', LD_LIBRARY_PATH: '/usr/lib/wsl/lib' }, args: process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })).newPage(); let bad = 0; p.on('pageerror', e => { bad++; console.log('ERR', e.message); });
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ contentType: 'text/css', body: '' })); await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction(() => window.__padel && __padel.world, null, { timeout: 60000 });
  await p.evaluate(async () => { const A = __padel, w = A.world; A.stop(); A.setView('play'); A.stop(); A.setEye('back'); A.draw(1 / 60); w.setPlace('club', true); w.q = 1; w.gfx.use(Gfx.LEVELS.high); await w.ready(); w.size(420, 560); });
  for (const [name, m] of Object.entries(MOVES)) {
    if (only && !only.split(',').includes(name)) continue;
    for (const hs of [1, -1]) {
      const r = await p.evaluate(([[s0, y, air, dx, dz, face], hs, shoot, who]) => {
        const A = __padel, w = A.world, f = A.fig[who], hs0 = f.hs, s = s0 * hs, th = 1.6, X = -2, Z = 5, contact = { x: X + s * (y > 1.65 ? 0.2 : 0.72), y, z: Z - 0.45 }, aim = { x: 0.15, z: -1 }, V3 = () => new THREE.Vector3(); f.hs = hs;
        const pos = t => { const T0 = 0.2, u = Math.max(0, Math.min(1, (t - T0) / (th - 0.35 - T0))), k = u * u * (3 - 2 * u), v = u > 0 && u < 1 ? 6 * u * (1 - u) / (th - 0.35 - T0) : 0; return { x: X - dx * hs * (1 - k), z: Z - dz * (1 - k), v: Math.hypot(dx, dz) * v, run: Math.hypot(dx, dz) * k }; };
        const tr = Motion.bake({ t0: -0.5, t1: th + 1.4, hs, pos, look: () => contact, base: { x: 0, z: -1 }, k: 0.55, splits: [0], hits: [{ t: th, s, aim, over: y > 1.65, air }] }), sw = { t: th, contact, aim, s, air, open: 0.18, shot: 'drive', start: th - 1, ...face };
        for (const k in A.fig) A.fig[k].show(k === who); for (const g of w.spots) g.visible = false; if (w.self) w.self = null;
        const H = f.h, D = H.d, B = b => H.bones[D.id[b]].matrixWorld, at = b => V3().copy(D.P[D.id[b]]).applyMatrix4(B(b)), Q = b => H.q[D.id[b]].clone(), own = hs < 0 ? 'L' : 'R', out = { grip: 0, stretch: 0, legs: 0, floor: 9, slide: 0, jump: 0, bend: 0, free: 0, own: 0 }, where = {}; let old = null;
        const worst = (k, v, t) => { if (v > out[k]) { out[k] = v; where[k] = +(t - th).toFixed(2); } };
        for (let q = -0.3; q < th + 1.2; q += 1 / 120) {
          const o = Motion.sample(tr, q); f.update(o, q, sw, contact); const R = f.g.racket, h = V3().set(0, 0.008, 0).applyQuaternion(R.quaternion).add(R.position), palm = V3().copy(D.rest[own].palm).applyQuaternion(H.q[D.id[own + 'hand']]).add(at(own + 'hand')); worst('grip', palm.distanceTo(h), q);
          if (Math.round(q * 120) % 2 === 0) { worst('own', H.depth(own), q); worst('free', H.depth(own === 'L' ? 'R' : 'L'), q); }
          const now = { q: {}, feet: {} }; for (const L of ['L', 'R']) {
            const m = D.rest[L]; worst('stretch', at(L + 'hand').distanceTo(at(L + 'arm')) / (m.l1 + m.l2), q); worst('legs', at(L + 'foot').distanceTo(at(L + 'thigh')) / (m.k1 + m.k2), q); const toe = at(L + 'toe'); if (toe.y - m.ball < out.floor) { out.floor = toe.y - m.ball; where.floor = +(q - th).toFixed(2); }
            now.feet[L] = [toe, f.g[L + 'shoe'].position.clone(), o[(L === 'L' ? 0 : 1) * 5 + 12]]; const F = V3().copy(m.F).applyQuaternion(Q(L + 'hand')), A0 = at(L + 'hand').sub(at(L + 'fore')).normalize(); worst('bend', F.angleTo(A0) * 57.3, q);
            for (const k of ['arm', 'fore', 'hand', 'thigh', 'calf', 'foot']) now.q[L + k] = Q(L + k);
          } for (const k of ['head', 'neck', 'spine2', 'pelvis']) now.q[k] = Q(k);
          if (old) { for (const k in now.q) { const a = old.q[k].angleTo(now.q[k]) * 57.3 * 120; if (a > out.jump) { out.jump = a; where.jump = k + ' ' + (q - th).toFixed(2); } } for (const L of ['L', 'R']) if (now.feet[L][2] < 0.002 && old.feet[L][2] < 0.002) { const a = Math.hypot(now.feet[L][0].x - old.feet[L][0].x, now.feet[L][0].z - old.feet[L][0].z) * 120; worst('slide', a, q); } } old = now;
        }
        const shots = []; if (shoot) for (const [tt, cam] of [[-0.75, 0], [-0.45, 0], [-0.18, 0], [0, 0], [0.12, 0], [0.34, 0], [0, 1], [0.34, 1]]) {
          for (let q = th + tt - 0.3; q <= th + tt + 1e-6; q += 1 / 60) f.update(Motion.sample(tr, q), q, sw, contact); const c = f.g.hips.position, e = cam ? [c.x - hs * 2.1, 1.3, c.z + 1.9] : [c.x + hs * 1.1, 1.35, c.z - 2.9]; w.ball.position.set(contact.x, contact.y, contact.z);
          w.wide = false; w.cam.fov = 46; w.cam.position.set(...e); w.cam.up.set(0, 1, 0); w.cam.lookAt(c.x, y > 2 ? 1.25 : 1, c.z - 0.15); w.cam.updateProjectionMatrix(); w.cam.updateMatrixWorld(true); w.render(); const n = document.createElement('canvas'); n.width = 420; n.height = 560; n.getContext('2d').drawImage(w.r.domElement, 0, 0, 420, 560); shots.push(n);
        }
        f.hs = hs0; let u = ''; if (shoot) { const n = document.createElement('canvas'); n.width = 420 * 4; n.height = 1120; const x = n.getContext('2d'); shots.forEach((s, i) => x.drawImage(s, i % 4 * 420, i > 3 ? 560 : 0)); u = n.toDataURL('image/jpeg', 0.9); } return { out, where, u };
      }, [m, hs, dir !== '-' && hs > 0, who]);
      if (r.u) fs.writeFileSync(path.join(dir, name + '.jpg'), Buffer.from(r.u.split(',')[1], 'base64')); const o = r.out, w = r.where;
      console.log(`${name.padEnd(10)} ${hs < 0 ? 'left-handed ' : 'right-handed'} grip ${(o.grip * 1000).toFixed(1)} mm | inside the racket ${(o.own * 1000).toFixed(0)} and ${(o.free * 1000).toFixed(0)} mm (${w.free}) | arm ${o.stretch.toFixed(2)} (${w.stretch}) | leg ${o.legs.toFixed(2)} (${w.legs}) | floor ${(o.floor * 1000).toFixed(0)} mm (${w.floor}) | slide ${o.slide.toFixed(2)} m/s (${w.slide}) | wrist ${o.bend.toFixed(0)}° (${w.bend}) | jerk ${o.jump.toFixed(0)}°/s (${w.jump})`);
    }
  }
  await b.close(); server.close(); process.exitCode = bad ? 1 : 0;
})();
