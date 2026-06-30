<script setup lang="ts">
import { computed } from 'vue';

type TagColor = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

const props = withDefaults(
  defineProps<{
    label?: string;
    color?: TagColor;
    /** Legacy alias kept for backwards compat (green/red/rose/blue map to semantic). */
    variant?: 'solid' | 'subtle';
  }>(),
  {
    color: 'neutral',
    variant: 'subtle',
  }
);

const colorMap: Record<TagColor, { subtle: string; solid: string }> = {
  neutral: {
    subtle:
      'bg-slate-100 text-slate-700 ring-slate-600/10 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-400/10',
    solid: 'bg-slate-900 text-white ring-slate-900/20 dark:bg-slate-200 dark:text-slate-900',
  },
  primary: {
    subtle: 'bg-blue-50 text-blue-700 ring-blue-600/10 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/10',
    solid: 'bg-blue-600 text-white ring-blue-600/20',
  },
  success: {
    subtle:
      'bg-emerald-50 text-emerald-700 ring-emerald-600/10 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/10',
    solid: 'bg-emerald-600 text-white ring-emerald-600/20',
  },
  warning: {
    subtle:
      'bg-amber-50 text-amber-700 ring-amber-600/10 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/10',
    solid: 'bg-amber-500 text-white ring-amber-500/20',
  },
  danger: {
    subtle: 'bg-rose-50 text-rose-700 ring-rose-600/10 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/10',
    solid: 'bg-rose-600 text-white ring-rose-600/20',
  },
};

const classes = computed(() => colorMap[props.color][props.variant]);
</script>

<template>
  <span
    :class="[classes, 'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset']"
  >
    <slot name="default">{{ label }}</slot>
  </span>
</template>
