# 要件定義書: Shizuku (雫) — AT Protocol 版

> *One drop at a time.*
> 誰の貢献も、一滴として科学に残る。

**バージョン**: 5.0
**最終更新**: 2026-08-06
**前身**: Sui/Move 版 requirements.md v0.5（破棄済み）
**対象読者**: 開発者 / AIコーディングエージェント (Claude Code)

> ## ⚠️ Phase 1 ピボット (v5.0)
>
> **本書の本文の多くは Phase 0（依頼板ではない設計）を記述しており、以下の点で現行実装と矛盾します。実装は本バナーを優先してください。**
>
> - Shizuku は**依頼板**になりました。**全体一覧・検索・応募・通知（受信トレイ）を実装**しています。「依頼板ではない」「全体一覧なし」「応募なし」「通知なし」「firehose なし」「外部 DB なし」という Phase 0 の宣言は**取り下げ**られました。
> - **発見索引を導入**: Cloudflare Workers 上の Cron Trigger が **Jetstream** をドレインし、`app.shizuku.*` を **D1 (SQLite, FTS5)** に索引します。§14 の「外部 DB 禁止」「firehose 禁止」は Phase 1 では**適用されません**。
> - **索引は非権威**: 発見のヒントに過ぎず、一覧・受信トレイのリンク先は表示前に PDS から再取得・再検証します（安全側原則は維持）。§6 の検証思想は有効です。
> - **`application` Lexicon を追加**（Phase 0 では R2 へ延期とされていた）。Lexicon は 7 種になりました。
> - **デプロイは Cloudflare に一本化**（Vercel 設定と `api/` サーバーレス関数は撤去、Worker へ移行）。
> - **SSRF 対策 (§14)**: Workers の `fetch` は解決後 IP のピン留めができないため、DNS ピンニングは fetch ベースの防御（HTTPS 限定・認証情報拒否・IP リテラルの私設レンジ遮断・リダイレクト/サイズ/タイムアウト上限）に置き換えました。
> - 変更されていない中核: PDS が唯一の権威データ源であること、公開レコードに非公開データを含めないこと、Shizuku 停止後も PDS から直接検証できること、称号は資格・学位ではないこと。
>
> 詳細は `README.md` を参照。以下の本文は歴史的経緯・データモデル・検証仕様の参考として残します。

### 変更履歴

- **v4.0**: **証拠チェーン検証を追加し表示を三軸化 (§6.3, §6.4)**。Credential の逆方向受け渡しを要件化 (§10.3)。非機能要件を復旧し **SSRF 対策を必須化 (§14)**。Requester = Issuer を確定 (§10.5)。`application` を R2 へ延期。SDK を `@atproto/lex` に一本化。AR-01 の表現を研究用途に合うよう修正
- **v3.1**: 外部レビューを受けて改訂。**クロスPDS受け渡しフローを要件化 (§10)**。`credentialRef` を Phase 0 に格上げ。検証を「レコード状態」と「発行者評価」の二軸に分離 (§6.3)。revocation の rkey を credential と一致させ検証を1回の `getRecord` に (§5.6)。Lexicon の AT ネットワーク公開を追加 (§5.9、要ドメイン)。ツールを `@atproto/lex` に更新。DB撤廃時の残存記述を除去。Lexicon の型・必須項目を修正
- **v4.1**: 2アカウントでのUX検証を反映。Requester側の非権威的な提出受信箱 `submissionRef` を追加。依頼詳細から受信済み提出を審査できる導線を要件化。「自己発行」を「依頼者発行」へ改称し、Issuerとsubjectが同じ自己授与をアプリで拒否する。
- **v3.0**: 外部データベースを全廃。全体一覧を R2 へ移動し、発見を安定URL + 外部検索エンジンに委ねる方式へ
- **v2.0**: スコープを Phase 0 に縮小。firehose 購読と npm 公開をロードマップへ
- **v1.0**: データ層を Sui から AT Protocol へ全面移行

---

## 0. このドキュメントの使い方 (AIエージェント向け)

- **Phase 0 のスコープ外の機能を勝手に実装しないこと。** §4 のスコープ表を厳守する。
- **§16 の「未決事項」に該当する判断が必要になったら、実装せずに人間に確認すること。** 推測で埋めない。
- **本書とライブラリのドキュメントが矛盾した場合**: 「何を作るか」(要件・制約・不変条件) は本書が優先。「どう書くか」(構文・API の使い方) は公式ドキュメントが優先。
- 本書で指定していない技術選択を行った場合、**`docs/adr/` に決定を1ファイルずつ記録すること**。
- **ブロックチェーンを使わない。** Sui / Move / ウォレット / トークン / ガス代に関するコードを一切書かない。
- **外部データベースを追加しない。** Postgres / KV / Redis / ファイル永続化のいずれも Phase 0 では使わない。

---

## 1. ビジョン

**すべての人が科学研究に貢献できる社会をつくる。**

研究者が抱える細分化されたタスク（文献からのデータ抽出、図表の読み取り、再現性確認、アノテーション、翻訳など）を公開し、
専門家に限らない任意の人間が受託できるようにする。

貢献した実績は **AT Protocol 上のレコード**として発行者のリポジトリに残り、
本人が「自分が科学に何を貢献したか」を、Shizuku というサービスに依存せずに第三者へ証明できる状態にする。

### 1.1 Phase 0 の正確な位置づけ — **依頼板ではない**

**Phase 0 は「手動でURLを受け渡す、科学貢献レコードの実証実験」である。**

全体一覧も通知もない。依頼者と貢献者は外部チャネル（メール、Bluesky、Slack等）でURLを交換する。
この割り切りを曖昧にしないこと。UI の文言も「依頼板」ではなく実態に沿った表現にする。

証明したいのは1点のみ: **Shizuku が停止しても、称号は第三者が検証できる。**

### 1.2 なぜ AT Protocol か

1. **署名を自前で実装しなくてよい。** レコードはリポジトリのコミットに含まれ、DID の鍵で署名される。
2. **検証がサービスから独立する。** 検証者は DID を解決して発行者の PDS からレコードを取るだけでよい。
3. **データが他のアプリから読める。** 第三者が独立に Analyze layer を作れる。

### 1.3 AT Protocol が解決しないこと（先に明記する）

- **Sybil 耐性。** DID はドメインさえあれば無制限に作れる。§13 参照。
- **発見。** グローバルなクエリ API は存在しない。§9 参照。
- **通知。** 別リポジトリへの書き込みを相手に知らせる手段がない。§10 参照。**Phase 0 最大の制約。**
- **追記専用性。** レコードは所有者が削除・更新できる。§5.8 参照。
- **証拠の真正性。** レコードが整合していても、貢献が実際に行われたことは証明されない。§6.3 参照。
- **可用性。** PDS が落ちれば当該レコードは取得できない。

---

## 2. 用語

| 語 | 意味 |
|---|---|
| DID | 分散識別子。ユーザーとサービスの永続的な識別子 |
| PDS | Personal Data Server。リポジトリを保持するサーバー |
| リポジトリ | 1つの DID が所有するレコードの集合（MST 構造） |
| コミット | リポジトリの状態を指す署名済みの単位。**署名されるのはコミットであり、個々のレコードではない** |
| Lexicon | レコードとAPIのスキーマ定義 |
| NSID | 逆ドメイン形式の識別子。例 `app.shizuku.credential` |
| rkey | レコードキー。同一コレクション内で一意 |
| AT-URI | `at://did:plc:xxx/app.shizuku.credential/3k2a...` |
| StrongRef | AT-URI + CID の組。**取得した内容が期待した CID と一致するかを検出できる**（古い内容の取得を保証するものではない） |
| listRecords | 特定リポジトリ内のレコードを列挙する API。Phase 0 の一覧はこれのみ |
| firehose | 全リポジトリの更新イベントストリーム。**Phase 0 では使わない (R2)** |
| 称号 (Credential) | 貢献実績を示すレコード。**資格・学位・免許ではない** |

