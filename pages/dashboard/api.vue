<template>
  <div class="flex flex-col h-full">
    <BasePageHeader title="API" />
    <div class="flex-1 px-6 py-4 overflow-scroll space-y-16">
      <ApiSummary />
      <ApiDocument v-for="(api, idx) in apis" :key="idx" v-bind="api" :index="idx + 1" />
      <div class="h-12" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { websiteName } from '~/config';
import { apis } from '~/config/public-apis';

useHead({
  title: `API | ${websiteName}`,
});
</script>
