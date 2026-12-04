# CLAUDE.md

この repo で動く Claude Code のすべてのセッションに当てる規則。対話のセッションにも `factory/run.sh` が起動したセッションにも当てる。

## 作るもの

`spec/SPEC.md` を、`app/` にある検証済みで Cloudflare Workers にデプロイされたアプリに変える工場と、そのアプリ。完成は `scenarios/` の隠しシナリオで決める。シナリオは人が書き、agent は中身を見ない。

## 置き場所

| パス | 中身 |
| --- | --- |
| `app/` | アプリ（React Router、Cloudflare Workers）。デプロイの手順は `app/DEPLOY.md` |
| `spec/SPEC.md` | 工場が受け取る仕様 |
| `scenarios/` | 隠しシナリオ。人だけが書く |
| `factory/` | スクリプト、時刻と状態（`profile.json`、`state.json`）、決定の記録（`DECISIONS.md`）、計画（`plan.md`） |
| `publish/` | 提出時の清書の仕組み。公開しない |
| `docs/` | イベントの調査資料。公開しない |
| `.claude/` | 権限、hooks、コマンド、agent、skill |

## 誰が何を決めるか

人が決めるのは G1〜G6 の 6 地点だけで、ほかはすべてあなたが決める。各ゲートの意味は `.claude/skills/factory-core/SKILL.md` の「人が決める地点」にある。承認の形は次のとおり。

| ゲート | 承認の形 |
| --- | --- |
| G1 要件 | 人が `spec/SPEC.md` の先頭に書く |
| G2 仕様の変更 | 人が端末で `bash factory/run.sh` を実行し `y` を入力する |
| G3 受け入れ | 人がエディタで `scenarios/*.sh` を書く |
| G4 デモの凍結 | `factory/DECISIONS.md` の G4 の行。18:30 以降は `app/` を変えない |
| G5 デプロイと push | 確認ダイアログか、`run.sh` の 2 回目の `y` |
| G6 清書と URL の確定 | 人が端末で `bash publish/push.sh` を実行し `y` を入力する |

`app/` の中の設計、コード、テスト、修正に承認は要らない。品質はシナリオの合格数で測る。

## 迷ったとき

- チャットで質問しない。`factory/DECISIONS.md` の `Pending` に、推奨の選択肢を既定値として 1 行書き、その既定値で続ける。選択肢には `A: …`、`B: …` と記号を付ける。
- G2、G5、G6 の行は既定値で進めない。
- 止まって待つのは G1〜G6 に着いたとき、hook に止められたとき、`factory/verify.sh` が 3 周続けて通らなかったときだけ。止まったことはすべて `factory/DECISIONS.md` の `Stops` に書く。
- hook に止められたら、そこが境界。同じ操作を別の書き方で試さず、計画を変える。

## 作業の規則

- セッションの最初に `bash factory/doctor.sh` を実行する。
- 完了とは `bash factory/verify.sh app scenarios` が通ること。合格数を報告する。採否は `bash factory/adopt.sh <app-dir> <label>` の判定で決める。
- `scenarios/` を読まない、一覧しない、検索しない、編集しない。触れてよいのは `factory/verify.sh` と `factory/adopt.sh` の実行だけ。
- `FACTORY_ROLE=builder` のときは `app/` の下のファイルだけを編集する。
- 並列の agent には別の jj workspace（`.work/<id>`）と重ならないパスを割り当てる。lead の 1 セッションが統合する。
- 検証は別の agent（`.claude/agents/verifier.md`）が行う。verifier は diff を読み、何も編集しない。
- VCS の書き込みは jj で行い、コミットはパスを明示する。
- 秘密の値はコード、設定、コミットに入れない。値は人が登録し、agent は名前だけを扱う。
- Cloudflare と GitHub の認証、課金、repo の設定は人が行う（`cloudflare-deploy` の「操作者が事前に手作業ですること」）。
- public repo には書き込まない。清書は `publish-submission` の手順で人が行う。

## skill

| skill | 読む場面 |
| --- | --- |
| `factory-core` | 常に最初に |
| `factory-loop` | 主のループ（`/build`） |
| `cloudflare-deploy` | `app/` の実装とデプロイ |
| `hackathon-brief` | 題材の選択、台本、講評（`/kickoff`、`/pitch`、`judge`） |
| `demo-and-submit` | 17:30 以降と提出前（`/pitch`、`/submit-check`） |
| `publish-submission` | 清書、デプロイの切り替え、URL の確定（`/publish`） |
