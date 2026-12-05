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

## A-5 LP: エージェントを使う人へ（/）

使う人向け LP は `/` に置き、「GbrainX は GBrain の拡張で、汎用 AI が知らない深い専門知識を、専門家の GBrain から Claude Code が買って読み込み、専門家のやり方で仕事を進める」ことを伝えます。見出しは日本語表示でも英語のまま「Work with an expert brain. / Ship like an expert.」。見た目の正本はキャンバスの「06 LP」です。主ボタン ctaForm は A-7 の早期アクセス用 Typeform、ctaDemo は `/demo`、navOther は `/sell` へ移動します。

| 順 | セクション | 中身（辞書のキー） |
| --- | --- | --- |
| 1 | ヘッダー | ネイビーの帯。ロゴ、navHow・navSafety・navOther、JA / EN、白い丸ボタン ctaForm |
| 2 | ヒーロー | GitHub アイコン付きの eyebrow（GitHub の GBrain リポジトリ検索へのリンク）、h1a / h1b、sub、ctaForm と ctaDemo、formNote、MCP コマンド。下に 3段の図 f1〜f3（専門家の GBrain → GbrainX → あなたの Claude Code。イラストは線でつながったノート、4つのチェック、脳を読み込み中のロボット）と flowNote |
| 3 | よくある場面 | pK・pT・pD と、ネイビーのターミナル見本（tStuck、tA1・tA2 は「order #1042 · 2 charges」、tLoop、tA3） |
| 4 | GbrainX があると | sK・sT・sD、アイコン付きの b1〜b3、Expert brain の見本「Stripe Double-Charge Prevention」（symptom / cause / fix / avoid、タグ eval passed・sources・secrets 0） |
| 5 | 使い方（#how） | howTitle・howSub、カード 3枚 s1〜s3 |
| 6 | 安全性（#safety） | safeTitle、アイコン付き k1〜k3 |
| 7 | Built on GBrain | 公式 README の一文の引用（原文のまま）、gbSrc、gbBody、GitHub の GBrain リポジトリ検索と GBrain 公式サイトへのボタン、gbNote |
| 8 | 締め | ネイビーの枠に h1a / h1b、endSub、ctaForm と ctaDemo、解決状態のロボット |
| 9 | フッター | footer、navOther |

根拠のある統計がないため、数字だけを並べる帯は置きません。価格と上限は使い方の説明文の中でだけ示します。