---

## 3. アクター

| ID | アクター | 説明 | 識別 |
|---|---|---|---|
| A1 | Requester | 依頼を出す研究者等 | DID (Phase 0 は did:plc) |
| A2 | Contributor | 依頼を受託し遂行する任意の人 | DID (Phase 0 は did:plc) |
| A3 | Issuer | 称号を発行する主体。**Phase 0 では Requester が兼ねる（§10.5）** | DID (Phase 0 は did:plc。§7.2) |
| A4 | Verifier | 称号を検証する第三者。**認証不要・Shizuku を経由しない** | なし |
| A5 | Agent | AIエージェント | **ロードマップ R3。Phase 0 では実装しない** |

---

## 4. スコープ

| # | 機能 | Phase 0 | 後日 |
|---|---|---|---|
| 1 | Lexicon の定義（リポジトリ内 JSON + 型生成） | ✅ | |
| 2 | Lexicon の AT ネットワーク公開（**要ドメイン**。§5.9） | ✅* | |
| 3 | AT Protocol OAuth によるログイン | ✅ | |
| 4 | 依頼の作成（Requester の PDS へ書き込み） | ✅ | |
| 5 | 自分・任意DIDの依頼一覧（`listRecords`） | ✅ | |
| 6 | 成果提出（Contributor の PDS へ書き込み） | ✅ | |
| 7 | **AT-URI の手動受け渡しフロー**（§10） | ✅ | |
| 8 | 称号の発行（Issuer の PDS へ書き込み） | ✅ | |
| 9 | `submissionRef`（依頼者側の受信箱ポインタ。§5.4.1） | ✅ | |
| 10 | `credentialRef`（保有者側のポインタ。§5.7） | ✅ | |
| 11 | 称号の取り消し（revocation。§5.6） | ✅ | |
| 12 | 検証ページ（**証拠チェーン検証 + 三軸表示**。§6） | ✅ | |
| 13 | 応募 (`application`) の表明 | | R2 |
| 14 | 全体の依頼一覧（firehose 購読 / AppView） | | R2 |
| 15 | モデレーション（インデックスからの除外） | | R2 |
| 16 | AIエージェント向け MCP サーバー | | R3 |
| 17 | ORCID 連携による Sybil 緩和 | | R4 |
| 18 | 包含証明つき検証 (T2。§6.2) | | R5 |
| 19 | ScholarView の判断レコードとの相互参照 | | R6 |
| 20 | 自前 PDS / did:web への移行 | | R7 |
| 21 | 金銭・トークン報酬 | | R8 (要法務確認) |

**\*2 について**: `_lexicon.<domain>` の DNS TXT が必要なため、**管理下のドメインが前提**。
`*.vercel.app` では実施できない。ドメインが無い場合は R1 として延期し、
その旨を README に明記すること（「第三者が独立に読める」という主張を、公開前に掲げない）。

### 4.1 ロードマップの着手条件

先回りして実装しないこと。以下が起きてから着手する。

| ID | 項目 | 着手の引き金 |
|---|---|---|
| R1 | Lexicon 公開の延期分 | ドメインを取得したとき |
| R2 | 全体一覧 / firehose | **手動のURL受け渡しが運用として限界に達したとき。** それまでは §10 で足りる |
| R3 | MCP サーバー | 人間の利用が回り、エージェントに任せたいタスクが具体化したとき |
| R4 | ORCID 連携 | 称号が第三者に提示され始め、一意性を問われたとき |
| R5 | T2 検証 | PDS 自体を信用できない場面が出たとき |

**R2 が最も誤って先回りされやすい。** firehose を入れると常駐プロセスが必要になり、Vercel で完結しなくなる。

---

## 5. Lexicon 設計 — 本プロジェクトの中核成果物

> 本プロジェクトの価値は Shizuku というアプリではなく **Lexicon そのもの**にある。
> 第三者が独立に Analyze layer や別クライアントを作れることが目的。
> Lexicon はリポジトリ内の独立したディレクトリに置き、アプリのコードから切り離すこと。

### 5.1 レコードの所在 — **最重要の設計判断**

| NSID | 誰のリポジトリに置くか | 権威性 |
|---|---|---|
| `app.shizuku.bounty` | Requester | ✅ |
| ~~`app.shizuku.application`~~ | — | **R2 へ延期。§5.3** |
| `app.shizuku.submission` | Contributor | ✅（成果の主張） |
| `app.shizuku.submissionRef` | Requester | ❌ **受信箱用。検証の根拠にしてはならない** |
| `app.shizuku.credential` | **Issuer** | ✅（「AがBに与えた」はAが所有） |
| `app.shizuku.revocation` | **Issuer** | ✅ |
| `app.shizuku.credentialRef` | Contributor | ❌ **非権威的。検証に使ってはならない** |

**称号を Contributor のリポジトリに置いてはならない。** 自分で書けてしまい証明として無意味になる。
like や follow と同じ構造で、主張の所有者が主張の対象と一致しないことが本質。

**旧 `claim` は Phase 0 から削除した。** 「受託」と読める語だったが、実際には
Contributor が一方的に書けるレコードにすぎず、選定の確定を意味しない。
Phase 0 では **`credential` の発行をもって初めて貢献が確定する**。

### 5.2 `app.shizuku.bounty`

```json
{
  "lexicon": 1,
  "id": "app.shizuku.bounty",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["title", "description", "taskType", "awardTitle", "ethicsStatus", "createdAt"],
        "properties": {
          "title":       { "type": "string", "maxLength": 300, "maxGraphemes": 100 },
          "description": { "type": "string", "maxLength": 6000, "maxGraphemes": 2000 },
          "taskType":    { "type": "string", "knownValues":
                           ["extraction", "figureReading", "reproduction",
                            "annotation", "translation", "review", "other"] },
          "awardTitle":  { "type": "string", "maxLength": 200 },
          "estimate":    { "type": "string", "maxLength": 100 },
          "sourceUris":  { "type": "array", "maxLength": 20,
                           "items": { "type": "string", "format": "uri" },
                           "description": "対象論文等の URI。DOI URI を推奨するが形式は限定しない" },
          "ethicsStatus": { "type": "string",
                            "enum": ["notApplicable", "approved", "exempt"] },
          "irbNumber":   { "type": "string", "maxLength": 100,
                           "description": "ethicsStatus が approved の場合に必須（アプリ側で検証）" },
          "supersedes":  { "type": "ref", "ref": "com.atproto.repo.strongRef",
                           "description": "内容を訂正する場合、旧レコードを参照する新レコードを作る。§5.8" },
          "closesAt":    { "type": "string", "format": "datetime" },
          "createdAt":   { "type": "string", "format": "datetime" }
        }
      }
    }
  }
}
```

- **`knownValues` は値を制限しない。** 未知の値も仕様上は正当である。
  **FR-L1**: `taskType` に未知の値が来た場合、UI は「その他」として表示し、エラーにしないこと。
- **`ethicsStatus` は `enum` で閉じている。** 未知の値は不正であり、拒否してよい。
- `irbNumber` 単独では「人を対象とする研究か」を判定できないため、`ethicsStatus` を必須とした。

### 5.3 `app.shizuku.application`（応募）— **Phase 0 では作らない**

