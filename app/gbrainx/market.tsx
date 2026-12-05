import { type SearchResult, type Store } from "../../packages/core/src/index";
import { calculateEarnings } from "../../packages/web/src/index";
import { palette } from "../demo/palette";
import { getDict } from "../demo/i18n";
import { useState } from "react";
import { ScrollList } from "./scroll-list";

const card = { background: palette.white, border: `1px solid ${palette.border}`, borderRadius: 14, padding: 22 } as const;

export function MarketScreen({ query, setQuery, searched, search, results, store, ready, sessionId, buy, download, markResult }: {
  query: string; setQuery: (value: string) => void; searched: boolean; search: () => void; results: SearchResult[];
  store: Store; ready: boolean; sessionId: string; buy: (pack: SearchResult) => void;
  download: (packId: string, kind: "skill" | "brain") => { ok: true } | { ok: false; reason: string }; markResult: (txId: string, result: "solved" | "unsolved") => void;
}) {
  const [imported, setImported] = useState<Set<string>>(() => new Set());
  const [downloadError, setDownloadError] = useState("");
  function importBrain(packId: string) {
    const result = download(packId, "brain");
    if (!result.ok) { setDownloadError(result.reason); return; }
    setDownloadError("");
    const transaction = store.ledger.find((tx) => tx.packId === packId);
    if (transaction) setImported((previous) => new Set(previous).add(transaction.id));
  }
  return <section aria-labelledby="market" style={{ padding: "28px 24px 48px", background: palette.background, color: palette.navy, minWidth: 0, overflowWrap: "anywhere" }}><h2 id="market">Claude Code</h2><div style={{ ...card, background: palette.navy, color: palette.white, fontFamily: "ui-monospace, monospace", minWidth: 0 }}><p>● ● ●　Claude Code</p><form onSubmit={(event) => { event.preventDefault(); search(); }}><label>検索 <input style={{ maxWidth: "100%" }} value={query} onChange={(event) => setQuery(event.target.value)} /></label> <button type="submit">検索する</button></form>
    {downloadError && <p role="alert">{downloadError}</p>}
    {searched && results.length === 0 && <p>一致するパックはありません。</p>}
    <ScrollList label="検索結果" items={results} render={(pack) => <div key={pack.id}><strong>{pack.title}</strong> · 一致度 {Math.round(pack.score * 100)}% · ${pack.priceUsd.toFixed(2)} <button type="button" onClick={() => buy(pack)} disabled={!ready || !sessionId}>購入する</button> <button type="button" disabled={!pack.owned} onClick={() => download(pack.id, "skill")}>スキルを書き出す</button> <button type="button" disabled={!pack.owned || store.ledger.some((tx) => tx.packId === pack.id && imported.has(tx.id))} onClick={() => importBrain(pack.id)}>{store.ledger.some((tx) => tx.packId === pack.id && imported.has(tx.id)) ? getDict("ja").importDone : getDict("ja").importBtn}</button>
      <ScrollList label={`${pack.title} の利用結果`} items={store.ledger.filter((tx) => tx.packId === pack.id)} render={(tx) => <div key={tx.id} data-testid="transaction-result">利用結果: {tx.result === "solved" ? "解決" : tx.result === "unsolved" ? "未解決" : "実行中"} <button type="button" disabled={!ready} aria-pressed={tx.result === "solved"} onClick={() => markResult(tx.id, "solved")}>解決</button> <button type="button" disabled={!ready} aria-pressed={tx.result === "unsolved"} onClick={() => markResult(tx.id, "unsolved")}>未解決</button></div>} />
    </div>} /><p>ローカルでは <code>gbrainx import</code> を使えます。同名ファイルがある場合は取り込みが止まります。内容を確認してから操作してください。</p></div>
  </section>;
}

