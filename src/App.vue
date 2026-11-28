<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ExportModal from './components/ExportModal.vue'
import GridSizePicker from './components/GridSizePicker.vue'
import Icon from './components/Icon.vue'
import LibraryDrawer from './components/LibraryDrawer.vue'
import ModePicker from './components/ModePicker.vue'
import PaletteGrid from './components/PaletteGrid.vue'
import Popover from './components/Popover.vue'
import ToastStack from './components/ToastStack.vue'
import { usePalette } from './composables/usePalette'
import { copyText, useToast } from './composables/useToast'
import { decodeState, encodeState, shareUrl } from './lib/share'
import { deletePalette, loadPrefs, loadSaved, savePalette, savePrefs, type SavedPalette } from './lib/storage'
import type { Hex } from './lib/types'

const prefs = loadPrefs()
const fromHash = decodeState(globalThis.location?.hash ?? '')

const p = usePalette({
  rows: fromHash?.rows ?? prefs.rows ?? 4,
  cols: fromHash?.cols ?? prefs.cols ?? 4,
  mode: prefs.mode ?? 'random',
  cells: fromHash?.cells,
})

const { show } = useToast()
const showExport = ref(false)
const showLibrary = ref(false)
const saved = ref(loadSaved())
const sparkle = ref<HTMLElement | null>(null)

// ---- Persist + share via URL hash ----
const hash = computed(() => encodeState({ rows: p.rows.value, cols: p.cols.value, cells: p.cells.value }))
const link = computed(() => (globalThis.location ? shareUrl({ rows: p.rows.value, cols: p.cols.value, cells: p.cells.value }) : ''))

watch(
  hash,
  (h) => {
    if (typeof history !== 'undefined') history.replaceState(null, '', `#${h}`)
  },
  { immediate: true },
)
watch([p.mode, p.rows, p.cols], ([mode, rows, cols]) => savePrefs({ mode, rows, cols }))

function onHashChange() {
  const s = decodeState(location.hash)
  if (s && encodeState(s) !== hash.value) p.load(s)
}

// ---- Actions ----
function generate() {
  p.generate()
  sparkle.value?.animate?.(
    [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(180deg) scale(1.25)' }, { transform: 'rotate(360deg) scale(1)' }], {
    duration: 700,
    easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  })
}

async function copyColor(hex: Hex) {
  const ok = await copyText(hex.toUpperCase())
  show(ok ? `Copied ${hex.toUpperCase()}` : 'Copy failed', { color: ok ? hex : undefined })
}

function save() {
  saved.value = savePalette({ rows: p.rows.value, cols: p.cols.value, colors: p.colors.value })
  show('Saved to your library')
}

function loadSavedPalette(item: SavedPalette) {
  if (p.load({ rows: item.rows, cols: item.cols, colors: item.colors })) {
    showLibrary.value = false
    show(`Loaded “${item.name}”`)
  }
}

function removeSaved(id: string) {
  saved.value = deletePalette(id)
}

const allLocked = computed(() => p.lockedCount.value === p.cells.value.length)

// ---- Keyboard shortcuts ----
function onKey(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  const tag = target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return
  if (e.key === 'Escape') {
    showExport.value = false
    showLibrary.value = false
    return
  }
  if (showExport.value || showLibrary.value) return

  const mod = e.metaKey || e.ctrlKey
  const k = e.key.toLowerCase()
  if (mod && k === 'z') {
    e.preventDefault()
    if (e.shiftKey) p.redo()
    else p.undo()
  } else if (mod && k === 'y') {
    e.preventDefault()
    p.redo()
  } else if (mod || e.altKey) {
    return
  } else if (e.code === 'Space' || k === ' ') {
    e.preventDefault()
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    generate()
  } else if (k === 's') {
    save()
  } else if (k === 'e') {
    showExport.value = true
  } else if (k === 'l') {
    showLibrary.value = true
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('hashchange', onHashChange)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('hashchange', onHashChange)
})

