// Everything product- and brand-related comes from content/products.json at runtime.
// Edit that file and the site updates: names, notes, prices, oil colours, Instagram, ordering line.

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const word = (n) => WORDS[n] || String(n);

export async function loadContent() {
  const res = await fetch('content/products.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`products.json: HTTP ${res.status}`);
  return res.json();
}

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'style') n.style.cssText = v;
    else n.setAttribute(k, v);
  }
  for (const c of children) if (c != null) n.append(c);
  return n;
}

export function renderContent(data) {
  const { brand = {}, products = [], oilColors = {} } = data;
  const fmt = (v) => new Intl.NumberFormat('en-GB', {
    style: 'currency', currency: brand.currency || 'GBP',
    minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2,
  }).format(v);
  const prices = products.map((p) => Number(p.price)).filter((v) => !Number.isNaN(v));
  const samePrice = prices.length > 0 && prices.every((v) => v === prices[0]);
  const priceLine = !prices.length ? '' : samePrice ? fmt(prices[0]) : `From ${fmt(Math.min(...prices))}`;

  const binds = {
    brandName: brand.name,
    brandTitle: brand.name ? `${brand.name}.` : null,
    taglinePrice: [brand.tagline, priceLine].filter(Boolean).map((s) => `${s}.`).join(' '),
    packaging: brand.packaging,
    ordering: brand.ordering,
    instagram: brand.instagram,
    year: String(new Date().getFullYear()),
    lineupCount: `${word(products.length)} scents.`,
    collectionHint: `${word(products.length)} fragrance oils.${samePrice ? ` ${priceLine} each.` : ''}`,
  };
  document.querySelectorAll('[data-bind]').forEach((n) => {
    const v = binds[n.dataset.bind];
    if (v != null && v !== '') n.textContent = v;
  });
  document.querySelectorAll('[data-bind-href]').forEach((n) => {
    const v = brand[n.dataset.bindHref];
    if (v) n.setAttribute('href', v);
  });

  // Line-up scene: the scent names drifting behind the photo, and one glowing swatch per oil
  const names = products.map((p) => p.name).filter(Boolean);
  document.querySelectorAll('[data-marquee]').forEach((row, r) => {
    row.textContent = '';
    const list = r ? [...names].reverse() : names;
    for (let k = 0; k < 2; k++) {               // two copies, so the drift can loop seamlessly
      const run = el('span', { class: 'marquee__run' });
      list.forEach((n) => run.append(el('span', { class: 'marquee__item', text: n })));
      row.append(run);
    }
  });
  const swatches = document.getElementById('swatches');
  if (swatches) {
    swatches.textContent = '';
    products.forEach((p) => {
      const sw = oilColors[p.oilColor]?.swatch || '#c9a45c';
      swatches.append(el('li', { class: 'swatch' },
        el('span', { class: 'swatch__dot', 'aria-hidden': 'true', style: `--swatch:${sw}` }),
        el('span', { class: 'swatch__name', text: p.name })));
    });
  }

  // Product cards
  const track = document.getElementById('track');
  track.textContent = '';
  products.forEach((p, i) => {
    const swatch = oilColors[p.oilColor]?.swatch || '#c9a45c';
    const id = `card-${String(p.id || i).replace(/[^\w-]/g, '')}`;
    const notes = el('ul', { class: 'card__notes', 'aria-label': 'Notes' },
      ...(p.notes || []).map((n) => el('li', { class: 'chip', text: n })));
    const cta = el('a', { class: 'card__cta', href: brand.instagramUrl || '#', target: '_blank', rel: 'noopener' },
      'Message to order', el('span', { class: 'visually-hidden', text: ` ${p.name} on Instagram (opens in a new tab)` }));
    const card = el('article', { class: 'card', tabindex: '0', 'data-index': String(i), 'aria-labelledby': id },
      el('div', { class: 'card__top' },
        el('span', { class: 'card__num', 'aria-hidden': 'true', text: String(i + 1).padStart(2, '0') }),
        el('span', { class: 'card__swatch', 'aria-hidden': 'true', style: `--swatch:${swatch}` })),
      el('h3', { class: 'card__name', id, text: p.name }),
      notes,
      el('p', { class: 'card__price' }, el('span', { class: 'visually-hidden', text: 'Price: ' }), fmt(Number(p.price))),
      cta);
    track.append(el('li', { class: 'carousel__slide', 'aria-roledescription': 'slide', 'aria-label': `${i + 1} of ${products.length}` }, card));
  });

  return { products, oilColors, brand };
}

/*
  Collection behaviour.
  - mode 'scroll' (desktop, full motion): the page scroll moves the track; the story calls setScrollIndex().
  - mode 'carousel' (mobile or calm page): native horizontal scroll-snap with Previous/Next buttons.
  Hover, focus or scrolling to a product calls onSelect(product, index).
*/
export function createCollection({ products, onSelect, getMode, onFocusCard }) {
  const track = document.getElementById('track');
  const carousel = document.getElementById('carousel');
  const status = document.getElementById('carousel-status');
  const prev = document.getElementById('prev');
  const next = document.getElementById('next');
  const cards = [...track.querySelectorAll('.card')];
  let active = -1, scrollIndex = 0, hoverIndex = -1;

  function setActive(i) {
    i = Math.max(0, Math.min(products.length - 1, i));
    if (i === active || !products[i]) return;
    active = i;
    cards.forEach((c, k) => c.classList.toggle('is-active', k === i));
    status.textContent = `${i + 1} of ${products.length}: ${products[i].name}`;
    prev.disabled = i === 0; next.disabled = i === products.length - 1;
    onSelect?.(products[i], i);
  }

  cards.forEach((card, i) => {
    card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hoverIndex = i; setActive(i); } });
    card.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      hoverIndex = -1;
      setActive(getMode() === 'scroll' ? scrollIndex : nearestSlide());
    });
    card.addEventListener('focusin', () => {
      setActive(i);
      if (getMode() === 'scroll') onFocusCard?.(i);
      else card.closest('.carousel__slide').scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    });
    card.addEventListener('click', (e) => { if (!e.target.closest('a')) setActive(i); });
  });

  // carousel mode
  function nearestSlide() {
    const slides = track.children;
    const mid = carousel.scrollLeft + carousel.clientWidth / 2;
    let best = 0, bestD = Infinity;
    for (let k = 0; k < slides.length; k++) {
      const s = slides[k], c = s.offsetLeft + s.offsetWidth / 2, d = Math.abs(c - mid);
      if (d < bestD) { bestD = d; best = k; }
    }
    return best;
  }
  function go(i) {
    const s = track.children[Math.max(0, Math.min(track.children.length - 1, i))];
    if (!s) return;
    if (getMode() === 'scroll') { cards[i]?.focus(); return; }   // focus drives the page scroll
    carousel.scrollTo({ left: s.offsetLeft - (carousel.clientWidth - s.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setActive(i);
  }
  prev.addEventListener('click', () => go(active - 1));
  next.addEventListener('click', () => go(active + 1));
  let raf = 0;
  carousel.addEventListener('scroll', () => {
    if (getMode() !== 'carousel' || raf) return;
    raf = requestAnimationFrame(() => { raf = 0; if (hoverIndex < 0) setActive(nearestSlide()); });
  }, { passive: true });
  carousel.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(active + 1); cards[active]?.focus({ preventScroll: true }); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(active - 1); cards[active]?.focus({ preventScroll: true }); }
  });

  setActive(0);
  return {
    cards, track, carousel,
    setScrollIndex(i) { scrollIndex = i; if (hoverIndex < 0) setActive(i); },
    get active() { return active; },
  };
}
