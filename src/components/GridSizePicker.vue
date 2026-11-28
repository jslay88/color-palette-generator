<script setup lang="ts">
import { computed, ref } from 'vue'
import { MAX_SIDE, MIN_SIDE } from '../lib/palette'
import Icon from './Icon.vue'
import Popover from './Popover.vue'

const props = defineProps<{ rows: number; cols: number }>()
const emit = defineEmits<{ update: [rows: number, cols: number] }>()

const AXES = ['rows', 'cols'] as const

const PRESETS: readonly (readonly [number, number])[] = [
  [3, 3],
  [4, 4],
  [5, 5],
  [2, 5],
  [3, 6],
  [8, 8],
]

const hover = ref<{ r: number; c: number } | null>(null) // 1-based
const shownR = computed(() => hover.value?.r ?? props.rows)
const shownC = computed(() => hover.value?.c ?? props.cols)

const active = (r: number, c: number) => r <= shownR.value && c <= shownC.value
const set = (r: number, c: number) => emit('update', r, c)
const bump = (dr: number, dc: number) => {
  const r = Math.min(MAX_SIDE, Math.max(MIN_SIDE, props.rows + dr))
  const c = Math.min(MAX_SIDE, Math.max(MIN_SIDE, props.cols + dc))
  set(r, c)
}
</script>

<template>
  <Popover>
    <template #trigger="{ toggle, open }">
      <button
        type="button"
        class="flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium transition hover:bg-white/10 active:scale-95"
        :class="{ 'bg-white/10': open }"
        aria-label="Grid size"
        data-testid="size-trigger"
        @click="toggle"
      >
        <Icon name="grid" :size="16" />
        <span class="tabular-nums">{{ rows }}×{{ cols }}</span>
        <Icon name="chevron" :size="14" class="opacity-60 transition-transform" :class="{ 'rotate-180': open }" />
      </button>
    </template>

    <template #default="{ close }">
      <div class="w-[17rem] p-1">
        <div class="mb-2 flex items-baseline justify-between px-1">
          <span class="text-xs font-medium tracking-wide text-white/50 uppercase">Grid size</span>
          <span class="font-mono text-sm text-white tabular-nums">{{ shownR }} × {{ shownC }}</span>
        </div>

        <div class="grid grid-cols-10 gap-1" data-testid="size-matrix" @mouseleave="hover = null">
          <template v-for="r in 10" :key="r">
            <button
              v-for="c in 10"
              :key="`${r}-${c}`"
              type="button"
              class="aspect-square rounded-[4px] transition-all duration-150"
              :class="active(r, c) ? 'scale-100 bg-white/90' : 'scale-90 bg-white/10 hover:bg-white/25'"
              :style="active(r, c) ? { transitionDelay: `${(r + c) * 6}ms` } : null"
              :aria-label="`${r} by ${c}`"
              :data-cell="`${r}x${c}`"
              @mouseenter="hover = { r, c }"
              @focus="hover = { r, c }"
              @click="set(r, c), close()"
            />
          </template>
        </div>

        <div class="mt-3 flex flex-wrap gap-1.5">
          <button
            v-for="[r, c] in PRESETS"
            :key="`${r}x${c}`"
            type="button"
            class="rounded-lg px-2.5 py-1 font-mono text-xs transition hover:bg-white/15 active:scale-95"
            :class="r === rows && c === cols ? 'bg-white text-black' : 'bg-white/5 text-white/80'"
            :data-preset="`${r}x${c}`"
            @click="set(r, c), close()"
          >
            {{ r }}×{{ c }}
          </button>
        </div>

        <div class="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 text-xs text-white/60">
          <div v-for="axis in AXES" :key="axis" class="flex items-center justify-between gap-1">
            <span class="capitalize">{{ axis }}</span>
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="grid size-6 place-items-center rounded-md bg-white/5 transition hover:bg-white/15 disabled:opacity-30"
                :disabled="props[axis] <= 1"
                :data-step="`${axis}-`"
                :aria-label="`Fewer ${axis}`"
                @click="axis === 'rows' ? bump(-1, 0) : bump(0, -1)"
              >
                <Icon name="minus" :size="12" />
              </button>
              <span class="w-5 text-center font-mono text-white tabular-nums">{{ props[axis] }}</span>
              <button
                type="button"
                class="grid size-6 place-items-center rounded-md bg-white/5 transition hover:bg-white/15 disabled:opacity-30"
                :disabled="props[axis] >= 10"
                :data-step="`${axis}+`"
                :aria-label="`More ${axis}`"
                @click="axis === 'rows' ? bump(1, 0) : bump(0, 1)"
              >
                <Icon name="plus" :size="12" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>
  </Popover>
</template>
