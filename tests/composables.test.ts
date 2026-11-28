import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePalette } from '../src/composables/usePalette'
import { copyText, useToast } from '../src/composables/useToast'
import { createRng } from '../src/lib/rng'

const make = (opts = {}) => usePalette({ rng: createRng(1), ...opts })

describe('usePalette', () => {
  it('initialises with a generated grid', () => {
    const p = make({ rows: 3, cols: 2 })
    expect(p.rows.value).toBe(3)
    expect(p.cols.value).toBe(2)
    expect(p.cells.value).toHaveLength(6)
    expect(p.colors.value).toHaveLength(6)
    expect(p.canUndo.value).toBe(false)
    expect(p.snapshot().rows).toBe(3)
  })

  it('uses provided cells when the size matches and sanitizes the mode', () => {
    const p = make({ rows: 1, cols: 1, cells: [{ hex: '#123456', locked: 1 }], mode: 'bogus' })
    expect(p.cells.value).toEqual([{ hex: '#123456', locked: true }])
    expect(p.mode.value).toBe('random')
    const q = make({ rows: 2, cols: 2, cells: [{ hex: '#123456' }] })
    expect(q.cells.value).toHaveLength(4)
  })

  it('defaults everything', () => {
    const p = usePalette()
    expect(p.cells.value).toHaveLength(16)
  })

  it('generate keeps locks, bumps generation, and is undoable', () => {
    const p = make({ rows: 2, cols: 2 })
    p.toggleLock(0)
    const locked = p.cells.value[0].hex
    const before = p.colors.value.slice()
    p.generate()
    expect(p.generation.value).toBe(1)
    expect(p.cells.value[0]).toEqual({ hex: locked, locked: true })
    expect(p.colors.value).not.toEqual(before)
    p.undo()
    expect(p.colors.value).toEqual(before)
    expect(p.canRedo.value).toBe(true)
    p.redo()
    expect(p.colors.value).not.toEqual(before)
    p.redo() // no-op
    expect(p.canRedo.value).toBe(false)
  })

  it('undo is a no-op with no history; new commits clear redo', () => {
    const p = make()
    p.undo()
    expect(p.canUndo.value).toBe(false)
    p.generate()
    p.undo()
    expect(p.canRedo.value).toBe(true)
    p.toggleLock(1)
    expect(p.canRedo.value).toBe(false)
  })

  it('caps history at 100 entries', () => {
    const p = make({ rows: 1, cols: 1 })
    for (let i = 0; i < 120; i++) p.toggleLock(0)
    let n = 0
    while (p.canUndo.value) {
      p.undo()
      n++
    }
    expect(n).toBe(100)
  })

  it('setMode accepts only known modes', () => {
    const p = make()
    p.setMode('pastel')
    expect(p.mode.value).toBe('pastel')
    p.setMode('nope')
    expect(p.mode.value).toBe('pastel')
  })

  it('setSize resizes, clamps, and ignores no-ops', () => {
    const p = make({ rows: 2, cols: 2 })
    const first = p.cells.value[0].hex
    p.setSize(3, 4)
    expect(p.cells.value).toHaveLength(12)
    expect(p.cells.value[0].hex).toBe(first)
    p.setSize(99, 0)
    expect([p.rows.value, p.cols.value]).toEqual([10, 1])
    const hist = p.canUndo.value
    p.setSize(10, 1)
    expect(p.canUndo.value).toBe(hist)
  })

  it('setSize in gradient mode regenerates unlocked cells', () => {
    const p = make({ rows: 2, cols: 2, mode: 'gradient' })
    p.toggleLock(0)
    const keep = p.cells.value[0].hex
    p.setSize(3, 3)
    expect(p.cells.value).toHaveLength(9)
    expect(p.cells.value[0]).toEqual({ hex: keep, locked: true })
  })

  it('setColor normalises, ignores invalid/unchanged/out-of-range', () => {
    const p = make({ rows: 1, cols: 2 })
    p.setColor(0, 'ABC')
    expect(p.cells.value[0].hex).toBe('#aabbcc')
    p.setColor(0, 'nope')
    p.setColor(0, '#aabbcc')
    p.setColor(9, '#000000')
    p.setColor(-1, '#000000')
    expect(p.cells.value[0].hex).toBe('#aabbcc')
    p.undo()
    expect(p.canUndo.value).toBe(false)
  })

  it('rerollOne changes only that cell', () => {
    const p = make({ rows: 1, cols: 3 })
    const [a, b, c] = p.colors.value
    p.rerollOne(1)
    expect(p.colors.value[0]).toBe(a)
    expect(p.colors.value[1]).not.toBe(b)
    expect(p.colors.value[2]).toBe(c)
    p.rerollOne(42) // no-op
  })

  it('swap exchanges two cells and ignores bad indices', () => {
    const p = make({ rows: 1, cols: 3 })
    const [a, b] = p.colors.value
    p.swap(0, 1)
    expect(p.colors.value.slice(0, 2)).toEqual([b, a])
    p.swap(0, 0)
    p.swap(0, 99)
    expect(p.colors.value.slice(0, 2)).toEqual([b, a])
  })

  it('lock all / unlock all and lockedCount', () => {
    const p = make({ rows: 2, cols: 2 })
    p.setAllLocked(true)
    expect(p.lockedCount.value).toBe(4)
    p.setAllLocked(false)
    expect(p.lockedCount.value).toBe(0)
  })

  it('sort reorders colors', () => {
    const p = make({ rows: 1, cols: 1 })
    p.load({ rows: 1, cols: 3, colors: ['#0000ff', '#ff0000', '#00ff00'] })
    p.sort('hue')
    expect(p.colors.value).toEqual(['#ff0000', '#00ff00', '#0000ff'])
  })

  it('load accepts cells or colors and validates', () => {
    const p = make()
    expect(p.load({ rows: 1, cols: 2, cells: [{ hex: '#FFF', locked: true }, { hex: '000' }] })).toBe(true)
    expect(p.cells.value).toEqual([
      { hex: '#ffffff', locked: true },
      { hex: '#000000', locked: false },
    ])
    expect(p.load({ rows: 1, cols: 1, colors: ['#123456'] })).toBe(true)
    expect(p.load({ rows: 2, cols: 2, colors: ['#123456'] })).toBe(false)
    expect(p.load({ rows: 1, cols: 1, colors: ['zzz'] })).toBe(false)
    expect(p.load({ rows: 1, cols: 1 })).toBe(false)
  })
})

