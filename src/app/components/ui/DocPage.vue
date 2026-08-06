<!-- MAGI -->
<script setup lang="ts">
// Notion-style document page: a single narrow column with generous whitespace
// and a document-like header, replacing the boxed .panel/.form-panel chrome.
defineProps<{ eyebrow?: string; title?: string; lede?: string }>()
</script>

<template>
  <article class="doc">
    <header class="doc-head">
      <slot name="header">
        <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
        <h1 v-if="title" class="doc-title">{{ title }}</h1>
        <p v-if="lede" class="doc-lede">{{ lede }}</p>
      </slot>
    </header>
    <slot />
  </article>
</template>
<!-- /MAGI -->
