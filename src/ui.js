// Top bar, act progress dots and the desktop cursor.

export function createDots({ onSelect }) {
  const list = document.getElementById('dots');
  const sections = [...document.querySelectorAll('section[data-nav]')];
  const dots = sections.map((section, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dot';
    btn.setAttribute('aria-label', `Act ${i + 1}: ${section.dataset.nav}`);
    btn.innerHTML = `<span class="dot__ring" aria-hidden="true"><span class="dot__fill"></span></span><span class="dot__label" aria-hidden="true">${section.dataset.nav}</span>`;
    btn.addEventListener('click', () => onSelect(section));
    li.append(btn);
    list.append(li);
    return { btn, fill: btn.querySelector('.dot__fill'), act: Number(section.dataset.act), section };
  });

  let lastActive = -1;
  function update(T) {
    let active = -1;
    dots.forEach((d, i) => {
      const f = Math.min(1, Math.max(0, T - d.act));
      d.fill.style.transform = `scaleY(${f.toFixed(3)})`;
      if (T >= d.act && T < d.act + 1) active = i;
    });
    if (active !== lastActive) {
      dots.forEach((d, i) => (i === active ? d.btn.setAttribute('aria-current', 'step') : d.btn.removeAttribute('aria-current')));
      lastActive = active;
    }
  }
  return { update, dots };
}

// Hide the bar while scrolling down, show it on the way back up (and always near the top).
export function createTopbar() {
  const bar = document.getElementById('topbar');
  let lastY = window.scrollY, hidden = false;
  bar.addEventListener('focusin', () => { bar.classList.remove('is-hidden'); hidden = false; });
  return function update(y = window.scrollY) {
    const dy = y - lastY;
    if (Math.abs(dy) < 4) return;
    const hide = dy > 0 && y > window.innerHeight * 0.4;
    if (hide !== hidden && !bar.contains(document.activeElement)) { bar.classList.toggle('is-hidden', hide); hidden = hide; }
    lastY = y;
  };
}

// Small gold ring that follows the pointer and grows over buttons and links. Desktop only.
export function createCursor() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return null;
  const el = document.createElement('div');
  el.className = 'cursor';
  el.setAttribute('aria-hidden', 'true');
  document.body.append(el);
  document.documentElement.classList.add('has-cursor');
  let x = -100, y = -100, cx = -100, cy = -100, shown = false;
  window.addEventListener('pointermove', (e) => {
    x = e.clientX; y = e.clientY;
    if (!shown) { cx = x; cy = y; el.classList.add('is-visible'); shown = true; }
    const hot = e.target.closest?.('a, button, [role="button"], .card');
    el.classList.toggle('is-hot', !!hot);
  }, { passive: true });
  document.addEventListener('pointerleave', () => { el.classList.remove('is-visible'); shown = false; });
  window.addEventListener('pointerdown', () => el.classList.add('is-down'));
  window.addEventListener('pointerup', () => el.classList.remove('is-down'));
  return function update() {
    cx += (x - cx) * 0.22; cy += (y - cy) * 0.22;
    el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
  };
}
