# CLAUDE.md

この repo で動く Claude Code のすべてのセッションに当てる規則。対話のセッションにも、`./ops loop` が起動する `claude -p` にも当てる。コマンドはすべて AI が実行する。人は端末を使わず、Reinloom に出る権限の確認に答える。

## 作るもの

`spec/SPEC.md` を、検証済みで Cloudflare Workers にデプロイされたアプリに変える工場と、そのアプリ。完成は `scenarios/` の隠しシナリオで決める。シナリオは人が書き、agent は中身を見ない。

品質より速度を優先する。基準はアイデアから公開 URL までの 1 周をどれだけ短く何度も回せるか。

## 置き場所

| パス | 中身 |
| --- | --- |
| `app/` | アプリ（React Router、Cloudflare Workers）。デプロイの仕組みは `app/DEPLOY.md`。この場所を変えたら、`ops` と `.claude/hooks/guard.sh` の `app_rel`、`publish/manifest.txt`、この行を直す |
| `ops` | すべてのコマンドを実行するスクリプト。一覧は `./ops help` |
| `spec/SPEC.md` | 工場が受け取る仕様 |
| `spec/design/` | Claude Design から書き出した画面（単体の HTML と画像）と、画面の一覧 `spec/design/README.md`。見た目はここに、振る舞いは `spec/SPEC.md` に従う |
| `scenarios/` | 隠しシナリオ。人だけが書き、`./ops verify` だけが実行する |
| `factory/` | 工場の状態。目安の時刻と設定（`profile.json`）、最良の合格数（`state.json`）、人への問い（`DECISIONS.md`）、lead の計画（`plan.md`）、記録（`log.jsonl`、追跡しない） |
| `publish/` | 公開の設定。公開する範囲（`manifest.txt`）、公開する README（`README.md`）、提出する URL（`config.json`）、書いてはいけない語（`denylist.example`、追跡しない `denylist.local`） |
| `docs/` | イベント、過去回、審査員の調査資料。`hackathon-brief` が引く。公開しない |
| `.claude/` | 権限（`settings.json`）、hook（`hooks/guard.sh`）、コマンド、agent、skill |

## コマンド

| 場面 | コマンド | 人の承認 |
| --- | --- | --- |
| セッションの最初 | `./ops doctor` | 要らない |
| 時刻と提出の作業までの分数 | `./ops clock` | 要らない |
| commit、push、dev へのデプロイ | `./ops ship -m "<msg>" <paths>`。`SHIP=0` を付けると push の前で止まる | 要らない |
| 隠しシナリオでの採否 | `./ops verify <app-dir> <label>` | 要らない |
| 無人の 1 周 | `./ops loop` | 要らない |
| URL の確認 | `./ops smoke [<url>]` | 要らない |
| dev を 1 つ前のバージョンに戻す | `./ops rollback [<version-id>]` | 要る |
| 公開の準備と確認 | `./ops publish export`、`./ops publish scan`、`./ops publish check` | 要らない |
| 履歴の置き換え（G2） | `./ops publish push` | 要る |
| 記録 | `./ops log <stage> <status> [detail]` | 要らない |

各コマンドは最後に `ok <コマンド>: …` か `FAIL <コマンド>: …` を 1 行出し、成功なら 0、失敗なら 1、使い方の誤りなら 2 で終わる。対話の入力は求めない。

## 誰が何を決めるか

人が決めるのは 2 地点だけで、ほかはすべてあなたが決める。

| ゲート | 時刻 | 承認の形 |
| --- | --- | --- |
| G1 アイデアの確定 | 12:30 | 人が `spec/SPEC.md` の先頭（利用者と課題）と `factory/profile.json` の `product` を決める |
| G2 公開 | 遅くとも 20:00 に始める | あなたが `./ops publish push` で履歴を 1 commit に置き換え、Terraform の apply で repo を public にする。どちらも人が権限の確認で承認する。提出する URL は人が決める（`publish-submission`） |

仕様の変更、設計、コード、`main` への push、Actions による dev へのデプロイに承認は要らない。品質はシナリオの合格数で測る。

### 人の承認が要る操作

次の操作は `.claude/settings.json` の `ask` に当たり、権限の確認が出る。`bypassPermissions` のセッションでも確認は出る。`claude -p` では確認を出せないので拒否になる。builder からは `guard.sh` が止める。

