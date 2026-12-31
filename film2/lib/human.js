// Sculpted human forms as signed distance fields (no external models): head, hand, standing body.
// Everything is ellipsoids, round cones and smooth blends; surfaces are sampled into point clouds with
// Newton projection. Usable in Node (baking, preview) and the browser.
(function (root) {
  const { min, max, abs, sqrt, hypot, cos, sin } = Math;
  const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), mix = (a, b, k) => a + (b - a) * k;
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { const px = x - cx, py = y - cy, pz = z - cz, k0 = hypot(px / rx, py / ry, pz / rz), k1 = hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz)); return k1 < 1e-9 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; };
  // capsule whose radius runs from r1 to r2
  const cone = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => { const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az, h = cl((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(px - dx * h, py - dy * h, pz - dz * h) - mix(r1, r2, h); };
  const rot2 = (a, b, t) => { const c = cos(t), s = sin(t); return [a * c - b * s, a * s + b * c]; };

  // The head follows measured human proportions: 1 unit is 250 mm, the eyes sit half way up, pupils 63 mm apart.
  const EYE = { x: 0.126, y: 0.016, z: 0.274, r: 0.055, w: 0.065 };
  // the opening between the lids, as heights above and below the eye's own axis (u runs -1 inner corner to 1 outer corner)
  const lids = (u) => { const a = max(1 - u * u, 0); return [0.005 * u + 0.0228 * Math.pow(a, 0.75), 0.005 * u - 0.0195 * a]; };
  const LIP = { z: 0.396, part: (X) => -0.2500 + 0.42 * X * X - 0.0035 * cl(1 - X / 0.028) + 0.0012 * Math.cos(X * 70) };
  const lips = (X, y, z) => { const lz = LIP.z - X * X * 5.4; return [ell(X, y, z, 0.026, -0.2325 - X * 0.09, lz - 0.024, 0.056, 0.0195, 0.031), ell(X, y, z, 0, -0.2725 + X * 0.16, lz - 0.026, 0.061, 0.0235, 0.036)]; };
  function head(x, y, z) {
    const X = sqrt(x * x + 1e-5); // mirror, softened at the midline
    // skull and face mass
    let d = ell(X, y, z, 0, 0.150, -0.085, 0.298, 0.320, 0.372);
    d = smin(d, ell(X, y, z, 0, 0.125, 0.112, 0.250, 0.262, 0.246), 0.1);      // forehead
    d = smin(d, ell(X, y, z, 0, -0.125, 0.112, 0.214, 0.262, 0.236), 0.1);     // middle of the face
    d = smin(d, cone(X, y, z, 0.160, -0.205, 0.0, 0.046, -0.368, 0.244, 0.056, 0.050), 0.13); // jaw
    d = smin(d, ell(X, y, z, 0, -0.386, 0.272, 0.066, 0.046, 0.056), 0.1);     // chin
    d = smin(d, ell(X, y, z, 0.162, -0.066, 0.204, 0.074, 0.044, 0.074), 0.12); // cheekbones
    d = smin(d, ell(X, y, z, 0.098, -0.150, 0.244, 0.090, 0.105, 0.080), 0.14); // soft cheeks
    // brow and sockets
    d = smin(d, cone(X, y, z, 0.03, 0.082, 0.336, 0.185, 0.1, 0.268, 0.022, 0.016), 0.06);
    d = smax(d, -ell(X, y, z, 0.13, 0.018, 0.384, 0.084, 0.046, 0.07), 0.055);
    // the eye: a ball under two lids that part in an almond, and the fold above the upper lid
    const u = (X - EYE.x) / EYE.w, up = y - EYE.y, [hi, lo] = lids(cl(u, -1, 1)), open = max(up - hi, lo - up, (abs(u) - 1) * EYE.w);
    const ball = hypot(X - EYE.x, y - EYE.y, z - EYE.z) - EYE.r;
    let lid = ell(X, y, z, EYE.x, EYE.y, EYE.z, 0.074, 0.065, 0.0625); lid = smax(lid, -open * 0.8, 0.007);
    d = smin(d, lid, 0.024);
    d = smax(d, -(hypot(up - hi - 0.0165 + 0.004 * u, (ball - 0.012) * 0.7) - 0.0035 + max(abs(u) - 0.85, 0) * 0.05), 0.012);
    d = min(d, ball);
    // nose: a broad base, then bridge, tip and wings, all blended softly
    d = smin(d, cone(X, y, z, 0, 0.03, 0.318, 0, -0.118, 0.348, 0.028, 0.056), 0.06);
    d = smin(d, cone(X, y, z, 0, 0.055, 0.344, 0, -0.098, 0.420, 0.016, 0.021), 0.055);
    d = smin(d, ell(X, y, z, 0, -0.112, 0.424, 0.027, 0.025, 0.031), 0.045);
    d = smin(d, ell(X, y, z, 0.043, -0.130, 0.376, 0.020, 0.021, 0.033), 0.036);
    d = smax(d, -ell(X, y, z, 0.0225, -0.154, 0.394, 0.0125, 0.012, 0.021), 0.012);
    // mouth: a full, relaxed pair of lips
    d = smin(d, ell(X, y, z, 0, -0.238, 0.296, 0.108, 0.092, 0.078), 0.08);
    d = smax(d, -cone(X, y, z, 0, -0.172, 0.398, 0, -0.206, 0.390, 0.004, 0.006), 0.02);
    const lz = LIP.z - X * X * 5.4, part = LIP.part(X);
    const [ul, ll] = lips(X, y, z); d = smin(d, ul, 0.015); d = smin(d, ll, 0.017);
    d = smax(d, -(hypot(y - part, (z - lz - 0.012) * 0.42) - 0.0024 + max(X - 0.070, 0) * 0.9), 0.009);
    d = smax(d, -ell(X, y, z, 0, -0.328, 0.374, 0.055, 0.015, 0.02), 0.045);
    // ear: a shell that flares out at the back, with a carved bowl and a lobe
    let ex = X - 0.283, ey = y + 0.032, ez = z + 0.062; [ex, ez] = rot2(ex, ez, -0.42); [ey, ez] = rot2(ey, ez, -0.2);
    let ear = ell(ex, ey, ez, 0, 0, 0, 0.022, 0.098, 0.058);
    ear = smin(ear, ell(ex, ey, ez, 0, -0.088, 0.018, 0.014, 0.024, 0.02), 0.03);
    ear = smax(ear, -ell(ex, ey, ez, 0.028, 0.012, 0.004, 0.024, 0.072, 0.036), 0.014);
    ear = smin(ear, cone(ex, ey, ez, 0.006, 0.045, 0.004, 0.006, -0.045, -0.012, 0.007, 0.008), 0.014);
    ear = smin(ear, ell(ex, ey, ez, 0.004, -0.012, 0.044, 0.013, 0.02, 0.013), 0.014);
    d = smin(d, ear, 0.02);
    // neck and shoulders, kept simple so the light runs off them cleanly
    d = smin(d, cone(X, y, z, 0, -0.22, -0.085, 0, -0.84, -0.12, 0.152, 0.168), 0.09);
    d = smin(d, cone(X, y, z, 0.172, -0.16, -0.09, 0.045, -0.8, 0.0, 0.03, 0.028), 0.09);
    d = smin(d, cone(X, y, z, 0.06, -0.64, -0.18, 0.6, -0.95, -0.14, 0.13, 0.15), 0.17);
    d = smin(d, ell(X, y, z, 0, -1.16, -0.035, 0.6, 0.38, 0.215), 0.18);
    return d;
  }

  // open relaxed hand: palm toward +z, fingers along +y, thumb toward -x
  const FING = [[-0.105, 0.25, 0.30, 0.046, -0.1, 0.16], [-0.035, 0.275, 0.335, 0.048, -0.025, 0.13], [0.038, 0.262, 0.31, 0.045, 0.05, 0.17], [0.105, 0.225, 0.25, 0.039, 0.15, 0.24]];
  function hand(x, y, z) {
    const qx = max(abs(x) - 0.092, 0), qy = max(abs(y - 0.06) - 0.15, 0), qz = max(abs(z) - 0.012, 0);
    let d = hypot(qx, qy, qz) - 0.052;
    d = smin(d, ell(x, y, z, -0.085, -0.02, 0.035, 0.065, 0.12, 0.052), 0.05);
    d = smin(d, ell(x, y, z, 0.085, -0.03, 0.028, 0.05, 0.13, 0.045), 0.05);
    d = smax(d, -ell(x, y, z, 0, 0.05, 0.1, 0.07, 0.1, 0.045), 0.05);
    for (const [bx, by, len, r, sp, curl] of FING) {
      let px = bx, py = by - 0.03, pz = 0, a = curl * 0.6, rr = r;
      [0.46, 0.31, 0.25].forEach((f, k) => {
        const L = len * f, nx = px + sin(sp) * cos(a) * L, ny = py + cos(sp) * cos(a) * L, nz = pz + sin(a) * L;
        d = smin(d, cone(x, y, z, px, py, pz, nx, ny, nz, rr, rr * 0.9), k ? 0.014 : 0.026); px = nx; py = ny; pz = nz; rr *= 0.9; a += curl * 1.5;
      });
    }
    d = smin(d, cone(x, y, z, -0.1, -0.05, 0.03, -0.205, 0.075, 0.075, 0.058, 0.047), 0.045);
    d = smin(d, cone(x, y, z, -0.205, 0.075, 0.075, -0.245, 0.185, 0.1, 0.046, 0.037), 0.016);
    d = smin(d, cone(x, y, z, 0, -0.1, 0, 0, -0.26, -0.005, 0.085, 0.076), 0.08);
    return smin(d, cone(x, y, z, 0, -0.26, -0.005, 0, -0.85, -0.03, 0.076, 0.112), 0.06);
  }

  // standing figure, feet at y = 0, about 1.78 tall, seen from behind or in front
  function body(x, y, z) {
    const X = sqrt(x * x + 2e-5);
    let d = ell(x, y, z, 0, 1.665, 0.01, 0.077, 0.108, 0.095);
    d = smin(d, ell(x, y, z, 0, 1.615, 0.03, 0.06, 0.07, 0.07), 0.04);
    d = smin(d, cone(x, y, z, 0, 1.56, -0.005, 0, 1.44, -0.015, 0.053, 0.058), 0.04);
    d = smin(d, cone(X, y, z, 0.03, 1.475, -0.02, 0.165, 1.41, -0.015, 0.045, 0.054), 0.07);
    d = smin(d, ell(x, y, z, 0, 1.27, 0, 0.158, 0.185, 0.1), 0.08);
    d = smin(d, ell(x, y, z, 0, 1.07, 0, 0.122, 0.16, 0.086), 0.09);
    d = smin(d, ell(x, y, z, 0, 0.93, -0.005, 0.15, 0.115, 0.1), 0.07);
    d = smin(d, cone(X, y, z, 0.185, 1.4, -0.015, 0.232, 1.13, -0.025, 0.05, 0.039), 0.035);
    d = smin(d, cone(X, y, z, 0.232, 1.13, -0.025, 0.25, 0.9, 0.015, 0.038, 0.026), 0.02);
    d = smin(d, ell(X, y, z, 0.255, 0.815, 0.03, 0.021, 0.075, 0.034), 0.025);
    d = smin(d, cone(X, y, z, 0.083, 0.87, 0, 0.098, 0.49, 0.005, 0.082, 0.051), 0.045);
    d = smin(d, cone(X, y, z, 0.098, 0.49, 0.005, 0.108, 0.09, -0.015, 0.051, 0.033), 0.03);
    d = smin(d, ell(X, y, z, 0.101, 0.34, -0.025, 0.047, 0.12, 0.05), 0.03);
    return smin(d, ell(X, y, z, 0.116, 0.035, 0.045, 0.038, 0.034, 0.105), 0.035);
  }

  // unit normal and gradient length at a point
  const surface = (f, x, y, z, e = 1.5e-3) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = hypot(a, b, c) || 1; return { n: [a / l, b / l, c / l], g: l / (2 * e) }; };
  // how much light a spot can return: open skin 1, deep folds near 0; brows, lash lines, nostrils and parted lips are darker
  const ss = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  function shade(name, x, y, z, n) {
    const f = HUMAN.forms[name].f; let o = 0, w = 1.1;
    for (const h of name === 'body' ? [0.02, 0.05, 0.1] : [0.012, 0.03, 0.065, 0.12]) { o += w * max(h - f(x + n[0] * h, y + n[1] * h, z + n[2] * h), 0) / h; w *= 0.72; }
    let a = Math.exp(-1.35 * o); if (name !== 'head') return a;
    const X = abs(x), u = (X - EYE.x) / EYE.w, up = y - EYE.y, [hi] = lids(cl(u, -1, 1));
    if (z > 0.15) {
      const k = (X - 0.13) / 0.085, c = 0.102 + 0.012 * (1 - (k - 0.25) ** 2) + 0.004 * k, th = 0.0125 * (1 - 0.55 * ss(-0.2, 1, k));   // brow: thick near the nose, tapering out
      a *= 1 - 0.84 * ss(1.35, 0.55, abs(y - c) / th) * ss(1.12, 0.86, abs(k));
      a *= 1 - 0.75 * ss(0.0075, 0.002, abs(up - hi - 0.002)) * ss(1.12, 0.95, abs(u));                                       // lash line
      if (X < 0.105) a *= 1 - 0.9 * ss(0.0062, 0.0012, abs(y - LIP.part(X))) * ss(0.105, 0.086, X);                             // where the lips meet
    }
    return a;
  }

  // which part of the head a point belongs to: 0 skin, 1 lips, 2 the eyeball between the lids
  function part(name, x, y, z) {
    if (name !== 'head' || z < 0.2) return 0; const X = abs(x), u = (X - EYE.x) / EYE.w, up = y - EYE.y;
    if (abs(u) < 1) { const [hi, lo] = lids(u); if (up < hi && up > lo && hypot(X - EYE.x, up, z - EYE.z) < EYE.r + 0.002) return 2; }
    return X < 0.1 && min(...lips(X, y, z)) < 0.0035 ? 1 : 0;
  }

  // uniform surface samples: random points near the surface, projected on with Newton steps. weight(x,y,z) in 0-1 thins them out
  function sample(f, lo, hi, n, R, weight, band = 0.02) {
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3); let k = 0, tries = 0;
    while (k < n && tries++ < n * 900) {
      let x = mix(lo[0], hi[0], R()), y = mix(lo[1], hi[1], R()), z = mix(lo[2], hi[2], R()); if (weight && R() > weight(x, y, z)) continue;
      let d = f(x, y, z), S; if (abs(d) > band) continue;
      for (let i = 0; i < 5; i++) { S = surface(f, x, y, z); const st = cl(d / max(S.g, 0.3), -0.02, 0.02); x -= S.n[0] * st; y -= S.n[1] * st; z -= S.n[2] * st; d = f(x, y, z); if (abs(d) < 2e-4 && i > 0) break; }
      if (abs(d) > 1.2e-3) continue;
      S = surface(f, x, y, z); pos.set([x, y, z], k * 3); nrm.set(S.n, k * 3); k++;
    }
    return { n: k, pos, nrm };
  }
  const HUMAN = { head, hand, body, sample, surface, shade, part, EYE, lids, forms: {
    // f surface, lo-hi bounds, c and s framing for previews, unit = largest coordinate, weight = how densely each part is sampled
    head: { f: head, lo: [-0.8, -1.1, -0.55], hi: [0.8, 0.52, 0.5], c: [0, -0.2, 0], s: 1.7, unit: 1.2, weight: (x, y, z) => (0.4 + 0.6 * ss(-0.12, 0.24, z)) * (1 - 0.3 * ss(0.08, 0.36, y)) * (1 - 0.3 * ss(-0.4, -0.62, y)) },
    hand: { f: hand, lo: [-0.36, -0.8, -0.2], hi: [0.3, 0.68, 0.32], c: [0, -0.05, 0], s: 1.6, unit: 1.2 },
    body: { f: body, lo: [-0.36, -0.02, -0.2], hi: [0.36, 1.82, 0.2], c: [0, 0.9, 0], s: 2.0, unit: 1.9 } } };
  if (typeof module !== 'undefined') module.exports = HUMAN; else root.HUMAN = HUMAN;
})(this);
