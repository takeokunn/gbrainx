# CLAUDE.md

この repo で動く Claude Code のすべてのセッションに当てる規則。対話のセッションにも `factory/run.sh` が起動したセッションにも当てる。

## 作るもの

`spec/SPEC.md` を、`app/` にある検証済みで Cloudflare Workers にデプロイされたアプリに変える工場と、そのアプリ。完成は `scenarios/` の隠しシナリオで決める。シナリオは人が書き、agent は中身を見ない。

品質より速度を優先する。基準はアイデアから公開 URL までの 1 周をどれだけ短く何度も回せるか。時刻ごとの進め方は `docs/11-day-schedule.md` にある。

## 置き場所

| パス | 中身 |
| --- | --- |
| `app/` | アプリ（React Router、Cloudflare Workers）。デプロイの手順は `app/DEPLOY.md` |
| `spec/SPEC.md` | 工場が受け取る仕様 |
| `spec/design/` | Claude Design から書き出した画面（単体の HTML と画像）と、画面の一覧 `spec/design/README.md`。見た目の正はここ、振る舞いの正は `spec/SPEC.md` |
| `scenarios/` | 隠しシナリオ。人だけが書く |
| `factory/` | スクリプト、時刻と状態（`profile.json`、`state.json`）、決定の記録（`DECISIONS.md`）、計画（`plan.md`） |
| `publish/` | 提出時に repo を public にする仕組み |
| `docs/` | イベントの調査資料と当日の進め方。提出時の履歴の置き換えで消える |
| `.claude/` | 権限、hooks、コマンド、agent、skill |

## 誰が何を決めるか

人が決めるのは 2 地点だけで、ほかはすべてあなたが決める。

| ゲート | 時刻 | 承認の形 |
| --- | --- | --- |
| G1 アイデアの確定 | 12:30 | 人が `spec/SPEC.md` の先頭（利用者と課題）と `factory/profile.json` の `product` を書く |
| G2 公開 | 遅くとも 20:00 に始める | 人が端末で `bash publish/push.sh` を実行し `y` を入力して、履歴を 1 commit に置き換える。そのあと人が Terraform で repo を public にし、提出する URL を確定する（`publish-submission`） |

仕様の変更、設計、コード、`main` への push、dev 環境へのデプロイに承認は要らない。品質はシナリオの合格数で測る。

## 1 周の回し方

- 変更は `bash factory/ship.sh -m "<msg>" <paths>` で `main` に直接 push する。PR は使わない。`ship.sh` は fetch と rebase、gitleaks、`app/` が変わったときの typecheck、lint、test、build（CI と同じ）を通したものだけを push し、GitHub Actions が dev の Worker にデプロイするのを待って URL を確かめる。
- `jj git push` と `git push` を直接使わない（`guard.sh` が止める）。
- 隠しシナリオは push の後に並行で回す（`bash factory/adopt.sh <app-dir> <label>`）。合格数が減ったら、直す変更か `jj revert` を次の ship で出す。
- dev の URL が壊れたら、まず `bash factory/rollback.sh dev` で直前のバージョンに戻し、それから直す。
- 時刻（`factory/profile.json` の `times`）は目安。時刻を理由に開発を止めない。凍結もない。提出の作業は遅くとも `submit_start`（20:00）に始め、そのあいだも締め切りまで ship を続ける。

## 迷ったとき

- チャットで質問しない。`factory/DECISIONS.md` の `Pending` に、推奨の選択肢を既定値として 1 行書き、その既定値で続ける。選択肢には `A: …`、`B: …` と記号を付ける。
- G1 と G2 の行は既定値で進めない。
- 止まって待つのは、G1 か G2 に着いたとき、hook に止められたとき、同じ原因で `ship.sh` か `factory/verify.sh` が 3 回続けて失敗したときだけ。止まったことはすべて `factory/DECISIONS.md` の `Stops` に書く。
- hook に止められたら、そこが境界。同じ操作を別の書き方で試さず、計画を変える。

## 作業の規則

- セッションの最初に `bash factory/doctor.sh` を実行する。
- `scenarios/` を読まない、一覧しない、検索しない、編集しない。触れてよいのは `factory/verify.sh` と `factory/adopt.sh` の実行だけ。
- `FACTORY_ROLE=builder` のときは `app/` の下のファイルだけを編集する。push、デプロイ、`gh` は使わない。
- 並列の agent には別の jj workspace（`.work/<id>`）と重ならないパスを割り当てる。各 workspace から `ship.sh` で push する。
- VCS の書き込みは jj で行い、コミットはパスを明示する。
- Cloudflare と GitHub の認証、課金、repo の設定は人が行う（`cloudflare-deploy` の「操作者が事前に手作業ですること」）。
- この repo は提出直前に public になる。次のものは `docs/` を含むどのファイルにも、commit message にも書かない。ファイルの中身は `guard.sh` が編集のたびに、`ship.sh` が push のたびに止める。commit message は検査しない。
  - 秘密の値（トークン、パスワード、`.env` の値）。変数や secret の名前だけを書く。
  - チームの個人情報（氏名、メールアドレス、手元の絶対パス）、勤務先や取引先の名前、私的なホスト名、Luma の招待 URL のトークン。必要なら、追跡しない `publish/denylist.local` に置く。
- 調査資料、主催者と審査員の分析、内部のメモは `docs/` に置く。`docs/` は提出時の履歴の置き換えで消える。公開する範囲（`publish/manifest.txt`）には書かない。
- 履歴の置き換え、branch と tag の削除、visibility の変更はしない。G2 で人が行う。

## skill

| skill | 読む場面 |
| --- | --- |
| `factory-core` | 常に最初に |
| `factory-loop` | 主のループ（`/build`） |
| `cloudflare-deploy` | `app/` の実装、デプロイ、戻し |
| `hackathon-brief` | 題材の選択、台本、講評（`/kickoff`、`/pitch`、`judge`） |
| `demo-and-submit` | 17:30 以降と提出前（`/pitch`、`/submit-check`） |
| `publish-submission` | 公開する範囲、履歴の置き換え、public への変更、URL の確定（`/publish`） |