export function EarningsScreen({ store }: { store: Store }) {
  const earnings = calculateEarnings(store);
  const [packLimit, setPackLimit] = useState(40);
  const pageUses = Object.entries(earnings.pageUses);
  const maxPageUses = Math.max(1, ...pageUses.map(([, count]) => count));
  return <section aria-labelledby="earnings" style={{ padding: "32px 24px 48px", background: palette.background, color: palette.navy, minWidth: 0, overflowWrap: "anywhere" }}><h2 id="earnings">収益</h2>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 16 }}>
      <div style={{ ...card, background: palette.navy, color: palette.white }}><div data-testid="earnings-balance">作者収益 <strong style={{ fontSize: 38 }}>${earnings.balanceUsd.toFixed(2)}</strong></div><p>購入者残高 ${store.wallet.buyerUsd.toFixed(2)}</p></div>
      <div style={card}><div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><div>利用回数<h2>{earnings.uses30d}</h2></div><div>解決率<h2 data-testid="earnings-solve-rate">{Math.round(earnings.solved30d / earnings.uses30d * 100)}%</h2></div><div>30日間の収益<h2>${earnings.earned30dUsd.toFixed(2)}</h2></div></div><div aria-label="30日間の利用回数" style={{ height: 66, display: "flex", alignItems: "end", gap: 3 }}>{earnings.dailyUses30d.map((n, i) => <div key={i} title={`${n}回`} style={{ flex: 1, height: Math.max(3, n / Math.max(...earnings.dailyUses30d) * 66), background: i === 29 ? palette.blue : palette.border, borderRadius: 3 }} />)}</div></div>
    </div>
    <div style={{ ...card, marginTop: 16, minWidth: 0 }}><h3>出品中の Expert brain</h3><div role="region" aria-label="出品中のパック" tabIndex={0} style={{ maxHeight: 360, overflowY: "auto", overflowX: "hidden" }}><table style={{ width: "100%", tableLayout: "fixed", textAlign: "left", overflowWrap: "anywhere", fontSize: "0.8rem" }}><thead><tr><th>パック</th><th>価格</th><th>利用</th><th>解決</th><th>収益</th></tr></thead><tbody>{store.packs.slice(0, packLimit).map((pack) => { const tx = store.ledger.filter((item) => item.packId === pack.id && pack.author === "you"); return <tr key={pack.id}><td>{pack.title}</td><td>${pack.priceUsd.toFixed(2)}</td><td>{pack.author === "you" ? tx.length : "—"}</td><td>{pack.author === "you" ? tx.filter((item) => item.result === "solved").length : "—"}</td><td>{pack.author === "you" ? `$${tx.reduce((sum, item) => sum + item.authorUsd, 0).toFixed(2)}` : "—"}</td></tr>; })}</tbody></table>{packLimit < store.packs.length && <button type="button" onClick={() => setPackLimit((limit) => limit + 40)}>さらに表示 ({packLimit}/{store.packs.length})</button>}</div></div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(280px,100%),1fr))", gap: 16, marginTop: 16 }}><div style={{ ...card, minWidth: 0 }}><h3>最近の利用</h3><ScrollList label="最近の利用" items={earnings.recentUses} render={(use, i) => <p key={i}>{use.solved ? "解決" : "未解決"} · +${use.amountUsd.toFixed(2)}<br />{use.pages.map((page) => `[[${page}]]`).join(" ")}</p>} /></div><div style={{ ...card, minWidth: 0 }}><h3>役に立ったページ</h3><ScrollList label="役に立ったページ" items={pageUses} render={([name, count]) => <div key={name}><p>{name} · {count}回</p><div style={{ height: 6, background: palette.border }}><div style={{ height: 6, width: `${count / maxPageUses * 100}%`, background: palette.blue }} /></div></div>} /></div></div>
    <div style={{ ...card, marginTop: 16 }}><h3>内訳</h3><div style={{ display: "flex", color: palette.white }}><div style={{ width: "90%", padding: 10, background: palette.navy }}>あなた 90%</div><div style={{ width: "10%", padding: 10, background: palette.blue }}>10%</div></div></div>
  </section>;
}
