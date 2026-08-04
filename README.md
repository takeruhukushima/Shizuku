<!-- MAGI -->
# Shizuku (雫)

> One drop at a time. 誰の貢献も、一滴として科学に残る。

Shizuku Phase 0 は、AT Protocol 上で科学貢献レコードを作成・受け渡し・検証する実証実験です。依頼板ではありません。全体一覧、通知、応募、金銭報酬、firehose、外部データベースはありません。

## 現在の状態

- Lexicon 6種: `bounty` / `submission` / `submissionRef` / `credential` / `revocation` / `credentialRef`
- Vue 3 SPA: OAuthログイン後、本人のPDSへ直接レコードを作成
- 操作ページ: `/request/new` / `/submit` / `/review` / `/receive` / `/records` / `/revoke`
- SSRページ: `/b` / `/s` / `/c` / `/u` をJavaScriptなしでも描画
- 検証: レコード状態・証拠チェーン・発行者評価の三軸表示
- データストア: なし。サーバーは取得結果をリクエストを越えて保持しない
- Lexicon公開: **未公開**。管理下ドメインと権威DIDが未決のため延期中
- 認定Issuer: `issuer-policy.json` の初期値は空。追加は表示上の注記で、称号の有効性を左右しない

Lexicon未公開の現時点では、「NSIDから第三者が独立にスキーマを解決できる」とは主張しません。管理下ドメインを取得したら `_lexicon.<domain>` のDNS TXTと `com.atproto.lexicon.schema` 公開を行います。

## 手動受け渡し

1. Requesterが依頼を自分のPDSへ作成し、共有URLを外部チャネルで告知する。
2. Contributorが成果を自分のPDSへ作成し、表示されたAT-URI・共有URL・定型文をRequesterへ送る。
3. Requesterが成果URLを貼り付ける。Shizukuはsubmission、bounty、StrongRef CID、依頼者DIDを確認する。
4. Requesterは必要に応じて非権威的な`submissionRef`を自分のPDSへ保存する。依頼詳細には、この受信済み提出だけが一覧表示される。
5. RequesterがContributorをsubjectとするcredentialを発行し、共有URLをContributorへ送る。
6. Contributorが証拠チェーンを確認し、本人のPDSへ非権威的な`credentialRef`を保存する。

自動通知はありません。知らない人の依頼を偶然見つける全体一覧もありません。`credentialRef`を保存しなくてもIssuer側のcredentialは有効で、検証できます。

ログイン後の操作は一枚のタブ画面へ詰め込まず、役割と受け渡し方向ごとに独立したURLを持ちます。ブラウザの戻る・進む、ブックマーク、操作ページへの直接移動が可能です。

## 開発

Node.js 22以上とpnpm 10を使用します。

```sh
pnpm install
pnpm dev
pnpm test
pnpm build
```

ローカルOAuthでは `http://127.0.0.1:<port>` を使います。`localhost`はAT Protocolのloopback client制約により自動的にIP形式へ移行します。本番では `/client-metadata.json` が、Shizukuの6コレクションに対する`create`だけを要求します。パスワードは保持せず、セッションはブラウザのIndexedDBに保存されます。

## Shizuku停止後の直接検証

称号のAT-URIを次とします。

```text
at://did:plc:ISSUER/app.shizuku.credential/RKEY
```

1. `https://plc.directory/did:plc:ISSUER` を取得する。
2. DID Documentの `#atproto_pds` にあるHTTPS `serviceEndpoint` を読む。
3. PDSへ直接問い合わせる。

```sh
curl --get 'https://PDS.example/xrpc/com.atproto.repo.getRecord' \
  --data-urlencode 'repo=did:plc:ISSUER' \
  --data-urlencode 'collection=app.shizuku.credential' \
  --data-urlencode 'rkey=RKEY'
```

4. 同じPDS・同じrkeyで `app.shizuku.revocation` を取得する。明示的な`RecordNotFound`だけを未取消と扱う。
5. credentialのsubmissionとbountyを各AT-URIの所有者PDSから取得し、StrongRef CID、同一bounty参照、subjectとsubmission所有DIDの一致を確認する。

これはPDSが現在返している状態を検証するT1手順です。署名済みコミットへの包含証明ではなく、過去に削除されたrevocationも検出できません。

## 安全性と限界

- 非公開の患者単位データ、直接・間接識別子、再識別可能な健康情報をレコードにも成果物参照先にも含めないでください。公表済み論文の集計値・効果量等は利用できます。
- AT Protocolレコードは公開です。削除後も第三者のコピーは回収できません。非公開情報を記入する場所はありません。
- SSRの外部接続はHTTPS限定で、DNS解決後にループバック、private、link-local、CGNAT、予約アドレスを拒否します。リダイレクト先も再検査し、2回・1 MB・総10秒を上限にします。
- レコード文字列はHTMLとして描画しません。成果物リンクは`https`と`doi`だけをリンク化します。
- Phase 0にモデレーションはありません。不適切なAT-URIの描画を拒否できても、PDS上のレコードには影響しません。
- RequesterがIssuerを兼ねる場合、検証ページでは「依頼者発行」と表示します。これはRequesterとIssuerが同じという意味で、Contributor本人による自己授与ではありません。ShizukuはIssuerとsubjectが同じcredentialの発行を拒否します。
- 称号は資格・学位・免許ではなく、貢献の真正性、発行者の信用、保有者の一意性を保証しません。
- PLC directoryはPhase 0の信頼点です。PDSが停止していれば「確認できない」と表示し、「有効」へフォールバックしません。

## 未決事項

`requirements.md` §17の未決事項は実装で推測していません。特に管理下ドメイン、`.well-known/atproto-did` に配置する運用DID、Issuer許可リストの運用者、成果物の推奨保存先は人間の決定が必要です。
<!-- /MAGI -->
