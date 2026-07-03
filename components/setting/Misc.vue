<template>
  <UCard class="w-full">
    <template #header>
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide:sliders" class="size-5 text-blue-500" />
        <h3 class="text-base font-semibold text-slate-900 dark:text-slate-100">其他</h3>
      </div>
      <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">通用设置和同步配置</p>
    </template>

    <div class="flex flex-col gap-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:gap-6">
        <div class="flex flex-col gap-3 flex-1">
          <div class="flex items-center gap-2">
            <UCheckbox v-model="preferences.hideDeleted" name="hideDeleted" label="隐藏已删除文章" />
            <HelpTooltip text="是否在文章下载表格中显示已删除的文章。若勾选，则过滤掉已删除的文章。" />
          </div>

          <div class="flex items-center gap-2">
            <UCheckbox v-model="preferences.downloadConfig.forceDownloadContent" name="forceDownloadContent" label="强制下载文章内容" />
            <HelpTooltip text="忽略已缓存内容，强制重新下载最新文章内容。" />
          </div>

          <div class="flex items-center gap-2">
            <UCheckbox
              v-model="preferences.downloadConfig.metadataOverrideContent"
              name="metadataOverrideContent"
              label="抓取阅读量时覆盖文章内容"
            />
            <HelpTooltip text="抓取阅读量时同时下载文章内容并保存到缓存（会占用存储空间）。" />
          </div>
        </div>

        <div class="flex flex-col gap-3 flex-1">
          <div class="flex items-center gap-2">
            <span class="text-sm text-slate-700 dark:text-slate-300">公众号同步频率</span>
            <HelpTooltip text="每次抓取间隔秒数。值越小同步越快，但容易被封号。推荐不小于 3 秒。" />
          </div>
          <div class="flex items-center gap-2">
            <UInput
              type="number"
              v-model="preferences.accountSyncSeconds"
              size="sm"
              class="w-24 font-mono"
            />
            <span class="text-xs text-slate-500">秒</span>
          </div>
        </div>
      </div>

      <div class="surface-muted p-4">
        <div class="flex items-center justify-between mb-3">
          <span class="text-sm font-medium text-slate-700 dark:text-slate-300">
            同步时间范围
            <span class="ml-1 text-xs text-slate-500 font-normal">(从当前时间往前同步)</span>
          </span>
          <span class="text-xs font-medium text-blue-600 dark:text-blue-400">实际范围: {{ getActualDateRange() }}</span>
        </div>

        <div class="flex gap-3 items-center">
          <USelectMenu
            v-model="preferences.syncDateRange"
            :options="DURATION_OPTIONS"
            value-attribute="value"
            option-attribute="label"
            size="sm"
            class="w-48"
          />
          <UPopover v-if="preferences.syncDateRange === 'point'" :popper="{ placement: 'bottom-start' }">
            <UButton color="gray" variant="outline" size="sm" icon="i-lucide:calendar" :label="formatDate()" />
            <template #panel="{ close }">
              <BaseDatePicker v-model="preferences.syncDatePoint" is-required @close="close" />
            </template>
          </UPopover>
        </div>
      </div>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import dayjs from 'dayjs';
import type { Preferences } from '~/types/preferences';

const { getActualDateRange, getSelectOptions } = useSyncDeadline();

const preferences: Ref<Preferences> = usePreferences() as unknown as Ref<Preferences>;

const DURATION_OPTIONS = getSelectOptions();

function formatDate() {
  return dayjs.unix(preferences.value.syncDatePoint).format('YYYY-MM-DD');
}
</script>
