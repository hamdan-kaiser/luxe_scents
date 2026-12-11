// One place for the per-act settings shared by the scroll clock, the photos, the copy and the particles.
// `focal` is where the photo stays centred when the screen crops it (u, v from top-left, 0..1).
// `side` is where the copy sits on desktop, so the background darkens on that side.
export const STORY_IMAGES = {
  1: { name: 'story-01-bloom', focal: [0.36, 0.55], side: 1 },
  2: { name: 'story-02-harvest', focal: [0.38, 0.6], side: 1 },
  3: { name: 'story-03-distillation', focal: [0.66, 0.5], side: -1 },   // keeps the steam and the pot in frame on phones
  4: { name: 'story-04-essence-drop', focal: [0.68, 0.5], side: -1 },
  5: { name: 'story-05-oil-swirl', focal: [0.5, 0.5], side: -1 },
};

export const isMobile = () => window.innerWidth < 768;

// Acts whose length depends on layout (the collection track) register a function here.
export const pinOverrides = {};

// Scroll length of each act inside the pinned stage, in viewport heights.
export function pinLength(act) {
  const m = isMobile();
  if (pinOverrides[act]) return pinOverrides[act](m);
  if (act === 0) return m ? 0.6 : 0.8;
  if (act === 6) return m ? 2.0 : 3.0;
  return m ? 1.2 : 1.8;
}

/*
  Every story act shares one rhythm (t = progress through the act, 0..1):
    -0.16-0.16  transition in: the previous scene turns into this one (see transitionAt)
     0.16-0.42  copy reveals
     0.16-0.84  the act's action, over a fully visible photo
     0.76-0.88  copy fades out
     0.84-1.16  transition out, into the next act
*/
const smoother = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };
export const TRANSITION = 0.16;     // half-width of each transition window, in acts

// The transition at story time T, or null inside an act.
// type: 1 dawn, 2 glitter wipe, 3 burn, 4 focus pull, 5 ripple, 6 twirl (see gl/background.js)
export function transitionAt(T) {
  const k = Math.round(T);
  if (k < 1 || k > 6 || Math.abs(T - k) >= TRANSITION) return null;
  return { type: k, from: k - 1, to: k, q: smoother(k - TRANSITION, k + TRANSITION, T) };
}

// Warm glow behind the bottle once it is finished: a brief flash as the cap seats (Act 6, t = 0.76),
// settling to a steady glow, softened while the bottle stands beside the collection.
export function finishGlow(T) {
  const k = T - 6;
  if (k < 0.7) return 0;
  const flash = smoother(0.74, 0.78, k) * (1 - smoother(0.78, 0.92, k));
  const steady = smoother(0.76, 0.9, k);
  return (steady * 0.6 + flash * 0.75) * (1 - 0.4 * smoother(7, 7.12, T));
}
export const capFlash = (T) => { const k = T - 6; return smoother(0.74, 0.78, k) * (1 - smoother(0.78, 0.92, k)); };

// Background photo zoom: 1.08 when an act starts, easing to 1.0 as it ends.
export const bgZoom = (T, act) => 1.08 - 0.08 * Math.min(1, Math.max(0, T - act));
