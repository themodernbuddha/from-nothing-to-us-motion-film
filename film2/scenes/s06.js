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
