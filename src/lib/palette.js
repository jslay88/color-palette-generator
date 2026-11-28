import { hexToHsl, hslToHex, mixOklab, normalizeHex } from './color.js'
import { range, shuffle } from './rng.js'

export const MIN_SIDE = 1
export const MAX_SIDE = 10

export const MODES = [
  { id: 'random', label: 'Random', hint: 'Anything goes' },
  { id: 'vibrant', label: 'Vibrant', hint: 'Bold, saturated hues' },
  { id: 'pastel', label: 'Pastel', hint: 'Soft and light' },
  { id: 'dark', label: 'Moody', hint: 'Deep, dark tones' },
  { id: 'earthy', label: 'Earthy', hint: 'Muted, natural tones' },
  { id: 'analogous', label: 'Analogous', hint: 'Neighbouring hues' },
  { id: 'monochrome', label: 'Mono', hint: 'One hue, many shades' },
  { id: 'complementary', label: 'Complementary', hint: 'Two opposite hues' },
  { id: 'triadic', label: 'Triadic', hint: 'Three evenly spaced hues' },
  { id: 'gradient', label: 'Gradient', hint: 'Smooth 2D blend across the grid' },
]

export const MODE_IDS = MODES.map((m) => m.id)

const hsl = (rng, [h0, h1], [s0, s1], [l0, l1]) =>
  hslToHex(range(rng, h0, h1), range(rng, s0, s1), range(rng, l0, l1))

/** Hue to build a harmony around: the first locked color's hue, else random. */
function baseHueFrom(rng, anchors) {
  if (anchors.length) return hexToHsl(anchors[0]).h
  return rng() * 360
}

const jitter = (rng, amount) => (rng() * 2 - 1) * amount

const GENERATORS = {
  random: (n, rng) => Array.from({ length: n }, () => hsl(rng, [0, 360], [40, 95], [30, 78])),

  vibrant: (n, rng) => Array.from({ length: n }, () => hsl(rng, [0, 360], [78, 100], [45, 60])),

  pastel: (n, rng) => Array.from({ length: n }, () => hsl(rng, [0, 360], [55, 90], [78, 90])),

  dark: (n, rng) => Array.from({ length: n }, () => hsl(rng, [0, 360], [25, 70], [10, 30])),

  earthy: (n, rng) =>
    Array.from({ length: n }, () => {
      const band = rng() < 0.65 ? [15, 50] : [70, 150]
      return hsl(rng, band, [18, 50], [22, 68])
    }),

  analogous: (n, rng, { anchors }) => {
    const base = baseHueFrom(rng, anchors)
    return Array.from({ length: n }, (_, i) => {
      const t = n === 1 ? 0.5 : i / (n - 1)
      return hslToHex(base - 45 + 90 * t + jitter(rng, 6), range(rng, 50, 88), range(rng, 32, 78))
    })
  },

  monochrome: (n, rng, { anchors }) => {
    const base = baseHueFrom(rng, anchors)
    const sat = range(rng, 35, 85)
    return Array.from({ length: n }, (_, i) => {
      const t = n === 1 ? 0.5 : i / (n - 1)
      return hslToHex(base + jitter(rng, 5), sat + jitter(rng, 12), 12 + 80 * t)
    })
  },

  complementary: (n, rng, { anchors }) => {
    const base = baseHueFrom(rng, anchors)
    const out = Array.from({ length: n }, (_, i) =>
      hslToHex(base + (i % 2) * 180 + jitter(rng, 10), range(rng, 45, 90), range(rng, 25, 80)),
    )
    return shuffle(rng, out)
  },

  triadic: (n, rng, { anchors }) => {
    const base = baseHueFrom(rng, anchors)
    const out = Array.from({ length: n }, (_, i) =>
      hslToHex(base + (i % 3) * 120 + jitter(rng, 10), range(rng, 45, 90), range(rng, 28, 78)),
    )
    return shuffle(rng, out)
  },

  gradient: (n, rng, { rows, cols }) => {
    // Four random corner colors, bilinearly blended in OKLab across the grid.
    const corner = () => hsl(rng, [0, 360], [60, 95], [35, 75])
    const [tl, tr, bl, br] = [corner(), corner(), corner(), corner()]
    return Array.from({ length: n }, (_, i) => {
      const r = Math.floor(i / cols)
      const c = i % cols
      const x = cols === 1 ? 0.5 : c / (cols - 1)
      const y = rows === 1 ? 0.5 : r / (rows - 1)
      return mixOklab(mixOklab(tl, tr, x), mixOklab(bl, br, x), y)
    })
  },
}

export function clampSide(n) {
  const v = Math.round(Number(n))
  if (!Number.isFinite(v)) return MIN_SIDE
  return Math.min(MAX_SIDE, Math.max(MIN_SIDE, v))
}

/** Returns `rows * cols` hex colors for the given mode. */
export function generateColors({ rows, cols, mode = 'random', rng = Math.random, anchors = [] }) {
  const gen = GENERATORS[mode] ?? GENERATORS.random
  return gen(rows * cols, rng, { rows, cols, anchors })
}

/** Regenerates every unlocked cell, keeping locked ones in place. */
export function regenerateCells(cells, { rows, cols, mode, rng = Math.random }) {
  const anchors = cells.filter((c) => c.locked).map((c) => c.hex)
  const fresh = generateColors({ rows, cols, mode, rng, anchors })
  return cells.map((cell, i) => (cell.locked ? { ...cell } : { hex: fresh[i], locked: false }))
}

/**
 * Re-flows cells into a new grid size. Existing colors keep their (row, col)
 * position where it still fits; new slots get fresh colors.
 */
export function resizeCells(cells, from, to, { mode, rng = Math.random } = {}) {
  const fresh = generateColors({ rows: to.rows, cols: to.cols, mode, rng })
  const out = []
  for (let r = 0; r < to.rows; r++) {
    for (let c = 0; c < to.cols; c++) {
      const i = r * to.cols + c
      const old = r < from.rows && c < from.cols ? cells[r * from.cols + c] : null
      out.push(old ? { ...old } : { hex: fresh[i], locked: false })
    }
  }
  return out
}

const sortKeys = {
  hue: (hex) => {
    const { h, s } = hexToHsl(hex)
    return s < 8 ? 1000 : h // greys go last
  },
  lightness: (hex) => -hexToHsl(hex).l,
}

/** Sorts unlocked cells by `by` while locked cells stay put. */
export function sortCells(cells, by = 'hue') {
  const key = sortKeys[by] ?? sortKeys.hue
  const sorted = cells
    .filter((c) => !c.locked)
    .map((c) => ({ ...c }))
    .sort((a, b) => key(a.hex) - key(b.hex))
  let k = 0
  return cells.map((c) => (c.locked ? { ...c } : sorted[k++]))
}

export function isValidCell(c) {
  return !!c && typeof c === 'object' && normalizeHex(c.hex) !== null
}
