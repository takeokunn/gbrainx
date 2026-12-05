# GbrainX モック仕様（ハッカソン発表用）

## 概要とスコープ

GbrainX は 2段階で作ります。**パートA モック**は発表に必ず使う必須部分で、サーバー・AI・決済なしに 1枚の Web ページで決まった演出を再生します。**パートB 実装**は時間が余ったら、モックの部品を 1つずつ本物に置き換えます。置き換えに失敗しても、モックのまま発表できます。見た目と動きの正本は、キャンバスの「ライブデモ」アートボードです。

| 制約 | 値 |
| --- | --- |
| チーム | 2人 |
| 開発時間 | 6〜8時間（1日） |
| 発表 | 90秒（デモ込み） |
| 成果物 | 公開 URL 1つ（静的サイト）と予備の録画 1本 |

| 機能 | パートA モック（必須） | パートB 実装（余力があれば） |
| --- | --- | --- |
| 画面 | ファクトリーとライブエージェントの 2画面 | 同じ画面のまま、データの出どころだけ差し替える |
| 枝刈り | 固定の 8ページ、押して保持／枝刈りを切替 | Claude API でページを 5分類（B4） |
| 蒸留 | 固定のナレッジグラフ | Claude API で Markdown とノードを生成（B3） |
| 秘密除去 | 固定の 3件を表示 | 正規表現＋エントロピーで本当に検出（B2） |
| 効果検証 | 固定の 0/3 → 3/3 | Brain あり／なしで Claude Code を実行（B5、当日は作らない） |
| Claude Code の購入と装着 | 固定のログと数字を時間どおり表示 | 本物の Claude Code が MCP で購入・装着し、画面が追従（B1） |
| 決済 | 数字が変わるだけ | サーバー側の模擬残高と取引台帳（B1 に含む） |
| サーバーと DB | なし | 既存リポジトリに API と永続化を追加 |

## 全体構成（パートB 完成時の姿）

完成形では、メモリを出品するクリエイターと、実行中に知識を買う Claude Code が、パックストアだけを共有します。Claude Code は gbrainx MCP サーバーを通してのみマーケットに触れます。パートA のモックはこの図のどの部品も持たず、画面に見える結果だけを再現します。

```mermaid
flowchart LR
  subgraph 作る側
    M[GBrain メモリ<br>ローカルの ~/brain] --> F[Factory API<br>枝刈り → 蒸留 → 秘密除去 → 効果検証]
    F --> S[(パックストア)]
  end
  subgraph 使う側
    C[Claude Code] --> X[gbrainx MCP<br>search・simulate・buy・mount]
    X --> E[Exchange API]
    E --> W[(ウォレット台帳<br>模擬残高・作者へ 90%)]
  end
  E -- パック取得 --> S
```

クリエイターの出品フロー:

1. ファクトリー画面で \~/brain をアップロード
2. 枝刈りの分類を確認し、必要ならバブルを押して保持／枝刈りを変更
3. コンパイル＆検証で 4ゲートを通過（約 60秒、デモでは保存済み結果の再生も可）
4. 出品すると、パックストアに $0.50 / マウントで並ぶ

Claude Code の購入〜解決フロー:

1. 同じエラーで 2回失敗すると、CLAUDE.md のルールに従って gbrainx.search を呼ぶ
2. 候補を simulate し、解決予測 0.8 以上かつ予算内なら buy
3. mount でパック本文をコンテキストに入れ、出典を明記して修正
4. 試行 3 が成功し、作者に $0.45 が入る

モックでは、上の 2つの流れを、画面上の固定演出だけで再現します（A-1〜A-3）。

## A-1 モック: ファクトリー画面

ファクトリー画面の操作は「アップロード」「コンパイル＆検証」「出品してライブへ」の 3つのボタンと、メモリのチップ 8個です。画面の文言はすべて A-3 の辞書（日本語・英語）から出し、下の表では辞書のキー名で書きます。色は「成功 = 緑」「失敗 = 赤」「ループ = 黄」の意味にだけ使い、それ以外は白と灰色です。

