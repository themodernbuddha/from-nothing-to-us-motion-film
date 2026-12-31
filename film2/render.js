// Usage: node render.js [--frames A-B[:step] | --list f1,f2 | --at "3@0.5,3@2.1"] [--scale 1] [--out dir]
//                       [--fmt jpg|png] [--q 0.95] [--nocap 1] [--v 1 for the vertical 9:16 cut]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? a.concat([[v.slice(2), arr[i + 1]]]) : a), []));
const root = __dirname, out = path.resolve(args.out || 'out'); fs.mkdirSync(out, { recursive: true });
const scale = parseFloat(args.scale || '1'), fmt = args.fmt || 'jpg', q = parseFloat(args.q || '0.95');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf' };
const srv = http.createServer((req, res) => { const p = path.join(root, decodeURIComponent(req.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(d); } }); });
srv.listen(0, async () => {
  try {
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=8192'] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1920 } });
    page.on('console', (m) => { if (['error', 'log'].includes(m.type()) && !/404/.test(m.text())) console.log('[page]', m.text()); });
    page.on('pageerror', (e) => console.log('[pageerror]', e.message));
    await page.goto(`http://127.0.0.1:${srv.address().port}/index.html${args.v ? '?v=1' : ''}`);
    await page.waitForFunction(() => window.FONTS_READY === true, null, { timeout: 60000 });
    await page.evaluate((s) => FILM.init(s), scale);
    let frames = [];
    if (args.list) frames = args.list.split(',').map(Number);
    else if (args.at) frames = await page.evaluate((at) => at.split(',').map((x) => { const [s, t] = x.split('@'); return FILM.CUES.scenes[+s - 1].start + Math.round(+t * FILM.FPS); }), args.at);
    else { const [r, st] = (args.frames || '0-2159').split(':'); const [a, b] = r.split('-').map(Number); for (let f = a; f <= (b ?? a); f += +(st || 1)) frames.push(f); }
    const t0 = Date.now(); let k = 0;
    for (const f of frames) {
      const name = path.join(out, `f${String(f).padStart(4, '0')}.${fmt}`), tf = Date.now();
      const data = await page.evaluate(([f, fmt, q, nocap]) => { FILM.render(f, { noCaptions: !!nocap }); return document.getElementById('gl').toDataURL(fmt === 'jpg' ? 'image/jpeg' : 'image/png', q); }, [f, fmt, q, args.nocap]);
      fs.writeFileSync(name, Buffer.from(data.split(',')[1], 'base64'));
      if (++k % 48 === 0) console.log(`frame ${f} ${((Date.now() - tf) / 1000).toFixed(2)}s (${k}/${frames.length}, ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    }
    console.log(`rendered ${frames.length} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    await browser.close(); srv.close();
  } catch (e) { console.log('Error', e.message); process.exit(1); }
});
