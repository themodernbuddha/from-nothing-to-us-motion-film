// Scene 14 — Then minds. Thought sparks inside the head and reaches out as a living cloud: jagged for fear, two joined
// rings for trust, a falling veil for grief, an opening bloom for joy; on "imagine" it becomes a hand, a tree, a world
// that does not exist. On "ask why" the head turns to face us, and we fall into its eye.
(() => {
  const C = FILM.cue(13), D = C.dur, ss = FILM.ss, L = FILM.lerp, mat = FILM.mat;
  const tM = C.w('minds'), tAble = C.w('able'), W = ['fear', 'trust', 'grief', 'joy'].map((w) => C.w(w)), tIm = C.w('imagine'), tAnd = C.w('and'), tWhy = C.w('why');
  const at = [...W.map((x) => x - 0.10), tIm - 0.08, tIm + 0.30, tIm + 0.66]; // when each form arrives
  const state = (t) => { let s = 0; for (let i = 1; i < at.length; i++) s += FILM.easeInOut(ss(at[i] - 0.06, at[i] + (i < 4 ? 0.34 : 0.22), t)); return s; };
  const COL = [[1, 0.10, 0.05], [1, 0.55, 0.16], [0.09, 0.22, 1], [1, 0.62, 0.10], [1, 0.60, 0.36], [0.42, 0.9, 0.28], [0.50, 0.32, 1]];
  const tint = (t) => { const s = state(t), i = Math.min(5, Math.floor(s)), f = s - i; return COL[i].map((c, k) => L(c, COL[i + 1][k], f)); };
  const turn = (t) => FILM.easeInOut(ss(tAnd - 0.2, tWhy + 0.12, t)), dash = (t) => Math.pow(FILM.clamp((t - (D - 0.42)) / 0.42), 2.4);
  const pan = (t) => FILM.easeInOut(ss(tM + 0.2, W[0] + 0.1, t));
  const model = (t) => { const k = turn(t), p = pan(t), mood = state(t), s = ss(W[0] - 0.3, W[0], t); const tilt = s * (1 - k) * (-0.05 * Math.exp(-Math.pow(mood - 0, 2) * 4) + 0.17 * Math.exp(-Math.pow(mood - 2, 2) * 4) - 0.13 * Math.exp(-Math.pow(mood - 3, 2) * 4) - 0.10 * Math.exp(-Math.pow(mood - 5, 2) * 0.5)); return mat.chain(mat.trans(L(FILM.pick(-0.34 - 0.40 * p, -0.02 - 0.03 * p), 0, k), 0.02 - FILM.pick(0, 0.16) * p * (1 - k), 0), mat.rotY(L(Math.PI / 2 - 0.06 + 0.015 * Math.sin(0.5 * t) - 0.12 * p, 0, k)), mat.rotX(tilt)); };
  const cam = (t) => { const k = turn(t), a = ss(D - 0.60, D - 0.22, t), e = dash(t), E = FILM.EYE, y = E[1] + 0.02; return FILM.camera([L(0, -E[0], a), L(L(-0.12, -0.05, k), y, a), L(L(3.35, 2.2, k), 0.40, e)], [L(0, -E[0], a), L(L(-0.16, -0.07, k), y, a), 0], 30); };
  const Hd = FILM.pts('head'), Hn = FILM.pts('hand'), N = 26000, CC = FILM.pick([0.66, 0.0, 0], [0.10, 0.80, 0]);
  // a tree for the imagination, grown in three dimensions
  const R = FILM.rng(1414), tree = [];
  (function grow(p, d, len, w, k) { const q = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len], n = Math.ceil(len * 900 * (k < 2 ? 2.6 : 1)); for (let i = 0; i < n; i++) { const u = R(); tree.push([p[0] + (q[0] - p[0]) * u + FILM.gauss(R) * w, p[1] + (q[1] - p[1]) * u + FILM.gauss(R) * w * 0.4, p[2] + (q[2] - p[2]) * u + FILM.gauss(R) * w, k / 7]); } if (k >= 6) { for (let i = 0; i < 9; i++) tree.push([q[0] + FILM.gauss(R) * 0.022, q[1] + FILM.gauss(R) * 0.018, q[2] + FILM.gauss(R) * 0.022, 1]); return; } const m = k < 1 ? 4 : R() < 0.4 ? 3 : 2; for (let i = 0; i < m; i++) { const a = R() * 6.28, s = 0.42 + 0.3 * R(); let e = [d[0] + Math.cos(a) * s, d[1] * 0.9 + 0.16, d[2] + Math.sin(a) * s]; const l = Math.hypot(...e); e = e.map((v) => v / l); grow(q, e, len * (0.70 + 0.12 * R()), w * 0.62, k + 1); } })([0, -0.42, 0], [0, 1, 0], 0.21, 0.013, 0);
  // the web of thought inside the skull
  const nodes = Array.from({ length: 150 }, () => { let p; do p = [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]; while (Math.hypot(...p) > 1); return [p[0] * 0.22, 0.15 + p[1] * 0.24, -0.04 + p[2] * 0.29]; });
  const links = []; nodes.forEach((a, i) => nodes.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), j]).sort((x, y) => x[0] - y[0]).slice(1, 5).forEach(([, j]) => { if (j > i) links.push([a, nodes[j]]); }));
  FILM.scene(13, {
    view: (t) => ({ h: L(L(1.32, 1.66, pan(t)), 1.34, turn(t)), y: L(L(0.03, 0.06, pan(t)), -0.12, turn(t)) }),
    U: (t) => {
      const c = cam(t), m = model(t), col = tint(t), k = turn(t), on = ss(W[0] - 0.35, W[0] + 0.05, t) * (1 - ss(tIm + 0.1, tIm + 0.5, t));
      const src = FILM.m4.apply(m, [0, 0.16, 0.36]);
      return {
        uVP: c.vp, uModel: m, uCamPos: c.eye, uFocus: L(3.35, 2.1, k), uAper: 2 * (1 - dash(t)), uLight: [0.7 - 0.9 * k, 0.45, 0.6], uSize: 1.35 * (1 + 0.55 * k) * (1 + 4 * dash(t)), uAmt: 0.95,
        uCol: [L(L(0.10, col[0] * 0.55, on), 1.0, k), L(L(0.36, col[1] * 0.55 + 0.05, on), 0.46, k), L(L(0.62, col[2] * 0.55 + 0.08, on), 0.14, k)], uRim: [L(L(0.32, col[0], on * 0.75), 0.16, k), L(L(0.80, col[1] + 0.15, on * 0.75), 0.62, k), L(L(1.0, col[2] + 0.2, on * 0.75), 1.0, k)].map((v) => v * (1 - 0.45 * k)),
        uEye: ss(tWhy - 0.25, tWhy - 0.02, t), uThink: ss(0.0, tM + 0.35, t) * (1 - k), uTint: col, uS: state(t), uBorn: FILM.easeOut(ss(tAble - 0.1, W[0] + 0.1, t)), uGone: FILM.easeIn(ss(tAnd - 0.12, tWhy - 0.05, t)), uSrc: src.slice(0, 3), uCC: CC, uCo: FILM.pick([0.355, 0.09], [0.056, 0.535]), uEnd: ss(D - 0.10, D, t), uTurn: k,
      };
    },
    layers: [...[1, 0].map((soft) => ({
      n: Math.floor(Hd.length / (soft ? 40 : 8)), mb: (t) => (t > D - 0.5 ? 6 : t > tAnd - 0.25 ? 8 : 1), shutter: 0.8, solid: soft ? { size: 20, bias: 0.06 } : FILM.SOLID, gen: (i) => { const k = i * (soft ? 40 : 8); return Hd.subarray(k, k + 8); },
      glsl: `#define SOFT ${soft}
${FILM.GLSL_EYE}${FILM.GLSL_SKIN}${FILM.GLSL_WIND}
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.5,0.);
  vec4 P=uModel*vec4(a0.xyz,1.);float part=floor(a0.w),li=fract(a0.w);
  vec3 N=normalize(mat3(uModel)*a1.xyz),V=normalize(uCamPos-P.xyz);float nv=dot(N,V);if(nv<-.05)return vec4(0.);
  if(part>1.5&&uEye>0.){vec2 l=lidAt(a0.xyz);if(abs(l.x)<l.y*uEye+.0008)return vec4(0.);}
  float g=0.;if(SOFT==0&&uTurn>.4){g=windAt(P.xyz,N,hash33(a0.xyz*91.7+a1.w),ss(.6,1.,uTurn),uT);if(g>0.)gSolid=0.;}
  vec4 clip=uVP*P;float rim=pow(1.-abs(nv),2.2)*(.35+.65*ss(-.75,.1,N.y)),lam=max(dot(N,normalize(uLight)),0.);
  vec3 side=mix(uCol,uRim,clamp(rim*1.4,0.,1.))*(.03+.50*lam*lam+1.05*rim)*li*1.7;
  vec3 c=mix(side,skinAt(N,nv,li,part),uTurn)*ss(-1.02,-.62,a0.y);if(g>0.)c*=g;
  float near=min(2.5/max(clip.w,.1),5.);
  if(SOFT==1){size=5.4*near;col=c*.085;shape=vec2(0.);return clip;}
  size=(.94+.75*pow(a1.w,9.))*near*1.08;col=c*(.50+1.5*pow(a1.w,9.))*(1.+.35*sin(uT*3.+a1.w*60.)*step(.8,a1.w));
  return clip;
}` })),
      FILM.eyeLayer((t) => (t > D - 0.5 ? 5 : 1)), {
        n: links.length * 34, gen: (i, Q) => { const [a, b] = links[Math.floor(i / 34)], u = ((i % 34) + Q()) / 34; return [L(a[0], b[0], u), L(a[1], b[1], u), L(a[2], b[2], u), u, Math.floor(i / 34) * 0.618 % 1, Q(), Q(), 0]; },
        glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.3,0.);if(uThink<=0.)return vec4(0.);
  float tm=fract(uT*(.5+.5*a1.x)+a1.x*7.),pu=exp(-pow((a0.w-tm*1.4)/.10,2.));float wave=ss(0.,.3,uThink*1.5-length(a0.xyz-vec3(0,.05,.3)));
  size=.95+1.6*pu+1.4*exp(-pow(min(a0.w,1.-a0.w)/.04,2.));
  col=(mix(rgb(70,200,255),uTint*1.2,.45)*(.16+2.2*pu)+vec3(.8,.95,1.)*.35*exp(-pow(min(a0.w,1.-a0.w)/.04,2.)))*wave*uThink;
  return uVP*uModel*vec4(a0.xyz,1.);
}` }, {
        // the reaching cloud; a0 = hand point and its light, a1 = tree point and its height in the branching
        n: N, mb: (t) => (t > W[0] && t < tWhy ? 3 : 1), shutter: 0.8,
        gen: (i, Q) => { const k = i * 8, n = [Hn[k + 4], Hn[k + 5], Hn[k + 6]], c = Math.cos(0.5), s = Math.sin(0.5), nz = -n[0] * s + n[2] * c, sh = nz < -0.1 ? 0 : 0.10 + 0.55 * Math.max(0, -0.5 * n[0] + 0.55 * n[1] + 0.6 * n[2]) + 0.9 * Math.pow(1 - Math.abs(nz), 2.2), T = tree[Math.floor(Q() * tree.length)]; const z = FILM.pick(0.86, 0.66); return [(Hn[k] * c + Hn[k + 2] * s) * z, (Hn[k + 1] + 0.05) * z, (-Hn[k] * s + Hn[k + 2] * c) * z, sh * Math.min(1, Math.max(0, (Hn[k + 1] + 0.75) * 3)), T[0] * 1.05, T[1] * 1.02 + 0.02, T[2] * 1.05, T[3]]; },
        glsl: `
vec3 sph(vec3 h){float z=h.x*2.-1.,a=h.y*6.28318;return vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z);}
// each form returns a position (xyz) and brightness (w)
vec4 form(int i,vec3 h,vec3 g,float t){
  if(i==0){vec3 d=sph(h);float n=pow(vnoise3(d*4.2+vec3(0,0,t*2.6)),3.),j=vnoise3(d*13.+t*7.);float r=.16+.40*n+.05*j;return vec4(d*r,.35+2.2*n);}              // fear: spikes, trembling
  if(i==1){float s=h.x<.5?1.:-1.,a=h.y*6.28318+t*.7*s,b=g.x*6.28318,q=.026*sqrt(g.y);vec3 c=vec3((.215+q*cos(b))*cos(a),(.215+q*cos(b))*sin(a),q*sin(b));if(s<0.)c=c.xzy;c.x+=s*.107;c.yz=rot(-.62)*c.yz;c.xz=rot(.35+.18*sin(t*.9))*c.xz;c.xy=rot(.22)*c.xy;return vec4(c*1.12,.42+1.1*pow(.5+.5*sin(a*3.-t*4.*s),4.));} // trust: two linked rings
  if(i==2){float x=(h.x*2.-1.)*.36,f=fract(h.y-t*.16);float y=.30-.62*f*f-.05*cos(x*9.);return vec4(x*(1.-.25*f)+.02*sin(f*9.+x*14.+t),y,.13*sin(x*7.+f*3.+t*.6)+.02*(g.x-.5),(.18+1.2*pow(vnoise(vec2(x*26.,f*1.5)),2.))*(1.-f*.85));}   // grief: a veil that keeps falling
  if(i==3){float n=floor(h.x*110.),z=1.-2.*(n+.5)/110.,a=n*2.39996+t*.35;vec3 d=vec3(sqrt(1.-z*z)*cos(a),z,sqrt(1.-z*z)*sin(a));float k=pow(h.y,.55),tip=step(.66,g.z),len=.40*(.82+.18*sin(n*1.7+t*3.5));vec3 q=d*len*(tip>.5?1.:k);q+=sph(vec3(fract(g.y*17.13+h.y*5.7),fract(g.x*23.7+h.z*9.1),0.))*(tip>.5?.017*pow(fract(g.x*41.3+h.y*3.),.45):.002);q.y+=.03*sin(t*2.6);return vec4(q,tip>.5?1.5:.30+.5*k);}   // joy: a burst of rays, bright at every tip
  if(i==4){vec3 q=a0.xyz;q.y+=.02*sin(t*2.);return vec4(q,a0.w*1.15);}
  if(i==5){vec3 q=a1.xyz;q.xz=rot(t*.5)*q.xz;q.x+=.012*sin(t*2.+q.y*8.)*(q.y+.4);return vec4(q,.30+1.0*a1.w*g.y);}
  vec3 d=sph(h);if(g.x<.55){float l=max(dot(d,normalize(vec3(-.6,.5,.55))),0.),band=.6+.4*sin(d.y*16.+vnoise(d.xy*5.)*2.);return vec4(d*.24,(d.z<-.05?0.:(.04+1.2*l*band+.5*pow(1.-abs(d.z),3.))));}
  float a=h.y*6.28318+t*.4,r=.31+.17*h.x;r+=step(.395,r)*step(r,.41)*.02;vec3 q=vec3(r*cos(a),0.,r*sin(a));q.yz=rot(-.34)*q.yz;q.xy=rot(.30)*q.xy;float hid=(length(q.xy)<.24&&q.z<0.)?0.:1.;return vec4(q,.55*hid*(.5+.8*vnoise(vec2(r*90.,1.))));
}
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.45,0.);if(uBorn<=0.||uGone>=1.)return vec4(0.);
  vec3 h=hash33(vec3(a0.xy*171.3,a1.x*93.1+.7)),g=hash33(vec3(a1.yz*133.7,a0.z*77.+3.1));
  int i=int(min(floor(uS),5.));float f=uS-float(i);float k=clamp(f*1.5-.5*h.z,0.,1.);k=k*k*(3.-2.*k);
  vec4 A=form(i,h,g,uT),B=k>0.?form(i+1,h,g,uT):A,F=mix(A,B,k);
  F.xyz+=(g-.5)*.34*sin(3.14159*k);
  vec3 P=uCC+F.xyz*1.12;
  // born as a stream from the forehead; at the end, drawn back into the turning head
  float b=clamp(uBorn*1.6-.6*g.x,0.,1.);b=b*b*(3.-2.*b);vec3 mid=mix(uSrc,uCC,.5)+vec3(0.,.16+.1*(h.y-.5),0.);
  vec3 S=mix(mix(uSrc,mid,b),mix(mid,P,b),b);
  float o=clamp(uGone*1.5-.5*g.y,0.,1.);S=mix(S,uSrc+sph(h)*.03*g.x,o*o);
  size=1.25+.75*g.z;
  col=(uTint*1.5+.10)*F.w*(.35+1.3*pow(g.z,3.))*mix(1.6,1.,b)*(1.-ss(.3,.95,o))*1.15;
  return uVP*vec4(S,1.);
}` }],
    draw(ctx, t) {
      // threads of attention from the forehead to the cloud
      const a = ss(tAble, W[0], t) * (1 - ss(tAnd - 0.15, tAnd + 0.1, t)); if (a <= 0) return;
      ctx.globalCompositeOperation = 'lighter'; const c = cam(t), s = FILM.project(c.vp, FILM.m4.apply(model(t), [0, 0.16, 0.37]).slice(0, 3)), e = FILM.project(c.vp, CC), col = tint(t).map((v) => Math.round(255 * Math.pow(FILM.clamp(v * 0.8 + 0.2), 0.6))).join(',');
      for (let j = 0; j < 7; j++) {
        const w = 90 * Math.sin(t * 0.8 + j * 1.7) - 40, X = e[0] - FILM.pick(150, 0) + FILM.pick(26, 90) * Math.cos(j * 2.1 + t), Y = e[1] + FILM.pick(130, 26) * Math.sin(j * 1.9 + t * 0.6) + FILM.pick(0, 150), P = (u) => { const v = 1 - u, mx = (s[0] + X) / 2, my = (s[1] + Y) / 2 + w; return [v * v * s[0] + 2 * u * v * mx + u * u * X, v * v * s[1] + 2 * u * v * my + u * u * Y]; };
        ctx.strokeStyle = `rgba(${col},${0.34 * a})`; ctx.lineWidth = 1.2; ctx.beginPath(); for (let k = 0; k <= 24; k++) { const q = P(k / 24); k ? ctx.lineTo(...q) : ctx.moveTo(...q); } ctx.stroke();
        const q = P((t * 0.9 + j * 0.37) % 1); FILM.dot(ctx, q[0], q[1], 13, col, a);
      }
    },
    overGain: 1.8,
    glsl: `
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);
  vec3 col=mix(rgb(9,24,42),rgb(2,4,10),ss(0.,.85,length(p-vec2(mix(-.30,.16,uTurn),0.))));
  vec2 c=p-uCo;float on=uBorn*(1.-uGone);
  col+=uTint*(.075*exp(-dot(c,c)*7.)+.05*pow(fbm(p*3.+vec2(t*.1,0.)),3.)*exp(-dot(c,c)*3.))*on;
  col+=vec3(.85,.92,1.)*starLayer(p*(1.-.02*t),15.,.25,1.4,14.,.3)*.22;
  // through the pupil: the night sky
  if(uEnd>0.){vec3 s=rgb(4,6,14)*.6+vec3(.9,.92,1.)*(starLayer(p,30.,.35,1.4,3.,.3)+starLayer(p,12.,.2,2.,9.,.2))*.6;col=mix(col,s,uEnd);}
  return col;
}`,
    post: (t) => ({ bloom: 1.0, thr: 0.6, grain: 0.032, vig: 0.62, ca: 0.012 * dash(t) }),
  });
})();
