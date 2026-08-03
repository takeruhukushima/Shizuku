<!-- MAGI -->
# ADR 0005: RequesterのPDSに提出受信箱を置く

## 状況

submissionはContributorのPDSにあるため、Requesterのbountyだけから関連submissionを列挙できない。firehoseや中央DBを導入すれば自動発見できるが、Phase 0の運用範囲を超える。一方、URLを毎回貼り付けるだけでは複数提出の比較や後日の審査が難しい。

## 決定

Requesterが外部チャネルで受け取って検証したsubmissionを、`app.shizuku.submissionRef`として自分のPDSへ保存する。依頼詳細はこのコレクションを最大50件列挙し、bountyとsubmissionのStrongRefが整合する項目だけを「受信済みの提出」として表示する。

submissionRefは受信箱用の非権威的なポインタである。称号の証拠チェーン検証は従来どおりcredentialが直接参照するsubmissionとbountyを取得し、submissionRefを参照しない。

## 結果

- Requesterは提出URLから直接審査するか、依頼詳細の受信済み一覧から審査できる。
- 中央DB、firehose、常駐プロセスは増えない。
- 自動通知やネットワーク全体の提出一覧にはならない。RequesterがURLを受け取り、明示的に保存する操作は引き続き必要である。
- OAuthにsubmissionRefのcreate権限が追加されるため、既存セッションには再認可を案内する。
<!-- /MAGI -->
