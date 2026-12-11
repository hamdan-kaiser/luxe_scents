import * as THREE from 'three';
import { STORY_IMAGES, bgZoom, capFlash } from '../story-config.js';
import {
  clamp, mix, smoothstep, easeInOut, easeOut, easeIn, TAU, mulberry32, coverParams, imgToWorld,
} from './math.js';

/*
  One persistent particle system for the whole story.
  Its state is a pure function of story time T (act index + progress through the act),
  so scrubbing forwards and backwards always looks right. Each act is written as
  "start exactly where the previous act ended, move, and end exactly on my end state".
  The only time-based motion is a tiny idle drift layered on top.

  World space: x in [-aspect, aspect], y in [-1, 1] (y up), z in [-1, 1] (depth, for size).
  Sizes are in world units (1 = half the screen height).
*/

// ---------- palette (sRGB 0..1) ----------
const GOLD = [0.79, 0.64, 0.36];
const GOLD_BRIGHT = [0.91, 0.79, 0.53];
// Glitter powder lifted from the flowers (Acts 1-2). Bright, because glitter adds light.
const GLITTER_ROSE = [0.86, 0.28, 0.4];
const GLITTER_ROSE_HI = [0.96, 0.46, 0.56];
const GLITTER_BLUSH = [0.98, 0.66, 0.66];
const GLITTER_IVORY = [1.0, 0.95, 0.86];
const GLITTER_GOLD = [0.99, 0.82, 0.5];

// Flowers in story-01-bloom (pixel coords in the 1200 x 670 version): x, y, radius, kind.
const FLOWERS = [
  [420, 330, 112, 'red'], [65, 370, 82, 'red'], [805, 345, 80, 'red'], [205, 160, 72, 'red'],
  [600, 410, 92, 'pink'], [615, 225, 78, 'pink'],
  [225, 330, 82, 'ivory'], [520, 600, 100, 'ivory'],
  [200, 545, 62, 'jasmine'], [385, 140, 52, 'jasmine'], [820, 550, 58, 'jasmine'], [760, 490, 34, 'jasmine'],
].map(([x, y, r, kind]) => ({ u: x / 1200, v: y / 670, ru: r / 1200, rv: r / 670, kind, w: r * r }));

// The copper bowl in story-02-harvest: centre of the opening, half-width and half-height (u, v).
const BOWL = { u: 0.367, v: 0.69, ru: 0.128, rv: 0.032 };

const VERT = /* glsl */`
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
}`;

// Glitter powder (a soft luminous grain; larger flakes flash a four-point star when they catch
// the light) blends into a round glowing droplet as `morph` goes 0 -> 1. Both add light; the
// glitter keeps a little coverage so rose tones still read over bright photos.
const FRAG = /* glsl */`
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
}`;

