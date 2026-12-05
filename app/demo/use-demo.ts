import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createDemoController } from "./controller";
import { getDict } from "./i18n";
import type { DemoView, Lang } from "./model";

export function useDemo(initialLang: Lang, mode: "mock" | "live" = "mock", session = "demo"): DemoView {
  const controller = useMemo(() => createDemoController(initialLang, { mode, session }), [initialLang, mode, session]);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => { controller.start(); return () => controller.dispose(); }, [controller]);
  return { state, t: getDict(state.lang), actions: controller.actions };
}