```json
{"ja": {"navLabel": "ページ内", "footer": "GbrainX · c0mpiled ハッカソン作品 · 2026", "gbSrc": "GBrain 公式リポジトリの README より", "gbNote": "GbrainX は GBrain の形式を使う独立したハッカソン作品で、GBrain の公式製品ではありません。", "gbBody": "GBrain は公開されたオープンソースのメモリ。メモは Markdown のまま保存され、[[wikilink]] で知識グラフになり、答えには出典が付く。GbrainX はその上に「専門知識の出品と購入」を足す拡張です。", "navHow": "使い方", "navSafety": "安全性", "navOther": "出品者の方へ", "eyebrow": "GBrain の拡張 · Claude Code 対応", "h1a": "Work with an expert brain.", "h1b": "Ship like an expert.", "sub": "GbrainX は GBrain の拡張です。汎用 AI が知らない深い専門知識を、その領域の専門家が GBrain に貯めた記録から買い、Claude Code に読み込んで、専門家と同じやり方で仕事を進めます。", "f1t": "専門家の GBrain", "f1d": "その領域の専門家が積み上げた知識と手順。Markdown と [[リンク]] と出典。", "f2t": "GbrainX", "f2d": "専門知識だけを切り出し、秘密を消し、効くかを確かめて出品する。", "f3t": "あなたの Claude Code", "f3d": "専門知識が要る場面で自分で探して買い、読み込んで進める。", "flowNote": "GBrain が記憶を、GbrainX がその記憶の流通を担う。", "pK": "よくある場面", "pT": "汎用 AI は、深い専門領域でつまずく。", "pD": "Claude Code は一般的なコードには強い。でも決済の二重課金、規制対応、組み込み、大規模なデータ移行のように、経験者しか知らない知識が要る領域では、一般論の修正を繰り返して止まってしまう。", "tStuck": "つまずき", "tA1": "試行 1 · 決済ボタンの連打を防ぐ", "tA2": "試行 2 · リトライ回数を減らす", "tLoop": "まだ二重課金", "tA3": "試行 3 · 専門知識がなく進めない", "sK": "GbrainX があると", "sT": "その領域の専門家の脳と、一緒に働ける。", "sD": "Expert brain は、専門家の GBrain から切り出した知識のパック。何が起きていて、なぜそうなり、どう進め、何を避けるかが、出典つきで入っている。", "b1t": "専門家の実体験から", "b1d": "その領域で実際に仕事をしてきた人の記録が元になっている。", "b2t": "効果を検証済み", "b2d": "Brain あり・なしで同じ課題を解かせ、合格数が増えたものだけ。", "b3t": "秘密は除去済み", "b3d": "鍵・社内ホスト・個人情報は伏せ字にして再確認してある。", "howTitle": "設定は一度。あとは Claude Code が自分でやる。", "howSub": "人が操作するのは最初の 2つだけ。専門知識が要る場面での検索・購入・読み込みは自動で進む。", "s1t": "MCP を追加", "s1d": "claude mcp add gbrainx -- npx -y gbrainx-mcp を 1回実行する。", "s2t": "予算を決める", "s2d": "1回 $1.00・1セッション $3.00 が初期値。超える購入はあなたに確認する。", "s3t": "必要なときに自動で読み込む", "s3d": "専門知識が要る場面を検知すると検索し、解決予測が高ければ購入して読み込む。", "safeTitle": "任せて大丈夫な理由", "k1t": "効くものだけ", "k1d": "効果が確認できなかった知識は出品されない。", "k2t": "他人の秘密は入っていない", "k2d": "出品前に秘密を伏せ字にし、再スキャンで 0件を確認する。", "k3t": "上限を超えない", "k3d": "自動で買えるのは決めた上限まで。同じパックを 2回は買わない。", "endSub": "専門性の高い仕事も、エージェントに任せられる。", "ctaForm": "早期アクセスに登録", "ctaDemo": "デモを見る", "formNote": "Typeform が開きます · 質問は 4つ"}, "en": {"navLabel": "On this page", "footer": "GbrainX · built at the c0mpiled hackathon · 2026", "gbSrc": "From the official GBrain README", "gbNote": "GbrainX is an independent hackathon project built on the GBrain format. It is not an official GBrain product.", "gbBody": "GBrain is an open-source memory. Notes stay Markdown, [[wikilinks]] turn them into a knowledge graph, and answers come with sources. GbrainX adds listing and buying expertise on top of it.", "navHow": "How it works", "navSafety": "Safety", "navOther": "For authors", "eyebrow": "An extension for GBrain · works with Claude Code", "h1a": "Work with an expert brain.", "h1b": "Ship like an expert.", "sub": "GbrainX is an extension for GBrain. When a task needs deep domain expertise a general AI lacks, Claude Code buys it from an expert’s GBrain, loads it, and works the way that expert would.", "f1t": "An expert’s GBrain", "f1d": "Know-how an expert built up in their domain, in Markdown with [[links]] and sources.", "f2t": "GbrainX", "f2d": "Cuts out only the expertise, removes secrets, proves it helps, and lists it.", "f3t": "Your Claude Code", "f3d": "When a task needs expertise, it finds, buys and loads it, then carries on.", "flowNote": "GBrain keeps the memory. GbrainX moves it to where it is needed.", "pK": "THE SITUATION", "pT": "General AI stalls where deep expertise is needed.", "pD": "Claude Code is strong at everyday code. In areas like double charges in payments, compliance, embedded systems or large data migrations, where only experienced people know the answer, it keeps trying generic fixes and stalls.", "tStuck": "stalled", "tA1": "Attempt 1 · block double clicks", "tA2": "Attempt 2 · fewer retries", "tLoop": "still double-charged", "tA3": "Attempt 3 · no expertise to go on", "sK": "WITH GBRAINX", "sT": "It works with the brain of an expert in that domain.", "sD": "An expert brain is a knowledge pack cut from an expert’s GBrain: what is happening, why, how to proceed and what to avoid, with sources.", "b1t": "From real experience", "b1d": "Built from the records of someone who has done this work.", "b2t": "Proven to help", "b2d": "Listed only if it passes more tasks than without the brain.", "b3t": "Secrets removed", "b3d": "Keys, internal hosts and personal data are redacted and re-checked.", "howTitle": "Set it up once. Claude Code does the rest.", "howSub": "You do the first two steps. When a task needs expertise, search, purchase and loading happen on their own.", "s1t": "Add the MCP server", "s1d": "Run claude mcp add gbrainx -- npx -y gbrainx-mcp once.", "s2t": "Set a budget", "s2d": "$1.00 per purchase and $3.00 per session by default. Above that, it asks you.", "s3t": "Auto-load when needed", "s3d": "When a task needs expertise it searches, and buys when the predicted fix is high.", "safeTitle": "Why it is safe to let it buy", "k1t": "Only what works", "k1d": "Knowledge without a proven effect is never listed.", "k2t": "No one else’s secrets", "k2d": "Secrets are redacted and re-scanned to zero before listing.", "k3t": "Never over budget", "k3d": "Auto-buy stops at your cap, and never buys the same pack twice.", "endSub": "Even deep-domain work can be left to your agent.", "ctaForm": "Join early access", "ctaDemo": "Watch the demo", "formNote": "Opens in Typeform · 4 questions"}}
```

