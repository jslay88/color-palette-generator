<script setup lang="ts">
import { useToast } from '../composables/useToast'

const { toasts } = useToast()
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex flex-col items-center gap-2" aria-live="polite">
    <TransitionGroup name="toast">
      <div
        v-for="t in toasts"
        :key="t.id"
        class="glass flex items-center gap-2.5 rounded-full py-2 pr-4 pl-2.5 text-sm font-medium"
        :class="{ 'pl-4': !t.color }"
        data-testid="toast"
      >
        <span v-if="t.color" class="size-5 rounded-full ring-2 ring-white/20" :style="{ background: t.color }" />
        {{ t.message }}
      </div>
    </TransitionGroup>
  </div>
</template>
