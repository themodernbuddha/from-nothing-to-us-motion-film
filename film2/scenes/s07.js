// Scene 07 — First light. A golden fog fills everything; the counter runs to 380,000 years; electrons settle onto
// nuclei and, from the centre outward, the fog clears. Light streams free in every direction, until all that is left
// is its mottled afterglow — the oldest light there is — which dims as it reaches us.
(() => {
  const C = FILM.cue(6), D = C.dur, ss = FILM.ss, win = FILM.win, R = FILM.rng(707);
  const tNum = C.w('three'), tYr = C.w('years'), tLater = C.we('later'), tAt = C.w('atoms'), tLight = C.w('light'), tDark = C.we('darkness'), tIt = C.w('it'), tUs = C.w('us');
  const atoms = Array.from({ length: 34 }, (_, i) => { const a = i * 2.39996, r = 0.10 + 0.86 * Math.sqrt((i + 0.4) / 34); return { x: 960 + Math.cos(a) * r * 1000, y: 520 + Math.sin(a) * r * 560, z: 0.55 + 0.9 * R(), d: r, ph: R() * 6.28, tilt: R() * 3.14, he: R() < 0.24 }; });
  FILM.scene(6, {
    xfadeOut: 10,
    U: (t) => ({ uClear: FILM.easeInOut(ss(tAt - 0.35, tLight + 0.75, t)), uFree: Math.max(t - tLight, 0), uCmb: ss(tDark - 0.55, tIt + 0.3, t), uDim: ss(tUs + 0.1, D, t), uPush: t }),
    layers: [{
      // motes in the fog, held where they are until the light lets go
      n: 4200, gen: (i, Q) => [(Q() * 2 - 1) * 1.7, (Q() * 2 - 1) * 1.05, 0.5 + 2.4 * Q(), Q(), Q(), Q(), Q(), Q()],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  vec3 P=a0.xyz;P.xy+=.03*vec2(sin(uT+a1.x*30.),cos(uT*.8+a1.y*30.));float z=P.z-.04*uT*(1.-0.);z=max(z,.25);vec2 q=P.xy/z*1.1;
  float coc=abs(1./z-.85)*9.;size=1.3+coc;col=mix(rgb(255,205,120),rgb(255,240,210),a1.z)*(.35+1.4*pow(a0.w,4.))/(1.+coc*.35)*(1.-.8*uCmb);
  shape=vec2(.2,ss(2.,5.,coc));return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }, {
      // freed light: long straight rays leaving every point, past the camera and on
      n: 5200, mb: 10, shutter: 2.2, gen: (i, Q) => { const u = Q() * 2 - 1, a = Q() * 6.2832, s = Math.sqrt(1 - u * u); return [s * Math.cos(a), s * Math.sin(a), u, Q(), Q(), Q(), Q(), Q()]; },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.3,0.);if(uFree<=0.)return vec4(0.);
  float e=uFree-a0.w*1.5;if(e<=0.)return vec4(0.);
  vec3 P=a0.xyz*(.06+2.3*e);float z=2.4-P.z;if(z<.15)return vec4(0.);
  vec2 q=P.xy/z*1.6;size=1.2+1.1/z;
  col=mix(rgb(255,214,140),vec3(1.,.98,.95),a1.x)*(3.+9.*pow(a1.y,5.))*exp(-e*1.5)*ss(0.,.06,e)*(1.-uCmb*.9);
  return vec4(q.x/.8889,q.y/.5,0.,1.);
}`,
    }],
    draw(ctx, t) {
      ctx.globalCompositeOperation = 'lighter';
      // atoms: an electron drops into orbit around each nucleus as the clear region reaches it
      for (const a of atoms) {
        const t0 = tAt - 0.25 + a.d * 1.15, k = ss(t0, t0 + 0.4, t), o = k * (1 - ss(tDark - 0.7, tDark - 0.1, t)); if (o <= 0) continue;
        const r = (a.he ? 46 : 36) * a.z, z = 1 + 0.05 * t, x = 960 + (a.x - 960) * z, y = 520 + (a.y - 520) * z, th = a.ph + t * 6.5;
        FILM.dot(ctx, x, y, r * 2.4, '255,190,100', 0.20 * o); FILM.dot(ctx, x, y, 11 * a.z, a.he ? '255,235,190' : '255,205,160', o);
        ctx.save(); ctx.translate(x, y); ctx.rotate(a.tilt); ctx.strokeStyle = `rgba(150,215,255,${0.55 * o})`; ctx.lineWidth = 1.3;
        const R1 = r * (1 + 2.2 * (1 - k)); ctx.beginPath(); ctx.ellipse(0, 0, R1, R1 * 0.42, 0, 0, 6.2832); ctx.stroke();
        for (let j = 0; j < (a.he ? 2 : 1); j++) FILM.dot(ctx, R1 * Math.cos(th + j * Math.PI), R1 * 0.42 * Math.sin(th + j * Math.PI), 11, '170,230,255', o); ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
      const o = 1 - ss(tLight - 0.35, tLight - 0.05, t), a = ss(tNum - 0.05, tNum + 0.15, t) * o;
      if (a > 0) {
        const n = Math.round(380000 * FILM.easeOut(ss(tNum - 0.1, tYr, t)) / 100) * 100, s = n.toLocaleString('en-US');
        FILM.text(ctx, s, 960, 520, { size: 170, weight: 200, track: 0.02, align: 'center', alpha: a, color: '255,250,238', glow: 34, v: { y: 900, size: 178 } });
        FILM.text(ctx, 'YEARS LATER', 960, 604, { size: 38, weight: 300, track: 0.5, align: 'center', alpha: ss(tYr - 0.1, tYr + 0.15, t) * o, reveal: ss(tYr - 0.1, tLater, t), color: '255,244,222', glow: 14, v: { y: 1000, size: 54, track: 0.32 } });
      }
      const b = ss(tIt - 0.15, tIt + 0.2, t) * (1 - ss(D - 0.6, D - 0.25, t));
      if (b > 0) { ctx.save(); ctx.translate(960, FILM.pick(172, 32)); ctx.scale(FILM.pick(4.6, 3), 1); FILM.dot(ctx, 0, 0, FILM.pick(150, 210), '20,8,2', 0.72 * b); ctx.restore(); }
      if (b > 0) FILM.text(ctx, 'THE OLDEST LIGHT', 960, 186, { size: 40, weight: 300, track: 0.5, align: 'center', alpha: b * 0.95, reveal: ss(tIt - 0.15, tUs, t), color: '255,246,228', glow: 18, v: { y: 440, size: 72, track: 0.3, max: 800, lead: 1.5 } });
    },
    overGain: 1.7, overOcc: 0.7,
    glsl: `
// smooth isotropic noise, -1 to 1
float gn(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float v[4];
  for(int k=0;k<4;k++){vec2 o=vec2(k&1,k>>1);float a=6.28318*hash12(i+o);v[k]=dot(vec2(cos(a),sin(a)),f-o);}
  return 1.5*mix(mix(v[0],v[1],u.x),mix(v[2],v[3],u.x),u.y);}
// the real sky's pattern: flecks of one typical size, with fainter detail above and below it
float cmb(vec2 p){p+=.010*vec2(gn(p*9.),gn(p*9.+31.));return .66*gn(p*21.+3.)+.40*gn(rot(.7)*p*39.+9.)+.42*gn(rot(1.9)*p*8.5+1.)+.22*gn(rot(2.6)*p*80.);}
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);p/=1.+.045*uPush;vec3 col=vec3(0.);
  float r=length(p*vec2(.82,1.));
  float cl=uClear*1.35+(fbm(p*3.5+t*.1)-.5)*.28*step(.001,uClear);                 // clearing edge
  // fog: warped, lit from within, five sheets deep
  vec3 fog=vec3(0.),tr=vec3(1.);
  for(int i=0;i<5;i++){float f=float(i);vec2 q=p*(1.1+f*.5)+vec2(f*2.7,f*1.3)+vec2(.05,.02)*t*(1.6-f*.2);
    vec2 w=vec2(fbm(q*1.2+t*.06),fbm(q*1.2+4.4));float n=fbm(q*1.6+1.7*w),d=ss(.36,.72,n);
    d*=1.-ss(cl+.03,cl-.22,r+f*.03);
    vec3 c=mix(rgb(150,82,22),rgb(255,196,96),ss(.35,.75,w.y+.25*(n-.4)));
    fog+=tr*c*d*(.75-.07*f);tr*=1.-d*vec3(.55,.68,.8);}
  col+=pow(fog,vec3(1.35,1.5,1.6))*(.10+.62*exp(-r*r*2.2))+tr*mix(rgb(120,70,24)*.5,rgb(6,9,22),ss(.0,.5,uClear));
  // light glows at the clearing edge
  float ed=r-cl;col+=rgb(255,220,150)*.55*exp(-ed*ed*160.)*win(uClear,.02,.2,.8,1.)*(.5+fbm(p*8.));
  if(uFree>0.){ // the light lets go: a bright heart, shafts streaming out behind a thin front, and everything it passes warms
    float l=length(p),fr=uFree*1.15,on=1.-exp(-uFree*12.),w=l-fr;vec2 d=p/max(l,1e-4);
    float ray=(pow(vnoise3(vec3(d*9.,t*.6-l*.5)),3.)*.55+pow(vnoise3(vec3(d*27.,t+l*.7)),4.)*1.1+pow(vnoise3(vec3(d*70.,t)),6.)*1.6)*(.45+.9*vnoise(vec2(l*5.-t*2.6,atan(d.y,d.x)*2.)));
    col+=rgb(255,222,166)*exp(-uFree*3.2)*(2.6*exp(-l*13.)+.42*exp(-l*3.4));
    col+=mix(rgb(255,190,104),rgb(255,240,214),.45)*ray*on*exp(-uFree*1.25)*exp(-l*1.9)*ss(.02,-.30,w)*1.25;
    col+=rgb(255,214,150)*(1.1*exp(-w*w*26000.)+.16*step(w,0.)*exp(w*9.))*exp(-uFree*2.4)*on;}
  // the afterglow: warm and cool flecks over the whole sky
  if(uCmb>0.){vec2 s=p*(1.+.18*dot(p,p));float m=cmb(s);
    vec3 a=mix(rgb(34,74,112),rgb(190,112,54),ss(-.95,.35,m));a=mix(a,rgb(250,200,128),ss(.05,1.15,m));a=mix(a,rgb(20,44,88),ss(-.45,-1.2,m)*.7);
    col=mix(col,a*(.20+.42*exp(-r*r*1.8)),uCmb*ss(1.25,.2,r-uCmb*1.3+.4));}
  return col*(1.-uDim*.96);
}`,
    post: (t) => ({ bloom: 0.9, thr: 0.85, expo: 0.98, grain: 0.03, vig: 0.6, streak: 0.7 * win(t, tLight, tLight + 0.05, tLight + 0.1, tLight + 0.9), sthr: 2.2 }),
  });
})();
