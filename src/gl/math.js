// Small, allocation-free maths helpers used every frame.
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeIn = (t) => t * t * t;
export const TAU = Math.PI * 2;

// Deterministic random so the particle "choreography" is identical on every visit.
export function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Background photos are drawn "object-fit: cover" with a focal point and a zoom.
// These helpers map image coordinates (u right, v down, 0..1) to world space
// (x in [-aspect, aspect], y in [-1, 1], y up) so particles can target things in the photo.
export const IMG_ASPECT = 2752 / 1536;

export function coverParams(out, viewAspect, zoom, fx, fy, imgAspect = IMG_ASPECT) {
  const sx = Math.min(1, viewAspect / imgAspect) / zoom;
  const sy = Math.min(1, imgAspect / viewAspect) / zoom;
  out.sx = sx; out.sy = sy;
  out.cx = clamp(fx, sx / 2, 1 - sx / 2);
  out.cy = clamp(fy, sy / 2, 1 - sy / 2);
  return out;
}

export function imgToWorld(u, v, cp, aspect, out) {
  out.x = ((u - cp.cx) / cp.sx) * 2 * aspect;
  out.y = -((v - cp.cy) / cp.sy) * 2;
  return out;
}
