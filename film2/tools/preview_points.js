// Software preview of a sampled form: node tools/preview_points.js <head|hand|body> <out.png> [n]
const fs = require('fs'), { execFileSync } = require('child_process'), HUMAN = require('../lib/human.js');
const F = HUMAN.forms[process.argv[2] || 'head'], out = process.argv[3], N = +(process.argv[4] || 120000);
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const t0 = Date.now(), S = HUMAN.sample(F.f, F.lo, F.hi, N, rng(7)); console.log(S.n, 'points', (Date.now() - t0) / 1000, 's');
const W = 640, H = 720, V = [0, 0.7, Math.PI / 2], img = Buffer.alloc(W * 3 * H * 3), L = [-0.5, 0.5, 0.7];
V.forEach((a, vi) => { const zb = new Float32Array(W * H).fill(-9), c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < S.n; i++) { const [x, y, z] = [0, 1, 2].map((k) => S.pos[i * 3 + k] - F.c[k]), [nx, ny, nz] = [0, 1, 2].map((k) => S.nrm[i * 3 + k]);
    const rx = x * c + z * s, rz = -x * s + z * c, qx = nx * c + nz * s, qz = -nx * s + nz * c; if (qz < 0) continue;
    const px = Math.round(W / 2 + rx / F.s * H), py = Math.round(H / 2 - y / F.s * H), v = Math.min(255, 25 + 210 * Math.max(0, qx * L[0] + ny * L[1] + qz * L[2]));
    for (let dy = 0; dy < 5; dy++) for (let dx = 0; dx < 5; dx++) { const X = px + dx, Y = py + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; if (rz > zb[Y * W + X] + 0.004) { zb[Y * W + X] = rz; const o = (Y * W * 3 + vi * W + X) * 3; img[o] = v; img[o + 1] = v * .93; img[o + 2] = v * .85; } } } });
fs.writeFileSync(out + '.ppm', Buffer.concat([Buffer.from(`P6 ${W * 3} ${H} 255\n`), img])); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', out + '.ppm', out]); fs.unlinkSync(out + '.ppm');
