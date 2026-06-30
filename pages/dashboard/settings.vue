<template>
  <div class="h-full">
    <BasePageHeader title="设置" />

    <div class="h-full overflow-y-auto px-4 py-4 space-y-4">
      <SettingExport />
      <SettingProxy />
      <SettingMisc />
      <div class="h-12" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { websiteName } from '~/config';

useHead({
  title: `设置 | ${websiteName}`,
});
</script>
