import { palette } from "./palette";
import { type CSSProperties, type ReactNode } from "react";
import {
  compileButton,
  type GateView, type ChipView, type ResultView,
} from "./factory/compute";
import { fmt, type Dict } from "./i18n";
import type { DemoView, PACK } from "./model";

const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

export const factoryPanelStyle: CSSProperties = {
  background: palette.white,
  border: `1px solid ${palette.border}`,
  borderRadius: 20,
};
const panel = factoryPanelStyle;

const solidButton: CSSProperties = {
  border: 0,
  background: palette.navy,
  color: palette.white,
  fontWeight: 600,
  borderRadius: 999,
  cursor: "pointer",
  fontFamily: "inherit",
};

const CSS = `
.fv-spin{animation:fv-spin .9s linear infinite}
.fv-fade{animation:fv-fade .35s ease-out both}
@keyframes fv-spin{to{transform:rotate(360deg)}}
@keyframes fv-fade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.fv-btn:hover:not(:disabled){background:${palette.blue}}
.fv-chip:hover{border-color:${palette.blue}}
.fv-root button:focus-visible{outline:2px solid ${palette.navy};outline-offset:2px}
@media(max-width:640px){.fv-root{padding-left:14px!important;padding-right:14px!important}.fv-gcell{width:66px!important}.fv-gcirc{width:46px!important;height:46px!important}.fv-gline{margin-top:22px!important}.fv-glabel{font-size:11.5px!important;text-align:center}.fv-gstat{font-size:10.5px!important}.fv-root section{max-width:100%!important}.fv-results{grid-template-columns:minmax(0,1fr)!important}}
`;

export function FactoryResults({ children }: { children: ReactNode }) {
  return <div className="fv-results" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: 20 }}>{children}</div>;
}

export function Brain({ color = palette.mutedLight }: { color?: string }) {
  return <svg width="44" height="44" viewBox="72 36 56 56" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M100 40c-10 0-22 2-24 12-10 2-14 14-8 22-4 10 4 20 14 18 4 6 12 6 18 2M100 40c10 0 22 2 24 12 10 2 14 14 8 22 4 10-4 20-14 18-4 6-12 6-18 2M100 40v56" />
    <path d="M88 56l12 6 10-7M92 71l8-9 11 7" strokeWidth="1.5" />
  </svg>;
}

const icon = {
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export function GateIcon({ index }: { index: GateView["index"] }) {
  switch (index) {
    case 1:
      return (
        <svg {...icon}>
          <circle cx="6" cy="6" r="3" />
          <circle cx="6" cy="18" r="3" />
          <path d="M20 4L8.1 15.9" />
          <path d="M14.5 14.5L20 20" />
          <path d="M8.1 8.1L12 12" />
        </svg>
      );
    case 2:
      return (
        <svg {...icon}>
          <circle cx="5" cy="12" r="2.5" />
          <circle cx="19" cy="5" r="2.5" />
          <circle cx="19" cy="19" r="2.5" />
          <path d="M7.3 11l9.4-4.8" />
          <path d="M7.3 13l9.4 4.8" />
        </svg>
      );
    case 3:
      return (
        <svg {...icon}>
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      );
    default:
      return (
        <svg {...icon}>
          <path d="M5 20V12" />
          <path d="M12 20V5" />
          <path d="M19 20v-9" />
        </svg>
      );
  }
}

function Dot({ color }: { color: string }) {
  return (
    <span style={{ width: 6, height: 6, borderRadius: 999, background: color, flex: "none" }} />
  );
}

function ResultCard({
  card,
  opacity,
  title,
  meta,
  metaColor,
  metaSize = 12,
  children,
}: {
  card: string;
  opacity: number;
  title: string;
  meta: string;
  metaColor: string;
  metaSize?: number;
  children: ReactNode;
}) {
  return (
    <section
      data-card={card}
      style={{
        ...panel,
        padding: 20,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        opacity,
        transition: "opacity 300ms",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{title}</h3>
        <span style={{ fontFamily: MONO, fontSize: metaSize, color: metaColor }}>{meta}</span>
      </div>
      {children}
    </section>
  );
}

export const uploadBoxStyle: CSSProperties = {
  flex: "1 1 auto",
  minHeight: 220,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 12,
  border: `2px dashed ${palette.borderStrong}`,
  background: palette.background,
  color: palette.navy,
  borderRadius: 16,
  cursor: "pointer",
  fontFamily: "inherit",
  fontSize: 14,
  fontWeight: 600,
};

export function UploadGlyph() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 16V4" />
      <path d="M7 9l5-5 5 5" />
      <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </svg>
  );
}

export function ChipList({ chips, busy, label, onToggle }: { chips: ChipView[]; busy: boolean; label: (chip: ChipView) => string; onToggle: (id: string) => void }) {
  return (
    <div
      className="fv-fade"
      style={{ display: "flex", flexWrap: "wrap", gap: 8, alignContent: "flex-start" }}
    >
      {chips.map((chip) => (
        <button
          key={chip.id}
          type="button"
          className="fv-chip"
          aria-pressed={chip.keep}
          aria-label={label(chip)}
          disabled={busy}
          onClick={() => onToggle(chip.id)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "7px 11px",
            minHeight: 36,
            borderRadius: 999,
            fontFamily: MONO,
            fontSize: 12,
            cursor: busy ? "default" : "pointer",
            background: chip.background,
            color: chip.color,
            border: `1px ${chip.borderStyle} ${chip.borderColor}`,
            textDecoration: chip.textDecoration,
          }}
        >
          <Dot color={chip.dot} />
          {chip.id}
        </button>
      ))}
    </div>
  );
}

