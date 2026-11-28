import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import ColorTile from '../src/components/ColorTile.vue'
import ExportModal from '../src/components/ExportModal.vue'
import GridSizePicker from '../src/components/GridSizePicker.vue'
import Icon from '../src/components/Icon.vue'
import LibraryDrawer from '../src/components/LibraryDrawer.vue'
import ModePicker from '../src/components/ModePicker.vue'
import PaletteGrid from '../src/components/PaletteGrid.vue'
import ToastStack from '../src/components/ToastStack.vue'
import { useToast } from '../src/composables/useToast'
import { mockCtx, stubCanvas, type MockCtx } from './helpers'

const stubs = {}

describe('Icon', () => {
  it('renders known icons and nothing for unknown ones', () => {
    expect(mount(Icon, { props: { name: 'lock' } }).html()).toContain('<rect')
    expect(mount(Icon, { props: { name: '???' } }).find('svg').element.innerHTML).toBe('')
  })
})

describe('ColorTile', () => {
  const mk = (props = {}) =>
    mount(ColorTile, { props: { hex: '#ff0000', index: 2, ...props }, global: { stubs }, attachTo: document.body })

  it('shows the uppercase hex and readable ink', () => {
    const w = mk({ hex: '#ffffff' })
    expect(w.find('[data-testid=hex]').text()).toBe('#FFFFFF')
    expect(w.attributes('style')).toMatch(/color: rgb\(11, 11, 16\)/)
    w.unmount()
  })

  it('emits copy / lock / reroll', async () => {
    const w = mk()
    await w.find('button[aria-label^="Copy"]').trigger('click')
    await w.find('[data-testid=lock]').trigger('click')
    await w.find('[data-testid=reroll]').trigger('click')
    expect(w.emitted('copy')![0]).toEqual(['#ff0000'])
    expect(w.emitted('toggle-lock')![0]).toEqual([2])
    expect(w.emitted('reroll')![0]).toEqual([2])
    w.unmount()
  })

  it('locked tiles show a badge and disable reroll', async () => {
    const w = mk({ locked: true })
    expect(w.find('[data-testid=lock-badge]').exists()).toBe(true)
    expect(w.find('[data-testid=reroll]').attributes('disabled')).toBeDefined()
    await w.find('[data-testid=lock-badge]').trigger('click')
    expect(w.emitted('toggle-lock')).toHaveLength(1)
    w.unmount()
  })

  it('previews on input and commits on change from the color picker', async () => {
    const w = mk()
    const input = w.find('input[type=color]')
    ;(input.element as HTMLInputElement).value = '#00ff00'
    await input.trigger('input')
    expect(w.find('[data-testid=hex]').text()).toBe('#00FF00')
    await input.trigger('change')
    expect(w.emitted('edit')![0]).toEqual(['#00ff00'])
    w.unmount()
  })

  it('opens the native picker via showPicker, falling back to click', async () => {
    const w = mk()
    const input = w.find('input[type=color]').element as unknown as { showPicker?: () => void; click: () => void }
    input.showPicker = vi.fn()
    await w.find('[data-testid=edit]').trigger('click')
    expect(input.showPicker).toHaveBeenCalled()

    input.showPicker = vi.fn(() => {
      throw new Error('not allowed')
    })
    const click = vi.spyOn(input, 'click')
    await w.find('[data-testid=edit]').trigger('click')
    expect(click).toHaveBeenCalledTimes(1)

    delete input.showPicker
    await w.find('[data-testid=edit]').trigger('click')
    expect(click).toHaveBeenCalledTimes(2)
    w.unmount()
  })

  it('animates on new generations unless locked', async () => {
    const w = mk()
    const animate = vi.fn()
    ;(w.element as HTMLElement).animate = animate
    await w.setProps({ generation: 1 })
    expect(animate).toHaveBeenCalledTimes(1)
    await w.setProps({ locked: true, generation: 2 })
    expect(animate).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('emits drag events with indices', async () => {
    const w = mk()
    const data = new Map<string, string>()
    const dataTransfer: { setData: (k: string, v: string) => void; getData: (k: string) => string | undefined; effectAllowed?: string } = {
      setData: (k, v) => void data.set(k, v),
      getData: (k) => data.get(k),
    }
    await w.trigger('dragstart', { dataTransfer })
    expect(dataTransfer.effectAllowed).toBe('move')
    await w.trigger('dragenter')
    await w.trigger('drop', { dataTransfer })
    await w.trigger('drop', { dataTransfer: { getData: () => '' } })
    await w.trigger('dragend')
    expect(w.emitted('dragstart')![0]).toEqual([2])
    expect(w.emitted('dragenter')![0]).toEqual([2])
    expect(w.emitted('drop')![0]).toEqual([2, 2])
    expect(w.emitted('drop')![1]).toEqual([0, 2]) // Number('') === 0 is still an integer
    expect(w.emitted('dragend')).toHaveLength(1)
    w.unmount()
  })

  it('handles drag events without dataTransfer', async () => {
    const w = mk()
    await w.trigger('dragstart')
    await w.trigger('drop')
    expect(w.emitted('drop')![0]).toEqual([null, 2])
    w.unmount()
  })
})

describe('PaletteGrid', () => {
  const cells = [
    { hex: '#111111', locked: false },
    { hex: '#222222', locked: true },
    { hex: '#333333', locked: false },
    { hex: '#444444', locked: false },
  ]
  const mk = () => mount(PaletteGrid, { props: { cells, rows: 2, cols: 2 }, global: { stubs } })

  it('renders a tile per cell and forwards events', async () => {
    const w = mk()
    const tiles = w.findAllComponents(ColorTile)
    expect(tiles).toHaveLength(4)
    tiles[1].vm.$emit('copy', '#222222')
    tiles[1].vm.$emit('toggle-lock', 1)
    tiles[2].vm.$emit('edit', '#abcdef')
    tiles[3].vm.$emit('reroll', 3)
    expect(w.emitted('copy')![0]).toEqual(['#222222'])
    expect(w.emitted('toggle-lock')![0]).toEqual([1])
    expect(w.emitted('edit')![0]).toEqual([2, '#abcdef'])
    expect(w.emitted('reroll')![0]).toEqual([3])
  })

  it('applies a diagonal wave delay after a generation, then clears it', async () => {
    vi.useFakeTimers()
    const w = mk()
    expect(w.findAllComponents(ColorTile)[3].props('delay')).toBe(0)
    await w.setProps({ generation: 1 })
    await w.setProps({ generation: 2 }) // re-arms the timer
    const delays = w.findAllComponents(ColorTile).map((t) => t.props('delay'))
    expect(delays[0]).toBe(0)
    expect(delays[3]).toBeGreaterThan(delays[1]!)
    vi.advanceTimersByTime(1300)
    await nextTick()
    expect(w.findAllComponents(ColorTile)[3].props('delay')).toBe(0)
    w.unmount()
    vi.useRealTimers()
  })

  it('uses tighter gaps for bigger grids', () => {
    const big = mount(PaletteGrid, {
      props: { cells: Array.from({ length: 64 }, () => ({ hex: '#000000', locked: false })), rows: 8, cols: 8 },
    })
    expect(big.find('[data-testid=grid]').attributes('style')).toContain('0.25rem')
    const mid = mount(PaletteGrid, {
      props: { cells: Array.from({ length: 25 }, () => ({ hex: '#000000', locked: false })), rows: 5, cols: 5 },
    })
    expect(mid.find('[data-testid=grid]').attributes('style')).toContain('0.375rem')
  })

  it('swaps on drag & drop and tracks drag state', async () => {
    const w = mk()
    const tiles = w.findAllComponents(ColorTile)
    tiles[0].vm.$emit('dragstart', 0)
    tiles[2].vm.$emit('dragenter', 2)
    await nextTick()
    expect(w.findAllComponents(ColorTile)[0].props('dragging')).toBe(true)
    expect(w.findAllComponents(ColorTile)[2].props('dragOver')).toBe(true)
    tiles[2].vm.$emit('drop', null, 2) // falls back to tracked dragFrom
    expect(w.emitted('swap')![0]).toEqual([0, 2])
    tiles[1].vm.$emit('drop', 1, 1) // same tile: ignored
    tiles[1].vm.$emit('dragstart', 1)
    tiles[1].vm.$emit('dragend')
    await nextTick()
    expect(w.findAllComponents(ColorTile)[1].props('dragging')).toBe(false)
    expect(w.emitted('swap')).toHaveLength(1)
  })
})

describe('GridSizePicker', () => {
  const mk = () => mount(GridSizePicker, { props: { rows: 4, cols: 4 }, global: { stubs }, attachTo: document.body })

  it('opens, previews on hover, and picks from the matrix', async () => {
    const w = mk()
    expect(w.find('[data-testid=size-matrix]').exists()).toBe(false)
    await w.find('[data-testid=size-trigger]').trigger('click')
    await w.find('[data-cell="2x7"]').trigger('mouseenter')
    expect(w.text()).toContain('2 × 7')
    await w.find('[data-testid=size-matrix]').trigger('mouseleave')
    expect(w.text()).toContain('4 × 4')
    await w.find('[data-cell="3x5"]').trigger('focus')
    await w.find('[data-cell="3x5"]').trigger('click')
    expect(w.emitted('update')![0]).toEqual([3, 5])
    expect(w.find('[data-testid=size-matrix]').exists()).toBe(false)
    w.unmount()
  })

  it('supports presets and steppers', async () => {
    const w = mk()
    await w.find('[data-testid=size-trigger]').trigger('click')
    await w.find('[data-step="rows+"]').trigger('click')
    await w.find('[data-step="cols-"]').trigger('click')
    await w.find('[data-step="rows-"]').trigger('click')
    await w.find('[data-step="cols+"]').trigger('click')
    expect(w.emitted('update')).toEqual([
      [5, 4],
      [4, 3],
      [3, 4],
      [4, 5],
    ])
    await w.find('[data-preset="2x5"]').trigger('click')
    expect(w.emitted('update')![4]).toEqual([2, 5])
    w.unmount()
  })

  it('closes on outside click and Escape', async () => {
    const w = mk()
    await w.find('[data-testid=size-trigger]').trigger('click')
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(w.find('[data-testid=size-matrix]').exists()).toBe(false)
    await w.find('[data-testid=size-trigger]').trigger('click')
    w.find('[data-testid=size-matrix]').element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    await nextTick()
    expect(w.find('[data-testid=size-matrix]').exists()).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(w.find('[data-testid=size-matrix]').exists()).toBe(false)
    w.unmount()
  })
})

describe('ModePicker', () => {
  it('lists modes and emits the selection', async () => {
    const w = mount(ModePicker, { props: { mode: 'pastel' }, global: { stubs }, attachTo: document.body })
    expect(w.find('[data-testid=mode-trigger]').text()).toContain('Pastel')
    await w.find('[data-testid=mode-trigger]').trigger('click')
    expect(w.findAll('[data-mode]')).toHaveLength(10)
    expect(w.find('[data-mode=pastel]').attributes('aria-selected')).toBe('true')
    await w.find('[data-mode=gradient]').trigger('click')
    expect(w.emitted('update')![0]).toEqual(['gradient'])
    w.unmount()
  })

  it('falls back to the first mode label for unknown ids', () => {
    const w = mount(ModePicker, { props: { mode: 'zzz' } })
    expect(w.text()).toContain('Random')
  })
})

describe('LibraryDrawer', () => {
  const items = [{ id: 'a', name: 'One', rows: 1, cols: 2, colors: ['#000000', '#ffffff'], createdAt: 0 }]

  it('shows an empty state', () => {
    const w = mount(LibraryDrawer, { props: { open: true, items: [] }, global: { stubs } })
    expect(w.text()).toContain('Nothing saved yet')
  })

  it('renders items and emits load / delete / close', async () => {
    const w = mount(LibraryDrawer, { props: { open: true, items }, global: { stubs } })
    expect(w.findAll('[data-testid=saved-item]')).toHaveLength(1)
    await w.find('[data-testid=saved-load]').trigger('click')
    await w.find('[data-testid=saved-delete]').trigger('click')
    await w.find('[data-testid=library-close]').trigger('click')
    await w.find('[data-testid=library]').trigger('click')
    expect(w.emitted('load')![0][0].id).toBe('a')
    expect(w.emitted('delete')![0]).toEqual(['a'])
    expect(w.emitted('close')).toHaveLength(2)
  })

  it('renders nothing when closed', () => {
    const w = mount(LibraryDrawer, { props: { open: false, items }, global: { stubs } })
    expect(w.find('[data-testid=library]').exists()).toBe(false)
  })
})

describe('ToastStack', () => {
  it('renders queued toasts with optional swatch', async () => {
    const { show, toasts } = useToast()
    toasts.value = []
    const w = mount(ToastStack, { global: { stubs } })
    show('Copied', { color: '#ff0000' })
    show('Plain')
    await nextTick()
    const els = w.findAll('[data-testid=toast]')
    expect(els.map((e) => e.text())).toEqual(['Copied', 'Plain'])
    expect(els[0].find('span').attributes('style')).toContain('background')
    toasts.value = []
  })
})

describe('ExportModal', () => {
  let ctx: MockCtx
  const blobOk: HTMLCanvasElement['toBlob'] = (cb) => cb(new Blob(['png'], { type: 'image/png' }))
  beforeEach(() => {
    ctx = stubCanvas(mockCtx())
    HTMLCanvasElement.prototype.toBlob = vi.fn(blobOk)
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  const props = { open: true, colors: ['#ff0000', '#00ff00'], rows: 1, cols: 2, shareLink: 'https://x/#1x2' }
  const mk = (p = {}) => mount(ExportModal, { props: { ...props, ...p }, global: { stubs }, attachTo: document.body })

  it('draws a preview and shows dimensions', async () => {
    const w = mk()
    await nextTick()
    await nextTick()
    expect(ctx.calls.filter((c) => c[0] === 'roundRect')).toHaveLength(2)
    expect(w.text()).toContain('380 × 208 px')
    w.unmount()
  })

  it('switches text formats and copies', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const w = mk()
    expect(w.find('[data-testid=export-text]').text()).toBe('#ff0000\n#00ff00')
    await w.find('[data-format=css]').trigger('click')
    expect(w.find('[data-testid=export-text]').text()).toContain('--color-1')
    await w.find('[data-testid=copy-text]').trigger('click')
    await w.find('[data-testid=copy-link]').trigger('click')
    await vi.waitFor(() => expect(w.emitted('notify')).toHaveLength(2))
    expect(w.emitted('notify')![0]).toEqual(['CSS copied'])
    expect(w.emitted('notify')![1]).toEqual(['Share link copied'])
    expect(writeText).toHaveBeenCalledWith('https://x/#1x2')
    w.unmount()
  })

  it('reports failed copies', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    const w = mk()
    await w.find('[data-testid=copy-text]').trigger('click')
    await vi.waitFor(() => expect(w.emitted('notify')?.[0]).toEqual(['Copy failed']))
    w.unmount()
  })

  it('changes options and redraws', async () => {
    const w = mk()
    await w.find('[data-bg=transparent]').trigger('click')
    await w.find('[data-testid=labels-toggle]').setValue(false)
    await w.find('input[type=range]').setValue(40)
    await nextTick()
    await nextTick()
    expect(w.text()).toContain('40px')
    expect(w.find('.checker').exists()).toBe(true)
    w.unmount()
  })

  it('downloads a PNG and reports errors', async () => {
    const w = mk()
    await w.find('[data-testid=download-png]').trigger('click')
    await vi.waitFor(() => expect(w.emitted('notify')?.[0]).toEqual(['PNG downloaded']))
    HTMLCanvasElement.prototype.toBlob = vi.fn<HTMLCanvasElement['toBlob']>((cb) => cb(null))
    await w.find('[data-testid=download-png]').trigger('click')
    await vi.waitFor(() => expect(w.emitted('notify')?.[1]).toEqual(['Could not export PNG']))
    w.unmount()
  })

  it('emits close from the button and backdrop; hides share link when absent', async () => {
    const w = mk({ shareLink: '' })
    expect(w.find('[data-testid=copy-link]').exists()).toBe(false)
    await w.find('[data-testid=export-close]').trigger('click')
    await w.find('[data-testid=export-modal]').trigger('click')
    expect(w.emitted('close')).toHaveLength(2)
    w.unmount()
  })

  it('does not draw when closed or without a 2D context', async () => {
    const w = mk({ open: false })
    await nextTick()
    expect(ctx.calls).toHaveLength(0)
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as HTMLCanvasElement['getContext']
    await w.setProps({ open: true })
    await nextTick()
    await nextTick()
    expect(ctx.calls).toHaveLength(0)
    w.unmount()
  })
})
