<template>
  <div class="flex flex-wrap gap-x-10 gap-y-5">
    <div
      v-for="account in accountMetrics"
      :key="account.name"
      class="surface relative w-full max-w-2xl p-5 transition-shadow duration-200 hover:shadow-md"
    >
      <h3 class="text-lg font-mono font-medium text-slate-700 dark:text-slate-300 mb-3" :title="account.name">
        节点: {{ account.domain }}
      </h3>
      <UMeter v-if="account.metric" :value="account.metric.dailyRequests" :max="100_000" color="orange">
        <template #indicator>
          <div class="flex justify-between items-center text-slate-400 dark:text-slate-500">
            <span class="text-sm">今日请求量</span>
            <p>
              <span class="text-base font-semibold font-mono text-emerald-600 dark:text-emerald-400">
                {{ Math.round((Math.min(account.metric.dailyRequests, 100_000) / 100_000) * 100) }}%
              </span>
              <span class="font-mono text-xs text-slate-400 dark:text-slate-500">
                ({{ account.metric === null ? '未知' : account.metric.dailyRequests.toLocaleString('en-US') }}/{{
                  (100_000).toLocaleString('en-US')
                }})
              </span>
            </p>
          </div>
        </template>
      </UMeter>
      <span v-else class="text-sm text-slate-400 dark:text-slate-500">状态未知</span>
      <div class="flex items-center gap-3 absolute right-5 top-5">
        <div class="size-5">
          <UIcon
            v-if="account.copied"
            name="i-lucide:check"
            class="size-5 cursor-pointer text-emerald-500 hover:text-emerald-600"
          />
          <UTooltip v-else text="复制节点地址">
            <UIcon
              name="i-lucide:copy"
              class="size-5 cursor-pointer text-slate-400 hover:text-blue-500 dark:text-slate-500"
              @click="copyAddress(account)"
            />
          </UTooltip>
        </div>
      </div>
      <div class="mt-5">
        <header class="mb-2 flex items-center justify-between">
          <h3 class="text-sm font-medium text-slate-500 dark:text-slate-400">统计信息</h3>
          <div class="size-5">
            <UIcon
              v-if="account.fetchAnalyticsLoading"
              name="i-lucide:loader-circle"
              class="size-5 animate-spin text-blue-500"
            />
            <UTooltip v-else text="节点使用信息">
              <UIcon
                name="i-lucide:activity"
                class="size-5 cursor-pointer text-slate-400 hover:text-blue-500 dark:text-slate-500"
                @click="nodeAnalytics(account)"
              />
            </UTooltip>
          </div>
        </header>

        <div
          v-for="item in account.topClientIPs"
          :key="item.clientIP"
          class="relative my-2 flex items-center justify-between overflow-hidden rounded-md px-2 py-1 text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/40"
        >
          <!-- 灰色背景条（全宽） -->
          <div class="absolute inset-0 rounded bg-slate-100 dark:bg-slate-800"></div>

          <!-- 蓝色进度条（根据 count / total 动态宽度） -->
          <div
            :style="{ width: account.total ? (item.count / account.total) * 100 + '%' : '0%' }"
            class="absolute inset-y-0 left-0 rounded-l bg-blue-500/80 dark:bg-blue-500/40"
          ></div>

          <!-- IP 和计数文字（在最上层） -->
          <p class="relative z-10 font-mono text-sm">{{ item.clientIP }}</p>
          <p class="relative z-10 font-mono text-sm">
            {{ item.count > 1000 ? (item.count / 1000).toFixed(2) + 'k' : item.count }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { request } from '#shared/utils/request';
import type { AccountMetric } from '~/types/proxy';

interface Props {
  data: AccountMetric[];
}
interface AccountMetricWithExtra extends AccountMetric {
  copied: boolean;
  fetchAnalyticsLoading: boolean;
  topClientIPs: Security[];
  total: number;
}
interface Security {
  clientIP: string;
  count: number;
}

const props = defineProps<Props>();

const accountMetrics: AccountMetricWithExtra[] = reactive(
  props.data.map((account: AccountMetric) => ({
    ...account,
    copied: false,
    fetchAnalyticsLoading: false,
    topClientIPs: [],
    total: 0,
  }))
);

watch(
  () => props.data,
  () => {
    Object.assign(
      accountMetrics,
      props.data.map((account: AccountMetric) => ({
        ...account,
        copied: false,
        fetchAnalyticsLoading: false,
        topClientIPs: [],
        total: 0,
      }))
    );
  }
);

function copyAddress(account: AccountMetricWithExtra) {
  let result: string[] = [];
  for (let i = 0; i < 16; i++) {
    result.push(`https://${('0' + i).slice(-2)}${account.domain.replace(/^\*/, '')}`);
  }
  navigator.clipboard.writeText(result.join('\n'));

  account.copied = true;
  setTimeout(() => {
    account.copied = false;
  }, 1000);
}

async function nodeAnalytics(account: AccountMetricWithExtra) {
  account.fetchAnalyticsLoading = true;
  const resp = await request('/api/web/worker/security-top-n', {
    method: 'GET',
    query: {
      name: account.name,
    },
  }).finally(() => {
    account.fetchAnalyticsLoading = false;
  });
  account.topClientIPs = resp.topClientIPs;
  account.total = resp.total;
}
</script>
