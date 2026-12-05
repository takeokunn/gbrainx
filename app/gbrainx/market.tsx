import { type SearchResult, type Store } from "../../packages/core/src/index";
import { calculateEarnings } from "../../packages/web/src/index";
import { palette } from "../demo/palette";
import { fill, getT, type Lang } from "./i18n";
import { useState } from "react";
import { ScrollList } from "./scroll-list";
import { TerminalShell } from "../demo/agent-view";
import { earningsCardStyle, EarningsShell } from "../demo/earnings-view";

const card = earningsCardStyle;

export function MarketScreen({ query, setQuery, searched, search, results, store, ready, sessionId, buy, download, markResult, lang = "en" }: {
  lang?: Lang; query: string; setQuery: (value: string) => void; searched: boolean; search: () => void; results: SearchResult[];
  store: Store; ready: boolean; sessionId: string; buy: (pack: SearchResult) => void;
  download: (packId: string, kind: "skill" | "brain") => { ok: true } | { ok: false; reason: string }; markResult: (txId: string, result: "solved" | "unsolved") => void;
}) {
  const t = getT(lang);
  const [imported, setImported] = useState<Set<string>>(() => new Set());
  const [downloadError, setDownloadError] = useState("");
  function importBrain(packId: string) {
    const result = download(packId, "brain");
    if (!result.ok) { setDownloadError(result.reason); return; }
    setDownloadError("");
    const transaction = store.ledger.find((tx) => tx.packId === packId);
    if (transaction) setImported((previous) => new Set(previous).add(transaction.id));
  }
  return <section className="demo-agent" aria-labelledby="market" style={{ maxWidth: 1000, margin: "0 auto", padding: "30px 24px 48px", color: palette.navy, minWidth: 0, overflowWrap: "anywhere" }}><h2 id="market">{t.terminalTitle}</h2><TerminalShell title={t.terminalTitle}><form onSubmit={(event) => { event.preventDefault(); search(); }}><label>{t.searchLabel} <input style={{ maxWidth: "100%", background: palette.white, color: palette.navy, border: `1px solid ${palette.borderStrong}`, borderRadius: 6, padding: "8px 10px" }} value={query} onChange={(event) => setQuery(event.target.value)} /></label> <button type="submit" style={{ background: palette.white, color: palette.navy, border: `1px solid ${palette.borderStrong}`, borderRadius: 999, padding: "8px 16px", cursor: "pointer" }}>{t.searchBtn}</button></form>
    {downloadError && <p role="alert">{downloadError}</p>}
    {searched && results.length === 0 && <p>{t.noMatch}</p>}
    <div role="list" className="app-market-results"><style>{`.app-market-results button{background:${palette.white};color:${palette.navy};border:1px solid ${palette.borderStrong};border-radius:999px;padding:6px 12px;margin:3px;cursor:pointer}.app-market-results button:disabled{opacity:.55;cursor:default}`}</style><ScrollList lang={lang} label={t.searchResults} items={results} render={(pack) => <div role="listitem" key={pack.id}><strong>{pack.title}</strong> · {t.matchScore} {Math.round(pack.score * 100)}% · ${pack.priceUsd.toFixed(2)} <button type="button" onClick={() => buy(pack)} disabled={!ready || !sessionId}>{t.buy}</button> <button type="button" disabled={!pack.owned} onClick={() => download(pack.id, "skill")}>{t.exportSkill}</button> <button type="button" disabled={!pack.owned || store.ledger.some((tx) => tx.packId === pack.id && imported.has(tx.id))} onClick={() => importBrain(pack.id)}>{store.ledger.some((tx) => tx.packId === pack.id && imported.has(tx.id)) ? t.importDone : t.importBtn}</button>
      <ScrollList lang={lang} label={fill(t.usageResultsFor, { title: pack.title })} items={store.ledger.filter((tx) => tx.packId === pack.id)} render={(tx) => <div key={tx.id} data-testid="transaction-result">{t.usageResult}: {tx.result === "solved" ? t.solved : tx.result === "unsolved" ? t.unsolved : t.running} <button type="button" disabled={!ready} aria-pressed={tx.result === "solved"} onClick={() => markResult(tx.id, "solved")}>{t.solved}</button> <button type="button" disabled={!ready} aria-pressed={tx.result === "unsolved"} onClick={() => markResult(tx.id, "unsolved")}>{t.unsolved}</button></div>} />
    </div>} /></div><p>{t.localNoteBefore}<code>gbrainx import</code>{t.localNoteAfter}</p></TerminalShell>
  </section>;
}

