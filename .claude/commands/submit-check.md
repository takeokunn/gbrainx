---
description: 提出前に、demo-and-submit の確認項目 SC01〜SC10 を確かめる。各項目を合格か不合格で報告し、何も直さない。
---

`demo-and-submit` の「提出前の確認項目」と `publish-submission` を読む。`publish/config.json` の `submission.app_url` を SC05 の URL に使う。`unset` なら SC05 を不合格にする。

各項目について、実行したコマンド、終了コード、合格か不合格を 1 行で報告する。SC08 と SC10 は人が確かめる項目なので「人の確認待ち」と書く。

- 何も直さない。`publish/push.sh` を勧めるのは SC02 が合格したときだけ。
- 不合格の項目を先に並べ、それぞれに直す段（`/publish p1` など）を添える。
- 20:00（`times.fallback_deadline`）を過ぎていれば、不合格の項目を直すより、README に正直に書いてすぐ出すことを勧める。
