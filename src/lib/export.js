import { readableTextColor } from './color.js'

// ---- Text formats ----

export function toHexList(colors) {
  return colors.join('\n')
}

export function toCssVars(colors) {
  const lines = colors.map((c, i) => `  --color-${i + 1}: ${c};`)
  return `:root {\n${lines.join('\n')}\n}`
}

export function toJson(colors, rows, cols) {
  const grid = Array.from({ length: rows }, (_, r) => colors.slice(r * cols, r * cols + cols))
  return JSON.stringify({ rows, cols, colors, grid }, null, 2)
}

export function toTailwind(colors) {
  const entries = colors.map((c, i) => `    '${i + 1}': '${c}',`)
  return `// tailwind.config.js → theme.extend.colors\npalette: {\n${entries.join('\n')}\n}`
}

export const TEXT_FORMATS = [
  { id: 'hex', label: 'HEX', fn: (colors) => toHexList(colors) },
  { id: 'css', label: 'CSS', fn: (colors) => toCssVars(colors) },
  { id: 'json', label: 'JSON', fn: (colors, rows, cols) => toJson(colors, rows, cols) },
  { id: 'tailwind', label: 'Tailwind', fn: (colors) => toTailwind(colors) },
]

// ---- PNG rendering ----

export const BACKGROUNDS = {
  dark: '#0a0a0f',
  light: '#ffffff',
  transparent: null,
}

export function canvasSize({ rows, cols, tileSize, gap, padding }) {
  return {
    width: padding * 2 + cols * tileSize + (cols - 1) * gap,
    height: padding * 2 + rows * tileSize + (rows - 1) * gap,
  }
}

/**
 * Draws the palette grid into a 2D canvas context.
 * Kept free of DOM access so it can be unit-tested with a mock context.
 */
export function drawPalette(ctx, opts) {
  const { colors, rows, cols, tileSize, gap, radius, padding, labels, background } = opts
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

/** Renders the palette to a PNG Blob (browser only). */
export function renderPng(opts, doc = document) {
  const canvas = doc.createElement('canvas')
  const { width, height } = canvasSize(opts)
  canvas.width = width
  canvas.height = height
  drawPalette(canvas.getContext('2d'), opts)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'),
  )
}

export function downloadBlob(blob, filename, doc = document) {
  const url = URL.createObjectURL(blob)
  const a = doc.createElement('a')
  a.href = url
  a.download = filename
  doc.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function paletteFilename(rows, cols, ext = 'png') {
  const d = new Date()
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`
  return `palette-${rows}x${cols}-${stamp}.${ext}`
}
