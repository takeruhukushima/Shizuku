<!-- MAGI -->
<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useAuth } from '../auth.js'
import { paletteOpen } from '../useCommandPalette.js'
import Icon from './Icon.vue'

defineProps<{ collapsed: boolean; activityCount: number; showCollapse: boolean }>()
const emit = defineEmits<{ toggleCollapse: []; navigate: [] }>()
const auth = useAuth()

type NavItem = { to: string; text: string; icon: string; external?: boolean; badge?: boolean }
const groups: { label: string; items: NavItem[] }[] = [
  { label: '見つける', items: [
    { to: '/requests', text: 'さがす', icon: 'search', external: true },
  ] },
  { label: '貢献する', items: [
    { to: '/request/new', text: '依頼を作る', icon: 'plus' },
    { to: '/apply', text: '応募', icon: 'send' },
    { to: '/submit', text: '提出', icon: 'upload' },
    { to: '/review', text: '審査・発行', icon: 'check' },
    { to: '/receive', text: '受け取る', icon: 'award' },
  ] },
  { label: 'アカウント', items: [
    { to: '/settings', text: '設定', icon: 'settings', badge: true },
  ] },
]
</script>

<template>
  <aside class="sidebar" :class="{ 'is-collapsed': collapsed }">
    <div class="sidebar-head">
      <RouterLink class="brand" to="/" aria-label="Shizuku ホーム" @click="emit('navigate')"><span>雫</span><b v-show="!collapsed">Shizuku</b></RouterLink>
      <button v-if="showCollapse" type="button" class="icon-btn collapse-btn" :aria-label="collapsed ? 'サイドバーを展開' : 'サイドバーを折りたたむ'" :aria-expanded="!collapsed" @click="emit('toggleCollapse')"><Icon name="menu" /></button>
    </div>

    <nav v-if="auth.did.value && auth.canWrite.value" class="sidebar-nav" aria-label="メインナビゲーション">
      <button type="button" class="cmdk-trigger" title="移動・検索 (⌘K)" @click="paletteOpen = true"><Icon name="search" /><span v-show="!collapsed">移動・検索</span><kbd v-show="!collapsed">⌘K</kbd></button>
      <div v-for="group in groups" :key="group.label" class="nav-group">
        <p v-show="!collapsed" class="nav-group-label">{{ group.label }}</p>
        <template v-for="item in group.items" :key="item.to">
          <a v-if="item.external" :href="item.to" class="nav-link" :title="item.text" @click="emit('navigate')"><Icon :name="item.icon" /><span v-show="!collapsed">{{ item.text }}</span></a>
          <RouterLink v-else :to="item.to" class="nav-link" :title="item.text" @click="emit('navigate')">
            <Icon :name="item.icon" /><span v-show="!collapsed">{{ item.text }}</span>
            <span v-if="item.badge && activityCount" class="nav-badge">{{ activityCount }}</span>
          </RouterLink>
        </template>
      </div>
    </nav>

    <div v-if="auth.did.value" class="sidebar-foot">
      <code v-show="!collapsed">{{ auth.did.value }}</code>
      <button type="button" class="text-button signout" title="ログアウト" @click="auth.signOut(); emit('navigate')"><Icon name="log-out" /><span v-show="!collapsed">ログアウト</span></button>
    </div>
  </aside>
</template>
<!-- /MAGI -->
