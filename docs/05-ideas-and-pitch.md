# アイデア 5 案と 90 秒動画の構成

各案は「工場（Software Factory）」と「工場が作るプロダクト（YC RFS 向け）」の組。RFS の名前は YC の Winter 2027 ページの表記 [確認済: https://www.ycombinator.com/rfs ]。案の評価はすべて [推測]。

## 選び方

比べた 5 点（根拠は `02-past-hackathons.md`、`06-recent-trends.md`、`07-organizer-profile.md`）。

- 課題が一文で言え、困っている人が具体的
- 工場の一周（仕様 → 生成 → 検証 → 修正 → デプロイ）が 90 秒で見える
- 独自データや事業性を一言で言える
- 7 時間で動く
- 会社の 1 日目として語れ、日本から世界に広がる

避ける作品は `07-organizer-profile.md` の「避けるべき作品」に従う。

| 案 | RFS | 伝わりやすさ | 工場の見えやすさ | 作りやすさ | 推奨 |
|---|---|---|---|---|---|
| A 条例追従の許可審査工場 | AI for City Hall | 高 | 高 | 中 | ◎ |
| B 自己修復する給付データ連携工場 | Plaid for Government Benefits | 中 | 高 | 中 | ○ |
| C 閉域網で動く工場 | AI for the Air-Gapped Economy / Own Your Intelligence | 高 | 中 | 低（モデル品質と事前ダウンロード次第） | △ |
| D 専門家の手順書をアプリにする工場 | The $15-an-Hour Expert | 中 | 中 | 高 | ○ |
| E データセンター部材の調達監視工場 | Data Center Supply Chain | 低 | 中 | 中 | △ |

## 案 A（推奨）: 条例が変わると、審査アプリを作り直す工場

- 課題: 自治体の窓口職員は、申請書が条例や要綱に合っているかを手で確認している。改正のたびに確認手順とシステムを直す必要がある [推測: 一般的な業務像。改正の頻度や処理件数などの数字は当日調べて差し替える]
- 工場の段階:
  1. 仕様: 条例・要綱の文書から、確認ルールと受け入れ条件を `spec/SPEC.md` に起こす
  2. 承認: 職員（デモではチームの 1 人）が仕様の差分を 1 回だけ承認する。人の判断はここに絞る
  3. 生成: 審査アプリ（申請データを入れると、不足と違反を根拠条文つきで返す）を作る
  4. 検証: 隠しシナリオ（生成エージェントには見せない申請例と正解）で合否を測る
  5. 修正: 落ちたシナリオを生成エージェントへ戻し、通るまで回す
  6. デプロイ: 合格したら新しい URL に公開する
- 隠しシナリオ: 今日は条文から架空の申請例を 10 件ほど作り、改正後の正解はチームが書く。実際の事業では自治体の過去の申請と判断の記録がシナリオになる
- 見せ場: 条例の 1 条を書き換える → 職員が仕様の差分を承認 → 工場のログ → 改正前のアプリは改正後のシナリオに 7/10 → 工場が直して 10/10 → 新しい URL で、改正後のルールで不備を指摘する画面。コードには人が触らない
- 独自データ: 自治体ごとの過去の申請と判断の記録が貯まるほど、隠しシナリオが増えて精度が上がる
- 世界への広がり: RFS「AI for City Hall」は米国の市役所の許可が題材 [確認済]。「日本の自治体で始め、同じ工場を米国の市の条例に向ける」と言える。Transpose は「最初から世界向け」を掲げる [確認済: `07-organizer-profile.md`]
- 会社としての語り方: 最初の顧客（どの自治体のどの課か）、なぜ今か（条例改正の頻度、職員不足）、独自データ
- 差別化: 2026 年の Anthropic 主催ハッカソン 1 位 CrossBeam は住宅許可の支援ツールだった [確認済: https://claude.com/blog/meet-the-winners-of-our-built-with-opus-4-6-claude-code-hackathon ]。こちらは改正に追従してツールを作り直す工場で、検証の数字を見せる点が違う
- 題材: 1 種類の許可に絞る（例: 屋外広告物の許可、道路占用の許可）。12:30 にアイデアを決めたら、対象の条例を公開ページから取る
- 審査員との接点: Sean Grove の「コードは安くなり、制約は人の判断と検証に移った」[確認済: `01-event.md`] には、承認 1 回と隠しシナリオで答える。Garry Tan の「事業の本体は独自データ」[確認済: `02-past-hackathons.md`] には、申請記録が貯まる話で答える

## 案 B: 行政サイトが変わっても壊れない給付データ連携の工場

- 課題: 給付の申請には収入や住民情報の証明が要る。行政サイトからデータを取る連携は、サイトが変わると壊れる
- 工場: 監視（運用）→ 失敗検知 → 連携コードの再生成 → テスト → 再デプロイを自動で回す
- 見せ場: 模擬の行政サイトの HTML 構造を変える → 監視が赤 → 工場が直して緑
- 注意: 実在の行政サイトへの自動アクセスは避け、模擬サイトで見せる

## 案 C: ネットに出られない現場で動く工場

- 課題: 防衛、金融、自治体の閉域網（LGWAN など）では外部の AI を使えない
- 工場: すべての段階をローカルのオープンウェイトモデルで回す
- 見せ場: Wi-Fi を切ってから工場を走らせる
- 注意: ノート PC のモデルではコード生成の質が落ちる。事前にモデルの取得が要る。この Mac の Ollama には埋め込みモデルしかない [確認済: `ollama list`]

## 案 D: 専門家の手順書を、非専門家が使えるアプリにする工場

- 課題: 介護報酬の請求確認や税の書類確認など、専門知識の要る確認作業を、時給の安い担当者でもできるようにする
- 工場: 専門家の手順書を仕様にし、確認アプリとテストを作る。専門家は「判断の受信箱」で要所だけ承認する（Linzumi の decision inbox と同じ考え方 [確認済]）
- 注意: 構造は案 A と同じ。題材の分かりやすさで選ぶ

## 案 E: データセンター部材の納期リスクを監視する工場

- 課題: 大型変圧器の納期が 3 年に延びている [確認済: YC RFS の引用]
- 工場: 部材ごとの公開情報の取得と、リスク表示のダッシュボードを生成・監視する
- 注意: 課題の切実さを審査員に伝えにくい

## 90 秒動画の構成（英語）

過去の失敗（背景説明が長い、AI 生成の派手な映像で課題が伝わらない）を避け、最初の 10 秒でプロダクトを出す。

| 秒 | 画面 | ナレーション（案 A の例） |
|---|---|---|
| 0–10 | 審査アプリが申請書の不備を根拠条文つきで指摘する画面 | "City hall clerks in Japan check every permit application against local ordinances by hand. When an ordinance changes, the checking process breaks." |
| 10–25 | 工場の全体図（仕様 → 承認 → 生成 → 隠しシナリオ → デプロイ） | "We built a software factory. Its input is the ordinance. Its output is a deployed checking app, verified by hidden scenarios the builder agents never see." |
| 25–60 | 実演（早回し可）: 条例を 1 条変える → 仕様の差分を承認 → ログ → 合格数 7/10 → 10/10 → 新しい URL | "Watch: we amend one clause. A clerk approves one spec change, and no human touches the code. The factory rebuilds the app, fails three scenarios, fixes itself, and redeploys." |
| 60–75 | 改正後の審査結果（根拠条文つき） | "The clerk now gets the missing items, each with the clause it comes from." |
| 75–90 | 数字、弱点、次の一手 | "One permit type, rebuilt and verified in N minutes. Today it covers one permit type. Every city that uses it adds scenarios, so the factory gets more accurate. Next: every permit type in one Japanese city, then US city halls." |

N は当日に測った工場の所要時間。この例のナレーションは 131 語で、ゆっくり話して 90 秒に収まる [推測]。

### 動画で気をつけること

- 早回しした部分は画面に「4x」などと出す
- 当日作った部分と事前の雛形を README で区別する（曖昧さは失点の理由に挙がっている [確認済: `06-recent-trends.md`]）
- 字幕を付ける（オンライン審査員が音なしで見る可能性 [推測]）
- 提出は 1 回だけ。再提出で最終版が分からなくなった前例がある [確認済]

## README の構成（GitHub 提出用）

1. 一文の説明と 90 秒動画へのリンク
2. 解く課題と利用者
3. 工場の図と、自動化した SDLC の段階（8 段階のどれか）
4. 動かし方（1 コマンド）
5. 隠しシナリオの合格数などの数字
6. 当日作った部分と事前に用意した部分
7. チームと役割
