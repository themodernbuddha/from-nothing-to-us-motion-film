// Scene 15 — The next question. The stars in the eye become a face looking upward, its coloured reflections
// settling into amber; then a standing figure against tiny lights, on a gentle rise, its outline traced in amber
// before it dissolves. We pull back: the lights become a branching bush of past paths, the figure one tip among
// many; the tips reach forward and fade before any destination. Everything dims to one amber point, which
// stretches into a thin line of unknown spectrum under the question. Silence, then black.
(() => {
  const C = FILM.cue(14), D = C.dur, ss = FILM.ss, win = FILM.win;
  const tPeak = C.w('peak.'), tBut = C.w('but'), tLine = C.we('line.'), tIf = C.w('if'), tHere = C.we('here...'), tWhat = C.w("what's"), tNow = C.we('now?');
  const R = FILM.rng(1515);
  const M = FILM.m4;
  // the bush of lineages (screen space), grown from below the frame
  const segs = [];
  (function grow(x, y, a, len, depth) {
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    segs.push({ x, y, x2, y2, depth, tip: depth >= 7 });
    if (depth >= 7) return;
    const n = depth < 2 ? 3 : R() < 0.75 ? 2 : 3;
    for (let k = 0; k < n; k++) grow(x2, y2, a + (k - (n - 1) / 2) * (0.42 + R() * 0.3) + (R() - 0.5) * 0.25, len * (0.74 + R() * 0.12), depth + 1);
  })(960, 1180, -Math.PI / 2, 230, 0);
  segs.push({ x: 960, y: 1420, x2: 960, y2: 1180, depth: 0, tip: false });          // the trunk runs on out of the frame
  const tips = segs.filter((s) => s.tip);
  const T = tips.reduce((b, s) => (Math.hypot(s.x2 - 1010, s.y2 - 470) < Math.hypot(b.x2 - 1010, b.y2 - 470) ? s : b), tips[0]);
  const bushPts = [];
  for (const s of segs) { const L = Math.hypot(s.x2 - s.x, s.y2 - s.y), n = Math.ceil(L / 6); for (let k = 0; k < n; k++) bushPts.push([s.x + (s.x2 - s.x) * (k + R()) / n, s.y + (s.y2 - s.y) * (k + R()) / n, s.depth]); }
  const NB = 7000;
  // the face looks up toward the light; then its own points leave it and stand up as a figure (light worked out in advance)
  const faceCam = FILM.camera([0, -0.16, 3.05], [0, -0.13, 0], 30), pose = FILM.mat.chain(FILM.mat.trans(-0.06, -0.02, 0), FILM.mat.rotY(1.02), FILM.mat.rotX(-0.46));
  const bodyCam = FILM.camera([0, 0.86, 4.9], [0, 0.827, 0], 30), feet = FILM.project(bodyCam.vp, [0, 0, 0]);
  const B = FILM.pts('body'), Hd = FILM.pts('head'), NH = 88000, stepH = Math.floor(Hd.length / 8 / NH) * 8;
  const nz = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sun = nz([0.55, 0.9, 0.35]);
  const near = new Map(), cell = (c) => Math.round((c[0] / c[3]) * 240) * 1000 + Math.round((c[1] / c[3]) * 135), at = (k) => M.apply(pose, [Hd[k], Hd[k + 1], Hd[k + 2]]);
  for (let k = 0; k < Hd.length; k += 8) { const c = M.apply(faceCam.vp, at(k)), q = cell(c); if (!(near.get(q) < c[3])) near.set(q, c[3]); }
  const figure = (i) => { // screen x y and light of the face point, then of the body point it becomes
    const k = i * stepH, p = at(k).slice(0, 3), n = M.apply(pose, [Hd[k + 4], Hd[k + 5], Hd[k + 6], 0]), c = M.apply(faceCam.vp, p), nv = dot(n, nz(faceCam.eye.map((v, q) => v - p[q]))), l = Math.max(0, dot(n, sun)), rim = Math.pow(1 - Math.abs(nv), 2.3) * (0.3 + 0.7 * ss(-0.7, 0.2, n[1]));
    const b = nv < -0.05 || c[3] > near.get(cell(c)) + 0.05 ? 0 : (0.035 + 1.0 * Math.pow(l, 1.6) + 0.75 * rim) * (Hd[k + 3] % 1) * 2.0 * ss(-1.0, -0.6, Hd[k + 1]);
    const j = Math.floor(((i * 0.61803398) % 1) * (B.length / 8)) * 8, q = M.apply(bodyCam.vp, [B[j], B[j + 1], B[j + 2]]), r = B[j + 6] < -0.05 ? 0 : Math.pow(1 - Math.abs(B[j + 6]), 3);
    return [c[0] / c[3], c[1] / c[3], b, q[0] / q[3], q[1] / q[3], B[j + 6] < -0.05 ? -1 : r, B[j + 1], Hd[k + 7]];
  };
  FILM.scene(14, {
    view: (t) => ({ h: 1.42, x: 0, y: FILM.lerp(-0.075, 0.02, FILM.easeInOut(ss(tBut - 0.1, tLine + 0.3, t))) }),
    U: (t) => {
      const pull = FILM.easeInOut(ss(tBut - 0.1, tLine + 0.3, t));
      return {
        uFace: ss(0.05, 0.55, t), uCool: 1 - ss(0.2, 1.1, t), uBecome: ss(tPeak - 1.12, tPeak - 0.38, t), uTrace: ss(tPeak - 0.62, tPeak + 0.2, t), uDiss: ss(tPeak + 0.2, tBut + 0.5, t), uFig: ss(tPeak - 0.9, tPeak - 0.5, t),
        uPull: pull, uFeet: [feet[0], feet[1]], uTip: [T.x2, T.y2], uBush: ss(tBut + 0.1, tBut + 1.0, t), uDim: ss(tIf - 0.2, tHere + 0.2, t),
        uStars: ss(tPeak - 0.95, tPeak - 0.5, t),
      };
    },
    layers: [{
      n: NH, mb: (t) => (t > tPeak - 1.2 && t < tLine + 0.4 ? 3 : 1), shutter: 0.8, gen: (i) => figure(i),
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.5,0.);float rnd=a1.w,h=fract(rnd*7.31+a1.z*3.7);
  float k=clamp(uBecome*1.5-.5*fract(h*5.3+rnd),0.,1.);k=k*k*(3.-2.*k);
  vec2 A=a0.xy,B=vec2(a0.w,a1.x);
  // pull back: the figure shrinks to one tip of the bush
  vec2 s=vec2((B.x*.5+.5)*1920.,(.5-B.y*.5)*1080.);s=mix(uFeet,uTip,uPull)+(s-uFeet)*mix(1.,.11,uPull);B=vec2(s.x/960.-1.,1.-s.y/540.);
  vec2 q=mix(A,B,k)+.16*sin(3.14159*k)*vec2(cos(h*6.28+k*2.),1.6*sin(h*6.28+k*2.));
  float grain=.5+1.5*pow(rnd,9.),trace=ss(uTrace*1.9-.15,uTrace*1.9-.25,a1.z)*max(a1.y,0.);
  vec3 face=mix(rgb(255,206,150),mix(rgb(85,230,255),rgb(129,120,255),h),uCool*.6)*a0.z*uFace;
  vec3 body=a1.y<0.?vec3(0.):rgb(255,215,160)*.13+rgb(255,200,140)*trace*2.4;
  float gone=step(fract(rnd*7.31),uDiss);
  size=mix(1.15+.7*pow(rnd,9.),1.3,k);
  col=mix(face*1.75,body,k)*grain*(1.-gone)*(1.-uDim*.9)*(1.+.8*sin(3.14159*k));
  return vec4(q,0.,1.);
}`,
    }, {
      // tiny lights that become the bush of past paths
      n: NB,
      gen: (i, Rr) => { const b = bushPts[Math.floor(Rr() * bushPts.length)]; return [Rr() * 1920, FILM.VERT ? Rr() * 1640 - 280 : Rr() * 1080, b[0], b[1], b[2], Rr(), Rr(), 0]; },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  float vis=uStars*(1.-uDim);
  if(vis<=0.){size=0.;col=vec3(0.);return vec4(0.);}
  float k=ss(a1.y*.3,.7+a1.y*.3,uBush);
  vec2 q=mix(a0.xy,a0.zw,k*k*(3.-2.*k));
  float tw=.7+.3*sin(uT*2.+a1.z*40.);
  size=1.5+1.2*a1.z;
  col=mix(vec3(.85,.9,1.),rgb(255,215,160),k)*(.35+.5*pow(a1.z,3.))*tw*vis*(1.+1.6*k);
  shape=vec2(.5,0.);
  return vec4(q.x/960.-1.,1.-q.y/540.,0.,1.);
}`,
    }],
    draw(ctx, t, f, U) {
      if (t >= D - 4 / 24) return;
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      // the bush's paths, then the tips reaching forward and vanishing before any destination
      const bA = U.uBush * (1 - U.uDim);
      if (bA > 0.01) {
        for (const s of segs) {
          ctx.strokeStyle = `rgba(255,215,160,${0.34 * bA})`; ctx.lineWidth = Math.max(0.7, 2.4 - s.depth * 0.25);
          ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x2, s.y2); ctx.stroke();
        }
        const ext = ss(tLine - 0.6, tLine + 0.3, t), fade = 1 - ss(tLine + 0.1, tLine + 0.8, t);
        if (ext > 0) for (const s of tips) {
          const dx = s.x2 - s.x, dy = s.y2 - s.y, l = Math.hypot(dx, dy) || 1, L = 150 * ext;
          const x3 = s.x2 + dx / l * L, y3 = s.y2 + dy / l * L;
          const g = ctx.createLinearGradient(s.x2, s.y2, x3, y3);
          g.addColorStop(0, `rgba(255,215,160,${0.4 * bA * fade})`); g.addColorStop(1, 'rgba(255,215,160,0)');
          ctx.strokeStyle = g; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(s.x2, s.y2); ctx.lineTo(x3, y3); ctx.stroke();
        }
      }
      // the gentle rise under the figure
      const hillA = U.uFig * (1 - U.uPull) * (1 - U.uDim);
      if (hillA > 0.01) {
        ctx.strokeStyle = `rgba(255,205,150,${0.22 * hillA})`; ctx.lineWidth = 1.2; ctx.beginPath();
        for (let x = 0; x <= 1920; x += 12) { const y = U.uFeet[1] + 4 + 140 * (1 - Math.exp(-Math.pow((x - U.uFeet[0]) / 520, 2))); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      }
      // one amber point remains; it drifts to center and stretches into a line of unknown spectrum
      const pt = ss(tIf + 0.2, tHere, t);
      const move = FILM.easeInOut(ss(tHere, tWhat - 0.1, t));
      const px = FILM.lerp(T.x2, 960, move), py = FILM.lerp(T.y2, 600, move);
      const stretch = FILM.easeInOut(ss(tWhat - 0.05, tNow + 0.15, t));
      if (pt > 0) {
        if (stretch > 0.01) {
          const half = 4 + stretch * FILM.pick(680, 350);
          const g = ctx.createLinearGradient(960 - half, 0, 960 + half, 0);
          for (const [o, c, a] of [[0, '255,215,160', 0], [0.12, '255,100,124', 0.5], [0.3, '255,211,106', 0.75], [0.5, '255,240,220', 0.95], [0.7, '85,230,255', 0.75], [0.88, '129,120,255', 0.5], [1, '90,60,200', 0]]) g.addColorStop(o, `rgba(${c},${a * stretch})`);
          ctx.fillStyle = g; ctx.fillRect(960 - half, py - 1.1, half * 2, 2.2);
          ctx.globalAlpha = 0.35; ctx.fillRect(960 - half, py - 5, half * 2, 10); ctx.globalAlpha = 1;
        }
        FILM.dot(ctx, px, py, 26 * (1 - stretch * 0.6), '255,215,160', pt * (1 - stretch * 0.4));
        FILM.dot(ctx, px, py, 6, '255,245,230', pt * (1 - stretch * 0.5));
      }
      ctx.globalCompositeOperation = 'source-over';
      const ta = ss(tWhat + 0.05, tWhat + 0.6, t);
      if (ta > 0) FILM.text(ctx, 'WHAT’S NEXT NOW?', 960, 520, { size: 92, weight: 200, track: 0.24, align: 'center', alpha: ta * 0.95, reveal: ss(tWhat + 0.05, tNow + 0.25, t), color: '245,240,232', glow: 16, v: { y: 760, size: 128, track: 0.14, max: 780, lead: 1.32 } });
    },
    overGain: 1.4,
    glsl: `
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);
  vec3 col=mix(rgb(4,6,14),rgb(10,14,30),ss(-.5,.6,p.y)*.6);
  // the stars carried over from the eye fade as the face appears
  col+=vec3(.9,.92,1.)*(starLayer(p,30.,.35,1.4,3.,.3)+starLayer(p,12.,.2,2.,9.,.2))*.6*(1.-.75*ss(.1,.8,t))*(1.-uFig);
  // the warm light the face turns toward
  col+=(rgb(255,176,96)*.16*exp(-dot(p-vec2(.50,.66),p-vec2(.50,.66))*2.4)+rgb(255,214,150)*.25*exp(-dot(p-vec2(.62,.72),p-vec2(.62,.72))*9.))*uFace*(1.-uBecome);
  col*=1.-uDim*.5;
  col*=1.-step(${(D - 4 / 24).toFixed(4)},uT);
  return col;
}`,
    post: (t) => ({ bloom: 0.95, thr: 0.5, grain: 0.035, vig: 0.62, fade: t >= D - 4 / 24 ? 0 : 1 }),
  });
})();
