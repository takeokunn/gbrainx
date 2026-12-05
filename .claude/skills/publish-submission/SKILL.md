---
name: publish-submission
description: 提出直前に、開発に使っている takeokunn/c0mpiled15 を private から public に変えて提出に使う手順。公開してよいものと公開しないものの分け方、履歴の置き換え、Terraform による公開、提出する URL の確定を定める。/publish と /submit-check が読む
---

# publish-submission

開発に使っている `takeokunn/c0mpiled15` を、提出直前に public にして、そのまま提出に使う。別の repo への清書、デプロイ元の切り替え、別の repo への secret の登録は行わない。デプロイは開発中と同じ Actions が続ける。

## 決めたこと

| 項目 | 決定 | 理由 |
| --- | --- | --- |
| 履歴 | G2 で `publish/push.sh` が main を「走査を通った木」の 1 commit に置き換え、main 以外の branch と tag、古い commit の Actions の実行記録を消す。そのあとで public にする | 調査資料はすでに履歴に入っている。いまから資料を外へ移しても、提出時の置き換えは必要なまま。1 回のコマンドで済む置き換えに一本化する |
| 公開する範囲 | `publish/manifest.txt` に書いたものだけ。`app/`、`.github/workflows/deploy.yml`、`factory/`、`scenarios/`、`spec/`、`publish/`、`CLAUDE.md`、`.gitignore`、`.claude/` の工場の部分、`publish/README.md` を写した `README.md` | 審査されるのは工場とプロダクト。除外を列挙する方式では、足したファイルが漏れる |
| 公開しない範囲 | `docs/`（調査資料、主催者と審査員の分析）、skill の `hackathon-brief`、`demo-and-submit`、`publish-submission`、コマンドの `/kickoff`、`/pitch`、`/publish`、`/retro`、`/submit-check`、agent の `judge`、追跡しないファイル | 置き換えた 1 commit に入らないので、public の main には現れない |
| どこにも書かないもの | 秘密の値、個人情報（氏名、メールアドレス、手元の絶対パス）、勤務先や取引先の名前、私的なホスト名、Luma の招待 URL のトークン | 置き換えた古い commit も、SHA を知る人には GitHub が返しうる [推測]。そのため公開しない範囲にも書かない。`guard.sh` が編集のたびに、`ship.sh` が push のたびに denylist と gitleaks で止める |
| 走査 | `publish/scan.sh` が、残す木を gitleaks と denylist で、履歴全体を gitleaks で調べる。ツールか `publish/denylist.local` が欠けたら失敗にする | 名前、社名、ホスト名は repo に書けないので、追跡しない `denylist.local` にだけ置く |
| 過去に入った秘密 | 履歴の走査で見つかったら、値を無効にして作り直してから `HISTORY_SECRETS_ROTATED=1` で走査をやり直す | 置き換えたあとも古い commit が読める可能性を残さない |
| 改ざんの防止 | `push.sh` は `scan.sh` が通った木のハッシュと照らしてから置き換える | 走査のあとに中身を変えたものを公開しない |
| 公開の操作 | private-terraform の `projects/github/repos_hackathon.tf` で `github_repository.c0mpiled15` の `visibility` を `"public"` にして apply する。`gh repo edit` では変えない | repo の設定は Terraform が管理している。Terraform の外で変えると差分が残る |
| 承認 | G2。人が端末で `bash publish/push.sh` を実行して `y` を入力し、人が Terraform を apply する。agent は `push.sh`、`--visibility`、ref と Actions の実行記録の削除を実行できない（`guard.sh`、`settings.json`） | どちらも取り消せない |
| 提出するアプリの URL | Actions がデプロイしている Worker（`c0mpiled15-dev`）の URL。`factory/profile.json` の `deploy.dev_url` と同じ | デプロイ元を切り替えない |

## 手順と承認の地点

提出の作業は P1 から P5 までで約 15 分 [推測。計測したのは P1 の 3 秒だけ]。1 段のやり直しと会場の回線の遅さを見込み、締め切り（20:30）の 30 分前の 20:00（`times.submit_start`）を、遅くとも始める時刻にした。開発はそのあいだも止めない。

