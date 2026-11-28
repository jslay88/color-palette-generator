import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BACKGROUNDS,
  TEXT_FORMATS,
  canvasSize,
  type CanvasDocument,
  downloadBlob,
  drawPalette,
  paletteFilename,
  renderPng,
  toCssVars,
  toHexList,
  toJson,
  toTailwind,
} from '../src/lib/export'
import { mockCtx } from './helpers'

const colors = ['#ff0000', '#00ff00', '#0000ff', '#ffffff']

describe('text formats', () => {
  it('hex list', () => expect(toHexList(colors)).toBe('#ff0000\n#00ff00\n#0000ff\n#ffffff'))
  it('css vars', () => {
    const css = toCssVars(colors)
    expect(css).toContain(':root {')
    expect(css).toContain('--color-1: #ff0000;')
    expect(css).toContain('--color-4: #ffffff;')
  })
  it('json includes a 2D grid', () => {
    const j = JSON.parse(toJson(colors, 2, 2))
    expect(j.grid).toEqual([
      ['#ff0000', '#00ff00'],
      ['#0000ff', '#ffffff'],
    ])
    expect(j.rows).toBe(2)
  })
  it('tailwind', () => expect(toTailwind(colors)).toContain("'3': '#0000ff',"))
  it('registry produces strings for every format', () => {
    TEXT_FORMATS.forEach((f) => expect(typeof f.fn(colors, 2, 2)).toBe('string'))
  })
})

describe('canvas rendering', () => {
  const base = { colors, rows: 2, cols: 2, tileSize: 100, gap: 10, radius: 12, padding: 20, labels: true, background: '#000000' }

  it('computes size', () => {
    expect(canvasSize(base)).toEqual({ width: 250, height: 250 })
  })

  it('draws background, rounded tiles, and labels', () => {
    const ctx = mockCtx()
    const size = drawPalette(ctx, base)
    expect(size).toEqual({ width: 250, height: 250 })
    expect(ctx.calls[0]).toEqual(['clearRect', 0, 0, 250, 250])
    expect(ctx.calls).toContainEqual(['fillRect', 0, 0, 250, 250])
    const rr = ctx.calls.filter((c) => c[0] === 'roundRect')
    expect(rr).toHaveLength(4)
    expect(rr[3]).toEqual(['roundRect', 130, 130, 100, 100, 12])
    const texts = ctx.calls.filter((c) => c[0] === 'fillText').map((c) => c[1])
    expect(texts).toEqual(['#FF0000', '#00FF00', '#0000FF', '#FFFFFF'])
  })

  it('skips background when transparent and labels on tiny tiles', () => {
    const ctx = mockCtx()
    drawPalette(ctx, { ...base, background: BACKGROUNDS.transparent, tileSize: 30 })
    expect(ctx.calls.some((c) => c[0] === 'fillRect')).toBe(false)
    expect(ctx.calls.some((c) => c[0] === 'fillText')).toBe(false)
  })

  it('falls back to rect without roundRect support or with zero radius', () => {
    const a = mockCtx({ roundRect: false })
    drawPalette(a, base)
    expect(a.calls.filter((c) => c[0] === 'rect')).toHaveLength(4)
    const b = mockCtx()
    drawPalette(b, { ...base, radius: 0, labels: false })
    expect(b.calls.filter((c) => c[0] === 'rect')).toHaveLength(4)
    expect(b.calls.some((c) => c[0] === 'fillText')).toBe(false)
  })

  it('caps the radius at half a tile', () => {
    const ctx = mockCtx()
    drawPalette(ctx, { ...base, radius: 999 })
    expect(ctx.calls.find((c) => c[0] === 'roundRect')?.[5]).toBe(50)
  })
})

describe('renderPng / downloadBlob', () => {
  afterEach(() => vi.restoreAllMocks())

  function fakeDoc(blob: Blob | null) {
    const ctx = mockCtx()
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ctx,
      toBlob: (cb: BlobCallback) => cb(blob),
    }
    const doc: CanvasDocument = { createElement: () => canvas }
    return { canvas, doc }
  }

  it('resolves a blob sized to the grid', async () => {
    const blob = new Blob(['x'], { type: 'image/png' })
    const { canvas, doc } = fakeDoc(blob)
    const out = await renderPng({ colors, rows: 2, cols: 2, tileSize: 10, gap: 0, radius: 0, padding: 0, labels: false }, doc)
    expect(out).toBe(blob)
    expect(canvas.width).toBe(20)
    expect(canvas.height).toBe(20)
  })

  it('rejects when toBlob yields nothing', async () => {
    const { doc } = fakeDoc(null)
    await expect(
      renderPng({ colors, rows: 2, cols: 2, tileSize: 10, gap: 0, radius: 0, padding: 0 }, doc),
    ).rejects.toThrow(/PNG export failed/)
  })

  it('downloads via a temporary anchor', () => {
    vi.useFakeTimers()
    URL.createObjectURL = vi.fn(() => 'blob:abc')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    downloadBlob(new Blob(['x']), 'p.png')
    expect(click).toHaveBeenCalled()
    expect(document.querySelector('a[download]')).toBeNull()
    vi.runAllTimers()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:abc')
    vi.useRealTimers()
  })

  it('filenames include grid size and extension', () => {
    expect(paletteFilename(3, 4)).toMatch(/^palette-3x4-\d{8}-\d{6}\.png$/)
    expect(paletteFilename(1, 1, 'json')).toMatch(/\.json$/)
  })
})
