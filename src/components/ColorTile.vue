<script setup>
import { computed, ref, watch } from 'vue'
import { readableTextColor } from '../lib/color.js'
import Icon from './Icon.vue'

const props = defineProps({
  hex: { type: String, required: true },
  locked: { type: Boolean, default: false },
  index: { type: Number, required: true },
  /** Delay (ms) for the color-change wave; 0 for instant single edits. */
  delay: { type: Number, default: 0 },
  generation: { type: Number, default: 0 },
  dragOver: { type: Boolean, default: false },
  dragging: { type: Boolean, default: false },
})

const emit = defineEmits(['copy', 'toggle-lock', 'edit', 'reroll', 'dragstart', 'dragenter', 'drop', 'dragend'])

const el = ref(null)
const picker = ref(null)
const preview = ref(null)

const shown = computed(() => preview.value ?? props.hex)
const ink = computed(() => readableTextColor(shown.value))
const label = computed(() => shown.value.toUpperCase())

// Replay a small "pop" each time the whole palette regenerates.
watch(
  () => props.generation,
  () => {
    if (props.locked || !el.value?.animate) return
    el.value.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(0.94)' }, { transform: 'scale(1.015)' }, { transform: 'scale(1)' }],
      { duration: 550, delay: props.delay, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
    )
  },
)

function openPicker() {
  const input = picker.value
  if (!input) return
  if (typeof input.showPicker === 'function') {
    try {
      input.showPicker()
      return
    } catch {
      /* fall back to click */
    }
  }
  input.click()
}

function onPickerInput(e) {
  preview.value = e.target.value
}
function onPickerChange(e) {
  preview.value = null
  emit('edit', e.target.value)
}

function onDragStart(e) {
  e.dataTransfer?.setData('text/plain', String(props.index))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
  emit('dragstart', props.index)
}
function onDrop(e) {
  const from = Number(e.dataTransfer?.getData('text/plain'))
  emit('drop', Number.isInteger(from) ? from : null, props.index)
}
</script>

<template>
  <div
    ref="el"
    class="group @container relative aspect-square cursor-grab overflow-hidden rounded-[clamp(0.5rem,2.2cqi,1.25rem)] shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] ring-1 ring-white/10 transition-[background-color,box-shadow,opacity,outline-color] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] outline-2 outline-offset-2 outline-transparent select-none active:cursor-grabbing"
    :class="{ 'opacity-40': dragging, 'outline-white!': dragOver }"
    :style="{ backgroundColor: shown, color: ink, transitionDelay: `${delay}ms` }"
    draggable="true"
    data-testid="tile"
    @dragstart="onDragStart"
    @dragenter.prevent="emit('dragenter', index)"
    @dragover.prevent
    @drop.prevent="onDrop"
    @dragend="emit('dragend')"
  >
    <!-- Soft sheen -->
    <div
      class="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-black/10 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
    />

    <!-- Copy surface: whole tile copies on click (works even when tiles are tiny) -->
    <button
      type="button"
      class="absolute inset-0 cursor-pointer focus-visible:outline-none"
      :aria-label="`Copy ${label}`"
      :title="`Copy ${label}`"
      @click="emit('copy', hex)"
    />

    <!-- Actions -->
    <div
      class="absolute top-[6%] right-[6%] hidden translate-y-1 gap-0.5 rounded-full bg-black/25 p-0.5 opacity-0 backdrop-blur-md transition-all duration-300 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 @min-[3.5rem]:flex @min-[10rem]:gap-1 @min-[10rem]:p-1 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100"
      style="color: #fff"
    >
      <button
        type="button"
        class="grid size-6 place-items-center rounded-full transition hover:scale-110 hover:bg-white/20 active:scale-95 @min-[10rem]:size-7"
        :aria-label="locked ? 'Unlock color' : 'Lock color'"
        :title="locked ? 'Unlock' : 'Lock'"
        data-testid="lock"
        @click.stop="emit('toggle-lock', index)"
      >
        <Icon :name="locked ? 'lock' : 'unlock'" :size="15" />
      </button>
      <button
        type="button"
        class="hidden size-6 place-items-center rounded-full transition hover:scale-110 hover:bg-white/20 active:scale-95 @min-[6rem]:grid @min-[10rem]:size-7"
        aria-label="Pick a color"
        title="Edit"
        data-testid="edit"
        @click.stop="openPicker"
      >
        <Icon name="pencil" :size="14" />
      </button>
      <button
        type="button"
        class="hidden size-6 place-items-center rounded-full transition hover:scale-110 hover:bg-white/20 active:scale-95 @min-[6rem]:grid @min-[10rem]:size-7 disabled:opacity-40"
        aria-label="Reroll this color"
        title="Reroll"
        data-testid="reroll"
        :disabled="locked"
        @click.stop="emit('reroll', index)"
      >
        <Icon name="refresh" :size="14" />
      </button>
    </div>

    <!-- Persistent lock badge (visible when locked, and on small tiles) -->
    <Transition name="pop">
      <button
        v-if="locked"
        type="button"
        class="absolute top-[6%] left-[6%] grid size-[clamp(1.1rem,18cqi,1.75rem)] place-items-center rounded-full bg-black/25 text-white backdrop-blur-md transition hover:scale-110"
        aria-label="Unlock color"
        data-testid="lock-badge"
        @click.stop="emit('toggle-lock', index)"
      >
        <Icon name="lock" :size="12" />
      </button>
    </Transition>

    <!-- Hex label -->
    <div
      class="pointer-events-none absolute right-0 bottom-[7%] left-0 hidden justify-center px-2 @min-[4.5rem]:flex"
    >
      <Transition name="hex" mode="out-in">
        <span
          :key="label"
          class="font-mono text-[clamp(0.6rem,11cqi,1rem)] font-semibold tracking-wider transition-transform duration-300 group-hover:-translate-y-0.5"
          :style="{ transitionDelay: `${delay}ms` }"
          data-testid="hex"
          >{{ label }}</span
        >
      </Transition>
    </div>

    <input
      ref="picker"
      type="color"
      class="pointer-events-none absolute bottom-0 left-1/2 size-px opacity-0"
      tabindex="-1"
      aria-hidden="true"
      :value="shown"
      @input="onPickerInput"
      @change="onPickerChange"
    />
  </div>
</template>
