# Build the Luxé Scents website: "From Petal to Bottle"

You are building a single-page, scroll-driven website for **Luxé Scents**, a small UK brand selling premium fragrance oils (£8 each, 100 ml-style squeeze bottles with a black and gold label, each sold in a black velvet pouch). The page tells one continuous story, flower → harvest → distillation → essence → oil → finished bottle, and **scroll position drives every step**. Scroll down and the process moves forward; scroll up and it plays backwards. At the bottom of the story the user has "made" the perfume, and the collection is revealed.

This folder is the starter kit. Read every file in it before writing code:

| Path | What it is |
|---|---|
| `brand/brand.md` | Colours, fonts, logo rules, tone of voice, and what must never appear. Follow it strictly. |
| `content/products.json` | Single source of truth for brand info, the 6 products, prices and oil colours. Render everything from this file; hard-code nothing product-related. |
| `assets/manifest.json` | The 12 images, what each is for, and their download links. |
| `scripts/download-assets.mjs` | Run `node scripts/download-assets.mjs` first; it saves the images into `assets/images/`. If any download fails, stop and tell me. |
| `assets/3d/luxe-bottle.glb` | The real bottle as a 3D model (see "The 3D bottle" below). |
| `assets/images/logo-gold-transparent.png`, `logo-on-black.jpg` | The logo. |
| `reference/bottle-viewer.html` | Working three.js code with tuned materials and lighting for this bottle (clear PET, glowing oil, milky cap, gold-foil label, velvet floor). Reuse its material settings rather than re-inventing them. |

## Tech stack
- **Vite + vanilla JavaScript (ES modules)**, no framework. Output must be a static `dist/` folder I can host on Netlify, Vercel or GitHub Pages.
- **three.js 0.160** (GLTFLoader, RoomEnvironment) for the bottle and the particle system, on one shared full-screen WebGL canvas fixed behind the content.
- **GSAP 3 + ScrollTrigger** for the scroll timeline (pinning, scrubbing), **Lenis** for smooth scrolling (wired into ScrollTrigger).
- Google Fonts: Cormorant Garamond and Jost.
- Pin exact versions in `package.json`. No other heavy libraries.

## The core idea: one particle system that transforms
Build a single, persistent particle system (about 2,500 particles on desktop, about 900 on mobile) that lives for the whole story. **Its state is a pure function of scroll progress `p` from 0 to 1** (no time-based one-shot animations for the story), so scrubbing forwards and backwards always looks right. Interpolate between act "keyframes" (positions, size, colour, shape) with smooth easing. Particles carry a `morph` value that blends the sprite from a **petal shape** (soft, slightly curled, rose/ivory) to a **round glowing droplet** (amber/gold, additive blending). Draw petal and droplet shapes procedurally in a small canvas texture or in the fragment shader.

Each act sits in a pinned section (`ScrollTrigger` with `pin: true, scrub: true`), about 150–200vh of scroll each on desktop. The act's background photo crossfades and slowly zooms or parallaxes (scale 1.08 → 1.0) behind the canvas, with a dark gradient so text stays readable. Text lines reveal word by word or line by line, tied to the same scrub.

### Act 0: Opening (hero)
- Black velvet screen. The gold logo draws or fades in with a soft gold glow, then the line **"Bottled from the bloom."** in Cormorant, and a small "Scroll to begin" cue with a thin animated gold line.
- Particles idle as faint gold dust drifting (allowed to be time-based but subtle, layered on top of the scroll state).
- Preloader: show real loading progress (images, GLB, fonts) as a thin gold line; never a blank screen.

### Act 1: The bloom (`story-01-bloom.png`)
- Copy: **"It begins with a flower."** / *"Roses and jasmine, gathered at first light."*
- Scroll: dust particles turn into rose and ivory **petals** that peel away from the flowers in the photo (spawn them over the bloom area, left side) and drift across the screen, tumbling in 3D (rotation driven by scroll plus per-particle noise).

### Act 2: The harvest (`story-02-harvest.png`)
- Copy: **"Picked by hand."** / *"Only the softest petals make it into the bowl."*
- Scroll: the petals swirl and fall into the copper bowl in the photo (target a point inside the bowl), gathering into a dense heap.

### Act 3: Distillation (`story-03-distillation.png`)
- Copy: **"Patience, and fire."** / *"Slowly, the petals give up their scent as warm vapour."*
- Scroll: the petal heap lifts into a spiralling column. As `morph` runs 0 → 1, petals shrink, lose their colour and become pale gold vapour that rises and curls like the steam in the photo. Add a soft heat-shimmer or noise distortion on the background.

### Act 4: The essence (`story-04-essence-drop.png`)
- Copy: **"One drop at a time."** / *"Vapour cools and becomes essence."*
- Scroll: the vapour condenses into droplets that are pulled together into **one large golden drop** that falls in sync with the photo. On impact (around 70% of the act), emit a ring ripple of droplets outward.

### Act 5: The oil (`story-05-oil-swirl.png`)
- Copy: **"Liquid gold."** / *"Blended, rested, ready."*
- Scroll: droplets flow into a slow amber vortex (curl-noise flow field) matching the swirl photo. Near the end of the act the vortex narrows into a stream that pours toward the centre of the screen, which is where the bottle will appear.

