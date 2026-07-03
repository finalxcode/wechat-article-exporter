<script setup lang="ts">
/**
 * Page title header that teleports into the dashboard top bar's `#title` slot.
 * Replaces the repeated `<Teleport to="#title"><h1 class="text-xl ...">` pattern.
 */
withDefaults(
  defineProps<{
    title: string;
    subtitle?: string;
  }>(),
  { subtitle: '' }
);
</script>

<template>
  <Teleport defer to="#title">
    <div class="flex items-baseline gap-2.5">
      <h1 class="text-lg leading-6 font-semibold tracking-tight text-slate-900 dark:text-slate-100">
        {{ title }}
      </h1>
      <span v-if="subtitle" class="text-xs text-slate-500 dark:text-slate-400">
        {{ subtitle }}
      </span>
    </div>
  </Teleport>
</template>
