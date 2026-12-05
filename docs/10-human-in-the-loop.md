# Human-in-the-loop の管理方法

記号: [確認済] ファイルやこの Mac で実際に確かめた、[推測] 根拠からの推論、[未確認] 確かめていない。
参考にした repo: isucon-catalog（https://github.com/bashauma-isucon/isucon-catalog 。ローカルの checkout を読んだ）。

## 結論

操作者の方針は「品質より速度」。基準はアイデアから公開 URL までの 1 周をどれだけ短く何度も回せるか。人の承認は G1（アイデアの確定）と G2（公開）の 2 つに絞り、それ以外の安全はスクリプトと hook に持たせる。規則は `CLAUDE.md`、時刻ごとの動きは `11-day-schedule.md` にある。

## 外した仕組みと残した仕組み

| 仕組み | 扱い | 理由 |
| --- | --- | --- |
| PR とレビューの往復 | 外した。`main` に直接 push する | 1 周ごとに人の待ちが入る。チームは 2〜4 人で、同じファイルを触らない分担で衝突を避けられる [推測] |
| 仕様の差分の承認（旧 G2、`run.sh` の `y`） | 外した | 仕様の変更のたびに人を待つ。G1 と食い違う変更は `/spec` が拒む |
| push とデプロイの承認（旧 G5） | 外した。`factory/ship.sh` の検査に置き換えた | 確認ダイアログの待ちが 1 周の大半を占めうる [推測] |
| デモの凍結（旧 G4） | 外した。時刻で `app/` を止める仕組みもない | 締め切りの直前まで開発を続ける。デモは `ship.sh` の検査と `rollback.sh` で守る |
| 隠しシナリオの承認（旧 G3） | 承認から外した。人がエディタで書く作業としては残る | AI が読めないことは `settings.json` と `guard.sh` が守る |
| 毎回の review（`run.sh` の段、verifier） | 外した。verifier は認証、決済、データの削除など戻せない変更だけに使う | 1 周を延ばす割に、壊れても次の ship で直せる |
| 隠しシナリオと judge を push の前に待つこと | push の後に並行で回す形に変えた | 実装の次の周を止めない。悪い変更は `jj revert` を ship して戻す |
| 秘密を commit しない仕組み | 残した。`ship.sh` が diff を gitleaks にかけ、見つかれば push しない。gitleaks がなければ push しない。`.gitignore` は `.env*` を除く。`settings.json` は `.env` の読み取りを拒む。`guard.sh` は編集のたびに、`ship.sh` は push のたびに denylist でも調べる。公開の前に `publish/scan.sh` が残す木と履歴全体を走査する | 一度 push した秘密は履歴を置き換えても読める可能性が残る [推測] |
| 素の `jj git push` と `git push` | 拒否した（`settings.json` の `deny`、`guard.sh`） | 検査を通らない push の経路を残さない |
| 公開 URL を壊さない仕組み | 残した。`ship.sh` が push の前に typecheck、lint、test、build を通す。Actions も同じ 4 つが通らなければデプロイしない [確認済: `.github/workflows/deploy.yml`]。デプロイの後に `ship.sh` が smoke を実行する。壊れたら `bash factory/rollback.sh dev` で直前のバージョンに戻す | URL が壊れている時間がデモと審査の機会の損失になる |
| 別の public repo への清書と提出用の Worker | 外した。開発に使う repo の履歴を 1 commit に置き換えて public にし、dev の Worker の URL をそのまま提出する | 清書とデプロイ元の切り替えに時間がかかる |
| 履歴の置き換えと公開（G2） | 残した。人が `publish/push.sh` と Terraform で行う | 外に公開する操作で、取り消せない |

## 承認ゲート

承認の形と AI が止まる条件は `CLAUDE.md`、役割と時刻は `11-day-schedule.md`、AI が用意するものは `.claude/skills/factory-core/SKILL.md` の「人が決める地点」にある。

| ゲート | 時刻 | 承認する人 | 強制の仕組み |
|---|---|---|---|
| G1 アイデアの確定 | 12:30 | チーム全員（口頭で決め、工場担当が書く） | `/spec` は G1 と食い違う変更をしない |
| G2 公開 | 遅くとも 20:00 に始める | 工場担当（履歴の置き換え）、操作者（Terraform で public に）、発表担当（URL の確定） | `guard.sh` と `settings.json` が `push.sh`、`--visibility`、ref と Actions の実行記録の削除を止める |

## 参考 repo から移植した点と変えた点

| 点 | 扱い | 理由 |
|---|---|---|
| 質問せず、前提を書いて続ける | 移植。書き先は `DECISIONS.md` | 人の返事を待つ時間が最大の損失になる [推測] |
| `Stops` の記録 | 移植 | 動画で「人が介入した回数」を数字で示せる [推測] |
| `deny` と hooks による強制 | 移植。守る対象をベンチマーカーから隠しシナリオに替え、push の経路も絞った | 守るものが「答え」である点は同じ |
| 人を待つ地点 | 2 つ。isucon-catalog と同じ数だが、地点はアイデアと公開 | 今回は要件と提出物を人が決める必要がある |
| 承認の形 | 返事がなければ既定値を採る受信箱（decision inbox） | 審査員 Sean Grove の Linzumi が使う形で、工場の特徴として見せられる [確認済: `03-theme-tech.md`] |
| 許可リストの広さ | isucon-catalog の `templates/settings.json` より絞った | 工場は `pnpm`、検証、`ship.sh` が使えればよい |
| skills、スクリプト群、knowledge のカタログ、plugin 配布、Codex 用の読み替え | 移植しない | ISUCON 向けの知識で、今回は題材が当日決まり、配る先もない |

isucon-catalog 自身が、権限の拒否は Bash などで迂回できるので確実な境界ではない、と `README.md` に書いている [確認済]。

## 権限と hooks

設定は `.claude/settings.json`（`allow`、`ask`、`deny`）と `.claude/hooks/guard.sh`、`.claude/hooks/log-edit.sh`。

穴は 2 つ残る [推測]。`factory/verify.sh` と読み取りを 1 つの Bash にまとめると止められない。`Grep` を path なしで repo 全体に使うと、シナリオの中身が結果に出うる。

## 確かめられなかったこと

- hooks と `deny` が `claude -p` の中で実際に呼び出しを止めるか
- `Read(./scenarios/**)` のパスの書き方が意図どおりに解釈されるか
- `ship.sh` の Actions の待ちと smoke（GitHub と Cloudflare に実際にデプロイしていない）
- `rollback.sh`（Cloudflare の認証がないため実行していない）
- 1 周の所要時間（検証用の session の計測を待つ）
