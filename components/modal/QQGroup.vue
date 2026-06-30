<script setup lang="ts">
import qqGroupImg from '~/assets/qq-group-3.png';

const modal = useModal();

function onClose() {
  modal.close();
}
</script>

<template>
  <UModal prevent-close>
    <UCard>
      <template #header>
        <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100">加入 QQ 群</h2>
        <UButton square variant="ghost" color="gray" class="absolute right-3 top-3 size-7 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300" @click="onClose">
          <UIcon name="i-lucide:x" class="size-4" />
        </UButton>
      </template>

      <!-- 二维码图片展示区 -->
      <div class="flex flex-col items-center justify-center gap-4 mx-auto py-2">
        <div class="flex size-72 items-center justify-center rounded-xl bg-slate-50 p-3 ring-4 ring-slate-100 dark:bg-slate-800 dark:ring-slate-700">
          <img :src="qqGroupImg" alt="QQ群二维码" class="size-full rounded-lg object-contain" />
        </div>
        <div class="text-center">
          <p class="text-sm text-slate-600 dark:text-slate-400">群号</p>
          <p class="text-xl font-mono font-semibold tracking-wide text-slate-900 dark:text-slate-100">814249342</p>
        </div>
      </div>
    </UCard>
  </UModal>
</template>
