<!-- MAGI -->
<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
// Borderless, auto-growing textarea used for document body text.
const model = defineModel<string>({ default: '' })
defineProps<{ placeholder?: string; maxlength?: number; required?: boolean }>()
const el = ref<HTMLTextAreaElement>()
function resize() {
  const t = el.value
  if (!t) return
  t.style.height = 'auto'
  t.style.height = `${t.scrollHeight}px`
}
watch(model, () => nextTick(resize))
onMounted(resize)
</script>

<template>
  <textarea ref="el" v-model="model" class="doc-textarea" rows="1" :placeholder="placeholder" :maxlength="maxlength" :required="required" @input="resize" />
</template>
<!-- /MAGI -->
