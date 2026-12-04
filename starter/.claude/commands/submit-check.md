---
description: 提出前に GitHub の repo とデモを確かめる。各項目を合格か不合格で報告し、何も変えない。
---

各項目を確かめ、実行したコマンドと一緒に合格か不合格を報告する。

1. `.env` のファイルも鍵の形の文字列も追跡されていない。`jj file list` で一覧し、`sk-`、`ghp_`、`AKIA`、`PRIVATE KEY` を追跡しているファイルから検索して確かめる。
2. README.md に「Built before the event」と「Built today」の節と、デモ動画のリンクがある。
3. `bash factory/verify.sh app scenarios` が通る。合格数を引用する。
4. `factory/DECISIONS.md` の `Pending` に G4 の行がなく、`Decided` に G4 の行がある。
5. README.md にあるデプロイ先の URL が応答する（`curl -sI <url>`）。16:00 にデプロイを外していれば「該当なし」とし、動画で手元の URL を見せることを伝える。

何も直さない。不合格の項目を先に並べる。
