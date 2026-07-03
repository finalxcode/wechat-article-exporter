<script setup lang="ts">
/**
 * Single loading spinner. Replaces scattered
 * `<Loader class="animate-spin text-slate-500">` usages.
 */
withDefaults(
  defineProps<{
    size?: number;
    label?: string;
  }>(),
  {
    size: 24,
    label: '',
  }
);
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-2.5 py-8" role="status" :aria-label="label || 'loading'">
    <UIcon
      name="i-lucide:loader-circle"
      class="animate-spin text-blue-500"
      :style="{ width: `${size}px`, height: `${size}px` }"
    />
    <p v-if="label" class="text-sm text-slate-500 dark:text-slate-400">{{ label }}</p>
  </div>
</template>
