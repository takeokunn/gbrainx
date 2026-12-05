---
name: publish-submission
description: 提出時に、private repo（takeokunn/c0mpiled15）の内容を清書して public repo（takeokunn/c0mpiled15-submission、名前は後で変える）へ移し、Cloudflare の本番デプロイを public repo からの配信に切り替え、提出フォームに載せる URL を確定する手順。/publish と /submit-check が読む
---

# publish-submission

private repo で開発し、提出時に public repo へ清書する。この skill は手順と承認の地点を定める。スクリプトは `publish/` にある。デプロイの仕組みは `app/DEPLOY.md` が持つ。中身を推測で補わない。P2、P3、P5 は `app/DEPLOY.md` と `.github/workflows/deploy.yml` に合わせてある [確認済]。`app/DEPLOY.md` が変わったら、この 3 つを直す。

## 決めたこと

| 項目 | 決定 | 理由 |
| --- | --- | --- |
| 公開するもの | `publish/manifest.txt` に書いたものだけ（`app/`、`.github/workflows/deploy.yml`、`factory/`、`scenarios/`、`spec/`、`CLAUDE.md`、`.claude/` の工場の部分）と、`publish/README.md` を写した `README.md` | 審査されるのは工場とプロダクトの両方。除外を列挙する方式では、足したファイルが漏れる |
| 公開しないもの | `docs/`（調査資料）、`publish/`、skill の `hackathon-brief`、`demo-and-submit`、`publish-submission`、コマンドの `/kickoff`、`/pitch`、`/publish`、`/retro`、agent の `judge`、追跡していないファイル（`.env*`、`factory/log.jsonl`、`publish/denylist.local`） | 審査員と主催者の分析、個人情報、社名を出さない |
| 履歴 | 公開のたびに 1 コミットのスナップショットを積む。private の履歴は持ち込まない | private の履歴には調査資料、下書き、消した秘密が残りうる。19:00 前後に選り分ける時間はない。いつ作ったかは README の「Built before the event」と「Built today」で申告する |
| 走査 | `publish/scan.sh` が gitleaks と denylist（`publish/denylist.example` と、追跡しない `publish/denylist.local`）で調べる。ツールか `denylist.local` が欠けたら失敗にする | 名前、社名、ホスト名は repo に書けないので手元の一覧だけに置く |
| 改ざんの防止 | `scan.sh` が通った木のハッシュを `push.sh` が照合する | 走査のあとに中身を変えたものを公開しない |
| 承認 | G2。人が端末で `bash publish/push.sh` を実行し、`y` を入力する。agent は `push.sh` を起動できず、public repo の名前を含むコマンドも実行できない（`.claude/hooks/guard.sh`） | 取り消しにくい操作は人が端末で承認する |
| repo 名の変更 | Terraform の `name` を変えて行う（Terraform の session か操作者）。`gh repo edit` では変えない | repo の設定は Terraform が管理している |
| 順序 | 清書（P1）のあとに secret と変数を登録し（P2）、そのあとでデプロイする（P3） | workflow は Actions の変数 `CLOUDFLARE_ENV` が空の間はデプロイしない [確認済: `.github/workflows/deploy.yml`]。P1 の push では動かず、G2 の一部として人が実行する P3 が本番に届く最初の経路になる。P2 のあとは、`app/` を変える push（P1 のやり直し）でもデプロイが動く |
| デプロイの元 | 提出用の Worker `c0mpiled15-submission`（環境 `submission`）には public repo だけがデプロイする。private repo は開発用の Worker `c0mpiled15-dev`（環境 `dev`）にだけデプロイし、P5 で新しいデプロイを止める。`c0mpiled15-dev` は消さずに予備の URL として残す | 2 つは別の Worker なので、private のデプロイが提出用の URL を上書きすることはない [確認済: `app/DEPLOY.md`]。審査員が見る URL のコードを public repo と一致させる。private 側を止めるのは、予備の URL の中身を凍結した版に固定するため。private の端末から `CLOUDFLARE_ENV=submission` でデプロイすると提出用の Worker を上書きするので、private では `submission` を使わない |

## 手順と承認の地点

時刻は `factory/profile.json` の `times` と `bash factory/clock.sh`。

