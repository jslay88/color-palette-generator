// localStorage wrappers. Everything stays in the browser — no accounts.
import type { Hex, ModeId } from './types'

const SAVED_KEY = 'palette-grid:saved'
const PREFS_KEY = 'palette-grid:prefs'
export const MAX_SAVED = 200

/** The subset of Storage we use (injectable for tests). */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>

export interface SavedPalette {
  id: string
  name: string
  rows: number
  cols: number
  colors: Hex[]
  createdAt: number
}

export interface Prefs {
  mode?: ModeId
  rows?: number
  cols?: number
  [key: string]: unknown
}

const defaultStore = (): KeyValueStore | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

function readJson<T>(store: KeyValueStore | null, key: string, fallback: T): T | unknown {
  try {
    const raw = store?.getItem(key)
    return raw ? (JSON.parse(raw) as unknown) : fallback
  } catch {
    return fallback
  }
}

function writeJson(store: KeyValueStore | null, key: string, value: unknown): boolean {
  try {
    store?.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function loadSaved(store: KeyValueStore | null = defaultStore()): SavedPalette[] {
  const list = readJson(store, SAVED_KEY, [])
  return Array.isArray(list)
    ? (list.filter((p) => p && Array.isArray((p as SavedPalette).colors)) as SavedPalette[])
    : []
}

let counter = 0
const makeId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}`

export interface NewPalette {
  rows: number
  cols: number
  colors: readonly Hex[]
  name?: string
}

export function savePalette(
  { rows, cols, colors, name }: NewPalette,
  store: KeyValueStore | null = defaultStore(),
): SavedPalette[] {
  const list = loadSaved(store)
  const entry: SavedPalette = {
    id: makeId(),
    name: name || `Palette ${list.length + 1}`,
    rows,
    cols,
    colors: [...colors],
    createdAt: Date.now(),
  }
  const next = [entry, ...list].slice(0, MAX_SAVED)
  writeJson(store, SAVED_KEY, next)
  return next
}

export function deletePalette(id: string, store: KeyValueStore | null = defaultStore()): SavedPalette[] {
  const next = loadSaved(store).filter((p) => p.id !== id)
  writeJson(store, SAVED_KEY, next)
  return next
}

export function loadPrefs(store: KeyValueStore | null = defaultStore()): Prefs {
  const p = readJson(store, PREFS_KEY, {})
  return p && typeof p === 'object' ? (p as Prefs) : {}
}

export function savePrefs(prefs: Prefs, store: KeyValueStore | null = defaultStore()): boolean {
  return writeJson(store, PREFS_KEY, { ...loadPrefs(store), ...prefs })
}
