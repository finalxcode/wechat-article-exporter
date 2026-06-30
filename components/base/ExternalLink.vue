<script setup lang="ts">
interface Props {
  href: string;
  text?: string;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'solid' | 'outline' | 'ghost';
  color?: 'blue' | 'gray';
}

const props = withDefaults(defineProps<Props>(), {
  text: '',
  size: 'sm',
  variant: 'solid',
  color: 'blue',
});

const sizeClass = computed(() => {
  switch (props.size) {
    case 'xs':
      return 'text-xs gap-1 px-2 py-1';
    case 'md':
      return 'text-sm gap-1.5 px-3 py-1.5';
    default:
      return 'text-sm gap-1 px-2.5 py-1';
  }
});
</script>

<template>
  <a
    v-if="text"
    :href="href"
    target="_blank"
    rel="noopener noreferrer"
    class="inline-flex items-center font-medium underline decoration-blue-500/30 underline-offset-2 transition-colors hover:text-blue-700 hover:decoration-blue-500 dark:text-blue-400 dark:hover:text-blue-300"
    :class="sizeClass"
  >
    {{ text }}
    <UIcon name="i-lucide:external-link" class="size-3 opacity-60" />
  </a>
  <a
    v-else
    :href="href"
    target="_blank"
    rel="noopener noreferrer"
    class="inline-flex items-center font-medium underline decoration-blue-500/30 underline-offset-2 transition-colors hover:text-blue-700 hover:decoration-blue-500 dark:text-blue-400 dark:hover:text-blue-300"
    :class="sizeClass"
  >
    <slot />
    <UIcon name="i-lucide:external-link" class="size-3 opacity-60" />
  </a>
</template>