| 段 | 時刻 | すること | 誰が | 承認 | 確かめ方 |
| --- | --- | --- | --- | --- | --- |
| P0 準備 | 18:30 まで | 下の「事前の準備」を済ませる | 工場担当と操作者 | なし | `bash factory/doctor.sh` に `denylist.local` と `app/DEPLOY.md` の警告がない |
| P1 清書 | 18:45 | `bash publish/export.sh main` と `bash publish/scan.sh` を実行し、結果を人に見せる。人が `bash publish/push.sh` を実行する | agent が走査まで、人が push | G2（`push.sh` の `y`） | `bash publish/check-public.sh` の `main` の行が、`push.sh` の出力したコミットと同じ |
| P2 secret と変数の登録 | 18:50 | public repo の Settings → Secrets and variables → Actions で、Secrets に `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID`、Variables に `CLOUDFLARE_ENV` を値 `submission` で登録する | 操作者（手作業） | なし（値は人だけが扱う） | `check-public.sh` の `secrets` の行に 2 つの名前が、`vars` の行に `CLOUDFLARE_ENV=submission` が並ぶ。secret の値は表示されない |
| P3 public repo からのデプロイ | 19:00 | public repo の Actions で workflow「Deploy Worker」を手動実行する | 工場担当 | G2（人の作業） | `check-public.sh` の `runs` の行が `completed success` になる。実行ログに公開 URL が出る [推測: workflow の最後の段は `wrangler deploy` で、`app/DEPLOY.md` は手元のデプロイで URL が表示されると書く] |
| P4 公開 URL の確認 | 19:05 | P3 の実行ログの URL で `bash publish/smoke.sh <URL>` を実行し、人がブラウザでデモの流れを 1 回通す | agent と発表担当 | なし | `smoke.sh` が `ok` だけを出す。URL が `expected_url` と一致する |
| P5 private からのデプロイを止める | 19:10 | 操作者が private repo の Actions の変数 `CLOUDFLARE_ENV` を削除する。`publish/config.json` の `submission.deploy_source` を `public` にする。`c0mpiled15-dev` の Worker は消さない | 操作者と工場担当 | G2（人の作業） | private repo の `CLOUDFLARE_ENV` がない。以後の `ship.sh` は Deploy Worker の実行が skipped で終わったと出して止まる |
| P6 URL の確定 | 19:15 | repo の URL、アプリの URL、動画の URL を決め、`publish/config.json` の `submission` と `factory/DECISIONS.md` の G2 の行に書く。README の URL と食い違えば P1 からやり直す | 発表担当と工場担当 | G2 | `/submit-check` がすべて合格する |
| 提出 | 19:30–20:30 | 提出フォームに P6 の URL を入力する | 発表担当（手作業） | なし | フォームの送信の確認画面 |

- 提出は P6 が済めば 19:30 から出せる。P4 が 20:00（`times.fallback_deadline`）までに通らなければ、切り替えをやめる。private repo からデプロイした `c0mpiled15-dev` の URL を `smoke.sh` で確かめ、`deploy_source` を `private` にし、その URL と public repo の URL で提出する。決めたことは `factory/DECISIONS.md` の `Decided` に G2 の行で書く。
- P5 のあとに private 側から `c0mpiled15-dev` へデプロイしてよいのは、public 側のデプロイが使えなくなり、20:00 より前に人が承認したときだけ。
- P1 から P6 の途中で `app/` を直したら、private repo でコミットし、P1 からやり直す。public repo を直接編集しない。

## 事前の準備（P0）

1. `publish/denylist.example` を `publish/denylist.local` に写し、チームの氏名、勤務先と取引先の名前、私的なホスト名、Cloudflare のアカウント ID を 1 行ずつ足す。このファイルは追跡しない（`.gitignore`）。
2. public repo の名前を確かめる。名前を変えるなら、Terraform の `name` の変更を P1 の前に済ませ、`publish/config.json` の `public_repo_final_name` に新しい名前を書く。P6 までに変わらなければ審査が終わるまで変えない。古い名前の URL は GitHub が転送するが [未確認]、頼らない。
3. 公開 URL を決める。提出用は `c0mpiled15-submission.<サブドメイン>.workers.dev` になる [推測: workers.dev の URL の形と `app/DEPLOY.md` の Worker 名から]。これを `publish/config.json` の `expected_url` と `publish/README.md` に書き、P4 で実行ログの URL と照らす。サブドメインに個人の名前が入るなら、操作者に知らせて決めてもらう。
4. P2 で使う API トークンを操作者が用意する。権限は対象アカウントの Workers の編集（`cloudflare-deploy` の「操作者が事前に手作業ですること」）。
5. `publish/README.md` の `TODO(` をすべて埋める。数字は `factory-core` の「数字の扱い」の出所から取る。

## agent がしてよいこと、しないこと

- してよい: `bash publish/export.sh [<revision>]`、`bash publish/scan.sh`、`bash publish/smoke.sh <url>`、`bash publish/check-public.sh`、`publish/README.md` と `publish/config.json` の編集。
- しない: `bash publish/push.sh` の実行、public repo の名前を含むコマンド、`.work/publish/` での push、secret の値の読み書き（`gh secret set`、`wrangler secret` は `settings.json` で拒否）、`gh repo edit` による名前や公開範囲の変更、提出フォームへの入力。
- 走査で `FAIL` が出たら、`push.sh` を人に勧めない。原因の file:line を報告し、private repo で直してから P1 をやり直す。
- `warn`（公開しないファイルへの参照）は人が G2 で判断する。agent は一覧を報告し、勝手に消さない。

## 報告の形

P1 から P6 の各段で次の 4 行を返す。

1. 段と結果（例: `P1 scan passed, 31 files`）
2. 実行したコマンドと終了コード
3. 人がすること（例: `端末で bash publish/push.sh を実行し、y を入力`）
4. 次の段と時刻
