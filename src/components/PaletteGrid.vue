<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { Cell } from '../lib/types'
import ColorTile from './ColorTile.vue'

const props = withDefaults(defineProps<{ cells: readonly Cell[]; rows: number; cols: number; generation?: number }>(), {
  generation: 0,
})

const emit = defineEmits<{
  copy: [hex: string]
  'toggle-lock': [index: number]
  edit: [index: number, hex: string]
  reroll: [index: number]
  swap: [from: number, to: number]
}>()

// The diagonal "wave" delay is only active right after a regenerate,
// so single edits feel instant.
const waving = ref(false)
let waveTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => props.generation,
  () => {
    waving.value = true
    clearTimeout(waveTimer)
    waveTimer = setTimeout(() => (waving.value = false), 1200)
  },
)
onBeforeUnmount(() => clearTimeout(waveTimer))

const step = computed(() => Math.max(18, 60 - (props.rows + props.cols) * 3))
const delayFor = (i: number) => (waving.value ? ((i % props.cols) + Math.floor(i / props.cols)) * step.value : 0)

const gap = computed(() => {
  const n = Math.max(props.rows, props.cols)
  return n >= 8 ? 'clamp(0.25rem, 0.8cqi, 0.5rem)' : n >= 5 ? 'clamp(0.375rem, 1.2cqi, 0.75rem)' : 'clamp(0.5rem, 1.8cqi, 1rem)'
})

const dragFrom = ref<number | null>(null)
const dragOver = ref<number | null>(null)

function onDrop(from: number | null, to: number) {
  const src = from ?? dragFrom.value
  if (src !== null && src !== to) emit('swap', src, to)
  dragFrom.value = null
  dragOver.value = null
}
function onDragEnd() {
  dragFrom.value = null
  dragOver.value = null
}
</script>

<template>
  <div
    class="@container mx-auto w-full"
    :style="{ maxWidth: `min(100%, calc((100dvh - var(--chrome-h, 15rem)) * ${cols / rows}))` }"
  >
    <TransitionGroup
      tag="div"
      name="tile"
      class="grid"
      :style="{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap }"
      data-testid="grid"
    >
      <ColorTile
        v-for="(cell, i) in cells"
        :key="i"
        :hex="cell.hex"
        :locked="cell.locked"
        :index="i"
        :delay="delayFor(i)"
        :generation="generation"
        :dragging="dragFrom === i"
        :drag-over="dragOver === i && dragFrom !== i"
        @copy="emit('copy', $event)"
        @toggle-lock="emit('toggle-lock', $event)"
        @edit="emit('edit', i, $event)"
        @reroll="emit('reroll', $event)"
        @dragstart="dragFrom = $event"
        @dragenter="dragOver = $event"
        @drop="onDrop"
        @dragend="onDragEnd"
      />
    </TransitionGroup>
  </div>
</template>