| 段 | 開始からの目安 | すること | 誰が | 承認 | 確かめ方 |
| --- | --- | --- | --- | --- | --- |
| P0 準備 | 開発中 | 下の「事前の準備」を済ませる | 工場担当と操作者 | なし | `bash factory/doctor.sh` に `denylist.local` の警告がない |
| P1 走査 | 0 分 | `bash publish/export.sh`（GitHub の `main` を取得して書き出す）と `bash publish/scan.sh` を実行し、結果を人に見せる | agent | なし | `scan passed` が出る |
| P2 履歴の置き換え | 1 分 | 端末で `bash publish/push.sh` を実行し、`y` を入力する | 工場担当 | G2 | `push.sh` が `main of … is now the single commit …` を出し、`FAIL` を出さない |
| P3 公開 | 4 分 | private-terraform で `visibility = "public"` にして apply する | 操作者 | G2 | `bash publish/check-public.sh` が `public` を出し、`FAIL` を出さない |
| P4 確認 | 8 分 | `bash publish/smoke.sh <deploy.dev_url>` を実行する。人がログアウトした状態のブラウザで repo とアプリを開く | agent と発表担当 | なし | `smoke.sh` が `ok` だけを出す。repo の commit が 1 つだけ見える |
| P5 URL の確定と提出 | 11 分 | repo、アプリ、動画の URL を `publish/config.json` の `submission` と `factory/DECISIONS.md` の G2 の行に書き、提出フォームに入力して 1 回だけ送る | 発表担当 | G2 | フォームの送信の確認画面 |

- 提出の作業のあいだも ship は止めない。P1 のあとに誰かが ship すると `push.sh` は置き換えずに止まるので、P1 からやり直す（数秒で終わる）。
- P2 の push は `app/` を含むので、Actions が dev の Worker にデプロイし直す。中身は同じアプリになる。
- P2 のあとの ship は、`jj git fetch --remote origin --branch main` のあと `jj workspace add .work/<id> -r main@origin` で作った新しい workspace で行う。古い workspace からは `ship.sh` が止める（古い commit を積み直すと、調査資料ごと公開されるため）。public にしたあとの ship は公開の `main` にそのまま積まれる。
- 送ったあとも URL は変わらないので、締め切りまで ship を続けてよい。送ったあとの更新を審査がどう扱うかは確かめていない [未確認]。
- 20:20 までに P3 が済まなければ、操作者が提出の仕方を決める。agent は Terraform の外での変更を勧めない。

## 事前の準備（P0）

1. `publish/denylist.example` を `publish/denylist.local` に写し、チームの氏名、勤務先と取引先の名前、私的なホスト名、Cloudflare のアカウント ID を 1 行ずつ足す。追跡しない（`.gitignore`）。開発の初日に済ませると、`guard.sh` と `ship.sh` がその日から止める。
2. private-terraform の `github_repository.c0mpiled15` を確かめる。`description` は公開されるので、提出用の文に変える。使わなくなった `github_repository.submission` の扱いは Terraform の側で決める。
3. `publish/README.md` の `TODO(` をすべて埋める。数字は `factory-core` の「数字の扱い」の出所から取る。動画の URL は P1 の前に入れる。
4. `deploy.dev_url` が開けることと、workers.dev のサブドメインに個人の名前が入っていないことを確かめる。入っていれば操作者が決める。
5. 開発中に `/publish p1` を何度か実行する。何も変えないので、走査の失敗を 20:00 より前に見つけて直せる。

## agent がしてよいこと、しないこと

- してよい: `bash publish/export.sh [<revision>]`、`bash publish/scan.sh`、`bash publish/smoke.sh <url>`、`bash publish/check-public.sh`、`publish/README.md` と `publish/config.json` の編集。
- しない: `bash publish/push.sh`、visibility の変更、branch、tag、Actions の実行記録の削除、secret の値の読み書き、提出フォームへの入力。
- 走査で `FAIL` が出たら `push.sh` を勧めない。原因の file:line を報告し、直して ship してから P1 をやり直す。
- `warn`（置き換えで消えるファイルへの参照）は人が G2 で判断する。agent は一覧を報告し、勝手に消さない。

## 報告の形

各段で次の 4 行を返す。

1. 段と結果（例: `P1 scan passed, 74 files`）
2. 実行したコマンドと終了コード
3. 人がすること（例: `端末で bash publish/push.sh を実行し、y を入力`）
4. 次の段
