import{V as xe,S as We,I as a0,B as Ze,F as Ge,M as n0,a as _e,C as c0,T as o0,N as i0,L as r0,c as ne,s as y,b as P,d as Le,O as He,e as Oe,f as l0,P as p0,g as h0,m as f0,h as c,D as d0,i as $,j,k as J,l as ke,n as m0,W as v0,o as u0,A as g0}from"./math-DTF22uN8.js";import{S as K,b as te,t as x0,c as b0}from"./story-config-CLEZ4xhD.js";const y0=`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,w0=`
precision highp float;
uniform sampler2D uTexA, uTexB;
uniform float uHasA, uHasB, uQ, uType, uTime, uShimmer, uMobile, uViewAspect, uImgAspect;
uniform vec2 uFocalA, uFocalB, uCenter;
uniform float uZoomA, uZoomB, uSideA, uSideB;
uniform float uGlow, uGlowR;
uniform vec2 uGlowPos;
varying vec2 vUv;

const vec3 VELVET = vec3(0.043, 0.035, 0.027);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }

vec2 coverUV(vec2 scr, vec2 focal, float zoom) {
  vec2 s = vec2(min(1.0, uViewAspect / uImgAspect), min(1.0, uImgAspect / uViewAspect)) / zoom;
  vec2 c = clamp(focal, s * 0.5, 1.0 - s * 0.5);
  vec2 uv = clamp(c + (scr - 0.5) * s, 0.001, 0.999);
  return vec2(uv.x, 1.0 - uv.y);
}
vec3 tapA(vec2 scr, float z) { return texture2D(uTexA, coverUV(scr, uFocalA, z)).rgb; }
vec3 tapB(vec2 scr, float z) { return texture2D(uTexB, coverUV(scr, uFocalB, z)).rgb; }
// Cheap 17-tap disc blur, radius in screen-height units.
vec3 imgA(vec2 scr, float z, float blur) {
  if (blur < 0.0006) return tapA(scr, z) * uHasA;
  vec3 acc = tapA(scr, z) * 0.2;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854 + 0.39;
    vec2 o = vec2(cos(a) / uViewAspect, sin(a)) * blur;
    acc += tapA(scr + o, z) * 0.065 + tapA(scr + o * 0.45, z) * 0.035;
  }
  return acc * uHasA;
}
vec3 imgB(vec2 scr, float z, float blur) {
  if (blur < 0.0006) return tapB(scr, z) * uHasB;
  vec3 acc = tapB(scr, z) * 0.2;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854 + 0.39;
    vec2 o = vec2(cos(a) / uViewAspect, sin(a)) * blur;
    acc += tapB(scr + o, z) * 0.065 + tapB(scr + o * 0.45, z) * 0.035;
  }
  return acc * uHasB;
}

// Readability: darken towards the copy (right, left, or bottom on mobile) plus a soft vignette.
float shade(vec2 scr, float side) {
  float x = scr.x, yTop = scr.y, s = 1.0;
  if (uMobile > 0.5) s *= mix(1.0, 0.16, smoothstep(0.4, 0.9, yTop));
  else if (side > 0.5) s *= mix(1.0, 0.2, smoothstep(0.4, 0.8, x));
  else if (side < -0.5) s *= mix(1.0, 0.2, smoothstep(0.6, 0.2, x));
  vec2 vq = scr - 0.5;
  s *= mix(1.0, 0.55, smoothstep(0.35, 0.85, length(vq * vec2(1.0, 1.25))));
  s *= mix(1.0, 0.7, smoothstep(0.12, 0.0, yTop));
  return s;
}

