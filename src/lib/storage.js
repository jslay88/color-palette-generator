// localStorage wrappers. Everything stays in the browser — no accounts.

const SAVED_KEY = 'palette-grid:saved'
const PREFS_KEY = 'palette-grid:prefs'
export const MAX_SAVED = 200

const defaultStore = () => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

function readJson(store, key, fallback) {
  try {
    const raw = store?.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJson(store, key, value) {
  try {
    store?.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function loadSaved(store = defaultStore()) {
  const list = readJson(store, SAVED_KEY, [])
  return Array.isArray(list) ? list.filter((p) => p && Array.isArray(p.colors)) : []
}

let counter = 0
const makeId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}`

export function savePalette({ rows, cols, colors, name }, store = defaultStore()) {
  const list = loadSaved(store)
  const entry = {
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

export function deletePalette(id, store = defaultStore()) {
  const next = loadSaved(store).filter((p) => p.id !== id)
  writeJson(store, SAVED_KEY, next)
  return next
}

export function loadPrefs(store = defaultStore()) {
  const p = readJson(store, PREFS_KEY, {})
  return p && typeof p === 'object' ? p : {}
}

export function savePrefs(prefs, store = defaultStore()) {
  return writeJson(store, PREFS_KEY, { ...loadPrefs(store), ...prefs })
}
