import { normalizeHex } from './color'
import { MAX_SIDE, MIN_SIDE } from './palette'
import type { Cell, GridState } from './types'

// URL hash format: "#<rows>x<cols>-<hex>-<hex>…", locked cells suffixed with "L".
// e.g. "#2x2-ff0000-00ff00L-0000ff-ffffff"

export function encodeState({ rows, cols, cells }: GridState): string {
  const parts = cells.map((c) => c.hex.replace('#', '') + (c.locked ? 'L' : ''))
  return `${rows}x${cols}-${parts.join('-')}`
}

export function decodeState(hash: unknown): GridState | null {
  if (typeof hash !== 'string') return null
  const [dims, ...parts] = hash.replace(/^#/, '').split('-')
  const m = /^(\d{1,2})x(\d{1,2})$/.exec(dims ?? '')
  if (!m) return null
  const rows = Number(m[1])
  const cols = Number(m[2])
  const ok = (n: number) => n >= MIN_SIDE && n <= MAX_SIDE
  if (!ok(rows) || !ok(cols) || parts.length !== rows * cols) return null

  const cells: Cell[] = []
  for (const part of parts) {
    const pm = /^([0-9a-fA-F]{6})(L?)$/.exec(part)
    if (!pm) return null
    cells.push({ hex: normalizeHex(pm[1]) as string, locked: pm[2] === 'L' })
  }
  return { rows, cols, cells }
}

export function shareUrl(state: GridState, location: Pick<Location, 'origin' | 'pathname'> = globalThis.location): string {
  const base = `${location.origin}${location.pathname}`
  return `${base}#${encodeState(state)}`
}
