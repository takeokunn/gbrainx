# 主催・共催企業が求めているもの

記号: [確認済] ページを実際に読んだ、[推測] 根拠からの推論、[未確認] 検索の抜粋のみ。
閲覧は 2026-12-05。Luma ページには公開日の表示がないため、年月はイベントや発表の日付で書いた。

## 結論

- **主催の Transpose Platform は創業期の会社に最初に出資する VC** [確認済: https://transposeplatform.vc ]。c0mpiled は「創業者を早く見つける」ための場と自ら書いている [確認済: 同]。審査で勝つ作品は「道具のデモ」より「会社の最初の 1 日目」に見えるもの [推測]。
- **ハッカソンから選ばれた人は 12/8 の Transpose Founders Day に招かれる** [確認済: https://luma.com/tptokyo2026_foundersday ]。Founders Day は YC への応募を考える創業者向けで、Garry Tan の対談と、審査員 Sean Grove の「Scaling from Japan」がある [確認済: 同]。今日の作品はそのまま創業の話として語れるものを選ぶ。
- **合言葉は「最初から世界向け」** [確認済: Founders Day の標語 "Build for the world from day one"]。日本の課題から始めても、米国や他国に広げる道を一言入れる [推測]。
- **スポンサーの API を使う義務は見つからなかった** [確認済: Luma に記載なし]。Stripe と Circleback の API は、プロダクトが自然に必要とする場合だけ使う [推測]。

## 各社の概要

### Transpose Platform（主催）

- 自己紹介: 創業段階の VC。「証拠を待たずに早い段階で一緒に作る」「案件を狩るのではなく、カテゴリーを定義する会社を育てる」。次世代のベンチャーの仕組み、アクセラレーター、そこから生まれる会社に投資する [確認済: https://transposeplatform.vc 、2026-12 閲覧]
- 投資先のロゴに Groq、Wayve、Owner.com、Sunbit、MoneyView、Xanadu [確認済: 同]
- c0mpiled はサンフランシスコ、東京、アブダビ、バンガロールで開催 [確認済: 同]
- 人: 創業者 Alex Bangash、パートナー James Tan [確認済: Founders Day ページ]。日本の窓口 Kyosuke Togami [確認済: Luma]。Hal Morimoto は日本の IR 担当 [未確認: 検索の抜粋]
- 関西回（2026-07）の勝者には YC パートナーとの面談が付いたという情報がある [未確認: 検索の抜粋]

### Digital Garage / Open Network Lab / DG Incubation（共催）

- Open Network Lab 第 32 期: 2026-12 中旬〜2027-03 下旬、Demo Day は 2027-03 下旬。重点は AI・データ、SaaS、フィンテック、セキュリティ、リーガルテック・ガブテック、暗号資産。累計 164 社、63.0% が次の資金調達に進んだ。参加の条件は Onlab Fund II からの出資。AWS 最大 $25k、OpenAI 最大 $30k のクレジット、渋谷とサンフランシスコの拠点 [確認済: https://onlab.jp/en/programs/onlab/ ]
- Onlab の選考は「3 か月以内の試作品か、目に見える進捗」を求める [確認済: 同]
- Digital Garage の投資・インキュベーション部門は生成 AI に注力し、サンフランシスコ拠点の GenLab というスタートアップスタジオを持つ。フィンテックと DX への投資を日本、アジア、北米で行う [確認済: https://www.garage.co.jp/en/business/global-investment-incubation/ ]
- DG Incubation は Onlab 卒業生を中心に投資する VC [確認済: Luma 本文]

### Lumilinks（コミュニティパートナー）

- 2025-03 設立の東京の会社。デザイン主導のコミュニティ、AI ワークフロー、広報・採用支援 [未確認: 検索の抜粋]
- 11/26 のチーム作りの事前イベントで「What is a Software Factory」の講演をした [未確認: https://luma.com/qoes9vkg の抜粋]。主催側の Software Factory の定義が分かる資料なので、会場で資料の有無を聞く価値がある

### Stripe Startups（Luma のホスト）

- このハッカソン向けの特典やクレジットは見つからなかった [確認済: Luma に記載なし]
- Stripe は 2026 年に、エージェントがサービスを調達して支払う「Stripe Projects」、エージェント向けの決済（Agentic Commerce Suite）、MCP サーバーなどを発表した [未確認: 検索の抜粋 https://stripe.com/blog/everything-we-announced-at-sessions-2026 、2026-04]

### Circleback（審査員 2 名とホスト）

- YC 出資の AI 議事録サービス。API、MCP、CLI は無料プランを含む全プランに付くと自社ブログに書いている [確認済: https://circleback.ai/blog/best-free-ai-meeting-notes-app 、2026 年]
- c0mpiled と API 利用を結びつける記述は見つからなかった

## 主催者に刺さる作品の条件（すべて推測）

1. **RFS を 1 つ選び、会社として語れる**: 顧客、なぜ今か、独自データ。工場は手段で、答えるのは RFS。根拠は Transpose の「創業段階に最初に出資する」立場と、Garry Tan の「事業の本体は独自データ」という講評（`02-past-hackathons.md`）
2. **工場が 90 秒で見える**: 複数の SDLC 段階が動き、テスト、レビュー、デプロイの証拠があり、リポジトリが動く。根拠は 8 段階の明示と、Onlab の「動く試作品」重視
3. **最初から世界向け**: 日本の課題を米国や他国の同じ課題につなげる。YC の RFS は米国の課題として書かれている（例: AI for City Hall は米国の市役所の許可）[確認済: `01-event.md`]
4. **Onlab の重点分野と重なる**: ガブテック、フィンテック、セキュリティ、AI・データ。RFS の Plaid for Government Benefits、AI for City Hall、Wall Street for the Physical Buildout と重なる
5. **7 時間、2–4 人で動くデモまで到達できる範囲**

## 避けるべき作品（すべて推測）

- RFS とのつながりも最終顧客もない、汎用の AI コーディング支援や IDE 拡張（テーマの後半を満たさない）
- 最終プロダクトのない、工場だけの作品
- Stripe や Circleback の API を見せるだけの作品（スポンサー賞の記載がなく、審査員は YC 出身の創業者）
- スライドやモックだけで、動くリポジトリがない作品
- 日本の国内事情だけで閉じ、海外に広がる道がない作品
- 暗号資産が主役の作品（Digital Garage の部門ページに記載がない。弱い根拠）

## アイデアへの反映

`05-ideas-and-pitch.md` の案 A に「米国の市役所への展開」の一言と、Founders Day につながる創業の語り方を加えた。

## 調べられなかったこと

- 採点基準、賞の意図についての主催者の説明
- Transpose のブログや発表、c0mpiled と日本の創業者についての主催者の発言（Luma 以外）
- Sina Matian、Jacob Yeum、Jian Shen の経歴
- Lumilinks、DG Incubation、Stripe の詳細（検索の抜粋のみ）
