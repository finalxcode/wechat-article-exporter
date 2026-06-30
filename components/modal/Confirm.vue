<script setup lang="ts">
defineProps({
  icon: {
    type: String,
    default: 'i-lucide:triangle-alert',
  },
  title: {
    type: String,
  },
  description: {
    type: String,
  },
});

const modal = useModal();
const emit = defineEmits(['confirm', 'cancel']);

function onConfirm() {
  emit('confirm');
  modal.close();
}
function onCancel() {
  emit('cancel');
  modal.close();
}
</script>

<template>
  <UModal prevent-close>
    <UCard class="w-[440px]">
      <template #header>
        <div class="flex items-center gap-3">
          <div
            class="flex size-9 shrink-0 items-center justify-center rounded-full bg-rose-50 ring-1 ring-rose-500/10 dark:bg-rose-500/10 dark:ring-rose-400/10"
          >
            <UIcon :name="icon" class="size-5 text-rose-500" />
          </div>
          <h3 class="text-base font-semibold text-slate-900 dark:text-slate-100">{{ title }}</h3>
        </div>
      </template>

      <p v-if="description" class="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        {{ description }}
      </p>

      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton color="gray" variant="outline" @click="onCancel">取消</UButton>
          <UButton color="rose" @click="onConfirm">确定</UButton>
        </div>
      </template>
    </UCard>
  </UModal>
</template>
