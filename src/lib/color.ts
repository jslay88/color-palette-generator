// Pure color math helpers. Hex strings are always normalized to lowercase "#rrggbb".
import type { Hex } from './types'

export interface Rgb {
  r: number
  g: number
  b: number
}

/** h: 0–360, s/l: 0–100 */
export interface Hsl {
  h: number
  s: number
  l: number
}

export interface Oklab {
  L: number
  a: number
  b: number
}

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))

/** Accepts "abc", "#abc", "aabbcc", "#AABBCC" → "#aabbcc" (or null if invalid). */
export function normalizeHex(input: unknown): Hex | null {
  if (typeof input !== 'string') return null
  let s = input.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{3}$/.test(s))
    s = s
      .split('')
      .map((c) => c + c)
      .join('')
  return /^[0-9a-f]{6}$/.test(s) ? `#${s}` : null
}

export function hexToRgb(hex: string): Rgb {
  const n = normalizeHex(hex)
  if (!n) throw new Error(`Invalid hex color: ${hex}`)
  const v = parseInt(n.slice(1), 16)
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 }
}

export function rgbToHex({ r, g, b }: Rgb): Hex {
  const h = (x: number) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')
  return `#${h(r)}${h(g)}${h(b)}`
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
  }
  return { h, s: s * 100, l: l * 100 }
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  h = (((h % 360) + 360) % 360) / 360
  s = clamp(s, 0, 100) / 100
  l = clamp(l, 0, 100) / 100
  if (s === 0) {
    const v = l * 255
    return { r: v, g: v, b: v }
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hue = (t: number) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  return { r: hue(h + 1 / 3) * 255, g: hue(h) * 255, b: hue(h - 1 / 3) * 255 }
}

export const hslToHex = (h: number, s: number, l: number): Hex => rgbToHex(hslToRgb({ h, s, l }))
export const hexToHsl = (hex: string): Hsl => rgbToHsl(hexToRgb(hex))

// ---- Luminance / contrast (WCAG 2.x) ----

const lin = (c: number) => {
  c /= 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export const DARK_TEXT: Hex = '#0b0b10'
export const LIGHT_TEXT: Hex = '#ffffff'

/** Picks whichever of near-black / white reads better on top of `hex`. */
export function readableTextColor(hex: string): Hex {
  return contrastRatio(hex, DARK_TEXT) >= contrastRatio(hex, LIGHT_TEXT) ? DARK_TEXT : LIGHT_TEXT
}

// ---- OKLab (perceptual mixing for smooth gradients) ----

const unlin = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255

export function hexToOklab(hex: string): Oklab {
  const { r, g, b } = hexToRgb(hex)
  const [lr, lg, lb] = [lin(r), lin(g), lin(b)]
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  }
}

export function oklabToHex({ L, a, b }: Oklab): Hex {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return rgbToHex({
    r: unlin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: unlin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: unlin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  })
}

/** Perceptually even mix between two hex colors, t ∈ [0, 1]. */
export function mixOklab(a: string, b: string, t: number): Hex {
  const A = hexToOklab(a)
  const B = hexToOklab(b)
  return oklabToHex({
    L: A.L + (B.L - A.L) * t,
    a: A.a + (B.a - A.a) * t,
    b: A.b + (B.b - A.b) * t,
  })
}
