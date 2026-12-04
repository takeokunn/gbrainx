# repo と `.claude/` を用意して人が承認しながら開発する案

記号: [確認済] ページかこの Mac で実際に確かめた、[推測] 根拠からの推論、[未確認] 確かめていない。
一次情報: https://luma.com/tptokyo2026_c0mpiled15 （2026-12-05 朝に閲覧）。

## 持ち込みのルール

事前に作ったコードや設定は持ち込んでよい、と操作者から連絡があった（2026-12-05 朝）。Luma の本文には許可も禁止も書かれていない [確認済]。

## 結論

賛成する。次の形を勧める [推測]。

- 家を出る前に GitHub の repo を作り、工場の雛形（`starter/` の中身）と `.claude/` の設定（`CLAUDE.md`、スラッシュコマンド、権限、hooks）を入れておく
- プロダクトのコードは当日に工場で作る。工場がプロダクトを作る様子が動画の中心になるため
- 人が承認する地点は 3 つ（仕様の差分、隠しシナリオ、デプロイと push）に絞る。コードの編集ごとには承認しない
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

| 観点 | A. 何も用意せず会場で始める | B. 推奨: 設定を下書きし、承認を 3 地点に絞る | C. 編集のたびに人が承認する |
|---|---|---|---|
| 当日の速度 | 設定と分担の相談に時間を取られる | 12:30 から工場を回せる | 承認待ちでエージェントが止まり、遅い |
| チーム内の合意 | その場で決めるので食い違いやすい | `CLAUDE.md` が共通のルールになり、各自の Claude Code も同じルールで動く | 承認する人に作業が集まる |
| デモの完成度 | 工場の一周を見せるまで届かないおそれ | 承認 1 回 → 自動で修正とデプロイ、を動画で見せられる | 「人が毎回直している」と見え、工場の自動化が伝わりにくい |
| 事故の起こりやすさ | `.env` のコミット、隠しシナリオの漏れを防ぐ仕組みがない | 権限と hooks で防げる。ただし設定の誤りに気づかないおそれ（下の「注意」） | 低いが、承認疲れで中身を見ずに承認しがち |

