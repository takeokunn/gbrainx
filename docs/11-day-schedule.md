# 当日のタイムスケジュール

記号: [確認済] `01-event.md` の Luma の本文、[推測] 根拠からの見込み（計測が届いたら置き換える）、[未確認] 情報がない。

人が決めるのは G1（アイデアの確定）と G2（公開）だけ。それ以外の時間、AI は人を待たずに 1 周を回し続け、人は dev の URL を触って次に直すことを `/decide` で返す。

時刻はすべて目安で、過ぎても開発は止めない。凍結もない。守る時刻は提出の作業を始める 20:00 の 1 つだけ。

## 1 周

アイデア → 実装 → ship（push とデプロイ）→ 確認 → 次の判断。所要時間はすべて [推測]。

| 段階 | 誰が | 目安 |
| --- | --- | --- |
| 候補を選び、workspace を割り当てる | lead（AI） | 1 分 |
| 実装し、typecheck を通して commit | implementer（AI、2〜3 並列） | 8 分 |
| `bash factory/ship.sh`（rebase、gitleaks、build、push） | lead（AI） | 1〜2 分 |
| Actions のビルドとデプロイ、smoke | GitHub Actions | 2 分 |
| 隠しシナリオ（`adopt.sh`）と judge | AI（次の周と並行） | 待たない |
| dev の URL を触り、気づいたことを `/decide` で返す | 人 | 3 分。返さなくても AI は既定値で進む |

1 レーン 15 分で 1 周、2〜3 レーンを並列で回す。1 レーンあたり 14:30 までに約 4 周、15:00〜20:30 に約 22 周で、ship は 1 日に 50〜80 回の見込み [推測]。

## 時刻ごとの動き

役割は工場担当（lead のセッションを持つ。操作者を兼ねてよい）、プロダクト担当、発表担当。2 人なら工場担当がプロダクトを兼ねる。

| 時刻 | イベント | 人が決めること、すること | AI が自律で進めること | AI が止まって待つこと |
| --- | --- | --- | --- | --- |
| 前日まで | | 操作者: `cloudflare-deploy` の「操作者が事前に手作業ですること」（`wrangler login`、private repo の Actions の secret と `CLOUDFLARE_ENV=dev`）と `publish/denylist.local` | | |
| 12:00 | 受付、開発開始 [確認済] | 全員: `factory/README.md` の「最初に一度だけ」。`/kickoff` の比較表と Claude Design でアイデアと画面を作る | `/kickoff` の案の比較表 | |
| 12:30 | | G1: 全員でアイデアを確定し、工場担当が `spec/SPEC.md` の先頭と `factory/profile.json` の `product` を書く。続けて Claude Design の受け渡し（下の注）を 1 回行う | | G1 が書かれるまで実装を始めない |
| 12:30〜14:30 | | 工場担当: 隠しシナリオを 10 件ほど書く。プロダクト担当: 仕様の残りを書き、dev の URL を触る。最初の ship のあと `factory/profile.json` の `deploy.dev_url` を書く | 1 周を回す。最初の ship を 13:00 までに出し、dev の URL を開ける状態にする [推測] | |
| 14:30〜15:00 | オープニング、審査員紹介 [確認済] | 全員が聞く。審査基準、提出先、特別賞をメモする | `Queue` の候補を回し続ける。人の答えは既定値で代える | |
| 15:00〜16:00 | | 人は 1 周ごとに URL を触り、`/decide` で返す。発表担当は審査員に質問する | 1 周を回す | |
| 16:00 | | 目安: `/status` で合格数と ship の回数を見る。1 周も通っていなければ機能を 1 つに絞る | 1 周を回す | |
| 17:30 | | 目安: 発表担当が `/pitch` の台本を確定する | 台本と数字の表、judge の講評（ship と並行） | |
| 17:30〜19:45 | | 発表担当: dev の URL を場面ごとに撮る（`demo-and-submit` の「動画」）。19:45 を目安に上げ、URL を `publish/README.md` に書く | 1 周を回す | |
| 19:30 | 提出受付開始 [確認済] | | 1 周を回す | |
| 20:00 | | 遅くともここで提出の作業を始める（約 15 分）。P1 走査、P2 `push.sh`（工場担当）、P3 Terraform で public（操作者）、P4 確認、P5 URL を決めてフォームを送る（発表担当） | P1 と P4 の確認。1 周は止めない | `push.sh`、Terraform、フォームは人だけ（G2） |
| 20:30 | 提出締め切り [確認済] | | ここまで 1 周を回してよい | |
| 20:30〜21:30 | 審査、表彰 [確認済: 順序のみ。時刻と、会場でのデモの有無は未確認] | 受付で形式を聞く | | |

- 中間の発表や確認の時刻は Luma に書かれていない [未確認]。
- 20:00 は約 15 分の提出の作業 [推測] に、1 段のやり直しと会場の回線の遅さを見込んだ時刻。lead は 19:30 から周ごとに残り分数を報告し、過ぎても始まっていなければ毎周知らせる。
- いつでも提出できる状態は、`ship.sh`（CI と同じ typecheck、lint、test、build を通したものだけを push し、デプロイの後に smoke する）、Actions の同じ検査、`rollback.sh dev` で保つ。
- Claude Design の受け渡しは書き出したファイルを repo に置いて `/spec` に渡す。人の手間は約 8 分 [推測]。
  1. Claude Design の Export で「Export as standalone HTML」を選び、画面ごとのスクリーンショットと一緒に `spec/design/` に置く。採らなかった案は `docs/` に置く。
  2. 画面の名前と、各画面で利用者がすることを 1 行ずつ `spec/design/README.md` に書く。
  3. `bash factory/ship.sh -m "spec: add design" spec/design` で push する。氏名やメールアドレスが入っていれば `ship.sh` が止める。
  4. オーケストレーターに「`/spec spec/design/` を反映して `/build`」と頼む。
- 「Handoff to Claude Code」と共有 URL は使わない。前者は届く中身を公式の文書で確かめられず、`spec/` を通らずに `app/` を書く可能性がある [推測]。後者は組織の中だけの共有で、ログインのない agent は開けない見込み [推測]。claude.ai/design は 2026-12-14 に閉じるが、当日は使える [確認済: Claude の Help Center]。
- 目安の時刻は `.claude/skills/demo-and-submit/SKILL.md`、提出の作業の段 P0〜P5 は `.claude/skills/publish-submission/SKILL.md` にある。