describe('useToast', () => {
  afterEach(() => vi.useRealTimers())

  it('queues and auto-dismisses', () => {
    vi.useFakeTimers()
    const { toasts, show, dismiss } = useToast()
    const id = show('hello', { color: '#fff' })
    show('second', { duration: 5000 })
    expect(toasts.value.map((t) => t.message)).toEqual(['hello', 'second'])
    vi.advanceTimersByTime(1900)
    expect(toasts.value.map((t) => t.message)).toEqual(['second'])
    dismiss(id) // already gone: no-op
    vi.advanceTimersByTime(5000)
    expect(toasts.value).toEqual([])
  })
})

// jsdom doesn't implement execCommand; tests install/remove it on a loosely typed view.
const docWithExec = document as unknown as { execCommand?: (cmd: string) => boolean }

describe('copyText', () => {
  it('uses the async clipboard API when present', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    expect(await copyText('hi', { clipboard: { writeText } }, document)).toBe(true)
    expect(writeText).toHaveBeenCalledWith('hi')
  })

  it('falls back to execCommand when clipboard is missing or rejects', async () => {
    docWithExec.execCommand = vi.fn(() => true)
    expect(await copyText('a', {}, document)).toBe(true)
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    expect(await copyText('b', { clipboard: { writeText } }, document)).toBe(true)
    expect(docWithExec.execCommand).toHaveBeenCalledTimes(2)
    expect(document.querySelector('textarea')).toBeNull()
    delete docWithExec.execCommand
    expect(await copyText('c', {}, document)).toBe(false)
  })

  it('returns false if even the fallback throws', async () => {
    const doc = {
      body: document.body,
      createElement: () => {
        throw new Error('no DOM')
      },
    } as unknown as Document
    expect(await copyText('x', undefined, doc)).toBe(false)
  })

  it('uses globals by default', async () => {
    docWithExec.execCommand = vi.fn(() => true)
    expect(await copyText('x')).toBe(true)
    delete docWithExec.execCommand
  })
})
