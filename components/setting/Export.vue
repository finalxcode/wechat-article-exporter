<template>
  <UCard class="w-full">
    <template #header>
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide:download" class="size-5 text-blue-500" />
        <h3 class="text-base font-semibold text-slate-900 dark:text-slate-100">导出选项</h3>
      </div>
      <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">配置文章的导出格式和行为</p>
    </template>

    <div class="flex flex-col gap-5">
      <!-- Directory name -->
      <div>
        <div class="flex items-center gap-2 mb-1.5">
          <label class="text-sm font-medium text-slate-700 dark:text-slate-300">导出目录名</label>
          <span class="inline-flex">
            <UPopover mode="hover" :popper="{ placement: 'right' }" size="lg">
              <UButton color="gray" variant="ghost" size="xs" icon="i-lucide:info" class="size-5" />
              <template #panel>
                <div class="p-4 max-w-lg">
                  <p class="mb-3 text-sm text-slate-500">
                    使用 <code class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs">${变量名}</code> 格式插入变量
                  </p>
                  <p class="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">支持的变量：</p>
                  <div class="grid grid-cols-2 gap-x-4 gap-y-1">
                    <div v-for="(item, idx) in variables" :key="idx" class="flex items-center gap-2 text-sm">
                      <code class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs">{{ item.name }}</code>
                      <span class="text-slate-500 dark:text-slate-400">{{ item.description }}</span>
                    </div>
                  </div>
                </div>
              </template>
            </UPopover>
          </span>
        </div>
        <UInput
          placeholder="${account}/${YYYY-MM-DD}-${title}"
          class="w-full font-mono text-sm"
          name="dirname"
          v-model="preferences.exportConfig.dirname"
        />
        <p class="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          预览: <span class="font-mono text-slate-700 dark:text-slate-300">{{ dirnamePreview }}</span>
        </p>
      </div>

      <!-- Max length -->
      <div class="flex items-center gap-3">
        <label class="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">目录名最大长度</label>
        <UInput
          v-model="preferences.exportConfig.maxlength"
          type="number"
          min="0"
          size="sm"
          class="w-24"
          placeholder="0 = 不限制"
        />
        <span class="text-xs text-slate-500">0 表示不限制</span>
      </div>

      <!-- Checkboxes -->
      <div class="flex flex-col gap-2.5">
        <UCheckbox
          v-model="preferences.exportConfig.exportExcelIncludeContent"
          label="导出 Excel 中包含文章内容"
          size="sm"
        />
        <UCheckbox
          v-model="preferences.exportConfig.exportJsonIncludeContent"
          label="导出 JSON 中包含文章内容"
          size="sm"
        />
        <UCheckbox
          v-model="preferences.exportConfig.exportJsonIncludeComments"
          label="导出 JSON 中包含留言数据"
          size="sm"
        />
        <UCheckbox
          v-model="preferences.exportConfig.exportHtmlIncludeComments"
          label="导出 HTML 中包含留言数据"
          size="sm"
        />
      </div>

      <!-- Markdown section -->
      <div class="border-t border-slate-200 dark:border-slate-700 pt-4">
        <div class="flex items-center gap-2 mb-3">
          <UIcon name="i-lucide:file-code" class="size-4.5 text-emerald-500" />
          <h4 class="text-sm font-semibold text-slate-700 dark:text-slate-300">Markdown 导出</h4>
        </div>
        <div class="flex flex-col gap-3">
          <div class="flex items-center gap-3">
            <label class="text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">图片模式</label>
            <URadioGroup
              v-model="preferences.exportConfig.markdownImageMode"
              options="[
                { label: '本地文件', value: 'local-files' },
                { label: 'Data URI 内嵌', value: 'data-uri' },
              ]"
              size="sm"
            />
          </div>
          <div class="flex items-center gap-3">
            <label class="text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">资源子目录</label>
            <UInput
              v-model="preferences.exportConfig.markdownAssetsSubdir"
              size="sm"
              class="w-32 font-mono text-sm"
              placeholder="assets"
            />
          </div>
        </div>
      </div>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import type { Preferences } from '~/types/preferences';

const preferences: Ref<Preferences> = usePreferences() as unknown as Ref<Preferences>;

const sampleData: Record<string, string> = {
  account: '人民日报',
  title: '这是一篇示例文章标题',
  aid: '100000001',
  author: '张三',
  YYYY: '2025',
  MM: '03',
  DD: '15',
  HH: '10',
  mm: '30',
};

const dirnamePreview = computed(() => {
  let result = preferences.value.exportConfig.dirname || '';
  for (const [key, value] of Object.entries(sampleData)) {
    result = result.replace(new RegExp(`\\$\\{${key}}`, 'g'), value);
  }
  const maxlength = preferences.value.exportConfig.maxlength;
  if (maxlength) {
    result = result.slice(0, maxlength);
  }
  return result || '（空）';
});

const _variables = [
  { name: 'account', description: '公众号名称' },
  { name: 'title', description: '文章标题' },
  { name: 'aid', description: '文章id' },
  { name: 'author', description: '作者' },
  { name: 'YYYY', description: '年' },
  { name: 'MM', description: '月' },
  { name: 'DD', description: '日' },
  { name: 'HH', description: '时' },
  { name: 'mm', description: '分' },
];
const variables = _variables;
</script>
