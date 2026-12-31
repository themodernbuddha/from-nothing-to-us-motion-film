// Shared scene helpers: model matrices, cameras, the head pose, and the shader that lights a sculpted point cloud.
(() => {
  const M = FILM.m4, c = Math.cos, s = Math.sin;
  FILM.mat = {
    I: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    rotX: (a) => [1, 0, 0, 0, 0, c(a), s(a), 0, 0, -s(a), c(a), 0, 0, 0, 0, 1],
    rotY: (a) => [c(a), 0, -s(a), 0, 0, 1, 0, 0, s(a), 0, c(a), 0, 0, 0, 0, 1],
    rotZ: (a) => [c(a), s(a), 0, 0, -s(a), c(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    trans: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    scale: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
    chain: (...m) => m.reduce((a, b) => M.mul(a, b)),
  };
  FILM.camera = (eye, tgt, fov = 35, up = [0, 1, 0], near = 0.02, far = 100) => ({ eye, vp: M.mul(M.persp(fov, 16 / 9, near, far), M.lookAt(eye, tgt, up)) });
  // the head in profile, looking right (scenes 13-14)
  FILM.headCam = FILM.camera([0, -0.12, 3.35], [0, -0.16, 0], 30);
  FILM.headPose = (t, tilt = 0, lift = 0) => FILM.mat.chain(FILM.mat.trans(FILM.pick(-0.34, -0.02), 0.02 + lift, 0), FILM.mat.rotY(Math.PI / 2 - 0.06 + 0.015 * Math.sin(0.5 * t)), FILM.mat.rotX(tilt));
  // the eyes (see lib/human.js): x = height above the middle of the lids' opening, y = half its height; a0.w = part + light
  FILM.EYE = [0.126, 0.016, 0.274];
  FILM.GLSL_EYE = `
vec2 lidAt(vec3 P){float u=(abs(P.x)-.126)/.065,a=max(1.-u*u,0.),hi=.005*u+.0228*pow(a,.75),lo=.005*u-.0195*a;return vec2(P.y-.016-.5*(hi+lo),.5*(hi-lo));}`;
  // portrait light: a warm key from the upper left, a cool one from behind on the right, the folds of the face in soft shadow
  FILM.GLSL_SKIN = `
vec3 skinAt(vec3 N,float nv,float li,float part){
  float rim=pow(1.-abs(nv),2.4)*(.25+.75*ss(-.8,.1,N.y)),key=max(dot(N,normalize(vec3(-.62,.52,.72))),0.),back=max(dot(N,normalize(vec3(.96,.10,.05))),0.),fill=max(dot(N,normalize(vec3(.35,-.1,1.))),0.);
  vec3 c=2.38*li*(rgb(255,184,112)*pow(key,1.6)*1.05+rgb(255,150,96)*.055*fill+rgb(70,186,255)*(back*back*1.05+rim*.55));
  return part>.5&&part<1.5?c*vec3(1.42,.78,.74):c;}`;
  // stardust that keeps lifting off the lit side and drifting away: moves the grain, returns the light it has left (0 = not in the wind)
  FILM.GLSL_WIND = `
float windAt(inout vec3 Q,vec3 N,vec3 h,float w,float t){if(h.y>=.30*ss(.05,.75,N.x)*w)return 0.;float f=fract(t*(.26+.30*h.z)+h.x*7.);vec3 P=Q;
  Q+=(vec3(.80,.16,-.30)*f*f*(.45+.9*h.z)+.09*f*vec3(sin(t*1.6+h.x*30.+P.y*6.),cos(t*1.9+h.z*40.+P.x*5.),0.))*w;return (1.+5.*f)*pow(1.-f,1.4)*ss(0.,.04,f);}`;
  // point cloud: rim-lit, solid, depth-of-field on distant points
  FILM.SOLID = { size: 9, bias: 0.045 };
  FILM.GLSL_PC = `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(0.);
  if(uAmt<=0.001)return vec4(0.);
  vec4 P=uModel*vec4(a0.xyz,1.);
  vec3 N=normalize(mat3(uModel)*a1.xyz),V=normalize(uCamPos-P.xyz);
  float nv=dot(N,V),part=floor(a0.w),li=fract(a0.w);
  if(nv<-.05)return vec4(0.);
  float rim=pow(1.-abs(nv),2.2)*(.35+.65*ss(-.75,.1,N.y)),lam=max(dot(N,normalize(uLight)),0.);
  vec4 clip=uVP*P;
  float coc=abs(clip.w-uFocus)*uAper*.25;
  size=uSize*(.7+.55*a1.w*a1.w)*(1.+coc);
  col=mix(uCol,uRim,clamp(rim*1.4,0.,1.))*(.03+.50*lam*lam+1.05*rim)*li*(.45+1.1*pow(a1.w,4.))*uAmt/(1.+coc*coc);
  col*=1.+.35*sin(uT*3.+a1.w*60.)*step(.8,a1.w);
  col*=ss(-.98,-.58,a0.y);
  shape=vec2(.5,0.);
  return clip;
}`;
  // layer: open eyes for the front-facing head (needs uVP, uModel, uEye): iris fibres, a dark pupil, the white, a catchlight
  FILM.eyeLayer = (mb) => ({
    n: 30000, mb, shutter: 0.8,
    gen: (i, R) => { const side = i % 2 ? 1 : -1, iris = i % 10 < 7; let x, y, a = 0, r = 0; if (iris) { a = R() * 6.2832; r = 0.0084 + 0.0162 * Math.sqrt(R()); x = r * Math.cos(a); y = 0.0028 + r * Math.sin(a); } else do { x = 0.066 * (R() * 2 - 1); y = -0.022 + 0.047 * R(); r = Math.hypot(x, y - 0.0028); } while (r < 0.0242); return [side * FILM.EYE[0] + x, FILM.EYE[1] + y, FILM.EYE[2] + Math.sqrt(Math.max(0.0556 * 0.0556 - x * x - y * y, 0)), iris ? 1 : 0, a, r, R(), side]; },
    glsl: `${FILM.GLSL_EYE}
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.4,0.);
  if(uEye<=0.||(mat3(uModel)*vec3(0.,0.,1.)).z<.35)return vec4(0.);
  vec2 l=lidAt(a0.xyz);float open=l.y*uEye,edge=open-l.x;if(abs(l.x)>open)return vec4(0.);
  vec4 clip=uVP*uModel*vec4(a0.xyz,1.);
  float x=(a1.y-.0084)/.0162,w=vnoise(vec2(a1.x*3.,2.)),fib=.30+1.5*pow(vnoise(vec2(a1.x*11.,a1.y*70.)),2.);
  vec3 c=a0.w>.5?mix(rgb(255,166,58),rgb(34,146,166),ss(.10,.66,x+.35*(w-.5)))*fib*(1.-.9*ss(.74,1.,x))*.62:rgb(214,220,228)*.115*ss(.066,.030,abs(a0.x-a1.w*.126));
  c*=mix(.62,.12,ss(.35,1.5,clip.w));                                  // seen from afar the grains overlap, so each gives less
  c*=mix(.22,1.,ss(0.,.012,edge));                                     // the upper lid's shadow on the eye
  vec2 k=vec2(a0.x-a1.w*.126+.0078,a0.y-.0268);c+=vec3(1.,.97,.92)*mix(1.6,.55,ss(.35,1.5,clip.w))*exp(-dot(k,k)/.0000085);
  col=c*(.6+.8*a1.z);
  size=1.05*min(2.5/max(clip.w,.1),7.);
  return clip;
}`,
  });
})();
