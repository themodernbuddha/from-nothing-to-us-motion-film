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
