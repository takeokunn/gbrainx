---
description: 提出のために repo を public にする手順を進める。引数の段（p0〜p5）を進める。履歴の置き換えと Terraform の apply は、権限の確認で人が承認したときだけ実行される。
argument-hint: "<p0|p1|p2|p3|p4|p5> [URL]"
---

`publish-submission` を読み、`$ARGUMENTS` の段だけを進める。

| 段 | agent がすること | 人の承認 |
| --- | --- | --- |
| p0 | `./ops doctor` と `./ops publish check` を実行し、「事前の準備」の 5 項目の状態を表にする | 足りない項目 |
| p1 | `./ops publish export` と `./ops publish scan` を実行する。`FAIL` があれば原因を報告して止まる | なし（通れば次は p2） |
| p2 | `./ops publish scan` の結果と、置き換えで消える branch、tag、Actions の実行記録の数を示してから、`./ops publish push` を単独で実行する | 権限の確認で承認する（G2） |
| p3 | private-terraform の `github_repository.c0mpiled15` を `visibility = "public"` にして `terraform apply` を実行する | 権限の確認で承認する（G2） |
| p4 | `./ops publish check` と `./ops smoke <URL>` を実行する。URL を省いたら `factory/profile.json` の `deploy.dev_url` を使う | なし。ログアウトした状態の確認は `/submit-check` の SC08 と SC10 |
| p5 | `submission` の 3 項目と README の URL を照らし、食い違いを報告する。`factory/DECISIONS.md` の `Pending` に、提出する 3 つの URL を書いた G2 の行を足す。G2 なので既定値で進めない | URL の確定と、提出フォームへの入力 |

報告は `publish-submission` の「報告の形」の 4 行にする。
