/* global window */
// Builds js/land/*.js: plants, distant view, surfaces and furniture around the court.
// node tools/land.mjs source_folder [name, …]. It needs playwright, a graphics card and the packages three@0.160 and meshoptimizer: THREE is the node_modules folder with them. Browser program: CHROME.
// The folder has: gltf/<model>/ (Poly Haven, glTF 1k, with the alpha map of the leaves), pano/<photo>.jpg (Poly Haven, Tonemapped JPG 8k), mats/<material>/ (ambientCG, 1K-JPG), palm/Oasis.jpg (Wikimedia Commons).
/* The browser does not need a tree of millions of triangles: it stands more than ten metres away behind the fence. An orthographic camera takes each one once:
   color without light, coverage, surface tilt and the share of the open sky. In the game it is a plane that turns to the camera, but real lamps and the sun light it. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [src, only = ''] = process.argv.slice(2), out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../js/land'), libs = path.resolve(process.env.THREE || path.join(src, 'node_modules'));
if (!src) { console.error('Give the folder with the sources'); process.exit(1); }

// Plants: [model, alpha file, { part of the material: threshold }, picture height, views: [node, turn in degrees]]
const PLANTS = {
  olive: [[['island_tree_01', 'leaves_alpha.png', 'leaves', [['', 20], ['', 150]]], ['island_tree_02', 'leaves_alpha.png', 'leaves', [['', -60]]]], 576],
  jacaranda: [[['jacaranda_tree', 'leaves_alpha.png', 'leaves', [['', 0], ['', 115]]]], 640],
  fir: [[['fir_sapling_medium', 'twigs_alpha.png', 'twigs', [['_a_', 0], ['_b_', 60], ['_c_', 0], ['_a_', 130]]]], 704],
  bush: [[['othonna_cerarioides', 'Alpha.png', 'leaves', [['_a', 0], ['_b', 80], ['_c', 0]]], ['searsia_lucida', 'Alpha.png', 'leaves|twigs', [['_a_', 0], ['_b_', 70], ['_c_', 0]]]], 448],
  pot: [[['potted_plant_01', 'leaves_alpha.png', 'leaves', [['', 0], ['', 120]]]], 448],
};
// Palms in the photo: the frame [x0, y0, x1, y1] and the row cut where the crown ends. Below it we take only the trunk: it is followed row by row, so the neighbour trunks and bushes do not get into the cutout.
const PALMS = { file: 'palm/Oasis.jpg', px: 1088, list: [[1790, 140, 2310, 1780, 850], [2255, 1160, 2540, 1885, 1440], [1345, 690, 1598, 1800, 1035], [590, 1045, 822, 1760, 1390]] };
// Distant view: top and bottom of the strip in degrees above the horizon; blue: how blue the sky in the photo can be, light: how light.
const PANOS = { sierra: ['kiara_5_noon', 9.5, -2, 26], bay: ['spiaggia_di_mondello', 20, -2.2, 38], valley: ['alps_field', 27, -2.5, 34, 140], skyline: ['homecoming_center_rooftop', 13.5, -4.5, 30] };
const SURFACES = { grit: 'Ground079S', slabs: 'PavingStones136', stone: 'PavingStones128', lawn: 'Grass004', meadow: 'Ground037', plaster: 'PaintedPlaster017', clay: 'RoofingTiles006', slate: 'RoofingTiles003', planks: 'Planks037A', siding: 'WoodSiding008', sand: 'Ground080', thatch: 'ThatchedRoof001A', brick: 'Facade018A', office: 'Facade019A' };
const PROPS = {
  bench: ['modular_street_seating', [['legs_single', 0, 0, 0, 0], ['legs_single', 2.1, 0, 0, 0], ['back_support_r', 0, 0, 0, 0], ['back_support_l', 0, 0, 0, 0], ['suspended_support_01', 0, 0, 0, 0], ['arm_rest_01', 0, 0, 0, 0], ['arm_rest_01', 2.1, 0, 0, 0], ['seat', 0, 0, 0, 0], ['seat_back', 0, 0, 0, 0]], 'timber', 0.4],
  table: ['outdoor_table_chair_set_01', [['table', 0, 0, 0, 0]], 'table', 0.5], chair: ['outdoor_table_chair_set_01', [['chair_01', 0, 0, 0, 0]], 'chair', 0.35],
  boulder: ['namaqualand_boulder_02', [['boulder_02', 0, 0, 0, 0]], 'boulder', 0.02],
};

const page = `<!doctype html><script type="importmap">{"imports":{"three":"/libs/three/build/three.module.js","three/addons/":"/libs/three/examples/jsm/","meshopt":"/libs/meshoptimizer/meshopt_simplifier.module.js"}}</script><script type="module">
import * as T from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { MeshoptSimplifier } from 'meshopt';
const R = new T.WebGLRenderer({ antialias: false }); R.outputColorSpace = T.LinearSRGBColorSpace; const L = new T.TextureLoader(), cv = (w, h) => new OffscreenCanvas(w, h);
const url = async (c, q) => { const b = await c.convertToBlob({ type: 'image/webp', quality: q }), f = new FileReader(); await new Promise(r => { f.onload = r; f.readAsDataURL(b); }); return f.result; };
const put = (w, h, f) => { const c = cv(w, h), x = c.getContext('2d'), d = x.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = f(i); d.data[i * 4] = v[0]; d.data[i * 4 + 1] = v[1]; d.data[i * 4 + 2] = v[2]; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0); return c; };
// The planes of numbers are side by side in a gray picture: this way the webp chroma does not blur them.
const planes = (w, h, list) => put(w * list.length, h, i => { const x = i % (w * list.length), y = (i - x) / (w * list.length), k = Math.floor(x / w), v = list[k][y * w + x % w]; return [v, v, v]; });
const read = async (u, w, h, s) => { const b = await createImageBitmap(await (await fetch(u)).blob()), W = w || b.width, H = h || b.height, c = cv(W, H), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; if (s) x.drawImage(b, ...s, 0, 0, W, H); else x.drawImage(b, 0, 0, W, H); return { w: W, h: H, d: x.getImageData(0, 0, W, H).data }; };
// The color under a transparent spot comes from the nearest leaves, otherwise the edges would have a dark border.
function bleed(w, h, c, a) { const lv = [[w, h, c, a]]; while (lv.at(-1)[0] > 1 || lv.at(-1)[1] > 1) { const [W, H, C, A] = lv.at(-1), w2 = Math.max(1, W >> 1), h2 = Math.max(1, H >> 1), C2 = new Float32Array(w2 * h2 * 3), A2 = new Float32Array(w2 * h2); for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { let s = 0; const o = y * w2 + x; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = Math.min(H - 1, y * 2 + j) * W + Math.min(W - 1, x * 2 + i), k = A[q]; s += k; for (let n = 0; n < 3; n++) C2[o * 3 + n] += C[q * 3 + n] * k; } if (s > 0) for (let n = 0; n < 3; n++) C2[o * 3 + n] /= s; A2[o] = Math.min(1, s); } lv.push([w2, h2, C2, A2]); }
  for (let l = lv.length - 2; l >= 0; l--) { const [W, H, C, A] = lv[l], [w2, h2, C2] = lv[l + 1]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * W + x, k = Math.min(1, A[o] * 1.6), q = Math.min(h2 - 1, y >> 1) * w2 + Math.min(w2 - 1, x >> 1); for (let n = 0; n < 3; n++) C[o * 3 + n] = C[o * 3 + n] * k + C2[q * 3 + n] * (1 - k); } } }

const VERT = 'varying vec2 vU; varying vec3 vN; varying vec4 vS; uniform mat4 sun; void main() { vU = uv; vN = mat3(modelViewMatrix) * normal; vS = sun * modelMatrix * vec4(position, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAG = 'uniform sampler2D map, alpha, shade; uniform float cut, mode; varying vec2 vU; varying vec3 vN; varying vec4 vS; void main() { if (cut > .5 && texture2D(alpha, vU).r < .4) discard; if (mode < .5) gl_FragColor = vec4(texture2D(map, vU).rgb, 1.); else if (mode < 1.5) { vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.); gl_FragColor = vec4(n * .5 + .5, 1.); } else if (mode < 2.5) gl_FragColor = vec4(gl_FragCoord.z, 0., 0., 1.); else { vec3 q = vS.xyz * .5 + .5; gl_FragColor = vec4(step(q.z - .006, texture2D(shade, q.xy).r)); } }';
async function plant([list, H]) {
  const cells = [];
  for (const [name, mask, cutRe, views] of list) {
    const g = (await new GLTFLoader().loadAsync('/src/gltf/' + name + '/' + name + '.gltf')).scene, al = await L.loadAsync('/src/gltf/' + name + '/' + mask); al.flipY = false; al.wrapS = al.wrapT = T.RepeatWrapping; const mats = [];
    g.traverse(o => { if (!o.isMesh) return; const cut = new RegExp(cutRe).test(o.material.name), map = o.material.map; map.colorSpace = T.NoColorSpace; map.anisotropy = 4; const m = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: T.DoubleSide, uniforms: { map: { value: map }, alpha: { value: al }, shade: { value: null }, sun: { value: new T.Matrix4() }, cut: { value: cut ? 1 : 0 }, mode: { value: 0 } } }); mats.push(m); o.material = m; });
    const tops = g.children;
    for (const [node, az] of views) {
      const S = new T.Scene(), G = new T.Group(); for (const o of tops) if (o.name.includes(node)) { const q = o.clone(true); q.position.x = q.position.z = 0; G.add(q); } G.rotation.y = az * Math.PI / 180; S.add(G); S.updateMatrixWorld(true);
      // the frame comes from the vertices themselves: some trees have a crown that is far to the side of the trunk
      const b = new T.Box3(), v = new T.Vector3(); G.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position, st = Math.max(1, Math.floor(p.count / 60000)); for (let i = 0; i < p.count; i += st) b.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); }); b.expandByScalar(0.01 * (b.max.y - b.min.y)); b.min.y = Math.max(b.min.y, 0);
      const X = b.max.x - b.min.x, Y = b.max.y - b.min.y, w = Math.round(H * X / Y), h = H, K = 3, cam = new T.OrthographicCamera(b.min.x, b.max.x, b.max.y, b.min.y, 0.1, 200); cam.position.set(0, 0, 100); cam.updateMatrixWorld();
      const rt = new T.WebGLRenderTarget(w * K, h * K, { magFilter: T.NearestFilter, minFilter: T.NearestFilter }), mode = m => mats.forEach(q => { q.uniforms.mode.value = m; }), shot = m => { mode(m); R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(S, cam); const a = new Uint8Array(w * K * h * K * 4); R.readRenderTargetPixels(rt, 0, 0, w * K, h * K, a); return a; };
      const col = shot(0), nor = shot(1), open = new Float32Array(w * K * h * K), r = b.getSize(v).length() / 2 * 1.02, mid = b.getCenter(new T.Vector3()), sh = new T.WebGLRenderTarget(2048, 2048, { type: T.FloatType, format: T.RedFormat, magFilter: T.NearestFilter, minFilter: T.NearestFilter }), N = 36;
      for (let i = 0; i < N; i++) { const y = 0.05 + 0.95 * (i + 0.5) / N, a = i * 2.39996, q = Math.sqrt(1 - y * y), lc = new T.OrthographicCamera(-r, r, r, -r, 0, 2 * r); lc.position.set(q * Math.cos(a), y, q * Math.sin(a)).multiplyScalar(r).add(mid); lc.lookAt(mid); lc.updateMatrixWorld(); mode(2); mats.forEach(m => { m.uniforms.shade.value = null; }); R.setRenderTarget(sh); R.setClearColor('#fff', 1); R.clear(); R.render(S, lc); mats.forEach(m => { m.uniforms.shade.value = sh.texture; m.uniforms.sun.value.multiplyMatrices(lc.projectionMatrix, lc.matrixWorldInverse); }); const s = shot(3); for (let j = 0; j < open.length; j++) open[j] += s[j * 4] / 255 / N; }
      const C = new Float32Array(w * h * 3), A = new Float32Array(w * h), P = [0, 0, 0].map(() => new Float32Array(w * h));
      for (let y = 0; y < h * K; y++) for (let x = 0; x < w * K; x++) { const q = (y * w * K + x), o = (h - 1 - Math.floor(y / K)) * w + Math.floor(x / K); if (!col[q * 4 + 3]) continue; A[o]++; for (let n = 0; n < 3; n++) C[o * 3 + n] += col[q * 4 + n]; P[0][o] += nor[q * 4]; P[1][o] += nor[q * 4 + 1]; P[2][o] += open[q] * 255; }
      for (let o = 0; o < A.length; o++) if (A[o]) { for (let n = 0; n < 3; n++) C[o * 3 + n] /= A[o]; for (const p of P) p[o] /= A[o]; A[o] /= K * K; } else { P[0][o] = P[1][o] = 128; P[2][o] = 160; }
      cells.push({ w, h, C, A, P, W: X, H: Y, cx: -b.min.x / X }); rt.dispose(); sh.dispose();
    }
    g.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  }
  return sheet(cells);
}
// Cells in one row. meta: fractions of the sheet width, sizes in metres, where the trunk is.
async function sheet(cells) {
  const pad = 6, h = Math.max(...cells.map(c => c.h)), w = cells.reduce((s, c) => s + c.w + pad * 2, 0), C = new Float32Array(w * h * 3), A = new Float32Array(w * h), P = [128, 128, 160].map(v => new Float32Array(w * h).fill(v)), meta = []; let at = 0;
  for (const c of cells) { at += pad; for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const o = (y + h - c.h) * w + at + x, q = y * c.w + x; A[o] = c.A[q]; for (let n = 0; n < 3; n++) C[o * 3 + n] = c.C[q * 3 + n]; P.forEach((p, i) => { p[o] = c.P[i][q]; }); } meta.push([at / w, (at + c.w) / w, c.h / h, c.W, c.H, c.cx].map(v => +v.toFixed(4))); at += c.w + pad; }
  bleed(w, h, C, A); return { w, h, meta, color: await url(put(w, h, i => [C[i * 3], C[i * 3 + 1], C[i * 3 + 2]]), 0.64), data: await url(planes(w, h, [A.map(v => v * 255), P[0], P[1], P[2]]), 0.55) };
}
async function palms(o) {
  const cells = [];
  for (const [x0, y0, x1, y1, cut] of o.list) {
    const k = Math.min(1, o.px / (y1 - y0)), w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k), p = await read('/src/' + o.file, w, h, [x0, y0, x1 - x0, y1 - y0]), C = new Float32Array(w * h * 3), A = new Float32Array(w * h), P = [0, 0, 0].map(() => new Float32Array(w * h)); let run = null, last = null;
    for (let y = 0; y < h; y++) {
      const sky = [0, 0, 0]; let n = 0; for (const x of [1, 2, 3, 4, w - 5, w - 4, w - 3, w - 2]) { const q = (y * w + x) * 4; if (p.d[q + 2] > p.d[q] + 12 && p.d[q + 2] > 110) { n++; for (let i = 0; i < 3; i++) sky[i] += p.d[q + i]; } } if (n) { for (let i = 0; i < 3; i++) sky[i] /= n; if (!last || Math.hypot(sky[0] - last[0], sky[1] - last[1], sky[2] - last[2]) < 9) last = last ? last.map((v, i) => v * 0.8 + sky[i] * 0.2) : sky; } const s = last;
      for (let x = 0; x < w; x++) { const q = y * w + x, d = [0, 1, 2].map(i => p.d[q * 4 + i]), far = Math.hypot(d[0] - s[0], d[1] - s[1], d[2] - s[2]); let e = Math.min(1, Math.max(0, (far - 22) / 40)); if (e > 0 && e < 0.3 && (x < 4 || x > w - 5)) e = 0; A[q] = e; for (let i = 0; i < 3; i++) C[q * 3 + i] = e > 0.05 ? Math.min(255, Math.max(0, (d[i] - s[i] * (1 - e)) / e)) : 0; }
      if (y0 + y / k > cut) { const at = x => A[y * w + x] > 0.5; if (!run) { let best = [0, 0], x = 0; while (x < w) { if (!at(x)) { x++; continue; } const q = x; while (x < w && at(x)) x++; if (x - q > best[1] - best[0]) best = [q, x]; } run = best; } else { const m = Math.round((run[0] + run[1]) / 2); let a = m, b = m; while (a > run[0] - 2 && at(a - 1)) a--; while (b < run[1] + 2 && at(b)) b++; if (b - a > 4) run = [run[0] * 0.7 + a * 0.3, run[1] * 0.7 + b * 0.3]; } for (let x = 0; x < w; x++) if (x < run[0] - 2 || x > run[1] + 1) A[y * w + x] = 0; }
    }
    // the crown is a sphere, the trunk is a cylinder: the surface tilt is restored from the shape
    const crown = (cut - y0) * k; for (let y = 0; y < h; y++) { let lo = w, hi = 0; for (let x = 0; x < w; x++) if (A[y * w + x] > 0.5) { lo = Math.min(lo, x); hi = Math.max(hi, x); } for (let x = 0; x < w; x++) { const q = y * w + x, u = hi > lo ? Math.max(-1, Math.min(1, (x - lo) / (hi - lo) * 2 - 1)) : 0, v = y < crown * 0.7 ? 1 - y / (crown * 0.7) * 1.5 : 0; P[0][q] = 128 + 110 * u; P[1][q] = 128 + 90 * v; P[2][q] = y < crown ? 255 * (0.95 - 0.55 * Math.min(1, Math.max(0, y / crown - 0.25) * 1.3)) : 190; } }
    let sx = 0, sn = 0; for (let y = h - 30; y < h - 5; y++) for (let x = 0; x < w; x++) if (A[y * w + x] > 0.5) { sx += x; sn++; } cells.push({ w, h, C, A, P, W: (x1 - x0) / (y1 - y0), H: 1, cx: sx / sn / w });
  }
  return sheet(cells);
}
async function pano([name, top, bot, blue, light = 0]) {
  const W = 8192, D = 4096 / 180, y0 = Math.round((90 - top) * D), h = Math.round((top - bot) * D), p = await read('/src/pano/' + name + '.jpg', W, h, [0, y0, W, h]), d = p.d, sky = new Uint8Array(W * h), stack = [], hor = Math.round(top * D);
  const L1 = q => [d[q * 4], d[q * 4 + 1], d[q * 4 + 2]], near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 15; for (let x = 0; x < W; x++) if (d[x * 4 + 2] - d[x * 4] > blue * 0.5) { sky[x] = 1; stack.push(x); }
  while (stack.length) { const q = stack.pop(), x = q % W, y = (q - x) / W, c = L1(q); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = (x + i + W) % W, Y = y + j; if (Y < 0 || Y >= hor) continue; const o = Y * W + X; if (sky[o]) continue; const e = L1(o); if (e[2] - e[0] > blue * 0.3 && e[1] > light && near(c, e)) { sky[o] = 1; stack.push(o); } } }
  for (let q = 0; q < W * (hor - 6); q++) { const e = L1(q); if (e[2] - e[0] > blue * 2.2 && e[2] > 120 && e[1] > light) sky[q] = 1; }
  // clouds and scraps that are not connected to the ground are also sky
  { const land = new Uint8Array(W * h); for (let x = 0; x < W; x++) { const q = (h - 1) * W + x; land[q] = 1; stack.push(q); } while (stack.length) { const q = stack.pop(), x = q % W, y = (q - x) / W; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const Y = y + j, o = Y * W + (x + i + W) % W; if (Y < 0 || Y >= h || land[o] || sky[o]) continue; land[o] = 1; stack.push(o); } } for (let q = 0; q < land.length; q++) if (!land[q]) sky[q] = 1; }
  const C = new Float32Array(W * h * 3), A = new Float32Array(W * h); for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { const q = y * W + x; let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const Y = Math.min(h - 1, Math.max(0, y + j)); s += sky[Y * W + (x + i + W) % W]; } A[q] = s >= 8 ? 0 : s >= 4 ? 0.5 * (1 - (s - 4) / 4) : 1; for (let n = 0; n < 3; n++) C[q * 3 + n] = d[q * 4 + n]; }
  const solid = A.map(v => v > 0.99 ? 1 : 0); bleed(W, h, C, solid); const half = W / 2, at = i => { const x = i % half, y = (i - x) / half; return y < h ? y * W + x : (y - h) * W + x + half; };
  return { w: half, h: h * 2, top, bot, color: await url(put(half, h * 2, i => { const q = at(i) * 3; return [C[q], C[q + 1], C[q + 2]]; }), 0.74), data: await url(put(half, h * 2, i => { const v = A[at(i)] * 255; return [v, v, v]; }), 0.6) };
}
async function surface(id) {
  const f = k => '/src/mats/' + id + '/' + id + '_1K-JPG_' + k + '.jpg', has = async k => (await fetch(f(k), { method: 'HEAD' })).ok, b = await createImageBitmap(await (await fetch(f('Color'))).blob()), k = b.height / b.width, w = 1024, h = Math.round(1024 * k), c = await read(f('Color'), w, h), ao = await has('AmbientOcclusion') ? await read(f('AmbientOcclusion'), w, h) : null, s = 512, sh = Math.round(512 * k), n = await read(f('NormalGL'), s, sh), r = await read(f('Roughness'), s, sh), em = await has('Emission');
  const mean = [0, 0, 0]; for (let i = 0; i < w * h; i++) for (let j = 0; j < 3; j++) mean[j] += c.d[i * 4 + j] / w / h;
  return { w, h, mean: mean.map(Math.round), color: await url(put(w, h, i => { const q = ao ? 0.35 + 0.65 * ao.d[i * 4] / 255 : 1; return [c.d[i * 4] * q, c.d[i * 4 + 1] * q, c.d[i * 4 + 2] * q]; }), 0.56), data: await url(planes(s, sh, [0, 1].map(j => Float32Array.from({ length: s * sh }, (_, i) => n.d[i * 4 + j])).concat([Float32Array.from({ length: s * sh }, (_, i) => r.d[i * 4])])), 0.5), glow: em ? await (async () => { const e = await read(f('Emission'), 512, sh); return url(put(512, sh, i => [e.d[i * 4], e.d[i * 4 + 1], e.d[i * 4 + 2]]), 0.7); })() : undefined };
}
async function prop([name, parts, mat, keep]) {
  const g = (await new GLTFLoader().loadAsync('/src/gltf/' + name + '/' + name + '.gltf')).scene, P = [], N = [], U = [], I = [], M = []; let pic = null, nrm = null; g.updateMatrixWorld(true);
  for (const [part, dx, dy, dz] of parts) g.traverse(o => { if (!o.isMesh || o.name !== part && !o.name.endsWith('_' + part)) return; const q = o.geometry, base = P.length / 3, v = new T.Vector3(), nm = new T.Matrix3().getNormalMatrix(o.matrixWorld), mine = o.material.name.includes(mat); if (mine) { pic = o.material.map.image; nrm = o.material.normalMap.image; }
    for (let i = 0; i < q.attributes.position.count; i++) { v.fromBufferAttribute(q.attributes.position, i).applyMatrix4(o.matrixWorld); P.push(v.x + dx, v.y + dy, v.z + dz); v.fromBufferAttribute(q.attributes.normal, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(q.attributes.uv.getX(i), q.attributes.uv.getY(i)); M.push(mine ? 1 : 0); } for (const i of q.index.array) I.push(i + base); });
  let ix = Uint32Array.from(I); if (keep < 1) { await MeshoptSimplifier.ready; ix = MeshoptSimplifier.simplify(ix, Float32Array.from(P), 3, Math.round(ix.length * keep / 3) * 3, 0.05)[0]; }
  const map = new Map(), list = []; ix = ix.map(i => { if (!map.has(i)) { map.set(i, list.length); list.push(i); } return map.get(i); });
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of list) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); } const uv0 = [1e9, 1e9], uv1 = [-1e9, -1e9]; for (const i of list) for (let k = 0; k < 2; k++) { uv0[k] = Math.min(uv0[k], U[i * 2 + k]); uv1[k] = Math.max(uv1[k], U[i * 2 + k]); }
  const buf = new Int16Array(list.length * 9); list.forEach((i, j) => { for (let k = 0; k < 3; k++) { buf[j * 9 + k] = Math.round((P[i * 3 + k] - lo[k]) / (hi[k] - lo[k]) * 65535 - 32768); buf[j * 9 + 3 + k] = Math.round(N[i * 3 + k] * 32767); } for (let k = 0; k < 2; k++) buf[j * 9 + 6 + k] = Math.round((U[i * 2 + k] - uv0[k]) / (uv1[k] - uv0[k]) * 65535 - 32768); buf[j * 9 + 8] = M[i]; });
  const b64 = a => { const u = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, img = i => { const c = cv(512, 512), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 512, 512); return c; };
  const n = img(nrm).getContext('2d').getImageData(0, 0, 512, 512).data; return { tri: ix.length / 3, lo, hi, uv: [...uv0, ...uv1], verts: b64(buf), index: b64(Uint16Array.from(ix)), color: await url(img(pic), 0.75), data: await url(planes(512, 512, [0, 1].map(k => Float32Array.from({ length: 262144 }, (_, i) => n[i * 4 + k])).concat([new Float32Array(262144).fill(170)])), 0.6) };
}
window.make = { plant, palms, pano, surface, prop }; window.ready = true;
</script>`;

const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.gltf': 'model/gltf+json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = http.createServer((q, a) => {
  const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { a.writeHead(200, { 'content-type': 'text/html' }); return a.end(page); }
  const [base, rest] = u.startsWith('/src/') ? [path.resolve(src), u.slice(5)] : [libs, u.slice(6)], f = path.join(base, path.normalize(rest)); if (!f.startsWith(base + path.sep) || !fs.existsSync(f)) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); if (q.method === 'HEAD') a.end(); else fs.createReadStream(f).pipe(a);
});
await new Promise(r => server.listen(0, '127.0.0.1', r)); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, env: { ...process.env, GALLIUM_DRIVER: 'd3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA', LD_LIBRARY_PATH: '/usr/lib/wsl/lib' }, args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); }); await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
const jobs = [...Object.entries(PLANTS).map(([n, v]) => [n, 'plant', v]), ['palm', 'palms', PALMS], ...Object.entries(PANOS).map(([n, v]) => [n, 'pano', v]), ...Object.entries(SURFACES).map(([n, v]) => [n, 'surface', v]), ...Object.entries(PROPS).map(([n, v]) => [n, 'prop', v])];
for (const [name, how, v] of jobs) {
  if (only && !only.split(',').includes(name)) continue; const t = Date.now();
  try { const r = await p.evaluate(([h, x]) => window.make[h](x), [how, v]), text = `/* Built by tools/land.mjs, do not edit by hand. */\n(self.LAND = self.LAND || {}).${name} = ${JSON.stringify(r)};\n`; fs.writeFileSync(path.join(out, name + '.js'), text); console.log(name, Math.round(text.length / 1024) + ' KB', r.w ? `${r.w}×${r.h}` : `${r.tri} triangles`, ((Date.now() - t) / 1000).toFixed(1) + ' s'); } catch (e) { console.log('FAILED', name, e.message.slice(0, 500)); process.exitCode = 1; }
}
await b.close(); server.close();
