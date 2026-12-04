# c0mpiled-15: SanFransokyo #3 当日朝に読む要点

記号: [確認済] ページを実際に読んだ、[推測] 根拠からの推論、[未確認] 裏付けのないもの。
一次情報: https://luma.com/tptokyo2026_c0mpiled15 （2026-12-05 朝に閲覧）。過去回の根拠は `02-past-hackathons.md`。

## 1. 優勝するための戦略

1. 審査されるのは 90 秒の動画と GitHub だけ [確認済]。審査員 12 名のうち 6 名はオンライン参加 [確認済] で、動画と README で判断する人が多い [推測]。作り込みより、90 秒で伝わる映像に時間を使う。
2. 作るものは 2 層ある [確認済]。(a) AI エージェントで動く Software Factory（仕様、設計、コード生成、テスト、レビュー、デプロイ、運用監視、保守移行のうち 1 つ以上を自動化）と、(b) その工場で作った YC RFS 向けプロダクト。動画では工場が動く様子と、工場が作ったプロダクトの両方を映す。
3. 課題は狭く具体的に選び、構造的な問題として語る。過去の優勝作品は「誰が何に困っているか」が一文で言えた（ATO Copilot、Nextroots）[確認済]。主催者は「狭い一事例だけを解いて構造に届かない」ことを敗因に挙げている [確認済: https://www.compiled.sh/articles/c0mpiled-7-san-fransokyo ]。
4. 工場は「仕様 → 複数エージェント → 隠しシナリオで検証 → 失敗を戻して自動修正 → デプロイ」の一周を見せる。主催者は c0mpiled-7（2026-03、虎ノ門）の振り返りで「マルチエージェントを使うチームが少ない」と書いた [確認済: 同記事]。審査員 Sean Grove（Linzumi）は「コードは安くなり、制約は人の判断と検証に移った」と述べている [確認済: https://www.ycombinator.com/launches/QuJ-linzumi-team-chat-for-directing-ai-coding-agents ]。StrongDM の Software Factory は、エージェントに見せないシナリオで品質を測る [確認済: https://simonwillison.net/2026/Feb/7/software-factory/ ]。工場の設計を、この 2 点（人の判断を要所に絞ること、生成とは別の検証で品質を示すこと）に合わせる [推測]。
5. 伝え方で差がつく。主催者は「強い技術が伝わらずに負けた」と繰り返し書いている [確認済]。関西回（2026-07）の 2 位は AI 生成の派手な動画を捨て、スライドと英語ナレーションで出した [確認済: https://thinkit.co.jp/article/39600 ]。動画は「課題 → 工場が動く → できたもの → 数字」の順にし、ナレーションをはっきり入れる。
6. 作品を会社の 1 日目として語る。主催の Transpose Platform は創業段階の会社に最初に出資する VC で、c0mpiled を「創業者を早く見つける場」と書いている [確認済: https://transposeplatform.vc ]。ハッカソンで選ばれた人は 12/8 の Founders Day（Garry Tan 登壇、YC 応募を考える創業者向け）に招かれる [確認済: https://luma.com/tptokyo2026_foundersday ]。顧客、なぜ今か、独自データ、日本から世界への広がりを一言ずつ入れる。Garry Tan の講評は「事業の本体は AI 機能ではなく独自データ」[確認済: 関西回、https://thinkit.co.jp/article/39600 ]。詳細は `07-organizer-profile.md`。
7. 2026 年のほかの大会（Anthropic、UiPath、Findy などの主催）も同じ傾向にある。勝者は特定の業務に深く入ったエージェントで、非開発者の専門家が勝つ例が多い。審査で重いのは動くデモと影響で、自律性に加えてガードレールと人へのエスカレーションを見せる作品が評価された [確認済: `06-recent-trends.md`]。
8. 題材は日本の現場に寄せる。RFS の「AI for City Hall」「Plaid for Government Benefits」「AI for the Air-Gapped Economy」は、日本の自治体の申請・審査業務と結びつけると具体的に語れる [推測]。推奨は `05-ideas-and-pitch.md` の案 A（条例が改正されると、職員が仕様の差分を 1 回承認するだけで、許可審査アプリを作り直して再デプロイする工場）。
9. 早く 1 回だけ提出する。c0mpiled-10（ワシントン DC）の優勝者は最初に提出した [確認済]。c0mpiled-10 では会場 Wi-Fi が遅く提出が遅れ、c0mpiled-3 と c0mpiled-17 では動画の再提出で最終版が分からなくなった [確認済: `02-past-hackathons.md`]。18:30 に機能を凍結し、19:30 に受付が始まったらすぐ提出して、再提出はしない。

## 2. 今日のタイムライン（推奨）

| 時刻 | やること |
|---|---|
| 12:00 | 受付。GitHub の repo を公開にする必要があるかを運営に聞く。チームが未定なら 2–4 名で組む（工場・プロダクト・発表を分ける）。アイデアを 12:30 までに 1 つに決める |
| 12:30–14:30 | 持ち込んだ工場の雛形を動かし、仕様ファイルと隠しシナリオを書く |
| 14:30 | オープニング。審査基準、提出先、特別賞をメモする |
| 15:00–18:30 | 工場でプロダクトを作る。発表担当は 17:30 までに台本と数字の根拠をそろえ、審査員に質問する |
| 18:30 | 機能凍結。工場担当が README を書く |
| 18:30–19:20 | 発表担当が 90 秒以内の動画を撮って編集し、YouTube に限定公開で上げる（手順は `08-demo-video.md`） |
| 19:30 | 受付が始まったらすぐ提出する。アップロードはテザリングでもできるようにしておく |
| 20:30 | 締め切り |

## 3. イベントの確定情報

| 項目 | 内容 | 状態 |
|---|---|---|
| 名称 | c0mpiled-15: SanFransokyo #3（世界通算 15 回目、SanFransokyo シリーズ第 3 弾）。Transpose Japan Summit 2026 の一部 | 確認済 |
| 主催 / 共催 | Transpose Platform / Digital Garage・Open Network Lab、DG Incubation | 確認済 |
| テーマ | AI エージェントで動く Software Factory を作り、それで YC の Requests for Startups（Winter 2027）向けのプロダクトを作る。11 の RFS は `01-event.md` | 確認済 |
| 日時 | 2026-12-05（土）12:00–21:30 JST | 確認済 |
| 会場 | DG Dragon Gate（渋谷）。住所は Luma の Google Maps リンクか登録者向け表示で確認 | 会場名は確認済、住所は未確認 |
| 言語 | 英語（チーム内は日本語可） | 確認済 |
| チーム | 2–4 名 | 確認済 |
| 提出物 | 90 秒のデモ動画と GitHub URL（両方必須） | 確認済 |
| 賞金 | 1 位 $3,000、2 位 $1,500、3 位 $500。「Details will be announced」 | 確認済 |
| 審査基準 | 掲載なし。過去回も公開されていない | 未確認 |
| 提出先・動画の形式 | 掲載なし | 未確認 |
| 提供 API・クレジット | 掲載なし（Luma のホストに Stripe Startups がいるが特典の記載なし） | 未確認 |
| 持ち物 | 掲載なし | 未確認 |
| 食事 | 軽食・ドリンクあり | 確認済 |

審査員は 12 名で、YC 出身の創業者が中心、うち 6 名はオンライン参加 [確認済]。名前と各人の関心は `01-event.md`。

## 4. 家を出る前にやること（優先順）

1. Claude Code と Codex を 1 回ずつ起動し、ログイン状態と残りの利用枠を確かめる（手作業）。両方ともこの Mac に入っている [確認済: `claude --version` = 2.1.336、`which codex`]。
2. `gh auth status` が通るか確かめる（手作業）。提出用リポジトリは公開になる前提で、API キーをコミットしないよう `.env` を `.gitignore` に入れる。
3. デプロイ先にログインしておく（手作業）。Vercel CLI と Cloudflare wrangler はこの Mac に入っていない [確認済: `which`]。案 A のデモでは新しい URL を見せるので、Vercel を使う前提で `npx vercel login` を先に済ませる [推測: 1 コマンドで公開 URL が出るため]。
4. YouTube にログインし、短い動画を限定公開で 1 本上げられるか試す（手作業）。録画は CleanShot X、編集は iMovie を使う。どちらもこの Mac に入っている [確認済: `/Applications`]。手順は `08-demo-video.md`。
5. 開発用の private repo（`takeokunn/c0mpiled15`）を clone し、`starter/` で `claude` を対話モードで一度起動して信頼の確認を承認する（手作業）。承認するまで `claude -p` は `.claude/settings.json` の許可リストを無視する [確認済]。事前に作ったコードや設定は持ち込んでよいと操作者から連絡があった（Luma 本文には記載なし [確認済]）。人が決めるのは要件、仕様の差分、隠しシナリオ、デモの凍結、デプロイと push の 5 地点だけにし、ほかは AI に任せる [推測]。手順は `10-human-in-the-loop.md`。README には事前に用意した部分と当日作った部分を分けて書く。
6. 案 C（ネットに出られない現場向けに、ローカルモデルだけで工場を動かす案）を選ぶ可能性があるなら、家の回線でローカルのコード生成モデルを取得しておく（手作業）。いまの Ollama には埋め込みモデル bge-m3 しかない [確認済: `ollama list`]。
7. 英語の 90 秒台本の型を読む（`05-ideas-and-pitch.md`）。
8. 持ち物: 充電器、延長コード、モバイル回線（会場 Wi-Fi が遅かった前例あり）、イヤホンとマイク（ナレーション録音用）。

## 5. 会場で最初に確認すること

- 審査基準と配点、特別賞の有無、提出先と動画の形式（YouTube リンクでよいか）
- 提出する GitHub の repo は公開が必要か、非公開なら審査員を招待できるか
- 提供される API クレジット（2025-11 の SanFransokyo 第 1 弾では OpenAI クレジットが出た [確認済: https://luma.com/whkm8jf2 ]）
- 審査員に 1 人 1 つずつ「何を見るか」を聞く。過去の参加者は審査員へのヒアリングを役立てた [確認済: https://note.com/takuya_t/n/n0d23490e2d72 ]

## 6. 確認できなかったこと

- 今日の審査基準、特別賞、提供 API、持ち物、提出フォームの場所、Discord などの連絡チャネル
- 会場の正確な住所（本文に記載なし）
- 2025-11 回の優勝作品、各回の採点表、優勝作品の技術スタックの詳細
- 審査員 Duncan Ross と Entrepreneur First との関係、Jamison Mercurio の GBrain と Garry Tan のオープンソース GBrain との関係

## ファイル一覧

- `01-event.md` イベント詳細と審査員
- `02-past-hackathons.md` 過去回の優勝作品と勝ちパターン
- `03-theme-tech.md` Software Factory を当日組むための技術メモ
- `04-prep-checklist.md` 準備と当日のチェックリスト
- `05-ideas-and-pitch.md` アイデア 5 案と 90 秒動画の構成
- `06-recent-trends.md` 最近の AI ハッカソンの動向
- `07-organizer-profile.md` 主催・共催企業が求めているもの
- `08-demo-video.md` デモ動画のツールと最短の作り方
- `09-repo-and-claude-setup.md` repo と `.claude/` を用意する進め方への意見、ルールとの関係
- `10-human-in-the-loop.md` 人が決める地点、AI が止まる条件、当日の運用手順
- `starter/` 工場ループの雛形
