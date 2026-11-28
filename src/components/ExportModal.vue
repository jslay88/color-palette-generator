<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { copyText } from '../composables/useToast'
import {
  BACKGROUNDS,
  TEXT_FORMATS,
  canvasSize,
  downloadBlob,
  drawPalette,
  paletteFilename,
  renderPng,
  type BackgroundId,
  type RenderOptions,
  type TextFormat,
  type TextFormatId,
} from '../lib/export'
import type { Hex } from '../lib/types'
import Icon from './Icon.vue'

const props = withDefaults(
  defineProps<{ open?: boolean; colors: readonly Hex[]; rows: number; cols: number; shareLink?: string }>(),
  { open: false, shareLink: '' },
)
const emit = defineEmits<{ close: []; notify: [message: string] }>()

type NumericOpt = 'tileSize' | 'gap' | 'radius' | 'padding'

const opts = reactive({
  tileSize: 160,
  gap: 12,
  radius: 20,
  padding: 24,
  labels: true,
  background: 'dark' as BackgroundId,
})
const format = ref<TextFormatId>('hex')
const canvas = ref<HTMLCanvasElement | null>(null)

const BG_OPTIONS: readonly BackgroundId[] = ['dark', 'light', 'transparent']

const renderOpts = computed<RenderOptions>(() => ({
  colors: props.colors,
  rows: props.rows,
  cols: props.cols,
  tileSize: opts.tileSize,
  gap: opts.gap,
  radius: opts.radius,
  padding: opts.padding,
  labels: opts.labels,
  background: BACKGROUNDS[opts.background],
}))
const size = computed(() => canvasSize(renderOpts.value))
const text = computed(() => {
  const f = TEXT_FORMATS.find((x) => x.id === format.value) ?? (TEXT_FORMATS[0] as TextFormat)
  return f.fn(props.colors, props.rows, props.cols)
})

function redraw() {
  const c = canvas.value
  const ctx = c?.getContext?.('2d')
  if (!c || !ctx) return
  c.width = size.value.width
  c.height = size.value.height
  drawPalette(ctx, renderOpts.value)
}
watch(
  [renderOpts, () => props.open],
  async () => {
    if (!props.open) return
    await nextTick()
    redraw()
  },
  { deep: true, immediate: true },
)

async function download() {
  try {
    const blob = await renderPng(renderOpts.value)
    downloadBlob(blob, paletteFilename(props.rows, props.cols))
    emit('notify', 'PNG downloaded')
  } catch {
    emit('notify', 'Could not export PNG')
  }
}

const canCopyImage = typeof window !== 'undefined' && 'ClipboardItem' in window && !!navigator.clipboard?.write
async function copyImage() {
  try {
    const blob = await renderPng(renderOpts.value)
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    emit('notify', 'Image copied to clipboard')
  } catch {
    emit('notify', 'Copying images is not supported here')
  }
}

async function copy(value: string, msg: string) {
  emit('notify', (await copyText(value)) ? msg : 'Copy failed')
}

const SLIDERS: readonly { key: NumericOpt; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'tileSize', label: 'Tile size', min: 24, max: 320, step: 4, unit: 'px' },
  { key: 'gap', label: 'Gap', min: 0, max: 64, step: 1, unit: 'px' },
  { key: 'radius', label: 'Corners', min: 0, max: 80, step: 1, unit: 'px' },
  { key: 'padding', label: 'Padding', min: 0, max: 120, step: 2, unit: 'px' },
]
</script>