export function EarningsScreen({ store, lang = "en" }: { store: Store; lang?: Lang }) {
  const t = getT(lang);
  const earnings = calculateEarnings(store);
  const [packLimit, setPackLimit] = useState(40);
  const pageUses = Object.entries(earnings.pageUses);
  const maxPageUses = Math.max(1, ...pageUses.map(([, count]) => count));
  return <EarningsShell labelledBy="earnings"><style>{`@media(max-width:640px){.demo-earnings{padding-left:14px!important;padding-right:14px!important}.demo-earnings .app-mhide{display:none}.demo-earnings table{table-layout:fixed}.demo-earnings th,.demo-earnings td{overflow-wrap:anywhere}}`}</style><div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}><h1 id="earnings">{t.earnTitle}</h1><div>{t.period}</div></div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 16 }}>
      <div style={{ ...card, background: palette.navy, color: palette.white }}><div data-testid="earnings-balance">{t.authorEarnings} <strong style={{ fontSize: 38 }}>${earnings.balanceUsd.toFixed(2)}</strong></div><p>{t.buyerBalance} ${store.wallet.buyerUsd.toFixed(2)}</p></div>
      <div style={card}><div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><div>{t.uses}<h2>{earnings.uses30d}</h2></div><div>{t.solveRate}<h2 data-testid="earnings-solve-rate">{Math.round(earnings.solved30d / earnings.uses30d * 100)}%</h2></div><div>{t.earned30}<h2>${earnings.earned30dUsd.toFixed(2)}</h2></div></div><div aria-label={t.chartLabel} style={{ height: 66, display: "flex", alignItems: "end", gap: 3 }}>{earnings.dailyUses30d.map((n, i) => <div key={i} title={fill(t.usesTip, { n })} style={{ flex: 1, height: Math.max(3, n / Math.max(...earnings.dailyUses30d) * 66), background: i === 29 ? palette.blue : palette.border, borderRadius: 3 }} />)}</div></div>
    </div>
    <div style={{ ...card, marginTop: 16, minWidth: 0 }}><h2>{t.packsTitle}</h2><div role="region" aria-label={t.packsRegion} tabIndex={0} style={{ maxHeight: 360, overflowY: "auto", overflowX: "hidden" }}><table style={{ width: "100%", textAlign: "left", borderCollapse: "collapse", overflowWrap: "anywhere" }}><thead><tr><th style={{ padding: 8 }}>{t.colPack}</th><th className="app-mhide">{t.colPrice}</th><th>{t.colUses}</th><th className="app-mhide">{t.colSolved}</th><th className="app-mhide">{t.colRating}</th><th>{t.colEarned}</th><th className="app-mhide">{t.colStatus}</th></tr></thead><tbody>{store.packs.slice(0, packLimit).map((pack) => { const tx = store.ledger.filter((item) => item.packId === pack.id && pack.author === "you"); return <tr key={pack.id}><td style={{ padding: 8 }}><strong>{pack.title}</strong><br /><small>{pack.domain}</small></td><td className="app-mhide">${pack.priceUsd.toFixed(2)}</td><td>{pack.author === "you" ? tx.length : "—"}</td><td className="app-mhide">{pack.author === "you" ? tx.filter((item) => item.result === "solved").length : "—"}</td><td className="app-mhide">—</td><td>{pack.author === "you" ? `$${tx.reduce((sum, item) => sum + item.authorUsd, 0).toFixed(2)}` : "—"}</td><td className="app-mhide">{t.statusLive}</td></tr>; })}</tbody></table>{packLimit < store.packs.length && <button type="button" onClick={() => setPackLimit((limit) => limit + 40)}>{fill(t.showMore, { shown: packLimit, total: store.packs.length })}</button>}</div></div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(280px,100%),1fr))", gap: 16, marginTop: 16 }}><div style={{ ...card, minWidth: 0 }}><h3>{t.recentTitle}</h3><ScrollList lang={lang} label={t.recentTitle} items={earnings.recentUses} render={(use, i) => <p key={i}>{use.solved ? t.solved : t.unsolved} · +${use.amountUsd.toFixed(2)}<br />{use.pages.map((page) => `[[${page}]]`).join(" ")}</p>} /></div><div style={{ ...card, minWidth: 0 }}><h3>{t.pagesTitle}</h3><ScrollList lang={lang} label={t.pagesTitle} items={pageUses} render={([name, count]) => <div key={name}><p>{name} · {fill(t.pageUses, { n: count })}</p><div style={{ height: 6, background: palette.border }}><div style={{ height: 6, width: `${count / maxPageUses * 100}%`, background: palette.blue }} /></div></div>} /></div></div>
    <div style={{ ...card, marginTop: 16 }}><h3>{t.splitTitle}</h3><div style={{ display: "flex", color: palette.white, borderRadius: 8, overflow: "hidden" }}><div style={{ flex: "1 1 90%", minWidth: 0, padding: 10, background: palette.navy }}>{t.splitYou}</div><div style={{ flex: "0 0 53px", padding: 10, background: palette.blue, whiteSpace: "nowrap" }}>10%</div></div></div>
  </EarningsShell>;
}
