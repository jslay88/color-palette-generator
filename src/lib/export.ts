import { readableTextColor } from './color'
import type { Hex } from './types'

// ---- Text formats ----

export function toHexList(colors: readonly Hex[]): string {
  return colors.join('\n')
}

export function toCssVars(colors: readonly Hex[]): string {
  const lines = colors.map((c, i) => `  --color-${i + 1}: ${c};`)
  return `:root {\n${lines.join('\n')}\n}`
}

export function toJson(colors: readonly Hex[], rows: number, cols: number): string {
  const grid = Array.from({ length: rows }, (_, r) => colors.slice(r * cols, r * cols + cols))
  return JSON.stringify({ rows, cols, colors, grid }, null, 2)
}

export function toTailwind(colors: readonly Hex[]): string {
  const entries = colors.map((c, i) => `    '${i + 1}': '${c}',`)
  return `// tailwind.config.js → theme.extend.colors\npalette: {\n${entries.join('\n')}\n}`
}

export type TextFormatId = 'hex' | 'css' | 'json' | 'tailwind'

export interface TextFormat {
  id: TextFormatId
  label: string
  fn: (colors: readonly Hex[], rows: number, cols: number) => string
}

export const TEXT_FORMATS: readonly TextFormat[] = [
  { id: 'hex', label: 'HEX', fn: (colors) => toHexList(colors) },
  { id: 'css', label: 'CSS', fn: (colors) => toCssVars(colors) },
  { id: 'json', label: 'JSON', fn: (colors, rows, cols) => toJson(colors, rows, cols) },
  { id: 'tailwind', label: 'Tailwind', fn: (colors) => toTailwind(colors) },
]

// ---- PNG rendering ----

export type BackgroundId = 'dark' | 'light' | 'transparent'

export const BACKGROUNDS: Record<BackgroundId, Hex | null> = {
  dark: '#0a0a0f',
  light: '#ffffff',
  transparent: null,
}

export interface CanvasLayout {
  rows: number
  cols: number
  tileSize: number
  gap: number
  padding: number
}

export interface RenderOptions extends CanvasLayout {
  colors: readonly Hex[]
  radius: number
  labels?: boolean
  background?: Hex | null
}

/** The subset of CanvasRenderingContext2D that drawPalette uses (easy to mock). */
export type DrawContext = Pick<
  CanvasRenderingContext2D,
  'clearRect' | 'fillRect' | 'beginPath' | 'rect' | 'fill' | 'fillText' | 'fillStyle' | 'font' | 'textAlign' | 'textBaseline'
> & { roundRect?: CanvasRenderingContext2D['roundRect'] }

export function canvasSize({ rows, cols, tileSize, gap, padding }: CanvasLayout): { width: number; height: number } {
  return {
    width: padding * 2 + cols * tileSize + (cols - 1) * gap,
    height: padding * 2 + rows * tileSize + (rows - 1) * gap,
  }
}

/**
 * Draws the palette grid into a 2D canvas context.
 * Kept free of DOM access so it can be unit-tested with a mock context.
 */
export function drawPalette(ctx: DrawContext, opts: RenderOptions): { width: number; height: number } {
  const { colors, cols, tileSize, gap, radius, padding, labels, background } = opts
  const { width, height } = canvasSize(opts)
  ctx.clearRect(0, 0, width, height)
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, width, height)
  }
  const r = Math.min(radius, tileSize / 2)
  const fontSize = Math.max(10, Math.round(tileSize * 0.11))

  colors.forEach((hex, i) => {
    const x = padding + (i % cols) * (tileSize + gap)
    const y = padding + Math.floor(i / cols) * (tileSize + gap)
    ctx.fillStyle = hex
    ctx.beginPath()
    if (typeof ctx.roundRect === 'function' && r > 0) ctx.roundRect(x, y, tileSize, tileSize, r)
    else ctx.rect(x, y, tileSize, tileSize)
    ctx.fill()

    if (labels && tileSize >= 48) {
      ctx.fillStyle = readableTextColor(hex)
      ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.fillText(hex.toUpperCase(), x + tileSize / 2, y + tileSize - fontSize * 0.8)
    }
  })
  return { width, height }
}

/** Minimal document surface renderPng needs (injectable for tests). */
export interface CanvasDocument {
  createElement(tag: 'canvas'): Pick<HTMLCanvasElement, 'width' | 'height' | 'toBlob'> & {
    getContext(id: '2d'): DrawContext | null
  }
}

/** Renders the palette to a PNG Blob (browser only). */
export function renderPng(opts: RenderOptions, doc: CanvasDocument = document): Promise<Blob> {
  const canvas = doc.createElement('canvas')
  const { width, height } = canvasSize(opts)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) drawPalette(ctx, opts)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'),
  )
}

export function downloadBlob(blob: Blob, filename: string, doc: Document = document): void {
  const url = URL.createObjectURL(blob)
  const a = doc.createElement('a')
  a.href = url
  a.download = filename
  doc.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const pad2 = (n: number) => String(n).padStart(2, '0')

export function paletteFilename(rows: number, cols: number, ext = 'png'): string {
  const d = new Date()
  const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`
  return `palette-${rows}x${cols}-${stamp}.${ext}`
}
