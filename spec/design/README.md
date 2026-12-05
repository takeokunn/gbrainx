# 画面の一覧

見た目の正は `spec/design/` の HTML、振る舞いの正は `spec/SPEC.md`。文言辞書は `spec/data/i18n.*.json`。

| ファイル | 画面 | 実装先 |
| --- | --- | --- |
| `demo.dc.html` | `/demo` ファクトリー、Claude Code、収益の3画面（SPEC A-1〜A-3） | `app/routes/demo.tsx`、`app/demo/` |
| `lp.dc.html` | `/` LP（SPEC A-5） | `app/routes/home.tsx`、`app/lp/` |
| `lp-sell.dc.html` | `/sell` 出品者向け LP（SPEC A-6） | `app/routes/sell.tsx`、`app/sell/` |
| `pitch/*.dc.html` | 発表ボード（概要、全体フロー、画面仕様、アピール、既存サービスの調査） | 実装しない |

## `*.dc.html` の読み方

デザインツールのテンプレート形式で、単体ではブラウザで動かない。コピーせず次のように読む。

- 見た目: 各要素の inline style（色、余白、角丸、フォントサイズ）を再現する。
- `{{t.xxx}}`: 文言辞書のキー。
- `<sc-if value="{{cond}}">`: 条件表示。`<sc-for list="{{items}}">`: 繰り返し。
- 末尾の `<script type="text/x-dc">` の `renderVals()`、`_compile()`、`_play()`: 状態の計算とタイミングの参照実装。SPEC A-3 の表と一致している。
- `href="Main.dc.html"`、`"LP.dc.html"`、`"LPSell.dc.html"` は、それぞれ `/demo`、`/`、`/sell` へのリンク。
- MCP のコマンドは実際のパッケージ名を優先する。
