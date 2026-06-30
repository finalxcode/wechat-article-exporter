<script setup lang="ts">
import GlobalActions from '~/components/dashboard/Actions.vue';
import SideBar from '~/components/dashboard/SideBar.vue';
</script>

<template>
  <div class="flex h-screen w-full overflow-hidden bg-slate-50 dark:bg-slate-950">
    <!-- Sidebar -->
    <SideBar />

    <!-- Main Content -->
    <div class="flex flex-1 flex-col min-w-0">
      <!-- Top bar — hairline divider + subtle glass for depth -->
      <div
        class="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/80 px-4 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/80"
      >
        <div id="title" class="flex items-center gap-2" />
        <GlobalActions />
      </div>

      <!-- Page content -->
      <div class="flex-1 overflow-hidden">
        <NuxtPage />
      </div>
    </div>
  </div>
</template>
