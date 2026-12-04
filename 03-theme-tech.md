# Software Factory を当日組むための技術メモ

記号: [確認済] 実際に読んだか実行した、[推測] 根拠からの推論、[未確認] 裏付けなし。

## 「Software Factory」がいま何を指すか

- StrongDM の宣言（2026-02）: 「コードは人が書かない、人がレビューしない」。品質はテストの緑ではなく、コードベースの外に置いた**シナリオ**（機械学習の holdout のように、エージェントに見せない利用者ストーリー）の満足率で測る。Okta や Slack などの振る舞いを複製した「Digital Twin Universe」で、大量のテストを回す [確認済: https://simonwillison.net/2026/Feb/7/software-factory/ ]
- Factory.ai「Factory 2.0」: コーディングエージェントからソフトウェア工場へ。バグ報告などの外部の信号から始まる。閉域網でも動くと説明している [未確認: 二次情報]
- 仕様駆動開発: 仕様を一次成果物とし、コードは仕様から再生成する [未確認: 二次情報]。Sean Grove の講演「The New Code」は「仕様が源泉で、コードは損失のある出力」と述べたとされる [未確認: 二次要約 https://www.implicator.ai/the-end-of-coding-how-specifications-are-becoming-the-new-source-code/ ]
- Garry Tan の gstack: CEO、デザイン、エンジニア、QA、リリースの役割別エージェント [未確認: 二次情報]。関西回は GStack と GBrain の考え方で「仕様からデモまで」を作る回だった [確認済: `02-past-hackathons.md`]
- Linzumi（審査員 Sean Grove の会社）: 多数のコーディングエージェントを指揮するチームチャット。人の判断が要るものだけを集める「decision inbox」がある [確認済: https://www.ycombinator.com/launches/QuJ-linzumi-team-chat-for-directing-ai-coding-agents ]

当日の設計に落とすと、工場は次の 3 つを満たすと説明しやすい [推測]。

1. 入力は仕様ファイル 1 つ（人が書くのはここだけ）
2. 生成エージェントと検証エージェントを分け、検証用シナリオは生成側に見せない
3. 人の判断が要る点だけを人に回す（承認待ちの一覧）

## 当日すぐ使えるエンジン

### Claude Code のヘッドレス実行

この Mac の `claude --help`（2.1.336）で確認した [確認済]。

```sh
claude -p "<指示>" \
  --permission-mode acceptEdits \   # acceptEdits / auto / bypassPermissions / manual / dontAsk / plan
  --max-budget-usd 2 \              # -p のときだけ有効。1 回の実行の上限額
  --output-format json              # text / json / stream-json
```

- `--output-format json` の出力の `.result` に最終応答が入る [推測: 雛形はこの前提。当日 1 回実行して確かめる]
- `--permission-mode plan` は読むだけで編集しない。レビューや計画の段階に使う
- `--dangerously-skip-permissions` はすべての確認を外す。使うなら使い捨ての作業ディレクトリに限る
- ログを流して見せたいときは `--output-format stream-json`

### Codex のヘッドレス実行

`codex exec` に `-C <dir>`（作業ディレクトリ）、`-s <mode>`（サンドボックス）、`--json` がある [確認済: `codex exec --help`]。2 つのエンジンを並べて「生成は Claude、レビューは Codex」と分けると、マルチエージェントであることを見せやすい [推測]。

### Claude API を直接使う場合

プロダクト側（例: 審査アプリの判定）で LLM を呼ぶときの要点 [確認済: Claude API スキルの記載、2026-11 時点]。

- 既定のモデルは `claude-opus-5-5`（$4 / $20 per MTok）。安く速くしたい処理は `claude-haiku-5-5`
- 認証は `ant auth login`（ブラウザでサインイン）か、環境変数 `ANTHROPIC_API_KEY`
- Opus 5.5 は thinking を無効にできない（`effort` で深さを調整する。既定は `medium`）
- 強制的なツール指定（`tool_choice` の `any` / `tool`）は 400 になる。JSON が欲しいなら構造化出力（`output_config.format`）を使う
- 根拠条文を返すなら、文書入力の citations（`citations: {enabled: true}`）が使える

### デプロイ

この Mac に Vercel CLI と wrangler は入っていない [確認済: `which`]。`npx vercel` か `npx wrangler` を使う。どちらもログインが要るので家で済ませる。

## ハマりどころ

- 会場 Wi-Fi が遅く提出が遅れた前例がある [確認済: c0mpiled-10]。依存の取得（`npm install`）も遅くなる。雛形の依存は少なくする
- エージェントの実行は分単位でかかる。デモ動画では早回しし、画面に倍率を出す
- 公開リポジトリにキーを入れない。`.env` を `.gitignore` に入れてから最初のコミットをする
- 審査に AI を使う審査員がいて、複数フォルダのリポジトリを読み落とした例がある [確認済: `06-recent-trends.md`]。README から工場の入口を 1 つに示す

## 雛形

`starter/README.md` を参照。