応募レコードの目的は「他の人が着手済みだと分かること」で重複作業を防ぐことにある。
しかし **Phase 0 には全体一覧が存在しない**（§9）ため、他人の応募を見る手段がそもそもない。
さらに応募を Requester に伝えるには、成果提出とは別にもう一往復の手動受け渡しが必要になる（§10）。

**得られる価値がゼロで、フローだけが倍になる。** よって R2（全体一覧の導入）と同時に追加する。

Phase 0 の流れは **依頼 → 成果提出 → 称号発行** の3ステップのみとする。

### 5.4 `app.shizuku.submission`

```json
{
  "lexicon": 1,
  "id": "app.shizuku.submission",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["bounty", "resultUri", "createdAt"],
        "properties": {
          "bounty":      { "type": "ref", "ref": "com.atproto.repo.strongRef" },
          "resultUri":   { "type": "string", "format": "uri",
                           "description": "成果物の所在。レコードに実体を入れない" },
          "resultHash":  { "type": "string", "minLength": 64, "maxLength": 64,
                           "description": "成果物の SHA-256 を16進小文字で表記。形式検証はアプリ側で行う" },
          "note":        { "type": "string", "maxLength": 3000 },
          "createdAt":   { "type": "string", "format": "datetime" }
        }
      }
    }
  }
}
```

### 5.4.1 `app.shizuku.submissionRef` — Requester側の非権威的な受信箱

```json
{
  "lexicon": 1,
  "id": "app.shizuku.submissionRef",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["bounty", "submission", "receivedAt"],
        "properties": {
          "bounty": { "type": "ref", "ref": "com.atproto.repo.strongRef" },
          "submission": { "type": "ref", "ref": "com.atproto.repo.strongRef" },
          "receivedAt": { "type": "string", "format": "datetime" }
        }
      }
    }
  }
}
```

Contributor側のsubmissionはRequesterのPDSから列挙できない。URLを受け取ったRequesterが、確認済みのsubmissionへのポインタを自分のPDSへ保存することで、依頼詳細に「受信済みの提出」を作る。

- **FR-SR1**: `submissionRef` はRequester自身のbountyだけを参照できること。
- **FR-SR2**: 一覧表示時はsubmissionRef、submission、bountyのLexiconとStrongRef CIDを毎回検証すること。
- **FR-SR3**: `submissionRef` は受信・発見のためだけに使い、credentialの検証根拠にしないこと。
- **FR-SR4**: 一覧を「ネットワーク上の全提出」と表現しないこと。Requesterが外部チャネルで受け取り保存したものだけである。

### 5.5 `app.shizuku.credential`

```json
{
  "lexicon": 1,
  "id": "app.shizuku.credential",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["subject", "awardTitle", "bounty", "submission", "createdAt"],
        "properties": {
          "subject":    { "type": "string", "format": "did",
                          "description": "称号を受け取る人の DID" },
          "awardTitle": { "type": "string", "maxLength": 200 },
          "bounty":     { "type": "ref", "ref": "com.atproto.repo.strongRef" },
          "submission": { "type": "ref", "ref": "com.atproto.repo.strongRef" },
          "statement":  { "type": "string", "maxLength": 2000,
                          "description": "何を根拠に発行したかの記述" },
          "expiresAt":  { "type": "string", "format": "datetime" },
          "createdAt":  { "type": "string", "format": "datetime" }
        }
      }
    }
  }
}
```

- **`bounty` と `submission` を必須にした。** 本 Lexicon は**貢献証明**に限定する。
  根拠となる提出物のない一般的な称号を扱いたくなった場合は、別 NSID を新設すること。
- **FR-L2**: `bounty.awardTitle` と `credential.awardTitle` が一致しない場合、
  検証ページは**両方を表示**する。credential 側を正とし、依頼側との差異を注記する。
- **FR-CRED1**: Shizukuからcredentialを発行する際、Issuer DIDとsubject DIDが同じなら拒否すること。Requester自身への自己授与を通常導線に含めない。

### 5.6 `app.shizuku.revocation` — **rkey を credential と一致させる**

```json
{
  "lexicon": 1,
  "id": "app.shizuku.revocation",
  "defs": {
    "main": {
      "type": "record",
      "key": "any",
      "record": {
        "type": "object",
        "required": ["credential", "reason", "createdAt"],
        "properties": {
          "credential": { "type": "ref", "ref": "com.atproto.repo.strongRef" },
          "reason":     { "type": "string",
                          "enum": ["misconduct", "requestedByRequester",
                                   "issuedInError", "expired", "other"] },
          "note":       { "type": "string", "maxLength": 2000 },
          "createdAt":  { "type": "string", "format": "datetime" }
        }
      }
    }
  }
}
```

**FR-R1: revocation の rkey は、取り消す credential の rkey と同一にすること。**

rkey はコレクション内で一意なので、別コレクションでの再利用は問題ない
（`com.atproto.lexicon.schema` が NSID を rkey にしているのと同じ手法）。

これにより失効確認が **1回の `getRecord`** で済む。

```
getRecord(issuerDid, "app.shizuku.revocation", <credentialのrkey>)
  → 200                    : 取り消し済みの候補（さらに FR-R2 の照合を行う）
  → RecordNotFound エラー   : 取り消されていない
  → それ以外のエラー・到達不能 : 「確認できない」
```

**FR-R2: 200 が返った場合、`revocation.credential.uri` が検証中の credential の AT-URI と
一致することを確認すること。** URI が一致し CID のみ異なる場合は、安全側に倒して
**「失効または不整合」**として扱う（有効と表示しない）。

**FR-R3: HTTP ステータスだけで判断しないこと。** 明示的な `RecordNotFound` のみを「未取消」とし、
ネットワークエラー・タイムアウト・不明なエラーはすべて「確認できない」に分類する。
404 を一律に「未取消」と扱うと、PDS の不調が「有効」に化ける。

**全件走査をしないこと。** NFR-P1（p95 3秒）と衝突し、リポジトリ規模に比例して悪化する。

### 5.7 `app.shizuku.credentialRef` — **非権威的**

```json
{
  "lexicon": 1,
  "id": "app.shizuku.credentialRef",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["credential", "createdAt"],
        "properties": {
          "credential": { "type": "ref", "ref": "com.atproto.repo.strongRef" },
          "createdAt":  { "type": "string", "format": "datetime" }
        }
      }
    }
  }
}
```

**なぜ必要か**: 称号は Issuer のリポジトリにあるため、**保有者は自分の称号を列挙できない**。
インデックスの無い Phase 0 では、保有者自身がポインタを持たない限り「自分の称号一覧」が作れない。

- **FR-C1**: `credentialRef` の保存は **Contributor 自身のセッションでしか行えない**。
  Issuer のブラウザから相手のリポジトリには書き込めないため、**§10.3 の逆方向の受け渡しが必須**となる。
  「発行時に自動で保存される」実装を作らないこと。
- **FR-C2**: `credentialRef` は**発見のためだけに使う**。表示する内容は必ず Issuer 側の実レコードから取得すること。
- **FR-C3**: `credentialRef` が指す先が存在しない、または `subject` が本人でない場合、**その称号を表示してはならない**。
  誰でも任意の credential へのポインタを自分のリポジトリに書けるため。

### 5.8 更新と削除 — **AT Protocol は追記専用台帳ではない**

「revocation を追記する」はアプリケーション上の規約であり、**プロトコルによる強制ではない**。
Issuer は別のクライアントから credential や revocation を削除・更新できる。
現在の PDS だけを見る T1 検証では、**過去に revocation が存在したことを検出できない**。

