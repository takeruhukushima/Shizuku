<!-- MAGI -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMediaQuery, useStorage } from '@vueuse/core'
import { RouterLink, useRoute } from 'vue-router'
import Sidebar from './Sidebar.vue'
import Icon from './Icon.vue'
import CommandPalette from './CommandPalette.vue'
import Toaster from './ui/Toaster.vue'

const props = defineProps<{ activityCount?: number; showSidebar?: boolean }>()
const route = useRoute()
const isMobile = useMediaQuery('(max-width: 800px)')
const collapsed = useStorage('shizuku:sidebar-collapsed', false)
const drawerOpen = ref(false)
// On mobile the sidebar is a full-width drawer, so ignore the desktop collapse state.
const effectiveCollapsed = computed(() => !isMobile.value && collapsed.value)
watch(() => route.fullPath, () => { drawerOpen.value = false })
</script>

<template>
  <div class="app-shell" :class="{ 'is-collapsed': effectiveCollapsed, 'is-mobile': isMobile, 'no-sidebar': !showSidebar }">
    <template v-if="showSidebar">
      <header v-if="isMobile" class="mobile-topbar">
        <button type="button" class="icon-btn" aria-label="メニューを開く" @click="drawerOpen = true"><Icon name="menu" /></button>
        <RouterLink class="brand" to="/"><span>雫</span><b>Shizuku</b></RouterLink>
      </header>
      <div v-if="isMobile && drawerOpen" class="drawer-overlay" @click="drawerOpen = false" />
      <Sidebar
        :class="{ 'is-drawer': isMobile, 'is-open': drawerOpen }"
        :collapsed="effectiveCollapsed"
        :activity-count="props.activityCount ?? 0"
        :show-collapse="!isMobile"
        @toggle-collapse="collapsed = !collapsed"
        @navigate="drawerOpen = false"
      />
    </template>

    <header v-else class="public-topbar">
      <RouterLink class="brand" to="/"><span>雫</span><b>Shizuku</b></RouterLink>
      <nav aria-label="公開ナビゲーション">
        <a href="/requests">依頼をさがす</a>
        <a class="public-login-link" href="/#login">ログイン</a>
      </nav>
    </header>

    <div class="app-body">
      <main><slot /></main>
      <footer>
        <p>称号は資格・学位・免許ではありません。保有者の一意性も、貢献の真正性も保証しません。</p>
        <p>One drop at a time.</p>
      </footer>
    </div>

    <CommandPalette v-if="showSidebar" />
    <Toaster />
  </div>
</template>
<!-- /MAGI -->
