import { useEffect, useState, useSyncExternalStore } from "react";
import { createDemoController } from "./controller";
import { getDict } from "./i18n";
import type { DemoView, Lang } from "./model";

export function useDemo(initialLang: Lang): DemoView {
  const [controller] = useState(() => createDemoController(initialLang));
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  useEffect(() => () => controller.dispose(), [controller]);
  return { state, t: getDict(state.lang), actions: controller.actions };
}
