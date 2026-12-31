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