| 領域 | 初期表示 | 操作と反応 |
| --- | --- | --- |
| ヘッダー（両画面共通） | ロゴ「GbrainX」、タブ tabFactory / tabAgent、進行バー 4本、言語 JA / EN、↻（aria-label は restart） | タブで画面切替。言語は即時に切り替わり、画面の状態と進行中の演出はそのまま。↻ で言語以外の全状態を初期値に戻し、動いているタイマーをすべて止める |
| 進行バー | 1本目が白く長い、他は灰色 | 終わった段階は緑、現在の段階は白く長い。現在の段階 = 解決済みなら 4（全部緑）、購入後なら 3、出品後なら 2、検証完了なら 1、それ以外は 0 |
| メモリ | 見出し memTitle、破線のボタン upload と「\~/brain」 | 押すとチップ 8個（A-3 の順）。専門知識 3個は保持（緑の枠）、5個は枝刈り（灰色の破線と取り消し線）。右上に kept。チップを押すと保持と枝刈りが入れ替わる。検証中は押しても変化しない。下に凡例 legendKeep / legendPrune |
| 4ゲート | 灰色の円 4つ（gates）、下に「—」 | 実行中: 白い回転リング＋running。通過: 緑の円＋stats の値。円の間の線は右のゲートが始まった時点で緑 |
| コンパイルボタン | compile | 押すと A-3 のタイミングで進行。実行中は verifying で押せない。完了後は again で、押すと最初から再生。未アップロードで押したらアップロード済みにしてから開始 |
| パック | 破線の枠と packPlaceholder | 検証完了で緑の枠のカード: verifiedPack、パック名、packLift、packScrub、「$0.50」＋perMount、ボタン publish。押すと出品済みになりライブエージェント画面へ。カードの中身は保持数に関係なく固定 |
| 結果カード 3枚 | graphTitle / scrubTitle / evalTitle を不透明度 35% で表示 | 蒸留が通るとグラフが 100%（3ノードのツリー表記）。秘密除去が通ると残り 2枚が 100%（秘密 3行を赤の取り消し線 → 伏せ字、評価は without の 0/3 と with の緑の棒）。緑の棒は完了時に 2px → 88px へ 1秒で伸び、「…」が「3/3」になる |

## A-2 モック: ライブエージェント画面

ライブエージェント画面は「詰まり」から始まり、buy のボタンを押すと 2.1秒で「解決」まで自動で進みます。ファクトリーで出品していなくても購入できます（発表のやり直し用）。文言は A-3 の辞書のキー名で書きます。

| 領域 | 詰まり | 購入中（0〜0.9秒） | 再試行（0.9〜2.1秒） | 解決（2.1秒〜） |
| --- | --- | --- | --- | --- |
| 状態 | 赤い枠と点滅する赤丸、status.stuck | 灰色の枠と点滅する白丸、status.mounting | 同じ見た目で status.running | 緑の枠と緑丸、status.solved |
| 予算 | budget「$10.00」 | $10.00 に取り消し線＋「→ $9.50」 | 同左 | 同左 |
| 作者の収益 | royalty「+$0.00」（灰色） | 「+$0.45」（緑） | 同左 | 同左 |
| Claude Code ログ | ✗ attempt1「ld: cannot find -lssl」、✗ attempt2 同じエラー＋黄色の loop | 変化なし | attempt3 が回転マークと a3Run で現れる | attempt3 が緑の ✓ と a3Done、右に「1.2s」 |
| マッチカード | matched、パック名、「98%」と predicted、白い横棒、✓ badgeVerified・packLift・packScrub、白いボタン buy | ボタン mounting（押せない）、下に「gbrain mount · 」＋fetching | 「gbrain mount · 」＋tokens（緑丸） | ボタンが緑の文字で swapped |
| マウントされた知識 | mountedTitle、灰色の 3ノードのツリー、右上 notMounted | 変化なし | ツリーが白に変わり右上 live（緑）、差分 2行と cite が現れる | 同左 |

マッチカード下の resetAgent は、この画面だけを「詰まり」に戻し、進行中のタイマーを止めます（ファクトリーの状態と出品済みフラグはそのまま）。

## A-3 モック: 状態・タイミング・固定データ

モックの状態は次の 1つのオブジェクトだけです。画面の表示はすべてこの状態から計算し、保存（localStorage 等）はしません。再読み込みで初期値に戻ります。

```ts
type View = 'factory' | 'agent';
type FactoryPhase = 0 | 1 | 2 | 3 | 4 | 5; // 0=待機, 1〜4=ゲートn実行中, 5=検証完了
type AgentPhase = 'stuck' | 'mounting' | 'running' | 'solved';
type Lang = 'ja' | 'en';

interface DemoState {
  lang: Lang;                    // 初期値 URL の ?lang=、無ければ 'ja'。↻ でも変えない
  view: View;                    // 初期値 'factory'
  loaded: boolean;               // 初期値 false
  keep: Record<string, boolean>; // 初期値 専門知識 3件だけ true
  fPhase: FactoryPhase;          // 初期値 0
  published: boolean;            // 初期値 false
  aPhase: AgentPhase;            // 初期値 'stuck'
}
```

