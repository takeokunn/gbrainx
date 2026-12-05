import { useState, type ReactNode } from "react";

const batchSize = 40;

export function ScrollList<T>({ items, label, render }: { items: readonly T[]; label: string; render: (item: T, index: number) => ReactNode }) {
  const [limit, setLimit] = useState(batchSize);
  return <div role="region" aria-label={label} tabIndex={0} style={{ maxHeight: 360, overflowY: "auto", overflowX: "hidden", minWidth: 0, overflowWrap: "anywhere" }}>
    {items.slice(0, limit).map(render)}
    {limit < items.length && <button type="button" onClick={() => setLimit((current) => current + batchSize)}>さらに表示 ({Math.min(limit, items.length)}/{items.length})</button>}
  </div>;
}