### Act 6: The bottle (3D centrepiece, longest pinned section, about 300vh)
Use `luxe-bottle.glb`. Scroll drives the entire assembly:
1. The empty clear bottle rises from below on black velvet, turning slowly (rotation tied to scroll).
2. The oil stream from Act 5 pours into the neck. The **oil level rises from empty to full** as the user scrolls (animate the `Oil` mesh's `scale.y` from 0 to 1; its origin is at the base, y = 0).
3. The cap (`Cap_Collar` + `Cap_Shoulder` + `Nozzle`, grouped) descends from above and **screws on** (moves down from +0.03 m to 0 while rotating two full turns).
4. The `Label` fades and slides into place, and a gold light sweep passes across the foil.
5. The camera eases to a beautiful three-quarter hero angle. Copy fades in: **"Luxé Scents."** / *"Premium fragrance oils. £8."*

When this act ends, the particles settle into faint dust around the bottle.

### Act 7: The collection
- Heading **"The collection"**. Show all six products from `products.json`, each with name, three notes as small chips, and **£8**.
- **The 3D bottle stays on screen** (pinned on one side on desktop, at the top on mobile). Selecting, hovering or scrolling through a product **smoothly changes the oil colour** in the 3D bottle (use `oilColors` in the JSON on the Oil material's `attenuationColor` and `attenuationDistance`; tween them).
- On desktop, scroll-driven horizontal movement through the six cards. On mobile, a native horizontal scroll-snap carousel with Previous/Next buttons.
- Each card has a "Message to order" button linking to the Instagram URL from the JSON.

### Act 8: In your hands
- Editorial photo layout with gentle parallax using `product-bottle-pouch.png`, `product-label-macro.png`, `product-nozzle-drop.png`, `product-flatlay.png`.
- Copy: **"Dressed in velvet."** / the `packaging` line from the JSON. Add a short three-step "How to wear it" (apply to pulse points, let it settle, layer lightly). Keep it general: **no health or longevity claims**.

### Act 9: The line-up and footer
- Full-width `product-row-marble.png` with a slow gold light sweep. Line: **"Six scents. One ritual."**
- Footer: logo, `@luxescent` with a link to Instagram, the `ordering` line, © current year Luxé Scents.

## The 3D bottle: technical facts
- Units are metres, Y-up. Height 0.161 m, body radius 0.0225 m. The label faces +Z.
- Mesh names: `Bottle_PET`, `Oil`, `Label`, `Cap_Collar`, `Cap_Shoulder`, `Nozzle`.
- Copy the material and lighting recipe from `reference/bottle-viewer.html`:
  - `Bottle_PET`: transparent, opacity about 0.06, clearcoat 1, envMapIntensity about 2.2, `depthWrite: false`, rendered last.
  - `Oil`: `transmission: 1`, thickness 0.045, ior 1.47, and colour via `attenuationColor` and `attenuationDistance`, plus a small emissive for glow.
  - Cap: milky, transmission 0.7. Nozzle: clear, transparent 0.62.
  - Lighting: ACES tone mapping, RoomEnvironment at intensity about 0.55, a warm key SpotLight from the front-left with soft shadows, and a warm rim light from behind.
- Important: a transmissive object can't see another transmissive object behind it, so keep the bottle wall non-transmissive (as in the reference), otherwise the oil disappears.
- Always render the bottle on a dark background or the velvet floor, never on transparent.

## Navigation and polish
- A minimal fixed top bar: small gold logo (left), a 6-dot **progress indicator** for the acts (right) that fills as you scroll, and clicking a dot scrolls to that act. Hide the bar while scrolling down and show it on scroll up.
- Custom cursor on desktop (small gold ring that grows over buttons). Never on touch devices.
- Subtle film grain overlay (CSS or shader, very low opacity).
- Section transitions: no hard cuts. Backgrounds crossfade through black and the particles carry the eye from one act to the next.

## Performance, mobile and accessibility (must pass)
- Target 60 fps on a mid-range laptop and a 2022 iPhone. Cap the device pixel ratio at 2 (1.5 on mobile). Pause rendering when the tab is hidden.
- Mobile (under 768 px): fewer particles, shorter pins (about 120vh per act), the bottle smaller and centred, text below the visual. Nothing may overflow horizontally at 360 px wide.
- Convert all images to WebP at sensible sizes (story images 2400 px and 1200 px wide with `srcset`, product images 1600 px). Lazy-load everything after Act 1. Use Draco or Meshopt to compress the GLB only if it stays visually identical.
- **`prefers-reduced-motion`:** disable pinning, Lenis and particles, and show a calm vertical page: each act as a still image with its text, and `bottle-cutout.png` instead of the 3D bottle.
- **WebGL fallback:** if WebGL fails, use the same calm layout.
- Semantic HTML (one `h1`, then `h2` per act), alt text on every image, visible gold focus rings, keyboard access to the dots and cards, 44 px touch targets, and text contrast at least AA on the dark backgrounds.
- SEO: title "Luxé Scents | Premium fragrance oils", a meta description, an Open Graph image (`product-hero-lineup.png`) and a favicon made from the logo.

## Content rules
- Use only the product names in `products.json`. **Never** mention or imply any other fragrance or fashion brand, "dupe", "inspired by", or similar.
- The scent notes in the JSON are drafts. Render them as they are. I'll edit the JSON later, so changing it must update the site with no code changes.
- No fake reviews, testimonials, ratings, stock counts or "as seen in" badges.

## How to work
1. Read the kit, run the download script, and confirm all 12 images saved.
2. Scaffold Vite and build Acts 0–2 first with the particle system and scroll scrubbing working forwards and backwards. Then show me (`npm run dev`) before continuing.
3. Add Acts 3–6, then 7–9, then mobile, reduced-motion and performance.
4. Before saying you're finished, test at 1440×900, 768×1024 and 390×844, scroll the whole page down **and back up**, and confirm there are no console errors, no horizontal overflow, and no blank frames between acts.
5. Finish with `npm run build` and a short README: how to run it, how to edit `products.json`, and how to deploy `dist/` to Netlify by drag-and-drop.

If anything in this brief is unclear or conflicts with something technical, ask me before guessing.