| コンパイル押下からの時間 | fPhase | 画面で起きること |
| --- | --- | --- |
| 0 ms | 1 | 枝刈り 実行中 |
| 1000 ms | 2 | 枝刈り 通過、蒸留 実行中 |
| 2000 ms | 3 | 蒸留 通過、秘密除去 実行中、ナレッジグラフカード 100% |
| 3100 ms | 4 | 秘密除去 通過、効果検証 実行中、秘密除去カードと因果評価カード 100% |
| 4200 ms | 5 | 効果検証 通過、緑バーが伸びる、パックカード表示、進行ドット 1つ目が緑 |

| 購入押下からの時間 | aPhase |
| --- | --- |
| 0 ms | mounting |
| 900 ms | running |
| 2100 ms | solved |

固定データ（メモリのチップはこの順で並べる。言語で変わらない）:

```json
{
  "memoryPages": [
    { "id": "nixos-stdenv", "expertise": true },
    { "id": "pkg-config", "expertise": true },
    { "id": "openssl-dev-output", "expertise": true },
    { "id": "acme-edge-server", "expertise": false },
    { "id": "standup-notes", "expertise": false },
    { "id": "oncall-rotation", "expertise": false },
    { "id": "customer-8812", "expertise": false },
    { "id": "aws-prod-account", "expertise": false }
  ],
  "pack": {
    "title": "NixOS Native C-Lib Linking Fix",
    "nodes": ["nixos-stdenv", "pkg-config", "openssl-dev-output"],
    "scrubbed": [
      { "before": "AKIA4XZ7Q2EX…", "after": "[REDACTED_AWS_KEY]" },
      { "before": "internal.corp.local", "after": "[REDACTED_HOST]" },
      { "before": "ghp_EXAMPLEa91f…", "after": "[REDACTED_GH_TOKEN]" }
    ],
    "eval": { "without": "0/3", "with": "3/3", "lift": "0% → 100%" },
    "price": "$0.50",
    "confidence": "98%"
  },
  "agent": {
    "command": "nix build · aarch64",
    "error": "ld: cannot find -lssl",
    "budgetBefore": "$10.00",
    "budgetAfter": "$9.50",
    "royaltyBefore": "+$0.00",
    "royaltyAfter": "+$0.45",
    "attempt3Seconds": "1.2s",
    "diff": ["+ nativeBuildInputs = [ pkg-config ];", "+ buildInputs = [ openssl ];"]
  }
}
```

画面の文言の辞書（`{n}` は保持数、`{id}` はページ id に置き換える）:

```json
{"ja":{"viewsLabel":"画面切り替え","tabFactory":"① ファクトリー","tabAgent":"② ライブエージェント","progressLabel":"デモの進行","restart":"デモを最初から","steps":["コンパイル","出品","購入","解決"],"memTitle":"あなたのメモリ","kept":"{n} / 8 件を保持","upload":"GBrain メモリをアップロード","legendKeep":"専門知識（出品）","legendPrune":"枝刈り（端末に残る）","prune":"{id} を枝刈り","keepIt":"{id} を保持","gates":["枝刈り","蒸留","秘密除去","効果検証"],"stats":["{n}件保持","3ノード","3件除去","+100%"],"running":"実行中…","compile":"コンパイル＆検証","verifying":"検証中…","again":"もう一度実行","verifiedPack":"検証済みパック","packLift":"効果 +100%（0/3 → 3/3）","packScrub":"秘密 3件除去","perMount":"/ マウント","publish":"出品してライブへ","packPlaceholder":"パック","graphTitle":"ナレッジグラフ","graphMeta":"3ノード · 5リンク","scrubTitle":"秘密情報の除去","scrubMeta":"再スキャン 0件","evalTitle":"因果評価","without":"Brainなし","with":"Brainあり","status":{"stuck":"Claude Code が詰まっています","mounting":"GBrain を購入中…","running":"マウント完了・再試行中","solved":"GBrain で解決"},"budget":"予算","royalty":"作者の収益","attempt1":"試行 1","attempt2":"試行 2","attempt3":"試行 3 · GBrain 使用","loop":"ループ","a3Run":"aarch64 向け openssl をリンク中…","a3Done":"ビルド成功 · テスト 12/12","matched":"マーケットで自動マッチ","predicted":"解決予測","badgeVerified":"検証済み","buy":"購入してホットスワップ · $0.50","mounting":"マウント中…","swapped":"ホットスワップ完了","fetching":"取得中…","tokens":"+412 トークン","resetAgent":"この画面をリセット","mountedTitle":"マウントされた知識","live":"稼働中","notMounted":"未マウント","cite":"出典 [1] session#a91f · [2] nixpkgs manual"},"en":{"viewsLabel":"Views","tabFactory":"① Factory","tabAgent":"② Live agent","progressLabel":"Demo progress","restart":"Restart demo","steps":["Compile","Publish","Buy","Solved"],"memTitle":"Your memory","kept":"{n} / 8 kept","upload":"Upload GBrain memory","legendKeep":"Expertise (listed)","legendPrune":"Pruned (stays local)","prune":"Prune {id}","keepIt":"Keep {id}","gates":["Prune","Distill","Scrub","Verify"],"stats":["{n} kept","3 nodes","3 removed","+100%"],"running":"Running…","compile":"Compile & verify","verifying":"Verifying…","again":"Run again","verifiedPack":"Verified pack","packLift":"+100% lift (0/3 → 3/3)","packScrub":"3 secrets removed","perMount":"/ mount","publish":"Publish and go live","packPlaceholder":"Pack","graphTitle":"Knowledge graph","graphMeta":"3 nodes · 5 links","scrubTitle":"Secrets removed","scrubMeta":"rescan: 0","evalTitle":"Causal eval","without":"without","with":"with","status":{"stuck":"Claude Code is stuck","mounting":"Buying GBrain…","running":"Mounted · retrying","solved":"Solved with GBrain"},"budget":"Budget","royalty":"Author earnings","attempt1":"Attempt 1","attempt2":"Attempt 2","attempt3":"Attempt 3 · with GBrain","loop":"loop","a3Run":"Linking openssl for aarch64…","a3Done":"Build passed · tests 12/12","matched":"Matched on the market","predicted":"predicted fix","badgeVerified":"verified","buy":"Buy & hot-swap · $0.50","mounting":"Mounting…","swapped":"Hot-swapped","fetching":"fetching…","tokens":"+412 tokens","resetAgent":"Reset this screen","mountedTitle":"Mounted knowledge","live":"live","notMounted":"not mounted","cite":"Sources [1] session#a91f · [2] nixpkgs manual"}}
```

