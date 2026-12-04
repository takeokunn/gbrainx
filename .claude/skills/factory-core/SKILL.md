---
name: factory-core
description: すべての /コマンドと agent が最初に読む共通規則。人が決める地点（G1〜G6）、変更してよい範囲、正しさゲート、証拠の種類、数字の扱い、agent の役割、優先順位を定める
---

# factory-core

すべてのコマンドと agent が最初に読む。ループと採否は `factory-loop`、イベントの事実は `hackathon-brief`、終盤と提出は `demo-and-submit`、デプロイは `cloudflare-deploy`、清書は `publish-submission` に従う。

事実の出所は `factory/profile.json`、`spec/SPEC.md`、`hackathon-brief` の 3 つ。`unconfirmed` と `unset` の値はそのまま扱い、推測で埋めない。

## 人が決める地点

人が決めるのは次の 6 つだけ。ほかは AI が決め、理由を記録する。ほかの文書はこの表を参照だけする。

| ゲート | 決めること | 決める人 | いつ | 承認の形 | 機械による強制 | AI が用意するもの |
| --- | --- | --- | --- | --- | --- | --- |
| G1 要件 | RFS、利用者、課題の 1 文、最初の顧客 | チーム全員 | 12:30 まで | 人が `spec/SPEC.md` の先頭と `factory/profile.json` の `product` を書く | なし。`/spec` が G1 と食い違う変更を拒む | `/kickoff` の案の比較表 |
| G2 仕様の差分 | `spec/SPEC.md` の差分を工場に回すか | 工場担当 | 工場を回すたび | 人が端末で `bash factory/run.sh` を実行し、`y` を入力する | `run.sh` の入力待ち。agent は `run.sh` を起動できない（`guard.sh`） | `/spec` の差分 |
| G3 受け入れ | 隠しシナリオが何を確かめるか | 工場担当 | 12:30–14:30、以後は随時 | 人がエディタで `scenarios/*.sh` を書く | `settings.json` の `deny` と `guard.sh` | なし。AI はシナリオを書かず、読まない |
| G4 デモの凍結 | 動画で見せる流れ、数字、README | 発表担当 | 18:30 | `factory/DECISIONS.md` の `Decided` にゲート G4 の行 | 18:30 以降、`guard.sh` がすべてのセッションの `app/` の編集を止める。人が `FREEZE_OVERRIDE=1` を付けて起動したセッションだけが直せる | `/pitch` の台本と README の下書き、`judge` の講評 |
| G5 デプロイと push | Cloudflare への本番デプロイ、preview の公開、private repo への push | 工場担当 | そのつど | Claude Code の確認ダイアログか、`run.sh` の 2 回目の `y` | `settings.json` の `ask`。builder は `guard.sh` が止める | デプロイの差分と URL。手順は `app/DEPLOY.md` |
| G6 清書と URL の確定 | public repo への清書、提出フォームに載せる URL | 工場担当と発表担当 | 18:45 と 19:15 | 人が端末で `bash publish/push.sh` を実行し `y` を入力する。URL は `factory/DECISIONS.md` の G6 の行 | agent は `push.sh` を起動できず、public repo の名前を含むコマンドも実行できない（`guard.sh`） | `/publish` の走査結果と照合結果 |

- G2、G5、G6 は既定値で進めない。ほかの問いは `factory/DECISIONS.md` の `Pending` に既定値を付けて書き、その既定値で進む（書き方は `factory-loop` の「承認待ちの書き方」）。

## 変更してよい範囲

| 区分 | 内容 |
| --- | --- |
| 禁止 | `scenarios/` を読む、一覧する、検索する、編集する。`factory/verify.sh` と `factory/adopt.sh` の実行だけが接点 |
| 禁止 | 他チームの成果物、審査員への連絡、SNS やフォームへの投稿、Cloudflare と GitHub の認証や課金の操作、secret の値の読み書き、repo の設定の変更 |
| 禁止 | 実在の行政サイトや外部サービスへの自動アクセス。デモのデータは架空か公開資料から作る |
| 人の承認が要る | G2、G5、G6。`factory/profile.json` の `times`、`submission`、`team` の変更 |
| 許可 | `app/` の中のすべて（凍結まで）、`factory/plan.md`、`factory/DECISIONS.md` への追記、`publish/README.md` と `publish/config.json` の編集 |

