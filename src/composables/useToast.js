import { ref } from 'vue'

const toasts = ref([])
let nextId = 1

/** Tiny global toast queue. */
export function useToast() {
  function show(message, { duration = 1800, color } = {}) {
    const id = nextId++
    toasts.value = [...toasts.value, { id, message, color }]
    setTimeout(() => dismiss(id), duration)
    return id
  }
  function dismiss(id) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }
  return { toasts, show, dismiss }
}

/** Copies text, falling back to a hidden textarea for older/insecure contexts. */
export async function copyText(text, nav = globalThis.navigator, doc = globalThis.document) {
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  try {
    const ta = doc.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    doc.body.appendChild(ta)
    ta.select()
    const ok = doc.execCommand?.('copy') ?? false
    ta.remove()
    return ok
  } catch {
    return false
  }
}
