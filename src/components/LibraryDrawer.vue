<script setup lang="ts">
import Icon from './Icon.vue'

import type { SavedPalette } from '../lib/storage'

withDefaults(defineProps<{ open?: boolean; items: readonly SavedPalette[] }>(), { open: false })
const emit = defineEmits<{ close: []; load: [item: SavedPalette]; delete: [id: string] }>()

const fmtDate = (ts: number) =>
  new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
</script>

<template>
  <Transition name="drawer">
    <div v-if="open" class="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" data-testid="library" @click.self="emit('close')">
      <aside
        class="drawer-panel glass absolute top-0 right-0 flex h-full w-full max-w-sm flex-col rounded-l-3xl"
        aria-label="Saved palettes"
      >
        <header class="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 class="flex items-center gap-2 text-base font-semibold">
            <Icon name="library" :size="18" /> Saved
            <span class="rounded-full bg-white/10 px-2 py-0.5 text-xs font-normal text-white/60">{{ items.length }}</span>
          </h2>
          <button
            type="button"
            class="grid size-9 place-items-center rounded-full transition hover:rotate-90 hover:bg-white/10"
            aria-label="Close"
            data-testid="library-close"
            @click="emit('close')"
          >
            <Icon name="x" />
          </button>
        </header>

        <div class="relative flex-1 overflow-y-auto p-4">
          <div v-if="!items.length" class="flex h-full flex-col items-center justify-center gap-3 text-center text-white/50">
            <div class="grid size-14 place-items-center rounded-2xl bg-white/5"><Icon name="heart" :size="24" /></div>
            <p class="text-sm">Nothing saved yet.</p>
            <p class="max-w-56 text-xs text-white/35">
              Hit <span class="kbd">S</span> or the heart to keep a palette. It's stored in this browser only — no account needed.
            </p>
          </div>

          <TransitionGroup v-else tag="ul" name="list" class="flex flex-col gap-3">
            <li
              v-for="p in items"
              :key="p.id"
              class="group rounded-2xl bg-white/5 p-3 ring-1 ring-white/5 transition hover:bg-white/10 hover:ring-white/15"
              data-testid="saved-item"
            >
              <button type="button" class="block w-full text-left" @click="emit('load', p)">
                <div
                  class="grid overflow-hidden rounded-xl transition-transform duration-500 group-hover:scale-[1.02]"
                  :style="{ gridTemplateColumns: `repeat(${p.cols}, minmax(0, 1fr))`, aspectRatio: `${p.cols * 2} / ${p.rows}` }"
                >
                  <span v-for="(c, i) in p.colors" :key="i" :style="{ background: c }" />
                </div>
              </button>
              <div class="mt-2.5 flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium">{{ p.name }}</p>
                  <p class="text-xs text-white/40">{{ p.rows }}×{{ p.cols }} · {{ fmtDate(p.createdAt) }}</p>
                </div>
                <div class="flex shrink-0 gap-1 opacity-70 transition group-hover:opacity-100">
                  <button
                    type="button"
                    class="h-8 rounded-lg bg-white/10 px-3 text-xs font-medium transition hover:bg-white hover:text-black"
                    data-testid="saved-load"
                    @click="emit('load', p)"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    class="grid size-8 place-items-center rounded-lg transition hover:bg-rose-500/20 hover:text-rose-300"
                    aria-label="Delete"
                    data-testid="saved-delete"
                    @click="emit('delete', p.id)"
                  >
                    <Icon name="trash" :size="15" />
                  </button>
                </div>
              </div>
            </li>
          </TransitionGroup>
        </div>
      </aside>
    </div>
  </Transition>
</template>