export function ChipLegend({ t }: { t: Dict }) {
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 14,
        fontSize: 12,
        color: palette.muted,
      }}
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <Dot color={palette.greenText} />
        {t.legendKeep}
      </span>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <Dot color={palette.borderStrong} />
        {t.legendPrune}
      </span>
    </div>
  );
}

export function ParagraphSection({ title, status, statusColor, children }: { title: string; status: string; statusColor: string; children: ReactNode }) {
  return (
    <div style={{ borderTop: `1px solid ${palette.border}`, paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 13, fontWeight: 800 }}>{title}</strong>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: statusColor }}>{status}</span>
      </div>
      {children}
    </div>
  );
}

export type ParagraphKind = "ask" | "keep" | "drop";

export function ParagraphCard({ id, tag, kind, reason, controls }: { id: string; tag: string; kind: ParagraphKind; reason: ReactNode; controls?: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "9px 11px", borderRadius: 12, background: kind === "ask" ? "#FFFBEB" : "#FFFFFF", border: `1px solid ${kind === "ask" ? "#FCD34D" : palette.border}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <code style={{ fontSize: 11.5, fontWeight: 600, color: "#1E5AA8" }}>{id}</code>
        <span style={{ fontSize: 11, fontWeight: 700, padding: "1px 8px", borderRadius: 999, background: kind === "ask" ? "#FEF3C7" : kind === "keep" ? "#E3F6EC" : "#EEF2F7", color: kind === "ask" ? "#B45309" : kind === "keep" ? palette.greenText : palette.muted }}>{tag}</span>
      </div>
      <span style={{ fontSize: 12, color: palette.muted, lineHeight: 1.5 }}>{reason}</span>
      {controls}
    </div>
  );
}

const askOutline = { flex: "1 1 0", minHeight: 34, border: "1.5px solid #062544", background: "#FFFFFF", color: "#062544", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer" } as const;
const askSolid = { flex: "1 1 0", minHeight: 34, border: 0, background: "#062544", color: "#FFFFFF", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer" } as const;

// The chosen side of a decision the author can change is light, so the one primary action on the screen stays the solid one.
const askChosen = { ...askOutline, background: palette.bluePale } as const;

// Without `selected` the pair keeps the static look of the demo: Keep outlined, Drop solid.
export function AskButtons({ t, selected, disabled, onKeep, onDrop }: { t: Dict; selected?: "keep" | "drop"; disabled?: boolean; onKeep: () => void; onDrop: () => void }) {
  const dim = (style: CSSProperties) => disabled ? { ...style, opacity: 0.5, cursor: "default" } : style;
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <button type="button" disabled={disabled} aria-pressed={selected === undefined ? undefined : selected === "keep"} onClick={onKeep} style={dim(selected === undefined ? askOutline : selected === "keep" ? askChosen : askOutline)}>{t.keepBtn}</button>
      <button type="button" disabled={disabled} aria-pressed={selected === undefined ? undefined : selected === "drop"} onClick={onDrop} style={dim(selected === undefined ? askSolid : selected === "drop" ? askChosen : askOutline)}>{t.dropBtn}</button>
    </div>
  );
}

export interface FactorySlots {
  leftBody?: ReactNode;
  // A class on the gates card so a host page can size or reorder it; /demo leaves it unset.
  centerClassName?: string;
  button?: { label: ReactNode; disabled: boolean; opacity?: number; onClick?: () => void };
  pack?: { title: string; lines: string[]; price: string; unit: string; buttonLabel: string; disabled?: boolean; note?: ReactNode; onClick: () => void };
  results?: Partial<Record<"distill" | "scrub" | "eval", { meta: string; metaColor?: string; children: ReactNode }>>;
}

export interface FactoryData {
  pack: typeof PACK;
  chips: ChipView[];
  gates: GateView[];
  keptLabel: string;
  packLift: string;
  packScrub: string;
  scrubMeta: string;
  distilled: string[][];
  evalStages: string[][];
  scrubLayers: string[];
  results: ResultView;
}

export function FactoryView({ view, data, slots = {} }: { view: DemoView; data: FactoryData; slots?: FactorySlots }) {
  const { state, t, actions } = view;
  const { pack, chips, gates, keptLabel, results } = data;
  const busy = state.fPhase > 0 && state.fPhase < 5;
  const done = state.fPhase >= 5;
  const button = compileButton(state.fPhase, t);
  const reviewNeeded = !slots.button && state.loaded && state.review === null;

  return (
    <div
      className="fv-root"
      style={{
        padding: "28px 24px 48px",
        display: "flex",
        flexDirection: "column",
        gap: 20,
        fontSize: 14,
        lineHeight: 1.5,
      }}
    >
      <style>{CSS}</style>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
        <section
          style={{
            ...panel,
            flex: "1 1 320px",
            maxWidth: 360,
            padding: 20,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{t.memTitle}</h2>
            {state.loaded && (
              <span style={{ fontFamily: MONO, fontSize: 12, color: palette.greenText }}>
                {keptLabel}
              </span>
            )}
          </div>
          {slots.leftBody ?? (state.loaded ? (
            <>
              <ChipList chips={chips} busy={busy} label={(chip) => fmt(chip.keep ? t.prune : t.keepIt, { id: chip.id })} onToggle={actions.toggleKeep} />
              <ChipLegend t={t} />
              <ParagraphSection title={t.paraTitle} status={state.review === null ? t.reviewPending : t.reviewDone} statusColor={state.review === null ? "#B45309" : palette.greenText}>
                {([
                  { id: "stripe-idempotency#4", tag: t.tagDropAuto, reason: t.para1, kind: "drop" },
                  { id: "webhook-dedupe#3", tag: state.review === null ? t.tagAsk : state.review === "keep" ? t.tagKeepOk : t.tagDropOk, reason: t.para2, kind: state.review ?? "ask" },
                  { id: "payment-retries#2", tag: t.tagKeepAuto, reason: t.para3, kind: "keep" },
                ] as const).map(({ id, tag, reason, kind }) => (
                  <ParagraphCard key={id} id={id} tag={tag} kind={kind} reason={reason} controls={kind === "ask" ? <AskButtons t={t} onKeep={() => actions.reviewParagraph("keep")} onDrop={() => actions.reviewParagraph("drop")} /> : undefined} />
                ))}
              </ParagraphSection>
            </>
          ) : (
            <button
              type="button"
              className="fv-chip"
              onClick={actions.upload}
              style={uploadBoxStyle}
            >
              <UploadGlyph />
              {t.upload}
              <span style={{ fontFamily: MONO, fontSize: 12, fontWeight: 400, color: palette.muted }}>
                ~/brain
              </span>
            </button>
          ))}
        </section>

        <section
          className={slots.centerClassName}
          style={{
            ...panel,
            flex: "999 1 520px",
            minWidth: 0,
            padding: "28px 24px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 28,
          }}
        >
          <div className="fv-gates" style={{ display: "flex", alignItems: "flex-start" }}>
            {gates.map((gate) => (
              <div
                key={gate.index}
                data-gate={gate.index}
                data-status={gate.status}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  flex: gate.hasLine ? "1 1 0" : "0 0 auto",
                }}
              >
                {gate.hasLine && (
                  <div
                    className="fv-gline"
                    style={{
                      flex: "1 1 auto",
                      height: 1,
                      marginTop: 32,
                      background: gate.lineColor,
                      transition: "background 300ms",
                    }}
                  />
                )}
                <div
                  className="fv-gcell"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 10,
                    width: 104,
                  }}
                >
                  <div
                    className="fv-gcirc"
                    style={{
                      position: "relative",
                      width: 64,
                      height: 64,
                      borderRadius: 999,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: gate.circle.background,
                      color: gate.circle.color,
                      border: `1px solid ${gate.circle.border}`,
                      transition: "all 300ms",
                    }}
                  >
                    {gate.status === "running" && (
                      <span
                        className="fv-spin"
                        style={{
                          position: "absolute",
                          inset: -4,
                          borderRadius: 999,
                          border: "2px solid transparent",
                          borderTopColor: palette.navy,
                        }}
                      />
                    )}
                    <GateIcon index={gate.index} />
                  </div>
                  <span className="fv-glabel" style={{ fontSize: 13, fontWeight: 600 }}>{gate.label}</span>
                  <span className="fv-gstat" style={{ fontFamily: MONO, fontSize: 12, color: gate.statColor }}>
                    {gate.stat}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="fv-btn"
            disabled={slots.button ? slots.button.disabled : button.disabled || reviewNeeded}
            onClick={slots.button ? slots.button.onClick : actions.compile}
            style={{
              ...solidButton,
              alignSelf: "center",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              fontSize: 15,
              fontWeight: 700,
              padding: "0 28px",
              minHeight: 50,
              opacity: slots.button ? slots.button.opacity : reviewNeeded ? 0.6 : button.opacity,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" /></svg>{slots.button ? slots.button.label : reviewNeeded ? t.needReview : button.label}
          </button>
        </section>

        <section style={{ flex: "1 1 280px", maxWidth: 320, display: "flex" }}>
          {done ? (
            <div
              className="fv-fade"
              data-pack="verified"
              style={{
                ...panel,
                background: palette.navy,
                color: palette.white,
                borderColor: palette.navy,
                flex: "1 1 auto",
                padding: 22,
                display: "flex",
                flexDirection: "column",
                gap: 14,
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 12,
                  color: palette.mint,
                }}
              >
                <Brain color={palette.mint} />
                {t.verifiedPack}
              </span>
              <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>{slots.pack ? slots.pack.title : pack.title}</span>
              <div style={{ fontFamily: MONO, fontSize: 12, lineHeight: 1.9, color: palette.textOnNavy }}>
                {slots.pack ? slots.pack.lines.map((line) => <div key={line}>{line}</div>) : <>
                  <div>{data.packLift}</div>
                  <div>{data.packScrub}</div>
                </>}
              </div>
              <div style={{ flex: "1 1 auto" }} />
              <div
                style={{
                  fontFamily: MONO,
                  fontSize: 30,
                  fontWeight: 500,
                  letterSpacing: "-0.02em",
                }}
              >
                {slots.pack ? slots.pack.price : pack.price}
                <span style={{ fontSize: 13, color: palette.muted }}> {slots.pack ? slots.pack.unit : t.perMount}</span>
              </div>
              <button
                type="button"
                className="fv-btn"
                disabled={slots.pack?.disabled}
                onClick={slots.pack ? slots.pack.onClick : actions.publish}
                style={{
                  ...solidButton,
                  background: palette.white,
                  color: palette.navy,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 14,
                  padding: "0 16px",
                  minHeight: 46,
                  opacity: slots.pack?.disabled ? 0.6 : undefined,
                }}
              >
                {slots.pack ? slots.pack.buttonLabel : t.publish}
              </button>
              {slots.pack?.note}
            </div>
          ) : (
            <div
              data-pack="placeholder"
              style={{
                flex: "1 1 auto",
                border: `1px dashed ${palette.borderStrong}`,
                borderRadius: 12,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                color: palette.mutedLight,
                minHeight: 240,
              }}
            >
              <Brain />
              <span style={{ fontSize: 13, color: palette.muted }}>{t.packPlaceholder}</span>
            </div>
          )}
        </section>
      </div>

      <FactoryResults>
          <ResultCard card="graph" opacity={results.distillOpacity} title={t.distTitle} meta={slots.results?.distill?.meta ?? t.distMeta} metaColor={slots.results?.distill?.metaColor ?? palette.muted}>
            {slots.results?.distill?.children ?? data.distilled.map(([label, value, source]) => <div key={source}><strong>{label}</strong> · {value} <code>{source}</code></div>)}
          </ResultCard>
          <ResultCard card="scrub" opacity={results.scrubOpacity} title={t.scrubTitle} meta={slots.results?.scrub?.meta ?? data.scrubMeta} metaColor={slots.results?.scrub?.metaColor ?? palette.greenText}>
            {slots.results?.scrub?.children ?? <>
              {pack.scrubbed.map((row) => <div key={row.after}><span style={{ color: palette.redText, textDecoration: "line-through" }}>{row.before}</span>{" → "}<span>{row.after}</span>{row.layer === "denyList" && <small> · {t.denyTag}</small>}</div>)}
              <div>{data.scrubLayers.map(layer => <span key={layer} style={{ display: "inline-block", padding: 4, background: palette.bluePale, borderRadius: 6, marginRight: 4 }}>{layer}</span>)}</div>
            </>}
          </ResultCard>
          <ResultCard card="eval" opacity={results.evalOpacity} title={t.evalTitle} meta={slots.results?.eval?.meta ?? (done ? t.evalMetaDone : "—")} metaColor={slots.results?.eval?.metaColor ?? palette.greenText}>
            {slots.results?.eval?.children ?? data.evalStages.map(([label, detail, calls]) => <div key={label}><strong>{done ? "✓ " : ""}{label}</strong> · {detail} · {calls}</div>)}
          </ResultCard>
      </FactoryResults>
    </div>
  );
}
