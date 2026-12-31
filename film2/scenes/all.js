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
  FILM.headPose = (t, tilt = 0, lift = 0) => FILM.mat.chain(FILM.mat.trans(FILM.pick(-0.34, -0.02), 0.02 + lift, 0), FILM.mat.rotY(Math.PI / 2 - 0.06 + 0.015 * Math.sin(0.5 * t)), FILM.mat.rotX(tilt));
  // the eyes (see lib/human.js): x = height above the middle of the lids' opening, y = half its height; a0.w = part + light
  FILM.EYE = [0.126, 0.016, 0.274];
  FILM.GLSL_EYE = `
vec2 lidAt(vec3 P){float u=(abs(P.x)-.126)/.065,a=max(1.-u*u,0.),hi=.005*u+.0228*pow(a,.75),lo=.005*u-.0195*a;return vec2(P.y-.016-.5*(hi+lo),.5*(hi-lo));}`;
  // portrait light: a warm key from the upper left, a cool one from behind on the right, the folds of the face in soft shadow
  FILM.GLSL_SKIN = `
vec3 skinAt(vec3 N,float nv,float li,float part){
  float rim=pow(1.-abs(nv),2.4)*(.25+.75*ss(-.8,.1,N.y)),key=max(dot(N,normalize(vec3(-.62,.52,.72))),0.),back=max(dot(N,normalize(vec3(.96,.10,.05))),0.),fill=max(dot(N,normalize(vec3(.35,-.1,1.))),0.);
  vec3 c=2.38*li*(rgb(255,184,112)*pow(key,1.6)*1.05+rgb(255,150,96)*.055*fill+rgb(70,186,255)*(back*back*1.05+rim*.55));
  return part>.5&&part<1.5?c*vec3(1.42,.78,.74):c;}`;
  // stardust that keeps lifting off the lit side and drifting away: moves the grain, returns the light it has left (0 = not in the wind)
  FILM.GLSL_WIND = `
float windAt(inout vec3 Q,vec3 N,vec3 h,float w,float t){if(h.y>=.30*ss(.05,.75,N.x)*w)return 0.;float f=fract(t*(.26+.30*h.z)+h.x*7.);vec3 P=Q;
  Q+=(vec3(.80,.16,-.30)*f*f*(.45+.9*h.z)+.09*f*vec3(sin(t*1.6+h.x*30.+P.y*6.),cos(t*1.9+h.z*40.+P.x*5.),0.))*w;return (1.+5.*f)*pow(1.-f,1.4)*ss(0.,.04,f);}`;
  // point cloud: rim-lit, solid, depth-of-field on distant points
  FILM.SOLID = { size: 9, bias: 0.045 };
  FILM.GLSL_PC = `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(0.);
  if(uAmt<=0.001)return vec4(0.);
  vec4 P=uModel*vec4(a0.xyz,1.);
  vec3 N=normalize(mat3(uModel)*a1.xyz),V=normalize(uCamPos-P.xyz);
  float nv=dot(N,V),part=floor(a0.w),li=fract(a0.w);
  if(nv<-.05)return vec4(0.);
  float rim=pow(1.-abs(nv),2.2)*(.35+.65*ss(-.75,.1,N.y)),lam=max(dot(N,normalize(uLight)),0.);
  vec4 clip=uVP*P;
  float coc=abs(clip.w-uFocus)*uAper*.25;
  size=uSize*(.7+.55*a1.w*a1.w)*(1.+coc);
  col=mix(uCol,uRim,clamp(rim*1.4,0.,1.))*(.03+.50*lam*lam+1.05*rim)*li*(.45+1.1*pow(a1.w,4.))*uAmt/(1.+coc*coc);
  col*=1.+.35*sin(uT*3.+a1.w*60.)*step(.8,a1.w);
  col*=ss(-.98,-.58,a0.y);
  shape=vec2(.5,0.);
  return clip;
}`;
  // layer: open eyes for the front-facing head (needs uVP, uModel, uEye): iris fibres, a dark pupil, the white, a catchlight
  FILM.eyeLayer = (mb) => ({
    n: 30000, mb, shutter: 0.8,
    gen: (i, R) => { const side = i % 2 ? 1 : -1, iris = i % 10 < 7; let x, y, a = 0, r = 0; if (iris) { a = R() * 6.2832; r = 0.0084 + 0.0162 * Math.sqrt(R()); x = r * Math.cos(a); y = 0.0028 + r * Math.sin(a); } else do { x = 0.066 * (R() * 2 - 1); y = -0.022 + 0.047 * R(); r = Math.hypot(x, y - 0.0028); } while (r < 0.0242); return [side * FILM.EYE[0] + x, FILM.EYE[1] + y, FILM.EYE[2] + Math.sqrt(Math.max(0.0556 * 0.0556 - x * x - y * y, 0)), iris ? 1 : 0, a, r, R(), side]; },
    glsl: `${FILM.GLSL_EYE}
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.4,0.);
  if(uEye<=0.||(mat3(uModel)*vec3(0.,0.,1.)).z<.35)return vec4(0.);
  vec2 l=lidAt(a0.xyz);float open=l.y*uEye,edge=open-l.x;if(abs(l.x)>open)return vec4(0.);
  vec4 clip=uVP*uModel*vec4(a0.xyz,1.);
  float x=(a1.y-.0084)/.0162,w=vnoise(vec2(a1.x*3.,2.)),fib=.30+1.5*pow(vnoise(vec2(a1.x*11.,a1.y*70.)),2.);
  vec3 c=a0.w>.5?mix(rgb(255,166,58),rgb(34,146,166),ss(.10,.66,x+.35*(w-.5)))*fib*(1.-.9*ss(.74,1.,x))*.62:rgb(214,220,228)*.115*ss(.066,.030,abs(a0.x-a1.w*.126));
  c*=mix(.62,.12,ss(.35,1.5,clip.w));                                  // seen from afar the grains overlap, so each gives less
  c*=mix(.22,1.,ss(0.,.012,edge));                                     // the upper lid's shadow on the eye
  vec2 k=vec2(a0.x-a1.w*.126+.0078,a0.y-.0268);c+=vec3(1.,.97,.92)*mix(1.6,.55,ss(.35,1.5,clip.w))*exp(-dot(k,k)/.0000085);
  col=c*(.6+.8*a1.z);
  size=1.05*min(2.5/max(clip.w,.1),7.);
  return clip;
}`,
  });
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
// Scene 02 — The limit of what we know. Inside the pupil's light: it contracts to one point; a fine instrument dial
// scribes itself around the point and runs backward, but its circle never closes; the point sinks behind a violet
// horizon — the earliest moment we can trace — and everything is drawn into the centre before the cut.
(() => {
  const C = FILM.cue(1), D = C.dur, ss = FILM.ss, win = FILM.win;
  const tIf = C.w('if'), tCame = C.w('came'), tE = C.w('earliest'), tT = C.we('trace');
  FILM.scene(1, {
    view: { h: 1.42 },
    U: (t) => ({
      uFl: Math.exp(-Math.max(t, 0) * 6.5), uDial: ss(0.25, 1.3, t) * (1 - ss(tCame + 0.1, tCame + 0.9, t)), uArc: FILM.easeOut(ss(0.3, tIf + 0.9, t)),
      uHor: FILM.easeInOut(ss(tCame - 0.1, tE + 0.35, t)), uSuck: FILM.easeIn(ss(D - 0.62, D, t)), uBack: -(0.25 * t + 0.35 * t * t), uGlow: ss(tE - 0.2, tT, t),
    }),
    layers: [{
      // dust drawn slowly inward, then all at once
      n: 5200, mb: (t) => (t > D - 0.6 ? 5 : 1), shutter: 0.9,
      gen: (i, R) => [R() * 6.2832, 0.05 + 1.05 * Math.sqrt(R()), R(), R(), R(), R(), 0, 0],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  float r=a0.y*(1.-.10*fract(a0.z+uT*.05)-uSuck*.985),a=a0.x+uT*(.05+.05/(a0.y+.1))+uSuck*2.5*(1.2-a0.y);
  vec2 q=r*vec2(cos(a),sin(a)*.96);
  size=1.+1.5*pow(a0.w,4.);
  col=mix(rgb(150,140,255),rgb(255,220,180),step(.6,a1.x))*(.12+.6*pow(a0.w,5.))*ss(.1,.9,uT)*(1.+4.*uSuck)*(.6+.4*sin(uT*2.+a1.y*40.));
  shape=vec2(.4,0.);
  return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }],
    draw(ctx, t, f, U) {
      const a = ss(tE - 0.02, tE + 0.5, t) * (1 - ss(D - 0.45, D - 0.2, t));
      if (a > 0) FILM.text(ctx, 'THE EARLIEST MOMENT WE CAN TRACE', 960, 742, { size: 34, weight: 300, track: 0.46, align: 'center', alpha: a * 0.92, reveal: ss(tE - 0.02, tT - 0.1, t), color: '226,216,255', glow: 16, v: { y: 460, size: 58, track: 0.16, max: 800, lead: 1.55 } });
    },
    overGain: 1.4,
    glsl: `
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);p*=1.+uSuck*7.;
  vec3 col=mix(rgb(5,5,14),rgb(2,2,6),ss(0.,.8,length(p)));
  float r=length(p),a=atan(p.x,p.y);                               // a=0 at the top, where the circle stays open
  // the light contracting to a point
  col+=vec3(.75,.9,1.)*uFl*(2.4*exp(-r*mix(60.,11.,uFl))+.35*exp(-r*2.5));
  vec2 c0=vec2(0.,mix(0.,-.035,uHor));float rc=length(p-c0);
  col+=vec3(1.,.95,.88)*(6.*exp(-rc*rc/.0000065)+.06*exp(-rc/.03))*(1.-ss(.55,.9,uHor));
  // the dial: rings of ticks at different scales, turning backward
  for(int i=0;i<4;i++){float f=float(i),R=.155+.062*f+.012*f*f,n=60.+36.*f,b=a+uBack*(1.-.27*f)*(i%2==0?1.:-.7);
    float k=fract(b/6.28318*n)-.5,major=step(abs(fract(b/6.28318*n/ (i==1?6.:5.))-.5),.5/(i==1?6.:5.));
    float len=(.008+.008*major)*(1.-.1*f),w=exp(-pow(k*6.28318*R/n/.0011,2.));
    float gap=ss(.0,.35,3.14159-abs(a)-(1.-uArc)*3.3)*ss(.10,.34,abs(a)+.25*f*.0);
    col+=mix(rgb(170,185,255),rgb(255,205,150),f/3.*major)*w*ss(len,len-.002,abs(r-R))*uDial*gap*(.45+.75*major)*(2.1-.3*f);
    if(i<3)col+=rgb(170,185,255)*1.0*exp(-pow((r-R-.024)/.0009,2.))*uDial*gap*(i==0?1.5:.4);}
  // a sweeping hand of light on the inner ring
  float h=mod(a-uBack*1.8,6.28318);col+=rgb(255,215,170)*uDial*2.6*exp(-pow((r-.179)/.0016,2.))*exp(-h*2.2)*ss(.1,.3,abs(a));
  // the horizon: a thin violet limb with shimmer, light spilling only a little way past it
  float hy=mix(-.75,-.075,uHor)-.23*p.x*p.x-.05*p.x*p.x*p.x*p.x,d=p.y-hy;
  float sh=.75+.5*fbm(vec2(p.x*7.+t*.5,t*.35));
  vec3 vio=mix(rgb(120,70,255),rgb(255,150,235),exp(-p.x*p.x*7.)*(.5+.5*uGlow));
  if(d>0.)col+=vio*sh*(2.4*exp(-d/.0035)+.55*exp(-d/.03)+.16*exp(-d/.14))*uHor*exp(-p.x*p.x*1.4);
  else{col*=mix(1.,.05,uHor);col+=vio*.16*exp(d/.012)*uHor*exp(-p.x*p.x*2.);
    float w=fbm(vec2(p.x*5.,d*14.+t*.6));col+=rgb(80,40,200)*.05*pow(w,3.)*exp(d*5.)*uHor;}
  float ray=pow(fbm(vec2(p.x*9./(d+.25),t*.25)),4.);if(d>0.)col+=vio*ray*.9*exp(-d*6.)*uHor*(.3+uGlow);
  col+=vec3(.9,.92,1.)*starLayer(p,20.,.22,1.4,2.,.4)*.3*step(0.,d)*ss(.3,1.4,t);
  col+=vec3(.9,.92,1.)*uSuck*uSuck*3.*exp(-r*7.);
  return col*(1.-ss(.93,1.,uSuck)*.9);
}`,
    post: (t) => ({ bloom: 1.0, thr: 0.7, grain: 0.034, vig: 0.6, streak: 0.9 * Math.exp(-Math.max(t, 0) * 5) + 0.6 * ss(D - 0.4, D, t), sthr: 2.0, ca: 0.01 * ss(D - 0.5, D, t) }),
  });
})();
// Scene 03 — 13.8 billion years ago. From the point, light rushes outward on every side: a white-hot front, then
// layer after layer of blue, violet and rose filaments streaming past the camera. The number lands with the voice;
// the glow cools and stretches into the fabric of the next scene.
(() => {
  const C = FILM.cue(2), D = C.dur, ss = FILM.ss;
  const tNum = C.w('thirteen'), tBil = C.w('billion'), tAgo = C.we('ago'), tHot = C.w('hot');
  FILM.scene(2, {
    xfadeOut: 10,
    U: (t) => ({ uFront: 2.6 * (1 - Math.exp(-Math.max(t, 0) * 0.95)), uFlow: 1.9 * (1 - Math.exp(-Math.max(t, 0) * 0.55)) + 0.10 * t, uCool: ss(1.2, D, t), uKick: Math.exp(-Math.max(t, 0) * 4.2), uOn: t > 0 ? 1 : 0 }),
    layers: [{
      // matter and light thrown past the camera, as streaks
      n: 16000, mb: 12, shutter: 1.0,
      gen: (i, R) => { const u = R() * 2 - 1, a = R() * 6.2832, s = Math.sqrt(1 - u * u); return [s * Math.cos(a), s * Math.sin(a), u, 0.25 + 2.2 * Math.pow(R(), 1.6), R(), R(), R(), R()]; },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.4,0.);
  if(uT<=0.)return vec4(0.);
  float life=fract(uFlow*.55*(.5+a0.w*.4)+a1.x),r=4.2*life*a0.w*(1.-uKick*.6);
  if(a1.x>.75+0.*uT&&uT<.4)return vec4(0.);
  vec3 P=a0.xyz*r;P.xy=rot(.12*uT)*P.xy;float z=2.6-P.z;if(z<.12)return vec4(0.);
  vec2 sp=P.xy/z*1.25;
  float coc=max(.9/z-.7,0.)*3.;
  size=(1.1+1.7*pow(a1.y,4.))*(1.3/z+.35)+coc;
  vec3 c=a1.z<.45?rgb(130,190,255):a1.z<.75?rgb(190,130,255):a1.z<.92?rgb(255,150,210):rgb(255,235,205);
  col=c*(.5+2.6*pow(a1.w,4.))*ss(0.,.08,life)*ss(1.,.7,life)*(1.-.45*uCool)/(1.+coc*.5);
  shape=vec2(.3,ss(1.,3.,coc)*.7);
  return vec4(sp.x/.8889,sp.y/.5,0.,1.);
}`,
    }],
    draw(ctx, t) {
      const o = 1 - ss(D - 1.0, D - 0.5, t), a = ss(tNum, tNum + 0.3, t) * o;
      if (a > 0) {
        FILM.text(ctx, '13.8', 126, 250, { size: 168, weight: 200, track: 0.02, alpha: a, reveal: ss(tNum, tBil, t), color: '255,252,246', glow: 30, drift: 26, v: { y: 520, size: 300 } });
        FILM.text(ctx, 'BILLION YEARS AGO', 134, 322, { size: 38, weight: 300, track: 0.44, alpha: ss(tBil - 0.05, tBil + 0.2, t) * o, reveal: ss(tBil - 0.05, tAgo, t), color: '236,240,255', glow: 14, v: { y: 640, size: 52, track: 0.32, max: 960 } });
      }
    },
    overGain: 1.7, overOcc: 0.6,
    glsl: `
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);vec3 col=rgb(3,3,9);
  if(uOn<.5)return col;
  p=rot(.05*sin(t*.4))*p;float r=length(p);vec2 dir=p/max(r,1e-4);
  // filaments streaming outward: noise layers at growing scale, cross-faded so the flow never ends
  vec3 neb=vec3(0.);
  for(int i=0;i<4;i++){float f=float(i),ph=fract(uFlow*.62+f*.25),sc=mix(9.,.75,pow(ph,.55)),w=pow(sin(3.14159*ph),1.3);
    vec3 q=vec3(rot(f*1.7+uFlow*.15)*p*sc,f*9.+t*.06);
    q.xy+=.55*(vec2(fbm3l(q*1.3),fbm3l(q*1.3+7.))-.5);
    float n=ridge3(q,4),m=fbm3l(q*.8+3.);
    float fil=pow(n,3.4)*2.6+pow(n,9.)*5.;
    vec3 c=mix(mix(rgb(52,96,255),rgb(140,60,240),ss(.35,.62,m)),rgb(255,110,170),ss(.58,.8,m)*.85);
    c=mix(c,rgb(200,230,255),pow(n,7.)*.9);
    neb+=c*fil*w*(.35+m)*mix(1.25,.7,ph);}
  // colour temperature falls with distance from the core
  float hot=exp(-r*mix(2.2,3.4,uCool));
  neb*=.34+1.0*hot;
  float dark=ss(.4,.62,fbm(vec2(p*3./(1.+uFlow))+uFlow));neb*=.55+.6*dark;
  // the expanding front, uneven like cloud
  float wob=1.+.16*(fbm(dir*2.5+t*.2)-.5)+.07*(fbm(dir*9.-t*.3)-.5),x=r/(uFront*wob*.62);
  float ins=ss(1.02,.92,x);
  col+=neb*ins;
  col+=mix(rgb(190,220,255),rgb(150,90,255),ss(.2,1.2,uFront))*exp(-pow((x-1.)/.045,2.))*2.2*exp(-t*1.5);
  col+=rgb(255,235,215)*exp(-pow((r-uFront*1.05)/.012,2.))*1.6*exp(-t*3.2);
  // core: white, shrinking and cooling
  float cr=mix(.17,.035,ss(0.,2.4,t));
  col+=mix(vec3(1.,.98,1.),rgb(190,210,255),uCool)*(5.*exp(-r*r/(cr*cr*.35))*mix(1.,.22,uCool));
  col+=mix(rgb(96,120,255),rgb(190,210,255),ss(0.,1.,t))*.55*exp(-r/(cr*1.6))*mix(1.,.45,uCool);
  float ray=pow(vnoise3(vec3(dir*22.,t*1.2)),6.)*1.8+pow(vnoise3(vec3(dir*60.,t*2.)),8.)*2.;
  col+=rgb(170,205,255)*ray*exp(-r*1.8)*(.35+uKick*3.)*ins;
  col+=vec3(.75,.85,1.)*uKick*uKick*.10;
  return col*mix(1.,.62,uCool);
}`,
    post: (t) => ({ bloom: 0.95, thr: 0.85, expo: 0.92, grain: 0.028, vig: 0.62, streak: 0.9 * Math.exp(-Math.max(t, 0) * 2.2), sthr: 2.6, ca: 0.014 * Math.exp(-Math.max(t, 0) * 2.5), sat: 1.06 }),
  });
})();
// Scene 04 — Space itself expands. We float inside an endless lattice of light. On "stretched" every distance grows at
// once — each node keeps its size, the gaps widen, and there is no centre to it. The threads thin to filaments.
(() => {
  const C = FILM.cue(3), D = C.dur, ss = FILM.ss;
  const tSt = C.w('stretched'), tBet = C.w('between');
  const scale = (t) => 0.5 + 0.03 * t + 0.95 * FILM.easeInOut(ss(tSt - 0.25, tBet + 0.9, t));
  const cam = (t) => FILM.camera([0.42 + 0.1 * Math.sin(t * 0.4), 0.36 + 0.07 * t, 2.6 - 0.16 * t], [0.1 - 0.12 * t, 0.02, -2], 52, [0.1 + 0.02 * t, 1, 0]);
  const G = 9, SEG = 44, edges = [];
  for (let x = -G; x <= G; x++) for (let y = -4; y <= 4; y++) for (let z = -13; z <= 3; z++) for (let k = 0; k < 3; k++) edges.push([x, y, z, k]);
  FILM.scene(3, {
    xfadeOut: 8,
    U: (t) => { const c = cam(t); return { uVP: c.vp, uCamPos: c.eye, uA: scale(t), uFil: ss(tBet - 0.2, D, t), uWave: t - tSt, uIn: ss(-0.3, 0.5, t) }; },
    layers: [{
      // the threads
      n: edges.length * SEG,
      gen: (i, R) => { const e = edges[Math.floor(i / SEG)], k = i % SEG; return [e[0], e[1], e[2], e[3], (k + R() * 0.6) / SEG, R(), R(), R()]; },
      glsl: `
vec3 bend(vec3 g){vec3 q=g*.35;return .16*vec3(sin(q.y*2.1+q.z+uT*.7),sin(q.x*1.9-q.z*1.3+uT*.6),sin(q.x*1.6+q.y*2.+uT*.5))*(1.+1.6*uFil);}
vec4 particle(out float size,out vec3 col,out vec2 shape){
  vec3 ax=a0.w<.5?vec3(1,0,0):a0.w<1.5?vec3(0,1,0):vec3(0,0,1);
  vec3 g=a0.xyz+ax*a1.x;vec3 P=(g+bend(g)+vec3(.31,.27,.4))*uA*.62;
  vec4 c=uVP*vec4(P,1.);float z=c.w,fog=exp(-max(z-.6,0.)*.34);
  float coc=abs(1./max(z,.05)-1./2.6)*5.;
  size=(1.15+.9*coc*.4)*(1.+1.1/z);
  float wv=exp(-pow(length(g-vec3(0,0,-1.))-uWave*9.,2.)*.35)*step(0.,uWave)*exp(-uWave*1.4);
  col=mix(rgb(40,110,255),rgb(120,220,255),fog)*fog*(1.0+wv*4.)*uIn*(1.-.25*uFil)*(.6+.8*a1.y)/(1.+coc*.5)*ss(.12,.45,z);
  shape=vec2(.2,0.);
  return c;
}`,
    }, {
      // the nodes: each keeps its own size while the space between them grows
      n: (2 * G + 1) * 9 * 17,
      gen: (i, R) => { const x = i % (2 * G + 1), y = Math.floor(i / (2 * G + 1)) % 9, z = Math.floor(i / (2 * G + 1) / 9); return [x - G, y - 4, z - 13, R(), R(), R(), R(), R()]; },
      glsl: `
vec3 bend(vec3 g){vec3 q=g*.35;return .16*vec3(sin(q.y*2.1+q.z+uT*.7),sin(q.x*1.9-q.z*1.3+uT*.6),sin(q.x*1.6+q.y*2.+uT*.5))*(1.+1.6*uFil);}
vec4 particle(out float size,out vec3 col,out vec2 shape){
  vec3 g=a0.xyz;vec3 P=(g+bend(g)+vec3(.31,.27,.4))*uA*.62;
  vec4 c=uVP*vec4(P,1.);float z=c.w,fog=exp(-max(z-.6,0.)*.30),coc=abs(1./max(z,.05)-1./2.6)*16.;
  size=(6.+4.*a0.w)*(.4+2.0/max(z,.3))+coc;
  col=mix(rgb(150,215,255),rgb(255,215,170),step(.72,a1.x))*fog*4.2*(.7+.3*sin(uT*2.+a1.y*30.))*uIn/(1.+coc*.22)*ss(.15,.5,z);
  shape=vec2(0.,ss(3.,9.,coc));
  return c;
}`,
    }, {
      // small galaxies-to-be drifting with the space they sit in
      n: 6000, gen: (i, R) => [(R() * 2 - 1) * 9, (R() * 2 - 1) * 5, R() * 16 - 13, R(), R(), R(), R(), R()],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  vec4 c=uVP*vec4((a0.xyz+vec3(.3))*uA*.62,1.);float z=c.w;
  size=(.8+1.1*a0.w)*(1.+.5/z);col=mix(rgb(120,160,255),rgb(255,190,150),step(.75,a1.x))*exp(-z*.2)*(.2+pow(a1.y,4.))*uIn;shape=vec2(.4,0.);return c;
}`,
    }],
    draw(ctx, t) {
      const a = ss(tSt - 0.15, tSt + 0.25, t) * (1 - ss(D - 0.7, D - 0.3, t)), s = scale(t);
      if (a > 0) FILM.text(ctx, 'SPACE ITSELF EXPANDS', 960, 168, { size: 40, weight: 300, track: 0.34 + 0.34 * ss(tSt, tBet + 0.6, t), align: 'center', alpha: a * 0.95, reveal: ss(tSt - 0.15, tSt + 0.7, t), color: '224,240,255', glow: 16, v: { y: 440, size: 72, track: 0.16 + 0.16 * ss(tSt, tBet + 0.6, t), max: 900, lead: 1.5 } });
    },
    overGain: 1.5, overOcc: 0.5,
    glsl: `
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);
  vec3 col=mix(rgb(4,8,34),rgb(2,3,12),ss(-.3,.7,length(p-vec2(-.1,.02))));
  float n=fbm(p*2.2/(.6+uA*.4)+vec2(t*.03,1.)),m=pow(1.-abs(2.*fbm(p*2.6/(.5+uA*.5)+4.)-1.),4.);
  col+=rgb(30,70,200)*(.10*n+.16*m*(.5+uFil))+rgb(120,50,190)*.09*ss(.5,.8,n);
  return col;
}`,
    post: () => ({ bloom: 1.05, thr: 0.55, grain: 0.03, vig: 0.62 }),
  });
})();
// Scene 05 — The first particles. Streaks of energy cross and flash into pairs; as it cools, threes lock together into
// protons and neutrons; we close in on one nucleus as it snaps into place.
(() => {
  const C = FILM.cue(4), D = C.dur, ss = FILM.ss, R = FILM.rng(505);
  const tCool = C.w('cooled'), tForm = C.w('formed'), tPart = C.w('particles');
  const NC = 40, cl = Array.from({ length: NC }, (_, i) => { const a = i * 2.39996, r = 0.12 + 0.95 * Math.sqrt((i + 0.5) / NC); return [r * Math.cos(a) * 1.15, r * Math.sin(a) * 0.72, 0.9 + 1.5 * R(), R()]; });
  const flashes = Array.from({ length: 26 }, (_, i) => ({ t: 0.12 + i * 0.075, x: (R() * 2 - 1) * 0.8, y: (R() * 2 - 1) * 0.42, a: R() * 6.28, c: i % 2 }));
  FILM.scene(4, {
    view: { h: 1.34 },
    xfadeOut: 8,
    U: (t) => ({ uLock: ss(tCool, tPart - 0.05, t), uIn: ss(-0.25, 0.25, t), uZoom: FILM.easeInOut(ss(tForm + 0.25, D + 0.15, t)), uHero: ss(tForm, tPart, t), uSnap: Math.max(t - tPart, 0) * (t > tPart ? 1 : 0), uCl: { type: 'vec4', n: NC, data: cl.flat() } }),
    layers: [{
      // free energy: fast curved streaks that slow and thin out as it cools
      n: 2600, mb: 9, shutter: 1.6, gen: (i, Q) => [Q() * 2 - 1, Q() * 2 - 1, Q() * 6.2832, 0.5 + Q(), Q(), Q(), Q(), Q()],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  float sp=mix(4.2,.12,uLock)*a0.w,w=(a1.x-.5)*mix(9.,2.,uLock);float a=a0.z+w*uT,s=sp/max(abs(w),.4)*sign(w);
  vec2 q=a0.xy*vec2(1.1,.65)+vec2(sin(a),-cos(a))*s*.5;q=mod(q+vec2(1.1,.7),vec2(2.2,1.4))-vec2(1.1,.7);
  q*=1.+uZoom*1.2;
  size=2.+1.6*a1.y;col=(a1.z<.5?rgb(255,120,90):a1.z<.8?rgb(90,190,255):rgb(255,230,190))*(5.+7.*pow(a1.w,3.))*(1.-.85*uLock)*uIn*step(a1.w,1.-uLock*.6);
  shape=vec2(.3,0.);return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }, {
      // nucleons: three points bound in one small orbit, with a soft shared glow
      n: NC * 60, gen: (i, Q) => [Math.floor(i / 60), i % 60, Q(), Q(), Q(), Q(), Q(), Q()],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(0.);vec4 c=uCl[int(a0.x)];float th=c.w*.55+.05,k=ss(th,th+.35,uLock);if(k<=0.)return vec4(0.);
  float z=c.z*(1.-uZoom*.75);vec2 q=c.xy/z*1.1*(1.+uZoom*.6);bool up=c.w<.5;vec3 base=up?rgb(255,86,80):rgb(80,150,255);
  float R=.030/z*(1.+(1.-k)*5.);float coc=abs(1./z-.75)*7.;
  if(a0.y<3.){float a=uT*(7.+3.*c.w)+a0.y*2.0944;q+=R*.52*vec2(cos(a),sin(a)*.8);size=5.5/z+coc;col=mix(base,vec3(1.),.45)*2.6*k/(1.+coc*.4);shape=vec2(.4,ss(4.,9.,coc));}
  else{float a=a0.z*6.2832+uT*.8;q+=R*vec2(cos(a),sin(a))*(.92+.16*a0.w);size=1.2+coc*.4;col=base*.55*k/(1.+coc);}
  return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }],
    draw(ctx, t) {
      ctx.globalCompositeOperation = 'lighter';
      // pair creation: a flash, then two opposite tracks curling apart
      for (const f of flashes) {
        const e = t - f.t; if (e < 0 || e > 0.55) continue; const x = 960 + f.x * 1080, y = 540 - f.y * 1080, a = 1 - ss(0.15, 0.55, e), len = 260 * FILM.easeOut(e / 0.55);
        FILM.dot(ctx, x, y, 70 * (1 - e), '255,240,215', Math.exp(-e * 14));
        for (const s of [1, -1]) { ctx.strokeStyle = `rgba(${s > 0 ? '255,130,110' : '110,190,255'},${0.75 * a})`; ctx.lineWidth = 2.2; ctx.beginPath(); for (let k = 0; k <= 16; k++) { const u = k / 16 * len, th = f.a + s * u * 0.006, px = x + Math.cos(f.a + s * 0.25) * 0 + (Math.sin(th) - Math.sin(f.a)) / (s * 0.006), py = y - (Math.cos(th) - Math.cos(f.a)) / (s * 0.006); const qx = s > 0 ? px : 2 * x - px, qy = s > 0 ? py : 2 * y - py; k ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy); } ctx.stroke(); }
      }
    },
    overGain: 2,
    glsl: `
vec3 ball(vec2 p,vec2 c,float R,vec3 k,inout float m){vec2 q=(p-c)/R;float r=dot(q,q);if(r>1.)return vec3(0.);float z=sqrt(1.-r);vec3 n=vec3(q,z);
  float l=max(dot(n,normalize(vec3(-.5,.6,.65))),0.),f=pow(1.-z,2.5);m=ss(1.,.9,r);return k*(.10+.75*l)+k*f*1.5+vec3(1.,.95,.9)*pow(l,40.)*.9;}
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);
  float n=fbm(p*2.2+vec2(t*.15,-t*.1)),h=pow(1.-abs(2.*fbm(p*3.+vec2(-t*.2,2.))-1.),5.);
  vec3 col=mix(rgb(8,10,46),rgb(3,4,16),ss(0.,.85,length(p)))*(.6+.8*n)+rgb(70,60,220)*h*.14*(1.-uLock)+rgb(200,50,130)*.12*n*uZoom;
  // the hero nucleus: two and two, orbiting, then snapping together
  if(uHero>0.){float gap=mix(.34,.052,FILMsnap(uHero)),R=.066*mix(.6,1.,uHero),sc=1.+.35*uZoom;vec2 q=p/sc;float a=t*1.7+(1.-uHero)*4.;
    vec3 best=vec3(0.);float bm=0.;
    for(int k=0;k<4;k++){float f=float(k);vec2 c=gap*vec2(cos(a+f*1.5708),sin(a+f*1.5708)*.82);float m=0.;vec3 b=ball(q,c,R,k%2==0?rgb(255,84,72):rgb(70,140,255),m);if(m>0.){best=mix(best,b,m);bm=max(bm,m);}}
    float r=length(q);col+=mix(rgb(255,120,110),rgb(120,160,255),.5+.5*sin(atan(q.y,q.x)*2.-2.*a))*(.16*exp(-r*r/.03)+.05*exp(-r*4.))*uHero;
    col=mix(col,best*1.5,bm*uHero);
    if(uSnap>0.){float w=r-uSnap*1.3;col+=rgb(255,220,190)*((1.5*exp(-w*w*90000.)+.30*step(w,0.)*exp(w*16.))*exp(-uSnap*4.)*ss(0.,.05,uSnap)+.9*exp(-uSnap*12.)*exp(-r*11.));}}
  return col*uIn;
}`.replace('FILMsnap(uHero)', '(uHero*uHero*(3.-2.*uHero))'),
    post: () => ({ bloom: 1.0, thr: 0.8, grain: 0.03, vig: 0.6, sat: 1.05 }),
  });
})();
// Scene 06 — Too hot for light. A dense, glowing plasma; nuclei drift through it; every ray of light is scattered again
// and again, so none gets far. The heat dims toward amber at the end.
(() => {
  const C = FILM.cue(5), D = C.dur, ss = FILM.ss, R = FILM.rng(606);
  const tToo = C.w('too'), tLight = C.w('light'), tFree = C.w('freely');
  // photons: random walks, each a chain of short straight hops
  const walks = Array.from({ length: 46 }, (_, i) => { let x = (R() * 1.2 - 0.1) * 1920, y = (R() * 1.2 - 0.1) * 1080, a = R() * 6.28; const p = [[x, y]]; for (let k = 0; k < 60; k++) { a += (R() - 0.5) * 4.6; const l = 30 + 70 * R(); x += Math.cos(a) * l; y += Math.sin(a) * l; p.push([x, y]); } return { p, v: 9 + 6 * R(), o: R() * 6, w: 1.4 + R() * 1.6 }; });
  FILM.scene(5, {
    xfadeOut: 8,
    U: (t) => ({ uIn: ss(-0.3, 0.4, t), uEnd: ss(tFree - 0.3, D, t) }),
    layers: [{
      n: 2600, gen: (i, Q) => [(Q() * 2 - 1) * 1.6, (Q() * 2 - 1) * 1.0, 0.6 + Q() * 2.2, Q(), Q(), Q(), Q(), Q()],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  vec3 P=a0.xyz;P.xy+=.06*vec2(sin(uT*1.3+a1.x*30.),cos(uT*1.1+a1.y*30.))+vec2(-.05,.03)*uT;float z=P.z;vec2 q=P.xy/z*1.15;
  bool he=a0.w>.76;float coc=abs(1./z-.8)*8.;size=(he?4.2:2.3)/z+coc;
  col=(he?rgb(255,225,150):rgb(255,190,225))*(he?2.4:1.4)*(.3+.9*a1.z)*uIn/(1.+coc*.3);shape=vec2(.6,ss(3.,8.,coc));
  return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }],
    draw(ctx, t) {
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const A = ss(0.3, 0.9, t) * (0.55 + 0.45 * ss(tToo - 0.2, tLight, t)) * (1 - ss(D - 0.35, D, t));
      for (const w of walks) {
        const u = ((t * w.v + w.o * 9) % 52), i = Math.floor(u), f = u - i, P = (k) => w.p[Math.max(0, Math.min(60, k))];
        const h = [FILM.lerp(P(i)[0], P(i + 1)[0], f), FILM.lerp(P(i)[1], P(i + 1)[1], f)];
        let prev = h; for (let k = 0; k < 5; k++) { const q = P(i - k); ctx.strokeStyle = `rgba(255,248,225,${A * 0.85 * Math.pow(1 - (k + (k ? f : 0)) / 5, 1.6)})`; ctx.lineWidth = w.w; ctx.beginPath(); ctx.moveTo(...prev); ctx.lineTo(...q); ctx.stroke(); prev = q; }
        FILM.dot(ctx, h[0], h[1], 16, '255,250,235', A); FILM.dot(ctx, ...P(i), 34 * (1 - f), '255,220,190', A * (1 - f));
      }
    },
    overGain: 2.4,
    glsl: `
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);vec3 col=vec3(0.),tr=vec3(1.);
  // front-to-back sheets of domain-warped gas
  for(int i=0;i<6;i++){float f=float(i),z=1.+f*.42;vec2 q=p*z*1.25+vec2(f*3.7,-f*1.9)+vec2(-.06,.035)*t*(2.-f*.25);
    vec2 w=vec2(fbm(q*1.5+t*.09),fbm(q*1.5+5.2-t*.07));float n=fbm(q*1.7+1.9*w+f),d=ss(.42,.78,n),e=pow(1.-abs(2.*fbm(q*3.2+2.2*w-t*.12)-1.),5.);
    vec3 c=mix(rgb(120,14,92),rgb(255,64,120),ss(.4,.75,w.x+.2*(n-.5)));c=mix(c,rgb(255,150,90),ss(.55,.8,w.y));
    col+=tr*(c*d*.62+rgb(255,205,190)*e*d*.75)*(1.15-.12*f);tr*=1.-d*vec3(.42,.6,.5);}
  col+=tr*rgb(60,8,70)*.6;
  float g=exp(-dot(p-vec2(.15,.05),p-vec2(.15,.05))*2.6);col=pow(col,vec3(1.55,1.7,1.6))*(.30+.85*g);
  col=mix(col,col*vec3(1.05,.85,.5)+rgb(120,70,20)*.25*g,uEnd);
  return col*uIn;
}`,
    post: () => ({ bloom: 0.9, thr: 0.8, expo: 0.95, grain: 0.03, vig: 0.66, sat: 1.04 }),
  });
})();
// Scene 07 — First light. A golden fog fills everything; the counter runs to 380,000 years; electrons settle onto
// nuclei and, from the centre outward, the fog clears. Light streams free in every direction, until all that is left
// is its mottled afterglow — the oldest light there is — which dims as it reaches us.
(() => {
  const C = FILM.cue(6), D = C.dur, ss = FILM.ss, win = FILM.win, R = FILM.rng(707);
  const tNum = C.w('three'), tYr = C.w('years'), tLater = C.we('later'), tAt = C.w('atoms'), tLight = C.w('light'), tDark = C.we('darkness'), tIt = C.w('it'), tUs = C.w('us');
  const atoms = Array.from({ length: 34 }, (_, i) => { const a = i * 2.39996, r = 0.10 + 0.86 * Math.sqrt((i + 0.4) / 34); return { x: 960 + Math.cos(a) * r * 1000, y: 520 + Math.sin(a) * r * 560, z: 0.55 + 0.9 * R(), d: r, ph: R() * 6.28, tilt: R() * 3.14, he: R() < 0.24 }; });
  FILM.scene(6, {
    xfadeOut: 10,
    U: (t) => ({ uClear: FILM.easeInOut(ss(tAt - 0.35, tLight + 0.75, t)), uFree: Math.max(t - tLight, 0), uCmb: ss(tDark - 0.55, tIt + 0.3, t), uDim: ss(tUs + 0.1, D, t), uPush: t }),
    layers: [{
      // motes in the fog, held where they are until the light lets go
      n: 4200, gen: (i, Q) => [(Q() * 2 - 1) * 1.7, (Q() * 2 - 1) * 1.05, 0.5 + 2.4 * Q(), Q(), Q(), Q(), Q(), Q()],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  vec3 P=a0.xyz;P.xy+=.03*vec2(sin(uT+a1.x*30.),cos(uT*.8+a1.y*30.));float z=P.z-.04*uT*(1.-0.);z=max(z,.25);vec2 q=P.xy/z*1.1;
  float coc=abs(1./z-.85)*9.;size=1.3+coc;col=mix(rgb(255,205,120),rgb(255,240,210),a1.z)*(.35+1.4*pow(a0.w,4.))/(1.+coc*.35)*(1.-.8*uCmb);
  shape=vec2(.2,ss(2.,5.,coc));return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }, {
      // freed light: long straight rays leaving every point, past the camera and on
      n: 5200, mb: 10, shutter: 2.2, gen: (i, Q) => { const u = Q() * 2 - 1, a = Q() * 6.2832, s = Math.sqrt(1 - u * u); return [s * Math.cos(a), s * Math.sin(a), u, Q(), Q(), Q(), Q(), Q()]; },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.3,0.);if(uFree<=0.)return vec4(0.);
  float e=uFree-a0.w*1.5;if(e<=0.)return vec4(0.);
  vec3 P=a0.xyz*(.06+2.3*e);float z=2.4-P.z;if(z<.15)return vec4(0.);
  vec2 q=P.xy/z*1.6;size=1.2+1.1/z;
  col=mix(rgb(255,214,140),vec3(1.,.98,.95),a1.x)*(3.+9.*pow(a1.y,5.))*exp(-e*1.5)*ss(0.,.06,e)*(1.-uCmb*.9);
  return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }],
    draw(ctx, t) {
      ctx.globalCompositeOperation = 'lighter';
      // atoms: an electron drops into orbit around each nucleus as the clear region reaches it
      for (const a of atoms) {
        const t0 = tAt - 0.25 + a.d * 1.15, k = ss(t0, t0 + 0.4, t), o = k * (1 - ss(tDark - 0.7, tDark - 0.1, t)); if (o <= 0) continue;
        const r = (a.he ? 46 : 36) * a.z, z = 1 + 0.05 * t, x = 960 + (a.x - 960) * z, y = 520 + (a.y - 520) * z, th = a.ph + t * 6.5;
        FILM.dot(ctx, x, y, r * 2.4, '255,190,100', 0.20 * o); FILM.dot(ctx, x, y, 11 * a.z, a.he ? '255,235,190' : '255,205,160', o);
        ctx.save(); ctx.translate(x, y); ctx.rotate(a.tilt); ctx.strokeStyle = `rgba(150,215,255,${0.55 * o})`; ctx.lineWidth = 1.3;
        const R1 = r * (1 + 2.2 * (1 - k)); ctx.beginPath(); ctx.ellipse(0, 0, R1, R1 * 0.42, 0, 0, 6.2832); ctx.stroke();
        for (let j = 0; j < (a.he ? 2 : 1); j++) FILM.dot(ctx, R1 * Math.cos(th + j * Math.PI), R1 * 0.42 * Math.sin(th + j * Math.PI), 11, '170,230,255', o); ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
      const o = 1 - ss(tLight - 0.35, tLight - 0.05, t), a = ss(tNum - 0.05, tNum + 0.15, t) * o;
      if (a > 0) {
        const n = Math.round(380000 * FILM.easeOut(ss(tNum - 0.1, tYr, t)) / 100) * 100, s = n.toLocaleString('en-US');
        FILM.text(ctx, s, 960, 520, { size: 170, weight: 200, track: 0.02, align: 'center', alpha: a, color: '255,250,238', glow: 34, v: { y: 900, size: 178 } });
        FILM.text(ctx, 'YEARS LATER', 960, 604, { size: 38, weight: 300, track: 0.5, align: 'center', alpha: ss(tYr - 0.1, tYr + 0.15, t) * o, reveal: ss(tYr - 0.1, tLater, t), color: '255,244,222', glow: 14, v: { y: 1000, size: 54, track: 0.32 } });
      }
      const b = ss(tIt - 0.15, tIt + 0.2, t) * (1 - ss(D - 0.6, D - 0.25, t));
      if (b > 0) { ctx.save(); ctx.translate(960, FILM.pick(172, 32)); ctx.scale(FILM.pick(4.6, 3), 1); FILM.dot(ctx, 0, 0, FILM.pick(150, 210), '20,8,2', 0.72 * b); ctx.restore(); }
      if (b > 0) FILM.text(ctx, 'THE OLDEST LIGHT', 960, 186, { size: 40, weight: 300, track: 0.5, align: 'center', alpha: b * 0.95, reveal: ss(tIt - 0.15, tUs, t), color: '255,246,228', glow: 18, v: { y: 440, size: 72, track: 0.3, max: 800, lead: 1.5 } });
    },
    overGain: 1.7, overOcc: 0.7,
    glsl: `
// smooth isotropic noise, -1 to 1
float gn(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float v[4];
  for(int k=0;k<4;k++){vec2 o=vec2(k&1,k>>1);float a=6.28318*hash12(i+o);v[k]=dot(vec2(cos(a),sin(a)),f-o);}
  return 1.5*mix(mix(v[0],v[1],u.x),mix(v[2],v[3],u.x),u.y);}
// the real sky's pattern: flecks of one typical size, with fainter detail above and below it
float cmb(vec2 p){p+=.010*vec2(gn(p*9.),gn(p*9.+31.));return .66*gn(p*21.+3.)+.40*gn(rot(.7)*p*39.+9.)+.42*gn(rot(1.9)*p*8.5+1.)+.22*gn(rot(2.6)*p*80.);}
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);p/=1.+.045*uPush;vec3 col=vec3(0.);
  float r=length(p*vec2(.82,1.));
  float cl=uClear*1.35+(fbm(p*3.5+t*.1)-.5)*.28*step(.001,uClear);                 // clearing edge
  // fog: warped, lit from within, five sheets deep
  vec3 fog=vec3(0.),tr=vec3(1.);
  for(int i=0;i<5;i++){float f=float(i);vec2 q=p*(1.1+f*.5)+vec2(f*2.7,f*1.3)+vec2(.05,.02)*t*(1.6-f*.2);
    vec2 w=vec2(fbm(q*1.2+t*.06),fbm(q*1.2+4.4));float n=fbm(q*1.6+1.7*w),d=ss(.36,.72,n);
    d*=1.-ss(cl+.03,cl-.22,r+f*.03);
    vec3 c=mix(rgb(150,82,22),rgb(255,196,96),ss(.35,.75,w.y+.25*(n-.4)));
    fog+=tr*c*d*(.75-.07*f);tr*=1.-d*vec3(.55,.68,.8);}
  col+=pow(fog,vec3(1.35,1.5,1.6))*(.10+.62*exp(-r*r*2.2))+tr*mix(rgb(120,70,24)*.5,rgb(6,9,22),ss(.0,.5,uClear));
  // light glows at the clearing edge
  float ed=r-cl;col+=rgb(255,220,150)*.55*exp(-ed*ed*160.)*win(uClear,.02,.2,.8,1.)*(.5+fbm(p*8.));
  if(uFree>0.){ // the light lets go: a bright heart, shafts streaming out behind a thin front, and everything it passes warms
    float l=length(p),fr=uFree*1.15,on=1.-exp(-uFree*12.),w=l-fr;vec2 d=p/max(l,1e-4);
    float ray=(pow(vnoise3(vec3(d*9.,t*.6-l*.5)),3.)*.55+pow(vnoise3(vec3(d*27.,t+l*.7)),4.)*1.1+pow(vnoise3(vec3(d*70.,t)),6.)*1.6)*(.45+.9*vnoise(vec2(l*5.-t*2.6,atan(d.y,d.x)*2.)));
    col+=rgb(255,222,166)*exp(-uFree*3.2)*(2.6*exp(-l*13.)+.42*exp(-l*3.4));
    col+=mix(rgb(255,190,104),rgb(255,240,214),.45)*ray*on*exp(-uFree*1.25)*exp(-l*1.9)*ss(.02,-.30,w)*1.25;
    col+=rgb(255,214,150)*(1.1*exp(-w*w*26000.)+.16*step(w,0.)*exp(w*9.))*exp(-uFree*2.4)*on;}
  // the afterglow: warm and cool flecks over the whole sky
  if(uCmb>0.){vec2 s=p*(1.+.18*dot(p,p));float m=cmb(s);
    vec3 a=mix(rgb(34,74,112),rgb(190,112,54),ss(-.95,.35,m));a=mix(a,rgb(250,200,128),ss(.05,1.15,m));a=mix(a,rgb(20,44,88),ss(-.45,-1.2,m)*.7);
    col=mix(col,a*(.20+.42*exp(-r*r*1.8)),uCmb*ss(1.25,.2,r-uCmb*1.3+.4));}
  return col*(1.-uDim*.96);
}`,
    post: (t) => ({ bloom: 0.9, thr: 0.85, expo: 0.98, grain: 0.03, vig: 0.6, streak: 0.7 * win(t, tLight, tLight + 0.05, tLight + 0.1, tLight + 0.9), sthr: 2.2 }),
  });
})();
// Scene 08 — Then darkness, and the first stars. Near black. Gravity draws faint gas into threads, threads into a turning
// spiral; it tightens, and on "lit" a first sun ignites, others answer along the filament; the flare wipes us onward.
(() => {
  const C = FILM.cue(7), D = C.dur, ss = FILM.ss;
  const tG = C.w('gravity'), tGas = C.w('gas'), tU = C.w('until'), tLit = C.w('lit');
  const ign = [[0.10, 0.0, tLit - 0.06, 1.0], [-0.42, 0.20, tLit + 0.13, 0.5], [0.56, -0.24, tLit + 0.24, 0.55], [-0.70, 0.33, tLit + 0.33, 0.34], [0.74, 0.27, tLit + 0.40, 0.3], [-0.24, -0.30, tLit + 0.46, 0.3]];
  const spin = (t) => 0.25 * t + 1.1 * Math.pow(Math.max(t - tG, 0), 1.7) * 0.35;
  FILM.scene(7, {
    view: { h: 1.4, x: 0.08 },
    U: (t) => ({ uG: 0.14 * ss(0.5, tG - 0.3, t) + 0.86 * ss(tG - 0.35, tU + 0.2, t), uSp: FILM.easeInOut(ss(tGas - 0.5, tLit, t)), uRot: spin(t), uIgn: { type: 'vec4', n: 6, data: ign.flat() }, uOut: ss(D - 0.42, D, t), uZoom: 1 + 0.22 * ss(tG, tLit, t) - 0.34 * FILM.easeOut(ss(tLit, D, t)) }),
    layers: [{
      // infalling gas, traced as fine grains on spiral paths
      n: 26000, mb: 2, gen: (i, Q) => [Q() * 6.2832, 0.04 + 1.0 * Math.pow(Q(), 0.75), (Q() + Q() + Q() - 1.5) * 0.12, Q(), Q(), Q(), Q(), Q()],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  // start scattered along the filament, end on a flattened, turning spiral
  vec2 f=vec2((a1.x*2.-1.)*1.15,0.);f.y=-.32*f.x+.05*sin(f.x*5.+1.)+a0.z*(1.2-.8*uG)*(1.+f.x*f.x);
  float r=a0.y*mix(1.15,.62,uSp),arm=floor(a1.y*3.)*2.0944,sp=arm+2.6*log(r+.05)*-1.+(a0.w-.5)*mix(3.2,1.2,uSp);
  float an=sp+uRot*.34/(r+.16);
  vec2 s=r*vec2(cos(an),sin(an)*.46);s.y+=a0.z*.18*(1.-r);s=rot(.28)*s+vec2(.10,0.);
  float inn=step(a1.z,.72)*uSp;vec2 q=mix(f,s,inn*ss(0.,.6+.4*a1.w,uSp));
  float R=length(q-vec2(.10,0.));q*=uZoom;
  size=1.+1.2*a1.w;col=mix(mix(rgb(180,40,90),rgb(255,120,110),uSp),rgb(255,220,170),exp(-R*7.)*uSp)*(.10+.55*pow(a1.w,3.)+1.1*exp(-R*8.)*uSp)*uG*(1.-uOut);
  shape=vec2(.4,0.);return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }],
    glsl: `
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);p/=uZoom;vec3 col=mix(rgb(3,3,9),rgb(1,1,4),ss(0.,.9,length(p)));
  // threads of cold gas
  vec2 q=p;q.y+=.32*q.x-.05*sin(q.x*5.+1.);
  vec2 w=vec2(fbm(p*3.+t*.04),fbm(p*3.+7.-t*.03))-.5;
  float n=fbm(vec2(q.x*3.,q.y*9.)+w*2.2),wd=mix(.17,.075,uG)*(1.+.8*p.x*p.x),fi=exp(-pow((q.y+.09*w.x)/wd,2.));
  float str=pow(1.-abs(2.*fbm(vec2(p.x*4.+w.x*3.,q.y*16.+w.y*4.))-1.),3.);
  col+=mix(rgb(96,16,60),rgb(210,54,84),fi*n*1.4)*fi*(.12+.85*n*n+.55*str*fi)*uG*(1.-.45*uSp);
  col+=rgb(46,20,96)*.35*uG*fbm(p*2.+3.)*exp(-dot(p,p)*1.4);
  // the turning disk
  vec2 c=rot(-.28)*(p-vec2(.10,0.));c.y/=.46;float r=length(c),a=atan(c.y,c.x);
  float tw=a-uRot*.34/(r+.16)+2.6*log(r+.05);float arms=pow(.5+.5*cos(3.*tw),2.2);
  float dn=fbm(vec2(cos(tw),sin(tw))*2.2+vec2(r*9.,0.));float disk=exp(-r*mix(2.,5.2,uSp))*uSp;
  col+=mix(rgb(190,44,86),rgb(255,150,96),exp(-r*5.))*disk*(.25+1.5*arms*dn)*1.25;
  col+=rgb(255,190,130)*exp(-r*r*mix(60.,260.,uSp))*uSp*uSp*1.4;
  // ignitions
  for(int i=0;i<6;i++){vec4 g=uIgn[i];float e=t-g.z;if(e<=0.)continue;vec2 d=p-g.xy;float l=length(d),k=ss(0.,.12,e);
    col+=rgb(255,226,180)*g.w*k*(9.*exp(-l*l/(.00045*g.w))+1.1*exp(-l*13./sqrt(g.w))+.22*exp(-l*3.5));
    float w=l-e*.75;col+=rgb(255,176,116)*g.w*(1.5*exp(-w*w*70000.)+.20*step(w,0.)*exp(w*13.))*exp(-e*3.4);
    if(i==0){float an=atan(d.y,d.x);float ray=pow(vnoise3(vec3(cos(an)*16.,sin(an)*16.,t*1.5)),5.)*2.;col+=rgb(255,205,150)*ray*exp(-l*5.)*k;
      col+=mix(rgb(210,54,84),rgb(255,160,100),.5)*fi*n*exp(-l*2.4)*.9*k;}}
  col+=vec3(.9,.92,1.)*starLayer(p,18.,.10,1.2,5.,.3)*.12;
  // the flare opens into the next scene
  float l=length(p-vec2(.10,0.));col+=rgb(255,140,52)*uOut*uOut*(3.*exp(-l*l/(.02+.5*uOut*uOut))+.35*uOut);
  return col;
}`,
    post: (t) => ({ bloom: 1.1, thr: 0.7, grain: 0.034, vig: 0.62, streak: 0.95 * ss(tLit - 0.1, tLit, t) * (1 - 0.5 * ss(tLit, D, t)), sthr: 2.4 }),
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
    view: { h: 1.6 },
    xfadeOut: 6,
    U: (t) => ({
      uR: starR(t), uIn: win(t, 1.0, 1.25, tDied - 0.8, tDied - 0.4), uSwell: ss(tDied - 0.3, tBurst, t),
      uBurst: Math.max(t - tBurst, -1), uEmber: ss(tWorlds - 0.3, D + 0.1, t),
    }),
    layers: [{
      // fine debris flung outward by the burst
      n: 9000, mb: 3, shutter: 0.8,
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
      const L = [['CARBON', 420, 350, tNew - 0.05], ['OXYGEN', 1250, 660, tNew + 0.4], ['IRON', 560, 720, tEl + 0.2]];
      for (const [txt, x, y, t0] of L) {
        const a = win(t, t0, t0 + 0.12, t0 + 0.55, t0 + 0.8) * (1 - ss(tDied - 0.6, tDied - 0.4, t));
        if (a <= 0) continue;
        ctx.globalCompositeOperation = 'lighter';
        if (!FILM.VERT) FILM.dot(ctx, x - 34, y - 16, 20, '255,236,200', a);
        ctx.globalCompositeOperation = 'source-over';
        FILM.text(ctx, txt, x, y, { size: 46, weight: 300, track: 0.5, alpha: a, reveal: ss(t0, t0 + 0.25, t), color: '255,240,215', glow: 22, v: { x: { CARBON: 330, OXYGEN: 740, IRON: 380 }[txt], y: { CARBON: 620, OXYGEN: 760, IRON: 1230 }[txt], size: 60, track: 0.36 } });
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
    // shells of ever heavier fire, folded by convection; colour runs gold, rose, violet, then blue-white at the heart
    float z=exp(ss(1.,2.9,tp)*1.15),rr=r/z;
    float w1=fbm3o(vec3(dir*2.3,rr*3.-tp*.7),4)-.5,w2=fbm3o(vec3(dir*6.,rr*7.+tp*.9),3)-.5;
    float q=max(rr+(.13*w1+.05*w2)*ss(.0,.16,rr),0.),L=q*8.2,k=fract(L);
    vec3 pal=mix(rgb(196,226,255),rgb(120,150,255),ss(.02,.16,q));pal=mix(pal,rgb(168,84,232),ss(.13,.26,q));pal=mix(pal,rgb(236,62,104),ss(.25,.42,q));pal=mix(pal,rgb(255,166,64),ss(.42,.72,q));
    float n=ridge3(vec3(dir*(3.+q*7.),q*6.-tp*1.1),4),f=pow(n,2.4);
    vec3 inner=pal*(.05+1.15*f)*(.86+.28*sin(L*2.7));
    inner+=mix(pal,vec3(1.,.95,.85),.55)*(exp(-pow(min(k,1.-k)/.055,2.))*(.10+1.1*f))*ss(.06,.20,q);         // bright seams between shells
    inner*=.45+.75*ss(.75,.05,q);
    inner+=vec3(.86,.94,1.)*(3.2*exp(-rr*30.)+.55*exp(-rr*9.))+pal*pow(vnoise3(vec3(dir*24.,tp*2.)),6.)*1.5*exp(-rr*5.);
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
      float fil=pow(1.-abs(2.*fbm(qq)-1.),4.)*.8+pow(1.-abs(2.*fbm(qq*2.3+3.)-1.),6.)*.6+pow(1.-abs(2.*fbm(rot(.6*fi)*qq*4.7+vec2(5.,e*.4))-1.),9.)*1.1;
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
// Scene 10 — Stars gather into galaxies. The ember we followed is one star among a hundred thousand: we pull back and rise
// over a turning barred spiral, see others beyond it, then fall toward one quiet sun in an outer arm.
(() => {
  const C = FILM.cue(9), D = C.dur, ss = FILM.ss, L = FILM.lerp;
  const tSt = C.w('stars'), tGal = C.w('galaxies');
  const B = [0.86, 0.004, 0.52];
  const cam = (t) => {
    const k = FILM.easeOut(ss(0, tSt + 0.5, t)), e = FILM.easeIn(ss(tGal - 0.1, D + 0.12, t)), a = 1.9 - 0.62 * k - 0.10 * t, r = L(0.25, 3.0, k), h = L(0.06, 1.55, k);
    const eye = [L(r * Math.cos(a), B[0] + 0.02, e), L(h, B[1] + 0.035, e), L(r * Math.sin(a), B[2] + 0.07, e)], m = ss(0, 0.75, e);
    return FILM.camera(eye, [L(0.02, B[0], m), L(-0.06, B[1], m), L(0, B[2], m)], 40, [FILM.pick(0.10, 0.62) * (1 - e), 1, 0], 0.005, 80);
  };
  FILM.scene(9, {
    view: { h: 1.62 },
    xfadeOut: 6,
    U: (t) => { const c = cam(t); return { uVP: c.vp, uCamPos: c.eye, uSpin: 0.09 * t, uIn: ss(-0.2, 0.35, t), uDive: ss(tGal + 0.1, D, t), uSun: B }; },
    layers: [{
      n: 150000, mb: (t) => (t > D - 0.55 || t < 0.5 ? 5 : 1), shutter: 0.8,
      gen: (i, Q) => {
        const u = Q(), kind = u < 0.13 ? 0 : u < 0.80 ? 1 : u < 0.93 ? 2 : 3; let r, th, y, br = Math.pow(Q(), 6);
        const g = () => FILM.gauss(Q);
        if (kind === 0) { r = Math.abs(g()) * 0.17; th = Q() * 6.2832; y = g() * 0.075 * Math.exp(-r * 2.5); const bar = Q() < 0.5; if (bar) { const x = g() * 0.20, z = g() * 0.05; r = Math.hypot(x, z); th = Math.atan2(z, x); } }
        else { r = 0.20 + 0.42 * -Math.log(1 - Q() * 0.965); const arm = Math.floor(Q() * 2) * Math.PI + (Q() < 0.26 ? 1.5 : 0); const w = kind === 3 ? 0.10 : kind === 2 ? 3 : 0.30; th = arm + 3.3 * Math.log(r / 0.2) + g() * w * (0.6 + 0.5 / (r + 0.4)); y = g() * 0.018 * (1 + r * 0.4); if (kind === 2) y *= 2; }
        return [r, th, y, kind, br, Q(), Q(), Q()];
      },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  float a=-(a0.y)+uSpin/(a0.x+.25);vec3 P=vec3(a0.x*cos(a),a0.z,a0.x*sin(a));
  vec4 c=uVP*vec4(P,1.);float z=c.w;
  vec3 k=a0.w<.5?mix(rgb(255,176,96),rgb(255,214,160),a1.y):a0.w<1.5?(a1.y<.55?rgb(96,150,255):a1.y<.8?rgb(190,212,255):rgb(255,196,140)):a0.w<2.5?rgb(255,220,185):rgb(255,96,140);
  float near=1./max(z,.02);
  size=min((a0.w>2.5?2.6:1.05)+1.6*a1.x+(a0.w>2.5?1.6:.55)*near,60.);
  col=k*(a0.w<.5?.24:a0.w<1.5?.30:a0.w<2.5?.10:.30)*(.35+5.*a1.x)*uIn*ss(.01,.06,z);
  shape=vec2(a0.w>2.5?0.:.35,0.);return c;
}`,
    }, {
      // the one sun we fall toward
      n: 1, mb: 1, gen: () => [0, 0, 0, 0, 0, 0, 0, 0],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){vec4 c=uVP*vec4(uSun,1.);size=min(3.+2.6/max(c.w,.02),240.)*ss(0.,.3,uDive);col=rgb(255,214,150)*6.*uDive;shape=vec2(0.);return c;}`,
    }],
    draw(ctx, t) {
      const a = ss(tSt - 0.4, tSt, t) * (1 - ss(tGal + 0.1, tGal + 0.4, t));
      if (a > 0) FILM.text(ctx, 'A GALAXY AMONG BILLIONS', 960, 150, { size: 38, weight: 300, track: 0.46, align: 'center', alpha: a * 0.95, reveal: ss(tSt - 0.4, tSt + 0.5, t), color: '232,238,255', glow: 14, v: { y: 440, size: 66, track: 0.24, max: 860, lead: 1.5 } });
    },
    overGain: 1.5,
    glsl: `
#define CUSTOM_PART
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);vec3 col=mix(rgb(6,6,18),rgb(2,2,7),ss(0.,.9,length(p)));
  col+=vec3(.9,.93,1.)*starLayer(p+.02*t,16.,.4,1.3,3.,.2)*.35;
  // other galaxies, small and far
  for(int i=0;i<16;i++){float f=float(i);vec2 h=hash22(vec2(f*3.7,f*1.9))-.5,c=h*vec2(1.75,.98)+.01*t*h;vec2 d=rot(f*2.3)*(p-c);d.y*=1.6+2.4*hash11(f+.5);float s=.006+.013*hash11(f+7.),r=length(d)/s;
    float a=atan(d.y,d.x);col+=mix(rgb(255,205,150),rgb(140,170,255),hash11(f+3.))*(.8*exp(-r*r*2.)+.35*exp(-r*1.3)*(.5+.5*cos(2.*a+4.*log(r+.1))))*(1.-uDive);}
  // the disk itself: glow and dust computed on the galactic plane
  vec3 pt=partTex(uv);
  return col+pt;
}`,
    post: (t) => ({ bloom: 1.0, thr: 0.6, expo: 0.95, sat: 1.15, grain: 0.03, vig: 0.6, streak: 0.6 * ss(tGal + 0.2, D, t), sthr: 2.0 }),
  });
})();
// Scene 11 — One small world. A young star clears its disk; planets sweep its gaps; we find one — molten, then stone, then
// wrapped in cloud with sunlight glancing off a new ocean — and fall toward the storm turning over its water.
(() => {
  const C = FILM.cue(10), D = C.dur, ss = FILM.ss, L = FILM.lerp;
  const tStar = C.w('star'), tOne = C.w('one', 1), tWorld = C.w('world'), tLiq = C.w('liquid'), tWater = C.w('water');
  const cut = tOne - 0.12;
  FILM.scene(10, {
    view: (t) => ({ h: 1.6 - 0.2 * ss(tOne, tWater, t), x: 0.10 * ss(cut - 0.3, cut, t) * (1 - ss(tWater + 0.1, D, t)) }),
    xfadeOut: 6,
    U: (t) => ({
      uDisk: 1 - ss(cut - 0.35, cut + 0.12, t), uPl: ss(cut - 0.22, cut + 0.2, t), uPush: FILM.easeIn(ss(cut - 0.65, cut + 0.15, t)), uOrb: 0.5 * t,
      uAge: ss(tOne, tWater + 0.1, t), uCloud: ss(tWorld + 0.1, tWater + 0.15, t), uZ: L(0.86, 1, 0) * (0.62 + 0.38 * FILM.easeOut(ss(cut - 0.2, tWorld, t))) * Math.exp(FILM.easeIn(ss(tWater + 0.0, D + 0.1, t)) * 2.6), uDive: ss(tWater + 0.1, D, t),
    }),
    layers: [{
      // grains on Keplerian orbits
      n: 42000, mb: 3, gen: (i, Q) => { let r; do { r = 0.14 + 1.15 * Math.pow(Q(), 0.8); } while (Math.abs(r - 0.33) < 0.022 || Math.abs(r - 0.56) < 0.03 || Math.abs(r - 0.86) < 0.045); return [r, Q() * 6.2832, FILM.gauss(Q) * 0.012 * (0.5 + r), Q(), Q(), Q(), Q(), Q()]; },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.4,0.);if(uDisk<=0.)return vec4(0.);
  float a=a0.y+uOrb*.55/pow(a0.x,1.5);vec3 P=vec3(a0.x*cos(a),a0.z,a0.x*sin(a));
  P.yz=rot(-.42)*P.yz;P.x-=uPush*.56;P*=1.+uPush*2.4;float z=1.75-P.z;if(z<.1)return vec4(0.);vec2 q=P.xy/z*1.42;
  float coc=abs(1./z-.57)*5.;size=1.1+1.3*pow(a0.w,3.)+coc*.6;
  col=mix(rgb(255,206,130),rgb(214,104,60),ss(.15,1.,a0.x))*(.15+1.6*pow(a1.x,5.))*exp(-a0.x*.7)*uDisk*1.2/(1.+coc*.3);
  return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }],
    glsl: `
vec3 planet(vec2 p,float t){
  float R=.40*uZ;vec2 c=vec2(.10,.02)*(1.-uDive);vec2 q=(p-c)/R;float r=length(q);
  vec3 col=mix(rgb(4,6,16),rgb(2,2,6),ss(0.,.9,length(p)))+vec3(.92,.95,1.)*starLayer(p,17.,.42,1.4,4.,.2)*.5*step(1.,r);
  vec3 L=normalize(vec3(-.72,.42,.55));
  vec3 molten=rgb(255,110,40);
  if(r<1.){
    vec3 n=vec3(q,sqrt(1.-r*r)),m=n;m.xz=rot(t*.22+.3)*m.xz;m.xy=rot(.3)*m.xy;
    float h=fbm3o(m*2.2+1.7,5),rd=ridge3(m*4.2+3.,4),nl=dot(n,L),l=max(nl,0.);
    float cool=ss(0.,.45,uAge),wet=ss(.42,.8,uAge);
    // molten crust: dark plates, glowing cracks
    float cr=pow(rd,mix(2.,7.,cool))*(1.-.95*ss(.3,.62,uAge));
    vec3 lava=mix(rgb(56,10,6),rgb(255,96,20),cr*1.4)+rgb(255,214,120)*pow(cr,3.)*1.6;
    vec3 stone=mix(rgb(70,52,44),rgb(150,120,98),h)*(.5+.9*rd);
    vec3 lit=stone*(.02+1.1*l);
    // ocean: deep blue, sunlight glancing off it; land stays brown and green
    float sea=ss(.565,.535,h)*wet;vec3 ht=normalize(L+vec3(0,0,1));
    float wv=fbm3l(m*40.+t*.6);vec3 oc=mix(rgb(4,26,74),rgb(14,110,150),ss(.36,.55,h))*(.03+1.15*l)+vec3(1.,.93,.8)*pow(max(dot(normalize(n+.05*(wv-.5)),ht),0.),70.)*1.8*l;
    vec3 land=mix(rgb(84,98,48),rgb(168,132,86),ss(.57,.72,h))*(.6+.6*rd)*(.02+1.15*l);
    lit=mix(lit,mix(land,oc,sea),wet);
    col=mix(lava*(.55+.6*n.z),lit,ss(.12,.55,uAge))+molten*cr*.9*(1.-ss(.1,.6,uAge));
    // clouds with a storm turning toward us
    vec2 e=q-vec2(0.);float er=length(e),ea=atan(e.y,e.x);
    vec3 cw=m*3.+.8*(fbm3l(m*4.+t*.05)-.5);float cl=ss(.5,.78,fbm3o(cw+vec3(t*.05,0,0),5));
    float tw=ea+2.7*log(er+.03)-t*1.1;float st=fbm(vec2(cos(tw),sin(tw))*(2.8+7.*er)+vec2(er*5.,4.))*.95+.06*pow(.5+.5*cos(3.*tw),1.5);
    float eye=ss(.015,.045,er);cl=mix(cl,ss(.36,.72,st)*eye*.92,ss(.50,.16,er));cl*=uCloud;
    float shd=ss(.5,.78,fbm3o(cw+vec3(t*.05,0,0)+L*.09,3))*uCloud*ss(.2,.6,er);
    col*=1.-.35*shd*(1.-cl);col=mix(col,vec3(.95,.97,1.)*(.03+1.25*l)*(.82+.3*st),cl*.95);
    float fr=pow(1.-n.z,2.6);col+=mix(rgb(255,120,50)*.5,rgb(96,176,255),uCloud)*fr*(.25+1.4*l)*1.25;
  }
  float h=max(r-1.,0.);float side=ss(-.7,.8,dot(q/max(r,1e-3),L.xy));
  col+=mix(rgb(255,110,40)*.8,rgb(86,164,255),uCloud)*(exp(-h*26.)*.95+exp(-h*7.)*.16)*step(1.,r)*side;
  return col;}
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);vec3 col=vec3(0.);
  if(uDisk>0.){
    // the disk as a tilted plane
    vec2 q=p;vec3 ro=vec3(uPush*.56/(1.+uPush*2.4),0.,1.75/(1.+uPush*2.4)),rd=normalize(vec3(q/1.42,-1.));ro.yz=rot(.42)*ro.yz;rd.yz=rot(.42)*rd.yz;
    vec3 d0=mix(rgb(16,9,18),rgb(4,3,8),ss(0.,.9,length(p)));d0+=vec3(.9,.92,1.)*starLayer(p,16.,.3,1.3,6.,.2)*.35;
    float s=-ro.y/rd.y;if(s>0.){vec3 h=ro+rd*s;float r=length(h.xz),a=atan(h.z,h.x)+uOrb*.55/pow(max(r,.1),1.5)*.35;
      float n=fbm(vec2(r*34.,0.))*.6+fbm(vec2(cos(a),sin(a))*r*9.)*.6,g=1.;
      g*=1.-.93*exp(-pow((r-.33)/.017,2.));g*=1.-.93*exp(-pow((r-.56)/.024,2.));g*=1.-.93*exp(-pow((r-.86)/.036,2.));
      float dn=ss(.12,.2,r)*ss(1.4,.8,r)*g*(.3+n);
      d0+=mix(rgb(255,176,92),rgb(150,56,40),ss(.15,.95,r))*dn*.42*exp(-r*1.1);
      for(int i=0;i<3;i++){float f=float(i),pr=i==0?.33:i==1?.56:.86,pa=f*2.3+.4+uOrb*1.1/pow(pr,1.5)*.35;if(i==1)pa=3.35-.25*(t-0.)*.0;vec2 c=pr*vec2(cos(pa),sin(pa));float l=length(h.xz-c);
        d0+=(i==1?rgb(255,150,90):rgb(255,220,180))*(2.5*exp(-l*l/.00006)+.25*exp(-l*40.));}}
    vec3 sc=vec3(0.);vec3 so=-ro;float b=dot(so,rd);float l=length(so-rd*b);d0+=rgb(255,222,170)*(7.*exp(-l*l/.0011)+.7*exp(-l*11.)+.12*exp(-l*2.8));
    col+=d0*uDisk;}
  if(uPl>0.)col=mix(col,planet(p,t),uPl);
  return mix(col,rgb(200,220,235)*.5,ss(.75,1.,uDive)*.55);
}`,
    post: (t) => ({ bloom: 0.95, thr: 0.8, grain: 0.03, vig: 0.58, streak: 0.55 * (1 - ss(1.2, 1.8, t)), sthr: 2.2 }),
  });
})();
// Scene 12 — Chemistry becomes life. Above a warm vent on the sea floor, stray fatty molecules (a head and two tails)
// drift, turn, and on "life" close into a double-walled ring around a strand that can copy itself: the first cell. On
// "and" it pinches in two; on "kept changing" its light becomes one kind of creature after another.
(() => {
  const C = FILM.cue(11), D = C.dur, ss = FILM.ss, L = FILM.lerp, V = FILM.VERT;
  const tChem = C.w('chemistry'), tLife = C.w('life'), tAnd = C.w('and'), tKept = C.w('kept'), at = FILM.pick([-0.02, 0.045], [0, 0.20]);
  // ---- creatures as points: x, y, light, looseness (0 rigid … 1 trailing), drawn about 1 unit tall
  const R = FILM.rng(1212), P2 = Math.PI * 2, g = () => FILM.gauss(R), pw = Math.pow;
  const KINDS = [
    { n: 30000, c: [0.62, 0.86, 1.0], c2: [1.0, 0.42, 0.72], at: FILM.pick([0.10, 0.10], [0.03, 0.235]), s: FILM.pick(0.50, 0.36), a: 0.16, f: () => { // jellyfish: a lit bell with ribs, frilled arms, long threads
      const u = R();
      if (u < 0.50) { const a = R() * P2, h = pw(R(), 0.72), rib = R() < 0.42, th = (rib ? (Math.floor(a / P2 * 18) + 0.5) / 18 * P2 : a), r = 0.30 * Math.sin(Math.min(1, h * 1.04) * 1.72) / Math.sin(1.72), y = 0.40 - 0.27 * (1 - Math.cos(h * 1.62)) / (1 - Math.cos(1.62)), nx = Math.abs(Math.cos(th)); return [r * Math.cos(th), y + 0.045 * Math.sin(th) * (0.3 + h), (rib ? 0.62 : 0.16) + 0.85 * pw(nx, 5) * h + (h > 0.965 ? 0.9 : 0), 0.10 * h]; }
      if (u < 0.60) { const a = Math.floor(R() * 4) / 4 * P2 + 0.4, b = R() * P2, r = 0.052 * (1 + 0.12 * g()); return [0.085 * Math.cos(a) + r * Math.cos(b), 0.255 + 0.03 * Math.sin(a) + r * 0.5 * Math.sin(b), 0.9, 0.04]; }
      if (u < 0.80) { const k = Math.floor(R() * 5), q = pw(R(), 0.8); return [(k - 2) * 0.042 * (1 + 0.4 * q) + (0.020 * (1 - 0.6 * q)) * Math.sin(q * 34 + k) + 0.008 * g(), 0.15 - 0.42 * q, 0.75 * (1 - 0.7 * q), 0.25 + 0.6 * q]; }
      const k = Math.floor(R() * 17), q = pw(R(), 0.7), a = (k / 16) * Math.PI; return [0.295 * Math.cos(a) * (1 - 0.18 * q) + 0.002 * g(), 0.115 + 0.03 * Math.sin(a * 2) - (0.50 + 0.12 * Math.sin(k * 2.4)) * q, 0.70 * (1 - 0.75 * q), 0.12 + 0.88 * q]; } },
    { n: 13000, c: [1.0, 0.72, 0.34], c2: [1.0, 0.36, 0.30], at: FILM.pick([-0.50, 0.17], [-0.185, 0.475]), s: FILM.pick(0.27, 0.19), a: -0.2, f: () => { // ammonite: a coiled, ribbed shell, arms reaching from its mouth
      if (R() < 0.86) { const th = pw(R(), 0.42) * 5.6 * Math.PI, rr = 0.030 * Math.exp(0.155 * th), v = R() * 2 - 1, w = rr * 0.29, rib = 0.5 + 0.5 * Math.cos(th * 9 - 2.2 * (1 - v * v)); return [(rr + v * w) * Math.cos(th) + 0.02, (rr + v * w) * Math.sin(th), (0.10 + 0.55 * pw(rib, 3)) * (0.45 + 0.55 * Math.sqrt(1 - v * v)) + 0.75 * pw(Math.abs(v), 10), 0]; }
      const k = Math.floor(R() * 7), q = R(); return [0.40 + 0.03 * Math.cos(k) + 0.20 * q, -0.16 + (k - 3) * 0.028 * (1 + 1.4 * q) + 0.01 * Math.sin(q * 9 + k), 0.9 * (1 - 0.6 * q), 0.7 * q]; } },
    { n: 14000, c: [1.0, 0.60, 0.28], c2: [1.0, 0.82, 0.50], at: FILM.pick([-0.30, -0.195], [0.185, -0.045]), s: FILM.pick(0.30, 0.215), a: 0.95, f: () => { // trilobite: head shield, ribbed body in three lobes, tail, many legs
      const u = R(), half = (y) => (y > 0.22 ? 0.30 * Math.sqrt(Math.max(1 - pw((y - 0.22) / 0.26, 2), 0)) : 0.30 * pw(Math.max(0, (y + 0.50) / 0.72), 0.55)), sd = R() < 0.5 ? -1 : 1;
      if (u < 0.16) { const q = R(); const y = -0.49 + 0.97 * q; return [sd * half(y) * (1 - 0.01 * R()), y, 1.0, 0]; }
      if (u < 0.36) { const y = 0.22 + 0.25 * R(), x = (R() * 2 - 1) * half(y); return [x, y, 0.16 + 0.5 * Math.exp(-pw((Math.abs(x) - 0.095) / 0.012, 2)) + 1.1 * Math.exp(-(pw((Math.abs(x) - 0.155) / 0.022, 2) + pw((y - 0.30) / 0.035, 2))), 0]; }
      if (u < 0.86) { const k = Math.floor(R() * 13), y0 = 0.19 - k * 0.049, x = (R() * 2 - 1) * half(y0), ax = Math.abs(x), y = y0 + (ax > 0.085 ? -(ax - 0.085) * 0.20 : 0.012) + 0.010 * g() * 0.6; return [x, y, 0.62 + 0.4 * Math.exp(-pw((ax - 0.085) / 0.010, 2)), 0]; }
      const k = Math.floor(R() * 13), q = R(), y0 = 0.17 - k * 0.049; return [sd * (half(y0) + 0.085 * q), y0 - 0.05 * q, 0.42 * (1 - q), 0.35 * q]; } },
    { n: 12000, c: [0.55, 1.0, 0.52], c2: [0.86, 1.0, 0.50], at: FILM.pick([0.60, -0.10], [0.225, 0.475]), s: FILM.pick(0.44, 0.27), a: -0.12, f: () => { // a frond: a stalk and rows of branches, each branched again
      const u = R(); if (u < 0.12) { const q = R(); return [0.018 * Math.sin(q * 3) + 0.004 * g(), -0.50 + 0.98 * q, 0.8, 0.5 * q]; }
      const k = Math.floor(R() * 15), sd = k % 2 ? 1 : -1, y0 = -0.24 + k * 0.047, len = 0.235 * Math.sin(Math.PI * pw((k + 1.2) / 16.4, 0.75)), q = R(), m = Math.floor(q * 9) / 9, w = R() < 0.62 ? R() : 0, bx = (w ? m : q) * len, by = (w ? m : q) * len * 0.72; return [sd * (0.01 + bx + w * 0.012), y0 + by + w * 0.052 * (1 - 0.6 * m) + 0.0016 * g(), (w ? 0.42 + 0.3 * w : 0.85), 0.5 * ((y0 + 0.5) + q * 0.4)]; } },
    { n: 11000, c: [1.0, 0.40, 0.36], c2: [1.0, 0.66, 0.44], at: FILM.pick([0.47, 0.265], [-0.205, 0.015]), s: FILM.pick(0.23, 0.17), a: 0.3, f: () => { // sea star: five tapering arms with rows of tube feet
      const a = R() * P2, k = ((a / P2 * 5) % 1) - 0.5, e = 0.17 + 0.33 * pw(1 - Math.abs(k) * 2, 2.1), u = R(), arm = (Math.floor(a / P2 * 5) + 0.5) / 5 * P2; if (u < 0.30) return [e * Math.cos(a), e * Math.sin(a), 1.0, 0.05]; if (u < 0.62) { const q = Math.floor(R() * 13) / 13 * 0.44 + 0.03, s = (R() < 0.5 ? -1 : 1) * 0.020 * (1 - q); return [q * Math.cos(arm) - s * Math.sin(arm) + 0.003 * g(), q * Math.sin(arm) + s * Math.cos(arm) + 0.003 * g(), 1.0, 0.1 * q]; } const q = Math.sqrt(R()) * e; return [q * Math.cos(a), q * Math.sin(a), 0.22, 0.05]; } },
    { n: 10000, c: [0.72, 0.84, 1.0], c2: [0.92, 0.96, 1.0], at: FILM.pick([-0.70, -0.10], [-0.24, 0.255]), s: FILM.pick(0.19, 0.125), a: 0, f: () => { // radiolarian: a glass lattice sphere inside a sphere, with spines
      const u = R(); if (u < 0.28) { const k = Math.floor(R() * 18), y = 1 - 2 * (k + 0.5) / 18, a = k * 2.39996, r = Math.sqrt(1 - y * y), q = 0.30 + 0.22 * R(); return [q * r * Math.cos(a), q * y, 0.95, 0]; }
      const inn = u > 0.84, n = inn ? 30 : 90, k = Math.floor(R() * n), y = 1 - 2 * (k + 0.5) / n, a = k * 2.39996, r = Math.sqrt(1 - y * y), z = r * Math.sin(a), b = R() * P2, h = (inn ? 0.05 : 0.062), rad = inn ? 0.13 : 0.31; const f = Math.abs(z); return [rad * r * Math.cos(a) + h * 0.5 * Math.cos(b) * (0.35 + 0.65 * f), rad * y + h * 0.5 * Math.sin(b), 0.30 + 0.55 * f, 0]; } },
  ];
  const forms = []; KINDS.forEach((K, id) => { const c = Math.cos(K.a), s = Math.sin(K.a); for (let i = 0; i < K.n; i++) { const p = K.f(); forms.push([K.at[0] + K.s * (p[0] * c - p[1] * s), K.at[1] + K.s * (p[0] * s + p[1] * c), p[2], id + Math.min(p[3], 0.98)]); } });
  for (let i = forms.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [forms[i], forms[j]] = [forms[j], forms[i]]; }
  const NL = 156, NP = 46; // lipids, and points in each
  // one loop that pinches into two (Cassini ovals): side s = ±1, position a along it, body angle b; gives a point and its outward normal
  const LOOP = `
vec2 cmul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
vec2 csqrt2(vec2 w){float m=length(w);return vec2(sqrt(max(.5*(m+w.x),0.)),(w.y<0.?-1.:1.)*sqrt(max(.5*(m-w.x),0.)));}
vec4 loopAt(float s,float ph,float d,float t){float A=mix(0.,.198,d),B=mix(.168,.166,d);vec2 e=vec2(cos(ph),sin(ph)),w=vec2(A*A,0.)+B*B*e,z=s*csqrt2(w),n=normalize(cmul(e,vec2(z.x,-z.y))+1e-6);
  float wob=.0045*sin(4.*ph+t*2.6+s)+.0035*sin(7.*ph-t*3.4);return vec4(z+n*wob,n);}`;
  FILM.scene(11, {
    view: { h: 1.3, y: 0.06 },
    xfadeOut: 6,
    U: (t) => ({
      uSwirl: 1 - ss(0, 1.1, t), uJoin: ss(tChem - 0.35, tLife + 0.04, t), uAlive: Math.max(t - tLife, 0) * (t > tLife ? 1 : 0), uDiv: FILM.easeInOut(ss(tAnd - 0.42, tAnd + 0.30, t)), uBloom: ss(tKept - 0.22, tKept + 0.62, t),
      uLeave: ss(D - 0.42, D, t), uAt: at, uSink: ss(-0.3, D, t), uCols: { type: 'vec3', n: 12, data: KINDS.flatMap((k) => [...k.c, ...k.c2]) },
    }),
    layers: [{
      // marine snow, and warm grains rising from the vents
      n: 5200, mb: 2, shutter: 0.9, gen: (i, Q) => [Q() * 2 - 1, Q(), 0.45 + 2.4 * Q(), Q(), Q(), Q(), Q(), i % 3 ? 0 : 1],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);float z=a0.z;vec2 q;float warm=a1.w;
  if(warm>.5){float f=fract(a0.y+uT*(.10+.12*a1.x)),v=a1.y<.55?-.60:.70;q=vec2(v*${V ? '.42' : '1.'}+(.012+.16*f*f)*sin(a1.z*40.+f*7.+uT*1.3)+.05*f*a0.x,(v<0.?-.335:-.300)-.05*uSink+.95*f);size=1.2+1.2*a1.z;col=mix(rgb(255,170,80),rgb(120,190,200),ss(.05,.55,f))*(1.-f)*(.5+2.*pow(a0.w,4.));shape=vec2(.4,0.);}
  else{q=vec2(a0.x*1.75,mod(a0.y*2.2-uT*.035*(1.+a1.x),2.2)-1.1)+.03*vec2(sin(uT*.6+a1.z*20.),cos(uT*.5+a1.x*20.));q=q/z*1.1;float r=length(q);q=rot(uSwirl*uSwirl*1.6*exp(-r*2.))*q;float coc=abs(1./z-.85)*7.;size=1.+coc;col=rgb(170,225,225)*(.18+.8*pow(a1.z,5.))/(1.+coc*.5);shape=vec2(.3,ss(1.5,4.,coc));}
  return vec4(q.x/.8889,q.y/.5,0.,1.);
}` }, {
      // the lipids: a0 = side, place on the ring, layer (1 outer, -1 inner), point; a1 = drifting place, turn, chance
      n: NL * NP, mb: (t) => (t < tLife + 0.1 || t > tAnd - 0.45 ? 3 : 1), shutter: 0.8,
      gen: (() => { const rows = Array.from({ length: NL }, (_, i) => { const o = i % 2, a = R() * P2, r = 0.10 + 0.95 * Math.sqrt(R()); return [(i >> 1) % 2 ? 1 : -1, ((Math.floor(i / 4) + 0.5 + (o ? 0.25 : 0)) / (NL / 4) * 2 - 1) * Math.PI, o ? 1 : -1, r * Math.cos(a) * FILM.pick(1, 0.45), r * Math.sin(a) * 0.66, R() * P2, R()]; }); return (i) => { const m = rows[Math.floor(i / NP)]; return [m[0], m[1], m[2], i % NP, ...m.slice(3)]; }; })(),
      glsl: `${LOOP}
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.35,0.);if(uBloom>=1.)return vec4(0.);
  float w=a0.w,k=clamp(uJoin*1.7-.7*a1.w,0.,1.);k=k*k*(3.-2.*k);
  // the molecule itself: a bright head, two waving tails hanging from it (local x: along, y: across)
  vec2 m;float head=step(w,9.5),br;
  if(head>.5){float a=w*.698,r=.0034*(w<.5?0.:1.);m=vec2(.0155,0.)+r*vec2(cos(a),sin(a));br=1.;}
  else{float j=w-10.,sd=mod(j,2.)*2.-1.,q=floor(j*.5)/17.;m=vec2(.0115-.0165*q,sd*(.0030+.0012*sin(q*8.+uT*7.+a1.w*20.+sd)));br=.42*(1.-.45*q);}
  m*=1.12;m.x*=a0.z;
  vec4 g=loopAt(a0.x,a0.y,uDiv,uT);vec2 n=g.zw,ring=g.xy+n*m.x+vec2(-n.y,n.x)*m.y;
  float turn=a1.z+uT*(.5+a1.w)*(a1.w>.5?1.:-1.);vec2 fr=a1.xy+.035*vec2(sin(uT*1.1+a1.w*30.),cos(uT*.9+a1.z*3.));vec2 fn=vec2(cos(turn),sin(turn));vec2 lo=fr+(fn*m.x*a0.z+vec2(-fn.y,fn.x)*m.y)*1.85;
  float s1=.9*(1.-k);vec2 q=mix(rot(s1)*lo,ring,k);
  float near=exp(-uAlive*3.)*step(.0001,uAlive),beat=.5+.5*sin(uAlive*7.);
  vec3 hc=mix(rgb(255,190,110),rgb(120,255,214),k),tc=mix(rgb(255,150,90),rgb(46,170,170),k);
  size=head>.5?2.7:1.25;col=(head>.5?hc*1.15:tc*1.5)*br*mix(.55,1.,k)*(1.+3.2*near+.25*beat*k)*ss(.0,.5,uT)*(1.-ss(.0,.45,uBloom));
  q+=uAt;return vec4(q.x/.8889,q.y/.5,0.,1.);
}` }, {
      // the cell's body: a faint round wall, a strand that copies itself, grains; then all of it streams out into living forms
      n: forms.length, mb: (t) => (t > tAnd - 0.45 ? 4 : 1), shutter: 0.8, gen: (i, Q) => [...forms[i], Q(), Q(), Q(), i / forms.length],
      glsl: `${LOOP}
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.45,0.);float born=ss(.45,1.,uJoin);if(born<=0.)return vec4(0.);
  float id=floor(a0.w),loose=fract(a0.w),sd=a1.x<.5?-1.:1.,part=fract(a1.w*97.);vec2 mid=vec2(sd*.198*uDiv,0.);
  vec2 c;vec3 cc;float br;
  if(part<.52){float ph=(a1.y*2.-1.)*3.14159,b=a1.z*6.28318;vec4 g=loopAt(sd,ph,uDiv,uT);vec2 z=g.xy-g.zw*.004;c=vec2(z.x,z.y*cos(b));float rim=pow(abs(cos(b)),6.);cc=rgb(60,215,196);br=.06+.40*rim*0.+.10*pow(abs(sin(b)),2.);}
  else if(part<.80){float a=a1.y*6.28318,o=.5*uDiv*sd;float r=(.060+.017*sin(a*2.+uT*.9)+.011*sin(a*3.-uT*1.3)+.005*sin(a*7.+uT*2.1))*mix(1.,.72,uDiv);float tw=step(.5,a1.z)*2.-1.;c=mid+r*vec2(cos(a+o),sin(a+o)*.86)+tw*.0052*vec2(cos(a),sin(a))*sin(a*26.+uT*3.);cc=mix(rgb(255,206,120),rgb(255,120,150),.5+.5*sin(a*26.+uT*3.));br=.62*(1.+.8*exp(-uAlive*2.5)*step(.0001,uAlive));}
  else{float a=a1.y*6.28318+uT*(.3+.5*a1.z),r=.135*sqrt(a1.z)*mix(1.,.62,uDiv);c=mid+r*vec2(cos(a),sin(a));cc=mix(rgb(150,255,190),rgb(110,200,255),a1.x);br=.30*pow(fract(a1.w*41.),3.)*3.;}
  c+=uAt;
  // where this point will live: the form it belongs to, moving as that creature moves
  vec2 f=a0.xy;float t=uT;
  if(id<.5){vec2 o=vec2(${KINDS[0].at.map((v) => v.toFixed(3)).join(',')});float pu=.5+.5*sin(t*5.2);vec2 d=f-o;d.x*=mix(1.06,.86,pu)*(1.-.25*loose*pu);d.y=d.y*mix(.97,1.05,pu);d.x+=.020*sin(loose*6.-t*5.2+d.x*14.)*loose;f=o+d+vec2(.015,.05)*(uBloom-.4);}
  else{f+=.016*loose*vec2(sin(t*4.+f.y*30.+id),.5*cos(t*3.+f.x*30.))+.006*vec2(sin(t*1.1+id*2.),cos(t*.9+id*1.7));}
  float k=clamp(uBloom*1.75-.55*fract(a1.y*7.3+a1.z)-.05*id,0.,1.);k=k*k*(3.-2.*k);
  vec2 q=mix(c,f,k),side=vec2(-(f-c).y,(f-c).x);q+=side*(.34*(a1.z-.5)+.16*sd)*sin(3.14159*k);
  int i=int(id)*2;vec3 fc=mix(uCols[i],uCols[i+1],id<.5?ss(.02,.55,loose)+.35*step(.8,a1.x):a1.z*.7);fc=pow(fc,vec3(1.6));
  size=mix(1.15,1.05+.75*pow(a1.x,6.),k);
  col=(mix(cc*br*.75,fc*a0.z*(id<.5?.80:1.0)*(.45+1.3*pow(a1.x,5.)),k)+mix(cc,fc,k)*.35*sin(3.14159*k))*born*(1.-uLeave*.85);
  return vec4(q.x/.8889,q.y/.5,0.,1.);
}` }],
    glsl: `
// the sea floor: rough ground, two tall vents, and smaller chimneys crowding behind them
float spire(float x,float c,float w,float H,float y){return H*exp(-pow(abs(x-c+.006*sin(y*70.+c*9.))/w,1.25));}
float ridge(float x,float f){float n=.045*fbm(vec2(x*3.1+f*9.,f))+.022*fbm(vec2(x*17.,f+3.)),k=${V ? '.42' : '1.'};
  if(f>1.5){float h_=n+spire(x,-.60*k,.020,.150,n)+spire(x,.70*k,.023,.185,n)+spire(x,-.655*k,.016,.082,n)+spire(x,.638*k,.015,.104,n)+spire(x,-.56*k,.012,.052,n);return h_+.010*fbm(vec2(x*70.,1.));}
  for(int i=0;i<9;i++){float c=(hash11(float(i)*3.7+f*11.)*2.-1.)*1.05,H=.05+.15*hash11(float(i)*1.3+f*5.);n=max(n,spire(x,c,.014+.02*hash11(float(i)+f*2.),H*(1.-.25*f),n)+.02);}return n+.008*fbm(vec2(x*60.,f));}
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);vec2 w=p;w.y+=.05*uSink;
  vec3 col=mix(rgb(2,12,28),rgb(6,72,100),ss(-.42,.80,p.y))*(.45+.45*fbm(p*1.4+vec2(t*.03,0.)));
  col+=rgb(60,190,215)*.13*exp(-dot(p-vec2(.1,.66),p-vec2(.1,.66))*2.6);
  // shafts of sun, slanting and shifting
  float sx=p.x+.34*(p.y-.6),sh=0.;for(int i=0;i<3;i++){float f=float(i);sh+=pow(fbm(vec2(sx*(3.+2.6*f)+t*.05*(f+1.),f*7.+t*.04)),4.)*(1.4-.3*f);}
  col+=rgb(110,215,230)*sh*ss(-.42,.65,p.y)*.34;col*=1.-.38*uBloom;
  // three ranks of chimneys, paler with distance; the near ones glow where hot water leaves them
  for(int i=0;i<3;i++){float f=float(i),h=mix(-.36,-.475,f*.5)+ridge(w.x*mix(1.5,1.,f*.5),f),d=h-w.y,g=ss(-.002,.002,d);
    vec3 rock=mix(rgb(5,44,60),rgb(3,10,18),f*.5)*(.55+.8*fbm(p*(9.+9.*f)));if(i<2)g*=.35+.5*exp(-max(d,0.)*13.);
    if(i==2){float k=${V ? '.42' : '1.'},hv=exp(-pow((w.x+.60*k)/.05,2.))+exp(-pow((w.x-.70*k)/.055,2.));rock+=rgb(255,120,44)*hv*(.60*exp(-d*24.)+.30*pow(1.-abs(2.*fbm(vec2(p.x*46.,p.y*18.))-1.),9.)*exp(-d*7.))*(.8+.2*sin(t*3.+p.y*30.));}
    col=mix(col,rock,g);col+=rgb(26,120,142)*.05*(1.-g)*exp(-max(-d,0.)*12.)*(1.-f*.4);}
  // the vents' warm breath
  for(int i=0;i<2;i++){float c=(i==0?-.60:.70)*${V ? '.42' : '1.'},yy=w.y-(i==0?-.335:-.300);if(yy>0.){float wd=.016+.17*yy,x=(p.x-c+.05*sin(yy*7.-t*1.6)*yy*4.)/wd;float sm=fbm(vec2(x*1.4+3.*float(i),yy*8.-t*1.7)+.8*fbm(vec2(x,yy*5.-t)));col+=mix(rgb(255,138,56),rgb(60,140,158),ss(.0,.30,yy))*exp(-x*x)*pow(sm,1.8)*exp(-yy*4.)*.62;}}
  // the whirl left from the storm above, dissolving into the water
  float r=length(p),a=atan(p.y,p.x),n=fbm(vec2(a*1.2+r*5.,r*9.-t));col+=rgb(190,238,245)*uSwirl*uSwirl*.55*pow(.5+.5*sin(2.*a+13.*log(r+.03)-t*2.4),4.)*exp(-r*3.2)*ss(.0,.06,r)*(.3+1.1*n);
  // the moment it becomes alive
  vec2 c=p-uAt;float l=length(c),e=uAlive;
  col*=1.-.35*ss(.42,.05,l)*uJoin*(1.-uBloom);
  if(e>0.){float v=l-.17-e*.55;col+=rgb(170,255,220)*(1.0*exp(-v*v*60000.)+.16*step(v,0.)*exp(v*12.))*exp(-e*3.2);col+=rgb(120,255,214)*(.30*exp(-e*3.)+.035)*exp(-l*l*22.)*(1.-uBloom);}
  // a spark leaves for the next scene
  vec2 to=mix(vec2(${KINDS[0].at[0].toFixed(3)},${(KINDS[0].at[1] + 0.12).toFixed(3)}),${V ? 'vec2(.03,-.40)' : 'vec2(-.50,-.10)'},ss(.15,1.,uLeave));float pl=length(p-to);
  col*=1.-.55*uLeave;col+=rgb(110,235,255)*ss(0.,.25,uLeave)*(3.*exp(-pl*pl/.00012)+.30*exp(-pl*16.));
  return col;
}`,
    post: () => ({ bloom: 1.0, thr: 0.6, grain: 0.032, vig: 0.62 }),
  });
})();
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
