import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { pinLength, pinOverrides, isMobile, finishGlow } from './story-config.js';

gsap.registerPlugin(ScrollTrigger);

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

// Wrap each word in a span so copy can reveal word by word.
export function splitWords(root = document) {
  root.querySelectorAll('.split').forEach((el) => {
    if (el.dataset.split) return;
    el.dataset.split = '1';
    const words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    words.forEach((w, i) => {
      const s = document.createElement('span');
      s.className = 'w';
      s.textContent = w;
      el.append(s);
      if (i < words.length - 1) el.append(' ');
    });
  });
}

// Act 7 on desktop: the page scroll moves the card track sideways while the bottle stays put.
const TRACK_FROM = 0.14, TRACK_LEN = 0.74;
function trackOverflow() {
  const track = document.getElementById('track'), carousel = document.getElementById('carousel');
  if (!track || !carousel) return 0;
  return Math.max(0, track.scrollWidth - carousel.clientWidth);
}
pinOverrides[7] = (mobile) => (mobile ? 0.8 : Math.max(1.2, (trackOverflow() / window.innerHeight) * 1.4 + 0.4));

// Write a style only when it changed (these run on scroll frames).
function setStyle(el, o, tf) {
  const oo = o.toFixed(3);
  if (el._o !== oo) { el.style.opacity = oo; el._o = oo; }
  if (tf !== undefined && el._t !== tf) { el.style.transform = tf; el._t = tf; }
}

// The line-up photo opens from a capsule to full bleed, the scent names drift behind it, the two
// lines slide in from opposite sides, light sweeps across the lettering and the oils light up one by one.
function lineupScene() {
  const stage = document.querySelector('.lineup__stage');
  if (!stage) return;
  // the drifting names and the light sweep only animate while the scene is on screen
  const section = stage.closest('.lineup');
  new IntersectionObserver(([e]) => section.classList.toggle('is-live', e.isIntersecting)).observe(section);
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: stage, start: 'top top', end: () => '+=' + Math.round(window.innerHeight * (isMobile() ? 1.2 : 1.6)),
      pin: true, scrub: true, anticipatePin: 1, invalidateOnRefresh: true,
    },
  });
  const capsule = () => (isMobile() ? 'inset(20% 22% 26% 22% round 999px)' : 'inset(14% 39% 18% 39% round 999px)');
  tl.fromTo('.lineup__media', { clipPath: capsule }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', duration: 0.5, ease: 'power2.inOut' }, 0)
    .fromTo('.lineup__media img', { scale: 1.35 }, { scale: 1.04, duration: 0.6, ease: 'power2.out' }, 0)
    .fromTo('.marquee--a .marquee__track', { xPercent: 0 }, { xPercent: -18, duration: 1 }, 0)
    .fromTo('.marquee--b .marquee__track', { xPercent: -18 }, { xPercent: 0, duration: 1 }, 0)
    .fromTo('.lineup__marquee', { opacity: 1 }, { opacity: 0.35, duration: 0.4 }, 0.3)
    .fromTo('.lineup__l1', { x: () => -window.innerWidth * 0.18, opacity: 0 }, { x: 0, opacity: 1, duration: 0.28, ease: 'power3.out' }, 0.3)
    .fromTo('.lineup__l2', { x: () => window.innerWidth * 0.18, opacity: 0 }, { x: 0, opacity: 1, duration: 0.28, ease: 'power3.out' }, 0.36)
    .fromTo('.lineup__l1, .lineup__l2', { backgroundPosition: '100% 0' }, { backgroundPosition: '0% 0', duration: 0.3, stagger: 0.05 }, 0.55)
    .fromTo('.lineup__swatches .swatch', { opacity: 0, y: 16, scale: 0.6 }, { opacity: 1, y: 0, scale: 1, duration: 0.12, stagger: 0.04, ease: 'back.out(2)' }, 0.62)
    .to({}, { duration: 0.1 });
}