## A-6 LP: 出品する人へ（/sell）

出品者向け LP は `/sell` に置き、「GBrain に貯めた深い専門知識だけを安全に出品でき、汎用 AI が知らない領域で使われるたびに 90% が入る」ことを伝えます。見出しは英語のまま「Let every agent work with your brain. / Get paid like an expert.」。見た目の正本はキャンバスの「07 LP」です。主ボタン ctaForm は A-7 の出品者申し込み用 Typeform、ctaDemo は `/demo`、navOther は `/` へ移動します。

| 順 | セクション | 中身（辞書のキー） |
| --- | --- | --- |
| 1 | ヘッダー | A-5 と同じ形 |
| 2 | ヒーロー | eyebrow、h1a / h1b、sub、ctaForm と ctaDemo、formNote。下に 3段の図 f1〜f3（あなたの GBrain → GbrainX → 世界中の Claude Code）と flowNote |
| 3 | よくある状況 | pK・pT・pD と、\~/brain の見本（iMeta、専門知識 3ページ＋顧客情報・本番アカウントなど外に出せないページ、iNote） |
| 4 | GbrainX があると | sK・sT・sD と、ファクトリーの見本（g1〜g4 がすべて通過、パック名と「$0.50 → +$0.45」） |
| 5 | 出品の流れ（#how） | howTitle・howSub、カード 4枚 s1〜s4 |
| 6 | 安全性（#safety） | safeTitle、k1〜k3 |
| 7 | Built on GBrain | A-5 と同じ |
| 8 | 締め | h1a / h1b、endSub、ctaForm と ctaDemo、ノートの図 |
| 9 | フッター | footer、navOther |

