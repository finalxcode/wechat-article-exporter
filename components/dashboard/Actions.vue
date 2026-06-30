<script setup lang="ts">
import type { ChipColor } from '#ui/types';
import CredentialsDialog, { type CredentialState } from '~/components/global/CredentialsDialog.vue';
import QQGroupModal from '~/components/modal/QQGroup.vue';
import { docsWebSite } from '~/config';
import { gotoLink } from '~/utils';

const modal = useModal();

// CredentialDialog 相关变量
const credentialsDialogOpen = ref(false);
const credentialState = ref<CredentialState>('inactive');
const credentialPendingCount = ref(0);
const credentialColor: ComputedRef<ChipColor> = computed<ChipColor>(() => {
  switch (credentialState.value) {
    case 'active':
      return 'green';
    case 'inactive':
      return 'gray';
    case 'warning':
      return 'amber';
    default:
      return 'gray';
  }
});

const credentialBadgeText = computed(() => {
  const count = credentialPendingCount.value;
  if (count <= 0) return '';
  return count > 9 ? '+' : `${count}`;
});
const isCredentialActive = computed(() => credentialState.value === 'active');
</script>

<template>
  <ul class="flex items-center gap-0.5">
    <!-- 商业版 -->
    <li>
      <UTooltip text="商业版 · 公号三刀（更稳定 · 免代理）">
        <UButton
          @click="gotoLink('https://github.com/zoro-build/wechat')"
          variant="ghost"
          color="gray"
          icon="i-lucide:crown"
          class="size-9 text-amber-500 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800"
        />
      </UTooltip>
    </li>

    <!-- QQ 群 -->
    <li>
      <UTooltip text="加入QQ群">
        <UButton
          @click="modal.open(QQGroupModal)"
          variant="ghost"
          color="gray"
          icon="i-lucide:message-circle"
          class="size-9 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
        />
      </UTooltip>
    </li>

    <!-- Credential -->
    <li>
      <CredentialsDialog
        v-model:open="credentialsDialogOpen"
        v-model:state="credentialState"
        @update:pending-count="credentialPendingCount = $event"
      />
      <UTooltip text="抓取 Credentials">
        <div class="relative">
          <UButton
            @click="credentialsDialogOpen = true"
            variant="ghost"
            color="gray"
            icon="i-lucide:dog"
            :class="[
              'size-9',
              { 'text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400': !isCredentialActive },
              { 'text-emerald-500 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-500/10': isCredentialActive },
            ]"
          />
          <span
            v-if="credentialBadgeText"
            class="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-900"
          >
            {{ credentialBadgeText }}
          </span>
        </div>
      </UTooltip>
    </li>

    <!-- 文档 -->
    <li>
      <UTooltip text="文档">
        <UButton
          @click="gotoLink(docsWebSite)"
          variant="ghost"
          color="gray"
          icon="i-lucide:book-open"
          class="size-9 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
        />
      </UTooltip>
    </li>

    <!-- GitHub -->
    <li>
      <UTooltip text="GitHub">
        <UButton
          @click="gotoLink('https://github.com/wechat-article/wechat-article-exporter')"
          variant="ghost"
          color="gray"
          icon="i-lucide:github"
          class="size-9 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        />
      </UTooltip>
    </li>
  </ul>
</template>
