# 過去の c0mpiled と勝ちパターン

記号: [確認済] ページを実際に読んだ、[推測] 根拠からの推論、[未確認] 検索結果の抜粋や二次情報のみ。
調査は 2026-12-05 朝。主な出典は主催者の振り返り記事（https://www.compiled.sh/articles/ 配下）で、主催者自身による二次まとめである。

## 結論

- **公式の採点基準はどの回も公開されていない** [確認済: c0mpiled-3, -7, -10, -13, -14, -17 の記事]。関西回はオープニングで基準を説明したが、記事には載っていない [確認済: https://r-rimix.com/archives/c0mpiled_report/ ]。今日もオープニングで聞き取ってメモする。
- 賞の名前は毎回ほぼ同じで、順位賞に加えて「Best Design / Most Beautiful」「Best Engineering / Most Impressive Engineering Lift」「Most Venture-Backable / Most Investable」がある [確認済: c0mpiled-7, 関西回, c0mpiled-13]。今日の Luma には順位賞しか書かれていない [確認済]。特別賞が増える可能性がある [推測]。
- 主催者が繰り返し書いている勝因は、RFS との一致、完成度、伝わりやすさの 3 つ [確認済: c0mpiled-7 記事]。
- 主催者が繰り返し書いている敗因は「技術は強いが伝わらない」「課題の狭い一事例だけを解き、構造的な問題に届いていない」「マルチエージェントを使うチームが想定より少ない」の 3 つ [確認済: https://www.compiled.sh/articles/c0mpiled-7-san-fransokyo ]。

## 回ごとの記録

### 2025-11-12 「Welcome to San Fransokyo」（DG Dragon Gate、今日と同じ会場）

- 4 時間、YC RFS の任意テーマ。賞金 $5k / $2k / $1k と OpenAI クレジット。特別賞は most beautiful、biggest technical accomplishment、most venture backable [確認済: https://luma.com/whkm8jf2 ]
- 審査員は Random Labs、CrustData、Dedalus Labs、Outerport、Lingo.dev など YC 企業の創業者 [確認済: 同上]
- 270 名登録、138 名参加 [確認済: Luma 本ページ]
- 優勝作品は見つからなかった

### 2026-03-08 c0mpiled-7 SanFransokyo（虎ノ門ヒルズ）

出典: https://www.compiled.sh/articles/c0mpiled-7-san-fransokyo [確認済]

- 開発 4 時間弱、動画と GitHub で提出、審査と並行してピッチ
- 1 位 Engram: 会議メモから人物中心のナレッジグラフを作るネットワーキング用の記憶補助（Neo4j + Graphiti）
- 2 位 Noob: Figma・Slack・Linear の中で働く「デザイン責任者」AI
- 3 位 Yaorozu: AI エージェントが現場作業員に「クエスト」を出す（地図、音声案内、AR）
- 特別賞: Mercy（内部告発者向け、機密計算環境で動く AI、Most Venture-Backable）、PM Studio（Best Design）、Origin（自律エージェント群の AI ヘッジファンド、Most Impressive Engineering Lift）
- 主催者の講評: 伝え方で負けた強い技術が多い、構造的な課題に届かない、マルチエージェントの利用が少ない。提出物の完成度とエージェント利用を解析ツールで確認した
- 参加者の振り返り [確認済: https://note.com/takuya_t/n/n0d23490e2d72 ]: 当日結成のチームで MVP を完成できなかった。ビジネス担当が市場調査、資料、英語ナレーション、審査員への直接ヒアリングを担い、エンジニアと分業できたのはよかった

### 2026-04-24 c0mpiled-10 ワシントン DC「AI for Government」

出典: https://www.compiled.sh/articles/c0mpiled-10-dc-ai-for-government [確認済]

- 1 位 ATO Copilot: 政府システムのセキュリティ承認（ATO）を TurboTax のように進めるツール。**1 人で開発し、最初に提出した**（21:05）
- 2 位 TerraTrace.ai: 環境影響評価書の作成を 3 体のエージェントで自動化
- 3 位 BillTrax: 法案の変更履歴（赤線比較）の追跡
- 上位 5 チームが審査員にライブでピッチ。会場 Wi-Fi が遅く提出が 15 分遅れた

### 2026-07-05 関西回（立命館大学 OIC、gstack x gbrain Hackathon #2）

出典: https://www.compiled.sh/articles/gstack-x-gbrain-hackathon-2 、https://thinkit.co.jp/article/39600 、https://r-rimix.com/archives/c0mpiled_report/ [確認済]

- 開発 5 時間、YC RFS Summer 2026。仕様からデモまでの流れで、GStack と GBrain の考え方を使う。審査時に各チーム 2 分ピッチ。252 名応募、183 名参加。Garry Tan が来場
- トラック: Company Brain、GStack x GBrain、Software for Agents、Dynamic Software Interfaces
- 1 位 KashinAI: 画面の文脈（OCR、スクリーンショット、アクセシビリティ情報）を読み、作業を進める一文を提案する macOS アシスタント。自己改善ループつき
- 2 位 Nextroots（SenpAI）: 設計変更が過去の不具合を繰り返しそうなときに設計者へ警告する製造業向けエージェント
- 3 位 Expert OS: エージェントのアプリストアと人材市場
- Nextroots の勝因（Think IT 記事）: 誰もが分かる具体的な課題を選んだ。AI で作った見栄えのよい動画は課題が伝わらないので捨て、スライドと英語ナレーションで締め切り 15 分前に提出した。Garry Tan の講評は「事業の本体は AI 機能ではなく独自データ」
- 審査員の Sean Grove と Jamison Mercurio はこの回にも関わっている [推測: 調査エージェントの報告。本人の参加記録は未読]

### 2026-07-25 c0mpiled-13 サンフランシスコ

出典: https://www.compiled.sh/articles/c0mpiled-13-startup-school-hackathon-ii [確認済]

- 1 位 Plop: 部屋の写真から、実際に買える家具を使ったデザイン案を作る
- 2 位・Most Venture-Backable Cambrian: 遺伝的アルゴリズムと強化学習で EC ストアの変種を進化させる
- 3 位 Airlock: エージェント向け MCP セキュリティプロキシ
- スポンサー API の利用が多い（25 件中 14 件が Hexclave を使用）。6 チームが当日中に有料顧客候補を見つけたと報告

### 2026-10 c0mpiled-14 UC Berkeley / 2026-11-09 c0mpiled-17 ソウル

出典: https://www.compiled.sh/articles/c0mpiled-14-uc-berkeley 、https://www.compiled.sh/articles/c0mpiled-17-seoul [確認済]

- c0mpiled-14 1 位 TerraSwarm: 安価な地上ロボットが山火事のホットスポットを地図に送る
- c0mpiled-17 1 位 FrontierOcean: 海上データセンター向けの AI 開発者。審査員は YC GP の Jon Xu、Sina Matian（今日の Luma ホストにもいる）、Circleback 創業者など。講評は「ドメイン知識と細部」。動画の再提出が多く、どれが最終版か分かりにくかった

### 番号の食い違い

compiled.sh の一覧では「c0mpiled-15」は Penn State の回として載っている [確認済: https://www.compiled.sh/builders 前半のみ]。今日の Luma は「c0mpiled-15」と名乗っている。番号は出典ごとに一致しないので、回の特定には日付と都市を使う。

## 勝った作品の共通点

1. 「誰が、何に困っていて、どう解くか」が一文で言える、狭く具体的な課題（ATO Copilot、Nextroots、Engram）[確認済]
2. 組織の知識を貯める仕組み（Company Brain、ナレッジグラフ）か、エージェント基盤そのもの（Airlock、RoboTIDE）[確認済]。今日も評価されるかは [推測]
3. 作り込んだ映像より、動くデモと明瞭なナレーション [確認済: Nextroots、c0mpiled-10]
4. 独自データ、実在の顧客、投資対象としての筋の良さ（Garry Tan の講評、c0mpiled-13 の顧客発見）[確認済]
5. 1 人か少人数でも勝てる（ATO Copilot は 1 人）[確認済]。ビジネスとエンジニアの混成チームが分業しやすい [確認済: 参加者の振り返り]
6. 地図、群れ、ロボットなど目で分かるデモが上位に入りやすい [確認済: TerraSwarm、Tideline、Field Commander]

## 失敗パターン

- 技術は強いが伝わらない（c0mpiled-7）
- 課題の狭い一事例だけを解いて、構造的な問題に届かない（c0mpiled-7）
- MVP が完成しない（c0mpiled-7 参加者）
- 情報を集めすぎて方針が揺れる（Think IT）
- AI 生成の派手な動画で課題が伝わらない（Nextroots が回避した例）
- 動画の再提出を繰り返し、最終版が分からなくなる（c0mpiled-3、-17）。長い説明文は審査を遅くする（c0mpiled-3）
- 会場 Wi-Fi が遅く、提出が遅れる（c0mpiled-10）

## 見つからなかったこと

- 2025-11 回の優勝作品
- どの回の採点表
- 優勝作品の GitHub と詳しい技術スタック（記事に書かれていない）
- c0mpiled-1, 2, 4, 5, 8, 9, 11, 12, 16, 18 の詳細
