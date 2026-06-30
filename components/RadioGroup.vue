<script setup lang="ts">
interface Props {
  name: string;
  options: Array<{ label: string; value: string }>;
}
defineProps<Props>();

const value = defineModel<string>();
</script>

<template>
  <div class="inline-flex items-center rounded-lg bg-slate-100 p-0.5 text-sm dark:bg-slate-800">
    <label v-for="option in options" :key="option.label" class="cursor-pointer">
      <input class="sr-only peer" :name="name" type="radio" :value="option.value" :checked="value === option.value" />
      <span
        class="rounded-md px-3 py-1.5 font-medium transition-colors duration-150 text-slate-600 hover:text-slate-900 peer-checked:bg-white peer-checked:text-slate-900 peer-checked:shadow-sm dark:text-slate-400 dark:hover:text-slate-200 dark:peer-checked:bg-slate-700 dark:peer-checked:text-slate-100"
      >
        {{ option.label }}
      </span>
    </label>
  </div>
</template>
