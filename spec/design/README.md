# 画面の一覧

見た目の正は `spec/design/` の HTML、振る舞いの正は `spec/SPEC.md`。`data/` の JSON は `app/demo/data/` と `app/lp/data/` に実装用の複製を置く。

| ファイル | 画面 | 実装先 |
| --- | --- | --- |
| `demo.dc.html` | `/demo` ファクトリー画面とライブエージェント画面（SPEC A-1〜A-3） | `app/routes/demo.tsx`、`app/demo/` |
| `lp.dc.html` | `/` LP（SPEC A-5） | `app/routes/home.tsx`、`app/lp/` |
| `pitch/Overview.dc.html` | 発表ボード: 概要 | 実装しない |
| `pitch/Flow.dc.html` | 発表ボード: 全体フロー | 実装しない |
| `pitch/Specs.dc.html` | 発表ボード: 画面仕様 | 実装しない |
| `pitch/Appeal.dc.html` | 発表ボード: アピール | 実装しない |
| `pitch/Research.dc.html` | 発表ボード: 既存サービスの調査 | 実装しない |

## `*.dc.html` の読み方

デザインツールのテンプレート形式で、単体ではブラウザで動かない。コピーせず次のように読む。

- 見た目: 各要素の inline style（色、余白、角丸、フォントサイズ）をそのまま再現する。
- `{{t.xxx}}`: 文言辞書のキー（`spec/data/i18n.*.json`）。
- `<sc-if value="{{cond}}">`: 条件表示。`<sc-for list="{{items}}">`: 繰り返し。
- 末尾の `<script type="text/x-dc">` の `renderVals()`、`_compile()`、`_buy()`: 状態の計算とタイミングの参照実装。SPEC A-3 の表と一致している。
- `href="Main.dc.html"` は `/demo` へのリンク。
