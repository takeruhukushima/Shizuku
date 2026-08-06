// MAGI
import { createRouter, createWebHistory } from 'vue-router'

const EmptyView = { render: () => null }

const routes = [
  { path: '/', component: EmptyView, meta: { title: 'Shizuku' } },
  { path: '/request/new', component: EmptyView, meta: { title: '依頼を作る' } },
  { path: '/apply', component: EmptyView, meta: { title: '依頼に応募' } },
  { path: '/submit', component: EmptyView, meta: { title: '成果を提出' } },
  { path: '/review', component: EmptyView, meta: { title: '成果を確認・発行' } },
  { path: '/receive', component: EmptyView, meta: { title: '称号を受け取る' } },
  { path: '/settings', component: EmptyView, meta: { title: '設定' } },
  // Records / inbox / revoke are now tabs of the consolidated settings page.
  { path: '/records', redirect: '/settings' },
  { path: '/inbox', redirect: '/settings?tab=inbox' },
  { path: '/revoke', redirect: '/settings?tab=revoke' },
  { path: '/:pathMatch(.*)*', component: EmptyView, meta: { title: 'ページが見つかりません' } },
]

export const router = createRouter({ history: createWebHistory(), routes })

router.afterEach((to) => {
  document.title = to.path === '/' ? 'Shizuku — One drop at a time.' : `${String(to.meta.title ?? 'Shizuku')} — Shizuku`
  window.scrollTo({ top: 0, behavior: 'instant' })
})
// /MAGI