```json
{"ja": {"navLabel": "ページ内", "footer": "GbrainX · c0mpiled ハッカソン作品 · 2026", "gbSrc": "GBrain 公式リポジトリの README より", "gbNote": "GbrainX は GBrain の形式を使う独立したハッカソン作品で、GBrain の公式製品ではありません。", "gbBody": "GBrain は公開されたオープンソースのメモリ。メモは Markdown のまま保存され、[[wikilink]] で知識グラフになり、答えには出典が付く。GbrainX はその上に「専門知識の出品と購入」を足す拡張です。", "navHow": "出品の流れ", "navSafety": "安全性", "navOther": "エージェントを使う人へ", "eyebrow": "GBrain の拡張 · 出品者向け", "h1a": "Let every agent work with your brain.", "h1b": "Get paid like an expert.", "sub": "GbrainX は GBrain の拡張です。あなたが GBrain に貯めた深い専門知識だけを出品し、汎用 AI が知らない領域で Claude Code がそれを必要としたときに使われ、そのたびに受け取れます。", "f1t": "あなたの GBrain", "f1d": "あなたが専門領域で積み上げてきた知識。個人のメモも混ざっている。", "f2t": "GbrainX", "f2d": "専門知識だけを選び、秘密を消し、効くかを確かめて出品する。", "f3t": "世界中の Claude Code", "f3d": "専門知識が必要になったときに使われ、そのたびに 90% があなたへ。", "flowNote": "GBrain に貯めた経験が、GbrainX を通じて他の人の AI で働く。", "pK": "よくある状況", "pT": "汎用 AI が持っていない知識を、あなたは持っている。", "pD": "長年の経験で身につけた専門知識は GBrain に残っても、他の人の AI には届かない。共有しようにも鍵や顧客情報が混ざっていて出せず、役に立っても見返りはない。", "iMeta": "8 ページ", "iNote": "専門知識と、外に出せないページが混ざっている。", "sK": "GbrainX があると", "sT": "専門知識だけが、安全に出品される。", "sD": "残すページを選ぶだけで、秘密除去と効果検証が自動で走る。通ったものだけが Expert brain として並ぶ。", "g1": "枝刈り", "g2": "蒸留", "g3": "秘密除去", "g4": "効果検証", "howTitle": "出品まで 4ステップ", "howSub": "あなたが操作するのは最初の 2つ。残りは自動で進む。", "s1t": "アップロード", "s1d": "~/brain を読み込む。ページはまず端末の中で分類される。", "s2t": "残すページを選ぶ", "s2d": "専門知識だけが初期選択。個人のメモや顧客情報は外したまま。", "s3t": "自動で秘密除去と検証", "s3d": "鍵や社内ホストを伏せ字にし、Brain あり・なしで同じ課題を解かせる。", "s4t": "出品して受け取る", "s4d": "$0.50 で並び、1回使われるごとに $0.45 があなたに入る。", "safeTitle": "あなたのメモリは漏れない", "k1t": "選ばないページは送らない", "k1d": "出品に使うのは、残すと決めたページだけ。", "k2t": "秘密は伏せ字にして再確認", "k2d": "置き換えたあとに再スキャンし、0件のときだけ進む。", "k3t": "効かないものは出さない", "k3d": "効果が確認できなければ出品されず、理由が表示される。", "endSub": "あなたの専門知識が、他の人の AI の中で働き続ける。", "ctaForm": "出品者として申し込む", "ctaDemo": "デモを見る", "formNote": "Typeform が開きます · 質問は 5つ"}, "en": {"navLabel": "On this page", "footer": "GbrainX · built at the c0mpiled hackathon · 2026", "gbSrc": "From the official GBrain README", "gbNote": "GbrainX is an independent hackathon project built on the GBrain format. It is not an official GBrain product.", "gbBody": "GBrain is an open-source memory. Notes stay Markdown, [[wikilinks]] turn them into a knowledge graph, and answers come with sources. GbrainX adds listing and buying expertise on top of it.", "navHow": "How listing works", "navSafety": "Safety", "navOther": "For agent users", "eyebrow": "An extension for GBrain · for authors", "h1a": "Let every agent work with your brain.", "h1b": "Get paid like an expert.", "sub": "GbrainX is an extension for GBrain. List only the deep expertise you kept in your GBrain. When Claude Code needs it in a domain general AI does not know, it is used, and you get paid each time.", "f1t": "Your GBrain", "f1d": "Expertise you built up in your domain, mixed with personal notes.", "f2t": "GbrainX", "f2d": "Keeps only the expertise, removes secrets, proves it helps, and lists it.", "f3t": "Claude Code everywhere", "f3d": "Used when expertise is needed. 90% of each use goes to you.", "flowNote": "Experience you kept in GBrain goes to work in other people’s agents through GbrainX.", "pK": "THE SITUATION", "pT": "You know what general AI does not.", "pD": "Years of domain expertise stay in your GBrain where no one else’s agent can reach them. Sharing means sharing keys and customer data, and when it helps, nothing comes back.", "iMeta": "8 pages", "iNote": "Expertise mixed with pages that must not leave.", "sK": "WITH GBRAINX", "sT": "Only the expertise gets listed, safely.", "sD": "Choose the pages to keep; scrubbing and verification run on their own. Only what passes is listed as an expert brain.", "g1": "Prune", "g2": "Distill", "g3": "Scrub", "g4": "Verify", "howTitle": "Four steps to list", "howSub": "You do the first two. The rest runs on its own.", "s1t": "Upload", "s1d": "Load ~/brain. Pages are classified on your machine first.", "s2t": "Choose pages", "s2d": "Only expertise starts selected. Personal notes and customer data stay out.", "s3t": "Auto scrub and verify", "s3d": "Keys and hosts are redacted; the same tasks run with and without the brain.", "s4t": "List and get paid", "s4d": "Listed at $0.50, with $0.45 to you each time it is used.", "safeTitle": "Your memory does not leak", "k1t": "Unchosen pages stay local", "k1d": "Only the pages you choose to keep are used.", "k2t": "Secrets redacted, re-checked", "k2d": "Scanned again after replacement; moves on only at zero.", "k3t": "No effect, no listing", "k3d": "If no effect is shown, it is held back and you see why.", "endSub": "Your expertise keeps working in other people’s agents.", "ctaForm": "Apply as an author", "ctaDemo": "Watch the demo", "formNote": "Opens in Typeform · 5 questions"}}
```

