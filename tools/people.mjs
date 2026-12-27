// Builds js/people/*.js from Microsoft Rocketbox people (MIT license). node tools/people.mjs model_folder three_folder [name, …]
// The first folder has one folder per model (Sports_Male_04 and so on): an .fbx file and .tga pictures. The second one has three@0.160 (npm i three@0.160). Browser program: CHROME.
// The mesh is stored in integers. The pictures are on one sheet: the body on the left, the head at the top right, the hair strands at the bottom right.
/* global OffscreenCanvas, ImageData */
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), [all, three, only = ''] = process.argv.slice(2), lib = path.join(three, 'node_modules/three');
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) }; const warn = console.warn; console.warn = () => {};
const T = await import(pathToFileURL(path.join(lib, 'build/three.module.js'))), { FBXLoader } = await import(pathToFileURL(path.join(lib, 'examples/jsm/loaders/FBXLoader.js')));
const W = 3072, H = 2048;
/* People. size: share of the sharpness: the opponents are always further than the net, half is enough for them.
   Areas on the body sheet: [left, top, right, bottom], the right half is a mirror. plain: we paint the clothes again: stripes, numbers and logos go away, the folds come from the relief. */
const KIT = { plain: true, shorts: [[0, 0, 0.29, 0.207]], socks: [[0, 0.3, 0.26, 0.58]], text: [0.42, 0.58, 0.58, 0.69] };
const MEN = {
  m04: { id: 'Sports_Male_04', tex: 'm026', size: 1 },
  m02: { id: 'Sports_Male_02', tex: 'm301', size: 1, ...KIT, shirt: [[0.325, 0.05, 0.675, 0.845], [0.255, 0.295, 0.34, 0.63]] },
  m03: { id: 'Sports_Male_03', tex: 'm300', size: 0.5, ...KIT, shirt: [[0.325, 0.01, 0.675, 0.86], [0.39, 0.86, 0.61, 0.915], [0.255, 0.295, 0.34, 0.63]] },
  a01: { id: 'Male_Adult_01', tex: 'm002', size: 0.5, shorts: [[0, 0, 0.31, 0.252]], socks: [], shirt: [[0.32, 0.015, 0.68, 0.87], [0, 0.43, 0.31, 0.62], [0.3, 0.33, 0.345, 0.56]] },
};
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), page = await b.newPage(); fs.mkdirSync(new URL('../js/people/', import.meta.url), { recursive: true });
for (const [name, man] of Object.entries(MEN)) if (!only || only.split(',').includes(name)) await make(name, man);
await b.close();