評価はすべて [推測]。根拠は、主催者が「マルチエージェントを使うチームが少ない」と書いたこと [確認済: https://www.compiled.sh/articles/c0mpiled-7-san-fransokyo ] と、2026 年の大会で人へのエスカレーションを持つ設計が評価されたこと [確認済: `06-recent-trends.md`]。

## 人が承認する地点

| 地点 | 何を承認するか | 仕組み |
|---|---|---|
| 1. 仕様の差分 | `spec/SPEC.md` の変更を工場に流してよいか | `starter/factory/run.sh` が差分を表示し、`y` を待つ。この処理は `run.sh` に追加済みで、リハーサルでは `APPROVE=0 ./factory/run.sh` で省ける |
| 2. 隠しシナリオ | 正解を書くのは人だけ | 権限で `scenarios/` の読み書きを Claude Code に禁じ、hooks でも止める。ただし `run.sh` から動く `claude -p` にこの設定が効くかは確かめていない（下の「注意」） |
| 3. デプロイと push | 公開 URL の更新と GitHub への push | 権限の `ask` で毎回確認を出す |

コードの編集（`Edit`、`Write`）は承認なしで通す。工場の一周を速く回すためで、品質は隠しシナリオの合格数で測る。

## `.claude/` の具体案

repo は審査員が英語で読むので、設定ファイルは英語で書く。ファイルはまだ作っていない。repo を作るときに次の内容から書き起こす。2 つの hooks のスクリプトは見本の JSON を標準入力に渡して単体で動くことだけ確かめた [確認済: /tmp での試行]。Claude Code に組み込んだ状態では動かしていない [未確認]。

### `CLAUDE.md`

```markdown
# <product name>: software factory for <RFS topic>

## Layout
- spec/SPEC.md: the only input to the factory. Humans edit it; agents propose diffs.
- app/: the product. Agents write all code here.
- scenarios/: hidden acceptance scenarios. Humans only. Never read, list, or edit them.
- factory/: run.sh (the loop), verify.sh, deploy.sh, log.jsonl.

## Rules
- Treat spec/SPEC.md as the source of truth. If the spec is unclear, stop and ask; do not guess.
- Done means `bash factory/verify.sh app scenarios` passes. Report the pass count.
- Never commit .env or any key. Use environment variables.
- Do not push or deploy without asking.
- Keep README.md's "Built before the event" and "Built today" sections accurate.
```

### `.claude/settings.json`

```json
{
  "permissions": {
    "allow": [
      "Bash(npm test *)",
      "Bash(npm run *)",
      "Bash(git status)",
      "Bash(git diff *)",
      "Bash(bash factory/verify.sh *)"
    ],
    "ask": [
      "Bash(git push *)",
      "Bash(npx vercel *)",
      "Bash(bash factory/deploy.sh *)"
    ],
    "deny": [
      "Read(./scenarios/**)",
      "Edit(./scenarios/**)",
      "Read(./.env)",
      "Read(./.env.*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash|Read|Edit|Write|Grep|Glob",
        "hooks": [{ "type": "command", "command": "bash .claude/hooks/guard-scenarios.sh" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": "bash .claude/hooks/log-edit.sh" }]
      }
    ]
  }
}
```

- 権限の書式 `Bash(git *)` はこの Mac の `claude --help` の例と同じ [確認済: Claude Code 2.1.336]。`allow`、`ask`、`deny` の 3 区分と hooks の書式は手元の `~/.claude/settings.json` の hooks と同じ形にした [確認済]。`Read(./scenarios/**)` のパスの解釈は確かめていない [未確認]
- `deny` の `Read` は `cat scenarios/...` のようなシェルからの読み取りを止めない [推測]。そのため hooks でも止める

### `.claude/hooks/guard-scenarios.sh`

```bash
#!/usr/bin/env bash
# Block any tool call that mentions the hidden scenarios, except running the verifier.
input="$(cat)"
case "$input" in
  *factory/verify.sh*) exit 0 ;;
  *scenarios*)
    echo "scenarios/ is human-only. Ask a human to change the hidden scenarios." >&2
    exit 2 ;;
esac
```

hooks は呼び出しの内容を JSON で標準入力に受け取り、終了コード 2 で呼び出しを止める [未確認: 会場で 1 回試す]。`factory/verify.sh` を含む呼び出しは通すので、検証の実行と同じコマンドにシナリオの読み取りを混ぜると止められない。hooks のコマンドは相対パスで書いたので、Claude Code を repo の最上位で起動する前提になる。

### `.claude/hooks/log-edit.sh`

```bash
#!/usr/bin/env bash
# Append one line per file edit so the demo can show the factory working.
jq -c '{ts: (now | todate), stage: "edit", status: "ok", detail: .tool_input.file_path}' >>factory/log.jsonl
```

### スラッシュコマンド（`.claude/commands/`）

| ファイル | 用途 |
|---|---|
| `spec.md` | `/spec <条例の URL や改正の内容>`: `spec/SPEC.md` の差分を提案して止まる。承認は人が `factory/run.sh` で行う |
| `status.md` | `/status`: `factory/log.jsonl` から段階ごとの結果と隠しシナリオの合格数をまとめる。発表担当が台本の数字に使う |
| `submit-check.md` | `/submit-check`: 提出前の確認。`.env` がコミットされていないか、README の事前と当日の区別、動画のリンク、`git log` の最初のコミット時刻 |

`spec.md` は次のように書く。

```markdown
---
description: Propose a spec change from an ordinance amendment, then stop for human approval.
argument-hint: <ordinance URL or amendment text>
---
Read spec/SPEC.md. Propose the smallest diff that reflects this amendment: $ARGUMENTS
Edit spec/SPEC.md, show `git diff -- spec/SPEC.md`, and stop. Do not run the factory.
```

## チームでの使い方

- 4 人が同じ repo で Claude Code を動かすと衝突しやすい [推測]。工場（`factory/`）、プロダクト（`app/`）、発表（README と動画）で触るディレクトリを分ける
- `CLAUDE.md` と `.claude/settings.json` は repo に入れて全員で共有する。個人の設定は `.claude/settings.local.json` に置く [推測: 一般的な使い分け]

## 注意

- headless（`claude -p`）では、検証に失敗した設定ファイルはエラーを出さずに無視される [確認済: `claude --help` の説明]。`starter/factory/run.sh` は headless で動くので、設定を書いたら Claude Code の対話画面で `/permissions` を開き、`deny` が効いているかを確かめる
- `run.sh` の各段階は `app/` の中で `claude -p` を動かす。repo の最上位の `.claude/` がそこに効くかは確かめていない [未確認]。効かなければ hooks で守れないので、隠しシナリオを repo の外に置く
- `bypassPermissions` は使わない。`deny` を含む権限の確認を飛ばすおそれがある [推測]
- 設定の不具合で 30 分以上止まったら、`.claude/settings.json` の名前を変えて外し、工場のデモを優先する [推測]

## 調べられなかったこと

- 審査員が GitHub のコミット履歴を見るか
- `deny` のパスの解釈、hooks の入力と終了コードの仕様（この Mac で試していない）
