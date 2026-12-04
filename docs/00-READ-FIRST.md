# c0mpiled-15: SanFransokyo #3 当日朝に読む要点

記号: [確認済] ページを実際に読んだ、[推測] 根拠からの推論、[未確認] 裏付けのないもの。
一次情報: https://luma.com/tptokyo2026_c0mpiled15 （2026-12-05 朝に閲覧）。イベントの確定情報は `01-event.md`、過去回の根拠は `02-past-hackathons.md`。

## 1. 優勝するための戦略

1. 審査されるのは 90 秒の動画と GitHub だけ [確認済]。審査員 12 名のうち 6 名はオンライン参加 [確認済] で、動画と README で判断する人が多い [推測]。90 秒で伝わる映像に時間を使う。
2. 作るものは 2 層ある [確認済]。(a) AI エージェントで動く Software Factory と、(b) その工場で作った YC RFS 向けプロダクト。動画では両方を映す。
3. 課題は狭く具体的に選び、構造的な問題として語る。過去の優勝作品は「誰が何に困っているか」が一文で言えた（ATO Copilot、Nextroots）[確認済]。主催者は「狭い一事例だけを解いて構造に届かない」ことを敗因に挙げている [確認済: https://www.compiled.sh/articles/c0mpiled-7-san-fransokyo ]。
4. 工場は「仕様 → 複数エージェント → 隠しシナリオで検証 → 失敗を戻して自動修正 → デプロイ」の一周を見せる。主催者は c0mpiled-7 の振り返りで「マルチエージェントを使うチームが少ない」と書いた [確認済: 同記事]。審査員 Sean Grove（Linzumi）は「コードは安くなり、制約は人の判断と検証に移った」と述べている [確認済: https://www.ycombinator.com/launches/QuJ-linzumi-team-chat-for-directing-ai-coding-agents ]。StrongDM の Software Factory は、エージェントに見せないシナリオで品質を測る [確認済: https://simonwillison.net/2026/Feb/7/software-factory/ ]。工場の設計を、人の判断を要所に絞ることと、生成とは別の検証で品質を示すことに合わせる [推測]。
5. 主催者は「強い技術が伝わらずに負けた」と繰り返し書いている [確認済]。関西回（2026-07）の 2 位は AI 生成の派手な動画を捨て、スライドと英語ナレーションで出した [確認済: https://thinkit.co.jp/article/39600 ]。動画は「課題 → 工場が動く → できたもの → 数字」の順にし、ナレーションを入れる。
6. 作品を会社の 1 日目として語る。主催の Transpose Platform は創業段階の会社に最初に出資する VC で、c0mpiled を「創業者を早く見つける場」と書いている [確認済: https://transposeplatform.vc ]。ハッカソンで選ばれた人は 12/8 の Founders Day（Garry Tan 登壇、YC 応募を考える創業者向け）に招かれる [確認済: https://luma.com/tptokyo2026_foundersday ]。顧客、なぜ今か、独自データ、日本から世界への広がりを一言ずつ入れる。Garry Tan の講評は「事業の本体は AI 機能ではなく独自データ」[確認済: 関西回、https://thinkit.co.jp/article/39600 ]。詳細は `07-organizer-profile.md`。
7. 2026 年のほかの大会も同じ傾向で、勝者は特定の業務に深く入ったエージェント、審査で重いのは動くデモと影響、ガードレールと人へのエスカレーションを見せる作品が評価された [確認済: `06-recent-trends.md`]。
8. 題材は日本の現場に寄せる。RFS の「AI for City Hall」「Plaid for Government Benefits」「AI for the Air-Gapped Economy」は、日本の自治体の申請・審査業務と結びつけると語りやすい [推測]。推奨は `05-ideas-and-pitch.md` の案 A（条例が改正されると、職員が仕様の差分を 1 回承認するだけで、許可審査アプリを作り直して再デプロイする工場）。
9. 早く 1 回だけ提出する。c0mpiled-10 の優勝者は最初に提出した [確認済]。c0mpiled-10 では会場 Wi-Fi が遅く提出が遅れ、c0mpiled-3 と c0mpiled-17 では動画の再提出で最終版が分からなくなった [確認済: `02-past-hackathons.md`]。18:30 に機能を凍結し、19:30 に受付が始まったらすぐ提出して、再提出はしない。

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

## 3. 家を出る前の確認結果

チェックリストは `04-prep-checklist.md`。ここには確認結果と、そこに載らない前提だけを置く。

- Claude Code 2.1.336 と Codex はこの Mac に入っている [確認済: `claude --version`、`which codex`]。wrangler は入っていないので `npx` で使う [確認済: `which`]。CleanShot X と iMovie は入っている [確認済: `/Applications`]。
- 提出用リポジトリは公開になる前提で、`.env` を `.gitignore` に入れてから最初のコミットをする。API キーをコミットしない。
- Ollama には埋め込みモデル bge-m3 しかない [確認済: `ollama list`]。案 C（ローカルモデルだけで動かす工場）を選ぶなら、家の回線でコード生成モデルを取得する。
- repo の最上位で `claude` を対話モードで一度起動して信頼の確認を承認するまで、`claude -p` は `.claude/settings.json` の許可リストを無視する [確認済]。
- 事前に作ったコードや設定は持ち込んでよいと操作者から連絡があった（Luma 本文には記載なし [確認済]）。提出時は public repo（`takeokunn/c0mpiled15-submission`、名前は後で変える）へ清書し、README に事前に用意した部分と当日作った部分を分けて書く。手順は `.claude/skills/publish-submission/SKILL.md`。開発用の private repo は `takeokunn/c0mpiled15`。
- 人が決めるのは要件、仕様の差分、隠しシナリオ、デモの凍結、デプロイと push、清書と URL の確定の 6 地点だけにし、ほかは AI に任せる [推測]。手順は `10-human-in-the-loop.md`。

## 4. 会場で最初に確認すること

- 審査基準と配点、特別賞の有無、提出先と動画の形式（YouTube リンクでよいか）
- 提出する GitHub の repo は公開が必要か、非公開なら審査員を招待できるか
- 提供される API クレジット（2025-11 の SanFransokyo 第 1 弾では OpenAI クレジットが出た [確認済: https://luma.com/whkm8jf2 ]）
- 審査員に 1 人 1 つずつ「何を見るか」を聞く。過去の参加者は審査員へのヒアリングを役立てた [確認済: https://note.com/takuya_t/n/n0d23490e2d72 ]

## ファイル一覧

- `01-event.md` イベントの確定情報、未確認事項、RFS 11 テーマ、審査員
- `02-past-hackathons.md` 過去回の優勝作品と勝ちパターン
- `03-theme-tech.md` Software Factory の定義と、当日使うエンジンの要点
- `04-prep-checklist.md` 準備と当日のチェックリスト
- `05-ideas-and-pitch.md` アイデア 5 案と 90 秒動画の構成
- `06-recent-trends.md` 最近の AI ハッカソンの動向
- `07-organizer-profile.md` 主催・共催企業が求めているもの
- `08-demo-video.md` デモ動画のツールと最短の作り方
- `09-repo-and-claude-setup.md` repo と `.claude/` を用意する進め方への意見、ルールとの関係
- `10-human-in-the-loop.md` 人が決める地点、AI が止まる条件、当日の運用手順
- repo の最上位の `CLAUDE.md`、`.claude/`、`factory/`、`spec/`、`scenarios/` 工場ループ。`app/` は別の session が作るアプリ。`publish/` は提出時の清書の仕組み
