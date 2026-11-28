# Palette Grid

Make random color grid palettes (3×3, 4×4, … up to 10×10). No account, no color limits, free export.

## Features

- **Any grid size** from 1×1 to 10×10: pick from a hover matrix, presets, or +/- steppers
- **10 styles**: Random, Vibrant, Pastel, Moody, Earthy, Analogous, Mono, Complementary, Triadic, and Gradient (a smooth 2D OKLab blend across the grid)
- **Lock** colors you like and regenerate the rest. Harmony styles build around the first locked color
- **Edit** any tile with the native color picker, **reroll** a single tile, **drag** tiles to swap them, **sort** by hue or lightness
- **Undo/redo** (up to 100 steps)
- **Export** a PNG (tile size, gap, corners, padding, background, and hex labels are all adjustable), copy the image, or copy HEX / CSS variables / JSON / Tailwind text
- **Share links**: the whole palette lives in the URL hash, so copying the URL shares it
- **Save** palettes to a local library (browser `localStorage`, no account needed)

### Keyboard shortcuts

| Key                        | Action         |
| -------------------------- | -------------- |
| `Space`                    | Generate       |
| `Ctrl/⌘ Z`                 | Undo           |
| `Ctrl/⌘ Shift Z`, `Ctrl Y` | Redo           |
| `S`                        | Save           |
| `E`                        | Export         |
| `L`                        | Saved library  |
| `Esc`                      | Close panels   |

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (Vitest + @vue/test-utils, jsdom)
npm run typecheck  # vue-tsc: strict app config + test/config files
npm run coverage   # tests + coverage report (coverage/index.html); fails below thresholds
npm run build      # typecheck, then production build → dist/
```

Stack: TypeScript (strict), Vite, Vue 3 (`<script setup lang="ts">`), Tailwind CSS v4. No runtime dependencies besides Vue.

TypeScript configs: `tsconfig.app.json` checks `src/` with `noUncheckedIndexedAccess`; `tsconfig.json` (what your editor uses) adds `tests/` and `vite.config.ts` with that one flag relaxed.

## Deploying to GitHub Pages

The build uses a relative `base` (`./`), so it works at `https://<user>.github.io/<any-repo-name>/` without configuration.

### Option A: GitHub Actions (automatic)

`.github/workflows/deploy.yml` tests, builds, and deploys on every push to `main` (Markdown-only changes are skipped). It also has a manual **Run workflow** button. It's one job and takes about a minute per run.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

### Option B: Manual (no Actions minutes)

```bash
npm run deploy
```

This runs the tests with coverage, builds, and pushes `dist/` to a `gh-pages` branch using the [`gh-pages`](https://www.npmjs.com/package/gh-pages) package.

One-time setup: **Settings → Pages → Source: Deploy from a branch → `gh-pages` / root**.

> Use one option at a time. The Pages "Source" setting decides which one is live.
