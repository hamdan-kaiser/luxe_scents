import * as THREE from 'three';
import { STORY_IMAGES, bgZoom, transitionAt } from '../story-config.js';
import { smoothstep, IMG_ASPECT, coverParams } from './math.js';

/*
  The photo layer, drawn first in the shared canvas.
  Inside an act one photo is shown (zoom 1.08 -> 1.0, readability shading, heat shimmer in Act 3).
  Across each act boundary the two photos are joined by a transition that belongs to the story:
    1 dawn     (opening -> bloom)        the roses emerge from black with a warm light leak
    2 wipe     (bloom -> harvest)        a ragged reveal with a sparkling gold edge, following the glitter
    3 burn     (harvest -> distillation) the bowl burns away upwards along a glowing ember edge
    4 focus    (distillation -> essence) push through the steam, defocus, pull focus onto the drop
    5 ripple   (essence -> oil)          a liquid ripple from the impact point reveals the swirl
    6 twirl    (oil -> bottle)           the vortex spins in on itself and collapses into the dark
  Every transition is a pure function of story time, so it plays backwards exactly when scrolling up.
  The same pass also draws the warm glow behind the finished bottle in Act 6.
*/
const vert = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const frag = /* glsl */`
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
}`;

export function createBackground(renderer) {
  const uniforms = {
    uTexA: { value: null }, uTexB: { value: null }, uHasA: { value: 0 }, uHasB: { value: 0 },
    uQ: { value: 0 }, uType: { value: 0 }, uTime: { value: 0 }, uShimmer: { value: 0 },
    uMobile: { value: 0 }, uViewAspect: { value: 1 }, uImgAspect: { value: IMG_ASPECT },
    uFocalA: { value: new THREE.Vector2(0.5, 0.5) }, uFocalB: { value: new THREE.Vector2(0.5, 0.5) },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uZoomA: { value: 1 }, uZoomB: { value: 1 }, uSideA: { value: 0 }, uSideB: { value: 0 },
    uGlow: { value: 0 }, uGlowR: { value: 0.3 }, uGlowPos: { value: new THREE.Vector2(0.5, 0.5) },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const camera = new THREE.Camera();

  const textures = {};            // act -> THREE.Texture once loaded
  const loader = new THREE.TextureLoader();
  let onLoad = null;

  function srcFor(act) {
    const w = window.innerWidth * Math.min(window.devicePixelRatio || 1, 2);
    return `img/${STORY_IMAGES[act].name}-${w > 1300 ? 2400 : 1200}.webp`;
  }

  function load(act) {
    if (textures[act]) return Promise.resolve(textures[act]);
    return new Promise((resolve) => {
      loader.load(srcFor(act), (tex) => {
        tex.colorSpace = THREE.NoColorSpace;   // passed straight through, like the DOM would
        tex.generateMipmaps = false;            // shown at ~1:1, mipmaps would add a third more GPU memory
        tex.minFilter = THREE.LinearFilter;
        renderer.initTexture(tex);             // upload now, not on the first frame it is seen
        tex.source.data = null;                // drop the decoded copy in JS memory; the GPU has it
        textures[act] = tex;
        onLoad?.(act);
        resolve(tex);
      }, undefined, () => resolve(null));     // a missing photo just leaves the velvet black
    });
  }

  function setSlot(slot, act, T) {
    const tex = act >= 1 && act <= 5 ? textures[act] : null;
    uniforms['uTex' + slot].value = tex;
    uniforms['uHas' + slot].value = tex ? 1 : 0;
    if (!tex) return;
    const cfg = STORY_IMAGES[act];
    uniforms['uFocal' + slot].value.set(cfg.focal[0], cfg.focal[1]);
    uniforms['uZoom' + slot].value = bgZoom(T, act);
    uniforms['uSide' + slot].value = cfg.side;
  }

  const cp = {};
  let shimmerOn = false;
  // anchors: the bottle's screen anchors (for the finishing glow); shift: px the stage has scrolled away
  function update(T, time, view, anchors, shift = 0) {
    uniforms.uViewAspect.value = view.aspect;
    uniforms.uMobile.value = view.mobile ? 1 : 0;
    uniforms.uTime.value = time;
    const tr = transitionAt(T);
    if (tr) {
      uniforms.uType.value = tr.type;
      uniforms.uQ.value = tr.q;
      setSlot('A', tr.from, T);
      setSlot('B', tr.to, T);
      if (tr.type === 5) {                     // ripple from where the drop landed in the essence photo
        coverParams(cp, view.aspect, bgZoom(T, 4), ...STORY_IMAGES[4].focal);
        uniforms.uCenter.value.set((0.7 - cp.cx) / cp.sx + 0.5, (0.61 - cp.cy) / cp.sy + 0.5);
      } else if (tr.type === 6) {
        uniforms.uCenter.value.set(0.5, 0.42);
      }
    } else {
      uniforms.uType.value = 0;
      uniforms.uQ.value = 0;
      const act = Math.floor(T);
      setSlot('A', act, T);
      uniforms.uHasB.value = 0;
    }
    shimmerOn = !tr && Math.floor(T) === 3 && !!textures[3];
    uniforms.uShimmer.value = shimmerOn ? smoothstep(3.16, 3.35, T) * (1 - smoothstep(3.7, 3.84, T)) : 0;

    // finishing glow around the bottle
    const g = 0;   // the finishing glow is drawn in the bottle scene (gl/bottle.js)
    uniforms.uGlow.value = g;
    if (g > 0 && anchors) {
      uniforms.uGlowPos.value.set((anchors.center.x / view.aspect + 1) / 2, (1 - anchors.center.y) / 2);
      uniforms.uGlowR.value = Math.max(0.08, anchors.height * 0.55);
    }
    const anything = uniforms.uHasA.value || uniforms.uHasB.value || uniforms.uType.value || g > 0;
    mesh.visible = !!anything;
    return mesh.visible;
  }
  // The heat shimmer is the only time-based part of the photo layer.
  const needsTime = () => mesh.visible && uniforms.uShimmer.value > 0;

  return { scene, camera, update, load, textures, needsTime, set onLoad(f) { onLoad = f; } };
}