- `./ops publish push`（G2 の履歴の置き換え）
- `terraform apply`（repo を public にする）
- `./ops rollback`。手元からの `wrangler deploy`、`wrangler rollback`、`wrangler versions upload`、`wrangler versions deploy`、`wrangler d1 … --remote`、`pnpm … run deploy`
- 名前に `submission` を含む環境や Worker を使う操作

`./ops publish push` と `./ops rollback` は、ほかのコマンドとつながずに単独で実行する。`ask` の規則はこの形にだけ当たるので、ほかの書き方は `guard.sh` が止める。承認されなければ、その操作をやめて `factory/DECISIONS.md` の `Stops` に書く。

## 1 周の回し方

- 変更は `./ops ship -m "<msg>" <paths>` で `main` に直接 push する。PR は使わない。`./ops ship` は fetch と rebase、gitleaks、denylist、`app/` が変わったときの typecheck、lint、test、build（CI と同じ）を通し、push する commit の一覧を出してから push する。そのあと GitHub Actions が dev の Worker にデプロイするのを待ち、URL を確かめる。
- `jj git push` と `git push` を直接使わない（`settings.json` と `guard.sh` が止める）。
- 隠しシナリオは push の後に並行で回す（`./ops verify <app-dir> <label>`）。合格数が減ったら、直す変更か `jj revert` を次の ship で出す。
- dev の URL が応答しなくなったら、`./ops rollback` で 1 つ前のバージョンに戻し（人の承認が要る）、それから原因を直す。
- 時刻（`factory/profile.json` の `times`）は目安。時刻を理由に開発を止めない。提出の作業は遅くとも `submit_start`（20:00）に始め、そのあいだも締め切りまで ship を続ける。
- 動画は提出に要るが、このループでは作らない。URL が届いたら `publish/config.json` と `publish/README.md` に書く。

## 迷ったとき

- チャットで質問しない。`factory/DECISIONS.md` の `Pending` に、推奨の選択肢を既定値として 1 行書き、その既定値で続ける。選択肢には `A: …`、`B: …` と記号を付ける。
- G1 と G2 の行は既定値で進めない。
- 止まって待つのは、G1 か G2 に着いたとき、hook に止められたとき、承認が得られなかったとき、同じ原因で `./ops ship` か `./ops verify` が 3 回続けて失敗したときだけ。止まったことはすべて `factory/DECISIONS.md` の `Stops` に書く。
- hook に止められたら、そこが境界。同じ操作を別の書き方で試さず、計画を変える。

## 作業の規則

- セッションの最初に `./ops doctor` を実行する。
- `scenarios/` を読まない、一覧しない、検索しない、編集しない。触れてよいのは `./ops verify` の実行だけ。
- `FACTORY_ROLE=builder` のときは `app/` の下のファイルだけを編集する。ship、push、デプロイ、rollback、公開、`gh` は使わない。
- 並列の agent には別の jj workspace（`.work/<id>`）と重ならないパスを割り当てる。各 workspace の最上位から `./ops ship` で push する。
- VCS の書き込みは jj で行い、コミットはパスを明示する。
- Cloudflare と GitHub の認証、課金、secret の登録は人が行う（`cloudflare-deploy` の「操作者が事前に手作業ですること」）。repo の設定は Terraform で変え、`gh repo edit` は使わない。
- この repo は提出直前に public になる。次のものは `docs/` を含むどのファイルにも、commit message にも書かない。ファイルの中身は `guard.sh` が編集のたびに、`./ops ship` が push のたびに止める。commit message は検査しない。
  - 秘密の値（トークン、パスワード、`.env` の値）。変数や secret の名前だけを書く。
  - チームの個人情報（氏名、メールアドレス、手元の絶対パス）、勤務先や取引先の名前、私的なホスト名、Luma の招待 URL のトークン。必要なら、追跡しない `publish/denylist.local` に置く。
- 調査資料、主催者と審査員の分析、内部のメモは `docs/` に置く。`docs/` は提出時の履歴の置き換えで消える。公開する範囲（`publish/manifest.txt`）には入れない。

## skill

| skill | 読む場面 |
| --- | --- |
| `factory-core` | 常に最初に |
| `factory-loop` | 主のループ（`/build`） |
| `cloudflare-deploy` | `app/` の実装、デプロイ、戻し |
| `hackathon-brief` | 題材の選択、台本、講評（`/kickoff`、`/pitch`、`judge`） |
| `demo-and-submit` | 17:30 以降と提出前（`/pitch`、`/submit-check`） |
| `publish-submission` | 公開する範囲、履歴の置き換え、public への変更、URL の確定（`/publish`） |