async function make(NAME, man) {
const ID = man.id, TEX = man.tex, dir = path.join(all, ID); console.warn = () => {};

/* ---------- Mesh ---------- */
const file = fs.readFileSync(path.join(dir, ID + '.fbx')), scene = new FBXLoader().parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), ''); console.warn = warn; scene.updateMatrixWorld(true);
let mesh = null; scene.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
// Bones: each side has its own. The small face bones give their vertices to the head.
const side = s => [['clav', 'Clavicle'], ['arm', 'UpperArm'], ['fore', 'Forearm'], ['hand', 'Hand'], ['thigh', 'Thigh'], ['calf', 'Calf'], ['foot', 'Foot'], ['toe', 'Toe0'], ...[0, 1, 2, 3, 4].flatMap(f => [['f' + f + '0', 'Finger' + f], ['f' + f + '1', 'Finger' + f + '1'], ['f' + f + '2', 'Finger' + f + '2']])].map(([n, b]) => [s + n, `Bip01_${s}_${b}`]);
const BONES = [['pelvis', 'Bip01_Pelvis'], ['spine', 'Bip01_Spine'], ['spine1', 'Bip01_Spine1'], ['spine2', 'Bip01_Spine2'], ['neck', 'Bip01_Neck'], ['head', 'Bip01_Head'], ['Leye', 'Bip01_LEye'], ['Reye', 'Bip01_REye'], ...side('L'), ...side('R')], at = new Map(BONES.map(([, b], i) => [b, i]));
const skel = mesh.skeleton.bones, to = skel.map(b => { let q = b; while (q && !at.has(q.name)) q = q.parent; return q ? at.get(q.name) : 0; }), P = new T.Vector3(), N = new T.Vector3();
const pos = BONES.map(([, b]) => { const o = skel.find(x => x.name === b) || scene.getObjectByName(b); o.getWorldPosition(P); return P.toArray().map(v => +(v / 100).toFixed(5)); });
const G = mesh.geometry, A = G.attributes, seen = new Map(), V = [], I = [], M = new T.Matrix4(), M3 = new T.Matrix3(), mat = new Uint8Array(A.position.count); for (const g of G.groups) mat.fill(g.materialIndex, g.start, g.start + g.count);
const part = [].concat(mesh.material).map(m => /head/.test(m.name) ? 1 : /opacity/.test(m.name) ? 2 : 0);
for (let i = 0; i < A.position.count; i++) {
  P.fromBufferAttribute(A.position, i); mesh.applyBoneTransform(i, P); P.applyMatrix4(mesh.matrixWorld).multiplyScalar(0.01);
  M.multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse); M3.getNormalMatrix(mesh.matrixWorld); N.fromBufferAttribute(A.normal, i).applyMatrix3(M3).normalize();
  const w = new Map(); for (let k = 0; k < 4; k++) { const v = A.skinWeight.getComponent(i, k); if (v > 0) { const b = to[A.skinIndex.getComponent(i, k)]; w.set(b, (w.get(b) || 0) + v); } }
  const L = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = L.reduce((a, b) => a + b[1], 0), q = L.map(l => Math.round(l[1] / sum * 255)); q[0] += 255 - q.reduce((a, b) => a + b, 0); while (L.length < 4) { L.push([0, 0]); q.push(0); }
  let u = A.uv.getX(i), v = A.uv.getY(i); if (u < -0.001 || u > 1.001 || v < -0.001 || v > 1.001) { if (part[mat[i]] !== 2) throw new Error(`the mapping is outside the sheet: ${u} ${v}`); u -= Math.floor(u); v -= Math.floor(v); }
  if (part[mat[i]]) { u = 2 / 3 + u / 3; v = v / 2 + (part[mat[i]] === 1 ? 0.5 : 0); } else u *= 2 / 3;
  const rec = [P.x, P.y, P.z, N.x, N.y, N.z, u, v, ...L.map(l => l[0]), ...q], key = rec.map((x, k) => k < 3 ? Math.round(x * 1e4) : k < 8 ? Math.round(x * 4000) : x).join(); let j = seen.get(key); if (j === undefined) { j = V.length; seen.set(key, j); V.push(rec); } I.push(j);
}
const lo = [0, 1, 2].map(k => Math.min(...V.map(r => r[k]))), hi = [0, 1, 2].map(k => Math.max(...V.map(r => r[k]))), n = V.length, buf = Buffer.concat([
  Uint16Array.from(V.flatMap(r => [0, 1, 2].map(k => Math.round((r[k] - lo[k]) / (hi[k] - lo[k]) * 65535)))), Uint16Array.from(V.flatMap(r => [r[6], r[7]].map(x => Math.round(Math.max(0, Math.min(1, x)) * 65535)))), Uint16Array.from(I),
  Int8Array.from(V.flatMap(r => [...[3, 4, 5].map(k => Math.round(r[k] * 127)), 0])), Uint8Array.from(V.flatMap(r => r.slice(8, 12))), Uint8Array.from(V.flatMap(r => r.slice(12, 16)))].map(a => Buffer.from(a.buffer)));

