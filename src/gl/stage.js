import * as THREE from 'three';
import { createBackground } from './background.js';
import { createParticles } from './particles.js';

/*
  The one shared full-screen WebGL canvas: photo layer, then the 3D bottle, then particles.
  Frames are only drawn when something changed: the story time, the size, an oil colour tween,
  or a time-based effect (drifting dust, heat shimmer). A still page costs almost nothing.
*/
export function createStage(canvas) {
  const deviceDpr = window.devicePixelRatio || 1;
  const mobile = window.innerWidth < 768;
  // MSAA on a high-density screen costs a lot of memory for little visible gain.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: deviceDpr < 1.5, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x0b0907, 1);
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // ACES for the bottle (as in the reference). The photo and particle shaders don't use tone mapping.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const view = { width: 1, height: 1, aspect: 1, dpr: 1, mobile };
  let dprCap = 1.5;                         // lowered automatically if the device can't keep up
  const background = createBackground(renderer);
  const particles = createParticles({ mobile });
  const layers = [];                       // extra 3D layers (the bottle) register here
  const defaultAnchors = { neck: { x: 0, y: -2 }, center: { x: 0, y: -2 }, height: 0.5 };
  let dirty = true;
  background.onLoad = () => { dirty = true; };

  function resize() {
    view.width = window.innerWidth;
    view.height = window.innerHeight;
    view.aspect = view.width / view.height;
    view.mobile = view.width < 768;
    view.dpr = Math.min(deviceDpr, dprCap);
    renderer.setPixelRatio(view.dpr);
    renderer.setSize(view.width, view.height, false);
    particles.resize(view);
    layers.forEach((l) => l.resize?.(view));
    dirty = true;
  }
  resize();

  let lastW = view.width, lastH = view.height;
  window.addEventListener('resize', () => {
    // Ignore the small height jumps from mobile browser toolbars; they would re-layout the story.
    const dw = Math.abs(window.innerWidth - lastW), dh = Math.abs(window.innerHeight - lastH);
    if (dw > 0 || dh > 120) { lastW = window.innerWidth; lastH = window.innerHeight; resize(); }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) dirty = true; });

  // Frame-time governor: if continuous drawing averages under ~40 fps, step the resolution down.
  let lastDraw = 0, slowSum = 0, slowN = 0;
  function govern(now) {
    const dt = now - lastDraw;
    lastDraw = now;
    if (dt > 120) { slowSum = 0; slowN = 0; return; }   // not a continuous run
    slowSum += dt; slowN++;
    if (slowN >= 45) {
      if (slowSum / slowN > 25 && dprCap > 1) { dprCap = Math.max(1, view.dpr - 0.25); resize(); }
      slowSum = 0; slowN = 0;
    }
  }

  let lastT = -1, lastShift = -1;
  const stats = { draws: 0 };                 // read by automated checks
  function render(T, time, shift = 0) {
    if (document.hidden) return;
    const bottle = layers.find((l) => l.anchors);
    const moved = T !== lastT || shift !== lastShift;
    const bottleOn = bottle?.visible(T, shift, view);
    const animating = bottle?.busy() || background.needsTime() || (particles.needsTime() && !bottleOn);
    if (!moved && !dirty && !animating) return;            // nothing changed: keep the last frame

    renderer.clear();
    if (background.update(T, time, view, bottle?.anchors, shift)) renderer.render(background.scene, background.camera);
    for (const l of layers) l.render?.(renderer, T, time, view, shift);
    if (moved || dirty) particles.update(T, view, bottle?.anchors || defaultAnchors);
    particles.setTime(time);
    renderer.render(particles.scene, particles.camera);

    lastT = T; lastShift = shift; dirty = false; stats.draws++;
    govern(performance.now());
  }

  return { renderer, view, background, particles, layers, render, resize, stats, invalidate: () => { dirty = true; } };
}
