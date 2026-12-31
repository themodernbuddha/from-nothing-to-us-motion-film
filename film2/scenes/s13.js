// Scene 13 — Nervous systems. The pulse of light becomes a signal: at "sensation" something touches the tip of a branching
// nerve, the pulse runs home and a reply runs out; at "memory" a fish-shaped network replays the same pattern; at
// "movement" it swims, and its points gather into the outline of a human head.
(() => {
  const C = FILM.cue(12), D = C.dur, ss = FILM.ss, win = FILM.win, M = FILM.m4;
  const tSen = C.w('sensation'), tMem = C.w('memory'), tMov = C.w('movement'), R = FILM.rng(1313);
  // the nerve: a branching tree; each segment knows its distance from the root
  const segs = [], root = FILM.pick([-0.50, -0.10], [0.03, -0.40]), goal = FILM.pick([0.40, 0.17], [0.16, 0.36]); let tip = null;
  (function grow(x, y, a, len, d, dist, from) {
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len, me = segs.push([x, y, x2, y2, d, dist, dist + len, 0, from]) - 1;
    if (d >= 7) return;
    const n = R() < 0.25 && d > 1 ? 3 : 2; for (let k = 0; k < n; k++) grow(x2, y2, a + (k - (n - 1) / 2) * (0.62 + 0.25 * R()) + (R() - 0.5) * 0.3, len * (0.76 + 0.12 * R()), d + 1, dist + len, me);
  })(root[0], root[1], FILM.pick(0.06, 1.62), 0.20, 0, 0, -1);
  // the tip that will be touched, and the path its signal takes home
  { let b = 1e9, s = null; for (const q of segs) { const g = Math.hypot(q[2] - goal[0], q[3] - goal[1]); if (q[4] >= 7 && g < b) { b = g; s = q; } } tip = [s[2], s[3], s[6]]; for (; s; s = segs[s[8]]) s[7] = 1; }
  const lenAll = tip[2], pts = [];
  for (const s of segs) { const n = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) * 620 * (1.7 - s[4] * 0.13)); for (let k = 0; k < n; k++) { const u = (k + R()) / n, w = 0.0062 * Math.pow(0.72, s[4]); pts.push([s[0] + (s[2] - s[0]) * u + FILM.gauss(R) * w, s[1] + (s[3] - s[1]) * u + FILM.gauss(R) * w, s[5] + (s[6] - s[5]) * u, s[4], R(), s[7], R(), R()]); } }
  // the fish: a tapered body with fins; the head points it will become, with their light worked out in advance
  const Hd = FILM.pts('head'), pose = FILM.headPose(0), eye = FILM.headCam.eye, NF = 60000, step = Math.floor(Hd.length / 8 / NF) * 8;
  const near = new Map(), cell = (c) => Math.round((c[0] / c[3]) * 240) * 1000 + Math.round((c[1] / c[3]) * 135), put = (k) => M.apply(FILM.headCam.vp, M.apply(pose, [Hd[k], Hd[k + 1], Hd[k + 2]]));
  for (let k = 0; k < Hd.length; k += 8) { const c = put(k), q = cell(c); if (!(near.get(q) < c[3])) near.set(q, c[3]); }
  const rad = (s) => 0.108 * Math.pow(Math.max(Math.sin(Math.PI * Math.pow(s, 0.62)), 0), 0.85) * (1 - 0.35 * s) + 0.006, ray = (k, n, Q) => (Math.floor(k * n) + 0.5 + (Q() - 0.5) * 0.4) / n;
  const fish = (Q) => { // body, tail, back fin, side fin, belly fin; fins are drawn as rays that grow out of the body's own outline
    const u = Q();
    if (u < 0.72) { const s = Math.pow(Q(), 0.9), a = Q() * 6.2832, r = rad(s); return [0.40 - s * 0.72, r * Math.sin(a) * (Math.abs(Math.sin(a)) ** 0.25), Math.cos(a)]; }
    if (u < 0.86) { const k = Q(), v = ray(Q(), 26, Q) * 2 - 1; return [-0.30 - 0.19 * k * (0.5 + 0.5 * Math.pow(Math.abs(v), 1.3)), v * (0.010 + 0.15 * Math.pow(k, 0.9)), 0.15]; }
    const k = ray(Q(), u < 0.93 ? 22 : 13, Q), h = Math.pow(Q(), 0.8);
    if (u < 0.93) { const s = 0.33 + 0.42 * k; return [0.40 - 0.72 * s - 0.045 * h, rad(s) * 0.96 + h * 0.088 * Math.pow(Math.sin(Math.PI * Math.pow(k * 0.94 + 0.05, 0.6)), 0.8), 0.15]; }
    if (u < 0.975) { const s = 0.30 + 0.13 * k; return [0.40 - 0.72 * s - 0.115 * h, -rad(s) * 0.55 - h * (0.085 - 0.045 * k), 0.15]; }
    const s = 0.66 + 0.18 * k; return [0.40 - 0.72 * s - 0.03 * h, -rad(s) * 0.95 - h * 0.045 * Math.sin(Math.PI * Math.pow(k, 0.6)), 0.15];
  };
  FILM.scene(12, {
    view: (t) => ({ h: FILM.lerp(1.52, 1.3, ss(tMov, D, t)), y: FILM.lerp(0, 0.10, ss(tMov, D, t)) }),
    U: (t) => ({
      uNerve: ss(0, 0.35, t) * (1 - ss(tMem - 0.35, tMem + 0.05, t)), uGrow: FILM.easeOut(ss(-0.1, 1.15, t)) * lenAll * 1.02, uIn: lenAll * (1 - ss(tSen + 0.04, tSen + 0.62, t)), uInA: win(t, tSen + 0.02, tSen + 0.06, tSen + 0.60, tSen + 0.72),
      uOutP: lenAll * 1.1 * ss(tSen + 0.70, tSen + 1.25, t), uOutA: win(t, tSen + 0.68, tSen + 0.72, tSen + 1.18, tSen + 1.3), uTouch: t - tSen, uTip: [tip[0], tip[1]], uRoot: root, uFs: FILM.pick(1.45, 0.78),
      uFish: ss(tMem - 0.42, tMem + 0.12, t), uMemo: t - tMem, uSwim: ss(tMov - 0.25, tMov + 0.2, t), uMorph: FILM.easeInOut(ss(tMov + 0.02, D - 0.06, t)),
    }),
    layers: [{
      n: pts.length, gen: (i) => pts[i],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.3,0.);if(uNerve<=0.)return vec4(0.);
  vec2 q=a0.xy;q+=.006*vec2(sin(uT*1.4+q.y*9.+a0.w),cos(uT*1.2+q.x*8.))*a0.w;q*=1.+.05*uT;
  float on=ss(uGrow+.02,uGrow-.04,a0.z),gt=exp(-pow((a0.z-uGrow)/.05,2.));
  float pin=exp(-pow((a0.z-uIn)/.045,2.))*uInA*a1.y,po=exp(-pow((a0.z-uOutP)/.06,2.))*uOutA;
  size=1.3+1.2*a1.x+(pin+po)*3.;
  col=mix(rgb(20,110,130),rgb(80,220,210),a1.x)*(.75-.05*a0.w)*on+rgb(120,240,255)*gt*1.2;
  col+=rgb(170,245,255)*pin*7.+mix(rgb(120,255,190),rgb(190,255,130),a1.z)*po*3.2;col*=uNerve;
  return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }, {
      n: NF, mb: (t) => (t > tMov - 0.3 ? 5 : 1), shutter: 0.9,
      gen: (i, Q) => { const f = fish(Q), k = i * step, p = M.apply(pose, [Hd[k], Hd[k + 1], Hd[k + 2]]), n = M.apply(pose, [Hd[k + 4], Hd[k + 5], Hd[k + 6], 0]), c = M.apply(FILM.headCam.vp, p); const v = [eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]], l = Math.hypot(...v), nv = (n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) / l; const lam = Math.max(0, (n[0] * 0.7 + n[1] * 0.45 + n[2] * 0.6) / 1.03), rim = Math.pow(1 - Math.abs(nv), 2.2) * (0.35 + 0.65 * FILM.ss(-0.75, 0.1, n[1])), b = nv < -0.05 || c[3] > near.get(cell(c)) + 0.05 ? 0 : (0.03 + 0.5 * lam * lam + 1.05 * rim) * (Hd[k + 3] % 1) * 1.7 * FILM.ss(-0.98, -0.58, Hd[k + 1]); return [f[0], f[1], f[2], Q(), c[0] / c[3], c[1] / c[3], b, Q()]; },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.45,0.);if(uFish<=0.)return vec4(0.);
  vec3 f=a0.xyz;float s=.40-f.x;                                   // distance back from the nose
  float amp=mix(.010,.055,uSwim),ph=uT*mix(4.,11.,uSwim);f.y+=0.;
  vec2 q=f.xy;q.y+=amp*sin(s*7.-ph)*s*1.6;q.x+=.18*uSwim*(uT-${tMov.toFixed(3)})-.02;
  vec2 fr=vec2(a0.w,a1.w)-.5;q+=fr*(1.-uFish)*1.1;q=rot(-.06)*q*uFs;
  vec2 A=vec2(q.x/.8889,q.y/.5),B=a1.xy;float k=clamp(uMorph*1.5-.5*a0.w,0.,1.);k=k*k*(3.-2.*k);
  vec2 P=mix(A,B,k);P+=.35*sin(3.14159*k)*vec2(fr.y,-fr.x);
  // the remembered pattern: the same few places light in the same order, again and again
  float memo=0.;for(int i=0;i<7;i++){float n=float(i);vec2 o=vec2(.33-.085*n,.030*sin(n*2.2+.5));float tm=mod(uMemo*2.1-n*.12,1.);memo+=exp(-dot(f.xy-o,f.xy-o)/.00022)*exp(-tm*4.5);}memo*=step(0.,uMemo)*(1.-k);
  float eyeP=exp(-dot(f.xy-vec2(.315,.022),f.xy-vec2(.315,.022))/.00005);
  float edge=pow(abs(sin(a0.z*1.5708)),1.)*.0+pow(1.-abs(a0.z),2.)*.7+.25;
  size=1.35+.7*a1.w+memo*1.6;
  col=mix(rgb(40,170,190),rgb(110,240,215),a1.w)*edge*(.35+.9*pow(a1.w,3.))*uFish*(1.-k)+mix(rgb(60,150,200),rgb(150,225,255),a1.z)*a1.z*(.55+.9*pow(a1.w,3.))*1.35*k;
  col+=rgb(255,206,130)*memo*2.6*uFish*(.4+a1.w)+vec3(1.,.95,.85)*eyeP*3.*uFish*(1.-k);
  return vec4(P,0.,1.);
}`,
    }],
    glsl: `
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);
  vec3 col=mix(rgb(6,44,58),rgb(2,8,16),ss(0.,.95,length(p-vec2(-.1,.05))));
  col=mix(col,mix(rgb(7,20,36),rgb(2,4,10),ss(0.,.8,length(p-vec2(-.18,.0)))),uMorph);
  float ray=pow(fbm(vec2(p.x*2.4+p.y*.4+t*.05,1.)),3.)*ss(-.3,.6,p.y);col+=rgb(20,120,130)*ray*.35*(1.-uMorph);
  col+=vec3(.6,.9,.9)*starLayer(p+vec2(-.01,.015)*t,11.,.35,1.6,12.,.3)*.16*(1.-uMorph);
  // the touch: a ripple where something meets the nerve
  float e=uTouch;vec2 tp=uTip*(1.+.05*uT);float r=length(p-tp);
  if(e>-.5&&e<1.6){vec2 o=tp+vec2(.07,.055)*max(-e*2.,0.)+vec2(.004);float l=length(p-o);col+=rgb(255,214,140)*(3.*exp(-l*l/.00004)+.25*exp(-l*45.))*ss(-.5,-.3,e)*(1.-ss(.2,.7,e))*uNerve;
    if(e>0.)for(int i=0;i<3;i++){float w=r-(e-float(i)*.10)*.42;col+=rgb(255,220,160)*step(float(i)*.10,e)*(1.1*exp(-w*w*160000.)+.10*exp(-abs(w)*60.))*exp(-e*3.6)*(1.-.25*float(i));}
    if(e>0.)col+=rgb(255,226,180)*exp(-e*10.)*(1.5*exp(-r*r/.00025)+.35*exp(-r*26.));}
  // the cell body at the root answers
  vec2 rt=uRoot*(1.+.05*uT);float l=length((p-rt)*vec2(1.,1.15));float fire=exp(-pow((e-.66)/.09,2.));
  col+=mix(rgb(40,160,170),rgb(190,255,230),fire)*(.55*exp(-l*l/.0011)+.10*exp(-l*16.))*uNerve*(1.+fire*4.);
  return col;
}`,
    post: () => ({ bloom: 1.05, thr: 0.55, grain: 0.032, vig: 0.6 }),
  });
})();
