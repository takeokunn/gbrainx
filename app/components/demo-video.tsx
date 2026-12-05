import { useEffect, useRef } from "react";

export function DemoVideo({ open, onClose, label }: { open: boolean; onClose: () => void; label: string }) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [open]);

  if (!open) return null;
  const id = import.meta.env.NEXT_PUBLIC_YOUTUBE_DEMO_ID;
  return <div role="dialog" aria-modal="true" aria-label={label} style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "72px 16px 24px" }}>
    <style>{"@media(max-width:1075px){.demo-video-close{top:-52px!important;right:0!important}}"}</style>
    <div data-demo-video-backdrop onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(3,18,35,.84)" }} />
    <div style={{ position: "relative", width: "min(960px, 100%)" }}>
      <button ref={closeButton} type="button" className="demo-video-close" onClick={onClose} aria-label="Close" style={{ position: "absolute", top: -6, right: -58, width: 44, height: 44, borderRadius: 999, border: 0, background: "#fff", color: "#062544", fontSize: 20, fontWeight: 700, cursor: "pointer" }}>✕</button>
      <div style={{ aspectRatio: "16 / 9", background: "#000", borderRadius: 16, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,.45)" }}>
        {id ? <iframe src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1`} title={label} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen style={{ width: "100%", height: "100%", border: 0, display: "block" }} />
          : <video src="/demo.mp4" aria-label={label} controls autoPlay playsInline style={{ width: "100%", height: "100%", display: "block", background: "#000" }} />}
      </div>
    </div>
  </div>;
}
