import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import App from '../src/App.vue'
import { useToast } from '../src/composables/useToast'
import { mockCtx, stubCanvas } from './helpers'

const stubs = {}
const press = (key: string, opts: KeyboardEventInit = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { key, ...opts }))
const hexes = (w: VueWrapper) => w.findAll('[data-testid=hex]').map((e) => e.text())

let wrapper: VueWrapper | null = null
function mountApp() {
  wrapper = mount(App, { global: { stubs }, attachTo: document.body })
  return wrapper
}

beforeEach(() => {
  localStorage.clear()
  history.replaceState(null, '', '/')
  stubCanvas(mockCtx())
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  })
  useToast().toasts.value = []
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('App', () => {
  it('renders a default 4×4 grid and writes it to the URL hash', () => {
    const w = mountApp()
    expect(w.findAll('[data-testid=tile]')).toHaveLength(16)
    expect(location.hash).toMatch(/^#4x4-/)
  })

  it('restores a palette from the URL hash', () => {
    history.replaceState(null, '', '/#1x2-ff0000L-00ff00')
    const w = mountApp()
    expect(hexes(w)).toEqual(['#FF0000', '#00FF00'])
    expect(w.findAll('[data-testid=lock-badge]')).toHaveLength(1)
  })

  it('restores grid size and mode from prefs', () => {
    localStorage.setItem('palette-grid:prefs', JSON.stringify({ rows: 2, cols: 3, mode: 'pastel' }))
    const w = mountApp()
    expect(w.findAll('[data-testid=tile]')).toHaveLength(6)
    expect(w.find('[data-testid=mode-trigger]').text()).toContain('Pastel')
  })

  it('generates via button and Space, keeping locked colors, with undo/redo', async () => {
    history.replaceState(null, '', '/#1x2-ff0000L-00ff00')
    const w = mountApp()
    const sparkle = w.find('[data-testid=generate] span.inline-flex').element
    sparkle.animate = vi.fn()
    await w.find('[data-testid=generate]').trigger('click')
    expect(sparkle.animate).toHaveBeenCalled()
    expect(hexes(w)[0]).toBe('#FF0000')
    const afterClick = hexes(w)[1]
    press(' ', { code: 'Space' })
    await nextTick()
    expect(hexes(w)[0]).toBe('#FF0000')

    press('z', { ctrlKey: true })
    await nextTick()
    expect(hexes(w)[1]).toBe(afterClick)
    press('z', { ctrlKey: true, shiftKey: true })
    press('y', { metaKey: true })
    await nextTick()
    await w.find('[data-testid=undo]').trigger('click')
    await w.find('[data-testid=redo]').trigger('click')
    expect(w.find('[data-testid=undo]').attributes('disabled')).toBeUndefined()
  })

  it('ignores shortcuts while typing or with Alt', async () => {
    const w = mountApp()
    const before = hexes(w)
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }))
    press('s', { altKey: true })
    await nextTick()
    expect(hexes(w)).toEqual(before)
    expect(localStorage.getItem('palette-grid:saved')).toBeNull()
    input.remove()
  })

  it('copies a color on tile click and shows a toast', async () => {
    history.replaceState(null, '', '/#1x1-abcdef')
    const w = mountApp()
    await w.find('[data-testid=tile] button[aria-label^="Copy"]').trigger('click')
    await flushPromises()
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('#ABCDEF')
    expect(w.find('[data-testid=toast]').text()).toContain('Copied #ABCDEF')
  })

  it('shows a failure toast when copying fails', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    history.replaceState(null, '', '/#1x1-abcdef')
    const w = mountApp()
    await w.find('[data-testid=tile] button[aria-label^="Copy"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid=toast]').text()).toContain('Copy failed')
  })

  it('locks a tile, lock-all toggles, and sort works', async () => {
    history.replaceState(null, '', '/#1x3-0000ff-ff0000-00ff00')
    const w = mountApp()
    await w.find('[data-testid=sort-trigger]').trigger('click')
    await w.find('[data-sort=hue]').trigger('click')
    expect(hexes(w)).toEqual(['#FF0000', '#00FF00', '#0000FF'])
    await w.find('[data-testid=sort-trigger]').trigger('click')
    await w.find('[data-sort=lightness]').trigger('click')

    await w.find('[data-testid=lock]').trigger('click')
    expect(w.findAll('[data-testid=lock-badge]')).toHaveLength(1)
    await w.find('[data-testid=lock-all]').trigger('click')
    expect(w.findAll('[data-testid=lock-badge]')).toHaveLength(3)
    expect(w.find('[data-testid=lock-all]').attributes('aria-label')).toBe('Unlock all')
    await w.find('[data-testid=lock-all]').trigger('click')
    expect(w.findAll('[data-testid=lock-badge]')).toHaveLength(0)
  })

  it('changes grid size and mode from the toolbar', async () => {
    const w = mountApp()
    await w.find('[data-testid=size-trigger]').trigger('click')
    await w.find('[data-preset="3x3"]').trigger('click')
    expect(w.findAll('[data-testid=tile]')).toHaveLength(9)
    await w.find('[data-testid=mode-trigger]').trigger('click')
    await w.find('[data-mode=monochrome]').trigger('click')
    await nextTick()
    expect(JSON.parse(localStorage.getItem('palette-grid:prefs') ?? '{}')).toMatchObject({ mode: 'monochrome', rows: 3, cols: 3 })
  })

  it('edits, rerolls, and swaps tiles via grid events', async () => {
    history.replaceState(null, '', '/#1x2-111111-222222')
    const w = mountApp()
    const grid = w.findComponent({ name: 'PaletteGrid' })
    grid.vm.$emit('edit', 0, '#abcdef')
    await nextTick()
    expect(hexes(w)[0]).toBe('#ABCDEF')
    grid.vm.$emit('swap', 0, 1)
    await nextTick()
    expect(hexes(w)).toEqual(['#222222', '#ABCDEF'])
    grid.vm.$emit('reroll', 0)
    await nextTick()
    expect(hexes(w)[0]).not.toBe('#222222')
  })

  it('saves (button + S), opens the library (L), loads and deletes', async () => {
    history.replaceState(null, '', '/#1x1-123456')
    const w = mountApp()
    await w.find('[data-testid=save]').trigger('click')
    press('s')
    await nextTick()
    expect(w.find('[data-testid=open-library]').text()).toContain('2')

    press('l')
    await nextTick()
    expect(w.findAll('[data-testid=saved-item]')).toHaveLength(2)
    // While a panel is open, other shortcuts are ignored.
    press('s')
    await nextTick()
    expect(w.findAll('[data-testid=saved-item]')).toHaveLength(2)

    await w.find('[data-testid=saved-delete]').trigger('click')
    expect(w.findAll('[data-testid=saved-item]')).toHaveLength(1)

    w.findComponent({ name: 'PaletteGrid' }).vm.$emit('edit', 0, '#ffffff')
    await nextTick()
    await w.find('[data-testid=saved-load]').trigger('click')
    expect(w.find('[data-testid=library]').exists()).toBe(false)
    expect(hexes(w)).toEqual(['#123456'])

    await w.find('[data-testid=open-library]').trigger('click')
    expect(w.find('[data-testid=library]').exists()).toBe(true)
    press('Escape')
    await nextTick()
    expect(w.find('[data-testid=library]').exists()).toBe(false)
  })

  it('ignores invalid saved entries on load', async () => {
    const w = mountApp()
    const drawer = w.findComponent({ name: 'LibraryDrawer' })
    w.vm.$nextTick()
    drawer.vm.$emit('load', { rows: 2, cols: 2, colors: ['#000000'], name: 'bad' })
    await nextTick()
    expect(w.findAll('[data-testid=tile]')).toHaveLength(16)
  })

  it('opens export with E or the button and closes with Escape', async () => {
    const w = mountApp()
    press('e')
    await nextTick()
    expect(w.find('[data-testid=export-modal]').exists()).toBe(true)
    w.findComponent({ name: 'ExportModal' }).vm.$emit('notify', 'hi')
    await nextTick()
    expect(w.find('[data-testid=toast]').text()).toBe('hi')
    press('Escape')
    await nextTick()
    expect(w.find('[data-testid=export-modal]').exists()).toBe(false)
    await w.find('[data-testid=open-export]').trigger('click')
    w.findComponent({ name: 'ExportModal' }).vm.$emit('close')
    await nextTick()
    expect(w.find('[data-testid=export-modal]').exists()).toBe(false)
  })

  it('loads a palette when the hash changes (pasted link)', async () => {
    const w = mountApp()
    history.replaceState(null, '', '/#1x1-fedcba')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await nextTick()
    expect(hexes(w)).toEqual(['#FEDCBA'])
    // Same or invalid hash: no-op
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    history.replaceState(null, '', '/#junk')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await nextTick()
    expect(hexes(w)).toEqual(['#FEDCBA'])
  })

  it('logo click regenerates', async () => {
    history.replaceState(null, '', '/#1x1-000000')
    const w = mountApp()
    await w.find('header a').trigger('click')
    expect(hexes(w)).not.toEqual(['#000000'])
  })
})