配色はモックと LP で共通です。背景 #0B0B0C、面 #111113、罫線 #1F1F22 と #2A2A2E、文字 #EDEDED、補助文字 #A9A9AE と #8F8F94、弱い文字 #5F5F64。意味の色は成功 #3DDC97（面 #12241B、枠 #2E5A45）、失敗 #FF6B6B（面 #2A1414、枠 #5A2626）、ループ #E5B85C の 3つだけです。主ボタンは白地 #EDEDED に黒文字。フォントは Inter・Noto Sans JP・JetBrains Mono。画面幅は最大 1320px で中央寄せです。

## A-4 90秒の発表台本

発表前に ↻ を押し、ブラウザを全画面・ズーム 100% にしてファクトリー画面から始めます。クリックは合計 4回です。

| 時間 | 画面 | 操作 | 話すこと（要旨） |
| --- | --- | --- | --- |
| 0:00–0:12 | ファクトリー | なし | AI エージェントは同じエラーでループする。解決策は人のメモリの中にある |
| 0:12–0:22 | ファクトリー | ① アップロード | 自分の GBrain メモリを入れると、個人情報や社内情報は自動で枝刈りされ、端末から出ない |
| 0:22–0:36 | ファクトリー | ② コンパイル＆検証 | 鍵を 3件消し、Brain ありとなしで比べて 0/3 が 3/3 になることを証明する |
| 0:36–0:44 | ファクトリー → ライブ | ③ 出品してライブへ | 効いた知識だけが $0.50 で出品される |
| 0:44–1:10 | ライブ | ④ 購入してホットスワップ | 詰まった Claude Code が実行中に自分で見つけて買い、その場で装着して解決する |
| 1:10–1:30 | ライブ（解決後） | なし | 作者には $0.45。デバッグの苦労が資産になる。GbrainX |

## A-5 LP（ランディングページ）

LP は `/` に置く 1ページで、目的は審査員を `/demo` に送ることです。見た目の正本はキャンバスの「06 LP」アートボード、文言は下の表で固定です（日本語・英語の両方）。ボタンの行き先はすべて `/demo` です。

