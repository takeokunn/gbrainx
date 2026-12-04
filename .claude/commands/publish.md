---
description: 提出の清書を進める。引数の段（p0〜p6）について、agent ができる確認を実行し、人がすることを示して止まる。public repo には書き込まない。
argument-hint: "<p0|p1|p2|p3|p4|p5|p6> [URL]"
---

`publish-submission` と `app/DEPLOY.md` を読み、`$ARGUMENTS` の段だけを進める。2 つが食い違えば `app/DEPLOY.md` に従い、食い違いを報告する。

| 段 | agent がすること | 人に頼むこと |
| --- | --- | --- |
| p0 | `bash factory/doctor.sh`、`bash publish/check-public.sh` を実行し、「事前の準備」の 4 項目の状態を表にする | 足りない項目 |
| p1 | `bash publish/export.sh main` と `bash publish/scan.sh` を実行する。`FAIL` があれば原因を報告して止まる | 通れば、端末で `bash publish/push.sh` を実行し `y` を入力する（G6） |
| p2 | `bash publish/check-public.sh` で、secret `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID`、変数 `CLOUDFLARE_ENV=submission` があるかを確かめる | 足りないものを public repo の Settings → Secrets and variables → Actions で登録する |
| p3 | 実行しない。`check-public.sh` の `runs` を表示する | public repo の Actions で「Deploy Worker」を手動実行する（G5） |
| p4 | `runs` が `completed success` かを確かめ、実行ログの URL で `bash publish/smoke.sh <URL>` を実行する | ブラウザでデモの流れを 1 回通す |
| p5 | `publish/config.json` の `submission.deploy_source` を `public` にする案を diff で示す | private repo の変数 `CLOUDFLARE_ENV` の削除と、diff の承認（G5）。`c0mpiled15-dev` の Worker は消さない |
| p6 | `submission` の 4 項目と README の URL を照らし、食い違いを報告する。`factory/DECISIONS.md` の `Pending` に G6 の行を足す | URL の確定と、提出フォームへの入力 |

報告は `publish-submission` の「報告の形」の 4 行にする。
