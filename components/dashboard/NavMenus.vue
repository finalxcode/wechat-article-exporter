<script setup lang="ts">
interface NavItem {
  name: string;
  icon: string;
  href: string;
  hidden?: boolean;
  insider?: boolean;
  tags?: string[];
}

interface NavSection {
  title: string;
  tags?: string[];
  items: NavItem[];
}

const sections = ref<NavSection[]>([
  {
    title: '云端知识库',
    tags: ['Beta'],
    items: [
      { name: '监控账号', icon: 'i-lucide:radar', href: '/dashboard/monitor' },
      { name: '文章归档', icon: 'i-lucide:archive', href: '/dashboard/archive' },
      { name: 'LLM Wiki 导出', icon: 'i-lucide:package-open', href: '/dashboard/exports' },
    ],
  },
  {
    title: '本地下载',
    items: [
      { name: '公众号管理', icon: 'i-lucide:users', href: '/dashboard/account' },
      { name: '批量文章下载', icon: 'i-lucide:file-down', href: '/dashboard/article' },
      { name: '单篇文章下载', icon: 'i-lucide:file-text', href: '/dashboard/single' },
      { name: '合集下载', icon: 'i-lucide:library-big', href: '/dashboard/album' },
      { name: '公共代理', icon: 'i-lucide:globe', href: '/dashboard/proxy', hidden: true },
      { name: 'API', icon: 'i-lucide:cable', href: '/dashboard/api', hidden: true },
    ],
  },
  {
    title: '管理',
    items: [
      { name: '权限管理', icon: 'i-lucide:user-cog', href: '/dashboard/saas-users', tags: ['Admin'] },
      { name: '设置', icon: 'i-lucide:settings', href: '/dashboard/settings' },
    ],
  },
]);

const visibleSections = computed(() =>
  sections.value
    .map(section => ({
      ...section,
      items: section.items.filter(item => !item.hidden),
    }))
    .filter(section => section.items.length > 0)
);
</script>

<template>
  <nav class="flex-1 mt-4">
    <div class="flex flex-col gap-3">
      <section v-for="section in visibleSections" :key="section.title">
        <div class="mb-1.5 flex h-5 items-center gap-2 px-3 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
          <span class="truncate">{{ section.title }}</span>
          <template v-if="section.tags?.length">
            <UBadge v-for="tag in section.tags" :key="tag" color="fuchsia" variant="subtle" size="xs">
              {{ tag }}
            </UBadge>
          </template>
        </div>
        <ul class="flex flex-col gap-0.5">
          <li v-for="item in section.items" :key="item.name">
            <NuxtLink
              :to="item.href"
              class="group relative flex h-8 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors duration-150"
              :class="[
                $route.path === item.href
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300'
                  : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200',
              ]"
            >
              <!-- Active left indicator -->
              <span
                v-if="$route.path === item.href"
                class="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r-full bg-blue-600 dark:bg-blue-400"
              />
              <UIcon
                :name="item.icon"
                :class="[
                  'size-4.5 shrink-0 transition-opacity',
                  $route.path === item.href ? 'opacity-100' : 'opacity-60 group-hover:opacity-90',
                ]"
              />
              <p class="min-w-0 flex-1 truncate">{{ item.name }}</p>
              <template v-if="item.tags?.length">
                <UBadge v-for="tag in item.tags" :key="tag" color="fuchsia" variant="subtle" size="xs" class="shrink-0">
                  {{ tag }}
                </UBadge>
              </template>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </div>
  </nav>
</template>