/*
  Acts 0-7 live in ONE pinned, full-screen stage. The scroll position inside it gives the story time
  T = act + progress through that act. The photos, particles, bottle AND the copy are all driven
  from T in the same frame, so nothing can drift out of step.
*/
export function createStory() {
  ScrollTrigger.config({ ignoreMobileResize: true });

  const lenis = new Lenis({ lerp: 0.075, wheelMultiplier: 0.8, touchMultiplier: 1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  splitWords();
  const stage = document.getElementById('story');
  const acts = [...stage.querySelectorAll(':scope > section[data-act]')].map((section) => ({
    act: Number(section.dataset.act),
    section,
    copy: section.querySelector('.act__copy, .hero'),
    step: section.querySelector('.act__step'),
    title: [...section.querySelectorAll('.act__title .w')],
    titleEl: section.querySelector('.act__title'),
    line: [...section.querySelectorAll('.act__line .w')],
    off: 0, len: 1,
  }));
  const a7 = acts.find((a) => a.act === 7);
  const track = document.getElementById('track');
  let total = 1, overflow = 0;
  let lastT = -1;                                 // last story time the copy was drawn for

  function measure() {
    const vh = window.innerHeight;
    overflow = trackOverflow();
    let off = 0;
    for (const a of acts) { a.len = pinLength(a.act) * vh; a.off = off; off += a.len; }
    total = off;
  }
  measure();

  const pin = ScrollTrigger.create({
    trigger: stage,
    start: 'top top',
    end: () => { measure(); return '+=' + Math.round(total); },
    pin: true,
    anticipatePin: 1,
    invalidateOnRefresh: true,
    onRefresh: () => { lastT = -1; },
  });

  // ---- the story clock ----
  function storyTime(y = window.scrollY) {
    const rel = y - pin.start;
    if (rel <= 0) return 0;
    for (let i = acts.length - 1; i >= 0; i--) {
      const a = acts[i];
      if (rel >= a.off) return a.act + clamp((rel - a.off) / a.len);
    }
    return 0;
  }
  // Pixels the stage has scrolled up since it unpinned (the bottle follows it out).
  const exitShift = (y = window.scrollY) => Math.max(0, y - pin.end);

  // ---- copy, driven by T (same rhythm as the photos: in 0.16-0.42, out 0.76-0.88) ----
  function applyCopy(T) {
    if (T === lastT) return;
    lastT = T;
    const vh = window.innerHeight;
    for (const a of acts) {
      const t = T - a.act;
      if (a.act === 0) {
        const out = smooth(0.04, 0.6, t);
        setStyle(a.copy, 1 - out, `translate3d(0, ${(-0.12 * vh * out).toFixed(1)}px, 0)`);
        continue;
      }
      if (a.act === 7) {
        const o = smooth(0, 0.12, t);
        setStyle(a.section, o);
        a.section.classList.toggle('is-off', o < 0.5);
        const x = isMobile() ? 0 : -overflow * clamp((t - TRACK_FROM) / TRACK_LEN);
        const tf = `translate3d(${x.toFixed(1)}px, 0, 0)`;
        if (track._t !== tf) { track.style.transform = tf; track._t = tf; }
        continue;
      }
      const six = a.act === 6;                       // Act 6 waits for the finished bottle
      const base = six ? 0.8 : 0.16, W = six ? 0.12 : 0.26;        // after the transition in has finished
      const out = six ? smooth(0.95, 1, t) : smooth(0.76, 0.88, t);   // gone before the transition out
      if (t < base - 0.02 || t > 1.02) { setStyle(a.copy, 0); continue; }
      setStyle(a.copy, 1 - out, `translate3d(0, ${(-24 * out).toFixed(1)}px, 0)`);
      if (a.step) { const p = easeOut(clamp((t - base) / (0.3 * W))); setStyle(a.step, p, `translate3d(${(-14 * (1 - p)).toFixed(1)}px, 0, 0)`); }
      if (six && a.titleEl) {                         // the finished bottle lends the name a gold halo
        const g = finishGlow(T);
        const ts = g > 0.01 ? `0 0 ${(28 * g).toFixed(1)}px rgba(232, 201, 135, ${(0.6 * g).toFixed(2)}), 0 1px 2px rgba(0,0,0,.6), 0 2px 28px rgba(0,0,0,.8)` : '';
        if (a.titleEl._ts !== ts) { a.titleEl.style.textShadow = ts; a.titleEl._ts = ts; }
      }
      a.title.forEach((w, i) => {
        const p = easeOut(clamp((t - (base + 0.1 * W + (i / a.title.length) * 0.3 * W)) / (0.35 * W)));
        setStyle(w, p, `translate3d(0, ${(55 * (1 - p)).toFixed(1)}%, 0)`);
      });
      a.line.forEach((w, i) => {
        const p = easeOut(clamp((t - (base + 0.5 * W + (i / a.line.length) * 0.25 * W)) / (0.3 * W)));
        setStyle(w, p, `translate3d(0, ${(40 * (1 - p)).toFixed(1)}%, 0)`);
      });
    }
  }

  // ---- Act 8 and 9: gentle parallax on the editorial photos, copy rising into place ----
  gsap.utils.toArray('.wear__img').forEach((fig, i) => {
    const img = fig.querySelector('img');
    const amt = [7, 12, 16, 9, 10][i % 5];
    gsap.fromTo(img, { yPercent: -amt }, {
      yPercent: amt, ease: 'none',
      scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  });
  gsap.utils.toArray('.wear__copy > *').forEach((n) => {
    gsap.fromTo(n, { opacity: 0, y: 28 }, {
      opacity: 1, y: 0, duration: 1, ease: 'power2.out',
      scrollTrigger: { trigger: n, start: 'top 94%', toggleActions: 'play none none reverse' },
    });
  });

  // ---- Act 9: "Six scents. One ritual." as a pinned, scroll-driven scene ----
  lineupScene();

  // ---- navigation ----
  const yAt = (act, f) => { const a = acts.find((x) => x.act === act); return a ? pin.start + a.off + a.len * f : 0; };
  function scrollTo(y) {
    const distance = Math.abs(y - window.scrollY) / window.innerHeight;
    lenis.scrollTo(y, { duration: Math.min(3.2, 1 + distance * 0.12), easing: (t) => 1 - Math.pow(1 - t, 3) });
  }
  // Land where the act's copy is fully revealed and its photo is on screen.
  const scrollToAct = (act) => scrollTo(yAt(act, act === 6 ? 0.94 : act === 7 ? 0.12 : 0.45));
  function collectionIndex(count, T = storyTime()) {
    if (count < 2) return 0;
    const t = T - 7;
    return Math.round(clamp((t - TRACK_FROM) / TRACK_LEN) * (count - 1));
  }
  function scrollToCard(i, count) {
    if (!a7) return;
    lenis.scrollTo(yAt(7, TRACK_FROM + TRACK_LEN * (count > 1 ? i / (count - 1) : 0)), { duration: 0.9 });
  }

  return {
    lenis, storyTime, exitShift, applyCopy, scrollToAct, collectionIndex, scrollToCard,
    refresh: () => ScrollTrigger.refresh(),
  };
}
