import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { GenericEmbed, PopupButtonProps } from "@typeform/embed-react";
import type { ComponentType } from "react";

type Audience = "buyer" | "seller";
type Popup = ComponentType<PopupButtonProps>;

function formId(audience: Audience) {
  return audience === "buyer" ? import.meta.env.NEXT_PUBLIC_TYPEFORM_WAITLIST_ID : import.meta.env.NEXT_PUBLIC_TYPEFORM_AUTHOR_ID;
}

export function hasTypeform(audience: Audience): boolean {
  return Boolean(formId(audience));
}

function fallbackUrl(id: string, lang: string, audience: Audience) {
  const url = new URL(`https://form.typeform.com/to/${encodeURIComponent(id)}`);
  const params = new URLSearchParams(window.location.search);
  const hidden = new URLSearchParams({ lang, source: `lp-${audience}` });
  for (const key of ["utm_source", "utm_medium", "utm_campaign"]) {
    const value = params.get(key);
    if (value !== null) hidden.set(key, value);
  }
  url.hash = hidden.toString();
  return url.toString();
}

function OpenPopup({ PopupButton, id, lang, audience, onClose, onFailure }: {
  PopupButton: Popup; id: string; lang: "ja" | "en"; audience: Audience;
  onClose: () => void; onFailure: () => void;
}) {
  const embedRef = useRef<GenericEmbed | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ready = useCallback(() => clearTimeout(timer.current), []);
  const close = useCallback(() => { clearTimeout(timer.current); onClose(); }, [onClose]);

  useEffect(() => {
    try {
      if (!embedRef.current) throw new Error("Typeform popup unavailable");
      timer.current = setTimeout(onFailure, 10000);
      embedRef.current.open();
    } catch {
      clearTimeout(timer.current);
      onFailure();
    }
    return () => clearTimeout(timer.current);
  }, [onFailure]);

  return <PopupButton id={id} embedRef={embedRef} hidden={{ lang, source: `lp-${audience}` }}
    transitiveSearchParams={["utm_source", "utm_medium", "utm_campaign"]} onReady={ready}
    onClose={close} style={{ display: "none" }} />;
}

export function TypeformButton({ audience, lang, children, className, title }: {
  audience: Audience; lang: "ja" | "en"; children: ReactNode; className?: string; title?: string;
}) {
  const id = formId(audience);
  const [PopupButton, setPopupButton] = useState<Popup | null>(null);
  const [loading, setLoading] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const done = useCallback(() => setPopupButton(null), []);
  const fail = useCallback(() => {
    if (!id) return;
    setShowLink(true);
    setPopupButton(null);
  }, [id, lang, audience]);

  if (!id) return null;
  const open = async () => {
    if (loading || PopupButton) return;
    setShowLink(false);
    setLoading(true);
    try {
      const module = await import("@typeform/embed-react");
      setPopupButton(() => module.PopupButton);
    } catch {
      fail();
    } finally {
      setLoading(false);
    }
  };
  return <>{showLink ? <a className={className} href={fallbackUrl(id, lang, audience)} target="_blank" rel="noopener noreferrer" title={title}>{children}</a>
    : <button type="button" className={className} onClick={open} title={title}>{children}</button>}
    {PopupButton && <OpenPopup PopupButton={PopupButton} id={id} lang={lang} audience={audience}
      onClose={done} onFailure={fail} />}</>;
}
