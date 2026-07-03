<script setup lang="ts">
/**
 * Generic empty-state placeholder. Used by grid overlays and list pages
 * to replace ad-hoc "暂无数据" / "已全部加载" markup.
 */
withDefaults(
  defineProps<{
    icon?: string;
    title?: string;
    description?: string;
  }>(),
  {
    icon: 'i-lucide:inbox',
    title: '暂无数据',
    description: '',
  }
);
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-2 py-10 text-center">
    <div
      class="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
    >
      <UIcon :name="icon" class="size-6" />
    </div>
    <p class="text-sm font-medium text-slate-600 dark:text-slate-300">{{ title }}</p>
    <p v-if="description" class="max-w-xs text-xs text-slate-400 dark:text-slate-500">
      {{ description }}
    </p>
    <slot name="action" />
  </div>
</template>
