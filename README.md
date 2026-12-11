# Luxé Scents website: "From Petal to Bottle"

A single scrolling page: flower → harvest → distillation → essence → oil → finished bottle, then the collection.
Built with Vite, three.js, GSAP ScrollTrigger and Lenis. The finished site is a plain static folder, `dist/`.

## Run it on your computer

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install          # once
npm run dev          # opens a live preview at http://localhost:5173
```

To make the version you upload:

```bash
npm run build        # writes the finished site into dist/
npm run preview      # optional: check the built site at http://localhost:4173
```

## Change products, notes, prices or colours

Everything about the products lives in **`content/products.json`**. Nothing product-related is in the code.

- **Names, notes, prices:** edit the `products` list. Each product has `name`, three `notes` and a `price`. Add or remove products and the cards, the "Six scents" line and the "£8" line update on their own.
- **Oil colour in the 3D bottle:** set each product's `oilColor` to `clear`, `amber`, `gold` or `straw`. The exact shades are under `oilColors`: `attenuation` is the colour (red, green, blue from 0 to 1), and `distance` is how deep it looks (smaller = deeper). `swatch` is the dot on the card.
- **Brand details:** `brand` holds the Instagram handle and link (used by every "Message to order" button and the footer), the ordering line and the packaging line.

After editing, run `npm run build` again and re-upload `dist/`.
Quick fix without rebuilding: edit `dist/content/products.json` directly and re-upload. The site reads it when the page loads.

## Put it online with Netlify (drag and drop)

1. Run `npm run build`.
2. Go to <https://app.netlify.com/drop> and sign in.
3. Drag the **`dist`** folder onto the page. Netlify gives you a live link within a few seconds.
4. To update later: open your site in Netlify, go to **Deploys**, and drag the new `dist` folder onto it.

The site also works on Vercel or GitHub Pages, including in a sub-folder, because all paths are relative.

**Link previews:** once you know your web address, change `og-image.jpg` in `index.html` (the `og:image` line) to the full address, for example `https://your-site.netlify.app/og-image.jpg`. Some apps only show the preview image with a full address.

## Replacing photos

Source images are in `assets/images/`. If you replace one (keep the same file name), run:

```bash
npm run optimize     # makes the WebP versions in public/img/
```

`npm run assets` downloads the original images again from `assets/manifest.json` and optimises them.

## How it behaves

- **Full motion:** Acts 0 to 7 share one pinned, full-screen stage. A single story clock, worked out from the scroll position, drives the photos, the copy, the particles and the 3D bottle in the same frame, so they stay in step and scrolling back up plays everything backwards. Every act follows the same rhythm: a transition in, then the copy, then the action, then the copy leaves and a transition carries you into the next act. Each transition belongs to the story: dawn (into the bloom), a glitter wipe (into the harvest), a burn (into distillation), a focus pull through the steam (into the essence), a ripple from the falling drop (into the oil) and a twirl into the pour (into the bottle). When the cap is on, a warm glow lights the bottle. The rhythm, act lengths and glow timing are in `src/story-config.js`; the transitions are in `src/gl/background.js`.
- **Six scents. One ritual.:** a pinned scene. The line-up photo opens from a capsule, the scent names (from `products.json`) drift behind it, and the oils light up one by one.
- **Performance:** the canvas only draws when something changes. Resolution is capped at 1.5x and steps down automatically on slow devices, and the bottle's glass-and-oil effect renders at half resolution.
- **Reduced motion, or no WebGL:** the page switches to a calm vertical layout. Each act is a still photo with its text, the bottle is a photo instead of 3D, and the collection is a simple carousel.
- **Phones (under 768 px):** fewer particles, shorter pins, a smaller bottle, and a swipeable carousel with Previous/Next buttons.

## Where things are

| Path | What |
|---|---|
| `index.html` | Page structure and story copy |
| `src/styles.css` | All styling (brand colours at the top) |
| `src/gl/particles.js` | The particle story, act by act |
| `src/gl/bottle.js` | The 3D bottle: materials, assembly, oil colour |
| `src/gl/background.js` | Story photos, crossfades, heat shimmer |
| `src/scroll.js` | The pinned story stage, the story clock, copy reveals, collection scroll |
| `src/story-config.js` | Act lengths and the shared act rhythm |
| `src/gl/stage.js` | The shared canvas: draw-on-demand and resolution control |
| `src/content.js` | Reads `products.json` and builds the cards |
| `scripts/` | Image download and optimisation |
| `reference/bottle-viewer.html` | The original 3D material reference |
