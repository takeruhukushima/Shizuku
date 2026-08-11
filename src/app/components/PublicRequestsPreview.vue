<!-- MAGI -->
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { parseAtUri, sharePath } from '../../resolve/at-uri.js'

type RequestPreview = {
  uri: string
  title: string
  description: string
  taskType: string
  awardTitle: string
  closesAt: string | null
}

const requests = ref<RequestPreview[]>([])
const loading = ref(true)
const unavailable = ref(false)

const taskLabels: Record<string, string> = {
  extraction: 'データ抽出',
  figureReading: '図表読解',
  reproduction: '再現性確認',
  annotation: 'アノテーション',
  translation: '翻訳',
  review: 'レビュー',
  other: 'その他',
}

function requestPath(uri: string) {
  return sharePath(parseAtUri(uri))
}

onMounted(async () => {
  try {
    const response = await fetch('/api/requests/recent')
    const data = await response.json() as { items?: RequestPreview[] }
    if (!response.ok || !data.items) throw new Error('request index unavailable')
    requests.value = data.items
  } catch {
    unavailable.value = true
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <section class="public-requests" aria-labelledby="public-requests-title">
    <header class="section-heading">
      <div>
        <p class="eyebrow">OPEN REQUESTS</p>
        <h2 id="public-requests-title">いま参加できる依頼</h2>
        <p>データ抽出、図表読解、再現性確認など。内容を見てから参加を決められます。</p>
      </div>
      <a href="/requests">すべての依頼を見る <span aria-hidden="true">→</span></a>
    </header>

    <div v-if="loading" class="request-preview-state" aria-live="polite">依頼を読み込んでいます…</div>
    <div v-else-if="requests.length" class="public-request-grid">
      <a v-for="request in requests" :key="request.uri" class="public-request-card" :href="requestPath(request.uri)">
        <div class="request-card-meta">
          <span>{{ taskLabels[request.taskType] ?? 'その他' }}</span>
          <time v-if="request.closesAt" :datetime="request.closesAt">締切 {{ new Date(request.closesAt).toLocaleDateString('ja-JP') }}</time>
          <span v-else>締切なし</span>
        </div>
        <h3>{{ request.title || '無題の依頼' }}</h3>
        <p>{{ request.description }}</p>
        <strong>予定する称号: {{ request.awardTitle || '未設定' }}</strong>
      </a>
    </div>
    <div v-else class="request-preview-state">
      <p>{{ unavailable ? '依頼のプレビューを読み込めませんでした。' : '現在募集中の依頼はありません。' }}</p>
      <a href="/requests">検索ページを開く</a>
    </div>
    <p class="index-note">一覧は公開索引から表示しています。依頼の詳細は、リンク先で作成者のPDSから再取得して確認します。</p>
  </section>
</template>
<!-- /MAGI -->
