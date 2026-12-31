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

  function head(x, y, z) {
    const X = sqrt(x * x + 1e-5); // mirror, softened at the midline
    // skull and face mass
    let d = ell(X, y, z, 0, 0.135, -0.075, 0.312, 0.345, 0.385);
    d = smin(d, ell(X, y, z, 0, 0.1, 0.12, 0.265, 0.27, 0.235), 0.1);        // forehead plane
    d = smin(d, ell(X, y, z, 0, -0.135, 0.118, 0.232, 0.27, 0.24), 0.1);      // mid face
    d = smin(d, cone(X, y, z, 0.185, -0.17, 0.0, 0.05, -0.375, 0.235, 0.062, 0.055), 0.12); // jaw line
    d = smin(d, ell(X, y, z, 0, -0.372, 0.262, 0.066, 0.05, 0.058), 0.07);  // chin
    d = smin(d, ell(X, y, z, 0.15, -0.055, 0.225, 0.07, 0.05, 0.075), 0.1); // cheekbone
    d = smax(d, -ell(X, y, z, 0.245, -0.225, 0.3, 0.06, 0.09, 0.08), 0.11);   // hollow under the cheek
    // brow and eye sockets
    d = smin(d, cone(X, y, z, 0.03, 0.062, 0.33, 0.175, 0.075, 0.262, 0.026, 0.022), 0.05);
    d = smax(d, -ell(X, y, z, 0.108, 0.012, 0.372, 0.072, 0.042, 0.062), 0.05);
    // eyeball under two lids
    const eye = ell(X, y, z, 0.106, 0.008, 0.268, 0.06, 0.055, 0.06);
    let lid = ell(X, y, z, 0.106, 0.008, 0.268, 0.069, 0.062, 0.067);
    const sl = y - 0.008 - (X - 0.106) * 0.08, open = 0.0235 * (1 - ((X - 0.106) / 0.062) ** 2);
    lid = smax(lid, -(abs(sl) - max(open, 0) < 0 ? -(max(open, 0) - abs(sl)) : abs(sl) - max(open, 0)) * 0.9, 0.006);
    d = smin(d, smin(lid, eye, 0.004), 0.03);
    // nose: a broad base blended into the face, then bridge, tip and wings
    d = smin(d, cone(X, y, z, 0, 0.05, 0.312, 0, -0.095, 0.352, 0.03, 0.05), 0.05);
    d = smin(d, cone(X, y, z, 0, 0.06, 0.338, 0, -0.085, 0.418, 0.02, 0.026), 0.045);
    d = smin(d, ell(X, y, z, 0, -0.1, 0.42, 0.033, 0.029, 0.034), 0.026);
    d = smin(d, ell(X, y, z, 0.037, -0.112, 0.378, 0.021, 0.022, 0.03), 0.018);
    d = smax(d, -ell(X, y, z, 0.019, -0.132, 0.395, 0.0105, 0.012, 0.016), 0.01);
    d = smax(d, -cone(X, y, z, 0.062, -0.12, 0.392, 0.098, -0.205, 0.355, 0.004, 0.008), 0.03); // smile fold
    // mouth
    d = smin(d, ell(X, y, z, 0, -0.215, 0.3, 0.1, 0.075, 0.066), 0.07);
    d = smax(d, -cone(X, y, z, 0, -0.142, 0.392, 0, -0.178, 0.38, 0.006, 0.009), 0.014);
    const lipZ = 0.36 - X * X * 5.2;
    d = smin(d, ell(X, y, z, 0.022, -0.201 - X * 0.05, lipZ - 0.006, 0.05, 0.015, 0.022), 0.012);
    d = smin(d, ell(X, y, z, 0, -0.24 + X * 0.1, lipZ - 0.012, 0.055, 0.018, 0.024), 0.012);
    d = smax(d, -(hypot(y + 0.2185 + X * 0.03 - 0.25 * X * X, (z - lipZ - 0.018) * 0.6) - 0.0062 + max(X - 0.08, 0) * 0.6), 0.008);
    d = smax(d, -ell(X, y, z, 0, -0.29, 0.352, 0.06, 0.018, 0.022), 0.03);
    // ear: tilted shell with a carved bowl
    let ey = y + 0.012, ez = z + 0.035; [ey, ez] = rot2(ey, ez, -0.2);
    let ear = ell(X, ey, ez, 0.306, 0, 0, 0.028, 0.092, 0.056);
    ear = smax(ear, -ell(X, ey, ez, 0.34, 0.012, 0.012, 0.028, 0.066, 0.034), 0.016);
    ear = smin(ear, ell(X, ey, ez, 0.318, 0.0, -0.012, 0.012, 0.05, 0.012), 0.012);
    ear = smin(ear, ell(X, ey, ez, 0.303, -0.008, 0.04, 0.014, 0.017, 0.012), 0.012);
    d = smin(d, ear, 0.018);
    // neck, collar and shoulders
    d = smin(d, cone(X, y, z, 0, -0.22, -0.075, 0, -0.82, -0.11, 0.166, 0.178), 0.09);
    d = smin(d, cone(X, y, z, 0.17, -0.13, -0.08, 0.035, -0.78, 0.03, 0.03, 0.03), 0.07);
    d = smin(d, ell(X, y, z, 0, -0.52, 0.045, 0.03, 0.045, 0.03), 0.05);
    d = smin(d, cone(X, y, z, 0.06, -0.62, -0.18, 0.6, -0.95, -0.14, 0.13, 0.15), 0.16);
    d = smin(d, ell(X, y, z, 0, -1.16, -0.035, 0.6, 0.38, 0.215), 0.16);
    d = smin(d, cone(X, y, z, 0.05, -0.815, 0.105, 0.5, -0.8, -0.03, 0.018, 0.022), 0.07);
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

  // uniform surface samples: random points near the surface, projected on with Newton steps
  function sample(f, lo, hi, n, R, band = 0.02) {
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), curv = new Float32Array(n), e = 1.5e-3, h = 0.008;
    let k = 0, tries = 0;
    while (k < n && tries++ < n * 400) {
      let x = mix(lo[0], hi[0], R()), y = mix(lo[1], hi[1], R()), z = mix(lo[2], hi[2], R()), d = f(x, y, z);
      if (abs(d) > band) continue;
      let gx, gy, gz;
      for (let i = 0; i < 5; i++) {
        gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e);
        const l = hypot(gx, gy, gz) || 1, g = l / (2 * e); gx /= l; gy /= l; gz /= l; const st = cl(d / max(g, 0.3), -0.02, 0.02); x -= gx * st; y -= gy * st; z -= gz * st; d = f(x, y, z);
      }
      if (abs(d) > 1.2e-3) continue;
      pos.set([x, y, z], k * 3); nrm.set([gx, gy, gz], k * 3);
      curv[k] = (f(x + h, y, z) + f(x - h, y, z) + f(x, y + h, z) + f(x, y - h, z) + f(x, y, z + h) + f(x, y, z - h) - 6 * d) / (h * h);
      k++;
    }
    return { n: k, pos, nrm, curv };
  }
  const HUMAN = { head, hand, body, sample, forms: {
    head: { f: head, lo: [-0.8, -1.1, -0.55], hi: [0.8, 0.52, 0.5], c: [0, -0.2, 0], s: 1.7 },
    hand: { f: hand, lo: [-0.36, -0.8, -0.2], hi: [0.3, 0.68, 0.32], c: [0, -0.05, 0], s: 1.6 },
    body: { f: body, lo: [-0.36, -0.02, -0.2], hi: [0.36, 1.82, 0.2], c: [0, 0.9, 0], s: 2.0 } } };
  if (typeof module !== 'undefined') module.exports = HUMAN; else root.HUMAN = HUMAN;
})(this);