void main() {
  vec2 scr = vec2(vUv.x, 1.0 - vUv.y);        // top-down screen coords
  float q = uQ;
  int type = int(uType + 0.5);
  vec3 col = VELVET;

  if (type == 0) {
    vec2 p = scr;
    if (uShimmer > 0.0) {                      // rising heat haze (Act 3)
      float n = noise(vec2(p.x * 9.0, p.y * 14.0 + uTime * 1.6)) - 0.5;
      float n2 = noise(vec2(p.x * 23.0 + 3.1, p.y * 31.0 + uTime * 2.4)) - 0.5;
      p += uShimmer * vec2(n * 0.006 + n2 * 0.003, n2 * 0.004);
    }
    col = mix(VELVET, imgA(p, uZoomA, 0.0) * shade(scr, uSideA), uHasA);

  } else if (type == 1) {                      // DAWN: black velvet -> bloom
    vec3 b = imgB(scr, uZoomB * (1.0 + 0.1 * (1.0 - q)), 0.016 * (1.0 - q)) * shade(scr, uSideB);
    float expo = smoothstep(0.05, 1.0, q);
    vec2 lp = (scr - vec2(mix(-0.1, 0.45, q), -0.05)) * vec2(uViewAspect * 0.7, 1.2);
    float leak = exp(-dot(lp, lp) * 1.6) * sin(3.14159 * q);
    col = VELVET + b * expo * expo + vec3(1.0, 0.7, 0.36) * leak * 0.5;

  } else if (type == 2) {                      // WIPE with a sparkling gold edge (left -> right)
    float n = fbm(scr * vec2(5.0, 7.0));
    float x = scr.x + (n - 0.5) * 0.28 + (scr.y - 0.5) * 0.18;
    float edge = mix(-0.35, 1.35, q);
    float mA = smoothstep(edge - 0.05, edge + 0.05, x);           // 1 = still the old scene
    float rim = exp(-pow((x - edge) / 0.03, 2.0));
    vec3 a = imgA(scr + vec2(rim * 0.01, 0.0), uZoomA, 0.004 * rim) * shade(scr, uSideA);
    vec3 b = imgB(scr, uZoomB, 0.0) * shade(scr, uSideB);
    vec2 g = scr * vec2(110.0 * uViewAspect, 110.0);
    vec2 cell = floor(g), f = fract(g) - 0.5;
    vec2 jitter = vec2(hash(cell + 7.1), hash(cell + 3.7)) - 0.5;
    float pt = smoothstep(0.22, 0.0, length(f - jitter * 0.6));
    float spark = pt * step(0.72, hash(cell)) * smoothstep(0.2, 1.0, rim);
    col = mix(b, a, mA) + vec3(1.0, 0.78, 0.45) * rim * 0.3 + vec3(1.0, 0.92, 0.75) * spark * 0.9;

  } else if (type == 3) {                      // BURN: the old scene burns away upwards, ember edge
    float n = fbm(scr * vec2(3.2, 4.5) + vec2(0.0, q * 0.8));
    float v = (1.0 - scr.y) * 0.72 + n * 0.5;                    // the bottom burns first
    float th = mix(-0.12, 1.28, q);
    float mA = smoothstep(th - 0.012, th + 0.03, v);
    float ember = exp(-pow((v - th) / 0.02, 2.0));
    float haze = exp(-pow((v - th) / 0.12, 2.0));
    vec2 hp = scr + vec2(sin(scr.y * 80.0 + q * 30.0) * 0.004, 0.0) * haze;
    vec3 a = imgA(hp, uZoomA, 0.0) * shade(scr, uSideA);
    a *= 1.0 - 0.75 * smoothstep(th + 0.1, th, v);               // scorched just ahead of the edge
    vec3 b = imgB(hp, uZoomB, 0.0) * shade(scr, uSideB) * (0.55 + 0.45 * smoothstep(0.2, 0.9, q));
    vec3 fire = mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.82, 0.4), ember);
    col = mix(b, a, mA) + fire * ember * 0.85 + vec3(1.0, 0.45, 0.1) * haze * 0.1;

  } else if (type == 4) {                      // FOCUS: push through the steam, then pull focus
    vec3 a = imgA(scr, uZoomA * (1.0 + 0.4 * q), 0.026 * smoothstep(0.0, 0.6, q)) * shade(scr, uSideA);
    vec3 b = imgB(scr, uZoomB * (1.0 + 0.3 * (1.0 - q)), 0.026 * smoothstep(1.0, 0.4, q)) * shade(scr, uSideB);
    float w = smoothstep(0.3, 0.7, q);
    float veil = sin(3.14159 * q);
    col = mix(a, b, w) * (1.0 - 0.35 * veil) + vec3(0.92, 0.82, 0.64) * veil * 0.1 * (1.0 - scr.y * 0.6);

  } else if (type == 5) {                      // RIPPLE from the impact point
    vec2 d = scr - uCenter; d.x *= uViewAspect;
    float r = length(d), R = q * 1.7;
    float band = exp(-pow((r - R) * 6.0, 2.0));
    vec2 dir = d / max(r, 1e-4);
    vec2 off = dir * band * 0.035 * sin((r - R) * 55.0); off.x /= uViewAspect;
    vec3 a = imgA(scr + off, uZoomA, 0.0) * shade(scr, uSideA);
    vec3 b = imgB(scr + off * 0.6, uZoomB * (1.0 + 0.06 * (1.0 - q)), 0.0) * shade(scr, uSideB);
    float mA = smoothstep(R - 0.06, R + 0.06, r);
    col = mix(b, a, mA) + vec3(1.0, 0.76, 0.38) * band * 0.28;

  } else if (type == 6) {                      // TWIRL: the vortex collapses into the pour
    vec2 d = scr - uCenter; d.x *= uViewAspect;
    float r = length(d);
    float ang = q * q * 7.0 * exp(-r * 1.4);
    float cs = cos(ang), sn = sin(ang);
    d = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y) * (1.0 + q * q * 2.2);
    d.x /= uViewAspect;
    vec3 a = imgA(uCenter + d, uZoomA, 0.006 * q) * shade(scr, uSideA);
    float fade = (1.0 - smoothstep(0.25, 1.0, q)) * smoothstep(1.3 - q * 1.2, 0.0, r);
    col = mix(VELVET, a, fade) + vec3(1.0, 0.7, 0.3) * exp(-r * r * 30.0) * sin(3.14159 * q) * 0.35;
  }

  // Warm glow behind the finished bottle (Act 6 onwards)
  if (uGlow > 0.0) {
    vec2 g = scr - uGlowPos; g.x *= uViewAspect;
    float gd = dot(g, g);
    col += vec3(1.0, 0.68, 0.3) * uGlow * (exp(-gd / (uGlowR * uGlowR)) * 0.42 + exp(-gd / (uGlowR * uGlowR * 0.12)) * 0.3);
  }
  gl_FragColor = vec4(col, 1.0);
}`;function A0(X){const l={uTexA:{value:null},uTexB:{value:null},uHasA:{value:0},uHasB:{value:0},uQ:{value:0},uType:{value:0},uTime:{value:0},uShimmer:{value:0},uMobile:{value:0},uViewAspect:{value:1},uImgAspect:{value:a0},uFocalA:{value:new xe(.5,.5)},uFocalB:{value:new xe(.5,.5)},uCenter:{value:new xe(.5,.5)},uZoomA:{value:1},uZoomB:{value:1},uSideA:{value:0},uSideB:{value:0},uGlow:{value:0},uGlowR:{value:.3},uGlowPos:{value:new xe(.5,.5)}},m=new We({vertexShader:y0,fragmentShader:w0,uniforms:l,depthTest:!1,depthWrite:!1}),a=new Ze;a.setAttribute("position",new Ge([-1,-1,0,3,-1,0,-1,3,0],3)),a.setAttribute("uv",new Ge([0,0,2,0,0,2],2));const u=new n0(a,m);u.frustumCulled=!1;const N=new _e;N.add(u);const F=new c0,S={},T=new o0;let Z=null;function I(v){const C=window.innerWidth*Math.min(window.devicePixelRatio||1,2);return`img/${K[v].name}-${C>1300?2400:1200}.webp`}function V(v){return S[v]?Promise.resolve(S[v]):new Promise(C=>{T.load(I(v),A=>{A.colorSpace=i0,A.generateMipmaps=!1,A.minFilter=r0,X.initTexture(A),A.source.data=null,S[v]=A,Z?.(v),C(A)},void 0,()=>C(null))})}function E(v,C,A){const k=C>=1&&C<=5?S[C]:null;if(l["uTex"+v].value=k,l["uHas"+v].value=k?1:0,!k)return;const R=K[C];l["uFocal"+v].value.set(R.focal[0],R.focal[1]),l["uZoom"+v].value=te(A,C),l["uSide"+v].value=R.side}const w={};let G=!1;function _(v,C,A,k,R=0){l.uViewAspect.value=A.aspect,l.uMobile.value=A.mobile?1:0,l.uTime.value=C;const o=x0(v);if(o)l.uType.value=o.type,l.uQ.value=o.q,E("A",o.from,v),E("B",o.to,v),o.type===5?(ne(w,A.aspect,te(v,4),...K[4].focal),l.uCenter.value.set((.7-w.cx)/w.sx+.5,(.61-w.cy)/w.sy+.5)):o.type===6&&l.uCenter.value.set(.5,.42);else{l.uType.value=0,l.uQ.value=0;const U=Math.floor(v);E("A",U,v),l.uHasB.value=0}G=!o&&Math.floor(v)===3&&!!S[3],l.uShimmer.value=G?y(3.16,3.35,v)*(1-y(3.7,3.84,v)):0;const B=0;l.uGlow.value=B;const H=l.uHasA.value||l.uHasB.value||l.uType.value||B>0;return u.visible=!!H,u.visible}return{scene:N,camera:F,update:_,load:V,textures:S,needsTime:()=>u.visible&&l.uShimmer.value>0,set onLoad(v){Z=v}}}const le=[.79,.64,.36],W=[.91,.79,.53],z0=[.86,.28,.4],Ue=[.96,.46,.56],De=[.98,.66,.66],M0=[1,.95,.86],S0=[.99,.82,.5],Se=[[420,330,112,"red"],[65,370,82,"red"],[805,345,80,"red"],[205,160,72,"red"],[600,410,92,"pink"],[615,225,78,"pink"],[225,330,82,"ivory"],[520,600,100,"ivory"],[200,545,62,"jasmine"],[385,140,52,"jasmine"],[820,550,58,"jasmine"],[760,490,34,"jasmine"]].map(([X,l,m,a])=>({u:X/1200,v:l/670,ru:m/1200,rv:m/670,kind:a,w:m*m})),be={u:.367,v:.69,ru:.128,rv:.032},T0=`
attribute float aSize;
attribute vec4 aColor;
attribute vec3 aMisc;          // morph, angle, glint (scroll-driven)
attribute float aIdle;         // amplitude of the time-based idle drift
attribute vec3 aSeed;          // per-particle phases for the drift and the twinkle
uniform float uPx;             // pixels per world unit
uniform float uTime;
varying vec4 vColor;
varying vec3 vMisc;
varying float vTwinkle;
void main() {
  float depth = 1.0 + position.z * 0.45;
  vec2 p = position.xy;
  // idle drift: time-based, tiny, layered on top of the scroll state
  p.x += aIdle * sin(uTime * 0.31 + aSeed.x * 40.0);
  p.y += aIdle * (cos(uTime * 0.23 + aSeed.y * 30.0) + 0.5 * sin(uTime * 0.57 + aSeed.z * 20.0));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
  gl_PointSize = max(1.0, aSize * uPx * depth);
  vColor = aColor;
  vColor.a *= mix(0.5, 1.0, clamp(position.z * 0.5 + 0.5, 0.0, 1.0));   // far grains recede
  vMisc = aMisc;
  // a slow, gentle twinkle so resting glitter still catches the light
  vTwinkle = pow(0.5 + 0.5 * sin(uTime * (1.2 + aSeed.x * 2.6) + aSeed.y * 60.0), 12.0);
}`,C0=`
precision highp float;
varying vec4 vColor;
varying vec3 vMisc;
varying float vTwinkle;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y;
  float morph = vMisc.x, ang = vMisc.y, glintS = vMisc.z;
  float r = length(p);

  // droplet
  float core = smoothstep(0.5, 0.0, r);
  float drop = clamp(core * 0.9 + exp(-r * r * 6.0) * 0.5, 0.0, 1.0) * smoothstep(1.0, 0.75, r);

  // glitter: a tiny bright grain with a soft powdery halo, plus a star flare when it glints
  float grain = smoothstep(0.2, 0.0, r);
  float halo = exp(-r * r * 14.0) * 0.45;
  float c = cos(ang), s = sin(ang);
  vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  float star = exp(-abs(q.x) * 26.0) * exp(-abs(q.y) * 2.6) + exp(-abs(q.y) * 26.0) * exp(-abs(q.x) * 2.6);
  star *= smoothstep(1.0, 0.6, r);
  float glint = clamp(glintS + vTwinkle * 0.8, 0.0, 1.0);
  float glitter = clamp(grain + halo + star * glint * 1.3, 0.0, 1.0);
  vec3 glitterCol = vColor.rgb * (0.85 + grain * 0.5) + vec3(1.0, 0.93, 0.82) * (star * glint * 0.9 + grain * glint * 0.4);

  vec3 dropCol = vColor.rgb * (0.75 + core * 0.9);
  float a = mix(glitter, drop, morph) * vColor.a;
  if (a < 0.004) discard;
  vec3 col = mix(glitterCol, dropCol, morph);
  gl_FragColor = vec4(col * a, a * (1.0 - morph) * 0.3);
}`;function P0({mobile:X}){const l=X?900:2500,m=24,a=new Float32Array(l*m),u=f0(20261210);for(let t=0;t<a.length;t++)a[t]=u();const N=Se.reduce((t,s)=>t+s.w,0),F=new Float32Array(l),S=new Float32Array(l),T=new Float32Array(l*3);for(let t=0;t<l;t++){const s=t*m;let e=a[s+20]*N,n=Se[0];for(const h of Se)if(e-=h.w,e<=0){n=h;break}const i=a[s+21]*P,f=Math.sqrt(a[s+22])*.85;F[t]=n.u+Math.cos(i)*f*n.ru,S[t]=n.v+Math.sin(i)*f*n.rv;const p=a[s+23],r=(h,g,M)=>[c(h[0],g[0],M),c(h[1],g[1],M),c(h[2],g[2],M)];let d;a[s+19]<.22?d=r(S0,W,p):n.kind==="red"?d=r(z0,Ue,p):n.kind==="pink"?d=r(Ue,De,p):d=r(M0,De,p*.25),T.set(d,t*3)}const Z=new Float32Array(l*3),I=new Float32Array(l),V=new Float32Array(l*4),E=new Float32Array(l*3),w=new Ze,G=(t,s)=>new Le(t,s).setUsage(d0);w.setAttribute("position",G(Z,3)),w.setAttribute("aSize",G(I,1)),w.setAttribute("aColor",G(V,4)),w.setAttribute("aMisc",G(E,3));const _=new Float32Array(l),L=new Float32Array(l*3);for(let t=0;t<l;t++)L[t*3]=a[t*m+2],L[t*3+1]=a[t*m+3],L[t*3+2]=a[t*m+4];w.setAttribute("aIdle",G(_,1)),w.setAttribute("aSeed",new Le(L,3));const v={uPx:{value:400},uTime:{value:0}},C=new We({vertexShader:T0,fragmentShader:C0,uniforms:v,transparent:!0,depthTest:!1,depthWrite:!1,blending:l0,blendSrc:Oe,blendDst:He,blendSrcAlpha:Oe,blendDstAlpha:He}),A=new p0(w,C);A.frustumCulled=!1;const k=new _e;k.add(A);const R=new h0(-1,1,1,-1,-10,10),o={A:1,cp1:{},cp2:{},cp3:{},cp4:{},cp5:{},sizeScale:1,neck:{x:0,y:-2},center:{x:0,y:-2},bottleH:1};function B(t,s,e){const n=t*m;e.x=(a[n]*2-1)*o.A*1.05,e.y=(a[n+1]*2-1)*1.05+s*.12*(.4+a[n+2]),e.z=a[n+3]*2-1,e.size=(.006+.01*a[n+4])*o.sizeScale;const i=a[n+5];e.r=c(le[0],W[0],i),e.g=c(le[1],W[1],i),e.b=c(le[2],W[2],i),e.a=.16+.5*a[n+6]*a[n+6],e.morph=1,e.tau=s,e.idle=.022}const H=t=>(.022+.07*Math.pow(a[t*m+7],3.2))*o.sizeScale,U=t=>.7+.3*a[t*m+8];function pe(t,s){return J(F[t],S[t],o.cp1,o.A,s),s}function he(t,s){const e=t*m,n=a[e+9],i=a[e+10]+a[e+11]+a[e+19]-1.5,f=a[e+14]+a[e+17]+a[e+18]-1.5;return s.x=(-.45+1.4*n)*o.A+f*.35,s.y=.12+.3*Math.sin(n*3.6+.5)-.35*n+i*(.28+.3*n),s.z=(a[e+11]-.5)*1.6,s}function fe(t,s){const e=t*m,n=Math.sqrt(a[e+12])*.96,i=a[e+13]*P,f=be.u+Math.cos(i)*n*be.ru,p=be.v+Math.sin(i)*n*be.rv-(1-n*n)*.034*(.55+.45*a[e+14]);return J(f,p,o.cp2,o.A,s),s.z=Math.sin(i)*n*.4,s}const ee={u:.562,v0:.5,v1:-.04},de={u:.79,v:.64,ru:.07,rv:.1},Te={u:.704,v:.4},me={u:.7,v:.61},ye={u:.5,v:.49,r:.4},we=[.93,.85,.64],se=[.84,.47,.1],ae=[.98,.72,.3],ve=()=>({x:0,y:0,z:0,size:0,r:0,g:0,b:0,a:0,morph:0,tau:0,idle:0});function ue(t,s,e,n){return t.x=c(s.x,e.x,n),t.y=c(s.y,e.y,n),t.z=c(s.z,e.z,n),t.size=c(s.size,e.size,n),t.a=c(s.a,e.a,n),t.morph=c(s.morph,e.morph,n),t.r=c(s.r,e.r,n),t.g=c(s.g,e.g,n),t.b=c(s.b,e.b,n),t.tau=c(s.tau,e.tau,n),t.idle=c(s.idle,e.idle,n),t}const je=(t,s,e=1)=>{t.r=s[0]*e,t.g=s[1]*e,t.b=s[2]*e},ce=(t,s,e,n)=>{t.r=c(s[0],e[0],n),t.g=c(s[1],e[1],n),t.b=c(s[2],e[2],n)},Ae={},Q=t=>Ae[t]||(Ae[t]={x:0,y:0,z:0}),x=ve(),z=ve(),O=ve();function Ne(t,s){fe(t,s),s.size=H(t)*.62;const e=t*3;return s.r=T[e]*.86,s.g=T[e+1]*.86,s.b=T[e+2]*.86,s.a=U(t),s.morph=0,s.tau=3,s.idle=0,s}function Ce(t,s,e){const n=t*m,i=$(s),f=a[n+13]*P+s*1.5;return e.x+=i*((a[n+9]-.5)*.45+.06*Math.cos(f)),e.y+=i*(.14+.42*a[n+10]),e.z+=i*.2*Math.sin(f),e.a*=1-.3*i,e}const Qe=(t,s)=>Ce(t,1,Ne(t,s));function Pe(t,s,e){const n=t*m,i=a[n+9]*1.05+.32*s,f=.035*Math.sin(i*6.5+s*2.5+.6)*i+.02*Math.sin(i*13+a[n+10]*2),p=(.008+.05*i)*(.35+.65*a[n+11]),r=a[n+13]*P+s*5+i*7;J(ee.u+f+Math.cos(r)*p,c(ee.v0,ee.v1,i),o.cp3,o.A,e),e.z=Math.sin(r)*.35,e.size=(.02+.035*a[n+4])*o.sizeScale;const d=a[n+5];return e.r=c(we[0],W[0],d),e.g=c(we[1],W[1],d),e.b=c(we[2],W[2],d),e.a=(.1+.16*a[n+6])*(1-y(.95,1.3,i)),e.morph=1,e.tau=4,e.idle=0,e}const Be=t=>(.01+.012*a[t*m+4])*o.sizeScale;function Re(t,s,e){const n=t*m,i=J(me.u,me.v,o.cp4,o.A,Q("imp")),f=a[n+13]*P,p=(.1+.95*Math.pow(a[n+10],.7))*m0(s),r=a[n+11]<.3?Math.sin(Math.PI*Math.min(1,s*1.5))*.3*a[n+12]:0;return e.x=i.x+Math.cos(f)*p*1.15,e.y=i.y+Math.sin(f)*p*.2+r,e.z=Math.sin(f)*.6,e.size=Be(t),ce(e,ae,se,a[n+5]),e.a=.04+.8*y(0,.06,s)*(1-.72*s),e.morph=1,e.tau=5,e.idle=0,e}const qe=t=>a[t*m+20]<.42;function Ie(t,s,e){const n=t*m,i=(a[n+14]+s*1.7)%1,f=1.2,p=o.neck.y,r=(a[n+10]+a[n+11]-1)*.012*o.bottleH*4+.004*Math.sin(i*22+s*9);return e.x=o.neck.x+r*(.6+i),e.y=c(f,p,i),e.z=(a[n+12]-.5)*.2,e.size=(.012+.01*a[n+4])*o.sizeScale,ce(e,W,ae,a[n+5]),e.a=.55*y(0,.1,i)*(1-y(.86,1,i)),e.morph=1,e.tau=6,e.idle=0,e}function Ve(t,s){const e=t*m,n=a[e+10]+a[e+11]+a[e+19]-1.5,i=a[e+14]+a[e+17]+a[e+18]-1.5;return s.x=i*1.1*o.A,s.y=n*1.3,s.z=a[e+3]*2-1,s.size=(.006+.008*a[e+4])*o.sizeScale,ce(s,le,se,a[e+5]),s.a=.08+.12*a[e+6],s.morph=1,s.tau=6,s.idle=0,s}function ze(t,s){const e=t*m,n=a[e+13]*P,i=.3+1.1*Math.pow(a[e+10],.8),f=o.bottleH*1.4;return s.x=o.center.x+Math.cos(n)*i*f*.9,s.y=o.center.y+Math.sin(n)*i*f*.75,s.z=a[e+3]*2-1,s.size=(.005+.008*a[e+4])*o.sizeScale,ce(s,le,W,a[e+5]),s.a=.08+.2*a[e+6]*a[e+6],s.morph=1,s.tau=7,s.idle=.018,s}const oe=Q("F"),Y=Q("C"),ge=Q("H");function Ye(t,s,e){const n=t*m;B(t,1,O),pe(t,oe);const i=(a[n+15]-.5)*.5,f=.2+.48*a[n+16],p=$(j(s/(f*.85))),r=j((s-f)/(1-f)),d=t*3;let h=c(O.x,oe.x,p),g=c(O.y,oe.y,p)+Math.sin(Math.PI*p)*.12*(a[n+17]-.5),M=c(O.z,i,p);if(r>0){he(t,Y);const q=$(r),D=Math.sin(Math.PI*r);h=c(oe.x,Y.x,q)+D*(.16*Math.sin(a[n+18]*P)+.07*Math.sin(r*7+a[n+10]*20)),g=c(oe.y,Y.y,q)+D*(.24+.15*a[n+19]+.05*Math.cos(r*9+a[n+11]*13)),M=c(i,Y.z,q)}e.x=h,e.y=g,e.z=M,e.size=c(O.size,H(t)*c(.55,1,y(0,.2,r)),p),e.r=c(O.r,T[d],p),e.g=c(O.g,T[d+1],p),e.b=c(O.b,T[d+2],p),e.a=c(O.a,U(t)*c(.4,1,y(0,.15,r)),p),e.morph=1-p,e.tau=1+r,e.idle=.022*(1-p)+.012*Math.sin(Math.PI*r)}function $e(t,s,e){const n=t*m;he(t,Y),fe(t,ge);const i=.08+.42*a[n+17],f=.28+.06*a[n+18],p=j((s-i)/f),r=Math.min(s,i),d=Y.x+r*.25,h=Y.y-r*.12*a[n+19],g=Y.z,M=$(p),q=ke(p)*.35+M*.65,D=(.22+.3*a[n+9])*Math.sin(Math.PI*p),ie=a[n+13]*P+p*(2+1.5*a[n+10])*P;e.x=c(d,ge.x,M)+D*Math.cos(ie),e.y=c(h,ge.y,q)+D*.28*Math.sin(ie),e.z=c(g,ge.z,M)+D*Math.sin(ie),e.size=H(t)*c(1,.62,M);const re=t*3,Me=c(1,.86,M);e.r=T[re]*Me,e.g=T[re+1]*Me,e.b=T[re+2]*Me,e.a=U(t),e.morph=0,e.tau=2+p,e.idle=0;const Ee=y(.84,1,s);Ee>0&&Ce(t,Ee,e)}function Je(t,s,e){const n=t*m;Qe(t,x);const i=$(j((s-.01-.06*a[n+15])/.2)),f=a[n+21]*P,p=Math.sqrt(a[n+22]),r=J(de.u+Math.cos(f)*p*de.ru,de.v+Math.sin(f)*p*de.rv,o.cp3,o.A,Q("pot")),d=Math.sin(Math.PI*i)*(.12+.18*a[n+9]),h=a[n+13]*P+i*2*P;e.x=c(x.x,r.x,i)+d*Math.cos(h),e.y=c(x.y,r.y,i)+d*.4*Math.sin(h)+Math.sin(Math.PI*i)*.12,e.z=c(x.z,0,i)+d*Math.sin(h),e.size=x.size*c(1,.8,i),e.r=x.r,e.g=x.g,e.b=x.b,e.a=c(x.a,.16,i),e.morph=0,e.tau=3,e.idle=0;const g=j((s-(.28+.26*a[n+16]))/.3);if(g>0){Pe(t,s,z);const M=$(g),q=y(0,.6,g),D=e.x,ie=e.y,re=e.z;e.x=c(D,z.x,M),e.y=c(ie,z.y,M)+Math.sin(Math.PI*g)*.28,e.z=c(re,z.z,M),e.size=c(e.size,z.size,q),e.r=c(e.r,z.r,q),e.g=c(e.g,z.g,q),e.b=c(e.b,z.b,q),e.a=c(e.a,z.a,y(0,.5,g)),e.morph=q,e.tau=3+g}}function Ke(t,s,e){const n=t*m,i=J(Te.u,Te.v,o.cp4,o.A,Q("drop")),f=J(me.u,me.v,o.cp4,o.A,Q("imp2")),p=ke(j((s-.44)/.16)),r=c(i.x,f.x,p),d=c(i.y,f.y,p);if(s<.6){Pe(t,1,x);const h=$(j((s-.06-.2*a[n+16])/.2)),g=(1-h)*.25*a[n+9],M=a[n+13]*P+s*9;e.x=c(x.x,r+Math.cos(M)*g,h),e.y=c(x.y,d+Math.sin(M)*g*.6,h),e.z=c(x.z,0,h),e.size=c(x.size,Be(t),h),e.r=c(x.r,c(ae[0],se[0],a[n+5]),h),e.g=c(x.g,c(ae[1],se[1],a[n+5]),h),e.b=c(x.b,c(ae[2],se[2],a[n+5]),h),e.a=c(x.a,.6,y(0,.4,h))*(1-.93*y(.8,1,h)),e.morph=1,e.tau=c(4,5,h),e.idle=0}else Re(t,(s-.6)/.4,e);if(t===0){const h=.46/o.cp4.sy*y(.1,.4,s)*(1-y(.59,.62,s));h>e.size&&(e.x=r,e.y=d,e.z=0,e.size=h,je(e,ae),e.a=Math.max(e.a,y(.1,.25,s)*(1-y(.59,.62,s))))}}function Xe(t,s,e){const n=t*m;Re(t,1,x);const i=J(ye.u,ye.v,o.cp5,o.A,Q("swirl")),f=ye.r/o.cp5.sy*2,p=1-.75*y(.5,.95,s),r=(.12+.88*Math.sqrt(a[n+12]))*f*p,d=a[n+13]*P+s*(1.5+2.4/(.3+r/f)),h=r*(1+.09*Math.sin(3*d+a[n+9]*9+s*4)+.05*Math.sin(7*d+s*7));z.x=i.x+Math.cos(d)*h,z.y=i.y+Math.sin(d)*h,z.z=Math.sin(d*2+a[n+3]*6)*.4,z.size=(.012+.022*a[n+4])*o.sizeScale,ce(z,se,W,a[n+5]*.8),z.a=.22+.22*a[n+6],z.morph=1,z.tau=6,z.idle=0,ue(e,x,z,$(j((s-.25*a[n+15])/.35)));const g=y(.6+.25*a[n+16],1,s);g>0&&ue(e,e,qe(t)?Ie(t,5+s,O):Ve(t,O),g)}function e0(t,s,e){qe(t)?(Ie(t,6+s,x),x.a*=1-y(.44,.5,s),ue(e,x,ze(t,z),y(.5,.86,s))):ue(e,Ve(t,x),ze(t,z),y(.1,.85,s));const n=b0(6+s);n>0&&(e.a*=1+1.6*n,e.size*=1+.5*n)}const b=ve();let Fe=!1;function t0(t,s,e){o.A=s.aspect,o.sizeScale=s.mobile?1.25:1,o.neck=e.neck,o.center=e.center,o.bottleH=e.height,ne(o.cp1,s.aspect,te(t,1),...K[1].focal),ne(o.cp2,s.aspect,te(t,2),...K[2].focal),ne(o.cp3,s.aspect,te(t,3),...K[3].focal),ne(o.cp4,s.aspect,te(t,4),...K[4].focal),ne(o.cp5,s.aspect,te(t,5),...K[5].focal);const n=Math.floor(t),i=t-n,f=1-y(7.6,8,t);let p=!1;for(let r=0;r<l;r++){n<=0?B(r,j(t),b):n===1?Ye(r,i,b):n===2?$e(r,i,b):n===3?Je(r,i,b):n===4?Ke(r,i,b):n===5?Xe(r,i,b):n===6?e0(r,i,b):ze(r,b);const d=r*m;_[r]=b.idle,(b.idle>.001||b.morph<.95)&&b.a>.01&&(p=!0);const h=r*3,g=r*4;Z[h]=b.x,Z[h+1]=b.y,Z[h+2]=b.z,I[r]=b.size,V[g]=b.r,V[g+1]=b.g,V[g+2]=b.b,V[g+3]=b.a*f;const M=(a[d+5]-.5)*5,q=1.5+3*a[d+6];E[h]=b.morph,E[h+1]=a[d+7]*P+b.tau*M+.25*Math.sin(b.tau*3+a[d+8]*9);const D=Math.cos(a[d+1]*P+b.tau*q*Math.PI);E[h+2]=Math.pow(Math.max(0,D),16)*(.35+.65*a[d+7])}A.visible=f>.001,Fe=p&&A.visible,w.attributes.aIdle.needsUpdate=!0,w.attributes.position.needsUpdate=!0,w.attributes.aSize.needsUpdate=!0,w.attributes.aColor.needsUpdate=!0,w.attributes.aMisc.needsUpdate=!0}function s0(t){R.left=-t.aspect,R.right=t.aspect,R.top=1,R.bottom=-1,R.updateProjectionMatrix(),v.uPx.value=t.height/2*t.dpr}return{scene:k,camera:R,update:t0,resize:s0,count:l,setTime(t){v.uTime.value=t},needsTime:()=>Fe}}function q0(X){const l=window.devicePixelRatio||1,m=window.innerWidth<768,a=new v0({canvas:X,antialias:l<1.5,alpha:!1,powerPreference:"high-performance"});a.setClearColor(723207,1),a.autoClear=!1,a.outputColorSpace=u0,a.toneMapping=g0,a.toneMappingExposure=.95;const u={width:1,height:1,aspect:1,dpr:1,mobile:m};let N=1.5;const F=A0(a),S=P0({mobile:m}),T=[],Z={neck:{x:0,y:-2},center:{x:0,y:-2},height:.5};let I=!0;F.onLoad=()=>{I=!0};function V(){u.width=window.innerWidth,u.height=window.innerHeight,u.aspect=u.width/u.height,u.mobile=u.width<768,u.dpr=Math.min(l,N),a.setPixelRatio(u.dpr),a.setSize(u.width,u.height,!1),S.resize(u),T.forEach(o=>o.resize?.(u)),I=!0}V();let E=u.width,w=u.height;window.addEventListener("resize",()=>{const o=Math.abs(window.innerWidth-E),B=Math.abs(window.innerHeight-w);(o>0||B>120)&&(E=window.innerWidth,w=window.innerHeight,V())}),document.addEventListener("visibilitychange",()=>{document.hidden||(I=!0)});let G=0,_=0,L=0;function v(o){const B=o-G;if(G=o,B>120){_=0,L=0;return}_+=B,L++,L>=45&&(_/L>25&&N>1&&(N=Math.max(1,u.dpr-.25),V()),_=0,L=0)}let C=-1,A=-1;const k={draws:0};function R(o,B,H=0){if(document.hidden)return;const U=T.find(ee=>ee.anchors),pe=o!==C||H!==A,he=U?.visible(o,H,u),fe=U?.busy()||F.needsTime()||S.needsTime()&&!he;if(!(!pe&&!I&&!fe)){a.clear(),F.update(o,B,u,U?.anchors,H)&&a.render(F.scene,F.camera);for(const ee of T)ee.render?.(a,o,B,u,H);(pe||I)&&S.update(o,u,U?.anchors||Z),S.setTime(B),a.render(S.scene,S.camera),C=o,A=H,I=!1,k.draws++,v(performance.now())}}return{renderer:a,view:u,background:F,particles:S,layers:T,render:R,resize:V,stats:k,invalidate:()=>{I=!0}}}export{q0 as createStage};