- **FR-A1**: Shizuku のアプリ上では、`bounty` / `credential` / `revocation` の**更新・削除機能を実装しない**。
- **FR-A2**: OAuth で要求するスコープを、対象コレクションへの `create` に限定する。`delete` / `put` を要求しない。
- **FR-A3**: **`bounty` の訂正**が必要な場合、新レコードを作成し `supersedes` で旧レコードを参照する。
  `supersedes` を持つのは `bounty` のみである。
- **FR-A5**: **`credential` は訂正しない。** 誤って発行した場合は `revocation`（理由 `issuedInError`）を
  追記したうえで、新しい credential を発行する。訂正用のフィールドを credential に追加しないこと。
- **FR-A4**: 検証ページに「これは発行者の**現在の主張**の検証であり、完全な透明性ログではない」旨を明記する。
- Issuer による履歴の消去まで検知するには、R2/R5 または第三者アーカイブが必要。**Phase 0 では検知できない。**

### 5.9 Lexicon の AT ネットワーク公開（要ドメイン）

Lexicon はリポジトリ内の JSON だけでは「第三者が独立に読める」ことにならない。
公開の正式な手順は以下。

1. 管理下のドメインを用意する（NSID の権威ドメインになる）。
2. `_lexicon.<domain>` に DNS TXT レコードを設定し、権威 DID を指す。
   NSID の前置プレフィックスごとに個別のレコードが必要。
3. スキーマを PDS の `com.atproto.lexicon.schema` コレクションに、**NSID を rkey として**公開する。
4. 公開されたスキーマとリポジトリ内 JSON が一致することを検証する。

- **FR-L3**: ドメインが未取得の場合、本項は R1 として延期し、
  **README およびアプリ内に「Lexicon は未公開である」と明記する**。
  未公開のまま「第三者が独立に読める」と主張しないこと。
- NSID の権威ドメインは保有ドメインから決まる。`app.shizuku.*` を名乗るなら `shizuku.app` の管理権が要る。

---

## 6. 検証モデル

### 6.1 3つの経路

| 経路 | 用途 | 何を保証するか |
|---|---|---|
| T1: DID 解決 → `com.atproto.repo.getRecord` | Phase 0 の通常検証 | **PDS が現在返している内容**。暗号学的な包含証明ではない |
| T2: `com.atproto.sync.getRecord`（CAR + 包含証明） | R5 | **署名済みコミットへの包含**。ただしそのコミットがネットワーク上の最新状態であることまでは、単独では示さない |
| T3: インデックス / firehose | R2。一覧・発見 | **権威なし** |

**重要**: 署名されるのは**リポジトリのコミット**（MST を含む）であり、個々の JSON レコードではない。
T1 は PDS の現在の回答を信用する経路である。この区別を検証ページの説明文にも反映すること。

### 6.2 検証手順（Phase 0 = T1）

**FR-V1: 検証は「レコードの存在確認」ではなく「証拠チェーンの検証」である。**
credential と revocation だけを取得して「有効」と表示してはならない。

以下をすべて実施する。

```
[A] レコード状態
  A1. AT-URI から Issuer の DID を解決し、PDS を得る
  A2. app.shizuku.credential を getRecord する
  A3. 取得した credential を Lexicon でランタイム検証する
  A4. 同じ rkey で app.shizuku.revocation を getRecord する（§5.6 FR-R1〜R3）
  A5. expiresAt があれば期限を確認する

[B] 証拠チェーン
  B1. credential.submission.uri の collection が app.shizuku.submission であること
  B2. submission を getRecord し、CID が StrongRef と一致すること
  B3. credential.bounty.uri の collection が app.shizuku.bounty であること
  B4. bounty を getRecord し、CID が StrongRef と一致すること
  B5. submission.bounty.uri と credential.bounty.uri が一致すること
  B6. credential.subject と、submission が置かれているリポジトリの DID が一致すること
  B7. 取得した submission / bounty を Lexicon でランタイム検証すること

[C] 発行者評価
  C1. Issuer の DID を issuer-policy.json の許可リストと照合する
  C2. Issuer のハンドルを解決し、DID と相互に一致することを確認する
  C3. Issuer の DID と bounty のリポジトリ DID が一致するか判定する（依頼者発行の検出）
```

- **FR-V2**: 検証ページはインデックスや `credentialRef` を参照してはならない。必ず Issuer の PDS へ直接問い合わせる。
- **FR-V3**: ログインもウォレット接続も要求しない。URL 1つで完結すること。
- **FR-V4**: PDS に到達できない場合は「確認できません」を返す。**「有効」にフォールバックしてはならない。**
- **FR-V5**: B の各項目が満たされない場合、レコード状態が「有効」であっても
  **証拠チェーンを「不整合」と表示し、全体として「有効」と読める表示をしてはならない。**

### 6.3 表示は三軸に分ける

AT Protocol が示すのは「この Issuer の現在のリポジトリに、この内容のレコードがある」ことのみ。
**貢献が実際に行われたか、Issuer が信用に値するかは、一切証明されない。**
誰でも自分のリポジトリに `app.shizuku.credential` を書けるため、
「運営だけが Issuer」という方針は **Lexicon では強制できない**。

そして「レコードが存在すること」と「証拠が整合していること」も別の話である。
存在しない submission を参照する credential も、他人の submission を自分の実績とする credential も、
レコードとしては正常に存在しうる。

**FR-V6**: 検証ページは以下の3軸を**別々の要素として**表示すること。1つのバッジに統合しない。

| 軸 | 値 | 何を意味するか |
|---|---|---|
| **レコード状態** | 有効 / 取り消し済み / 期限切れ / 存在しない / 確認できない | Issuer の現在の主張 |
| **証拠チェーン** | 整合 / 不整合 / 取得できない | 参照している依頼と成果が実在し、辻褄が合うか |
| **発行者の立場** | 認定 Issuer / 未認定 Issuer / 依頼者発行 / 評価対象外 | 誰の主張として読むべきか |

- **FR-V7**: 「認定 Issuer」は Shizuku が保持する DID 許可リストによる**表示上の注記**にすぎない。
  レコードの有効性・証拠の整合性とは独立であることを文面で示す。
- **FR-V8**: Issuer と依頼者が同一の場合、**「依頼者発行」と明示する**（§10.5）。これはIssuerとsubjectが同じ自己授与ではないと併記する。
- **FR-V9**: 発行者の**ハンドルと DID の両方**を表示する。ハンドルはドメイン管理権の証明、DID は永続的な識別子。
- **FR-V10**: 「この称号は資格・学位・免許ではない」「保有者の一意性は保証しない」を常時表示する。
- **FR-V11**: `createdAt` は**投稿者の自己申告時刻**であり、信頼できるタイムスタンプではない旨を注記する。
- **FR-V12**: 三軸のうち一つでも肯定的でない場合、ページ冒頭の要約は肯定的な文言にしないこと。

### 6.4 認定 Issuer の許可リスト

**FR-V13**: 許可リストは Git 管理された静的ファイル `issuer-policy.json` として持つ。
**初期値は空の配列**とする。データベースを導入しないこと（§0）。

```json
{ "trustedIssuers": [] }
```

リストへの追加は運営の裁量であり、レコードの有効性を左右しないことを README に明記する。
誰がどう管理するかの運用方針は §17 U-1（未決）。

## 7. アイデンティティ

### 7.1 全アクター共通

Phase 0 では **`did:plc` を前提とする**（Bluesky アカウントをそのまま使える）。
PLC ディレクトリという信頼点に依存することをドキュメントに明記すること。

### 7.2 did:web が Phase 0 で使えない理由

