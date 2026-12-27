// A picture of the court with the selected effects. node gfx.js file.png '{"bloom":true}' [club|sea|roof|peaks] [day|night] [pano|back] [width] [height]
// Prints the frame time and the average difference from the frame without effects, 0…255. Address: U, the default is http://127.0.0.1:8140/
const { chromium } = require('playwright'), fs = require('fs');
const [out, set = '{}', place = 'club', time = 'day', eye = 'pano', W = 1280, H = 720] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await (await b.newContext({ viewport: { width: +W, height: +H } })).newPage();
  p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|Failed to load/.test(m.text())) console.log(m.type(), m.text().slice(0, 900)); });
  await p.goto(process.env.U || 'http://127.0.0.1:8140/'); await p.waitForFunction(() => window.__padel && __padel.S && __padel.world && !(__padel.world.warm && __padel.world.warm.busy));
  const r = await p.evaluate(([set, place, night, eye, W, H]) => {
    const A = __padel, w = A.world, G = w.gfx; A.stop(); A.cfg.drill = 'double'; A.cfg.mode = 'pause'; A.setEye(eye); A.setView('play'); A.stop(); A.newRally(7 * 131); A.start(); for (let i = 0; i < 400 && A.S.st !== 'freezeA'; i++) A.step(1 / 120);
    w.setPlace(place, night); w.q = 1; w.size(W, H); const gl = w.r.getContext(), shot = o => { G.use({ textures: false, reflect: false, bloom: false, light: false, grade: false, ...o }); A.draw(1 / 60); const px = new Uint8Array(4); let t = 0; for (let i = 0; i < 4; i++) { const a = performance.now(); w.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i) t += (performance.now() - a) / 3; } const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); w.render(); x.drawImage(w.r.domElement, 0, 0, W, H); return { t, c, d: x.getImageData(0, 0, W, H).data, calls: w.r.info.render.calls, err: gl.getError() }; };
    const base = shot({}), one = shot(set); let s = 0, m = 0; for (let i = 0; i < base.d.length; i++) { const v = Math.abs(base.d[i] - one.d[i]); s += v; if (v > m) m = v; }
    return { text: `without effects ${base.t.toFixed(0)} ms, with effects ${one.t.toFixed(0)} ms, average difference ${(s / base.d.length).toFixed(2)}, largest ${m}, WebGL error ${one.err}`, u: one.c.toDataURL('image/png') };
  }, [JSON.parse(set), place, time === 'night', eye, +W, +H]);
  console.log(r.text); if (out && out !== '-') fs.writeFileSync(out, Buffer.from(r.u.split(',')[1], 'base64')); await b.close();
})();
