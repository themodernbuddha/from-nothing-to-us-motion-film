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
