<!-- MAGI -->
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, VisuallyHidden } from 'reka-ui'
import { useMagicKeys } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { parseRecordInput, sharePath } from '../../resolve/at-uri.js'
import { paletteOpen as open } from '../useCommandPalette.js'

const router = useRouter()
const origin = window.location.origin
const query = ref('')
const inputEl = ref<HTMLInputElement>()
// Reset + focus whenever the palette opens (from the shortcut or the sidebar button).
watch(open, (isOpen) => { if (isOpen) { query.value = ''; nextTick(() => inputEl.value?.focus()) } })

type Command = { label: string; to?: string; href?: string }
const commands: Command[] = [
  { label: 'ホーム', to: '/' },
  { label: '依頼をさがす', href: '/requests' },
  { label: '依頼を作る', to: '/request/new' },
  { label: '依頼に応募', to: '/apply' },
  { label: '成果を提出', to: '/submit' },
  { label: '提出を審査・発行', to: '/review' },
  { label: '称号を受け取る', to: '/receive' },
  { label: '設定', to: '/settings' },
  { label: '受信トレイ', to: '/settings?tab=inbox' },
  { label: '称号の取り消し', to: '/settings?tab=revoke' },
]
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? commands.filter((c) => c.label.toLowerCase().includes(q)) : commands
})
// If the query is a valid AT-URI or share URL, offer to open the record page.
const openTarget = computed(() => {
  const value = query.value.trim()
  if (!value) return undefined
  try { return sharePath(parseRecordInput(value, undefined, origin)) } catch { return undefined }
})

// Suppress the browser's default Cmd/Ctrl+K and toggle the palette instead.
const keys = useMagicKeys({ passive: false, onEventFired(e) { if (e.key?.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && e.type === 'keydown') e.preventDefault() } })
watch(() => keys['Meta+K']?.value || keys['Ctrl+K']?.value, (pressed) => { if (pressed) toggle() })

function toggle() { open.value = !open.value }
function runCommand(command: Command) {
  open.value = false
  if (command.href) window.location.assign(command.href)
  else if (command.to) router.push(command.to)
}
function openRecord() { if (!openTarget.value) return; open.value = false; window.location.assign(openTarget.value) }
function onEnter() {
  if (openTarget.value) openRecord()
  else if (filtered.value.length) runCommand(filtered.value[0])
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="cmdk-overlay" />
      <DialogContent class="cmdk" @open-auto-focus.prevent>
        <VisuallyHidden><DialogTitle>コマンドパレット</DialogTitle></VisuallyHidden>
        <input ref="inputEl" v-model="query" class="cmdk-input" placeholder="ページへ移動、または AT-URI / 共有URL を貼り付けて開く…" @keydown.enter.prevent="onEnter">
        <ul class="cmdk-list">
          <li v-if="openTarget"><button type="button" class="cmdk-item accent" @click="openRecord"><span>このURL / AT-URI を開く</span><small>{{ openTarget }}</small></button></li>
          <li v-for="command in filtered" :key="command.label"><button type="button" class="cmdk-item" @click="runCommand(command)">{{ command.label }}</button></li>
          <li v-if="!filtered.length && !openTarget" class="cmdk-empty">該当するコマンドはありません</li>
        </ul>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
<!-- /MAGI -->
