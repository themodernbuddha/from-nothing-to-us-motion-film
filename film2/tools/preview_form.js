// Shaded preview of a sculpted form, ray-marched in software on every core:
//   node tools/preview_form.js <head|hand|body> <out.png> [views "yaw:pitch[:cx:cy:zoom],..."] [width of one view]
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const HUMAN = require('../lib/human.js');
if (isMainThread) {
  const [, , name = 'head', out = 'form.png', vs = '0:0,0.7:0,1.5708:0', w = '520'] = process.argv, W = +w, H = Math.round(W * 1.15), n = os.cpus().length;
  const views = vs.split(',').map((v) => { const [a, b, x, y, z] = v.split(':').map(Number); return { a, b: b || 0, x: x || 0, y: y || 0, z: z || 1 }; }), buf = new SharedArrayBuffer(W * views.length * H * 3), t0 = Date.now(); let left = n;
  for (let k = 0; k < n; k++) new Worker(__filename, { workerData: { name, views, W, H, k, n, buf } }).on('exit', () => {
    if (--left) return; fs.writeFileSync(out + '.ppm', Buffer.concat([Buffer.from(`P6 ${W * views.length} ${H} 255\n`), Buffer.from(buf)]));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', out + '.ppm', out]); fs.unlinkSync(out + '.ppm'); console.log('preview', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  });
} else {
  const { name, views, W, H, k, n, buf } = workerData, F = HUMAN.forms[name], f = F.f, img = new Uint8Array(buf), nz3 = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); };
  const key = nz3([-0.55, 0.5, 0.75]), cool = nz3([0.95, 0.05, 0.1]), R = Math.hypot(...[0, 1, 2].map((i) => (F.hi[i] - F.lo[i]) / 2)) * 1.05;
  views.forEach((v, vi) => {
    const ca = Math.cos(v.a), sa = Math.sin(v.a), cb = Math.cos(v.b), sb = Math.sin(v.b), dir = (x, y, z) => { const y1 = y * cb - z * sb, z1 = y * sb + z * cb; return [x * ca + z1 * sa, y1, -x * sa + z1 * ca]; }; // view space to form space
    const D = dir(0, 0, -1), K = dir(...key), L2 = dir(...cool), s = F.s / v.z;
    for (let y = k; y < H; y += n) for (let x = 0; x < W; x++) {
      const o = dir(((x + 0.5) / W - 0.5) * s * W / H + v.x, (0.5 - (y + 0.5) / H) * s + v.y, R), p = [0, 1, 2].map((i) => o[i] + F.c[i]); let hit = false, t = 0;
      for (let i = 0; i < 90 && t < 2 * R; i++) { const d = f(p[0] + D[0] * t, p[1] + D[1] * t, p[2] + D[2] * t); if (d < 0.0007) { hit = true; break; } t += Math.max(d * 0.85, 0.0008); }
      if (!hit) continue;
      const q = [0, 1, 2].map((i) => p[i] + D[i] * t), S = HUMAN.surface(f, ...q), N = S.n, dot = (a) => a[0] * N[0] + a[1] * N[1] + a[2] * N[2], a = HUMAN.shade(name, ...q, N), nv = -dot(D);
      const l = Math.max(0, dot(K)), l2 = Math.max(0, dot(L2)), rim = Math.pow(1 - Math.abs(nv), 3);
      const c = [255, 206, 160].map((b, i) => 255 * Math.pow(Math.min(1, a * ((b / 255) * (0.05 + 0.75 * l * l) + [0.12, 0.5, 0.75][i] * (0.55 * l2 * l2 + 0.35 * rim))), 1 / 2.2));
      img.set(c, (y * W * views.length + vi * W + x) * 3);
    }
  });
}
