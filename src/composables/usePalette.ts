import { computed, ref, shallowRef } from 'vue'
import { normalizeHex } from '../lib/color'
import { clampSide, generateColors, isModeId, regenerateCells, resizeCells, sortCells } from '../lib/palette'
import type { Cell, GridState, Hex, ModeId, Rng } from '../lib/types'

const HISTORY_LIMIT = 100

export interface UsePaletteOptions {
  rows?: number
  cols?: number
  mode?: string
  rng?: Rng
  cells?: readonly Partial<Cell>[]
}

export interface LoadInput {
  rows: number
  cols: number
  cells?: readonly Partial<Cell>[]
  colors?: readonly string[]
}

/**
 * All palette state + actions, with undo/redo.
 * `rng` is injectable so tests are deterministic.
 */
export function usePalette({ rows = 4, cols = 4, mode = 'random', rng = Math.random, cells }: UsePaletteOptions = {}) {
  const r0 = clampSide(rows)
  const c0 = clampSide(cols)
  const m0: ModeId = isModeId(mode) ? mode : 'random'

  const state = shallowRef<GridState>({
    rows: r0,
    cols: c0,
    cells:
      cells && cells.length === r0 * c0
        ? cells.map((c) => ({ hex: c.hex as Hex, locked: !!c.locked }))
        : generateColors({ rows: r0, cols: c0, mode: m0, rng }).map((hex) => ({ hex, locked: false })),
  })
  const currentMode = ref<ModeId>(m0)
  const past = shallowRef<GridState[]>([])
  const future = shallowRef<GridState[]>([])
  /** Bumps every time a full regenerate happens — the UI uses it to replay animations. */
  const generation = ref(0)

  const commit = (next: GridState) => {
    past.value = [...past.value, state.value].slice(-HISTORY_LIMIT)
    future.value = []
    state.value = next
  }

  function generate() {
    const { rows, cols, cells } = state.value
    commit({ rows, cols, cells: regenerateCells(cells, { rows, cols, mode: currentMode.value, rng }) })
    generation.value++
  }

  function setMode(m: string) {
    if (!isModeId(m)) return
    currentMode.value = m
  }

  function setSize(rows: number, cols: number) {
    const to = { rows: clampSide(rows), cols: clampSide(cols) }
    const { rows: fr, cols: fc, cells } = state.value
    if (to.rows === fr && to.cols === fc) return
    const resized = resizeCells(cells, { rows: fr, cols: fc }, to, { mode: currentMode.value, rng })
    // Gradient depends on grid position, so it needs a full regenerate on resize.
    commit({
      ...to,
      cells: currentMode.value === 'gradient' ? regenerateCells(resized, { ...to, mode: currentMode.value, rng }) : resized,
    })
  }

  const mapCell = (i: number, fn: (c: Cell) => Cell) => {
    const { cells } = state.value
    if (i < 0 || i >= cells.length) return
    commit({ ...state.value, cells: cells.map((c, j) => (j === i ? fn(c) : c)) })
  }

  const toggleLock = (i: number) => mapCell(i, (c) => ({ ...c, locked: !c.locked }))

  function setColor(i: number, hex: string) {
    const n = normalizeHex(hex)
    if (!n || state.value.cells[i]?.hex === n) return
    mapCell(i, (c) => ({ ...c, hex: n }))
  }

  function rerollOne(i: number) {
    const { rows, cols, cells } = state.value
    if (!cells[i]) return
    const anchors = cells.filter((_, j) => j !== i).map((c) => c.hex)
    const fresh = generateColors({ rows, cols, mode: currentMode.value, rng, anchors })
    mapCell(i, (c) => ({ ...c, hex: fresh[i] as Hex }))
  }

  function swap(i: number, j: number) {
    const cells = [...state.value.cells]
    const a = cells[i]
    const b = cells[j]
    if (i === j || !a || !b) return
    cells[i] = b
    cells[j] = a
    commit({ ...state.value, cells })
  }

  function setAllLocked(locked: boolean) {
    commit({ ...state.value, cells: state.value.cells.map((c) => ({ ...c, locked })) })
  }

  function sort(by: string) {
    commit({ ...state.value, cells: sortCells(state.value.cells, by) })
  }

  /** Replace everything (e.g. from a share link or saved palette). */
  function load({ rows, cols, cells, colors }: LoadInput): boolean {
    const r = clampSide(rows)
    const c = clampSide(cols)
    const list: readonly Partial<Cell>[] = cells ?? (colors ?? []).map((hex) => ({ hex, locked: false }))
    if (list.length !== r * c) return false
    const clean = list.map((x) => ({ hex: normalizeHex(x.hex), locked: !!x.locked }))
    if (clean.some((x) => !x.hex)) return false
    commit({ rows: r, cols: c, cells: clean as Cell[] })
    return true
  }

  function undo() {
    const prev = past.value[past.value.length - 1]
    if (!prev) return
    future.value = [state.value, ...future.value]
    state.value = prev
    past.value = past.value.slice(0, -1)
  }

  function redo() {
    const next = future.value[0]
    if (!next) return
    past.value = [...past.value, state.value]
    state.value = next
    future.value = future.value.slice(1)
  }

  return {
    rows: computed(() => state.value.rows),
    cols: computed(() => state.value.cols),
    cells: computed(() => state.value.cells),
    colors: computed(() => state.value.cells.map((c) => c.hex)),
    lockedCount: computed(() => state.value.cells.filter((c) => c.locked).length),
    mode: currentMode,
    generation,
    canUndo: computed(() => past.value.length > 0),
    canRedo: computed(() => future.value.length > 0),
    snapshot: (): GridState => state.value,
    generate,
    setMode,
    setSize,
    toggleLock,
    setColor,
    rerollOne,
    swap,
    setAllLocked,
    sort,
    load,
    undo,
    redo,
  }
}

export type PaletteStore = ReturnType<typeof usePalette>
