<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import ColorTile from './ColorTile.vue'

const props = defineProps({
  cells: { type: Array, required: true },
  rows: { type: Number, required: true },
  cols: { type: Number, required: true },
  generation: { type: Number, default: 0 },
})

const emit = defineEmits(['copy', 'toggle-lock', 'edit', 'reroll', 'swap'])

// The diagonal "wave" delay is only active right after a regenerate,
// so single edits feel instant.
const waving = ref(false)
let waveTimer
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
const delayFor = (i) => (waving.value ? ((i % props.cols) + Math.floor(i / props.cols)) * step.value : 0)

const gap = computed(() => {
  const n = Math.max(props.rows, props.cols)
  return n >= 8 ? 'clamp(0.25rem, 0.8cqi, 0.5rem)' : n >= 5 ? 'clamp(0.375rem, 1.2cqi, 0.75rem)' : 'clamp(0.5rem, 1.8cqi, 1rem)'
})

const dragFrom = ref(null)
const dragOver = ref(null)

function onDrop(from, to) {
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
