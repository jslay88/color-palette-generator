import { describe, expect, it } from 'vitest'
import {
  DARK_TEXT,
  LIGHT_TEXT,
  clamp,
  contrastRatio,
  hexToHsl,
  hexToOklab,
  hexToRgb,
  hslToHex,
  hslToRgb,
  mixOklab,
  normalizeHex,
  oklabToHex,
  readableTextColor,
  relativeLuminance,
  rgbToHex,
  rgbToHsl,
} from '../src/lib/color.js'

describe('normalizeHex', () => {
  it.each([
    ['#FFAA00', '#ffaa00'],
    ['ffaa00', '#ffaa00'],
    ['#fa0', '#ffaa00'],
    ['  abc  ', '#aabbcc'],
  ])('%s → %s', (input, out) => expect(normalizeHex(input)).toBe(out))

  it.each([['#ggg'], ['12345'], [''], [null], [123], ['#1234567']])('rejects %s', (input) => {
    expect(normalizeHex(input)).toBeNull()
  })
})

describe('rgb/hex', () => {
  it('round-trips', () => {
    expect(hexToRgb('#102030')).toEqual({ r: 16, g: 32, b: 48 })
    expect(rgbToHex({ r: 16, g: 32, b: 48 })).toBe('#102030')
  })
  it('clamps and rounds out-of-range channels', () => {
    expect(rgbToHex({ r: -5, g: 300, b: 127.6 })).toBe('#00ff80')
  })
  it('throws on invalid hex', () => {
    expect(() => hexToRgb('nope')).toThrow(/Invalid hex/)
  })
})

describe('hsl', () => {
  it.each([
    ['#ff0000', 0, 100, 50],
    ['#00ff00', 120, 100, 50],
    ['#0000ff', 240, 100, 50],
    ['#ff00ff', 300, 100, 50],
    ['#808080', 0, 0, 50.2],
  ])('%s → hsl(%d, %d, %d)', (hex, h, s, l) => {
    const out = hexToHsl(hex)
    expect(out.h).toBeCloseTo(h, 0)
    expect(out.s).toBeCloseTo(s, 0)
    expect(out.l).toBeCloseTo(l, 0)
  })

  it('handles dark saturated colors (l < 0.5 branch)', () => {
    const { s } = rgbToHsl({ r: 100, g: 0, b: 0 })
    expect(s).toBeCloseTo(100, 0)
  })

  it('round-trips many colors through hsl', () => {
    for (const hex of ['#123456', '#abcdef', '#fedcba', '#00ffaa', '#7f7f00', '#ffffff', '#000000']) {
      const { h, s, l } = hexToHsl(hex)
      expect(hslToHex(h, s, l)).toBe(hex)
    }
  })

  it('wraps hue and clamps s/l', () => {
    expect(hslToHex(360 + 120, 100, 50)).toBe('#00ff00')
    expect(hslToHex(-120, 100, 50)).toBe('#0000ff')
    expect(hslToHex(0, 200, 50)).toBe('#ff0000')
    expect(hslToRgb({ h: 0, s: 0, l: 100 })).toEqual({ r: 255, g: 255, b: 255 })
  })
})

describe('contrast', () => {
  it('computes WCAG luminance endpoints', () => {
    expect(relativeLuminance('#000000')).toBe(0)
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5)
  })
  it('black on white is 21:1', () => {
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 5)
  })
  it('picks readable text', () => {
    expect(readableTextColor('#ffffff')).toBe(DARK_TEXT)
    expect(readableTextColor('#ffff00')).toBe(DARK_TEXT)
    expect(readableTextColor('#000000')).toBe(LIGHT_TEXT)
    expect(readableTextColor('#1e3a8a')).toBe(LIGHT_TEXT)
  })
  it('clamp', () => {
    expect(clamp(5, 0, 3)).toBe(3)
    expect(clamp(-1, 0, 3)).toBe(0)
    expect(clamp(2, 0, 3)).toBe(2)
  })
})

describe('oklab', () => {
  it('round-trips', () => {
    for (const hex of ['#ff0000', '#00ff00', '#0000ff', '#123456', '#ffffff', '#000000', '#c0ffee']) {
      expect(oklabToHex(hexToOklab(hex))).toBe(hex)
    }
  })
  it('white has L≈1 and ~zero chroma', () => {
    const { L, a, b } = hexToOklab('#ffffff')
    expect(L).toBeCloseTo(1, 3)
    expect(a).toBeCloseTo(0, 3)
    expect(b).toBeCloseTo(0, 3)
  })
  it('mixes endpoints and midpoints', () => {
    expect(mixOklab('#ff0000', '#0000ff', 0)).toBe('#ff0000')
    expect(mixOklab('#ff0000', '#0000ff', 1)).toBe('#0000ff')
    const mid = mixOklab('#000000', '#ffffff', 0.5)
    const { r, g, b } = hexToRgb(mid)
    expect(r).toBe(g)
    expect(g).toBe(b)
    expect(r).toBeGreaterThan(90) // perceptual midpoint is lighter than sRGB-linear midpoint
    expect(r).toBeLessThan(140)
  })
})
