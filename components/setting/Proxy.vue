<template>
  <UCard class="w-full">
    <template #header>
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide:server" class="size-5 text-blue-500" />
        <h3 class="text-base font-semibold text-slate-900 dark:text-slate-100">代理节点</h3>
      </div>
      <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
        若此处留空，则使用
        <ExternalLink :href="docsWebSite + '/get-started/proxy.html'" text="公共代理" class="inline" />
        进行资源下载。
      </p>
    </template>

    <div class="flex flex-col gap-4">
      <div class="flex flex-col lg:flex-row gap-4">
        <textarea
          class="input-base flex-1 h-[320px] p-3 font-mono text-sm resize-y"
          v-model="textareaValue"
          spellcheck="false"
          placeholder="请填写私有部署的代理地址，一行一个"
        />
        <div class="lg:w-72 flex-shrink-0 space-y-3">
          <div class="surface-muted p-3">
            <h4 class="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">地址要求</h4>
            <ul class="text-xs text-slate-500 dark:text-slate-400 space-y-1.5 list-disc list-inside">
              <li>以 <code class="px-1.5 py-0.5 rounded bg-slate-200/60 dark:bg-slate-700/60 font-mono text-xs">http/https</code> 开头的绝对路径</li>
              <li>会自动拼接 <code class="px-1.5 py-0.5 rounded bg-slate-200/60 dark:bg-slate-700/60 font-mono text-xs">?url=</code> 等参数</li>
            </ul>
          </div>
          <div class="surface-muted p-3">
            <h4 class="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">示例</h4>
            <code class="text-xs font-mono text-blue-600 dark:text-blue-400 block">https://wproxy-01.deno.dev</code>
          </div>
          <div class="flex items-center gap-2">
            <UButton type="submit" @click="save" color="blue" size="sm" class="flex-1" :disabled="saveBtnDisabled">
              {{ saveBtnText }}
            </UButton>
            <ExternalLink :href="docsWebSite + '/get-started/private-proxy.html'" text="搭建指南" size="sm" variant="outline" color="gray" />
          </div>
        </div>
      </div>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import ExternalLink from '~/components/base/ExternalLink.vue';
import { docsWebSite } from '~/config';
import type { Preferences } from '~/types/preferences';

const preferences: Ref<Preferences> = usePreferences() as unknown as Ref<Preferences>;

const textareaValue = ref('');
const saveBtnDisabled = ref(false);

const proxyList = computed(() => {
  return textareaValue.value
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0 && line.startsWith('http'));
});

onMounted(() => {
  try {
    const configuredProxyList = (preferences.value as Preferences).privateProxyList;
    if (configuredProxyList.length > 0) {
      textareaValue.value = configuredProxyList.join('\n');
    }
  } catch {
    // ignore
  }
});

const saveBtnText = ref('保存');
async function save() {
  saveBtnDisabled.value = true;
  saveBtnText.value = '保存中...';
  try {
    (preferences.value as Preferences).privateProxyList = proxyList.value;
    saveBtnText.value = '已保存';
  } finally {
    setTimeout(() => {
      saveBtnDisabled.value = false;
      saveBtnText.value = '保存';
    }, 1500);
  }
}
</script>
