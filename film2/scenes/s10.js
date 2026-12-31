// Scene 10 — Stars gather into galaxies. The ember we followed is one star among a hundred thousand: we pull back and rise
// over a turning barred spiral, see others beyond it, then fall toward one quiet sun in an outer arm.
(() => {
  const C = FILM.cue(9), D = C.dur, ss = FILM.ss, L = FILM.lerp;
  const tSt = C.w('stars'), tGal = C.w('galaxies');
  const B = [0.86, 0.004, 0.52];
  const cam = (t) => {
    const k = FILM.easeOut(ss(0, tSt + 0.5, t)), e = FILM.easeIn(ss(tGal - 0.1, D + 0.12, t)), a = 1.9 - 0.62 * k - 0.10 * t, r = L(0.25, 3.0, k), h = L(0.06, 1.55, k);
    const eye = [L(r * Math.cos(a), B[0] + 0.02, e), L(h, B[1] + 0.035, e), L(r * Math.sin(a), B[2] + 0.07, e)], m = ss(0, 0.75, e);
    return FILM.camera(eye, [L(0.02, B[0], m), L(-0.06, B[1], m), L(0, B[2], m)], 40, [FILM.pick(0.10, 0.62) * (1 - e), 1, 0], 0.005, 80);
  };
  FILM.scene(9, {
    view: { h: 1.62 },
    xfadeOut: 6,
    U: (t) => { const c = cam(t); return { uVP: c.vp, uCamPos: c.eye, uSpin: 0.09 * t, uIn: ss(-0.2, 0.35, t), uDive: ss(tGal + 0.1, D, t), uSun: B }; },
    layers: [{
      n: 150000, mb: (t) => (t > D - 0.55 || t < 0.5 ? 5 : 1), shutter: 0.8,
      gen: (i, Q) => {
        const u = Q(), kind = u < 0.13 ? 0 : u < 0.80 ? 1 : u < 0.93 ? 2 : 3; let r, th, y, br = Math.pow(Q(), 6);
        const g = () => FILM.gauss(Q);
        if (kind === 0) { r = Math.abs(g()) * 0.17; th = Q() * 6.2832; y = g() * 0.075 * Math.exp(-r * 2.5); const bar = Q() < 0.5; if (bar) { const x = g() * 0.20, z = g() * 0.05; r = Math.hypot(x, z); th = Math.atan2(z, x); } }
        else { r = 0.20 + 0.42 * -Math.log(1 - Q() * 0.965); const arm = Math.floor(Q() * 2) * Math.PI + (Q() < 0.26 ? 1.5 : 0); const w = kind === 3 ? 0.10 : kind === 2 ? 3 : 0.30; th = arm + 3.3 * Math.log(r / 0.2) + g() * w * (0.6 + 0.5 / (r + 0.4)); y = g() * 0.018 * (1 + r * 0.4); if (kind === 2) y *= 2; }
        return [r, th, y, kind, br, Q(), Q(), Q()];
      },
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  float a=-(a0.y)+uSpin/(a0.x+.25);vec3 P=vec3(a0.x*cos(a),a0.z,a0.x*sin(a));
  vec4 c=uVP*vec4(P,1.);float z=c.w;
  vec3 k=a0.w<.5?mix(rgb(255,176,96),rgb(255,214,160),a1.y):a0.w<1.5?(a1.y<.55?rgb(96,150,255):a1.y<.8?rgb(190,212,255):rgb(255,196,140)):a0.w<2.5?rgb(255,220,185):rgb(255,96,140);
  float near=1./max(z,.02);
  size=min((a0.w>2.5?2.6:1.05)+1.6*a1.x+(a0.w>2.5?1.6:.55)*near,60.);
  col=k*(a0.w<.5?.24:a0.w<1.5?.30:a0.w<2.5?.10:.30)*(.35+5.*a1.x)*uIn*ss(.01,.06,z);
  shape=vec2(a0.w>2.5?0.:.35,0.);return c;
}`,
    }, {
      // the one sun we fall toward
      n: 1, mb: 1, gen: () => [0, 0, 0, 0, 0, 0, 0, 0],
      glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){vec4 c=uVP*vec4(uSun,1.);size=min(3.+2.6/max(c.w,.02),240.)*ss(0.,.3,uDive);col=rgb(255,214,150)*6.*uDive;shape=vec2(0.);return c;}`,
    }],
    draw(ctx, t) {
      const a = ss(tSt - 0.4, tSt, t) * (1 - ss(tGal + 0.1, tGal + 0.4, t));
      if (a > 0) FILM.text(ctx, 'A GALAXY AMONG BILLIONS', 960, 150, { size: 38, weight: 300, track: 0.46, align: 'center', alpha: a * 0.95, reveal: ss(tSt - 0.4, tSt + 0.5, t), color: '232,238,255', glow: 14, v: { y: 440, size: 66, track: 0.24, max: 860, lead: 1.5 } });
    },
    overGain: 1.5,
    glsl: `
#define CUSTOM_PART
vec3 scene(vec2 p,vec2 uv){
  float t=max(uT,0.);vec3 col=mix(rgb(6,6,18),rgb(2,2,7),ss(0.,.9,length(p)));
  col+=vec3(.9,.93,1.)*starLayer(p+.02*t,16.,.4,1.3,3.,.2)*.35;
  // other galaxies, small and far
  for(int i=0;i<16;i++){float f=float(i);vec2 h=hash22(vec2(f*3.7,f*1.9))-.5,c=h*vec2(1.75,.98)+.01*t*h;vec2 d=rot(f*2.3)*(p-c);d.y*=1.6+2.4*hash11(f+.5);float s=.006+.013*hash11(f+7.),r=length(d)/s;
    float a=atan(d.y,d.x);col+=mix(rgb(255,205,150),rgb(140,170,255),hash11(f+3.))*(.8*exp(-r*r*2.)+.35*exp(-r*1.3)*(.5+.5*cos(2.*a+4.*log(r+.1))))*(1.-uDive);}
  // the disk itself: glow and dust computed on the galactic plane
  vec3 pt=partTex(uv);
  return col+pt;
}`,
    post: (t) => ({ bloom: 1.0, thr: 0.6, expo: 0.95, sat: 1.15, grain: 0.03, vig: 0.6, streak: 0.6 * ss(tGal + 0.2, D, t), sthr: 2.0 }),
  });
})();
