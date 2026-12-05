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

function OpenPopup({ PopupButton, id, lang, audience, onReady, onClose, onFailure }: {
  PopupButton: Popup; id: string; lang: "ja" | "en"; audience: Audience;
  onReady: () => void; onClose: () => void; onFailure: () => void;
}) {
  const embedRef = useRef<GenericEmbed | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ready = useCallback(() => { clearTimeout(timer.current); onReady(); }, [onReady]);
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

export function TypeformButton({ audience, lang, children, className }: {
  audience: Audience; lang: "ja" | "en"; children: ReactNode; className?: string;
}) {
  const id = formId(audience);
  const [PopupButton, setPopupButton] = useState<Popup | null>(null);
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const reserved = useRef<Window | null>(null);
  const closeReserved = useCallback(() => {
    reserved.current?.close();
    reserved.current = null;
  }, []);
  const done = useCallback(() => { closeReserved(); setPopupButton(null); }, [closeReserved]);
  const fail = useCallback(() => {
    if (!id) return;
    const url = fallbackUrl(id, lang, audience);
    if (reserved.current && !reserved.current.closed) {
      reserved.current.location.replace(url);
      reserved.current = null;
    } else {
      setLink(url);
    }
    setPopupButton(null);
  }, [id, lang, audience]);
  useEffect(() => closeReserved, [closeReserved]);

  if (!id) return null;
  const open = async () => {
    if (loading || PopupButton) return;
    setLink(null);
    reserved.current = window.open("", "_blank");
    if (reserved.current) reserved.current.opener = null;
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
  return <><button type="button" className={className} onClick={open}>{children}</button>
    {link && <a className={className} href={link} target="_blank" rel="noopener noreferrer">{children}</a>}
    {PopupButton && <OpenPopup PopupButton={PopupButton} id={id} lang={lang} audience={audience}
      onReady={closeReserved} onClose={done} onFailure={fail} />}</>;
}
