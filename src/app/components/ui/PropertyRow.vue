<!-- MAGI -->
<script setup lang="ts">
// A Notion-style "property" row: quiet left label, borderless control on the
// right that only reveals its frame on hover/focus. Wrap an input/select in
// the default slot.
defineProps<{ label: string; hint?: string }>()
</script>

<template>
  <label class="prop">
    <span class="prop-label">{{ label }}</span>
    <span class="prop-control"><slot /></span>
    <small v-if="hint" class="prop-hint">{{ hint }}</small>
  </label>
</template>
<!-- /MAGI -->
