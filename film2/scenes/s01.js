// Scene 01 — The hook. Frame one is already moving: a vast luminous iris, and we fall into it. On "how did
// everything" we plunge through nested worlds — a galaxy, a star, a living planet, a cell, an atom — each hidden in
// the heart of the last. On "nothing" the whole lot implodes to one trembling point in black. On "and become us?"
// the point bursts, and its light gathers into a human face looking straight at the viewer.
(() => {
  const C = FILM.cue(0), D = C.dur, ss = FILM.ss, win = FILM.win, L = FILM.lerp;
  const tAll = C.w('everything'), tNo = C.w('nothing'), tAnd = C.w('and'), tUs = C.w('us');
  const tImp = tNo - 0.10;                     // the implosion lands on "nothing"
  // continuous zoom: z counts worlds passed; it starts fast, breathes on the first image, then accelerates
  const zoom = (t) => 0.16 + 0.42 * t + 4.35 * Math.pow(FILM.clamp((t - 0.42) / (tImp - 0.42)), 1.35);
  const cam = (t) => { // settle on the face; at the end aim at one eye, then dash into it
    const k = 0.8 * FILM.easeOut(ss(tAnd, tUs + 0.1, t)) + 0.2 * ss(tAnd, D - 0.2, t), a = ss(D - 0.46, D - 0.14, t), e = Math.pow(FILM.clamp((t - (D - 0.33)) / 0.33), 2.4), E = FILM.EYE, y = E[1] + 0.0228;
    return FILM.camera([L(0.05 * (1 - k), -E[0], a), L(-0.05, y, a), L(L(3.1, 2.4, k), 0.42, e)], [L(0, -E[0], a), L(-0.12, y, a), 0], 30); };
  const nod = (t) => Math.sin(Math.PI * FILM.easeInOut(FILM.clamp((t - tUs + 0.1) / (D - 0.42 - tUs + 0.1)))); // a small tilt of the head while it looks at us
  const Hd = FILM.pts('head');
  FILM.scene(0, {
    view: (t) => ({ h: L(1.45, 1.22, ss(tImp, tAnd, t)) }),
    U: (t) => {
      const c = cam(t);
      return {
        uZ: zoom(Math.min(t, tImp)), uImp: ss(tImp - 0.16, tImp + 0.02, t), uDot: ss(tImp - 0.05, tImp + 0.05, t) * (1 - ss(tAnd - 0.02, tAnd + 0.06, t)),
        uBurst: t - tAnd, uVP: c.vp, uModel: FILM.mat.chain(FILM.mat.trans(0, 0.02, 0), FILM.mat.rotZ(-0.045 * nod(t)), FILM.mat.rotY(L(-0.5, 0, FILM.easeOut(ss(tAnd, tUs + 0.1, t))) + 0.10 * nod(t)), FILM.mat.rotX(0.035 * nod(t))), uCamPos: c.eye,
        uForm: FILM.easeOut(FILM.clamp((t - tAnd) / 0.62)), uEye: ss(tUs - 0.10, tUs + 0.10, t) * (1 - FILM.win(t, tUs + 0.66, tUs + 0.73, tUs + 0.76, tUs + 0.92)), uWind: ss(tUs - 0.35, tUs + 0.5, t), uSweep: L(-0.9, 0.9, ss(tUs + 0.05, D - 0.2, t)), uOut: ss(D - 0.14, D, t),
      };
    },
    layers: [...[1, 0].map((soft) => ({
      // soft: a faint continuous glow under the grains, from every fifth star
      // every star of the opening, thrown out of one point and gathered into a face
      n: Math.floor(Hd.length / (soft ? 40 : 8)), mb: (t) => (t > tAnd && t < tAnd + 0.62 ? 6 : t > D - 0.36 ? 6 : 2), shutter: 0.8, solid: soft ? { size: 20, bias: 0.06 } : FILM.SOLID, gen: (i) => { const k = i * (soft ? 40 : 8); return Hd.subarray(k, k + 8); },
      glsl: `#define SOFT ${soft}
${FILM.GLSL_EYE}${FILM.GLSL_SKIN}${FILM.GLSL_WIND}
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.5,0.);
  if(uBurst<0.)return vec4(0.);
  vec3 h=hash33(a0.xyz*91.7+a1.w);
  float k=clamp(uForm*1.45-h.x*.45,0.,1.);k=k*k*(3.-2.*k);gSolid=step(.98,k);
  vec4 P=uModel*vec4(a0.xyz,1.);float part=floor(a0.w),li=fract(a0.w);
  vec3 N=normalize(mat3(uModel)*a1.xyz),V=normalize(uCamPos-P.xyz);float nv=dot(N,V);
  if(part>1.5&&k>=1.){vec2 l=lidAt(a0.xyz);if(abs(l.x)<l.y*uEye+.0008)return vec4(0.);}  // the lids part; the eyes are the next layer
  // from the point, outward on a turning shell, then home onto the skin
  vec3 d=normalize(h-.5+1e-3);float r=(.15+1.1*h.y)*(1.-exp(-uBurst*7.));
  float a=(1.-k)*(2.6+2.*h.z);d.xz=rot(a)*d.xz;
  vec3 Q=mix(d*r,P.xyz,k);
  vec3 skin=skinAt(N,nv,li,part);
  if(SOFT==0&&k>=1.){float g=windAt(Q,N,h,uWind,uT);if(g>0.){skin*=g;gSolid=0.;}}
  float dust=.50+1.5*pow(a1.w,9.),tw=1.+.6*sin(uT*5.+h.z*40.)*step(.86,a1.w);
  float sweep=exp(-pow((Q.y+.35*Q.x-uSweep)/.10,2.));skin*=1.+.9*sweep;              // a band of light passes over the face
  vec3 fly=mix(rgb(255,190,110),rgb(110,200,255),step(.5,h.z))*.30;
  vec4 clip=uVP*vec4(Q,1.);
  size=mix(1.9,.94+.75*pow(a1.w,9.),k)*min(2.5/max(clip.w,.1),5.);
  col=mix(fly,skin*dust*tw,k)*mix(1.,step(-.05,nv),k)*(1.+3.*exp(-uBurst*9.));
  col*=ss(-1.02,-.62,a0.y);
  if(SOFT==1){size*=mix(1.,5.5,k);col=k>.6?skin*.085*mix(1.,step(-.05,nv),k)*ss(-1.02,-.62,a0.y):vec3(0.);shape=vec2(0.);}
  return clip;
}`,
    })), FILM.eyeLayer((t) => (t > D - 0.36 ? 5 : 1))],
    mb: (t) => (t < 0.8 ? 5 : t < tImp ? 12 : 1), shutter: 0.75,
    title(ctx, t) {
      // one phrase at a time, large enough to read with the sound off; drawn over the finished picture, so it stays sharp
      const P = [['HOW DID', C.w('how') - 0.06, tAll - 0.05, 104], ['EVERYTHING', tAll - 0.05, C.w('come') - 0.03, 128], ['COME FROM', C.w('come') - 0.03, tImp - 0.02, 104], ['NOTHING', tNo + 0.02, tAnd - 0.06, 62], ['AND BECOME', tAnd + 0.04, tUs - 0.05, 88], ['US?', tUs - 0.05, D + 1, 140]];
      for (const [s, a, b, base] of P) {
        if (t < a || t >= b) continue;
        const hush = s === 'NOTHING', k = FILM.easeOut(FILM.clamp((t - a) / 0.16)), out = 1 - ss(b - 0.05, b, t), tr = hush ? L(0.9, 0.62, k) : 0.15, weight = hush ? 200 : 500;
        // tall frame: never wider than 800 px, so no app button can sit on a letter
        const fit = 800 / (FILM.textWidth(ctx, s, { size: 100, weight, track: hush ? 0.62 : tr }) / 100), size = FILM.VERT ? Math.min(base * (s === 'US?' ? 1.25 : hush ? 0.86 : 1.02), fit) : base;
        const w = FILM.textWidth(ctx, s, { size, weight, track: tr }), sc = hush ? 1 : L(1.3, 1 + 0.06 * (t - a), k), put = () => ctx.fillText(s, -w / 2, 0);
        ctx.save(); ctx.translate(FILM.W / 2, hush ? FILM.pick(676, 1150) : FILM.pick(s === 'US?' ? 990 : 940, s === 'US?' ? 1440 : 1420)); ctx.scale(sc, sc);
        ctx.font = `${weight} ${size}px Sora`; ctx.letterSpacing = `${size * tr}px`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = (hush ? 0.92 * ss(a, a + 0.25, t) : k) * out;
        if (!hush) { ctx.shadowColor = 'rgba(0,0,0,.9)'; ctx.fillStyle = 'rgba(0,0,0,.55)'; for (const q of [90, 54, 54, 26, 26, 10]) { ctx.shadowBlur = q * FILM.scale; put(); } }
        ctx.shadowColor = hush ? 'rgba(255,240,220,.35)' : 'rgba(0,0,0,.35)'; ctx.shadowBlur = (hush ? 14 : 3) * FILM.scale; ctx.fillStyle = '#fffaf1'; put(); ctx.restore();
      }
    },
    glsl: `
// ---- the nested worlds. q is centred, |q|~1 at the screen edge; each leaves a dark or bright heart for the next
vec3 wIris(vec2 q,float t){
  float r=length(q),a=atan(q.y,q.x);vec2 d=q/max(r,1e-4);
  float pup=.235+.012*sin(t*5.);
  float f1=fbm3o(vec3(d*9.,r*2.2+1.),4),f2=fbm3o(vec3(d*26.,r*3.),3);
  float fib=pow(1.-abs(2.*f2-1.),2.5)*.9+.5*f1;
  float crypt=ss(.52,.7,fbm3o(vec3(d*4.5,r*5.),3));
  float x=ss(pup,.95,r);
  float f3=pow(1.-abs(2.*fbm3o(vec3(d*48.,r*4.+5.),2)-1.),3.);
  vec3 c=mix(rgb(232,120,30),rgb(24,140,150),ss(.10,.45,x+.45*(f1-.5)));
  c=mix(c,rgb(16,62,128),ss(.5,1.,x+.3*(f1-.5)));
  c*=(.05+.62*fib+.38*f3)*(1.-.75*crypt)*(1.+.9*exp(-pow((r-pup-.10)/.022,2.)))*.95;
  c+=rgb(255,214,140)*pow(fib,4.)*f3*.9*ss(.7,.1,x);
  c*=.55+.6*ss(-.9,.7,dot(q,vec2(-.5,.8)));
  c*=ss(pup-.008,pup+.035,r);
  c*=1.-.93*ss(.86,1.02,r);                                      // limbal ring
  c+=rgb(150,170,190)*.12*ss(1.02,1.2,r)*(.6+.4*f1);              // sclera at the far corners
  vec2 g=q-vec2(-.33,.27);float ga=atan(q.y,q.x),gb=(r-.40-.02*cos(3.*ga))/.055;c+=vec3(1.,.96,.9)*1.5*ss(1.,.55,abs(gb))*win(ga,1.92,2.12,2.52,2.78)*(.55+.45*fbm(q*9.));
  c+=vec3(.6,.8,1.)*.14*ss(.09,.0,length((q-vec2(.36,-.31))*vec2(1.,1.6)));
  return c;}
vec3 wGalaxy(vec2 q,float t){
  q=rot(-.5)*q;q.y*=1.55;q=rot(t*.5)*q;float r=length(q),a=atan(q.y,q.x);
  float ph=2.*a+7.5*log(r+.04);float arm=pow(.5+.5*cos(ph),2.);
  float n=fbm(q*7.+3.),dust=ss(.45,.75,fbm(q*11.+vec2(ph*.12,0.)))*(.5+.5*cos(ph-1.1));
  float disc=exp(-r*2.7);
  vec3 c=(mix(rgb(120,160,255),rgb(255,120,190),ss(.5,.75,n))*arm*1.5+rgb(180,160,220)*.25)*disc*(.35+1.3*n);
  c+=rgb(255,220,165)*(1.7*exp(-r*r*26.)+.55*exp(-r*7.));c*=1.-.75*dust*ss(.08,.25,r);
  c+=vec3(.9,.93,1.)*starLayer(q,26.,.5,2.4,4.,0.)*.8;
  return c;}
vec3 wStar(vec2 q,float t){
  float r=length(q);vec2 d=q/max(r,1e-4);float R=.62;
  vec3 c=vec3(0.);
  if(r<R){vec3 n=vec3(q/R,sqrt(max(1.-r*r/(R*R),0.)));float g=ridge3(n*5.+vec3(0,0,t*1.2),4),f=fbm3o(n*13.-t,3);
    c=mix(rgb(190,40,8),rgb(255,150,40),ss(.25,.7,g));c=mix(c,rgb(255,240,190),pow(ss(.4,.9,g*.6+f*.5),2.));c*=(.55+.9*n.z)*1.35;}
  float h=max(r-R,0.),fl=fbm3o(vec3(d*3.5,h*3.-t*1.6),4);
  c+=rgb(255,120,40)*(exp(-h*20.)*1.1+pow(fl,2.)*2.6*exp(-h*5.))*step(R,r);
  return c;}
vec3 wEarth(vec2 q,float t){
  float r=length(q),R=.7;vec3 c=vec3(.9,.95,1.)*starLayer(q,18.,.35,2.,8.,0.)*step(R,r);
  if(r<R){vec3 n=vec3(q/R,sqrt(max(1.-r*r/(R*R),0.)));vec3 m=n;m.xz=rot(t*.35+.6)*m.xz;
    float h=fbm3o(m*2.3+2.7,5),land=ss(.52,.55,h);
    vec3 g=mix(mix(rgb(6,38,92),rgb(12,96,150),ss(.38,.52,h)),mix(rgb(60,96,42),rgb(150,120,72),ss(.55,.68,h)),land);
    float a=atan(q.y,q.x),sw=.5+.5*sin(3.*a+9.*log(r+.05)-t*3.);          // a storm turning at the centre
    float cl=ss(.5,.72,fbm3o(m*3.4+vec3(0,0,t*.1)+fbm3l(m*5.)*.7,4));float sf=fbm(rot(2.6*log(r+.05))*q*vec2(9.,5.)+t);cl=mix(cl,ss(.32,.85,sw*.24+sf*.86)*ss(.012,.05,r),ss(.46,.16,r));
    float l=max(dot(n,normalize(vec3(-.5,.45,.75))),0.);
    c=mix(g,vec3(.93,.96,1.),cl*.9)*(.03+1.25*l)+rgb(90,180,255)*pow(1.-n.z,3.)*1.3*(.25+l);}
  c+=rgb(70,150,255)*exp(-max(r-R,0.)*16.)*.55*step(R,r)*(.5+.5*dot(q/r,vec2(-.7,.7)));
  return c;}
vec3 wCell(vec2 q,float t){
  float r=length(q);vec2 d=q/max(r,1e-4);
  vec3 c=mix(rgb(4,60,72),rgb(3,16,38),ss(.2,1.2,r))*(.6+.8*fbm(q*5.+t));
  float w=.72+.03*sin(atan(q.y,q.x)*5.+t*4.)+.04*(fbm(d*3.+t)-.5),m=r-w;
  c+=rgb(70,240,200)*(exp(-m*m*900.)*1.5+.22*step(m,0.)*(.4+r));
  float fil=pow(1.-abs(2.*fbm(q*4.+vec2(t*.5,0.))-1.),7.);c+=rgb(190,255,120)*fil*.9*step(m,0.);
  for(int i=0;i<7;i++){float f=float(i);vec2 o=(.36+.13*hash11(f))*vec2(cos(f*.9+t*.8),sin(f*.9+t*.8));vec2 e=rot(f)*(q-o)*vec2(1.,2.1);float l=length(e);
    c+=mix(rgb(255,130,80),rgb(255,80,160),hash11(f+4.))*(exp(-pow((l-.075)/.012,2.))*1.1+.28*ss(.08,.05,l)*(1.+sin(e.x*160.)));}
  float nu=length(q)-.215;c=mix(c,rgb(70,26,120)*(.5+.9*fbm(q*14.)),ss(.01,-.01,nu)*.85);c+=rgb(190,130,255)*exp(-nu*nu*2200.)*1.3;
  return c;}
vec3 wAtom(vec2 q,float t){
  float r=length(q);vec3 c=rgb(20,40,110)*.5*exp(-r*2.)+rgb(120,190,255)*.05*pow(fbm(q*8.),2.);
  for(int i=0;i<4;i++){float f=float(i);vec2 e=rot(f*.785+.2)*q;e.y*=2.9;float l=length(e)-(.62+.08*f);
    c+=mix(rgb(90,220,255),rgb(190,120,255),f/3.)*exp(-l*l*5200.)*1.1;float a=t*(9.+f)+f*2.;vec2 p=(.62+.08*f)*vec2(cos(a),sin(a));c+=vec3(.8,.95,1.)*2.5*exp(-dot(e-p,e-p)*900.);}
  c+=rgb(255,200,140)*(3.*exp(-r*r*340.)+.5*exp(-r*9.));
  return c;}
vec3 world(int i,vec2 q,float t){return i==0?wIris(q,t):i==1?wGalaxy(q,t):i==2?wStar(q,t):i==3?wEarth(q,t):i==4?wCell(q,t):wAtom(q,t);}
vec3 scene(vec2 p,vec2 uv){
  float t=uT;vec3 col=vec3(0.);
  if(uImp<1.){
    // the implosion pulls the picture into the centre
    float pull=1.+uImp*uImp*26.;
    vec2 q=p*1.32*pull;q=rot(.35*uZ+uImp*2.2)*q;
    float zi=floor(uZ),zf=uZ-zi;int i=int(zi);
    const float S=6.2;                                            // each world is 6.2 times deeper than the last
    float s=pow(S,-zf);vec2 qo=q*s;
    float inner=length(qo)*S;
    float m=ss(1.25,.7,inner)*ss(.02,.45,zf);
    if(m<1.)col+=world(i,qo,t)*(1.-m)*mix(1.,.55,ss(.6,1.,zf));
    if(m>0.&&i<5)col+=world(i+1,qo*S,t)*m;
    col*=ss(1.9*1.32,.3,length(q)/1.)*1.;                         // the edge of the collapsing picture
    // radial light streaks that thicken with speed
    float r=length(p);vec2 d=p/max(r,1e-4);float sp=ss(.8,2.1,t);
    float ray=pow(vnoise3(vec3(d*42.,t*9.)),9.)*2.4+pow(vnoise3(vec3(d*90.,t*14.)),12.)*3.;
    col+=mix(rgb(140,200,255),rgb(255,190,130),vnoise(d*4.))*ray*sp*ss(.12,.75,r)*(1.-uImp);
    col*=1.-ss(.55,1.,uImp)*.0;
    float ig=ss(0.,.55,uImp)*(1.-ss(.9,1.,uImp));col+=ig*(vec3(1.,.95,.88)*14.*exp(-r*r/mix(.012,.0003,uImp))+rgb(130,170,255)*.8*exp(-r/mix(.16,.02,uImp)));
  }
  // "nothing": black, and one point that has not gone out; faint rings of disturbed space around it
  float r=length(p);
  if(uDot>0.){float br=1.+.25*sin(t*31.)*sin(t*17.);
    col+=uDot*(vec3(1.,.93,.84)*7.*exp(-r*r/.0000075)*br+rgb(255,190,130)*.10*exp(-r/.018)*br);
    col+=uDot*rgb(120,160,255)*.012*exp(-r*5.)*(.5+.5*sin(r*150.-t*16.));}
  // the burst
  if(uBurst>0.){float e=uBurst;
    col+=vec3(1.,.9,.78)*9.*exp(-e*17.)*exp(-r*r/(.004+.5*e*e));
    float w=r-1.5*(1.-exp(-e*3.4));col+=rgb(255,200,150)*1.6*exp(-w*w*6000.)*exp(-e*6.);
    vec3 bg=mix(rgb(20,46,86),rgb(6,8,20),ss(.0,.75,length(p-vec2(.16,.05))));col+=bg*.55*ss(.1,.6,e);
    col+=vec3(.85,.92,1.)*starLayer(p*(1.-.06*e),15.,.3,1.7,11.,.2)*.35*ss(.15,.7,e);
    col+=vec3(.75,.9,1.)*pow(uOut,2.)*(2.4*exp(-r*11.)+.35*exp(-r*2.5));}
  return col;
}`,
    post: (t) => ({ bloom: 1.05, thr: 0.75, expo: 1.05, grain: 0.028, vig: t < tImp ? 0.5 : 0.65, ca: t < tImp ? 0.004 + 0.02 * ss(0.7, tImp, t) : 0.012 * Math.exp(-Math.max(t - tAnd, 0) * 6), streak: t > tAnd ? 0.9 * Math.exp(-(t - tAnd) * 6) : 0, sthr: 2.0, sat: 1.12 }),
  });
})();
