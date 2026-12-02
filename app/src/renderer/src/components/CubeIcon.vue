<script setup lang="ts">
// A Hidden Cube: a small golden cube, three faces in three shades (aquamarine for a Large one).
defineProps<{ size?: number; large?: boolean }>()
</script>

<template>
  <svg viewBox="0 0 24 24" :width="size ?? 20" :height="size ?? 20" class="shrink-0" aria-hidden="true">
    <polygon points="12,2 21,7 12,12 3,7" :fill="large ? '#b8fbe9' : '#fde68a'" />
    <polygon points="3,7 12,12 12,22 3,17" :fill="large ? '#2dd4b4' : '#f59e0b'" />
    <polygon points="21,7 12,12 12,22 21,17" :fill="large ? '#0f8f7a' : '#b45309'" />
    <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="none" :stroke="large ? '#064e43' : '#78350f'" stroke-width="1" stroke-linejoin="round" />
  </svg>
</template>
