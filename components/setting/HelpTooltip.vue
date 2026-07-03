<script setup lang="ts">
defineProps<{
  text: string;
}>();
</script>

<template>
  <UPopover mode="hover" :popper="{ placement: 'top' }" size="sm">
    <UButton color="gray" variant="ghost" size="xs" icon="i-lucide:help-circle" class="size-4 text-slate-400" />
    <template #panel>
      <div class="max-w-xs p-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        <slot>{{ text }}</slot>
      </div>
    </template>
  </UPopover>
</template>
