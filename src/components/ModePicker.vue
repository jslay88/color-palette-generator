<script setup lang="ts">
import { computed } from 'vue'
import { MODES } from '../lib/palette'
import type { Mode, ModeId } from '../lib/types'
import Icon from './Icon.vue'
import Popover from './Popover.vue'

const props = defineProps<{ mode: string }>()
const emit = defineEmits<{ update: [mode: ModeId] }>()

const current = computed(() => MODES.find((m) => m.id === props.mode) ?? (MODES[0] as Mode))

// Tiny visual hint per mode (a little gradient swatch).
const SWATCHES: Record<ModeId, string> = {
  random: 'linear-gradient(135deg,#f43f5e,#facc15,#22d3ee,#a855f7)',
  vibrant: 'linear-gradient(135deg,#ff1f5a,#ffb300,#00d26a)',
  pastel: 'linear-gradient(135deg,#fbcfe8,#c7d2fe,#bbf7d0)',
  dark: 'linear-gradient(135deg,#1e1b4b,#3b0a2a,#0f2e2a)',
  earthy: 'linear-gradient(135deg,#a16207,#78716c,#4d7c0f)',
  analogous: 'linear-gradient(135deg,#0ea5e9,#6366f1,#a855f7)',
  monochrome: 'linear-gradient(135deg,#0c2d48,#2e8bc0,#b1d4e0)',
  complementary: 'linear-gradient(135deg,#f97316 50%,#2563eb 50%)',
  triadic: 'conic-gradient(#ef4444 0 33%,#3b82f6 0 66%,#eab308 0)',
  gradient: 'linear-gradient(135deg,#ec4899,#8b5cf6,#06b6d4)',
}
</script>

<template>
  <Popover>
    <template #trigger="{ toggle, open }">
      <button
        type="button"
        class="flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium transition hover:bg-white/10 active:scale-95"
        :class="{ 'bg-white/10': open }"
        aria-label="Palette style"
        data-testid="mode-trigger"
        @click="toggle"
      >
        <span class="size-4 rounded-full ring-1 ring-white/20" :style="{ background: SWATCHES[current.id] }" />
        <span>{{ current.label }}</span>
        <Icon name="chevron" :size="14" class="opacity-60 transition-transform" :class="{ 'rotate-180': open }" />
      </button>
    </template>

    <template #default="{ close }">
      <ul class="grid w-[18rem] grid-cols-1 gap-0.5 sm:w-[22rem] sm:grid-cols-2" role="listbox">
        <li v-for="m in MODES" :key="m.id">
          <button
            type="button"
            role="option"
            :aria-selected="m.id === mode"
            class="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-white/10"
            :class="{ 'bg-white/10': m.id === mode }"
            :data-mode="m.id"
            @click="emit('update', m.id), close()"
          >
            <span
              class="size-7 shrink-0 rounded-lg ring-1 ring-white/15 transition-transform"
              :class="{ 'scale-110': m.id === mode }"
              :style="{ background: SWATCHES[m.id] }"
            />
            <span class="min-w-0">
              <span class="block text-sm font-medium">{{ m.label }}</span>
              <span class="block truncate text-xs text-white/50">{{ m.hint }}</span>
            </span>
          </button>
        </li>
      </ul>
    </template>
  </Popover>
</template>
