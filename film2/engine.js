// From Nothing to Us — a small deterministic film engine (WebGL2 + Canvas2D). Everything on screen is computed here:
// a full-frame GLSL field per scene, GPU point-sprite particle layers with sub-frame motion blur, and a 2D overlay.
// Coordinates in shaders: p.y spans -.5…+.5 (up), p.x spans ±.8889. Overlay coordinates are 1920×1080 (down).
// All colour is linear HDR until the final pass (exposure, bloom, streaks, ACES, grain). Captions go on last.
const FILM = (window.FILM = { FPS: 24, scenes: [], P: {} });
// index.html?v=1 is the vertical (9:16) cut. A scene's `view` then says what the tall frame shows: h = its height in
// p units (the wide frame is 1 unit tall), x/y = its centre. The wide cut always shows h 1, centred.
FILM.VERT = /[?&]v=1/.test(location.search);
FILM.W = FILM.VERT ? 1080 : 1920; FILM.H = FILM.VERT ? 1920 : 1080;
FILM.pick = (wide, tall) => (FILM.VERT ? tall : wide);

// ------------------------------------------------------------------ maths
FILM.clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
FILM.lerp = (a, b, k) => a + (b - a) * k;
FILM.ss = (a, b, x) => { const t = FILM.clamp((x - a) / (b - a || 1e-9)); return t * t * (3 - 2 * t); };
FILM.win = (x, a, b, c, d) => FILM.ss(a, b, x) * (1 - FILM.ss(c, d, x));
FILM.easeIn = (x) => x * x * x;
FILM.easeOut = (x) => 1 - Math.pow(1 - x, 3);
FILM.easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
FILM.rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
FILM.gauss = (R) => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.2831853 * R());

// column-major 4×4 matrices
const M = (FILM.m4 = {
  mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan((fov * Math.PI) / 360); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]; },
  lookAt(e, t, u) {
    const n = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = n([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), s = n(x(u, z)), y = x(z, s);
    return [s[0], y[0], z[0], 0, s[1], y[1], z[1], 0, s[2], y[2], z[2], 0, -d(s, e), -d(y, e), -d(z, e), 1];
  },
  apply(m, p) { const w = p.length > 3 ? p[3] : 1; return [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r] * w); },
});
FILM.project = (vp, p) => { const c = M.apply(vp, p); return [(c[0] / c[3] * 0.5 + 0.5) * 1920, (1 - (c[1] / c[3] * 0.5 + 0.5)) * 1080, c[3]]; };

// ------------------------------------------------------------------ cue sheet
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
FILM.cue = (i) => {
  const S = FILM.CUES.scenes, st = S[i].start, en = i + 1 < S.length ? S[i + 1].start : FILM.CUES.total, off = st / FILM.FPS;
  const L = FILM.CUES.lines[i], words = L.words.map((w) => ({ w: w.w, k: norm(w.w), t0: w.t0 - off, t1: w.t1 - off }));
  const find = (word, n = 0) => { const h = words.filter((w) => w.k === norm(word)); if (!h[n]) throw new Error(`cue ${i + 1}: no word "${word}" #${n}`); return h[n]; };
  return { start: st, dur: (en - st) / FILM.FPS, t0: L.t0 - off, t1: L.t1 - off, words, w: (x, n) => find(x, n).t0, we: (x, n) => find(x, n).t1 };
};

