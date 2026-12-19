/**
 * The page shown when a visitor hits the request limit.
 * Plain, self-contained HTML (no scripts, no external files) in the visitor's language,
 * so it renders even though the app itself is not reached.
 */

type Lang = "en" | "he";

const TEXT: Record<Lang, { title: string; body: (s: number) => string; back: string }> = {
  en: {
    title: "Too many requests",
    body: (s) => `You sent a lot of requests in a short time. Please wait ${waitEn(s)} and try again.`,
    back: "Back to the home page",
  },
  he: {
    title: "יותר מדי בקשות",
    body: (s) => `נשלחו הרבה בקשות בזמן קצר. כדאי להמתין ${waitHe(s)} ולנסות שוב.`,
    back: "חזרה לדף הבית",
  },
};

function waitEn(s: number) {
  if (s <= 60) return s <= 1 ? "a second" : `${s} seconds`;
  const m = Math.ceil(s / 60);
  return m === 1 ? "a minute" : `${m} minutes`;
}

function waitHe(s: number) {
  if (s <= 60) return s <= 1 ? "שנייה" : `${s} שניות`;
  const m = Math.ceil(s / 60);
  return m === 1 ? "דקה" : `${m} דקות`;
}

/** Language from the p360-locale cookie, then Accept-Language, else English. */
export function langFor(cookieLocale: string | undefined, acceptLanguage: string | null): Lang {
  if (cookieLocale === "he" || cookieLocale === "en") return cookieLocale;
  return /^\s*(he|iw)\b/i.test(acceptLanguage ?? "") ? "he" : "en";
}

export function tooManyRequestsHtml(lang: Lang, retryAfterSec: number): string {
  const t = TEXT[lang];
  const dir = lang === "he" ? "rtl" : "ltr";
  const seconds = Math.max(1, Math.round(retryAfterSec));
  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${t.title}</title>
<style>
:root{color-scheme:light dark;--bg:#f7f7f5;--fg:#1c1c1a;--muted:#5c5c57;--accent:#0f766e}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--fg:#f1f1ee;--muted:#a3a39d;--accent:#5eead4}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;padding:16px;box-sizing:border-box}
main{max-width:28rem}
h1{font-size:1.5rem;margin:0 0 .5rem}
p{margin:0 0 1.25rem;color:var(--muted)}
a{color:var(--accent);font-weight:600}
</style>
</head>
<body>
<main>
<h1>${t.title}</h1>
<p>${t.body(seconds)}</p>
<a href="/">${t.back}</a>
</main>
</body>
</html>`;
}

/** The page may only style itself: no scripts, no frames, nothing loaded from elsewhere. */
export const TOO_MANY_CSP = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