理想は `did:web:lab.example.ac.jp` のように**ドメインの管理権が信頼の根拠**になる形である。
しかし ATProto で did:web アカウントを作るには、DID の管理権を署名付きトークンで証明したうえで、
招待コードを持つ PDS インスタンスにアカウントを作る必要がある。bsky.social ではこれができず、
**自前 PDS の運用（R7）が前提**になる。DID Document には有効な PDS を指す `#atproto_pds` エントリも必須。

| 項目 | Phase 0 | R7 |
|---|---|---|
| DID | `did:plc:...` | `did:web:...` |
| ハンドル | 保有ドメイン（`*.vercel.app` でも可） | 独自ドメイン |
| PDS | bsky.social | 自前 |

**DID・ハンドル・PDS ホスト名は互いに独立している**ため、ハンドルだけ先に自分のドメインにできる。

- **FR-I1**: ハンドル検証用に `/.well-known/atproto-did` を静的配信する。
  did:web 用の `/.well-known/did.json` とは**別のファイル**である。混同しないこと。
- **FR-I2**: DID メソッド（plc / web）を UI 上で区別して表示する。

### 7.3 ログイン

- **`@atproto/oauth-client-browser`** を用いる。ブラウザがユーザーの PDS に直接書き込む。
- **FR-I3**: パスワードを Shizuku が保持しない。アプリパスワード方式は使わない。
- **FR-I4**: 要求スコープを本プロジェクトの NSID への書き込みに限定する（FR-A2）。
  スコープの粒度は permission sets の仕様に依存するため、**実装時に公式ドキュメントで確認すること**。
  少なくとも「ユーザーの投稿など無関係なコレクションへの権限を要求しない」ことは満たす。

---

## 8. データの取り扱い — 法務・倫理制約（必読）

依頼者はがん研究者であり、医学・生命科学系のタスクが投稿される可能性が高い。以下は**絶対要件**とする。

- **AR-01**: **非公開の患者単位データ、直接識別子・間接識別子、再識別が可能な健康情報**を、
  レコードにも `resultUri` の参照先にも含めない。
  公表済み論文に記載された集計値・効果量・サンプルサイズ等の抽出は本項の対象外であり、**許可される**
  （むしろ本プロジェクトの中心的な用途である）。禁じているのは、公開されていない個人レベルのデータの持ち込みである。
- **AR-02**: **レコードは公開であり、削除しても回収できない。** Phase 0 では firehose を使わないが、
  ネットワーク上の他の購読者がコピーを持ちうる。**「後で消せばいい」は成立しない。投稿前の検証がすべて。**
- **AR-03**: 依頼投稿フォームに「患者データ・個人情報を含めないこと」の同意チェックを必須とする。
- **AR-04**: `ethicsStatus` を必須入力とし、`approved` の場合は `irbNumber` を必須とする。
- **AR-05**: 称号は資格・学位・免許ではない。検証ページに明記する（FR-V7）。
- **AR-06**: 非公開情報を書ける場所は本システムに存在しない。
- **AR-07**: 金銭・トークン報酬を Phase 0 では扱わない。
  日本国内における賭博罪・資金決済法・景品表示法、および役務対価としての課税の各論点が発生するため。
  導入は弁護士および税理士の確認を要し、これは R8 の前提条件である。技術的判断で省略してはならない。

> **モデレーションは Phase 0 に存在しない。** インデックスを持たないため、除外する対象がない。
> 不適切なレコードに対して Shizuku ができることは、当該 AT-URI のページ描画を拒否することのみであり、
> レコード自体には一切影響しない。この限界を README に明記すること。モデレーション機能は R2。

---

## 9. 一覧と発見 — 永続化を持たない

### 9.1 Phase 0 で提供する「一覧」

| 画面 | 実現方法 | 永続化 |
|---|---|---|
| 自分の依頼一覧 | ログイン中の DID に `listRecords` | 不要 |
| 自分の依頼への受信済み提出 | Requesterの `submissionRef` を `listRecords` → 各Contributorに `getRecord` | 不要 |
| 任意 DID の依頼一覧 | `/u/:handleOrDid` で当該リポジトリを `listRecords` | 不要 |
| 自分の称号一覧 | 自分の `credentialRef` を `listRecords` → 各 Issuer に `getRecord`（FR-C3 の検証を必ず行う） | 不要 |
| 発行した称号一覧 | 自分の `credential` を `listRecords` | 不要 |
| 詳細・検証 | AT-URI から DID 解決 → `getRecord` | 不要 |
| **全体の依頼一覧** | **提供しない（R2）** | — |

**外部 DB を使わない。API キーも接続文字列も存在しない。**

### 9.2 発見はURLに委ねる

```
/b/:did/:rkey        依頼 (bounty)
/s/:did/:rkey        成果提出 (submission)
/c/:did/:rkey        称号 (credential) = 検証ページ
/u/:handleOrDid      その人の依頼・提出・発行した称号
```

**`/s` は §10 の手動受け渡しに必須である。** 共有 URL として渡す先が無いと、
Contributor は AT-URI という馴染みのない文字列だけを送ることになり、受け渡しの摩擦が跳ね上がる。

- **FR-U1**: 上記3種はサーバーサイドで描画する（§14.4）。JavaScript 無効でも内容が返ること。
- **FR-U2**: `title` / `description` / OGP を出力する。共有時にリンクプレビューが出ること。
- **FR-U3**: `noindex` を付けない。**外部検索エンジンによる発見を、全体一覧の代替として利用する。**
- **FR-U4**: AT-URI を貼り付けると対応ページへ遷移する入力欄をトップに置く。
- **FR-U5**: `sitemap.xml` は生成しない（列挙手段がないため）。R2 で追加する。

### 9.3 この方式の限界（README に明記すること）

- **知らない人の依頼を偶然見つけることはできない。** 依頼者が自分で URL を共有する必要がある。
- 「募集中の依頼をまとめて見る」体験は存在しない。**依頼板ではなく、依頼のパーマリンク集**である。
- 依頼の告知は Bluesky 等の既存 SNS で行う想定。Shizuku はその投稿先の URL を提供する役割に徹する。

**読み取り側・検証側の独立性は完全に保たれる。** 本プロジェクトの主張の核心は無傷である。

---

## 10. クロスPDS の受け渡し — **Phase 0 最大の制約**

Bounty は Requester、Application と Submission は Contributor のリポジトリにある。
インデックスも firehose も無いため、**Requester は「誰かが応募・提出した」ことを自動では知れない。**
安定 URL は既に URL を知っている人には有効だが、**通知にはならない**。

Phase 0 ではこれを技術で解決せず、**手動の受け渡しを正式なフローとして要件化する**。

### 10.1 往路: Contributor → Requester（成果の提出）

```
1. Contributor が submission を自分の PDS に作成する
2. Shizuku が AT-URI と共有 URL (/s/:did/:rkey) を大きく表示し、コピーできるようにする
3. Contributor が外部チャネル（メール / Bluesky / Slack 等）で Requester へ送る
4. Requester が Shizuku の「成果を確認」欄に AT-URI または共有 URL を貼り付ける
5. Shizuku が以下を検証したうえで内容を表示する
   - AT-URI から DID を解決し getRecord できること
   - submission.bounty の StrongRef が、Requester 自身の bounty を指していること
   - 取得した bounty の CID が StrongRef の CID と一致すること
6. Requester が比較・後日審査したい場合、submissionRef を自分のPDSへ保存する
7. Requester が承認する場合、ContributorのDIDをsubjectとしてcredentialを発行する
```

### 10.2 要件（往路）

