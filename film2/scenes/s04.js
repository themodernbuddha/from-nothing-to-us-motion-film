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
