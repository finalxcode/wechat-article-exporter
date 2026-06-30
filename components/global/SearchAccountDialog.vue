<template>
  <USlideover v-model="isOpen" side="left" :ui="{ overlay: { background: 'bg-slate-900/40 backdrop-blur-sm' } }">
    <div
      class="flex flex-col flex-1 overflow-y-scroll rounded-lg divide-y divide-slate-100 bg-white shadow dark:divide-slate-800 dark:bg-slate-900"
    >
      <div class="sticky top-0 z-10 bg-white/90 py-4 px-2 shadow-sm backdrop-blur-md dark:bg-slate-900/90 dark:shadow-none">
        <SearchAccountForm v-model="accountQuery" @search="searchAccount" />
      </div>
      <div class="flex-1">
        <ul class="divide-y divide-slate-100 antialiased dark:divide-slate-800">
          <li
            v-for="account in accountList"
            :key="account.fakeid"
            class="flex items-center gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-slate-50 hover:cursor-pointer dark:hover:bg-slate-800/60"
            @click="selectAccount(account)"
          >
            <img
              class="size-16 shrink-0 rounded-full ring-1 ring-slate-200 dark:ring-slate-700"
              :src="account.round_head_img"
              alt=""
            />
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2">
                <p class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {{ account.nickname }}
                </p>
                <BaseTag color="primary" size="sm">{{ ACCOUNT_TYPE[account.service_type] }}</BaseTag>
              </div>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                微信号: {{ account.alias || '未设置' }}
              </p>
              <p v-if="account.signature" class="mt-1.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                {{ account.signature }}
              </p>
            </div>
          </li>
        </ul>

        <!-- Loading state -->
        <div v-if="loading" class="flex justify-center py-8">
          <UIcon name="i-lucide:loader-circle" class="size-7 animate-spin text-blue-500" />
        </div>
        <!-- No more data -->
        <p v-else-if="noMoreData" class="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
          已全部加载完毕
        </p>
        <!-- Load more -->
        <div v-else-if="accountList.length > 0" class="flex justify-center py-4">
          <UButton color="gray" variant="outline" size="sm" :loading="loading" @click="loadData">
            加载更多
          </UButton>
        </div>
      </div>
    </div>
  </USlideover>
</template>

<script setup lang="ts">
import { getAccountList } from '~/apis';
import LoginModal from '~/components/modal/Login.vue';
import { ACCOUNT_LIST_PAGE_SIZE, ACCOUNT_TYPE } from '~/config';
import type { AccountInfo } from '~/types/types';

const toast = useToast();
const modal = useModal();

const isOpen = ref(false);

function openSwitcher() {
  isOpen.value = true;
}

const accountQuery = ref('');
const accountList = reactive<AccountInfo[]>([]);
let begin = 0;

/**
 * 搜索公众号
 */
async function searchAccount() {
  begin = 0;
  accountList.length = 0;
  noMoreData.value = false;

  await loadData();
}

const loading = ref(false);
const noMoreData = ref(false);

/**
 * 加载公众号数据
 */
async function loadData() {
  loading.value = true;

  try {
    const [accounts, completed] = await getAccountList(begin, accountQuery.value);
    accountList.push(...accounts);
    begin += ACCOUNT_LIST_PAGE_SIZE;
    noMoreData.value = completed;
  } catch (e: any) {
    if (e.message === 'session expired') {
      modal.open(LoginModal);
    } else {
      console.error(e);
      toast.add({
        color: 'rose',
        title: '错误',
        description: e.message,
        icon: 'i-octicon:bell-24',
      });
    }
  } finally {
    loading.value = false;
  }
}

/**
 * 选择公众号
 * @param account
 */
function selectAccount(account: AccountInfo) {
  isOpen.value = false;
  emit('select:account', account);
}

const emit = defineEmits(['select:account']);

defineExpose({
  open: openSwitcher,
});
</script>
