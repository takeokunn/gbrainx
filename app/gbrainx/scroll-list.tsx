import { useState, type ReactNode } from "react";
import { fill, getT, type Lang } from "./i18n";

const batchSize = 40;

export function ScrollList<T>({ items, label, render, lang = "en" }: { items: readonly T[]; label: string; render: (item: T, index: number) => ReactNode; lang?: Lang }) {
  const t = getT(lang);
  const [limit, setLimit] = useState(batchSize);
  return <div role="region" aria-label={label} tabIndex={0} style={{ maxHeight: "min(360px, 40dvh)", flexShrink: 0, overflowY: "auto", overflowX: "hidden", minWidth: 0, overflowWrap: "anywhere" }}>
    {items.slice(0, limit).map(render)}
    {limit < items.length && <button type="button" onClick={() => setLimit((current) => current + batchSize)}>{fill(t.showMore, { shown: Math.min(limit, items.length), total: items.length })}</button>}
  </div>;
}
