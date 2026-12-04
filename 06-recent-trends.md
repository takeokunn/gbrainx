# 最近の AI・エージェント系ハッカソンの動向（2025-12 〜 2026-12）

記号: [確認済] ページを実際に読んだ、[推測] 根拠からの推論、[未確認] 検索結果の抜粋のみ。
出典はすべて 2026 年の記事で、2025-11 以前の古い情報は含まない。c0mpiled シリーズは `02-past-hackathons.md` に分けた。

## 要点

1. **優勝作品は特定の業務に深く入ったエージェント**。汎用の「X 向け AI チャットボット」は審査員に飽きられている [未確認]。2026 年の Anthropic 主催ハッカソンでは 5 組の勝者のうち 4 組が開発者ではなく、1 位は交通法の弁護士が作った住宅許可の支援ツールだった [確認済]。
2. **審査で重いのは動くデモと影響（インパクト）**。公開された配点ではデモ 30%・影響 25%（Anthropic, 2026-02）、影響 40%（Browser Use, 2026-03）が最大の項目だった [確認済]。
3. **自律性と同時に、ガードレールと検証を見せる作品が勝っている**。確信度が低いときに人へ回す、正確な処理（ルール）と LLM の判断を分ける、判断品質を SLO で測る、といった設計が評価された [確認済: UiPath 2026-09、Findy 2026-08]。
4. **Claude Code と Codex は前提になった**。コーディングエージェントの利用に加点した大会もある [確認済: UiPath]。並列セッションで作業を分ける勝者が複数いる [確認済]。AI の利用を禁じた大会は見つからなかった。
5. **形式は動画提出、短い持ち時間、創業者の審査が増えている**。応募者を選抜し、動画とリポジトリで審査する大会がある [確認済: Anthropic 2026-02]。AI を審査の補助に使う審査員もいて、複数フォルダのリポジトリを読み落とした例がある [確認済: Money Forward 2026-07]。

## 最近の優勝例

| 大会・時期 | 作品 | 勝因として書かれていること | 出典・状態 |
|---|---|---|---|
| Built with Opus 4.6（Cerebral Valley × Anthropic）、2026-02 開発・2026-04 発表 | CrossBeam（1 位）: カリフォルニア州の住宅許可を並列サブエージェントで支援 | 交通法の弁護士による、深い業務知識（解説記事の見方） | https://claude.com/blog/meet-the-winners-of-our-built-with-opus-4-6-claude-code-hackathon 、https://gigazine.net/gsc_news/en/20260425-anthropic-hackathon/ 確認済 |
| 同上 | PostVisit.ai（3 位、循環器内科医）ほか | 勝者 5 組中 4 組が非開発者 | 同上 確認済 |
| GitLab AI Hackathon（Devpost）、2026-02〜03 | LORE（Grand Prize）: 退職するエンジニアの知識を 8 体のエージェントで残す | 審査は技術、デザイン、影響、アイデア。作品ごとの理由は書かれていない | https://about.gitlab.com/blog/gitlab-ai-hackathon-2026-meet-the-winners/ 確認済 |
| UiPath AgentHack、2026-07 | Gauntlet: レッドチームとブルーチームのエージェントを戦わせ、修正は人の承認を経る | 決定的な処理と LLM の判断を分け、人へのエスカレーションを持つ設計 | https://www.uipath.com/community-blog/community-news/agenthack-2026-winning-architectures 確認済（受賞の順位は未確認） |
| Findy DevOps × AI Agent Hackathon（Google Cloud Japan）、2026-08 | Yasai Relay: 無人野菜販売所のエージェント。ガードレール、SLO、プロンプト変更の人による承認 | 完成度、利用者目線、判断品質の SLO 管理、発表（作者の推測）。審査員は「なぜまだ事業化していないのか」と聞いた | https://www.codrea.net/post/devops-aiagenthackathon2026 確認済 |
| AGI 研究所 AI Agent Hackathon、2026-04 | 循環器内科医が Claude Code で 1 人で開発 | 現場の課題の知識、Claude Code の並列利用、前回の敗戦からの改善（作者の見方） | https://note.com/imp0820/n/n3ab3bf2bcce5 確認済（一部有料） |
| DEEPCORE × OpenAI Hackathon（東京）、2026-07 | 流れるコメントとペルソナで実況するアプリ | 笑いが起きたこと（チームの推測） | https://tech.techtouch.jp/entry/dc-oai-hackathon 確認済 |
| YC × Medplum、2026-08-01 | Lamina（1 位）: 医療 AI エージェント向けの LinkedIn | 理由の記載なし。YC の Diana Hu が審査 | https://www.medplum.com/blog/yc-medplum-hackathon-2026-recap 確認済 |

