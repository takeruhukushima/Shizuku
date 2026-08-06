// MAGI
import { ref } from 'vue'
// Global toast store. Feedback that used to render as a single .flash line now
// funnels through pushToast so it appears as a transient toast from anywhere.
export type Toast = { id: number; text: string; variant: 'info' | 'error' }
export const toasts = ref<Toast[]>([])
let seq = 0
export function pushToast(text: string, variant: 'info' | 'error' = 'info') {
  if (!text) return
  const id = ++seq
  toasts.value = [...toasts.value, { id, text, variant }]
  setTimeout(() => dismissToast(id), 5000)
}
export function dismissToast(id: number) { toasts.value = toasts.value.filter((t) => t.id !== id) }
// /MAGI
