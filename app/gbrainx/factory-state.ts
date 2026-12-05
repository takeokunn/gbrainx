import { classify, type Pack, type Page } from "../../packages/core/src/index";

export type FactoryState = {
  pages: Page[];
  stage: 0 | 1 | 2 | 3 | 4;
  draft: Pack | null;
  title: string;
  signature: string;
  domain: string;
};

export const initialFactoryState: FactoryState = {
  pages: [], stage: 0, draft: null,
  title: "Stripe Double-Charge Prevention", signature: "duplicate charge", domain: "payments",
};

type Action =
  | { type: "load"; pages: Page[] }
  | { type: "classify" }
  | { type: "scrub" }
  | { type: "field"; field: "title" | "domain" | "signature"; value: string }
  | { type: "draft"; draft: Pack }
  | { type: "reset" };

export function factoryReducer(state: FactoryState, action: Action): FactoryState {
  switch (action.type) {
    case "load": return { ...state, pages: action.pages, stage: 1, draft: null };
    case "classify": return { ...state, pages: state.pages.map((page) => { const category = classify(page); return { ...page, class: category, keep: category === "expertise" }; }), stage: 2 };
    case "scrub": return { ...state, stage: 3 };
    case "field": return { ...state, [action.field]: action.value, draft: null, stage: 3 };
    case "draft": return { ...state, draft: action.draft, stage: 4 };
    case "reset": return { ...initialFactoryState, title: state.title, signature: state.signature, domain: state.domain };
  }
}
