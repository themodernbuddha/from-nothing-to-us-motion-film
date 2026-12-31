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