| 順 | セクション | 日本語 | English |
| --- | --- | --- | --- |
| 1 | ヘッダー | ロゴ「GbrainX」、リンク「仕組み」「安全性」、言語切替 JA / EN、ボタン「デモを見る」 | Logo, links “How it works” “Safety”, JA / EN switch, button “Watch the demo” |
| 2 | ヒーロー | 小見出し「Claude Code 向けの知識マーケット」、見出し「詰まった AI に、／検証済みの知識を。」（2行目はグレー）、説明「Claude Code が実行中に詰まったら、マーケットから検証済みの解決策を買い、その場で装着する。」、ボタン「デモを見る」「メモリを出品する」、コマンド `$ claude mcp add gbrainx` -- npx -y gbrainx-mcp | “A knowledge market for Claude Code” / “When your agent is stuck, / it buys a fix that works.” / “Claude Code finds a verified fix on the market mid-run, pays for it, and mounts it on the spot.” / “Watch the demo” “List your memory” |
| 3 | 製品画面 | ライブ画面を 3列で静止表示（試行ログ、98% と $0.50、マウントした知識と差分）、下に「デモ画面。2回失敗した Claude Code が、パックを買って 3回目で通る。」 | Same frame, caption “Demo screen. Claude Code fails twice, buys a pack, and passes on the third try.” |
| 4 | 課題 | 「エージェントは同じエラーでループする」「解決策は誰かのメモの中にある」「メモには鍵や社内情報が混ざっていて共有できない」 | “Agents retry the same error in a loop” “The fix lives in someone’s notes” “Those notes are full of keys and internal hosts” |
| 5 | 仕組み（#how） | 見出し「一度解かれた問題を、次の AI がそのまま使えるように。」、3列「アップロードして枝刈り」「秘密を消して、効果を測る」「実行中に買って装着」、各列に実データの短いモノスペース表示 | “A problem solved once stays solved for every agent after.” / “Upload and prune” “Scrub secrets, measure the effect” “Buy and mount mid-run” |
| 6 | 数字 | 0 → 3/3 テスト合格数、1.2s 装着から解決まで、$0.50 1回の装着、90% 作者の取り分、注記「数値はデモのシナリオ値です。」 | tests passed / from mount to fix / per mount / to the author / “Figures are from the demo scenario.” |
| 7 | 安全性（#safety） | 見出し「共有しても、漏れない。」、「枝刈りしたページは送信しない」「鍵と社内ホストを伏せ字にする」と各 1文 | “Shared, not leaked.” / “Pruned pages are never sent” “Keys and internal hosts are redacted” |
| 8 | 締めとフッター | 「あなたが一度解いた問題は、もう誰の AI も詰まらせない。」＋ボタン、フッター「GbrainX · c0mpiled ハッカソン作品 · 2026」 | “Solve it once. No one’s agent gets stuck on it again.” / “GbrainX · built at the c0mpiled hackathon · 2026” |

配色は背景 #0B0B0C、文字 #EDEDED、補助文字 #8F8F94 と #A9A9AE、罫線 #1F1F22。色の意味は「成功・保持 = #3DDC97」「失敗 = #FF6B6B」「ループ = #E5B85C」の 3つだけで、装飾には使いません。スマートフォン幅では各セクションを縦 1列にし、ヘッダーのページ内リンクを隠します。

## B-0 実装: モックからの置き換え方

実装はモックの画面を作り直さず、データの出どころだけを差し替えます。URL の `?mode=mock`（既定）と `?mode=live` で切り替え、live で失敗した部品は自動でモックの値に戻ります。

| 段階 | 置き換えるもの | 完了条件 | 目安 |
| --- | --- | --- | --- |
| B1 Claude Code 連携 | ライブ画面の全表示、予算と収益 | 本物の Claude Code が 2回失敗 → search → simulate → buy → mount → 試行 3 成功、画面が SSE で追従 | 2.5時間 |
| B2 秘密除去 | 秘密情報の除去カード | デモ用セッションログから 3件検出、再スキャン 0件 | 0.5時間 |
| B3 蒸留 | ナレッジグラフ | Claude API でパック Markdown を生成し、ノードを抽出 | 1時間 |
| B4 枝刈り分類 | バブルの初期の保持／枝刈り | 8ページを 5分類し、結果が固定データと一致 | 0.5時間 |
| B5 効果検証 | 因果評価カード | holdout 3件を Brain あり／なしで実行 | 当日は作らない |

着手順は、モック完成 → B1（担当A）と B2 → B3 → B4（担当B）を並行。以下 B-1〜B-4 は実装する場合の詳細仕様です。

## B-1 実装: パイプライン

出品は 4つのゲートを順に通り、1つでも不合格なら出品できません。目標は 4ゲート合計で 60秒以内（効果検証が大半）、デモでは事前実行の結果を再生する予備も持ちます。

| ゲート | 入力 | 処理 | 出力 | 合格条件 |
| --- | --- | --- | --- | --- |
| 1 枝刈り | \~/brain の全ページ＋セッションログ | 各ページを LLM で 5分類（expertise / project / personal / pii / secret）。expertise だけ初期値で保持、画面で手動変更可 | 保持ページの一覧 | 保持が 1件以上、かつ personal・pii に分類されたページが保持されていない |
| 2 蒸留 | 保持ページ＋セッションの成功 diff | 症状・原因・修正・アンチパターンの 4見出しの Markdown に要約。用語を \[\[wiki-link\]\] 化し、各主張に出典を付与 | パック本文、ノードとリンク | 出典のない主張が 0件 |
| 3 秘密除去 | パック本文 | 正規表現（AWS キー、GitHub トークン、秘密鍵ほか）、高エントロピー文字列、社内ホスト名（\*.local, \*.corp など）を \[REDACTED\_種類\] に置換し、置換後に再スキャン | 除去後本文、除去レポート | 再スキャンでの検出が 0件 |
| 4 効果検証 | 除去後のパック、holdout 課題 3件 | 同じ Claude Code・同じ課題を Brain なし／ありで 1回ずつ実行 | 合格数（なし・あり）、リフト | あり ≧ 2/3、かつ あり − なし ≧ 1件 |

