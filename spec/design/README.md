# 画面の一覧

見た目の正は `spec/design/` の HTML、振る舞いの正は `spec/SPEC.md`。実装用の文言辞書は各画面のディレクトリに置く。

| ファイル | 画面 | 実装先 |
| --- | --- | --- |
| `demo.dc.html` | `/demo` ファクトリー、Claude Code、収益の3画面（SPEC A-1〜A-3） | `app/routes/demo.tsx`、`app/demo/` |
| `lp.dc.html` | `/` LP（SPEC A-5） | `app/routes/home.tsx`、`app/lp/` |
| `lp-sell.dc.html` | `/sell` 出品者向け LP（SPEC A-6） | `app/routes/sell.tsx`、`app/sell/` |
| `pitch/Overview.dc.html` | 発表ボード: 概要 | 実装しない |
| `pitch/Flow.dc.html` | 発表ボード: 全体フロー | 実装しない |
| `pitch/Specs.dc.html` | 発表ボード: 画面仕様 | 実装しない |
| `pitch/Appeal.dc.html` | 発表ボード: アピール | 実装しない |
| `pitch/Research.dc.html` | 発表ボード: 既存サービスの調査 | 実装しない |

## `*.dc.html` の読み方

デザインツールのテンプレート形式で、単体ではブラウザで動かない。コピーせず次のように読む。

- 見た目: 各要素の inline style（色、余白、角丸、フォントサイズ）をそのまま再現する。
- `{{t.xxx}}`: 各画面の文言辞書のキー。
- `<sc-if value="{{cond}}">`: 条件表示。`<sc-for list="{{items}}">`: 繰り返し。
- 末尾の `<script type="text/x-dc">` の `renderVals()`、`_compile()`、`_play()`: 状態の計算とタイミングの参照実装。SPEC A-3 の表と一致している。
- `href="Main.dc.html"` は `/demo`、`href="LP.dc.html"` は `/`、`href="LPSell.dc.html"` は `/sell` へのリンク。
- MCP のコマンドは実際のパッケージ名を優先する。
