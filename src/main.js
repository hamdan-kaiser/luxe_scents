import './styles.css';
import gsap from 'gsap';
import { loadContent, renderContent, createCollection } from './content.js';

const html = document.documentElement;
const isCalm = () => html.classList.contains('calm');

async function content() {
  try {
    return renderContent(await loadContent());
  } catch (e) {
    console.error('Could not load content/products.json', e);
    return { products: [], oilColors: {}, brand: {} };
  }
}

// ---------------- Full motion ----------------
async function startMotion(data) {
  const [{ createStage }, { createBottle }, { createStory }, ui, loader] = await Promise.all([
    import('./gl/stage.js'), import('./gl/bottle.js'), import('./scroll.js'), import('./ui.js'), import('./loader.js'),
  ]);

  const canvas = document.getElementById('gl');
  const stage = createStage(canvas);           // throws if WebGL cannot start
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); toCalm('WebGL context lost'); });

  const { products, oilColors } = data;
  const story = createStory();
  const bottle = createBottle(stage.renderer, {
    oilColors,
    initialOil: products[0]?.oilColor || 'gold',
  });
  stage.layers.push(bottle);

  const mode = () => (stage.view.mobile ? 'carousel' : 'scroll');
  const collection = products.length ? createCollection({
    products,
    getMode: mode,
    onSelect: (p) => bottle.setOil(p.oilColor),
    onFocusCard: (i) => story.scrollToCard(i, products.length),
  }) : null;

  const dots = ui.createDots({ onSelect: (section) => story.scrollToAct(Number(section.dataset.act)) });
  const topbar = ui.createTopbar();
  const cursor = ui.createCursor();

  // The collection lives inside the pinned stage: keyboard focus or the skip link brings it on screen.
  const collectionEl = document.getElementById('collection');
  collectionEl.addEventListener('focusin', () => {
    if (mode() === 'scroll') return;   // desktop: each card scrolls the track to itself
    const T = story.storyTime();
    if (T < 7 || T >= 8) story.scrollToAct(7);
  });
  document.querySelector('.skip')?.addEventListener('click', (e) => {
    e.preventDefault();
    story.scrollToAct(7);
    collectionEl.querySelector('.card')?.focus({ preventScroll: true });
  });

  // One loop for everything (Lenis is ticked first by GSAP in createStory). Copy, photos,
  // particles and bottle all read the same story time T in the same frame.
  // The story clock glides towards the scroll position (critically damped, ~0.12 s), so notchy
  // mouse wheels and un-smoothed touch scrolling still play fluidly. Everything reads this one
  // value, so copy, photos, particles and bottle stay in step; at rest it equals the scroll exactly.
  let T = null;
  gsap.ticker.add((time, deltaMs) => {
    const y = window.scrollY;
    const target = story.storyTime(y);
    if (T === null || Math.abs(target - T) > 3) T = target;           // first frame or a long jump
    else T += (target - T) * (1 - Math.exp(-Math.min(deltaMs, 100) / 1000 * 8));
    if (Math.abs(target - T) < 0.0002) T = target;
    story.applyCopy(T);
    stage.render(T, time, story.exitShift(y));
    dots.update(T);
    topbar();
    cursor?.();
    if (collection && mode() === 'scroll' && T >= 7 && T < 8) collection.setScrollIndex(story.collectionIndex(products.length, T));
  });

  window.__luxe = { story, stage, bottle, ready: false };   // test hook for automated checks

  await loader.preload({
    tasks: [
      { weight: 1.5, run: () => stage.background.load(1) },
      { weight: 0.5, run: () => document.querySelector('.hero__logo img')?.decode?.() },
    ],
  });
  try { await bottle.load(loader.assets.glb); } catch (e) { console.error('The bottle could not load', e); }
  loader.assets.glb = null;            // parsed into the scene; free the raw bytes
  stage.invalidate();
  loader.hidePreloader();
  story.refresh();
  intro();
  window.__luxe.ready = true;

  // Everything after Act 1 loads lazily, in story order, once the page is up.
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  idle(async () => { for (const act of [2, 3, 4, 5]) await stage.background.load(act); });
  // Fonts or images arriving late can change layout: re-measure the pins once everything has settled.
  window.addEventListener('load', () => story.refresh());
}

// Opening: the logo fades up with a soft gold glow, then the line, then the scroll cue.
function intro() {
  gsap.timeline({ delay: 0.15 })
    .fromTo('.hero__logo', { opacity: 0, scale: 0.94, filter: 'blur(10px) brightness(0.6)' },
      { opacity: 1, scale: 1, filter: 'blur(0px) brightness(1)', duration: 2.2, ease: 'power2.out', clearProps: 'filter' })
    .fromTo('.hero__line', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 1.4, ease: 'power2.out' }, '-=1.1')
    .fromTo('.hero__cue', { opacity: 0 }, { opacity: 1, duration: 1.2 }, '-=0.6');
}

// ---------------- Calm page (reduced motion, no WebGL, or WebGL failed) ----------------
function toCalm(reason) {
  console.warn('Switching to the still layout:', reason);
  sessionStorage.setItem('luxe-calm', '1');   // stay calm for this visit; a reload is the cleanest reset
  location.reload();
}

function startCalm(data) {
  document.querySelectorAll('.preloader').forEach((p) => p.remove());
  const list = document.getElementById('dots');
  document.querySelectorAll('section[data-nav]').forEach((s, i) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'dot'; a.href = `#${s.id}`; a.setAttribute('aria-label', `Act ${i + 1}: ${s.dataset.nav}`);
    a.innerHTML = '<span class="dot__ring" aria-hidden="true"><span class="dot__fill" style="transform:scaleY(1)"></span></span>';
    li.append(a); list.append(li);
  });
  if (data.products.length) createCollection({ products: data.products, getMode: () => 'carousel' });
}

(async () => {
  if (sessionStorage.getItem('luxe-calm') === '1') html.classList.replace('motion', 'calm');
  const data = await content();
  if (isCalm()) return startCalm(data);
  try {
    await startMotion(data);
  } catch (e) {
    console.error(e);
    toCalm('WebGL could not start');
  }
})();
