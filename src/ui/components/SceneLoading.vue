<script setup lang="ts">
defineProps<{ scene: string; failed?: boolean }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <section class="arrival" aria-live="polite">
    <b>旷野油商</b>
    <template v-if="failed">
      {{ scene }}加载失败，请检查网络连接
      <button @click="$emit('retry')">重新加载</button>
    </template>
    <template v-else>
      <progress aria-label="加载中"></progress>
      {{ scene === '首页' ? '正在启程…' : '正在准备' + scene + '…' }}
    </template>
  </section>
</template>
