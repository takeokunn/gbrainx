export function getLang(search: string): "ja" | "en" {
  return new URLSearchParams(search).get("lang") === "ja" ? "ja" : "en";
}

export const errorMessages = {
  ja: {
    error: "エラー",
    unexpected: "予期しないエラーが発生しました。",
    notFound: "お探しのページが見つかりません。",
  },
  en: {
    error: "Error",
    unexpected: "An unexpected error occurred.",
    notFound: "The requested page could not be found.",
  },
} as const;
