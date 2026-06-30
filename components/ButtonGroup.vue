<template>
  <UDropdown :items="items" :popper="{ placement: 'bottom-start' }">
    <slot>
      <UButton color="gray" variant="outline" label="导出" trailing-icon="i-lucide:chevron-down" />
    </slot>
  </UDropdown>
</template>

<script setup lang="ts">
const emit = defineEmits();

interface Item {
  label: string;
  event: string;
  disabled?: boolean;
}
interface Props {
  items: Item[];
}

const props = defineProps<Props>();

const items = [
  props.items.map(item => ({
    label: item.label,
    click() {
      emit(item.event);
    },
    disabled: item.disabled,
  })),
];
</script>
