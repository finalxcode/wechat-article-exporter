<script setup lang="ts">
import BottomPanel from '~/components/dashboard/BottomPanel.vue';
import NavMenus from '~/components/dashboard/NavMenus.vue';
import { websiteName } from '~/config';
</script>

<template>
  <aside
    class="hidden md:flex h-screen w-[248px] shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white px-3 pb-4 dark:border-slate-800/80 dark:bg-slate-900"
  >
    <!-- Header -->
    <div>
      <div class="flex h-14 items-center gap-2.5 px-2">
        <div
          class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 shadow-sm shadow-blue-500/30"
        >
          <UIcon name="i-lucide:file-text" class="size-4 text-white" />
        </div>
        <span class="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {{ websiteName }}
        </span>
      </div>

      <!-- Navigation -->
      <NavMenus />
    </div>

    <!-- Footer: Login + Storage -->
    <BottomPanel />
  </aside>
</template>
