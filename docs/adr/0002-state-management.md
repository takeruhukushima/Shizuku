<!-- MAGI -->
# ADR 0002: Phase 0ではVue composableを使う

- 状態: 採用
- 日付: 2026-08-03

## 決定

Piniaは導入せず、OAuthセッションと画面状態をComposition APIのcomposableで管理する。

## 理由

サーバー永続化も複雑なクライアントキャッシュもなく、共有する状態はOAuthセッションだけである。Phase 0の規模では専用ストアを追加する便益が依存コストを上回らない。
<!-- /MAGI -->