holdout 課題は、セッションから次の手順で自動生成します。

1. セッションログから失敗したコマンドとエラーシグネチャ（例: ld: cannot find -lssl）を取り出す
2. 成功 diff を当てる前のリポジトリ状態を、最小の再現環境（Dockerfile＋失敗コマンド）として切り出す
3. LLM でターゲットや依存を変えた変種を 2件作る（例: aarch64 → riscv64、openssl → libcurl＋openssl）
4. 合格判定は「失敗コマンドが終了コード 0 で終わり、既存テストが通る」こと
5. 元の課題そのものは評価に使わず、変種 3件（元の別ターゲット 1件＋変種 2件）で測る

Brain なしで既に合格する課題は「簡単すぎる」として捨て、作り直します。

## B-2 実装: データモデル

データは 5種類で、サーバー側に永続化します（方式は既存リポジトリに合わせる）。パック本文は GBrain と同じ Markdown のまま保存し、そのまま GBrain に取り込める形を保ちます。

```ts
type PageClass = 'expertise' | 'project' | 'personal' | 'pii' | 'secret';

interface MemoryPage {        // アップロードされた GBrain のページ
  id: string;                 // 例: 'pkg-config'
  title: string;
  markdown: string;
  class: PageClass;           // 枝刈りゲートの分類結果
  keep: boolean;              // 画面で切り替えた最終判断
}

interface GBrainPack {        // 出品される単位
  id: string;                 // 例: 'nixos-native-clib-linking'
  version: string;            // 例: '1.0'
  title: string;
  errorSignatures: string[];  // 例: ['ld: cannot find -lssl']
  markdown: string;           // 秘密除去後の本文（[[wiki-link]] と出典つき）
  nodes: string[];            // 例: ['nixos-stdenv', 'pkg-config', 'openssl-dev-output']
  citations: { id: string; source: string }[];
  scrub: { kind: string; count: number }[];  // 例: [{ kind: 'AWS_KEY', count: 1 }]
  eval: EvalReport;
  priceUsd: number;           // 0.50
  creatorShare: number;       // 0.90
  status: 'draft' | 'verified' | 'listed' | 'rejected';
  createdAt: string;
}

interface EvalReport {
  tasks: { name: string; without: boolean; with: boolean; seconds: number }[];
  passedWithout: number;      // 0
  passedWith: number;         // 3
  lift: number;               // (passedWith - passedWithout) / tasks.length
}

interface Wallet {
  id: string;                 // 'agent-demo' | 'creator-demo' | 'platform'
  balanceUsd: number;         // agent-demo は 10.00 から開始
  budget?: { perPurchaseUsd: number; perSessionUsd: number };
}

interface Transaction {
  id: string;
  packId: string;
  buyer: string; creator: string;
  amountUsd: number;          // 0.50
  creatorUsd: number;         // 0.45
  platformUsd: number;        // 0.05
  sessionId: string;          // 購入した Claude Code のセッション
  at: string;
}
```

## B-3 実装: MCP ツールと API

Claude Code には gbrainx という MCP サーバーを 1つ追加し、ツールは 4つだけ公開します。MCP サーバーは Exchange API を呼ぶ薄い中継で、画面も同じ API を見ます。

| ツール | 入力 | 出力 | 失敗時 |
| --- | --- | --- | --- |
| gbrainx.search | errorSignature, repoContext（言語・ターゲット・依存） | 候補パック最大 3件（id, title, lift, price） | 0件なら「該当なし」を返し、エージェントは自力で続行 |
| gbrainx.simulate | packId, errorSignature | 解決予測（0〜1）と根拠 1行 | 予測 0.8 未満なら購入しない（D 決定事項） |
| gbrainx.buy | packId, sessionId | 取引 id、残高 | 予算超過・残高不足なら購入せず理由を返す |
| gbrainx.mount | packId | パック本文（Markdown）、トークン数 | 未購入なら 402 相当のエラー |

Claude Code が自分から買いに行くきっかけは、プロジェクトの CLAUDE.md に書く次のルールです。

- 同じエラーで 2回失敗したら gbrainx.search を呼ぶ
- 候補があれば simulate し、予測 0.8 以上かつ予算内なら buy → mount
- 装着した内容を出典として明記してから修正する

Exchange API（画面と MCP サーバーが使う）:

