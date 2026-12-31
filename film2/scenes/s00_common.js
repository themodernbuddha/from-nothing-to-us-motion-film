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
  // point cloud: rim-lit, back faces hidden, depth-of-field on distant points
  FILM.GLSL_PC = `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(0.);
  if(uAmt<=0.001)return vec4(0.);
  vec4 P=uModel*vec4(a0.xyz,1.);
  vec3 N=normalize(mat3(uModel)*a1.xyz),V=normalize(uCamPos-P.xyz);
  float nv=dot(N,V);
  if(nv<-.12)return vec4(0.);
  float rim=pow(1.-abs(nv),2.2),lam=max(dot(N,normalize(uLight)),0.);
  float crease=clamp(a0.w*.012,-.5,1.);
  vec4 clip=uVP*P;
  float coc=abs(clip.w-uFocus)*uAper*.25;
  size=uSize*(.75+.5*a1.w)*(1.+coc);
  col=mix(uCol,uRim,clamp(rim*1.4,0.,1.))*(.045+.42*lam*lam+1.15*rim+.16*max(crease,0.))*(.55+.9*pow(a1.w,3.))*uAmt/(1.+coc*coc);
  col*=1.+.35*sin(uT*3.+a1.w*60.)*step(.8,a1.w);
  col*=ss(-.98,-.58,a0.y);
  shape=vec2(.5,0.);
  return clip;
}`;
  // layer: open eyes for the front-facing head (needs uVP, uModel, uEye)
  FILM.eyeLayer = (mb) => ({
    // open eyes: iris fibres, a dark pupil, a catchlight
    n: 9000, mb, shutter: 0.8,
    gen: (i, R) => { const side = i % 2 ? 1 : -1, a = R() * 6.2832, u = R(), iris = i % 9 < 7, r = iris ? 0.0095 + 0.0165 * Math.sqrt(u) : 0.027 + 0.03 * u; const x = r * Math.cos(a), y = r * Math.sin(a), open = 0.0185 * (1 - Math.pow(x / 0.06, 2)); return [side * 0.106 + x, 0.008 + y, 0.2685 + Math.sqrt(Math.max(0.0601 * 0.0601 - r * r, 0)), Math.abs(y) < open ? 1 : 0, a, r, R(), iris ? 1 : 0]; },
    glsl: `
vec4 particle(out float size,out vec3 col,out vec2 shape){
  size=0.;col=vec3(0.);shape=vec2(.4,0.);
  if(uEye<=0.||a0.w<.5)return vec4(0.);
  if((mat3(uModel)*vec3(0.,0.,1.)).z<.35)return vec4(0.);
  float lid=ss(uEye*.026-.004,uEye*.026-.007,abs(a0.y-.008));
  vec4 clip=uVP*uModel*vec4(a0.xyz,1.);
  float x=(a1.y-.0095)/.0165,fib=.35+1.2*pow(vnoise(vec2(a1.x*9.,a1.y*90.)),2.);
  vec3 c=a1.w>.5?mix(rgb(255,170,70),rgb(60,175,185),ss(.15,.6,x))*fib*(1.-.75*ss(.75,1.,x))*.42:rgb(200,215,230)*.07;
  vec2 k=vec2(a0.x-sign(a0.x)*.106+.0075,a0.y-.0165);c+=vec3(1.,.97,.92)*1.6*exp(-dot(k,k)/.0000075);
  col=c*lid*(.6+.8*a1.z);
  size=1.25*min(2.5/max(clip.w,.1),7.);
  return clip;
}`,
    });
})();