/* ---------- Pictures ---------- */
const tga = f => { const b = fs.readFileSync(path.join(dir, `${TEX}_${f}.tga`)), w = b.readUInt16LE(12), h = b.readUInt16LE(14), k = b[16] / 8, up = !(b[17] & 32), at0 = 18 + b[0], o = Buffer.alloc(w * h * 4); if (b[2] !== 2) throw new Error('compressed tga'); const A = k === 4 ? new Uint8Array(w * h) : null; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = at0 + ((up ? h - 1 - y : y) * w + x) * k, j = (y * w + x) * 4; o[j] = b[i + 2]; o[j + 1] = b[i + 1]; o[j + 2] = b[i]; o[j + 3] = 255; if (A) A[y * w + x] = b[i + 3]; } return { w, h, o, a: A }; };
const lin = c => { c /= 255; return c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, srgb = c => Math.round(255 * (c < 0.0031308 ? c * 12.92 : 1.055 * Math.min(1, c) ** (1 / 2.4) - 0.055)), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/* Shading of the folds from the relief: lighter on a ridge, darker in a hollow. */
const folds = t => {
  const { w, h, o } = t, blur = (a, r) => { for (const [n, m, sx, sy] of [[h, w, 1, w], [w, h, w, 1]]) { const c = new Float32Array(m); for (let i = 0; i < n; i++) { let s = 0; for (let k = -r; k <= r; k++) s += a[i * sy + clamp(k, 0, m - 1) * sx]; for (let k = 0; k < m; k++) { c[k] = s / (2 * r + 1); s += a[i * sy + Math.min(m - 1, k + r + 1) * sx] - a[i * sy + Math.max(0, k - r) * sx]; } for (let k = 0; k < m; k++) a[i * sy + k * sx] = c[k]; } } return a; }, S = new Float32Array(w * h).fill(1);
  for (const [r, k] of [[3, 1.1], [12, 2.6]]) { const X = new Float32Array(w * h), Y = new Float32Array(w * h); for (let i = 0; i < w * h; i++) { X[i] = o[i * 4] / 127.5 - 1; Y[i] = o[i * 4 + 1] / 127.5 - 1; } blur(X, r); blur(Y, r); for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) { const i = y * w + x; S[i] += k * 0.5 * (X[i + r] - X[i - r] + Y[i - r * w] - Y[i + r * w]); } }
  for (let i = 0; i < S.length; i++) S[i] = clamp(S[i], 0.62, 1.15); return S;
};
/* Clothes. The fabric becomes gray (0.6 is an even color), and the game paints it in the team colors.
   The mask: red is the shirt, blue is the shorts, green is the roughness: skin shines a little, fabric is matt. On the head sheet red is the hair, for the strands it is the opacity. */
