// MAGI
import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { router } from './router.js'
import { tokenCss } from '../shared/tokens.js'

// Design tokens share one source with the SSR pages (src/shared/tokens.ts).
// Injected synchronously before mount; the SPA root is empty until Vue mounts,
// so there is no flash of unstyled content.
const tokenStyle = document.createElement('style')
tokenStyle.id = 'shizuku-tokens'
tokenStyle.textContent = tokenCss
document.head.prepend(tokenStyle)

createApp(App).use(router).mount('#app')
// /MAGI