// ------------------------------------------------------------------ shared GLSL
const LIB = `
float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
float win(float x,float a,float b,float c,float d){return ss(a,b,x)*(1.-ss(c,d,x));}
vec3 rgb(float r,float g,float b){return pow(vec3(r,g,b)/255.,vec3(2.2));}
vec3 rgb(int r,int g,int b){return rgb(float(r),float(g),float(b));}
float hash11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hash13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec2 hash22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 hash33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x),u.y);}
float vnoise3(vec3 p){vec3 i=floor(p),f=fract(p);vec3 u=f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),u.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),u.x),u.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),u.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),u.x),u.y),u.z);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vnoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+17.3;a*=.5;}return s/.96875;}
float fbm3o(vec3 p,int o){float s=0.,a=.5,n=0.;for(int i=0;i<o;i++){s+=a*vnoise3(p);n+=a;p.xy=mat2(1.6,1.2,-1.2,1.6)*p.xy;p.z=p.z*2.02+7.1;p.xz=mat2(.8,.6,-.6,.8)*p.xz;a*=.5;}return s/n;}
float fbm3(vec3 p){return fbm3o(p,5);}
float fbm3l(vec3 p){return fbm3o(p,3);}
float ridge3(vec3 p,int o){float s=0.,a=.5,n=0.;for(int i=0;i<o;i++){float v=1.-abs(2.*vnoise3(p)-1.);s+=a*v*v;n+=a;p.xy=mat2(1.6,1.2,-1.2,1.6)*p.xy;p.z=p.z*2.02+3.7;a*=.5;}return s/n;}
float sdSeg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
float glowPt(vec2 d,float r){return exp(-dot(d,d)/(r*r));}
// stars on a jittered grid: scale = cells per unit, density 0-1, size in 1080p pixels, seed, twinkle
float starLayer(vec2 p,float sc,float den,float sz,float seed,float tw){
  vec2 q=p*sc,i=floor(q),f=fract(q);float s=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y);vec3 h=hash33(vec3(c,seed));if(h.z>den)continue;
    float b=hash12(c+seed*7.7);float r=max(sz*(.5+.8*b)/1080.,.75/uRes.y);
    vec2 d=(c+.15+.7*h.xy-q)/sc;float k=min(1.,pow(sz*(.5+.8*b)/1080./r,2.));
    s+=k*exp(-dot(d,d)/(r*r))*(.25+2.2*pow(b,5.))*(1.-tw+tw*sin(uT*(2.+5.*h.x)+h.y*30.));}
  return s;}
vec3 starCol(float h){return h<.35?vec3(1.,.82,.62):h<.7?vec3(1.,.97,.93):vec3(.72,.84,1.);}
`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform float uT; uniform vec2 uRes; uniform vec4 uView; // uView: centre, half extents in p units
`;
const VS = `#version 300 es
in vec2 a; out vec2 vUv; void main(){vUv=a*.5+.5;gl_Position=vec4(a,0.,1.);}`;

// ------------------------------------------------------------------ GL plumbing
let gl;
function program(vs, fs, label) {
  const p = gl.createProgram();
  for (const [ty, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s), ln = +(/0:(\d+)/.exec(log) || [])[1] || 0;
      throw new Error(`${label}: ${log}\n${src.split('\n').slice(Math.max(0, ln - 3), ln + 2).join('\n')}`);
    }
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${label} link: ${gl.getProgramInfoLog(p)}`);
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace(/\[0\]$/, ''); u[k] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}
function target(w, h, half = true) {
  w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t, f, w, h };
}
function canvasTex() {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}
function upload(tex, cv) {
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
}
FILM.pass = (prog, dst, tex, set) => {
  gl.useProgram(prog.p); gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : FILM.w, dst ? dst.h : FILM.h);
  let i = 0; for (const k in tex) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[k]); if (prog.u[k]) gl.uniform1i(prog.u[k], i); i++; }
  if (set) set(prog.u);
  gl.bindVertexArray(FILM.quad); gl.drawArrays(gl.TRIANGLES, 0, 3);
};

// uniforms: declared and set from whatever a scene's U() returns
const typeOf = (v) => (typeof v === 'number' ? 'float' : v.type ? v.type : { 2: 'vec2', 3: 'vec3', 4: 'vec4', 9: 'mat3', 16: 'mat4' }[v.length]);
const declare = (U) => Object.entries(U).map(([k, v]) => { const ty = typeOf(v); if (!ty) throw new Error(`uniform ${k}: unsupported value`); return `uniform ${ty} ${k}${v.type ? `[${v.n}]` : ''};`; }).join('\n') + '\n';
function setU(u, U, tag = '') {
  for (const k in U) {
    const l = u[k + tag], v = U[k]; if (!l) continue;
    if (typeof v === 'number') gl.uniform1f(l, v);
    else if (v.type) gl[{ float: 'uniform1fv', vec2: 'uniform2fv', vec3: 'uniform3fv', vec4: 'uniform4fv' }[v.type]](l, new Float32Array(v.data));
    else if (v.length === 16) gl.uniformMatrix4fv(l, false, new Float32Array(v));
    else if (v.length === 9) gl.uniformMatrix3fv(l, false, new Float32Array(v));
    else gl[`uniform${v.length}fv`](l, new Float32Array(v));
  }
}

// ------------------------------------------------------------------ scenes
FILM.scene = (i, def) => { FILM.scenes[i] = Object.assign({ view: { h: 1.45, x: 0, y: 0 }, U: () => ({}), layers: [], xfadeOut: 0, res: 1, mb: 1, shutter: 0.5, overGain: 1, overOcc: 0 }, def); };