- **FR-H1**: 作成完了画面で AT-URI と共有 URL を提示し、ワンクリックでコピーできること。
  **この画面を通らずに次へ進める導線を作らないこと。** 送り忘れがそのまま失注になる。
- **FR-H2**: 「成果を確認」欄は **AT-URI と共有 URL の両方の形式**を受け付ける。
  共有 URL の形式は §9.2 で定義したものに限る。
- **FR-H3**: 貼り付けられた submission について、`bounty` の StrongRef が
  **操作中のユーザー自身の DID 配下の bounty** を指していることを検証する。
  他人の依頼への提出を承認できてはならない。
- **FR-H4**: StrongRef の CID と実際に取得したレコードの CID が一致しない場合、
  「依頼内容が提出後に変更されています」と警告し、承認をブロックする。
- **FR-H5**: この手動フローが Phase 0 の制約であることを UI 上で説明する。
  「自動で通知されます」と誤解させる文言を使わないこと。
- **FR-H6**: 共有用の定型文（依頼タイトル + 共有 URL + 一言）をコピーできるようにする。
  外部チャネルへの貼り付けが実質的な「送信」であるため、ここの摩擦を最小化する。
- **FR-H11**: 依頼詳細はRequesterがsubmissionRefへ保存した提出を一覧表示し、提出詳細と審査画面へ遷移できること。
- **FR-H12**: 審査画面は「Requester/Issuer＝ログイン中DID」と「Contributor/subject＝submission所有DID」を別要素で表示すること。

### 10.3 復路: Issuer → Contributor（称号の受け取り）— **見落としやすい**

**称号は Issuer のリポジトリに作られるため、Contributor は発行されたことを知れない。**
そして `credentialRef` は Contributor 自身のセッションでしか保存できない（FR-C1）。
したがって**復路の受け渡しも必須**である。往路だけ実装すると、保有者の称号一覧が永久に空になる。

```
1. Issuer が credential を自分の PDS に発行する
2. Shizuku が credential の AT-URI と共有 URL (/c/:did/:rkey) と定型文を Issuer に表示する
3. Issuer が外部チャネルで Contributor へ送る
4. Contributor が Shizuku の「称号を受け取る」欄に貼り付ける
5. Shizuku が credential.subject === ログイン中の DID であることを検証する
6. Contributor が credentialRef を自分の PDS に保存する
```

- **FR-H7**: 発行完了画面で、Issuer に対して共有 URL と定型文を提示する。FR-H1 と同じ扱いとする。
- **FR-H8**: 「称号を受け取る」欄は、`credential.subject` がログイン中の DID と一致しない場合、
  **`credentialRef` の保存を拒否する**。他人の称号を自分の一覧に入れられてはならない。
- **FR-H9**: 保存前に §6.2 の証拠チェーン検証（B1〜B7）を実行し、
  不整合がある場合は警告したうえで、保存するかどうかをユーザーに選択させる。
- **FR-H10**: 復路が未完了（credentialRef 未保存）の状態でも、
  **称号そのものは有効**であり検証可能であることを UI で説明する。
  `credentialRef` はあくまで保有者側の索引であって、称号の実体ではない。

### 10.4 なぜ自動化しないか

自動通知には、相手のリポジトリを監視する仕組み（firehose / ポーリング）が必要であり、
常駐プロセスと永続化が発生する。それは R2 の範囲である。
**Phase 0 の目的は「称号が独立に検証できる」ことの実証であり、依頼マッチングの効率化ではない。**

---

### 10.5 Requester と Issuer の関係 — **Phase 0 では兼任とする**

**確定事項。実装中の判断に委ねない。**

> **Phase 0 では、Requester が Issuer を兼ねる。**
> ただし credential の価値は Issuer の信用に依存するため、
> **Requester = Issuer である事実を検証ページに「依頼者発行」として明示する**（FR-V8）。

「依頼者発行」はRequesterとIssuerが同じという意味であり、Contributor本人が自分に称号を与える「自己授与」ではない。Shizukuの通常導線ではIssuer DIDとsubject DIDが同じ発行を拒否する。

**理由**: 両者を分離すると、submission の AT-URI を Requester から Issuer へ渡す
**第2の手動受け渡し**が必要になり、Phase 0 の複雑さが倍増する。
自作自演の懸念は消えないが、三軸表示（§6.3）を導入したことで**隠さずに表現できる**。
「有効なレコードだが、依頼者本人が発行したものである」と読める状態にするのが、
検証を第三者に委ねる本プロジェクトの姿勢と整合する。

分離は R2 以降に、運営 Issuer や機関 Issuer の需要が出てから検討する。

---

## 11. AIエージェント（R3。Phase 0 では実装しない）

- エージェントは専用の DID を持ち、Shizuku がサーバー側で鍵を管理する。
- `submission` にエージェントによる提出であることを示す項目を追加する必要がある（Lexicon 変更を伴う）。
- MCP サーバーは Streamable HTTP で実装する（stdio 版を作らない）。
- **未決**: エージェントに称号を発行してよいか。→ §16 U-3

---

## 12. モデレーション

**Phase 0 には存在しない。** §8 末尾の注記を参照。R2 で AppView と同時に導入する。

---

## 13. Sybil 耐性（未解決であることの明示）

DID はドメインさえあれば無制限に作成できる。**Phase 0 の称号は Sybil 耐性を持たない。**

Phase 0 では解決せず、以下で緩和する。

- 称号の発行は必ず Issuer の操作を経由する（自動発行を作らない）。
- 検証ページに「発行者の主張であり、保有者の一意性を保証しない」と明記する（FR-V7）。
- **信頼の非対称性を利用する**: 保有者の一意性は保証できないが、
  **発行者の同一性は「認定 Issuer」の表示とハンドルのドメイン検証で部分的に担保できる**（FR-V4〜V6）。
  称号の価値は発行者側に置く設計とする。R7 で did:web に移れば、この担保はさらに強くなる。

R4 で ORCID iD との紐付けを検討する。研究貢献の文脈では ORCID が最も自然な一意識別子であり、
取得に一定のコストがかかる。

---

## 14. 非機能要件

### 14.1 セキュリティ — **SSRF 対策は必須**

SSR が**ユーザーが指定した任意のドメイン**（DID Document 内の PDS エンドポイント、did:web のホスト）に
サーバーサイドから HTTP 接続する。**これは典型的な SSRF の構図である。** 以下は Phase 0 の必須要件とする。

- **NFR-S1**: DID Document から得た PDS の `serviceEndpoint` は **HTTPS スキームのみ**受け付ける。
  それ以外は接続せずエラーとする。
- **NFR-S2**: ホスト名を解決し、得られた IP が以下に該当する場合は接続を拒否する。IPv4 / IPv6 の両方を検査する。
  - ループバック (127.0.0.0/8, ::1)
  - プライベート (10/8, 172.16/12, 192.168/16, fc00::/7)
  - リンクローカル (169.254/16, fe80::/10) — **クラウドのメタデータエンドポイントを含む**
  - CGNAT (100.64/10)、その他予約アドレス
- **NFR-S3**: **DNS 解決後の IP を検査すること。** ホスト名の文字列だけで判定しない（DNS rebinding 対策）。
  可能なら解決済み IP に対して接続する。
- **NFR-S4**: リダイレクトは最大 2 回まで許可し、**各リダイレクト先について NFR-S1〜S3 を再検査する**。
- **NFR-S5**: 接続タイムアウト 5 秒、総タイムアウト 10 秒、最大レスポンスサイズ 1 MB。超過時は打ち切る。
- **NFR-S6**: **レコード内の文字列を HTML として描画しない。** `description` 等はすべてエスケープする。
  Markdown レンダリングを行う場合も生 HTML を許可しない。
