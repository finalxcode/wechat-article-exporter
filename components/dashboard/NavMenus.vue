<script setup lang="ts">
interface NavItem {
  name: string;
  icon: string;
  href: string;
  insider?: boolean;
  tags?: string[];
}

const items = ref<NavItem[]>([
  { name: '公众号管理', icon: 'i-lucide:users', href: '/dashboard/account' },
  { name: '文章下载', icon: 'i-lucide:file-down', href: '/dashboard/article' },
  { name: '单篇文章下载', icon: 'i-lucide:file-text', href: '/dashboard/single' },
  { name: '合集下载', icon: 'i-lucide:library-big', href: '/dashboard/album' },
  { name: '公共代理', icon: 'i-lucide:globe', href: '/dashboard/proxy' },
  { name: 'API', icon: 'i-lucide:cable', href: '/dashboard/api' },
  { name: '设置', icon: 'i-lucide:settings', href: '/dashboard/settings' },
]);
</script>

<template>
  <nav class="flex-1 mt-4">
    <ul class="flex flex-col gap-0.5">
      <li v-for="item in items" :key="item.name">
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
              'size-4.5 transition-opacity',
              $route.path === item.href ? 'opacity-100' : 'opacity-60 group-hover:opacity-90',
            ]"
          />
          <p>{{ item.name }}</p>
          <UBadge v-if="item.tags" v-for="tag in item.tags" :key="tag" color="fuchsia" variant="subtle" size="xs" class="ml-auto">
            {{ tag }}
          </UBadge>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