## A-7 Typeform の導線

LP の主ボタンは Typeform のフォームをポップアップで開きます。使う人向けは「早期アクセス」、出品者向けは「出品者申し込み」の 2つのフォームで、どちらも質問は日本語と英語を併記した 1つのフォームにします（言語は hidden field で記録）。

| 項目 | 早期アクセス（/ の ctaForm） | 出品者申し込み（/sell の ctaForm） |
| --- | --- | --- |
| フォーム ID の環境変数 | `NEXT_PUBLIC_TYPEFORM_WAITLIST_ID` | `NEXT_PUBLIC_TYPEFORM_AUTHOR_ID` |
| キャンバス上の仮 URL | https://form.typeform.com/to/GBX\_WAITLIST | https://form.typeform.com/to/GBX\_AUTHOR |
| 質問 1 | メールアドレス（必須） | メールアドレス（必須） |
| 質問 2 | 使っている AI エージェント（複数選択: Claude Code / Cursor / Codex / その他） | 名前またはハンドル（必須） |
| 質問 3 | 汎用 AI では足りないと感じる専門領域（自由記述） | 専門領域（複数選択: 決済 / 規制対応 / 組み込み / データ基盤 / インフラ / セキュリティ / その他） |
| 質問 4 | チームの人数（1人 / 2〜10 / 11〜50 / 51 以上） | GBrain の利用状況（使っている / これから / 使っていない） |
| 質問 5 | なし | 出品したい知識の例（自由記述） |
| hidden fields | lang（ja / en）、source（lp-buyer） | lang（ja / en）、source（lp-seller） |
| 送信後の画面 | 「登録ありがとうございます。デモを見る」と /demo へのボタン | 「お申し込みありがとうございます。審査後にご連絡します」 |

実装の要件:

- 公式の React ライブラリ `@typeform/embed-react` の `PopupButton` を使い、`id` に環境変数のフォーム ID、`hidden` に lang と source を渡す。`transitiveSearchParams` を有効にして、ページ URL の utm\_source・utm\_medium・utm\_campaign をそのままフォームへ渡す（フォーム側にも同名の hidden field を作る）
- ボタンの見た目は LP の主ボタンと同じ白またはネイビーの丸ボタンで、文言は ctaForm
- 環境変数が未設定のときは、ctaForm のボタンを出さず ctaDemo だけを表示する
- ポップアップを開けない環境（スクリプトの読み込み失敗など）では、`https://form.typeform.com/to/<フォーム ID>` を新しいタブで開く
- Typeform のスクリプトはボタンが押されたときに初めて読み込む。LP の初回表示では Typeform へ通信しない
- フォーム本体（質問・選択肢・送信後の画面）は Typeform の管理画面で作る。リポジトリに含めるのは ID の参照と hidden field の受け渡しだけ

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
| URL | `/` が使う人向け LP（A-5）、/sell が出品者向け LP（A-6）、`/demo` がモック（A-1〜A-3） |
| モード | `/demo?mode=mock`（既定）と `/demo?mode=live`。不明な値は mock として扱う |
| モックと LP の動作 | ブラウザだけで完結。フォントと Typeform（A-7、ボタンを押したときだけ）以外の通信をしない。静的サイトとして公開できること |
| 保存 | モックと LP は何も保存しない。再読み込みで初期状態 |
| 状態の持ち方 | 画面は A-3 の DemoState だけから描く。タイマーは ↻ と「この画面をリセット」で必ず止められること |
| データの差し替え | mock と live が同じ形のデータを返し、画面はどちらかを知らない。live で取得に失敗した部品は mock の値を表示する |
| live の実行環境 | Claude Code が入った発表用ノートPC 上でだけ動けばよい |
| 画面サイズ | 発表は 1440×900 以上の最新 Chrome。LP はスマートフォン幅でも崩れないこと |
| アクセシビリティ | 押せるものはすべて button か a。アイコンだけのボタン（↻）には aria-label |
| 予備 | 公開 URL で A-4 を通した 90秒の録画を 1本用意する |
| 多言語 | LP とモックは日本語・英語の両方に対応する。既定は日本語、ヘッダーの JA / EN で切替、URL の ?lang=en でも指定できる。画面の文言はすべて言語ごとの辞書から引き、コードに直書きしない。数値・コマンド・エラーメッセージ・パック名は翻訳しない。\<html lang> を表示言語に合わせる |
| デザイン原則（AI Slop の排除） | グラデーション文字・発光や光彩・紫や青のグラデーション背景・ドット柄の背景・NEW バッジ・絵文字・意味のないアイコン・中央寄せの定型ヒーローを使わない。色は意味（成功・失敗・ループ）にだけ使う。見せるのは実際の画面とデータ。文言は短く具体的にし、「次世代」「革新的」「シームレス」などの形容をしない。架空の顧客ロゴ・推薦文・数字を載せない |
| トーン | LP とモックで共通。ネイビー（#062544）のヘッダーと強調面、明るい本文、白いカード、ピル型ボタン。イラストは独自の箱型ロボット（顔を描かず、バイザーの光で状態を示す）と脳の線画だけ。実在の人物の写真と他社のロゴは使わない |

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
| 見た目 | C のデザイン原則に従う。LP とモック画面はネイビー #062544 を基調にした明るいトーンで揃える（06 LP・07 LP・00 デモが正本） |
| MCP の登録方法 | 手元で動かす stdio サーバーとして「claude mcp add gbrainx -- npx -y gbrainx-mcp」で登録する。npm パッケージ名は gbrainx-mcp。モックと LP ではコマンドを表示するだけ |
| デモ題材の技術的な中身 | クロスビルドでは pkg-config を nativeBuildInputs、openssl を buildInputs に置くのが nixpkgs の定石。パックの修正差分はこの 2行にする |
| LP の主ボタン | Typeform（使う人向けは早期アクセス、出品者向けは申し込み）。デモへのリンクは副ボタン |
| Typeform のフォーム | 2つ（A-7）。質問は日英併記で 1フォームずつ。ID は環境変数で渡し、未設定ならボタンを出さない |
| 数字の表示 | LP には根拠のない統計を載せない。価格・取り分・上限はルールとして説明文の中でだけ示す。モックの数値はデモのシナリオ |

## E タスク分解（オーケストレータ向け）

タスクは依存を満たせば並行に進められます。レベルA（T1〜T6）が全部終わればモックと LP で発表でき、レベルB（T7〜T14）は余力で着手します。各タスクの要件は「参照」列の章が正本で、迷ったら D 決定事項に従います。ファイルの置き場所は既存リポジトリの構成に合わせます。

| ID | タスク | 依存 | 完了条件 | 参照 | レベル |
| --- | --- | --- | --- | --- | --- |
| T1 | 状態・タイミング・固定データ | なし | A-3 の DemoState と固定データがあり、2つのタイミング表どおりに状態が進むテストが通る。↻ で全タイマーが止まる | A-3 | A |
| T2 | ヘッダー | T1 | A-1 のヘッダー行と進行ドット行のとおりに動く | A-1 | A |
| T3 | ファクトリー画面 | T1 | A-1 の表の全行が再現される | A-1, A-3 | A |
| T4 | ライブ画面 | T1 | A-2 の表の全セルが時間どおり再現される | A-2, A-3 | A |
| T5 | LP | なし | A-5 と A-6 の全セクションがあり、2つの LP の間をヘッダーとフッターから行き来でき、ボタンの行き先が A-5・A-6 のとおり（デモは `/demo`）、スマートフォン幅で 1列 | A-5, A-6 | A |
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
| T17 | Typeform の導線 | T5 | 2つのフォームが A-7 の質問で作られ、ctaForm がポップアップで開く。送信結果に lang・source・utm が入る。環境変数がないときは ctaForm が消える | A-7 | A |