// brightness across a particle, r = 0 at its centre and 1 at its edge: soft glow, sharp dot or bokeh disc, by vS
const PROFILE = (r) => `mix(mix((exp(-${r}*${r}*4.5)-.0111)/.9889,smoothstep(.78,.46,${r}),vS.x),smoothstep(1.,.9,${r})*(.28+.3*${r}*${r}),vS.y)`;
// A layer with `solid: {size, bias}` hides what lies behind it: its points are first drawn as overlapping discs (size, in
// 1080p pixels) into the depth buffer only, then lit where they are no more than `bias` behind that surface. A particle
// that is still flying sets gSolid = 0 and hides nothing. Depth is linear in distance.
const SOLID = `uniform float uSolid,uBias; float gSolid=1.;
float near(vec4 q){return uBias>0.?((q.w-uBias)*.1-1.)*q.w:0.;}
void splat(vec4 q,float on){gl_Position=on>.5?vec4(q.xy,(q.w*.1-1.)*q.w,q.w):vec4(3.,3.,3.,1.);gl_PointSize=min(uSolid*clamp(2.2/max(q.w,.05),1.,9.),200.);}`;
// Motion blur as continuous light, not repeated dots. Each sub-frame step places the particle at both ends of the step (the
// scene's uniforms at both moments; the second set has the suffix _B) and spreads its light evenly along the path between.
// Neighbouring steps meet without a seam and the total light stays the same. A layer with `line` joins a1.x to a1.x + line
// instead: an unmoving thread drawn from one point to the next.
function streakVS(L, dec, U0) {
  const names = [...Object.keys(U0), 'uT'], fns = [...L.glsl.matchAll(/^(?:vec[234]|mat[234]|float|int|bool|void)\s+(\w+)\s*\(/gm)].map((m) => m[1]), swap = [...names, ...fns];
  const decB = declare(Object.fromEntries(Object.entries(U0).map(([k, v]) => [`${k}_B`, v])));
  return `${HEAD}${dec}${decB}uniform float uT_B; in vec4 a0; in vec4 a1; uniform float uPx; uniform float uW; uniform vec3 uHalf; out vec3 vC; out vec2 vS; out vec4 vM; ${SOLID}
${LIB}
${L.glsl}
vec4 partA(out float s,out vec3 c,out vec2 h){return particle(s,c,h);}
${L.line ? 'vec4 gA1;\n#define a1 gA1\n' : ''}${swap.map((n) => `#define ${n} ${n}_B`).join('\n')}
${L.glsl}
vec4 partB(out float s,out vec3 c,out vec2 h){return particle(s,c,h);}
${swap.map((n) => `#undef ${n}`).join('\n')}
void main(){
  ${L.line ? `gA1=a1;gA1.x+=${L.line.toFixed(6)};` : ''}
  float s0=0.,s1=0.;vec3 c0=vec3(0.),c1=vec3(0.);vec2 h0=vec2(0.),h1=vec2(0.);vec4 q=partA(s0,c0,h0);
  if(s0<=0.||q.w<=0.||!(c0.r+c0.g+c0.b>0.)){gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;vC=vec3(0.);vS=vec2(0.);vM=vec4(0.);return;}
  float so=gSolid;vec4 e=partB(s1,c1,h1);
  q.xy=(q.xy*vec2(.8888889,.5)-uView.xy*q.w)/uView.zw;e.xy=(e.xy*vec2(.8888889,.5)-uView.xy*e.w)/uView.zw;
  if(uSolid>0.){splat(q,so);vC=vec3(0.);vS=vec2(0.);vM=vec4(0.,0.,0.,1.);return;}
  vec2 A=q.xy/q.w*uHalf.xy,B=s1>0.&&e.w>0.?e.xy/e.w*uHalf.xy:A,d=B-A;float len=length(d);
  if(len>uHalf.z){B=A;len=0.;}                                       // it wrapped round or was born again: no line across the frame
  float px=s0*2.3*uPx,k=1.;if(px<2.2){k=px*px/4.84;px=2.2;}
  float R=px*.5;vec2 dir=len>1e-3?d/len:vec2(1.,0.);
  float h=min(len*.5*max(abs(dir.x),abs(dir.y))+R*mix(1.05,1.9,h0.y),450.);
  gl_Position=vec4((A+B)*.5/uHalf.xy*q.w,near(q),q.w);gl_PointSize=2.*h;vC=c0*k*uW;vS=h0;vM=vec4(dir,len/R,h/R);}`;
}
const streakFS = (L) => `${HEAD}in vec3 vC; in vec2 vS; in vec4 vM; out vec4 o;
float th(float x){return tanh(clamp(x,-12.,12.));}
void main(){vec2 g=(gl_PointCoord*2.-1.)*vM.w;g.y=-g.y;float I;           // g: distance from the middle, in particle radii
  if(vM.z<.05){float r=length(g);if(r>1.)discard;I=${PROFILE('r')};}
  else{float u=dot(g,vM.xy),v=abs(g.x*vM.y-g.y*vM.x);if(v>1.)discard;
    float q=mix(mix(2.394,2.066,vS.x),1.126,vS.y),H=vM.z*.5;
    I=${PROFILE('v')}*(th(q*(u+H))-th(q*(u-H)))${L.line ? '*.5' : '/(q*vM.z)'};}
  o=vec4(vC*I,1.);}`;

function compileScene(s, i) {
  const U0 = s.U(0.01, 0), dec = declare(U0), custom = /#define CUSTOM_PART/.test(s.glsl);
  s.prog = program(VS, `${HEAD}${dec}in vec2 vUv; out vec4 o; uniform sampler2D PT; vec3 partTex(vec2 uv){return texture(PT,uv).rgb;}\n${LIB}\n${s.glsl}
void main(){vec2 uv=vUv;vec2 p=(uv*2.-1.)*uView.zw+uView.xy;vec3 c=scene(p,uv);o=vec4(max(c,0.),1.);}`, `scene ${i + 1}`);
  s.custom = custom;
  s.layers.forEach((L, k) => {
    L.streak = L.mb !== undefined || !!L.line;
    L.prog = program(L.streak ? streakVS(L, dec, U0) : `${HEAD}${dec}in vec4 a0; in vec4 a1; uniform float uPx; uniform float uW; out vec3 vC; out vec2 vS; ${SOLID}\n${LIB}\n${L.glsl}
void main(){float size=0.;vec3 col=vec3(0.);vec2 shape=vec2(0.);vec4 q=particle(size,col,shape);
  if(size<=0.||q.w<=0.||!(col.r+col.g+col.b>0.)){gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;vC=vec3(0.);vS=vec2(0.);return;}
  float px=size*2.3*uPx,k=1.;if(px<2.2){k=px*px/4.84;px=2.2;}
  q.xy=(q.xy*vec2(.8888889,.5)-uView.xy*q.w)/uView.zw;if(uSolid>0.){splat(q,gSolid);vC=vec3(0.);vS=vec2(0.);return;}
  gl_Position=vec4(q.xy,near(q),q.w);gl_PointSize=min(px,900.);vC=col*k*uW;vS=shape;}`,
    L.streak ? streakFS(L) : `${HEAD}in vec3 vC; in vec2 vS; out vec4 o;
void main(){float r=length(gl_PointCoord*2.-1.);if(r>1.)discard;o=vec4(vC*${PROFILE('r')},1.);}`, `scene ${i + 1} layer ${k + 1}`);
    const R = FILM.rng(1000 * (i + 1) + k * 77 + 5), buf = new Float32Array(L.n * 8);
    for (let j = 0; j < L.n; j++) buf.set(L.gen(j, R), j * 8);
    L.vao = gl.createVertexArray(); gl.bindVertexArray(L.vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    for (const [n, o] of [['a0', 0], ['a1', 16]]) { const l = gl.getAttribLocation(L.prog.p, n); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, o); } }
    gl.bindVertexArray(null);
  });
}
const val = (v, t) => (typeof v === 'function' ? v(t) : v);

// one scene, composited into dst (linear HDR)
function renderScene(i, t, frame, dst) {
  const s = FILM.scenes[i], T = FILM.T, f = 1 / FILM.FPS;
  if (!s.prog) compileScene(s, i);
  const vw = FILM.VERT ? Object.assign({ h: 1.45, x: 0, y: 0 }, val(s.view, t)) : { h: 1, x: 0, y: 0 }, eh = vw.h / 2, V = [vw.x, vw.y, (eh * FILM.W) / FILM.H, eh], px = FILM.h / vw.h / 1080;
  // particles
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.P.f); gl.viewport(0, 0, T.P.w, T.P.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  for (const L of s.layers) {
    const n = Math.max(1, Math.round(val(L.mb || 1, t))), sh = val(L.shutter ?? 0.5, t), u = L.prog.u, at = (k) => t + (n > 1 ? (k / n - 0.5) * sh * f : 0);
    gl.useProgram(L.prog.p); gl.bindVertexArray(L.vao);
    gl.uniform2f(u.uRes, FILM.w, px * 1080); gl.uniform4fv(u.uView, V); gl.uniform1f(u.uPx, px); gl.uniform1f(u.uW, 1 / n);
    if (L.streak) gl.uniform3f(u.uHalf, FILM.w / 2, FILM.h / 2, 0.22 * px * 1080);
    let U = s.U(at(0), frame);
    for (let k = 0; k < n; k++) {
      setU(u, U); gl.uniform1f(u.uT, at(k));
      if (L.streak) { if (n > 1) U = s.U(at(k + 1), frame); setU(u, U, '_B'); gl.uniform1f(u.uT_B, n > 1 ? at(k + 1) : t); }
      if (L.solid) {
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.colorMask(false, false, false, false);
        gl.uniform1f(u.uBias, L.solid.bias); gl.uniform1f(u.uSolid, L.solid.size * px); gl.drawArrays(gl.POINTS, 0, L.n);
        gl.colorMask(true, true, true, true); gl.depthMask(false); gl.uniform1f(u.uSolid, 0);
      }
      gl.drawArrays(gl.POINTS, 0, L.n);
    }
    if (L.solid) { gl.disable(gl.DEPTH_TEST); gl.depthMask(true); }       // later layers may shine through it (thoughts, eyes)
  }
  // field
  const res = val(s.res, t), F = res < 1 ? T.F2 : T.F;
  gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.viewport(0, 0, F.w, F.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  const n = Math.max(1, Math.round(val(s.mb, t))), sh = val(s.shutter, t);
  gl.blendColor(0, 0, 0, 1 / n); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE);
  for (let k = 0; k < n; k++) {
    const tt = t + (n > 1 ? ((k + 0.5) / n - 0.5) * sh * f : 0);
    FILM.pass(s.prog, F, { PT: T.P.t }, (u) => { setU(u, s.U(tt, frame)); gl.uniform1f(u.uT, tt); gl.uniform2f(u.uRes, F.w, F.h / vw.h); gl.uniform4fv(u.uView, V); });
  }
  gl.disable(gl.BLEND);
  // overlay
  const c = FILM.octx; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.shadowBlur = 0; c.clearRect(0, 0, FILM.w, FILM.h);
  if (s.draw) { c.save(); c.setTransform(px, 0, 0, px, FILM.w / 2 - (960 + vw.x * 1080) * px, FILM.h / 2 - (540 - vw.y * 1080) * px); s.draw(c, t, frame, s.U(t, frame)); c.restore(); }
  upload(FILM.otex, FILM.ocv);
  FILM.pass(FILM.P.comp, dst, { S: F.t, P: T.P.t, O: FILM.otex }, (u) => { gl.uniform1f(u.pk, s.custom ? 0 : 1); gl.uniform1f(u.og, val(s.overGain, t)); gl.uniform1f(u.oo, val(s.overOcc, t)); });
}

FILM.init = (scale = 1) => {
  FILM.scale = scale; FILM.w = Math.round(FILM.W * scale); FILM.h = Math.round(FILM.H * scale);
  const cv = document.getElementById('gl'); cv.width = FILM.w; cv.height = FILM.h;
  gl = FILM.gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false });
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('float render targets unavailable');
  gl.getExtension('OES_texture_float_linear');
  FILM.pointRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
  FILM.quad = gl.createVertexArray(); gl.bindVertexArray(FILM.quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  const H = '#version 300 es\nprecision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;\n';
  const mk = (n, fs) => { FILM.P[n] = program(VS, H + fs, n); };
  mk('comp', `uniform sampler2D S,P,O; uniform float pk,og,oo; void main(){vec4 v=texture(O,vUv);vec3 c=texture(S,vUv).rgb+texture(P,vUv).rgb*pk;
    c=c*(1.-v.a*oo)+pow(v.rgb,vec3(2.2))*og; if(!(c.r>=0.&&c.g>=0.&&c.b>=0.))c=vec3(0.); o=vec4(min(c,60.),1.);}`);
  mk('mix', 'uniform sampler2D A,B; uniform float k; void main(){o=mix(texture(A,vUv),texture(B,vUv),k);}');
  mk('copy', 'uniform sampler2D S; uniform float k; void main(){o=texture(S,vUv)*k;}');
  mk('bright', `uniform sampler2D S; uniform float thr; uniform vec2 px; void main(){vec3 c=vec3(0.);
    for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 s=min(texture(S,vUv+(vec2(x,y)-.5)*px).rgb,24.);float l=max(s.r,max(s.g,s.b));c+=s*max(l-thr*.55,0.)/(l+thr*.45+1e-4)/(1.+l*.04);}
    o=vec4(c*.25,1.);}`);
  mk('blur', `uniform sampler2D S; uniform vec2 dir; void main(){vec3 c=texture(S,vUv).rgb*.2270;
    c+=(texture(S,vUv+dir*1.3846).rgb+texture(S,vUv-dir*1.3846).rgb)*.3162;c+=(texture(S,vUv+dir*3.2308).rgb+texture(S,vUv-dir*3.2308).rgb)*.0703;o=vec4(c,1.);}`);
  mk('fin', `uniform sampler2D S,B1,B2,B3,B4,B5,ST,CAP; uniform float capA,bloom,expo,grain,vig,ca,streak,sat,fade,seed; uniform vec3 tint,lift; uniform vec2 res;
    float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
    void main(){vec2 d=vUv-.5;vec3 c;
      if(ca>0.){vec2 e=d*ca;c=vec3(texture(S,vUv+e).r,texture(S,vUv).g,texture(S,vUv-e).b);}else c=texture(S,vUv).rgb;
      vec3 b=texture(B1,vUv).rgb*.30+texture(B2,vUv).rgb*.26+texture(B3,vUv).rgb*.20+texture(B4,vUv).rgb*.15+texture(B5,vUv).rgb*.11;
      c+=b*bloom+texture(ST,vUv).rgb*streak*vec3(.55,.75,1.15);
      c*=expo*tint;c=c+lift;float l=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(l),c,sat),0.);
      vec2 vd=res.x>res.y?d*vec2(1.,.85):d*vec2(.78,.92);float r=dot(vd,vd);c*=1.-vig*smoothstep(.08,.55,r);
      c=pow(aces(c*.82),vec3(1./2.2));
      vec2 g=vUv*res;float L=dot(c,vec3(.3,.6,.1));float n=(h(floor(g)+seed*vec2(7.1,3.3))+h(floor(g*.5)+seed*vec2(1.7,9.1))-1.);
      c+=n*grain*(.35+.9*sqrt(L)*(1.-.6*L));c*=fade;
      vec4 k=texture(CAP,vUv)*capA;c=c*(1.-k.a)+k.rgb;
      c+=(h(g+seed)-.5)/255.;o=vec4(fade<=0.?vec3(0.):clamp(c,0.,1.),1.);}`);
  const w = FILM.w, h = FILM.h, T = (FILM.T = { P: target(w, h), F: target(w, h), F2: target(w / 2, h / 2), A: target(w, h), B: target(w, h), C: target(w, h), bl: [], st: [target(w / 4, h / 2), target(w / 4, h / 2)] });
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.P.f); gl.bindRenderbuffer(gl.RENDERBUFFER, gl.createRenderbuffer()); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, T.P.w, T.P.h); // particles can hide one another
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, gl.getParameter(gl.RENDERBUFFER_BINDING));
  for (let i = 1; i <= 5; i++) T.bl.push([target(w >> i, h >> i), target(w >> i, h >> i)]);
  const mkc = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  FILM.ocv = mkc(); FILM.octx = FILM.ocv.getContext('2d', { willReadFrequently: true }); FILM.otex = canvasTex();
  FILM.cap = mkc(); FILM.capCtx = FILM.cap.getContext('2d', { willReadFrequently: true }); FILM.capTex = canvasTex();
};

const POST = { bloom: 0.9, thr: 0.8, expo: 1.0, grain: 0.03, vig: 0.55, ca: 0.0, streak: 0, sthr: 2.5, tint: [1, 1, 1], sat: 1, lift: [0, 0, 0], fade: 1 };
FILM.render = (frame, opts = {}) => {
  const T = FILM.T, S = FILM.CUES.scenes;
  let i = 0; while (i + 1 < S.length && frame >= S[i + 1].start) i++;
  const s = FILM.scenes[i], t = (frame - S[i].start) / FILM.FPS;
  renderScene(i, t, frame, T.A);
  let src = T.A; const post = Object.assign({}, POST, s.post ? s.post(t) : {});
  const end = i + 1 < S.length ? S[i + 1].start : FILM.CUES.total, left = end - frame;
  if (s.xfadeOut && FILM.scenes[i + 1] && left <= s.xfadeOut) {
    const k = FILM.ss(0, 1, 1 - left / (s.xfadeOut + 1)), t2 = -left / FILM.FPS, q = Object.assign({}, POST, FILM.scenes[i + 1].post ? FILM.scenes[i + 1].post(t2) : {});
    renderScene(i + 1, t2, frame, T.B);
    FILM.pass(FILM.P.mix, T.C, { A: T.A.t, B: T.B.t }, (u) => gl.uniform1f(u.k, k)); src = T.C;
    for (const n in post) post[n] = Array.isArray(post[n]) ? post[n].map((v, j) => FILM.lerp(v, q[n][j], k)) : FILM.lerp(post[n], q[n], k);
  }
  // bloom pyramid
  FILM.pass(FILM.P.bright, T.bl[0][0], { S: src.t }, (u) => { gl.uniform1f(u.thr, post.thr); gl.uniform2f(u.px, 1 / FILM.w, 1 / FILM.h); });
  T.bl.forEach(([a, b], k) => {
    if (k) FILM.pass(FILM.P.copy, a, { S: T.bl[k - 1][0].t }, (u) => gl.uniform1f(u.k, 1));
    for (let j = 0; j < 2; j++) { FILM.pass(FILM.P.blur, b, { S: a.t }, (u) => gl.uniform2f(u.dir, (1 + j) / a.w, 0)); FILM.pass(FILM.P.blur, a, { S: b.t }, (u) => gl.uniform2f(u.dir, 0, (1 + j) / a.h)); }
  });
  // anamorphic streaks from only the hottest points
  const st = T.st;
  if (post.streak > 0) {
    FILM.pass(FILM.P.bright, st[0], { S: src.t }, (u) => { gl.uniform1f(u.thr, post.sthr); gl.uniform2f(u.px, 2 / FILM.w, 1 / FILM.h); });
    for (const step of [1, 2, 4, 8, 14, 22]) { FILM.pass(FILM.P.blur, st[1], { S: st[0].t }, (u) => gl.uniform2f(u.dir, step / st[0].w, 0)); FILM.pass(FILM.P.copy, st[0], { S: st[1].t }, (u) => gl.uniform1f(u.k, 1.15)); }
  } else { gl.bindFramebuffer(gl.FRAMEBUFFER, st[0].f); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  // captions, crisp, after grading
  const c = FILM.capCtx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, FILM.w, FILM.h); c.save(); c.scale(FILM.scale, FILM.scale);
  let capA = opts.noCaptions ? 0 : FILM.drawCaptions(c, frame / FILM.FPS);
  if (s.title && !capA) { s.title(c, t); capA = 1; }                  // large type that must stay crisp over anything (the opening)
  c.restore(); upload(FILM.capTex, FILM.cap);
  FILM.pass(FILM.P.fin, null, { S: src.t, B1: T.bl[0][0].t, B2: T.bl[1][0].t, B3: T.bl[2][0].t, B4: T.bl[3][0].t, B5: T.bl[4][0].t, ST: st[0].t, CAP: FILM.capTex }, (u) => {
    gl.uniform1f(u.capA, capA);
    for (const k of ['bloom', 'expo', 'grain', 'vig', 'ca', 'streak', 'sat', 'fade']) gl.uniform1f(u[k], post[k]);
    gl.uniform3fv(u.tint, post.tint); gl.uniform3fv(u.lift, post.lift); gl.uniform2f(u.res, FILM.W, FILM.H); gl.uniform1f(u.seed, (frame * 13) % 977);
  });
};

// ------------------------------------------------------------------ 2D helpers
const font = (o) => `${o.weight || 300} ${o.size}px Sora`;
FILM.textWidth = (ctx, s, o) => { ctx.font = font(o); const tr = (o.track || 0) * o.size; let w = 0; for (const ch of s) w += ctx.measureText(ch).width + tr; return w - tr; };
// word wrap to a width, then narrowed as far as the line count allows so the lines come out even
FILM.wrap = (ctx, s, max, width) => {
  const fit = (m) => { const out = []; for (const w of s.split(' ')) { const t = out.length ? `${out[out.length - 1]} ${w}` : w; if (out.length && width(t) <= m) out[out.length - 1] = t; else out.push(w); } return out; };
  const n = fit(max).length; let m = max; while (m > max * 0.4 && fit(m - 20).length === n && Math.max(...fit(m - 20).map(width)) <= max) m -= 20;
  return fit(m);
};
// tracked title with a soft per-letter light sweep; reveal 0-1. In the vertical cut, o.v = {y, size, x, track, max, lead}
// sets the title in screen pixels of the 1080x1920 frame, wrapped and centred.
FILM.text = (ctx, s, x, y, o) => {
  if (!FILM.VERT || !o.v) return textLine(ctx, s, x, y, o);
  const q = Object.assign({}, o, o.v, { align: 'center' }), W = (t) => FILM.textWidth(ctx, t, q), L = FILM.wrap(ctx, s, q.max || 930, W), n = s.length + 3; let at = 0;
  ctx.save(); ctx.setTransform(FILM.scale, 0, 0, FILM.scale, 0, 0);
  L.forEach((l, i) => { const rv = o.reveal === undefined ? 1 : FILM.clamp((o.reveal * n - at) / (l.length + 3)); textLine(ctx, l, q.x || 540, q.y + (i - (L.length - 1) / 2) * q.size * (q.lead || 1.3), Object.assign(q, { reveal: rv })); at += l.length; });
  ctx.restore();
};
const textLine = (ctx, s, x, y, o) => {
  const w = FILM.textWidth(ctx, s, o), tr = (o.track || 0) * o.size, ch = [...s], n = ch.length, rv = o.reveal ?? 1, soft = o.soft || 3, a = o.alpha ?? 1, col = o.color || '245,240,232';
  let cx = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  ctx.save(); ctx.font = font(o); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ch.forEach((c, i) => {
    const k = FILM.clamp((rv * (n + soft) - i) / soft), cw = ctx.measureText(c).width, hot = Math.sin(Math.PI * k) * (rv < 1 ? 1 : 0);
    if (k > 0 && c !== ' ') {
      const off = (1 - FILM.easeOut(k)) * (o.drift || 0);
      if (o.glow) { ctx.shadowColor = `rgba(${col},${0.55 * a * k})`; ctx.shadowBlur = o.glow * (1 + 1.6 * hot) * FILM.scale; }
      ctx.fillStyle = `rgba(${col},${a * k})`; ctx.fillText(c, cx + (o.driftX || 0) * (1 - k), y + off);
    }
    cx += cw + tr;
  });
  ctx.restore();
};
const sprites = {};
FILM.dot = (ctx, x, y, r, col, a) => {
  if (a <= 0 || r <= 0) return;
  let s = sprites[col]; if (!s) { s = sprites[col] = document.createElement('canvas'); s.width = s.height = 128; const c = s.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 10; i++) { const u = i / 10; g.addColorStop(u, `rgba(${col},${Math.exp(-u * u * 5) * (1 - u * u)})`); } c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
  const p = ctx.globalAlpha; ctx.globalAlpha = p * Math.min(1, a); ctx.drawImage(s, x - r, y - r, 2 * r, 2 * r); ctx.globalAlpha = p;
};
// draws the current caption at full strength and returns its fade, which the final pass applies
FILM.drawCaptions = (ctx, t) => {
  let fade = 0;
  for (const c of FILM.CUES.captions) {
    if (c.hide || t < c.t0 || t > c.t1) continue;
    fade = Math.min(FILM.ss(c.t0, c.t0 + 0.12, t), 1 - FILM.ss(c.t1 - 0.12, c.t1, t));
    const sz = FILM.pick(40, 56), lh = sz * 1.3;
    ctx.save(); ctx.font = `400 ${sz}px Sora`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = '0.4px'; ctx.shadowColor = 'rgba(0,0,0,.95)'; ctx.fillStyle = 'rgba(0,0,0,.8)';
    // tall frame: at most 780 px wide and centred on y 1395, clear of the buttons and descriptions Shorts, Reels and TikTok lay on top
    const L = FILM.VERT ? FILM.wrap(ctx, c.text, 780, (t) => ctx.measureText(t).width) : [c.text], y = FILM.pick(985, 1395 + sz * 0.35 - ((L.length - 1) * lh) / 2), put = () => L.forEach((l, i) => ctx.fillText(l, FILM.W / 2, y + i * lh));
    for (const b of [44, 26, 26, 10, 10]) { ctx.shadowBlur = b * FILM.scale; put(); }
    ctx.shadowBlur = 0; ctx.fillStyle = '#f7f3ea'; put(); ctx.restore();
  }
  return fade;
};
// baked point clouds, unpacked to 8 numbers a point: x y z, part + light it can return (whole number + 0-0.99), nx ny nz, random (see tools/bake_points.js)
FILM.pts = (name) => {
  const b = atob(window.DATA[name]), n = b.length / 12, u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  const v = new DataView(u.buffer), out = new Float32Array(n * 8), k = (name === 'body' ? 1.9 : 1.2) / 27000;
  for (let i = 0; i < n; i++) { const o = i * 12, d = i * 8; for (let j = 0; j < 3; j++) { out[d + j] = v.getInt16(o + j * 2, true) * k; out[d + 4 + j] = v.getInt8(o + 6 + j) / 127; } out[d + 3] = u[o + 11] + (u[o + 9] / 255) * 0.99; out[d + 7] = (u[o + 10] + 0.5) / 256; }
  return out;
};
