/**
 * "Today" for the app, in one place. The server runs on UTC, so `new Date().toISOString().slice(0, 10)` is
 * yesterday's date in Israel between midnight and 02:00 (03:00 in summer). Dates are taken in the app's time zone
 * instead: APP_TIME_ZONE when set, otherwise Asia/Jerusalem (the database uses the same default, see
 * public.app_today()).
 */
export const DEFAULT_TIME_ZONE = "Asia/Jerusalem";

const valid = (tz: string | undefined): tz is string => {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export function appTimeZone(): string {
  const tz = typeof process !== "undefined" ? process.env.APP_TIME_ZONE ?? process.env.NEXT_PUBLIC_APP_TIME_ZONE : undefined;
  return valid(tz) ? tz : DEFAULT_TIME_ZONE;
}

/** The calendar date (YYYY-MM-DD) of `now` in the app's time zone. */
export function todayIso(now: Date = new Date(), timeZone: string = appTimeZone()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** The date `n` days before today (negative for days ahead), in the app's time zone. */
export function isoDaysAgo(n: number, now: Date = new Date(), timeZone: string = appTimeZone()): string {
  const d = new Date(`${todayIso(now, timeZone)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** The hour (0-23) of `now` in the app's time zone, for a "good morning" that matches the clock on the wall. */
export function appHour(now: Date = new Date(), timeZone: string = appTimeZone()): number {
  const h = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now);
  return Number(h) % 24;
}
