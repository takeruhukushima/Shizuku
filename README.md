<!-- MAGI -->
# Shizuku (雫)

> One drop at a time. 誰の貢献も、一滴として科学に残る。

Shizuku は、AT Protocol 上で科学貢献レコードを作成・発見・受け渡し・検証する**依頼板**です。依頼は公開索引で検索でき、Contributor は応募・提出でき、Requester は自分の依頼への応募・提出を受信トレイで受け取れます。すべての貢献記録は各自の PDS に残り、Shizuku 停止後も PDS から直接検証できます。

> **Phase 1 のピボット**: 初期の Phase 0 は「依頼板ではない」設計（全体一覧・通知・応募・索引なし）でした。Phase 1 で方針を反転し、**発見（索引）・検索・応募・通知（受信トレイ）**を追加しました。索引は Cloudflare 上の**発見補助であって権威ではありません**。表示される各レコードは必ず PDS から再取得して検証します。

## できること

- **さがす** `/requests`: 公開索引から依頼を全文検索（日本語対応）・タスク種別・募集中/終了で絞り込み（SSR、JavaScript 不要）
- **依頼を作る** `/request/new`: 科学タスクを自分の PDS へ記録
- **応募する** `/apply`: 担当したい依頼に `application` を記録し、依頼者の受信トレイへ
- **成果を提出** `/submit`: 依頼を参照する `submission` を記録
- **審査・発行** `/review`: 提出を検証し、Contributor へ `credential` を発行
- **受信トレイ** `/inbox`: 自分の依頼への応募・提出、自分宛の称号を索引から集約
- **称号を受け取る/取り消す** `/receive` `/revoke`
- **検証ページ** `/b` `/s` `/c` `/u`: レコード状態・証拠チェーン・発行者評価を SSR で表示

## アーキテクチャ

- **フロント**: Vue 3 SPA。OAuth ログイン後、本人の PDS へ直接レコードを作成（サーバーはセッションを保持しません）
- **SSR + API**: Cloudflare Workers。共有ページ・検索ページ・`/api/inspect`・`/api/activity` を配信
- **発見索引**: Cron Trigger の Worker が **Jetstream**（フィルタ付き firehose）を数分おきに cursor 付きでドレインし、`app.shizuku.*` レコードを **D1（SQLite, FTS5）** に索引。常駐しないため Cloudflare 無料枠に収まります
- **非権威の原則**: 索引は「発見」のためのヒントで、正当性は保証しません。一覧・受信トレイのリンク先は、表示前に PDS から再取得し、Lexicon 適合・StrongRef 整合を検証します
- Lexicon 7種: `bounty` / `submission` / `submissionRef` / `application` / `credential` / `revocation` / `credentialRef`
- Lexicon 公開: **未公開**。管理下ドメインと権威 DID が未決のため延期中。公開時に `_lexicon.<domain>` の DNS TXT と `com.atproto.lexicon.schema` を用意します
- 認定 Issuer: `issuer-policy.json` の初期値は空。追加は表示上の注記で、称号の有効性を左右しません

## 受け渡しの流れ

1. Requester が依頼を自分の PDS へ作成 → 数分以内に公開索引 `/requests` に載る
2. Contributor が索引から依頼を見つけ、応募（`application`）または成果提出（`submission`）を自分の PDS へ作成
3. 応募・提出は依頼者の受信トレイ `/inbox` と依頼詳細 `/b/...` に（索引経由で）表示される
4. Requester が提出を審査し、必要なら非権威的な `submissionRef` を保存、Contributor を subject とする `credential` を発行
5. Contributor は証拠チェーンを確認し、本人の PDS へ非権威的な `credentialRef` を保存

索引には数分の遅延があります。リアルタイム push 通知はありません（受信トレイはプル型）。共有 URL を直接相手へ送る従来の手動受け渡しも引き続き使えます。`credentialRef` を保存しなくても Issuer 側の credential は有効で、検証できます。

## 開発

Node.js 22 以上と pnpm 10 を使用します。

```sh
pnpm install
pnpm dev          # Vite。公開検索はリモートD1を読み取り専用で参照
pnpm test
pnpm typecheck

# フルスタック（SSR + 検索 + 索引）をローカルで動かす
pnpm d1:migrate:local            # ローカル D1 にスキーマを適用
pnpm dev:worker                  # ビルドして wrangler dev（ローカル D1）
```