// ---- Ambient background picks a few colors from the palette ----
const blobs = computed(() => {
  const c = p.colors.value
  return [c[0], c[Math.floor(c.length / 2)], c[c.length - 1]]
})
const logoColors = computed(() => {
  const c = p.colors.value
  return Array.from({ length: 9 }, (_, i) => c[Math.floor((i * c.length) / 9)])
})

const btn =
  'grid size-10 place-items-center rounded-xl transition hover:bg-white/10 active:scale-90 disabled:pointer-events-none disabled:opacity-30'
</script>

<template>
  <div class="relative isolate flex min-h-dvh flex-col overflow-hidden" style="--chrome-h: 15.5rem">
    <!-- Ambient palette glow -->
    <div class="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div
        class="animate-float-a absolute -top-[20%] -left-[10%] size-[55vmax] rounded-full opacity-25 blur-[120px] transition-colors duration-[1500ms]"
        :style="{ backgroundColor: blobs[0] }"
      />
      <div
        class="animate-float-b absolute top-[30%] -right-[15%] size-[50vmax] rounded-full opacity-20 blur-[120px] transition-colors duration-[1500ms]"
        :style="{ backgroundColor: blobs[1] }"
      />
      <div
        class="animate-float-c absolute -bottom-[25%] left-[20%] size-[45vmax] rounded-full opacity-20 blur-[120px] transition-colors duration-[1500ms]"
        :style="{ backgroundColor: blobs[2] }"
      />
      <div
        class="absolute inset-0 opacity-[0.035]"
        style="
          background-image: radial-gradient(rgb(255 255 255) 1px, transparent 1px);
          background-size: 22px 22px;
        "
      />
    </div>

    <!-- Header -->
    <header class="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-5 sm:px-6">
      <a href="./" class="group flex items-center gap-3" @click.prevent="generate">
        <span class="grid size-9 grid-cols-3 gap-[2px] rounded-xl p-1 ring-1 ring-white/10 transition-transform duration-500 group-hover:rotate-90">
          <span
            v-for="(c, i) in logoColors"
            :key="i"
            class="rounded-[2px] transition-colors duration-700"
            :style="{ backgroundColor: c, transitionDelay: `${i * 40}ms` }"
          />
        </span>
        <span class="leading-tight">
          <span class="block text-[15px] font-semibold tracking-tight">Palette Grid</span>
          <span class="block text-xs text-white/45">No account. No limits. Just colors.</span>
        </span>
      </a>
      <button
        type="button"
        class="flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-white/80 transition hover:bg-white/10 hover:text-white active:scale-95"
        data-testid="open-library"
        @click="showLibrary = true"
      >
        <Icon name="library" :size="17" />
        <span class="hidden sm:inline">Saved</span>
        <span
          v-if="saved.length"
          class="min-w-5 rounded-full bg-white/15 px-1.5 text-center text-xs tabular-nums"
          >{{ saved.length }}</span
        >
      </button>
    </header>

    <!-- Toolbar -->
    <div class="sticky top-3 z-30 mx-auto mt-5 w-full max-w-6xl px-3 sm:px-6">
      <nav
        class="glass mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl p-1.5"
        aria-label="Palette controls"
      >
        <GridSizePicker :rows="p.rows.value" :cols="p.cols.value" @update="p.setSize" />
        <ModePicker :mode="p.mode.value" @update="p.setMode" />

        <span class="mx-1 hidden h-6 w-px bg-white/10 sm:block" />

        <button type="button" :class="btn" title="Undo (Ctrl+Z)" aria-label="Undo" data-testid="undo" :disabled="!p.canUndo.value" @click="p.undo">
          <Icon name="undo" :size="17" />
        </button>
        <button type="button" :class="btn" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" data-testid="redo" :disabled="!p.canRedo.value" @click="p.redo">
          <Icon name="redo" :size="17" />
        </button>

        <Popover align="right">
          <template #trigger="{ toggle }">
            <button type="button" :class="btn" title="Sort" aria-label="Sort colors" data-testid="sort-trigger" @click="toggle">
              <Icon name="sort" :size="17" />
            </button>
          </template>
          <template #default="{ close }">
            <div class="flex w-44 flex-col text-sm">
              <button type="button" class="rounded-lg px-3 py-2 text-left hover:bg-white/10" data-sort="hue" @click="p.sort('hue'), close()">Sort by hue</button>
              <button type="button" class="rounded-lg px-3 py-2 text-left hover:bg-white/10" data-sort="lightness" @click="p.sort('lightness'), close()">Sort by lightness</button>
              <p class="px-3 pt-1 pb-1.5 text-[11px] text-white/40">Locked colors stay put.</p>
            </div>
          </template>
        </Popover>

        <button
          type="button"
          :class="btn"
          :title="allLocked ? 'Unlock all' : 'Lock all'"
          :aria-label="allLocked ? 'Unlock all' : 'Lock all'"
          data-testid="lock-all"
          @click="p.setAllLocked(!allLocked)"
        >
          <Icon :name="allLocked ? 'lock' : 'unlock'" :size="17" />
        </button>
        <button type="button" :class="btn" title="Save (S)" aria-label="Save palette" data-testid="save" @click="save">
          <Icon name="heart" :size="17" />
        </button>
        <button type="button" :class="btn" title="Export (E)" aria-label="Export" data-testid="open-export" @click="showExport = true">
          <Icon name="download" :size="17" />
        </button>

        <button
          type="button"
          class="group relative ml-1 flex h-10 items-center gap-2 overflow-hidden rounded-xl bg-white px-4 text-sm font-semibold text-black shadow-[0_8px_30px_-8px_rgb(255_255_255/0.45)] transition hover:scale-[1.03] active:scale-95"
          data-testid="generate"
          @click="generate"
        >
          <span
            class="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,transparent_25%,rgb(0_0_0/0.08)_50%,transparent_75%)] bg-[length:200%_100%] opacity-0 transition-opacity group-hover:animate-shimmer group-hover:opacity-100"
          />
          <span ref="sparkle" class="inline-flex"><Icon name="sparkles" :size="16" /></span>
          Generate
          <span class="kbd hidden border-black/10 bg-black/5 text-black/60 md:inline">Space</span>
        </button>
      </nav>
    </div>

    <!-- Grid -->
    <main class="flex flex-1 items-center px-4 py-6 sm:px-8">
      <PaletteGrid
        :cells="p.cells.value"
        :rows="p.rows.value"
        :cols="p.cols.value"
        :generation="p.generation.value"
        @copy="copyColor"
        @toggle-lock="p.toggleLock"
        @edit="p.setColor"
        @reroll="p.rerollOne"
        @swap="p.swap"
      />
    </main>

    <footer class="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 pb-6 text-xs text-white/40">
      <span class="[@media(hover:none)]:hidden"><span class="kbd">Space</span> generate</span>
      <span class="hidden [@media(hover:none)]:inline">Tap a tile to copy its hex</span>
      <span class="hidden sm:inline [@media(hover:none)]:hidden">Click a tile to copy</span>
      <span class="hidden sm:inline [@media(hover:none)]:hidden">Drag tiles to swap</span>
      <span class="hidden md:inline"><span class="kbd">S</span> save · <span class="kbd">E</span> export · <span class="kbd">⌘/Ctrl Z</span> undo</span>
    </footer>

    <ExportModal
      :open="showExport"
      :colors="p.colors.value"
      :rows="p.rows.value"
      :cols="p.cols.value"
      :share-link="link"
      @close="showExport = false"
      @notify="show"
    />
    <LibraryDrawer :open="showLibrary" :items="saved" @close="showLibrary = false" @load="loadSavedPalette" @delete="removeSaved" />
    <ToastStack />
  </div>
</template>
