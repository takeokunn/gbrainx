import type { DemoView } from "./model";
import type { Dict } from "./i18n";
import { palette } from "./palette";
import type { ReactNode } from "react";

export const earningsCardStyle = {
  background: palette.white, border: `1px solid ${palette.border}`,
  borderRadius: 14, padding: 22,
} as const;
const card = earningsCardStyle;

export function EarningsShell({ children, labelledBy }: { children: ReactNode; labelledBy?: string }) {
  return <section className="demo-earnings" aria-labelledby={labelledBy} style={{ padding: "32px 24px 48px", minWidth: 0, overflowWrap: "anywhere" }}>{children}</section>;
}

export interface EarningsData {
  balance: string;
  recentAmount: string | null;
  uses: number;
  solveRate: number;
  earned30: string;
  dailyUses: number[];
  dailyMax: number;
  highlightToday: boolean;
  showNoPack: boolean;
  packs: { title: string; meta: string; price: string; uses: number | string; solved: number | string; eval: string; earned: string; status: string; highlight: boolean }[];
  activity: { description: string; pages: string[] }[];
  pages: { name: string; count: number }[];
  pageMax: number;
}

type EarningsProps = { data: EarningsData; showTestData?: boolean; startOver?: { label: string; onClick: () => void } } & (
  | { view: DemoView; t?: never; onGoFactory?: never }
  | { view?: never; t: Dict; onGoFactory: () => void }
);

export function EarningsView(props: EarningsProps) {
  const { data, showTestData = true, startOver } = props;
  const view = props.view;
  const t = view ? view.t : props.t;
  const goFactory = view ? () => view.actions.setView("factory") : props.onGoFactory;
  const columns = [t.colPack, t.colPrice, t.colMounts, t.colSolved, t.colEval, t.colEarned, t.colStatus];

  return (
    <EarningsShell>
      <style>{`@media(max-width:640px){.demo-earnings{padding-left:14px!important;padding-right:14px!important}.demo-earnings table{min-width:0!important;table-layout:fixed}.demo-earnings .demo-mhide{display:none}.demo-earnings td,.demo-earnings th{overflow-wrap:anywhere}.demo-earnings p,.demo-earnings small{overflow-wrap:anywhere}}`}</style>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div><h1>{t.earnTitle}</h1><p>{t.earnSub}</p>{startOver && <button type="button" onClick={startOver.onClick} style={{ border: 0, padding: 0, minHeight: 36, background: "transparent", color: palette.muted, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}>{startOver.label}</button>}</div>
        <div>
          {showTestData && <><strong style={{ background: palette.yellowPale, color: palette.yellowText, padding: "5px 10px", borderRadius: 999 }}>
            {t.testData}
          </strong> · </>}{t.period}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 16 }}>
        <div style={{ ...card, background: palette.navy, color: palette.white }}>
          <div>{t.balance}</div>
          <strong data-testid="earn-balance" style={{ fontSize: 38 }}>
            {data.balance}
          </strong>
          {data.recentAmount && <span style={{ color: palette.mint }}> +{data.recentAmount} · {t.justNow}</span>}
          <p>{t.payoutNext}</p><small>{t.paidOut}</small>
        </div>
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div>{t.mounts}<h2 data-testid="earn-uses">{data.uses}</h2></div>
            <div>{t.solveRate}<h2 data-testid="earn-solve-rate">{data.solveRate}%</h2></div>
            <div>{t.earned30}<h2 data-testid="earn-30d">{data.earned30}</h2></div>
          </div>
          <div aria-label={t.chartLabel} style={{ height: 66, display: "flex", alignItems: "end", gap: 3 }}>
            {data.dailyUses.map((count, i) => {
              return <div key={i} title={t.dayTip.replace("{n}", String(count))} style={{
                flex: 1, height: Math.max(3, data.dailyMax ? count / data.dailyMax * 66 : 0), borderRadius: 3,
                background: i === data.dailyUses.length - 1 ? (data.highlightToday ? palette.green : palette.blue) : palette.border,
              }} />;
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: palette.muted }}><span>11/06</span><span>{t.today}</span></div>
        </div>
      </div>
      <div style={{ ...card, marginTop: 16, overflowX: "auto" }}>
        <h2>{t.packsTitle}</h2>
        <table style={{ width: "100%", textAlign: "left", borderCollapse: "collapse", minWidth: 700 }}>
          <thead><tr>{columns.map((x, i) => <th key={x} className={i === 0 || i === 2 || i === 5 ? undefined : "demo-mhide"} style={{ padding: 8 }}>{x}</th>)}</tr></thead>
          <tbody>
            {data.packs.map((pack) => (
              <tr key={pack.title} style={{ background: pack.highlight ? palette.greenPale : undefined }}>
                <td style={{ padding: 8 }}><strong>{pack.title}</strong><br /><small>{pack.meta}</small></td>
                <td className="demo-mhide">{pack.price}</td><td>{pack.uses}</td>
                <td className="demo-mhide">{pack.solved}</td><td className="demo-mhide">{showTestData && pack.highlight ? t.evalShort : pack.eval}</td>
                <td>{pack.earned}</td><td className="demo-mhide">{showTestData && pack.highlight ? t.statusNew : pack.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.showNoPack && <p>{t.noPack} <button type="button" onClick={goFactory}>{t.goFactoryBtn}</button></p>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 16, marginTop: 16 }}>
        <div style={card}>
          <h2>{t.activityTitle}</h2>
          {data.activity.map((use, i) => <p key={i}>
            {use.description}<br />
            {t.actPages} {use.pages.map(id => `[[${id}]]`).join(" ")}
          </p>)}
          <small>{t.privacy}</small>
        </div>
        <div style={card}>
          <h2>{t.pagesTitle}</h2><p>{t.pagesSub}</p>
          {data.pages.map(({name, count}) => {
            return <div key={name} style={{ marginBottom: 12 }}>
              <div>{name} · {t.pageUses.replace("{n}", String(count))}</div>
              <div style={{ background: palette.border, height: 6, borderRadius: 4 }}>
                <div style={{ width: `${data.pageMax ? count / data.pageMax * 100 : 0}%`, height: 6, background: palette.blue, borderRadius: 4 }} />
              </div>
            </div>;
          })}
        </div>
      </div>
      <div style={{ ...card, marginTop: 16 }}>
        <h2>{t.splitTitle}</h2>
        <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", color: palette.white }}>
          <div style={{ width: "90%", background: palette.navy, padding: 10 }}>{t.splitYou} 90%</div>
          <div style={{ width: "10%", minWidth: 53, background: palette.blue, padding: 10 }}>10%</div>
        </div>
        <p>{t.splitFee}</p>
      </div>
    </EarningsShell>
  );
}
