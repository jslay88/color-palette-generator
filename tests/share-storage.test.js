import { describe, expect, it, vi } from 'vitest'
import { decodeState, encodeState, shareUrl } from '../src/lib/share.js'
import { MAX_SAVED, deletePalette, loadPrefs, loadSaved, savePalette, savePrefs } from '../src/lib/storage.js'

const state = {
  rows: 1,
  cols: 3,
  cells: [
    { hex: '#ff0000', locked: false },
    { hex: '#00ff00', locked: true },
    { hex: '#0000ff', locked: false },
  ],
}

describe('share', () => {
  it('encodes and decodes', () => {
    const h = encodeState(state)
    expect(h).toBe('1x3-ff0000-00ff00L-0000ff')
    expect(decodeState(h)).toEqual(state)
    expect(decodeState(`#${h}`)).toEqual(state)
  })

  it('normalizes uppercase hex', () => {
    expect(decodeState('1x1-ABCDEF').cells[0].hex).toBe('#abcdef')
  })

  it.each([
    [null],
    [''],
    ['#'],
    ['garbage'],
    ['0x1-ff0000'],
    ['11x1-ff0000'],
    ['2x2-ff0000'],
    ['1x1-ff00'],
    ['1x1-gg0000'],
    ['1x1-ff0000X'],
  ])('rejects %s', (h) => expect(decodeState(h)).toBeNull())

  it('builds a share URL', () => {
    const url = shareUrl(state, { origin: 'https://x.github.io', pathname: '/repo/' })
    expect(url).toBe('https://x.github.io/repo/#1x3-ff0000-00ff00L-0000ff')
  })

  it('defaults to the global location', () => {
    expect(shareUrl(state)).toMatch(/#1x3-/)
  })
})

function memoryStore() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  }
}

describe('storage', () => {
  it('saves, lists newest first, and deletes', () => {
    const s = memoryStore()
    expect(loadSaved(s)).toEqual([])
    savePalette({ rows: 1, cols: 1, colors: ['#111111'] }, s)
    const list = savePalette({ rows: 1, cols: 2, colors: ['#222222', '#333333'], name: 'Mine' }, s)
    expect(list).toHaveLength(2)
    expect(list[0].name).toBe('Mine')
    expect(list[1].name).toBe('Palette 1')
    expect(list[0].id).not.toBe(list[1].id)
    expect(loadSaved(s)).toEqual(list)
    const after = deletePalette(list[0].id, s)
    expect(after).toHaveLength(1)
    expect(loadSaved(s)[0].colors).toEqual(['#111111'])
  })

  it('caps the library size', () => {
    const s = memoryStore()
    s.setItem(
      'palette-grid:saved',
      JSON.stringify(Array.from({ length: MAX_SAVED }, (_, i) => ({ id: String(i), colors: ['#000000'] }))),
    )
    expect(savePalette({ rows: 1, cols: 1, colors: ['#ffffff'] }, s)).toHaveLength(MAX_SAVED)
  })

  it('survives corrupt / foreign data', () => {
    const s = memoryStore()
    s.setItem('palette-grid:saved', '{not json')
    expect(loadSaved(s)).toEqual([])
    s.setItem('palette-grid:saved', JSON.stringify({ nope: true }))
    expect(loadSaved(s)).toEqual([])
    s.setItem('palette-grid:saved', JSON.stringify([null, { colors: 'x' }, { id: 'ok', colors: [] }]))
    expect(loadSaved(s)).toEqual([{ id: 'ok', colors: [] }])
    s.setItem('palette-grid:prefs', 'null')
    expect(loadPrefs(s)).toEqual({})
    s.setItem('palette-grid:prefs', '42')
    expect(loadPrefs(s)).toEqual({})
  })

  it('handles a store that throws (private mode / quota)', () => {
    const bad = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(loadSaved(bad)).toEqual([])
    expect(savePrefs({ a: 1 }, bad)).toBe(false)
    expect(loadPrefs(null)).toEqual({})
  })

  it('merges prefs', () => {
    const s = memoryStore()
    expect(savePrefs({ mode: 'pastel' }, s)).toBe(true)
    savePrefs({ rows: 3 }, s)
    expect(loadPrefs(s)).toEqual({ mode: 'pastel', rows: 3 })
  })

  it('uses localStorage by default, and copes when it is inaccessible', () => {
    localStorage.clear()
    savePrefs({ x: 1 })
    expect(loadPrefs()).toEqual({ x: 1 })
    savePalette({ rows: 1, cols: 1, colors: ['#abcdef'] })
    expect(loadSaved()).toHaveLength(1)
    expect(deletePalette(loadSaved()[0].id)).toEqual([])

    const spy = vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(loadSaved()).toEqual([])
    spy.mockRestore()
    localStorage.clear()
  })
})