| メソッドとパス | 用途 |
| --- | --- |
| POST /memory | \~/brain のページとセッションログを受け取り、枝刈り分類を返す |
| PATCH /memory/:pageId | 保持／枝刈りの切替 |
| POST /packs/compile | 4ゲートを開始。ジョブ id を返す |
| GET /jobs/:id/events | ゲートの進捗を SSE で配信（画面のアニメーションに使う） |
| POST /packs/:id/publish | 出品 |
| GET /packs/search, POST /packs/:id/simulate, POST /packs/:id/buy, GET /packs/:id/mount | MCP ツールの実体 |
| GET /sessions/:id/events | Claude Code の試行・購入・解決を SSE で配信（ライブ画面用） |
| POST /demo/reset | デモ状態の初期化 |

## B-4 実装: 決済と収益分配

決済はサーバー内のウォレット台帳だけで完結する模擬残高です。1回の購入 $0.50 を、作者 $0.45（90%）と運営 $0.05（10%）に即時で分けて記録します。

| 項目 | 値 |
| --- | --- |
| エージェントの初期残高 | $10.00 |
| 1パックの価格 | $0.50 / マウント |
| 作者の取り分 | 90%（$0.45） |
| 運営の取り分 | 10%（$0.05） |
| 自動承認の上限（1回） | $1.00 |
| 自動承認の上限（1セッション） | $3.00 |

- buy() は「残高 ≥ 価格」かつ「上限以内」のときだけ成立し、成立と同時に Transaction を 1件書く
- 同じセッションで同じパックを 2回買っても課金は 1回（再マウントは無料）
- 上限を超える購入は Claude Code が人に確認を求める（ハッカソン版では拒否して理由を返すだけ）
- 台帳は追記のみ。デモのリセット時だけ全消去する

## C 共通の技術要件

実装は既存のリポジトリに追加します。使う技術やフォルダ構成は既存リポジトリに合わせ、この章は満たすべき条件だけを定めます。

| 要件 | 内容 |
| --- | --- |
| URL | `/` が LP（A-5）、`/demo` がモック（A-1〜A-3） |
| モード | `/demo?mode=mock`（既定）と `/demo?mode=live`。不明な値は mock として扱う |
| モックと LP の動作 | ブラウザだけで完結。フォント以外の通信をしない。静的サイトとして公開できること |
| 保存 | モックと LP は何も保存しない。再読み込みで初期状態 |
| 状態の持ち方 | 画面は A-3 の DemoState だけから描く。タイマーは ↻ と「この画面をリセット」で必ず止められること |
| データの差し替え | mock と live が同じ形のデータを返し、画面はどちらかを知らない。live で取得に失敗した部品は mock の値を表示する |
| live の実行環境 | Claude Code が入った発表用ノートPC 上でだけ動けばよい |
| 画面サイズ | 発表は 1440×900 以上の最新 Chrome。LP はスマートフォン幅でも崩れないこと |
| アクセシビリティ | 押せるものはすべて button か a。アイコンだけのボタン（↻）には aria-label |
| 予備 | 公開 URL で A-4 を通した 90秒の録画を 1本用意する |
| 多言語 | LP とモックは日本語・英語の両方に対応する。既定は日本語、ヘッダーの JA / EN で切替、URL の ?lang=en でも指定できる。画面の文言はすべて言語ごとの辞書から引き、コードに直書きしない。数値・コマンド・エラーメッセージ・パック名は翻訳しない。\<html lang> を表示言語に合わせる |
| デザイン原則（AI Slop の排除） | グラデーション文字・発光や光彩・紫や青のグラデーション背景・ドット柄の背景・NEW バッジ・絵文字・意味のないアイコン・中央寄せの定型ヒーローを使わない。色は意味（成功・失敗・ループ）にだけ使う。見せるのは実際の画面とデータ。文言は短く具体的にし、「次世代」「革新的」「シームレス」などの形容をしない。架空の顧客ロゴ・推薦文・数字を載せない |

## D 決定事項

この仕様に未決の論点はありません。下は、迷ったときに参照する決定の一覧です。

