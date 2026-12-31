// Scene 12 — Life takes hold. The cloud spiral becomes a swirl beneath the water; sunlight falls in soft columns
// through deep teal; mineral particles drift and gather on a warm rock; a translucent membrane encloses moving
// points; the cell divides and the two drift apart leaving faint trails; different simple forms cross, their
// colour and silhouette shifting gradually; we follow one toward brighter water, and a pulse of light leads on.
(() => {
  const C = FILM.cue(11), D = C.dur, ss = FILM.ss, win = FILM.win;
  const tChem = C.w('chemistry'), tLife = C.w('life'), tAnd = C.w('and'), tKept = C.w('kept');
  FILM.scene(11, {
    view: { h: 1.3, y: 0.06 },
    xfadeOut: 6,
    U: (t) => ({
      uSwirl: 1 - ss(0, 0.75, t), uCell: ss(tLife - 0.55, tLife + 0.1, t) * (1 - ss(tKept + 0.1, tKept + 0.5, t)),
      uDiv: ss(tAnd - 0.35, tAnd + 0.55, t), uForms: ss(tAnd + 0.1, tKept + 0.2, t), uPulse: ss(D - 0.55, D - 0.1, t), uCluster: ss(tChem - 0.4, tLife, t),
      uFollow: FILM.easeInOut(ss(tKept + 0.1, D, t)),
    }),
    layers: [{
      // marine snow and minerals drifting in depth
      n: 1500,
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
  size=1.1+coc*.7+(a1.w>.5?1.2:0.);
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
