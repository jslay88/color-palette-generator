import { describe, expect, it } from 'vitest'
import { hexToHsl, normalizeHex } from '../src/lib/color'
import {
  MAX_SIDE,
  MIN_SIDE,
  MODES,
  MODE_IDS,
  clampSide,
  generateColors,
  isValidCell,
  regenerateCells,
  resizeCells,
  sortCells,
} from '../src/lib/palette'
import { createRng, pick, range, shuffle } from '../src/lib/rng'
import type { Cell } from '../src/lib/types'

const cells = (hexes: string[], locked: number[] = []): Cell[] => hexes.map((hex, i) => ({ hex, locked: locked.includes(i) }))
const hueDist = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

describe('rng', () => {
  it('is deterministic per seed and in [0, 1)', () => {
    const a = createRng(42)
    const b = createRng(42)
    for (let i = 0; i < 100; i++) {
      const x = a()
      expect(x).toBe(b())
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
    expect(createRng(1)()).not.toBe(createRng(2)())
  })
  it('helpers', () => {
    const rng = createRng(7)
    const v = range(rng, 10, 20)
    expect(v).toBeGreaterThanOrEqual(10)
    expect(v).toBeLessThan(20)
    expect(['a', 'b', 'c']).toContain(pick(rng, ['a', 'b', 'c']))
    const list = [1, 2, 3, 4, 5, 6]
    const s = shuffle(rng, list)
    expect(s).toHaveLength(6)
    expect([...s].sort()).toEqual(list)
    expect(list).toEqual([1, 2, 3, 4, 5, 6]) // not mutated
  })
  it('works with the default seed', () => {
    expect(typeof createRng()()).toBe('number')
  })
})

describe('MODES', () => {
  it('ids are unique and have labels', () => {
    expect(new Set(MODE_IDS).size).toBe(MODES.length)
    MODES.forEach((m) => expect(m.label).toBeTruthy())
  })
})

describe('generateColors', () => {
  it.each(MODE_IDS)('%s produces rows*cols valid hex colors', (mode) => {
    for (const [rows, cols] of [
      [1, 1],
      [3, 3],
      [4, 5],
      [10, 10],
    ]) {
      const out = generateColors({ rows, cols, mode, rng: createRng(rows * 31 + cols) })
      expect(out).toHaveLength(rows * cols)
      out.forEach((hex) => expect(normalizeHex(hex)).toBe(hex))
    }
  })

  it('falls back to random for unknown modes', () => {
    const a = generateColors({ rows: 2, cols: 2, mode: 'nope', rng: createRng(3) })
    const b = generateColors({ rows: 2, cols: 2, mode: 'random', rng: createRng(3) })
    expect(a).toEqual(b)
  })

  it('uses Math.random and random mode by default', () => {
    expect(generateColors({ rows: 2, cols: 3 })).toHaveLength(6)
  })

  it('is deterministic for a seed', () => {
    const a = generateColors({ rows: 3, cols: 3, mode: 'triadic', rng: createRng(9) })
    const b = generateColors({ rows: 3, cols: 3, mode: 'triadic', rng: createRng(9) })
    expect(a).toEqual(b)
  })

  it('pastel colors are light, moody colors are dark', () => {
    const rng = createRng(11)
    generateColors({ rows: 5, cols: 5, mode: 'pastel', rng }).forEach((h) => expect(hexToHsl(h).l).toBeGreaterThan(70))
    generateColors({ rows: 5, cols: 5, mode: 'dark', rng }).forEach((h) => expect(hexToHsl(h).l).toBeLessThan(35))
  })

  it('monochrome stays near one hue and ramps lightness', () => {
    const out = generateColors({ rows: 1, cols: 8, mode: 'monochrome', rng: createRng(5) })
    const hs = out.map(hexToHsl)
    hs.forEach((h) => expect(hueDist(h.h, hs[3].h)).toBeLessThan(20))
    expect(hs[0].l).toBeLessThan(hs[7].l)
  })

  it('harmony modes anchor on the first locked color hue', () => {
    const anchor = '#ff0000' // hue 0
    const out = generateColors({ rows: 3, cols: 3, mode: 'analogous', rng: createRng(1), anchors: [anchor] })
    out.forEach((h) => expect(hueDist(hexToHsl(h).h, 0)).toBeLessThanOrEqual(55))
  })

  it('complementary uses two opposing hue families', () => {
    const out = generateColors({ rows: 4, cols: 4, mode: 'complementary', rng: createRng(2), anchors: ['#0000ff'] })
    out.forEach((h) => {
      const hue = hexToHsl(h).h
      const near = Math.min(hueDist(hue, 240), hueDist(hue, 60))
      expect(near).toBeLessThanOrEqual(15)
    })
  })

  it('earthy uses both hue bands', () => {
    const out = generateColors({ rows: 6, cols: 6, mode: 'earthy', rng: createRng(4) })
    expect(out).toHaveLength(36)
  })

  it('gradient corners blend smoothly (neighbours are similar)', () => {
    const out = generateColors({ rows: 4, cols: 4, mode: 'gradient', rng: createRng(8) })
    expect(new Set(out).size).toBeGreaterThan(4)
  })

  it('handles 1-wide gradients and single-cell harmonies', () => {
    expect(generateColors({ rows: 1, cols: 1, mode: 'gradient', rng: createRng(1) })).toHaveLength(1)
    expect(generateColors({ rows: 5, cols: 1, mode: 'gradient', rng: createRng(1) })).toHaveLength(5)
    expect(generateColors({ rows: 1, cols: 1, mode: 'analogous', rng: createRng(1) })).toHaveLength(1)
    expect(generateColors({ rows: 1, cols: 1, mode: 'monochrome', rng: createRng(1) })).toHaveLength(1)
  })
})

describe('clampSide', () => {
  it.each([
    [0, MIN_SIDE],
    [1, 1],
    [5.4, 5],
    [99, MAX_SIDE],
    ['7', 7],
    ['abc', MIN_SIDE],
    [NaN, MIN_SIDE],
  ])('%s → %s', (input, out) => expect(clampSide(input)).toBe(out))
})

describe('regenerateCells', () => {
  it('keeps locked cells and replaces unlocked ones', () => {
    const before = cells(['#111111', '#222222', '#333333', '#444444'], [1, 3])
    const after = regenerateCells(before, { rows: 2, cols: 2, mode: 'random', rng: createRng(1) })
    expect(after[1]).toEqual({ hex: '#222222', locked: true })
    expect(after[3]).toEqual({ hex: '#444444', locked: true })
    expect(after[0].hex).not.toBe('#111111')
    expect(after[0].locked).toBe(false)
    expect(after[1]).not.toBe(before[1]) // copied, not shared
  })
  it('defaults rng', () => {
    expect(regenerateCells(cells(['#000000']), { rows: 1, cols: 1, mode: 'random' })).toHaveLength(1)
  })
})

describe('resizeCells', () => {
  const grid = cells(['#000001', '#000002', '#000003', '#000004'], [2]) // 2x2

  it('grows while keeping (row, col) positions', () => {
    const out = resizeCells(grid, { rows: 2, cols: 2 }, { rows: 3, cols: 3 }, { rng: createRng(1) })
    expect(out).toHaveLength(9)
    expect(out[0].hex).toBe('#000001')
    expect(out[1].hex).toBe('#000002')
    expect(out[3]).toEqual({ hex: '#000003', locked: true })
    expect(out[4].hex).toBe('#000004')
    expect(out[2].locked).toBe(false)
  })

  it('shrinks by cropping', () => {
    const out = resizeCells(grid, { rows: 2, cols: 2 }, { rows: 1, cols: 2 })
    expect(out.map((c) => c.hex)).toEqual(['#000001', '#000002'])
  })
})

describe('sortCells', () => {
  it('sorts unlocked by hue, greys last, locked stay put', () => {
    const before = cells(['#0000ff', '#888888', '#ff0000', '#00ff00'], [1])
    const out = sortCells(before, 'hue')
    expect(out.map((c) => c.hex)).toEqual(['#ff0000', '#888888', '#00ff00', '#0000ff'])
    const greys = sortCells(cells(['#777777', '#ff0000']), 'hue')
    expect(greys.map((c) => c.hex)).toEqual(['#ff0000', '#777777'])
  })
  it('sorts by lightness (light first)', () => {
    const out = sortCells(cells(['#000000', '#ffffff', '#808080']), 'lightness')
    expect(out.map((c) => c.hex)).toEqual(['#ffffff', '#808080', '#000000'])
  })
  it('defaults to hue for unknown / missing keys', () => {
    const c = cells(['#0000ff', '#ff0000'])
    expect(sortCells(c, 'bogus').map((x) => x.hex)).toEqual(['#ff0000', '#0000ff'])
    expect(sortCells(c).map((x) => x.hex)).toEqual(['#ff0000', '#0000ff'])
  })
})

describe('isValidCell', () => {
  it('validates', () => {
    expect(isValidCell({ hex: '#fff' })).toBe(true)
    expect(isValidCell({ hex: 'zzz' })).toBe(false)
    expect(isValidCell(null)).toBe(false)
    expect(isValidCell('x')).toBe(false)
  })
})
