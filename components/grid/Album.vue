<script setup lang="ts">
import type { ICellRendererParams } from 'ag-grid-community';

interface Props {
  params: ICellRendererParams;
}
defineProps<Props>();
</script>

<template>
  <p class="flex flex-wrap">
    <span
      v-for="album in params.data.appmsg_album_infos"
      :key="album.id"
      class="mr-2 text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
      >#{{ album.title }}</span
    >
  </p>
</template>