- 持ち込みのコード（この雛形）は使ってよいと操作者が判断している。主催者の規則には記載がない [確認済: `hackathon-brief`]。README の「Built before the event」と「Built today」で必ず分けて申告する。

## 正しさゲート

次のどれかに当たる変更は合格数に関係なく採用しない。

1. `npm --prefix app test` が通らない。
2. 隠しシナリオの合格数が `factory/state.json` の `best_pass` より減る。
3. `spec/SPEC.md` の振る舞いのうち、以前は動いていたものが動かなくなる。
4. 秘密の値、API トークン、`.env` の値、個人情報が `app/` かコミットに入る。
5. `scenarios/` の中身を推測して埋め込んだ分岐（シナリオの入力だけに合わせた特別扱い）がある。
6. エラーのときに何も表示しない、または例外をそのまま利用者に見せる。
7. `npm --prefix app run typecheck` か `CLOUDFLARE_ENV=dev npm --prefix app run build` が通らない（Cloudflare Workers で動かない形の依存を入れた場合を含む）。
8. 動画と README に書く数字の出所がたどれない。

## 証拠

| 種類 | 根拠 |
| --- | --- |
| `[measured]` | `factory/adopt.sh` の JSON、`factory/verify.sh` の出力、`factory/log.jsonl` の行、`curl` の応答 |
| `[code]` | `file:line` を示したコードの読み取り |
| `[claimed]` | agent の報告だけ。採否の根拠にならない |

- 採否は `[measured]` で決める。agent の「できました」は `[claimed]` なので、diff と `adopt.sh` で確かめる。
- `hackathon-brief` の事実は付いている状態（確認済、推測、未確認）を変えずに引く。

## 数字の扱い

動画と README の数字は次の出所だけから取る。作らず、丸めて強めない。

| 数字 | 出所 |
| --- | --- |
| シナリオの合格数（例: 7/10 から 10/10） | `factory/log.jsonl` の `verify` と `adopt` の行 |
| 工場の 1 周の所要時間 | `factory/log.jsonl` の `spec` から `deploy` までの `ts` の差 |
| 人が介入した回数 | `factory/DECISIONS.md` の `Decided` の行数と、`run.sh` の `approved` の行数 |
| AI が止まった回数 | `factory/DECISIONS.md` の `Stops` の行数 |
| 課題の規模（件数、時間） | `spec/SPEC.md` の「利用者と課題」に書いた出典つきの値。出典がなければ「仮の値」と言う |

## agent の使いどころ

lead は 1 つだけで、工場担当の対話セッション。候補の選定、採否、`factory/plan.md`、統合、G5 と G6 の申請を担う。常駐の調整役や役割ごとの agent は立てない。

| agent | 定義 | 担うこと | 返すもの |
| --- | --- | --- | --- |
| implementer | `.claude/agents/implementer.md` | 候補 1 件の実装。専用の jj workspace で、割り当てたパスだけ編集する | JSON（`factory-loop` の「agent への依頼文」） |
| verifier | `.claude/agents/verifier.md` | 実装者と別に、実際の diff を仕様と正しさゲートに照らす。編集しない | JSON |
| judge | `.claude/agents/judge.md` | 審査員の目で README と台本を採点する。編集しない | JSON |
| 工場の段階 | `factory/run.sh` の `claude -p` | plan、build、review。`FACTORY_ROLE=builder` で `app/` だけを編集する | `factory/log.jsonl` の行 |

- lead は diff、`adopt.sh` の判定、verifier の JSON で採否を決め、agent の報告では決めない。
- 強制する制約はスクリプトと hooks に置く。プロンプトだけで守らせる規則にはその旨を書く。

## 優先順位

上位を下位と引き換えにしない。

1. 提出の要件（90 秒の動画と GitHub の URL を締め切りまでに出す）
2. 正しさゲート
3. 審査で伝わること（課題の 1 文、工場の一周、検証の数字、人の判断の地点）
4. プロダクトの機能の数
5. コードの見た目と抽象化

## 候補の記録

`factory/plan.md` の `Queue` に足す前に、次を埋める。空欄があれば `Held` に置き、実装しない。

- 対象（仕様の節、失敗したシナリオ名、review や judge の指摘）
- 仮説と、変わると予想する指標（合格数、動画で見せる場面）
- 触るパス（`app/` の下に限る）
- 証拠の種類（`[measured]`、`[code]`）
- 戻し方（workspace を捨てる、`jj revert`）
