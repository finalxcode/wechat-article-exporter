<script setup lang="ts">
import { formatDistance } from 'date-fns';
import { request } from '#shared/utils/request';
import LoginModal from '~/components/modal/Login.vue';
import StorageUsage from '~/components/StorageUsage.vue';
import { IMAGE_PROXY } from '~/config';
import type { LogoutResponse } from '~/types/types';

const loginAccount = useLoginAccount();
const modal = useModal();
const { validateAuthKey } = useAuthKeyCheck();

const now = ref(new Date());
const distance = computed(() => {
  return (
    loginAccount.value &&
    formatDistance(new Date(loginAccount.value.expires), now.value, {
      includeSeconds: true,
      locale: {
        formatDistance: function (token, count, options) {
          if (now.value >= new Date(loginAccount.value.expires)) {
            window.clearInterval(timer);
            setTimeout(() => {
              loginAccount.value = null;
            }, 0);
            return '已过期';
          }

          switch (token) {
            case 'aboutXHours':
              return '大约' + count + '个小时';
            case 'aboutXMonths':
              return '大约' + count + '个月';
            case 'aboutXWeeks':
              return '大约' + count + '周';
            case 'aboutXYears':
              return '大约' + count + '年';
            case 'lessThanXMinutes':
              return '小于' + count + '分钟';
            case 'almostXYears':
              return '接近' + count + '年';
            case 'halfAMinute':
              return '半分钟';
            case 'lessThanXSeconds':
              return '小于' + count + '秒';
            case 'overXYears':
              return '超过' + count + '年';
            case 'xDays':
              return count + '天';
            case 'xHours':
              return count + '个小时';
            case 'xMinutes':
              return count + '分钟';
            case 'xMonths':
              return count + '个月';
            case 'xSeconds':
              return count + '秒';
            case 'xWeeks':
              return count + '周';
            case 'xYears':
              return count + '年';
            default:
              return 'unknown';
          }
        },
      },
    })
  );
});
const warning = computed(() => {
  const value = distance.value;
  return value === '已过期' || value.includes('分钟') || value.includes('秒');
});

function login() {
  modal.open(LoginModal);
}

const logoutBtnLoading = ref(false);

async function logout() {
  logoutBtnLoading.value = true;
  const { statusCode, statusText } = await request<LogoutResponse>('/api/web/mp/logout');
  if (statusCode !== 200) {
    alert(statusText);
  }
  loginAccount.value = null;
  logoutBtnLoading.value = false;
}

let timer: number;
onMounted(() => {
  if (loginAccount.value) {
    void validateAuthKey();
  }
  timer = window.setInterval(() => {
    now.value = new Date();
  }, 1000);
});
onUnmounted(() => {
  window.clearInterval(timer);
});
</script>

<template>
  <footer class="border-t border-slate-200/80 pt-4 mt-2 dark:border-slate-800/80">
    <div v-if="loginAccount" class="space-y-3">
      <!-- Avatar + Name -->
      <div class="flex items-center gap-3">
        <div
          v-if="loginAccount.avatar"
          class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 ring-2 ring-blue-500/15 dark:bg-slate-800 dark:ring-blue-400/15"
        >
          <img :src="IMAGE_PROXY + loginAccount.avatar" alt="" class="size-full object-cover" />
        </div>
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
            {{ loginAccount.nickname || '公众号' }}
          </span>
          <span class="text-xs text-slate-500 dark:text-slate-400">
            剩余 {{ distance }}
          </span>
        </div>
        <UButton
          icon="i-lucide:log-out"
          color="rose"
          variant="ghost"
          size="xs"
          :loading="logoutBtnLoading"
          class="-mr-1"
          @click="logout"
        />
      </div>

      <!-- Expiry status pill -->
      <div
        :class="[
          'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
          warning
            ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400'
            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400',
        ]"
      >
        <UIcon
          :name="warning ? 'i-lucide:alert-triangle' : 'i-lucide:shield-check'"
          class="size-3.5 shrink-0"
        />
        <span>{{ warning ? '登录即将过期' : '登录状态正常' }}</span>
      </div>
    </div>
    <div v-else class="flex flex-col gap-2.5">
      <UButton
        block
        color="blue"
        icon="i-lucide:qr-code"
        size="md"
        class="shadow-sm shadow-blue-500/20 transition-transform active:scale-[0.99]"
        @click="login"
      >
        登录公众号
      </UButton>
      <StorageUsage />
    </div>
  </footer>
</template>