## 審査で重視される点

- **配点の公開例**: Anthropic（Opus 4.6）はデモ 30%、影響 25%、Opus の使い方 25%（「基本的な組み込みを超えること」）、深さ 20% [確認済: 規約の写し https://huggingface.co/datasets/introvoyz041/postvisit/blob/main/data/docs/hackathon-rules.md 。公式ページではない]。Browser Use は影響 40%、独創性 20%、技術的難度 20%、デモ 20% で、創業者だけが審査する賞もある [確認済: https://hackhq.io/customers/browser-use-hackathon 、ベンダー記事]
- **審査員 1 人の経験則**（2026-07）: 野心的なスライドより端から端まで動くデモ。最初の一文で誰のためか言う。具体的な利用者を名指しする。弱点を 1 つ自分から言う [確認済: https://dev.to/kurbaitaev/what-judges-actually-score-notes-from-a-year-of-hackathon-judging-3p4l 、個人の意見]
- **実運用に耐えるか**: 監査できる出力、ブラックボックスでないこと、作った人がいなくなっても運用できること [確認済: GIGAZINE 2026-04]

## 技術スタックと AI コーディング支援の使い方

- Claude Code と Codex が標準。Anthropic の大会は Claude Code、DEEPCORE は Codex 必須だった [確認済]
- 並列化: Codex のセッションを 4 つほど分岐させて案を競わせ、良いものを手で統合した（Git の衝突を避けるため）[確認済: Techtouch]。Claude Code の並列利用を勝因に挙げた優勝者もいる [確認済: AGI 研究所の回]
- 準備の差: ISUCON2026（2026-10-31、初めて AI エージェントを許可）では、3 か月かけて自作した Claude Code の実行環境を使った 1 人参加者が、競技中に人が一度も入力せずに優勝した [確認済: https://hashout.jp/ai/13728/ 。性能競技でありハッカソンではない]
- 事前コードの扱い: Anthropic の大会は「新規の作業のみ、公開リポジトリ、3 分以内のデモ」[確認済: 規約の写し]。多くの大会は明記していない。今日は 14:30 に運営へ確認する
- v0、Lovable、Cursor を勝者が使った記録は見つからなかった

## スポンサー賞の狙い方

- スポンサーごとに別トラックと別の勝者を置く大会が多い（GitLab の Google Cloud 賞と Anthropic 賞、Browser Use の分野別賞）[確認済]
- 「基本的な組み込みを超える」使い方が審査項目になっている例がある [確認済: Anthropic]
- 狙うなら 1〜2 社に絞り、その API を目に見える形で、中核の処理に使い、画面と README に名前を出す [推測]
- c0mpiled-13 ではスポンサー API が 25 件中 14 件で使われた [確認済: `02-past-hackathons.md`]。今日の Luma にスポンサー賞の記載はない [確認済]

## 運営と審査の変化

- 応募の選抜制（Anthropic は 13,000 人から 500 人）、オンライン開催、動画とリポジトリでの審査 [確認済]
- 6 部屋 42 名の審査員による 4 分の準決勝デモと自動集計、1 位に YC 面接（Browser Use）[確認済]
- AI を審査の補助に使う動き。5 つの AI ペルソナがコード、動画、スライドを講評する仕組みを審査員が作った。複数フォルダのリポジトリの一部を見落とし、別のプロジェクトを分析することがあった [確認済: https://global.moneyforward-dev.jp/2026/07/02/how-a-hackathon-judge-hacked-the-hackathon/ ]。リポジトリの構成と README を単純にしておく [推測]
- 「YC ハッカソン」の多くはスポンサー企業の主催で、YC 公式の単一シリーズはない [未確認]

## よくある失敗

- 動くデモがない、または会場 Wi-Fi 頼みで録画の予備がない
- 背景説明が長く、プロダクトがなかなか出てこない
- 短時間でプラットフォーム規模のものを作ろうとする
- 当日作った部分と事前に作った部分の区別があいまい
- 弱点がないと言い張る
- 機能が散らかって中心の考えがない
- 見た目だけ作り込んで裏側が動かない
- 締め切り前の混雑で提出が遅れる、リポジトリ構成が分かりにくい
（出典: DEV 2026-07 の審査員 1 名の意見と Money Forward 2026-07 [確認済]）

## 調べられなかったこと

- AI Tinkerers、AGI House、ETHGlobal の AI トラック、Mistral、Cerebras、AWS Japan の大会
- Zenn・Qiita の参加記、全日本 AI ハッカソン、東京 AI ハッカソン 2026 の詳細（検索の抜粋のみ）
- 作品ごとの勝因の多くは作者や解説者の推測で、主催者は基準をほとんど公開していない