<template>
  <Transition name="modal">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      data-testid="export-modal"
      @click.self="emit('close')"
      @keydown.esc="emit('close')"
    >
      <div
        class="modal-panel glass flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
        role="dialog"
        aria-modal="true"
        aria-label="Export palette"
      >
        <header class="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 class="flex items-center gap-2 text-base font-semibold"><Icon name="download" :size="18" /> Export</h2>
          <button
            type="button"
            class="grid size-9 place-items-center rounded-full transition hover:rotate-90 hover:bg-white/10"
            aria-label="Close"
            data-testid="export-close"
            @click="emit('close')"
          >
            <Icon name="x" />
          </button>
        </header>

        <div class="overflow-y-auto overscroll-contain">
        <div class="grid gap-6 p-5 md:grid-cols-[1fr_17rem]">
          <!-- Preview -->
          <div class="flex min-h-56 flex-col gap-3">
            <div
              class="flex flex-1 items-center justify-center overflow-hidden rounded-2xl p-3 ring-1 ring-white/10"
              :class="opts.background === 'transparent' ? 'checker' : 'bg-white/5'"
            >
              <canvas ref="canvas" class="h-auto max-h-[min(55dvh,32rem)] max-w-full" data-testid="export-canvas" />
            </div>
            <p class="text-center font-mono text-xs text-white/40">{{ size.width }} × {{ size.height }} px</p>
          </div>

          <!-- Options -->
          <div class="flex flex-col gap-4">
            <label v-for="s in SLIDERS" :key="s.key" class="block">
              <span class="mb-1.5 flex justify-between text-xs text-white/60">
                <span>{{ s.label }}</span>
                <span class="font-mono text-white/80">{{ opts[s.key] }}{{ s.unit }}</span>
              </span>
              <input v-model.number="opts[s.key]" type="range" :min="s.min" :max="s.max" :step="s.step" class="w-full" />
            </label>

            <div>
              <span class="mb-1.5 block text-xs text-white/60">Background</span>
              <div class="grid grid-cols-3 gap-1 rounded-xl bg-white/5 p-1">
                <button
                  v-for="b in BG_OPTIONS"
                  :key="b"
                  type="button"
                  class="rounded-lg py-1.5 text-xs capitalize transition"
                  :class="opts.background === b ? 'bg-white text-black shadow' : 'text-white/70 hover:bg-white/10'"
                  :data-bg="b"
                  @click="opts.background = b"
                >
                  {{ b === 'transparent' ? 'None' : b }}
                </button>
              </div>
            </div>

            <label class="flex cursor-pointer items-center justify-between text-sm">
              <span class="text-white/80">Hex labels</span>
              <span class="relative inline-flex">
                <input v-model="opts.labels" type="checkbox" class="peer sr-only" data-testid="labels-toggle" />
                <span class="h-6 w-11 rounded-full bg-white/15 transition peer-checked:bg-emerald-400" />
                <span
                  class="absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] peer-checked:translate-x-5"
                />
              </span>
            </label>

            <div class="mt-auto grid gap-2">
              <button
                type="button"
                class="flex h-11 items-center justify-center gap-2 rounded-xl bg-white font-semibold text-black transition hover:scale-[1.02] hover:shadow-[0_8px_30px_-6px_rgb(255_255_255/0.4)] active:scale-[0.98]"
                data-testid="download-png"
                @click="download"
              >
                <Icon name="download" :size="17" /> Download PNG
              </button>
              <button
                v-if="canCopyImage"
                type="button"
                class="flex h-10 items-center justify-center gap-2 rounded-xl bg-white/10 text-sm font-medium transition hover:bg-white/15 active:scale-[0.98]"
                @click="copyImage"
              >
                <Icon name="image" :size="16" /> Copy image
              </button>
            </div>
          </div>
        </div>

        <!-- Text formats -->
        <div class="border-t border-white/10 p-5">
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <div class="flex gap-1 rounded-xl bg-white/5 p-1">
              <button
                v-for="f in TEXT_FORMATS"
                :key="f.id"
                type="button"
                class="rounded-lg px-3 py-1 text-xs font-medium transition"
                :class="format === f.id ? 'bg-white text-black' : 'text-white/70 hover:bg-white/10'"
                :data-format="f.id"
                @click="format = f.id"
              >
                {{ f.label }}
              </button>
            </div>
            <div class="ml-auto flex gap-2">
              <button
                type="button"
                class="flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium transition hover:bg-white/15 active:scale-95"
                data-testid="copy-text"
                @click="copy(text, `${format.toUpperCase()} copied`)"
              >
                <Icon name="copy" :size="14" /> Copy
              </button>
              <button
                v-if="shareLink"
                type="button"
                class="flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium transition hover:bg-white/15 active:scale-95"
                data-testid="copy-link"
                @click="copy(shareLink, 'Share link copied')"
              >
                <Icon name="link" :size="14" /> Share link
              </button>
            </div>
          </div>
          <pre
            class="max-h-40 overflow-auto rounded-xl bg-black/40 p-3 font-mono text-xs leading-relaxed text-white/80 ring-1 ring-white/5"
            data-testid="export-text"
            >{{ text }}</pre
          >
        </div>
        </div>
      </div>
    </div>
  </Transition>
</template>
