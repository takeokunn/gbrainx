# repo と `.claude/` を用意して人が承認しながら開発する案

記号: [確認済] ページかこの Mac で実際に確かめた、[推測] 根拠からの推論、[未確認] 確かめていない。
一次情報: https://luma.com/tptokyo2026_c0mpiled15 （2026-12-05 朝に閲覧）。

## 持ち込みのルール

事前に作ったコードや設定は持ち込んでよい、と操作者から連絡があった（2026-12-05 朝）。Luma の本文には許可も禁止も書かれていない [確認済]。

## 結論

賛成する。次の形を勧める [推測]。

- 開発用の private repo（`takeokunn/c0mpiled15`）は作成済みで、工場の雛形と `.claude/` の設定は `starter/` に入っている。当日は `starter/` で Claude Code を起動して開発する。提出する GitHub の URL に準備メモ（審査員の調査など）を含めたくなければ、`starter/` だけを新しい repo に写して提出する [推測]
- プロダクトのコードは当日に工場で作る。工場がプロダクトを作る様子が動画の中心になるため
- 人が承認する地点は 5 つ（要件、仕様の差分、隠しシナリオ、デモの凍結、デプロイと push）に絞る。コードの編集ごとには承認しない。詳細は `10-human-in-the-loop.md`
- README に「事前に用意した部分」と「当日作った部分」を分けて書く。区別のあいまいさは失点の理由に挙がっている [確認済: `06-recent-trends.md`]

この形はテーマ（AI エージェントで動く Software Factory）と、審査員 Sean Grove の「制約は人の判断と検証に移った」[確認済: `01-event.md`] に重なる。承認の地点を絞った設計を、動画と README で工場の特徴として見せられる。

## ルールとの関係

| 確かめたこと | Luma の記載 | 状態 |
|---|---|---|
| 事前に作ったコードや雛形の持ち込み | 記載なし。操作者の連絡では持ち込んでよい | Luma は確認済（記載なし）、許可は操作者の連絡 |
| 開発を始めてよい時刻 | 「12:00 受付開始。チーム作りや開発を自由に始められます」。14:30 のオープニングのあとに公式のチーム作りの時間がある | 確認済 |
| AI コーディング支援の利用 | 利用を制限する記載はない。テーマが「AI エージェントを活用した Software Factory」で、SDLC の段階に「コード生成・AI エージェントの活用」がある | 確認済 |
| 提出する repo の条件 | 「90 秒のデモ動画と GitHub の URL（両方必須）」だけ。公開か非公開か、コミットの時刻の条件は書かれていない | 確認済 |
| 審査基準と減点の条件 | 記載なし。過去回も公開されていない | 未確認（`02-past-hackathons.md`） |

GitHub の repo は審査員が見られる必要がある [推測]。公開にするか、非公開なら審査員を招待できるかを 12:00 の受付で聞く。

## 3 つの進め方の比較

| 観点 | A. 何も用意せず会場で始める | B. 推奨: 設定を下書きし、承認を 5 地点に絞る | C. 編集のたびに人が承認する |
|---|---|---|---|
| 当日の速度 | 設定と分担の相談に時間を取られる | 12:30 から工場を回せる | 承認待ちでエージェントが止まり、遅い |
| チーム内の合意 | その場で決めるので食い違いやすい | `CLAUDE.md` が共通のルールになり、各自の Claude Code も同じルールで動く | 承認する人に作業が集まる |
| デモの完成度 | 工場の一周を見せるまで届かないおそれ | 承認 1 回 → 自動で修正とデプロイ、を動画で見せられる | 「人が毎回直している」と見え、工場の自動化が伝わりにくい |
| 事故の起こりやすさ | `.env` のコミット、隠しシナリオの漏れを防ぐ仕組みがない | 権限と hooks で防げる。ただし設定の誤りに気づかないおそれ（下の「注意」） | 低いが、承認疲れで中身を見ずに承認しがち |

評価はすべて [推測]。根拠は、主催者が「マルチエージェントを使うチームが少ない」と書いたこと [確認済: https://www.compiled.sh/articles/c0mpiled-7-san-fransokyo ] と、2026 年の大会で人へのエスカレーションを持つ設計が評価されたこと [確認済: `06-recent-trends.md`]。

## 人が承認する地点と `.claude/` の実体

承認の地点、運用手順、チームの役割は `10-human-in-the-loop.md` にまとめた。承認の地点はこの文書の初版の 3 つから、要件（G1）、仕様の差分（G2）、隠しシナリオ（G3）、デモの凍結（G4）、デプロイと push（G5）の 5 つに増やした。

`.claude/` の実体は `starter/` の下に置いた。

- `starter/CLAUDE.md`
- `starter/.claude/settings.json`
- `starter/.claude/hooks/guard.sh`、`starter/.claude/hooks/log-edit.sh`
- `starter/.claude/commands/spec.md`、`starter/.claude/commands/decide.md`、`starter/.claude/commands/status.md`、`starter/.claude/commands/submit-check.md`
- `starter/.claude/agents/verifier.md`
- `starter/factory/DECISIONS.md`

## 注意

- headless（`claude -p`）では、検証に失敗した設定ファイルはエラーを出さずに無視される [確認済: `claude --help` の説明]。`starter/factory/run.sh` は headless で動くので、設定を書いたら Claude Code の対話画面で `/permissions` を開き、`deny` が効いているかを確かめる
- `claude -p` は、対話画面で信頼の確認を一度承認するまで `permissions.allow` を無視する [確認済: 2026-12-05 にこの Mac で `claude -p` を試したときの警告]。repo を clone したら、`starter/` で `claude` を対話モードで一度起動して承認する
- `run.sh` は各段階の `claude -p` を `starter/` の最上位から起動するよう変えた。`.claude/settings.json` と hooks を効かせるためで、builder が触れる範囲は `FACTORY_ROLE=builder` と `guard.sh` で `app/` に絞る
- `bypassPermissions` は使わない。`deny` を含む権限の確認を飛ばすおそれがある [推測]
- 設定の不具合で 30 分以上止まったら、`.claude/settings.json` の名前を変えて外し、工場のデモを優先する [推測]

## 調べられなかったこと

- 審査員が GitHub のコミット履歴を見るか
- `deny` のパスの解釈と、hooks が `claude -p` の中で実際に呼び出しを止めるか（試したが、入れ子の `claude -p` が未ログインで止まり、確かめられなかった）
