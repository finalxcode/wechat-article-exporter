<template>
  <div :class="isDev ? 'debug-screens' : ''" class="flex flex-col h-screen">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>

    <UNotifications />
    <UModals />
  </div>
</template>

<script setup lang="ts">
import { AllCommunityModule, ModuleRegistry } from 'ag-grid-community';
import { isDev } from '~/config';
import { isChromeBrowser } from '~/utils';

const runtimeConfig = useRuntimeConfig();
const aggridLicense = runtimeConfig.public.aggridLicense;

if (aggridLicense) {
  const { AllEnterpriseModule, LicenseManager } = await import('ag-grid-enterprise');
  ModuleRegistry.registerModules([AllEnterpriseModule]);
  LicenseManager.setLicenseKey(aggridLicense);
} else {
  ModuleRegistry.registerModules([AllCommunityModule]);
}

if (!isChromeBrowser()) {
  alert('为了更好的用户体验，推荐使用 Chrome 浏览器。');
}
</script>
