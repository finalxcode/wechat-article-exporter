<script setup lang="ts">
import type { ITooltipParams } from 'ag-grid-community';

interface Props {
  params: ITooltipParams;
}
defineProps<Props>();
</script>

<template>
  <img
    alt=""
    :src="params.value"
    class="max-w-[300px] max-h-[300px] rounded-lg object-contain shadow-md ring-1 ring-slate-200/50 dark:ring-slate-700/50"
  />
</template>
