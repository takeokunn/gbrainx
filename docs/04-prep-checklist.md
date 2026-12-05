# 準備と当日のチェックリスト

## 家を出る前（操作者の手作業）

- [ ] Claude Code を起動し、ログイン状態と残りの利用枠を確認する（この Mac は 2.1.336）
- [ ] Codex を起動し、ログイン状態を確認する
- [ ] API を直接使うなら `ant auth login` を済ませるか、`ANTHROPIC_API_KEY` の残高を確認する
- [ ] `gh auth status` が通る
- [ ] Cloudflare のダッシュボードで workers.dev のサブドメインを登録し、`pnpm -C app exec wrangler login` と `pnpm -C app exec wrangler whoami` を済ませる（先に `pnpm -C app install`。手順は `.claude/skills/cloudflare-deploy/SKILL.md`）
- [ ] `publish/denylist.example` を `publish/denylist.local` に写し、チームの氏名や勤務先の名前を足す
- [ ] Claude Design（claude.ai/design）にログインし、試しの画面を「Export as standalone HTML」で書き出せるか試す
- [ ] YouTube（限定公開）か Loom にログインし、短い動画を 1 本アップロードできるか試す
- [ ] 画面録画（Cmd+Shift+5）でマイク音声が入るか試す
- [ ] 案 C を選ぶ可能性があるなら、家の回線でローカルのコード生成モデルを取得する
- [ ] 事前に作った工場を提出する repo に含めてよいかは 14:30 に運営へ確認する、とメモしておく
- [ ] 持ち物: 充電器、延長コード、モバイル回線、イヤホンとマイク、名刺か LinkedIn の QR

## 自動でできたこと（このパッケージ）

- 工場ループ（`factory/` と `.claude/`。shellcheck は通過。エージェントを実際に走らせる試験はしていない）
- 提出時に履歴を 1 commit に置き換えて公開する仕組み（`publish/`。置き換えの push は dry-run だけで試した）
- アイデア 5 案、90 秒動画の構成、README の構成（`05-ideas-and-pitch.md`）

## 12:00–12:30 チームとアイデア

- [ ] 役割を決める: 工場担当（エージェントとシナリオ）、プロダクト担当（画面と API）、発表担当（台本、数字、動画、審査員への質問）
- [ ] 案を 1 つに決め、「誰が、何に困っていて、どう解くか」を英語一文で書く
- [ ] 開発は private repo で進め、提出直前にその repo を public にする。調査資料や個人情報はどのファイルにも書かない（`CLAUDE.md`）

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

## 動画と README（開発と並行）

- [ ] dev の URL を場面ごとに録画する。撮り直すのはその場面だけで、開発は止めない。編集で早回しする（倍率を画面に出す）
- [ ] ナレーションを録る。字幕を付ける
- [ ] 90 秒以内に収める
- [ ] 公開する README を `publish/README.md` に英語で書き、動画リンクを先頭に置く（構成は `05-ideas-and-pitch.md`）
- [ ] 19:45 を目安に動画を上げ、URL を README に書く

## 遅くとも 20:00 に提出の作業（約 15 分。開発は止めない）

手順は `.claude/skills/publish-submission/SKILL.md`。`/publish p1` のように段ごとに進める。

- [ ] P1: `bash publish/export.sh` と `bash publish/scan.sh` が通る
- [ ] P2: 端末で `bash publish/push.sh` を実行して `y` を入力し、履歴を 1 commit に置き換える（G2）
- [ ] P3: private-terraform で repo を public にして apply する（G2、操作者）
- [ ] P4: `bash publish/check-public.sh` と `bash publish/smoke.sh <URL>` が通り、ログアウトしたブラウザで repo とデモの流れを 1 回通す
- [ ] P5: `/submit-check` を実行し、提出する repo、アプリ、動画の URL を `factory/DECISIONS.md` の G2 の行に書いて、提出フォームを 1 回だけ送る
- [ ] 会場 Wi-Fi が遅ければモバイル回線を使う