export function createParticles({ mobile }) {
  const N = mobile ? 900 : 2500;
  const R = 24;                               // random numbers per particle
  const rnd = new Float32Array(N * R);
  const rand = mulberry32(20261210);
  for (let i = 0; i < rnd.length; i++) rnd[i] = rand();

  // Per-particle glitter source: which flower, where on it, and its colour.
  const total = FLOWERS.reduce((s, f) => s + f.w, 0);
  const srcU = new Float32Array(N), srcV = new Float32Array(N);
  const grainCol = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const o = i * R;
    let pick = rnd[o + 20] * total, fl = FLOWERS[0];
    for (const f of FLOWERS) { pick -= f.w; if (pick <= 0) { fl = f; break; } }
    const a = rnd[o + 21] * TAU, d = Math.sqrt(rnd[o + 22]) * 0.85;
    srcU[i] = fl.u + Math.cos(a) * d * fl.ru;
    srcV[i] = fl.v + Math.sin(a) * d * fl.rv;
    const k = rnd[o + 23];
    const m3 = (c1, c2, t) => [mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t)];
    let c;
    if (rnd[o + 19] < 0.22) c = m3(GLITTER_GOLD, GOLD_BRIGHT, k);           // gold flakes in every plume
    else if (fl.kind === 'red') c = m3(GLITTER_ROSE, GLITTER_ROSE_HI, k);
    else if (fl.kind === 'pink') c = m3(GLITTER_ROSE_HI, GLITTER_BLUSH, k);
    else c = m3(GLITTER_IVORY, GLITTER_BLUSH, k * 0.25);
    grainCol.set(c, i * 3);
  }

  // GPU buffers
  const pos = new Float32Array(N * 3), size = new Float32Array(N), col = new Float32Array(N * 4), misc = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  const attr = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr(pos, 3));
  geo.setAttribute('aSize', attr(size, 1));
  geo.setAttribute('aColor', attr(col, 4));
  geo.setAttribute('aMisc', attr(misc, 3));
  const idle = new Float32Array(N), seed = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { seed[i * 3] = rnd[i * R + 2]; seed[i * 3 + 1] = rnd[i * R + 3]; seed[i * 3 + 2] = rnd[i * R + 4]; }
  geo.setAttribute('aIdle', attr(idle, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  const uniforms = { uPx: { value: 400 }, uTime: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(points);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

  // ---------- frame context ----------
  const ctx = { A: 1, cp1: {}, cp2: {}, cp3: {}, cp4: {}, cp5: {}, sizeScale: 1, neck: { x: 0, y: -2 }, center: { x: 0, y: -2 }, bottleH: 1 };

  // ---------- end states (closed form, so acts never need to replay earlier acts) ----------
  function dust(i, t, out) {          // Act 0: faint gold dust
    const o = i * R;
    out.x = (rnd[o] * 2 - 1) * ctx.A * 1.05;
    out.y = (rnd[o + 1] * 2 - 1) * 1.05 + t * 0.12 * (0.4 + rnd[o + 2]);
    out.z = rnd[o + 3] * 2 - 1;
    out.size = (0.006 + 0.01 * rnd[o + 4]) * ctx.sizeScale;
    const k = rnd[o + 5];
    out.r = mix(GOLD[0], GOLD_BRIGHT[0], k); out.g = mix(GOLD[1], GOLD_BRIGHT[1], k); out.b = mix(GOLD[2], GOLD_BRIGHT[2], k);
    out.a = 0.16 + 0.5 * rnd[o + 6] * rnd[o + 6];
    out.morph = 1;
    out.tau = t;
    out.idle = 0.022;
  }
  const grainSize = (i) => (0.022 + 0.07 * Math.pow(rnd[i * R + 7], 3.2)) * ctx.sizeScale;   // glitter: fine powder, rare big flakes
  const grainAlpha = (i) => 0.7 + 0.3 * rnd[i * R + 8];

  function flowerPos(i, out) {      // a point on one of the flowers in the bloom photo
    imgToWorld(srcU[i], srcV[i], ctx.cp1, ctx.A, out);
    return out;
  }
  function cloudPos(i, out) {       // Act 1 end: a loose, curving ribbon of petals on the breeze
    const o = i * R;
    const s = rnd[o + 9];
    const g1 = rnd[o + 10] + rnd[o + 11] + rnd[o + 19] - 1.5;        // ~gaussian spread
    const g2 = rnd[o + 14] + rnd[o + 17] + rnd[o + 18] - 1.5;
    out.x = (-0.45 + 1.4 * s) * ctx.A + g2 * 0.35;
    out.y = 0.12 + 0.3 * Math.sin(s * 3.6 + 0.5) - 0.35 * s + g1 * (0.28 + 0.3 * s);
    out.z = (rnd[o + 11] - 0.5) * 1.6;
    return out;
  }
  function heapPos(i, out) {        // Act 2 end: a soft mound in the copper bowl
    const o = i * R;
    const rad = Math.sqrt(rnd[o + 12]) * 0.96, th = rnd[o + 13] * TAU;
    const u = BOWL.u + Math.cos(th) * rad * BOWL.ru;
    const v = BOWL.v + Math.sin(th) * rad * BOWL.rv - (1 - rad * rad) * 0.034 * (0.55 + 0.45 * rnd[o + 14]);
    imgToWorld(u, v, ctx.cp2, ctx.A, out);
    out.z = Math.sin(th) * rad * 0.4;
    return out;
  }

  // ---------- story landmarks in the later photos (u, v from top-left) ----------
  const STEAM = { u: 0.562, v0: 0.5, v1: -0.04 };        // Act 3: the steam column above the flask
  const POT = { u: 0.79, v: 0.64, ru: 0.07, rv: 0.1 };   //        the copper pot of the still
  const DROP = { u: 0.704, v: 0.4 };                    // Act 4: the hanging drop
  const IMPACT = { u: 0.7, v: 0.61 };                   //        where it lands (the crown)
  const SWIRL = { u: 0.5, v: 0.49, r: 0.4 };            // Act 5: centre and radius (in v) of the swirl
  const VAPOUR = [0.93, 0.85, 0.64];
  const AMBER = [0.84, 0.47, 0.1];
  const DROPGOLD = [0.98, 0.72, 0.3];

  // ---------- state helpers ----------
  const mk = () => ({ x: 0, y: 0, z: 0, size: 0, r: 0, g: 0, b: 0, a: 0, morph: 0, tau: 0, idle: 0 });
  function lerpS(out, A, B, k) {
    out.x = mix(A.x, B.x, k); out.y = mix(A.y, B.y, k); out.z = mix(A.z, B.z, k);
    out.size = mix(A.size, B.size, k); out.a = mix(A.a, B.a, k); out.morph = mix(A.morph, B.morph, k);
    out.r = mix(A.r, B.r, k); out.g = mix(A.g, B.g, k); out.b = mix(A.b, B.b, k);
    out.tau = mix(A.tau, B.tau, k); out.idle = mix(A.idle, B.idle, k);
    return out;
  }
  const setCol = (out, c, k = 1) => { out.r = c[0] * k; out.g = c[1] * k; out.b = c[2] * k; };
  const mixCol = (out, c1, c2, k) => { out.r = mix(c1[0], c2[0], k); out.g = mix(c1[1], c2[1], k); out.b = mix(c1[2], c2[2], k); };
  const P = {};                                         // scratch points
  const pt = (name) => (P[name] ||= { x: 0, y: 0, z: 0 });
  const SA = mk(), SB = mk(), D = mk();

  // ---------- end states of each act (closed form) ----------
  function heapState(i, out) {                          // end of Act 2
    heapPos(i, out);
    out.size = grainSize(i) * 0.62;
    const pc = i * 3; out.r = grainCol[pc] * 0.86; out.g = grainCol[pc + 1] * 0.86; out.b = grainCol[pc + 2] * 0.86;
    out.a = grainAlpha(i); out.morph = 0; out.tau = 3; out.idle = 0;
    return out;
  }
  // End of Act 2 (as the bowl photo fades): the glitter lifts out of the bowl as a soft, rising cloud.
  function liftOffset(i, k, out) {
    const o = i * R;
    const e = easeInOut(k), th = rnd[o + 13] * TAU + k * 1.5;
    out.x += e * ((rnd[o + 9] - 0.5) * 0.45 + 0.06 * Math.cos(th));
    out.y += e * (0.14 + 0.42 * rnd[o + 10]);
    out.z += e * 0.2 * Math.sin(th);
    out.a *= 1 - 0.3 * e;
    return out;
  }
  const liftState = (i, out) => liftOffset(i, 1, heapState(i, out));   // Act 2 end state

  function vapourState(i, t, out) {                     // Act 3: pale gold vapour curling up the steam
    const o = i * R;
    const h = rnd[o + 9] * 1.05 + 0.32 * t;
    const sway = 0.035 * Math.sin(h * 6.5 + t * 2.5 + 0.6) * h + 0.02 * Math.sin(h * 13 + rnd[o + 10] * 2);
    const rad = (0.008 + 0.05 * h) * (0.35 + 0.65 * rnd[o + 11]);
    const th = rnd[o + 13] * TAU + t * 5 + h * 7;
    imgToWorld(STEAM.u + sway + Math.cos(th) * rad, mix(STEAM.v0, STEAM.v1, h), ctx.cp3, ctx.A, out);
    out.z = Math.sin(th) * 0.35;
    out.size = (0.02 + 0.035 * rnd[o + 4]) * ctx.sizeScale;
    const k = rnd[o + 5]; out.r = mix(VAPOUR[0], GOLD_BRIGHT[0], k); out.g = mix(VAPOUR[1], GOLD_BRIGHT[1], k); out.b = mix(VAPOUR[2], GOLD_BRIGHT[2], k);
    out.a = (0.1 + 0.16 * rnd[o + 6]) * (1 - smoothstep(0.95, 1.3, h));
    out.morph = 1; out.tau = 4; out.idle = 0;
    return out;
  }
  const ringSize = (i) => (0.01 + 0.012 * rnd[i * R + 4]) * ctx.sizeScale;
  function ringState(i, s, out) {                       // Act 4: ripple of droplets after the impact
    const o = i * R;
    const imp = imgToWorld(IMPACT.u, IMPACT.v, ctx.cp4, ctx.A, pt('imp'));
    const phi = rnd[o + 13] * TAU;
    const R0 = (0.1 + 0.95 * Math.pow(rnd[o + 10], 0.7)) * easeOut(s);
    const splash = rnd[o + 11] < 0.3 ? Math.sin(Math.PI * Math.min(1, s * 1.5)) * 0.3 * rnd[o + 12] : 0;
    out.x = imp.x + Math.cos(phi) * R0 * 1.15;
    out.y = imp.y + Math.sin(phi) * R0 * 0.2 + splash;
    out.z = Math.sin(phi) * 0.6;
    out.size = ringSize(i);
    mixCol(out, DROPGOLD, AMBER, rnd[o + 5]);
    out.a = 0.04 + 0.8 * smoothstep(0, 0.06, s) * (1 - 0.72 * s);
    out.morph = 1; out.tau = 5; out.idle = 0;
    return out;
  }
  const inStream = (i) => rnd[i * R + 20] < 0.42;
  function streamState(i, T, out) {                     // the golden pour, from the top of the frame into the neck
    const o = i * R;
    const h = (rnd[o + 14] + T * 1.7) % 1;
    const top = 1.2, bot = ctx.neck.y;
    const wob = (rnd[o + 10] + rnd[o + 11] - 1) * 0.012 * ctx.bottleH * 4 + 0.004 * Math.sin(h * 22 + T * 9);
    out.x = ctx.neck.x + wob * (0.6 + h);
    out.y = mix(top, bot, h);
    out.z = (rnd[o + 12] - 0.5) * 0.2;
    out.size = (0.012 + 0.01 * rnd[o + 4]) * ctx.sizeScale;
    mixCol(out, GOLD_BRIGHT, DROPGOLD, rnd[o + 5]);
    out.a = 0.55 * smoothstep(0, 0.1, h) * (1 - smoothstep(0.86, 1, h));
    out.morph = 1; out.tau = 6; out.idle = 0;
    return out;
  }
  function ambientState(i, out) {                       // embers left behind by the vortex
    const o = i * R;
    const g1 = rnd[o + 10] + rnd[o + 11] + rnd[o + 19] - 1.5, g2 = rnd[o + 14] + rnd[o + 17] + rnd[o + 18] - 1.5;
    out.x = g2 * 1.1 * ctx.A; out.y = g1 * 1.3; out.z = rnd[o + 3] * 2 - 1;
    out.size = (0.006 + 0.008 * rnd[o + 4]) * ctx.sizeScale;
    mixCol(out, GOLD, AMBER, rnd[o + 5]);
    out.a = 0.08 + 0.12 * rnd[o + 6];
    out.morph = 1; out.tau = 6; out.idle = 0;
    return out;
  }
  function settleState(i, out) {                        // end of Act 6: faint dust around the bottle
    const o = i * R;
    const phi = rnd[o + 13] * TAU, rr = 0.3 + 1.1 * Math.pow(rnd[o + 10], 0.8);
    const k = ctx.bottleH * 1.4;
    out.x = ctx.center.x + Math.cos(phi) * rr * k * 0.9;
    out.y = ctx.center.y + Math.sin(phi) * rr * k * 0.75;
    out.z = rnd[o + 3] * 2 - 1;
    out.size = (0.005 + 0.008 * rnd[o + 4]) * ctx.sizeScale;
    mixCol(out, GOLD, GOLD_BRIGHT, rnd[o + 5]);
    out.a = 0.08 + 0.2 * rnd[o + 6] * rnd[o + 6];
    out.morph = 1; out.tau = 7; out.idle = 0.018;
    return out;
  }

  // ---------- acts ----------
  const F = pt('F'), C = pt('C'), H = pt('H');

  // Act 1, the bloom: dust settles onto the flowers as glitter, then lifts away in shimmering plumes.
  function act1(i, t, out) {
    const o = i * R;
    dust(i, 1, D);
    flowerPos(i, F);
    const fz = (rnd[o + 15] - 0.5) * 0.5;
    const rel = 0.2 + 0.48 * rnd[o + 16];               // when this grain lifts off (photo fully visible)
    const g = easeInOut(clamp(t / (rel * 0.85)));       // dust -> glitter on the flower
    const s = clamp((t - rel) / (1 - rel));             // drift progress after release
    const pc = i * 3;
    let x = mix(D.x, F.x, g), y = mix(D.y, F.y, g) + Math.sin(Math.PI * g) * 0.12 * (rnd[o + 17] - 0.5), z = mix(D.z, fz, g);
    if (s > 0) {
      cloudPos(i, C);
      const e = easeInOut(s), bump = Math.sin(Math.PI * s);
      // glitter lifts off the flowers in soft, swirling plumes
      x = mix(F.x, C.x, e) + bump * (0.16 * Math.sin(rnd[o + 18] * TAU) + 0.07 * Math.sin(s * 7 + rnd[o + 10] * 20));
      y = mix(F.y, C.y, e) + bump * (0.24 + 0.15 * rnd[o + 19] + 0.05 * Math.cos(s * 9 + rnd[o + 11] * 13));
      z = mix(fz, C.z, e);
    }
    out.x = x; out.y = y; out.z = z;
    out.size = mix(D.size, grainSize(i) * mix(0.55, 1, smoothstep(0, 0.2, s)), g);
    out.r = mix(D.r, grainCol[pc], g); out.g = mix(D.g, grainCol[pc + 1], g); out.b = mix(D.b, grainCol[pc + 2], g);
    out.a = mix(D.a, grainAlpha(i) * mix(0.4, 1, smoothstep(0, 0.15, s)), g);
    out.morph = 1 - g;
    out.tau = 1 + s;                                    // tumble only once released
    out.idle = 0.022 * (1 - g) + 0.012 * Math.sin(Math.PI * s);
  }

  // Act 2, the harvest: the glitter swirls and pours into the bowl, gathering into a glowing heap.
  function act2(i, t, out) {
    const o = i * R;
    cloudPos(i, C);
    heapPos(i, H);
    const st = 0.08 + 0.42 * rnd[o + 17];               // every grain is in the bowl by t = 0.84
    const dur = 0.28 + 0.06 * rnd[o + 18];
    const u = clamp((t - st) / dur);
    const wt = Math.min(t, st);                         // waiting glitter drifts on the breeze
    const px = C.x + wt * 0.25, py = C.y - wt * 0.12 * rnd[o + 19], pz = C.z;
    const e = easeInOut(u), fall = easeIn(u) * 0.35 + e * 0.65;
    const rs = (0.22 + 0.3 * rnd[o + 9]) * Math.sin(Math.PI * u);
    const th = rnd[o + 13] * TAU + u * (2 + 1.5 * rnd[o + 10]) * TAU;
    out.x = mix(px, H.x, e) + rs * Math.cos(th);
    out.y = mix(py, H.y, fall) + rs * 0.28 * Math.sin(th);
    out.z = mix(pz, H.z, e) + rs * Math.sin(th);
    out.size = grainSize(i) * mix(1, 0.62, e);
    const pc = i * 3, k = mix(1, 0.86, e);
    out.r = grainCol[pc] * k; out.g = grainCol[pc + 1] * k; out.b = grainCol[pc + 2] * k;
    out.a = grainAlpha(i);
    out.morph = 0; out.tau = 2 + u; out.idle = 0;
    const lift = smoothstep(0.84, 1, t);                // the scent starts to rise as the scene fades
    if (lift > 0) liftOffset(i, lift, out);
  }

  // Act 3, distillation: as the still fades in, the rising glitter flows into its copper pot and
  // dims inside it; then it rises back out as pale gold vapour that arcs over and curls
  // up with the real steam (0.28-0.84). Nothing is left hanging where the bowl used to be.
  // (The flow into the pot runs 0.01-0.27, so it is under way during the dark moment between photos.)
  function act3(i, t, out) {
    const o = i * R;
    liftState(i, SA);
    // phase A: into the pot
    const a = easeInOut(clamp((t - 0.01 - 0.06 * rnd[o + 15]) / 0.2));   // mostly while the still fades in
    const ang = rnd[o + 21] * TAU, d = Math.sqrt(rnd[o + 22]);
    const pot = imgToWorld(POT.u + Math.cos(ang) * d * POT.ru, POT.v + Math.sin(ang) * d * POT.rv, ctx.cp3, ctx.A, pt('pot'));
    const sw = Math.sin(Math.PI * a) * (0.12 + 0.18 * rnd[o + 9]), th = rnd[o + 13] * TAU + a * 2 * TAU;
    out.x = mix(SA.x, pot.x, a) + sw * Math.cos(th);
    out.y = mix(SA.y, pot.y, a) + sw * 0.4 * Math.sin(th) + Math.sin(Math.PI * a) * 0.12;
    out.z = mix(SA.z, 0, a) + sw * Math.sin(th);
    out.size = SA.size * mix(1, 0.8, a);
    out.r = SA.r; out.g = SA.g; out.b = SA.b;
    out.a = mix(SA.a, 0.16, a);
    out.morph = 0; out.tau = 3; out.idle = 0;
    // phase B: out of the still as vapour, arcing up and joining the steam column
    const b = clamp((t - (0.28 + 0.26 * rnd[o + 16])) / 0.3);
    if (b > 0) {
      vapourState(i, t, SB);
      const e = easeInOut(b), m = smoothstep(0, 0.6, b);
      const px = out.x, py = out.y, pz = out.z;
      out.x = mix(px, SB.x, e);
      out.y = mix(py, SB.y, e) + Math.sin(Math.PI * b) * 0.28;
      out.z = mix(pz, SB.z, e);
      out.size = mix(out.size, SB.size, m);
      out.r = mix(out.r, SB.r, m); out.g = mix(out.g, SB.g, m); out.b = mix(out.b, SB.b, m);
      out.a = mix(out.a, SB.a, smoothstep(0, 0.5, b));
      out.morph = m;
      out.tau = 3 + b;
    }
  }

  // Act 4, the essence: vapour condenses into droplets, pulled into one large drop that falls;
  // on impact (70% of the act) a ring of droplets ripples outward.
  function act4(i, t, out) {
    const o = i * R;
    const drop = imgToWorld(DROP.u, DROP.v, ctx.cp4, ctx.A, pt('drop'));
    const imp = imgToWorld(IMPACT.u, IMPACT.v, ctx.cp4, ctx.A, pt('imp2'));
    const f = easeIn(clamp((t - 0.44) / 0.16));          // the drop falls 0.44-0.60
    const hx = mix(drop.x, imp.x, f), hy = mix(drop.y, imp.y, f);
    if (t < 0.6) {                                      // impact at 60%, over the visible photo
      vapourState(i, 1, SA);
      const c = easeInOut(clamp((t - 0.06 - 0.2 * rnd[o + 16]) / 0.2));
      const orbit = (1 - c) * 0.25 * rnd[o + 9], th = rnd[o + 13] * TAU + t * 9;
      out.x = mix(SA.x, hx + Math.cos(th) * orbit, c);
      out.y = mix(SA.y, hy + Math.sin(th) * orbit * 0.6, c);
      out.z = mix(SA.z, 0, c);
      out.size = mix(SA.size, ringSize(i), c);
      out.r = mix(SA.r, mix(DROPGOLD[0], AMBER[0], rnd[o + 5]), c);
      out.g = mix(SA.g, mix(DROPGOLD[1], AMBER[1], rnd[o + 5]), c);
      out.b = mix(SA.b, mix(DROPGOLD[2], AMBER[2], rnd[o + 5]), c);
      out.a = mix(SA.a, 0.6, smoothstep(0, 0.4, c)) * (1 - 0.93 * smoothstep(0.8, 1, c));
      out.morph = 1; out.tau = mix(4, 5, c); out.idle = 0;
    } else {
      ringState(i, (t - 0.6) / 0.4, out);
    }
    if (i === 0) {                                      // the hero drop
      const big = (0.46 / ctx.cp4.sy) * smoothstep(0.1, 0.4, t) * (1 - smoothstep(0.59, 0.62, t));
      if (big > out.size) {
        out.x = hx; out.y = hy; out.z = 0; out.size = big;
        setCol(out, DROPGOLD); out.a = Math.max(out.a, smoothstep(0.1, 0.25, t) * (1 - smoothstep(0.59, 0.62, t)));
      }
    }
  }

  // Act 5, the oil: droplets flow into a slow amber vortex, which narrows into a stream
  // pouring to the centre of the screen, where the bottle will appear.
  function act5(i, t, out) {
    const o = i * R;
    ringState(i, 1, SA);
    const c = imgToWorld(SWIRL.u, SWIRL.v, ctx.cp5, ctx.A, pt('swirl'));
    const Rw = (SWIRL.r / ctx.cp5.sy) * 2;
    const narrow = 1 - 0.75 * smoothstep(0.5, 0.95, t);
    const rv = (0.12 + 0.88 * Math.sqrt(rnd[o + 12])) * Rw * narrow;
    const th = rnd[o + 13] * TAU + t * (1.5 + 2.4 / (0.3 + rv / Rw));
    // curl-like flow: radius and height wobble along the orbit
    const rr = rv * (1 + 0.09 * Math.sin(3 * th + rnd[o + 9] * 9 + t * 4) + 0.05 * Math.sin(7 * th + t * 7));
    SB.x = c.x + Math.cos(th) * rr; SB.y = c.y + Math.sin(th) * rr; SB.z = Math.sin(th * 2 + rnd[o + 3] * 6) * 0.4;
    SB.size = (0.012 + 0.022 * rnd[o + 4]) * ctx.sizeScale;
    mixCol(SB, AMBER, GOLD_BRIGHT, rnd[o + 5] * 0.8);
    SB.a = 0.22 + 0.22 * rnd[o + 6]; SB.morph = 1; SB.tau = 6; SB.idle = 0;
    lerpS(out, SA, SB, easeInOut(clamp((t - 0.25 * rnd[o + 15]) / 0.35)));
    const k = smoothstep(0.6 + 0.25 * rnd[o + 16], 1, t);
    if (k > 0) lerpS(out, out, inStream(i) ? streamState(i, 5 + t, D) : ambientState(i, D), k);
  }

  // Act 6, the bottle: the stream pours into the neck while the bottle fills, then the particles
  // settle into faint dust around it.
  function act6(i, t, out) {
    if (inStream(i)) {
      streamState(i, 6 + t, SA);
      SA.a *= 1 - smoothstep(0.44, 0.5, t);             // the pour stops as the oil reaches the top (0.50)
      lerpS(out, SA, settleState(i, SB), smoothstep(0.5, 0.86, t));
    } else {
      lerpS(out, ambientState(i, SA), settleState(i, SB), smoothstep(0.1, 0.85, t));
    }
    // the cap seats: the dust around the bottle sparkles once
    const f = capFlash(6 + t);
    if (f > 0) { out.a *= 1 + 1.6 * f; out.size *= 1 + 0.5 * f; }
  }

  // ---------- per frame ----------
  const S = mk();
  let hasIdle = false;
  function update(T, view, anchors) {
    ctx.A = view.aspect;
    ctx.sizeScale = view.mobile ? 1.25 : 1;
    ctx.neck = anchors.neck; ctx.center = anchors.center; ctx.bottleH = anchors.height;
    coverParams(ctx.cp1, view.aspect, bgZoom(T, 1), ...STORY_IMAGES[1].focal);
    coverParams(ctx.cp2, view.aspect, bgZoom(T, 2), ...STORY_IMAGES[2].focal);
    coverParams(ctx.cp3, view.aspect, bgZoom(T, 3), ...STORY_IMAGES[3].focal);
    coverParams(ctx.cp4, view.aspect, bgZoom(T, 4), ...STORY_IMAGES[4].focal);
    coverParams(ctx.cp5, view.aspect, bgZoom(T, 5), ...STORY_IMAGES[5].focal);
    const act = Math.floor(T), t = T - act;
    // after the story the dust fades away gently as the page moves on
    const fadeOut = 1 - smoothstep(7.6, 8, T);

    let anyIdle = false;
    for (let i = 0; i < N; i++) {
      if (act <= 0) dust(i, clamp(T), S);
      else if (act === 1) act1(i, t, S);
      else if (act === 2) act2(i, t, S);
      else if (act === 3) act3(i, t, S);
      else if (act === 4) act4(i, t, S);
      else if (act === 5) act5(i, t, S);
      else if (act === 6) act6(i, t, S);
      else settleState(i, S);

      const o = i * R;
      idle[i] = S.idle;
      if ((S.idle > 0.001 || S.morph < 0.95) && S.a > 0.01) anyIdle = true;   // drifting dust or twinkling glitter
      const p3 = i * 3, p4 = i * 4;
      pos[p3] = S.x; pos[p3 + 1] = S.y; pos[p3 + 2] = S.z;
      size[i] = S.size;
      col[p4] = S.r; col[p4 + 1] = S.g; col[p4 + 2] = S.b; col[p4 + 3] = S.a * fadeOut;
      const spin = (rnd[o + 5] - 0.5) * 5, tumble = 1.5 + 3 * rnd[o + 6];
      misc[p3] = S.morph;
      misc[p3 + 1] = rnd[o + 7] * TAU + S.tau * spin + 0.25 * Math.sin(S.tau * 3 + rnd[o + 8] * 9);
      const flash = Math.cos(rnd[o + 1] * TAU + S.tau * tumble * Math.PI);           // turns with the scroll
      misc[p3 + 2] = Math.pow(Math.max(0, flash), 16) * (0.35 + 0.65 * rnd[o + 7]);  // brief glints
    }
    points.visible = fadeOut > 0.001;
    hasIdle = anyIdle && points.visible;
    geo.attributes.aIdle.needsUpdate = true;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
    geo.attributes.aMisc.needsUpdate = true;
  }

  function resize(view) {
    camera.left = -view.aspect; camera.right = view.aspect; camera.top = 1; camera.bottom = -1;
    camera.updateProjectionMatrix();
    uniforms.uPx.value = (view.height / 2) * view.dpr;
  }

  return {
    scene, camera, update, resize, count: N,
    setTime(time) { uniforms.uTime.value = time; },
    needsTime: () => hasIdle,          // only drifting dust needs frames while the scroll is still
  };
}
