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
      n: 5200, mb: (t) => (t > D - 0.6 ? 8 : 1), shutter: 0.9,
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
      if (a > 0) FILM.text(ctx, 'THE EARLIEST MOMENT WE CAN TRACE', 960, 742, { size: 34, weight: 300, track: 0.46, align: 'center', alpha: a * 0.92, reveal: ss(tE - 0.02, tT - 0.1, t), color: '226,216,255', glow: 16, v: { y: 1262, size: 46, track: 0.24, max: 940, lead: 1.6 } });
    },
    overGain: 1.4,
    glsl: `
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);p*=1.+uSuck*7.;
  vec3 col=mix(rgb(5,5,14),rgb(2,2,6),ss(0.,.8,length(p)));
  float r=length(p),a=atan(p.x,p.y);                               // a=0 at the top, where the circle stays open
  // the light contracting to a point
  col+=vec3(.86,.93,1.)*(5.*uFl*exp(-r*r/(.0004+.05*uFl*uFl))+uFl*.4*exp(-r*4.));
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
  col+=vec3(.9,.92,1.)*uSuck*uSuck*4.*exp(-r*r/.02);
  return col*(1.-ss(.93,1.,uSuck)*.9);
}`,
    post: (t) => ({ bloom: 1.0, thr: 0.7, grain: 0.034, vig: 0.6, streak: 0.9 * Math.exp(-Math.max(t, 0) * 5) + 0.6 * ss(D - 0.4, D, t), sthr: 2.0, ca: 0.01 * ss(D - 0.5, D, t) }),
  });
})();
