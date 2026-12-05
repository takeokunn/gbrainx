import type { CSSProperties } from "react";

type Lang = "en" | "ja";

export function LanguageButtons({ className, lang, onLang, buttonStyle }: {
  className: string; lang: Lang; onLang: (lang: Lang) => void; buttonStyle?: (active: boolean) => CSSProperties;
}) {
  return <div className={className} role="group" aria-label="Language">{(["en", "ja"] as const).map(value =>
    <button key={value} type="button" aria-pressed={lang === value} onClick={() => onLang(value)} style={buttonStyle?.(lang === value)}>{value.toUpperCase()}</button>
  )}</div>;
}