- **NFR-S7**: `resultUri` をリンクとして表示する場合、スキームを `https` と `doi` に限定する。
  `rel="noopener noreferrer nofollow ugc"` を付与し、**リンク先の完全な URL を可視化**する。
- **NFR-S8**: `/u` で `credentialRef` を無制限に解決しない。1 リクエストあたりの解決件数に上限を設ける
  （初期値 50 件）。増幅攻撃の踏み台になるため。
- **NFR-S9**: PDS のエラー応答と `RecordNotFound` を区別して扱う（§5.6 FR-R3）。

### 14.2 性能

- **NFR-P1**: 検証ページの応答は **p95 で 3 秒以内**。
  測定条件は「日本国内から、bsky.social 上のアカウントの credential を、キャッシュなしで検証した場合」とする。
  他の PDS の応答性能は Shizuku の制御外であり、この目標には含めない。
- **NFR-P2**: 検証に要する外部リクエスト回数は、DID 解決を除き **最大 5 回**
  （credential / revocation / submission / bounty / handle 解決）。
  §5.6 の rkey 一致（FR-R1）と §6.2 の設計はこの制約から導かれている。

### 14.3 データ保持

- **NFR-D1**: **Shizuku が管理するサーバー側データストアを持たない。**
  Postgres / KV / Redis / ファイル永続化のいずれも導入しない。
  ホスティング事業者のログや基盤側のキャッシュまでゼロであることは保証できないため、
  「サーバーに一切データが残らない」とは表現しないこと。
- **NFR-D2**: セッションは IndexedDB（ブラウザ側）にのみ保存される。サーバーはセッションを保持しない。
- **NFR-D3**: SSR は取得したレコードをリクエストを越えて保持しない。

### 14.4 その他

- **NFR-O1**: 対応言語は日本語・英語。
- **NFR-O2**: `/b` `/s` `/c` `/u` は JavaScript 無効環境でも内容を返すこと（**必須**。任意ではない）。
- **NFR-O3**: モバイルまでレスポンシブ、キーボードフォーカスが可視、`prefers-reduced-motion` を尊重。

---

## 15. 技術スタック

### 15.0 全体構成 — **Vercel で完結させる**

```
shizuku/
├── lexicons/       Lexicon 定義 (JSON)。アプリコードから切り離す
├── src/
│   ├── app/        Vue 3 SPA。ユーザーの PDS へ直接書き込む（認証後の操作UI）
│   ├── ssr/        Vercel Function。/b /c /u のサーバー描画
│   └── resolve/    DID 解決 → PDS 直参照。**唯一の権威ある読み取り経路**
└── docs/adr/
```

**常駐プロセスを作らない。** Phase 0 の全機能はリクエスト駆動で完結する。

| 機能 | 常駐 | 実現方法 |
|---|---|---|
| ログイン・作成・発行 | 不要 | ブラウザ → PDS 直接 |
| 検証ページ | 不要 | リクエスト時に DID 解決 + `getRecord` ×2 |
| 一覧 | 不要 | `listRecords` |
| ~~firehose 購読~~ | 要る | **Phase 0 では実装しない (R2)** |

### 15.1 固定（変更禁止）

| 項目 | 指定 | 理由 |
|---|---|---|
| データ層 | AT Protocol | 本書の前提 |
| ブロックチェーン | **使わない** | §0 |
| 外部 DB | **持たない** | §0, §9 |
| SDK | **`@atproto/lex`** の `Client` に一本化 | `Client` が OAuth セッションを直接受け取り、生成済み Lexicon に対して `.get()` `.list()` `.create()` `.call()` できる。`@atproto/api` との二重構成を作らない |
| Lexicon ツール | `lex install` / `lex build` | 型生成。`@atproto/lex-cli` は旧系統なので使わない |
| DID / handle 解決 | 必要な resolver のみ追加 | 実装時に確認する |
| Lexicon 公開 | `goat lex`（要ドメイン。§5.9） | 公式 CLI |
| 認証 | **`@atproto/oauth-client-browser`** | §14.5 |
| ビルド | Vite | — |
| UI | Vue 3 (Composition API) + **ヘッドレス UI** | §14.6 |
| ホスティング | **Vercel のみ** | §14.0 |

### 15.2 公式ドキュメントに委ねる（本書には書かない）

- Lexicon の記法詳細、`@atproto/lex` の `Client` の使い方、レコードの CRUD 手順
- OAuth のフロー実装、DID 解決の具体的な手続き
- Vue 3 / Vite の設定と慣習

### 15.3 必須の構造要件

- **RQ-01**: 読み取りは `resolve/`（DID 解決 → PDS 直参照）に一本化する。
  Phase 0 ではキャッシュ層を**作らない**。R2 で AppView を導入する際は別ディレクトリとし、
  **検証ページからは決して参照しない**。ここが将来最も静かで最も致命的な事故になる。
- **RQ-02**: ホスティング事業者固有の API をドメインロジックに持ち込まない。
  `process.env` の参照もアダプタ層に閉じる。Vercel 固有機能に依存しない。
- **RQ-03**: Lexicon の型定義は `lex build` で生成し、手書きしない。
- **RQ-04**: **`src/app/` は `src/ssr/` に依存せずに動作すること。**
  SSR が全滅しても、ログイン・依頼作成・称号発行はブラウザから PDS へ直接行える。
- **RQ-05**: 外部データストアを導入しないこと。「一覧が不便だから」DB を足したくなったら、
  それは R2 の着手判断であり、実装ではなく人間への相談事項である（§4.1）。

### 15.4 SSR と SPA の切り分け — **章をまたいで一貫させること**

| 対象 | 描画 | 理由 |
|---|---|---|
| `/b/:did/:rkey`（依頼） | **SSR** | 共有・検索エンジン発見・JS無効対応 |
| `/s/:did/:rkey`（成果提出） | **SSR** | 同上。§10 の手動受け渡しの受け皿 |
| `/c/:did/:rkey`（検証） | **SSR** | 同上。加えて CORS 問題の回避 |
| `/u/:handleOrDid`（ユーザー） | **SSR** | 同上 |
| 認証後の操作 UI（依頼作成・成果提出・確認・発行・失効・称号の受け取り） | **SPA** | ブラウザから PDS へ直接書き込むため |

**CORS が SSR の主要な理由である。** 任意のユーザーの PDS が `Access-Control-Allow-Origin` を
返す保証はない。ブラウザから直接 `getRecord` を叩く設計にすると、**特定の PDS でだけ検証が失敗する**。
テスト環境 (bsky.social) では再現しないため発見が遅れる。サーバー側から取得すれば起きない。

**SSR であっても、内容は必ず PDS 直参照とする（FR-V1）。**

### 15.5 認証 — `@atproto/oauth-client-browser`

**採用理由**: ブラウザがユーザーの PDS に直接書き込むため、**セッションが Shizuku のサーバーを経由しない**。
「Shizuku が消えても称号は生きている」という主張が認証まわりでも一貫する。RQ-04 が成立するのもこの選択による。

- **`client_id` は HTTPS で配信される `client-metadata.json` の URL そのもの**になる。
- **ローカル開発では localhost 用の開発モードを使う。** 本番と同じ client_id では動かない。
- セッション鍵は IndexedDB に保存される。ストレージを消すとログアウトする。UI で説明すること。

### 15.6 UI — 既製のデザイン付きライブラリを使わない

ヘッドレス UI（挙動とアクセシビリティのみを提供）を使い、意匠は自分で書く。

