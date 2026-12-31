// Shared scene helpers: model matrices, cameras, the head pose, and the shader that lights a sculpted point cloud.
(() => {
  const M = FILM.m4, c = Math.cos, s = Math.sin;
  FILM.mat = {
    I: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    rotX: (a) => [1, 0, 0, 0, 0, c(a), s(a), 0, 0, -s(a), c(a), 0, 0, 0, 0, 1],
    rotY: (a) => [c(a), 0, -s(a), 0, 0, 1, 0, 0, s(a), 0, c(a), 0, 0, 0, 0, 1],
    rotZ: (a) => [c(a), s(a), 0, 0, -s(a), c(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    trans: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    scale: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
    chain: (...m) => m.reduce((a, b) => M.mul(a, b)),
  };
  FILM.camera = (eye, tgt, fov = 35, up = [0, 1, 0], near = 0.02, far = 100) => ({ eye, vp: M.mul(M.persp(fov, 16 / 9, near, far), M.lookAt(eye, tgt, up)) });
  // the head in profile, looking right (scenes 13-14)
  FILM.headCam = FILM.camera([0, -0.12, 3.35], [0, -0.16, 0], 30);
  FILM.headPose = (t, tilt = 0, lift = 0) => FILM.mat.chain(FILM.mat.trans(-0.34, 0.02 + lift, 0), FILM.mat.rotY(Math.PI / 2 - 0.06 + 0.015 * Math.sin(0.5 * t)), FILM.mat.rotX(tilt));
  // point cloud: rim-lit, back faces hidden, depth-of-field on distant points
  FILM.GLSL_PC = `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(0.);
  if(uAmt<=0.001)return vec4(0.);
  vec4 P=uModel*vec4(a0.xyz,1.);
  vec3 N=normalize(mat3(uModel)*a1.xyz),V=normalize(uCamPos-P.xyz);
  float nv=dot(N,V);
  if(nv<-.12)return vec4(0.);
  float rim=pow(1.-abs(nv),2.2),lam=max(dot(N,normalize(uLight)),0.);
  float crease=clamp(a0.w*.012,-.5,1.);
  vec4 clip=uVP*P;
  float coc=abs(clip.w-uFocus)*uAper*.25;
  size=uSize*(.75+.5*a1.w)*(1.+coc);
  col=mix(uCol,uRim,clamp(rim*1.4,0.,1.))*(.045+.42*lam*lam+1.15*rim+.16*max(crease,0.))*(.55+.9*pow(a1.w,3.))*uAmt/(1.+coc*coc);
  col*=1.+.35*sin(uT*3.+a1.w*60.)*step(.8,a1.w);
  col*=ss(-1.02,-.72,a0.y);
  shape=vec2(.5,0.);
  return clip;
}`;
})();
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
  const cam = (t) => { const k = FILM.easeOut(ss(tAnd, tUs + 0.3, t)), e = Math.pow(FILM.clamp((t - (D - 0.27)) / 0.27), 2.2); // settle on the face, then dash into its eye
    return FILM.camera([L(0.05 * (1 - k), -0.106, e), L(-0.06, 0.028, e), L(L(3.1, 2.45, k), 0.42, e)], [L(0, -0.106, e), L(-0.13, 0.028, e), 0], 30); };
  const Hd = FILM.pts('head');
  FILM.scene(0, {
    U: (t) => {
      const c = cam(t);
      return {
        uZ: zoom(Math.min(t, tImp)), uImp: ss(tImp - 0.16, tImp + 0.02, t), uDot: ss(tImp - 0.05, tImp + 0.05, t) * (1 - ss(tAnd - 0.02, tAnd + 0.06, t)),
        uBurst: t - tAnd, uVP: c.vp, uModel: FILM.mat.chain(FILM.mat.trans(0, 0.02, 0), FILM.mat.rotY(L(-0.5, 0, FILM.easeOut(ss(tAnd, tUs + 0.1, t))))), uCamPos: c.eye,
        uForm: FILM.easeOut(FILM.clamp((t - tAnd) / 0.62)), uEye: ss(tUs - 0.12, tUs + 0.06, t), uOut: ss(D - 0.14, D, t),
      };
    },
    layers: [{
      // every star of the opening, thrown out of one point and gathered into a face
      n: Hd.length / 8, mb: (t) => (t > tAnd && t < tAnd + 0.62 ? 7 : t > D - 0.25 ? 18 : 1), shutter: 0.8, gen: (i) => Hd.subarray(i * 8, i * 8 + 8),
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.5,0.);
  if(uBurst<0.)return vec4(0.);
  vec3 h=hash33(a0.xyz*91.7+a1.w);
  float k=clamp(uForm*1.45-h.x*.45,0.,1.);k=k*k*(3.-2.*k);
  vec4 P=uModel*vec4(a0.xyz,1.);
  vec3 N=normalize(mat3(uModel)*a1.xyz),V=normalize(uCamPos-P.xyz);float nv=dot(N,V);
  // from the point, outward on a turning shell, then home onto the skin
  vec3 d=normalize(h-.5+1e-3);float r=(.15+1.1*h.y)*(1.-exp(-uBurst*7.));
  float a=(1.-k)*(2.6+2.*h.z);d.xz=rot(a)*d.xz;
  vec3 Q=mix(d*r,P.xyz,k);
  float rim=pow(1.-abs(nv),2.),lam=max(dot(N,normalize(vec3(-.55,.5,.75))),0.),lam2=max(dot(N,normalize(vec3(.95,.05,.1))),0.);
  vec3 skin=rgb(255,176,96)*lam*lam*.62+rgb(70,190,255)*(lam2*lam2*.75+rim*.5)+rgb(255,214,160)*(.03+.22*clamp(a0.w*.02,0.,1.));
  vec3 fly=mix(rgb(255,190,110),rgb(110,200,255),step(.5,h.z))*.5;
  float face=mix(1.,step(-.05,nv),k);
  vec4 clip=uVP*vec4(Q,1.);
  size=mix(2.2,1.35+.5*a1.w,k)*min(2.5/max(clip.w,.1),5.);
  col=mix(fly,skin*(.5+1.2*a1.w*a1.w),k)*face*(1.+3.*exp(-uBurst*9.));
  vec2 e=vec2(abs(a0.x)-.106,a0.y-.008);float eye=step(.27,a0.z)*ss(.0235,.018,abs(e.y))*ss(.055,.045,abs(e.x));
  col*=1.-eye*k*.9;                                               // the eyes themselves are drawn by the next layer
  col*=ss(-1.02,-.62,a0.y);
  return clip;
}`,
    }, {
      // open eyes: iris fibres, a dark pupil, a catchlight
      n: 9000, mb: (t) => (t > D - 0.25 ? 18 : 1), shutter: 0.8,
      gen: (i, R) => { const side = i % 2 ? 1 : -1, a = R() * 6.2832, u = R(), iris = i % 9 < 7, r = iris ? 0.0095 + 0.0165 * Math.sqrt(u) : 0.027 + 0.03 * u; const x = r * Math.cos(a), y = r * Math.sin(a), open = 0.0225 * (1 - Math.pow(x / 0.06, 2)); return [side * 0.106 + x, 0.008 + y, 0.2685 + Math.sqrt(Math.max(0.0601 * 0.0601 - r * r, 0)), Math.abs(y) < open ? 1 : 0, a, r, R(), iris ? 1 : 0]; },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.4,0.);
  if(uEye<=0.||a0.w<.5)return vec4(0.);
  float lid=ss(uEye*.026-.004,uEye*.026-.007,abs(a0.y-.008));
  vec4 clip=uVP*uModel*vec4(a0.xyz,1.);
  float x=(a1.y-.0095)/.0165,fib=.35+1.2*pow(vnoise(vec2(a1.x*9.,a1.y*90.)),2.);
  vec3 c=a1.w>.5?mix(rgb(255,170,70),rgb(60,175,185),ss(.15,.6,x))*fib*(1.-.75*ss(.75,1.,x))*.42:rgb(200,215,230)*.07;
  vec2 k=vec2(a0.x-sign(a0.x)*.106+.0075,a0.y-.0165);c+=vec3(1.,.97,.92)*1.6*exp(-dot(k,k)/.0000075);
  col=c*lid*(.6+.8*a1.z);
  size=1.25*min(2.5/max(clip.w,.1),7.);
  return clip;
}`,
    }],
    mb: (t) => (t < tImp ? 5 : 1), shutter: 0.75,
    draw(ctx, t) {
      // one phrase at a time, large enough to read with the sound off
      const P = [['HOW DID', C.w('how') - 0.06, tAll - 0.05, 104], ['EVERYTHING', tAll - 0.05, C.w('come') - 0.03, 132], ['COME FROM', C.w('come') - 0.03, tImp - 0.02, 104], ['NOTHING', tNo + 0.02, tAnd - 0.06, 60], ['AND BECOME', tAnd + 0.04, tUs - 0.05, 84], ['US?', tUs - 0.05, D + 1, 132]];
      for (const [s, a, b, size] of P) {
        if (t < a || t >= b) continue;
        const k = FILM.easeOut(FILM.clamp((t - a) / 0.16)), out = 1 - ss(b - 0.05, b, t), hush = s === 'NOTHING';
        ctx.save(); ctx.translate(960, hush ? 676 : s === 'US?' ? 985 : 930); const sc = hush ? 1 : L(1.35, 1 + 0.12 * (t - a), k); ctx.scale(sc, sc);
        if (!hush) FILM.dot(ctx, 0, -size * 0.35, size * 4.2, '0,0,0', 0.55 * k * out);
        FILM.text(ctx, s, 0, 0, { size, weight: hush ? 200 : 400, track: hush ? L(0.9, 0.62, k) : 0.16, align: 'center', alpha: (hush ? 0.85 * ss(a, a + 0.25, t) : k) * out, color: '255,250,242', glow: hush ? 10 : 26 });
        ctx.restore();
      }
    },
    overGain: 1.5, overOcc: 0.8,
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
    col+=vec3(.8,.92,1.)*uOut*uOut*uOut*5.*exp(-r*r/.03);}
  return col;
}`,
    post: (t) => ({ bloom: 1.05, thr: 0.75, expo: 1.05, grain: 0.028, vig: t < tImp ? 0.5 : 0.65, ca: t < tImp ? 0.004 + 0.02 * ss(0.7, tImp, t) : 0.012 * Math.exp(-Math.max(t - tAnd, 0) * 6), streak: t > tAnd ? 0.9 * Math.exp(-(t - tAnd) * 6) : 0, sthr: 2.0, sat: 1.12 }),
  });
})();
// Scene 09 — Stars make new elements. We dive toward a large star (granulated surface, rippling bands), pass
// through glowing internal layers drawn as broad flowing ribbons where CARBON, OXYGEN, IRON light up for a beat;
// the star swells and ripples; on "scattered" it bursts in layered petals of gas and fine particles; one ember
// travels toward camera into Scene 10.
(() => {
  const C = FILM.cue(8), D = C.dur, ss = FILM.ss, win = FILM.win;
  const tNew = C.w('new'), tEl = C.w('elements'), tDied = C.w('died'), tSc = C.w('scattered'), tWorlds = C.w('worlds');
  const tBurst = tSc - 0.05;
  // camera: star radius on screen (in screen-height units), and the interior zoom
  const starR = (t) => {
    const dive = Math.exp(FILM.easeIn(ss(0, 1.25, t)) * 2.6);      // dive toward the surface
    const back = ss(tDied - 0.95, tDied - 0.35, t);                   // pull back out to the swelling star
    return FILM.lerp(0.36 * dive, 0.42 + 0.05 * ss(tDied, tBurst, t), back);
  };
  FILM.scene(8, {
    xfadeOut: 6,
    U: (t) => ({
      uR: starR(t), uIn: win(t, 1.0, 1.25, tDied - 0.8, tDied - 0.4), uSwell: ss(tDied - 0.3, tBurst, t),
      uBurst: Math.max(t - tBurst, -1), uEmber: ss(tWorlds - 0.3, D + 0.1, t),
    }),
    layers: [{
      // fine debris flung outward by the burst
      n: 5000, mb: 5, shutter: 0.8,
      gen: (i, R) => { const u = R() * 2 - 1, a = R() * 6.283, s = Math.sqrt(1 - u * u); return [s * Math.cos(a), s * Math.sin(a), u, 0.25 + Math.pow(R(), 1.5) * 1.1, R(), R(), 0, 0]; },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  float e=uBurst;
  if(e<=0.){size=0.;col=vec3(0.);return vec4(0.);}
  float r=a0.w*(.9*(1.-exp(-e*1.6))+.12*e);
  vec3 P=a0.xyz*r;
  vec2 sp=P.xy/(1.+P.z*.35);
  vec3 c=a1.x<.3?rgb(255,201,107):a1.x<.6?rgb(255,154,87):a1.x<.85?rgb(217,78,92):rgb(143,83,232);
  float fade=exp(-e*.55)*ss(0.,.05,e);
  size=1.2+1.6*a1.y; col=c*fade*(1.1+2.5*pow(a1.y,5.));
  shape=vec2(.6,0.);
  return vec4(sp.x/.8889,sp.y/.5,0.,1.);
}`,
    }],
    draw(ctx, t) {
      // element labels inside the ribbons, each for a beat
      const L = [['CARBON', 650, 390, tNew - 0.05], ['OXYGEN', 1270, 640, tNew + 0.4], ['IRON', 760, 760, tEl + 0.2]];
      for (const [txt, x, y, t0] of L) {
        const a = win(t, t0, t0 + 0.12, t0 + 0.55, t0 + 0.8) * (1 - ss(tDied - 0.6, tDied - 0.4, t));
        if (a <= 0) continue;
        ctx.globalCompositeOperation = 'lighter';
        FILM.dot(ctx, x - 26, y, 14, '255,236,200', a);
        ctx.globalCompositeOperation = 'source-over';
        FILM.text(ctx, txt, x, y, { size: 30, weight: 300, track: 0.55, alpha: a, reveal: ss(t0, t0 + 0.25, t), color: '255,240,215', glow: 16 });
      }
    },
    overGain: 1.5, overOcc: 0.6,
    glsl: `
vec3 starSurface(vec3 n,float t){
  vec3 q=n*3.2+vec3(0.,t*.12,0.);
  float g1=fbm3l(q*7.+vec3(t*.4)), g2=fbm3l(q*17.-vec3(t*.6));
  float gran=ss(.25,.8,g1*.6+g2*.4);
  float band=.5+.5*sin(n.y*9.+fbm3l(q*1.5)*4.+t*.8);
  vec3 c=mix(rgb(200,80,30),rgb(255,170,80),gran);
  c=mix(c,rgb(255,236,190),pow(gran,3.)*.9);
  return c*(.65+.5*band);
}
float dirNoise(vec2 d,float k,float s){return fbm(d*k+vec2(s,s*1.7));}
vec3 scene(vec2 p,vec2 uv){
  float t=uT, tp=max(t,0.);
  vec3 col=rgb(4,3,8);
  float r=length(p), R=uR;
  vec2 dir=p/max(r,1e-4);
  float burst=uBurst;
  // ---- the star (before the burst)
  if(burst<.02){
    float x=r/R;
    if(x<1.){
      vec3 n=vec3(p/R,sqrt(1.-x*x));
      float mu=n.z;
      vec3 s=starSurface(n,tp);
      s=mix(s,mix(rgb(217,78,92),rgb(255,140,80),.5),uSwell*.55);
      float rip=1.+.35*uSwell*sin(x*40.-tp*14.)*ss(.3,1.,x);
      col=s*(.3+.7*pow(mu,.55))*1.25*rip*(1.-.3*uSwell);
    }
    float h=max(r-R,0.);
    float fl=dirNoise(dir,3.,tp*.5)*ss(.0,.04*R,h)*exp(-h/(.06*R+.01));
    col+=rgb(255,150,80)*(exp(-h/(.03*R+.004))*.9+exp(-h/(.25*R+.01))*.15+fl*.7)*step(R,r)*(1.-.4*uSwell);
  }
  // ---- inside: glowing ribbons of the onion-like layers, passed one by one as we move inward
  if(uIn>0.){
    float z=exp(ss(1.,2.9,tp)*1.15);
    float rr=r/z;
    vec3 inner=rgb(8,4,6);
    for(int i=0;i<6;i++){
      float fi=float(i);
      float Ri=.95-fi*.15;
      float wob=.035*(dirNoise(dir,2.,fi*3.+tp*.4)-.5)+.012*sin(atan(p.y,p.x)*0.+fi);
      float d=rr-(Ri+wob);
      float w=.022+.01*fi;
      float flow=.55+.65*dirNoise(dir,7.+fi*2.,tp*(.6+.1*fi)+fi*5.);
      vec3 c=i<2?rgb(255,201,107):i<4?rgb(255,154,87):rgb(217,78,92);
      inner+=c*(exp(-d*d/(w*w))*1.15+exp(-abs(d)/(w*4.))*.07)*flow;
    }
    inner+=rgb(255,236,200)*exp(-rr*rr/.0025)*1.2+rgb(255,180,120)*exp(-rr*rr/.015)*.25;
    col=mix(col,inner,uIn);
  }
  // ---- the burst: a short flash, then layered petals of gas thrown outward
  if(burst>0.){
    float e=burst;
    col+=rgb(255,240,220)*(7.*exp(-e*12.)*exp(-r*r/(.002+.02*e))+.16*exp(-e*9.));
    for(int i=0;i<4;i++){
      float fi=float(i);
      float Rp=(.12+.11*fi)*(1.-exp(-e*(1.8-fi*.25)))*1.5+.025*e;
      float lobes=dirNoise(dir,1.6+fi*.4,fi*3.1);
      float edge=Rp*(.75+.55*lobes);
      vec2 qq=p*(5.+fi)+vec2(fi*7.,e*.3);
      float fil=pow(1.-abs(2.*fbm(qq)-1.),4.)*.8+pow(1.-abs(2.*fbm(qq*2.3+3.)-1.),6.)*.6;
      float shell=exp(-pow((r-edge)/(.025+.02*fi+.02*e),2.))*(.4+fil)+.32*ss(edge,edge*.25,r)*fil;
      vec3 c=i==0?rgb(255,201,107):i==1?rgb(255,154,87):i==2?rgb(217,78,92):rgb(143,83,232);
      col+=c*shell*exp(-e*.3)*(1.25-.15*fi);
    }
    col+=rgb(255,190,140)*.05*exp(-r*3.)*exp(-e*.2);
    // one ember travels toward the camera
    float k=uEmber;
    vec2 ep=mix(vec2(.06,.03),vec2(.0,.0),k*k);
    float er=mix(.004,.028,k*k*k);
    float de=length(p-ep);
    col+=rgb(255,175,95)*(exp(-de*de/(er*er))*6.+exp(-de/(er*3.+.01))*.5)*ss(0.,.15,k);
  }
  col+=vec3(1.,.9,.8)*starLayer(p,24.,.05,1.2,9.,.2)*.35*(1.-uIn);
  return col;
}`,
    post: (t) => ({ bloom: 1.0, thr: 0.95, expo: 0.85, grain: 0.03, vig: 0.5, streak: 1.0 * Math.exp(-Math.max(t - tBurst, 0) * 3) * (t > tBurst ? 1 : 0) + 0.0, sthr: 3.0 }),
  });
})();
// Scene 12 — Life takes hold. The cloud spiral becomes a swirl beneath the water; sunlight falls in soft columns
// through deep teal; mineral particles drift and gather on a warm rock; a translucent membrane encloses moving
// points; the cell divides and the two drift apart leaving faint trails; different simple forms cross, their
// colour and silhouette shifting gradually; we follow one toward brighter water, and a pulse of light leads on.
(() => {
  const C = FILM.cue(11), D = C.dur, ss = FILM.ss, win = FILM.win;
  const tChem = C.w('chemistry'), tLife = C.w('life'), tAnd = C.w('and'), tKept = C.w('kept');
  FILM.scene(11, {
    xfadeOut: 6,
    U: (t) => ({
      uSwirl: 1 - ss(0, 0.75, t), uCell: ss(tLife - 0.55, tLife + 0.1, t) * (1 - ss(tKept + 0.1, tKept + 0.5, t)),
      uDiv: ss(tAnd - 0.35, tAnd + 0.55, t), uForms: ss(tAnd + 0.1, tKept + 0.2, t), uPulse: ss(D - 0.55, D - 0.1, t), uCluster: ss(tChem - 0.4, tLife, t),
      uFollow: FILM.easeInOut(ss(tKept + 0.1, D, t)),
    }),
    layers: [{
      // marine snow and minerals drifting in depth
      n: 2600,
      gen: (i, R) => [(R() - 0.5) * 3.6, (R() - 0.5) * 2.0, 0.4 + R() * 3, R(), R(), R(), R(), i < 120 ? 1 : 0],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  vec3 P=a0.xyz;
  P.y-=uT*.03*(1.+a1.x); P.x+=uT*.02*(a1.y-.5)+.04*sin(uT*.7+a1.z*20.);
  if(a1.w>.5){                                     // minerals gathering on the warm rock
    vec2 rock=vec2(-.42+a0.x*.12,-.36+abs(a0.y)*.03);
    P.xy=mix(P.xy,rock,uCluster*.92); P.z=mix(P.z,1.,uCluster);
  }
  P.x-=uFollow*.35;
  float z=P.z;
  vec2 sp=P.xy/z*1.1;
  float coc=abs(1./z-1./1.2)*9.;
  size=1.3+coc+(a1.w>.5?1.2:0.);
  col=mix(rgb(160,230,220),rgb(255,200,140),a1.w)*(.28+.5*pow(a1.z,3.))*(a1.w>.5?2.2:1.)/(1.+coc*.25);
  shape=vec2(.3,ss(1.5,4.,coc));
  return vec4(sp.x/.8889,sp.y/.5,0.,1.);
}`,
    }],
    overGain: 1.3,
    glsl: `
float smin2(float a,float b,float k){k=max(k,1e-4);float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
// a translucent membrane: bright rim, faint body, moving points inside
vec3 membrane(float d,vec2 q,float t,vec3 c,float seed){
  float rim=exp(-d*d/.00004)*1.2+exp(-max(-d,0.)/.02)*.12*step(d,0.);
  float inside=step(d,0.);
  float dots=0.;
  for(int i=0;i<6;i++){float fi=float(i); vec2 o=vec2(sin(t*(1.1+fi*.3)+fi*2.+seed),cos(t*(.9+fi*.2)+fi*1.3+seed))*.025;
    dots+=exp(-dot(q-o,q-o)/.000025);}
  return c*(rim+dots*.9*inside+.05*inside);
}
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);
  vec3 teal=rgb(8,126,155), deep=rgb(3,26,40), mint=rgb(54,201,178), lime=rgb(164,228,107);
  vec3 col=mix(deep,teal*.55,ss(-.55,.6,p.y));
  // sunlight in soft columns from above
  float rays=0.;
  for(int i=0;i<3;i++){float fi=float(i); rays+=pow(fbm(vec2(p.x*(2.+fi)+p.y*.35+t*.04*(fi+1.),fi*4.)),3.)*(.5-.12*fi);}
  col+=mix(teal,vec3(.7,.95,1.),.5)*rays*ss(-.5,.5,p.y)*.55;
  // the swirl left over from the cyclone, dissolving into the water
  float r=length(p), a=atan(p.y,p.x);
  col+=vec3(.75,.95,1.)*uSwirl*.6*pow(.5+.5*sin(2.*a+r*24.-t*2.),3.)*exp(-r/.25)*ss(0.,.04,r);
  // warm rock at the bottom with caustics
  float ground=-.38+.05*fbm(vec2(p.x*3.,1.))+.02*sin(p.x*9.);
  float g=ss(ground+.005,ground-.005,p.y);
  float caus=pow(1.-abs(2.*fbm(p*9.+vec2(t*.3,-t*.2))-1.),6.);
  vec3 rock=mix(rgb(70,42,30),rgb(150,90,60),fbm(p*7.))*(.4+.5*caus)+rgb(255,170,110)*.25*exp(-pow((p.x+.42)/.12,2.))*uCluster;
  col=mix(col,rock*.75,g);
  // the first cell, which divides into two
  vec2 cc=vec2(.08-uFollow*.25,.02);
  float sep=uDiv*.16;
  vec2 c1=cc-vec2(sep,.02*uDiv), c2=cc+vec2(sep,.02*uDiv);
  float R=.075*(1.-.12*uDiv);
  float d1=length(p-c1)-R, d2=length(p-c2)-R;
  float dcell=smin2(d1,d2,mix(.12,.002,uDiv));
  vec3 cellCol=mix(mint,lime,.3);
  col+=membrane(dcell,p-(d1<d2?c1:c2),t,cellCol,1.)*uCell;
  // faint trails of lineage behind the two daughters
  col+=cellCol*.06*uCell*uDiv*exp(-abs(p.y-cc.y)/.02)*ss(.3,0.,abs(p.x-cc.x)-sep*.4);
  // simple forms crossing: colour and silhouette shift gradually from teal toward lime
  for(int i=0;i<5;i++){
    float fi=float(i);
    float k=clamp((t-(1.8+fi*.32))/2.4,0.,1.);
    if(k<=0.||k>=1.) continue;
    vec2 pos=vec2(mix(.95,-.95,k)+fi*.04,-.22+fi*.11+.03*sin(t*2.+fi));
    vec2 q=p-pos;
    float shape=fi/4.;
    // soft ovals stretching into longer, tapering, wobbling bodies as the shape index grows
    float len=.03+.05*shape, Rr=.024-.005*shape;
    float taper=1.-.5*ss(-len,len,q.x)*shape;
    float wob=.006*(vnoise(q*48.+vec2(t*2.5,fi*7.))-.5)+.004*sin(q.x*70.-t*9.)*shape;
    float d=length(vec2(q.x*Rr/(len+Rr*.6),q.y/taper))-Rr+wob;
    vec3 fc=mix(mint,lime,shape);
    col+=membrane(d,q,t+fi,fc,fi)*uForms*ss(0.,.1,k)*ss(1.,.9,k)*.9;
    // a beating tail on the later forms
    float tail=exp(-pow((q.y-.012*sin(q.x*60.+t*14.))/.003,2.))*ss(len+.08,len,q.x)*ss(len-.005,len+.01,q.x);
    col+=fc*tail*shape*uForms*.8;
  }
  // a pulse of light ahead leads into a neural signal
  col+=rgb(85,230,255)*uPulse*(2.5*exp(-dot(p-vec2(-.1,.02),p-vec2(-.1,.02))/.0012)+.15*exp(-dot(p,p)/.1));
  return col;
}`,
    post: (t) => ({ bloom: 0.9, thr: 0.6, grain: 0.032, vig: 0.6 }),
  });
})();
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
  const tips = segs.filter((s) => s.tip);
  const T = tips.reduce((b, s) => (Math.hypot(s.x2 - 1010, s.y2 - 470) < Math.hypot(b.x2 - 1010, b.y2 - 470) ? s : b), tips[0]);
  const bushPts = [];
  for (const s of segs) { const L = Math.hypot(s.x2 - s.x, s.y2 - s.y), n = Math.ceil(L / 6); for (let k = 0; k < n; k++) bushPts.push([s.x + (s.x2 - s.x) * (k + R()) / n, s.y + (s.y2 - s.y) * (k + R()) / n, s.depth]); }
  const NB = 7000;
  // camera for the face and the figure
  const faceCam = FILM.camera([0.55, -0.55, 2.6], [0.0, 0.0, 0.0], 30);
  const faceModel = (t) => FILM.mat.chain(FILM.mat.trans(0.05, 0.05, 0), FILM.mat.rotY(0.75 + 0.02 * t), FILM.mat.rotX(-0.62));
  const bodyCam = FILM.camera([0, 0.92, 4.4], [0, 0.88, 0], 30);
  const B = FILM.pts('body'), Hd = FILM.pts('head');
  const feet = FILM.project(bodyCam.vp, [0, 0, 0]);
  FILM.scene(14, {
    U: (t) => {
      const pull = FILM.easeInOut(ss(tBut - 0.1, tLine + 0.3, t));
      return {
        uVP: faceCam.vp, uModel: faceModel(t), uCamPos: faceCam.eye, uFocus: 2.7, uAper: 18,
        uCol: [0.95, 0.62, 0.32], uRim: [1.0, 0.85, 0.6], uLight: [0.2, 1.0, 0.35], uSize: 1.7,
        uAmt: 0.95 * ss(0.05, 0.6, t) * (1 - ss(tPeak - 1.05, tPeak - 0.8, t)),
        uFaceCol: 1 - ss(0.2, 1.2, t),
        uBodyVP: bodyCam.vp, uFig: ss(tPeak - 1.0, tPeak - 0.75, t), uTrace: ss(tPeak - 0.95, tPeak + 0.15, t), uDiss: ss(tPeak + 0.2, tBut + 0.5, t),
        uPull: pull, uFeet: [feet[0], feet[1]], uTip: [T.x2, T.y2], uBush: ss(tBut + 0.1, tBut + 1.0, t), uDim: ss(tIf - 0.2, tHere + 0.2, t),
        uStars: ss(tPeak - 1.0, tPeak - 0.6, t),
      };
    },
    layers: [{
      // the face looking upward (reusing the sculpted head)
      n: Hd.length / 8, gen: (i) => Hd.subarray(i * 8, i * 8 + 8),
      glsl: FILM.GLSL_PC.replace('col=mix(uCol,uRim,clamp(rim*1.4,0.,1.))', 'col=mix(mix(uCol,uRim,clamp(rim*1.4,0.,1.)),mix(rgb(85,230,255),rgb(129,120,255),a1.w),uFaceCol*.6)'),
    }, {
      // the standing figure: a near-silhouette whose outline is traced in amber, then dissolves
      n: B.length / 8, gen: (i) => B.subarray(i * 8, i * 8 + 8),
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  if(uFig<=0.){size=0.;col=vec3(0.);return vec4(0.);}
  vec3 P=a0.xyz, N=a1.xyz;
  vec4 clip=uBodyVP*vec4(P,1.);
  vec2 s=vec2((clip.x/clip.w*.5+.5)*1920.,(1.-(clip.y/clip.w*.5+.5))*1080.);
  // pull back: the figure shrinks to one tip of the bush
  float sc=mix(1.,.11,uPull);
  vec2 anchor=mix(uFeet,uTip,uPull);
  s=anchor+(s-uFeet)*sc;
  float rim=pow(1.-abs(N.z),3.);
  float trace=ss(uTrace*1.9-.15,uTrace*1.9-.25,P.y)*rim;
  float gone=step(fract(a1.w*7.31),uDiss);
  float vis=uFig*(1.-gone)*(1.-uDim*.9);
  size=1.5;
  col=(rgb(255,215,160)*.15+rgb(255,200,140)*trace*2.2)*vis;
  shape=vec2(.6,0.);
  return vec4(s.x/960.-1.,1.-s.y/540.,0.,1.);
}`,
    }, {
      // tiny lights that become the bush of past paths
      n: NB,
      gen: (i, Rr) => { const b = bushPts[Math.floor(Rr() * bushPts.length)]; return [Rr() * 1920, Rr() * 1080, b[0], b[1], b[2], Rr(), Rr(), 0]; },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  float vis=uStars*(1.-uDim);
  if(vis<=0.){size=0.;col=vec3(0.);return vec4(0.);}
  float k=ss(a1.y*.3,.7+a1.y*.3,uBush);
  vec2 q=mix(a0.xy,a0.zw,k*k*(3.-2.*k));
  float tw=.7+.3*sin(uT*2.+a1.z*40.);
  size=1.3+.9*a1.z;
  col=mix(vec3(.85,.9,1.),rgb(255,215,160),k)*(.35+.5*pow(a1.z,3.))*tw*vis*(1.+.6*k);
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
          ctx.strokeStyle = `rgba(255,215,160,${0.18 * bA})`; ctx.lineWidth = Math.max(0.7, 2.4 - s.depth * 0.25);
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
          const half = 4 + stretch * 540;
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
      if (ta > 0) FILM.text(ctx, 'WHAT’S NEXT NOW?', 960, 520, { size: 52, weight: 200, track: 0.42, align: 'center', alpha: ta * 0.95, reveal: ss(tWhat + 0.05, tNow + 0.25, t), color: '245,240,232', glow: 16 });
    },
    overGain: 1.4,
    glsl: `
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);
  vec3 col=mix(rgb(4,6,14),rgb(10,14,30),ss(-.5,.6,p.y)*.6);
  // the stars carried over from the eye fade as the face appears
  col+=vec3(.9,.92,1.)*(starLayer(p,30.,.35,1.4,3.,.3)+starLayer(p,12.,.2,2.,9.,.2))*.6*(1.-ss(.1,.8,t))*(1.-uFig);
  // the warm light the face turns toward
  col+=rgb(255,200,140)*.08*exp(-dot(p-vec2(-.1,.45),p-vec2(-.1,.45))*4.)*uAmt;
  col*=1.-uDim*.5;
  col*=1.-step(${(D - 4 / 24).toFixed(4)},uT);
  return col;
}`,
    post: (t) => ({ bloom: 0.95, thr: 0.5, grain: 0.035, vig: 0.62, fade: t >= D - 4 / 24 ? 0 : 1 }),
  });
})();