const dress = (c, s, n, head) => {
  const o = Buffer.alloc(c.o.length), S = !head && man.plain ? folds(n) : null, inside = (L, x, y) => { const q = Math.min(x, 1 - x); return L.some(r => (x >= r[0] && x <= r[2] || q >= r[0] && q <= r[2]) && y >= r[1] && y <= r[3]); }, lum = i => 0.2126 * lin(c.o[i * 4]) + 0.7152 * lin(c.o[i * 4 + 1]) + 0.0722 * lin(c.o[i * 4 + 2]), kind = new Uint8Array(c.w * c.h);
  if (!head) for (let i = 0; i < kind.length; i++) {
    const x = i % c.w / c.w, y = Math.floor(i / c.w) / c.h, r = c.o[i * 4], g = c.o[i * 4 + 1], b = c.o[i * 4 + 2];
    if (!man.shirt) kind[i] = x > 0.32 && x < 0.68 && y > 0.04 && y < 0.85 && b > r * 1.25 && b > 24 ? 1 : y < 0.192 && (x < 0.31 || x > 0.69) && Math.max(r, g, b) - Math.min(r, g, b) < 26 ? 2 : 0;
    else { const skin = r > 100 && r > b * 1.22 && g > r * 0.5; kind[i] = inside(man.shorts, x, y) ? 2 : inside(man.shirt, x, y) && !(skin && !inside(man.shirt.slice(0, 1), x, y)) ? 1 : inside(man.socks, x, y) && !skin ? 3 : 0; }
  }
  const mid = k => { const L = []; for (let i = 0; i < kind.length; i += 97) if (kind[i] === k) L.push(lum(i)); L.sort((a, b) => a - b); return L[L.length >> 1] || 1; }, m1 = mid(1), m2 = mid(2);
  for (let i = 0; i < c.w * c.h; i++) {
    const x = i % c.w / c.w, y = Math.floor(i / c.w) / c.h, r = c.o[i * 4], g = c.o[i * 4 + 1], b = c.o[i * 4 + 2], K = kind[i], l = lum(i), skin = !K && r > b * 1.18 && r > 60, k = s.o[i * 4] / 255; let q = 0;
    if (K && man.plain) { const T = man.text, trim = r > 90 && r > g * 1.7 && !(x > T[0] && x < T[2] && y > T[1] && y < T[3]); q = S[i] * (trim && K < 3 ? 0.4 : 1) * (K === 3 ? 1.25 : 1); }
    else if (K === 1) q = man.shirt ? clamp(Math.sqrt(l / m1), 0.5, 1.15) : Math.min(1.2, (l / 0.068) ** 0.42); else if (K === 2) q = man.shirt ? clamp(l / m2, 0.35, 1.3) : Math.min(1.25, l / 0.62);
    if (K) c.o[i * 4] = c.o[i * 4 + 1] = c.o[i * 4 + 2] = srgb(0.6 * q);
    o[i * 4] = K === 1 ? 255 : head && !skin && y < 0.74 ? Math.round(255 * clamp((120 - Math.max(r, g, b)) / 50, 0, 1)) : 0; o[i * 4 + 1] = Math.round(255 * (K ? 0.86 : head && !skin ? 0.7 - k : skin ? 0.6 - k * 0.9 : 0.72)); o[i * 4 + 2] = K === 2 ? 255 : 0; o[i * 4 + 3] = 255;
  }
  return { w: c.w, h: c.h, o };
};
const color = [tga('body_color'), tga('head_color')], normal = [tga('body_normal'), tga('head_normal')], spec = [tga('body_specular'), tga('head_specular')], maps = {}, masks = [dress(color[0], spec[0], normal[0]), dress(color[1], spec[1], normal[1], true)];
if (part.includes(2)) { const h = tga('opacity_color'), a = Buffer.alloc(h.w * h.h * 4); for (let i = 0; i < h.w * h.h; i++) { a[i * 4] = h.a[i]; a[i * 4 + 1] = 170; a[i * 4 + 3] = 255; } color.push(h); normal.push(null); masks.push({ w: h.w, h: h.h, o: a }); }
for (const [name, pair, k, q, bg] of [['color', color, man.size, 0.86, '#000'], ['normal', normal, man.size < 1 ? 1 / 3 : 0.5, 0.9, '#8080ff'], ['mask', masks, man.size < 1 ? 1 / 3 : 0.5, 0.86, '#00b800']]) {
  maps[name] = 'data:image/webp;base64,' + await page.evaluate(async ([list, W, H, q, bg]) => {
    const c = new OffscreenCanvas(W, H), x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high';
    for (const [i, t] of list.entries()) { if (!t) continue; const s = atob(t.o), u = new Uint8ClampedArray(s.length); for (let j = 0; j < u.length; j++) u[j] = s.charCodeAt(j); const e = new OffscreenCanvas(t.w, t.h); e.getContext('2d').putImageData(new ImageData(u, t.w, t.h), 0, 0); if (i) x.drawImage(e, W * 2 / 3, i > 1 ? H / 2 : 0, W / 3, H / 2); else x.drawImage(e, 0, 0, W * 2 / 3, H); }
    const f = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer()); let r = ''; for (let i = 0; i < f.length; i += 32768) r += String.fromCharCode(...f.subarray(i, i + 32768)); return btoa(r);
  }, [pair.map(t => t && ({ w: t.w, h: t.h, o: t.o.toString('base64') })), Math.round(W * k), Math.round(H * k), q, bg]);
  if (process.env.PEEK) fs.writeFileSync(path.join(process.env.PEEK, `${NAME}-${name}.webp`), Buffer.from(maps[name].split(',')[1], 'base64')); console.log(NAME, name, Math.round(maps[name].length / 1024), 'KB');
}
const data = { id: ID, hair: part.includes(2), bones: BONES.map(x => x[0]), at: pos, n, tri: I.length / 3, lo, hi, geo: buf.toString('base64'), maps }; console.log('vertices', n, 'triangles', data.tri, 'mesh', Math.round(data.geo.length / 1024), 'KB');
fs.writeFileSync(new URL(`../js/people/${NAME}.js`, import.meta.url), `/* ${ID}. Generated file: node tools/people.mjs. Microsoft Rocketbox, MIT license, refer to THIRD_PARTY_NOTICES.md. Copyright (c) 2020 Microsoft */\n(self.PEOPLE = self.PEOPLE || {}).${NAME} = ${JSON.stringify(data)};\n`);
}
