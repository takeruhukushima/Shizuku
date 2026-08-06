<!-- MAGI -->
<script setup lang="ts">
import { toasts, dismissToast } from '../../useToast.js'
</script>

<template>
  <div class="toast-viewport" role="status" aria-live="polite">
    <button v-for="t in toasts" :key="t.id" type="button" class="toast" :class="t.variant" @click="dismissToast(t.id)">{{ t.text }}</button>
  </div>
</template>
<!-- /MAGI -->
