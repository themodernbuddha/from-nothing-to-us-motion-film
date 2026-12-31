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