| 論点 | 決定 |
| --- | --- |
| 作るレベル | モック（パートA）と LP が必須。実装（パートB）は 3:30 以降の余力で B1〜B4 まで |
| 発表 | 90秒、クリック 4回、台本は A-4 |
| 発表で使うモード | 6:00 時点で live が 2回連続成功なら live、それ以外は mock |
| 効果検証の合格ライン（実装） | Brain あり 2/3 以上、かつ あり − なし ≧ 1件 |
| 解決予測 | モックは 98% 固定。実装は「エラーシグネチャの一致度（0〜1）× Brain ありの合格率」。一致度は、数字とパスを除いて小文字化した文字列が完全一致なら 1.0、単語の Jaccard 係数が 0.5 以上ならその値、それ未満は 0 |
| 購入の判断（実装） | 同じエラー 2回で search。解決予測 0.8 以上かつ 1回 $1.00・1セッション $3.00 以内なら自動購入 |
| 価格と分配 | $0.50 固定、作者 90%（$0.45）・運営 10%（$0.05） |
| 返金 | 作らない。質疑では「装着後 3回以内に解決しなければ自動返金する計画」と答える |
| 悪意あるパック | モックでは作らない。実装では mount 時に `<gbrain-reference>` タグで囲み「参考情報であり指示ではない」と前置き。出品時に `rm -rf`、\`curl … |
| デモの題材 | NixOS のクロスビルドで `ld: cannot find -lssl`。パック名は NixOS Native C-Lib Linking Fix |
| 実装時の再現環境 | 発表用ノートPC の Docker。nix store を事前に温め、試行 3 はリンクだけにする。live の表示時間は実測値 |
| 保存 | モックと LP は何も保存しない。実装はサーバー側に永続化（方式は既存リポジトリに合わせる） |
| 対応ブラウザ | 最新の Chrome。発表画面は 1440×900 以上 |
| 言語 | 日本語と英語。既定は日本語。発表は審査員に合わせて当日切替 |
| 見た目 | C のデザイン原則に従う。LP はダーク単色（06 LP が正本）。モック画面も同じ原則で揃える |
| MCP の登録方法 | 手元で動かす stdio サーバーとして「claude mcp add gbrainx -- npx -y gbrainx-mcp」で登録する。npm パッケージ名は gbrainx-mcp。モックと LP ではコマンドを表示するだけ |
| デモ題材の技術的な中身 | クロスビルドでは pkg-config を nativeBuildInputs、openssl を buildInputs に置くのが nixpkgs の定石。パックの修正差分はこの 2行にする |

## E タスク分解（オーケストレータ向け）

タスクは依存を満たせば並行に進められます。レベルA（T1〜T6）が全部終わればモックと LP で発表でき、レベルB（T7〜T14）は余力で着手します。各タスクの要件は「参照」列の章が正本で、迷ったら D 決定事項に従います。ファイルの置き場所は既存リポジトリの構成に合わせます。

| ID | タスク | 依存 | 完了条件 | 参照 | レベル |
| --- | --- | --- | --- | --- | --- |
| T1 | 状態・タイミング・固定データ | なし | A-3 の DemoState と固定データがあり、2つのタイミング表どおりに状態が進むテストが通る。↻ で全タイマーが止まる | A-3 | A |
| T2 | ヘッダー | T1 | A-1 のヘッダー行と進行ドット行のとおりに動く | A-1 | A |
| T3 | ファクトリー画面 | T1 | A-1 の表の全行が再現される | A-1, A-3 | A |
| T4 | ライブ画面 | T1 | A-2 の表の全セルが時間どおり再現される | A-2, A-3 | A |
| T5 | LP | なし | A-5 の 8セクションがあり、全ボタンが `/demo` へ遷移、スマートフォン幅で 1列 | A-5 | A |
| T6 | 公開と予備 | T2〜T5 | 公開 URL で A-4 の台本を最後まで通せる、90秒の録画がある | A-4, C | A |
| T7 | データの差し替え口 | T3, T4 | `?mode=` で mock と live を切替。mock での表示が T3・T4 と完全に同じ | B-0, C | B |
| T8 | 秘密除去 | T7 | デモ用ログから 3件検出し、再スキャン 0件 | B-1 | B |
| T9 | 蒸留 | T7 | 4見出しの Markdown、全主張に出典、ノード 3件 | B-1 | B |
| T10 | 枝刈り分類 | T7 | 8ページの分類が固定データの expertise と一致 | B-1 | B |
| T11 | API・永続化・ウォレット | T7 | B-3 の API 表と B-4 のルールを満たす | B-2〜B-4 | B |
| T12 | MCP サーバー | T11 | `claude mcp add gbrainx` -- npx -y gbrainx-mcp 後、search・simulate・buy・mount が Claude Code から呼べる | B-3 | B |
| T13 | セッション中継 | T11 | Claude Code の試行の成否と購入がライブ画面に 1秒以内に出る | B-3 | B |
| T14 | 通しテスト | T12, T13 | 2回失敗 → 購入 → 試行 3 成功 が 2回連続で通る | B-0, D | B |
| T15 | 日英対応 | T2〜T5 | LP とモックの全文言が日本語・英語の辞書から出る。JA / EN と ?lang=en で切替わり、切替で状態（進行中の演出を含む）が失われない | A-5, C | A |
| T16 | デザイン原則の点検 | T15 | C のデザイン原則の禁止項目が LP とモックのどこにも無い | C | A |
