import { type Pack, type Store } from "../../packages/core/src/index";
import { calculateEarnings } from "../../packages/web/src/index";

type Result = { pack: Pack; score: number };
export function MarketScreen({ query, setQuery, searched, search, results, store, ready, sessionId, buy, download }: {
  query: string; setQuery: (value: string) => void; searched: boolean; search: () => void; results: Result[];
  store: Store; ready: boolean; sessionId: string; buy: (pack: Pack) => void; download: (pack: Pack) => void;
}) {
  return <section aria-labelledby="market"><h2 id="market">マーケットで探す</h2><form onSubmit={(event) => { event.preventDefault(); search(); }}><label>検索 <input value={query} onChange={(event) => setQuery(event.target.value)} /></label> <button type="submit">検索する</button></form>
    {searched && results.length === 0 && <p>一致するパックはありません。</p>}
    <ul>{results.map(({ pack, score }) => <li key={pack.id}><strong>{pack.title}</strong> · 一致度 {Math.round(score * 100)}% · ${pack.priceUsd.toFixed(2)} <button type="button" onClick={() => buy(pack)} disabled={!ready || !sessionId}>購入する</button> <button type="button" disabled={!store.ledger.some((tx) => tx.packId === pack.id)} onClick={() => download(pack)}>スキルを書き出す</button></li>)}</ul>
  </section>;
}

export function EarningsScreen({ store }: { store: Store }) {
  const earnings = calculateEarnings(store);
  return <section aria-labelledby="earnings"><h2 id="earnings">収益</h2><p>{store.ledger.length ? "テストデータ ＋ 実際の取引" : "デモ用テストデータ"}</p><p>作者収益 ${earnings.balanceUsd.toFixed(2)}</p><p>30日間の収益 ${earnings.earned30dUsd.toFixed(2)} · 利用 {earnings.uses30d} 回</p><p>購入者残高 ${store.wallet.buyerUsd.toFixed(2)}</p></section>;
}