ローカル OAuth では `http://127.0.0.1:<port>` を使います。`localhost` は AT Protocol の loopback client 制約により自動的に IP 形式へ移行します。本番では `/client-metadata.json` が、Shizuku の各コレクションに対する `create` だけを要求します。パスワードは保持せず、セッションはブラウザの IndexedDB に保存されます。

## デプロイ（Cloudflare, 無料枠）

```sh
wrangler d1 create shizuku       # 出力の database_id を wrangler.jsonc に記入
pnpm d1:migrate                  # 本番 D1 にスキーマを適用
pnpm deploy                      # ビルドして wrangler deploy
```

Workers・Workers Assets・D1・Cron Trigger はいずれも無料枠で運用できます（本ドキュメント作成時点の理解。最新の制限は要確認）。索引は Cron（既定 3 分間隔）で Jetstream をドレインするため、常駐課金は発生しません。

## Shizuku 停止後の直接検証

称号の AT-URI を次とします。

```text
at://did:plc:ISSUER/app.shizuku.credential/RKEY
```

1. `https://plc.directory/did:plc:ISSUER` を取得する。
2. DID Document の `#atproto_pds` にある HTTPS `serviceEndpoint` を読む。
3. PDS へ直接問い合わせる。

```sh
curl --get 'https://PDS.example/xrpc/com.atproto.repo.getRecord' \
  --data-urlencode 'repo=did:plc:ISSUER' \
  --data-urlencode 'collection=app.shizuku.credential' \
  --data-urlencode 'rkey=RKEY'
```

4. 同じ PDS・同じ rkey で `app.shizuku.revocation` を取得する。明示的な `RecordNotFound` だけを未取消と扱う。
5. credential の submission と bounty を各 AT-URI の所有者 PDS から取得し、StrongRef CID、同一 bounty 参照、subject と submission 所有 DID の一致を確認する。

これは PDS が現在返している状態を検証する T1 手順です。署名済みコミットへの包含証明ではなく、過去に削除された revocation も検出できません。**索引はこの検証の信頼点ではありません** — 索引が消えても、PDS 上のレコードから独立に検証できます。

## 安全性と限界

- **公開の依頼板です。索引に載る依頼・応募・提出は未審査で、スパムを含み得ます。** 表示前に各レコードを PDS から再検証しますが、内容の正当性・採否は各自が判断してください。
- 非公開の患者単位データ、直接・間接識別子、再識別可能な健康情報をレコードにも成果物参照先にも含めないでください。公表済み論文の集計値・効果量等は利用できます。
- AT Protocol レコードは公開です。削除後も第三者のコピー（および索引）は回収できません。非公開情報を記入する場所はありません。
- 索引は Jetstream から取り込んだ**実在レコード**のみを保持します（他人のリポジトリを詐称することはできません）。ただし発見の遅延・取りこぼしはあり得ます。
- Worker の外部接続は HTTPS 限定で、認証情報付き URL、ループバック/private/link-local/CGNAT/予約 IP リテラル宛先を拒否し、リダイレクト先も再検査、2回・1 MB・総10秒を上限にします。Cloudflare Workers の `fetch` は解決後 IP のピン留めができないため、Node 版にあった DNS ピンニング（TOCTOU 対策）は再現できません。
- レコード文字列は HTML として描画しません。成果物リンクは `https` と `doi` だけをリンク化します。
- Phase 1 にモデレーションはありません。不適切な AT-URI の描画や索引表示を拒否できても、PDS 上のレコードには影響しません。
- Requester が Issuer を兼ねる場合、検証ページでは「依頼者発行」と表示します。Shizuku は Issuer と subject が同じ credential の発行を拒否します。
- 称号は資格・学位・免許ではなく、貢献の真正性、発行者の信用、保有者の一意性を保証しません。
- PLC directory は信頼点です。PDS が停止していれば「確認できない」と表示し、「有効」へフォールバックしません。

## 未決事項

`requirements.md` の未決事項は実装で推測していません。特に管理下ドメイン、`.well-known/atproto-did` に配置する運用 DID、Issuer 許可リストの運用者、成果物の推奨保存先は人間の決定が必要です。
<!-- /MAGI -->
