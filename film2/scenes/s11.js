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
