---
name: hackathon-brief
description: c0mpiled-15 の規則、提出物、テーマ、審査員、評価の観点、題材の候補を、確認済・推測・未確認の区別を付けて引くための要約。/kickoff、/pitch、judge が読む。公開しない
---

# hackathon-brief

記号は、[確認済] がページを読んだもの、[推測] が推論、[未確認] が裏付けのないもの。引くときに記号を変えない。2026-12-05 の朝に調べた。14:30 のオープニングで新しい事実が出たら、人が Reinloom で送った文面をオーケストレーターが一字も変えずに `factory/profile.json` の `submission` に書き写す。その 1 通を承認とする。この表は書き換えない。

一次情報: https://luma.com/tptokyo2026_c0mpiled15

## 規則と提出物

| 事項 | 内容 | 状態 |
| --- | --- | --- |
| 日時 | 2026-12-05 12:00–21:30 JST。14:30 オープニング、19:30 提出受付、20:30 締め切り | 確認済 |
| 言語 | 英語。チーム内の議論は日本語でよい | 確認済 |
| チーム | 2〜4 名 | 確認済 |
| 提出物 | 90 秒のデモ動画と GitHub の URL。両方必須 | 確認済 |
| 審査基準、提出先、動画の形式、repo の公開の要否 | 記載なし | 確認済（記載がないこと） |
| 事前に作ったコードの持ち込み | 主催者の規則に記載なし。操作者が使ってよいと判断した | 確認済（操作者の連絡） |
| 賞 | 1 位 $3,000、2 位 $1,500、3 位 $500 | 確認済 |
| スポンサーの API を使う義務 | 記載なし | 確認済 |

## 会場で最初に確かめること

- 審査基準と配点、特別賞の有無（過去の回には Best Design、Best Engineering、Most Venture-Backable があった [確認済: https://www.compiled.sh/articles/c0mpiled-7-san-fransokyo ]）
- 提出先と動画の形式（YouTube のリンクでよいか）
- 提出する repo は公開が必要か
- 提供される API のクレジット

## テーマ

- AI エージェントで動く Software Factory を作り、その工場で YC の Requests for Startups（RFS）のプロダクトを作る。SDLC の 8 段階（仕様、設計、コード生成、テスト、レビュー、デプロイ、運用、保守）のうち 1 つ以上を自動化する [確認済]。
- RFS は 11 題（https://www.ycombinator.com/rfs ）: Abundant Space Access、The $15-an-Hour Expert、Robots Made in America、LLMs That Write Well、Plaid for Government Benefits、Wall Street for the Physical Buildout、Vertical Foundation Models、AI for City Hall、Data Center Supply Chain、AI for the Air-Gapped Economy、Own Your Intelligence [確認済]。

## 審査員と主催者

- 審査員は 12 名で、6 名はオンライン [確認済]。動画と README だけで判断する人が多い [推測]。
- Sean Grove（Linzumi）は「コードは安くなり、制約は人の判断と検証に移った」と述べている [確認済: https://www.ycombinator.com/launches/QuJ-linzumi-team-chat-for-directing-ai-coding-agents ]。人の判断の地点と、生成とは別の検証を見せる [推測]。
- 主催の Transpose Platform は創業段階の会社に最初に出資する VC で、c0mpiled を創業者を見つける場と書いている [確認済: https://transposeplatform.vc ]。作品を会社の 1 日目として語る（最初の顧客、なぜ今か、独自データ、日本から世界への広がり）[推測]。
- Garry Tan の過去の講評は「事業の本体は AI 機能ではなく独自データ」[確認済: https://thinkit.co.jp/article/39600 ]。

## 評価の観点（推測）

審査基準は公開されていない。judge はこの 5 点で採点する。すべて [推測]。

| 観点 | 問い |
| --- | --- |
| J1 課題 | 誰が何に困っているかが最初の 10 秒で 1 文で分かるか。RFS の題名を言っているか |
| J2 工場 | 仕様から検証済みのデプロイまでの 1 周が見えるか。人の判断の地点が明示されているか |
| J3 検証 | 生成とは別の仕組み（隠しシナリオ）で品質を示し、数字の出所がたどれるか |
| J4 会社 | 最初の顧客、なぜ今か、独自データ、日本から世界への広がりを言っているか |
| J5 誠実さ | 事前に作った部分と当日作った部分を分けて申告しているか。弱点を 1 つ言っているか |

## 避けること

- 10 秒たってもプロダクトが出ない動画、AI 生成の派手な映像で課題が伝わらない動画 [確認済: https://www.compiled.sh/articles/c0mpiled-7-san-fransokyo ]
- 動画の再提出。最終版が分からなくなった前例がある [確認済: https://www.compiled.sh/articles/c0mpiled-17-seoul ]
- 課題の狭い一事例だけを解き、構造的な問題に届かない作品 [確認済: c0mpiled-7 の記事]
- 工場だけで最終プロダクトがない作品、RFS と結びつかない汎用の開発支援 [推測]

## 題材の候補

すべて [推測]。推奨は A。

| 案 | RFS | 工場が回すこと | 見せ場 |
| --- | --- | --- | --- |
| A 条例に追従する許可審査の工場 | AI for City Hall | 条例の改正を仕様の差分にし、職員の 1 回の承認のあと、審査アプリ（申請の不足と違反を根拠条文つきで返す）を作り直して再デプロイする | 条例を 1 条変える、差分を承認する、合格数が 7/10 から 10/10 になる、新しい URL で改正後の指摘が出る |
| B 給付データ連携の自己修復 | Plaid for Government Benefits | 模擬の行政サイトの変化を検知し、連携コードを作り直す | サイトの構造を変えると監視が赤になり、工場が直して緑に戻る |
| C 閉域網で動く工場 | AI for the Air-Gapped Economy | すべての段階をローカルのモデルで回す | 回線を切ってから工場を走らせる。この Mac の Ollama には埋め込みモデルしかない [確認済] |
| D 専門家の手順書をアプリにする | The $15-an-Hour Expert | 手順書を仕様にし、確認アプリを作る | 構造は A と同じ |

- A の題材は許可 1 種類に絞る（例: 屋外広告物、道路占用）。隠しシナリオは条文から作った架空の申請 10 件ほど。独自データは自治体ごとの過去の申請と判断の記録。
- A と似た先行作品に、住宅許可の支援ツール CrossBeam（2026 年の Anthropic 主催ハッカソンの 1 位）がある [確認済: https://claude.com/blog/meet-the-winners-of-our-built-with-opus-4-6-claude-code-hackathon ]。違いは改正に追従してツールを作り直すことと、検証の数字を見せること。
