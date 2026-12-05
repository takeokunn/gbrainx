# 決定事項

人への問いの受信箱。agent はチャットで質問せず、`Pending` に 1 行を足して既定値で続ける。人は `/decide <id> <choice>` で答え、`Decided` に移るのはそのときだけ。

- id は `D1`、`D2` の連番。時刻は `date +%H:%M`。ゲートは `G1`、`G2`、ゲート外は `-`。
- 問いは 1 文。選択肢は `A: …`、`B: …`（2〜3 個）。既定値は推奨の記号と理由 1 文。
- 期限はゲート外の行だけに書き、書いた時刻の 15 分後にする。期限を過ぎた行は既定値で決まったものとして扱う。G1 と G2 の行は期限を書かず、既定値で進めない。
- 止まったことは `Stops` に、時刻、誰が、種類（`permission`、`hook`、`error`、`wait`）、内容を書く。

## Pending

| id | 時刻 | ゲート | 問い | 選択肢 | 既定値（推奨） | 期限 |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | 14:10 | G1 | チーム（`team` の factory_owner、product_owner、presenter）は誰か。SPEC は「チーム 2人」とだけ書く | A: 氏名は書かず役割だけ置く、B: 人が氏名の代わりに表示名を指定する | 既定値なし。工場は止めず、`unset` のまま進む | |
| D2 | 14:10 | G1 | 時刻（`times`）は既定のままでよいか。SPEC の「開発時間 6〜8時間」「発表 90秒」は `times` の項目ではない | A: 既定のまま、B: 人が改める | 既定値なし。A のまま進める | |
| D3 | 14:10 | G1 | 提出（`submission`）の未確認の項目（repo の公開要否、動画の置き場、審査基準、特別賞）はいつ確かめるか。SPEC は「成果物は公開 URL 1つと予備の録画 1本」とだけ書く | A: 人が主催者に確かめて知らせる、B: 17:30 の `/pitch` までに調べる | 既定値なし。`unconfirmed` のまま進む | |
| D4 | 14:10 | G1 | `product` の `rfs` と `first_customer` は SPEC に書かれていない。どう扱うか | A: `unset` のまま、B: 人が文面を送る | 既定値なし。A のまま進める | |
| D5 | 14:20 | - | レベル B の永続化（SPEC B-3）をどうするか | A: Worker のメモリ保持（再起動で消える、デモ中は十分）、B: Cloudflare KV か D1 を足す | A。B は課金と束縛の設定が人の作業になる | 14:35 |
| D6 | 14:20 | - | live の Claude API キー（`ANTHROPIC_API_KEY`）を、deploy した dev の Worker にも置くか | A: 手元の `.dev.vars` だけ（deploy 先は mock のまま）、B: dev の Worker secret にも置く（人が `wrangler secret put`） | A。B は人が登録したときだけ live になる | 14:35 |
| D7 | 14:20 | - | E2E の道具と回す段階 | A: `@playwright/test` を devDependency に足し、ship のあとに公開 URL に対して回す、B: 手動確認だけ | A | 14:35 |
| D8 | 14:41 | - | live の購入ボタンをどうするか | A: 何もしない。購入は MCP の buy が行い、画面は session SSE に追従する、B: live でもボタンから API の buy を呼ぶ | A。購入を MCP に任せる設計に合わせる | 14:56 |

## Decided

| id | 時刻 | ゲート | 選んだもの | 決めた人 |
| --- | --- | --- | --- | --- |

## Stops

| 時刻 | 誰が | 種類 | 内容 |
| --- | --- | --- | --- |
| 14:10 | orchestrator | wait | G1 の文面（`spec/SPEC.md`）の 3 行目「日付 · 氏名」の 1 行を、チームの個人情報にあたるため書き写さなかった。それ以外は一字も変えていない。`factory/profile.json` の `product` の `user` と `problem` は、`spec/SPEC.md` の「全体構成」と A-5 の課題の文から一語も変えずに抜き出した |
