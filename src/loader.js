// Preloader with real progress: fonts, logo, the first story photo and the 3D bottle.
// Shows a thin gold line; never a blank screen.

export const assets = { glb: null };   // the GLB bytes, kept for the bottle layer

function fetchWithProgress(url, onProgress) {
  return fetch(url).then(async (res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const total = Number(res.headers.get('content-length')) || 0;
    if (!res.body || !total) { const b = await res.arrayBuffer(); onProgress(1); return b; }
    const reader = res.body.getReader();
    const chunks = []; let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length; onProgress(Math.min(1, got / total));
    }
    const out = new Uint8Array(got); let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out.buffer;
  });
}

export function preload({ tasks = [], withGlb = true } = {}) {
  const el = document.getElementById('preloader');
  const bar = document.getElementById('preloader-bar');
  const parts = [];
  const set = (i, v) => { parts[i].p = v; draw(); };
  function draw() {
    const total = parts.reduce((s, x) => s + x.w, 0);
    const p = parts.reduce((s, x) => s + x.w * x.p, 0) / total;
    bar.style.transform = `scaleX(${p.toFixed(3)})`;
    el.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  }
  const add = (w, run) => { const i = parts.push({ w, p: 0 }) - 1; return Promise.resolve().then(() => run((v) => set(i, v))).catch((e) => console.warn(e)).finally(() => set(i, 1)); };

  const jobs = [
    add(1, () => Promise.all([
      document.fonts.load('500 1em "Cormorant Garamond"'),
      document.fonts.load('300 1em "Jost"'),
      document.fonts.load('400 1em "Jost"'),
    ])),
    add(0.5, () => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = 'img/logo-gold.webp'; })),
    ...tasks.map((t) => add(t.weight ?? 1, t.run)),
  ];
  if (withGlb) jobs.push(add(3, (progress) => fetchWithProgress('3d/luxe-bottle.glb', progress).then((b) => { assets.glb = b; })));

  // Never wait forever: after 12s, open the curtain with whatever has arrived.
  const timeout = new Promise((r) => setTimeout(r, 12000));
  return Promise.race([Promise.all(jobs), timeout]).then(() => new Promise((r) => setTimeout(r, 250)));
}

export function hidePreloader() {
  document.getElementById('preloader')?.classList.add('is-done');
}
