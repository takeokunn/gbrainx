import { EARNINGS, PACK, type DemoView } from "./model";
import { palette } from "./palette";

const card = {
  background: palette.white, border: `1px solid ${palette.border}`,
  borderRadius: 14, padding: 22,
} as const;

export function EarningsView({ view }: { view: DemoView }) {
  const { state, t, actions } = view;
  const paid = state.tPhase >= 3;
  const solved = state.tPhase >= 6;
  const uses = paid ? EARNINGS.uses30d.after : EARNINGS.uses30d.before;
  const resolved = solved ? EARNINGS.solved30d.after : EARNINGS.solved30d.before;
  const columns = [t.colPack, t.colPrice, t.colMounts, t.colSolved, t.colEval, t.colEarned, t.colStatus];

  return (
    <section style={{ padding: "32px 24px 48px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div><h1>{t.earnTitle}</h1><p>{t.earnSub}</p></div>
        <div>
          <strong style={{ background: palette.yellowPale, color: palette.yellowText, padding: "5px 10px", borderRadius: 999 }}>
            {t.testData}
          </strong> · {t.period}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 16 }}>
        <div style={{ ...card, background: palette.navy, color: palette.white }}>
          <div>{t.balance}</div>
          <strong data-testid="earn-balance" style={{ fontSize: 38 }}>
            {paid ? EARNINGS.balance.after : EARNINGS.balance.before}
          </strong>
          {paid && <span style={{ color: palette.mint }}> +{PACK.authorShare} · {t.justNow}</span>}
          <p>{t.payoutNext}</p><small>{t.paidOut}</small>
        </div>
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div>{t.mounts}<h2 data-testid="earn-uses">{uses}</h2></div>
            <div>{t.solveRate}<h2 data-testid="earn-solve-rate">{Math.round(resolved / uses * 100)}%</h2></div>
            <div>{t.earned30}<h2 data-testid="earn-30d">{paid ? EARNINGS.earned30d.after : EARNINGS.earned30d.before}</h2></div>
          </div>
          <div aria-label={t.chartLabel} style={{ height: 66, display: "flex", alignItems: "end", gap: 3 }}>
            {EARNINGS.dailyUses30d.map((n, i) => {
              const count = n + (paid && i === 29 ? 1 : 0);
              return <div key={i} title={t.dayTip.replace("{n}", String(count))} style={{
                flex: 1, height: Math.max(3, count / 8 * 66), borderRadius: 3,
                background: i === 29 ? (paid ? palette.green : palette.blue) : palette.border,
              }} />;
            })}
          </div>
        </div>
      </div>
      <div style={{ ...card, marginTop: 16, overflowX: "auto" }}>
        <h2>{t.packsTitle}</h2>
        <table style={{ width: "100%", textAlign: "left", borderCollapse: "collapse", minWidth: 700 }}>
          <thead><tr>{columns.map(x => <th key={x} style={{ padding: 8 }}>{x}</th>)}</tr></thead>
          <tbody>
            {EARNINGS.packs.map((pack, i) => (i > 0 || state.published) && (
              <tr key={pack.title} style={{ background: i === 0 ? palette.greenPale : undefined }}>
                <td style={{ padding: 8 }}><strong>{pack.title}</strong><br /><small>{t.seedMeta[i]}</small></td>
                <td>{pack.price}</td><td>{i === 0 && paid ? 1 : pack.uses}</td>
                <td>{i === 0 && solved ? 1 : pack.solved}</td><td>3/3</td>
                <td>{i === 0 && paid ? PACK.authorShare : pack.earned}</td><td>{t.statusLive}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!state.published && <p>{t.noPack} <button type="button" onClick={() => actions.setView("factory")}>{t.goFactoryBtn}</button></p>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 16, marginTop: 16 }}>
        <div style={card}>
          <h2>{t.activityTitle}</h2>
          {paid && <p>
            {t.actWhat} · {t.actArea} · {t.justNow} · {solved ? t.resOk : t.resRun} · +{PACK.authorShare}<br />
            [[stripe-idempotency]] [[webhook-dedupe]]
          </p>}
          {EARNINGS.recentUses.map((use, i) => <p key={i}>
            {t.seedActs[i].join(" · ")} · {use.solved ? t.resOk : t.resNg} · {use.amount}<br />
            {use.pages.map(id => `[[${id}]]`).join(" ")}
          </p>)}
          <small>{t.privacy}</small>
        </div>
        <div style={card}>
          <h2>{t.pagesTitle}</h2><p>{t.pagesSub}</p>
          {EARNINGS.pageUses.map(([name, n]) => {
            const count = Number(n) + (solved && (name === "stripe-idempotency" || name === "webhook-dedupe") ? 1 : 0);
            return <div key={name} style={{ marginBottom: 12 }}>
              <div>{name} · {t.pageUses.replace("{n}", String(count))}</div>
              <div style={{ background: palette.border, height: 6, borderRadius: 4 }}>
                <div style={{ width: `${count / 41 * 100}%`, height: 6, background: palette.blue, borderRadius: 4 }} />
              </div>
            </div>;
          })}
        </div>
      </div>
      <div style={{ ...card, marginTop: 16 }}>
        <h2>{t.splitTitle}</h2>
        <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", color: palette.white }}>
          <div style={{ width: "90%", background: palette.navy, padding: 10 }}>{t.splitYou} 90%</div>
          <div style={{ width: "10%", background: palette.blue, padding: 10 }}>10%</div>
        </div>
        <p>{t.splitFee}</p>
      </div>
    </section>
  );
}