**理由**: **検証ページは一枚で説得力を出す必要があり**、ここの質がプロダクト全体の信頼性の印象を決める。
既製ライブラリの意匠と戦うより、最初から自分で作る方が速く結果もよい。

- 推奨: **Reka UI**（旧 Radix Vue）。代替: Headless UI (Vue), Ark UI。選定したら ADR に記録する。
- **品質の下限**（宣言せずに満たすこと）: モバイルまでレスポンシブ、キーボードフォーカスが可視、
  `prefers-reduced-motion` の尊重。

### 15.7 裁量（決めたら `docs/adr/` に記録）

- ヘッドレス UI ライブラリとスタイリング手法
- 状態管理（Pinia を使うか、composable で足りるか）
- テスト戦略、CI 構成

### 15.8 コスト

| 要素 | 選定 | コスト |
|---|---|---|
| PDS | ユーザー既存のもの（Bluesky 等） | 無料 |
| ホスティング | Vercel Hobby | 無料 |
| DB | **なし** | — |
| ドメイン | Lexicon 公開と将来の did:web に必要 | 年 2,000円程度 |

**Vercel Hobby は個人利用・非商用に限定される。**
大学研究室としての正式運用や事業化の際は対象外となる可能性があるため、
**「月額0円」を対外的な説明に使わないこと。** 個人による実証実験の範囲でのみ成立する。

> **ドメインの取得を推奨する。** 年2,000円程度で、Lexicon の公開（§5.9）、
> まともなハンドル、将来の did:web 移行（R7）が同時に開く。
> 本プロジェクトで最も費用対効果の高い投資である。

---

## 16. Phase 0 完了条件 (Definition of Done)

**Lexicon と基本フロー**

1. Lexicon 6種（bounty / submission / submissionRef / credential / revocation / credentialRef）が定義され、`lex build` で型が生成されている。
2. Bluesky アカウントを持つ第三者が OAuth でログインし、依頼を作成できる。
3. 作成した依頼が自分の一覧に現れる（`listRecords` 経由。永続化なし）。
4. 別のアカウントが成果提出を行える。

**往路の受け渡し（§10.1）**

5. 提出後、Contributor に AT-URI・共有 URL・定型文が提示される（FR-H1, FR-H6）。
6. Requester が AT-URI または共有 URL を貼り付けて提出内容を読み込める（FR-H2）。
7. 他人の依頼への提出を貼り付けると拒否される（FR-H3）。
8. StrongRef の CID 不一致を検出して承認をブロックする（FR-H4）。
9. RequesterがsubmissionRefを保存すると、依頼詳細の受信済み提出一覧から審査へ戻れる（FR-SR1〜SR4, FR-H11）。
10. 承認すると **Issuer 自身のリポジトリに**、Contributorをsubjectとする`credential`が作られる。Issuerとsubjectが同じ場合は拒否される（FR-CRED1）。

**復路の受け渡し（§10.3）**

11. 発行後、Issuer に共有 URL と定型文が提示される（FR-H7）。
12. Contributor が貼り付けて `credentialRef` を保存でき、自分の称号一覧に表示される。
13. **`subject` が自分でない credential を貼り付けると、保存が拒否される**（FR-H8）。
14. 他人の credential へのポインタを直接リポジトリに書いても、称号一覧に表示されない（FR-C3）。

**検証**

15. 検証ページが §6.2 の A1〜A5・B1〜B7・C1〜C3 をすべて実行する。
16. 失効確認が **1 回の `getRecord`** で完了する（FR-R1）。
17. `RecordNotFound` 以外のエラーを「未取消」と扱わない（FR-R3）。
18. **存在しない submission を参照する credential が「有効」と表示されない**（FR-V5）。
19. **他人の submission を参照する credential で証拠チェーンが「不整合」になる**（B6）。
20. 検証ページが**レコード状態・証拠チェーン・発行者評価を別々の要素として**表示する（FR-V6）。
21. Requester = Issuer の場合に「依頼者発行」と表示され、Contributor本人の自己授与ではないと説明される（FR-V8）。
22. Issuer の PDS を到達不能にすると「確認できません」と表示される（**「有効」にならない**）。

**非機能**

23. プライベート IP・ループバック・リンクローカルを指す PDS エンドポイントへの接続が拒否される（NFR-S2）。
24. リダイレクト先も再検査される（NFR-S4）。
25. レコード内の HTML タグが描画されずエスケープされる（NFR-S6）。
26. **Shizuku が管理するサーバー側データストアが存在しない**（環境変数に DB の接続情報がない）。
27. **SSR を全て停止した状態でも、SPA からログイン・依頼作成・称号発行ができる**（RQ-04）。
28. `/b` `/s` `/c` `/u` が JavaScript 無効のブラウザでも結果を返し、リンクプレビューが出る。

**制約の明示**

29. §8 の AR-01〜AR-07 がすべて実装または UI 上で担保されている。
30. Lexicon を公開した場合、`_lexicon` の DNS TXT からスキーマが解決できる。
    未公開の場合、README に「Lexicon は未公開」と明記されている（FR-L3）。
31. 手動受け渡しが Phase 0 の制約であること、全体一覧が存在しないことが UI と README に明記されている。
32. **Shizuku を完全に停止した状態でも、`getRecord` を直接叩けば称号が取得・検証できることを、手順つきで文書化する。**

> **32 が本プロジェクトの本質。** これが成立しないなら AT Protocol を使う意味がない。
> 逆にこれさえ成立すれば、firehose も全体一覧も無くても、主張は成立している。

---

## 17. 未決事項（実装前に人間の判断が必要）

| ID | 内容 | 影響範囲 |
|---|---|---|
| U-1 | 「認定 Issuer」の許可リストを誰がどう管理するか。運営の裁量であることをどう説明するか | §6.3 |
| ~~U-2~~ | ~~Requester 本人が Issuer を兼ねてよいか~~ → **兼任で確定。§10.5** | — |
| U-3 | AIエージェントに称号を発行してよいか。「すべての人」に AI を含めるかという思想の問題 | §11 |
| U-4 | ドメインを取得するか。取得すれば §5.9 が Phase 0 に入り、R7 も近づく | §5.9, §14.8 |
| U-5 | W3C Verifiable Credentials との相互運用を狙うか。Lexicon と VC の二重表現になる | 相互運用性 |
| U-6 | ScholarView と同一の NSID 名前空間にするか、`app.scholarview.*` を分けるか | 全体設計 |
| U-7 | 成果物 (`resultUri`) の推奨保存先。Zenodo / OSF / GitHub / 依頼者任せ | インフラ |
| U-8 | ヘッドレス UI ライブラリの選定（推奨は Reka UI） | §14.6 |
| U-9 | 依頼の告知を Shizuku が Bluesky へ代行投稿するか、URL を手で貼ってもらうか | §10 |
| U-10 | `issuer-policy.json` に誰を載せるか、その運用を誰がどう決めるか | §6.4 |

---

## 18. 引き継いだ設計判断（データ層が変わっても妥当）

- **取り消しは削除ではなく状態の追加で行う。** Sui ではオブジェクトを消せないため失効リストを採用した。
  AT Protocol では削除できてしまうが、削除は無効化にならない。**結論は同じ。**
- **検証者は必ず失効の有無を確認しなければならない。** 「レコードが存在する = 有効」という誤読を防ぐ。
- **PDS/RPC 障害時に「有効」とフォールバックしない。**
- **金銭報酬は法務確認を経るまで導入しない。**
- **読み取り経路を抽象化層の背後に置き、権威のある経路と無い経路を混ぜない。**
