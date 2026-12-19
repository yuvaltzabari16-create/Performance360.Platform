/**
 * Dates as people say them: "Today", "Yesterday", "30 Nov" (and the year only when it isn't this year).
 * Works on plain YYYY-MM-DD dates, so there is no time-zone drift; `today` is passed in by the caller.
 */
const DAY_MS = 86_400_000;
const toUtc = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

export function friendlyDate(iso: string | null | undefined, locale: string, today: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso) || !/^\d{4}-\d{2}-\d{2}/.test(today)) return iso ?? "";
  const days = Math.round((toUtc(iso.slice(0, 10)) - toUtc(today.slice(0, 10))) / DAY_MS);
  if (days >= -1 && days <= 1) {
    const word = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
    return word.charAt(0).toLocaleUpperCase(locale) + word.slice(1);
  }
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" }).format(toUtc(iso.slice(0, 10)));
}

/** "Monday, 14 December" for a page header. */
export function longDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(toUtc(iso.slice(0, 10)));
}

/** Morning until 12, afternoon until 18, evening after: the hour is the person's own, from their time zone. */
export function partOfDay(hour: number): "morning" | "afternoon" | "evening" {
  return hour < 5 ? "evening" : hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
}
