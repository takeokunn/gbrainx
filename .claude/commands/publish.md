---
description: 提出のために repo を public にする手順を進める。引数の段（p0〜p5）について、agent ができる確認を実行し、人がすることを示して止まる。履歴の置き換えと公開はしない。
argument-hint: "<p0|p1|p2|p3|p4|p5> [URL]"
---

`publish-submission` を読み、`$ARGUMENTS` の段だけを進める。

| 段 | agent がすること | 人に頼むこと |
| --- | --- | --- |
| p0 | `bash factory/doctor.sh` と `bash publish/check-public.sh` を実行し、「事前の準備」の 5 項目の状態を表にする | 足りない項目 |
| p1 | `bash publish/export.sh` と `bash publish/scan.sh` を実行する。`FAIL` があれば原因を報告して止まる | なし（通れば次は p2） |
| p2 | 実行しない。`scan.sh` の結果と、置き換えで消える branch、tag、Actions の実行記録の数を示す | 端末で `bash publish/push.sh` を実行し `y` を入力する（G2） |
| p3 | 実行しない。`publish-submission` の「決めたこと」の公開の操作を示す | private-terraform で `visibility = "public"` にして apply する（G2） |
| p4 | `bash publish/check-public.sh` と `bash publish/smoke.sh <URL>` を実行する。URL を省いたら `factory/profile.json` の `deploy.dev_url` を使う | ログアウトした状態のブラウザで repo とアプリを開く |
| p5 | `submission` の 3 項目と README の URL を照らし、食い違いを報告する。`factory/DECISIONS.md` の `Pending` に、提出する 3 つの URL を書いた G2 の行を足す。G2 なので既定値で進めない | URL の確定と、提出フォームへの入力 |

報告は `publish-submission` の「報告の形」の 4 行にする。
