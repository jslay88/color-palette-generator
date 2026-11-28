import { hexToHsl, hslToHex, mixOklab, normalizeHex } from './color'
import { range, shuffle } from './rng'
import type { Cell, GridSize, Hex, Mode, ModeId, Rng, SortKey } from './types'

export const MIN_SIDE = 1
export const MAX_SIDE = 10

export const MODES: readonly Mode[] = [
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

export const MODE_IDS: readonly ModeId[] = MODES.map((m) => m.id)

export const isModeId = (m: unknown): m is ModeId => MODE_IDS.includes(m as ModeId)

type Span = readonly [number, number]

interface GenContext extends GridSize {
  anchors: readonly Hex[]
}

type Generator = (n: number, rng: Rng, ctx: GenContext) => Hex[]

const hsl = (rng: Rng, [h0, h1]: Span, [s0, s1]: Span, [l0, l1]: Span): Hex =>
  hslToHex(range(rng, h0, h1), range(rng, s0, s1), range(rng, l0, l1))

/** Hue to build a harmony around: the first locked color's hue, else random. */
function baseHueFrom(rng: Rng, anchors: readonly Hex[]): number {
  const first = anchors[0]
  if (first) return hexToHsl(first).h
  return rng() * 360
}

const jitter = (rng: Rng, amount: number) => (rng() * 2 - 1) * amount

const times = <T>(n: number, fn: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => fn(i))

const GENERATORS: Record<ModeId, Generator> = {
  random: (n, rng) => times(n, () => hsl(rng, [0, 360], [40, 95], [30, 78])),

  vibrant: (n, rng) => times(n, () => hsl(rng, [0, 360], [78, 100], [45, 60])),

  pastel: (n, rng) => times(n, () => hsl(rng, [0, 360], [55, 90], [78, 90])),

  dark: (n, rng) => times(n, () => hsl(rng, [0, 360], [25, 70], [10, 30])),

  earthy: (n, rng) =>
    times(n, () => {
      const band: Span = rng() < 0.65 ? [15, 50] : [70, 150]
      return hsl(rng, band, [18, 50], [22, 68])
    }),

  analogous: (n, rng, { anchors }) => {
    const base = baseHueFrom(rng, anchors)
    return times(n, (i) => {
      const t = n === 1 ? 0.5 : i / (n - 1)
      return hslToHex(base - 45 + 90 * t + jitter(rng, 6), range(rng, 50, 88), range(rng, 32, 78))
    })
  },

  monochrome: (n, rng, { anchors }) => {
    const base = baseHueFrom(rng, anchors)
    const sat = range(rng, 35, 85)
    return times(n, (i) => {
      const t = n === 1 ? 0.5 : i / (n - 1)
      return hslToHex(base + jitter(rng, 5), sat + jitter(rng, 12), 12 + 80 * t)
    })
  },

  complementary: (n, rng, { anchors }) => {
    const base = baseHueFrom(rng, anchors)
    const out = times(n, (i) =>
      hslToHex(base + (i % 2) * 180 + jitter(rng, 10), range(rng, 45, 90), range(rng, 25, 80)),
    )
    return shuffle(rng, out)
  },

  triadic: (n, rng, { anchors }) => {
    const base = baseHueFrom(rng, anchors)
    const out = times(n, (i) =>
      hslToHex(base + (i % 3) * 120 + jitter(rng, 10), range(rng, 45, 90), range(rng, 28, 78)),
    )
    return shuffle(rng, out)
  },

  gradient: (n, rng, { rows, cols }) => {
    // Four random corner colors, bilinearly blended in OKLab across the grid.
    const corner = () => hsl(rng, [0, 360], [60, 95], [35, 75])
    const [tl, tr, bl, br] = [corner(), corner(), corner(), corner()]
    return times(n, (i) => {
      const r = Math.floor(i / cols)
      const c = i % cols
      const x = cols === 1 ? 0.5 : c / (cols - 1)
      const y = rows === 1 ? 0.5 : r / (rows - 1)
      return mixOklab(mixOklab(tl, tr, x), mixOklab(bl, br, x), y)
    })
  },
}

export function clampSide(n: unknown): number {
  const v = Math.round(Number(n))
  if (!Number.isFinite(v)) return MIN_SIDE
  return Math.min(MAX_SIDE, Math.max(MIN_SIDE, v))
}

export interface GenerateOptions extends GridSize {
  mode?: string
  rng?: Rng
  anchors?: readonly Hex[]
}

/** Returns `rows * cols` hex colors for the given mode. */
export function generateColors({ rows, cols, mode = 'random', rng = Math.random, anchors = [] }: GenerateOptions): Hex[] {
  const gen = isModeId(mode) ? GENERATORS[mode] : GENERATORS.random
  return gen(rows * cols, rng, { rows, cols, anchors })
}

export interface RegenerateOptions extends GridSize {
  mode?: string
  rng?: Rng
}

/** Regenerates every unlocked cell, keeping locked ones in place. */
export function regenerateCells(cells: readonly Cell[], { rows, cols, mode, rng = Math.random }: RegenerateOptions): Cell[] {
  const anchors = cells.filter((c) => c.locked).map((c) => c.hex)
  const fresh = generateColors({ rows, cols, mode, rng, anchors })
  return cells.map((cell, i) => (cell.locked ? { ...cell } : { hex: fresh[i] as Hex, locked: false }))
}

/**
 * Re-flows cells into a new grid size. Existing colors keep their (row, col)
 * position where it still fits; new slots get fresh colors.
 */
export function resizeCells(
  cells: readonly Cell[],
  from: GridSize,
  to: GridSize,
  { mode, rng = Math.random }: { mode?: string; rng?: Rng } = {},
): Cell[] {
  const fresh = generateColors({ rows: to.rows, cols: to.cols, mode, rng })
  const out: Cell[] = []
  for (let r = 0; r < to.rows; r++) {
    for (let c = 0; c < to.cols; c++) {
      const i = r * to.cols + c
      const old = r < from.rows && c < from.cols ? cells[r * from.cols + c] : undefined
      out.push(old ? { ...old } : { hex: fresh[i] as Hex, locked: false })
    }
  }
  return out
}

const sortKeys: Record<SortKey, (hex: Hex) => number> = {
  hue: (hex) => {
    const { h, s } = hexToHsl(hex)
    return s < 8 ? 1000 : h // greys go last
  },
  lightness: (hex) => -hexToHsl(hex).l,
}

/** Sorts unlocked cells by `by` while locked cells stay put. */
export function sortCells(cells: readonly Cell[], by: string = 'hue'): Cell[] {
  const key = sortKeys[by as SortKey] ?? sortKeys.hue
  const sorted = cells
    .filter((c) => !c.locked)
    .map((c) => ({ ...c }))
    .sort((a, b) => key(a.hex) - key(b.hex))
  let k = 0
  return cells.map((c) => (c.locked ? { ...c } : (sorted[k++] as Cell)))
}

export function isValidCell(c: unknown): c is Cell {
  return !!c && typeof c === 'object' && normalizeHex((c as Partial<Cell>).hex) !== null
}
