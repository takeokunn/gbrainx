# 準備と当日のチェックリスト

## 家を出る前（操作者の手作業）

- [ ] Claude Code を起動し、ログイン状態と残りの利用枠を確認する（この Mac は 2.1.336）
- [ ] Codex を起動し、ログイン状態を確認する
- [ ] API を直接使うなら `ant auth login` を済ませるか、`ANTHROPIC_API_KEY` の残高を確認する
- [ ] `gh auth status` が通る
- [ ] Cloudflare のダッシュボードで workers.dev のサブドメインを登録し、`npx wrangler login` と `npx wrangler whoami` を済ませる（wrangler は未インストール。手順は `.claude/skills/cloudflare-deploy/SKILL.md`）
- [ ] `publish/denylist.example` を `publish/denylist.local` に写し、チームの氏名や勤務先の名前を足す
- [ ] YouTube（限定公開）か Loom にログインし、短い動画を 1 本アップロードできるか試す
- [ ] 画面録画（Cmd+Shift+5）でマイク音声が入るか試す
- [ ] 案 C を選ぶ可能性があるなら、家の回線でローカルのコード生成モデルを取得する
- [ ] 事前に作った工場を提出用の public repo に含めてよいかは 14:30 に運営へ確認する、とメモしておく
- [ ] 持ち物: 充電器、延長コード、モバイル回線、イヤホンとマイク、名刺か LinkedIn の QR

## 自動でできたこと（このパッケージ）

- 工場ループ（`factory/` と `.claude/`。shellcheck は通過。エージェントを実際に走らせる試験はしていない）
- 提出時の清書の仕組み（`publish/`。手元の別 repo を公開先の代わりにして試した）
- アイデア 5 案、90 秒動画の構成、README の構成（`05-ideas-and-pitch.md`）

## 12:00–12:30 チームとアイデア

- [ ] 役割を決める: 工場担当（エージェントとシナリオ）、プロダクト担当（画面と API）、発表担当（台本、数字、動画、審査員への質問）
- [ ] 案を 1 つに決め、「誰が、何に困っていて、どう解くか」を英語一文で書く
- [ ] 開発は private repo で進める。提出用の public repo は作成済みで、提出時に清書する（`.claude/skills/publish-submission/SKILL.md`）

## 14:30 オープニングで聞くこと

- [ ] 審査基準と配点
- [ ] 特別賞の有無と種類
- [ ] 提出先、動画の形式（リンクでよいか）、再提出の可否
- [ ] 提供される API クレジット

## 開発中

- [ ] 16:00 までに工場が 1 周する（仕様 → 生成 → 検証 → デプロイ）
- [ ] 17:00 までに隠しシナリオを 10 件そろえ、合格数を表示できる
- [ ] 17:30 までに「仕様を変える → 工場が直す」のデモ手順が通る
- [ ] 発表担当は 17:30 までに台本を英語で書き、数字（所要時間、合格数）を埋める
- [ ] 18:30 機能凍結

## 18:30–19:30 動画と README

- [ ] デモ手順を 1 回通して録画する。失敗したら撮り直し、編集で早回しする（倍率を画面に出す）
- [ ] ナレーションを録る。字幕を付ける
- [ ] 90 秒以内に収める
- [ ] 公開する README を `publish/README.md` に英語で書き、動画リンクを先頭に置く（構成は `05-ideas-and-pitch.md`）

## 18:45–19:15 清書とデプロイの切り替え

手順は `.claude/skills/publish-submission/SKILL.md`。`/publish p1` のように段ごとに進める。

- [ ] 18:45 P1: `bash publish/export.sh main` と `bash publish/scan.sh` が通ったら、端末で `bash publish/push.sh` を実行して `y` を入力する（G2）
- [ ] 18:50 P2: public repo に secret `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` と変数 `CLOUDFLARE_ENV=submission` を登録する（操作者の手作業）
- [ ] 19:00 P3: public repo の Actions で「Deploy Worker」を手動実行する（G2 の人の作業）
- [ ] 19:05 P4: `bash publish/smoke.sh <URL>` が通り、ブラウザでデモの流れを 1 回通す
- [ ] 19:10 P5: private repo の変数 `CLOUDFLARE_ENV` を削除し、`publish/config.json` の `deploy_source` を `public` にする（G2 の人の作業）
- [ ] 19:15 P6: 提出する repo、アプリ、動画の URL を決め、`factory/DECISIONS.md` に G2 の行を書く
- [ ] 20:00 までに P4 が通らなければ、private repo からデプロイした URL で提出する

## 19:30 提出

- [ ] `/submit-check` を実行し、不合格の項目を確かめる
- [ ] 受付開始と同時に提出する
- [ ] 会場 Wi-Fi が遅ければモバイル回線でアップロードする
- [ ] 提出後は再提出しない
