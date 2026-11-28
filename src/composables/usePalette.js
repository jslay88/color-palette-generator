import { computed, ref, shallowRef } from 'vue'
import { normalizeHex } from '../lib/color.js'
import {
  MODE_IDS,
  clampSide,
  generateColors,
  regenerateCells,
  resizeCells,
  sortCells,
} from '../lib/palette.js'

const HISTORY_LIMIT = 100

/**
 * All palette state + actions, with undo/redo.
 * `rng` is injectable so tests are deterministic.
 */
export function usePalette({ rows = 4, cols = 4, mode = 'random', rng = Math.random, cells } = {}) {
  const r0 = clampSide(rows)
  const c0 = clampSide(cols)
  const m0 = MODE_IDS.includes(mode) ? mode : 'random'

  const state = shallowRef({
    rows: r0,
    cols: c0,
    cells:
      cells && cells.length === r0 * c0
        ? cells.map((c) => ({ hex: c.hex, locked: !!c.locked }))
        : generateColors({ rows: r0, cols: c0, mode: m0, rng }).map((hex) => ({ hex, locked: false })),
  })
  const currentMode = ref(m0)
  const past = shallowRef([])
  const future = shallowRef([])
  /** Bumps every time a full regenerate happens — the UI uses it to replay animations. */
  const generation = ref(0)

  const commit = (next) => {
    past.value = [...past.value, state.value].slice(-HISTORY_LIMIT)
    future.value = []
    state.value = next
  }

  const rowsRef = computed(() => state.value.rows)
  const colsRef = computed(() => state.value.cols)
  const cellsRef = computed(() => state.value.cells)
  const colors = computed(() => state.value.cells.map((c) => c.hex))
  const lockedCount = computed(() => state.value.cells.filter((c) => c.locked).length)

  function generate() {
    const { rows, cols, cells } = state.value
    commit({ rows, cols, cells: regenerateCells(cells, { rows, cols, mode: currentMode.value, rng }) })
    generation.value++
  }

  function setMode(m) {
    if (!MODE_IDS.includes(m)) return
    currentMode.value = m
  }

  function setSize(rows, cols) {
    const to = { rows: clampSide(rows), cols: clampSide(cols) }
    const { rows: fr, cols: fc, cells } = state.value
    if (to.rows === fr && to.cols === fc) return
    // Gradient depends on grid position, so it needs a full regenerate on resize.
    if (currentMode.value === 'gradient') {
      const resized = resizeCells(cells, { rows: fr, cols: fc }, to, { mode: currentMode.value, rng })
      commit({ ...to, cells: regenerateCells(resized, { ...to, mode: currentMode.value, rng }) })
    } else {
      commit({ ...to, cells: resizeCells(cells, { rows: fr, cols: fc }, to, { mode: currentMode.value, rng }) })
    }
  }

  const mapCell = (i, fn) => {
    const { cells } = state.value
    if (i < 0 || i >= cells.length) return
    commit({ ...state.value, cells: cells.map((c, j) => (j === i ? fn(c) : c)) })
  }

  const toggleLock = (i) => mapCell(i, (c) => ({ ...c, locked: !c.locked }))

  function setColor(i, hex) {
    const n = normalizeHex(hex)
    if (!n || state.value.cells[i]?.hex === n) return
    mapCell(i, (c) => ({ ...c, hex: n }))
  }

  function rerollOne(i) {
    const { rows, cols, cells } = state.value
    if (!cells[i]) return
    const anchors = cells.filter((c, j) => j !== i).map((c) => c.hex)
    const fresh = generateColors({ rows, cols, mode: currentMode.value, rng, anchors })
    mapCell(i, (c) => ({ ...c, hex: fresh[i] }))
  }

  function swap(i, j) {
    const cells = [...state.value.cells]
    if (i === j || !cells[i] || !cells[j]) return
    ;[cells[i], cells[j]] = [cells[j], cells[i]]
    commit({ ...state.value, cells })
  }

  function setAllLocked(locked) {
    commit({ ...state.value, cells: state.value.cells.map((c) => ({ ...c, locked })) })
  }

  function sort(by) {
    commit({ ...state.value, cells: sortCells(state.value.cells, by) })
  }

  /** Replace everything (e.g. from a share link or saved palette). */
  function load({ rows, cols, cells, colors: cols2 }) {
    const r = clampSide(rows)
    const c = clampSide(cols)
    const list = cells ?? (cols2 ?? []).map((hex) => ({ hex, locked: false }))
    if (list.length !== r * c) return false
    const clean = list.map((x) => ({ hex: normalizeHex(x.hex), locked: !!x.locked }))
    if (clean.some((x) => !x.hex)) return false
    commit({ rows: r, cols: c, cells: clean })
    return true
  }

  function undo() {
    if (!past.value.length) return
    future.value = [state.value, ...future.value]
    state.value = past.value[past.value.length - 1]
    past.value = past.value.slice(0, -1)
  }

  function redo() {
    if (!future.value.length) return
    past.value = [...past.value, state.value]
    state.value = future.value[0]
    future.value = future.value.slice(1)
  }

  return {
    rows: rowsRef,
    cols: colsRef,
    cells: cellsRef,
    colors,
    lockedCount,
    mode: currentMode,
    generation,
    canUndo: computed(() => past.value.length > 0),
    canRedo: computed(() => future.value.length > 0),
    snapshot: () => state.value,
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
