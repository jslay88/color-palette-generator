<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(defineProps<{ align?: 'left' | 'right' }>(), { align: 'left' })

defineSlots<{
  trigger(props: { open: boolean; toggle: () => void }): unknown
  default(props: { close: () => void }): unknown
}>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)

const toggle = () => (open.value = !open.value)
const close = () => (open.value = false)

function onDocPointer(e: Event) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) close()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointer)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointer)
  document.removeEventListener('keydown', onKey)
})

const alignClass = {
  left: 'left-0 origin-top-left',
  right: 'right-0 origin-top-right',
} as const

defineExpose({ open, close, toggle })
</script>

<template>
  <div ref="root" class="relative">
    <slot name="trigger" :open="open" :toggle="toggle" />
    <Transition name="pop">
      <div
        v-if="open"
        class="glass-solid absolute top-full z-40 mt-2 rounded-2xl p-2"
        :class="alignClass[props.align]"
        role="dialog"
      >
        <slot :close="close" />
      </div>
    </Transition>
  </div>
</template>
