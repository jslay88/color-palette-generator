import { ref } from 'vue'

export interface Toast {
  id: number
  message: string
  color?: string
}

export interface ToastOptions {
  duration?: number
  color?: string
}

const toasts = ref<Toast[]>([])
let nextId = 1

/** Tiny global toast queue. */
export function useToast() {
  function show(message: string, { duration = 1800, color }: ToastOptions = {}): number {
    const id = nextId++
    toasts.value = [...toasts.value, { id, message, color }]
    setTimeout(() => dismiss(id), duration)
    return id
  }
  function dismiss(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }
  return { toasts, show, dismiss }
}

type ClipboardNavigator = { clipboard?: Pick<Clipboard, 'writeText'> }
type CopyDocument = Pick<Document, 'createElement' | 'body'> & { execCommand?: Document['execCommand'] }

/** Copies text, falling back to a hidden textarea for older/insecure contexts. */
export async function copyText(
  text: string,
  nav: ClipboardNavigator | undefined = globalThis.navigator,
  doc: CopyDocument = globalThis.document,
): Promise<boolean> {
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
