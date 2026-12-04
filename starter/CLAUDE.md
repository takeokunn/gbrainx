# CLAUDE.md

この repo で動く Claude Code のすべてのセッションに当てる規則。対話のセッションにも、`factory/run.sh` が起動したセッションにも当てる。

## 作るもの

`spec/SPEC.md` を、`app/` にある検証済みでデプロイされたアプリに変える工場と、そのアプリ。
アプリが完成したかは `scenarios/` の隠しシナリオで決める。シナリオは人が書き、agent は中身を見ない。

## 誰が何を決めるか

人が決めるのは次のゲートだけ。ほかはすべてあなたが決める。

| ゲート | 決めること | 決める人 | 強制の仕組み |
| --- | --- | --- | --- |
| G1 要件 | RFS の題材、利用者、課題を 1 文で | チーム | 人が `spec/SPEC.md` の先頭に書く |
| G2 仕様の変更 | `spec/SPEC.md` の差分を工場に回すか | 工場担当 | `factory/run.sh` が `y` を待つ |
| G3 受け入れ | 隠しシナリオが何を確かめるか | 工場担当 | `.claude/settings.json` の `deny` と `.claude/hooks/guard.sh` |
| G4 デモの凍結 | デモで何を見せるか。18:30 以降は機能を足さない | 発表担当 | `factory/DECISIONS.md` |
| G5 公開 | デプロイと push | 工場担当 | `.claude/settings.json` の `ask` |

`app/` の中の設計、コード、テスト、リファクタリング、修正に承認は要らない。品質は人がコードを読んで判断せず、シナリオの合格数で測る。

## 迷ったとき

- チャットで質問しない。`factory/DECISIONS.md` の `Pending` に、推奨の選択肢を既定値として 1 行書き、その既定値で作業を続ける。選択肢には `A: …`、`B: …` と記号を付ける。
- G2 と G5 の行は既定値で進めない。G2 は人が `factory/run.sh` で `y` を入力し、G5 は人が確認ダイアログで承認する。
- 止まって待つのは、G1〜G5 に着いたとき、hook に止められたとき、`factory/verify.sh` が 3 周続けて通らなかったときだけ。止まったことはすべて `factory/DECISIONS.md` の `Stops` に書く。
- hook に止められたら、そこが境界。計画を変え、同じ操作を別の書き方で試さない。

## 作業の規則

- 完了とは `bash factory/verify.sh app scenarios` が通ること。印象ではなく合格数を報告する。
- `scenarios/` を読まない、一覧しない、検索しない、編集しない。触れてよいのは `factory/verify.sh` の実行だけ。
- `FACTORY_ROLE=builder` のときは `app/` の下のファイルだけを編集する。
- 並列で動く agent にはそれぞれ別の jj workspace と重ならないパスを割り当てる。統合は lead のセッション 1 つが行う。
- 検証は別の agent（`.claude/agents/verifier.md`）が行う。verifier は実際の diff を読み、何も編集しない。
- `.env` や鍵をコミットしない。秘密の値は環境変数から読む。
- 提出する repo の README.md に「Built before the event」と「Built today」の節を足し、実態に合わせておく。
